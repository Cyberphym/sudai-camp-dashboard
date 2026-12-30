/* Spelling bee (Junior and Senior): run on the dashboard. Contestants spell aloud; the word master reads each
   word from the console and marks it correct or wrong. A contestant is a zone's representative, entered in the
   Spelling Bee competition (COMP), so the names come from that competition's entries.

   Preliminary  each contestant comes forward and picks PRE_WORDS numbers from the board, one word behind each
                number, one point for each word spelt correctly. Each word has a time limit (PRE_MS: 15 seconds
                for Junior, 10 for Senior) from the moment the word master starts the clock; when it runs out
                the screens say so and the word master marks the word. The top FINALISTS go to the final.
   Round 1      each finalist picks an envelope of ENV_WORDS words and spells them all. The best R1_KEEP stay.
   Round 2      quick fire: as many words as possible in R2_MS. The best two stay.
   Round 3      THEMES themes, THEME_WORDS words each, on buzzers. The word master announces the theme, reads
                the word, then switches the buzzers on; the first to buzz spells. A wrong spelling passes the
                word to the other finalist. Most points wins; if level, more words until they are apart.
   Ties         where a place in the next round depends on it, the tied contestants each spell one spare word,
                again and again until they are apart.

   Devices: the word master's console (#/bee on the dashboard, officers only), the two buzzers (/live#/bee on
   the finalists' phones) and the audience screen (/live#/bee/screen). A buzzer shows a short code and only
   works after the word master has accepted it and given it to a finalist.

   Letters: a typist (an officer on a second device, #/bee/typist) types the letters as the contestant spells,
   helped if they wish by the browser's speech recognition, and the audience screen shows them. They are for the
   audience only and never decide a mark. Held in memory for the word being spelt.

   Data: db.bee = { bank, state: { Junior, Senior }, stations }. It is never part of /api/state: a word reaches
   the console when it is that word's turn, and the audience screen only after it has been marked. The bank
   starts from spellbank.csv (beside this file) and is replaced by importing the committee's sheet on the
   console. The turn in progress is held in memory only: after a restart the contestant is called again
   (words already marked are kept). */
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const LEVELS = ['Junior', 'Senior'], STAGES = ['Preliminary', 'Round 1', 'Round 2', 'Round 3', 'Spare'];
const COMP = { Junior: 'c13', Senior: 'c14' };   /* the competitions the results go into */
const PRE_WORDS = 3, FINALISTS = 5, ENV_WORDS = 5, R1_KEEP = 3, R2_MS = 60000, THEMES = 5, THEME_WORDS = 2;
const PRE_MS = { Junior: 15000, Senior: 10000 };   /* time to spell one preliminary word */
const ARM_MS = 1000;   /* the buzzers come on this long after the word master's tap, so both phones hear of it first and switch on together */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BANK_FILE = path.join(__dirname, 'spellbank.csv');

const shuffle = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 200);
const keyOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const title = (s, list) => list.filter((x) => x.toLowerCase() === String(s || '').trim().toLowerCase())[0] || '';

/* ---------------------------------------------------------------- the word list */
function sep(text) { const first = text.split(/\r?\n/)[0]; return first.indexOf('\t') > -1 ? '\t' : first.split(';').length > first.split(',').length ? ';' : ','; }
function parseCsv(text) {
  const rows = []; let row = [], cell = '', inq = false;
  text = String(text || '').replace(/^﻿/, '');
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
const stageOf = (s) => { const k = keyOf(s).replace(/^prelim$/, 'preliminary').replace(/^(final )?round (one|1)$/, 'round 1').replace(/^(final )?round (two|2)$/, 'round 2').replace(/^(final )?round (three|3)$/, 'round 3').replace(/^quick ?fire$/, 'round 2').replace(/^spares$/, 'spare'); return title(k, STAGES); };
/* reads the sheet: one row per word with the columns Level, Stage, Group, Word and (optional) Pronunciation, Part of speech, Origin, Meaning, Example.
   Group is the envelope for Round 1 and the theme for Round 3; it is left empty for the other stages. */
function readSheet(text) {
  const rows = parseCsv(text), problems = [], words = [];
  if (rows.length < 2) return { words, problems: ['The sheet has no words. Keep the heading row and put one word on each row.'] };
  const head = rows[0].map((h) => keyOf(h)), col = (names) => { for (const n of names) { const i = head.indexOf(n); if (i > -1) return i; } return -1; };
  const at = { level: col(['level', 'category']), stage: col(['stage', 'round']), group: col(['group', 'envelope or theme', 'envelope', 'theme']), word: col(['word']), note: col(['meaning', 'note', 'definition']),
    say: col(['pronunciation', 'pron']), pos: col(['part of speech', 'pos']), origin: col(['origin', 'language of origin', 'etymology']), use: col(['example', 'use', 'sentence', 'example sentence']) };
  if (at.level < 0 || at.stage < 0 || at.word < 0) return { words, problems: ['The heading row must have these columns: Level, Stage, Group, Word. A Meaning column is optional.'] };
  const seen = new Set();
  rows.slice(1).forEach((r, i) => {
    const n = i + 2, get = (k) => (at[k] < 0 ? '' : clean(r[at[k]])), bad = (m) => { if (problems.length < 40) problems.push('Row ' + n + ': ' + m); };
    const level = title(get('level'), LEVELS), stage = stageOf(get('stage')), group = clean(get('group'), 40), word = clean(get('word'), 60);
    if (/^\(.*\)$/.test(word)) return;   /* a template's example rows */
    if (!level) return bad('Level must be Junior or Senior.');
    if (!stage) return bad('Stage must be Preliminary, Round 1, Round 2, Round 3 or Spare.');
    if (!word) return bad('the word is missing.');
    if (!/^[A-Za-z][A-Za-z '’-]*$/.test(word)) return bad('“' + word + '” has a character that is not a letter.');
    if (stage === 'Round 1' && !group) return bad('a Round 1 word needs its envelope in the Group column (for example 1).');
    if (stage === 'Round 3' && !group) return bad('a Round 3 word needs its theme in the Group column.');
    const k = level + '|' + keyOf(word);
    if (seen.has(k)) return bad('“' + word + '” is in the ' + level + ' list twice.');
    seen.add(k);
    words.push({ id: level[0] + crypto.createHash('sha1').update(k).digest('hex').slice(0, 9), level, stage, group: stage === 'Round 1' || stage === 'Round 3' ? group : '', word, note: get('note'), say: clean(get('say'), 60), pos: clean(get('pos'), 40), origin: get('origin'), use: get('use') });
  });
  return { words, problems };
}
const groupsOf = (list, stage, min) => { const names = []; list.filter((w) => w.stage === stage).forEach((w) => { if (names.indexOf(w.group) < 0) names.push(w.group); }); return names.map((g) => ({ name: g, n: list.filter((w) => w.stage === stage && w.group === g).length })).filter((g) => !min || g.n >= min); };
/* what a level's words add up to, and what is still short for the format */
function summary(bank, level) {
  const ws = bank.filter((w) => w.level === level), count = (stage) => ws.filter((w) => w.stage === stage).length, short = [];
  const envs = groupsOf(ws, 'Round 1'), themes = groupsOf(ws, 'Round 3');
  if (!ws.length) short.push('No ' + level + ' words yet.');
  else {
    if (count('Preliminary') < PRE_WORDS * FINALISTS) short.push('Only ' + count('Preliminary') + ' preliminary words. Every contestant spells ' + PRE_WORDS + ', so 49 zones need ' + PRE_WORDS * 49 + '.');
    const fullEnvs = envs.filter((e) => e.n >= ENV_WORDS).length;
    if (fullEnvs < FINALISTS) short.push('Round 1 has ' + fullEnvs + (fullEnvs === 1 ? ' envelope' : ' envelopes') + ' of ' + ENV_WORDS + ' words: ' + FINALISTS + ' are needed, one for each finalist.');
    if (count('Round 2') < R1_KEEP * 15) short.push('Round 2 has ' + count('Round 2') + ' words: at least ' + R1_KEEP * 15 + ' are needed (15 for each of the ' + R1_KEEP + ' contestants).');
    const fullThemes = themes.filter((t) => t.n >= THEME_WORDS).length;
    if (fullThemes < THEMES) short.push('Round 3 has ' + fullThemes + (fullThemes === 1 ? ' theme' : ' themes') + ' with ' + THEME_WORDS + ' words: ' + THEMES + ' are needed.');
    if (count('Spare') < 6) short.push('Only ' + count('Spare') + ' spare words for ties and replacements.');
  }
  return { level, total: ws.length, prelim: count('Preliminary'), r1: count('Round 1'), r2: count('Round 2'), r3: count('Round 3'), spare: count('Spare'), envelopes: envs, themes, short };
}
const csvCell = (s) => /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s);
const toCsv = (bank) => [['Level', 'Stage', 'Group', 'Word', 'Pronunciation', 'Part of speech', 'Origin', 'Meaning', 'Example']].concat(bank.map((w) => [w.level, w.stage, w.group, w.word, w.say || '', w.pos || '', w.origin || '', w.note || '', w.use || ''])).map((r) => r.map(csvCell).join(',')).join('\n') + '\n';

const freshLevel = () => ({ board: null, gone: [], pre: {}, sd: { prelim: {}, r1: {}, r2: {} }, used: [], final: null, published: false });
/* fills in db.bee (called when data is loaded or restored); true when it added the starting words */
function ensure(d) {
  if (!d.bee || typeof d.bee !== 'object' || Array.isArray(d.bee)) d.bee = {};
  const z = d.bee; let added = false;
  if (!Array.isArray(z.bank)) z.bank = [];
  if (!z.bank.length) { try { z.bank = readSheet(fs.readFileSync(BANK_FILE, 'utf8')).words; added = z.bank.length > 0; } catch (e) {} }
  if (!z.state || typeof z.state !== 'object') z.state = {};
  LEVELS.forEach((l) => { z.state[l] = Object.assign(freshLevel(), z.state[l] || {}); });
  if (!Array.isArray(z.stations)) z.stations = [];
  return added;
}

/* ---------------------------------------------------------------- rankings */
const cmpSd = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (b[i] || 0) - (a[i] || 0); if (d) return d; } return 0; };
const rkey = (r) => r.score + '|' + r.sd.join('');
const place = (rows) => { rows.forEach((r, i) => { r.pos = i && rkey(rows[i - 1]) === rkey(r) ? rows[i - 1].pos : i + 1; }); return rows; };
const right = (list) => list.filter((w) => w.ok).length;
/* the contestants level on the last of k places, if any */
function cut(rows, k) { if (k < 1 || rows.length <= k || rkey(rows[k - 1]) !== rkey(rows[k])) return null; return rows.filter((r) => rkey(r) === rkey(rows[k])).map((r) => r.id); }
/* preliminary table: most words right first, then the tie-break words; among contestants still level, the earlier turn is listed first */
function prelimRank(S) {
  return place(Object.keys(S.pre).filter((c) => S.pre[c].words.length >= PRE_WORDS).map((c) => ({ id: c, score: right(S.pre[c].words), at: S.pre[c].at || '', sd: S.sd.prelim[c] || [] }))
    .sort((a, b) => b.score - a.score || cmpSd(a.sd, b.sd) || (a.at < b.at ? -1 : 1)));
}
function r1Rank(S) { const F = S.final; return place(F.ids.filter((c) => F.r1.res[c]).map((c) => ({ id: c, seed: F.ids.indexOf(c), score: right(F.r1.res[c]), sd: S.sd.r1[c] || [] })).sort((a, b) => b.score - a.score || cmpSd(a.sd, b.sd) || a.seed - b.seed)); }
function r2Rank(S) { const F = S.final; return place((F.r2ids || []).filter((c) => F.r2.res[c]).map((c) => ({ id: c, seed: F.ids.indexOf(c), score: F.r2.res[c].ok, sd: S.sd.r2[c] || [] })).sort((a, b) => b.score - a.score || cmpSd(a.sd, b.sd) || a.seed - b.seed)); }
function r3Rank(S) { const F = S.final; return place((F.r3ids || []).map((c) => ({ id: c, seed: F.ids.indexOf(c), score: F.r3.scores[c] || 0, sd: [] })).sort((a, b) => b.score - a.score || a.seed - b.seed)); }
/* everyone in the final in finishing order: the two on the buzzers, then those who went out in round 2, then round 1 */
const finalOrder = (S) => r3Rank(S).map((r) => r.id).concat(S.final.r2out || [], S.final.r1out || []);

module.exports = function (getDb, save, settle) {
  let live = null;      /* the turn in progress */
  let lastTurn = null;  /* the turn just finished, shown until the next one starts */
  let active = 'Junior';
  const spell = { key: '', seq: 0, text: '' };   /* the letters typed for the word being spelt; seq goes up with every new word */
  const stations = new Map();   /* token -> { id, code, ok, who, seen } */
  let loaded = null;
  const Z = () => { const db = getDb(); if (!db.bee) ensure(db); if (loaded !== db.bee) { loaded = db.bee; stations.clear(); db.bee.stations.forEach((s) => stations.set(s.t, { id: s.id, code: s.code, ok: true, who: s.who || '', seen: Date.now() })); live = null; lastTurn = null; } return db.bee; };
  const St = (level) => Z().state[level];
  let mapOf = null, map = null;
  const Ws = () => { const b = Z().bank; if (mapOf !== b) { mapOf = b; map = new Map(b.map((w) => [w.id, w])); } return map; };
  const word = (id) => Ws().get(id);
  const shown = (id) => { const w = word(id); return w ? { text: w.word, note: w.note || '', say: w.say || '', pos: w.pos || '', origin: w.origin || '', use: w.use || '' } : { text: '(this word is no longer in the list: replace it)', note: '' }; };
  /* a word's details (part of speech, origin, meaning, use) go to the audience screen only when the contestant asks
     and the word master selects the button; `info` holds what is showing for the word in front of the word master */
  const INFO = ['pos', 'origin', 'note', 'use'];
  const info = { id: '', show: [] };
  function nowId() {
    const L = live; if (!L) return '';
    const F = St(L.level).final;
    if (L.kind === 'pre') return L.num && L.id ? L.id : '';
    if (L.kind === 'sd') return L.id || '';
    if (L.kind === 'r1') return L.env ? F.envs[L.env][L.res.length] || '' : '';
    if (L.kind === 'r2') return (L.phase === 'over' ? L.pending : L.phase === 'open' ? L.queue[L.words.length] : '') || '';
    return L.phase === 'shown' ? '' : (F.r3.words[F.r3.i] || {}).id || '';
  }
  const infoNow = () => { const id = nowId(); if (id !== info.id) { info.id = id; info.show = []; } return id; };
  /* the word itself is blanked out of a meaning or sentence before it goes on the screen */
  const blank = (text, w) => { const stem = w.length >= 6 ? w.slice(0, -1) : w; return String(text).replace(new RegExp('\\b' + stem.replace(/[^A-Za-z]/g, '.') + "[A-Za-z’']*", 'gi'), '_____'); };
  const infoView = (host) => {
    const id = infoNow(), w = id && word(id); if (!w) return null;
    if (host) return { shown: info.show.slice() };
    const out = {}; info.show.forEach((f) => { if (w[f]) out[f] = f === 'pos' ? w[f] : blank(w[f], w.word); });
    return Object.keys(out).length ? out : null;
  };
  const keepStations = () => { Z().stations = Array.from(stations.entries()).filter((e) => e[1].ok).map((e) => ({ t: e[0], id: e[1].id, code: e[1].code, who: e[1].who })); };
  const stationOf = (who) => Array.from(stations.values()).filter((s) => s.ok && s.who === who);

  /* which spelling is in progress ('' when no word is being spelt); a new one clears the typed letters */
  function wordKey() {
    const L = live; if (!L) return '';
    if (L.kind === 'pre') return L.num ? 'p' + L.c + L.num : '';
    if (L.kind === 'sd') return 's' + L.i + L.id;
    if (L.kind === 'r1') return L.env ? 'e' + L.c + L.res.length : '';
    if (L.kind === 'r2') return L.phase === 'open' || (L.phase === 'over' && L.pending) ? 'q' + L.c + L.words.length : '';
    return L.phase === 'buzzed' || L.phase === 'pass' ? 'b' + St(L.level).final.r3.i + L.attempt : '';
  }
  const cur = () => { const k = wordKey(); if (k !== spell.key) { spell.key = k; spell.seq += 1; spell.text = ''; } return k; };

  /* the contestants: the names entered in the level's Spelling Bee competition */
  function people(level) {
    const db = getDb();
    return db.entries.filter((e) => e.comp === COMP[level] && e.participant).map((e) => { const p = db.participants.find((x) => x.id === e.participant); return p ? { id: e.id, name: p.name, zone: e.zone || p.zone || '' } : null; }).filter(Boolean);
  }
  const who = (level, id) => people(level).filter((p) => p.id === id)[0] || { id, name: 'Contestant no longer entered', zone: '' };

  function boardOf(level) { const S = St(level); if (!S.board) { S.board = shuffle(Z().bank.filter((w) => w.level === level && w.stage === 'Preliminary').map((w) => w.id)); S.gone = []; } return S.board; }
  /* a spare word not used yet, for a tie or to stand in for a faulty word */
  function spare(level) {
    const S = St(level), F = S.final, used = new Set(S.used.concat(F ? F.r3.words.map((w) => w.id) : []));
    const w = shuffle(Z().bank.filter((x) => x.level === level && x.stage === 'Spare' && !used.has(x.id)))[0];
    if (w) S.used.push(w.id);
    return w ? w.id : null;
  }
  const NO_SPARE = 'There are no spare words left. Add more under Words.';

  /* ------------------------------------------------------------ the final */
  function setupFinal(level) {
    const S = St(level), rows = prelimRank(S), bank = Z().bank.filter((w) => w.level === level);
    if (rows.length < 2) return 'At least two contestants must finish the preliminary round first.';
    if (cut(rows, FINALISTS)) return 'Contestants are level on the last place in the final. Run the tie-break first.';
    const ids = rows.slice(0, FINALISTS).map((r) => r.id), envs = {}, themes = groupsOf(bank, 'Round 3', THEME_WORDS).slice(0, THEMES);
    groupsOf(bank, 'Round 1', ENV_WORDS).forEach((g) => { envs[g.name] = shuffle(bank.filter((w) => w.stage === 'Round 1' && w.group === g.name).map((w) => w.id)).slice(0, ENV_WORDS); });
    if (ids.length > 2 && Object.keys(envs).length < ids.length) return 'Round 1 needs ' + ids.length + ' envelopes of ' + ENV_WORDS + ' words, one for each finalist. Add them under Words.';
    if (!themes.length) return 'Round 3 needs themes with ' + THEME_WORDS + ' words each. Add them under Words.';
    const r3words = []; themes.forEach((t) => { shuffle(bank.filter((w) => w.stage === 'Round 3' && w.group === t.name)).slice(0, THEME_WORDS).forEach((w) => r3words.push({ id: w.id, theme: t.name })); });
    S.final = { ids, stage: ids.length > 2 ? 'r1' : 'r3', envs, r1: { res: {}, env: {}, taken: [] }, r2: { res: {}, pool: shuffle(bank.filter((w) => w.stage === 'Round 2').map((w) => w.id)), per: 0 },
      r3: { words: r3words, i: 0, scores: {}, log: [] }, r1out: [], r2out: [], r2ids: null, r3ids: ids.length > 2 ? null : ids };
    S.sd.r1 = {}; S.sd.r2 = {};
    return null;
  }
  /* closes round 1 or round 2: those below the line go out, the rest go on. A round can be closed before everyone
     has had a turn, once enough have for the places in the next round; those without a turn go out, listed last */
  function closeRound(level) {
    const S = St(level), F = S.final;
    if (!F || (F.stage !== 'r1' && F.stage !== 'r2')) return 'There is no round to close.';
    if (F.stage === 'r1') {
      const rows = r1Rank(S), keep = Math.min(R1_KEEP, F.ids.length);
      if (rows.length < keep) return 'At least ' + keep + ' finalists must spell an envelope first.';
      if (cut(rows, keep)) return 'Contestants are level on the last place in round 2. Run the tie-break first.';
      F.r2ids = rows.slice(0, keep).map((r) => r.id); F.r1out = rows.slice(keep).map((r) => r.id).concat(F.ids.filter((c) => !F.r1.res[c]));
      F.r2.per = Math.floor(F.r2.pool.length / F.r2ids.length); F.stage = 'r2';
      return null;
    }
    const rows = r2Rank(S);
    if (rows.length < Math.min(2, F.r2ids.length)) return 'At least two contestants must take the quick-fire round first.';
    if (cut(rows, 2)) return 'Contestants are level on the last place in round 3. Run the tie-break first.';
    F.r3ids = rows.slice(0, 2).map((r) => r.id); F.r2out = rows.slice(2).map((r) => r.id).concat(F.r2ids.filter((c) => !F.r2.res[c])); F.stage = 'r3';
    return null;
  }
  /* who is level where a place in the next round depends on it, and at which stage */
  function tieOf(level) {
    const S = St(level), F = S.final; let ids = null, stage = '';
    if (!F) { ids = cut(prelimRank(S), FINALISTS); stage = 'prelim'; }
    else if (F.stage === 'r1') { ids = cut(r1Rank(S), Math.min(R1_KEEP, F.ids.length)); stage = 'r1'; }
    else if (F.stage === 'r2') { ids = cut(r2Rank(S), 2); stage = 'r2'; }
    return ids ? { stage, ids } : null;
  }
  const other = (F, c) => F.r3ids.filter((x) => x !== c)[0];
  function startWord(level) { live = { kind: 'r3', level, phase: 'ready', armAt: 0, first: null, attempt: null, result: null, last: null }; }

  /* puts the result into the competition, so the medal table shows it: finishing positions for the finalists */
  function publish(level, by) {
    const db = getDb(), S = St(level), F = S.final, c = db.competitions.find((x) => x.id === COMP[level]);
    if (!F || F.stage !== 'done') return 'The final has not finished.';
    if (!c) return 'The ' + level + ' Spelling Bee is no longer on the competitions list, so there is nowhere to put the result.';
    const order = finalOrder(S);
    db.entries.filter((e) => e.comp === c.id).forEach((e) => { const i = order.indexOf(e.id); e.score = i < 0 ? '' : i + 1; delete e.tb; if (i > -1) e.by = clean(by, 60) || 'Spelling bee'; });
    c.rank = 'manual'; c.status = 'Completed'; S.published = true;
    db.activity.unshift({ who: clean(by, 60) || 'Officer', what: 'Published the ' + level + ' Spelling Bee result: ' + order.slice(0, 3).map((id, i) => { const p = who(level, id); return (i + 1) + '. ' + p.name + (p.zone ? ' (' + p.zone + ')' : ''); }).join(', '), when: new Date().toISOString() });
    db.activity.length = Math.min(db.activity.length, 300);
    db.version += 1;
    return null;
  }

  /* ------------------------------------------------------------ the clock */
  const timeUp = () => { live.phase = 'over'; live.paused = false; live.pending = live.queue[live.words.length] || null; };
  function tick() { if (live && live.kind === 'r2' && live.phase === 'open' && !live.paused && Date.now() >= live.deadline) timeUp(); }
  setInterval(tick, 200).unref();
  setInterval(() => { const now = Date.now(); for (const [t, s] of stations) if (!s.ok && now - s.seen > 90000) stations.delete(t); }, 30000).unref();

  /* ------------------------------------------------------------ what each device is sent */
  /* host: the word master's console, which is the only place a word is sent before it has been marked */
  function liveView(host, s) {
    if (!live) return null;
    const L = live, S = St(L.level), F = S.final, now = Date.now(), k = cur(), v = { kind: L.kind, level: L.level, last: L.last || null, wk: spell.seq, spell: !!k, letters: k ? spell.text : '' };
    if (L.c) v.who = who(L.level, L.c);
    if (L.kind === 'pre') {
      const mine = S.pre[L.c] ? S.pre[L.c].words : [];
      Object.assign(v, { phase: L.num ? 'word' : 'pick', num: L.num, n: mine.length + 1, of: PRE_WORDS, marks: mine.map((w) => w.ok), board: { n: boardOf(L.level).length, gone: S.gone },
        total: PRE_MS[L.level], left: L.deadline ? Math.max(0, L.deadline - now) : PRE_MS[L.level], ticking: !!L.deadline && now < L.deadline, up: !!L.deadline && now >= L.deadline });
      if (host && L.id) v.word = shown(L.id);
    } else if (L.kind === 'sd') {
      Object.assign(v, { stage: L.stage, who: who(L.level, L.ids[L.i]), list: L.ids.map((c) => ({ who: who(L.level, c), ok: c in L.res ? L.res[c] : null })) });
      if (host) v.word = shown(L.id);
    } else if (L.kind === 'r1') {
      Object.assign(v, { phase: L.env ? 'word' : 'pick', env: L.env, n: L.res.length + 1, of: ENV_WORDS, marks: L.res.map((w) => w.ok), envs: Object.keys(F.envs).map((name) => ({ name, gone: F.r1.taken.indexOf(name) > -1 })) });
      if (host && L.env) v.word = shown(F.envs[L.env][L.res.length]);
    } else if (L.kind === 'r2') {
      Object.assign(v, { phase: L.phase, left: L.phase === 'open' ? (L.paused ? L.left : Math.max(0, L.deadline - now)) : L.phase === 'ready' ? R2_MS : 0, total: R2_MS, paused: !!L.paused, score: L.ok, n: L.words.length + 1 });
      if (host && L.phase !== 'over' && L.queue[L.words.length]) v.word = shown(L.queue[L.words.length]);
      if (host && L.phase === 'over' && L.pending) v.word = shown(L.pending);
      v.pending = L.phase === 'over' && !!L.pending;
    } else {
      const R = F.r3, now3 = R.words[R.i];
      Object.assign(v, { phase: L.phase, n: R.i + 1, of: R.words.length, theme: now3.theme, armIn: L.phase === 'armed' ? Math.max(0, L.armAt - now) : 0,
        first: L.first ? who(L.level, L.first) : null, attempt: L.attempt ? who(L.level, L.attempt) : null, result: L.result ? { who: L.result.c ? who(L.level, L.result.c) : null, ok: L.result.ok } : null,
        scores: F.r3ids.map((c) => ({ who: who(L.level, c), score: R.scores[c] || 0, buzzer: stationOf(c).some((x) => now - x.seen < 8000) })) });
      if (host || L.phase === 'shown') v.word = shown(now3.id);
      if (L.phase === 'shown') v.spelt = L.spelt || '';
      if (s) { v.mine = F.r3ids.indexOf(s.who) > -1; v.me = s.who; }
    }
    if (!s) { const iv = infoView(host); if (iv) v.info = iv; }
    return v;
  }
  const row = (level, r) => Object.assign({ pos: r.pos, score: r.score }, who(level, r.id));
  function tables(level, host) {
    const S = St(level), F = S.final, pre = prelimRank(S);
    const wordsOf = (list) => list.map((w) => ({ text: (word(w.id) || { word: '(removed)' }).word, ok: w.ok, num: w.num }));
    const v = { level, stage: S.published ? 'published' : F ? F.stage : 'prelim', published: S.published, rules: { preSecs: PRE_MS[level] / 1000, pre: PRE_WORDS, finalists: FINALISTS, env: ENV_WORDS, keep: R1_KEEP, r2: R2_MS / 1000, themes: THEMES, each: THEME_WORDS },
      prelim: { places: Math.min(FINALISTS, pre.length), through: F ? F.ids : [], rows: pre.map((r) => { const x = row(level, r); if (host) x.words = wordsOf(S.pre[r.id].words); return x; }) } };
    if (F) {
      v.r1 = { out: F.r1out, done: F.stage !== 'r1', rows: r1Rank(S).map((r) => { const x = row(level, r); x.env = F.r1.env[r.id]; if (host) x.words = wordsOf(F.r1.res[r.id]); return x; }), todo: F.ids.filter((c) => !F.r1.res[c]).map((c) => who(level, c)) };
      if (F.r2ids) v.r2 = { out: F.r2out, done: F.stage !== 'r2', rows: r2Rank(S).map((r) => { const x = row(level, r); x.tried = F.r2.res[r.id].words.length; if (host) x.words = wordsOf(F.r2.res[r.id].words); return x; }), todo: F.r2ids.filter((c) => !F.r2.res[c]).map((c) => who(level, c)) };
      if (F.r3ids) v.r3 = { n: F.r3.i, of: F.r3.words.length, rows: r3Rank(S).map((r) => row(level, r)), themes: F.r3.words.map((w) => w.theme).filter((t, i, a) => a.indexOf(t) === i) };
      if (F.stage === 'done') v.result = finalOrder(S).map((id, i) => Object.assign({ pos: i + 1 }, who(level, id)));
    }
    return v;
  }
  function screenView() { const level = live ? live.level : active, v = tables(level); v.live = liveView(false); v.last = lastTurn && lastTurn.level === level ? lastTurn : null; return v; }
  function stationView(t, s) {
    const level = live ? live.level : active;
    const v = { level, station: { t, code: s.code, ok: s.ok, who: s.who ? who(LEVELS.filter((l) => people(l).some((p) => p.id === s.who))[0] || level, s.who) : null } };
    if (s.ok && live && live.kind === 'r3') v.live = liveView(false, s);
    return v;
  }
  function hostView(level) {
    const db = getDb(), S = St(level), F = S.final, v = tables(level, true), now = Date.now();
    v.live = live && live.level === level ? liveView(true) : null;
    v.busy = live && live.level !== level ? live.level : '';
    v.last = lastTurn && lastTurn.level === level ? lastTurn : null;
    v.people = people(level).map((p) => Object.assign({ words: S.pre[p.id] ? S.pre[p.id].words.length : 0 }, p));
    v.finalists = F ? (F.r3ids || F.r2ids || F.ids).map((c) => who(level, c)) : [];
    v.stations = Array.from(stations.values()).map((s) => ({ id: s.id, code: s.code, ok: s.ok, who: s.who, on: now - s.seen < 8000 })).sort((a, b) => (a.ok === b.ok ? a.code.localeCompare(b.code) : a.ok ? -1 : 1));
    v.tie = tieOf(level); if (v.tie) v.tie.who = v.tie.ids.map((c) => who(level, c));
    v.waiting = !!F && F.stage === 'r3' && !live;
    v.bank = summary(Z().bank, level);
    const c = db.competitions.find((x) => x.id === COMP[level]); v.comp = c ? { id: c.id, status: c.status } : null;
    return v;
  }

  /* ------------------------------------------------------------ the word master's actions */
  function act(level, a, body) {
    const S = St(level), mine = live && live.level === level, F = S.final, ok = body.ok === true;
    if (live && !mine && a.indexOf('station-') !== 0) return 'The ' + live.level + ' spelling bee is in progress. Finish or cancel that turn first.';
    const st = () => Array.from(stations.values()).filter((x) => x.id === body.id)[0];
    const is = (kind) => mine && live.kind === kind;
    const person = () => { const c = String(body.c || ''); return people(level).some((p) => p.id === c) ? c : ''; };
    cur(); const spelt = spell.text;   /* what the typist has for the word about to be marked */
    const reveal = (id, good, c) => ({ text: (word(id) || { word: '' }).word, ok: good, who: who(level, c), spelt });
    switch (a) {
      case 'station-accept': { const s = st(); if (!s) return 'That buzzer is no longer connected.'; s.ok = true; keepStations(); return save(), null; }
      case 'station-remove': { for (const [t, s] of stations) if (s.id === body.id) stations.delete(t); keepStations(); return save(), null; }
      case 'station-who': {
        const s = st(); if (!s || !s.ok) return 'Accept the buzzer first.';
        const c = String(body.who || ''); if (c && !LEVELS.some((l) => people(l).some((p) => p.id === c))) return 'Pick a finalist from the list.';
        if (c) for (const x of stations.values()) if (x !== s && x.who === c) x.who = '';   /* one buzzer for each finalist */
        s.who = c; keepStations(); return save(), null;
      }

      /* preliminary: call a contestant, pick a number, mark the word, three times */
      case 'pre-call': {
        if (F) return 'The final has been set up, so the preliminary round is closed.';
        if (live) return 'A turn is already in progress. Finish it first.';
        const c = person(); if (!c) return 'Choose the contestant coming forward.';
        if (S.pre[c] && S.pre[c].words.length >= PRE_WORDS) return 'That contestant has already spelt ' + PRE_WORDS + ' words.';
        if (!boardOf(level).length) return 'There are no preliminary words for ' + level + '. Add them under Words.';
        live = { kind: 'pre', level, c, num: null, id: null, deadline: 0, last: null }; lastTurn = null; return null;
      }
      case 'pre-pick': {
        if (!is('pre')) return 'Call a contestant first.';
        if (live.num) return 'A number has already been picked. Mark the word, or replace it.';
        const num = Number(body.num), board = boardOf(level);
        if (!(num >= 1 && num <= board.length) || S.gone.indexOf(num) > -1) return 'Pick a number that is still on the board.';
        live.num = num; live.id = board[num - 1]; live.deadline = 0; return null;
      }
      /* the word master has read the word: the contestant's time starts */
      case 'pre-clock': if (!is('pre') || !live.num) return 'Pick a number first.'; if (!live.deadline) live.deadline = Date.now() + PRE_MS[level]; return null;
      case 'pre-replace': if (!is('pre') || !live.num) return 'There is no word to replace.'; S.gone.push(live.num); live.num = null; live.id = null; live.deadline = 0; return save(), null;
      case 'pre-mark': {
        if (!is('pre') || !live.num) return 'Pick a number first.';
        const mineW = (S.pre[live.c] || (S.pre[live.c] = { words: [], at: '' })).words;
        mineW.push({ num: live.num, id: live.id, ok }); S.gone.push(live.num); S.sd.prelim = {};
        live.last = reveal(live.id, ok, live.c); live.num = null; live.id = null; live.deadline = 0;
        if (mineW.length >= PRE_WORDS) { S.pre[live.c].at = new Date().toISOString(); lastTurn = { level, who: who(level, live.c), big: right(mineW), small: 'of ' + PRE_WORDS + ' words correct', word: live.last }; live = null; }
        return save(), null;
      }
      case 'pre-redo': {
        if (F) return 'The final has been set up, so preliminary turns can no longer be removed.';
        const c = String(body.c || ''); if (!S.pre[c]) return 'That contestant has no words yet.';
        if (is('pre') && live.c === c) live = null;
        delete S.pre[c]; S.sd.prelim = {}; return save(), null;
      }
      case 'cancel': if (mine) {
        if (live.kind === 'r3') return 'Finish this word first.';
        /* a cancelled quick-fire turn gives back the words nobody heard, so cancelling does not use the round's words up */
        if (live.kind === 'r2' && F && F.stage === 'r2') { F.r2.pool = live.queue.slice(live.words.length + (live.phase === 'ready' ? 0 : 1)).concat(F.r2.pool); save(); }
        live = null;
      } return null;

      /* a tie: each tied contestant spells one spare word */
      case 'sd-start': {
        if (live) return 'A turn is already in progress. Finish it first.';
        const tie = tieOf(level); if (!tie) return 'No contestants are level where it matters.';
        const id = spare(level); if (!id) return NO_SPARE;
        live = { kind: 'sd', level, stage: tie.stage, ids: tie.ids, i: 0, res: {}, id, last: null }; lastTurn = null; return null;
      }
      case 'sd-replace': { if (!is('sd')) return 'No tie-break is in progress.'; const id = spare(level); if (!id) return NO_SPARE; live.id = id; return null; }
      case 'sd-mark': {
        if (!is('sd')) return 'No tie-break is in progress.';
        const c = live.ids[live.i]; live.res[c] = ok; live.last = reveal(live.id, ok, c); live.i += 1;
        if (live.i < live.ids.length) { const id = spare(level); if (!id) { live.i -= 1; delete live.res[c]; return NO_SPARE; } live.id = id; return null; }
        live.ids.forEach((x) => { (S.sd[live.stage][x] || (S.sd[live.stage][x] = [])).push(live.res[x] ? 1 : 0); });
        lastTurn = { level, who: null, big: '', small: 'Tie-break: ' + live.ids.filter((x) => live.res[x]).length + ' of ' + live.ids.length + ' spelt their word correctly', word: live.last }; live = null;
        return save(), null;
      }

      case 'final-setup': { if (live) return 'A turn is already in progress. Finish it first.'; if (F) return 'The final is already set up.'; const err = setupFinal(level); if (err) return err; lastTurn = null; return save(), null; }
      case 'final-undo': {
        if (!F) return 'The final has not been set up.';
        if (Object.keys(F.r1.res).length || F.r3.log.length || F.r1.taken.length) return 'The final has started. Reset the ' + level + ' spelling bee to start it again.';
        if (mine) live = null; S.final = null; return save(), null;
      }
      case 'round-close': { if (live) return 'A turn is already in progress. Finish it first.'; const err = closeRound(level); if (err) return err; lastTurn = null; return save(), null; }

      /* round 1: an envelope of words */
      case 'r1-call': {
        if (!F || F.stage !== 'r1') return 'Round 1 is not open.';
        if (live) return 'A turn is already in progress. Finish it first.';
        const c = person(); if (!c || F.ids.indexOf(c) < 0) return 'Choose the finalist coming forward.';
        if (F.r1.res[c]) return 'That finalist has already spelt an envelope.';
        live = { kind: 'r1', level, c, env: null, res: [], last: null }; lastTurn = null; return null;
      }
      case 'r1-env': {
        if (!is('r1')) return 'Call a finalist first.';
        if (live.env) return 'An envelope has already been picked.';
        const env = String(body.env || ''); if (!F.envs[env] || F.r1.taken.indexOf(env) > -1) return 'Pick an envelope that is still there.';
        live.env = env; F.r1.taken.push(env); return save(), null;
      }
      case 'r1-replace': { if (!is('r1') || !live.env) return 'There is no word to replace.'; const id = spare(level); if (!id) return NO_SPARE; F.envs[live.env][live.res.length] = id; return save(), null; }
      case 'r1-mark': {
        if (!is('r1') || !live.env) return 'Pick an envelope first.';
        const id = F.envs[live.env][live.res.length]; live.res.push({ id, ok }); live.last = reveal(id, ok, live.c);
        if (live.res.length >= ENV_WORDS) { F.r1.res[live.c] = live.res; F.r1.env[live.c] = live.env; S.sd.r1 = {}; lastTurn = { level, who: who(level, live.c), big: right(live.res), small: 'of ' + ENV_WORDS + ' words correct', word: live.last }; live = null; return save(), null; }
        return null;
      }
      case 'r1-redo': { if (!F || F.stage !== 'r1') return 'Round 1 is closed.'; const c = String(body.c || ''); if (!F.r1.res[c]) return 'That finalist has no envelope yet.'; delete F.r1.res[c]; delete F.r1.env[c]; S.sd.r1 = {}; return save(), null; }

      /* round 2: quick fire against the clock */
      case 'r2-call': {
        if (!F || F.stage !== 'r2') return 'Round 2 is not open.';
        if (live) return 'A turn is already in progress. Finish it first.';
        const c = person(); if (!c || F.r2ids.indexOf(c) < 0) return 'Choose the contestant coming forward.';
        if (F.r2.res[c]) return 'That contestant has already taken the quick-fire round.';
        /* the words left are shared between those still to come, so words added during the round are used */
        const queue = F.r2.pool.splice(0, Math.max(1, Math.floor(F.r2.pool.length / Math.max(1, F.r2ids.filter((x) => !F.r2.res[x]).length)))); if (!queue.length) return 'There are no round 2 words left. Add more under Words.';
        live = { kind: 'r2', level, c, queue, words: [], ok: 0, phase: 'ready', deadline: 0, left: 0, paused: false, pending: null, last: null }; lastTurn = null; return save(), null;
      }
      case 'r2-start': if (!is('r2') || live.phase !== 'ready') return 'Call a contestant first.'; live.phase = 'open'; live.deadline = Date.now() + R2_MS; return null;
      case 'pause': if (!is('r2') || live.phase !== 'open' || live.paused) return null; live.left = Math.max(0, live.deadline - Date.now()); live.paused = true; return null;
      case 'resume': if (!is('r2') || !live.paused) return null; live.paused = false; live.deadline = Date.now() + live.left; return null;
      case 'r2-mark': {
        if (!is('r2')) return 'No quick-fire turn is in progress.';
        tick();
        if (live.phase === 'ready' || live.paused) return 'The clock is not running.';
        if (live.phase === 'over') {   /* the word being spelt when time ran out can still be counted, once */
          if (!live.pending) return 'Time is up. Save the score.';
          live.words.push({ id: live.pending, ok }); if (ok) live.ok += 1; live.last = reveal(live.pending, ok, live.c); live.pending = null; return null;
        }
        const id = live.queue[live.words.length]; live.words.push({ id, ok }); if (ok) live.ok += 1; live.last = reveal(id, ok, live.c);
        if (live.words.length >= live.queue.length) { const extra = F.r2.pool.splice(0, 10); if (extra.length) { live.queue = live.queue.concat(extra); save(); } else live.phase = 'over'; }
        return null;
      }
      case 'r2-end': if (!is('r2') || live.phase !== 'open') return 'The clock is not running.'; timeUp(); return null;
      case 'r2-save': {
        if (!is('r2') || live.phase !== 'over') return 'Wait for the clock.';
        F.r2.res[live.c] = { ok: live.ok, words: live.words }; S.sd.r2 = {};
        lastTurn = { level, who: who(level, live.c), big: live.ok, small: (live.ok === 1 ? 'word' : 'words') + ' spelt correctly in ' + R2_MS / 1000 + ' seconds', word: null }; live = null; return save(), null;
      }
      case 'r2-redo': { if (!F || F.stage !== 'r2') return 'Round 2 is closed.'; const c = String(body.c || ''); if (!F.r2.res[c]) return 'That contestant has no score yet.'; delete F.r2.res[c]; S.sd.r2 = {}; return save(), null; }

      /* round 3: themes on the buzzers */
      case 'r3-go': if (live) return null; if (!F || F.stage !== 'r3') return 'Round 3 is not open.'; startWord(level); lastTurn = null; return null;
      case 'r3-arm': if (!is('r3') || live.phase !== 'ready') return 'Read the word first.'; live.phase = 'armed'; live.armAt = Date.now() + ARM_MS; return null;
      case 'r3-buzz': {   /* the word master saw who was first (a hand up, or a phone that failed) */
        if (!is('r3') || (live.phase !== 'armed' && live.phase !== 'ready')) return 'The buzzers are not on.';
        const c = person(); if (F.r3ids.indexOf(c) < 0) return 'Choose one of the two finalists.';
        live.phase = 'buzzed'; live.first = c; live.attempt = c; return null;
      }
      case 'r3-replace': { if (!is('r3') || live.phase === 'shown') return 'There is no word to replace.'; const id = spare(level); if (!id) return NO_SPARE; F.r3.words[F.r3.i].id = id; startWord(level); return save(), null; }
      case 'r3-mark': {
        if (!is('r3') || (live.phase !== 'buzzed' && live.phase !== 'pass')) return 'Nobody has buzzed yet.';
        const c = live.attempt; live.spelt = spelt;
        if (ok) { F.r3.scores[c] = (F.r3.scores[c] || 0) + 1; live.result = { c, ok: true }; live.phase = 'shown'; }
        else if (live.phase === 'buzzed') { live.phase = 'pass'; live.attempt = other(F, c); }
        else { live.result = { c: null, ok: false }; live.phase = 'shown'; }
        return null;
      }
      case 'r3-none': if (!is('r3') || (live.phase !== 'armed' && live.phase !== 'pass')) return 'The buzzers are not on.'; live.result = { c: null, ok: false }; live.phase = 'shown'; return null;
      case 'r3-next': {
        if (!is('r3') || live.phase !== 'shown') return 'Finish this word first.';
        const R = F.r3, was = R.words[R.i];
        R.log.push({ id: was.id, theme: was.theme, first: live.first, won: live.result.c }); R.i += 1;
        if (R.i >= R.words.length) {
          const rows = r3Rank(S);
          if (rows.length > 1 && rows[0].score === rows[1].score) { const id = spare(level); if (!id) { R.i -= 1; R.log.pop(); return NO_SPARE; } R.words.push({ id, theme: 'Tie-break' }); }
          else { F.stage = 'done'; live = null; return save(), null; }
        }
        startWord(level); return save(), null;
      }

      case 'publish': { if (live) return 'A turn is already in progress. Finish it first.'; const err = publish(level, body.by); if (err) return err; return save(), null; }
      case 'reset': if (mine) live = null; lastTurn = null; Z().state[level] = freshLevel(); return save(), null;
      default: return 'Unknown action';
    }
  }

  /* ------------------------------------------------------------ HTTP */
  return async function handle(req, res, url, h) {
    const p = url.pathname, send = h.send;
    if (!p.startsWith('/api/bee')) return false;
    Z(); tick();
    const header = () => { let code = ''; try { code = decodeURIComponent(req.headers['x-camp-code'] || ''); } catch (e) {} return h.checkCode(req, code); };
    const refuse = (ok) => send(res, ok === null ? 429 : 403, { error: ok === null ? h.TOO_MANY : 'Wrong access code' });
    const levelOf = (x) => title(x, LEVELS) || 'Junior';

    if (req.method === 'GET') {
      if (p === '/api/bee/screen') return send(res, 200, screenView()), true;
      if (p === '/api/bee/station') {
        const t = String(url.searchParams.get('t') || ''), s = stations.get(t);
        if (!s) return send(res, 200, { gone: true }), true;
        s.seen = Date.now(); return send(res, 200, stationView(t, s)), true;
      }
      if (p === '/api/bee/host') {
        const ok = header(); if (!ok) return refuse(ok), true;
        active = levelOf(url.searchParams.get('level'));
        return send(res, 200, hostView(active)), true;
      }
      return send(res, 404, { error: 'Not found' }), true;
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Not allowed' }), true;
    const body = await h.readBody(req);

    /* a phone asks to be a buzzer: it gets a code to show, and waits to be accepted */
    if (p === '/api/bee/station/hello') {
      const old = stations.get(String(body.t || ''));
      if (old) { old.seen = Date.now(); return send(res, 200, stationView(String(body.t), old)), true; }
      if (Array.from(stations.values()).filter((s) => !s.ok).length >= 40) return send(res, 429, { error: 'Too many devices are waiting to be accepted. Try again in a minute.' }), true;
      const taken = new Set(Array.from(stations.values()).map((s) => s.code)); let code;
      do { code = ''; for (const x of crypto.randomBytes(4)) code += ALPHABET[x % ALPHABET.length]; } while (taken.has(code));
      const t = crypto.randomBytes(16).toString('hex'), s = { id: crypto.randomBytes(4).toString('hex'), code, ok: false, who: '', seen: Date.now() };
      stations.set(t, s);
      return send(res, 200, stationView(t, s)), true;
    }
    if (p === '/api/bee/station/buzz') {
      const t = String(body.t || ''), s = stations.get(t);
      if (!s) return send(res, 200, { gone: true }), true;
      s.seen = Date.now();
      /* the first buzz to arrive once the buzzers are on wins; anything early or late changes nothing */
      if (s.ok && live && live.kind === 'r3' && live.phase === 'armed' && Date.now() >= live.armAt - 60 && St(live.level).final.r3ids.indexOf(s.who) > -1) { live.phase = 'buzzed'; live.first = s.who; live.attempt = s.who; }
      return send(res, 200, stationView(t, s)), true;
    }

    const ok = h.checkCode(req, body.code); if (!ok) return refuse(ok), true;
    const level = levelOf(body.level); active = level;
    if (p === '/api/bee/host') {
      const a = String(body.action || '');
      /* the typist's letters for the word being spelt; letters for an earlier word are dropped */
      if (a === 'letters') { cur(); if (live && live.level === level && spell.key && Number(body.wk) === spell.seq) spell.text = String(body.text || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 45); return send(res, 200, { ok: true, wk: spell.seq }), true; }
      /* show or hide one of the word's details on the audience screen */
      if (a === 'info') {
        const f = String(body.f || ''), id = infoNow(), w = id && live && live.level === level && word(id);
        if (!w || INFO.indexOf(f) < 0 || !w[f]) return send(res, 400, Object.assign(hostView(level), { error: 'There is nothing to show for this word.' })), true;
        const i = info.show.indexOf(f); if (i > -1) info.show.splice(i, 1); else info.show.push(f);
        return send(res, 200, hostView(level)), true;
      }
      const err = act(level, a, body);
      if (err) return send(res, 400, Object.assign(hostView(level), { error: err })), true;
      if (['publish', 'reset', 'final-setup', 'round-close', 'r2-save', 'r3-next'].indexOf(a) > -1) await settle(save());
      return send(res, 200, hostView(level)), true;
    }
    /* the word list: a summary, a download, or the committee's sheet to check and import */
    if (p === '/api/bee/bank') {
      const a = String(body.action || 'summary');
      if (a === 'summary') return send(res, 200, { levels: LEVELS.map((l) => summary(Z().bank, l)) }), true;
      if (a === 'export') return send(res, 200, { csv: toCsv(Z().bank) }), true;
      const sheet = readSheet(body.csv), levels = LEVELS.filter((l) => sheet.words.some((w) => w.level === l));
      const out = { problems: sheet.problems, count: sheet.words.length, levels: levels.map((l) => summary(sheet.words, l)) };
      if (a === 'preview') return send(res, 200, out), true;
      if (a !== 'import') return send(res, 400, { error: 'Unknown action' }), true;
      if (sheet.problems.length || !sheet.words.length) return send(res, 400, Object.assign(out, { error: 'Fix the rows listed, then import again. Nothing was changed.' })), true;
      /* a bee that has started (or has a turn in progress) keeps its words: the sheet may only add to them. Every word already
         in the list must still be there in its stage; new preliminary words go on the end of the board, new round 2 words
         join the quick fire of a final still in round 1 or 2, new spare words are there for the next tie */
      const busy = levels.filter((l) => (live && live.level === l) || ((Object.keys(St(l).pre).length || St(l).final) && !St(l).published));
      const byId = {}; sheet.words.forEach((w) => { byId[w.id] = w; });
      const lost = Z().bank.filter((w) => busy.indexOf(w.level) > -1 && !(byId[w.id] && byId[w.id].stage === w.stage && byId[w.id].group === w.group));
      if (lost.length) return send(res, 409, { error: 'The ' + busy.join(' and ') + ' spelling bee has started, so words can only be added now. Keep every word already in the list in its stage (' + lost.length + (lost.length === 1 ? ' is' : ' are') + ' missing or moved, for example “' + lost[0].word + '”), add the new rows, then import again. Nothing was changed.' }), true;
      const was = new Set(Z().bank.map((w) => w.id));
      Z().bank = Z().bank.filter((w) => levels.indexOf(w.level) < 0).concat(sheet.words);
      levels.forEach((l) => {
        const S = St(l);
        if (busy.indexOf(l) < 0) { S.board = null; S.gone = []; return; }
        /* new quick-fire words join a final that has not finished round 2 */
        if (S.final && (S.final.stage === 'r1' || S.final.stage === 'r2')) S.final.r2.pool = S.final.r2.pool.concat(shuffle(sheet.words.filter((w) => w.level === l && w.stage === 'Round 2' && !was.has(w.id)).map((w) => w.id)));
        if (S.board) { const on = new Set(S.board); S.board = S.board.concat(shuffle(sheet.words.filter((w) => w.level === l && w.stage === 'Preliminary' && !on.has(w.id)).map((w) => w.id))); }
      });
      const db = getDb(); db.activity.unshift({ who: clean(body.by, 60) || 'Officer', what: 'Imported ' + sheet.words.length + ' spelling bee words (' + levels.join(' and ') + ')', when: new Date().toISOString() }); db.activity.length = Math.min(db.activity.length, 300); db.version += 1;
      await settle(save());
      return send(res, 200, Object.assign(out, { imported: true })), true;
    }
    return send(res, 404, { error: 'Not found' }), true;
  };
};
module.exports.ensure = ensure;
module.exports.readSheet = readSheet;
module.exports.summary = summary;
