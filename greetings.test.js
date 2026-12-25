import assert from "node:assert/strict";
import test from "node:test";
import { calendarEntries, isCalendarDate, selectGreeting } from "./greetings.js";

test("fixed days recur and company greetings identify the dated milestone", () => {
  assert.equal(selectGreeting("2030-01-01").id, "new-year");
  assert.equal(selectGreeting("2026-04-22").id, "earth-day");
  const apple = selectGreeting("2027-04-01");
  assert.equal(apple.id, "apple");
  assert.match(apple.text, /^Apple anniversary · 1976-04-01\n.*Apple I/);
  assert.equal(selectGreeting("1976-04-01"), null);
});

test("variable dates use explicit years, including leap-year Programmers’ Day", () => {
  assert.equal(selectGreeting("2026-11-08").id, "diwali");
  assert.equal(selectGreeting("2027-10-29").id, "diwali");
  assert.notEqual(selectGreeting("2027-11-08")?.id, "diwali");
  assert.notEqual(selectGreeting("2030-10-29")?.id, "diwali");
  assert.equal(selectGreeting("2028-09-12").id, "programmers-day");
  assert.notEqual(selectGreeting("2028-09-13")?.id, "programmers-day");
});

test("same-day selection chooses the highest priority and breaks ties by ID", () => {
  assert.equal(selectGreeting("2026-03-14").id, "pi-day");
  assert.equal(selectGreeting("2027-01-01").id, "new-year");
  assert.equal(selectGreeting("2027-12-24").id, "hanukkah");
  const template = calendarEntries.find(entry => entry.id === "new-year");
  const first = { ...template, id: "a" };
  const last = { ...template, id: "z" };
  assert.equal(selectGreeting("2027-01-01", [last, first]).id, "a");
});

test("impossible dates and disabled entries cannot publish", () => {
  assert.equal(isCalendarDate("2026-02-29"), false);
  assert.equal(isCalendarDate("2028-02-29"), true);
  assert.equal(isCalendarDate("2026-04-31"), false);
  assert.equal(selectGreeting("2026-04-31"), null);
  const template = calendarEntries.find(entry => entry.id === "diwali");
  assert.equal(selectGreeting("2026-11-08", [{ ...template, enabled: false }]), null);
  assert.equal(selectGreeting("2026-11-08", [{ ...template, dates: ["2026-11-08", "2027-02-29"] }]), null);
  const apple = calendarEntries.find(entry => entry.id === "apple");
  assert.equal(selectGreeting("2027-04-01", [{ ...apple, founded: "1976-02-31" }]), null);
});

test("reviewable entries have valid dates and three short plain-text lines", () => {
  assert.equal(new Set(calendarEntries.map(entry => entry.id)).size, calendarEntries.length);
  for (const entry of calendarEntries) {
    if (entry.enabled === false) {
      assert.match(entry.todo, /^TODO owner:/, entry.id);
      assert.ok(!entry.date && !entry.dates && !entry.founded, entry.id);
      continue;
    }
    let date;
    if (entry.type === "fixed") date = "2028-" + entry.date;
    if (entry.type === "yearly") {
      assert.ok(entry.dates.every(isCalendarDate), entry.id);
      assert.equal(new Set(entry.dates).size, entry.dates.length, entry.id);
      assert.ok(entry.dates.some(value => value.startsWith("2026-")), entry.id);
      assert.ok(entry.dates.some(value => value.startsWith("2027-")), entry.id);
      date = entry.dates[0];
    }
    if (entry.type === "anniversary") {
      assert.ok(isCalendarDate(entry.founded), entry.id);
      date = "2028-" + entry.founded.slice(5);
    }
    const greeting = selectGreeting(date, [entry]);
    assert.ok(greeting, entry.id);
    assert.equal(greeting.text.split("\n").length, 3, entry.id);
    assert.ok(greeting.text.length <= 280, entry.id);
    assert.doesNotMatch(greeting.text.replaceAll("\n", ""), /https?:|@[\w-]|#[\w-]|\b(?:stock price|buy shares|financial advice|to the moon)\b|\p{C}/iu,
      entry.id);
  }
});

test("calendar greeting copy has no em or en dashes", () => {
  for (const entry of calendarEntries) {
    if (!entry.lines) continue;
    assert.doesNotMatch(entry.lines.join("\n"), /[\u2013\u2014]/u, entry.id);
  }
});
