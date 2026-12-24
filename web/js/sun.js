/**
 * Daylight Budget — shared core logic.
 * Solar position math (based on the standard NOAA / astronomical-almanac formulas),
 * time-zone helpers and the "daylight budget" planner. Pure functions only, so the
 * same file runs in the browser, in Node (API + tests) and in React Native.
 */

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;
const J0 = 0.0009;

/** Sun altitude angles (degrees) for the events we compute. */
export const ANGLES = {
  sunrise: -0.833, // upper limb on the horizon, including refraction
  civil: -6,
  golden: 6
};

function toJulian(ms) { return ms / DAY_MS - 0.5 + J1970; }
function fromJulian(j) { return new Date((j + 0.5 - J1970) * DAY_MS); }
function solarMeanAnomaly(d) { return RAD * (357.5291 + 0.98560028 * d); }
function eclipticLongitude(M) {
  const center = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  return M + center + RAD * 102.9372 + Math.PI;
}
function declination(L) { return Math.asin(Math.sin(OBLIQUITY) * Math.sin(L)); }
function julianCycle(d, lw) { return Math.round(d - J0 - lw / (2 * Math.PI)); }
function approxTransit(Ht, lw, n) { return J0 + (Ht + lw) / (2 * Math.PI) + n; }
function solarTransitJ(ds, M, L) { return J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L); }
function hourAngle(h, phi, dec) {
  return Math.acos((Math.sin(h) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
}

/** Parse "YYYY-MM-DD" into numbers; throws on bad input. */
export function parseDay(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
  if (!m) throw new Error("Expected a date like 2026-12-21, got " + day);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

/** Add n days to "YYYY-MM-DD". */
export function addDays(day, n) {
  const p = parseDay(day);
  const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
  return dt.toISOString().slice(0, 10);
}

/** Day of week (0 = Sunday) for "YYYY-MM-DD". */
export function weekday(day) {
  const p = parseDay(day);
  return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
}

/**
 * Sun times for a local calendar day at a location.
 * Returns Date objects (or null when the sun never crosses that angle) and the
 * day length in minutes. polar is "day" or "night" when the sun never sets/rises.
 */
export function sunTimes(day, lat, lng) {
  const p = parseDay(day);
  // local solar noon of that calendar day, as a UTC instant
  const noonMs = Date.UTC(p.y, p.m - 1, p.d, 12) - (lng / 360) * DAY_MS;
  const lw = RAD * -lng;
  const phi = RAD * lat;
  const d = toJulian(noonMs) - J2000;
  const n = julianCycle(d, lw);
  const ds = approxTransit(0, lw, n);
  const M = solarMeanAnomaly(ds);
  const L = eclipticLongitude(M);
  const dec = declination(L);
  const Jnoon = solarTransitJ(ds, M, L);

  function pair(angle) {
    const w = hourAngle(angle * RAD, phi, dec);
    if (Number.isNaN(w)) return [null, null];
    const Jset = solarTransitJ(approxTransit(w, lw, n), M, L);
    const Jrise = Jnoon - (Jset - Jnoon);
    return [fromJulian(Jrise), fromJulian(Jset)];
  }

  const main = pair(ANGLES.sunrise);
  const civil = pair(ANGLES.civil);
  const golden = pair(ANGLES.golden);
  const noonAltitude = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec)) / RAD;

  let polar = null;
  let dayLength;
  if (main[0]) {
    dayLength = (main[1] - main[0]) / 60000;
  } else {
    polar = noonAltitude > 0 ? "day" : "night";
    dayLength = polar === "day" ? 1440 : 0;
  }
  return {
    date: day,
    solarNoon: fromJulian(Jnoon),
    sunrise: main[0],
    sunset: main[1],
    dawn: civil[0],
    dusk: civil[1],
    goldenMorningEnd: golden[0],
    goldenEveningStart: golden[1],
    noonAltitude: Math.round(noonAltitude * 10) / 10,
    dayLength: dayLength,
    polar: polar
  };
}

/** Day length in minutes. */
export function dayLength(day, lat, lng) {
  return sunTimes(day, lat, lng).dayLength;
}

/** Change in day length compared with the previous day, in minutes (may be negative). */
export function changeSinceYesterday(day, lat, lng) {
  return dayLength(day, lat, lng) - dayLength(addDays(day, -1), lat, lng);
}

/** Day length for every day of a year, plus the shortest and longest days. */
export function yearProfile(year, lat, lng) {
  const days = [];
  let day = year + "-01-01";
  while (day.slice(0, 4) === String(year)) {
    days.push({ date: day, minutes: Math.round(dayLength(day, lat, lng) * 10) / 10 });
    day = addDays(day, 1);
  }
  let shortest = days[0];
  let longest = days[0];
  days.forEach(function (x) {
    if (x.minutes < shortest.minutes) shortest = x;
    if (x.minutes > longest.minutes) longest = x;
  });
  return { year: year, days: days, shortest: shortest, longest: longest };
}

/* ---------------- time zones & formatting ---------------- */

const fmtCache = {};
function partsIn(date, timeZone) {
  const key = timeZone || "local";
  if (!fmtCache[key]) {
    fmtCache[key] = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone || undefined, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"
    });
  }
  const out = {};
  fmtCache[key].formatToParts(date).forEach(function (p) { out[p.type] = p.value; });
  return out;
}

/** Today's calendar date ("YYYY-MM-DD") in a time zone. */
export function todayIn(timeZone, now) {
  const p = partsIn(now || new Date(), timeZone);
  return p.year + "-" + p.month + "-" + p.day;
}

/** Minutes after local midnight for an instant in a time zone (0–1439.99). */
export function minutesInZone(date, timeZone) {
  const p = partsIn(date, timeZone);
  return (Number(p.hour) % 24) * 60 + Number(p.minute) + Number(p.second) / 60;
}

/** "7:24 AM" in the given time zone ("—" for null). */
export function formatClock(date, timeZone, hour12) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timeZone || undefined, hour: "numeric", minute: "2-digit", hour12: hour12 !== false
  }).format(date);
}

/** 566.4 -> "9h 26m". */
export function formatDuration(minutes) {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return m + "m";
  return h + "h " + String(m).padStart(2, "0") + "m";
}

/** 1.53 -> "+1m 32s", -0.2 -> "−0m 12s". */
export function formatDelta(minutes) {
  const sign = minutes < 0 ? "−" : "+";
  const secs = Math.round(Math.abs(minutes) * 60);
  return sign + Math.floor(secs / 60) + "m " + String(secs % 60).padStart(2, "0") + "s";
}

/** "09:30" -> 570. */
export function parseClock(text) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(text).trim());
  if (!m) throw new Error("Expected HH:MM, got " + text);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new Error("Invalid time " + text);
  return h * 60 + min;
}

/* ---------------- the daylight budget ---------------- */

function daylightWindow(times, timeZone) {
  if (times.polar === "day") return [0, 1440];
  if (times.polar === "night") return [0, 0];
  const rise = minutesInZone(times.sunrise, timeZone);
  let set = minutesInZone(times.sunset, timeZone);
  if (set < rise) set += 1440;
  return [rise, set];
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

/**
 * Free daylight around a work (or school) day.
 * settings: { start: "09:00", end: "17:00", commute: 30 } (commute = minutes each way)
 */
export function dayBudget(times, timeZone, settings) {
  const s = settings || {};
  const start = parseClock(s.start || "09:00");
  const end = parseClock(s.end || "17:00");
  const commute = Math.max(0, Number(s.commute) || 0);
  const win = daylightWindow(times, timeZone);
  const leave = start - commute;
  const home = end + commute;
  const before = overlap(win[0], win[1], 0, leave);
  const after = overlap(win[0], win[1], home, 1440 * 2);
  const atWork = overlap(win[0], win[1], start, end);
  const commuting = overlap(win[0], win[1], leave, start) + overlap(win[0], win[1], end, home);
  return {
    daylight: times.dayLength,
    before: before,
    after: after,
    free: before + after,
    atWork: atWork,
    commuting: commuting,
    sunriseLocal: win[0],
    sunsetLocal: win[1]
  };
}

/**
 * Budget for several days. Workdays use dayBudget; other days count all daylight as free.
 * settings.workdays: array of weekday numbers (0 = Sunday), default Monday–Friday.
 */
export function weekBudget(startDay, lat, lng, timeZone, settings, days) {
  const s = settings || {};
  const workdays = s.workdays || [1, 2, 3, 4, 5];
  const count = days || 7;
  const list = [];
  for (let i = 0; i < count; i++) {
    const day = addDays(startDay, i);
    const times = sunTimes(day, lat, lng);
    const wd = weekday(day);
    const isWork = workdays.indexOf(wd) !== -1;
    const b = dayBudget(times, timeZone, s);
    list.push({
      date: day,
      weekday: wd,
      workday: isWork,
      daylight: times.dayLength,
      free: isWork ? b.free : times.dayLength,
      before: isWork ? b.before : null,
      after: isWork ? b.after : null
    });
  }
  const free = list.reduce(function (a, x) { return a + x.free; }, 0);
  const workdayFree = list.filter(function (x) { return x.workday; }).reduce(function (a, x) { return a + x.free; }, 0);
  return { days: list, totalFree: free, workdayFree: workdayFree, verdict: verdict(list) };
}

function verdict(list) {
  const work = list.filter(function (x) { return x.workday; });
  if (!work.length) return "A free week: every daylight hour is yours.";
  const avg = work.reduce(function (a, x) { return a + x.free; }, 0) / work.length;
  if (avg < 15) return "Your workdays have almost no free daylight. Plan your outdoor time for weekends and breaks.";
  if (avg < 60) return "You get a little daylight around work each day. Protect it with a short walk.";
  if (avg < 150) return "You get a good amount of daylight around work, enough for a walk or a run most days.";
  return "You have plenty of daylight around work, enough for weeknight adventures.";
}

/* ---------------- seasons & tips ---------------- */

/** Next solstice or equinox on or after a day. */
export function nextEvent(events, day) {
  const upcoming = events.filter(function (e) { return e.date >= day; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  if (!upcoming.length) return null;
  const e = upcoming[0];
  const a = parseDay(day);
  const b = parseDay(e.date);
  const diff = Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / DAY_MS);
  return Object.assign({}, e, { daysAway: diff });
}

/** Pick a tip that fits the day length, stable for a given date. */
export function pickTip(tips, minutes, day) {
  const kind = minutes < 660 ? "short" : minutes > 780 ? "long" : "any";
  const pool = tips.filter(function (t) { return t.when === kind || t.when === "any"; });
  let h = 0;
  const key = String(day);
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return pool.length ? pool[h % pool.length] : null;
}

/** Find cities by name or country (accent-insensitive). */
export function searchCities(cities, q) {
  const norm = function (s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
  const needle = norm(q).trim();
  if (!needle) return cities.slice();
  return cities.filter(function (c) { return norm(c.name + " " + c.country + " " + c.id).indexOf(needle) !== -1; });
}

/** Serialise sun times for JSON (ISO strings) in a time zone. */
export function serializeTimes(times, timeZone) {
  const out = { date: times.date, dayLength: Math.round(times.dayLength * 10) / 10, polar: times.polar, noonAltitude: times.noonAltitude };
  ["solarNoon", "sunrise", "sunset", "dawn", "dusk", "goldenMorningEnd", "goldenEveningStart"].forEach(function (k) {
    out[k] = times[k] ? times[k].toISOString() : null;
    if (timeZone) out[k + "Local"] = formatClock(times[k], timeZone);
  });
  return out;
}

/** Compute 24-hour daylight utilization breakdown segments for donut visualization. */
export function daylightDonutSegments(times, timeZone, settings) {
  const b = dayBudget(times, timeZone, settings);
  const daylight = Math.max(0, Math.min(1440, Math.round(b.daylight || 0)));
  const before = b.workday ? Math.max(0, Math.round(b.before || 0)) : Math.round(daylight / 2);
  const after = b.workday ? Math.max(0, Math.round(b.after || 0)) : Math.max(0, daylight - before);
  const indoor = Math.max(0, daylight - before - after);
  let twilight = 0;
  if (times && times.dawn && times.sunrise && times.sunset && times.dusk) {
    const m = function (d) { return minutesInZone(d instanceof Date ? d : new Date(d), timeZone); };
    twilight = Math.max(0, (m(times.sunrise) - m(times.dawn)) + (m(times.dusk) - m(times.sunset)));
    twilight = Math.min(1440 - daylight, Math.round(twilight));
  }
  const night = Math.max(0, 1440 - daylight - twilight);
  return [
    { key: "before", label: "Morning free sun", minutes: before, color: "#f59e0b" },
    { key: "indoor", label: "Work / indoor sun", minutes: indoor, color: "#64748b" },
    { key: "after", label: "Evening free sun", minutes: after, color: "#ff7834" },
    { key: "twilight", label: "Twilight", minutes: twilight, color: "#4f46e5" },
    { key: "night", label: "Night", minutes: night, color: "#1e293b" }
  ];
}

/** Project monthly free workday daylight across all 12 months against a daily outdoor sun goal. */
export function seasonalGoalProjection(year, lat, lng, timeZone, settings, goalMinutes) {
  const goal = Math.max(15, Number(goalMinutes) || 90);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const forceWorkday = Object.assign({}, settings, { workdays: [0, 1, 2, 3, 4, 5, 6] });
  const rows = months.map(function (label, idx) {
    const mm = String(idx + 1).padStart(2, "0");
    const day = year + "-" + mm + "-15";
    const t = sunTimes(day, lat, lng);
    const b = dayBudget(t, timeZone, forceWorkday);
    return {
      month: label,
      day: day,
      daylight: Math.round(b.daylight),
      free: Math.round(b.free),
      before: Math.round(b.before),
      after: Math.round(b.after),
      meetsGoal: Math.round(b.free) >= goal
    };
  });
  const monthsMeetingGoal = rows.filter(function (r) { return r.meetsGoal; }).length;
  return { year: year, goalMinutes: goal, monthsMeetingGoal: monthsMeetingGoal, rows: rows };
}

/** Format 12-month daylight budget projection as CSV. */
export function formatDaylightCsv(placeName, projection) {
  const escCsv = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
  const header = "City,Month,Date,Total Daylight (min),Free Workday Sun (min),Before Work (min),After Work (min),Goal (min),Meets Goal";
  const lines = (projection.rows || []).map(function (r) {
    return [placeName, r.month, r.day, r.daylight, r.free, r.before, r.after, projection.goalMinutes, r.meetsGoal ? "Yes" : "No"].map(escCsv).join(",");
  });
  return [header].concat(lines).join("\n");
}
