/* Smoke test: starts the server on spare ports with throwaway data and checks the main endpoints,
   that data survives a restart (data file and Upstash), and that unreadable data is never overwritten.
   Upstash is played by a small stand-in server, so no account is needed. Run with `npm test`. */
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'camp-')), DATA = path.join(dir, 'db.json');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) process.exitCode = 1; };
let nextPort = 18080 + Math.floor(Math.random() * 1000);

function request(port, method, p, body, extra) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port, path: p, method, headers: Object.assign(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}, extra || {}) }, (res) => { let out = ''; res.on('data', (c) => (out += c)); res.on('end', () => resolve({ status: res.statusCode, body: out })); });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}
/* start server.js with extra settings; resolves once it answers, or once it exits */
async function start(env) {
  const port = nextPort++;
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: port, CAMP_CODE: 'testcode', DATA_FILE: DATA, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const s = { port, proc, output: '', exitCode: null, call: (m, p, b, x) => request(port, m, p, b, x) };
  proc.stdout.on('data', (c) => (s.output += c)); proc.stderr.on('data', (c) => (s.output += c));
  const exited = new Promise((r) => proc.on('exit', (code) => { s.exitCode = code; r(); }));
  s.stop = () => { if (s.exitCode === null) proc.kill('SIGTERM'); return exited; };
  for (let i = 0; i < 50 && s.exitCode === null; i++) { try { await s.call('GET', '/healthz'); break; } catch (e) { await wait(100); } }
  return s;
}
const officer = { 'X-Camp-Code': 'testcode' };
const delegate = (id, name, phone) => ({ code: 'testcode', by: 'Test', note: 'add ' + name, ops: [{ c: 'participants', id, v: { no: 'C001', name, gender: 'Male', zone: 'Agege', phone, reg: 'REG-' + id } }] });

/* a stand-in for Upstash's REST API: POST a command as a JSON array, get { result } back */
function fakeUpstash() {
  const kv = new Map();
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      const reply = (status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
      if (req.headers.authorization !== 'Bearer good-token') return reply(401, { error: 'Unauthorized' });
      const cmd = JSON.parse(b);
      if (cmd[0] === 'GET') return reply(200, { result: kv.has(cmd[1]) ? kv.get(cmd[1]) : null });
      if (cmd[0] === 'SET') { kv.set(cmd[1], cmd[2]); return reply(200, { result: 'OK' }); }
      reply(400, { error: 'unknown command' });
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ kv, srv, url: 'http://127.0.0.1:' + srv.address().port + '/' })));
}

(async () => {
  const running = [];
  try {
    /* ---- main checks, with the data file */
    const a = await start(); running.push(a); const call = a.call;
    const state = JSON.parse((await call('GET', '/api/state')).body);
    check('state has the timetable', state.sessions.length > 100);
    check('state has the competitions', state.competitions.length >= 20);
    check('index page served', (await call('GET', '/')).status === 200);
    check('public page served at /live', (await call('GET', '/live')).body.includes('CAMP_PUBLIC'));
    const card = await call('GET', '/assets/img/attend-card.jpg');
    check('"I will be there" card: the page script and its background are served', (await call('GET', '/live')).body.includes('attend.js') && (await call('GET', '/attend.js')).status === 200 && card.status === 200 && card.body.length > 100000);
    check('wrong code refused', (await call('POST', '/api/op', { code: 'nope', ops: [] })).status === 403);
    const saved = JSON.parse((await call('POST', '/api/op', delegate('p1', 'Test Delegate', '08012345678'))).body);
    check('record saved and version bumped', saved.participants.length === 1 && saved.version > state.version);
    check('unchanged state answers "same"', JSON.parse((await call('GET', '/api/state?v=' + saved.version)).body).same === true);
    check('data file written', JSON.parse(fs.readFileSync(DATA, 'utf8')).participants.length === 1);
    const pub = JSON.parse((await call('GET', '/api/state')).body), pubText = JSON.stringify(pub);
    check('viewers get names but no phone or registration numbers', pub.participants[0].name === 'Test Delegate' && !pubText.includes('08012345678') && !pubText.includes('REG-p1') && pub.access === 'public');
    check('saving returns the full record to the officer', saved.participants[0].phone === '08012345678' && saved.access === 'full');
    const full = JSON.parse((await call('GET', '/api/state', null, officer)).body);
    check('signed-in officers get phone and registration numbers', full.participants[0].phone === '08012345678' && full.participants[0].reg === 'REG-p1' && full.access === 'full');
    const wrong = JSON.parse((await call('GET', '/api/state', null, { 'X-Camp-Code': 'nope' })).body);
    check('a wrong code reading the data gets the viewer copy', !JSON.stringify(wrong).includes('08012345678') && wrong.access === 'public');
    check('path traversal blocked', (await call('GET', '/..%2fserver.js')).status !== 200);
    check('access code set in CAMP_CODE is not printed', a.output.includes('running') && !a.output.includes('testcode'));
    check('daily backup written beside the data file', fs.readdirSync(path.join(dir, 'backups')).some((f) => /^camp-data-\d{4}-\d\d-\d\d\.json$/.test(f)));

    /* a backup with no activity list (or settings) must not break later saves */
    const thin = { version: 3, sessions: state.sessions, participants: [], access: 'public' };
    const restored = await call('POST', '/api/restore', { code: 'testcode', data: thin });
    const rdb = JSON.parse(restored.body);
    check('incomplete backup restored', restored.status === 200 && Array.isArray(rdb.activity) && rdb.zones.length > 0 && rdb.version > saved.version && rdb.access === 'full');
    const after = await call('POST', '/api/op', delegate('p2', 'Second Delegate', '08022222222'));
    check('saving works after that restore', after.status === 200 && JSON.parse(after.body).activity.length === 1);

    /* removing 20 or more participants at once keeps a copy of the data from just before */
    const many = Array.from({ length: 22 }, (_, i) => ({ c: 'participants', id: 'm' + i, v: { no: 'C1' + i, name: 'Many ' + i, gender: 'Male', zone: 'Agege' } }));
    await call('POST', '/api/op', { code: 'testcode', by: 'Test', note: 'add many', ops: many });
    const cleared = await call('POST', '/api/op', { code: 'testcode', by: 'Test', note: 'remove all', ops: many.map((o) => ({ c: 'participants', id: o.id, v: null })) });
    const preCopy = fs.readdirSync(path.join(dir, 'backups')).find((f) => /-before-removal\.json$/.test(f));
    check('removing many participants saves a copy first', cleared.status === 200 && !JSON.parse(cleared.body).participants.some((p) => /^m\d/.test(p.id)) && !!preCopy && JSON.parse(fs.readFileSync(path.join(dir, 'backups', preCopy), 'utf8')).participants.filter((p) => /^m\d/.test(p.id)).length === 22);

    /* virtual games: create, join, answer, finish; the result is saved and answers stay hidden until the reveal */
    const G = async (p, b) => { const r = await call('POST', '/api/game/' + p, b); return { status: r.status, d: JSON.parse(r.body) }; };
    const host = (action, extra) => G('host', Object.assign({ code: 'testcode', by: 'Test', action }, extra));
    check('games: a wrong code cannot run a game', (await G('host', { code: 'nope', action: 'create' })).status === 403);
    const hv = (await host('create', { category: 'mathematics', count: 3, seconds: 20, mode: 'host' })).d;
    check('games: an officer creates a game with a 4-digit code', hv.phase === 'lobby' && /^\d{4}$/.test(hv.pin) && hv.total === 3 && hv.categories.some((c) => c.id === 'mathematics'));
    const outside = JSON.parse((await call('GET', '/api/game')).body);
    check('games: the code is not shown to people outside the game', outside.game && outside.pin === undefined);
    check('games: a wrong game code is refused', (await G('join', { pin: '0000' === hv.pin ? '1111' : '0000', name: 'Ali' })).status === 404);
    const p1 = (await G('join', { pin: hv.pin, name: 'Ali Musa', zone: 'Agege' })).d, p2 = (await G('join', { pin: hv.pin, name: 'Zainab', zone: 'Ifo' })).d;
    check('games: players join with a name only', !!p1.t && p1.view.me.name === 'Ali Musa' && p1.view.pin === hv.pin);
    check('games: two players cannot share a name', (await G('join', { pin: hv.pin, name: 'ali musa' })).status === 400);
    await G('ready', { t: p1.t });
    const cd = (await host('start')).d;
    check('games: each question starts with a 3-second countdown, question hidden', cd.phase === 'countdown' && !cd.q && cd.left > 2000 && cd.left <= 3000);
    await host('next');   /* skip the countdown */
    const q = JSON.parse((await call('GET', '/api/game?t=' + p1.t)).body);
    check('games: players do not get the right answer during a question', q.phase === 'question' && q.q.a.length === 4 && q.right === undefined && q.left > 0);
    const right = (await host('reveal', {})).d.right; await host('next'); await host('next');   /* host sees the answer; countdown, then question 2 */
    const hq = JSON.parse((await call('GET', '/api/game?host=1', null, officer)).body);
    const a1 = await G('answer', { t: p1.t, idx: hq.idx, c: hq.right });
    check('games: a player learns at once that their answer was right, but not which answer is right', a1.d.phase === 'question' && a1.d.me.got === true && a1.d.me.pts >= 500 && a1.d.right === undefined);
    const a2 = await G('answer', { t: p2.t, idx: hq.idx, c: (hq.right + 1) % 4 });
    check('games: the question closes once everyone has answered', a2.d.phase === 'reveal' && a2.d.me.pts === 0 && right >= 0);
    const r1 = JSON.parse((await call('GET', '/api/game?t=' + p1.t)).body);
    check('games: a right answer scores 500 to 1000 points', r1.me.pts >= 500 && r1.me.pts <= 1000 && r1.me.rank === 1);
    check('games: a late answer is refused', (await G('answer', { t: p1.t, idx: hq.idx, c: 0 })).status === 400);
    check('games: in officer-paced mode the answer stays until the officer moves on', JSON.parse((await call('GET', '/api/game?host=1', null, officer)).body).phase === 'reveal');
    await host('next'); await host('next'); await host('reveal'); const fin = (await host('next')).d;
    const gsaved = JSON.parse((await call("GET", "/api/state")).body).games[0];
    check('games: the final leaderboard is saved in the camp data', fin.phase === "final" && gsaved && gsaved.players[0].name === "Ali Musa" && gsaved.players.length === 2 && gsaved.questions === 3);
    await host('close');
    check('games: closing the game forgets its players', JSON.parse((await call('GET', '/api/game?t=' + p1.t)).body).game === null);

    /* ---- zone submissions (zones.js), on the full starting data with two Agege delegates */
    const zdata = JSON.parse(JSON.stringify(require('../public/seed.js')));
    zdata.participants = [{ id: 'p1', no: 'C001', name: 'Test Delegate', gender: 'Male', zone: 'Agege', phone: '08012345678', reg: 'REG-p1' }, { id: 'p2', no: 'C002', name: 'Second Delegate', gender: 'Male', zone: 'Agege', phone: '08022222222', reg: 'REG-p2' }];
    await call('POST', '/api/restore', { code: 'testcode', data: zdata });
    const full0 = JSON.parse((await call('GET', '/api/state', null, officer)).body), pub0 = JSON.parse((await call('GET', '/api/state')).body);
    const zcode = full0.zoneCodes.Agege, codesA = full0.zoneCodes;
    check('zones: every zone has a code, which only officers receive', Object.keys(codesA).length === full0.zones.length && /^[A-Z2-9]{6}$/.test(zcode) && Object.keys(pub0.zoneCodes).length === 0);
    const Z = async (p, b) => { const r = await call('POST', '/api/zone/' + p, Object.assign({ zcode }, b)); return { status: r.status, d: JSON.parse(r.body) }; };
    check('zones: a wrong zone code is refused', (await call('GET', '/api/zone', null, { 'X-Zone-Code': 'AAAAAA' })).status === 403);
    const zv = JSON.parse((await call('GET', '/api/zone', null, { 'X-Zone-Code': zcode.toLowerCase() })).body);
    check('zones: the zone page lists every competition except class exams and paper presentation', zv.zone === 'Agege' && zv.comps.some((c) => c.id === 'c13') && zv.comps.some((c) => c.id === 'c5') && !zv.comps.some((c) => c.type === 'Class exam' || /^Paper/.test(c.name)) && zv.people.some((p) => p.id === 'p1') && zv.people.every((p) => p.phone === undefined));
    const n1 = await Z('nominate', { comp: 'c5', participant: 'p1' });
    check('zones: a delegate from the list is put forward, awaiting a check', n1.status === 200 && n1.d.noms.length === 1 && n1.d.noms[0].status === 'pending');
    check('zones: the same delegate cannot be put forward twice', (await Z('nominate', { comp: 'c5', participant: 'p1' })).status === 409);
    const n2 = await Z('nominate', { comp: 'c13', name: 'Typed  Name', gender: 'Female', cls: 'KG', reg: 'R-9' });
    check('zones: a name not on the list can be typed in', n2.status === 200 && n2.d.noms.some((n) => n.name === 'Typed Name' && n.reg === 'R-9' && !n.participant));
    check('zones: no more names than the competition allows', (await Z('nominate', { comp: 'c13', name: 'Second Name', gender: 'Male', cls: 'KG' })).status === 409);
    check('zones: class exams and paper presentation are refused', (await Z('nominate', { comp: 'x01', name: 'Some Name', gender: 'Male' })).status === 404 && (await Z('nominate', { comp: 'c15', name: 'Some Name', gender: 'Male' })).status === 404 && (await Z('nominate', { comp: 'c16', name: 'Some Name', gender: 'Male' })).status === 404);
    check("zones: another zone's delegate cannot be picked", (await Z('nominate', { comp: 'c8', participant: 'nobody' })).status === 400);
    const zafter = JSON.parse((await call('GET', '/api/state', null, officer)).body), pub1 = JSON.parse((await call('GET', '/api/state')).body);
    check('zones: names put forward wait for officers and are not public; nothing joins a competition yet', zafter.nominations.length === 2 && pub1.nominations.length === 0 && !zafter.entries.some((e) => e.comp === 'c5' || e.comp === 'c13') && zafter.participants.length === 2);
    check('zones: a name awaiting a check can be withdrawn', (await Z('withdraw', { id: n2.d.noms.find((n) => n.name === 'Typed Name').id })).d.noms.length === 1);
    await call('POST', '/api/op', { code: 'testcode', ops: [{ settings: { zoneClosed: true } }] });
    check('zones: nothing can be put forward once officers close submissions', (await Z('nominate', { comp: 'c14', name: 'Late Name', gender: 'Male' })).status === 409);
    await call('POST', '/api/op', { code: 'testcode', ops: [{ settings: { zoneClosed: false } }, { zoneCode: 'Agege' }] });
    const newCode = JSON.parse((await call('GET', '/api/state', null, officer)).body).zoneCodes.Agege;
    check("zones: a new code replaces the zone's old one at once", newCode !== zcode && (await call('GET', '/api/zone', null, { 'X-Zone-Code': zcode })).status === 403 && (await call('GET', '/api/zone', null, { 'X-Zone-Code': newCode })).status === 200);
    /* accounts: the access code is the main admin; an officer signs in as username:password and changes only their sections */
    const acct = (b) => call('POST', '/api/accounts', Object.assign({ code: 'testcode' }, b)), J = (r) => JSON.parse(r.body);
    const made = await acct({ action: 'save', user: 'Hassan', name: 'Bro. Hassan', password: 'studies1', role: 'officer', areas: ['schedule'] });
    const accts = J(made).accounts || [], hid = accts.length && accts[0].id;
    check('accounts: an admin creates an officer; passwords never leave the server', made.status === 200 && accts.length === 1 && accts[0].user === 'hassan' && !/studies1|"hash"|"salt"/.test(made.body));
    check('accounts: a taken or reserved username, or a short password, is refused', (await acct({ action: 'save', user: 'hassan', name: 'Other', password: 'another1' })).status === 400 && (await acct({ action: 'save', user: 'admin', name: 'Other', password: 'another1' })).status === 400 && (await acct({ action: 'save', user: 'short', name: 'Other', password: '123' })).status === 400);
    const hcode = 'hassan:studies1', hcheck = J(await call('POST', '/api/check', { code: hcode }));
    check('accounts: an officer signs in with username and password', hcheck.ok === true && hcheck.me.role === 'officer' && hcheck.me.areas.join() === 'schedule' && J(await call('POST', '/api/check', { code: 'hassan:wrong' })).ok === false && J(await call('POST', '/api/check', { code: 'testcode' })).me.role === 'admin');
    const hstate = J(await call('GET', '/api/state?v=0', null, { 'X-Camp-Code': encodeURIComponent(hcode) }));
    check('accounts: an officer without Zone submissions sees the full data but not the zone codes or the accounts', hstate.access === 'full' && hstate.me.name === 'Bro. Hassan' && Object.keys(hstate.zoneCodes).length === 0 && hstate.accounts === undefined && J(await call('GET', '/api/state?v=0', null, officer)).accounts.length === 1 && J(await call('GET', '/api/state?v=0')).accounts === undefined);
    const hop = (ops) => call('POST', '/api/op', { code: hcode, by: 'Someone else', note: 'officer change', ops });
    const hok = await hop([{ c: 'logs', id: 's1', v: { status: 'held' } }]), hno = await hop([{ c: 'competitions', id: 'c1', v: null }]);
    check('accounts: an officer changes their own section only', hok.status === 200 && J(hok).activity[0].who === 'Bro. Hassan' && hno.status === 403 && J(hno).denied === true && J(await call('GET', '/api/state?v=0')).competitions.some((c) => c.id === 'c1'));
    check('accounts: settings, zone codes, backups and accounts are for admins', (await hop([{ settings: { campName: 'X' } }])).status === 403 && (await hop([{ zoneCode: 'Agege' }])).status === 403 && (await call('POST', '/api/restore', { code: hcode, data: { sessions: [], participants: [] } })).status === 403 && (await call('POST', '/api/accounts', { code: hcode, action: 'save', user: 'friend', name: 'Friend', password: 'friend12' })).status === 400);
    check('accounts: an officer without the section cannot run the quiz, spelling bee or games', (await call('GET', '/api/quiz/host?level=Junior', null, { 'X-Camp-Code': encodeURIComponent(hcode) })).status === 403 && (await call('GET', '/api/bee/host?level=Junior', null, { 'X-Camp-Code': encodeURIComponent(hcode) })).status === 403 && (await call('POST', '/api/game/host', { code: hcode, action: 'end' })).status === 403);
    await call('POST', '/api/accounts', { code: hcode, action: 'password', password: 'newpass9' });
    check('accounts: an officer changes their own password; the old one stops working', J(await call('POST', '/api/check', { code: hcode })).ok === false && J(await call('POST', '/api/check', { code: 'hassan:newpass9' })).ok === true);
    await acct({ action: 'save', id: hid, user: 'hassan', name: 'Bro. Hassan', role: 'officer', areas: ['schedule', 'quiz'] });
    check('accounts: an admin adds a section without changing the password', (await call('GET', '/api/quiz/host?level=Junior', null, { 'X-Camp-Code': encodeURIComponent('hassan:newpass9') })).status === 200);
    await acct({ action: 'save', id: hid, user: 'hassan', name: 'Bro. Hassan', role: 'officer', areas: ['zones'] });
    const zh = 'hassan:newpass9', zstate = J(await call('GET', '/api/state?v=0', null, { 'X-Camp-Code': encodeURIComponent(zh) }));
    check('accounts: an officer with Zone submissions sees the zone codes but cannot give a new one', Object.keys(zstate.zoneCodes).length === zstate.zones.length && zstate.accounts === undefined && (await call('POST', '/api/op', { code: zh, ops: [{ zoneCode: 'Agege' }] })).status === 403);
    await acct({ action: 'delete', id: hid });
    check('accounts: a removed account cannot sign in', J(await call('POST', '/api/check', { code: 'hassan:newpass9' })).ok === false);
    await acct({ action: 'save', user: 'keeper', name: 'Kept Officer', password: 'keepme12', role: 'admin' });
    /* an officer accepts a name (it joins the team list), then removes it: gone from the zone's list and from the competition */
    const nid = n1.d.noms[0].id, zget = async () => JSON.parse((await call('GET', '/api/zone', null, { 'X-Zone-Code': newCode })).body);
    await call('POST', '/api/op', { code: 'testcode', ops: [{ c: 'entries', id: 'ezrm', v: { comp: 'c5', zone: 'Agege', score: '', squad: ['p1'] } }, { c: 'nominations', id: nid, v: Object.assign({}, n1.d.noms[0], { id: undefined, status: 'accepted' }) }] });
    const zacc = await zget();
    await call('POST', '/api/op', { code: 'testcode', ops: [{ c: 'nominations', id: nid, v: null }, { c: 'entries', id: 'ezrm', v: null }] });
    const zrem = await zget();
    check('zones: an officer can remove an accepted name, which frees the place', zacc.comps.find((c) => c.id === 'c5').entered.length === 1 && zrem.comps.find((c) => c.id === 'c5').entered.length === 0 && !zrem.noms.some((n) => n.id === nid) && (await call('POST', '/api/zone/nominate', { zcode: newCode, comp: 'c5', participant: 'p1' })).status === 200);

    /* keep this last for this server: it locks out 127.0.0.1 */
    let locked = 0;
    for (let i = 0; i < 12 && !locked; i++) if ((await call('POST', '/api/check', { code: 'guess' + i })).status === 429) locked = i + 1;
    check('repeated wrong codes are locked out', locked > 0 && locked <= 11);
    check('lockout also refuses the right code', (await call('POST', '/api/op', { code: 'testcode', ops: [] })).status === 429);
    await a.stop();

    /* ---- restarts with the data file */
    const b = await start(); running.push(b);
    const kept = JSON.parse((await b.call('GET', '/api/state', null, officer)).body);
    check('data file: records survive a restart', kept.participants.some((p) => p.id === 'p2' && p.phone === '08022222222'));
    check('data file: zone codes and names put forward survive a restart', kept.zoneCodes['Abeokuta 1'] === codesA['Abeokuta 1'] && kept.nominations.length === 1);
    check('data file: accounts survive a restart', kept.accounts.some((x) => x.user === 'keeper') && JSON.parse((await b.call('POST', '/api/check', { code: 'keeper:keepme12' })).body).ok === true);
    await b.stop();
    /* data made from an older starting list: the sports set-up is brought up to date without touching used competitions */
    const old = JSON.parse(JSON.stringify(require('../public/seed.js')));
    old.settings.seedVersion = 4; old.competitions = old.competitions.filter((c) => !['c11', 'c12'].includes(c.id));
    old.sessions = old.sessions.filter((s) => !/^(sp|cbs)\d/.test(s.id));
    /* the placeholder Radio ITC items of the older timetable: one was logged by an officer and must stay */
    old.sessions.push({ id: 's022', date: '2026-12-25', start: '20:30', end: '21:20', title: 'Radio ITC / Crew session / CBS', kind: 'Session', facilitator: '', competition: '' },
      { id: 's040', date: '2026-12-26', start: '20:30', end: '21:20', title: 'Radio ITC / Crew session / CBS', kind: 'Session', facilitator: '', competition: '' });
    old.logs = [{ id: 's040', status: 'Held' }];
    /* before starting list 9: one mixed spelling bee (c9) and one class exam per class (x01 to x10, category = the class) */
    old.competitions = old.competitions.filter((c) => !['c13', 'c14', 'c15'].includes(c.id) && !/^x1[1-7]$/.test(c.id));
    old.competitions.find((c) => c.id === 'c10').category = 'Mixed';
    old.competitions.forEach((c) => { if (/^x\d/.test(c.id)) c.category = c.classes[0]; });
    old.competitions.push({ id: 'c9', name: 'Spelling Bee', type: 'Other', category: 'Mixed', entrant: 'participant', rank: 'high', status: 'Upcoming', session: '', notes: '' });
    old.competitions.forEach((c) => { delete c.medals; delete c.unit; delete c.squadMax; delete c.perZone; delete c.gender; delete c.classes; c.notes = ''; });
    old.competitions.push({ id: 'c7', name: 'Table Tennis', type: 'Sport', category: 'Female', entrant: 'zone', rank: 'knockout', status: 'Upcoming', session: '', notes: '' });
    old.competitions.find((c) => c.id === 'c6').notes = 'Kept by an officer';
    old.competitions.find((c) => c.id === 'c1').status = 'Completed';
    old.competitions.forEach((c) => { if (c.category === 'Brothers') c.category = 'Male'; if (c.category === 'Sisters') c.category = 'Female'; });
    fs.writeFileSync(DATA, JSON.stringify(old));
    const u = await start(); running.push(u);
    const up4 = JSON.parse((await u.call('GET', '/api/state')).body), comp = (id) => up4.competitions.find((c) => c.id === id);
    check('older data: volleyball and egg/sack race added', !!comp('c11') && comp('c11').medals === 'champion' && !!comp('c12'));
    check('older data: unused sisters’ table tennis taken out', !comp('c7'));
    check('older data: football gets champion-only medals and a 15-player limit', comp('c5').medals === 'champion' && comp('c5').squadMax === 15 && comp('c5').notes.length > 0);
    check('older data: notes an officer wrote are kept', comp('c6').notes === 'Kept by an officer' && comp('c6').unit === 'games');
    const sp = up4.sessions.filter((s) => /^sp/.test(s.id));
    check('older data: the sports timetable is added, linked to its competitions', sp.length === 28 && sp.every((s) => comp(s.competition)) && up4.settings.seedVersion === 13);
    const cbs = up4.sessions.filter((s) => /^cbs\d/.test(s.id));
    check('older data: the CBS programs are added, and the unlogged Radio ITC placeholder gives way to them', cbs.length === 36 && cbs.every((s) => s.kind === 'CBS') && !up4.sessions.some((s) => s.id === 's022') && up4.sessions.some((s) => s.id === 's040'));
    check('older data: the sports categories Male and Female read Brothers and Sisters', comp('c5').category === 'Brothers' && comp('c6').category === 'Brothers' && comp('c8').category === 'Sisters' && !up4.competitions.some((c) => /^(Male|Female)$/.test(c.category)));
    check('older data: Qur’an and Quiz get the Junior and Senior classes, even when already marked completed', comp('c2').classes.includes('KG') && comp('c3').classes.includes('Upper 1 (JSS 3 & SS 1)') && comp('c1').classes.join() === 'Upper 1 (JSS 3 & SS 1),Upper 2 (SS 2 & SS 3)' && comp('c4').notes === 'Senior: SS 1 to SS 3.' && comp('c1').status === 'Completed');
    check("older data: brothers' and sisters' sports get their gender rule", comp("c5").gender === "Male" && comp("c8").gender === "Female" && !comp("c1").gender);
    check('older data: the unused mixed spelling bee gives way to junior and senior, one representative per zone', !comp('c9') && comp('c13').category === 'Junior' && comp('c14').category === 'Senior' && comp('c13').perZone === 1 && comp('c14').classes.includes('Upper 2 (SS 2 & SS 3)'));
    check("older data: class exams KG to Upper 2 split into brothers' and sisters', Dawah and Abaahu/Ummuat stay combined", comp('x01').category === 'KG, Brothers' && comp('x01').gender === 'Male' && comp('x11').gender === 'Female' && comp('x17').classes[0] === 'Upper 2 (SS 2 & SS 3)' && !comp('x08').gender && comp('x08').classes[0] === 'Dawah 1' && up4.competitions.filter((c) => c.type === 'Class exam').length === 17);
    check('older data: one Qur’an representative per zone, Quiz teams of two, even when already marked completed', comp('c1').perZone === 1 && comp('c2').perZone === 1 && comp('c3').squadMax === 2 && comp('c4').squadMax === 2);
    check('older data: paper presentation becomes English and Arabic', comp('c10').category === 'English' && comp('c15').category === 'Arabic');
    check('older data: the business idea pitch is added after the Arabic paper presentation', !!comp('c16') && comp('c16').category === 'Business idea pitch' && up4.competitions.map((c) => c.id).indexOf('c16') === up4.competitions.map((c) => c.id).indexOf('c15') + 1);
    check('older data: zone codes are never sent to the public page', Object.keys(up4.zoneCodes || {}).length === 0);
    /* an item an officer deletes after the upgrade does not come back on the next start */
    await u.call('POST', '/api/op', { code: 'testcode', by: 'Test', note: 'delete', ops: [{ c: 'sessions', id: 'sp01', v: null }, { c: 'sessions', id: 'cbs01', v: null }] });
    await u.stop();
    const u2 = await start(); running.push(u2);
    check('a deleted timetable item stays deleted after a restart', !JSON.parse((await u2.call('GET', '/api/state')).body).sessions.some((s) => s.id === 'sp01' || s.id === 'cbs01'));
    await u2.stop();
    fs.writeFileSync(DATA, '{ this is not json');
    const c = await start(); running.push(c);
    check('damaged data file: server refuses to start', c.exitCode === 1 && /Could not read the camp data/.test(c.output));
    check('damaged data file: left untouched', fs.readFileSync(DATA, 'utf8') === '{ this is not json');

    /* ---- Upstash */
    const up = await fakeUpstash();
    const env = { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'good-token', DATA_FILE: path.join(dir, 'must-not-exist.json') };
    const d = await start(env); running.push(d);
    const health = JSON.parse((await d.call('GET', '/healthz')).body);
    check('Upstash: starts from the timetable and reports its storage', health.storage === 'upstash' && JSON.parse(up.kv.get('sudai-camp:data')).sessions.length > 100);
    check('Upstash: saving works', (await d.call('POST', '/api/op', delegate('u1', 'Cloud Delegate', '08033333333'))).status === 200);
    check('Upstash: the change is in the database', JSON.parse(up.kv.get('sudai-camp:data')).participants.some((p) => p.id === 'u1'));
    check('Upstash: daily backup kept in the database', [...up.kv.keys()].some((k) => /^sudai-camp:data:backup:\d{4}-\d\d-\d\d$/.test(k)));
    check('Upstash: no data file written', !fs.existsSync(env.DATA_FILE));
    await d.stop();
    const e = await start(env); running.push(e);
    const back = JSON.parse((await e.call('GET', '/api/state', null, officer)).body);
    check('Upstash: records survive a restart', back.participants.some((p) => p.id === 'u1' && p.phone === '08033333333'));
    await e.stop();
    const before = up.kv.get('sudai-camp:data');
    const f = await start({ ...env, UPSTASH_REDIS_REST_TOKEN: 'wrong-token' }); running.push(f);
    check('Upstash: a wrong token stops the server', f.exitCode === 1 && /Unauthorized/.test(f.output));
    check('Upstash: the database is left untouched', up.kv.get('sudai-camp:data') === before);
    up.srv.close();
  } catch (err) { console.error(err); process.exitCode = 1; }
  await Promise.all(running.map((s) => s.stop()));
  fs.rmSync(dir, { recursive: true, force: true });
})();
