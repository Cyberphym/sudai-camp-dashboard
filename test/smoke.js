/* Smoke test: starts the server on a spare port with a throwaway data file and checks the main endpoints.
   Run with `npm test`. */
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'camp-')), PORT = 18080 + Math.floor(Math.random() * 1000);
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, CAMP_CODE: 'testcode', DATA_FILE: path.join(dir, 'db.json') }, stdio: ['ignore', 'pipe', 'ignore'] });
let output = ''; srv.stdout.on('data', (c) => (output += c));
const call = (method, p, body, extra) => new Promise((resolve, reject) => {
  const data = body ? JSON.stringify(body) : null;
  const req = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: Object.assign(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}, extra || {}) }, (res) => { let out = ''; res.on('data', (c) => (out += c)); res.on('end', () => resolve({ status: res.statusCode, body: out })); });
  req.on('error', reject); if (data) req.write(data); req.end();
});
const check = (name, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) process.exitCode = 1; };
(async () => {
  for (let i = 0; i < 40; i++) { try { await call('GET', '/healthz'); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
  try {
    const state = JSON.parse((await call('GET', '/api/state')).body);
    check('state has the timetable', state.sessions.length > 100);
    check('state has the competitions', state.competitions.length >= 20);
    check('index page served', (await call('GET', '/')).status === 200);
    check('public page served at /live', (await call('GET', '/live')).body.includes('CAMP_PUBLIC'));
    check('wrong code refused', (await call('POST', '/api/op', { code: 'nope', ops: [] })).status === 403);
    const saved = JSON.parse((await call('POST', '/api/op', { code: 'testcode', by: 'Test', note: 'smoke', ops: [{ c: 'participants', id: 'p1', v: { no: 'C001', name: 'Test Delegate', gender: 'Male', zone: 'Agege', phone: '08012345678', reg: 'REG-001' } }] })).body);
    check('record saved and version bumped', saved.participants.length === 1 && saved.version > state.version);
    check('unchanged state answers "same"', JSON.parse((await call('GET', '/api/state?v=' + saved.version)).body).same === true);
    check('data file written', JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')).participants.length === 1);
    const pub = JSON.parse((await call('GET', '/api/state')).body), pubText = JSON.stringify(pub);
    check('viewers get names but no phone or registration numbers', pub.participants[0].name === 'Test Delegate' && !pubText.includes('08012345678') && !pubText.includes('REG-001') && pub.access === 'public');
    check('saving returns the full record to the officer', saved.participants[0].phone === '08012345678' && saved.access === 'full');
    const full = JSON.parse((await call('GET', '/api/state', null, { 'X-Camp-Code': 'testcode' })).body);
    check('signed-in officers get phone and registration numbers', full.participants[0].phone === '08012345678' && full.participants[0].reg === 'REG-001' && full.access === 'full');
    const wrong = JSON.parse((await call('GET', '/api/state', null, { 'X-Camp-Code': 'nope' })).body);
    check('a wrong code reading the data gets the viewer copy', !JSON.stringify(wrong).includes('08012345678') && wrong.access === 'public');
    check('path traversal blocked', (await call('GET', '/..%2fserver.js')).status !== 200);
    check('access code set in CAMP_CODE is not printed', output.includes('running') && !output.includes('testcode'));

    /* a backup with no activity list (or settings) must not break later saves */
    const thin = { version: 3, sessions: state.sessions, participants: [], access: 'public' };
    const restored = await call('POST', '/api/restore', { code: 'testcode', data: thin });
    const rdb = JSON.parse(restored.body);
    check('incomplete backup restored', restored.status === 200 && Array.isArray(rdb.activity) && rdb.zones.length > 0 && rdb.version > saved.version && rdb.access === 'full');
    const after = await call('POST', '/api/op', { code: 'testcode', by: 'Test', note: 'after restore', ops: [{ c: 'participants', id: 'p2', v: { no: 'C001', name: 'Second Delegate', gender: 'Female', zone: 'Sango' } }] });
    check('saving works after that restore', after.status === 200 && JSON.parse(after.body).activity.length === 1);

    /* keep this last: it locks out 127.0.0.1 for the rest of the run */
    let locked = 0;
    for (let i = 0; i < 12 && !locked; i++) if ((await call('POST', '/api/check', { code: 'guess' + i })).status === 429) locked = i + 1;
    check('repeated wrong codes are locked out', locked > 0 && locked <= 11);
    check('lockout also refuses the right code', (await call('POST', '/api/op', { code: 'testcode', ops: [] })).status === 429);
  } catch (e) { console.error(e); process.exitCode = 1; }
  srv.kill(); fs.rmSync(dir, { recursive: true, force: true });
})();
