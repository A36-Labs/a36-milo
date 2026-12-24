// Official destinations are shared by Telegram replies, keyboards and private AI.
const resources = {
  website: ["Website", "https://a36labs.com"],
  events: ["Events", "https://a36labs.com/events"],
  earn: ["A36 Earn", "https://earn.a36labs.com"],
  community: ["Telegram community", "https://t.me/A36Global"],
  channel: ["Official channel", "https://t.me/A36Labs"],
  radar: ["Telegram Radar", "https://t.me/A36Global/2973"],
  radarDiscord: ["Discord Radar", "https://discord.gg/QBcFM6vNZH"],
  signal: ["A36 Signal", "https://a36signal.substack.com"],
  x: ["X", "https://x.com/A36Labs"],
  linkedin: ["LinkedIn", "https://linkedin.com/company/a36labs"],
  instagram: ["Instagram", "https://www.instagram.com/a36labs"],
  youtube: ["YouTube", "https://www.youtube.com/@a36labs"],
  discord: ["Discord", "https://discord.gg/8rzpt4tCqE"],
  whatsapp: ["Regional WhatsApp", "https://chat.whatsapp.com/CdyFYIzDSMj17jWfGJGtkw"],
};

export const urls = Object.freeze(Object.fromEntries(
  Object.entries(resources).map(([key, [, url]]) => [key, url])
));

function keyboard(...rows) {
  return { inline_keyboard: rows.map(row => row.map(key => ({
    text: resources[key][0], url: urls[key],
  }))) };
}

const home = keyboard(["website", "events"], ["earn", "community"]);
const links = Object.values(resources).map(([label, url]) => `${label}: ${url}`).join("\n");
const aliases = {
  bounties: "earn", grants: "earn", opportunities: "earn",
  partnerships: "partner", newsletter: "signal", news: "radar", askradar: "radar",
};

const descriptions = {
  start: "Meet Milo", about: "About A36 Labs", community: "Join the Telegram community",
  events: "Find hackathons, meetups and programs", earn: "Explore A36 Earn",
  grants: "Find grants and milestone-based grants", bounties: "Find builder bounties",
  opportunities: "Discover builder opportunities", partner: "Contact A36 Labs",
  partnerships: "Discuss a partnership", signal: "Read A36 Signal",
  newsletter: "Subscribe to the newsletter", podcast: "Find the Base Layer podcast",
  radar: "Find A36 Radar updates", news: "Find technology and funding news",
  askradar: "Search recent Radar stories with 1–3 keywords",
  today: "See today’s observance", links: "Official links and social accounts",
  rules: "Community guidelines", forgetme: "Clear your personal context",
  help: "List available commands",
};

export const PUBLIC_COMMANDS = Object.entries(descriptions).map(([command, description]) =>
  ({ command, description }));

const answers = {
  start: "I’m Milo, the A36 Labs community manager. Use /help to see what I can answer.",
  about: `A36 Labs is a global builder ecosystem connecting founders, developers, investors and technology communities. ${urls.website}`,
  community: `Join the Telegram community: ${urls.community}\nOfficial announcements: ${urls.channel}`,
  events: `Find hackathons, meetups, founder gatherings and ecosystem programs at ${urls.events}.\nFor updates, join the Telegram community at ${urls.community} or subscribe to A36 Signal at ${urls.signal}.`,
  earn: `A36 Earn lists grants, milestone-based grants, bounties and other builder opportunities. Check listings at ${urls.earn}. Sponsors independently select winners, approve submissions and handle payouts.`,
  partner: "For partnerships or sponsorships, email partnerships@a36labs.com.",
  signal: `Read or subscribe to A36 Signal, the A36 Labs newsletter: ${urls.signal}`,
  podcast: `Base Layer is the A36 Labs podcast featuring founders, builders and investors. Find it on YouTube: ${urls.youtube}`,
  radar: `A36 Radar covers technology, AI, blockchain, crypto, venture capital, funding, investment and global industry news. Follow Radar on Telegram: ${urls.radar}\nOr on Discord: ${urls.radarDiscord}`,
  links,
  rules: "Be respectful. Avoid spam, unsolicited messages, fake opportunities and token promotions.",
  help: PUBLIC_COMMANDS.map(({command, description}) => `/${command} — ${description}`).join("\n"),
};

const keyboards = {
  start: home, about: home, links: home,
  events: keyboard(["events"], ["community", "signal"]),
  earn: keyboard(["earn"]), community: keyboard(["community", "channel"]),
  radar: keyboard(["radar", "radarDiscord"]), signal: keyboard(["signal"]), podcast: keyboard(["youtube"]),
};

export const A36_KNOWLEDGE = [
  answers.about, answers.events, answers.earn, answers.partner, answers.signal,
  answers.podcast, answers.radar, links,
].join("\n");

export function commandKey(name) {
  return Object.hasOwn(aliases, name) ? aliases[name] : name;
}

export function publicCommandReply(name) {
  const key = commandKey(name);
  if (!Object.hasOwn(answers, key)) return null;
  return { text: answers[key], replyMarkup: keyboards[key], saveFollowup: false };
}

// More specific requests take priority over general organization questions.
const intents = [
  ["partner", /\b(partners?|partnerships?|collab(?:orate|orations?)?|sponsorships?|sponsor (?:a|an|the)|sponsor a36)\b/i],
  ["events", /\b(events?|meetups?|hackathons?|conferences?|calendar|founder gatherings?|ecosystem programs?|community programs?|cohort|residency)\b/i],
  ["earn", /\b(earn|jobs?|internships?|grants?|bount(?:y|ies)|opportunit(?:y|ies)|payouts?|submissions?|sponsors? (?:pay|select|approve)|(?:selects?|chooses?) winners|who pays)\b/i],
  ["signal", /\b(newsletters?|a36 signal|signal newsletter|subscribe to signal)\b/i],
  ["podcast", /\b(base[ -]layer|podcasts?)\b/i],
  ["radar", /\b(radar|news|funding(?: rounds?)?|venture capital|investment news|industry updates?|tech(?:nology)? updates?|a36 (?:updates?|announcements?))\b/i],
  ["links", /\b(links|official links?|socials?|social media|website|discord|whatsapp|linkedin|instagram|youtube|twitter|on x)\b/i],
  ["community", /\b(telegram|join (?:the )?(?:a36 )?community|a36 community|community (?:link|chat|group)|join a36|official channel)\b/i],
  ["rules", /\b(rules?|guidelines?)\b/i],
  ["about", /\b(?:what(?: is|[’']s| does)|who (?:is|are)|about|explain|describe) a36\b|\b(?:a36(?: labs)?|builder) ecosystem\b|^a36(?: labs)?\??$/i],
];

export function knowledgeIntent(text) {
  return intents.find(([, pattern]) => pattern.test(text))?.[0];
}
