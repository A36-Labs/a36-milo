import { readdirSync, readFileSync } from "node:fs";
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
    COMMUNITY_CHAT_ID: "-10", TOPIC_GENERAL_ID: "3", TOPIC_EVENTS_ID: "5",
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
  const expected = "start about community events earn grants bounties opportunities partner partnerships signal newsletter podcast radar news today links rules forgetme help".split(" ");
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
      assert.match(reply.text,/Sponsors independently/);
    }
  }
  assert.equal(calls.filter(c=>c.method==="sendMessage").length,expected.length);
  for (const command of expected) assert.ok(calls.at(-1).body.text.includes("/"+command));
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
    ["Who approves submissions and payouts?","Sponsors independently"],
    ["How can we collaborate with A36?","partnerships@a36labs.com"],
    ["What’s the latest funding news?","https://t.me/A36Labs"],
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
  const files = readdirSync(".", {withFileTypes:true})
    .filter(entry => entry.isFile() && /\.(js|md|jsonc?|example)$|^(LICENSE|NOTICE|\.gitignore)$/.test(entry.name))
    .map(entry => entry.name);
  for (const entry of readdirSync(".github", {recursive:true,withFileTypes:true})) {
    if (entry.isFile()) files.push(entry.parentPath+"/"+entry.name);
  }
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
  assert.ok(calls.every(c=>c.body.text===calls[0].body.text && c.body.text.includes("https://t.me/A36Labs")));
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
  assert.ok(calls.every(c=>c.method==="sendMessage" && /unavailable.*\n.*t\.me\/A36Labs/.test(c.body.text)));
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
