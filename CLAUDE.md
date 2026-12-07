# SUDAI camp dashboard

Web dashboard for the SUDAI Youth-wing 36th Islamic Training Course camp (24 Dec 2026 – 1 Jan 2027, Sango High School, Ota). Owner: Lawal (designer; treat explanations as for a non-specialist). Built in a Claude Cowork session and handed over here to be set up for deployment.

## What it does

- **Schedule** with an activity log per item (held / not held / rescheduled, headcount, actual times, notes).
- **CBS programs** (Camp Broadcasting Service, the camp's media department) are schedule items of type `CBS` (`cbs01`–`cbs36`, facilitator "CBS Department"): breakfast, lunch, Radio ITC (8:30–9:20pm) and dinner programs and morning recordings, from the CBS calendar in the CBS Department proposal. They run alongside camp programs, carry a blue CBS label and left bar, and "Show CBS programs" on the schedule hides them. "Show sports matches" does the same for sports matches (items linked to a Sport competition or run by the Sports Department). Seed version 8 adds them once and removes the placeholder "Radio ITC / Crew session / CBS" items that were never logged.
- **Participants**: every registered camp delegate. CSV import, paste import, add by hand. Fields: `no` (C001…), `name`, `gender` (stored as `Male`/`Female`, as in the registration CSV, but always shown as Brother/Sister, `gName()` in `camp.js`; competition categories say Brothers/Sisters, renamed in existing data by seed version 9), `zone`, `cls` (class), `category`, `house`, `phone`, `reg` (registration number).
- **Competitions**, all between zones. `type`: Qur'an, Quiz, Sport, Class exam, Other. `entrant`: `participant` (named zone representatives) or `zone` (team). `rank`: `high`, `low`, `manual`, `top3` (class exams: only the top three students are entered), `knockout` (random single-elimination bracket, penalties on a level score, third-place match for bronze). Knockout options: `medals: 'champion'` (gold to the winner only, no third-place match: football, volleyball), `unit: 'sets'|'games'` (no level scores, no penalties), `squadMax` (most players on a team list; 1 for table tennis). Participant competitions: `perZone` (most representatives per zone), and entries on the same score can carry a tie-break place `tb` (1 beats 2). Zone-team competitions (knockout or not) keep a team list `squad` on each entry, capped by `squadMax`. Who can enter: `gender` ('Male'/'Female'), `cats` (participant categories) and `classes`; `whyNot()` in `camp.js` gives the reasons a delegate does not fit, and officers get a warning with "Add anyway" (not a block) when adding representatives or team members. Junior is JS 3 and below (KG to Upper 1), Senior is SS 1 to SS 3 (Upper 1 and Upper 2; Upper 1 mixes JSS 3 and SS 1, so it is in both). The Spelling Bee is two competitions, Junior (`c13`) and Senior (`c14`), one representative per zone in each (seed version 9 replaces the mixed `c9` where it is unused). Class exams KG to Upper 2 are separate for brothers (`x01`–`x07`) and sisters (`x11`–`x17`); Dawah 1, Dawah 2 and Abaahu/Ummuat (`x08`–`x10`) are combined. Class exams carry their class in `classes` (and `gender` when split), so the name list offers only that class (and gender). The Qur'an and Quiz competitions (`c1`–`c4`) carry the same Junior or Senior classes (seed version 10 adds them to existing data whatever the status, unless an officer has set classes); the five sports have their gender rule (seed version 7).
- **Medal table**: on phones each zone is a card (place, zone, points, then gold/silver/bronze counts; `.medal-table` in `camp.css`). 1st/2nd/3rd in each completed competition give the zone gold/silver/bronze. Zones are ranked by points, where 1 gold = 2 silver and 1 silver = 2 bronze (gold 4, silver 2, bronze 1; `PTS` in `camp.js`); equal points go to more golds, then more silvers.
- **Public page** at `/live`: read-only medal table, results and schedule, refreshing itself, plus Play (virtual games).
- **Virtual games** (replaces Wayground, played nightly 25–30 Dec at Radio ITC): a live phone quiz. An officer opens Virtual games (`#/games`), picks a category, a mode, the number of questions and seconds (default 15), and shows the 4-digit game code on the projector, with Copy code, Copy link and (where the device has it) Share buttons; the link is `/live#/play/CODE`, which opens Play with the code filled in, and the lobby also shows it as a QR code (`public/qr.js`, a small QR maker of our own: byte mode, level M, versions 1–10; loaded by `index.html` only); delegates open `/live` → Play (`#/play`, also in the dashboard), enter the code, a name and their zone (no account; the token sits in localStorage), tap "I'm ready", and answer on their phones. Every question starts with a 3-second countdown (phase `countdown`, question hidden). A question closes when time is up or everyone has answered. Modes (`mode`): `classic`, where the answer shows for 5 seconds and the game moves on by itself (`SHOW_ANSWER` in `game.js`); `host` (officer-paced), where the answer stays until the officer selects Next question. On phones, `#/play` fits the screen without scrolling (`body.is-play` in `camp.css`, sizes in `vh`). A right answer scores 500 plus up to 500 for speed. The four answers share one frosted-glass style (no colour per answer) on the blue stage background, on the projector and on phones. As soon as a player answers, their pick gets a thick white outline and turns green or red, a "Correct! +points" or "Wrong answer" strip appears above the answers, and the phone buzzes; which answer is right is only shown at the reveal (`me.got`/`me.pts` in the player view). On the final screen the top three get confetti and a medal badge, everyone else a subtle grey drizzle (`fx()` in `games.js`, skipped when the phone asks for reduced motion); the officer's podium gets confetti too. The podium (`podium()` in `games.js`, `.gm-pod` in `camp.css`) puts 2nd, 1st and 3rd on gold, silver and bronze steps that rise in turn; only players with at least one point stand on it, and players see a smaller copy on their phones. One game at a time, in memory only (a restart ends it); the final leaderboard is saved in `db.games` (players' names, zones, scores), listed under Past games. The leaderboard downloads as a 1080×1350 image in the camp flyer style (`assets/img/game-board.jpg`, built from the Figma "Graphics" page sports carousel: pattern, Youth-wing tab, 36th ITC logo, mosque, social footer and "Leaderboard" in Blacklife baked in; names and scores drawn on a canvas in Hanken Grotesk). Sound (Web Audio, made in the browser, no files): no music or instruments, only short tones (countdown ticks, start, tap, right, wrong, reveal, a player joining, win and lose), a soft clock tick while a question is open and a quiet wind-like background in the lobby and between questions. A Sound on/off button sits in the page header beside Live on the game pages and beside the officer's controls; the choice is kept on the device (`sudai-game-sound`). Usually 20–50 players at once.

## Run and test

```
npm start        # node server.js, http://localhost:8080
npm test         # smoke test against a throwaway data file
```

No dependencies and no build step. Node 18 or newer.

## Layout

- `server.js`: HTTP server, static files from `public/`, JSON API, storage (`store`: the data file, or Upstash when configured).
- `public/camp.js`: the whole front end (hash routes, views, bind functions). `public/camp.css`: styles. `public/index.html`: admin app. `public/live.html`: same script with `window.CAMP_PUBLIC = true`.
- `public/seed.js`: starting data (timetable, 49 zones, 10 classes, 29 competitions, the sports timetable and the CBS programs; the sports follow the Sports Department proposal of 3 Dec 2026). `settings.seedVersion` plus `upgradeSeed()` (in both `server.js` and `camp.js`) add newly seeded items to existing data, fill in new rule fields and empty notes on competitions not yet started, and take out dropped ones (sisters' table tennis `c7`, the mixed spelling bee `c9`) if unused; a new competition goes in just after its neighbour in the seed, without touching competitions that already have entries. Bump `seedVersion` when the seed changes.
- `game.js`: virtual games server (rooms, joining, answers, scoring); `public/games.js`: its two pages and the leaderboard image (talks to `camp.js` through `window.CAMP` and `window.CAMP_GAMES.bind`).
- `quiz/*.json`: question banks, one per category (`{ category, questions: [{ q, a: [right, wrong, wrong, wrong], src? }] }`; the first answer is the right one and the game shuffles them). Not in `public/`, so answers never reach browsers before the reveal. `quiz/check.js` validates them (part of `npm test`). Questions not asked in an earlier game (`db.games[].asked`) come first. About 100 per category, written by Claude: General SUDAI and The Youth-wing only from the Youth-wing website text; the rest from general knowledge. The CBS Content team should review them before camp.
- `test/smoke.js`: endpoint checks, restarts in both storage modes (Upstash played by a stand-in server), and refusal to start on unreadable data.
- `render.yaml`: Render Blueprint for the free hosting set-up.

## API

- `GET /api/state?v=N` → whole database with `access: 'full'` when the `X-Camp-Code` header (URI-encoded) carries the right code; otherwise `access: 'public'`, with participants' `phone` and `reg` left out (`locked: true` if that device is locked out). `{ same: true }` if the version is unchanged. Clients poll every 4 seconds; signed-in clients send the header and reload with `v=0` on sign-in and sign-out. Any new personal field on participants must be added to `publicView()` in `server.js`.
- `POST /api/op` `{ code, by, note, ops: [{ c, id, v }] }` → applies upserts (`v` object) or deletes (`v: null`) to `sessions`, `logs`, `participants`, `competitions`, `entries`, `games` (deletes only, for past games); `{ settings: {...} }` merges settings. Returns the whole database (`access: 'full'`).
- An op that deletes 20 or more participants first saves a copy under the backup name `YYYY-MM-DD-before-removal` (file `backups/camp-data-…-before-removal.json` or Upstash key `sudai-camp:data:backup:…-before-removal`), and refuses with 503 if it cannot. Settings → Remove all participants uses this.
- Virtual games: `GET /api/game?t=TOKEN&r=REV` (player; `{ same: true }` when nothing changed outside a question) or `?host=1` with `X-Camp-Code` (officer: also the right answer, live counts, player list and `categories`); `POST /api/game/join` `{ pin, name, zone }` → `{ t, view }`; `/api/game/ready`, `/answer` `{ t, idx, c }`, `/leave`; `POST /api/game/host` `{ code, by, action: create|start|reveal|next|end|close|remove, category, mode, count, seconds, player }`. The game code is only sent to the host and to players already in. Players poll every second.
- `POST /api/check` `{ code }`, `POST /api/restore` `{ code, data }`, `GET /healthz` → `{ ok, version, storage: 'file'|'upstash', saved, commit }` (`saved: false` while a write is being retried; `commit` is the deployed commit from Render's `RENDER_GIT_COMMIT`, `null` elsewhere).

## Environment

- `PORT` (default 8080), `CAMP_CODE` (officers' shared access code; default `itc36`, must be changed for any deployment), `DATA_FILE` (default `./camp-data.json`), `TRUST_PROXY` (set to `1` behind a reverse proxy so the wrong-code limit uses each visitor's address from `X-Forwarded-For`), `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (when both are set, the data lives in Upstash Redis under the key `sudai-camp:data` instead of `DATA_FILE`; daily backups under `sudai-camp:data:backup:YYYY-MM-DD`, kept 14 days).
- Wrong-code limit: 10 wrong codes from one address locks that address out of `/api/check`, `/api/op` and `/api/restore` (HTTP 429) for 15 minutes from its first wrong try. In memory only; a restart clears it.
- The startup message prints the access code only when it is the default, never one set in `CAMP_CODE`.
- `normalise()` (in `server.js` and `camp.js`) fills in missing lists and settings when a data file or backup is loaded.

## Deployment: what matters

1. **The data is one JSON document**, held in memory and written after every change: to `DATA_FILE` (needs a persistent disk) or to Upstash (works on hosts with an ephemeral filesystem). Daily copies go to `backups/` beside the data file, or to dated Upstash keys. Writes are serialised and retried every 5 s if the store is unreachable; `/api/op` answers after the write or after 8 s. On start, data that exists but cannot be read stops the server (exit 1) instead of being replaced with the seed. SIGTERM waits for a pending write.
2. **Run exactly one instance.** State is held in memory; two instances would overwrite each other's writes. No autoscaling.
3. **Set `CAMP_CODE`** as a secret. Viewing is open by design (without phone and registration numbers); all writes need the code.
4. **HTTPS** should come from the host or a reverse proxy; the server speaks plain HTTP.
5. A `Dockerfile` is included (data volume at `/data`).

Good fits: a small VPS or a platform with a persistent volume (file storage), or any single-instance Node host plus Upstash. Poor fits without changes: serverless functions (Vercel, Netlify) and static hosts.

**Chosen set-up (free, for testing at camp): Render free web service + Upstash Redis free database**, both in Frankfurt. Render deploys from the private GitHub repo `Cyberphym/sudai-camp-dashboard` using `render.yaml` (asks for `CAMP_CODE` and the two Upstash values; sets `TRUST_PROXY=1`). Render's free plan sleeps after about 15 minutes without visitors and takes up to a minute to wake. The `Dockerfile` has no `VOLUME` line on purpose (Railway refuses one).

## Shipping an update

Live at https://sudai-camp-dashboard-zzto.onrender.com (public page `/live`). Render auto-deploys every push to `main` of `Cyberphym/sudai-camp-dashboard`; a build takes about 2–3 minutes. UptimeRobot checks `/healthz` every 5 minutes, which also keeps the free service awake.

1. Run `npm test` and check the changed screen at 390px and desktop (`.claude/launch.json` starts a local preview with throwaway data in `data/`).
2. Commit, then **ask Lawal before every `git push`** (a push changes the live site the camp uses), and push only on a yes for that push. This repository pushes over SSH with a deploy key that only has access to this repository (`core.sshCommand` in `.git/config` points at `~/.ssh/sudai_camp_deploy`); GitHub Desktop works too.
3. Wait until `/healthz` on the live site reports the new `commit`, then check the changed screen there.

The live data is real camp data: never test by writing to the live site without Lawal's go-ahead, and never restore a backup or change settings there unasked.

## Known gaps and ideas (not built)

- One shared access code; no per-officer accounts or roles.
- No live link to the website's registration database; the registration number is stored from the CSV only.
- Another database (SQLite, Postgres) would be another `store` in `server.js` with `read`, `write` and `backup`; the front end only uses the API above.
- Open product questions: whether one zone may take two medals in one competition; modalities for Qur'an, Quiz and Paper Presentation (questions sent to the camp chairman). The sports proposal awaits committee approval; its match timetable (26–31 Dec, 2:00–3:45pm) is on the schedule as items `sp01`–`sp28` (added once by seed version 6; the 29 and 30 Dec slots clash with Sisters' Circle / Brothers' Triangle and the excursion).

## Conventions

- Plain JavaScript, no framework, no bundler. Front end is ES5-style on purpose (old phones at camp).
- Visual identity follows the SUDAI Youth-wing website: navy `#141422`, red `#e6284b`, Hanken Grotesk headings, Source Serif Pro body, 4px radius.
- User-facing text: plain English, sentence case, "Youth-wing" (hyphenated), no abbreviation "YW", brothers and sisters (never male and female).
- After changing behaviour, run `npm test` and check the affected screen at phone width (390px) as well as desktop.
