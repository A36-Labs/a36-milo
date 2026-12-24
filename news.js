import { urls } from "./knowledge.js";

const endpoint = "https://a36-news-reader/v1/news/recent";
const searchEndpoint = "https://a36-news-reader/v1/news/search";
const limit = 32768;
const official = "A36 Radar · " + urls.radar + "\nDiscord Radar · " + urls.radarDiscord;
const unavailable = "Recent news is temporarily unavailable.\n" + official;
const fields = ["id","changed_at","published","expires_at","headline","summary","category",
  "source","url","verification","independently_verified","update_kind","correction"];
const categories = new Set([
  "AI & Agents", "Startups & Funding", "VC & Accelerators", "Open Source & DevTools",
  "Web3 & Digital Assets", "Cybersecurity & Cloud", "Frontier Tech", "Fintech & Payments",
  "Markets, IPOs & M&A", "Policy & Regulation", "Builder Ecosystem",
]);
const updates = new Set([null,"correction","corrected","update","updated","developing","extends","extension"]);

// Match Radar's reviewedSummary contract. The private reader owns publisher approval.
const ccBy = "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)";
const ccBySa = "CC BY-SA 4.0 (source and Radar adaptation) (https://creativecommons.org/licenses/by-sa/4.0/)";
const reviewedTerms = new Map([
  ["Open Knowledge Foundation", ["Open Knowledge Foundation", ccBy]],
  ["Wikimedia Diff", ["Diff", ccBySa]],
  ["NCSC UK", ["UK NCSC", "Open Government Licence v3.0 (https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)"]],
  ["NASA News", ["NASA", "NASA original factual news"]],
  ["ECB", ["ECB", "ECB unsigned institutional release"]],
  ["Federal Reserve", ["Board of Governors of the Federal Reserve System", "Board-original public domain"]],
  ["Stack Overflow Blog", ["Stack Overflow", ccBySa]],
  ["Go Blog", ["Go team", ccBy]],
  ["European Digital Rights", ["EDRi", ccBy]],
  ["Bitcoin Optech", ["Bitcoin Optech", "Optech-original public domain"]],
]);

function check(ok) {
  if (!ok) throw new Error("Invalid news response");
}

function exact(value, keys) {
  check(value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value,k)));
}

function plain(value, max, packages = false, empty = false) {
  check(typeof value === "string" && Array.from(value).length <= max && (empty || value.trim()));
  check(!/[\p{C}\p{Z}]/u.test(value.replaceAll(" ", "")));
  const scoped = /(?<!\S)@[a-z][a-z0-9-]{0,31}\/[a-z][a-z0-9-]{0,63}(?=[.,!?]?(?:\s|$))/g;
  check(!(packages ? value.replace(scoped, "") : value).includes("@"));
  check(!/https?:\/\/|(?:bot)?\p{Nd}{6,}:[\p{L}\p{N}_-]{25,}|(?<![\p{L}\p{N}_])bearer\s+\S+|(?<![\p{L}\p{N}_])(?:api[_-]?key|token|chat_id|message_thread_id|password)\s*[:=]/iu.test(value.replace(/[İı]/g,"i")));
}

function reviewedText(value, max) {
  plain(value, max);
  check(value.trim() === value && !/[<>|]|&(?:#[\w]+|[a-z]+);|\/\/|\b(?:https?|ftp|file|mailto|tel|data|javascript):|[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*\.[a-z]{2,63}\b|\+?\p{Nd}[\p{Nd} ()-]{8,}\p{Nd}/iu.test(value));
}

function reviewedSummary(row) {
  const {source, summary} = row;
  if (typeof summary !== "string" || !summary.includes(" | Credit: ")) return false;
  const terms = reviewedTerms.get(source);
  const parts = summary.split(" | ");
  check(terms && Array.from(summary).length <= 320 && parts.length === 4);
  const [publisher, notice] = terms;
  const [original, credit, changes, rights] = parts;
  const suffix = "; " + publisher;
  check(credit.startsWith("Credit: ") && credit.endsWith(suffix) &&
    changes.startsWith("Changes: ") && rights === "Rights: " + notice);
  const author = credit.slice("Credit: ".length, -suffix.length);
  check(!author.includes(";") && (source !== "ECB" || author === publisher));
  reviewedText(author, 80);
  reviewedText(original, 240);
  reviewedText(changes.slice("Changes: ".length), 100);
  return true;
}

// Publisher authorization belongs to Radar. Validate syntax before URL normalization.
function articleURL(url) {
  check(typeof url === "string" && Array.from(url).length <= 1500 &&
    url.startsWith("https://") && !/[\s<>"\\?#@]/u.test(url));
  const match = /^https:\/\/((?:[a-z0-9-]+\.)+[a-z]{2,63})(\/.+)$/i.exec(url);
  check(match && !/\.(local|internal|localhost|home\.arpa)$/i.test(match[1]));
  const path = decodeURIComponent(match[2]);
  check(path.replaceAll("/", "") && !/[\p{C}\p{Z}\\?#%@]|(?:^|\/)\.{1,2}(?:\/|$)|(?<![\p{L}\p{N}_])(?:token|auth|key)=/iu.test(path));
}

const timestamp = t => Number.isSafeInteger(t) && t > 0;
const headlineLink = r => r.expires_at === r.published + 86400;

// Match SQLite lower() on the reader, without locale-dependent case folding.
const fold = value => value.replace(/[A-Z]/g, c => c.toLowerCase());

function relevance(row, terms) {
  if (!terms) return 0;
  const headline = fold(row.headline);
  const fields = [headline, fold(row.summary), fold(row.category), fold(row.source)];
  check(terms.every(term => fields.some(field => field.includes(term))));
  return terms.filter(term => headline.includes(term)).length;
}

function validate(data, terms) {
  exact(data, ["version","generated_at","stories"]);
  const {generated_at, stories} = data;
  const now = Math.floor(Date.now()/1000);
  check(data.version === 1 && timestamp(generated_at) && generated_at <= now &&
    now - generated_at < 2700 && Array.isArray(stories) && stories.length <= 3);
  const seen = new Set();
  let previousScore;
  stories.forEach((r,i) => {
    exact(r, fields);
    check(typeof r.id === "string" && /^[0-9a-f]{64}$/.test(r.id) && !seen.has(r.id));
    seen.add(r.id);
    check(timestamp(r.changed_at) && r.changed_at <= generated_at &&
      timestamp(r.published) && r.published <= generated_at + 300 &&
      timestamp(r.expires_at) && r.expires_at >= now);
    check(categories.has(r.category) && r.independently_verified === false &&
      ["single-source","multiple reports, independence unknown"].includes(r.verification) &&
      updates.has(r.update_kind) && r.correction === ["correction","corrected"].includes(r.update_kind));
    if (reviewedSummary(r)) {
      check(r.published <= generated_at && r.expires_at <= r.published + 50400);
      reviewedText(r.headline,220);
    } else {
      check(r.expires_at === r.published + 50400 || headlineLink(r));
      plain(r.headline,220,true);
      plain(r.summary,headlineLink(r) ? 300 : 320,true,!headlineLink(r));
    }
    plain(r.source,100);
    articleURL(r.url);
    const score = relevance(r, terms);
    const prev = stories[i-1];
    check(!prev || previousScore > score || (previousScore === score &&
      (prev.published > r.published || (prev.published === r.published && prev.id < r.id))));
    previousScore = score;
  });
  return data;
}

function block(r) {
  if (headlineLink(r)) {
    return [r.headline, r.summary, [r.category,r.source].join(" · "), r.url].join("\n");
  }
  const label = r.correction ? "Correction" : r.update_kind;
  return [[label, r.headline].filter(Boolean).join(" · "), r.summary,
    [r.category,r.source,r.verification].join(" · "), r.url].filter(Boolean).join("\n");
}

function render({generated_at, stories}, budget, mode = "recent") {
  const briefing = mode === "briefing";
  const stamp = new Date(generated_at*1000).toISOString().replace("T"," ").replace(".000Z"," UTC");
  const header = (briefing ? "A36 Radar · Selected news · Synced " : "A36 Radar · Synced ") + stamp;
  if (!stories.length && mode === "search") {
    return {text:header + "\nNo matching recent stories were found in Radar’s available coverage.\n" + official, included:[]};
  }
  if (!stories.length) return {text:header + "\nNo recent stories are available.\n" + official, included:[]};
  const blocks = stories.map(block);
  // Prefer a complete prefix. Briefings can skip an unrenderable leading item.
  for (let start = 0; start < (briefing ? stories.length : 1); start++) {
    for (let end = stories.length; end > start; end--) {
      const parts = [header,...blocks.slice(start,end)];
      const count = end - start;
      if (count < stories.length) parts.push("Showing " + count + " of " + stories.length +
        " results due to message length.\n" + official);
      const text = parts.join("\n\n");
      if (text.length <= budget) return {text, included:stories.slice(start,end)};
    }
  }
  return {text:header + "\nThe latest story exceeds the message limit.\n" + official, included:[]};
}

async function read(binding, signal, terms) {
  const response = terms
    ? await binding.fetch(searchEndpoint, {method:"POST", redirect:"manual", signal,
        headers:{"Content-Type":"application/json"}, body:JSON.stringify({terms})})
    : await binding.fetch(endpoint, {method:"GET", redirect:"manual", signal});
  check(!signal.aborted && response.status === 200 && !response.redirected &&
    response.headers.get("Content-Type") === "application/json" &&
    !response.headers.has("Content-Encoding"));
  const size = response.headers.get("Content-Length");
  check(size === null || (/^[1-9]\d*$/.test(size) && Number(size) <= limit));
  const reader = response.body.getReader();
  const cancel = () => { reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancel, {once:true});
  try {
    const bytes = new Uint8Array(limit);
    let offset = 0;
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      check(value instanceof Uint8Array && value.length > 0 && value.length <= limit-offset);
      bytes.set(value,offset);
      offset += value.length;
    }
    check(!signal.aborted && (size === null || Number(size) === offset));
    const raw = new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,offset));
    const data = JSON.parse(raw);
    check(JSON.stringify(data) === raw);
    return data;
  } catch (error) {
    cancel();
    throw error;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

async function loadNews(binding, terms) {
  if (typeof binding?.fetch !== "function") return null;
  const controller = new AbortController();
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("News timeout"));
      }, 2000);
    });
    return validate(await Promise.race([read(binding, controller.signal, terms), deadline]), terms);
  } catch {
    controller.abort();
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function recentNews(binding, budget) {
  const data = await loadNews(binding);
  return data ? render(data, budget).text : unavailable;
}

export async function askRadar(binding, args, budget) {
  const usage = "Use /askradar with 1–3 keywords, for example /askradar AI funding. Start each word with a letter and use up to 32 letters or digits.";
  if (!args || args.length > 200 || /[\p{C}]/u.test(args)) return usage;
  const terms = fold(args.normalize("NFC")).split(/ +/);
  if (terms.length > 3 || new Set(terms).size !== terms.length ||
      !terms.every(term => Array.from(term).length <= 32 && /^\p{L}[\p{L}\p{M}\p{Nd}]*$/u.test(term))) {
    return usage;
  }
  const data = await loadNews(binding, terms);
  return data ? render(data, budget, "search").text : unavailable;
}

const hour = 3600000;
const windowMs = 3 * hour;

export function briefingWindow(scheduledTime) {
  const now = Date.now();
  if (!timestamp(scheduledTime) || scheduledTime > now || scheduledTime % windowMs >= hour) return null;
  const slot = Math.floor(scheduledTime / windowMs);
  return slot === Math.floor(now / windowMs) ? slot : null;
}

// One guard per live KV binding. Keep only the slot number, never news content.
const lastSlot = new WeakMap();
const reservationKey = slot => "news:briefing:v1:" + slot;
const retention = {expirationTtl:30 * 3600};

async function previousAttempt(kv, slot, stories) {
  const key = reservationKey(slot);
  const raw = await kv.get(key);
  if (raw === null) return [];
  check(typeof raw === "string" && raw.length <= 512);
  const {attempt,items} = JSON.parse(raw);
  check(typeof attempt === "string" && /^[0-9a-f-]{36}$/.test(attempt) &&
    Array.isArray(items) && items.length > 0 && items.length <= 3);
  const held = [];
  for (const item of items) {
    check(Array.isArray(item) && item.length === 2);
    const [id,changed] = item;
    check(typeof id === "string" && /^[a-f0-9]{64}$/.test(id) && timestamp(changed));
    if (stories.some(r => r.id === id && r.changed_at <= changed)) held.push(id);
  }
  if (!held.length) return [];
  // Missing, mismatched or uncertain receipts leave the reservation in force.
  const receipt = await kv.get(key + ":outcome");
  return receipt === attempt + ":failed" || receipt === attempt + ":skipped" ? [] : held;
}

export async function publishBriefing(env, slot, budget, send, reserve) {
  const kv = env.MILO_KV;
  if (lastSlot.get(kv) >= slot) return;
  lastSlot.set(kv, slot);
  const key = reservationKey(slot);
  if (await kv.get(key) !== null) return;
  const data = await loadNews(env.NEWS_READER);
  if (!data?.stories.length) return;

  // A headline link can be eligible for 24 hours plus five minutes of publisher skew.
  const previous = await Promise.all(Array.from({length:9}, (_,i) =>
    previousAttempt(kv, slot-1-i, data.stories)));
  const held = new Set(previous.flat());
  const stories = data.stories.filter(r => !held.has(r.id));
  const {text,included} = render({...data, stories}, budget, "briefing");
  if (!included.length) return;
  const stillCurrent = () => {
    const now = Date.now();
    const seconds = Math.floor(now / 1000);
    return Math.floor(now / windowMs) === slot && data.generated_at <= seconds &&
      seconds - data.generated_at < 2700 && included.every(r => r.expires_at >= seconds);
  };
  if (!stillCurrent()) return;
  const attempt = crypto.randomUUID();
  const items = included.map(r => [r.id, r.changed_at]);
  if (!await reserve(key,attempt,items,false)) return;
  await kv.put(key, JSON.stringify({attempt,items}), retention);
  let outcome;
  try {
    outcome = await send(text, stillCurrent);
  } catch (error) {
    outcome = error?.telegramRejected === true ? "failed" : "ambiguous";
  }
  // Separate keys avoid rapid writes to the same KV key. A failed final write
  // leaves the pre-send hold intact, even if Telegram already accepted delivery.
  await kv.put(key + ":outcome", attempt + ":" + outcome, retention);
  if (outcome === "failed" || outcome === "skipped") await reserve(key,attempt,items,true);
}
