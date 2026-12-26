// Daylight Budget — Solar Ephemeris & Daylight Planning Studio core.
// NOAA solar position algorithm (NOAA Global Monitoring Laboratory solar calculator equations).
// Pure functions: browser, Node tests.

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export function parseDay(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
  if (!m) throw new Error("Expected a date like 2026-12-21, got " + day);
  return { y: +m[1], m: +m[2], d: +m[3] };
}
export function addDays(day, n) {
  const p = parseDay(day);
  return new Date(Date.UTC(p.y, p.m - 1, p.d + n)).toISOString().slice(0, 10);
}
export function daysInYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}

/** Julian day at 00:00 UTC for YYYY-MM-DD. */
export function julianDay(day) {
  let { y, m, d } = parseDay(day);
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

/** Solar parameters for a Julian day. */
export function solarParams(jd) {
  const T = (jd - 2451545) / 36525;
  const L0 = ((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360 + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const seconds = 21.448 - T * (46.815 + T * (0.00059 - T * 0.001813));
  const e0 = 23 + 26 / 60 + seconds / 3600;
  const eps = e0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) * DEG;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eqTime = 4 * DEG * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD) - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
  return { T, decl, eqTime };
}

function hourAngleFor(lat, decl, elevation) {
  const zenith = 90 - elevation;
  const cosH = Math.cos(zenith * RAD) / (Math.cos(lat * RAD) * Math.cos(decl * RAD)) - Math.tan(lat * RAD) * Math.tan(decl * RAD);
  if (cosH > 1) return { ha: null, state: "never-rises" };
  if (cosH < -1) return { ha: null, state: "never-sets" };
  return { ha: Math.acos(cosH) * DEG, state: "normal" };
}

/** Minutes offset of a time zone at a UTC instant. */
export function tzOffsetMinutes(date, timeZone) {
  const dtf = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const p = Object.fromEntries(dtf.formatToParts(date).map((x) => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUTC - date.getTime()) / 60000);
}

function eventMinutes(day, lat, lng, timeZone, elevation, kind) {
  const jd0 = julianDay(day);
  let minutesUTC = 720 - 4 * lng;
  let state = "normal";
  for (let i = 0; i < 3; i++) {
    const { decl, eqTime } = solarParams(jd0 + minutesUTC / 1440);
    const h = hourAngleFor(lat, decl, elevation);
    state = h.state;
    if (h.ha == null) break;
    minutesUTC = 720 - 4 * (lng + (kind === "rise" ? h.ha : -h.ha)) - eqTime;
  }
  if (state !== "normal") return { minutes: null, state };
  const utcDate = new Date((jd0 - 2440587.5) * 86400000 + minutesUTC * 60000);
  const offset = tzOffsetMinutes(utcDate, timeZone);
  return { minutes: minutesUTC + offset, state };
}

export const EVENTS = { sunrise: -0.833, civil: -6, nautical: -12, astronomical: -18, goldenLow: -4, goldenHigh: 6 };

export function dayLengthMinutes(day, lat, lng) {
  const { decl } = solarParams(julianDay(day) + 0.5);
  const h = hourAngleFor(lat, decl, EVENTS.sunrise);
  if (h.state === "never-rises") return 0;
  if (h.state === "never-sets") return 1440;
  return 8 * h.ha;
}

/** Full ephemeris for a local calendar day. Minutes are local clock minutes after midnight. */
export function ephemeris(day, lat, lng, timeZone) {
  const jd0 = julianDay(day);
  let noonUTC = 720 - 4 * lng;
  for (let i = 0; i < 3; i++) {
    const { eqTime } = solarParams(jd0 + noonUTC / 1440);
    noonUTC = 720 - 4 * lng - eqTime;
  }
  const noonDate = new Date((jd0 - 2440587.5) * 86400000 + noonUTC * 60000);
  const offset = tzOffsetMinutes(noonDate, timeZone);
  const params = solarParams(jd0 + noonUTC / 1440);
  const noonElevation = 90 - Math.abs(lat - params.decl);
  const ev = (elev, kind) => eventMinutes(day, lat, lng, timeZone, elev, kind);
  const rise = ev(EVENTS.sunrise, "rise"), set = ev(EVENTS.sunrise, "set");
  const out = {
    day, lat, lng, timeZone, utcOffset: offset,
    declination: params.decl, equationOfTime: params.eqTime,
    solarNoon: noonUTC + offset, noonElevation,
    sunrise: rise.minutes, sunset: set.minutes,
    polar: rise.state === "never-rises" ? "night" : rise.state === "never-sets" ? "day" : null,
    civilDawn: ev(EVENTS.civil, "rise").minutes, civilDusk: ev(EVENTS.civil, "set").minutes,
    nauticalDawn: ev(EVENTS.nautical, "rise").minutes, nauticalDusk: ev(EVENTS.nautical, "set").minutes,
    astroDawn: ev(EVENTS.astronomical, "rise").minutes, astroDusk: ev(EVENTS.astronomical, "set").minutes,
    goldenMorningEnd: ev(EVENTS.goldenHigh, "rise").minutes, goldenEveningStart: ev(EVENTS.goldenHigh, "set").minutes,
    blueMorningStart: ev(EVENTS.goldenLow, "rise").minutes, blueEveningEnd: ev(EVENTS.goldenLow, "set").minutes,
  };
  out.dayLength = dayLengthMinutes(day, lat, lng);
  return out;
}

/** Solar elevation and azimuth (degrees, azimuth clockwise from north) at local clock minutes on a day. */
export function solarPosition(day, minutes, lat, lng, timeZone) {
  const jd0 = julianDay(day);
  const approx = new Date((jd0 - 2440587.5) * 86400000 + minutes * 60000);
  const offset = tzOffsetMinutes(approx, timeZone);
  const utcMin = minutes - offset;
  const { decl, eqTime } = solarParams(jd0 + utcMin / 1440);
  let tst = (utcMin + eqTime + 4 * lng) % 1440;
  if (tst < 0) tst += 1440;
  const ha = tst / 4 - 180;
  const cosZ = Math.sin(lat * RAD) * Math.sin(decl * RAD) + Math.cos(lat * RAD) * Math.cos(decl * RAD) * Math.cos(ha * RAD);
  const zenith = Math.acos(Math.max(-1, Math.min(1, cosZ))) * DEG;
  const elevation = 90 - zenith;
  let az;
  const denom = Math.cos(lat * RAD) * Math.sin(zenith * RAD);
  if (Math.abs(denom) > 1e-9) {
    let c = (Math.sin(lat * RAD) * Math.cos(zenith * RAD) - Math.sin(decl * RAD)) / denom;
    c = Math.max(-1, Math.min(1, c));
    az = 180 - Math.acos(c) * DEG;
    if (ha > 0) az = -az;
  } else az = lat > 0 ? 180 : 0;
  az = (az + 360) % 360;
  return { elevation, azimuth: az, declination: decl };
}

export function solstices(year, lat, lng) {
  let max = { len: -1 }, min = { len: 1e9 };
  for (let d = 0; d < daysInYear(year); d++) {
    const day = addDays(year + "-01-01", d);
    const len = dayLengthMinutes(day, lat, lng);
    if (len > max.len) max = { day, len };
    if (len < min.len) min = { day, len };
  }
  return { summer: max, winter: min };
}

export function yearCurve(year, lat, lng, timeZone) {
  const out = [];
  for (let d = 0; d < daysInYear(year); d++) {
    const day = addDays(year + "-01-01", d);
    out.push(ephemeris(day, lat, lng, timeZone || "UTC"));
  }
  return out;
}

export function formatMinutes(m, hour12 = false) {
  if (m == null || !Number.isFinite(m)) return "—";
  let x = Math.round(m);
  let dayShift = "";
  if (x < 0) { x += 1440; dayShift = " (-1d)"; }
  if (x >= 1440) { x -= 1440; dayShift = " (+1d)"; }
  const h = Math.floor(x / 60), mi = x % 60;
  if (hour12) {
    const suffix = h >= 12 ? "PM" : "AM";
    const hh = h % 12 === 0 ? 12 : h % 12;
    return hh + ":" + String(mi).padStart(2, "0") + " " + suffix + dayShift;
  }
  return String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0") + dayShift;
}

export function formatDuration(mins) {
  if (mins == null || !Number.isFinite(mins)) return "—";
  const m = Math.round(mins);
  const sign = m < 0 ? "-" : "";
  const a = Math.abs(m);
  return sign + Math.floor(a / 60) + " h " + String(a % 60).padStart(2, "0") + " min";
}

export function formatDelta(mins) {
  const m = Math.round(mins);
  return (m > 0 ? "+" : m < 0 ? "−" : "") + Math.abs(m) + " min";
}

export function daylightBudget(e, opts = {}) {
  const workStart = opts.workStart ?? 9 * 60, workEnd = opts.workEnd ?? 17 * 60;
  const commute = opts.commute ?? 30;
  let sunrise = e.sunrise, sunset = e.sunset;
  if (e.polar === "day") { sunrise = 0; sunset = 1440; }
  if (e.polar === "night" || sunrise == null || sunset == null) return { daylight: 0, duringWork: 0, beforeWork: 0, afterWork: 0, morningCommuteLight: 0, eveningCommuteLight: 0, outdoorWindow: 0 };
  const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  return {
    daylight: sunset - sunrise,
    duringWork: overlap(sunrise, sunset, workStart, workEnd),
    beforeWork: overlap(sunrise, sunset, 0, workStart),
    afterWork: overlap(sunrise, sunset, workEnd, 1440),
    morningCommuteLight: overlap(sunrise, sunset, workStart - commute, workStart),
    eveningCommuteLight: overlap(sunrise, sunset, workEnd, workEnd + commute),
    outdoorWindow: overlap(sunrise, sunset, 0, workStart) + overlap(sunrise, sunset, workEnd, 1440),
  };
}

/** Hours the sun is above a given elevation. */
export function hoursAbove(day, lat, lng, elevation) {
  const { decl } = solarParams(julianDay(day) + 0.5);
  const h = hourAngleFor(lat, decl, elevation);
  if (h.state === "never-rises") return 0;
  if (h.state === "never-sets") return 24;
  return (8 * h.ha) / 60;
}

function csvCell(v) { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

export function exportCsv(place, rows) {
  const cols = ["date", "sunrise", "sunset", "day_length_min", "solar_noon", "noon_elevation_deg", "civil_dawn", "civil_dusk", "nautical_dawn", "nautical_dusk", "astronomical_dawn", "astronomical_dusk", "golden_morning_end", "golden_evening_start", "declination_deg", "equation_of_time_min"];
  const lines = ["# " + place, cols.join(",")];
  for (const e of rows) {
    const rec = { date: e.day, sunrise: formatMinutes(e.sunrise), sunset: formatMinutes(e.sunset), day_length_min: Math.round(e.dayLength), solar_noon: formatMinutes(e.solarNoon), noon_elevation_deg: e.noonElevation.toFixed(2),
      civil_dawn: formatMinutes(e.civilDawn), civil_dusk: formatMinutes(e.civilDusk), nautical_dawn: formatMinutes(e.nauticalDawn), nautical_dusk: formatMinutes(e.nauticalDusk),
      astronomical_dawn: formatMinutes(e.astroDawn), astronomical_dusk: formatMinutes(e.astroDusk), golden_morning_end: formatMinutes(e.goldenMorningEnd), golden_evening_start: formatMinutes(e.goldenEveningStart),
      declination_deg: e.declination.toFixed(3), equation_of_time_min: e.equationOfTime.toFixed(2) };
    lines.push(cols.map((c) => csvCell(rec[c])).join(","));
  }
  return lines.join("\n") + "\n";
}

function icsStamp(day, minutes, tzOffset) {
  const p = parseDay(day);
  const utc = new Date(Date.UTC(p.y, p.m - 1, p.d) + (minutes - tzOffset) * 60000);
  return utc.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function exportIcs(place, rows, opts = {}) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ClayFolks//Daylight Budget//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:" + place + " daylight"];
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  for (const e of rows) {
    const events = [];
    if (e.sunrise != null) events.push(["Sunrise", e.sunrise]);
    if (e.sunset != null) events.push(["Sunset", e.sunset]);
    if (opts.golden && e.goldenEveningStart != null) events.push(["Golden hour begins (evening)", e.goldenEveningStart]);
    if (opts.golden && e.goldenMorningEnd != null) events.push(["Golden hour ends (morning)", e.goldenMorningEnd]);
    for (const [label, m] of events) {
      lines.push("BEGIN:VEVENT", "UID:" + e.day + "-" + label.replace(/\W+/g, "") + "-" + place.replace(/\W+/g, "") + "@clayfolks", "DTSTAMP:" + stamp,
        "DTSTART:" + icsStamp(e.day, m, e.utcOffset), "DTEND:" + icsStamp(e.day, m + 15, e.utcOffset),
        "SUMMARY:" + label + " · " + place + " (" + formatMinutes(m) + ")", "DESCRIPTION:Day length " + formatDuration(e.dayLength) + ". Calculated with the NOAA solar algorithm.", "END:VEVENT");
    }
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export function exportJson(place, rows) {
  return JSON.stringify({ place, method: "NOAA solar position algorithm", days: rows.map((e) => ({
    date: e.day, sunrise: formatMinutes(e.sunrise), sunset: formatMinutes(e.sunset), dayLengthMinutes: Math.round(e.dayLength), solarNoon: formatMinutes(e.solarNoon),
    noonElevation: +e.noonElevation.toFixed(2), civilDawn: formatMinutes(e.civilDawn), civilDusk: formatMinutes(e.civilDusk), nauticalDawn: formatMinutes(e.nauticalDawn), nauticalDusk: formatMinutes(e.nauticalDusk),
    astronomicalDawn: formatMinutes(e.astroDawn), astronomicalDusk: formatMinutes(e.astroDusk), declination: +e.declination.toFixed(3), equationOfTime: +e.equationOfTime.toFixed(2), polar: e.polar })) }, null, 2) + "\n";
}
