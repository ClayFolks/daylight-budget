import * as sun from "./sun.js";
import * as data from "./data.js";

/* ---------- Free vs Pro ----------
 * Free: today's light (day length, sunrise, sunset, dawn, dusk, solar noon), 24-hour timeline, city picker and Near me.
 * Pro (license key): daylight budget, year curve, season countdown, golden-hour details, cross-check and tips.
 */
const gate = window.ClayFolksGate;
let pro = null;
function isPro() { return !!(pro && pro.isUnlocked()); }
function unlock(feature) { if (pro) pro.requirePro(feature); }

function lockedCard(cls, title, text) {
  return '<section class="card ' + cls + ' cf-locked-card" data-cf-locked="1" data-cf-feature="' + esc(title) + '">' +
    "<h2>" + esc(title) + " " + gate.pill + "</h2>" + gate.panel(title + " is part of Pro", text) + "</section>";
}

const app = document.getElementById("app");
const citySelect = document.getElementById("city");
const modeBadge = document.getElementById("mode");
const SETTINGS_KEY = "daylight.settings";
const CITY_KEY = "daylight.city";
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const state = {
  cities: [],
  events: [],
  tips: [],
  place: null,
  settings: loadSettings()
};

function loadSettings() {
  const fallback = { start: "09:00", end: "17:00", commute: 30, workdays: [1, 2, 3, 4, 5] };
  try { return Object.assign(fallback, JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}")); } catch (e) { return fallback; }
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (e) { /* ignore */ }
}

function esc(v) {
  return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function toDate(iso) { return iso ? new Date(iso) : null; }

function pct(minutes) { return Math.max(0, Math.min(100, (minutes / 1440) * 100)); }

function seg(fromMin, toMin, color) {
  if (toMin <= fromMin) return "";
  return '<i class="seg" style="left:' + pct(fromMin) + "%;width:" + (pct(toMin) - pct(fromMin)) + "%;background:" + color + '"></i>';
}

function timelineHtml(t, tz) {
  const m = function (iso) { return iso ? sun.minutesInZone(new Date(iso), tz) : null; };
  let bars = "";
  if (t.polar === "day") bars = seg(0, 1440, "var(--day)");
  else if (t.polar !== "night") {
    const dawn = m(t.dawn), rise = m(t.sunrise), gEnd = m(t.goldenMorningEnd), gStart = m(t.goldenEveningStart), set = m(t.sunset), dusk = m(t.dusk);
    if (dawn != null && rise != null) bars += seg(dawn, rise, "var(--twilight)");
    if (rise != null && set != null) bars += seg(rise, set, "var(--day)");
    if (rise != null && gEnd != null) bars += seg(rise, gEnd, "var(--gold)");
    if (gStart != null && set != null) bars += seg(gStart, set, "var(--gold)");
    if (set != null && dusk != null) bars += seg(set, dusk, "var(--twilight)");
  }
  const nowMin = sun.minutesInZone(new Date(), tz);
  return '<div class="timeline" aria-label="Today\u2019s light, midnight to midnight"><div class="track">' + bars +
    '<i class="now" style="left:' + pct(nowMin) + '%" title="Now"></i></div>' +
    '<div class="ticks"><span>12 AM</span><span>6 AM</span><span>Noon</span><span>6 PM</span><span>12 AM</span></div></div>';
}

function yearChart(profile, today) {
  const W = 720, H = 230, P = { l: 44, r: 12, t: 14, b: 26 };
  const days = profile.days;
  const polar = profile.shortest.minutes < 1 || profile.longest.minutes > 1439;
  const lo = polar ? 0 : Math.max(0, Math.floor((profile.shortest.minutes - 60) / 120) * 120);
  const hi = polar ? 1440 : Math.min(1440, Math.ceil((profile.longest.minutes + 60) / 120) * 120);
  const x = function (i) { return P.l + (i / (days.length - 1)) * (W - P.l - P.r); };
  const y = function (v) { return P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b); };
  let line = "";
  days.forEach(function (d, i) { line += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(d.minutes).toFixed(1); });
  const area = line + "L" + x(days.length - 1) + " " + y(lo) + "L" + x(0) + " " + y(lo) + "Z";
  let grid = "";
  for (let v = lo; v <= hi; v += 120) {
    grid += '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="currentColor" opacity=".12"/>' +
      '<text class="axis" x="' + (P.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v / 60 + "h</text>";
  }
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let labels = "";
  days.forEach(function (d, i) {
    if (d.date.slice(8) === "01") labels += '<text class="axis" x="' + x(i) + '" y="' + (H - 6) + '">' + months[Number(d.date.slice(5, 7)) - 1] + "</text>";
  });
  const ti = days.findIndex(function (d) { return d.date === today; });
  const marker = ti >= 0
    ? '<line x1="' + x(ti) + '" x2="' + x(ti) + '" y1="' + P.t + '" y2="' + y(lo) + '" stroke="var(--sun)" stroke-dasharray="4 4"/>' +
      '<circle cx="' + x(ti) + '" cy="' + y(days[ti].minutes) + '" r="6" fill="var(--sun)" stroke="#fff" stroke-width="2"/>'
    : "";
  return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Day length through the year">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb347" stop-opacity=".55"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></linearGradient></defs>' +
    grid + '<path d="' + area + '" fill="url(#g)"/><path d="' + line + '" fill="none" stroke="#f08a24" stroke-width="2.5"/>' + labels + marker + "</svg>";
}

async function render() {
  const place = state.place;
  const tz = place.timezone;
  const today = sun.todayIn(tz);
  const year = Number(today.slice(0, 4));
  const results = await Promise.all([
    data.sunFor(place, today),
    data.sunFor(place, sun.addDays(today, -1)),
    data.yearFor(place, year),
    data.budgetFor(place, today, state.settings)
  ]);
  const t = results[0], y = results[1], profile = results[2], week = results[3];
  const delta = t.dayLength - y.dayLength;
  const next = sun.nextEvent(state.events, today);
  const tip = sun.pickTip(state.tips, t.dayLength, today);
  const todayBudget = week.days[0];
  const name = place.name + (place.country ? ", " + place.country : "");

  const headline = t.polar === "night" ? "No sunrise today" : t.polar === "day" ? "The sun never sets today" : sun.formatDuration(t.dayLength);
  app.innerHTML =
    '<section class="hero"><div class="orb"></div><small>' + esc(name) + " · " + esc(today) + "</small>" +
      "<h1>" + esc(headline) + "</h1>" +
      "<p>" + (t.polar ? (t.polar === "night" ? "Polar night: the sun stays below the horizon all day." : "Midnight sun: it's daylight around the clock.")
        : "of daylight today, from " + esc(t.sunriseLocal) + " to " + esc(t.sunsetLocal) + ".") + "</p>" +
      '<div class="pills"><span class="pill">' + (delta >= 0 ? "☀︎ " : "☾ ") + esc(sun.formatDelta(delta)) + " vs yesterday</span>" +
        (next ? (isPro()
          ? '<span class="pill">' + esc(next.name) + (next.daysAway === 0 ? " is today" : " in " + next.daysAway + " day" + (next.daysAway === 1 ? "" : "s")) + "</span>"
          : '<span class="pill cf-pill-locked" data-cf-locked="1" data-cf-feature="Season countdown" role="button" tabindex="0" title="Season countdown is a Pro feature">Season countdown ' + gate.pill + "</span>") : "") +
        '<span class="pill">' + (t.noonAltitude >= 0 ? "Sun peaks at " + esc(t.noonAltitude) + "° high" : "Sun stays " + esc(Math.abs(t.noonAltitude)) + "° below the horizon") + "</span></div>" +
      timelineHtml(t, tz) +
    "</section>" +
    '<div class="grid">' +
      '<section class="card span-12"><h2>Today’s light</h2><div class="times">' +
        (isPro()
          ? [["Dawn", t.dawnLocal, "#3b4a8c"], ["Sunrise", t.sunriseLocal, "#ff8a3d"], ["Golden hour ends", t.goldenMorningEndLocal, "#f2a541"],
             ["Solar noon", t.solarNoonLocal, "#e8b500"], ["Golden hour starts", t.goldenEveningStartLocal, "#f2a541"], ["Sunset", t.sunsetLocal, "#e4572e"], ["Dusk", t.duskLocal, "#3b4a8c"]]
          : [["Dawn", t.dawnLocal, "#3b4a8c"], ["Sunrise", t.sunriseLocal, "#ff8a3d"],
             ["Solar noon", t.solarNoonLocal, "#e8b500"], ["Sunset", t.sunsetLocal, "#e4572e"], ["Dusk", t.duskLocal, "#3b4a8c"]])
          .map(function (r) { return '<div class="time" style="--c:' + r[2] + '"><small>' + r[0] + "</small><b>" + esc(r[1]) + "</b></div>"; }).join("") +
        (isPro() ? "" : '<div class="time cf-time-locked" data-cf-locked="1" data-cf-feature="Golden-hour details" role="button" tabindex="0" style="--c:#f2a541;cursor:pointer"><small>Golden hour</small><b>' + gate.pill + "</b></div>") +
      "</div></section>" +
      (isPro() ? '<section class="card span-7" id="budget"><h2>Your daylight budget</h2>' +
        '<div class="form">' +
          '<label>Start<input type="time" id="start" value="' + esc(state.settings.start) + '"></label>' +
          '<label>End<input type="time" id="end" value="' + esc(state.settings.end) + '"></label>' +
          '<label>Commute (min, each way)<input type="number" id="commute" min="0" max="240" step="5" value="' + esc(state.settings.commute) + '"></label>' +
        "</div>" +
        '<div class="days" role="group" aria-label="Workdays">' + DAY_NAMES.map(function (d, i) {
          return '<button type="button" data-day="' + i + '" aria-pressed="' + (state.settings.workdays.indexOf(i) !== -1) + '">' + d + "</button>";
        }).join("") + "</div>" +
        '<div class="big-numbers">' +
          "<div><b>" + (todayBudget.workday ? esc(sun.formatDuration(todayBudget.before)) : "—") + "</b><small>free before work today</small></div>" +
          "<div><b>" + (todayBudget.workday ? esc(sun.formatDuration(todayBudget.after)) : "—") + "</b><small>free after work today</small></div>" +
          "<div><b>" + esc(sun.formatDuration(week.workdayFree)) + "</b><small>free on workdays, next 7 days</small></div>" +
        "</div>" +
        '<p class="verdict">' + esc(week.verdict) + "</p>" +
        '<div class="week">' + week.days.map(function (d) {
          const h = Math.max(4, (d.daylight / 1440) * 100);
          const fill = d.daylight ? (d.free / d.daylight) * 100 : 0;
          return '<div class="col" title="' + esc(sun.formatDuration(d.free)) + ' free of ' + esc(sun.formatDuration(d.daylight)) + '"><span>' + esc(sun.formatDuration(d.free)) + "</span>" +
            '<div class="stack" style="height:' + h + '%"><i style="height:' + fill + '%"></i></div><b>' + DAY_NAMES[d.weekday] + "</b></div>";
        }).join("") + "</div>" +
        '<div class="legend"><span style="--k:linear-gradient(var(--gold),var(--sun))">Free daylight</span><span style="--k:color-mix(in srgb, var(--day) 30%, var(--bg))">Daylight while working or commuting</span></div>' +
      "</section>"
      : lockedCard("span-7", "Your daylight budget", "Work hours, commute, free daylight before and after work, the 7-day chart and verdict.")) +
      (isPro()
        ? '<section class="card span-5 chart"><h2>Day length in ' + year + "</h2>" + yearChart(profile, today) +
          '<p class="muted">Shortest: ' + esc(sun.formatDuration(profile.shortest.minutes)) + " (" + esc(profile.shortest.date.slice(5)) + ") · Longest: " +
          esc(sun.formatDuration(profile.longest.minutes)) + " (" + esc(profile.longest.date.slice(5)) + ")</p></section>"
        : lockedCard("span-5 chart", "Day length in " + year, "The year curve of day length, with the shortest and longest days.")) +
      (isPro()
        ? '<section class="card span-7 check" id="check"><h2>Cross-check</h2><p class="muted">Asking sunrise-sunset.org…</p></section>'
        : lockedCard("span-7 check", "Cross-check", "Independent sunrise and sunset check against sunrise-sunset.org.")) +
      (tip ? (isPro()
        ? '<section class="card span-5 tip"><small class="muted">Tip for today</small><h3>' + esc(tip.title) + "</h3><p>" + esc(tip.text) + "</p></section>"
        : lockedCard("span-5 tip", "Tip for today", "A daily daylight tip matched to today's day length.")) : "") +
    "</div>";

  if (!isPro()) return;
  wireBudget();
  crossCheck(place, today, t);
}

function wireBudget() {
  const rerender = function () { saveSettings(); render(); };
  ["start", "end"].forEach(function (id) {
    document.getElementById(id).addEventListener("change", function (e) { if (e.target.value) { state.settings[id] = e.target.value; rerender(); } });
  });
  document.getElementById("commute").addEventListener("change", function (e) {
    state.settings.commute = Math.max(0, Math.min(240, Number(e.target.value) || 0));
    rerender();
  });
  app.querySelectorAll("[data-day]").forEach(function (b) {
    b.addEventListener("click", function () {
      const d = Number(b.getAttribute("data-day"));
      const set = new Set(state.settings.workdays);
      if (set.has(d)) set.delete(d); else set.add(d);
      state.settings.workdays = Array.from(set).sort();
      rerender();
    });
  });
}

async function crossCheck(place, day, t) {
  const box = document.getElementById("check");
  try {
    const r = await data.crossCheck(place, day);
    if (!box.isConnected) return;
    if (!r || t.polar) {
      box.innerHTML = '<h2>Cross-check</h2><p class="muted">sunrise-sunset.org has no regular sunrise for this day here, which matches the polar result above.</p>';
      return;
    }
    const diff = Math.max(Math.abs(r.sunrise - toDate(t.sunrise)), Math.abs(r.sunset - toDate(t.sunset))) / 60000;
    box.innerHTML = "<h2>Cross-check</h2>" +
      "<p>sunrise-sunset.org says <b>" + esc(sun.formatClock(r.sunrise, place.timezone)) + "</b> to <b>" + esc(sun.formatClock(r.sunset, place.timezone)) +
      "</b> (" + esc(sun.formatDuration(r.dayLength)) + ").</p>" +
      '<p class="' + (diff <= 2 ? "ok" : "muted") + '">' + (diff <= 2 ? "✓ It matches our calculation within " + diff.toFixed(1) + " min." : "Differs by " + diff.toFixed(1) + " min.") + "</p>" +
      '<p class="muted">Live data from api.sunrise-sunset.org, a free REST API that needs no key.</p>';
  } catch (e) {
    if (box.isConnected) box.innerHTML = '<h2>Cross-check</h2><p class="muted">You are offline. The calculation above still works without the internet.</p>';
  }
}

function fillCities() {
  citySelect.innerHTML = state.cities.map(function (c) {
    return '<option value="' + esc(c.id) + '">' + esc(c.name) + " · " + esc(c.country) + "</option>";
  }).join("") + '<option value="here" hidden>My location</option>';
}

function choosePlace(id) {
  const c = state.cities.find(function (x) { return x.id === id; }) || state.cities[0];
  state.place = c;
  citySelect.value = c.id;
  try { localStorage.setItem(CITY_KEY, c.id); } catch (e) { /* ignore */ }
  const url = new URL(location.href);
  url.searchParams.set("city", c.id);
  history.replaceState(null, "", url);
  return render();
}

async function start() {
  if (window.ClayFolksPro && window.ClayFolksProConfig) {
    const cfg = window.ClayFolksProConfig;
    pro = window.ClayFolksPro.init({
      app: cfg.slug, buyAppUrl: cfg.buyAppUrl, buyAllUrl: cfg.buyAllUrl,
      freeLabel: "Free · today's light",
      onChange: function () { if (state.place) render(); }
    });
  }
  document.addEventListener("click", function (e) {
    const el = e.target.closest && e.target.closest("[data-cf-locked]");
    if (el && !isPro()) { e.preventDefault(); e.stopPropagation(); unlock(el.getAttribute("data-cf-feature") || "This"); }
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    const el = e.target.closest && e.target.closest('[data-cf-locked][role="button"]');
    if (el && !isPro()) { e.preventDefault(); unlock(el.getAttribute("data-cf-feature") || "This"); }
  });
  const m = await data.detectMode();
  modeBadge.textContent = m === "api" ? "● Live REST API" : "● Offline JSON";
  modeBadge.className = "mode " + m;
  const r = await Promise.all([data.cities(), data.events(), data.tips()]);
  state.cities = r[0]; state.events = r[1]; state.tips = r[2];
  fillCities();
  citySelect.addEventListener("change", function () { choosePlace(citySelect.value); });
  document.getElementById("locate").addEventListener("click", function () {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(function (pos) {
      state.place = {
        id: "here", name: "My location", country: "",
        lat: Math.round(pos.coords.latitude * 1000) / 1000, lng: Math.round(pos.coords.longitude * 1000) / 1000,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      };
      citySelect.value = "here";
      render();
    });
  });
  let saved = null;
  try { saved = localStorage.getItem(CITY_KEY); } catch (e) { saved = null; }
  const fromUrl = new URLSearchParams(location.search).get("city");
  await choosePlace(fromUrl || saved || "washington-d-c");
}

start().catch(function (err) {
  console.error(err);
  app.innerHTML = '<p class="loading">Something went wrong. Please refresh the page.</p>';
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
}
