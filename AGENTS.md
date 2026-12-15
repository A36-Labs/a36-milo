# A36 Milo

- Keep changes local to this repository. The ES module in worker.js handles HTTP and hourly cron events. Telegram delivers updates and replies, Gemini generates conversational text, and MILO_KV stores settings, deduplication keys, counters and temporary memory.
- Preserve command names, A36 knowledge, threaded replies and scheduled behavior. Prefer small helpers and existing dependencies. Document KV key changes, retention and free-tier costs.
- Authenticate before parsing webhook bodies. Use the configured numeric owner ID and enforce community access before reactions, memory or AI. Keep management credentials separate from Telegram and pin the registration origin.
- Treat messages and AI output as untrusted text. Keep outbound hosts fixed and redirects disabled. Never log message content, credentials, upstream payloads or personal identifiers.
- Keep secrets in ignored local files or encrypted Worker secrets. Never use production KV or live APIs for tests.
- Run node --check worker.js, npm test and git diff --check. Use Node 22 and mock fetch, KV and waitUntil. Exercise denial paths and preserved behavior. Deployment and registration require explicit authorization.
- Keep Gemini optional. Require INTERACTIVE_AI_ENABLED="true", a key and the numeric owner in private chat. Do not read legacy group history, persist group conversations or use group follow-ups. Preserve /forgetme.
- Classify irrelevant text before persistent writes. Retain best-effort deduplication for actions and cron. Acknowledge authenticated unsupported events without processing.
- The default binding targets production. Use mocks or local KV. Keep preview URLs disabled on production and isolate preview bindings, bot, secrets and cron. Preserve the webhook secret during migration and verify ADMIN_USER_ID independently.
