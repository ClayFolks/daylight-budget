/**
 * Mobile data source. Set EXPO_PUBLIC_API_URL (for example http://192.168.1.20:8788)
 * to load cities, events and tips from the REST API in /api; otherwise the
 * bundled JSON is used. Sun math always runs on the device (src/sun.js).
 */
import bundledCities from "../data/cities.json";
import bundledEvents from "../data/events.json";
import bundledTips from "../data/tips.json";

const API = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");

async function getJson(path) {
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, 3000);
  try {
    const res = await fetch(API + "/api/" + path, { signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function loadData() {
  if (API) {
    try {
      const r = await Promise.all([getJson("cities"), getJson("events"), getJson("tips")]);
      return { cities: r[0], events: r[1], tips: r[2], source: "api" };
    } catch (e) {
      // fall back to bundled data
    }
  }
  return { cities: bundledCities, events: bundledEvents, tips: bundledTips, source: "bundled" };
}
