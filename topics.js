// An omitted incoming thread means General. Outbound publication requires
// explicit configuration, including an explicit "default" for no thread.
const names = ["general", "earn", "events", "radar", "signal", "base_layer"];

export function readTopics(env) {
  const byId = new Map();
  let general;
  for (const name of names) {
    const value = env[`TOPIC_${name.toUpperCase()}_ID`];
    if (value == null || value === "") continue;
    if (name === "general" && value === "default") {
      general = null;
      continue;
    }
    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id > 2147483647 || byId.has(id)) return null;
    byId.set(id, name);
    if (name === "general") general = id;
  }
  return { general, byId };
}

export function incomingTopic(topics, threadId) {
  if (!topics) return null;
  return threadId == null ? "general" : topics.byId.get(threadId) ?? null;
}

const destinations = {
  earn: "earn", events: "events", radar: "radar", signal: "signal", podcast: "base_layer",
};

export function relevant(topic, command) {
  return topic === "general" || !Object.hasOwn(destinations, command) ||
    destinations[command] === topic;
}
