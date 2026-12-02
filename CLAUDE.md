# SUDAI camp dashboard

Web dashboard for the SUDAI Youth-wing 36th Islamic Training Course camp (24 Dec 2026 – 1 Jan 2027, Sango High School, Ota). Owner: Lawal (designer; treat explanations as for a non-specialist). Built in a Claude Cowork session and handed over here to be set up for deployment.

## What it does

- **Schedule** with an activity log per item (held / not held / rescheduled, headcount, actual times, notes).
- **Participants**: every registered camp delegate. CSV import, paste import, add by hand. Fields: `no` (C001…), `name`, `gender`, `zone`, `cls` (class), `category`, `house`, `phone`, `reg` (registration number).
- **Competitions**, all between zones. `type`: Qur'an, Quiz, Sport, Class exam, Other. `entrant`: `participant` (named zone representatives) or `zone` (team). `rank`: `high`, `low`, `manual`, `top3` (class exams: only the top three students are entered), `knockout` (random single-elimination bracket, penalties on a level score, third-place match for bronze).
- **Medal table**: 1st/2nd/3rd in each completed competition give the zone gold/silver/bronze. Zones are ranked by gold, then silver, then bronze. No points.
- **Public page** at `/live`: read-only medal table, results and schedule, refreshing itself.

## Run and test

```
npm start        # node server.js, http://localhost:8080
npm test         # smoke test against a throwaway data file
```

No dependencies and no build step. Node 18 or newer.

## Layout

- `server.js`: HTTP server, static files from `public/`, JSON API, data file handling.
- `public/camp.js`: the whole front end (hash routes, views, bind functions). `public/camp.css`: styles. `public/index.html`: admin app. `public/live.html`: same script with `window.CAMP_PUBLIC = true`.
- `public/seed.js`: starting data (timetable, 49 zones, 10 classes, 20 competitions). `settings.seedVersion` plus `upgradeSeed()` (in both `server.js` and `camp.js`) add newly seeded items to existing data without touching competitions that already have entries. Bump `seedVersion` when the seed changes.
- `test/smoke.js`: endpoint checks.

## API

- `GET /api/state?v=N` → whole database with `access: 'full'` when the `X-Camp-Code` header (URI-encoded) carries the right code; otherwise `access: 'public'`, with participants' `phone` and `reg` left out (`locked: true` if that device is locked out). `{ same: true }` if the version is unchanged. Clients poll every 4 seconds; signed-in clients send the header and reload with `v=0` on sign-in and sign-out. Any new personal field on participants must be added to `publicView()` in `server.js`.
- `POST /api/op` `{ code, by, note, ops: [{ c, id, v }] }` → applies upserts (`v` object) or deletes (`v: null`) to `sessions`, `logs`, `participants`, `competitions`, `entries`; `{ settings: {...} }` merges settings. Returns the whole database (`access: 'full'`).
- `POST /api/check` `{ code }`, `POST /api/restore` `{ code, data }`, `GET /healthz`.

## Environment

- `PORT` (default 8080), `CAMP_CODE` (officers' shared access code; default `itc36`, must be changed for any deployment), `DATA_FILE` (default `./camp-data.json`), `TRUST_PROXY` (set to `1` behind a reverse proxy so the wrong-code limit uses each visitor's address from `X-Forwarded-For`).
- Wrong-code limit: 10 wrong codes from one address locks that address out of `/api/check`, `/api/op` and `/api/restore` (HTTP 429) for 15 minutes from its first wrong try. In memory only; a restart clears it.
- The startup message prints the access code only when it is the default, never one set in `CAMP_CODE`.
- `normalise()` (in `server.js` and `camp.js`) fills in missing lists and settings when a data file or backup is loaded.

## Deployment: what matters

1. **The data is one JSON file.** The host must give `DATA_FILE` a persistent disk or volume; on hosts with an ephemeral filesystem the data is lost on every restart or redeploy. The server also writes daily copies to `backups/` beside the data file.
2. **Run exactly one instance.** State is held in memory and written to the file; two instances would overwrite each other. No autoscaling.
3. **Set `CAMP_CODE`** as a secret. Viewing is open by design (without phone and registration numbers); all writes need the code.
4. **HTTPS** should come from the host or a reverse proxy; the server speaks plain HTTP.
5. A `Dockerfile` is included (data volume at `/data`).

Good fits: a small VPS, or a platform service with a persistent volume.

**Chosen host: Railway** (deploys from the private GitHub repo `Cyberphym/sudai-camp-dashboard`, builds the `Dockerfile`). Needs a volume mounted at `/data`, variables `CAMP_CODE` and `TRUST_PROXY=1`, one replica, healthcheck `/healthz`. Railway rejects Dockerfiles with a `VOLUME` line, so do not add one back. Poor fits without changes: serverless functions and static hosts.

## Known gaps and ideas (not built)

- One shared access code; no per-officer accounts or roles.
- No live link to the website's registration database; the registration number is stored from the CSV only.
- A real database (SQLite or Postgres) would replace the `save()` / load lines at the top of `server.js`; the front end only uses the API above.
- Open product questions: bronze by third-place match vs both semi-final losers; whether one zone may take two medals in one competition; modalities for Table Tennis, Skipping, Spelling Bee, Paper Presentation.

## Conventions

- Plain JavaScript, no framework, no bundler. Front end is ES5-style on purpose (old phones at camp).
- Visual identity follows the SUDAI Youth-wing website: navy `#141422`, red `#e6284b`, Hanken Grotesk headings, Source Serif Pro body, 4px radius.
- User-facing text: plain English, sentence case, "Youth-wing" (hyphenated), no abbreviation "YW".
- After changing behaviour, run `npm test` and check the affected screen at phone width (390px) as well as desktop.
