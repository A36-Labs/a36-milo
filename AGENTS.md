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

## Phase 18.1

- Maintain official facts, URLs, keyboards, /help and Telegram commands in knowledge.js. Events use https://a36labs.com/events with community or Signal updates. Opportunities use https://earn.a36labs.com. Preserve /community, /grants, /bounties, /opportunities, /partnerships, /news and /newsletter alongside existing commands.
- topics.js validates TOPIC_GENERAL_ID, TOPIC_EARN_ID, TOPIC_EVENTS_ID, TOPIC_RADAR_ID, TOPIC_SIGNAL_ID and TOPIC_BASE_LAYER_ID. Require unique positive IDs. Only General accepts "default" for unthreaded publication. Never guess a missing destination.
- Keep replies in their incoming thread. Limit organic activity and scheduled publications to General. Unknown topics stay silent. Honor /forgetme without cooldowns. Never route public messages to AI or collect passive conversation history.
- Cache settings per invocation. Keep local cooldowns bounded and deduplication best effort. Future Radar, Earn, news storage, briefings and topic publication contracts are documented in README.md only. Do not connect these services during this phase.
