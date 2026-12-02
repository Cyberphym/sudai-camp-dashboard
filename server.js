/* SUDAI camp dashboard server. No dependencies: run `node server.js`.
   Serves the dashboard from ./public and keeps all data in one local file (camp-data.json)
   so several phones and laptops on the same Wi-Fi or hotspot share the same records.

   Options (environment variables):
     PORT=8080            port to listen on (default 8080)
     CAMP_CODE=itc36      code officers must enter before they can add or change records
     DATA_FILE=path.json  where to keep the data (default ./camp-data.json)            */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

const PORT = Number(process.env.PORT) || 8080;
const CODE = String(process.env.CAMP_CODE || 'itc36');
const FILE = process.env.DATA_FILE || path.join(__dirname, 'camp-data.json');
const PUBLIC = path.join(__dirname, 'public');
const COLLECTIONS = ['sessions', 'logs', 'participants', 'competitions', 'entries'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };

const SEED = require('./public/seed.js');
const clone = (o) => JSON.parse(JSON.stringify(o));

/* Fill in anything a data file or backup is missing, so one incomplete file cannot stop every later save. */
function normalise(d) {
  for (const k of ['sessions', 'logs', 'participants', 'competitions', 'entries', 'activity']) if (!Array.isArray(d[k])) d[k] = [];
  if (!Array.isArray(d.days) || !d.days.length) d.days = clone(SEED.days);
  if (!Array.isArray(d.zones) || !d.zones.length) d.zones = clone(SEED.zones);
  if (!d.settings || typeof d.settings !== 'object' || Array.isArray(d.settings)) d.settings = {};
  if (!Array.isArray(d.settings.categories)) d.settings.categories = SEED.settings.categories.slice();
  if (!d.settings.campName) d.settings.campName = SEED.settings.campName;
  d.version = Number(d.version) || 1;
  delete d.access; delete d.locked; delete d.same;   /* response labels, not data (a backup saved from a browser has them) */
  return d;
}

let db;
try { db = normalise(JSON.parse(fs.readFileSync(FILE, 'utf8'))); }
catch (e) { db = clone(SEED); save(); }

function upgradeSeed(db, SEED) {
  /* adds competitions that were put into the starting list after this data was first created */
  if ((db.settings.seedVersion || 1) >= (SEED.settings.seedVersion || 1)) return false;
  SEED.competitions.forEach(function (sc) {
    var cur = db.competitions.filter(function (c) { return c.id === sc.id; })[0];
    if (!cur) db.competitions.push(JSON.parse(JSON.stringify(sc)));
    else if (!db.entries.some(function (e) { return e.comp === sc.id; }) && !cur.bracket && cur.status === 'Upcoming') { cur.name = sc.name; cur.type = sc.type; cur.category = sc.category; cur.entrant = sc.entrant; cur.rank = sc.rank; }
  });
  if (!db.settings.classes) db.settings.classes = SEED.settings.classes.slice();
  db.settings.seedVersion = SEED.settings.seedVersion; return true;
}
if (upgradeSeed(db, SEED)) { db.version += 1; }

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
/* true: right code; false: wrong code; null: this address is locked out for now */
function checkCode(req, code) {
  const ip = clientIp(req), now = Date.now();
  let f = fails.get(ip);
  if (f && now - f.first > WINDOW) { fails.delete(ip); f = null; }
  if (f && f.count >= MAX_FAILS) return null;
  if (String(code || '').trim().toLowerCase() === CODE.toLowerCase()) { fails.delete(ip); return true; }
  if (!f) fails.set(ip, (f = { count: 0, first: now }));
  f.count += 1;
  return false;
}
setInterval(() => { const now = Date.now(); for (const [ip, f] of fails) if (now - f.first > WINDOW) fails.delete(ip); }, WINDOW).unref();

function save() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);           // write then swap, so a power cut never leaves half a file
}
/* one dated copy per day, kept beside the data file */
function backup() {
  const dir = path.join(path.dirname(FILE), 'backups');
  try { fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(FILE, path.join(dir, 'camp-data-' + new Date().toISOString().slice(0, 10) + '.json')); } catch (e) {}
}
save();
backup(); setInterval(backup, 60 * 60 * 1000);

/* what anyone without the access code receives: everything except delegates' phone and registration numbers.
   locked: the device sent a code but is locked out for too many wrong ones, so it should not be signed out. */
function publicView(locked) {
  return Object.assign({}, db, {
    participants: db.participants.map((p) => { const q = Object.assign({}, p); delete q.phone; delete q.reg; return q; }),
    access: 'public', locked: !!locked,
  });
}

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
    if (!COLLECTIONS.includes(op.c) || typeof op.id !== 'string') continue;
    const list = db[op.c], i = list.findIndex((r) => r.id === op.id);
    if (op.v === null) { if (i > -1) list.splice(i, 1); }
    else if (op.v && typeof op.v === 'object') { const rec = Object.assign({}, op.v, { id: op.id }); if (i > -1) list[i] = rec; else list.push(rec); }
  }
  db.version += 1;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/healthz') return send(res, 200, { ok: true, version: db.version });
    if (url.pathname === '/api/state' && req.method === 'GET') {
      if (Number(url.searchParams.get('v')) === db.version) return send(res, 200, { same: true, version: db.version });
      /* Viewing is open, but delegates' phone and registration numbers go only to signed-in officers,
         whose devices send the access code in the X-Camp-Code header. */
      const sent = req.headers['x-camp-code'];
      let ok = false;
      if (sent !== undefined) { let code = ''; try { code = decodeURIComponent(sent); } catch (e) {} ok = checkCode(req, code); }
      if (ok) return send(res, 200, Object.assign({}, db, { access: 'full' }));
      return send(res, 200, publicView(ok === null));
    }
    if (url.pathname === '/api/check' && req.method === 'POST') {
      const body = await readBody(req), ok = checkCode(req, body.code);
      if (ok === null) return send(res, 429, { ok: false, error: TOO_MANY });
      return send(res, 200, { ok });
    }
    if (url.pathname === '/api/op' && req.method === 'POST') {
      const body = await readBody(req), ok = checkCode(req, body.code);
      if (ok === null) return send(res, 429, { error: TOO_MANY });
      if (!ok) return send(res, 403, { error: 'Wrong access code' });
      if (!Array.isArray(body.ops)) return send(res, 400, { error: 'Nothing to save' });
      apply(body.ops, body.by);
      if (body.note) { db.activity.unshift({ who: String(body.by || 'Officer').slice(0, 60), what: String(body.note).slice(0, 200), when: new Date().toISOString() }); db.activity.length = Math.min(db.activity.length, 300); }
      save();
      return send(res, 200, Object.assign({}, db, { access: 'full' }));
    }
    if (url.pathname === '/api/restore' && req.method === 'POST') {
      const body = await readBody(req), ok = checkCode(req, body.code);
      if (ok === null) return send(res, 429, { error: TOO_MANY });
      if (!ok) return send(res, 403, { error: 'Wrong access code' });
      if (!body.data || typeof body.data !== 'object' || !Array.isArray(body.data.sessions) || !Array.isArray(body.data.participants)) return send(res, 400, { error: 'That file is not a camp backup' });
      /* the new version must be higher than the current one, or devices already showing that number would not reload */
      const before = db.version;
      backup(); db = normalise(body.data); db.version = Math.max(before, db.version) + 1; save();
      return send(res, 200, Object.assign({}, db, { access: 'full' }));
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
}).listen(PORT, '0.0.0.0', () => {
  const addrs = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) addrs.push(a.address);
  console.log('\nSUDAI camp dashboard is running.\n');
  console.log('  On this computer:   http://localhost:' + PORT);
  addrs.forEach((a) => console.log('  On other devices:   http://' + a + ':' + PORT + '   (same Wi-Fi or hotspot)'));
  console.log('\n  Public page to share (read-only): add /live to any address above, e.g. http://' + (addrs[0] || 'localhost') + ':' + PORT + '/live');
  /* only show the code when it is the built-in default; a code set in CAMP_CODE stays out of the host's logs */
  if (!process.env.CAMP_CODE) console.log('\n  Access code for officers: ' + CODE + '\n  WARNING: this is the default access code. Set CAMP_CODE before putting this online.');
  else console.log('\n  Access code for officers: the one set in CAMP_CODE.');
  console.log('  Data file: ' + FILE + '\n\nLeave this window open. Press Ctrl+C to stop.\n');
});
