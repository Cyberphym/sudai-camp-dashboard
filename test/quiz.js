/* Quiz competition test: plays a whole Junior quiz against a throwaway server (preliminary runs, sudden death for
   the last place in the final, the final in snake order, sudden death for gold, publishing) and checks that the
   questions and answers stay on the server. Run with `npm test`. Takes about 25 seconds: every run starts with a
   3-second "get ready". */
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'camp-quiz-')), DATA = path.join(dir, 'db.json');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) process.exitCode = 1; };
const port = 19100 + Math.floor(Math.random() * 800);
const call = (method, p, body, extra) => new Promise((resolve, reject) => {
  const data = body ? JSON.stringify(body) : null;
  const req = http.request({ host: '127.0.0.1', port, path: p, method, headers: Object.assign(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}, extra || {}) }, (res) => { let out = ''; res.on('data', (c) => (out += c)); res.on('end', () => { let d = {}; try { d = JSON.parse(out); } catch (e) {} resolve({ status: res.statusCode, d, raw: out }); }); });
  req.on('error', reject); if (data) req.write(data); req.end();
});
let proc = null;
async function start(env) {
  proc = spawn(process.execPath, [path.join(root, 'server.js')], { env: { ...process.env, PORT: port, CAMP_CODE: 'testcode', DATA_FILE: DATA, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', QUIZ_CODE: '', ...env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await call('GET', '/healthz'); return; } catch (e) { await wait(100); } }
}
const stop = () => new Promise((r) => { if (!proc || proc.exitCode !== null) return r(); proc.on('exit', r); proc.kill('SIGTERM'); });
const officer = { 'X-Camp-Code': 'testcode' };
const bank = require(path.join(root, 'quizcomp.js')).readSheet(fs.readFileSync(path.join(root, 'quizbank.csv'), 'utf8')).questions;
const rightOf = (text) => bank.find((q) => q.level === 'Junior' && q.q === text).right;
const host = async (action, extra) => (await call('POST', '/api/quiz/host', Object.assign({ code: 'testcode', by: 'Quiz master', level: 'Junior', action }, extra))).d;
const view = async () => (await call('GET', '/api/quiz/host?level=Junior', null, officer)).d;
const station = async (t) => (await call('GET', '/api/quiz/station?t=' + t)).d;
const answer = async (t, body) => (await call('POST', '/api/quiz/station/answer', Object.assign({ t }, body)));

(async () => {
  try {
    await start();
    const full = (await call('GET', '/api/state', null, officer)), pub = await call('GET', '/api/state');
    check('questions are not part of the data sent to officers or the public', full.d.access === 'full' && !('quiz' in full.d) && !('quiz' in pub.d) && full.raw.indexOf(bank[0].q) < 0);
    check('the question file has the committee’s questions for each level and nothing missing', bank.length === 496 && [['Junior', 249, 150, 39], ['Senior', 247, 143, 44]].every((x) => { const s = require(path.join(root, 'quizcomp.js')).summary(bank, x[0]); return s.total === x[1] && s.prelim === x[2] && s.final === 60 && s.spare === x[3] && !s.short.length && s.cats.filter((c) => c.final).every((c) => c.final === 15); }));
    check('the console needs the access code', (await call('GET', '/api/quiz/host?level=Junior')).status === 403 && (await call('POST', '/api/quiz/host', { code: 'nope', action: 'reset' })).status === 403);
    let hv = await view();
    check('the console starts with the bank loaded and nothing played', hv.bank.total === 249 && hv.stage === 'prelim' && hv.zones.length === 49 && !hv.live);
    const zs = hv.zones.slice(0, 6).map((z) => z.name);
    check('a run cannot start without an accepted station', /station/.test((await host('run-start', { zone: zs[0] })).error || ''));

    /* six devices ask to be stations */
    const st = []; for (let i = 0; i < 6; i++) st.push((await call('POST', '/api/quiz/station/hello', {})).d.station);
    check('a new station gets a code and waits', st.every((s) => /^[A-Z2-9]{4}$/.test(s.code) && !s.ok && s.t.length === 32));
    hv = await view();
    const idOf = (code) => hv.stations.find((s) => s.code === code).id;
    for (let i = 0; i < 5; i++) await host('station-accept', { id: idOf(st[i].code) });
    const shared = st[5].t;
    hv = await host('run-start', { zone: zs[0] });
    check('a run starts with a countdown and no question showing', hv.live && hv.live.kind === 'run' && hv.live.phase === 'countdown' && !hv.live.q);
    check('a station that was not accepted sees nothing and cannot answer', !(await station(shared)).live && (await answer(shared, { n: 1, c: 0 })).status === 409);
    await host('station-accept', { id: idOf(st[5].code) });
    check('answers are refused during the countdown', (await answer(shared, { n: 1, c: 0 })).status === 409);

    /* preliminary runs: right answers 3, 2, 2, 2, 1, 1, then one wrong and one skip each */
    const want = [3, 2, 2, 2, 1, 1]; let leaked = false, seenCats = {};
    for (let i = 0; i < 6; i++) {
      if (i) { const r = await host('run-start', { zone: zs[i] }); if (r.error) throw new Error(r.error); }
      await wait(3150);
      let v = await station(shared);
      if (i === 0) {
        const scr = await call('GET', '/api/quiz/screen');
        check('the audience screen shows the question without the answer', scr.d.live.q.text === v.live.q.text && scr.raw.indexOf('"right"') < 0 && JSON.stringify(v).indexOf('"right"') < 0);
        hv = await host('pause'); const left = hv.live.left; await wait(400);
        check('pausing stops the clock and blocks answers', hv.live.paused && (await view()).live.left === left && (await answer(shared, { n: 1, c: 0 })).status === 409);
        await host('resume');
      }
      for (let k = 0; k < want[i] + 2; k++) {
        seenCats[v.live.q.cat] = 1;
        const right = rightOf(v.live.q.text), r = await answer(shared, k === want[i] + 1 ? { n: v.live.n, skip: true } : { n: v.live.n, c: k < want[i] ? right : (right + 1) % 4 });
        if (r.raw.indexOf('"right"') > -1) leaked = true;
        if (k === 0 && i === 0) { const again = await answer(shared, { n: 1, c: right }); check('a second tap on the same question is ignored', again.d.live.score === 1 && again.d.live.n === 2); }
        v = r.d;
      }
      await host('run-end');
    }
    check('the right answer is never sent to a station in the preliminary round', !leaked);
    check('a run draws on more than one subject', Object.keys(seenCats).length >= 3);
    hv = await view();
    check('preliminary table: one point per right answer, wrong answers and skips counted', hv.prelim.rows.map((r) => r.score).join() === '3,2,2,2,1,1' && hv.prelim.rows.every((r) => r.wrong === 1 && r.skipped === 1) && hv.prelim.rows.map((r) => r.pos).join() === '1,2,2,2,5,5');
    check('a zone cannot take a second run', /already/.test((await host('run-start', { zone: zs[0] })).error || ''));
    check('zones level on the last place are named, and the final waits for sudden death', hv.tie && hv.tie.stage === 'prelim' && hv.tie.zones.join() === [zs[4], zs[5]].join() && /sudden death/.test((await host('final-setup')).error || ''));
    const detail = (await host('detail', { zone: zs[0] })).detail;
    check('every answer of a run is kept with its time', detail.answers.length === 5 && detail.answers[0].ok && detail.answers[4].skipped && detail.answers.every((a) => a.ms >= 0 && a.right));

    /* a restart keeps runs and accepted stations */
    await stop(); await start();
    hv = await view();
    check('runs and accepted stations survive a restart', hv.prelim.rows.length === 6 && hv.stations.filter((s) => s.ok).length === 6 && (await station(shared)).station.ok);
    const saved = JSON.parse(fs.readFileSync(DATA, 'utf8'));
    check('the bank and the runs are in the saved data', saved.quiz.bank.length === 496 && Object.keys(saved.quiz.state.Junior.runs).length === 6);

    /* sudden death for the last place in the final */
    /* without stations for the tied zones the quiz master enters their answers */
    hv = await host('sd-start');
    check('sudden death starts without a station for each tied zone', hv.live && hv.live.kind === 'sd' && hv.live.byHand.join() === [zs[4], zs[5]].join());
    check('an answer cannot be entered before the clock starts', /clock/.test((await host('sd-answer', { zone: zs[4], c: 0 })).error || ''));
    hv = await host('sd-open'); hv = await host('sd-answer', { zone: zs[4], c: hv.live.right });
    check('the quiz master enters the answer of a zone without a station', hv.live.phase === 'open' && hv.live.byHand.join() === zs[5] && /already/.test((await host('sd-answer', { zone: zs[4], c: 1 })).error || ''));
    hv = await host('sd-answer', { zone: zs[5], c: hv.live.right });
    check('…and the answer shows once every tied zone has one, the faster right answer first', hv.live.phase === 'shown' && hv.live.results[zs[4]].ok && hv.live.results[zs[5]].ok && hv.live.results[zs[4]].place === 1 && hv.live.results[zs[5]].place === 2);
    hv = await host('sd-replace'); hv = await host('sd-open');
    const wrong = (hv.live.right + 1) % 4;
    await host('sd-answer', { zone: zs[4], c: wrong }); hv = await host('sd-answer', { zone: zs[5], c: wrong }); hv = await host('sd-next');
    check('both wrong leaves them level, so sudden death goes on', hv.tie && hv.tie.zones.length === 2);
    const tok = {}; const give = async (zone, i) => { await host('station-zone', { id: idOf(st[i].code), zone }); tok[zone] = st[i].t; };
    await give(zs[4], 4); await give(zs[5], 5);
    hv = await host('sd-start'); await host('sd-open');
    let v = await station(tok[zs[4]]), right = rightOf(v.live.q.text);
    await answer(tok[zs[4]], { c: (right + 1) % 4 }); const r5 = await answer(tok[zs[5]], { c: right });
    check('sudden death shows the answer once every tied zone has answered', r5.d.live.phase === 'shown' && r5.d.live.right === right && r5.d.live.results[zs[5]].ok && !r5.d.live.results[zs[4]].ok);
    hv = await host('sd-next');
    check('sudden death settles the last place', !hv.tie && hv.prelim.rows[4].zone === zs[5] && hv.prelim.rows[5].zone === zs[4] && hv.prelim.rows[5].pos === 6);

    /* the final */
    hv = await host('final-setup');
    const fz = hv.final.rows.slice().sort((a, b) => a.seed - b.seed).map((r) => r.zone);
    check('the final takes the top five, four categories of fifteen numbers, and the first zone picks first', fz.length === 5 && fz[0] === zs[0] && fz[4] === zs[5] && hv.final.total === 60 && hv.final.cats.length === 4 && hv.live.kind === 'turn' && hv.live.zone === fz[0] && hv.live.board.n === 15);
    check('preliminary runs are closed once the final is set up', /closed/.test((await host('run-start', { zone: zs[4] })).error || ''));
    for (let i = 0; i < 5; i++) await give(fz[i], i);
    const order = []; let pickOther = null, lateAnswer = null, replaced = null;
    while (hv.live) {
      const L = hv.live, t = tok[L.zone], seed = fz.indexOf(L.zone) + 1; order.push(seed);
      const free = []; for (let n = 1; n <= L.board.n; n++) if (L.board.gone.indexOf(n) < 0) free.push(n);
      if (order.length === 1) pickOther = await call('POST', '/api/quiz/station/pick', { t: tok[fz[1]], num: free[0] });
      v = (await call('POST', '/api/quiz/station/pick', { t, num: free[0] })).d;
      if (order.length === 1) { lateAnswer = await answer(t, { c: 0 }); const before = (await view()).live.q.text; replaced = (await host('turn-replace')).live.q.text !== before; v = await station(t);
        check('a final question is hidden from the stations and the screen until the clock starts', v.live.phase === 'ready' && !v.live.q && !(await call('GET', '/api/quiz/screen')).d.live.q && !!(await view()).live.q && (await view()).live.total === 20000); }
      await host('turn-open'); v = await station(t);
      right = rightOf(v.live.q.text);
      const ci = hv.final.cats.indexOf(L.cat), good = seed <= 2 || (seed === 3 && ci < 2) || (seed === 4 && ci < 1);   /* 12, 12, 6, 3 and 0 right answers */
      const a = await answer(t, { c: good ? right : (right + 1) % 4 });
      if (order.length === 1) check('the answer is shown only after the zone has answered', v.live.right === undefined && a.d.live.phase === 'shown' && a.d.live.right === right && a.d.live.ok);
      hv = await host('turn-next'); if (hv.error) throw new Error(hv.error);
    }
    check('only the zone whose turn it is can pick, and not before the clock starts can it answer', pickOther.status === 409 && lateAnswer.status === 409);
    check('a faulty question can be replaced with a spare', replaced === true);
    check('snake order: 1 to 5, then 5 to 1, three turns a zone in each category', order.length === 60 && order.slice(0, 15).join('') === '123455432112345' && order.slice(15, 20).join('') === '54321');
    check('final scores: one point per right answer', hv.final.done && hv.final.rows.map((r) => r.score).join() === '12,12,6,3,0');
    check('a tie for gold blocks publishing until sudden death', hv.tie && hv.tie.stage === 'final' && hv.tie.zones.length === 2 && /sudden death/.test((await host('publish')).error || ''));
    await host('sd-start'); await host('sd-open');
    v = await station(tok[fz[1]]); right = rightOf(v.live.q.text);
    await answer(tok[fz[1]], { c: right }); await new Promise((r) => setTimeout(r, 30)); await answer(tok[fz[0]], { c: right });
    hv = await host('sd-next');
    check('both right: the faster answer takes gold', !hv.tie && hv.final.rows[0].zone === fz[1] && hv.final.rows[1].zone === fz[0]);
    hv = await host('publish');
    const after = (await call('GET', '/api/state')).d, ent = after.entries.filter((e) => e.comp === 'c3'), of = (z) => ent.find((e) => e.zone === z);
    check('publishing puts the scores and tie-break places into the Junior quiz competition', hv.published && ent.length === 5 && of(fz[1]).score === 12 && of(fz[1]).tb === 1 && of(fz[0]).tb === 2 && after.competitions.find((c) => c.id === 'c3').status === 'Completed');

    /* restoring a backup (which never holds the quiz) keeps the questions and scores */
    const backup = (await call('GET', '/api/state', null, officer)).d;
    check('restoring a backup keeps the quiz', (await call('POST', '/api/restore', { code: 'testcode', data: backup })).status === 200 && (await view()).published === true);

    /* the question bank */
    const B = async (body) => call('POST', '/api/quiz/bank', Object.assign({ code: 'testcode', by: 'Test' }, body));
    const head = 'Level,Round,Category,Question,Option A,Option B,Option C,Option D,Correct\n';
    const bad = await B({ action: 'preview', csv: head + 'Senior,Final,Fiqh,"How many daily prayers, in all?",Three,Four,Five,Six,C\nSenior,Final,Fiqh,"How many daily prayers, in all?",Three,Four,Five,Six,C\nSenior,Final,Fiqh,Another question?,One,,Three,Four,A\nSenior,Heat,Fiqh,Third question?,One,Two,Three,Four,A\nSenior,Spare,Fiqh,Fourth question?,One,Two,Three,Four,E\n' });
    check('checking a sheet lists duplicates, missing options, unknown rounds and bad answers', bad.d.count === 1 && bad.d.problems.length === 4 && /twice/.test(bad.d.problems[0]) && /four options/.test(bad.d.problems[1]) && /Round/.test(bad.d.problems[2]) && /letter/.test(bad.d.problems[3]) && bad.d.levels[0].short.length > 0);
    check('a sheet with problems is not imported', (await B({ action: 'import', csv: head + 'Senior,Heat,Fiqh,Third question?,One,Two,Three,Four,A\n' })).status === 400);
    const sheet = head + Array.from({ length: 8 }, (_, i) => 'Senior\tPreliminary\tSeerah\tCommittee question ' + i + '?\tOne\tTwo\tThree\tFour\tB').join('\n').replace(/\t/g, ',');
    const done = await B({ action: 'import', csv: sheet });
    const sv = (await call('GET', '/api/quiz/host?level=Senior', null, officer)).d;
    check('importing replaces only the levels in the sheet', done.d.imported && sv.bank.total === 8 && (await view()).bank.total === 249);
    check('rows pasted from a spreadsheet (tabs) are read too', (await B({ action: 'preview', csv: head.replace(/,/g, '\t') + 'Junior\tFinal\tHadith\tPasted, with a comma?\tOne\tTwo\tThree\tFour\td\n' })).d.count === 1);
    const exp = await B({ action: 'export' });
    check('the questions download as a sheet that reads back the same', require(path.join(root, 'quizcomp.js')).readSheet(exp.d.csv).questions.length === 257);
    hv = await host('reset');
    check('resetting clears the runs and the final but keeps the questions', hv.stage === 'prelim' && !hv.prelim.rows.length && !hv.final && hv.bank.total === 249);

    /* with a committee code set, the questions need it */
    await stop(); await start({ QUIZ_CODE: 'committee1' });
    check('with a committee code set, the officers’ code alone cannot download or replace the questions', (await B({ action: 'export' })).status === 403 && (await B({ action: 'import', csv: sheet })).status === 403 && (await B({ action: 'summary' })).d.locked === true);
    check('the committee code opens the questions', (await B({ action: 'export', qcode: 'Committee1' })).status === 200);
  } catch (err) { console.error(err); process.exitCode = 1; }
  await stop();
  fs.rmSync(dir, { recursive: true, force: true });
})();
