import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const text = function (p) { return readFileSync(new URL("../" + p, import.meta.url), "utf8"); };
const cities = JSON.parse(text("data/cities.json"));
const events = JSON.parse(text("data/events.json"));
const tips = JSON.parse(text("data/tips.json"));

test("cities are valid", function () {
  assert.ok(cities.length >= 40);
  assert.equal(new Set(cities.map(function (c) { return c.id; })).size, cities.length);
  cities.forEach(function (c) {
    assert.match(c.id, /^[a-z0-9-]+$/);
    assert.ok(Math.abs(c.lat) <= 90 && Math.abs(c.lng) <= 180, c.id);
    assert.doesNotThrow(function () { new Intl.DateTimeFormat("en-US", { timeZone: c.timezone }); }, c.timezone);
  });
});

test("events cover four per year in order", function () {
  const years = {};
  events.forEach(function (e, i) {
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
    if (i) assert.ok(e.date > events[i - 1].date);
    years[e.date.slice(0, 4)] = (years[e.date.slice(0, 4)] || 0) + 1;
  });
  Object.values(years).forEach(function (n) { assert.equal(n, 4); });
});

test("tips are well formed", function () {
  assert.equal(new Set(tips.map(function (t) { return t.id; })).size, tips.length);
  tips.forEach(function (t) { assert.ok(["short", "long", "any"].includes(t.when) && t.title && t.text); });
});

test("web and mobile copies are in sync", function () {
  ["cities", "events", "tips"].forEach(function (n) {
    assert.equal(text("web/data/" + n + ".json"), text("data/" + n + ".json"));
    assert.equal(text("mobile/data/" + n + ".json"), text("data/" + n + ".json"));
  });
  assert.equal(text("mobile/src/sun.js"), text("web/js/sun.js"), "run npm run sync");
});
