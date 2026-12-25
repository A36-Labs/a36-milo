import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import worker, {MiloClaims} from "./worker.js";
import {DatabaseSync} from "node:sqlite";

function namespace(t, existingKeys = []) {
  const db = new DatabaseSync(":memory:");
  t.after(()=>db.close());
  const state = {storage:{
    sql:{exec:(sql,...args)=>db.prepare(sql).all(...args)},
    transactionSync(fn){
      db.exec("BEGIN IMMEDIATE");
      try {const result=fn();db.exec("COMMIT");return result;}
      catch(error){db.exec("ROLLBACK");throw error;}
    }
  }};
  if (existingKeys.length) {
    new MiloClaims(state);
    const insert = db.prepare("INSERT INTO holds VALUES (?, ?, 0, ?)");
    for (const key of existingKeys) insert.run(key, crypto.randomUUID(), Date.now() + 86400000);
  }
  // Recreate the object for every call. Only SQLite persists.
  return {idFromName:n=>n,get:()=>({fetch:(url,init)=>new MiloClaims(state).fetch(new Request(url,init))})};
}

const management = "offline-test-credential-for-mock-requests";

function fixture(t) {
  const db = new Map(), calls = [], logs = [], writes = [], reads = [], deletes = [];
  const env = {
    BOT_USERNAME: "testbot", TELEGRAM_BOT_TOKEN: "stub", ADMIN_USER_ID: "42",
    TELEGRAM_WEBHOOK_SECRET: "test_only", MANAGEMENT_TOKEN: management,
    WEBHOOK_ORIGIN: "https://milo.example", GEMINI_API_KEY: "stub",
    COMMUNITY_CHAT_ID: "-10", TOPIC_GENERAL_ID: "3", TOPIC_EVENTS_ID: "5",
    MILO_CLAIMS: namespace(t),
    MILO_KV: {
      async get(key) { reads.push(key); return db.get(key) ?? null; },
      async put(key, value, options) { writes.push(options); db.set(key, value); },
      async delete(key) { deletes.push(key); db.delete(key); },
      async list({ prefix, cursor }) {
        const names = [...db.keys()].filter(key => key.startsWith(prefix) && (!cursor || key > cursor)).sort();
        return { keys: names.slice(0, 1).map(name => ({ name })), list_complete: names.length <= 1, cursor: names[0] };
      },
    },
  };
  for (const level of ["warn", "error", "log"]) {
    t.mock.method(console, level, (...args) => logs.push(args));
  }
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const gemini = url.startsWith("https://generativelanguage.googleapis.com/");
    calls.push({ method: gemini ? "gemini" : url.split("/").pop(),
      url, redirect: options.redirect, body: JSON.parse(options.body) });
    if (gemini && env.fail) throw new Error("sensitive-marker");
    return Response.json(gemini
      ? { candidates: [{content:{parts:[{text:"Mock answer"}]}}] }
      : {ok:true, result:{id:5, status:"administrator", url:"sensitive-marker", last_error_message:"sensitive-marker"}});
  });
  t.after(() => {
    assert.ok(writes.every(o => !o || o.expirationTtl >= 60));
    for (const call of calls) {
      assert.equal(call.redirect, "error");
      assert.match(call.url, /^https:\/\/(api\.telegram\.org|generativelanguage\.googleapis\.com)\//);
    }
    assert.doesNotMatch(JSON.stringify(logs), /sensitive-marker/);
  });
  async function request(path, method="GET", headers={}, body) {
    const work = [];
    const response = await worker.fetch(new Request("https://other.example"+path,
      {method, headers, body}), env, {waitUntil: p => work.push(p)});
    await Promise.all(work);
    return response;
  }
  const post = (update, secret="test_only", type="application/json") =>
    request("/webhook","POST",{"Content-Type":type,"X-Telegram-Bot-Api-Secret-Token":secret},
      typeof update === "string" ? update : JSON.stringify(update));
  const send = (text, extra={}, update_id=1) => post({ update_id, message:{
    message_id:7, chat:{id:-10,type:"supergroup"}, from:{id:9}, text, ...extra,
  }});
  return {env, db, calls, request, post, send, reads, writes, deletes};
}

const admin = {from:{id:42}};
const dm = {...admin, chat:{id:42,type:"private"}};
const auth = {Authorization:`Bearer ${management}`};

test("public health is minimal and management fails closed", async t => {
  const {request,calls,env} = fixture(t);
  for (const path of ["/","/health"])
    assert.deepEqual(await (await request(path)).json(), {ok:true,status:"online"});
  for (const path of ["/setup-webhook","/telegram-status","/webhook-info"])
    assert.equal((await request(path+"?token=local-management")).status,401);
  assert.equal((await request("/setup-webhook","GET",auth)).status,405);
  delete env.MANAGEMENT_TOKEN;
  assert.equal((await request("/setup-webhook","POST",auth)).status,401);
  assert.equal(calls.length,0);
});

test("disabled webhook and Telegram API gates keep staging smoke checks offline", async t => {
  const {env, request, post, calls, reads, writes} = fixture(t);
  env.WEBHOOK_ENABLED = "false";
  env.TELEGRAM_API_ENABLED = "false";
  assert.deepEqual(await (await request("/health")).json(), {ok:true,status:"online"});
  assert.equal((await post("{")).status, 404);
  assert.equal((await request("/setup-webhook","POST",auth)).status, 404);
  assert.equal((await request("/webhook-info","GET",auth)).status, 502);
  assert.equal((await request("/telegram-status","GET",auth)).status, 502);
  assert.equal(calls.length+reads.length+writes.length, 0);
});

test("staging schedule and Telegram gates each prevent scheduled work before reservation", async t => {
  const {env, calls, reads, writes} = fixture(t);
  for (const [key,value] of [
    ["SCHEDULED_DISPATCH_ENABLED","false"],
    ["TELEGRAM_API_ENABLED","false"],
  ]) {
    env[key] = value;
    await worker.scheduled({scheduledTime:Date.now()},env,{
      waitUntil: () => assert.fail("Disabled scheduled dispatch queued work"),
    });
    delete env[key];
  }
  assert.equal(calls.length+reads.length+writes.length, 0);
});

function greetingFixture(t, time = "2026-11-08T03:30:00Z") {
  const f = fixture(t);
  const clock = { now: Date.parse(time) };
  t.mock.method(Date, "now", () => clock.now);
  Object.assign(f.env, { GREETINGS_ENABLED: "true", INTERACTIVE_AI_ENABLED: "true" });
  f.db.set("config:daily_enabled", "false");
  return { ...f, clock, async tick(scheduledTime = clock.now) {
    const work = [];
    await worker.scheduled({scheduledTime}, f.env, {waitUntil: p => work.push(p)});
    await Promise.all(work);
  }};
}

test("calendar uses the existing local day boundary and rejects an old scheduled event", async t => {
  const {env, tick, clock, calls, db} = greetingFixture(t, "2026-12-31T18:29:00Z");
  env.HOLIDAY_POST_HOUR_LOCAL = "0";
  const earlier = clock.now;
  await tick();
  clock.now += 60000;
  await tick(earlier);
  assert.equal(calls.length, 0);
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.message_thread_id, 3);
  assert.equal(calls[0].body.link_preview_options.is_disabled, true);
  assert.match(calls[0].body.text, /^Happy New Year!/);
  assert.ok(db.has("greetings:sent:2027-01-01:new-year"));
});

test("curated greetings honor disabled flags, owner settings and missing coordination", async t => {
  const {env, db, tick, calls, writes} = greetingFixture(t);
  for (const flag of ["GREETINGS_ENABLED", "WEBHOOK_ENABLED", "TELEGRAM_API_ENABLED",
    "SCHEDULED_DISPATCH_ENABLED", "INTERACTIVE_AI_ENABLED"]) {
    const old = env[flag];
    env[flag] = "false";
    await tick();
    if (old === undefined) delete env[flag];
    else env[flag] = old;
  }
  db.set("config:holidays_enabled", "false");
  await tick();
  db.delete("config:holidays_enabled");
  db.set("config:paused", "true");
  await tick();
  db.delete("config:paused");
  delete env.MILO_CLAIMS;
  await tick();
  assert.equal(calls.length + writes.length, 0);
});

test("calendar deduplicates successful sends across concurrent events, stale KV and owner sends", async t => {
  const {env, db, tick, send, calls} = greetingFixture(t);
  await Promise.all([tick(), tick(), tick()]);
  const key = "greetings:sent:2026-11-08:diwali";
  assert.equal(db.get(key), "1");
  const kv = env.MILO_KV;
  env.MILO_KV = { ...kv, get: name => name === key ? null : kv.get(name) };
  await tick();
  await send("/holidaytoday", dm);
  const publications = calls.filter(call => call.body.chat_id === "-10");
  assert.equal(publications.length, 1);
  assert.match(publications[0].body.text, /^Happy Diwali/);
  assert.match(calls.at(-1).body.text, /already reserved/);
});

test("failed calendar send releases the reservation and marker so the owner can retry", async t => {
  const {db, tick, send, calls, deletes} = greetingFixture(t, "2026-12-25T03:30:00Z");
  globalThis.fetch.mock.mockImplementationOnce(async () => {
    throw new Error("simulated lost Telegram reply");
  });
  await tick();
  const key = "greetings:sent:2026-12-25:christmas";
  assert.ok(deletes.includes(key));
  assert.equal(db.has(key), false);
  await send("/holidaytoday", dm);
  assert.equal(db.get(key), "1");
  assert.match(calls[0].body.text, /^Merry Christmas/);
  assert.match(calls[1].body.text, /Sent today’s calendar greeting/);
});

test("calendar date rollover after reservation releases the day and event marker", async t => {
  const {env, db, clock, send, calls} = greetingFixture(t, "2026-12-25T18:29:00Z");
  const beforeMidnight = clock.now;
  const put = env.MILO_KV.put;
  const key = "greetings:sent:2026-12-25:christmas";
  // Advance the clock after the event marker is written.
  t.mock.method(env.MILO_KV, "put", async (...args) => {
    await put(...args);
    if (args[0] === key && clock.now === beforeMidnight) clock.now += 60000;
  });
  await send("/holidaytoday", dm);
  assert.match(calls[0].body.text, /greeting date has passed/);
  assert.equal(db.has(key), false);
  env.MILO_KV.put.mock.restore();
  clock.now = beforeMidnight;
  await send("/holidaytoday", dm, 2);
  assert.match(calls[1].body.text, /^Merry Christmas/);
});

test("cleargreeting requires the owner in private and validates the date", async t => {
  const {send, calls, db, deletes} = greetingFixture(t);
  const key = "greetings:sent:2026-11-08:diwali";
  db.set(key, "1");
  await send("/cleargreeting", { chat: { id: 9, type: "private" }, from: { id: 9 } });
  assert.equal(calls.length, 0);
  await send("/cleargreeting", admin, 2);
  assert.match(calls.at(-1).body.text, /private chat/);
  await send("/cleargreeting 2026-02-30", dm, 3);
  assert.match(calls.at(-1).body.text, /valid date/);
  assert.equal(db.get(key), "1");
  assert.deepEqual(deletes, []);
  await send("/adminhelp", dm, 4);
  assert.match(calls.at(-1).body.text, /\/cleargreeting \[YYYY-MM-DD\]/);
});

test("cleargreeting resets the local day hold and all matching KV pages", async t => {
  const {env, db, send, calls} = greetingFixture(t, "2026-12-24T18:31:00Z");
  const day = "observance:sent:2026-12-25";
  // Reproduce a stranded hold with no KV marker.
  const claim = await env.MILO_CLAIMS.get().fetch("https://claims.internal/reserve", {
    method: "POST", body: JSON.stringify({ key: day, attempt: crypto.randomUUID() }),
  });
  assert.equal(claim.status, 201);
  await send("/holidaytoday", dm);
  assert.match(calls.at(-1).body.text, /already reserved/);
  await send("/cleargreeting", dm, 2);
  assert.match(calls.at(-1).body.text, /2026-12-25\nCleared 1 claim hold\(s\) and 0 calendar KV marker/);
  await send("/holidaytoday", dm, 3);
  assert.match(calls.at(-2).body.text, /^Merry Christmas/);

  const event = "greetings:sent:2026-12-25:christmas";
  const second = "greetings:sent:2026-12-25:retired";
  const other = "greetings:sent:2026-12-26:other";
  db.set(day, "1");
  db.set(second, "1");
  db.set(other, "1");
  await send("/cleargreeting 2026-12-25", dm, 4);
  assert.match(calls.at(-1).body.text, /1 claim hold\(s\) and 2 calendar KV marker/);
  assert.ok(!db.has(day) && !db.has(event) && !db.has(second));
  assert.equal(db.get(other), "1");
});

test("greeting releases match their own attempt and owner reset clears date-specific event holds", async t => {
  const date = "2026-12-25";
  const nextDate = "2026-12-26";
  const key = `observance:sent:${date}`;
  const stub = namespace(t, [`greetings:sent:${date}:christmas`, `greetings:sent:${nextDate}:other`]).get();
  const request = (path, body) => stub.fetch(`https://claims.internal/${path}`, {
    method: "POST", body: JSON.stringify(body),
  });
  const attempt = crypto.randomUUID();
  const otherAttempt = crypto.randomUUID();
  assert.equal((await request("reserve", { key, attempt })).status, 201);
  assert.equal((await request("reserve", { key, attempt: otherAttempt, release: true })).status, 201);
  assert.equal((await request("reserve", { key, attempt: otherAttempt })).status, 409);
  assert.deepEqual(await (await request("clear-greeting", { date })).json(), { cleared: 2 });
  assert.deepEqual(await (await request("clear-greeting", { date: nextDate })).json(), { cleared: 1 });
});

test("legacy scheduled observance releases after failure and deduplicates after success", async t => {
  const {env, db, tick, calls} = greetingFixture(t, "2026-12-25T03:30:00Z");
  delete env.GREETINGS_ENABLED;
  delete env.INTERACTIVE_AI_ENABLED;
  globalThis.fetch.mock.mockImplementationOnce(async () => {
    throw new Error("simulated lost Telegram reply");
  });
  await tick();
  assert.equal(db.has("observance:sent:2026-12-25"), false);
  await tick();
  await tick();
  assert.equal(calls.length, 1);
  assert.ok(db.has("observance:sent:2026-12-25"));
  assert.equal(db.has("greetings:sent:2026-12-25:christmas"), false);
});

test("setup uses only configured HTTPS origin and diagnostics redact upstream data", async t => {
  const {env,request,calls} = fixture(t);
  delete env.GEMINI_API_KEY;
  for (const origin of [undefined,"http://bad.example","https://bad.example/path","https://a@bad.example"]) {
    env.WEBHOOK_ORIGIN = origin;
    assert.equal((await request("/setup-webhook","POST",auth)).ok,false);
  }
  assert.equal(calls.length,0);
  env.WEBHOOK_ORIGIN = "https://milo.example";
  assert.equal((await request("/setup-webhook","POST",auth)).status,200);
  assert.equal(calls[0].body.url,"https://milo.example/webhook");
  for (const path of ["/telegram-status","/webhook-info"]) {
    const res = await request(path,"GET",auth);
    assert.equal(res.status,200);
    assert.equal(res.headers.get("cache-control"),"no-store");
    assert.doesNotMatch(await res.text(),/sensitive-marker/);
  }
});

test("webhook rejects invalid authentication, media, updates and missing KV", async t => {
  const {post,env,send,db,calls} = fixture(t);
  assert.equal((await post({}, "wrong")).status,401);
  assert.equal((await post({}, "test_only","text/plain")).status,415);
  for (const bad of ["{","null",{}, {update_id:1,message:{}}, " ".repeat(262145)+"{}"])
    assert.equal((await post(bad)).status,400);
  assert.equal((await send({}, {}, 2)).status,400);
  assert.equal((await send("/help",{},-1)).status,400);
  delete env.MILO_KV;
  assert.equal((await send("/help")).status,503);
  assert.equal(db.size+calls.length,0);
});

test("legacy username and persisted ID cannot elevate, privileged changes require private chat", async t => {
  const {env,db,send,calls} = fixture(t);
  env.ADMIN_USERNAME = "former";
  db.set("config:admin_user_id","9");
  await send("/whoami",{from:{id:9,username:"former"},chat:{id:9,type:"private"}});
  assert.equal(calls.length,0);
  await send("/pause",{},2);
  await send("/pause",admin,3);
  assert.ok(!db.has("config:paused"));
  await send("/pause",dm,4);
  assert.equal(db.get("config:paused"),"true");
  await send("/status",dm,5);
  assert.match(calls.at(-1).body.text,/Milo status/);
});

test("only owner links group, foreign forwards cannot trigger reactions", async t => {
  const {env,db,send,calls} = fixture(t);
  delete env.COMMUNITY_CHAT_ID;
  await send("/chatid");
  assert.equal(db.size,0);
  await send("/chatid",admin,2);
  assert.equal(db.get("config:community_chat_id"),"-10");
  await send("",{chat:{id:-11,type:"group"},is_automatic_forward:true},3);
  assert.equal(calls.at(-1).method,"leaveChat");
  await send("",{is_automatic_forward:true},4);
  assert.equal(calls.at(-1).method,"setMessageReaction");
});

test("concurrent and repeated updates send one threaded knowledge reply", async t => {
  const {calls,send} = fixture(t);
  const run = () => send("/events",{message_thread_id:3});
  await Promise.all([run(),run()]);
  await run();
  assert.equal(calls.length,1);
  assert.ok(calls[0].body.text.includes("https://a36labs.com/events"));
  assert.equal(calls[0].body.message_thread_id,3);
  assert.equal(calls[0].body.reply_parameters.message_id,7);
});

test("AI replies, quota, fallback and log redaction", async t => {
  const {env,calls,send} = fixture(t);
  env.INTERACTIVE_AI_ENABLED = "true";
  env.DAILY_AI_LIMIT = "2";
  const question = "Explain recursion sensitive-marker";
  await send(question,dm);
  assert.equal(calls.at(-1).body.text,"Mock answer");
  env.fail = true;
  await send(question,dm,2);
  assert.equal(calls.at(-1).method,"sendMessage");
  await send(question,dm,3);
  assert.match(calls.at(-1).body.text,/conversation limit/);
  assert.equal(calls.filter(c=>c.method==="gemini").length,2);
});

test("hourly cron sends one daily prompt", async t => {
  const {env,calls,db} = fixture(t);
  t.mock.method(Date, "now", () => Date.UTC(2026, 11, 24, 19));
  db.set("config:holidays_enabled","false");
  env.COMMUNITY_UTC_OFFSET_MINUTES = "0";
  env.PROMPT_POST_HOUR_LOCAL = "19";
  for (let i=0;i<2;i++) await worker.scheduled({},env,{waitUntil:p=>t.work=p}).then(()=>t.work);
  assert.deepEqual(calls.map(c=>c.method),["sendMessage"]);
  assert.equal(calls[0].body.text, "What are you building this week?\nDrop it in one line");
});

test("greeting cooldown uses a short deadline with a valid KV TTL", async t => {
  const {db,send,calls} = fixture(t);
  await send("gm");
  const key = "cooldown:greeting:v12:chat:-10";
  assert.ok(Number(db.get(key)) > Date.now());
  await send("gm",{from:{id:10}},2);
  assert.equal(calls.filter(c=>c.method==="sendMessage").length,1);
  db.set(key,String(Date.now()-1000));
  await send("gm",{from:{id:10}},3);
  assert.equal(calls.filter(c=>c.method==="sendMessage").length,2);
});

test("membership updates leave only foreign groups and reject malformed chats", async t => {
  const {post,calls} = fixture(t);
  const membership = id => post({update_id:Math.abs(Number(id)) || 1,
    my_chat_member:{chat:{type:"group",id},new_chat_member:{status:"member"}}});
  await membership(-10);
  await membership(-11);
  await membership(-11);
  assert.equal((await membership("bad")).status,400);
  assert.deepEqual(calls.map(c=>c.method),["leaveChat"]);
});

test("management rejects weak and reused credentials", async t => {
  const {env,request,calls} = fixture(t);
  for (const token of ["short", "a".repeat(40), " ".repeat(35)]) {
    env.MANAGEMENT_TOKEN = token;
    assert.equal((await request("/telegram-status","GET",{Authorization:"Bearer "+token})).status,401);
  }
  env.MANAGEMENT_TOKEN = management;
  for (const key of ["TELEGRAM_WEBHOOK_SECRET","TELEGRAM_BOT_TOKEN","GEMINI_API_KEY"]) {
    const previous = env[key];
    env[key] = management;
    assert.equal((await request("/setup-webhook","POST",auth)).status,401);
    env[key] = previous;
  }
  assert.equal(calls.length,0);
});

test("commands and knowledge work without Gemini even with the opt-in flag", async t => {
  const {env,calls,send} = fixture(t);
  delete env.GEMINI_API_KEY;
  env.INTERACTIVE_AI_ENABLED = "true";
  await send("/start");
  await send("/events@testbot",{message_thread_id:5},2);
  await send("What is A36?",{},3);
  await send("/status",dm,4);
  await send("Explain recursion",dm,5);
  assert.deepEqual(calls.map(c=>c.method),Array(4).fill("sendMessage"));
  assert.equal(calls[1].body.message_thread_id,5);
  assert.match(calls[2].body.text,/A36 Labs/);
  assert.match(calls[3].body.text,/Milo status/);
});

test("public mentions, replies and organic conversation never use AI or legacy memory", async t => {
  const {env,calls,send,db,reads,writes,deletes} = fixture(t);
  db.set("context:group:-10",'[{"name":"old","text":"legacy-marker"}]');
  db.set("context:user:-10:9","legacy-marker");
  db.set("followup:-10:9","legacy-marker?");
  let id = 0;
  for (const flag of [undefined,"true"]) {
    env.INTERACTIVE_AI_ENABLED = flag;
    await send("The kettle is on",{},++id);
    await send("@testbot explain recursion",{},++id);
    await send("Can anyone explain recursion?",{},++id);
    await send("tell me more",{reply_to_message:{from:{username:"testbot"}}},++id);
    await send("Milo explain recursion",admin,++id);
  }
  assert.equal(calls.length,0);
  assert.equal(writes.length+deletes.length,0);
  await send("/start",{},++id);
  await send("What is A36?",{},++id);
  assert.deepEqual(calls.map(c=>c.method),["sendMessage","sendMessage"]);
  assert.equal(writes.length,2);
  assert.ok(!reads.some(k=>/^(context:|followup:|usage:ai:)/.test(k)));
});

test("private AI fails closed and enabled requests omit shared history", async t => {
  const {env,db,reads,send,calls} = fixture(t);
  db.set("context:group:42",'[{"name":"old","text":"legacy-marker"}]');
  db.set("followup:42:42","pending?");
  let id = 0;
  for (const value of [undefined,"false",true,"TRUE","1"," true "]) {
    env.INTERACTIVE_AI_ENABLED = value;
    await send("Explain recursion",dm,++id);
  }
  assert.equal(calls.length,0);
  assert.ok(!reads.some(k=>/^(context:|followup:|usage:ai:)/.test(k)));
  env.INTERACTIVE_AI_ENABLED = "true";
  await send("Explain recursion",dm,++id);
  assert.equal(calls.filter(c=>c.method==="gemini").length,1);
  assert.ok(!reads.some(k=>k.startsWith("context:group:")));
  assert.doesNotMatch(JSON.stringify(calls),/legacy-marker/);
});

test("forgetme still deletes personal legacy records once while paused", async t => {
  const {db,send,calls,deletes} = fixture(t);
  db.set("config:paused","true");
  db.set("context:user:-10:9","old");
  db.set("followup:-10:9","old");
  await send("/forgetme");
  await send("/forgetme");
  assert.equal(calls.length,1);
  assert.equal(deletes.length,2);
  assert.ok(!db.has("context:user:-10:9") && !db.has("followup:-10:9"));
});

test("authenticated unsupported events are acknowledged without KV or retries", async t => {
  const {env,post,calls,reads,writes} = fixture(t);
  delete env.MILO_KV;
  for (const key of ["edited_message","callback_query","channel_post","poll"]) {
    const update = {update_id:7,[key]:{id:"example"}};
    assert.equal((await post(update,"wrong")).status,401);
    assert.equal((await post(update)).status,200);
  }
  assert.equal((await post({update_id:1})).status,400);
  assert.equal((await post({update_id:1,message:null})).status,400);
  assert.equal(calls.length+reads.length+writes.length,0);
});

const thread = message_thread_id => ({message_thread_id});
async function cron(env) {
  const work = [];
  await worker.scheduled({},env,{waitUntil: p => work.push(p)});
  await Promise.all(work);
}

test("known topics retain their thread and only General engages organically", async t => {
  const {env,send,calls,writes} = fixture(t);
  Object.assign(env,{TOPIC_EARN_ID:"6",TOPIC_RADAR_ID:"7",TOPIC_SIGNAL_ID:"8",TOPIC_BASE_LAYER_ID:"9"});
  let id = 0;
  for (const [topic,command] of [[3,"about"],[5,"events"],[6,"grants"],[7,"news"],[8,"newsletter"],[9,"podcast"]]) {
    await send("/"+command,thread(topic),++id);
    assert.equal(calls.at(-1).body.message_thread_id,topic);
    assert.equal(calls.at(-1).body.chat_id,-10);
    assert.equal(calls.at(-1).body.reply_parameters.message_id,7);
  }
  const before = writes.length;
  for (const [topic,text] of [[5,"gm"],[6,"Any bounties?"],[7,"/events"],[8,"Milo, any grants?"],[9,"I just launched my app"],[77,"/help"],[77,"@testbot what is A36?"]]) {
    await send(text,thread(topic),++id);
  }
  await send("",{...thread(77),is_automatic_forward:true},++id);
  assert.equal(writes.length,before);
  assert.equal(calls.length,6);
  await send("@testbot any grants?",{...thread(6),from:{id:11}},++id);
  assert.equal(calls.at(-1).body.message_thread_id,6);
  await send("gm",{},++id);
  assert.equal(calls.length,8);
  assert.ok(!("message_thread_id" in calls.at(-1).body));
});

test("invalid mappings reject group activity and all community publications", async t => {
  const {env,send,calls,db} = fixture(t);
  env.PROMPT_POST_HOUR_LOCAL = String(new Date().getUTCHours());
  env.COMMUNITY_UTC_OFFSET_MINUTES = "0";
  let id = 0;
  for (const value of ["0","-1","3","5","01"," 7","7.5","2e3","default","2147483648"]) {
    env.TOPIC_RADAR_ID = value;
    await send("/events",thread(5),++id);
    await send("/prompt test",dm,++id);
    await cron(env);
  }
  assert.equal(calls.length,10);
  assert.ok(calls.every(c=>c.body.chat_id===42 && /General/.test(c.body.text)));
  assert.ok(![...db.keys()].some(k=>k.startsWith("daily_prompt:")));
});

test("missing General blocks publication, explicit default omits the thread", async t => {
  const {env,send,calls,db} = fixture(t);
  delete env.TOPIC_GENERAL_ID;
  db.set("config:holidays_enabled","false");
  env.PROMPT_POST_HOUR_LOCAL = String(new Date().getUTCHours());
  env.COMMUNITY_UTC_OFFSET_MINUTES = "0";
  await cron(env);
  await send("/announce hello",dm);
  await send("/holidaytoday",dm,2);
  assert.deepEqual(calls.map(c=>c.body.chat_id),[42,42]);
  await send("/community",{},3);
  assert.equal(calls.at(-1).body.chat_id,-10);
  env.TOPIC_GENERAL_ID = "default";
  await cron(env);
  await cron(env);
  assert.equal(calls.length,4);
  assert.ok(calls.every(c=>!("message_thread_id" in c.body)));
});

test("cron and owner publications target only approved General and cache settings per invocation", async t => {
  const {env,db,calls,send,reads} = fixture(t);
  delete env.COMMUNITY_CHAT_ID;
  db.set("config:community_chat_id","-10");
  env.COMMUNITY_UTC_OFFSET_MINUTES = "0";
  const now = new Date();
  env.PROMPT_POST_HOUR_LOCAL = env.HOLIDAY_POST_HOUR_LOCAL = String(now.getUTCHours());
  db.set("observances:custom",JSON.stringify({[now.toISOString().slice(0,10)]:{
    name:"Test", greeting:"Offline greeting", why:"Test only",
  }}));
  await cron(env);
  assert.equal(reads.filter(k=>k==="config:community_chat_id").length,1);
  assert.equal(reads.filter(k=>k==="config:timezone_offset").length,1);
  await cron(env);
  assert.equal(calls.length,2);
  await send("/announce example",dm);
  await send("/prompt example",dm,2);
  await send("/announce denied",thread(3),3);
  const publications = calls.filter(c=>!c.body.reply_parameters);
  assert.equal(publications.length,4);
  assert.ok(publications.every(c=>c.body.chat_id==="-10" && c.body.message_thread_id===3));
  db.delete("config:community_chat_id");
  await send("/prompt no destination",dm,4);
  assert.match(calls.at(-1).body.text,/not linked/);
});

test("official commands, aliases, help and keyboards agree", async t => {
  const {request,calls,send} = fixture(t);
  await request("/setup-webhook","POST",auth);
  const menu = calls.find(c=>c.method==="setMyCommands").body.commands;
  const expected = "start about community events earn grants bounties opportunities partner partnerships signal newsletter podcast radar news askradar today links rules forgetme help".split(" ");
  assert.deepEqual(menu.map(c=>c.command).sort(),expected.slice().sort());
  let id = 0;
  for (const command of expected) {
    await send("/"+command,{from:{id:100+id}},++id);
    const reply = calls.at(-1).body;
    assert.equal(reply.reply_parameters.message_id,7);
    if (command==="events") {
      assert.equal(reply.reply_markup.inline_keyboard[0][0].url,"https://a36labs.com/events");
      assert.match(reply.text,/t\.me\/A36Global/);
      assert.match(reply.text,/a36signal\.substack\.com/);
    }
    if (["earn","grants","bounties","opportunities"].includes(command)) {
      assert.equal(reply.reply_markup.inline_keyboard[0][0].url,"https://earn.a36labs.com");
      assert.match(reply.text,/Each sponsor picks winners, approves submissions and handles payouts/);
    }
  }
  assert.equal(calls.filter(c=>c.method==="sendMessage").length,expected.length);
  for (const command of expected) assert.ok(calls.at(-1).body.text.includes("/"+command));
});

test("public and admin help and greeting replies have no em or en dashes", async t => {
  const {calls,send} = fixture(t);
  await send("/help", dm, 1);
  assert.match(calls.at(-1).body.text, /^Hey, I’m Milo\nHere’s what I can help with\n\n\/start · Meet Milo/);
  await send("/adminhelp", dm, 2);
  await send("/testholiday 12-25", dm, 3);
  await send("gm", {}, 4);
  assert.equal(calls.length, 4);
  for (const {body} of calls) assert.doesNotMatch(body.text, /[\u2013\u2014]/u);
});

test("deterministic questions use official sources with no live claims", async t => {
  const {calls,send,env} = fixture(t);
  env.INTERACTIVE_AI_ENABLED = "true";
  let id = 0;
  for (const [text,expected] of [
    ["What is the A36 ecosystem?","founders, developers, investors"],
    ["Where are the next hackathons?","https://a36labs.com/events"],
    ["Any meetups this week?","https://a36labs.com/events"],
    ["How do milestone-based grants work?","https://earn.a36labs.com"],
    ["Who approves submissions and payouts?","Each sponsor picks winners, approves submissions and handles payouts"],
    ["How can we collaborate with A36?","partnerships@a36labs.com"],
    ["What’s the latest funding news?","https://t.me/A36Global/2973"],
    ["Where is the A36 newsletter?","https://a36signal.substack.com"],
    ["Where can I find Base Layer?","https://www.youtube.com/@a36labs"],
    ["How do I join the Telegram community?","https://t.me/A36Global"],
    ["What is A36’s account on X?","https://x.com/A36Labs"],
  ]) {
    await send(text,{from:{id:100+id}},++id);
    assert.equal(calls.length,id,text);
    assert.ok(calls.at(-1).body.text.includes(expected),text);
  }
  assert.ok(calls.every(c=>c.method==="sendMessage"));
});

test("burst suppression covers aliases while erasure and owner controls remain available", async t => {
  const {send,calls,db,deletes,writes} = fixture(t);
  await send("/earn");
  await send("/grants",{},2);
  await send("Any bounties?",{},3);
  assert.equal(calls.length,1);
  assert.equal(writes.length,1);
  await send("/forgetme",{},4);
  await send("/forgetme",{},5);
  await send("/forgetme",thread(77),6);
  assert.equal(deletes.length,6);
  assert.equal(calls.length,3);
  await send("/pause",dm,7);
  assert.equal(db.get("config:paused"),"true");
  await send("/forgetme",{},8);
  assert.equal(deletes.length,8);
});

test("irrelevant chatter and foreign bot commands consume no persistent writes", async t => {
  const {send,writes,calls,reads} = fixture(t);
  let id = 0;
  for (const text of ["I enjoyed the A36 meetup","I saw the latest update","coffee later","/events@someoneelse","/unknown"]) {
    await send(text,{},++id);
  }
  assert.equal(writes.length+calls.length,0);
  assert.equal(reads.length,0);
});

test("repository sources contain no retired event provider or old opportunity URL", () => {
  const files = [
    "worker.js", "news.js", "topics.js", "knowledge.js", "worker.test.js",
    "coordination-integration.mjs", "package.json", "wrangler.jsonc", "wrangler.staging.example.jsonc",
    "AGENTS.md", "README.md", "SECURITY.md", "SECURITY-REVIEW.md",
    "CODE_OF_CONDUCT.md", "CONTRIBUTING.md", "LICENSE", "NOTICE", ".gitignore",
    ".github/ISSUE_TEMPLATE/bug_report.yml", ".github/ISSUE_TEMPLATE/feature_request.yml",
    ".github/PULL_REQUEST_TEMPLATE.md",
  ];
  const retired = ["lu"+"ma", "a36labs.com"+"/earn"];
  for (const path of files) {
    const content = readFileSync(path,"utf8").toLowerCase();
    assert.ok(retired.every(value=>!content.includes(value)),path);
  }
});

test("unlinked and foreign destinations cannot receive threaded answers or posts", async t => {
  const {send,calls,env,db} = fixture(t);
  await send("/events",{chat:{type:"supergroup",id:-11},...thread(5)});
  assert.deepEqual(calls.map(c=>c.method),["leaveChat"]);
  delete env.COMMUNITY_CHAT_ID;
  await send("/events",thread(5),2);
  await send("/chatid",{...admin,...thread(88)},3);
  assert.equal(db.has("config:community_chat_id"),false);
  await send("/announce test",dm,4);
  assert.equal(calls.length,2);
  assert.equal(calls.at(-1).body.chat_id,42);
  assert.match(calls.at(-1).body.text,/not linked/);
});

const newsTime = 1800000000;
function story(n=1) {
  return {id:String(n).padStart(64,"0"),published:newsTime,expires_at:newsTime+50400,
    changed_at:newsTime,headline:"<Acme> ships @acme/sdk",summary:"New release & examples",
    category:"Open Source & DevTools",source:"Public Journal",url:"https://journal.example/story/"+n,
    verification:"single-source",independently_verified:false,update_kind:null,correction:false};
}
function reviewedStory(generatedAt) {
  return {...story(), published:generatedAt-3600, changed_at:generatedAt,
    expires_at:generatedAt, headline:"Open source governance",
    summary:"A report on open source. | Credit: Example Author; Diff | Changes: Summarized. | Rights: CC BY-SA 4.0 (source and Radar adaptation) (https://creativecommons.org/licenses/by-sa/4.0/)",
    source:"Wikimedia Diff", url:"https://diff.wikimedia.org/example"};
}
function newsFixture(t) {
  const f=fixture(t);
  t.mock.method(Date,"now",()=>newsTime*1000);
  const data={version:1,generated_at:newsTime,stories:[story()]};
  const requests=[];
  Object.assign(f.env,{NEWS_READ_ENABLED:"true",TOPIC_RADAR_ID:"17",INTERACTIVE_AI_ENABLED:"true",
    NEWS_READER:{fetch(url,init) {
      requests.push({url,init});
      return Response.json(data);
    }}});
  return {...f,data,requests};
}

test("news stays official when disabled, /radar and ordinary questions never request stories",async t=>{
  const {env,requests,send,calls}=newsFixture(t);
  for (const [i,flag] of [undefined,"false",true].entries()) {
    env.NEWS_READ_ENABLED=flag;
    await send("/news",dm,i);
  }
  env.NEWS_READ_ENABLED="true";
  await send("/radar",dm,4);
  await send("Any funding news?",{from:{id:33}},5);
  assert.equal(requests.length,0);
  assert.equal(calls.length,5);
  assert.ok(calls.every(c=>c.body.text===calls[0].body.text && c.body.text.includes("https://t.me/A36Global/2973") && c.body.text.includes("https://discord.gg/QBcFM6vNZH")));
});

test("news respects authentication, community, pause, topic and owner gates",async t=>{
  const {db,requests,send,calls,post}=newsFixture(t);
  await post({update_id:0},"bad");
  await send("/news",{chat:{type:"supergroup",id:-11}});
  await send("/news",thread(99),2);
  await send("/news",thread(5),3);
  await send("/news",{chat:{type:"private",id:9}},4);
  db.set("config:paused","true");
  await send("/news",thread(17),5);
  assert.equal(requests.length,0);
  assert.deepEqual(calls.map(c=>c.method),["leaveChat"]);
});

test("fixed private GET, deterministic threaded replies, no AI, followup or personal data",async t=>{
  const {requests,send,calls,data,db,reads}=newsFixture(t);
  data.stories.push({...story(2),update_kind:"corrected",correction:true},
    {...story(3),update_kind:"developing",verification:"multiple reports, independence unknown"});
  await send("/news@testbot private argument",thread(17));
  await send("/news",thread(17),2);
  await send("/radar",thread(17),3);
  await send("/news",dm,4);
  await send("/news",dm,4);
  await send("/news",thread(3),5);
  assert.equal(requests.length,3);
  for (const {url,init} of requests) {
    assert.equal(url,"https://a36-news-reader/v1/news/recent");
    assert.deepEqual(Object.keys(init).sort(),["method","redirect","signal"]);
    assert.equal(init.method,"GET");
    assert.equal(init.redirect,"manual");
  }
  assert.deepEqual(calls.map(c=>c.body.message_thread_id),[17,undefined,3]);
  for (const {body,method} of calls) {
    assert.equal(method,"sendMessage");
    assert.equal(body.link_preview_options.is_disabled,true);
    assert.equal(body.parse_mode,undefined);
    assert.match(body.text,/2027-01-15 08:00:00 UTC/);
    assert.match(body.text,/Correction · <Acme>/);
    assert.match(body.text,/developing · <Acme>/);
    assert.match(body.text,/Public Journal · single-source/);
    assert.match(body.text,/multiple reports, independence unknown/);
    for(const r of data.stories) assert.ok(body.text.includes(r.url));
    assert.ok(!body.text.includes("private argument"));
  }
  assert.ok([...db.keys()].every(k=>k.startsWith("telegram:update:")));
  assert.ok(!reads.some(k=>/context|followup|usage:ai/.test(k)));
});

test("missing or failing reader never uses public fetch",async t=>{
  const {env,send,calls}=newsFixture(t);
  const bindings=[null,{}, {fetch:()=>{throw new Error("sensitive-marker");}},
    {fetch:()=>Response.json({error:"sync_unavailable"},{status:503})}];
  for(const [i,binding] of bindings.entries()){
    env.NEWS_READER=binding;
    await send("/news",dm,i);
  }
  assert.equal(calls.length,bindings.length);
  assert.ok(calls.every(c=>c.method==="sendMessage" && /unavailable.*\n.*t\.me\/A36Global\/2973/.test(c.body.text)));
});

test("fresh empty, inclusive expiry and 45-minute freshness boundary",async t=>{
  const {send,calls,data}=newsFixture(t);
  data.generated_at=newsTime-2699;
  data.stories=[];
  await send("/news",dm,1);
  assert.match(calls.at(-1).body.text,/No recent stories/);
  const row={...story(),published:newsTime-50400,expires_at:newsTime,changed_at:data.generated_at};
  data.stories=[row];
  await send("/news",dm,2);
  assert.ok(calls.at(-1).body.text.includes(row.url));
  row.published--; row.expires_at--;
  await send("/news",dm,3);
  assert.match(calls.at(-1).body.text,/unavailable/);
  data.stories=[];
  data.generated_at--;
  await send("/news",dm,4);
  assert.match(calls.at(-1).body.text,/unavailable/);
});

test("news and Ask Radar preserve reviewed attribution and the shorter inclusive expiry",async t=>{
  const {send,calls,env,data}=newsFixture(t);
  const row=reviewedStory(newsTime);
  data.stories=[row];
  env.ASK_RADAR_ENABLED="true";
  for(const [index,command] of ["/news","/askradar governance"].entries()){
    await send(command,dm,index+1);
    assert.ok(calls.at(-1).body.text.includes(row.summary));
    assert.ok(calls.at(-1).body.text.includes(row.url));
  }
  t.mock.method(Date,"now",()=>(newsTime+1)*1000);
  await send("/news",dm,3);
  assert.match(calls.at(-1).body.text,/unavailable/);
});

test("reviewed copy requires the source's exact licence, credit and expiry bounds",async t=>{
  const {send,calls,data}=newsFixture(t);
  const row=reviewedStory(newsTime);
  const invalid=[
    {summary:row.summary.replace("creativecommons.org","example.org")},
    {summary:row.summary.replace("BY-SA","BY")},
    {summary:row.summary.replace("Example Author; Diff","Example Author; Unknown")},
    {summary:row.summary.replace("Changes: Summarized.","Changes: ")},
    {summary:"Short expiry without a review notice"},
    {source:"Other Publisher"},
    {published:newsTime+1},
    {expires_at:row.published+50401},
  ];
  for(const [index,patch] of invalid.entries()){
    data.stories=[{...row,...patch}];
    await send("/news",dm,index+1);
    assert.match(calls.at(-1).body.text,/unavailable/);
  }
});

test("invalid story or generation rejects the whole response",async t=>{
  const {send,env,calls,data}=newsFixture(t);
  const invalid=[{...data,version:2},{...data,generated_at:newsTime+1},{...data,policy:[]},
    {...data,stories:[story(),story()]},{...data,stories:[story(2),story()]},
    {...data,stories:[1,2,3,4].map(story)}];
  for(const patch of [{url:"http://journal.example/x"},{url:"https://journal.example/%40secret"},
    {url:"https://journal.example/token%3Dx"},{source:"private@example.org"},{summary:"token=private"},
    {headline:"bad\ntext"},{row_digest:"hidden"},{category:"unknown"},{published:newsTime+301},
    {changed_at:newsTime+1},{independently_verified:true},{correction:true},{verification:"confirmed"}]){
    invalid.push({...data,stories:[story(),{...story(2),...patch}]});
  }
  for(const [i,bad] of invalid.entries()){
    env.NEWS_READER.fetch=()=>Response.json(bad);
    await send("/news",dm,i);
    assert.match(calls.at(-1).body.text,/unavailable/);
  }
});

test("malformed, duplicate-key and oversized streamed news responses are rejected",async t=>{
  const {env,send,calls,data}=newsFixture(t);
  const headers={"Content-Type":"application/json"};
  const raw=JSON.stringify(data);
  const cases=[new Response(raw),new Response("{",{headers}),new Response(Uint8Array.of(255),{headers}),
    new Response(null,{status:302,headers:{Location:"https://redirect.example"}}),
    new Response(raw.replace('{"version"', '{"version":2,"version"'),{headers}),
    new Response(raw,{headers:{...headers,"Content-Length":"32769"}}),
    new Response(new ReadableStream({pull(c){c.enqueue(new Uint8Array(8192));}}),{headers})];
  for(const [i,response] of cases.entries()){
    env.NEWS_READER.fetch=()=>response;
    await send("/news",dm,i);
    assert.match(calls.at(-1).body.text,/unavailable/);
  }
});

test("timeout covers stalled body reading and aborts binding",async t=>{
  const {env,send,calls}=newsFixture(t);
  let signal;
  env.NEWS_READER.fetch=(_,init)=>{
    signal=init.signal;
    return new Response(new ReadableStream({}),{headers:{"content-type":"application/json"}});
  };
  await send("/news",dm);
  assert.ok(signal.aborted);
  assert.match(calls[0].body.text,/unavailable/);
});

test("Telegram budget preserves complete links and discloses omitted stories",async t=>{
  const {data,send,calls}=newsFixture(t);
  data.stories=[1,2,3].map(i=>({...story(i),url:story(i).url+"a".repeat(1450)}));
  await send("/news",dm);
  const {text}=calls[0].body;
  assert.ok(text.length<=3900);
  assert.match(text,/Showing 2 of 3/);
  assert.ok(text.includes(data.stories[1].url));
  assert.ok(!text.includes(story(3).url));
});

const hourMs = 3600000;
const start = Date.UTC(2027,0,15,9);
const slotKey = "news:briefing:v1:" + start/(3*hourMs);

function briefingFixture(t) {
  const f = fixture(t);
  const {env,db,calls} = f;
  const clock = {now:start};
  t.mock.method(Date,"now",()=>clock.now);
  db.set("config:daily_enabled","false");
  db.set("config:holidays_enabled","false");
  const data = {version:1, generated_at:start/1000, stories:[story()]};
  const requests = [];
  Object.assign(env, {NEWS_READ_ENABLED:"true", NEWS_BRIEFINGS_ENABLED:"true",
    INTERACTIVE_AI_ENABLED:"true", NEWS_READER:{fetch(url,init) {
      requests.push({url,init});
      return Response.json(data);
    }}});
  const transport = {respond:body=>Response.json({ok:true,result:{message_id:17,chat:{id:-10},message_thread_id:body.message_thread_id}})};
  globalThis.fetch.mock.mockImplementation(async (url,options)=>{
    const body = JSON.parse(options.body);
    calls.push({url,method:url.split("/").pop(),body,redirect:options.redirect});
    return transport.respond(body);
  });
  async function tick(scheduledTime=clock.now) {
    const work = [];
    await worker.scheduled({scheduledTime,cron:"30 * * * *"},env,{waitUntil:p=>work.push(p)});
    await Promise.all(work);
  }
  function advance(ms=3*hourMs) {
    clock.now += ms;
    data.generated_at = Math.floor(clock.now/1000);
  }
  return {...f,data,requests,clock,tick,advance,transport};
}

test("briefings require both literal flags, binding, linked group, KV and Telegram",async t=>{
  const {env,tick,calls,requests,writes}=briefingFixture(t);
  for (const [key,value] of [["NEWS_BRIEFINGS_ENABLED",undefined],["NEWS_BRIEFINGS_ENABLED",true],
    ["NEWS_BRIEFINGS_ENABLED","false"],["NEWS_READ_ENABLED","false"],["NEWS_READER",{}],
    ["NEWS_READER",undefined],["TELEGRAM_BOT_TOKEN",""],["MILO_KV",null],
    ["COMMUNITY_CHAT_ID","42"],["COMMUNITY_CHAT_ID",undefined]]) {
    const old=env[key];
    env[key]=value;
    await tick();
    env[key]=old;
  }
  assert.equal(requests.length+calls.length+writes.length,0);
});

test("pause and invalid or duplicated General topics prevent even reader calls",async t=>{
  const {env,db,tick,requests,calls}=briefingFixture(t);
  db.set("config:paused","true");
  await tick();
  db.delete("config:paused");
  for (const value of [undefined,"5","-3","0","bad"]) {
    env.TOPIC_GENERAL_ID=value;
    await tick();
  }
  assert.equal(requests.length+calls.length,0);
});

test("UTC eligibility uses scheduled time, first hour only and no backfill",async t=>{
  const {tick,requests,calls,clock,advance,data}=briefingFixture(t);
  for (const time of [null,0,NaN,"0",start-1,start-3*hourMs,start+1]) await tick(time);
  assert.equal(requests.length,0);
  await tick(start);
  assert.equal(calls.length,1);
  advance(hourMs);
  await tick();
  advance(2*hourMs-1);
  await tick();
  assert.equal(requests.length,1);
  advance(1);
  await tick(start+1800000);
  assert.equal(requests.length,1);
  data.stories=[story(2)];
  await tick(clock.now);
  assert.equal(calls.length,2);
});

test("hourly :30 trigger, repeated and concurrent events share one attempt",async t=>{
  const {env,advance,tick,requests,calls,db,reads,writes,data}=briefingFixture(t);
  advance(1800000);
  const row=reviewedStory(data.generated_at);
  row.headline += " \u2014 a closer look";
  data.stories=[row];
  await Promise.all(Array.from({length:8},()=>tick()));
  await tick();
  env.MILO_KV={...env.MILO_KV}; // simulate another isolate seeing the persisted reservation
  await tick();
  assert.equal(requests.length,1);
  assert.equal(requests[0].url,"https://a36-news-reader/v1/news/recent");
  assert.equal(requests[0].init.body,undefined);
  assert.deepEqual(calls.map(c=>c.method),["sendMessage"]);
  const {body}=calls[0];
  assert.equal(body.chat_id,"-10");
  assert.equal(body.message_thread_id,3);
  assert.equal(body.link_preview_options.is_disabled,true);
  assert.ok(!body.parse_mode && !body.reply_parameters);
  assert.match(body.text,/Selected news · Synced 2027-01-15 09:30:00 UTC/);
  assert.match(body.text,/Wikimedia Diff · single-source/);
  assert.ok(body.text.split("\n").includes(row.headline));
  assert.ok(body.text.includes(row.summary));
  assert.ok(body.text.includes(row.url));
  const {attempt,items}=JSON.parse(db.get(slotKey));
  assert.deepEqual(items,[[row.id,row.changed_at]]);
  assert.equal(db.get(slotKey+":outcome"),attempt+":confirmed");
  assert.equal(writes.length,2);
  assert.ok(writes.every(w=>w.expirationTtl===108000));
  assert.ok(!reads.some(key=>/context|followup|usage:ai/.test(key)));
  assert.ok([...db.keys()].every(k=>k.startsWith("config:") || k.startsWith("news:briefing:v1:")));
  assert.doesNotMatch(JSON.stringify([...db.values()]),/Acme|Journal|https|chat_id|message_id/);
});

test("atomic claims fence independent stale KV readers",async t=>{
  const {env,tick,calls}=briefingFixture(t);
  await tick();
  env.MILO_KV={...env.MILO_KV,get:async key=>key.startsWith("config:")?"false":null};
  await tick();
  assert.equal(calls.length,1); // one window grant despite a missing KV marker
});

test("unchanged revisions stay suppressed and newer updates and corrections qualify",async t=>{
  const {advance,tick,calls,data}=briefingFixture(t);
  await tick();
  advance();
  await tick();
  assert.equal(calls.length,1);
  advance();
  Object.assign(data.stories[0],{changed_at:data.generated_at,update_kind:"updated",summary:"Updated funding terms"});
  await tick();
  advance();
  Object.assign(data.stories[0],{changed_at:data.generated_at,update_kind:"correction",correction:true,
    verification:"multiple reports, independence unknown"});
  await tick();
  assert.equal(calls.length,3);
  assert.match(calls[1].body.text,/updated · .*Acme/);
  assert.match(calls[2].body.text,/Correction · .*Acme/);
  assert.match(calls[2].body.text,/multiple reports, independence unknown/);
});

test("invalid, empty, unavailable and expired snapshots are silent",async t=>{
  const {env,tick,calls,advance,data,writes}=briefingFixture(t);
  for(const response of [
    ()=>Response.json({...data,stories:[]}), ()=>Response.json({...data,generated_at:data.generated_at-2700}),
    ()=>Response.json({...data,stories:[{...story(),correction:true}]}),
    ()=>Response.json({},{status:503}), ()=>{throw new Error("sensitive-marker");},
    ()=>Response.json(data),
  ]) {
    env.NEWS_READER.fetch=response;
    await tick();
    advance();
  }
  assert.equal(calls.length+writes.length,0);
});

test("definitive rejection closes its slot and permits later selection",async t=>{
  const {tick,advance,db,calls,transport}=briefingFixture(t);
  const success=transport.respond;
  transport.respond=()=>Response.json({ok:false,error_code:429},{status:429});
  await tick();
  await tick();
  assert.match(db.get(slotKey+":outcome"),/:failed$/);
  transport.respond=success;
  advance();
  await tick();
  assert.equal(calls.length,2);
  assert.match(db.get("news:briefing:v1:"+(start/(3*hourMs)+1)+":outcome"),/:confirmed$/);
});

test("ambiguous sends remain held following timeout, server failure or invalid receipt",async t=>{
  const {tick,advance,db,calls,transport,data,clock}=briefingFixture(t);
  let index=0;
  for(const respond of [()=>{throw new Error("sensitive-marker");},
    ()=>Response.json({ok:false,error_code:500},{status:500}),()=>Response.json({ok:true,result:{}})]) {
    const slot=Math.floor(clock.now/(3*hourMs));
    data.stories=[{...story(++index),published:data.generated_at,expires_at:data.generated_at+50400}];
    transport.respond=respond;
    await tick();
    assert.match(db.get("news:briefing:v1:"+slot+":outcome"),/:ambiguous$/);
    await tick();
    advance();
    await tick();
    assert.equal(calls.length,index);
    advance();
  }
});

test("lost outcome write leaves a hold and failed reservation prevents sending",async t=>{
  const {env,tick,advance,db,calls,data}=briefingFixture(t);
  const put=env.MILO_KV.put;
  env.MILO_KV.put=(k,...args)=>{if(k.endsWith(":outcome")) throw new Error();return put(k,...args);};
  await tick();
  assert.ok(db.has(slotKey));
  assert.equal(db.has(slotKey+":outcome"),false);
  advance();
  await tick();
  assert.equal(calls.length,1);
  advance();
  data.stories=[story(2)];
  env.MILO_KV.put=async()=>{throw new Error();};
  await tick();
  assert.equal(calls.length,1);
});

test("only complete included stories get delivery state, default General omits thread",async t=>{
  const {env,data,tick,db,calls,advance}=briefingFixture(t);
  env.TOPIC_GENERAL_ID="default";
  data.stories=[1,2,3].map(n=>({...story(n),url:story(n).url+"a".repeat(1450)}));
  await tick();
  const {body}=calls[0];
  assert.ok(body.text.length<=3900 && !("message_thread_id" in body));
  assert.ok(body.text.includes(data.stories[1].url));
  assert.ok(!body.text.includes(story(3).url));
  assert.deepEqual(JSON.parse(db.get(slotKey)).items.map(([id])=>id),[story(1).id,story(2).id]);
  advance();
  await tick();
  assert.ok(calls[1].body.text.includes(data.stories[2].url));
  assert.ok(!calls[1].body.text.includes(story(1).url));
});

test("community relink or pause during retrieval prevents a send",async t=>{
  const {env,db,tick,advance,calls}=briefingFixture(t);
  delete env.COMMUNITY_CHAT_ID;
  db.set("config:community_chat_id","-10");
  const fetch=env.NEWS_READER.fetch;
  env.NEWS_READER.fetch=(...args)=>{db.set("config:community_chat_id","-11");return fetch(...args);};
  await tick();
  advance();
  env.NEWS_READER.fetch=(...args)=>{db.set("config:paused","true");return fetch(...args);};
  await tick();
  assert.equal(calls.length,0);
});

test("briefings coexist with daily prompt and do not change /news or /radar",async t=>{
  const {env,db,tick,calls,requests,send}=briefingFixture(t);
  db.set("config:daily_enabled","true");
  env.COMMUNITY_UTC_OFFSET_MINUTES="0";
  env.PROMPT_POST_HOUR_LOCAL=String(new Date(start).getUTCHours());
  await tick();
  await tick();
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>c.body.message_thread_id===3));
  await send("/news",dm);
  await send("/radar",dm,2);
  assert.equal(requests.length,2);
  assert.match(calls[2].body.text,/A36 Radar · Synced/);
  assert.match(calls[3].body.text,/Telegram Radar|Follow Radar on Telegram/);
  assert.ok(calls.every(c=>c.method==="sendMessage"));
});

test("expiry while reserving skips Telegram and leaves an explicit skipped outcome",async t=>{
  const {env,clock,data,tick,calls,db}=briefingFixture(t);
  data.stories=[reviewedStory(data.generated_at)];
  const put=env.MILO_KV.put;
  env.MILO_KV.put=async (...args)=>{
    await put(...args);
    clock.now+=1000;
  };
  await tick();
  assert.match(db.get(slotKey+":outcome"),/:skipped$/);
  assert.equal(calls.length,0);
});

test("corrupt history fails closed and mismatched failure receipt cannot release an ambiguous attempt",async t=>{
  const {db,tick,advance,calls,transport}=briefingFixture(t);
  transport.respond=()=>Response.json({ok:true,result:{message_id:17,chat:{id:-10},message_thread_id:5}});
  await tick();
  assert.match(db.get(slotKey+":outcome"),/:ambiguous$/);
  db.set(slotKey+":outcome","other:failed");
  advance();
  await tick();
  db.set(slotKey,"broken");
  advance();
  await tick();
  assert.equal(calls.length,1);
});

function askFixture(t) {
  const f = newsFixture(t);
  f.env.ASK_RADAR_ENABLED = "true";
  return f;
}

test("Ask Radar requires both opt-ins and a private binding", async t=>{
  const {env,send,calls,requests}=newsFixture(t);
  await send("/askradar acme",dm);
  env.ASK_RADAR_ENABLED=true;
  await send("/askradar acme",dm,2);
  env.ASK_RADAR_ENABLED="true";
  env.NEWS_READ_ENABLED="false";
  await send("/askradar acme",dm,3);
  env.NEWS_READ_ENABLED="true";
  delete env.NEWS_READER;
  await send("/askradar acme",dm,4);
  assert.equal(requests.length,0);
  assert.equal(calls.length,4);
  assert.ok(calls.every(c=>c.method==="sendMessage" && /unavailable.*\n.*t\.me\/A36Global\/2973/.test(c.body.text)));
});

test("Ask Radar empty or unsupported arguments return usage locally",async t=>{
  const {send,calls,requests}=askFixture(t);
  let id=0;
  for (const query of ["","one two three four","%","*","foo_bar","' OR 1=1","https://example.com",
    "Acme acme","42","@private","a".repeat(33),"a"+" ".repeat(200)+"b","foo\nbar"]) {
    await send("/askradar "+query,dm,++id);
    assert.match(calls.at(-1).body.text,/Use \/askradar/);
  }
  assert.equal(requests.length,0);
  assert.equal(calls.length,id);
});

test("Ask Radar posts only normalized keywords, no user data, AI or follow-up state",async t=>{
  const {send,requests,data,calls,db,logs,reads}=askFixture(t);
  Object.assign(data.stories[0],{headline:"Café 東京 <Acme>",correction:true,update_kind:"corrected",
    verification:"multiple reports, independence unknown"});
  await send("/askradar@testbot Cafe\u0301   東京 ACME",thread(17));
  await send("/askradar ACME",dm,2);
  assert.equal(requests.length,2);
  const {url,init}=requests[0];
  assert.equal(url,"https://a36-news-reader/v1/news/search");
  assert.deepEqual(Object.keys(init).sort(),["body","headers","method","redirect","signal"]);
  assert.equal(init.method,"POST");
  assert.equal(init.redirect,"manual");
  assert.deepEqual(init.headers,{"Content-Type":"application/json"});
  assert.equal(init.body,JSON.stringify({terms:["café","東京","acme"]}));
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>c.method==="sendMessage"));
  const {body}=calls[0];
  assert.equal(body.message_thread_id,17);
  assert.equal(body.link_preview_options.is_disabled,true);
  assert.equal(body.parse_mode,undefined);
  assert.match(body.text,/Correction · Café 東京 <Acme>/);
  assert.match(body.text,/Public Journal · multiple reports, independence unknown/);
  assert.match(body.text,/2027-01-15 08:00:00 UTC/);
  assert.ok(body.text.includes(story().summary) && body.text.includes(story().url));
  assert.deepEqual([...db.keys()],["telegram:update:1","telegram:update:2"]);
  assert.ok([...db.values()].every(v=>v==="1"));
  assert.doesNotMatch(JSON.stringify([logs,reads]),/acme|東京|askradar|context|followup|usage:ai/i);
});

test("/news and /askradar render the same confirmed headline link after 14 hours",async t=>{
  const {send,requests,data,calls}=askFixture(t);
  const row=data.stories[0];
  row.published=newsTime-23*3600;
  row.expires_at=row.published+86400;
  await send("/news",dm,1);
  await send("/askradar acme",dm,2);
  assert.deepEqual(requests.map(r=>new URL(r.url).pathname),["/v1/news/recent","/v1/news/search"]);
  assert.equal(calls.length,2);
  const expected=[row.headline,row.summary,row.category+" · "+row.source,row.url].join("\n");
  for (const {body} of calls) {
    assert.ok(body.text.endsWith(expected));
    assert.equal(body.text.match(/https:\/\//g).length,1);
    assert.equal(body.link_preview_options.is_disabled,true);
  }
});

test("briefings suppress an older confirmed headline link across more than five windows",async t=>{
  const {data,tick,calls,advance}=briefingFixture(t);
  const row=data.stories[0];
  row.expires_at=row.published+86400;
  await tick();
  assert.match(calls[0].body.text,/<Acme> ships @acme\/sdk/);
  advance(6*3*hourMs);
  await tick();
  assert.equal(calls.length,1);
});

test("Ask Radar respects webhook, owner, link, topic, pause and bot guards",async t=>{
  const {env,post,send,requests,calls,db}=askFixture(t);
  await post({update_id:0},"bad");
  const text="/askradar acme";
  await send(text,{chat:{type:"supergroup",id:-11}});
  await send(text,thread(5),2);
  await send(text,thread(77),3);
  await send(text,{chat:{type:"private",id:9}},4);
  await send("/askradar@otherbot acme",{},5);
  db.set("config:paused","true");
  await send(text,thread(17),6);
  db.delete("config:paused");
  delete env.COMMUNITY_CHAT_ID;
  await send(text,thread(3),7);
  assert.equal(requests.length,0);
  assert.deepEqual(calls.map(c=>c.method),["leaveChat"]);
});

test("Ask Radar suppresses concurrent duplicates and shares Radar cooldown",async t=>{
  const {send,calls,requests}=askFixture(t);
  await Promise.all([send("/askradar acme",thread(3)),send("/askradar acme",thread(3))]);
  await send("/askradar journal",thread(3),2);
  await send("/news",thread(3),3);
  await send("/radar",thread(3),4);
  await send("/askradar acme",dm,5);
  await send("/askradar acme",dm,5);
  assert.equal(requests.length,2);
  assert.equal(calls.length,2);
});

test("search validates relevance and ranked order without relaxing recent news ordering",async t=>{
  const {send,data,calls}=askFixture(t);
  const old={...story(2),published:newsTime-60,expires_at:newsTime-60+50400};
  const weak={...story(1),headline:"Another release",summary:"Acme"};
  data.stories=[old,weak];
  await send("/askradar acme",dm,1);
  const text=calls[0].body.text;
  assert.ok(text.includes(old.url) && text.indexOf(old.url)<text.indexOf(weak.url));
  await send("/news",dm,2);
  assert.match(calls[1].body.text,/unavailable/);
  data.stories=[weak,old];
  await send("/askradar acme",dm,3);
  await send("/askradar unrelated",dm,4);
  assert.ok(calls.slice(2).every(c=>c.body.text.includes("unavailable")));
});

test("Ask Radar distinguishes fresh no-match from stale, failed or malformed results",async t=>{
  const {env,send,calls,data}=askFixture(t);
  env.NEWS_READER.fetch=()=>Response.json({...data,stories:[]});
  await send("/askradar acme",dm);
  assert.match(calls[0].body.text,/Nothing in Radar’s recent coverage matches those keywords/);
  const failures=[
    ()=>Response.json({...data,generated_at:newsTime-2700,stories:[]}),
    ()=>Response.json({...data,stories:[{...story(),published:newsTime-50401,expires_at:newsTime-1}]}),
    ()=>Response.json({...data,unexpected:true}), ()=>Response.json({},{status:503}),
    ()=>new Response("{",{headers:{"Content-Type":"application/json"}}),
    ()=>new Response("x".repeat(32769),{headers:{"Content-Type":"application/json"}}),
    ()=>{throw new Error("sensitive-marker");},
  ];
  for(const [i,fail] of failures.entries()){
    env.NEWS_READER.fetch=fail;
    await send("/askradar acme",dm,i+2);
    assert.match(calls.at(-1).body.text,/unavailable.*\n.*t\.me\/A36Global\/2973/);
  }
  assert.equal(calls.length,failures.length+1);
});

test("Ask Radar timeout aborts without public network fallback",async t=>{
  const {env,send,calls}=askFixture(t);
  let signal;
  env.NEWS_READER.fetch=(_,init)=>{signal=init.signal;return new Promise(()=>{});};
  await send("/askradar acme",dm);
  assert.ok(signal.aborted);
  assert.deepEqual(calls.map(c=>c.method),["sendMessage"]);
  assert.match(calls[0].body.text,/unavailable/);
});

test("Ask Radar fits complete ranked results and source URLs in one Telegram message",async t=>{
  const {data,send,calls}=askFixture(t);
  data.stories=[1,2,3].map(n=>({...story(n),url:story(n).url+"a".repeat(1450)}));
  await send("/askradar acme",dm);
  const {text}=calls[0].body;
  assert.ok(text.length<=3900);
  assert.match(text,/Showing 2 of 3/);
  assert.ok(text.includes(data.stories[0].url) && text.includes(data.stories[1].url));
  assert.ok(!text.includes(story(3).url));
});

test("briefing requires exact topic and bounded provider evidence",async t=>{
  const {tick,db,transport}=briefingFixture(t);
  transport.respond=()=>Response.json({ok:true,result:{message_id:17,chat:{id:-10}}});
  await tick();
  assert.match(db.get(slotKey+":outcome"),/:ambiguous$/);
});

test("oversize Telegram bodies leave the briefing on hold",async t=>{
  const {tick,db,transport}=briefingFixture(t);
  transport.respond=()=>Response.json({ok:true,padding:"x".repeat(262145),
    result:{message_id:17,chat:{id:-10},message_thread_id:3}});
  await tick();
  assert.match(db.get(slotKey+":outcome"),/:ambiguous$/);
});

test("concurrent isolates and restarts cannot repeat owner publication or settings",async t=>{
  const {env,calls,db}=fixture(t);
  let pauses=0;
  const write=env.MILO_KV.put;
  const stale={...env,MILO_KV:{...env.MILO_KV,
    get:async k=>k.startsWith("telegram:update:")?null:db.get(k)??null,
    put:async(...args)=>{if(args[0]==="config:paused")pauses++;await write(...args);}}};
  async function dispatch(i,id,text){
    const other=(await import("./worker.js?isolate="+i)).default;
    const work=[];
    const response=await other.fetch(new Request("https://other.example/webhook",{
      method:"POST", headers:{"Content-Type":"application/json","X-Telegram-Bot-Api-Secret-Token":"test_only"},
      body:JSON.stringify({update_id:id,message:{message_id:7,text,...dm}})}),stale,{waitUntil:p=>work.push(p)});
    assert.equal(response.status,200);
    await Promise.all(work);
  }
  for(const [id,text] of [[701,"/announce launch"],[702,"/pause"]]){
    await Promise.all([dispatch(1,id,text),dispatch(2,id,text)]);
    await dispatch(3,id,text);
  }
  assert.equal(pauses,1);
  assert.equal(calls.filter(c=>c.body.chat_id==="-10").length,1);
});

test("missing coordinator or lost response cannot authorize an administrative retry",async t=>{
  const {env,send,calls}=fixture(t);
  const ns=env.MILO_CLAIMS;
  delete env.MILO_CLAIMS;
  await send("/announce no binding",dm,701);
  env.MILO_CLAIMS={...ns,get:()=>({fetch:async(...args)=>{
    await ns.get().fetch(...args);throw Error("lost grant");
  }})};
  await send("/announce uncertain",dm,702);
  env.MILO_CLAIMS=ns;
  await send("/announce uncertain",dm,702);
  assert.equal(calls.length,0);
});

test("ambiguous briefing survives stale KV across windows and a coordinator restart",async t=>{
  const {env,tick,calls,advance,transport}=briefingFixture(t);
  transport.respond=()=>{throw Error("timeout")};
  await tick();
  advance();
  env.MILO_KV={...env.MILO_KV,get:async k=>k.startsWith("config:")?"false":null};
  await tick();
  assert.equal(calls.length,1);
});

test("owner diagnostics still work when consequential operations fail closed",async t=>{
  const {env,send,calls}=fixture(t);
  delete env.MILO_CLAIMS;
  await send("/whoami",dm,902);
  assert.match(calls.at(-1).body.text,/Admin verified/);
  await send("/pause",dm,903);
  assert.equal(calls.length,1);
});

test("atomic booking rejects simultaneous window claims and stale releases",async t=>{
  const ns=namespace(t);
  const story="a".repeat(64);
  const call=async(slot,attempt,rev,release=false)=>(await ns.get().fetch("https://claims.internal/reserve",{
    method:"POST",body:JSON.stringify({key:"news:briefing:v1:"+slot,attempt,items:[[story,rev]],release})
  })).status;
  const old=crypto.randomUUID(),current=crypto.randomUUID();
  const statuses=await Promise.all(Array.from({length:8},()=>call(3,old,1)));
  assert.equal(statuses.filter(s=>s===201).length,1);
  assert.equal(statuses.filter(s=>s===409).length,7);
  assert.equal(await call(4,current,2),201);
  await call(3,old,1,true);
  assert.equal(await call(5,crypto.randomUUID(),2),409);
});
