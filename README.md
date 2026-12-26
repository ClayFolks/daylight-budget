# Daylight Budget

Solar Ephemeris & Daylight Planning Studio. Calculate sunrise, sunset, twilight, golden hour and blue hour for any coordinates or one of 42 city presets, inspect the annual daylight curve and the 24-hour solar arc, plan outdoor, commute, photography and solar-energy daylight, compare two cities, and export the ephemeris as a calendar, CSV or JSON file.

**Live app:** https://clayfolks.github.io/daylight-budget/

## Free vs. Pro

The free tier is a working ephemeris. A one-time Pro license unlocks planning, comparison and export workflows.

**Free for everyone:**

- Sunrise, sunset, solar noon, noon elevation and day length for any date
- Civil, nautical and astronomical twilight, golden hour and blue hour
- 24-hour solar arc and day-length change versus the previous day and both solstices
- Annual daylight curve and monthly summary
- Monthly ephemeris table
- 42 city presets, custom latitude/longitude and browser location
- Standard 09:00–17:00 daylight budget preview

**Pro unlocks:**

- Custom work or school hours and commute daylight
- Side-by-side comparison of two cities, including annual curves
- Full-year ephemeris table
- ICS calendar, CSV and JSON export, and a printable ephemeris

- [$4.99 App Pro License](https://payhip.com/b/AU39w)
- [$29.99 ClayFolks All-Access Pass](https://payhip.com/b/DQT94)

To activate, click **Unlock Pro** and paste the license key from the Payhip download. The key is checked on the device and stays unlocked in that browser.

## Features

- **NOAA solar position.** Julian day, equation of time, solar declination and hour angle, with sunrise and sunset at a solar altitude of −0.833°.
- **Time zones.** Local clock times follow the IANA time zone for the selected date, including daylight saving time.
- **Twilight and photography windows.** Astronomical, nautical and civil twilight, plus golden hour (−4° to 6°) and blue hour (−6° to −4°).
- **Solar arc.** Elevation sampled across 24 hours, with twilight bands and solar noon.
- **Annual curve.** Day length for every day of the year, solstice extremes, seasonal swing and monthly averages.
- **Planner.** Daylight during a schedule, daylight outside it, commute daylight, photography windows and hours with the sun above 10°.
- **Polar conditions.** Midnight sun and polar night are reported instead of impossible rise or set times.
- **Keyboard shortcuts.** 1–5 switch views, Left/Right change the day, T jumps to today, D toggles the theme, and ? lists shortcuts.
- **Light and dark mode.** Dark is the default; the choice is saved in the browser.
- **Installable PWA.** The ephemeris runs on the device and works offline after the first visit.

## Programming languages and tech stack

- **JavaScript (ES modules):** NOAA solar ephemeris, planner, charts and exports in `web/js/ephemeris.js` and `web/js/app.js`
- **HTML and CSS:** responsive studio layout, light and dark themes
- **JSON:** city presets and reference data
- **SVG:** 24-hour solar arc and annual daylight curve
- **Service worker and web manifest:** installable offline PWA
- **Node.js `node:test`:** automated tests for the solar math, budget, data, API, Pro gate and PWA
- **Express:** optional REST API in `api/`
- **React Native (Expo):** companion app in `mobile/`

## How the math works

`web/js/ephemeris.js` implements the NOAA solar calculator method: Julian day, geometric mean longitude and anomaly, equation of center, apparent longitude, obliquity, declination and the equation of time. Event times are solved from the hour angle at a chosen solar altitude and converted to local clock time with the time-zone offset at solar noon. Tests check published sunrise and sunset times for Washington, D.C. on the December and June solstices, twilight ordering, solstices, polar day and night, and the export formats.

## Project structure

```text
data/                 City presets and reference JSON
web/                  Static HTML/CSS/JS PWA deployed to GitHub Pages
  js/ephemeris.js     NOAA ephemeris, budgets and ICS/CSV/JSON export
  js/sun.js           Earlier shared solar math, kept for the API and mobile app
  js/pro-gate.js      Pro license gate
api/server.js         Express REST API
mobile/               React Native (Expo) app
tests/                node:test suites
```

## Run it

Requires Node.js 20 or newer.

```bash
npm install
npm test
python3 -m http.server -d web 8080
```

## License

Copyright (c) 2026 ClayFolks
