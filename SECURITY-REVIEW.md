# Milo security review

Scope covers local baseline 987a64b and offline tests. References below use baseline lines. No workflow files were present under .github. The existing Wrangler binding points at production. Keep development and preview environments isolated and review preview URL access before release.

| Severity | Finding | Change |
| --- | --- | --- |
| Critical | worker.js 926–937, 1049–1064 allowed public registration using the request origin. An attacker-controlled origin reaching this Worker could receive updates and the webhook secret. Reachability depends on routing. | Require a separate bearer credential and POST. Use only the configured canonical HTTPS origin. |
| High | worker.js 3544–3585, 4442–4509 trusted usernames and persisted legacy IDs. | Require the configured numeric owner ID. /whoami has no write access. |
| High | worker.js 1373–1404 reacted before enforcing group scope. Unlinked traffic could trigger actions. | Check chat access first. Only the owner can bootstrap with /chatid. |
| High | worker.js 1483–1506, 1962, 6255 logged member content and raw errors. wrangler.jsonc enables observability. | Remove message logs and upstream error details. Review retention and access to historical logs. |
| Medium | worker.js 865–954 exposed diagnostics and allowed public requests to consume Telegram and KV operations. | Serve static liveness and restrict and filter management responses. |
| Medium | worker.js 963–1010, 1329–1352 accepted malformed bodies and optional update IDs. Concurrent deliveries could race. | Bound JSON, validate IDs and chat shapes, require KV and guard overlapping deliveries in one isolate. |
| Medium | worker.js 6265–6294 allowed default redirect behavior for authenticated calls. | Reject redirects. Keep fixed Telegram and Gemini hosts and disabled link previews. |
| Low | worker.js 3443–3452, 3507–3532 used unsupported short KV TTLs. | Store deadlines using at least 60 seconds of retention and respect legacy flags. |

## Phase 17.3

- **High** — worker.js canUseAi, handleMessage and askGemini restrict generation to the private numeric owner with an explicit string opt-in and key. The former group history reader and writer are removed. Group follow-ups cannot load or save memory. Registration and deterministic replies have no Gemini dependency.
- **Medium** — worker.js fetch requires an independent management token with length, alphabet and diversity checks. These checks cannot measure randomness. Generate a fresh 32-byte secret. Both diagnostics use the shared no-store JSON response. Authenticated unsupported single-event envelopes receive HTTP 200 before KV access.
- **Medium** — worker.js handleMessage classifies ordinary text before writing an update marker. Commands, actionable replies, membership enforcement and scheduled publications retain deduplication. Private owner conversations with AI enabled can consume quota.
- **Migration** — follow the [README](README.md#secure-management-and-migration) for owner verification, secret synchronization and isolated development. Set INTERACTIVE_AI_ENABLED=false explicitly. wrangler.jsonc disables preview URLs for future deployments. Verify existing previews separately. Never share production KV, secrets or scheduled targets with tests or previews.

## Capacity and residual risks

- [KV limits](https://developers.cloudflare.com/kv/platform/limits/) include 100,000 reads and 1,000 writes per day on Free and one write per second per key. Ignored ordinary messages now use zero writes. Resolving the approved group and checking custom knowledge may still require reads. Budget one marker per actionable update plus any cooldowns, configuration, usage, personal context and scheduled markers.
- Legacy group history normally expires after two hours. Personal history retains up to ten lines and 3,000 characters for six hours. Follow-ups retain up to 700 characters for 30 minutes. Expiry runs from the last write. /forgetme clears personal records only. Review stale keys without TTLs and stop older writers before relying on expiry. No stored data was migrated or deleted during this review.
- Optional Gemini defaults to 100 attempts per UTC day and 220 output tokens per request. Failed attempts count. Repeated knowledge and private context increase input costs. KV does not enforce an atomic quota or exactly-once delivery.
- [KV visibility and expiration](https://developers.cloudflare.com/kv/api/write-key-value-pairs/) make the 24-hour deduplication marker, counters and cooldowns best effort across locations. Bursts can lose writes or race. A replay after expiration can run again. Supported updates require KV and return 503 if the binding is missing. Runtime failures after acknowledgement may lose work because processing uses waitUntil and marks before dispatch. Avoid blind retries of sends.
- Hourly cron checks pause, holiday and prompt settings 24 times daily. Date markers are written after successful sends, so failed marker writes or concurrent triggers can duplicate posts. Telegram and Gemini have no automatic application retries. Fetch timeouts are 20 and 45 seconds respectively through response headers. Slow responses can outlast background execution. Measure latency and consider shorter end-to-end deadlines before adding retries.
- No production routing, deployed settings, historical compromise, provider quotas or live delivery were verified. Review the owner ID, group binding, webhook destination and retained admin settings before release. No new services are required.
