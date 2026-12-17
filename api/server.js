/**
 * Daylight Budget REST API.
 * Serves the JSON data in /data plus computed sun times, yearly day-length
 * curves and weekly daylight budgets. Also hosts the /web app ("npm start").
 */
import express from "express";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as sun from "../web/js/sun.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function loadData(dir) {
  const base = dir || path.join(root, "data");
  const read = function (n) { return JSON.parse(readFileSync(path.join(base, n + ".json"), "utf8")); };
  return { cities: read("cities"), events: read("events"), tips: read("tips") };
}

class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export function createApp(options) {
  const opts = options || {};
  const db = opts.data || loadData();
  const app = express();
  app.disable("x-powered-by");

  app.use("/api", function (req, res, next) {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Cache-Control", "no-store");
    next();
  });

  /** Resolve ?city=id or ?lat=&lng=&tz= into a place. */
  function placeFrom(q) {
    if (q.city) {
      const c = db.cities.find(function (x) { return x.id === String(q.city).toLowerCase(); });
      if (!c) throw new HttpError(404, "not_found", "Unknown city " + q.city);
      return c;
    }
    const lat = Number(q.lat);
    const lng = Number(q.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new HttpError(400, "bad_request", "Pass ?city=<id> or valid ?lat=&lng=");
    }
    const tz = q.tz ? String(q.tz) : "UTC";
    try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); } catch (e) { throw new HttpError(400, "bad_request", "Unknown time zone " + tz); }
    return { id: "custom", name: "Custom location", country: "", lat: lat, lng: lng, timezone: tz };
  }

  function dayFrom(q, place) {
    if (q.date === undefined) return sun.todayIn(place.timezone);
    if (!DATE.test(String(q.date))) throw new HttpError(400, "bad_request", "date must look like 2026-12-21");
    return String(q.date);
  }

  function wrap(handler) {
    return function (req, res) {
      try { res.json(handler(req)); } catch (err) {
        if (err instanceof HttpError) res.status(err.status).json({ error: err.code, message: err.message });
        else res.status(400).json({ error: "bad_request", message: err.message });
      }
    };
  }

  app.get("/api/health", wrap(function () { return { ok: true, service: "daylight-budget", cities: db.cities.length }; }));

  app.get("/api/cities", wrap(function (req) { return sun.searchCities(db.cities, req.query.q); }));

  app.get("/api/cities/:id", wrap(function (req) {
    const place = placeFrom({ city: req.params.id });
    const day = sun.todayIn(place.timezone);
    return Object.assign({}, place, { today: sun.serializeTimes(sun.sunTimes(day, place.lat, place.lng), place.timezone) });
  }));

  app.get("/api/sun", wrap(function (req) {
    const place = placeFrom(req.query);
    const day = dayFrom(req.query, place);
    const t = sun.serializeTimes(sun.sunTimes(day, place.lat, place.lng), place.timezone);
    t.changeSinceYesterday = Math.round(sun.changeSinceYesterday(day, place.lat, place.lng) * 100) / 100;
    t.place = { id: place.id, name: place.name, timezone: place.timezone };
    return t;
  }));

  app.get("/api/year", wrap(function (req) {
    const place = placeFrom(req.query);
    const year = req.query.year === undefined ? Number(sun.todayIn(place.timezone).slice(0, 4)) : Number(req.query.year);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new HttpError(400, "bad_request", "year must be between 1900 and 2100");
    return sun.yearProfile(year, place.lat, place.lng);
  }));

  app.get("/api/budget", wrap(function (req) {
    const place = placeFrom(req.query);
    const day = dayFrom(req.query, place);
    const settings = {
      start: req.query.start ? String(req.query.start) : "09:00",
      end: req.query.end ? String(req.query.end) : "17:00",
      commute: req.query.commute ? Number(req.query.commute) : 0,
      workdays: req.query.workdays !== undefined
        ? String(req.query.workdays).split(",").filter(Boolean).map(Number).filter(function (n) { return n >= 0 && n <= 6; })
        : [1, 2, 3, 4, 5]
    };
    sun.parseClock(settings.start);
    sun.parseClock(settings.end);
    const days = Math.min(31, Math.max(1, Number(req.query.days) || 7));
    return sun.weekBudget(day, place.lat, place.lng, place.timezone, settings, days);
  }));

  app.get("/api/events", wrap(function (req) {
    if (req.query.from !== undefined) {
      if (!DATE.test(String(req.query.from))) throw new HttpError(400, "bad_request", "from must look like 2026-12-21");
      return db.events.filter(function (e) { return e.date >= req.query.from; });
    }
    return db.events;
  }));

  app.get("/api/tips", wrap(function () { return db.tips; }));

  app.use("/api", function (req, res) { res.status(404).json({ error: "not_found", message: "Unknown endpoint" }); });

  if (opts.static !== false) app.use(express.static(path.join(root, "web")));
  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 8788;
  createApp().listen(port, function () {
    console.log("Daylight Budget running at http://localhost:" + port + "  (API at /api)");
  });
}
