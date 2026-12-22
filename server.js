/* SUDAI camp dashboard server. No dependencies: run `node server.js`.
   Serves the dashboard from ./public and keeps all the camp data as one JSON document, so several
   phones and laptops share the same records. The document lives in a local file (camp-data.json),
   or in an Upstash Redis database when the two UPSTASH_ settings are given (for hosts without a
   lasting disk, such as Render's free plan).

   Options (environment variables):
     PORT=8080                     port to listen on (default 8080)
     CAMP_CODE=itc36               code officers must enter before they can add or change records
     DATA_FILE=path.json           where to keep the data file (default ./camp-data.json)
     UPSTASH_REDIS_REST_URL=...    with the token below: keep the data in Upstash instead of the file
     UPSTASH_REDIS_REST_TOKEN=...
     QUIZ_CODE=...                 the quiz committee's code for opening or replacing the quiz questions (optional)
     TRUST_PROXY=1                 behind a reverse proxy or platform router (see clientIp below)   */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

const PORT = Number(process.env.PORT) || 8080;
const CODE = String(process.env.CAMP_CODE || 'itc36');
const FILE = process.env.DATA_FILE || path.join(__dirname, 'camp-data.json');
const PUBLIC = path.join(__dirname, 'public');
const COLLECTIONS = ['sessions', 'logs', 'participants', 'competitions', 'entries', 'games', 'nominations'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };

const SEED = require('./public/seed.js');
const zones = require('./zones.js');
const quizcomp = require('./quizcomp.js');
const spellbee = require('./spellbee.js');
const crypto = require('crypto');
const clone = (o) => JSON.parse(JSON.stringify(o));

/* Fill in anything a data file or backup is missing, so one incomplete file cannot stop every later save. */
function normalise(d) {
  for (const k of ['sessions', 'logs', 'participants', 'competitions', 'entries', 'activity', 'games', 'nominations', 'accounts']) if (!Array.isArray(d[k])) d[k] = [];
  if (!Array.isArray(d.days) || !d.days.length) d.days = clone(SEED.days);
  if (!Array.isArray(d.zones) || !d.zones.length) d.zones = clone(SEED.zones);
  zones.ensureCodes(d);   /* each zone's code for the zone page (zones.js) */
  quizcomp.ensure(d);     /* the quiz competition: question bank, runs and scores (quizcomp.js) */
  spellbee.ensure(d);     /* the spelling bee: word list, turns and scores (spellbee.js) */
  if (!d.settings || typeof d.settings !== 'object' || Array.isArray(d.settings)) d.settings = {};
  if (!Array.isArray(d.settings.categories)) d.settings.categories = SEED.settings.categories.slice();
  if (!d.settings.campName) d.settings.campName = SEED.settings.campName;
  d.version = Number(d.version) || 1;
  delete d.access; delete d.locked; delete d.same;   /* response labels, not data (a backup saved from a browser has them) */
  return d;
}

/* ---------------------------------------------------------------- storage
   The whole database is held in memory (db) and written out after every change. A store has
   read() (null when nothing is saved yet), write(json) and backup(json, day). */
const UPSTASH_URL = String(process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const UPSTASH_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const KEY = 'sudai-camp:data', BACKUP_DAYS = 14;
async function redis(cmd) {
  const r = await fetch(UPSTASH_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + UPSTASH_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(10000) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || out.error) throw new Error(out.error || 'HTTP ' + r.status);
  return out.result;
}
const store = UPSTASH_URL && UPSTASH_TOKEN ? {
  name: 'Upstash database',
  read: async () => { const v = await redis(['GET', KEY]); return v == null ? null : JSON.parse(v); },
  write: (json) => redis(['SET', KEY, json]),
  /* one copy per day, each kept for BACKUP_DAYS days */
  backup: (json, day) => redis(['SET', KEY + ':backup:' + day, json, 'EX', String(BACKUP_DAYS * 86400)]),
} : {
  name: 'data file ' + FILE,
  read: async () => {
    try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }   /* a missing file means a first start; a damaged one is an error */
  },
  write: async (json) => {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, json);
    fs.renameSync(tmp, FILE);           /* write then swap, so a power cut never leaves half a file */
  },
  /* one dated copy per day, kept beside the data file */
  backup: async (json, day) => {
    const dir = path.join(path.dirname(FILE), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'camp-data-' + day + '.json'), json);
  },
};

/* Saves run one at a time and always write the latest data, so an older copy never lands after a newer one.
   If the store cannot be reached, the change stays in memory and the save is retried every 5 seconds. */
let dirty = false, writing = null;
function save() {
  dirty = true;
  if (!writing) writing = flush().finally(() => { writing = null; if (dirty) save(); });
  return writing;
}
async function flush() {
  while (dirty) {
    dirty = false;
    try { await store.write(JSON.stringify(db)); }
    catch (e) { dirty = true; console.error('Could not save to the ' + store.name + ': ' + e.message + '. Trying again in 5 seconds.'); await new Promise((r) => setTimeout(r, 5000)); }
  }
}
/* wait for a save, but answer the officer after 8 seconds at most; the retry carries on in the background */
const settle = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 8000))]);
let backedUp = 0;
function backup(force) {
  if (!force && db.version === backedUp) return Promise.resolve();
  const version = db.version;
  return store.backup(JSON.stringify(db), new Date().toISOString().slice(0, 10)).then(() => { backedUp = version; }, (e) => console.error('Could not write the daily backup: ' + e.message));
}

let db;

function upgradeSeed(db, SEED) {
  /* adds competitions (and the sports timetable) that were put into the starting list after this data was first created, brings the untouched
     ones up to date, and takes out untouched ones that were dropped from the list (sisters' table tennis, c7; the mixed spelling bee, c9, split into junior and senior in starting list 9) */
  if ((db.settings.seedVersion || 1) >= (SEED.settings.seedVersion || 1)) return false;
  /* the sports timetable (items sp01, sp02 ...) arrived with starting list 6; added once, so an item an officer deletes stays deleted */
  if ((db.settings.seedVersion || 1) < 6) SEED.sessions.forEach(function (ss) { if (/^sp\d/.test(ss.id) && !db.sessions.some(function (x) { return x.id === ss.id; })) db.sessions.push(JSON.parse(JSON.stringify(ss))); });
  /* the CBS programs (items cbs01, cbs02 ...) arrived with starting list 8, also added once; they replace the placeholder "Radio ITC / Crew session / CBS" items where those were never logged or changed */
  if ((db.settings.seedVersion || 1) < 8) {
    SEED.sessions.forEach(function (ss) { if (/^cbs\d/.test(ss.id) && !db.sessions.some(function (x) { return x.id === ss.id; })) db.sessions.push(JSON.parse(JSON.stringify(ss))); });
    db.sessions = db.sessions.filter(function (x) { return !(x.title === 'Radio ITC / Crew session / CBS' && !db.logs.some(function (l) { return l.id === x.id; })); });
  }
  /* starting list 9 shows gender as brothers and sisters: the sports categories "Male" and "Female" are renamed (a label only, so also where results exist) */
  if ((db.settings.seedVersion || 1) < 9) db.competitions.forEach(function (c) { if (c.category === 'Male') c.category = 'Brothers'; else if (c.category === 'Female') c.category = 'Sisters'; });
  /* starting list 10 gives the Qur'an and Quiz competitions their Junior (JS 3 and below) or Senior (SS 1 to SS 3) classes: a rule that only
     warns, so it is added whatever their status, but never over classes an officer has set, nor a note they wrote */
  if ((db.settings.seedVersion || 1) < 10) ['c1', 'c2', 'c3', 'c4'].forEach(function (id) {
    var cur = db.competitions.filter(function (c) { return c.id === id; })[0], sc = SEED.competitions.filter(function (c) { return c.id === id; })[0];
    if (!cur || !sc) return; if (!(cur.classes || []).length) cur.classes = sc.classes.slice(); if (!cur.notes) cur.notes = sc.notes;
  });
  /* starting list 12: one representative per zone in each Qur'an competition, a team of two in each Quiz competition.
     Limits only, so set whatever the status, but never over a limit an officer has set */
  if ((db.settings.seedVersion || 1) < 12) db.competitions.forEach(function (c) {
    if ((c.id === 'c1' || c.id === 'c2') && c.perZone == null && c.entrant === 'participant') c.perZone = 1;
    if ((c.id === 'c3' || c.id === 'c4') && c.squadMax == null && c.entrant === 'zone') c.squadMax = 2;
  });
  var used = function (c) { return db.entries.some(function (e) { return e.comp === c.id; }); }, fresh = function (c) { return !c.bracket && c.status === 'Upcoming'; };
  db.competitions = db.competitions.filter(function (c) { return ['c7', 'c9'].indexOf(c.id) < 0 || used(c) || !fresh(c); });
  SEED.competitions.forEach(function (sc, i) {
    var cur = db.competitions.filter(function (c) { return c.id === sc.id; })[0];
    /* a new one goes just after the one before it in the starting list, so the sisters' exam sits beside the brothers' */
    if (!cur) { var prev = i ? db.competitions.map(function (c) { return c.id; }).indexOf(SEED.competitions[i - 1].id) : -1; db.competitions.splice(prev > -1 ? prev + 1 : db.competitions.length, 0, JSON.parse(JSON.stringify(sc))); return; }
    if (!fresh(cur)) return;
    if (!used(cur)) { cur.name = sc.name; cur.type = sc.type; cur.category = sc.category; cur.entrant = sc.entrant; cur.rank = sc.rank; }
    ['medals', 'unit', 'squadMax', 'perZone', 'gender', 'classes'].forEach(function (k) { if (sc[k] != null && cur[k] == null) cur[k] = sc[k]; });
    if (!cur.notes && sc.notes) cur.notes = sc.notes;
  });
  if (!db.settings.classes) db.settings.classes = SEED.settings.classes.slice();
  db.settings.seedVersion = SEED.settings.seedVersion; return true;
}

/* Slow down guessing of the access code: after MAX_FAILS wrong codes from one address, that address is
   refused (even with the right code) until WINDOW has passed since its first wrong try.
   Behind a reverse proxy set TRUST_PROXY=1 so each visitor's own address is used, not the proxy's. */
const MAX_FAILS = 10, WINDOW = 15 * 60 * 1000, fails = new Map();
const TOO_MANY = 'Too many wrong access codes from this connection. Wait 15 minutes and try again.';
function clientIp(req) {
  if (process.env.TRUST_PROXY) {
    /* the last address is the one our own proxy added; earlier ones can be made up by the visitor */
    const hops = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (hops.length) return hops[hops.length - 1];
  }
  return req.socket.remoteAddress || '';
}
/* test() says whether the code sent is right (and what it opens, for a zone code).
   Returns that answer when right; false: wrong code; null: this address is locked out for now.
   Officers' and zones' codes share one limit, so neither can be guessed faster through the other. */
function attempt(req, test) {
  const ip = clientIp(req), now = Date.now();
  let f = fails.get(ip);
  if (f && now - f.first > WINDOW) { fails.delete(ip); f = null; }
  if (f && f.count >= MAX_FAILS) return null;
  const right = test(); if (right) { fails.delete(ip); return right; }
  if (!f) fails.set(ip, (f = { count: 0, first: now }));
  f.count += 1;
  return false;
}
/* Accounts. The code in CAMP_CODE signs in the main admin (username "admin"), who cannot be removed, so the
   dashboard can always be opened. Admins create the other accounts (db.accounts): an admin can do everything,
   an officer only changes the sections ticked for that account. A device sends "username:password" where it
   used to send the shared code, so every request is checked the same way as before. Passwords are kept as
   scrypt hashes; a sign-in already checked is remembered in memory, so the 1-second polls stay cheap. */
const AREAS = ['schedule', 'participants', 'competitions', 'zones', 'quiz', 'bee', 'games'];
const MAIN = { user: 'admin', name: 'Admin', role: 'admin', areas: AREAS, main: true };
const pwHash = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
const known = new Map();
function identify(code) {
  code = String(code || '').trim();
  if (!code) return false;
  if (code.toLowerCase() === CODE.toLowerCase()) return MAIN;
  const i = code.indexOf(':'); if (i < 1) return false;
  const user = code.slice(0, i).toLowerCase(), a = db.accounts.find((x) => x.user === user);
  if (!a) return false;
  const key = crypto.createHash('sha256').update(code).digest('hex'), k = known.get(key);
  if (!(k && k.id === a.id && k.hash === a.hash)) {
    const got = Buffer.from(pwHash(code.slice(i + 1), a.salt), 'hex'), want = Buffer.from(String(a.hash), 'hex');
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return false;
    known.set(key, { id: a.id, hash: a.hash });
  }
  const admin = a.role === 'admin';
  return { id: a.id, user: a.user, name: a.name, role: admin ? 'admin' : 'officer', areas: admin ? AREAS : AREAS.filter((x) => (a.areas || []).includes(x)) };
}
/* the account behind the code sent; false: wrong; null: this address is locked out for now */
function checkCode(req, code) { return attempt(req, () => identify(code)); }
const can = (who, area) => !!who && (who.role === 'admin' || (area !== 'admin' && who.areas.includes(area)));
/* for the quiz, spelling bee and virtual games: the code must also belong to an account with that section */
const areaCheck = (area) => (req, code) => { const who = checkCode(req, code); return who && !can(who, area) ? false : who; };
const NOT_YOURS = 'Your account does not include this section. Ask an admin to add it.';
/* which sections may change each list. Some changes reach into another list: accepting a zone's name adds a
   participant and an entry, removing a participant removes their entries, a competition is linked to its schedule item. */
const WHO = { sessions: ['schedule', 'competitions'], logs: ['schedule'], participants: ['participants', 'zones'], competitions: ['competitions'], entries: ['competitions', 'zones', 'participants'], nominations: ['zones'], games: ['games'] };
function denied(who, ops) {
  if (who.role === 'admin') return '';
  const has = (areas) => areas.some((a) => who.areas.includes(a));
  for (const op of ops) {
    if (!op || typeof op !== 'object') continue;
    if (op.settings && typeof op.settings === 'object') { if (!has(['zones']) || Object.keys(op.settings).some((k) => k !== 'zoneClosed')) return 'Only an admin can change the settings.'; continue; }
    if (typeof op.zoneCode === 'string') return 'Only an admin can give a zone a new code.';
    if (WHO[op.c] && !has(WHO[op.c])) return NOT_YOURS;
  }
  if (ops.filter((o) => o && o.c === 'participants' && o.v === null).length >= 20) return 'Only an admin can remove the whole participant list.';
  return '';
}
const meOf = (who) => ({ user: who.user, name: who.name, role: who.role, areas: who.areas, main: !!who.main });
const accountOut = (a) => ({ id: a.id, user: a.user, name: a.name, role: a.role === 'admin' ? 'admin' : 'officer', areas: a.areas || [] });
/* create, change or remove an account (admins), or change your own password. Returns an error text, or '' when done. */
function account(who, body) {
  const act = body.action, pw = String(body.password || '').trim();
  const setPw = (a) => { a.salt = crypto.randomBytes(16).toString('hex'); a.hash = pwHash(pw, a.salt); };
  if (act === 'password') {
    const mine = db.accounts.find((a) => a.id === who.id);
    if (!mine) return 'The main admin’s password is the access code set on the server.';
    if (pw.length < 6) return 'Use at least 6 characters for the password.';
    setPw(mine);
  } else if (!can(who, 'admin')) return 'Only an admin can manage accounts.';
  else if (act === 'delete') {
    const i = db.accounts.findIndex((a) => a.id === body.id); if (i < 0) return 'That account is not there any more.';
    db.accounts.splice(i, 1);
  } else if (act === 'save') {
    const user = String(body.user || '').trim().toLowerCase(), name = String(body.name || '').trim().slice(0, 60);
    let a = body.id ? db.accounts.find((x) => x.id === body.id) : null;
    if (body.id && !a) return 'That account is not there any more.';
    if (!/^[a-z0-9._-]{3,20}$/.test(user)) return 'A username is 3 to 20 letters or numbers, with no spaces.';
    if (user === 'admin' || db.accounts.some((x) => x.user === user && x !== a)) return 'That username is taken. Choose another.';
    if (name.length < 2) return 'Enter the person’s name.';
    if (pw ? pw.length < 6 : !a) return 'Use at least 6 characters for the password.';
    if (!a) { a = { id: 'a' + crypto.randomBytes(5).toString('hex') }; db.accounts.push(a); }
    a.user = user; a.name = name; a.role = body.role === 'admin' ? 'admin' : 'officer';
    a.areas = a.role === 'admin' ? [] : AREAS.filter((x) => Array.isArray(body.areas) && body.areas.includes(x));
    if (pw) setPw(a);
  } else return 'Not understood';
  known.clear(); db.version += 1;
  return '';
}
setInterval(() => { const now = Date.now(); for (const [ip, f] of fails) if (now - f.first > WINDOW) fails.delete(ip); }, WINDOW).unref();

/* what anyone without the access code receives: everything except delegates' phone and registration numbers,
   the zones' codes and what zones have put forward (zone submissions, which only officers and that zone see).
   locked: the device sent a code but is locked out for too many wrong ones, so it should not be signed out. */
function publicView(locked) {
  return Object.assign({}, db, {
    participants: db.participants.map((p) => { const q = Object.assign({}, p); delete q.phone; delete q.reg; return q; }),
    access: 'public', locked: !!locked, nominations: [], zoneCodes: {}, quiz: undefined, bee: undefined, accounts: undefined,
  });
}
/* what a signed-in officer receives: everything except the quiz competition's questions and scores,
   which only go out through /api/quiz, a question at a time, and the spelling bee's words (/api/bee).
   The zones' codes and the list of accounts (never the passwords) go to admins only; me: the account signed in. */
const fullView = (who) => Object.assign({}, db, { access: 'full', quiz: undefined, bee: undefined, me: meOf(who),
  zoneCodes: can(who, 'zones') ? db.zoneCodes : {}, accounts: can(who, 'admin') ? db.accounts.map(accountOut) : undefined });

function send(res, status, body, type) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' });
  res.end(data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 5e6) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

/* Apply a list of changes: { c: collection, id, v: record or null to delete } or { settings: {...} } */
function apply(ops, by) {
  for (const op of ops) {
    if (op.settings && typeof op.settings === 'object') { Object.assign(db.settings, op.settings); continue; }
    if (typeof op.zoneCode === 'string') { zones.renewCode(db, op.zoneCode); continue; }   /* a new code for one zone */
    if (!COLLECTIONS.includes(op.c) || typeof op.id !== 'string') continue;
    const list = db[op.c], i = list.findIndex((r) => r.id === op.id);
    if (op.v === null) { if (i > -1) list.splice(i, 1); }
    else if (op.v && typeof op.v === 'object') { const rec = Object.assign({}, op.v, { id: op.id }); if (i > -1) list[i] = rec; else list.push(rec); }
  }
  db.version += 1;
}

/* virtual games (game.js): the live quiz, kept in memory; finished games are saved in db.games */
const game = require('./game.js')(() => db, () => save());
/* zone submissions (zones.js): each zone's coordinator puts forward its representatives */
const zonePage = zones(() => db, () => save(), settle);
/* quiz competition (quizcomp.js): preliminary runs and the final, on stations the quiz master accepts */
const quizPage = quizcomp(() => db, () => save(), settle);
/* spelling bee (spellbee.js): the word master's console, the finalists' buzzers and the audience screen */
const beePage = spellbee(() => db, () => save(), settle);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/game') && await game(req, res, url, { send, readBody, checkCode: areaCheck('games'), TOO_MANY })) return;
    if (url.pathname.startsWith('/api/quiz') && await quizPage(req, res, url, { send, readBody, checkCode: areaCheck('quiz'), attempt, TOO_MANY })) return;
    if (url.pathname.startsWith('/api/bee') && await beePage(req, res, url, { send, readBody, checkCode: areaCheck('bee'), TOO_MANY })) return;
    if (url.pathname.startsWith('/api/zone') && await zonePage(req, res, url, { send, readBody, attempt, TOO_MANY })) return;
    /* commit: the deployed git commit, which Render provides, so an update can be confirmed as live */
    if (url.pathname === '/healthz') return send(res, 200, { ok: true, version: db.version, storage: UPSTASH_URL && UPSTASH_TOKEN ? 'upstash' : 'file', saved: !dirty, commit: String(process.env.RENDER_GIT_COMMIT || '').slice(0, 7) || null });
    if (url.pathname === '/api/state' && req.method === 'GET') {
      if (Number(url.searchParams.get('v')) === db.version) return send(res, 200, { same: true, version: db.version });
      /* Viewing is open, but delegates' phone and registration numbers go only to signed-in officers,
         whose devices send the access code in the X-Camp-Code header. */
      const sent = req.headers['x-camp-code'];
      let ok = false;
      if (sent !== undefined) { let code = ''; try { code = decodeURIComponent(sent); } catch (e) {} ok = checkCode(req, code); }
      if (ok) return send(res, 200, fullView(ok));
      return send(res, 200, publicView(ok === null));
    }
    if (url.pathname === '/api/check' && req.method === 'POST') {
      const body = await readBody(req), ok = checkCode(req, body.code);
      if (ok === null) return send(res, 429, { ok: false, error: TOO_MANY });
      return send(res, 200, { ok: !!ok, me: ok ? meOf(ok) : undefined });
    }
    if (url.pathname === '/api/accounts' && req.method === 'POST') {
      const body = await readBody(req), who = checkCode(req, body.code);
      if (who === null) return send(res, 429, { error: TOO_MANY });
      if (!who) return send(res, 403, { error: 'Wrong access code' });
      const err = account(who, body);
      if (err) return send(res, 400, { error: err });
      await settle(save());
      return send(res, 200, fullView(who));
    }
    if (url.pathname === '/api/op' && req.method === 'POST') {
      const body = await readBody(req), ok = checkCode(req, body.code);
      if (ok === null) return send(res, 429, { error: TOO_MANY });
      if (!ok) return send(res, 403, { error: 'Wrong access code' });
      if (!Array.isArray(body.ops)) return send(res, 400, { error: 'Nothing to save' });
      const no = denied(ok, body.ops);
      if (no) return send(res, 403, { error: no, denied: true });
      /* removing many participants at once (Settings → Remove all participants): keep a separate copy of the data first */
      if (body.ops.filter((o) => o && o.c === 'participants' && o.v === null).length >= 20) {
        try { await store.backup(JSON.stringify(db), new Date().toISOString().slice(0, 10) + '-before-removal'); }
        catch (e) { console.error('Could not save the copy before removal: ' + e.message); return send(res, 503, { error: 'Could not save a safety copy first, so nothing was removed. Try again in a minute.' }); }
      }
      apply(body.ops, body.by);
      if (body.note) { db.activity.unshift({ who: String((ok.main ? body.by : ok.name) || 'Officer').slice(0, 60), what: String(body.note).slice(0, 200), when: new Date().toISOString() }); db.activity.length = Math.min(db.activity.length, 300); }
      await settle(save());
      return send(res, 200, fullView(ok));
    }
    if (url.pathname === '/api/restore' && req.method === 'POST') {
      const body = await readBody(req), ok = checkCode(req, body.code);
      if (ok === null) return send(res, 429, { error: TOO_MANY });
      if (!ok) return send(res, 403, { error: 'Wrong access code' });
      if (!can(ok, 'admin')) return send(res, 403, { error: 'Only an admin can restore a backup.', denied: true });
      if (!body.data || typeof body.data !== 'object' || !Array.isArray(body.data.sessions) || !Array.isArray(body.data.participants)) return send(res, 400, { error: 'That file is not a camp backup' });
      /* the new version must be higher than the current one, or devices already showing that number would not reload */
      const before = db.version;
      /* a backup downloaded from the dashboard has no quiz questions, spelling bee words or their scores in it: keep the ones here */
      const quizNow = db.quiz, beeNow = db.bee;
      /* the accounts are never in a backup, and the zones' codes only in an admin's: keep the ones here */
      body.data.accounts = db.accounts; delete body.data.me;
      if (!body.data.zoneCodes || !Object.keys(body.data.zoneCodes).length) body.data.zoneCodes = db.zoneCodes;
      await backup(true); if (!body.data.quiz) body.data.quiz = quizNow; if (!body.data.bee) body.data.bee = beeNow; db = normalise(body.data); db.version = Math.max(before, db.version) + 1; await settle(save());
      return send(res, 200, fullView(ok));
    }
    if (req.method !== 'GET') return send(res, 405, { error: 'Not allowed' });
    let rel = decodeURIComponent(url.pathname); if (rel === '/') rel = '/index.html'; if (rel === '/live') rel = '/live.html';
    const file = path.join(PUBLIC, path.normalize(rel));
    if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', 'text/plain');
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, 'Not found', 'text/plain');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': /\.(woff2|jpg|png|svg)$/.test(file) ? 'max-age=86400' : 'no-cache' });
      res.end(data);
    });
  } catch (e) { send(res, 400, { error: 'Bad request' }); }
});

/* Load the data, then start answering. If saved data exists but cannot be read, stop rather than
   start from the seed: the next save would overwrite the real data. */
async function start() {
  let data;
  try { data = await store.read(); }
  catch (e) {
    console.error('\nCould not read the camp data from the ' + store.name + ':\n  ' + e.message + '\nNothing has been changed. Fix the problem (or restore a backup) and start the server again.\n');
    process.exit(1);
  }
  const hadCodes = data && data.zoneCodes ? Object.keys(data.zoneCodes).length : -1, hadQuiz = !!(data && data.quiz && (data.quiz.bank || []).length), hadBee = !!(data && data.bee && (data.bee.bank || []).length);
  db = normalise(data ? data : clone(SEED));
  const upgraded = upgradeSeed(db, SEED); if (upgraded) db.version += 1;
  /* save straight away when the starting list or the zone codes added anything, so new zone codes stay the same after a restart */
  if (!data || upgraded || hadCodes !== Object.keys(db.zoneCodes).length || hadQuiz !== !!db.quiz.bank.length || hadBee !== !!db.bee.bank.length) await settle(save());
  backup(); setInterval(backup, 60 * 60 * 1000).unref();
  server.listen(PORT, '0.0.0.0', announce);
}
/* hosts stop the server with SIGTERM (Render does when the free plan sleeps): finish any save first */
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => {
  if (dirty || writing) { console.log('Saving before stopping...'); await settle(writing || save()); }
  process.exit(0);
});
start();

function announce() {
  const addrs = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) addrs.push(a.address);
  console.log('\nSUDAI camp dashboard is running.\n');
  console.log('  On this computer:   http://localhost:' + PORT);
  addrs.forEach((a) => console.log('  On other devices:   http://' + a + ':' + PORT + '   (same Wi-Fi or hotspot)'));
  console.log('\n  Public page to share (read-only): add /live to any address above, e.g. http://' + (addrs[0] || 'localhost') + ':' + PORT + '/live');
  /* only show the code when it is the built-in default; a code set in CAMP_CODE stays out of the host's logs */
  if (!process.env.CAMP_CODE) console.log('\n  Access code for officers: ' + CODE + '\n  WARNING: this is the default access code. Set CAMP_CODE before putting this online.');
  else console.log('\n  Access code for officers: the one set in CAMP_CODE.');
  console.log('  Data kept in: the ' + store.name + '\n\nLeave this window open. Press Ctrl+C to stop.\n');
}
