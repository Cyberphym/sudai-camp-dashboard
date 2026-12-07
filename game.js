/* Virtual games: a live quiz played on phones, run by an officer from the dashboard (usually on the projector).
   One game at a time, held in memory only: players join with the game code and a name (no account), and are
   forgotten when the game is closed or the server restarts. When a game ends, its leaderboard is saved in the
   camp data (db.games), so it can be shown and downloaded later.

   Questions come from the JSON files in quiz/ (not served to browsers, so the answers stay private):
     { "category": "General Islam", "questions": [ { "q": "...", "a": ["right answer", "wrong", "wrong", "wrong"] } ] }
   The first answer is the right one; the game shuffles the answers once per question, the same for everyone.

   Flow: lobby (players join and tap "I'm ready") → countdown (3 seconds) → question (timer) → reveal (right
   answer, top five) → countdown → next question ... → final (leaderboard). A question closes by itself when time
   is up or everyone has answered. Two modes:
     classic  the game moves on by itself: the answer shows for a few seconds, then the next countdown starts
     host     the officer moves on to the next question */
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const QUIZ = path.join(__dirname, 'quiz');
const MAX_PLAYERS = 300, MIXED = 'mixed', COUNTDOWN = 3000, SHOW_ANSWER = 5000;

function loadBank() {
  const bank = {};
  let files = [];
  try { files = fs.readdirSync(QUIZ).filter((f) => f.endsWith('.json')).sort(); } catch (e) { return bank; }
  for (const f of files) {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(QUIZ, f), 'utf8'));
      const qs = (d.questions || []).filter((x) => x && typeof x.q === 'string' && Array.isArray(x.a) && x.a.length === 4);
      if (d.category && qs.length) bank[f.replace(/\.json$/, '')] = { name: String(d.category), qs };
    } catch (e) { console.error('Could not read the question file quiz/' + f + ': ' + e.message); }
  }
  return bank;
}

const shuffle = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const keyOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* getDb() returns the current camp data; save() writes it (used when a finished game is recorded) */
module.exports = function (getDb, save) {
  let G = null;   /* the game in progress */

  function categories() {
    const bank = loadBank(), out = Object.keys(bank).map((k) => ({ id: k, name: bank[k].name, count: bank[k].qs.length }));
    if (out.length > 1) out.push({ id: MIXED, name: 'Mixed (all categories)', count: out.reduce((n, c) => n + c.count, 0) });
    return out;
  }

  /* pick questions, preferring ones not asked in earlier games */
  function pick(cat, count) {
    const bank = loadBank();
    let pool = [];
    if (cat === MIXED) Object.keys(bank).forEach((k) => bank[k].qs.forEach((x) => pool.push(Object.assign({ cat: bank[k].name }, x))));
    else if (bank[cat]) pool = bank[cat].qs.map((x) => Object.assign({ cat: bank[cat].name }, x));
    /* the same question can sit in two categories: ask it once */
    const once = new Set(); pool = pool.filter((x) => { const k = keyOf(x.q); if (once.has(k)) return false; once.add(k); return true; });
    if (!pool.length) return null;
    const used = new Set();
    (getDb().games || []).forEach((g) => (g.asked || []).forEach((k) => used.add(k)));
    const fresh = shuffle(pool.filter((x) => !used.has(keyOf(x.q)))), old = shuffle(pool.filter((x) => used.has(keyOf(x.q))));
    return fresh.concat(old).slice(0, count).map((x) => {
      const order = shuffle([0, 1, 2, 3]);
      return { text: x.q, cat: x.cat, a: order.map((i) => x.a[i]), right: order.indexOf(0) };
    });
  }

  function newPin() { let p; do { p = String(crypto.randomInt(1000, 10000)); } while (G && G.pin === p); return p; }

  function create(o) {
    const count = Math.min(Math.max(Number(o.count) || 15, 3), 50), seconds = Math.min(Math.max(Number(o.seconds) || 15, 10), 90), mode = o.mode === 'host' ? 'host' : 'classic';
    const cats = categories(), cat = cats.filter((c) => c.id === o.category)[0];
    if (!cat) return 'Choose a category';
    const qs = pick(cat.id, count);
    if (!qs) return 'That category has no questions';
    G = { id: 'g' + Date.now().toString(36), pin: newPin(), category: cat.id, name: cat.name, qs, seconds, mode, idx: -1, phase: 'lobby', deadline: 0, players: new Map(), rev: 1, by: clean(o.by, 60), created: new Date().toISOString(), saved: false };
    return null;
  }

  const bump = () => { if (G) G.rev += 1; };
  const live = () => Array.from(G.players.values()).filter((p) => !p.left);
  const ranked = () => live().slice().sort((a, b) => b.score - a.score || b.correct - a.correct || a.time - b.time || a.joined - b.joined);
  function rankOf(p) { const r = ranked(); let pos = 0; for (let i = 0; i < r.length; i++) { if (i === 0 || r[i].score !== r[i - 1].score) pos = i + 1; if (r[i] === p) return pos; } return 0; }

  /* a 3-second countdown, then the question */
  function ask(i) { G.idx = i; G.phase = 'countdown'; G.deadline = Date.now() + COUNTDOWN; bump(); }
  function show() { G.phase = 'question'; G.shown = Date.now(); G.deadline = G.shown + G.seconds * 1000; bump(); }
  /* in classic mode the answer stays up for SHOW_ANSWER, then the game moves on by itself */
  function reveal() { if (G.phase !== 'question') return; G.phase = 'reveal'; G.deadline = G.mode === 'classic' ? Date.now() + SHOW_ANSWER : 0; bump(); }
  function next() { if (G.idx + 1 < G.qs.length) ask(G.idx + 1); else finish(); }
  function finish() {
    G.phase = 'final'; G.deadline = 0; bump();
    if (G.saved) return;
    G.saved = true;
    const players = ranked().map((p) => ({ name: p.name, zone: p.zone, score: p.score, correct: p.correct }));
    if (!players.length) return;   /* nobody played: nothing worth keeping */
    const db = getDb(), asked = G.qs.slice(0, G.idx + 1).map((q) => keyOf(q.text));
    db.games = db.games || [];
    db.games.unshift({ id: G.id, date: G.created, category: G.name, questions: G.idx + 1, by: G.by, players, asked });
    db.version += 1;
    save();
  }
  /* moves the game on: countdown → question; a question closes when time is up or every player has answered;
     in classic mode, the answer → the next countdown */
  function tick() {
    if (!G) return;
    const now = Date.now();
    if (G.phase === 'countdown' && now >= G.deadline) show();
    else if (G.phase === 'question') { const ps = live(); if (now >= G.deadline || (ps.length && ps.every((p) => p.answers[G.idx]))) reveal(); }
    else if (G.phase === 'reveal' && G.deadline && now >= G.deadline) next();
  }
  setInterval(tick, 250).unref();

  /* what everyone sees; the host also gets the right answer during the question and the player list.
     A player learns at once whether their own answer was right (got, pts), but not which answer is right until the reveal. */
  function view(me, host) {
    if (!G) return { game: null };
    const q = G.qs[G.idx], ps = live(), showAnswer = G.phase === 'reveal' || G.phase === 'final';
    /* the game code goes only to the host and to players already in: it is shown on the screen in the hall */
    const v = { game: G.id, rev: G.rev, pin: me || host ? G.pin : undefined, category: G.name, phase: G.phase, mode: G.mode, idx: G.idx, total: G.qs.length, seconds: G.seconds,
      left: G.deadline ? Math.max(0, G.deadline - Date.now()) : 0, players: ps.length, ready: ps.filter((p) => p.ready).length };
    if (q && G.phase !== 'lobby' && G.phase !== 'countdown') {
      v.q = { text: q.text, a: q.a, cat: q.cat };
      v.answered = ps.filter((p) => p.answers[G.idx]).length;
      if (showAnswer || host) { v.right = q.right; v.counts = [0, 1, 2, 3].map((i) => ps.filter((p) => p.answers[G.idx] && p.answers[G.idx].c === i).length); }
    }
    if (G.phase === 'reveal' || G.phase === 'final' || host) v.top = ranked().slice(0, G.phase === 'final' || host ? 1000 : 5).map((p) => ({ name: p.name, zone: p.zone, score: p.score, correct: p.correct }));
    if (host) v.list = Array.from(G.players.values()).filter((p) => !p.left).map((p) => ({ id: p.id, name: p.name, zone: p.zone, ready: p.ready, answered: !!(G.idx > -1 && p.answers[G.idx]) }));
    if (me) {
      const a = G.idx > -1 && G.phase !== 'countdown' ? me.answers[G.idx] : null;
      v.me = { name: me.name, zone: me.zone, ready: me.ready, score: me.score, correct: me.correct, rank: rankOf(me), answer: a ? a.c : null, pts: a ? a.pts : null, got: a ? a.pts > 0 : null };
    }
    return v;
  }

  const byToken = (t) => { if (!G || !t) return null; const p = G.players.get(String(t)); return p && !p.left ? p : null; };

  /* the HTTP side: returns true when it answered the request */
  return async function handle(req, res, url, h) {
    const p = url.pathname;
    if (!p.startsWith('/api/game')) return false;
    const isHost = () => { const sent = req.headers['x-camp-code']; if (sent === undefined) return null; let code = ''; try { code = decodeURIComponent(sent); } catch (e) {} return h.checkCode(req, code); };

    if (p === '/api/game' && req.method === 'GET') {
      tick();
      const host = url.searchParams.get('host') ? isHost() : false;
      if (host === null) return h.send(res, 429, { error: h.TOO_MANY }), true;
      if (url.searchParams.get('host') && !host) return h.send(res, 403, { error: 'Wrong access code' }), true;
      const me = byToken(url.searchParams.get('t'));
      if (!host && G && Number(url.searchParams.get('r')) === G.rev && !G.deadline && me) return h.send(res, 200, { same: true }), true;
      const v = view(me, host);
      if (host) v.categories = categories();
      if (url.searchParams.get('t') && !me) v.gone = true;   /* this device's player is not in the current game */
      return h.send(res, 200, v), true;
    }

    if (req.method !== 'POST') return h.send(res, 405, { error: 'Not allowed' }), true;
    const body = await h.readBody(req);

    if (p === '/api/game/host') {
      const ok = h.checkCode(req, body.code);
      if (ok === null) return h.send(res, 429, { error: h.TOO_MANY }), true;
      if (!ok) return h.send(res, 403, { error: 'Wrong access code' }), true;
      const act = body.action;
      let err = null;
      if (act === 'create') { if (G && G.phase !== 'final' && G.players.size && !body.replace) err = 'A game is already running. End it first.'; else err = create(body); }
      else if (!G) err = 'There is no game running';
      else if (act === 'start') { if (G.phase !== 'lobby') err = 'The game has already started'; else if (!live().length) err = 'Nobody has joined yet'; else ask(0); }
      else if (act === 'reveal') reveal();
      else if (act === 'next') { if (G.phase === 'question') reveal(); else if (G.phase === 'reveal') next(); else if (G.phase === 'countdown') show(); }
      else if (act === 'end') { if (G.phase === 'lobby') { G = null; } else { if (G.phase === 'countdown') G.idx -= 1; reveal(); finish(); } }
      else if (act === 'close') G = null;
      else if (act === 'remove') { const pl = Array.from(G.players.values()).filter((x) => x.id === body.player)[0]; if (pl) { pl.left = true; bump(); tick(); } }
      else err = 'Unknown action';
      if (err) return h.send(res, 400, { error: err }), true;
      const v = view(null, true); v.categories = categories();
      return h.send(res, 200, v), true;
    }

    if (p === '/api/game/join') {
      if (!G || G.pin !== String(body.pin || '').trim()) return h.send(res, 404, { error: 'No game with that code. Check the code on the screen.' }), true;
      if (G.phase === 'final') return h.send(res, 400, { error: 'This game has finished' }), true;
      const name = clean(body.name, 24), zone = clean(body.zone, 40);
      if (name.length < 2) return h.send(res, 400, { error: 'Enter your name' }), true;
      const again = byToken(body.t);
      if (again) return h.send(res, 200, { t: body.t, view: view(again) }), true;
      if (live().some((x) => x.name.toLowerCase() === name.toLowerCase())) return h.send(res, 400, { error: 'Someone in this game already has that name. Add your zone or an initial.' }), true;
      if (live().length >= MAX_PLAYERS) return h.send(res, 400, { error: 'This game is full' }), true;
      const t = crypto.randomBytes(12).toString('hex');
      G.players.set(t, { id: crypto.randomBytes(4).toString('hex'), name, zone, ready: false, score: 0, correct: 0, time: 0, answers: {}, joined: Date.now() });
      bump();
      return h.send(res, 200, { t, view: view(G.players.get(t)) }), true;
    }

    const me = byToken(body.t);
    if (!me) return h.send(res, 404, { error: 'You are not in the current game', gone: true }), true;
    if (p === '/api/game/ready') { me.ready = body.ready !== false; bump(); return h.send(res, 200, view(me)), true; }
    if (p === '/api/game/leave') { me.left = true; bump(); tick(); return h.send(res, 200, { game: null }), true; }
    if (p === '/api/game/answer') {
      tick();
      const c = Number(body.c);
      if (G.phase !== 'question' || Number(body.idx) !== G.idx) return h.send(res, 400, { error: 'Too late: this question has closed', view: view(me) }), true;
      if (me.answers[G.idx]) return h.send(res, 200, view(me)), true;
      if (!(c >= 0 && c <= 3)) return h.send(res, 400, { error: 'Pick an answer' }), true;
      const q = G.qs[G.idx], ms = Math.max(0, Date.now() - G.shown), full = G.seconds * 1000;
      /* a right answer earns 500 points, plus up to 500 more for answering quickly */
      const pts = c === q.right ? Math.round(500 + 500 * Math.max(0, full - ms) / full) : 0;
      me.answers[G.idx] = { c, ms, pts };
      me.score += pts; if (pts) { me.correct += 1; me.time += ms; }
      me.ready = true;
      bump(); tick();
      return h.send(res, 200, view(me)), true;
    }
    return h.send(res, 404, { error: 'Not found' }), true;
  };
};
