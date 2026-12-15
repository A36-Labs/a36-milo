import { urls } from "./knowledge.js";

const endpoint = "https://a36-news-reader/v1/news/recent";
const limit = 32768;
const official = "A36 Radar · " + urls.channel;
const unavailable = "Recent news is temporarily unavailable.\n" + official;
const fields = ["id","changed_at","published","expires_at","headline","summary","category",
  "source","url","verification","independently_verified","update_kind","correction"];
const categories = new Set([
  "AI & Agents", "Startups & Funding", "VC & Accelerators", "Open Source & DevTools",
  "Web3 & Digital Assets", "Cybersecurity & Cloud", "Frontier Tech", "Fintech & Payments",
  "Markets, IPOs & M&A", "Policy & Regulation", "Builder Ecosystem",
]);
const updates = new Set([null,"correction","corrected","update","updated","developing","extends","extension"]);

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

function render(data, budget) {
  exact(data, ["version","generated_at","stories"]);
  const {generated_at, stories} = data;
  const now = Math.floor(Date.now()/1000);
  check(data.version === 1 && timestamp(generated_at) && generated_at <= now &&
    now - generated_at < 2700 && Array.isArray(stories) && stories.length <= 3);
  const seen = new Set();
  const blocks = stories.map((r,i) => {
    exact(r, fields);
    check(typeof r.id === "string" && /^[0-9a-f]{64}$/.test(r.id) && !seen.has(r.id));
    seen.add(r.id);
    check(timestamp(r.changed_at) && r.changed_at <= generated_at &&
      timestamp(r.published) && r.published <= generated_at + 300 &&
      r.expires_at === r.published + 50400 && r.expires_at >= now);
    const prev = stories[i-1];
    check(!prev || prev.published > r.published || (prev.published === r.published && prev.id < r.id));
    check(categories.has(r.category) && r.independently_verified === false &&
      ["single-source","multiple reports, independence unknown"].includes(r.verification) &&
      updates.has(r.update_kind) && r.correction === ["correction","corrected"].includes(r.update_kind));
    plain(r.headline,220,true);
    plain(r.summary,320,true,true);
    plain(r.source,100);
    articleURL(r.url);
    const label = r.correction ? "Correction" : r.update_kind;
    return [[label, r.headline].filter(Boolean).join(" · "), r.summary,
      [r.category,r.source,r.verification].join(" · "), r.url].filter(Boolean).join("\n");
  });
  const stamp = new Date(generated_at*1000).toISOString().replace("T"," ").replace(".000Z"," UTC");
  const header = "A36 Radar · Synced " + stamp;
  if (!blocks.length) return header + "\nNo recent stories are available.\n" + official;
  for (let n = blocks.length; n > 0; n--) {
    const parts = [header,...blocks.slice(0,n)];
    if (n < blocks.length) parts.push("Showing " + n + " of " + blocks.length + " results due to message length.\n" + official);
    const text = parts.join("\n\n");
    if (text.length <= budget) return text;
  }
  return header + "\nThe latest story exceeds the message limit.\n" + official;
}

async function read(binding, signal) {
  const response = await binding.fetch(endpoint, {method:"GET", redirect:"manual", signal});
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

export async function recentNews(binding, budget) {
  if (typeof binding?.fetch !== "function") return unavailable;
  const controller = new AbortController();
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("News timeout"));
      }, 2000);
    });
    return render(await Promise.race([read(binding, controller.signal), deadline]), budget);
  } catch {
    controller.abort();
    return unavailable;
  } finally {
    clearTimeout(timer);
  }
}
