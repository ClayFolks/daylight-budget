import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../web/js/ephemeris.js";

const near = (actual, expected, tol, msg) => assert.ok(Math.abs(actual - expected) <= tol, (msg || "") + " got " + actual + " expected " + expected + " ±" + tol);

test("Washington DC winter solstice sunrise and sunset match published times", () => {
  const e = E.ephemeris("2026-12-21", 38.9072, -77.0369, "America/New_York");
  near(e.sunrise, 7 * 60 + 23, 2, "sunrise");
  near(e.sunset, 16 * 60 + 49, 2, "sunset");
  near(e.dayLength, 9 * 60 + 26, 3, "day length");
  assert.ok(e.noonElevation > 26 && e.noonElevation < 29, "noon elevation " + e.noonElevation);
});

test("Washington DC summer solstice is a long day", () => {
  const e = E.ephemeris("2026-06-21", 38.9072, -77.0369, "America/New_York");
  near(e.sunrise, 5 * 60 + 43, 3, "sunrise");
  near(e.sunset, 20 * 60 + 37, 3, "sunset");
  assert.ok(e.dayLength > 14 * 60 + 45 && e.dayLength < 15 * 60 + 5);
});

test("twilight order is consistent", () => {
  const e = E.ephemeris("2026-03-20", 51.5074, -0.1278, "Europe/London");
  assert.ok(e.astroDawn < e.nauticalDawn);
  assert.ok(e.nauticalDawn < e.civilDawn);
  assert.ok(e.civilDawn < e.sunrise);
  assert.ok(e.sunrise < e.goldenMorningEnd);
  assert.ok(e.goldenMorningEnd < e.solarNoon);
  assert.ok(e.solarNoon < e.goldenEveningStart);
  assert.ok(e.goldenEveningStart < e.sunset);
  assert.ok(e.sunset < e.civilDusk);
  assert.ok(e.civilDusk < e.nauticalDusk);
  assert.ok(e.nauticalDusk < e.astroDusk);
});

test("solstices find longest and shortest days", () => {
  const s = E.solstices(2026, 38.9072, -77.0369);
  assert.equal(s.summer.day.slice(5, 7), "06");
  assert.equal(s.winter.day.slice(5, 7), "12");
  assert.ok(s.summer.len > s.winter.len + 300);
});

test("polar day and polar night", () => {
  const summer = E.ephemeris("2026-06-21", 78.2232, 15.6469, "Arctic/Longyearbyen");
  assert.equal(summer.polar, "day");
  assert.equal(summer.dayLength, 1440);
  const winter = E.ephemeris("2026-12-21", 78.2232, 15.6469, "Arctic/Longyearbyen");
  assert.equal(winter.polar, "night");
  assert.equal(winter.dayLength, 0);
});

test("daylight budget splits work hours", () => {
  const e = E.ephemeris("2026-12-21", 38.9072, -77.0369, "America/New_York");
  const b = E.daylightBudget(e, { workStart: 9 * 60, workEnd: 17 * 60, commute: 30 });
  assert.ok(b.duringWork > 400);
  assert.ok(b.afterWork >= 0);
  assert.equal(Math.round(b.duringWork + b.beforeWork + b.afterWork), Math.round(b.daylight));
});

test("exports produce calendar, csv and json", () => {
  const rows = [E.ephemeris("2026-12-21", 38.9072, -77.0369, "America/New_York")];
  const ics = E.exportIcs("Washington, D.C.", rows, { golden: true });
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /SUMMARY:Sunrise/);
  assert.match(ics, /Golden hour/);
  const csv = E.exportCsv("Washington, D.C.", rows);
  assert.match(csv, /sunrise,sunset/);
  assert.equal(csv.trim().split("\n").length, 3);
  const json = JSON.parse(E.exportJson("Washington, D.C.", rows));
  assert.equal(json.days.length, 1);
  assert.equal(json.days[0].date, "2026-12-21");
});

test("solar position peaks near solar noon", () => {
  const e = E.ephemeris("2026-06-21", 38.9072, -77.0369, "America/New_York");
  const pos = E.solarPosition("2026-06-21", e.solarNoon, 38.9072, -77.0369, "America/New_York");
  near(pos.elevation, e.noonElevation, 0.6, "noon elevation");
});
