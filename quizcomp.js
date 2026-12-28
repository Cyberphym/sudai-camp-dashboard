/* Quiz competition (Junior and Senior): run on the dashboard in two rounds.

   Preliminary  every zone's team takes one timed run (RUN_MS) of quick-fire questions at a station. One point for a
                right answer, nothing for a wrong answer or a skip, and a skipped question does not come back. The
                top FINALISTS zones go to the final.
   Final        each finalist zone has its own station. For every category there is a board of numbered questions;
                zones take turns in snake order (TURNS turns per zone in each category), pick a number, and have
                ANSWER_MS to answer once the quiz master starts the clock; the stations and the screen get the
                question only then. One chance, no bonus.
   Ties         sudden death only: the tied zones get the same question at the same time on their own stations
                (ANSWER_MS, shown when the clock starts); right beats wrong, and it repeats until they are apart. Needed for the last place in the
                final and for the medal places.

   Devices: the quiz master's console (#/quiz on the dashboard, officers only), contestant stations (/live#/quiz)
   and the audience screen (/live#/quiz/screen). A station shows a short code and can only answer after the quiz
   master has accepted it on the console; in the final and in sudden death each station is tied to one zone.

   Data: db.quiz = { bank, state: { Junior, Senior }, stations }. It is never part of /api/state: the questions
   reach a browser one at a time, during the quiz. The bank starts from quizbank.csv (beside this file) and is
   replaced by importing the committee's spreadsheet on the console. With QUIZ_CODE set, opening or replacing
   the bank needs that code as well as the officers' code. The run or turn in progress is held in memory only:
   after a restart the zone takes its run again, or the turn starts again; saved runs and scores are kept. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const LEVELS = ['Junior', 'Senior'], ROUNDS = ['Preliminary', 'Final', 'Spare'];
const COMP = { Junior: 'c3', Senior: 'c4' };   /* the competitions the results go into */
/* a preliminary run lasts 3 minutes for both levels (Lawal, 28 Dec 2026; it was 2) */
const RUN_MS = 180000, GET_READY = 3000, GRACE = 600;
/* time to answer a question in the final and in sudden death, once the quiz master starts the clock (Lawal, 26 Dec 2026: 20 s Junior, 15 s Senior) */
const ANSWER_MS = { Junior: 20000, Senior: 15000 }, turnMs = (level) => ANSWER_MS[level] || 20000;
const FINALISTS = 5, TURNS = 3, BOARD = FINALISTS * TURNS;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const QUIZ_CODE = String(process.env.QUIZ_CODE || '').trim();
const BANK_FILE = path.join(__dirname, 'quizbank.csv');

const shuffle = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 400);
const keyOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const title = (s, list) => list.filter((x) => x.toLowerCase() === String(s || '').trim().toLowerCase())[0] || '';

/* ---------------------------------------------------------------- the question bank */
/* a sheet pasted from Excel comes with tabs; one saved in some regions comes with semicolons */
function sep(text) { const first = text.split(/\r?\n/)[0]; return first.indexOf('\t') > -1 ? '\t' : first.split(';').length > first.split(',').length ? ';' : ','; }
function parseCsv(text) {
  const rows = []; let row = [], cell = '', inq = false;
  text = String(text || '').replace(/^\uFEFF/, '');
  const d = sep(text);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inq) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inq = false; } else cell += ch; }
    else if (ch === '"' && !cell) inq = true;
    else if (ch === d) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((c) => c.trim())) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}
/* reads the spreadsheet: one row per question with the columns Level, Round, Category, Question, Option A to D, Correct */
function readSheet(text) {
  const rows = parseCsv(text), problems = [], questions = [];
  if (rows.length < 2) return { questions, problems: ['The sheet has no questions. Keep the heading row and put one question on each row.'] };
  const head = rows[0].map((h) => keyOf(h)), col = (names) => { for (const n of names) { const i = head.indexOf(n); if (i > -1) return i; } return -1; };
  const at = { level: col(['level']), round: col(['round']), cat: col(['category', 'subject']), q: col(['question']), a: col(['option a', 'a']), b: col(['option b', 'b']), c: col(['option c', 'c']), d: col(['option d', 'd']), right: col(['correct', 'correct option', 'answer']) };
  const missing = Object.keys(at).filter((k) => at[k] < 0);
  if (missing.length) return { questions, problems: ['The heading row must have these columns: Level, Round, Category, Question, Option A, Option B, Option C, Option D, Correct.'] };
  const seen = new Set();
  rows.slice(1).forEach((r, i) => {
    const n = i + 2, get = (k) => clean(r[at[k]]), bad = (m) => { if (problems.length < 40) problems.push('Row ' + n + ': ' + m); };
    if (/^\(.*\)$/.test(get('q'))) return;   /* the template's example rows */
    const level = title(get('level'), LEVELS), round = title(get('round').replace(/^prelim$/i, 'Preliminary'), ROUNDS), cat = clean(get('cat'), 40), q = get('q');
    const a = [get('a'), get('b'), get('c'), get('d')], right = 'ABCD'.indexOf(get('right').toUpperCase().slice(0, 1));
    if (!level) return bad('Level must be Junior or Senior.');
    if (!round) return bad('Round must be Preliminary, Final or Spare.');
    if (!cat) return bad('the category is missing.');
    if (q.length < 5) return bad('the question is missing.');
    if (a.some((x) => !x)) return bad('all four options are needed.');
    if (new Set(a.map(keyOf)).size < 4) return bad('two options are the same.');
    if (right < 0 || get('right').length > 1) return bad('Correct must be the letter A, B, C or D.');
    const k = level + '|' + keyOf(q);
    if (seen.has(k)) return bad('this question is in the sheet twice.');
    seen.add(k);
    questions.push({ id: level[0] + crypto.createHash('sha1').update(k).digest('hex').slice(0, 9), level, round, cat, q, a, right });
  });
  return { questions, problems };
}
/* what a level's questions add up to, and what is still short for the format */
function summary(bank, level) {
  const qs = bank.filter((q) => q.level === level), count = (round, cat) => qs.filter((q) => q.round === round && (!cat || q.cat === cat)).length;
  const cats = []; qs.forEach((q) => { if (cats.indexOf(q.cat) < 0) cats.push(q.cat); });
  const finalCats = cats.filter((c) => count('Final', c) > 0), short = [];
  if (!qs.length) short.push('No ' + level + ' questions yet.');
  else {
    if (count('Preliminary') < 60) short.push('Only ' + count('Preliminary') + ' preliminary questions: at least 60 are needed, about 150 is better.');
    if (!finalCats.length) short.push('No final questions yet.');
    finalCats.forEach((c) => { if (count('Final', c) < BOARD) short.push(c + ' has ' + count('Final', c) + (count('Final', c) === 1 ? ' final question' : ' final questions') + ': a board needs ' + BOARD + '.'); });
    if (count('Spare') < 4) short.push('Only ' + count('Spare') + ' spare questions for sudden death and replacements.');
  }
  return { level, total: qs.length, prelim: count('Preliminary'), final: count('Final'), spare: count('Spare'), short,
    cats: cats.map((c) => ({ name: c, prelim: count('Preliminary', c), final: count('Final', c), spare: count('Spare', c) })) };
}
const csvCell = (s) => /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s);
const toCsv = (bank) => [['Level', 'Round', 'Category', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct']]
  .concat(bank.map((q) => [q.level, q.round, q.cat, q.q].concat(q.a, ['ABCD'[q.right]]))).map((r) => r.map(csvCell).join(',')).join('\n') + '\n';

const freshLevel = () => ({ runs: {}, seq: 0, asked: {}, sd: { prelim: {}, final: {} }, usedSd: [], final: null, published: false });
/* fills in db.quiz (called when data is loaded or restored); true when it added the starting questions */
function ensure(d) {
  if (!d.quiz || typeof d.quiz !== 'object' || Array.isArray(d.quiz)) d.quiz = {};
  const z = d.quiz; let added = false;
  if (!Array.isArray(z.bank)) z.bank = [];
  if (!z.bank.length) { try { z.bank = readSheet(fs.readFileSync(BANK_FILE, 'utf8')).questions; added = z.bank.length > 0; } catch (e) {} }
  if (!z.state || typeof z.state !== 'object') z.state = {};
  LEVELS.forEach((l) => { z.state[l] = Object.assign(freshLevel(), z.state[l] || {}); if (!z.state[l].sd || !z.state[l].sd.prelim) z.state[l].sd = { prelim: {}, final: {} }; });
  if (!Array.isArray(z.stations)) z.stations = [];
  return added;
}

/* ---------------------------------------------------------------- rankings */
const cmpSd = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (b[i] || 0) - (a[i] || 0); if (d) return d; } return 0; };
const rkey = (r) => r.score + '|' + r.sd.join(',');
/* one sudden death question: the right answers in order of speed. The fastest right answer gets the most
   (as many as there are tied zones), the next one less, a wrong or missing answer nothing; two right answers
   in the very same millisecond get the same. Only zones that all got it wrong stay level and need another question */
function sdMarks(zones, ans, right) {
  const ok = zones.filter((z) => ans[z] && ans[z].c === right), times = ok.map((z) => ans[z].ms).filter((t, i, a) => a.indexOf(t) === i).sort((a, b) => a - b), out = {};
  zones.forEach((z) => { out[z] = ok.indexOf(z) < 0 ? 0 : zones.length - times.indexOf(ans[z].ms); });
  return out;
}
const place = (rows) => { rows.forEach((r, i) => { r.pos = i && rkey(rows[i - 1]) === rkey(r) ? rows[i - 1].pos : i + 1; }); return rows; };
/* preliminary table: most right answers first, then sudden death. Zones still level are listed with fewer wrong
   answers first, then the earlier run; that order only matters among zones already through (who picks first) */
function prelimRank(S) {
  return place(Object.keys(S.runs).map((z) => { const r = S.runs[z]; return { zone: z, score: r.score, wrong: r.wrong, skipped: r.skipped, n: r.n, at: r.at, sd: S.sd.prelim[z] || [] }; })
    .sort((a, b) => b.score - a.score || cmpSd(a.sd, b.sd) || a.wrong - b.wrong || (a.at < b.at ? -1 : 1)));
}
const finalists = (rows) => Math.min(FINALISTS, rows.length);
/* the zones level on the last place in the final, if any */
function cutTie(rows) { const k = finalists(rows); if (rows.length <= k || rkey(rows[k - 1]) !== rkey(rows[k])) return null; return rows.filter((r) => rkey(r) === rkey(rows[k])).map((r) => r.zone); }
function finalRank(S) {
  const F = S.final; if (!F) return [];
  return place(F.zones.map((z, i) => ({ zone: z, seed: i + 1, score: F.scores[z] || 0, sd: S.sd.final[z] || [] })).sort((a, b) => b.score - a.score || cmpSd(a.sd, b.sd) || a.seed - b.seed));
}
/* the zones level on a medal place, if any */
function medalTie(rows) { for (let i = 0; i < Math.min(3, rows.length); i++) { const g = rows.filter((r) => rkey(r) === rkey(rows[i])); if (g.length > 1) return g.map((r) => r.zone); } return null; }

module.exports = function (getDb, save, settle) {
  let live = null;      /* the run, turn or sudden death in progress */
  let lastRun = null;   /* the run just finished, shown until the next thing starts */
  let active = 'Junior';
  const stations = new Map();   /* token -> { id, code, ok, zone, seen } */
  let loaded = null;
  const Z = () => { const db = getDb(); if (!db.quiz) ensure(db); if (loaded !== db.quiz) { loaded = db.quiz; stations.clear(); db.quiz.stations.forEach((s) => stations.set(s.t, { id: s.id, code: s.code, ok: true, zone: s.zone || '', seen: Date.now() })); live = null; lastRun = null; } return db.quiz; };
  const St = (level) => Z().state[level];
  let mapOf = null, map = null;
  const Qs = () => { const b = Z().bank; if (mapOf !== b) { mapOf = b; map = new Map(b.map((q) => [q.id, q])); } return map; };
  const question = (id) => Qs().get(id);
  const zoneNames = () => (getDb().zones || []).map((z) => (typeof z === 'string' ? z : z.name)).filter(Boolean);
  const keepStations = () => { Z().stations = Array.from(stations.entries()).filter((e) => e[1].ok).map((e) => ({ t: e[0], id: e[1].id, code: e[1].code, zone: e[1].zone })); };
  const stationOf = (zone) => Array.from(stations.values()).filter((s) => s.ok && s.zone === zone);

  /* ------------------------------------------------------------ preliminary runs */
  /* the questions for a run: those asked longest ago (or never) first, one subject after another */
  function queueFor(level) {
    const S = St(level), pool = shuffle(Z().bank.filter((q) => q.level === level && q.round === 'Preliminary')).sort((a, b) => (S.asked[a.id] || 0) - (S.asked[b.id] || 0));
    const byCat = {}, cats = []; pool.forEach((q) => { if (!byCat[q.cat]) { byCat[q.cat] = []; cats.push(q.cat); } byCat[q.cat].push(q.id); });
    const order = shuffle(cats), out = [];
    for (let i = 0; out.length < pool.length; i++) order.forEach((c) => { if (byCat[c][i]) out.push(byCat[c][i]); });
    return out;
  }
  function endRun(keep, by) {
    const R = live, S = St(R.level);
    S.seq += 1; R.queue.slice(0, Math.min(R.n + 1, R.queue.length)).forEach((id) => { S.asked[id] = S.seq; });
    if (keep) {
      S.runs[R.zone] = { zone: R.zone, score: R.score, wrong: R.wrong, skipped: R.skipped, n: R.answers.length, at: new Date().toISOString(), by: clean(by || R.by, 60), answers: R.answers };
      S.sd.prelim = {};   /* the table changed, so any earlier sudden death no longer applies */
    }
    lastRun = { level: R.level, zone: R.zone, score: R.score, wrong: R.wrong, skipped: R.skipped, kept: !!keep };
    live = null; save();
  }

  /* ------------------------------------------------------------ the final */
  function turnOf(F, t) { const k = F.zones.length, r = Math.floor(t / k), pos = t % k; return { zone: F.zones[r % 2 ? k - 1 - pos : pos], cat: F.cats[Math.floor(r / TURNS)] }; }
  function setupFinal(level) {
    const S = St(level), rows = prelimRank(S);
    if (rows.length < 2) return 'At least two zones must take their preliminary run first.';
    if (cutTie(rows)) return 'Zones are level on the last place in the final. Run the sudden death first.';
    const k = finalists(rows), need = k * TURNS, bank = Z().bank.filter((q) => q.level === level && q.round === 'Final');
    const cats = []; bank.forEach((q) => { if (cats.indexOf(q.cat) < 0) cats.push(q.cat); });
    const good = cats.filter((c) => bank.filter((q) => q.cat === c).length >= need);
    if (!good.length) return 'There are not enough final questions: each category needs ' + need + '.';
    const boards = {}; good.forEach((c) => { boards[c] = shuffle(bank.filter((q) => q.cat === c).map((q) => q.id)).slice(0, need); });
    S.final = { zones: rows.slice(0, k).map((r) => r.zone), cats: good, boards, turn: 0, total: good.length * need, picks: [], scores: {}, used: [], done: false };
    S.sd.final = {};
    return null;
  }
  function startTurn(level) {
    const F = St(level).final, o = turnOf(F, F.turn);
    live = { kind: 'turn', level, t: F.turn, zone: o.zone, cat: o.cat, phase: 'pick', num: null, qid: null, c: null, ms: 0, deadline: 0, left: 0, paused: false };
  }
  const goneNums = (F, cat) => F.picks.filter((p) => p.cat === cat).map((p) => p.num);
  function pickNumber(num) {
    const F = St(live.level).final, need = F.boards[live.cat].length; num = Number(num);
    if (live.phase !== 'pick') return 'A number has already been picked for this turn.';
    if (!(num >= 1 && num <= need) || goneNums(F, live.cat).indexOf(num) > -1) return 'Pick a number that is still on the board.';
    live.num = num; live.qid = F.boards[live.cat][num - 1]; live.phase = 'ready'; return null;
  }
  /* a question to stand in for a faulty one: an unused final question of that category, then a spare */
  function replacement(level, cat) {
    const S = St(level), F = S.final, onBoards = new Set([].concat.apply([], Object.keys(F ? F.boards : {}).map((c) => F.boards[c])).concat(F ? F.used : [], S.usedSd));
    const free = (round, c) => shuffle(Z().bank.filter((q) => q.level === level && q.round === round && (!c || q.cat === c) && !onBoards.has(q.id)));
    const q = (cat && free('Final', cat)[0]) || (cat && free('Spare', cat)[0]) || free('Spare')[0];
    return q ? q.id : null;
  }
  /* a question for sudden death: a spare not used yet, then the preliminary question asked longest ago */
  function sdQuestion(level) {
    const S = St(level), used = new Set(S.usedSd.concat(S.final ? S.final.used : []));
    const spare = shuffle(Z().bank.filter((q) => q.level === level && q.round === 'Spare' && !used.has(q.id)))[0];
    if (spare) return spare.id;
    const pre = shuffle(Z().bank.filter((q) => q.level === level && q.round === 'Preliminary' && !used.has(q.id))).sort((a, b) => (S.asked[a.id] || 0) - (S.asked[b.id] || 0))[0];
    return pre ? pre.id : null;
  }
  /* which zones are level where it matters, and at which stage */
  function tieOf(level) {
    const S = St(level);
    if (!S.final) { const z = cutTie(prelimRank(S)); return z ? { stage: 'prelim', zones: z } : null; }
    if (S.final.done && !S.published) { const z = medalTie(finalRank(S)); return z ? { stage: 'final', zones: z } : null; }
    return null;
  }

  /* puts the final result into the competition, so the medal table shows it */
  function publish(level, by) {
    const db = getDb(), S = St(level), c = db.competitions.find((x) => x.id === COMP[level]);
    if (!S.final || !S.final.done) return 'The final has not finished.';
    if (tieOf(level)) return 'Zones are level on a medal place. Run the sudden death first.';
    if (!c) return 'The ' + level + ' quiz competition is no longer on the competitions list, so there is nowhere to put the result.';
    const rows = finalRank(S), tied = (r) => rows.filter((x) => x.score === r.score).length > 1;
    rows.forEach((r, i) => {
      let e = db.entries.find((x) => x.comp === c.id && x.zone === r.zone);
      if (!e) { e = { id: 'e' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), comp: c.id, zone: r.zone, score: '' }; db.entries.push(e); }
      e.score = r.score; e.by = clean(by, 60) || 'Quiz'; if (tied(r)) e.tb = i + 1; else delete e.tb;
    });
    c.status = 'Completed'; S.published = true;
    db.activity.unshift({ who: clean(by, 60) || 'Officer', what: 'Published the ' + level + ' quiz result: ' + rows.slice(0, 3).map((r, i) => (i + 1) + '. ' + r.zone).join(', '), when: new Date().toISOString() });
    db.activity.length = Math.min(db.activity.length, 300);
    db.version += 1;
    return null;
  }

  /* ------------------------------------------------------------ the clock */
  function tick() {
    if (!live || live.paused) return;
    const now = Date.now();
    if (live.kind === 'run') { if (now >= live.deadline + GRACE) endRun(true); }
    else if (live.phase === 'open' && now >= live.deadline + GRACE) { live.phase = 'shown'; }
  }
  setInterval(tick, 250).unref();
  setInterval(() => { const now = Date.now(); for (const [t, s] of stations) if (!s.ok && now - s.seen > 90000) stations.delete(t); }, 30000).unref();

  /* ------------------------------------------------------------ what each device is sent */
  const pubQ = (id) => { const q = question(id); return q ? { text: q.q, a: q.a, cat: q.cat } : { text: 'This question is no longer in the question bank. Replace it.', a: ['', '', '', ''], cat: '' }; };
  function liveView(host, s) {
    if (!live) return null;
    const now = Date.now(), left = live.paused ? live.left : Math.max(0, live.deadline - now), q = live.qid ? question(live.qid) : null;
    if (live.kind === 'run') {
      const waiting = live.paused ? live.left > RUN_MS : now < live.startAt, id = live.queue[live.n], v = { kind: 'run', level: live.level, zone: live.zone, phase: waiting ? 'countdown' : 'open', left: waiting ? (live.paused ? live.left - RUN_MS : live.startAt - now) : Math.min(left, RUN_MS), total: RUN_MS, paused: live.paused, n: live.n + 1, score: live.score, wrong: live.wrong, skipped: live.skipped, last: live.last };
      if (!waiting && id) v.q = pubQ(id);
      if (host && id && question(id)) v.right = question(id).right;
      if (s) v.can = !waiting && !live.paused && (!s.zone || s.zone === live.zone);
      return v;
    }
    if (live.kind === 'turn') {
      const F = St(live.level).final, v = { kind: 'turn', level: live.level, zone: live.zone, cat: live.cat, t: live.t + 1, of: F.total, phase: live.phase, num: live.num, left, total: turnMs(live.level), paused: live.paused, board: { n: F.boards[live.cat].length, gone: goneNums(F, live.cat) } };
      /* the question goes to the stations and the audience screen only once the clock has started; the quiz master sees it as soon as the number is picked, to read it out */
      if (live.phase === 'open' || live.phase === 'shown' || (host && live.phase === 'ready')) v.q = pubQ(live.qid);
      if (live.phase === 'shown') { v.c = live.c; v.right = q ? q.right : -1; v.ok = !!q && live.c === q.right; }
      else if (host && q) v.right = q.right;
      if (s) { v.mine = s.zone === live.zone; v.can = v.mine && live.phase === 'open' && !live.paused; v.canPick = v.mine && live.phase === 'pick'; }
      return v;
    }
    const v = { kind: 'sd', level: live.level, stage: live.stage, zones: live.zones, phase: live.phase, left, total: turnMs(live.level), paused: live.paused, answered: Object.keys(live.ans) };
    if (live.phase !== 'ready' || host) v.q = pubQ(live.qid);
    if (host) v.byHand = live.zones.filter((z) => !live.ans[z] && !stationOf(z).length);   /* the quiz master enters these zones' answers */
    if (live.phase === 'shown') { v.right = q ? q.right : -1; v.results = {}; const m = sdMarks(live.zones, live.ans, q ? q.right : -1); live.zones.forEach((z) => { const a = live.ans[z]; v.results[z] = { c: a ? a.c : null, ok: !!a && !!q && a.c === q.right, ms: a ? a.ms : null, place: m[z] ? live.zones.length - m[z] + 1 : 0 }; }); }
    else if (host && q) v.right = q.right;
    if (s) { v.mine = live.zones.indexOf(s.zone) > -1; v.c = live.ans[s.zone] ? live.ans[s.zone].c : null; v.can = v.mine && live.phase === 'open' && !live.paused && !live.ans[s.zone]; }
    return v;
  }
  function tables(level) {
    const S = St(level), pre = prelimRank(S), F = S.final;
    const v = { level, stage: S.published ? 'published' : F ? (F.done ? 'finished' : 'final') : 'prelim', published: S.published,
      prelim: { rows: pre.map((r) => ({ pos: r.pos, zone: r.zone, score: r.score, wrong: r.wrong, skipped: r.skipped, n: r.n })), through: F ? F.zones : [], places: finalists(pre) } };
    if (F) { const next = F.done ? null : turnOf(F, F.turn); v.final = { rows: finalRank(S).map((r) => ({ pos: r.pos, zone: r.zone, score: r.score, seed: r.seed })), turn: F.turn, total: F.total, done: F.done, cats: F.cats, next }; }
    return v;
  }
  function screenView() { const level = live ? live.level : active, v = tables(level); v.live = liveView(false); v.last = lastRun && lastRun.level === level ? lastRun : null; return v; }
  function stationView(t, s) {
    const level = live ? live.level : active, v = tables(level);
    v.station = { t, code: s.code, ok: s.ok, zone: s.zone };
    v.live = s.ok ? liveView(false, s) : null; v.last = s.ok && lastRun && lastRun.level === level ? lastRun : null;
    if (!s.ok) { delete v.prelim; delete v.final; }
    return v;
  }
  function hostView(level) {
    const db = getDb(), S = St(level), v = tables(level), now = Date.now();
    const entered = new Set(db.entries.filter((e) => e.comp === COMP[level]).map((e) => e.zone));
    v.live = live && live.level === level ? liveView(true) : null;
    v.busy = live && live.level !== level ? live.level : '';
    v.last = lastRun && lastRun.level === level ? lastRun : null;
    v.zones = zoneNames().map((z) => ({ name: z, entered: entered.has(z), run: S.runs[z] ? { score: S.runs[z].score, wrong: S.runs[z].wrong, skipped: S.runs[z].skipped } : null }));
    v.stations = Array.from(stations.values()).map((s) => ({ id: s.id, code: s.code, ok: s.ok, zone: s.zone, on: now - s.seen < 8000 })).sort((a, b) => (a.ok === b.ok ? a.code.localeCompare(b.code) : a.ok ? -1 : 1));
    v.tie = tieOf(level);
    if (v.tie) v.tie.missing = v.tie.zones.filter((z) => !stationOf(z).length);
    v.waiting = !!S.final && !S.final.done && !live;   /* the final is set up but no turn is on the stations (for example after a restart) */
    v.bank = summary(Z().bank, level); v.bankLocked = !!QUIZ_CODE;
    const c = db.competitions.find((x) => x.id === COMP[level]); v.comp = c ? { id: c.id, status: c.status } : null;
    v.rules = { run: RUN_MS / 1000, turn: turnMs(level) / 1000, finalists: FINALISTS, turns: TURNS };
    return v;
  }

  /* ------------------------------------------------------------ the quiz master's actions */
  function act(level, a, body) {
    const S = St(level), mine = live && live.level === level, F = S.final;
    if (live && !mine && ['station-accept', 'station-remove', 'station-zone'].indexOf(a) < 0) return 'The ' + live.level + ' quiz is in progress on the stations. Finish or cancel that first.';
    const st = () => Array.from(stations.values()).filter((x) => x.id === body.id)[0];
    switch (a) {
      case 'station-accept': { const s = st(); if (!s) return 'That station is no longer connected.'; s.ok = true; keepStations(); return save(), null; }
      case 'station-remove': { for (const [t, s] of stations) if (s.id === body.id) stations.delete(t); keepStations(); return save(), null; }
      case 'station-zone': { const s = st(); if (!s || !s.ok) return 'Accept the station first.'; const z = clean(body.zone, 60); if (z && zoneNames().indexOf(z) < 0) return 'Pick a zone from the list.'; s.zone = z; keepStations(); return save(), null; }

      case 'run-start': {
        if (F) return 'The final has been set up, so the preliminary round is closed.';
        if (live) return 'Something is already in progress. Finish it first.';
        const zone = clean(body.zone, 60); if (zoneNames().indexOf(zone) < 0) return 'Pick the zone taking its run.';
        if (S.runs[zone] && !body.again) return zone + ' has already taken its run.';
        if (!Array.from(stations.values()).some((s) => s.ok && (!s.zone || s.zone === zone))) return 'Accept a station first, so the contestants have a screen to answer on.';
        const queue = queueFor(level); if (!queue.length) return 'There are no preliminary questions for ' + level + '. Add them under Questions.';
        const now = Date.now();
        live = { kind: 'run', level, zone, queue, n: 0, score: 0, wrong: 0, skipped: 0, answers: [], last: null, startAt: now + GET_READY, shownAt: now + GET_READY, deadline: now + GET_READY + RUN_MS, left: 0, paused: false, by: clean(body.by, 60) };
        lastRun = null; return null;
      }
      case 'run-skip': if (!mine || live.kind !== 'run') return 'No run is in progress.'; live.n += 1; live.shownAt = Date.now(); live.last = null; if (live.n >= live.queue.length) endRun(true, body.by); return null;
      case 'run-end': if (!mine || live.kind !== 'run') return 'No run is in progress.'; endRun(true, body.by); return null;
      case 'run-void': if (!mine || live.kind !== 'run') return 'No run is in progress.'; endRun(false, body.by); return null;
      case 'run-delete': {
        if (F) return 'The final has been set up, so preliminary runs can no longer be removed.';
        if (!S.runs[body.zone]) return 'That zone has no run.';
        delete S.runs[body.zone]; S.sd.prelim = {}; return save(), null;
      }
      case 'pause': if (!mine || live.paused) return null; if (live.kind !== 'run' && live.phase !== 'open') return 'The clock is not running.'; live.left = Math.max(0, live.deadline - Date.now()); live.paused = true; return null;
      case 'resume': {
        if (!mine || !live.paused) return null;
        const now = Date.now(); live.paused = false; live.deadline = now + live.left;
        if (live.kind === 'run') { live.shownAt = now; if (live.deadline - RUN_MS > now) live.startAt = live.deadline - RUN_MS; }
        return null;
      }

      case 'sd-start': {
        if (live) return 'Something is already in progress. Finish it first.';
        const tie = tieOf(level); if (!tie) return 'No zones are level where it matters.';
        const qid = sdQuestion(level); if (!qid) return 'There are no questions left for sudden death.';
        live = { kind: 'sd', level, stage: tie.stage, zones: tie.zones, qid, phase: 'ready', ans: {}, deadline: 0, left: 0, paused: false }; lastRun = null; return null;
      }
      case 'sd-open': if (!mine || live.kind !== 'sd' || live.phase !== 'ready') return 'There is no sudden death question waiting.'; live.phase = 'open'; live.shownAt = Date.now(); live.deadline = live.shownAt + turnMs(live.level); return null;
      case 'sd-replace': { if (!mine || live.kind !== 'sd') return 'No sudden death is in progress.'; S.usedSd.push(live.qid); const qid = sdQuestion(level); if (!qid) return 'There are no questions left for sudden death.'; live.qid = qid; live.phase = 'ready'; live.ans = {}; live.paused = false; return null; }
      case 'sd-next': {
        if (!mine || live.kind !== 'sd' || live.phase !== 'shown') return 'Wait for the answers first.';
        const q = question(live.qid);
        const marks = sdMarks(live.zones, live.ans, q ? q.right : -1);
        live.zones.forEach((z) => { const list = S.sd[live.stage][z] || (S.sd[live.stage][z] = []); list.push(marks[z]); });
        S.usedSd.push(live.qid); live = null; return save(), null;
      }
      /* a tied zone without a station answers aloud or on paper and the quiz master enters it here,
         also after the clock has run out (the paper may reach the quiz master late) */
      case 'sd-answer': {
        const z = String(body.zone || ''), c = Number(body.c);
        if (!mine || live.kind !== 'sd' || live.phase === 'ready') return 'Start the clock first.';
        if (live.zones.indexOf(z) < 0 || !(c >= 0 && c <= 3) || c !== Math.floor(c)) return 'Choose the zone and its answer.';
        if (live.ans[z]) return z + ' has already answered.';
        live.ans[z] = { c, ms: Date.now() - live.shownAt, by: 'quiz master' };
        if (live.zones.every((x) => live.ans[x])) live.phase = 'shown';
        return null;
      }
      case 'sd-cancel': if (mine && live.kind === 'sd') live = null; return null;

      case 'final-setup': { if (live) return 'Something is already in progress. Finish it first.'; if (F) return 'The final is already set up.'; const err = setupFinal(level); if (err) return err; startTurn(level); lastRun = null; return save(), null; }
      case 'final-go': if (live) return null; if (!F || F.done) return 'There is no final to continue.'; startTurn(level); return null;
      case 'final-undo': {
        if (!F) return 'The final has not been set up.';
        if (F.picks.length) return 'The final has started. Reset the ' + level + ' quiz to start it again.';
        if (mine) live = null; S.final = null; S.sd.final = {}; return save(), null;
      }
      case 'turn-pick': { if (!mine || live.kind !== 'turn') return 'No turn is in progress.'; const err = pickNumber(body.num); if (err) return err; return save(), null; }
      case 'turn-open': if (!mine || live.kind !== 'turn' || live.phase !== 'ready') return 'Pick a number first.'; live.phase = 'open'; live.shownAt = Date.now(); live.deadline = live.shownAt + turnMs(live.level); return null;
      case 'turn-replace': {
        if (!mine || live.kind !== 'turn' || live.phase === 'pick') return 'There is no question to replace.';
        const qid = replacement(level, live.cat); if (!qid) return 'There are no spare questions left.';
        F.used.push(live.qid); F.boards[live.cat][live.num - 1] = qid; live.qid = qid; live.phase = 'ready'; live.c = null; live.paused = false; return save(), null;
      }
      case 'turn-next': {
        if (!mine || live.kind !== 'turn' || live.phase !== 'shown') return 'Wait for the answer first.';
        const q = question(live.qid), ok = !!q && live.c === q.right;
        F.picks.push({ t: live.t, zone: live.zone, cat: live.cat, num: live.num, q: live.qid, c: live.c, ok, ms: live.ms });
        if (ok) F.scores[live.zone] = (F.scores[live.zone] || 0) + 1;
        F.turn += 1;
        if (F.turn >= F.total) { F.done = true; live = null; } else startTurn(level);
        return save(), null;
      }

      case 'publish': { if (live) return 'Something is already in progress. Finish it first.'; const err = publish(level, body.by); if (err) return err; return save(), null; }
      case 'reset': if (mine) live = null; lastRun = null; Z().state[level] = freshLevel(); return save(), null;
      default: return 'Unknown action';
    }
  }
  /* one zone's run, question by question, for checking a dispute */
  function detail(level, zone) {
    const r = St(level).runs[zone]; if (!r) return null;
    return { zone, score: r.score, wrong: r.wrong, skipped: r.skipped, at: r.at, by: r.by, answers: r.answers.map((a) => { const q = question(a.q); return { q: q ? q.q : '(question no longer in the bank)', cat: q ? q.cat : '', given: a.c < 0 || !q ? '' : q.a[a.c], right: q ? q.a[q.right] : '', ok: a.ok, skipped: a.c < 0, ms: a.ms }; }) };
  }

  /* ------------------------------------------------------------ HTTP */
  return async function handle(req, res, url, h) {
    const p = url.pathname, send = h.send;
    if (!p.startsWith('/api/quiz')) return false;
    Z(); tick();
    const header = () => { let code = ''; try { code = decodeURIComponent(req.headers['x-camp-code'] || ''); } catch (e) {} return h.checkCode(req, code); };
    const refuse = (ok) => send(res, ok === null ? 429 : 403, { error: ok === null ? h.TOO_MANY : 'Wrong access code' });
    const levelOf = (x) => title(x, LEVELS) || 'Junior';

    if (req.method === 'GET') {
      if (p === '/api/quiz/screen') return send(res, 200, screenView()), true;
      if (p === '/api/quiz/station') {
        const t = String(url.searchParams.get('t') || ''), s = stations.get(t);
        if (!s) return send(res, 200, { gone: true }), true;
        s.seen = Date.now(); return send(res, 200, stationView(t, s)), true;
      }
      if (p === '/api/quiz/host') {
        const ok = header(); if (!ok) return refuse(ok), true;
        active = levelOf(url.searchParams.get('level'));
        return send(res, 200, hostView(active)), true;
      }
      return send(res, 404, { error: 'Not found' }), true;
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Not allowed' }), true;
    const body = await h.readBody(req);

    /* a device asks to be a station: it gets a code to show, and waits to be accepted */
    if (p === '/api/quiz/station/hello') {
      const old = stations.get(String(body.t || ''));
      if (old) { old.seen = Date.now(); return send(res, 200, stationView(String(body.t), old)), true; }
      if (Array.from(stations.values()).filter((s) => !s.ok).length >= 40) return send(res, 429, { error: 'Too many devices are waiting to be accepted. Try again in a minute.' }), true;
      const taken = new Set(Array.from(stations.values()).map((s) => s.code)); let code;
      do { code = ''; for (const x of crypto.randomBytes(4)) code += ALPHABET[x % ALPHABET.length]; } while (taken.has(code));
      const t = crypto.randomBytes(16).toString('hex'), s = { id: crypto.randomBytes(4).toString('hex'), code, ok: false, zone: '', seen: Date.now() };
      stations.set(t, s);
      return send(res, 200, stationView(t, s)), true;
    }
    if (p === '/api/quiz/station/answer' || p === '/api/quiz/station/pick') {
      const t = String(body.t || ''), s = stations.get(t);
      if (!s) return send(res, 200, { gone: true }), true;
      s.seen = Date.now();
      const no = (msg) => send(res, 409, Object.assign(stationView(t, s), { error: msg }));
      if (!s.ok) return no('This station has not been accepted yet.'), true;
      if (!live || live.paused) return no('Wait for the quiz master.'), true;
      const now = Date.now(), c = Number(body.c);
      if (p === '/api/quiz/station/pick') {
        if (live.kind !== 'turn' || s.zone !== live.zone) return no('It is not your turn to pick.'), true;
        const err = pickNumber(body.num); if (err) return no(err), true;
        save(); return send(res, 200, stationView(t, s)), true;
      }
      if (live.kind === 'run') {
        if (s.zone && s.zone !== live.zone) return no('This station belongs to another zone.'), true;
        if (now < live.startAt || now > live.deadline + GRACE) return no('The clock is not running.'), true;
        if (Number(body.n) !== live.n + 1) return send(res, 200, stationView(t, s)), true;   /* a second tap on a question already answered */
        const q = question(live.queue[live.n]), skip = body.skip === true;
        if (!skip && !(c >= 0 && c <= 3)) return no('Pick an answer.'), true;
        const ok = !skip && !!q && c === q.right;
        live.answers.push({ q: live.queue[live.n], c: skip ? -1 : c, ok, ms: now - live.shownAt });
        if (skip) live.skipped += 1; else if (ok) live.score += 1; else live.wrong += 1;
        live.last = skip ? 'skip' : ok; live.n += 1; live.shownAt = now;
        if (live.n >= live.queue.length) endRun(true);
        return send(res, 200, stationView(t, s)), true;
      }
      if (live.phase !== 'open' || now > live.deadline + GRACE) return no('The clock is not running.'), true;
      if (!(c >= 0 && c <= 3)) return no('Pick an answer.'), true;
      if (live.kind === 'turn') {
        if (s.zone !== live.zone) return no('It is not your zone’s turn.'), true;
        live.c = c; live.ms = now - live.shownAt; live.phase = 'shown';
      } else {
        if (live.zones.indexOf(s.zone) < 0) return no('Your zone is not in this sudden death.'), true;
        if (!live.ans[s.zone]) live.ans[s.zone] = { c, ms: now - live.shownAt };
        if (live.zones.every((z) => live.ans[z])) live.phase = 'shown';
      }
      return send(res, 200, stationView(t, s)), true;
    }

    const ok = h.checkCode(req, body.code); if (!ok) return refuse(ok), true;
    const level = levelOf(body.level); active = level;
    if (p === '/api/quiz/host') {
      if (body.action === 'detail') return send(res, 200, { detail: detail(level, String(body.zone || '')) }), true;
      const err = act(level, String(body.action || ''), body);
      if (err) return send(res, 400, Object.assign(hostView(level), { error: err })), true;
      if (dirtyAfter(body.action)) await settle(save());
      return send(res, 200, hostView(level)), true;
    }
    /* the question bank: summary for everyone signed in; opening or replacing it also needs QUIZ_CODE when one is set */
    if (p === '/api/quiz/bank') {
      const a = String(body.action || 'summary');
      if (a === 'summary') return send(res, 200, { levels: LEVELS.map((l) => summary(Z().bank, l)), locked: !!QUIZ_CODE }), true;
      if (QUIZ_CODE) {
        const q = h.attempt(req, () => String(body.qcode || '').trim().toLowerCase() === QUIZ_CODE.toLowerCase());
        if (!q) return send(res, q === null ? 429 : 403, { error: q === null ? h.TOO_MANY : 'That is not the quiz committee’s code.' }), true;
      }
      if (a === 'export') return send(res, 200, { csv: toCsv(Z().bank) }), true;
      const sheet = readSheet(body.csv), levels = LEVELS.filter((l) => sheet.questions.some((q) => q.level === l));
      const out = { problems: sheet.problems, count: sheet.questions.length, levels: levels.map((l) => summary(sheet.questions, l)) };
      if (a === 'preview') return send(res, 200, out), true;
      if (a !== 'import') return send(res, 400, { error: 'Unknown action' }), true;
      if (sheet.problems.length || !sheet.questions.length) return send(res, 400, Object.assign(out, { error: 'Fix the rows listed, then import again. Nothing was changed.' })), true;
      if (live) return send(res, 409, { error: 'A quiz is in progress. Import the questions when it has finished.' }), true;
      const started = levels.filter((l) => St(l).final && !St(l).published);
      if (started.length) return send(res, 409, { error: 'The ' + started.join(' and ') + ' final is set up with the current questions. Finish it, or reset that quiz, before importing.' }), true;
      Z().bank = Z().bank.filter((q) => levels.indexOf(q.level) < 0).concat(sheet.questions);
      const db = getDb(); db.activity.unshift({ who: clean(body.by, 60) || 'Officer', what: 'Imported ' + sheet.questions.length + ' quiz questions (' + levels.join(' and ') + ')', when: new Date().toISOString() }); db.activity.length = Math.min(db.activity.length, 300); db.version += 1;
      await settle(save());
      return send(res, 200, Object.assign(out, { imported: true })), true;
    }
    return send(res, 404, { error: 'Not found' }), true;
  };
};
/* actions whose result should be on disk before the quiz master is answered */
function dirtyAfter(a) { return ['publish', 'reset', 'final-setup', 'turn-next', 'sd-next', 'run-end', 'run-delete'].indexOf(a) > -1; }
module.exports.ensure = ensure;
module.exports.readSheet = readSheet;
module.exports.summary = summary;
