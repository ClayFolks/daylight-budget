import { test } from "node:test";
import assert from "node:assert/strict";
import * as sun from "../web/js/sun.js";

const near = function (actual, expected, tol, label) {
  assert.ok(Math.abs(actual - expected) <= tol, label + ": expected ~" + expected + ", got " + actual.toFixed(2));
};
const clockMin = function (date, tz) { return sun.minutesInZone(date, tz); };

test("Washington, D.C. on the December solstice", function () {
  const t = sun.sunTimes("2026-12-21", 38.9072, -77.0369);
  near(clockMin(t.sunrise, "America/New_York"), 7 * 60 + 23, 3, "sunrise");
  near(clockMin(t.sunset, "America/New_York"), 16 * 60 + 49, 3, "sunset");
  near(t.dayLength, 9 * 60 + 26, 3, "day length");
  assert.equal(t.polar, null);
});

test("New York on the June solstice", function () {
  const t = sun.sunTimes("2026-06-21", 40.7128, -74.006);
  near(clockMin(t.sunrise, "America/New_York"), 5 * 60 + 25, 3, "sunrise");
  near(clockMin(t.sunset, "America/New_York"), 20 * 60 + 31, 3, "sunset");
  near(t.dayLength, 15 * 60 + 5, 3, "day length");
});

test("Sydney gets its short days in June", function () {
  near(sun.dayLength("2026-06-21", -33.8688, 151.2093), 9 * 60 + 53, 4, "Sydney June");
  assert.ok(sun.dayLength("2026-12-21", -33.8688, 151.2093) > 14 * 60);
});

test("the equator has about 12 hours year round", function () {
  ["2026-01-15", "2026-04-15", "2026-07-15", "2026-10-15"].forEach(function (d) {
    near(sun.dayLength(d, 0.0, 0.0), 12 * 60 + 7, 4, d);
  });
});

test("polar night and midnight sun in Tromsø", function () {
  const winter = sun.sunTimes("2026-12-21", 69.6492, 18.9553);
  assert.equal(winter.polar, "night");
  assert.equal(winter.dayLength, 0);
  assert.equal(winter.sunrise, null);
  const summer = sun.sunTimes("2026-06-21", 69.6492, 18.9553);
  assert.equal(summer.polar, "day");
  assert.equal(summer.dayLength, 1440);
});

test("events are ordered dawn < sunrise < golden end < noon < golden start < sunset < dusk", function () {
  const t = sun.sunTimes("2026-03-20", 51.5074, -0.1278);
  const order = [t.dawn, t.sunrise, t.goldenMorningEnd, t.solarNoon, t.goldenEveningStart, t.sunset, t.dusk].map(Number);
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], "step " + i);
});

test("year profile finds the solstices", function () {
  const y = sun.yearProfile(2026, 38.85, -77.3);
  assert.equal(y.days.length, 365);
  assert.ok(["2026-12-20", "2026-12-21", "2026-12-22"].includes(y.shortest.date), y.shortest.date);
  assert.ok(["2026-06-20", "2026-06-21", "2026-06-22"].includes(y.longest.date), y.longest.date);
  assert.equal(sun.yearProfile(2028, 0, 0).days.length, 366);
});

test("days get shorter in autumn and longer in spring", function () {
  assert.ok(sun.changeSinceYesterday("2026-10-01", 40.7, -74) < -1.5);
  assert.ok(sun.changeSinceYesterday("2026-03-20", 40.7, -74) > 1.5);
});

test("formatting helpers", function () {
  assert.equal(sun.formatDuration(566.4), "9h 26m");
  assert.equal(sun.formatDuration(45), "45m");
  assert.equal(sun.formatDelta(1.5333), "+1m 32s");
  assert.equal(sun.formatDelta(-0.2), "−0m 12s");
  assert.equal(sun.parseClock("09:30"), 570);
  assert.throws(function () { sun.parseClock("25:00"); });
  assert.equal(sun.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(sun.weekday("2026-12-17"), 4);
  assert.equal(sun.todayIn("UTC", new Date("2026-12-17T03:00:00Z")), "2026-12-17");
  assert.equal(sun.todayIn("America/New_York", new Date("2026-12-17T03:00:00Z")), "2026-12-16");
});
