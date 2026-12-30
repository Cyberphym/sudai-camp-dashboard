/* Spelling bee test: plays a whole Junior bee against a throwaway server (preliminary turns, a tie-break for the
   last place in the final, envelopes, quick fire, the buzzers, publishing) and checks that the words stay on the
   server until they have been marked. Run with `npm test`. Takes about 15 seconds: the buzzers come on a second
   after the word master's tap. */
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'camp-bee-')), DATA = path.join(dir, 'db.json');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) process.exitCode = 1; };
const port = 19900 + Math.floor(Math.random() * 800);
const call = (method, p, body, extra) => new Promise((resolve, reject) => {
  const data = body ? JSON.stringify(body) : null;
  const req = http.request({ host: '127.0.0.1', port, path: p, method, headers: Object.assign(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}, extra || {}) }, (res) => { let out = ''; res.on('data', (c) => (out += c)); res.on('end', () => { let d = {}; try { d = JSON.parse(out); } catch (e) {} resolve({ status: res.statusCode, d, raw: out }); }); });
  req.on('error', reject); if (data) req.write(data); req.end();
});
let proc = null;
async function start() {
  proc = spawn(process.execPath, [path.join(root, 'server.js')], { env: { ...process.env, PORT: port, CAMP_CODE: 'testcode', DATA_FILE: DATA, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await call('GET', '/healthz'); return; } catch (e) { await wait(100); } }
}
const stop = () => new Promise((r) => { if (!proc || proc.exitCode !== null) return r(); proc.on('exit', r); proc.kill('SIGTERM'); });
const officer = { 'X-Camp-Code': 'testcode' };
const bee = require(path.join(root, 'spellbee.js'));
const bank = bee.readSheet(fs.readFileSync(path.join(root, 'spellbank.csv'), 'utf8')).words;
const host = async (action, extra) => (await call('POST', '/api/bee/host', Object.assign({ code: 'testcode', by: 'Word master', level: 'Junior', action }, extra))).d;
const view = async () => (await call('GET', '/api/bee/host?level=Junior', null, officer)).d;
const screen = async () => (await call('GET', '/api/bee/screen'));

(async () => {
  try {
    await start();
    const full = await call('GET', '/api/state', null, officer), pub = await call('GET', '/api/state');
    check('words are not part of the data sent to officers or the public', full.d.access === 'full' && !('bee' in full.d) && !('bee' in pub.d) && full.raw.indexOf('"Round 3"') < 0);
    check('the word file has the committee’s words for each level and nothing short', bank.length === 913 && [['Junior', 343, 155, 58, 85], ['Senior', 570, 135, 300, 90]].every((x) => { const s = bee.summary(bank, x[0]); return s.total === x[1] && s.prelim === x[2] && s.r1 === 30 && s.r2 === x[3] && s.r3 === 15 && s.spare === x[4] && !s.short.length; }));
    check('the console needs the access code', (await call('GET', '/api/bee/host?level=Junior')).status === 403 && (await call('POST', '/api/bee/host', { code: 'nope', action: 'reset' })).status === 403);
    check('a sheet with mistakes is reported row by row and not imported', (await call('POST', '/api/bee/bank', { code: 'testcode', action: 'import', csv: 'Level,Stage,Group,Word\nJunior,Round 1,,apple\nJunior,Preliminary,,b4d\nMiddle,Spare,,pear\n' })).d.problems.length === 3);

    /* seven zones each enter one representative in the Junior Spelling Bee */
    const zs = full.d.zones.slice(0, 7).map((z) => (typeof z === 'string' ? z : z.name)), ops = [];
    zs.forEach((z, i) => { ops.push({ c: 'participants', id: 'tp' + i, v: { no: 'C90' + i, name: 'Speller ' + (i + 1), gender: i % 2 ? 'Female' : 'Male', zone: z, cls: 'Middle Class (JSS 1 & 2)' } }); ops.push({ c: 'entries', id: 'te' + i, v: { comp: 'c13', participant: 'tp' + i, score: '' } }); });
    await call('POST', '/api/op', { code: 'testcode', by: 'Test', note: 'Test entries', ops });
    let hv = await view();
    check('the console lists the contestants entered in the competition', hv.people.length === 7 && hv.people[0].name === 'Speller 1' && hv.people[0].zone === zs[0] && hv.stage === 'prelim' && hv.bank.total === 343);

    check('a preliminary word has 15 seconds for Junior and 10 for Senior', hv.rules.preSecs === 15 && (await call('GET', '/api/bee/host?level=Senior', null, officer)).d.rules.preSecs === 10);
    /* preliminary: three numbers each. Right answers: 3, 3, 2, 2, 1, 1, 0, so the 5th and 6th are level */
    const target = [3, 3, 2, 2, 1, 1, 0]; let num = 1, hidden = true;
    for (let i = 0; i < 7; i++) {
      hv = await host('pre-call', { c: 'te' + i });
      if (i === 1) check('a used number cannot be picked again', /still on the board/.test((await host('pre-pick', { num: 1 })).error || ''));
      for (let w = 0; w < 3; w++) {
        hv = await host('pre-pick', { num });
        const text = hv.live.word.text, sc = await screen();
        if (!bank.some((x) => x.word === text && x.stage === 'Preliminary') || sc.raw.indexOf('"' + text + '"') > -1 || sc.d.live.num !== num) hidden = false;
        if (w === 0 && i === 0) {
          const wd = hv.live.word, low = text.toLowerCase();
          check('the word master sees the word’s origin, part of speech, meaning and use', !!(wd.origin && wd.pos && wd.note && wd.use && wd.say) && hv.live.info.shown.length === 0 && !sc.d.live.info);
          hv = await host('info', { f: 'origin' }); let s2 = await screen();
          check('a detail reaches the audience screen only after the word master shows it', hv.live.info.shown.join() === 'origin' && s2.d.live.info.origin === wd.origin && !s2.d.live.info.note && !s2.d.live.info.use && !s2.d.live.word);
          hv = await host('info', { f: 'use' }); hv = await host('info', { f: 'note' }); s2 = await screen();
          check('the word is blanked out of the meaning and the sentence on the screen', !!s2.d.live.info.use && s2.raw.toLowerCase().indexOf(low) < 0 && s2.d.live.info.use.indexOf('_____') > -1);
          hv = await host('info', { f: 'origin' }); s2 = await screen();
          check('a detail can be hidden again, and an unknown one is refused', !s2.d.live.info.origin && !!s2.d.live.info.use && /nothing to show/.test((await host('info', { f: 'text' })).error || ''));
        }
        if (w === 1 && i === 0) { check('a new word starts with nothing on the screen', hv.live.info.shown.length === 0 && !sc.d.live.info);
          const before = hv.live; hv = await host('pre-clock'); check('the word’s clock starts when the word master starts it', !before.ticking && before.left === 15000 && hv.live.ticking && hv.live.left <= 15000 && hv.live.left > 14000 && (await screen()).d.live.ticking); }
        if (w === 2 && i === 0) {
          const wk = (await screen()).d.live.wk;
          await host('letters', { text: 'adv-en t', wk }); await host('letters', { text: 'ZZZ', wk: wk - 1 });
          const sc2 = (await screen()).d.live;
          check('the typist’s letters show on the audience screen, and letters for an earlier word are dropped', sc2.letters === 'ADVENT' && sc2.spell === true && (await call('POST', '/api/bee/host', { code: 'nope', level: 'Junior', action: 'letters', text: 'A', wk })).status === 403);
        }
        hv = await host('pre-mark', { ok: w < target[i] }); num += 1;
        if (w === 2 && i === 0) check('the letters go with the marked word', hv.last.word.spelt === 'ADVENT' && !(await screen()).d.live);
        if (w === 0 && i === 0) check('once marked, the word is shown to the audience', (await screen()).d.live.last.text === text);
      }
    }
    check('the word behind a number goes to the console only', hidden);
    hv = await view();
    check('the preliminary table ranks by words spelt correctly', hv.prelim.rows.map((r) => r.score).join('') === '3322110' && hv.prelim.rows[0].words.length === 3);
    check('a tie on the last place in the final is found', hv.tie && hv.tie.stage === 'prelim' && hv.tie.ids.sort().join() === 'te4,te5' && /tie-break/.test((await host('final-setup')).error || ''));
    hv = await host('sd-start');
    {
      const sheet = (await call('POST', '/api/bee/bank', { code: 'testcode', action: 'export' })).d.csv, jr = sheet.split('\n').filter((l, i) => i === 0 || /^Junior,/.test(l));
      const less = await call('POST', '/api/bee/bank', { code: 'testcode', action: 'import', csv: jr.slice(0, -1).join('\n') + '\n' });
      const more = await call('POST', '/api/bee/bank', { code: 'testcode', action: 'import', csv: jr.join('\n') + '\nJunior,Spare,,zigzagging\nJunior,Preliminary,,zoologist\n' });
      const now = (await view());
      check('while a bee is running words can be added, and none taken away', less.status === 409 && /only be added/.test(less.d.error) && more.d.imported === true && now.bank.total === 345 && now.bank.prelim === 156 && now.bank.spare === 86 && now.live && now.prelim.rows.length === 7);
    }
    const first = hv.live.who.id;
    hv = await host('sd-mark', { ok: false }); hv = await host('sd-mark', { ok: true });
    const through = first === 'te4' ? 'te5' : 'te4';
    check('the tie-break settles it', !hv.tie && !hv.live && hv.prelim.rows[4].id === through);

    /* the final: envelopes */
    hv = await host('final-setup');
    check('the final takes the top five', hv.stage === 'r1' && hv.finalists.length === 5 && hv.r1.todo.length === 5);
    const order = ['te0', 'te1', 'te2', 'te3', through], r1 = [5, 4, 3, 2, 1];
    for (let i = 0; i < 5; i++) {
      hv = await host('r1-call', { c: order[i] });
      if (i === 1) check('an envelope already taken cannot be picked again', /still there/.test((await host('r1-env', { env: '1' })).error || ''));
      hv = await host('r1-env', { env: String(i + 1) });
      for (let w = 0; w < 5; w++) hv = await host('r1-mark', { ok: w < r1[i] });
    }
    check('round 1 scores an envelope of five words', hv.r1.rows.map((r) => r.score).join('') === '54321' && !hv.live);
    
    hv = await host('round-close');
    check('closing round 1 sends three on and two out', hv.stage === 'r2' && hv.r2.todo.length === 3 && hv.r1.out.join() === 'te3,' + through);

    /* quick fire */
    check('a round cannot be closed before enough have had a turn', /At least two/.test((await host('round-close')).error || ''));
    /* only two of the three take the quick fire: the round can still be closed, and the third goes out */
    const r2 = [3, 2];
    {
      hv = await host('r2-call', { c: order[0] }); const first = hv.live.word.text;
      await host('cancel'); hv = await host('r2-call', { c: order[0] });
      check('a cancelled quick-fire turn gives its words back', hv.live.word.text === first);
      hv = await host('cancel');
    }
    for (let i = 0; i < 2; i++) {
      hv = await host('r2-call', { c: order[i] });
      if (i === 0) check('quick-fire words cannot be marked before the clock starts', /clock/.test((await host('r2-mark', { ok: true })).error || ''));
      hv = await host('r2-start');
      for (let w = 0; w < 4; w++) hv = await host('r2-mark', { ok: w < r2[i] });
      hv = await host('r2-end');
      if (i === 0) { check('the word being spelt at the end can be counted once', hv.live.phase === 'over' && hv.live.pending); hv = await host('r2-mark', { ok: true }); check('…and only once', hv.live.score === 4 && !hv.live.pending && /Time is up/.test((await host('r2-mark', { ok: true })).error || '')); }
      hv = await host('r2-save');
    }
    hv = await host('round-close');
    check('closing round 2 early leaves two for the buzzers and sends out the one without a turn', hv.stage === 'r3' && hv.finalists.map((p) => p.id).join() === 'te0,te1' && hv.r2.out.join() === 'te2' && hv.r3.of === 10);

    /* buzzers */
    const s1 = (await call('POST', '/api/bee/station/hello', {})).d, s2 = (await call('POST', '/api/bee/station/hello', {})).d;
    check('a new buzzer shows a code and waits to be accepted', s1.station.code.length === 4 && !s1.station.ok && !s1.live);
    hv = await view();
    const idOf = (code) => hv.stations.find((s) => s.code === code).id;
    await host('station-accept', { id: idOf(s1.station.code) }); await host('station-accept', { id: idOf(s2.station.code) });
    await host('station-who', { id: idOf(s1.station.code), who: 'te0' }); hv = await host('station-who', { id: idOf(s2.station.code), who: 'te1' });
    const buzz = async (t) => (await call('POST', '/api/bee/station/buzz', { t })).d;
    hv = await host('r3-go');
    const w1 = hv.live.word.text;
    check('round 3 starts with a theme and the word only on the console', hv.live.phase === 'ready' && hv.live.theme && (await screen()).raw.indexOf('"' + w1 + '"') < 0 && (await buzz(s1.station.t)).live.phase === 'ready');
    hv = await host('r3-arm');
    check('a buzz before the buzzers come on does nothing', (await buzz(s1.station.t)).live.phase === 'armed' && hv.live.armIn > 0);
    await wait(1100);
    const b2 = await buzz(s2.station.t), b1 = await buzz(s1.station.t);
    check('the first buzz wins and the second changes nothing', b2.live.phase === 'buzzed' && b2.live.first.id === 'te1' && b1.live.first.id === 'te1' && !b1.live.word);
    hv = await host('r3-mark', { ok: false });
    check('a wrong spelling passes the word to the other finalist', hv.live.phase === 'pass' && hv.live.attempt.id === 'te0');
    hv = await host('r3-mark', { ok: true });
    check('a right spelling scores a point and shows the word to everyone', hv.live.phase === 'shown' && hv.live.scores[0].score === 1 && (await screen()).d.live.word.text === w1);
    hv = await host('r3-next');
    /* the next eight words: te1 wins four, te0 three, nobody the last, so they are level at 4 with one to go; then the 10th to te1, 5 to 4 */
    const wins = ['te1', 'te1', 'te1', 'te1', 'te0', 'te0', 'te0', null, 'te1'];
    for (const c of wins) {
      await host('r3-arm');
      if (c) { await host('r3-buzz', { c }); await host('r3-mark', { ok: true }); } else await host('r3-none');
      hv = await host('r3-next');
    }
    check('after ten words the higher score wins', hv.stage === 'done' && !hv.live && hv.result.map((r) => r.id).join() === 'te1,te0,te2,te3,' + through);
    hv = await host('publish');
    const after = (await call('GET', '/api/state')).d, comp = after.competitions.find((c) => c.id === 'c13'), pos = (id) => after.entries.find((e) => e.id === id).score;
    check('publishing puts the finishing positions into the competition', hv.stage === 'published' && comp.status === 'Completed' && comp.rank === 'manual' && pos('te1') === 1 && pos('te0') === 2 && pos('te2') === 3 && pos('te3') === 4 && pos(through === 'te4' ? 'te5' : 'te4') === '');

    await stop(); await start();
    hv = await view();
    check('after a restart the result, the words and the accepted buzzers are still there', hv.stage === 'published' && hv.bank.total === 345 && hv.stations.filter((s) => s.ok).length === 2 && (await call('GET', '/api/bee/station?t=' + s1.station.t)).d.station.who.id === 'te0');
    hv = await host('reset');
    check('reset clears the turns and keeps the words', hv.stage === 'prelim' && !hv.prelim.rows.length && hv.bank.total === 345);
  } catch (e) { console.error(e); process.exitCode = 1; }
  await stop(); fs.rmSync(dir, { recursive: true, force: true });
})();
