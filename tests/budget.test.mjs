import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as sun from "../web/js/sun.js";

const read = function (p) { return JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8")); };
const TZ = "America/New_York";

test("a 9-to-5 in December leaves daylight only before work", function () {
  const t = sun.sunTimes("2026-12-17", 38.9072, -77.0369);
  const b = sun.dayBudget(t, TZ, { start: "09:00", end: "17:00", commute: 30 });
  assert.ok(b.before > 50 && b.before < 80, "before " + b.before);
  assert.equal(b.after, 0);
  assert.equal(b.free, b.before);
  assert.ok(Math.abs(b.before + b.after + b.atWork + b.commuting - t.dayLength) < 0.5);
});

test("an early shift flips the budget to after work", function () {
  const t = sun.sunTimes("2026-12-17", 38.9072, -77.0369);
  const b = sun.dayBudget(t, TZ, { start: "06:00", end: "14:30", commute: 30 });
  assert.equal(b.before, 0);
  assert.ok(b.after > 100, "after " + b.after);
});

test("summer evenings give lots of free daylight", function () {
  const t = sun.sunTimes("2026-06-21", 38.9072, -77.0369);
  const b = sun.dayBudget(t, TZ, { start: "09:00", end: "17:00", commute: 0 });
  assert.ok(b.after > 200);
});

test("polar days and nights", function () {
  const night = sun.dayBudget(sun.sunTimes("2026-12-21", 69.65, 18.96), "Europe/Oslo", { start: "08:00", end: "16:00" });
  assert.equal(night.free, 0);
  const day = sun.dayBudget(sun.sunTimes("2026-06-21", 69.65, 18.96), "Europe/Oslo", { start: "08:00", end: "16:00" });
  assert.equal(day.free, 1440 - 8 * 60);
});

test("weekBudget treats weekends as fully free", function () {
  const w = sun.weekBudget("2026-12-14", 38.9072, -77.0369, TZ, { start: "09:00", end: "17:00", commute: 30 }, 7);
  assert.equal(w.days.length, 7);
  const sat = w.days.find(function (d) { return d.weekday === 6; });
  assert.equal(sat.workday, false);
  assert.equal(sat.free, sat.daylight);
  assert.ok(w.totalFree > w.workdayFree);
  assert.equal(typeof w.verdict, "string");
});

test("nextEvent, pickTip and searchCities", function () {
  const events = read("data/events.json");
  const tips = read("data/tips.json");
  const cities = read("data/cities.json");
  const e = sun.nextEvent(events, "2026-12-17");
  assert.equal(e.type, "december-solstice");
  assert.equal(e.daysAway, 4);
  assert.equal(sun.nextEvent(events, "2026-12-21").daysAway, 0);
  const tip = sun.pickTip(tips, 560, "2026-12-17");
  assert.ok(tip.when === "short" || tip.when === "any");
  assert.deepEqual(sun.pickTip(tips, 560, "2026-12-17"), tip);
  assert.equal(sun.searchCities(cities, "tromso")[0].id, "tromso");
  assert.equal(sun.searchCities(cities, "").length, cities.length);
});

test("daylightDonutSegments sums to 1440 minutes", () => {
  const t = sun.sunTimes("2026-06-21", 38.9072, -77.0369);
  const segs = sun.daylightDonutSegments(t, "America/New_York", { start: "09:00", end: "17:00", commute: 30, workdays: [0,1,2,3,4,5,6] });
  const total = segs.reduce((a, s) => a + s.minutes, 0);
  assert.equal(total, 1440);
  assert.equal(segs.length, 5);
});

test("seasonalGoalProjection returns 12 monthly rows and CSV export", () => {
  const proj = sun.seasonalGoalProjection(2026, 38.9072, -77.0369, "America/New_York", { start: "09:00", end: "17:00", commute: 30, workdays: [1,2,3,4,5] }, 90);
  assert.equal(proj.rows.length, 12);
  assert.ok(proj.monthsMeetingGoal >= 1);
  const csv = sun.formatDaylightCsv("Washington, D.C.", proj);
  assert.equal(csv.split("\n").length, 13);
});
