# A36 Milo

> An open-source AI community manager for Telegram, built by A36 Labs.

[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![Telegram Bot API](https://img.shields.io/badge/Telegram-Bot%20API-26A5E4?logo=telegram&logoColor=white)](https://core.telegram.org/bots/api)
[![Gemini](https://img.shields.io/badge/Google-Gemini-4285F4?logo=google&logoColor=white)](https://ai.google.dev/)

**A36 Milo** is an intelligent Telegram community manager designed to help communities stay active, useful and welcoming.

Milo runs on Cloudflare Workers. Commands, multilingual greetings, organization knowledge, milestones and scheduled posts work without Gemini. Interactive AI is off by default and limited to the owner's private chat when explicitly enabled.

## Built by

**A36 Labs**  
https://a36labs.com

Original creator and maintainer:

**Laksh Dilliwal**  
https://x.com/LakshDilliwal

## Why Milo?

Milo can recognize common community requests and respond using verified information without storing a group transcript.

It is useful for:

- Developer communities
- Startup ecosystems
- Open-source communities
- University communities
- Technology groups
- Founder and investor networks
- Hackathons and builder programs
- Regional and global communities

## Features

### Community replies

- Handles commands, greetings and selected questions using rules and stored knowledge
- Preserves Telegram reply threads
- Keeps group messages out of Gemini, including replies, mentions and follow-ups

### Multilingual greetings

Milo can recognize and respond to greetings in multiple languages, including:

- English
- Spanish
- Portuguese
- French
- German
- Italian
- Hindi and Hinglish
- Arabic
- Japanese
- Chinese
- Korean
- Indonesian
- Russian

### Community engagement

- Daily conversation prompts
- Builder check-ins
- Project and launch discussions
- Supportive replies when members are stuck
- Positive milestone reactions
- Short, community-friendly responses
- Cooldowns for repeated greetings, commands and answers

### Telegram integration

- Telegram webhook support
- Bot command menu
- Inline buttons
- Message reactions
- Typing indicators
- Group privacy diagnostics
- Support for untagged group messages
- Restriction to one approved community
- Automatic exit from unauthorized groups
- Protection against repeated webhook updates

### Scheduled observances

Milo can automatically recognize and post short explanations for global and technology-related observances, including:

- World Wide Web Day
- Bitcoin Pizza Day
- Bitcoin White Paper Day
- World Quantum Day
- World Backup Day
- Data Privacy Day
- Programmers’ Day
- Software Freedom Day
- World Standards Day
- International Internet Day
- World Computer Literacy Day
- World Science Day
- World Engineering Day
- International Day of Light
- World Intellectual Property Day
- Republic Day of India
- Independence Day of India
- Other configurable observances

Custom and date-specific observances can also be added by the administrator.

### Organization knowledge

Milo can answer verified questions about:

- Organization information
- Events
- Opportunities
- Partnerships
- Community links
- Newsletters
- Podcasts
- Programs
- Current activities
- Custom administrator-added knowledge

### Safety and access controls

- Secrets remain inside Cloudflare
- Private bot conversations are limited to the configured administrator
- Only one approved Telegram group can use the bot
- Messages from other bots are ignored
- Automatic channel forwards can be ignored
- Spam-like messages are filtered
- Financial predictions and personalized investment calls are restricted
- Live information is not invented when browsing is unavailable

## Technology stack

- **Cloudflare Workers** for serverless hosting
- **Cloudflare Workers KV** for settings, context and persistent knowledge
- **Telegram Bot API** for Telegram messaging
- **Google Gemini API** for optional private owner conversations
- **JavaScript** with no external runtime dependencies

## Project structure

```text
a36-milo/
├── worker.js
├── knowledge.js
├── topics.js
├── worker.test.js
├── README.md
├── LICENSE
├── NOTICE
├── package.json
├── wrangler.jsonc
├── .gitignore
├── .dev.vars.example
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
└── .github/
    ├── PULL_REQUEST_TEMPLATE.md
    └── ISSUE_TEMPLATE/
```

## Requirements

Before deploying Milo, create:

1. A Telegram bot through BotFather
2. A Cloudflare account with a Worker and KV namespace
3. A Telegram community group

## Environment variables and secrets

Configure the following values in Cloudflare Workers.

### Required secrets

```text
TELEGRAM_BOT_TOKEN
TELEGRAM_WEBHOOK_SECRET
```

### Required variables

```text
BOT_NAME
BOT_USERNAME
ADMIN_USER_ID
```

Example values:

```text
BOT_NAME=Milo
BOT_USERNAME=YourTelegramBotUsername
ADMIN_USER_ID=<positive-decimal-Telegram-user-ID>
INTERACTIVE_AI_ENABLED=false
```

### Required KV binding

```text
Variable name: MILO_KV
KV namespace: your KV namespace
```

Never commit real API keys, bot tokens, webhook secrets or Cloudflare credentials to GitHub.

## Telegram bot configuration

Create the bot in BotFather, allow group membership and add it to the intended community. Keep group privacy enabled for command-only use. Untagged greetings and milestone detection require delivery of ordinary messages. Review privacy and inform members before enabling that access. Milo does not need moderation permissions.

## Development isolation

The checked-in Wrangler configuration binds production KV. Use the offline test suite or local simulated KV. Never use remote production bindings for development. The configuration disables preview URLs on future deployments. Review existing preview routes separately. Any preview deployment needs its own Worker configuration, isolated KV, development bot and secrets, with production cron and webhook destinations excluded. A separate URL alone does not isolate data.

## Cloudflare deployment

### Dashboard deployment

1. Open Cloudflare
2. Go to **Workers & Pages**
3. Create a Worker
4. Open **Edit code**
5. Include `worker.js`, `knowledge.js` and `topics.js` together with `worker.js` as the module entry point
6. Add the required variables and secrets
7. Bind the KV namespace as `MILO_KV`
8. Deploy the Worker

### Secure management and migration

Before upgrading, set `ADMIN_USER_ID` from a trusted record of the owner's numeric Telegram ID. Username matching and the legacy KV admin ID are ignored. Without this ID private access and group linking are disabled. Check the existing KV group link, knowledge and scheduled settings for unexpected changes. Optionally pin `COMMUNITY_CHAT_ID` to a negative decimal group ID to override KV.

Preserve the current valid Telegram webhook secret during the code upgrade. Verify the numeric ID with private /whoami and /status before retiring legacy settings. For rotation, prepare a coordinated Worker secret change and authorized registration at the verified canonical origin, then check delivery and pending updates. A mismatch causes 401 responses until both sides agree. Keep pending updates and restore both settings together if rollback is needed. Use a random secret of 32 or more URL-safe characters (letters, digits, hyphen and underscore). If the old public setup route may have been abused, review the webhook destination and rotate the secret during an authorized re-registration.

Management is optional. Generate `MANAGEMENT_TOKEN` independently from 32 random bytes encoded as unpadded base64url. Store it as a Worker secret and configure `WEBHOOK_ORIGIN` as a canonical HTTPS origin such as `https://milo.example.org` without a trailing slash. Send `Authorization: Bearer <management-token>` over HTTPS. Never use query strings. Management returns 401 for missing credentials, reuse of any configured API or webhook secret, or tokens outside 32 to 256 URL-safe characters with at least eight distinct characters.

| Route | Purpose |
| --- | --- |
| POST /setup-webhook | Register the configured origin plus `/webhook` and refresh Telegram commands |
| GET /webhook-info | Check registration, pending count and error flag |
| GET /telegram-status | Check membership and privacy mode |

Public GET / and /health report liveness only. Telegram POST /webhook requires the Telegram secret header and JSON up to 256 KiB.

## Link the Telegram community

First, privately message Milo:

```text
/whoami
```

Then send this command inside the intended Telegram community:

```text
/chatid
```

Milo will save that group as the approved community.

After the group is linked, Milo will leave other groups where it is added.

## Community topics

Use verified Telegram thread IDs from the linked group. Read the numeric `message_thread_id` from a trusted update for each topic without logging member content. Set IDs as unique positive decimal strings up to 2147483647, without whitespace, signs or leading zeros. Leave unused topics empty. Invalid or duplicate values disable group replies and publication. Private /status reports the General publication setting.

| Topic | Environment variable | Behavior |
| --- | --- | --- |
| General | `TOPIC_GENERAL_ID` | Discussions, greetings, milestones, all commands, prompts and observances |
| Earn | `TOPIC_EARN_ID` | /earn, /bounties, /grants, /opportunities |
| Events | `TOPIC_EVENTS_ID` | /events and community programs |
| Radar | `TOPIC_RADAR_ID` | /radar, /news and /askradar |
| Signal | `TOPIC_SIGNAL_ID` | /signal and /newsletter |
| Base Layer | `TOPIC_BASE_LAYER_ID` | /podcast |

During migration, set `TOPIC_GENERAL_ID` to the verified thread ID or the literal `default` for an unthreaded General destination. A blank value blocks scheduled posts and private owner /prompt, /announce and /holidaytoday publications. Incoming messages without a thread ID count as General. Replies always preserve the incoming thread, even when General has a numeric setting.

Specialized topics accept their own commands, common commands such as /links and /help, and directly addressed, relevant questions. Other conversations stay in place without a reply. Unknown threads stay silent. An authorized group member can still use /forgetme there to erase personal context without a public confirmation. Verify mappings after a group migration or topic recreation. The Worker cannot check whether an ID belongs to the intended topic offline.

## Cron trigger

Create a Cloudflare Cron Trigger:

```text
30 * * * *
```

This invokes Milo once every hour.

The Worker checks whether a daily prompt or observance is due. It does not automatically send a message every hour.

Default schedule:

```text
Holiday greeting: 9:00 AM local time
Daily prompt: 7:00 PM local time
```

Cloudflare Cron Triggers use UTC. Milo applies its configured timezone offset internally.

### Curated greetings calendar

`GREETINGS_ENABLED` is off in the staging template. Setting it to the literal
string `true` selects the curated calendar for scheduled greetings and
`/holidaytoday`. Leaving it unset keeps the existing observance calendar and
custom entries in use. Setting it to `false` disables holiday publication.
The daily prompt and `/today` keep their existing behavior.

Calendar greetings use the linked community’s General destination and respect
pause, `/setholidays`, `WEBHOOK_ENABLED`, `TELEGRAM_API_ENABLED` and
`SCHEDULED_DISPATCH_ENABLED`. The curated path also requires
`INTERACTIVE_AI_ENABLED` to be explicitly on as a rollout gate. Greeting
text comes from the calendar. Leave `GEMINI_API_KEY` unset when testing
greetings alone.

The calendar uses the same local-day calculation as daily prompts.
`COMMUNITY_UTC_OFFSET_MINUTES` defaults to the Asia/Kolkata offset (UTC+05:30)
and can be overridden by the owner’s existing saved timezone setting.
`HOLIDAY_POST_HOUR_LOCAL` sets the greeting hour unless the owner saved one.
A delayed scheduled event may run only during its original local date and hour.

Review [greetings.js](./greetings.js) to add or verify dates. Use a recurring
month and day for fixed observances. Use explicit ISO dates for each year of
a movable festival, and record the relevant region or tradition. Hanukkah
uses its opening evening, and the Thanksgiving entry is for the United
States. Check Eid dates with the relevant local community before enabling
them. For an anniversary, verify the exact date against an official history
and describe the milestone used, such as incorporation, first opening,
or public launch. Keep uncertain entries disabled with an owner TODO.
Update the year-specific entries before the next year and run the offline
tests with any calendar edit.

Milo posts at most one curated greeting per local day, even after a
community relink. Higher-priority festivals and observances take precedence
over anniversaries. The owner command shares the same daily reservation
and can send outside the configured hour. A due greeting uses the existing
`MILO_CLAIMS` day hold, checks the legacy observance marker, and writes
`greetings:sent:<date>:<event-id>` in `MILO_KV` before sending. The marker
retains no message or destination details and expires after four days.
Allow two additional marker reads, one write, one claim call and at most one
Telegram send per due invocation.
Successful sends keep the reservation. If a greeting send throws, Milo releases
that attempt’s day hold. The curated path also deletes its event marker on a
send failure or a skip after reservation. A transport failure can occur after
Telegram accepts a message, so retrying can duplicate a greeting.

The private owner command `/cleargreeting [YYYY-MM-DD]` clears the date’s
observance hold, any event holds and their matching KV markers. Omit the date
to use today in Milo’s configured timezone. Check destination history and
wait for any in-flight greeting to finish before clearing a hold. The command
only resets deduplication state. Existing hold and marker retention is 72 hours
and four days, respectively. Failure cleanup costs one additional claim call
and, for curated greetings, one KV delete. A manual reset adds one coordinator
call, one KV list per page and one delete per event marker plus the observance
marker. These operations count toward the Worker and KV free-tier quotas.

## Public commands

```text
/start
/about
/community
/events
/earn
/grants
/bounties
/opportunities
/partner
/partnerships
/signal
/newsletter
/podcast
/radar
/news
/askradar
/today
/links
/rules
/forgetme
/help
```

The menu and /help use the same command list in [knowledge.js](./knowledge.js). The Telegram menu changes only after an authorized command refresh. Existing stored custom knowledge and manually entered announcements should be reviewed separately for outdated destinations.

A36 Labs connects founders, developers, investors and technology communities. Find hackathons, meetups, founder gatherings and ecosystem programs on [A36 Events](https://a36labs.com/events). Join the [Telegram community](https://t.me/A36Global) or subscribe to [A36 Signal](https://a36signal.substack.com) for updates.

[A36 Earn](https://earn.a36labs.com) lists grants, milestone-based grants, bounties and other builder opportunities. Sponsors independently select winners, approve submissions and handle payouts. A36 Radar covers technology and industry news on the [official channel](https://t.me/A36Labs). Base Layer features founders, builders and investors. By default Milo points to official resources. Recent news, keyword searches and scheduled briefings each require explicit configuration.

## Administrator commands

Use administrator commands privately except for /chatid in the intended group.

```text
/whoami
/status
/diagnostics
/knowledge
/setknowledge key | information
/deleteknowledge key
/setactivity text
/clearactivity
/setpersona instruction
/clearpersona
/setengagement low
/setengagement balanced
/setengagement high
/settimezone offset_in_minutes
/setprompttime hour
/setholidaytime hour
/setdaily on
/setdaily off
/setholidays on
/setholidays off
/setreactions on
/setreactions off
/setholiday MM-DD | Name | Short reason
/setholiday YYYY-MM-DD | Name | Short reason
/deleteholiday date
/holidays
/testholiday MM-DD
/holidaytoday
/cleargreeting [YYYY-MM-DD]
/announce text
/prompt text
/clearcontext
/resetcooldowns
/pause
/resume
/adminhelp
```

## Examples

### Christmas greeting

```text
Merry Christmas everyone 🎄
A day for getting together and giving a little
hope you get good food, good people and a proper break today
```

### Daily prompt

```text
What are you building this week?
Drop it in one line
```

### Add organization knowledge

```text
/setknowledge residency | We’ll open applications for the new residency soon
```

### Update current activity

```text
/setactivity We’re putting together a builder meetup this month
```

### Add a recurring observance

```text
/setholiday 08-12 | Open Source Community Day | A day for the people who build software out in the open
```

### Add a one-time observance

```text
/setholiday 2026-11-08 | Diwali | The festival of lights is about light winning over darkness
```

### Set India timezone

```text
/settimezone 330
```

### Change engagement level

```text
/setengagement high
```

## Optional private AI and retention

Set `INTERACTIVE_AI_ENABLED` explicitly to the string `false` during migration. Wrangler preserves existing variables. Only the exact string `true` plus a nonblank `GEMINI_API_KEY` enables AI for the numeric owner's private chat. Review provider terms and data handling before activation. Leave the key absent for deterministic operation. Engagement settings cannot enable public AI.

Optional `GEMINI_MODEL` and `DAILY_AI_LIMIT` control the model and approximate attempt budget (default 100 per UTC day). Failed attempts count. KV counters are non-atomic.

Group text is processed for deterministic replies without passive transcript or follow-up storage. Legacy shared history is never read or sent to Gemini. Existing shared records normally expire two hours after the last write. Personal context and follow-ups expire after six hours and 30 minutes respectively. Private AI can refresh these personal windows. Wait for expiry or arrange an authorized purge before enabling private AI if old context must be excluded. Check for older Workers still writing to the same namespace.

Use `/forgetme` in the linked group to clear your individual context and follow-up keys, even while paused. It cannot selectively remove entries from old shared records. Review non-expiring legacy keys separately. Deduplication markers retain update IDs for 24 hours. Cooldowns may retain chat and user IDs. Disclose this processing to members.

## Free-tier behavior

Irrelevant ordinary messages skip persistent markers and conversation storage. The Worker caches configuration reads within one invocation. Actionable updates still use 24-hour KV markers. Greetings and milestone replies also use KV cooldowns. Repeated public commands and related answers share a 15-second cooldown per member, topic and action in a bounded local cache of 512 entries per binding. It stores identifiers and deadlines only. Entries can be evicted or lost on restart. Privacy commands bypass cooldowns. Ordinary replies, membership handling, reactions and counters still use best-effort KV and local caches. See the mandatory coordination binding below for privileged updates and scheduled publication.

## Optional private Radar reader

Disabled by default. Only a literal `NEWS_READ_ENABLED="true"` enables the
/news lookup. Leave production unbound. A future reviewed example for Milo
would include these Wrangler settings.

```json
{
  "vars": {"NEWS_READ_ENABLED": "true"},
  "services": [{"binding": "NEWS_READER", "service": "a36-news-reader"}]
}
```

Give Milo no D1 access, publisher configuration or ingestion keys. The
reader must remain private, with its own current publisher permissions.
The /news request is a fixed GET to `https://a36-news-reader/v1/news/recent`
through the binding. No user input, identity, webhook headers or history
are forwarded. There is no public network fallback. Milo explicitly enables the `fetch_redirect_error` compatibility flag
to preserve rejection of redirects in authenticated outbound requests.
The local integration harness uses the checked-in compatibility settings.

Existing General, Radar and private owner restrictions, pauses, cooldowns
and deduplication still apply. /radar and conversational questions keep
official answers. A disabled /news keeps its official answer too. When
enabled, missing bindings, reader errors, malformed responses, timeouts
(two seconds), generation age outside 0 to 2,699 seconds or expired results
give an unavailable reply and the official channel. A fresh empty result
is explicit. Compact JSON is capped at 32 KiB. Up to three whole stories
fit within 3,900 UTF-16 units with an omission notice if needed.

Reviewed Radar copy can expire before the usual 14-hour ceiling. The reader
and ingestion service require Radar's review-expiry migration on `NEWS_DB`
before serving this copy. Milo checks the earlier inclusive expiry and the
publisher-specific credit, change notice and rights format. Replies and
briefings preserve the complete notice, licence link where required and
canonical article URL as plain text. The repository licence applies to
Milo code and documentation. Each reviewed story carries its own rights notice.

Each eligible command adds at most one service request. No new KV keys,
AI calls, conversation storage, previews or scheduled activity are added.

## Optional Ask Radar

`/askradar AI funding` searches the eligible Radar collection. The
bot-qualified form also works. An empty or unsupported query returns usage
without contacting the reader. This command shares /radar topic eligibility
and the public cooldown with /news. It is available in General, Radar and
the authorized owner's private chat. Ordinary conversation never triggers it.

Enable search only after review. Both Milo and the private reader require
`NEWS_READ_ENABLED="true"` and `ASK_RADAR_ENABLED="true"`. Milo also requires
`NEWS_READER`. Production remains unbound. Milo sends only
`{"terms":["ai","funding"]}` for the example through the private binding
to `POST https://a36-news-reader/v1/news/search`. No Telegram identity,
metadata or conversation history is forwarded. Keep request-body and SQL
parameter logging disabled. Milo writes only existing update markers and
stores no query, results or follow-up. No AI request or fallback fetch is used.

Use one to three distinct keywords separated by spaces. Trimmed input is
limited to 200 UTF-16 units before NFC normalization and ASCII lowercasing.
Each keyword starts with a Unicode letter and contains up to 32 code points
of letters, combining marks or decimal digits. Punctuation, wildcards and
numeric-only identifiers are unsupported. All keywords must occur as literal
substrings in the headline, summary, category or publisher. Non-ASCII case
and accents must match the stored text exactly. Short words may also match
inside longer ones.

Milo checks all returned matches and their order. More headline keywords
rank first, then newer publication time and ascending canonical ID. Up to
three whole stories fit within the existing Telegram budget. A fresh miss
describes Radar's available coverage. Reader failures use the official
channel fallback. Each admitted search adds one private request and at
most one reader SELECT over the bounded snapshot. No new KV keys or cron
triggers are needed.

## Optional General news briefings

Briefings are off by default. Leave production unbound. A future reviewed
activation requires both `NEWS_BRIEFINGS_ENABLED="true"` and
`NEWS_READ_ENABLED="true"`, the private `NEWS_READER` service, Telegram bot
token, Milo KV, an authorized linked community and an explicit General
destination. Only `TOPIC_GENERAL_ID="default"` permits an unthreaded send.
Milo checks the linked destination and pause setting again after reserving.
These settings still depend on KV visibility. No member data or AI is involved.

The existing hourly trigger runs at minute 30. UTC windows start at 00, 03,
06, 09, 12, 15, 18 and 21 hours and exclude the next start. Only an event
scheduled in the first hour qualifies, normally at 00:30 through 21:30
every three hours. The controller supplies epoch milliseconds. An event at
03:00 belongs to the new window and 04:00 is ineligible. Accept a delayed
event only within its original window. Reject missing or future timestamps.
Never iterate over missed windows. Daily prompts and observances run first
and keep their existing local-time settings.

Each briefing selects from the same three most recent public stories as
/news. The window controls delivery cadence. Earlier still-eligible stories
may appear and older updates may fall outside the reader's top three.
There is no claim of complete three-hour coverage. Empty, invalid, stale,
expired and unavailable results stay silent. Links and stories stay whole.
The synchronized time is the source generation. A strictly newer
`changed_at` for the same ID is eligible as a revision. The reader's own
correction and verification labels remain authoritative.

### Delivery coordination

- A local guard remembers the latest attempted window number per live KV
  binding. It contains no article content. The window number is the scheduled
  epoch milliseconds divided by 10,800,000, rounded down.
- Before sending, write `news:briefing:v1:<window>` containing a random attempt
  UUID and only the included canonical ID and revision-second pairs. Any
  existing reservation closes that window. KV read errors, malformed history
  or a failed reservation prevent the send.
- A separate `:outcome` key joins the UUID to a status without a second
  immediate write to the reservation key. A successful Telegram message
  receipt with the linked numeric chat and exact configured General topic
  is `confirmed`. Default General requires an unthreaded receipt. Missing
  topic evidence for a configured thread leaves the reservation ambiguous.
  Telegram and Gemini responses are limited to 256 KiB with the request
  deadline active through body consumption. A matching explicit
  Telegram rejection (400, 401, 403, 404 or 429) is `failed`. A final
  eligibility check can mark the attempt `skipped`. Only a matching failed
  or skipped receipt releases stories for selection in a later window.
- Timeouts, server errors and uncertain responses are `ambiguous`. Never
  retry an uncertain send. Missing or mismatched outcomes also hold those
  revisions. If a send or outcome write is interrupted, the reservation
  alone suppresses replay. This can lose a briefing. No background replay
  or catch-up runs.
- Both keys expire after 30 hours. Check nine prior windows to cover the
  24-hour headline-link lifetime and five-minute future tolerance, including
  delayed events. History applies across relinks and contains no chat IDs.
  Per eligible event allow one reader request, up to nineteen delivery-state
  reads, two writes and one Telegram message, plus existing configuration
  reads and the final recheck. Normally eight opportunities per day give
  at most 16 additional writes without duplicate triggers. Skips before
  reservation write nothing.

The private MILO_CLAIMS binding below is also required. The KV checks retain
history and reduce work. The SQLite object fences the window and included
story revisions before a send. A stale KV reader may miss settings changes,
so pause the scheduler and drain workers during route changes.

## Future integration contracts

The following contracts describe possible future extensions.

| Future caller | Input and return value |
| --- | --- |
| Radar discovery | `discoverNews(sinceUtc)` returns verified items with stable ID, title, source URL, publication time in UTC and category. |
| Shared news storage | `saveNews(items)` uses stable IDs for deduplication. `readNews(startUtc, endUtc)` returns items in a half-open UTC window. Store no Telegram member data. |
| Earn discovery | `discoverOpportunities()` returns verified ID, title, type, official URL and last verification time. Omit unverified listings. |
| Topic announcements | `publishAnnouncement(topicName, text, publicationId)` must authorize the caller and resolve a verified name against the linked group. Reject unknown or missing destinations without fallback. |

## Security

Do not commit real credentials.

Keep these values encrypted:

```text
TELEGRAM_BOT_TOKEN
TELEGRAM_WEBHOOK_SECRET
GEMINI_API_KEY
MANAGEMENT_TOKEN
CLOUDFLARE_API_TOKEN
```

To report a security issue, follow the instructions in `SECURITY.md`.

Do not publish security vulnerabilities in public GitHub issues.

## Offline verification

Run `node --check worker.js` and `npm test` with Node 22. Tests mock fetch and KV and need no credentials. See [security review](SECURITY-REVIEW.md) for limitations and capacity estimates.

## Contributing

Contributions from developers, builders and community operators are welcome.

Useful contribution areas include:

- New language support
- Improved conversation classification
- Better moderation tooling
- Community analytics
- Safer knowledge management
- Additional Telegram features
- Better observance support
- Testing and documentation
- Deployment improvements
- Support for additional AI providers

Read `CONTRIBUTING.md` before opening a pull request.

## Roadmap

Potential future improvements:

- Optional moderation tools
- Community analytics dashboard
- Semantic long-term knowledge search
- AI-provider adapters
- Configurable personality presets
- Message summarization
- Community onboarding flows
- Event and opportunity integrations
- Human handoff workflows
- Admin web dashboard
- Multi-community support
- Plugin and integration system

Roadmap items are proposals, not guaranteed commitments.

## License

A36 Milo is licensed under the Apache License 2.0.

See the [LICENSE](LICENSE) file for the complete license terms.

```text
Copyright 2026 A36 Labs
```

Contributors retain copyright in their contributions and provide them under the project’s Apache 2.0 license.

## Attribution

An open-source project by **A36 Labs**.

Built by **Laksh Dilliwal**  
https://x.com/LakshDilliwal

## Community

- Website: https://a36labs.com
- Events: https://a36labs.com/events
- A36 Earn: https://earn.a36labs.com
- X: https://x.com/A36Labs
- LinkedIn: https://linkedin.com/company/a36labs
- Instagram: https://www.instagram.com/a36labs
- YouTube: https://www.youtube.com/@a36labs
- Telegram: https://t.me/A36Labs
- Global community: https://t.me/A36Global
- Discord: https://discord.gg/8rzpt4tCqE
- Newsletter: https://a36signal.substack.com

---

**Build. Connect. Launch.**

## Administrative and publication coordination

Use one dedicated SQLite Durable Object namespace for each bot and environment.
The single object named milo-v1 serializes reservations. Authenticated owner
mutations (including linking and forced publication) claim the update ID.
Automatic greetings and prompts claim the local date per task. Briefings
atomically claim both the UTC window and up to three story revisions. Local KV
remains the configuration and briefing history store. No additional KV keys
are required. Diagnostics and ordinary community commands remain available
without the coordinator. A missing binding, duplicate grant, storage error or
lost reply prevents the protected effect. Do not deploy this revision unbound.

A successful transaction grants one attempt within 72 hours. The time limit
exceeds the prior 24-hour update and 18-hour briefing guards. Expired keys
are ignored and up to 16 are pruned per call. Physical deletion can wait
until the next call. Keys contain only update IDs, task dates, window numbers
or story hashes, plus revision, random attempt ID and expiry. Do not put
message text, tokens, personal profiles or provider bodies in this store.
A pre-send skip or a confirmed Telegram rejection can release matching
story holds for a later window. Ambiguous briefing sends and crashes retain holds.
A lost grant can cost a publication. Inspect destination history before
any owner-initiated retry. This does not provide exactly-once delivery,
order distinct updates, or serialize KV edits made by different commands.

### Local verification and separately authorized rollout

Run node --check worker.js and npm test with Node 22. Run
`node coordination-integration.mjs /path/to/local/miniflare-tools`
with the existing Miniflare installation used by Radar. It creates isolated
temporary SQLite state. Two Workers with separate KV share one object,
receive the same update, experience a mocked HTTP 500 and restart with fresh
KV. Expect exactly one outbound attempt. The injected failure emits the
generic update failure log. No external Telegram traffic is required.

Check account support and current quotas before provisioning. Budget one
object call and one logical hold per protected update or daily task,
one to four holds per briefing and one extra call for release after a
definite rejection or skip. Eight eligible daily briefing windows can
reserve up to 32 logical keys per day. Duplicate triggers still cost reads
and calls. Include index maintenance, cleanup, storage and execution time.
A single hot bot may queue calls. Monitor claim latency, failures, queueing
and held attempts. No pricing or production throughput is assumed.

### Isolated staging configuration

Start from [wrangler.staging.example.jsonc](./wrangler.staging.example.jsonc).
The example is intentionally incomplete. The owner replaces the two binding
placeholders in a private staging copy and reviews that copy without recording
identifiers in source control or review output. Use the separate staging Worker
name, a dedicated staging `MILO_KV` namespace, the Worker-local SQLite
`MILO_CLAIMS` namespace, and an existing private staging `NEWS_READER` service.
Keep public routes, workers.dev, previews, cron and observability disabled.

Required staging names

| Purpose | Names |
| --- | --- |
| Owner-managed secrets | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` |
| Bot and destination | `BOT_USERNAME`, `ADMIN_USER_ID`, `COMMUNITY_CHAT_ID`, `TOPIC_GENERAL_ID`, `TOPIC_RADAR_ID` |
| Additional topic mappings when used | `TOPIC_EARN_ID`, `TOPIC_EVENTS_ID`, `TOPIC_SIGNAL_ID`, `TOPIC_BASE_LAYER_ID` |
| Staging controls | `WEBHOOK_ENABLED`, `TELEGRAM_API_ENABLED`, `SCHEDULED_DISPATCH_ENABLED`, `GREETINGS_ENABLED`, `NEWS_READ_ENABLED`, `ASK_RADAR_ENABLED`, `NEWS_BRIEFINGS_ENABLED`, `INTERACTIVE_AI_ENABLED` |

The owner enters secrets directly in the staging Worker secret store and
independently verifies the staging bot, owner and topic mappings. Leave
`MANAGEMENT_TOKEN`, `WEBHOOK_ORIGIN` and `GEMINI_API_KEY` unset for the initial
rollout. Keep all staging controls at their template defaults. These controls
block webhook processing and setup, all Telegram API calls, and scheduled
work even if a request or scheduled event reaches the staging Worker.

### Staging preflight and approval

1. Verify the staging Radar reader and ingest service use the same isolated
   `NEWS_DB` and reviewed staging `PUBLISHERS`. Verify migration history in
   order on the Radar side: `0001_public_news.sql`,
   `0002_immutable_discovery.sql`, `0003_ingest_nonce.sql`, then
   `0004_review_expiry.sql`. Verify the reader recognizes review expiry using a
   synthetic snapshot. Bind Milo only to `NEWS_READER`.
2. Review creation of a separate staging `MILO_KV` namespace and the initial
   SQLite `MILO_CLAIMS` migration. The forward `new_sqlite_classes` migration
   creates `MiloClaims` on first staging deployment. If staging already has
   migration history, retain the existing namespace and merge with that history.
   Check that the initial migration is applied only once and use a new tag for
   any later forward migration.
3. Run the syntax checks and `npm test` with Node 22. The mocked smoke checks
   exercise health, blocked webhook and Telegram access, and a scheduled event
   that produces no work. Run the local coordination harness above to verify
   that only one publication is attempted after a retry and restart.
4. Obtain explicit owner approval for the reviewed staging configuration,
   any resource creation, the first deployment and its rollback target. A first
   deployment has no previous version, so its rollback state is staging
   disabled with storage retained. Deploy the private staging copy only under
   that approval. Keep webhook registration, cron, live Telegram calls and
   Radar feature activation outside the initial deployment approval.
5. After an approved deploy, verify the deployed version, bindings, forward
   migration and default-off controls by metadata inspection. If an already
   authorized private caller exists, use it for `GET /health` and confirm the
   webhook endpoint stays disabled. Keep webhook registration, scheduled
   dispatch, live calls and all news features off throughout the smoke test.

### Staging rollback

1. Stop ingress from staging callers and keep cron empty. Set
   `WEBHOOK_ENABLED`, `SCHEDULED_DISPATCH_ENABLED` and `TELEGRAM_API_ENABLED`
   to their template defaults and let in-flight work drain. Ensure only one
   Worker version can publish before any later resumption.
2. Preserve the staging `MILO_CLAIMS` namespace and migration history and the
   same `MILO_KV` namespace, including briefing and greeting reservations and
   briefing outcomes.
   Keep the class and forward migration in place. Record the affected windows
   and attempts without clearing holds or replaying requests.
3. Restore the reviewed previous Worker version if it supports the same
   bindings and dispatch controls. Keep dispatch disabled throughout. If
   this was the first deploy or the earlier version lacks these controls,
   leave staging disabled with its storage intact.
4. Resolve ambiguous attempts against the destination history through the
   owner before resuming. Preserve unresolved holds and keep privileged
   dispatch paused. Resume only after owner approval, with the same
   coordination bindings, independently verified destinations and a single
   active publisher.
