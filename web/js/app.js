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
const THEME_KEY = "daylight.theme";
const COMPARE_KEY = "daylight.compare";
const PRESETS = [
  { label: "9–5 Office", start: "09:00", end: "17:00", commute: 30 },
  { label: "Early 6–2", start: "06:00", end: "14:00", commute: 20 },
  { label: "Late 11–7", start: "11:00", end: "19:00", commute: 25 },
  { label: "Student 8–3", start: "08:00", end: "15:00", commute: 15 },
  { label: "Remote 9–5", start: "09:00", end: "17:00", commute: 0 }
];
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
  const fallback = { start: "09:00", end: "17:00", commute: 30, workdays: [1, 2, 3, 4, 5], goal: 90 };
  try { return Object.assign(fallback, JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}")); } catch (e) { return fallback; }
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (e) { /* ignore */ }
}

function esc(v) {
  return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function toDate(iso) { return iso ? new Date(iso) : null; }

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(function () { el.classList.remove("show"); }, 2400);
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function initTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") document.documentElement.setAttribute("data-theme", saved);
  } catch (e) {}
  const btn = document.getElementById("theme-toggle");
  if (btn) btn.addEventListener("click", function () {
    const cur = document.documentElement.getAttribute("data-theme");
    const sysDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const next = cur === "dark" ? "light" : cur === "light" ? "dark" : (sysDark ? "light" : "dark");
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    showToast("Theme: " + next);
  });
}

function solarArcSvg(t, tz) {
  const W = 680, H = 122, horizonY = 92;
  const m = function (iso) { return iso ? sun.minutesInZone(new Date(iso), tz) : null; };
  const rise = m(t.sunrise) ?? 360, set = m(t.sunset) ?? 1080, noon = m(t.solarNoon) ?? 720;
  const nowMin = sun.minutesInZone(new Date(), tz);
  const xOf = function (min) { return 24 + (Math.max(0, Math.min(1440, min)) / 1440) * (W - 48); };
  const rx = xOf(rise), sx = xOf(set), nx = xOf(noon), curX = xOf(nowMin);
  const peakY = Math.max(18, horizonY - Math.max(18, Math.min(70, (t.noonAltitude || 35) * 0.85)));
  const isDay = nowMin >= rise && nowMin <= set;
  const frac = isDay && set > rise ? (nowMin - rise) / (set - rise) : 0;
  const curY = isDay ? horizonY - Math.sin(frac * Math.PI) * (horizonY - peakY) : horizonY + 12;
  return '<div class="solar-arc-wrap"><svg class="solar-arc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="24-hour solar arc">' +
    '<defs><linearGradient id="arcFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffd86b" stop-opacity="0.55"/><stop offset="100%" stop-color="#ffd86b" stop-opacity="0.02"/></linearGradient></defs>' +
    '<line x1="16" y1="' + horizonY + '" x2="' + (W - 16) + '" y2="' + horizonY + '" stroke="rgba(255,255,255,.28)" stroke-dasharray="4 4"/>' +
    '<path d="M ' + rx.toFixed(1) + ' ' + horizonY + ' Q ' + nx.toFixed(1) + ' ' + (peakY - (horizonY - peakY) * 0.65).toFixed(1) + ' ' + sx.toFixed(1) + ' ' + horizonY + '" fill="url(#arcFill)" stroke="#ffd86b" stroke-width="2.5"/>' +
    '<circle cx="' + curX.toFixed(1) + '" cy="' + curY.toFixed(1) + '" r="7" fill="' + (isDay ? "#ffd86b" : "#94a3b8") + '" stroke="#fff" stroke-width="2"/>' +
    '<text x="' + rx.toFixed(1) + '" y="' + (horizonY + 16) + '" text-anchor="middle" font-size="10" fill="rgba(255,255,255,.8)">Sunrise ' + esc(t.sunriseLocal) + '</text>' +
    '<text x="' + nx.toFixed(1) + '" y="' + Math.max(12, peakY - 4) + '" text-anchor="middle" font-size="10" fill="#ffd86b">Noon ' + esc(t.solarNoonLocal) + '</text>' +
    '<text x="' + sx.toFixed(1) + '" y="' + (horizonY + 16) + '" text-anchor="middle" font-size="10" fill="rgba(255,255,255,.8)">Sunset ' + esc(t.sunsetLocal) + '</text>' +
    '</svg></div>';
}

function donutSvg(segments) {
  const r = 54, cx = 70, cy = 70, C = 2 * Math.PI * r;
  let offset = 0;
  const circles = segments.map(function (s) {
    const len = (s.minutes / 1440) * C;
    const out = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + s.color + '" stroke-width="18" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
    offset += len;
    return out;
  }).join("");
  const freeMin = (segments[0] ? segments[0].minutes : 0) + (segments[2] ? segments[2].minutes : 0);
  return '<svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="24-hour daylight breakdown">' +
    circles +
    '<text x="70" y="66" text-anchor="middle" font-size="14" font-weight="800" fill="var(--ink)">' + esc(sun.formatDuration(freeMin)) + '</text>' +
    '<text x="70" y="83" text-anchor="middle" font-size="9.5" fill="var(--muted)">free sun</text>' +
    '</svg>';
}

function goalProjectionSvg(proj) {
  const W = 520, H = 160, padL = 28, padB = 24, padT = 16;
  const maxVal = Math.max(proj.goalMinutes * 1.2, ...proj.rows.map(function (r) { return r.free; }), 120);
  const bw = (W - padL - 12) / 12;
  const yOf = function (v) { return padT + (1 - v / maxVal) * (H - padT - padB); };
  const goalY = yOf(proj.goalMinutes);
  const bars = proj.rows.map(function (r, i) {
    const x = padL + i * bw + 4;
    const y = yOf(r.free);
    const h = Math.max(2, H - padB - y);
    return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw - 8).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" fill="' + (r.meetsGoal ? "var(--good)" : "var(--gold)") + '"/>' +
      '<text x="' + (x + (bw - 8) / 2).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle" font-size="10" fill="var(--muted)">' + r.month + '</text>';
  }).join("");
  return '<svg class="proj-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Monthly free daylight vs goal">' +
    bars +
    '<line x1="' + padL + '" y1="' + goalY.toFixed(1) + '" x2="' + (W - 8) + '" y2="' + goalY.toFixed(1) + '" stroke="var(--sun)" stroke-width="2" stroke-dasharray="4 4"/>' +
    '<text x="' + (W - 10) + '" y="' + Math.max(11, goalY - 4).toFixed(1) + '" text-anchor="end" font-size="10" font-weight="700" fill="var(--sun)">Goal ' + esc(sun.formatDuration(proj.goalMinutes)) + '</text>' +
    '</svg>';
}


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
  let savedCompareId = "london";
  try { savedCompareId = localStorage.getItem(COMPARE_KEY) || (place.id === "london" ? "tokyo" : "london"); } catch (e) {}
  const compareCity = state.cities.find(function (c) { return c.id === savedCompareId; }) || state.cities.find(function (c) { return c.id !== place.id; }) || place;
  const compareTimes = await data.sunFor(compareCity, sun.todayIn(compareCity.timezone));
  const rawTodaySun = sun.sunTimes(today, place.lat, place.lng);
  const donutSegs = sun.daylightDonutSegments(rawTodaySun, tz, state.settings);
  const projection = sun.seasonalGoalProjection(year, place.lat, place.lng, tz, state.settings, state.settings.goal || 90);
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
      solarArcSvg(t, tz) + timelineHtml(t, tz) +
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
        '<div class="presets" role="group" aria-label="Schedule presets">' +
        PRESETS.map(function (p) {
          const active = state.settings.start === p.start && state.settings.end === p.end && Number(state.settings.commute) === p.commute;
          return '<button type="button" class="preset-btn' + (active ? " active" : "") + '" data-preset="' + esc(p.start + "|" + p.end + "|" + p.commute) + '">' + esc(p.label) + "</button>";
        }).join("") + "</div>" +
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
        '<div class="goal-row"><label for="goal-slider"><b>Daily outdoor sun goal:</b> <span id="goal-val">' + esc(sun.formatDuration(state.settings.goal || 90)) + '</span></label>' +
          '<input id="goal-slider" type="range" min="30" max="240" step="15" value="' + esc(state.settings.goal || 90) + '"></div>' +
        '<div class="donut-row">' + donutSvg(donutSegs) + '<div class="donut-legend">' +
          donutSegs.map(function (s) { return '<div><span><i style="background:' + s.color + '"></i>' + esc(s.label) + '</span><b>' + esc(sun.formatDuration(s.minutes)) + '</b></div>'; }).join("") +
        '</div></div>' +
        '<div class="export-row"><button type="button" class="btn-sm primary" id="export-csv">Export 12-Month CSV</button><button type="button" class="btn-sm" id="export-json">Export Schedule JSON</button></div>' +
      "</section>"
      : lockedCard("span-7", "Your daylight budget", "Work hours, commute, free daylight before and after work, the 7-day chart and verdict.")) +
      (isPro()
        ? '<section class="card span-5 chart"><h2>Day length in ' + year + "</h2>" + yearChart(profile, today) +
          '<p class="muted">Shortest: ' + esc(sun.formatDuration(profile.shortest.minutes)) + " (" + esc(profile.shortest.date.slice(5)) + ") · Longest: " +
          esc(sun.formatDuration(profile.longest.minutes)) + " (" + esc(profile.longest.date.slice(5)) + ")</p>" +
          '<h3 style="margin:14px 0 4px;font-size:1rem">Seasonal Goal Projection (' + projection.monthsMeetingGoal + '/12 months hit goal)</h3>' +
          goalProjectionSvg(projection) + "</section>"
        : lockedCard("span-5 chart", "Day length in " + year, "The year curve of day length, with the shortest and longest days.")) +
      (isPro()
        ? '<section class="card span-7 check" id="check"><h2>Cross-check</h2><p class="muted">Asking sunrise-sunset.org…</p></section>'
        : lockedCard("span-7 check", "Cross-check", "Independent sunrise and sunset check against sunrise-sunset.org.")) +
      (tip ? (isPro()
        ? '<section class="card span-5 tip"><small class="muted">Tip for today</small><h3>' + esc(tip.title) + "</h3><p>" + esc(tip.text) + "</p></section>"
        : lockedCard("span-5 tip", "Tip for today", "A daily daylight tip matched to today's day length.")) : "") +
    '<section class="card span-12" id="compare-card"><h2>City Daylight Comparator</h2>' +
        '<div class="goal-row"><label for="compare-city">Compare <b>' + esc(place.name) + '</b> against:</label>' +
          '<select id="compare-city" style="padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">' +
            state.cities.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === compareCity.id ? " selected" : "") + '>' + esc(c.name) + " · " + esc(c.country) + "</option>"; }).join("") +
          '</select></div>' +
        '<div class="compare-grid">' +
          '<div class="compare-stat"><small>' + esc(place.name) + ' today</small><b>' + esc(sun.formatDuration(t.dayLength)) + '</b><small>' + esc(t.sunriseLocal) + ' → ' + esc(t.sunsetLocal) + '</small></div>' +
          '<div class="compare-stat"><small>' + esc(compareCity.name) + ' today</small><b>' + esc(sun.formatDuration(compareTimes.dayLength)) + '</b><small>' + esc(compareTimes.sunriseLocal) + ' → ' + esc(compareTimes.sunsetLocal) + '</small></div>' +
          '<div class="compare-stat"><small>Daylight difference</small><b>' + esc(sun.formatDelta(t.dayLength - compareTimes.dayLength)) + '</b><small>' + (t.dayLength >= compareTimes.dayLength ? esc(place.name) + ' has more sun today' : esc(compareCity.name) + ' has more sun today') + '</small></div>' +
        '</div></section>' + "</div>";
  const cmpSel = document.getElementById("compare-city");
  if (cmpSel) cmpSel.addEventListener("change", function (e) { try { localStorage.setItem(COMPARE_KEY, e.target.value); } catch (err) {} render(); });

  if (!isPro()) return;
  state._lastProj = projection;
  wireBudget();
  crossCheck(place, today, t);
}

function wireBudget() {
  app.querySelectorAll("[data-preset]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const parts = btn.getAttribute("data-preset").split("|");
      state.settings.start = parts[0];
      state.settings.end = parts[1];
      state.settings.commute = Number(parts[2]) || 0;
      saveSettings();
      showToast("Applied preset: " + btn.textContent);
      render();
    });
  });
  const goalSlider = document.getElementById("goal-slider");
  if (goalSlider) {
    goalSlider.addEventListener("input", function (e) {
      state.settings.goal = Number(e.target.value) || 90;
      const gv = document.getElementById("goal-val");
      if (gv) gv.textContent = sun.formatDuration(state.settings.goal);
    });
    goalSlider.addEventListener("change", function () { saveSettings(); render(); });
  }
  const csvBtn = document.getElementById("export-csv");
  if (csvBtn) csvBtn.addEventListener("click", function () {
    if (!state._lastProj) return;
    downloadFile("daylight-budget-" + state.place.id + ".csv", sun.formatDaylightCsv(state.place.name, state._lastProj), "text/csv;charset=utf-8");
    showToast("Exported 12-month CSV");
  });
  const jsonBtn = document.getElementById("export-json");
  if (jsonBtn) jsonBtn.addEventListener("click", function () {
    downloadFile("daylight-budget-" + state.place.id + ".json", JSON.stringify({ city: state.place, settings: state.settings, projection: state._lastProj }, null, 2), "application/json");
    showToast("Exported Schedule JSON");
  });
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
  initTheme();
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
