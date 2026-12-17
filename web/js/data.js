/**
 * Data layer: talks to the REST API in /api when it runs next to the page
 * ("npm start") and otherwise computes everything locally from the static
 * JSON files, so GitHub Pages works with no server.
 */
import * as sun from "./sun.js";

let mode = null;
const cache = {};

async function getJson(url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 3000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error("HTTP " + res.status);
    if ((res.headers.get("content-type") || "").indexOf("json") === -1) throw new Error("Not JSON");
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function detectMode() {
  if (mode) return mode;
  try {
    const h = await getJson("api/health", 1200);
    mode = h && h.ok ? "api" : "static";
  } catch (e) {
    mode = "static";
  }
  return mode;
}

async function staticFile(name) {
  if (!cache[name]) cache[name] = await getJson("data/" + name + ".json", 10000);
  return cache[name];
}

async function viaApi(path, fallback) {
  if ((await detectMode()) === "api") {
    try { return await getJson("api/" + path, 5000); } catch (e) { mode = "static"; }
  }
  return fallback();
}

function where(place) {
  return place.id && place.id !== "here"
    ? "city=" + encodeURIComponent(place.id)
    : "lat=" + place.lat + "&lng=" + place.lng + "&tz=" + encodeURIComponent(place.timezone);
}

export function cities() { return viaApi("cities", function () { return staticFile("cities"); }); }
export function events() { return viaApi("events", function () { return staticFile("events"); }); }
export function tips() { return viaApi("tips", function () { return staticFile("tips"); }); }

/** Sun times for a place and day (ISO strings plus formatted local times). */
export function sunFor(place, day) {
  return viaApi("sun?" + where(place) + "&date=" + day, async function () {
    return sun.serializeTimes(sun.sunTimes(day, place.lat, place.lng), place.timezone);
  });
}

export function yearFor(place, year) {
  return viaApi("year?" + where(place) + "&year=" + year, async function () {
    return sun.yearProfile(year, place.lat, place.lng);
  });
}

export function budgetFor(place, day, settings) {
  const q = "budget?" + where(place) + "&date=" + day + "&start=" + encodeURIComponent(settings.start) +
    "&end=" + encodeURIComponent(settings.end) + "&commute=" + settings.commute + "&workdays=" + settings.workdays.join(",");
  return viaApi(q, async function () {
    return sun.weekBudget(day, place.lat, place.lng, place.timezone, settings, 7);
  });
}

/** Independent check against the free, keyless sunrise-sunset.org REST API. */
export async function crossCheck(place, day) {
  const r = await getJson("https://api.sunrise-sunset.org/json?formatted=0&lat=" + place.lat + "&lng=" + place.lng + "&date=" + day, 7000);
  if (!r || r.status !== "OK") return null;
  return { sunrise: new Date(r.results.sunrise), sunset: new Date(r.results.sunset), dayLength: r.results.day_length / 60 };
}
