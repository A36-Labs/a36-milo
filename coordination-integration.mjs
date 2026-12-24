import { createRequire } from "node:module";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const { Miniflare, convertV4MiniflareOptions } = createRequire(
  resolve(process.argv[2], "package.json"),
)("miniflare");
const path = mkdtempSync(resolve(tmpdir(), "coord-"));
const secret = randomUUID();
const attempts = [];
function worker(name) {
  return {
    name,
    modulesRoot: process.cwd(),
    modules: [
      {
        type: "ESModule",
        path: resolve("local-harness.js"),
        contents: `
import worker from './worker.js';
export {MiloClaims} from './worker.js';
export default {async fetch(req,env){const pending=[];const response=await worker.fetch(req,env,{waitUntil:p=>pending.push(p)});await Promise.all(pending);return response;}}
`,
      },
      ...["worker.js", "news.js", "knowledge.js", "topics.js", "greetings.js"].map((file) => ({
        type: "ESModule",
        path: resolve(file),
        contents: readFileSync(file, "utf8"),
      })),
    ],
    compatibilityDate: "2026-07-31",
    compatibilityFlags: ["fetch_redirect_error"],
    kvNamespaces: { MILO_KV: name + "-isolated-kv-" + Math.random().toString(36).slice(2) },
    durableObjects: {
      MILO_CLAIMS: { className: "MiloClaims", scriptName: "primary", useSQLite: true },
    },
    bindings: {
      TOPIC_GENERAL_ID: "3",
      COMMUNITY_CHAT_ID: "-10",
      BOT_USERNAME: "testbot",
      ADMIN_USER_ID: "42",
      TELEGRAM_WEBHOOK_SECRET: secret,
      TELEGRAM_BOT_TOKEN: "stub",
    },
    outboundService: async (req) => {
      assert.equal(req.url, "https://api.telegram.org/botstub/sendMessage");
      const body = await req.json();
      if (String(body.chat_id) === "-10") {
        attempts.push(body.message_thread_id);
        return new Response(null, { status: 500 });
      }
      return Response.json({ ok: true, result: { message_id: 2 } });
    },
  };
}
async function run(names) {
  const runtime = new Miniflare({
    ...convertV4MiniflareOptions({
      host: "127.0.0.1",
      port: 0,
      cf: false,
      workers: ["primary", "secondary"].map(worker),
    }),
    resourcePersistencePath: path,
  });
  try {
    await runtime.ready;
    await Promise.all(
      names.map(async (name) => {
        const bot = await runtime.getWorker(name);
        const response = await bot.fetch("https://local.invalid/webhook", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Telegram-Bot-Api-Secret-Token": secret,
          },
          body: JSON.stringify({
            update_id: 777,
            message: {
              text: "/announce synthetic",
              message_id: 9,
              chat: { type: "private", id: 42 },
              from: { id: 42 },
            },
          }),
        });
        assert.equal(response.status, 200);
      }),
    );
  } finally {
    await runtime.dispose();
  }
}
try {
  await run(["primary", "secondary"]);
  assert.deepEqual(attempts, [3]);
  await run(["secondary", "primary"]);
  assert.deepEqual(attempts, [3]);
} finally {
  rmSync(path, { recursive: true, force: true });
}
console.log(
  "PASS two workerd instances, separate KV, one shared SQLite object, HTTP 500 then full runtime restart, one outbound publication attempt",
);
