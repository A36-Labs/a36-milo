import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

const management = "offline-test-credential-for-mock-requests";

function fixture(t) {
  const db = new Map(), calls = [], logs = [], writes = [], reads = [], deletes = [];
  const env = {
    BOT_USERNAME: "testbot", TELEGRAM_BOT_TOKEN: "stub", ADMIN_USER_ID: "42",
    TELEGRAM_WEBHOOK_SECRET: "test_only", MANAGEMENT_TOKEN: management,
    WEBHOOK_ORIGIN: "https://milo.example", GEMINI_API_KEY: "stub",
    COMMUNITY_CHAT_ID: "-10",
    MILO_KV: {
      async get(key) { reads.push(key); return db.get(key) ?? null; },
      async put(key, value, options) { writes.push(options); db.set(key, value); },
      async delete(key) { deletes.push(key); db.delete(key); },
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
  assert.match(calls[0].body.text,/luma.com/);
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
  db.set("config:holidays_enabled","false");
  env.COMMUNITY_UTC_OFFSET_MINUTES = "0";
  env.PROMPT_POST_HOUR_LOCAL = String(new Date().getUTCHours());
  for (let i=0;i<2;i++) await worker.scheduled({},env,{waitUntil:p=>t.work=p}).then(()=>t.work);
  assert.deepEqual(calls.map(c=>c.method),["sendMessage"]);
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
