import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const example = new URL("./wrangler.staging.example.jsonc", import.meta.url);
const expected = {
  name: "a36-milo-staging",
  main: "worker.js",
  compatibility_date: "2026-07-31",
  compatibility_flags: ["fetch_redirect_error"],
  keep_vars: false,
  workers_dev: false,
  preview_urls: false,
  routes: [],
  triggers: { crons: [] },
  observability: { enabled: false },
  vars: {
    WEBHOOK_ENABLED: "false",
    TELEGRAM_API_ENABLED: "false",
    SCHEDULED_DISPATCH_ENABLED: "false",
    GREETINGS_ENABLED: "false",
    NEWS_READ_ENABLED: "false",
    ASK_RADAR_ENABLED: "false",
    NEWS_BRIEFINGS_ENABLED: "false",
    INTERACTIVE_AI_ENABLED: "false",
  },
  kv_namespaces: [{ binding: "MILO_KV", id: "<ISOLATED_STAGING_MILO_KV_ID>" }],
  durable_objects: { bindings: [{ name: "MILO_CLAIMS", class_name: "MiloClaims" }] },
  migrations: [{ tag: "milo-claims-v1", new_sqlite_classes: ["MiloClaims"] }],
  services: [{ binding: "NEWS_READER", service: "<PRIVATE_STAGING_NEWS_READER_SERVICE>" }],
  secrets: { required: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_WEBHOOK_SECRET"] },
};

function checkExample(text) {
  assert.doesNotMatch(text, /\b[a-f0-9]{32}\b|\b[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\b|\b\d{6,}\b/i,
    "The staging example must contain placeholders instead of resource identifiers");
  const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
  assert.deepEqual(config, expected, "The staging example must retain its isolation and default-off settings");
}

test("staging example uses isolated placeholders and has all live entry points disabled", () => {
  checkExample(readFileSync(example, "utf8"));
});

test("staging example check rejects real-looking binding IDs and cross-environment bindings", () => {
  for (const change of [
    config => { config.kv_namespaces[0].id = "f".repeat(32); },
    config => { config.vars.ADMIN_USER_ID = "1".repeat(9); },
    config => { config.services[0].service = "a36-news-reader"; },
    config => { config.durable_objects.bindings[0].script_name = "a36-milo"; },
  ]) {
    const config = structuredClone(expected);
    change(config);
    assert.throws(() => checkExample(JSON.stringify(config)), { name: "AssertionError" });
  }
});

test("staging example check rejects enabled live features and automatic dispatch", () => {
  for (const flag of Object.keys(expected.vars)) {
    const config = structuredClone(expected);
    config.vars[flag] = "true";
    assert.throws(() => checkExample(JSON.stringify(config)), { name: "AssertionError" });
  }
  for (const override of [
    { workers_dev: true },
    { preview_urls: true },
    { triggers: { crons: ["30 * * * *"] } },
  ]) {
    assert.throws(() => checkExample(JSON.stringify({ ...expected, ...override })), { name: "AssertionError" });
  }
});
