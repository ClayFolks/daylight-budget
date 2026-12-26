// Daylight Budget — Solar Ephemeris & Daylight Planning Studio (web application).
import * as E from "./ephemeris.js";

const VIEWS = ["ephemeris", "year", "planner", "table", "export"];
const LS = { theme: "dlb_theme", place: "dlb_place_v1", custom: "dlb_custom_places_v1" };
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const state = {
  cities: [], view: "ephemeris",
  place: null, placeB: null,
  day: null, hour12: false,
  workStart: "09:00", workEnd: "17:00", commute: 30,
  tableMode: "month",
  exportRange: "month", exportGolden: true,
  pro: null,
};

function isPro() { return !!(state.pro && state.pro.isUnlocked()); }
function requirePro(f) { if (isPro()) return true; if (state.pro && state.pro.requirePro) state.pro.requirePro(f); return false; }
function load(k, fb) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch { return fb; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove("show"), 2200); }
function download(name, text, type) {
  const blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function localToday(tz) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
  catch { return new Date().toISOString().slice(0, 10); }
}
const fm = (m) => E.formatMinutes(m, state.hour12);
function clockToMin(s) { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : 0; }
function placeName(p) { return p.name + (p.country && !p.name.includes(p.country) ? ", " + p.country : ""); }
function coordText(p) { return Math.abs(p.lat).toFixed(4) + "° " + (p.lat >= 0 ? "N" : "S") + ", " + Math.abs(p.lng).toFixed(4) + "° " + (p.lng >= 0 ? "E" : "W"); }

function allPlaces() {
  return state.cities.concat(load(LS.custom, []));
}
function findPlace(id) { return allPlaces().find((p) => p.id === id); }

function placeControls(which) {
  const p = which === "B" ? state.placeB : state.place;
  const opts = allPlaces().map((c) => '<option value="' + esc(c.id) + '"' + (p && c.id === p.id ? " selected" : "") + ">" + esc(placeName(c)) + "</option>").join("");
  return '<label class="inline">' + (which === "B" ? "City B" : "Location") + ' <select data-place="' + which + '">' + opts + '<option value="__custom"' + (p && p.custom ? " selected" : "") + ">Custom coordinates…</option></select></label>";
}

function locationPanel() {
  const p = state.place;
  return '<section class="panel"><div class="body toolbar loc-bar">' + placeControls("A") +
    '<label class="inline">Date <input type="date" id="day" value="' + esc(state.day) + '"></label>' +
    '<button class="small" type="button" data-day-step="-1" aria-label="Previous day">‹</button><button class="small" type="button" data-today>Today</button><button class="small" type="button" data-day-step="1" aria-label="Next day">›</button>' +
    '<button class="small" type="button" data-locate>Use my location</button>' +
    '<label class="inline"><input type="checkbox" id="hour12"' + (state.hour12 ? " checked" : "") + "> 12-hour clock</label>" +
    '<span class="spacer" style="flex:1"></span><span class="sub muted">' + esc(coordText(p)) + " · " + esc(p.timezone) + "</span>" +
    (p.custom ? '<span class="toolbar custom-coords"><label class="inline">Lat <input type="number" id="clat" step="0.0001" min="-90" max="90" value="' + p.lat + '"></label><label class="inline">Lon <input type="number" id="clng" step="0.0001" min="-180" max="180" value="' + p.lng + '"></label><label class="inline">Time zone <input type="text" id="ctz" value="' + esc(p.timezone) + '" style="width:150px"></label><button class="small" type="button" data-apply-custom>Apply</button></span>' : "") +
    "</div></section>";
}

/* ---------------- charts ---------------- */

function arcSvg(p, day) {
  const W = 760, H = 300, padL = 44, padR = 16, padT = 16, padB = 30;
  const x = (m) => padL + (m / 1440) * (W - padL - padR);
  const yMin = -24, yMax = 90;
  const y = (el) => padT + ((yMax - Math.max(yMin, Math.min(yMax, el))) / (yMax - yMin)) * (H - padT - padB);
  let s = '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Solar elevation over 24 hours">';
  const bands = [[-4, 6, "rgba(217,164,65,.16)"], [-6, -4, "rgba(76,141,255,.16)"], [-18, -6, "rgba(120,130,160,.10)"]];
  for (const [lo, hi, col] of bands) s += '<rect x="' + padL + '" y="' + y(hi).toFixed(1) + '" width="' + (W - padL - padR) + '" height="' + (y(lo) - y(hi)).toFixed(1) + '" fill="' + col + '"/>';
  for (let el = -20; el <= 90; el += 10) {
    s += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(el).toFixed(1) + '" y2="' + y(el).toFixed(1) + '" stroke="' + (el === 0 ? "var(--line-strong)" : "var(--line)") + '"/>';
    s += '<text x="' + (padL - 6) + '" y="' + (y(el) + 3).toFixed(1) + '" font-size="10" text-anchor="end">' + el + "°</text>";
  }
  for (let h = 0; h <= 24; h += 3) {
    s += '<text x="' + x(h * 60).toFixed(1) + '" y="' + (H - 10) + '" font-size="10" text-anchor="middle">' + String(h).padStart(2, "0") + ":00</text>";
  }
  const pts = [];
  for (let m = 0; m <= 1440; m += 5) pts.push([x(m), y(E.solarPosition(day, m, p.lat, p.lng, p.timezone).elevation)]);
  s += '<path d="M ' + pts.map((q) => q[0].toFixed(1) + " " + q[1].toFixed(1)).join(" L ") + '" fill="none" stroke="var(--warn)" stroke-width="2"/>';
  const e = E.ephemeris(day, p.lat, p.lng, p.timezone);
  if (e.solarNoon != null) {
    const nx = x(((e.solarNoon % 1440) + 1440) % 1440);
    s += '<line x1="' + nx.toFixed(1) + '" x2="' + nx.toFixed(1) + '" y1="' + padT + '" y2="' + (H - padB) + '" stroke="var(--accent)" stroke-dasharray="3 3"/>';
    s += '<text x="' + (nx + 4).toFixed(1) + '" y="' + (padT + 10) + '" font-size="10" style="fill:var(--accent)">solar noon ' + esc(fm(e.solarNoon)) + "</text>";
  }
  s += "</svg>";
  return s;
}

function yearSvg(places, year) {
  const W = 900, H = 340, padL = 52, padR = 16, padT = 14, padB = 32;
  const n = E.daysInYear(year);
  const x = (i) => padL + (i / (n - 1)) * (W - padL - padR);
  const y = (mins) => padT + (1 - mins / 1440) * (H - padT - padB);
  let s = '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Annual daylight curve">';
  for (let h = 0; h <= 24; h += 4) {
    s += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(h * 60).toFixed(1) + '" y2="' + y(h * 60).toFixed(1) + '" stroke="var(--line)"/>';
    s += '<text x="' + (padL - 6) + '" y="' + (y(h * 60) + 3).toFixed(1) + '" font-size="10" text-anchor="end">' + h + " h</text>";
  }
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let m = 0; m < 12; m++) {
    const i = Math.round((Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 86400000);
    s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 12) + '" font-size="10">' + months[m] + "</text>";
  }
  const colors = ["var(--warn)", "var(--accent)"];
  places.forEach((p, k) => {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const day = E.addDays(year + "-01-01", i);
      pts.push(x(i).toFixed(1) + " " + y(E.dayLengthMinutes(day, p.lat, p.lng)).toFixed(1));
    }
    s += '<path d="M ' + pts.join(" L ") + '" fill="none" stroke="' + colors[k] + '" stroke-width="2"' + (k ? ' stroke-dasharray="5 3"' : "") + "/>";
  });
  const di = Math.round((Date.parse(state.day + "T00:00:00Z") - Date.UTC(year, 0, 1)) / 86400000);
  if (di >= 0 && di < n) s += '<line x1="' + x(di).toFixed(1) + '" x2="' + x(di).toFixed(1) + '" y1="' + padT + '" y2="' + (H - padB) + '" stroke="var(--muted)" stroke-dasharray="2 3"/>';
  s += "</svg>";
  return s;
}

/* ---------------- views ---------------- */

function twilightRows(e) {
  const rows = [
    ["Astronomical dawn", e.astroDawn, "Sun 18° below horizon; sky fully dark before"],
    ["Nautical dawn", e.nauticalDawn, "Sun 12° below horizon; horizon becomes visible"],
    ["Blue hour (morning)", e.civilDawn, "Civil dawn, sun 6° below horizon"],
    ["Blue hour ends / golden begins", e.blueMorningStart, "Sun 4° below horizon"],
    ["Sunrise", e.sunrise, "Upper limb on horizon, refraction included"],
    ["Golden hour ends (morning)", e.goldenMorningEnd, "Sun 6° above horizon"],
    ["Solar noon", e.solarNoon, "Sun crosses the meridian; elevation " + e.noonElevation.toFixed(1) + "°"],
    ["Golden hour begins (evening)", e.goldenEveningStart, "Sun 6° above horizon"],
    ["Sunset", e.sunset, "Upper limb on horizon"],
    ["Golden ends / blue begins", e.blueEveningEnd, "Sun 4° below horizon"],
    ["Blue hour ends (evening)", e.civilDusk, "Civil dusk, sun 6° below horizon"],
    ["Nautical dusk", e.nauticalDusk, "Sun 12° below horizon"],
    ["Astronomical dusk", e.astroDusk, "Sun 18° below horizon; full darkness after"],
  ];
  return rows.map(([a, b, c]) => "<tr><td>" + a + '</td><td class="mono">' + esc(fm(b)) + '</td><td class="small muted">' + esc(c) + "</td></tr>").join("");
}

function viewEphemeris() {
  const p = state.place;
  const e = E.ephemeris(state.day, p.lat, p.lng, p.timezone);
  const year = +state.day.slice(0, 4);
  const sol = E.solstices(year, p.lat, p.lng);
  const prev = E.dayLengthMinutes(E.addDays(state.day, -1), p.lat, p.lng);
  const polar = e.polar === "day" ? "Midnight sun (sun does not set)" : e.polar === "night" ? "Polar night (sun does not rise)" : "";
  return '<div class="view">' + locationPanel() +
    '<div class="kpis">' +
    '<div class="kpi"><div class="k">Sunrise</div><div class="v">' + esc(fm(e.sunrise)) + '</div><div class="n">' + (polar || "upper limb on horizon") + "</div></div>" +
    '<div class="kpi"><div class="k">Sunset</div><div class="v">' + esc(fm(e.sunset)) + '</div><div class="n">solar noon ' + esc(fm(e.solarNoon)) + "</div></div>" +
    '<div class="kpi"><div class="k">Day length</div><div class="v accent">' + E.formatDuration(e.dayLength) + '</div><div class="n">' + E.formatDelta(e.dayLength - prev) + " vs. previous day</div></div>" +
    '<div class="kpi"><div class="k">vs. summer solstice</div><div class="v">' + E.formatDelta(e.dayLength - sol.summer.len) + '</div><div class="n">' + esc(sol.summer.day) + " · " + E.formatDuration(sol.summer.len) + "</div></div>" +
    '<div class="kpi"><div class="k">vs. winter solstice</div><div class="v">' + E.formatDelta(e.dayLength - sol.winter.len) + '</div><div class="n">' + esc(sol.winter.day) + " · " + E.formatDuration(sol.winter.len) + "</div></div>" +
    '<div class="kpi"><div class="k">Noon elevation</div><div class="v">' + e.noonElevation.toFixed(1) + '°</div><div class="n">declination ' + e.declination.toFixed(2) + "°</div></div>" +
    "</div>" +
    '<div class="cols c-side-r"><section class="panel"><header><h2>24-hour solar arc · ' + esc(placeName(p)) + '</h2><span class="spacer"></span><span class="sub">' + esc(state.day) + '</span></header><div class="body tight" style="padding:6px">' + arcSvg(p, state.day) + '</div>' +
    '<div class="legend"><span><i style="background:rgba(217,164,65,.6)"></i>Golden hour (−4° to 6°)</span><span><i style="background:rgba(76,141,255,.6)"></i>Blue hour (−6° to −4°)</span><span><i style="background:rgba(120,130,160,.5)"></i>Twilight (−18° to −6°)</span></div><p class="swipe-hint">Swipe sideways to see the full 24-hour arc.</p></section>' +
    '<section class="panel"><header><h2>Solar parameters</h2></header><div class="body"><dl class="kv">' +
    "<dt>Equation of time</dt><dd>" + (e.equationOfTime >= 0 ? "+" : "") + e.equationOfTime.toFixed(2) + " min</dd>" +
    "<dt>Solar declination</dt><dd>" + e.declination.toFixed(2) + "°</dd>" +
    "<dt>UTC offset</dt><dd>" + (e.utcOffset >= 0 ? "+" : "−") + E.formatDuration(Math.abs(e.utcOffset)).replace(" h ", ":").replace(" min", "") + "</dd>" +
    "<dt>Sun above 10°</dt><dd>" + E.hoursAbove(state.day, p.lat, p.lng, 10).toFixed(2) + " h</dd>" +
    "<dt>Civil daylight</dt><dd>" + (e.civilDawn != null && e.civilDusk != null ? E.formatDuration(e.civilDusk - e.civilDawn) : "—") + "</dd>" +
    "<dt>Coordinates</dt><dd>" + esc(coordText(p)) + "</dd></dl>" +
    '<p class="small muted" style="margin-top:8px">Times use the NOAA solar position algorithm with the IANA time zone rules for the selected date, including daylight saving time.</p></div></section></div>' +
    '<section class="panel"><header><h2>Twilight, golden hour &amp; blue hour</h2><span class="spacer"></span><span class="sub">' + esc(state.day) + '</span></header><div class="table-wrap" style="max-height:none"><table class="grid"><thead><tr><th>Event</th><th>Local time</th><th>Definition</th></tr></thead><tbody>' + twilightRows(e) + "</tbody></table></div></section></div>";
}

function viewYear() {
  const p = state.place;
  const year = +state.day.slice(0, 4);
  const compare = isPro() && state.placeB;
  const places = compare ? [p, state.placeB] : [p];
  const sol = E.solstices(year, p.lat, p.lng);
  const curve = E.yearCurve(year, p.lat, p.lng, p.timezone);
  const total = curve.reduce((s, e) => s + e.dayLength, 0) / 60;
  // monthly summary
  const months = [];
  for (let m = 0; m < 12; m++) {
    const rows = curve.filter((e) => +e.day.slice(5, 7) === m + 1);
    const avg = rows.reduce((s, e) => s + e.dayLength, 0) / rows.length;
    const b = compare ? rows.reduce((s, e) => s + E.dayLengthMinutes(e.day, state.placeB.lat, state.placeB.lng), 0) / rows.length : null;
    months.push({ m, avg, b, first: rows[0], mid: rows[Math.floor(rows.length / 2)] });
  }
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return '<div class="view">' + locationPanel() +
    '<div class="kpis"><div class="kpi"><div class="k">Longest day ' + year + '</div><div class="v">' + E.formatDuration(sol.summer.len) + '</div><div class="n">' + esc(sol.summer.day) + "</div></div>" +
    '<div class="kpi"><div class="k">Shortest day ' + year + '</div><div class="v">' + E.formatDuration(sol.winter.len) + '</div><div class="n">' + esc(sol.winter.day) + "</div></div>" +
    '<div class="kpi"><div class="k">Seasonal swing</div><div class="v accent">' + E.formatDuration(sol.summer.len - sol.winter.len) + '</div><div class="n">longest minus shortest day</div></div>' +
    '<div class="kpi"><div class="k">Annual daylight</div><div class="v">' + Math.round(total).toLocaleString() + ' h</div><div class="n">sum of daily day lengths</div></div></div>' +
    '<section class="panel"><header><h2>Annual daylight curve · ' + year + '</h2><span class="spacer"></span>' +
    (isPro() ? placeControls("B") : '<button class="small" type="button" data-unlock="City comparison">Compare a second city <span class="tag pro">PRO</span></button>') +
    '</header><div class="body tight" style="padding:6px">' + yearSvg(places, year) + "</div>" +
    '<div class="legend"><span><i style="background:var(--warn)"></i>' + esc(placeName(p)) + "</span>" + (compare ? '<span><i style="background:var(--accent)"></i>' + esc(placeName(state.placeB)) + "</span>" : "") + '<span class="muted">Dashed vertical line: selected date</span></div></section>' +
    '<section class="panel"><header><h2>Monthly summary</h2></header><div class="table-wrap" style="max-height:none"><table class="grid"><thead><tr><th>Month</th><th class="num">Average day length</th><th>1st: sunrise</th><th>1st: sunset</th><th>15th: day length</th>' + (compare ? '<th class="num">' + esc(state.placeB.name) + " average</th><th class=\"num\">Difference</th>" : "") + "</tr></thead><tbody>" +
    months.map((r) => "<tr><td>" + names[r.m] + '</td><td class="num">' + E.formatDuration(r.avg) + '</td><td class="mono">' + esc(fm(r.first.sunrise)) + '</td><td class="mono">' + esc(fm(r.first.sunset)) + "</td><td>" + E.formatDuration(r.mid.dayLength) + "</td>" + (compare ? '<td class="num">' + E.formatDuration(r.b) + '</td><td class="num">' + E.formatDelta(r.avg - r.b) + "</td>" : "") + "</tr>").join("") +
    "</tbody></table></div></section></div>";
}

function budgetBlock(p, e) {
  const b = E.daylightBudget(e, { workStart: clockToMin(state.workStart), workEnd: clockToMin(state.workEnd), commute: +state.commute });
  return { p, e, b };
}

function viewPlanner() {
  const p = state.place;
  if (!isPro()) {
    const e = E.ephemeris(state.day, p.lat, p.lng, p.timezone);
    const b = E.daylightBudget(e, { workStart: 9 * 60, workEnd: 17 * 60, commute: 30 });
    return '<div class="view">' + locationPanel() +
      '<div class="kpis"><div class="kpi"><div class="k">Daylight during 09:00–17:00</div><div class="v">' + E.formatDuration(b.duringWork) + '</div><div class="n">standard workday</div></div>' +
      '<div class="kpi"><div class="k">Daylight outside work</div><div class="v accent">' + E.formatDuration(b.outdoorWindow) + '</div><div class="n">before 09:00 + after 17:00</div></div></div>' +
      '<div class="lockbox"><strong>Daylight planning and city comparison are Pro workflows</strong><p>Pro adds custom work or school hours, commute daylight, photography windows (golden and blue hour), solar-energy hours, and side-by-side comparison of two cities.</p><button class="primary" type="button" data-unlock="The daylight planner">Unlock Pro</button></div></div>';
  }
  const B = state.placeB || allPlaces()[1];
  const rows = [p, B].map((pl) => budgetBlock(pl, E.ephemeris(state.day, pl.lat, pl.lng, pl.timezone)));
  const metrics = [
    ["Day length", (r) => E.formatDuration(r.e.dayLength)],
    ["Sunrise / sunset", (r) => fm(r.e.sunrise) + " / " + fm(r.e.sunset)],
    ["Civil dawn / dusk", (r) => fm(r.e.civilDawn) + " / " + fm(r.e.civilDusk)],
    ["Daylight during schedule", (r) => E.formatDuration(r.b.duringWork)],
    ["Daylight before schedule (outdoor)", (r) => E.formatDuration(r.b.beforeWork)],
    ["Daylight after schedule (outdoor)", (r) => E.formatDuration(r.b.afterWork)],
    ["Morning commute in daylight", (r) => E.formatDuration(r.b.morningCommuteLight) + " of " + state.commute + " min"],
    ["Evening commute in daylight", (r) => E.formatDuration(r.b.eveningCommuteLight) + " of " + state.commute + " min"],
    ["Morning golden hour", (r) => fm(r.e.sunrise) + " – " + fm(r.e.goldenMorningEnd)],
    ["Evening golden hour", (r) => fm(r.e.goldenEveningStart) + " – " + fm(r.e.sunset)],
    ["Evening blue hour", (r) => fm(r.e.blueEveningEnd) + " – " + fm(r.e.civilDusk)],
    ["Sun above 10° (solar-energy hours)", (r) => E.hoursAbove(state.day, r.p.lat, r.p.lng, 10).toFixed(2) + " h"],
    ["Noon elevation", (r) => r.e.noonElevation.toFixed(1) + "°"],
  ];
  return '<div class="view">' + locationPanel() +
    '<section class="panel"><header><h2>Schedule</h2><span class="spacer"></span>' + placeControls("B") + '</header><div class="body toolbar">' +
    '<label class="inline">Start <input type="time" id="workStart" value="' + esc(state.workStart) + '"></label>' +
    '<label class="inline">End <input type="time" id="workEnd" value="' + esc(state.workEnd) + '"></label>' +
    '<label class="inline">Commute (min) <input type="number" id="commute" min="0" max="240" value="' + esc(state.commute) + '" style="width:70px"></label>' +
    '<span class="sub muted">Used for outdoor, commute, photography and energy budgets.</span></div></section>' +
    '<section class="panel"><header><h2>Side-by-side daylight budget · ' + esc(state.day) + '</h2></header><div class="table-wrap" style="max-height:none"><table class="grid"><thead><tr><th>Metric</th><th>' + esc(placeName(p)) + "</th><th>" + esc(placeName(B)) + "</th></tr></thead><tbody>" +
    metrics.map(([label, fn]) => "<tr><td>" + label + "</td><td>" + esc(fn(rows[0])) + "</td><td>" + esc(fn(rows[1])) + "</td></tr>").join("") +
    "</tbody></table></div></section>" +
    '<section class="panel"><header><h2>Solar arcs compared</h2></header><div class="body cols c-2"><figure><figcaption class="small muted">' + esc(placeName(p)) + "</figcaption>" + arcSvg(p, state.day) + '</figure><figure><figcaption class="small muted">' + esc(placeName(B)) + "</figcaption>" + arcSvg(B, state.day) + "</figure></div></section></div>";
}

function tableDays() {
  if (state.tableMode === "year") {
    const year = +state.day.slice(0, 4);
    return Array.from({ length: E.daysInYear(year) }, (_, i) => E.addDays(year + "-01-01", i));
  }
  const ym = state.day.slice(0, 7);
  const n = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => ym + "-" + String(i + 1).padStart(2, "0"));
}

function viewTable() {
  const p = state.place;
  const days = tableDays();
  const rows = days.map((d) => E.ephemeris(d, p.lat, p.lng, p.timezone));
  return '<div class="view">' + locationPanel() + '<section class="panel"><header><h2>Ephemeris table · ' + esc(placeName(p)) + '</h2><div class="seg"><button class="small" type="button" data-table="month" aria-pressed="' + (state.tableMode === "month") + '">Month</button><button class="small" type="button" data-table="year" aria-pressed="' + (state.tableMode === "year") + '">Year' + (isPro() ? "" : ' <span class="tag pro">PRO</span>') + '</button></div><span class="spacer"></span><span class="sub">' + rows.length + " days</span></header>" +
    '<div class="table-wrap" style="max-height:620px"><table class="grid"><thead><tr><th>Date</th><th>Astro dawn</th><th>Civil dawn</th><th>Sunrise</th><th>Golden AM end</th><th>Solar noon</th><th>Golden PM start</th><th>Sunset</th><th>Civil dusk</th><th>Astro dusk</th><th class="num">Day length</th><th class="num">Noon elev.</th></tr></thead><tbody>' +
    rows.map((e) => '<tr' + (e.day === state.day ? ' class="sel"' : "") + '><td class="mono">' + e.day + '</td><td class="mono">' + esc(fm(e.astroDawn)) + '</td><td class="mono">' + esc(fm(e.civilDawn)) + '</td><td class="mono">' + esc(fm(e.sunrise)) + '</td><td class="mono">' + esc(fm(e.goldenMorningEnd)) + '</td><td class="mono">' + esc(fm(e.solarNoon)) + '</td><td class="mono">' + esc(fm(e.goldenEveningStart)) + '</td><td class="mono">' + esc(fm(e.sunset)) + '</td><td class="mono">' + esc(fm(e.civilDusk)) + '</td><td class="mono">' + esc(fm(e.astroDusk)) + '</td><td class="num">' + E.formatDuration(e.dayLength) + '</td><td class="num">' + e.noonElevation.toFixed(1) + "°</td></tr>").join("") +
    "</tbody></table></div></section></div>";
}

function exportDays() {
  if (state.exportRange === "year") { const y = +state.day.slice(0, 4); return Array.from({ length: E.daysInYear(y) }, (_, i) => E.addDays(y + "-01-01", i)); }
  if (state.exportRange === "day") return [state.day];
  const ym = state.day.slice(0, 7);
  const n = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => ym + "-" + String(i + 1).padStart(2, "0"));
}

function viewExport() {
  const p = state.place;
  const rows = exportDays().map((d) => E.ephemeris(d, p.lat, p.lng, p.timezone));
  return '<div class="view"><div class="cols c-2"><section class="panel"><header><h2>Ephemeris export · ' + esc(placeName(p)) + '</h2><span class="spacer"></span>' + (isPro() ? "" : '<span class="tag pro">PRO</span>') + '</header><div class="body stack">' +
    '<div class="toolbar"><label class="inline">Range <select id="export-range"><option value="day"' + (state.exportRange === "day" ? " selected" : "") + ">Selected day</option><option value=\"month\"" + (state.exportRange === "month" ? " selected" : "") + ">Selected month</option><option value=\"year\"" + (state.exportRange === "year" ? " selected" : "") + ">Full year</option></select></label>" +
    '<label class="inline"><input type="checkbox" id="export-golden"' + (state.exportGolden ? " checked" : "") + "> Include golden-hour events in calendar</label><span class=\"sub muted\">" + rows.length + " days</span></div>" +
    '<div class="export-grid"><div class="export-item"><strong>Calendar (.ics)</strong><p class="small muted">Sunrise and sunset events (optionally golden hour) for import into calendar apps.</p><button class="primary" type="button" data-export="ics">Export ICS</button></div>' +
    '<div class="export-item"><strong>CSV spreadsheet</strong><p class="small muted">All events, day length, noon elevation, declination and equation of time.</p><button type="button" data-export="csv">Export CSV</button></div>' +
    '<div class="export-item"><strong>JSON data</strong><p class="small muted">Structured ephemeris records.</p><button type="button" data-export="json">Export JSON</button></div>' +
    '<div class="export-item"><strong>Printable ephemeris</strong><p class="small muted">Print or save as PDF.</p><button type="button" data-export="print">Print</button></div></div>' +
    (isPro() ? "" : '<div class="notice pro">Exports are a Pro workflow. The preview shows the CSV format.</div>') + "</div></section>" +
    '<section class="panel"><header><h2>CSV preview</h2></header><div class="body"><pre class="preview">' + esc(E.exportCsv(placeName(p), rows.slice(0, 7))) + "</pre></div></section></div></div>";
}

function render() {
  $("#main").innerHTML = { ephemeris: viewEphemeris, year: viewYear, planner: viewPlanner, table: viewTable, export: viewExport }[state.view]();
  $$(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.view === state.view)));
  $("#status-left").textContent = "NOAA solar position algorithm · " + placeName(state.place) + " · " + state.day + " · " + (isPro() ? "Pro license active" : "Free tier");
}
function go(v) {
  state.view = VIEWS.includes(v) ? v : "ephemeris";
  if (location.hash.slice(1) !== state.view) history.replaceState(null, "", "#" + state.view);
  render();
  $("#main").scrollTop = 0;
}
function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  $("#theme-toggle").textContent = theme === "dark" ? "Light" : "Dark";
  try { localStorage.setItem(LS.theme, theme); } catch {}
}
function persistPlace() { save(LS.place, { a: state.place, b: state.placeB }); }

document.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.classList.contains("tab")) return go(t.dataset.view);
  if (t.id === "theme-toggle") return setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  if (t.id === "help-btn") return $("#help").showModal();
  if (t.hasAttribute("data-close")) return $("#help").close();
  if (t.dataset.unlock) return requirePro(t.dataset.unlock);
  if (t.dataset.dayStep) { state.day = E.addDays(state.day, +t.dataset.dayStep); return render(); }
  if (t.hasAttribute("data-today")) { state.day = localToday(state.place.timezone); return render(); }
  if (t.hasAttribute("data-locate")) {
    if (!navigator.geolocation) return toast("Location is not available in this browser");
    navigator.geolocation.getCurrentPosition((pos) => {
      state.place = { id: "__custom", name: "My location", lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", custom: true };
      persistPlace(); render();
    }, () => toast("Location permission was not granted"));
    return;
  }
  if (t.hasAttribute("data-apply-custom")) {
    const lat = parseFloat($("#clat").value), lng = parseFloat($("#clng").value), tz = $("#ctz").value.trim() || "UTC";
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) return toast("Enter latitude −90…90 and longitude −180…180");
    try { E.tzOffsetMinutes(new Date(), tz); } catch { return toast("Unknown IANA time zone, e.g. America/New_York"); }
    state.place = { id: "__custom", name: "Custom location", lat, lng, timezone: tz, custom: true };
    persistPlace(); render(); return;
  }
  if (t.dataset.table) {
    if (t.dataset.table === "year" && !isPro() && !requirePro("The full-year ephemeris table")) return;
    state.tableMode = t.dataset.table; return render();
  }
  if (t.dataset.export) {
    if (!isPro() && !requirePro("Ephemeris export")) return;
    const p = state.place;
    const rows = exportDays().map((d) => E.ephemeris(d, p.lat, p.lng, p.timezone));
    const base = "daylight-" + p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    if (t.dataset.export === "ics") download(base + ".ics", E.exportIcs(placeName(p), rows, { golden: state.exportGolden }), "text/calendar");
    if (t.dataset.export === "csv") download(base + ".csv", E.exportCsv(placeName(p), rows), "text/csv");
    if (t.dataset.export === "json") download(base + ".json", E.exportJson(placeName(p), rows), "application/json");
    if (t.dataset.export === "print") window.print();
  }
});

document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.place) {
    const which = t.dataset.place;
    if (which === "B" && !isPro()) { requirePro("City comparison"); return render(); }
    let p;
    if (t.value === "__custom") {
      const base = which === "B" ? state.placeB : state.place;
      p = { id: "__custom", name: "Custom location", lat: base ? base.lat : 0, lng: base ? base.lng : 0, timezone: base ? base.timezone : "UTC", custom: true };
      if (which === "B") return toast("Custom coordinates for City B: set them as Location first, then compare");
    } else p = findPlace(t.value);
    if (!p) return;
    if (which === "B") state.placeB = p; else state.place = p;
    persistPlace(); render();
  }
  if (t.id === "day" && t.value) { state.day = t.value; render(); }
  if (t.id === "hour12") { state.hour12 = t.checked; render(); }
  if (t.id === "workStart") { state.workStart = t.value; render(); }
  if (t.id === "workEnd") { state.workEnd = t.value; render(); }
  if (t.id === "commute") { state.commute = Math.max(0, +t.value || 0); render(); }
  if (t.id === "export-range") { state.exportRange = t.value; render(); }
  if (t.id === "export-golden") { state.exportGolden = t.checked; }
});

document.addEventListener("keydown", (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[1-5]$/.test(e.key)) return go(VIEWS[Number(e.key) - 1]);
  if (e.key === "?") return $("#help").showModal();
  if (e.key === "d" || e.key === "D") return setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  if (e.key === "ArrowLeft") { state.day = E.addDays(state.day, -1); render(); }
  if (e.key === "ArrowRight") { state.day = E.addDays(state.day, 1); render(); }
  if (e.key === "t" || e.key === "T") { state.day = localToday(state.place.timezone); render(); }
});

async function start() {
  let theme = "dark";
  try { theme = localStorage.getItem(LS.theme) || "dark"; } catch {}
  setTheme(theme);
  state.cities = await fetch("data/cities.json").then((r) => r.json());
  const saved = load(LS.place, null);
  state.place = (saved && saved.a && (saved.a.custom || findPlace(saved.a.id))) || state.cities.find((c) => /sterling/i.test(c.name)) || state.cities.find((c) => /washington/i.test(c.name)) || state.cities[0];
  if (saved && saved.a && saved.a.custom) state.place = saved.a;
  state.placeB = (saved && saved.b) || state.cities.find((c) => /london/i.test(c.name)) || state.cities[1];
  state.day = localToday(state.place.timezone);
  if (window.ClayFolksPro && window.ClayFolksProConfig) {
    const cfg = window.ClayFolksProConfig;
    state.pro = window.ClayFolksPro.init({ app: cfg.slug, buyAppUrl: cfg.buyAppUrl, buyAllUrl: cfg.buyAllUrl, mount: "#pro-slot", freeLabel: "Free tier · ephemeris for " + state.cities.length + " cities", onChange: () => render() });
  }
  go(location.hash.slice(1) || "ephemeris");
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
}
start().catch((err) => { $("#main").innerHTML = '<div class="view"><p>Could not load: ' + esc(err.message) + "</p></div>"; });
