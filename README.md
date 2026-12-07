# SUDAI camp dashboard (36th ITC)

Schedule, activity logs, participants, competitions and leaderboards for the camp, in the SUDAI Youth-wing website style.

## Start it

1. Install Node.js once on the camp laptop (the LTS version from nodejs.org). Nothing else needs installing.
2. Start the server: double-click **Start camp dashboard.command** (Mac) or **Start camp dashboard.bat** (Windows), or run `node server.js` in this folder.
3. The window shows two addresses:
   - `http://localhost:8080` for the camp laptop itself;
   - `http://192.168.x.x:8080` for every other phone or laptop on the **same Wi-Fi or phone hotspot**.
4. Anyone can view. To add or change records an officer taps "Sign in to edit" and enters their name and the access code. Phone numbers and registration numbers are shown only to signed-in officers, never on the public page. After 10 wrong codes from one phone or laptop, that device has to wait 15 minutes before it can try again.

The default access code is `itc36`. Change it before camp:

    CAMP_CODE=yourcode node server.js        (Mac/Linux)
    set CAMP_CODE=yourcode && node server.js (Windows)

Keep the server window open and the laptop awake and on power. No internet is needed, only the shared Wi-Fi or hotspot.

## Where the data lives

Everything is in one file beside the server, `camp-data.json` (the "local database"). The server writes one dated copy per day into `backups/`. Settings → Download backup saves a copy to any device; Settings → Restore loads one back. Settings → Remove all participants clears the participant list (for example test data before the real import); the server keeps a copy from just before.

Opening `public/index.html` directly, without the server, also works, but then the data stays in that one browser and is not shared.

## What is in it

- **Schedule:** the 36th ITC timetable, day by day. Select an item to log what happened (held / not held / rescheduled, number present, actual times, notes). Signed-in officers can edit items and add new ones.
- **Participants:** every registered camp delegate. Import the registration list as a CSV file (headings such as Name or First name/Last name, Gender, Zone, Class, Category, House, Phone, Registration number are recognised), paste rows, or add people one by one, including from a competition page. Each gets a camp number (C001, C002 ...).
- **Competitions:** every competition is between zones. Types: Qur'an, Quiz, Sport, Class exam, Other. A zone enters either named representatives or a team. The winner is decided by highest score, lowest result (a race time), positions entered directly, a knockout bracket, or, for class exams, by entering only the top three students. The four on the timetable are set up; add sports and class exams as needed.
- **Leaderboard:** a medal table. 1st, 2nd and 3rd in each completed competition earn the zone a gold, silver and bronze; zones are ranked by points, where 1 gold is worth 2 silver and 1 silver is worth 2 bronze (gold 4, silver 2, bronze 1). On equal points, the zone with more golds goes first, then more silvers. Also shown by house (if used) and by individual.

## Knockout competitions (football, volleyball, table tennis)

Set "How the winner is decided" to **Knockout**. Then:

1. Register each zone's team on the competition page and tick its players. Only delegates already on the Participants list from that zone can be picked.
2. When every zone is in, press **Generate fixtures** and confirm. The draw is random; if the number of teams is not 2, 4, 8 or 16, some teams get a bye in the first round. After the draw, teams cannot be added or removed (use "Start the draw again" to redo it).
3. Select a match to enter its score. A level score asks for the penalty shoot-out result. Winners move to the next round on their own.
4. When every match is played, press **Mark as completed**. Gold goes to the winner of the final, silver to the runner-up, bronze to the winner of the third-place match.

Under **Edit** a knockout can instead give **gold to the champion only**, with no third-place match (football and volleyball), record matches as **sets or games won** (volleyball, table tennis: a match cannot end level, so there are no penalties), and limit how many players a team list may hold (15 for football, 6 for volleyball, 1 for table tennis).

Under **Edit → Who can enter**, a competition can be limited to brothers or sisters, to some participant categories (for example Junior or Senior, once the committee defines them) and to some classes. When an officer adds a representative or a team member who does not fit, the dashboard says why and asks before adding them anyway.

Zone-team competitions such as the quiz also keep each zone's team list: select **Team list** beside the zone.

For other competitions, Edit can limit how many representatives each zone enters (one for skipping and the egg/sack race). When two entries have the same score, a **Tie-break place** box appears beside them: after a head-to-head, enter 1 for the winner and 2 for the next.

## Public page

`/live` (for example `http://192.168.x.x:8080/live`) is a read-only page with the medal table, competition results and schedule. It refreshes itself every few seconds and has no sign-in. Settings shows the link with a copy button.

The link works for anyone who can reach the server. On the camp laptop that means people on the same Wi-Fi or hotspot. For people outside the camp to follow, run the same folder on an online Node.js host (any service that runs `node server.js` and keeps the data file, such as a small VPS) and share that address instead; set `CAMP_CODE` to something private there.

## Virtual games

A live quiz for the nights at Radio ITC, played on phones instead of Wayground.

1. An officer signs in, opens **Virtual games**, picks a category (or Mixed), how the game moves on, the number of questions and the seconds for each (15 by default), and selects **Create game**.
   - **Classic**: once everyone has answered or the time runs out, the right answer shows for 5 seconds and the next question comes by itself.
   - **Officer-paced**: the right answer stays on screen until the officer selects **Next question**.
   Either way, each question starts with a 3-second countdown. Put that screen on the projector (**Full screen**).
2. Delegates open the public page, choose **Play**, and enter the 4-digit game code from the screen, their name and their zone. Nobody needs an account. They tap **I’m ready**.
3. When enough people are ready, select **Start the game**. Each question closes when the time runs out or everyone has answered. Then the screen shows the right answer and the top five.
4. At the end, everyone sees the final leaderboard. The officer and every player can select **Download leaderboard image** to get a picture in the camp flyer style. Finished games stay under **Past games**.

A right answer earns 500 points, plus up to 500 more for answering quickly. The questions are in the `quiz` folder, one file per category. Questions not used in an earlier game come up first. Run `node quiz/check.js` after editing them.

## Files

- `server.js`: the server and the data file handling (no dependencies).
- `public/camp.js`: the whole dashboard. `public/camp.css`: styles. `public/seed.js`: the starting timetable and competitions, used the first time the server runs.
- To start again from the original timetable, stop the server, delete or rename `camp-data.json`, and start it again.

## Later

The data file can be swapped for a proper database (SQLite, MySQL) by replacing the `save()` and load lines at the top of `server.js`; the dashboard only talks to `/api/state` and `/api/op`.

## Deploying

**Free online set-up:** Render's free plan runs the server, and the data is kept in a free Upstash database (Render's free plan has no lasting disk). In Render choose **New → Blueprint** and pick this repository; `render.yaml` fills in the settings and asks for the access code and the two Upstash values (from the database's REST API section on upstash.com). The free server sleeps after about 15 minutes without visitors, so the first visit after a quiet spell can take up to a minute. With the Upstash settings, backups are kept in the database for 14 days; still download a backup at the end of each day.


`CLAUDE.md` has the project context for Claude Code, including what a host must provide (a persistent disk for the data file, a single instance, `CAMP_CODE` set as a secret, HTTPS). `.env.example` lists the settings, `Dockerfile` builds a container with the data on a `/data` volume, and `npm test` runs a quick check of the server.
