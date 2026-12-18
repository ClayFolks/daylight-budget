# Daylight Budget

**How much daylight do you actually get?** Weather apps give you sunrise and sunset. Daylight Budget works out how much of that light you get outside your work or school hours. Set your schedule and commute, and it shows the free daylight before and after work today, across the next 7 days, and through the whole year, for 42 cities or your own location.

**Live demo:** https://clayfolks.github.io/daylight-budget/

![Daylight Budget home](docs/screenshots/home.png)

## Free vs. Pro

The web app is free for its core features (about 25–30% of the features). A one-time license key unlocks the rest.

**Free for everyone:**

- Today's light: day length, sunrise, sunset, dawn, dusk and solar noon
- 24-hour light timeline
- City picker (42 cities) and Near me

**Pro unlocks:**

- Your daylight budget: work hours, commute, 7-day chart and verdict
- Year curve of day length
- Season countdown
- Golden-hour details
- Independent cross-check against sunrise-sunset.org
- Daily tips

- [$4.99 App Pro License](https://payhip.com/b/AU39w)
- [$19.99 ClayFolks All-Access Pass (All 12 Apps)](https://payhip.com/b/DQT94)

To activate, click **Unlock Pro** in the app and paste the license key from your Payhip download PDF.
The key is checked on your device, and Pro stays unlocked in that browser until you click **Clear / Lock**.

## Features

- **Today's light.** Day length, change since yesterday (to the second), dawn, sunrise, golden hours, solar noon with the sun's peak height, sunset and dusk, all in the city's own time zone.
- **24-hour light timeline.** Night, civil twilight, golden hour and full daylight on one bar, with a marker for now.
- **Your daylight budget.** Enter your start and end times, commute and workdays. You get the free daylight before and after work today, a 7-day chart, and a plain-English verdict. Weekends count as fully free.
- **Year curve.** A chart of day length for the year, marking the shortest and longest days and where you are today.
- **Season countdown.** Days until the next solstice or equinox.
- **Polar-aware.** Handles polar night and midnight sun correctly (try Tromsø or Longyearbyen).
- **Independent cross-check.** Each result is compared live against the free [sunrise-sunset.org](https://sunrise-sunset.org/api) REST API, which needs no key.
- **Near me.** Uses your browser's location and time zone. Coordinates never leave your device unless the local REST API is running.
- **Installable PWA.** Works fully offline, since all the astronomy runs on your device.
- **REST API.** An Express server exposes cities, sun times, year curves, budgets, seasons and tips. The web app uses it when it's running and computes locally on GitHub Pages.
- **React Native app.** An Expo app in [mobile/](mobile) uses the same data and the same solar math.

| Polar night (Tromsø) | Southern summer (Sydney) | Mobile |
| --- | --- | --- |
| ![Polar night](docs/screenshots/polar-night.png) | ![Sydney](docs/screenshots/sydney.png) | ![Mobile](docs/screenshots/mobile.png) |

## How the math works

`web/js/sun.js` uses the standard astronomical-almanac formulas, as in NOAA's solar calculator: Julian day, solar mean anomaly, equation of center, ecliptic longitude, declination, solar transit and hour angle. Sunrise and sunset use a solar altitude of −0.833° (refraction plus the sun's radius), civil twilight uses −6°, and golden hour uses +6°. Results agree with published tables and sunrise-sunset.org to within about a minute, and the test suite checks known values for Washington D.C., New York, Sydney, the equator and Tromsø.

## Project structure

~~~text
data/            Canonical JSON data: cities.json, events.json (solstices/equinoxes 2026–2030), tips.json
web/             Static HTML/CSS/JS PWA (no build step), deployed to GitHub Pages
  js/sun.js      Shared pure logic: solar math, time zones, budget planner
  js/data.js     REST API client with local fallback
api/server.js    Express REST API, which also serves web/
mobile/          React Native (Expo) app
scripts/         sync-data.mjs copies data/ and sun.js into web/ and mobile/
tests/           node:test suites for the solar math, budget, data, API and PWA
~~~

## Run it

Requires Node.js 20 or newer.

### Web only (static, like GitHub Pages)

~~~bash
npx serve web          # or: python3 -m http.server -d web 8080
~~~

### Web + REST API

~~~bash
npm install
npm start              # http://localhost:8788 (the app shows "Live REST API")
~~~

### Mobile (Expo)

~~~bash
cd mobile
npm install
npx expo start         # scan the QR code with Expo Go
~~~

The mobile app uses its bundled JSON by default. To load data from the REST API, run
`EXPO_PUBLIC_API_URL=http://<your-computer-ip>:8788 npx expo start`.

### Tests

~~~bash
npm test
~~~

## REST API

All endpoints are read-only, return JSON and send `Access-Control-Allow-Origin: *`. Where an endpoint needs a location, pass either `city=<id>` or `lat=<deg>&lng=<deg>&tz=<IANA zone>`. Dates use the `YYYY-MM-DD` format and default to today in that place.

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | Service status |
| GET | `/api/cities?q=` | List or search cities |
| GET | `/api/cities/:id` | One city with today's sun times (404 if unknown) |
| GET | `/api/sun?city=&date=` | Dawn, sunrise, golden hours, solar noon, sunset, dusk (ISO + local), day length, change since yesterday, polar flag |
| GET | `/api/year?city=&year=` | Day length for every day of the year, plus the shortest and longest days |
| GET | `/api/budget?city=&date=&start=09:00&end=17:00&commute=30&workdays=1,2,3,4,5&days=7` | Free daylight around your schedule, day by day, with totals and a verdict |
| GET | `/api/events?from=` | Solstices and equinoxes (2026–2030) |
| GET | `/api/tips` | Daylight tips for short, long and any days |

Invalid input returns `400` with `{ "error": "bad_request", "message": "..." }`.

Example:

~~~bash
curl "http://localhost:8788/api/sun?city=tokyo&date=2026-06-21"
~~~

## Editing the data

Edit the files in `data/`, then run `npm run sync` to copy them into `web/` and `mobile/`. `npm test` checks the data and confirms the copies match.

## License

[MIT](LICENSE)
