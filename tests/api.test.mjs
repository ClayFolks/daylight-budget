import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../api/server.js";

let server;
let base;
before(async function () {
  server = createApp().listen(0);
  await new Promise(function (r) { server.once("listening", r); });
  base = "http://127.0.0.1:" + server.address().port;
});
after(function () { server.close(); });

async function get(path) {
  const res = await fetch(base + path);
  return { status: res.status, headers: res.headers, body: await res.json() };
}

test("GET /api/health", async function () {
  const r = await get("/api/health");
  assert.equal(r.body.ok, true);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
});

test("GET /api/cities and /api/cities/:id", async function () {
  const all = await get("/api/cities");
  assert.ok(all.body.length >= 40);
  const q = await get("/api/cities?q=sao");
  assert.equal(q.body[0].id, "sao-paulo");
  const one = await get("/api/cities/tokyo");
  assert.equal(one.body.timezone, "Asia/Tokyo");
  assert.ok(one.body.today.sunriseLocal);
  assert.equal((await get("/api/cities/atlantis")).status, 404);
});

test("GET /api/sun by city and by coordinates", async function () {
  const r = await get("/api/sun?city=washington-d-c&date=2026-12-21");
  assert.equal(r.status, 200);
  assert.ok(Math.abs(r.body.dayLength - 566) < 4);
  assert.equal(r.body.sunriseLocal, "7:24 AM");
  assert.equal(typeof r.body.changeSinceYesterday, "number");
  const c = await get("/api/sun?lat=69.65&lng=18.96&tz=Europe/Oslo&date=2026-12-21");
  assert.equal(c.body.polar, "night");
  assert.equal((await get("/api/sun?lat=999&lng=0")).status, 400);
  assert.equal((await get("/api/sun?city=london&date=yesterday")).status, 400);
  assert.equal((await get("/api/sun?lat=1&lng=1&tz=Mars/Olympus")).status, 400);
});

test("GET /api/year", async function () {
  const r = await get("/api/year?city=london&year=2026");
  assert.equal(r.body.days.length, 365);
  assert.ok(r.body.longest.minutes > 16 * 60);
  assert.equal((await get("/api/year?city=london&year=3000")).status, 400);
});

test("GET /api/budget", async function () {
  const r = await get("/api/budget?city=fairfax&date=2026-12-14&start=09:00&end=17:00&commute=30&workdays=1,2,3,4,5");
  assert.equal(r.body.days.length, 7);
  assert.ok(r.body.totalFree > r.body.workdayFree);
  assert.equal((await get("/api/budget?city=fairfax&start=9am")).status, 400);
});

test("GET /api/events and /api/tips", async function () {
  const e = await get("/api/events?from=2026-12-01");
  assert.equal(e.body[0].type, "december-solstice");
  const t = await get("/api/tips");
  assert.ok(t.body.length >= 10);
  assert.equal((await get("/api/nope")).status, 404);
});
