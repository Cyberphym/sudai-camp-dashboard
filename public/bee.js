/* Spelling bee (server side in spellbee.js). Three pages:
   #/bee on the dashboard       the word master's console (officers): call contestants, see each word, mark it
   /live#/bee                   a finalist's buzzer for round 3: shows a code until the word master accepts it
   /live#/bee/screen            the audience screen for the projector (also #/bee/screen on the dashboard)
   #/bee/typist on the dashboard a second officer types the letters as the contestant spells (the browser's speech
                                recognition can help, in Chrome); the audience screen shows them. They never decide a mark.
   A word is only sent to the console. The audience screen and the buzzers get it after it has been marked.
   Uses the quiz competition's styles (.qz-…) with a few of its own (.bee-…). ES5 on purpose, like camp.js. */
(function () {
  'use strict';
  var C = window.CAMP; if (!C) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var esc = C.esc, toast = C.toast;
  var TKEY = 'sudai-bee-station', LKEY = 'sudai-bee-level';
  var read = function (k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  var keep = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var st = { v: null, at: 0, route: '', poll: null, tick: null, sig: '', busy: false, fetching: false, level: read(LKEY) === 'Senior' ? 'Senior' : 'Junior', tab: 'run', who: '', csv: '', preview: null, armKey: '', armAt: 0, buzzed: '', twk: -1, text: '', sending: false, dirty: false };
  var token = read(TKEY);

  /* ---------------------------------------------------------------- talking to the server */
  var codeHeader = function () { var me = C.me(); return me && me.code ? { 'X-Camp-Code': encodeURIComponent(me.code) } : {}; };
  function json(r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok && !d.station && !d.level) { d.status = r.status; throw d; } return d; }); }
  function post(path, body) { return fetch('api/bee/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(json); }
  function get() {
    if (st.route === 'console') return fetch('api/bee/host?level=' + st.level, { cache: 'no-store', headers: codeHeader() }).then(json);
    if (st.route === 'screen' || st.route === 'typist') return fetch('api/bee/screen', { cache: 'no-store' }).then(json);
    if (!token) return post('station/hello', {});
    return fetch('api/bee/station?t=' + encodeURIComponent(token), { cache: 'no-store' }).then(json).then(function (v) { return v.gone ? post('station/hello', {}) : v; });
  }
  var offline = function (e) { toast(e && e.error ? e.error : 'Could not reach the camp server. Check the connection.'); };
  function take(v) {
    if (!v) return;
    if (v.station && v.station.t && v.station.t !== token) { token = v.station.t; keep(TKEY, token); }
    if (v.error) toast(v.error);
    st.v = v; st.at = Date.now();
    /* the moment the buzzers come on, worked out once for each word from the first answer that mentions it */
    var L = v.live;
    if (L && L.kind === 'r3' && L.phase === 'armed') { var k = L.level + L.n + L.of; if (st.armKey !== k) { st.armKey = k; st.armAt = st.at + L.armIn; } }
    else if (!L || L.kind !== 'r3' || L.phase === 'ready') { st.armKey = ''; st.buzzed = ''; }
    var sig = JSON.stringify(v, function (k, x) { return k === 'left' || k === 'error' || k === 'armIn' ? undefined : x; }) + st.level + st.tab;
    if (sig === st.sig) { tickClock(); return; }
    /* typing in the words tab must not be interrupted by the next answer from the server */
    if (st.route === 'console' && st.tab === 'bank' && st.sig && $('#bb')) { st.sig = sig; return; }
    st.sig = sig; draw();
  }
  function poll() { if (document.hidden || !st.route || st.fetching) return; st.fetching = true; var r = st.route; get().then(function (v) { st.fetching = false; if (st.route === r) take(v); }, function (e) { st.fetching = false; if (e && e.status === 403) { stop(); toast(e.error || 'Sign in again'); } }); }
  function start(route) { if (st.route !== route) { stop(); st.v = null; } st.route = route; if (!st.poll) { st.poll = setInterval(poll, route === 'console' ? 700 : 350); st.tick = setInterval(tickClock, 100); } poll(); }
  function stop() { micOff(); clearInterval(st.poll); clearInterval(st.tick); st.poll = st.tick = null; st.route = ''; st.sig = ''; }
  function host(action, extra) {
    if (st.busy) return Promise.resolve();
    var me = C.me(), body = { code: me && me.code, by: me && me.name, level: st.level, action: action }, k;
    for (k in extra || {}) body[k] = extra[k];
    st.busy = true;
    return post('host', body).then(function (v) { st.busy = false; take(v); return v; }, function (e) { st.busy = false; offline(e); });
  }

  /* ---------------------------------------------------------------- the clock and the buzzer */
  /* the clock runs in the quick-fire round while it is open, and on a preliminary word once the word master has started it */
  var running = function (L) { return L.kind === 'pre' ? !!L.ticking : L.phase === 'open' && !L.paused; };
  var leftMs = function () { var L = st.v && st.v.live; if (!L || !L.left) return 0; return running(L) ? Math.max(0, L.left - (Date.now() - st.at)) : L.left; };
  var armed = function () { var L = st.v && st.v.live; return !!L && L.kind === 'r3' && L.phase === 'armed' && Date.now() >= st.armAt; };
  function tickClock() {
    var L = st.v && st.v.live, n = $('#qz-secs'), bar = $('#qz-bar'), bz = $('#bee-buzz'), on = $('#bee-on');
    if (bz) { var can = armed() && !st.buzzed; bz.disabled = !can; bz.classList.toggle('is-on', can); bz.textContent = st.buzzed ? 'Buzzed' : can ? 'Buzz' : 'Wait'; }
    if (on) on.textContent = armed() ? 'Buzzers on' : 'Get ready…';
    if (!L || !n) return;
    var ms = leftMs(); n.textContent = Math.ceil(ms / 1000);
    if (bar) bar.style.width = (100 * ms / L.total) + '%';
    n.parentNode.classList.toggle('is-low', running(L) && ms < (L.kind === 'pre' ? 5000 : 10000));
    if (running(L) && ms === 0 && Date.now() - st.at > 300) poll();
  }
  var clock = function (L) { return '<div class="qz-clock' + (L.paused ? ' is-paused' : '') + '"><span id="qz-secs"></span><div class="qz-clock__track"><i id="qz-bar"></i></div>' + (L.paused ? '<b>Paused</b>' : '') + '</div>'; };

  /* ---------------------------------------------------------------- pieces shared by the pages */
  var eyebrow = function (t) { return '<p class="qz-eyebrow">' + t + '</p>'; };
  var person = function (p) { return p ? esc(p.name) + (p.zone ? ' <small class="bee-zone">' + esc(p.zone) + '</small>' : '') : ''; };
  var plain = function (p) { return p ? p.name + (p.zone ? ' (' + p.zone + ')' : '') : ''; };
  var marks = function (list, of) { var h = '', i; for (i = 0; i < of; i++) h += '<span class="bee-mark ' + (i < list.length ? (list[i] ? 'is-ok' : 'is-no') : '') + '">' + (i < list.length ? (list[i] ? '✓' : '✗') : i + 1) + '</span>'; return '<div class="bee-marks">' + h + '</div>'; };
  /* the word before this one and its mark; left off the audience screen while a detail of the next word is showing, so nobody reads the detail as belonging to it */
  var quiet = false;
  var lastWord = function (w) { return w && !quiet ? '<p class="qz-verdict ' + (w.ok ? 'is-ok' : 'is-no') + '">' + esc(w.text) + ' · ' + (w.ok ? 'correct' : 'wrong') + (!w.ok && w.spelt ? ' · spelt ' + esc(w.spelt) : '') + '</p>' : ''; };
  /* the letters the typist has for the word being spelt */
  var tiles = function (t) { return t ? '<div class="bee-letters">' + t.split('').map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' : ''; };
  var STAGE = { prelim: 'Preliminary round', r1: 'Final · Round 1', r2: 'Final · Round 2 · Quick fire', r3: 'Final · Round 3 · Buzzers', done: 'Final result', published: 'Final result' };
  function rankList(rows, o) {
    o = o || {};
    if (!rows.length) return '<p class="qz-note">' + (o.empty || 'No scores yet.') + '</p>';
    return '<ol class="qz-rank">' + rows.slice(0, o.max || 100).map(function (r, i) {
      return '<li class="' + (o.medals && r.pos <= 3 ? 'is-m' + r.pos : '') + (o.line && i === o.line - 1 && rows.length > o.line ? ' is-line' : '') + '"><span class="qz-rank__pos">' + r.pos + '</span><span class="qz-rank__zone">' + person(r) + '</span>' + (o.medals ? '' : '<span class="qz-rank__score">' + r.score + '</span>') + '</li>';
    }).join('') + '</ol>';
  }
  function board(L, tap) {
    var out = '', n;
    for (n = 1; n <= L.board.n; n++) { var gone = L.board.gone.indexOf(n) > -1, cur = L.num === n; out += tap && !gone && !L.num ? '<button class="qz-num" data-num="' + n + '">' + n + '</button>' : '<span class="qz-num' + (gone ? ' is-gone' : '') + (cur ? ' is-cur' : '') + '">' + n + '</span>'; }
    return '<div class="bee-board">' + out + '</div>';
  }
  function envelopes(L, tap) {
    return '<div class="bee-envs">' + L.envs.map(function (e) { var cur = L.env === e.name; return tap && !e.gone && !L.env ? '<button class="qz-num" data-env="' + esc(e.name) + '">' + esc(e.name) + '</button>' : '<span class="qz-num' + (cur ? ' is-cur' : e.gone ? ' is-gone' : '') + '">' + esc(e.name) + '</span>'; }).join('') + '</div>';
  }
  var duel = function (L) { return '<ul class="qz-scores bee-duel">' + L.scores.map(function (s) { return '<li class="' + (L.attempt && L.attempt.id === s.who.id ? 'is-turn' : '') + '"><small>' + esc(s.who.name) + (s.who.zone ? ' · ' + esc(s.who.zone) : '') + '</small><b>' + s.score + '</b></li>'; }).join('') + '</ul>'; };

  /* a word's details on the audience screen: only the ones the word master has chosen to show, at the contestant's request */
  var INFO = [['pos', 'Part of speech'], ['origin', 'Origin'], ['note', 'Meaning'], ['use', 'Use in a sentence']];
  function infoBox(i) {
    var h = '';
    INFO.forEach(function (f) { if (i[f[0]]) h += '<div><dt>' + f[1] + '</dt><dd>' + esc(i[f[0]]) + '</dd></div>'; });
    return h ? '<dl class="bee-info">' + h + '</dl>' : '';
  }
  /* what the audience sees; the console shows the same above its controls (tap = the word master can pick the number or envelope) */
  function stage(v, tap) { var box = v.live && v.live.info && !v.live.info.shown; quiet = !!box; var h = stageMain(v, tap); quiet = false; return h + (box ? infoBox(v.live.info) : ''); }
  function stageMain(v, tap) {
    var L = v.live, head = eyebrow(esc(v.level) + ' spelling bee · ' + STAGE[v.stage]), h;
    if (!L) {
      if (v.last) return head + '<div class="qz-big">' + (v.last.who ? '<p>' + person(v.last.who) + '</p>' : '') + (v.last.big === '' ? '' : '<b>' + v.last.big + '</b>') + '<small>' + esc(v.last.small) + '</small>' + lastWord(v.last.word) + '</div>';
      if (v.result) return head + '<h2 class="qz-h">' + (v.published ? 'Final result' : 'The final is over') + '</h2>' + (window.CAMP_GAMES && window.CAMP_GAMES.podium ? window.CAMP_GAMES.podium(v.result.slice(0, 3), { places: 1 }) + (v.result.length > 3 ? '<div class="qz-cols qz-rest">' + rankList(v.result.slice(3), { medals: 1 }) + '</div>' : '') : '<div class="qz-cols">' + rankList(v.result, { medals: 1 }) + '</div>');
      if (v.stage === 'r3') return head + '<h2 class="qz-h">Two finalists, ' + v.r3.themes.length + ' themes, on the buzzers</h2><div class="qz-cols">' + rankList(v.r3.rows) + '</div><p class="qz-note">The word master announces the theme and reads the word. First to buzz spells it.</p>';
      if (v.stage === 'r2') return head + '<h2 class="qz-h">As many words as possible in ' + v.rules.r2 + ' seconds</h2><div class="qz-cols">' + rankList(v.r2.rows, { line: 2, empty: 'Waiting for the first contestant.' }) + '</div><p class="qz-note">The best two go to round 3.</p>';
      if (v.stage === 'r1') return head + '<h2 class="qz-h">An envelope of ' + v.rules.env + ' words each</h2><div class="qz-cols">' + rankList(v.r1.rows, { line: v.rules.keep, empty: 'Waiting for the first finalist.' }) + '</div><p class="qz-note">The best ' + v.rules.keep + ' go to round 2.</p>';
      return head + '<h2 class="qz-h">' + (v.prelim.rows.length ? 'Standings after ' + v.prelim.rows.length + (v.prelim.rows.length === 1 ? ' contestant' : ' contestants') : 'Waiting for the first contestant') + '</h2>' +
        (v.prelim.rows.length ? '<div class="qz-cols">' + rankList(v.prelim.rows, { max: 12, line: v.prelim.places }) + '</div>' : '') + '<p class="qz-note">Each contestant picks ' + v.rules.pre + ' numbers and spells the word behind each, with ' + v.rules.preSecs + ' seconds for a word. The top ' + v.rules.finalists + ' go to the final.</p>';
    }
    if (L.kind === 'pre') {
      h = head + '<div class="qz-runhead"><h2 class="qz-h">' + person(L.who) + '</h2>' + marks(L.marks, L.of) + '</div>';
      if (L.phase !== 'pick') h += L.up ? '<p class="qz-verdict is-no">Time is up</p>' : L.ticking ? clock(L) : '<p class="qz-note">' + v.rules.preSecs + ' seconds to spell the word, from when the word master starts the clock.</p>';
      return h + (L.phase === 'pick' ? '<p class="qz-note">Word ' + L.n + ' of ' + L.of + ': pick a number.</p>' + lastWord(L.last) + board(L, tap) : (L.letters ? '<p class="qz-note">Number ' + L.num + ' · word ' + L.n + ' of ' + L.of + '</p><div class="qz-big">' + tiles(L.letters) + '</div>' : '<div class="qz-big"><p>Number</p><b>' + L.num + '</b><small>Word ' + L.n + ' of ' + L.of + '</small></div>'));
    }
    if (L.kind === 'sd') {
      return eyebrow(esc(v.level) + ' spelling bee · Tie-break') + '<h2 class="qz-h">' + person(L.who) + '</h2><p class="qz-note">One word each. It repeats until the contestants are apart.</p>' + lastWord(L.last) + tiles(L.letters) +
        '<ul class="qz-sd">' + L.list.map(function (x) { return '<li class="' + (x.ok == null ? (x.who.id === L.who.id ? 'is-in' : '') : x.ok ? 'is-ok' : 'is-no') + '">' + esc(x.who.name) + '<small>' + (x.ok == null ? (x.who.id === L.who.id ? 'Spelling…' : '') : x.ok ? 'Correct' : 'Wrong') + '</small></li>'; }).join('') + '</ul>';
    }
    if (L.kind === 'r1') {
      h = head + '<div class="qz-runhead"><h2 class="qz-h">' + person(L.who) + '</h2>' + marks(L.marks, L.of) + '</div>';
      return h + (L.phase === 'pick' ? '<p class="qz-note">Pick an envelope.</p>' + envelopes(L, tap) : (L.letters ? '<p class="qz-note">Envelope ' + esc(L.env) + ' · word ' + Math.min(L.n, L.of) + ' of ' + L.of + '</p><div class="qz-big">' + tiles(L.letters) + '</div>' : '<div class="qz-big"><p>Envelope ' + esc(L.env) + '</p><b>' + Math.min(L.n, L.of) + '</b><small>Word ' + Math.min(L.n, L.of) + ' of ' + L.of + '</small>' + lastWord(L.last) + '</div>'));
    }
    if (L.kind === 'r2') {
      h = head + '<div class="qz-runhead"><h2 class="qz-h">' + person(L.who) + '</h2><div class="qz-score"><small>Correct</small><b>' + L.score + '</b></div></div>';
      if (L.phase === 'ready') return h + '<div class="qz-big"><p>Get ready</p><b>' + v.rules.r2 + '</b><small>seconds to spell as many words as possible</small></div>';
      if (L.phase === 'over') return h + '<div class="qz-big"><p>Time is up</p><b>' + L.score + '</b><small>' + (L.score === 1 ? 'word' : 'words') + ' spelt correctly</small>' + lastWord(L.last) + '</div>';
      return h + clock(L) + '<div class="qz-big"><p>Word ' + L.n + '</p>' + (L.letters ? tiles(L.letters) : lastWord(L.last)) + '</div>';
    }
    h = eyebrow(esc(v.level) + ' spelling bee · ' + STAGE.r3 + ' · Word ' + L.n + ' of ' + L.of) + '<p class="qz-note">Theme</p><h2 class="qz-h bee-theme">' + esc(L.theme) + '</h2>';
    var mid = L.phase === 'ready' ? '<p>Listen for the word</p>' : L.phase === 'armed' ? '<p id="bee-on">Get ready…</p>' : L.phase === 'buzzed' ? '<p>' + esc(L.first.name) + ' buzzed first</p>' + (tiles(L.letters) || '<small>Spelling…</small>') : L.phase === 'pass' ? '<p>Over to ' + esc(L.attempt.name) + '</p>' + (tiles(L.letters) || '<small>' + esc(L.first ? L.first.name : '') + ' did not get it</small>')
      : '<p>' + (L.result.ok ? 'Correct: a point for ' + esc(L.result.who.name) : 'No point') + '</p>' + (L.word ? '<b class="bee-reveal">' + esc(L.word.text) + '</b>' : '') + (!L.result.ok && L.spelt ? '<small>Spelt ' + esc(L.spelt) + '</small>' : '');
    return h + '<div class="qz-big">' + mid + '</div>' + duel(L);
  }

  /* ---------------------------------------------------------------- audience screen */
  function drawScreen(el, v) { el.innerHTML = '<div class="qz-stage" id="qz-stage">' + stage(v) + '</div>'; }

  /* ---------------------------------------------------------------- the typist */
  /* Speech recognition (Chrome): what it hears is turned into letters and added to the box, where the typist corrects it.
     It hears letter names as words ("see" for C, "are" for R), and often a run of letters as one word. */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = { on: false, rec: null, base: '', lang: 'en-NG' };
  var NAMES = { a: 'A', ay: 'A', eh: 'A', hey: 'A', b: 'B', be: 'B', bee: 'B', c: 'C', see: 'C', sea: 'C', d: 'D', dee: 'D', e: 'E', f: 'F', ef: 'F', eff: 'F', g: 'G', gee: 'G', h: 'H', aitch: 'H', age: 'H', i: 'I', eye: 'I', j: 'J', jay: 'J', k: 'K', kay: 'K',
    l: 'L', el: 'L', ell: 'L', elle: 'L', m: 'M', em: 'M', n: 'N', en: 'N', and: 'N', o: 'O', oh: 'O', owe: 'O', p: 'P', pee: 'P', pea: 'P', q: 'Q', queue: 'Q', cue: 'Q', r: 'R', ar: 'R', are: 'R', s: 'S', es: 'S', ess: 'S', t: 'T', tee: 'T', tea: 'T',
    u: 'U', you: 'U', v: 'V', vee: 'V', w: 'W', x: 'X', ex: 'X', y: 'Y', why: 'Y', z: 'Z', zed: 'Z', zee: 'Z' };
  function toLetters(t) {
    var out = '', dbl = false;
    String(t).toLowerCase().replace(/double[ -]?(you|u)\b/g, ' w ').replace(/[^a-z]+/g, ' ').split(' ').forEach(function (w) {
      if (!w || w === 'capital') return;
      if (w === 'double') { dbl = true; return; }
      var l = NAMES[w] || w.toUpperCase(); out += dbl ? l + l : l; dbl = false;
    });
    return out;
  }
  function push() {
    if (st.sending) { st.dirty = true; return; }
    var v = st.v, me = C.me(); if (!v || !v.live) return;
    var done = function () { st.sending = false; if (st.dirty) { st.dirty = false; push(); } };
    st.sending = true; post('host', { code: me && me.code, level: v.level, action: 'letters', text: st.text, wk: st.twk }).then(done, done);
  }
  var HINT = '<p class="bee-type__hint">The letters appear here, and on the audience screen, as you type.</p>';
  function setText(t) {
    st.text = String(t).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 45);
    var inp = $('#bt-in'), pv = $('#bt-pv'); if (inp && inp.value !== st.text) inp.value = st.text;
    if (pv) pv.innerHTML = tiles(st.text) || HINT;
    push();
  }
  function micBtn() { var b = $('#bt-mic'); if (b) { b.textContent = mic.on ? 'Microphone assist is on: turn off' : 'Turn on microphone assist'; b.classList.toggle('btn--primary', mic.on); b.classList.toggle('btn--quiet', !mic.on); } }
  function micListen() {
    var r = new SR(); r.lang = mic.lang; r.continuous = true; r.interimResults = true; mic.rec = r; mic.base = st.text;
    r.onresult = function (e) {
      if (mic.rec !== r) return;
      var fin = '', inter = '', i;
      for (i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) fin += ' ' + e.results[i][0].transcript; else inter += ' ' + e.results[i][0].transcript; }
      if (!(st.v && st.v.live && st.v.live.spell)) return;   /* nobody is spelling: ignore the talking in between */
      mic.base += toLetters(fin); setText(mic.base + toLetters(inter));
    };
    r.onerror = function (e) {
      if (mic.rec !== r) return;
      if (e.error === 'language-not-supported' && mic.lang !== 'en-GB') { mic.lang = 'en-GB'; return; }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') { micOff(); toast(e.error === 'audio-capture' ? 'No microphone was found on this device.' : 'The microphone is blocked for this page. Allow it in the browser, then try again.'); }
      else if (e.error === 'network') { micOff(); toast('Microphone assist needs the internet. Carry on typing.'); }
    };
    r.onend = function () { if (mic.on && mic.rec === r) { try { micListen(); } catch (x) { micOff(); } } };   /* the browser stops listening after a pause: start again */
    r.start();
  }
  function micDrop() { var r = mic.rec; mic.rec = null; if (r) { try { r.abort(); } catch (e) {} } }
  function micOff() { mic.on = false; micDrop(); micBtn(); }
  /* after the typist edits the box, or a new word starts: forget what was half heard and listen afresh */
  function micFresh() { if (!mic.on) return; micDrop(); try { micListen(); } catch (e) { micOff(); } }
  function drawTypist(el, v) {
    var L = v.live, wk = L ? L.wk : 0, on = !!(L && L.spell), inp = $('#bt-in', el);
    if (!inp) {
      el.innerHTML = '<section class="card"><div class="card__body"><div class="stack bee-type"><p class="bee-type__who" id="bt-who"></p>' +
        '<input class="input bee-type__in" id="bt-in" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" maxlength="45" aria-label="Letters as the contestant spells">' +
        '<div class="bee-type__pv" id="bt-pv"></div><div class="bee-type__row"><button class="btn btn--quiet" id="bt-clear">Clear the letters</button>' + (SR ? '<button class="btn btn--quiet" id="bt-mic"></button>' : '') + '</div>' +
        '<p class="qz-hint">Type each letter as the contestant says it. The audience screen shows the letters at once. They are for the audience only: the word master’s Correct or Wrong is the result. The box clears by itself for the next word.</p>' +
        '<p class="qz-hint">' + (SR ? 'Microphone assist listens through this device and adds the letters it hears; correct them as you go. It needs the internet, sends the sound to the browser’s speech service, and mishears letters that sound alike (B, D, E, P, T; M, N), so keep watching the box.' : 'Microphone assist is not available in this browser. It works in Chrome.') + '</p></div></div></section>';
      inp = $('#bt-in', el); st.twk = -1;
      inp.addEventListener('input', function () { setText(inp.value); mic.base = st.text; micFresh(); });
      $('#bt-clear', el).addEventListener('click', function () { setText(''); mic.base = ''; micFresh(); inp.focus(); });
      var mb = $('#bt-mic', el); if (mb) mb.addEventListener('click', function () { if (mic.on) { micOff(); return; } mic.on = true; try { micListen(); } catch (e) { micOff(); toast('Could not start the microphone.'); } micBtn(); inp.focus(); });
      micBtn();
    }
    if (st.twk !== wk) { st.twk = wk; st.text = ''; inp.value = ''; mic.base = ''; micFresh(); $('#bt-pv', el).innerHTML = HINT; }
    var was = inp.disabled; inp.disabled = !on; if (on && was) inp.focus();
    var name = L && (L.kind === 'r3' ? L.attempt : L.who);
    $('#bt-who', el).innerHTML = on ? '<b>' + person(name) + '</b> is spelling' : L ? 'Wait for the next word' + (name ? ': ' + esc(name.name) : '') : 'No turn in progress. The box opens when a contestant has a word to spell.';
  }

  /* ---------------------------------------------------------------- a finalist's buzzer */
  function buzz() {
    if (st.buzzed || !armed()) return;
    st.buzzed = st.armKey; tickClock(); try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
    post('station/buzz', { t: token }).then(function (v) { if (v.gone) { token = ''; poll(); } else take(v); }, offline);
  }
  function drawStation(el, v) {
    var s = v.station || {}, L = v.live, me = s.who, h;
    if (!s.ok) h = '<div class="qz-big"><p>Buzzer code</p><b class="qz-code">' + esc(s.code || '····') + '</b><small>Tell the word master this code. The buzzer works once it has been accepted.</small></div>';
    else if (!me) h = eyebrow('Spelling bee') + '<div class="qz-big"><p>Buzzer ' + esc(s.code) + ' is ready</p><small>Waiting for the word master to give it to a finalist.</small></div>';
    else if (!L || !L.mine) h = eyebrow(esc(v.level) + ' spelling bee') + '<div class="qz-big"><p>' + esc(me.name) + '</p><small>This is your buzzer. Wait for round 3.</small></div>';
    else {
      var mine = function (p) { return p && p.id === me.id; };
      var msg = L.phase === 'ready' ? 'Listen for the word' : L.phase === 'armed' ? 'Buzz if you can spell it' : L.phase === 'buzzed' ? (mine(L.first) ? 'You buzzed first. Spell the word.' : esc(L.first.name) + ' buzzed first') : L.phase === 'pass' ? (mine(L.attempt) ? 'Your turn. Spell the word.' : 'Over to ' + esc(L.attempt.name))
        : (L.result.ok ? (mine(L.result.who) ? 'Correct: a point for you' : 'A point for ' + esc(L.result.who.name)) : 'No point') + (L.word ? ' · ' + esc(L.word.text) : '');
      h = eyebrow('Word ' + L.n + ' of ' + L.of + ' · ' + esc(me.name)) + '<p class="qz-note">Theme</p><h2 class="qz-h bee-theme">' + esc(L.theme) + '</h2><p class="bee-msg' + ((L.phase === 'buzzed' && mine(L.first)) || (L.phase === 'pass' && mine(L.attempt)) ? ' is-me' : '') + '">' + msg + '</p>' +
        (L.phase === 'ready' || L.phase === 'armed' ? '<button class="bee-buzz" id="bee-buzz" disabled>Wait</button>' : '<div class="bee-buzz is-off">' + (L.phase === 'shown' ? 'Next word soon' : mine(L.attempt) ? 'Spell' : 'Wait') + '</div>') + duel(L);
    }
    el.innerHTML = '<div class="qz-stage qz-stage--station" id="qz-stage">' + h + '</div>';
    var b = $('#bee-buzz', el); if (b) { b.addEventListener('touchstart', function (e) { e.preventDefault(); buzz(); }); b.addEventListener('mousedown', buzz); b.addEventListener('click', buzz); }
  }

  /* ---------------------------------------------------------------- word master's console */
  var liveBase = function () { return C.mode() === 'server' ? location.origin + location.pathname.replace(/[^/]*$/, '') + 'live' : 'live.html'; };
  function copy(text, done) { var ok = function () { toast(done); }; try { navigator.clipboard.writeText(text).then(ok, function () { toast(text); }); } catch (e) { toast(text); } }
  var btn = function (a, label, o) { o = o || {}; return '<button class="btn ' + (o.primary ? 'btn--primary' : 'btn--quiet') + '" data-a="' + a + '"' + (o.c ? ' data-c="' + esc(o.c) + '"' : '') + (o.confirm ? ' data-confirm="' + esc(o.confirm) + '"' : '') + (o.off ? ' disabled' : '') + '>' + label + '</button>'; };
  /* the word, for the word master only, with the two marking buttons when a spelling is being judged */
  function wordCard(L, a, title, wrong) {
    if (!L.word) return '';
    var w = L.word, on = L.info && L.info.shown ? L.info.shown : [], rows = '';
    if (w.say) rows += '<div><dt>Pronunciation</dt><dd>' + esc(w.say) + '</dd></div>';
    INFO.forEach(function (f) {
      if (!w[f[0]]) return;
      var is = on.indexOf(f[0]) > -1;
      rows += '<div' + (is ? ' class="is-on"' : '') + '><dt>' + f[1] + '</dt><dd>' + esc(w[f[0]]) + '</dd>' + (L.info ? '<button class="btn ' + (is ? 'btn--primary' : 'btn--quiet') + '" data-a="info" data-f="' + f[0] + '">' + (is ? 'On the screen: hide' : 'Show on the screen') + '</button>' : '') + '</div>';
    });
    return '<div class="bee-word"><small>' + title + '</small><b>' + esc(w.text) + '</b>' + (rows ? '<dl class="bee-facts">' + rows + '</dl><p class="bee-factnote">The audience sees a detail only after you select Show on the screen, when the contestant asks for it. The word itself is blanked out of the meaning and the sentence.</p>' : '') +
      (a ? '<div class="bee-judge"><button class="bee-yes" data-a="' + a + '" data-ok="1">Correct</button><button class="bee-no" data-a="' + a + '" data-ok="0">' + (wrong || 'Wrong') + '</button></div>' : '') + '</div>';
  }
  var pickOne = function (list, label) { if (list.length && !list.some(function (p) { return p.id === st.who; })) st.who = ''; return '<span class="qz-pick">' + C.sel('bee-who', list.map(function (p) { return [p.id, plain(p)]; }), st.who, label) + '</span>'; };
  var FOR_YOU = 'For the word master only';
  function controls(v) {
    var L = v.live, h = '', note = '', card = '', lv = v.level;
    if (v.busy) return '<p class="qz-warn">The ' + esc(v.busy) + ' spelling bee has a turn in progress. Switch to ' + esc(v.busy) + ' to carry on, or finish it first.</p>';
    if (L && L.kind === 'pre') {
      if (L.phase === 'pick') { note = esc(L.who.name) + ' calls out a number: select it on the board above.'; h = btn('cancel', 'Stop this turn', { confirm: 'Stop ' + L.who.name + '’s turn? Words already marked are kept, and the contestant can be called again.' }); }
      else { card = wordCard(L, 'pre-mark', FOR_YOU + ' · number ' + L.num); if (L.up) note = 'Time is up. Mark the word: Wrong, unless the spelling was finished in time.'; h = (L.ticking || L.up ? '' : btn('pre-clock', 'Read the word, then start the clock (' + v.rules.preSecs + ' seconds)', { primary: 1 })) + btn('pre-replace', 'Replace this word', { confirm: 'Take this word out and let ' + L.who.name + ' pick another number? Use this if the word was read wrongly or is faulty.' }); }
    } else if (L && L.kind === 'sd') { card = wordCard(L, 'sd-mark', FOR_YOU + ' · tie-break word for ' + esc(L.who.name)); h = btn('sd-replace', 'Replace this word') + btn('cancel', 'Cancel the tie-break'); }
    else if (L && L.kind === 'r1') {
      if (L.phase === 'pick') { note = esc(L.who.name) + ' picks an envelope: select it above.'; h = btn('cancel', 'Stop this turn'); }
      else { card = wordCard(L, 'r1-mark', FOR_YOU + ' · envelope ' + esc(L.env) + ' · word ' + L.n + ' of ' + L.of); h = btn('r1-replace', 'Replace this word') + btn('cancel', 'Stop this turn', { confirm: 'Stop this turn? The envelope is used up, and ' + L.who.name + ' picks another when called again.' }); }
    } else if (L && L.kind === 'r2') {
      if (L.phase === 'ready') { card = wordCard(L, '', FOR_YOU + ' · first word'); h = btn('r2-start', 'Start the clock', { primary: 1 }) + btn('cancel', 'Stop this turn'); }
      else if (L.phase === 'open') { card = wordCard(L, 'r2-mark', FOR_YOU + ' · word ' + L.n, 'Wrong or pass'); h = (L.paused ? btn('resume', 'Resume the clock', { primary: 1 }) : btn('pause', 'Pause the clock')) + btn('r2-end', 'End the turn now', { confirm: 'End ' + L.who.name + '’s turn now? The score so far is kept.' }); }
      else { card = L.pending ? wordCard(L, 'r2-mark', 'The word being spelt when time ran out: count it?', 'Not in time, or wrong') : ''; h = btn('r2-save', 'Save the score: ' + L.score, { primary: 1 }) + btn('cancel', 'Cancel this turn', { confirm: 'Cancel this turn? No score is kept and ' + L.who.name + ' goes again with new words.' }); }
    } else if (L) {
      var names = L.scores.map(function (s) { return s.who; }), noBuzzer = L.scores.filter(function (s) { return !s.buzzer; }).map(function (s) { return s.who.name; });
      var manual = names.map(function (p) { return btn('r3-buzz', esc(p.name) + ' was first', { c: p.id }); }).join('');
      if (L.phase === 'ready') { card = wordCard(L, '', FOR_YOU + ' · announce the theme, read the word, then switch the buzzers on'); h = btn('r3-arm', 'Switch the buzzers on', { primary: 1 }) + btn('r3-replace', 'Replace this word'); if (noBuzzer.length) note = 'No buzzer connected for ' + noBuzzer.map(esc).join(' and ') + ' (see Buzzers). You can still say who was first below once the buzzers are on.'; }
      else if (L.phase === 'armed') { card = wordCard(L, '', FOR_YOU); h = manual + btn('r3-none', 'Nobody buzzed'); note = 'Waiting for a buzz. If a phone fails, select who was first.'; }
      else if (L.phase === 'buzzed' || L.phase === 'pass') { card = wordCard(L, 'r3-mark', FOR_YOU + ' · ' + esc(L.attempt.name) + ' is spelling'); h = L.phase === 'pass' ? btn('r3-none', esc(L.attempt.name) + ' does not try') : ''; }
      else h = btn('r3-next', L.n < L.of ? 'Next word' : 'Finish', { primary: 1 });
    } else {
      var tie = v.tie ? '<p class="qz-warn"><b>' + v.tie.who.map(function (p) { return esc(p.name); }).join(', ') + '</b> are level on the last place in ' + (v.tie.stage === 'prelim' ? 'the final' : v.tie.stage === 'r1' ? 'round 2' : 'round 3') + '. A tie-break decides it: one spare word each, until they are apart.</p>' : '';
      var sd = btn('sd-start', 'Start the tie-break', { primary: 1 });
      /* closing round 1 or 2: allowed before everyone has had a turn, once enough have for the next round */
      var closeBtn = function (r, n, need, goes) {
        var left = r.todo.map(function (p) { return p.name; });
        return btn('round-close', 'Close round ' + n, { primary: !left.length, off: r.rows.length < need, confirm: 'Close round ' + n + '? ' + goes + (left.length ? ' ' + (left.length > 1 ? left.slice(0, -1).join(', ') + ' and ' : '') + left[left.length - 1] + (left.length === 1 ? ' has' : ' have') + ' not had a turn and will go out.' : '') });
      };
      if (v.stage === 'prelim') {
        var todo = v.people.filter(function (p) { return p.words < v.rules.pre; });
        h = pickOne(todo, 'Choose the contestant…') + btn('pre-call', 'Call this contestant', { primary: !v.tie, off: !todo.length }) +
          (v.tie ? sd : btn('final-setup', 'Set up the final', { off: v.prelim.rows.length < 2, confirm: 'Close the preliminary round and set up the final for the top ' + v.prelim.places + '? No more preliminary turns can be taken after this.' }));
        note = v.people.length ? v.prelim.rows.length + ' of ' + v.people.length + ' contestants have spelt their ' + v.rules.pre + ' words.' : 'No contestants yet. Add each zone’s representative to the ' + esc(lv) + ' Spelling Bee under Competitions, or accept them from Zone submissions.';
      } else if (v.stage === 'r1') {
        h = (v.r1.todo.length ? pickOne(v.r1.todo, 'Choose the finalist…') + btn('r1-call', 'Call this finalist', { primary: !v.tie }) : '') + (v.tie ? sd : closeBtn(v.r1, 1, Math.min(v.rules.keep, v.r1.rows.length + v.r1.todo.length), 'The best ' + v.rules.keep + ' go to the quick-fire round.'));
        if (!v.r1.rows.length) h += btn('final-undo', 'Undo the final set-up', { confirm: 'Go back to the preliminary round? Nothing has been spelt in the final yet.' });
      } else if (v.stage === 'r2') h = (v.r2.todo.length ? pickOne(v.r2.todo, 'Choose the contestant…') + btn('r2-call', 'Call this contestant', { primary: !v.tie }) : '') + (v.tie ? sd : closeBtn(v.r2, 2, Math.min(2, v.r2.rows.length + v.r2.todo.length), 'The best two go to the buzzers.'));
      else if (v.stage === 'r3') { h = btn('r3-go', v.r3.n ? 'Continue round 3' : 'Start round 3', { primary: 1 }); note = 'Give each of the two finalists a buzzer first, under Buzzers.'; }
      else if (v.stage === 'done') h = btn('publish', 'Publish the result', { primary: 1, confirm: 'Put the ' + lv + ' Spelling Bee result into the medal table? The competition is marked as completed.' });
      else note = 'The result is in the medal table. <a href="#/competition/' + (v.comp ? v.comp.id : '') + '"><u>See the competition</u></a>';
      h = tie + h;
    }
    return card + '<div class="qz-ctl">' + h + '<button class="btn btn--quiet" id="qz-full">Full screen</button></div>' + (note ? '<p class="qz-ctlnote">' + note + '</p>' : '');
  }
  var spelt = function (ws) { return (ws || []).map(function (w) { return '<span class="' + (w.ok ? 'qz-yes' : 'qz-nope') + '">' + esc(w.text) + '</span>'; }).join(', '); };
  function roundCard(titleText, tagText, cols, rows, line) {
    return '<section class="card qz-card"><div class="card__head"><h2>' + titleText + '</h2><span class="tag tag--plain">' + tagText + '</span></div>' +
      (rows.length ? '<div class="table-wrap"><table><thead><tr>' + cols.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r, i) { return '<tr' + (line && i === line - 1 && rows.length > line ? ' class="qz-cut"' : '') + '>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty"><b>Nothing yet</b>Scores appear here as contestants take their turn.</div>') + '</section>';
  }
  function runTab(v) {
    var h = '<div class="qz-stage" id="qz-stage">' + stage(v, true) + '</div>' + controls(v), redo = function (a, r, open) { return open ? '<button class="btn btn--sm btn--quiet" data-redo="' + a + '" data-c="' + esc(r.id) + '" data-name="' + esc(r.name) + '">Spell again</button>' : ''; };
    var nameCell = function (r, out) { return esc(r.name) + (r.zone ? '<br><small>' + esc(r.zone) + '</small>' : '') + (out ? ' <span class="tag tag--plain">Out</span>' : ''); };
    if (v.result) h += roundCard('Final result', v.published ? 'Published' : 'Not published yet', ['Place', 'Contestant'], v.result.map(function (r) { return [C.ord(r.pos), nameCell(r)]; }));
    if (v.r3) h += roundCard('Round 3: buzzers', v.stage === 'r3' ? 'Word ' + Math.min(v.r3.n + 1, v.r3.of) + ' of ' + v.r3.of : 'Finished', ['Place', 'Contestant', 'Points'], v.r3.rows.map(function (r) { return [C.ord(r.pos), nameCell(r), '<b>' + r.score + '</b>']; }));
    if (v.r2) h += roundCard('Round 2: quick fire', v.r2.done ? 'Closed' : v.r2.rows.length + ' of ' + (v.r2.rows.length + v.r2.todo.length) + ' done', ['Place', 'Contestant', 'Correct', 'Words', ''], v.r2.rows.map(function (r) { return [C.ord(r.pos), nameCell(r, v.r2.out.indexOf(r.id) > -1), '<b>' + r.score + '</b> of ' + r.tried, spelt(r.words), redo('r2-redo', r, !v.r2.done)]; }), 2);
    if (v.r1) h += roundCard('Round 1: envelopes', v.r1.done ? 'Closed' : v.r1.rows.length + ' of ' + (v.r1.rows.length + v.r1.todo.length) + ' done', ['Place', 'Contestant', 'Correct', 'Words', ''], v.r1.rows.map(function (r) { return [C.ord(r.pos), nameCell(r, v.r1.out.indexOf(r.id) > -1), '<b>' + r.score + '</b>', spelt(r.words), redo('r1-redo', r, !v.r1.done)]; }), v.rules.keep);
    h += roundCard('Preliminary round', v.prelim.rows.length + ' of ' + v.people.length + ' contestants', ['Place', 'Contestant', 'Correct', 'Words', ''], v.prelim.rows.map(function (r) { return [C.ord(r.pos), nameCell(r) + (v.prelim.through.indexOf(r.id) > -1 ? ' <span class="tag tag--good">Final</span>' : ''), '<b>' + r.score + '</b>', spelt(r.words), redo('pre-redo', r, v.stage === 'prelim')]; }), v.prelim.places);
    return h + '<p class="qz-reset"><button class="btn btn--sm btn--quiet" data-a="reset" data-confirm="Clear every ' + esc(v.level) + ' turn, the final and the scores, for example after a rehearsal? The words stay. A result already published stays in the competition until an officer changes it there.">Reset the ' + esc(v.level) + ' spelling bee</button></p>';
  }
  function buzzersTab(v) {
    var base = liveBase();
    return '<section class="card qz-card"><div class="card__head"><h2>Links to open</h2></div><div class="card__body"><div class="stack">' +
      '<p><b>Buzzers:</b> on each of the two finalists’ phones open the link below. It shows a 4-character code; accept that code here and choose whose buzzer it is.</p><div class="qz-link"><input class="input" readonly value="' + esc(base + '#/bee') + '"><button class="btn btn--sm" data-copy="' + esc(base + '#/bee') + '">Copy</button></div>' +
      '<p><b>Typist:</b> a second officer opens the dashboard on another device, signs in and goes to <a href="#/bee/typist"><u>the typist page</u></a> to type the letters as each contestant spells. The audience screen shows them.</p>' +
      '<p><b>Audience screen:</b> open this on the laptop connected to the projector. It never shows a word before it has been marked.</p><div class="qz-link"><input class="input" readonly value="' + esc(base + '#/bee/screen') + '"><button class="btn btn--sm" data-copy="' + esc(base + '#/bee/screen') + '">Copy</button></div></div></div></section>' +
      '<section class="card qz-card"><div class="card__head"><h2>Buzzers</h2><span class="tag tag--plain">' + v.stations.filter(function (s) { return s.ok; }).length + ' accepted</span></div>' +
      (v.stations.length ? '<div class="table-wrap"><table><thead><tr><th>Code</th><th>Status</th><th>Finalist</th><th></th></tr></thead><tbody>' + v.stations.map(function (s) {
        return '<tr><td><b class="qz-scode">' + esc(s.code) + '</b></td><td>' + (s.ok ? '<span class="tag tag--' + (s.on ? 'good' : 'bad') + '">' + (s.on ? 'Connected' : 'Not responding') + '</span>' : '<span class="tag tag--warn">Waiting to be accepted</span>') + '</td>' +
          '<td>' + (s.ok ? '<select class="input qz-szone" data-swho="' + s.id + '"><option value="">Nobody yet</option>' + v.finalists.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === s.who ? ' selected' : '') + '>' + esc(plain(p)) + '</option>'; }).join('') + '</select>' : '') + '</td>' +
          '<td class="qz-acts">' + (s.ok ? '' : '<button class="btn btn--sm btn--primary" data-accept="' + s.id + '">Accept</button> ') + '<button class="btn btn--sm btn--quiet" data-sremove="' + s.id + '">Remove</button></td></tr>'; }).join('') + '</tbody></table></div>'
        : '<div class="empty"><b>No buzzers yet</b>Open the buzzer link on a phone and its code appears here.</div>') +
      '<div class="card__body"><p class="qz-hint">Buzzers are only used in round 3. ' + (v.finalists.length ? '' : 'The finalists appear in the list once the final has been set up. ') + 'If a phone fails during the round, the word master can say who was first on the console instead.</p></div></section>';
  }
  function bankTab(v) {
    var b = v.bank, p = st.preview, line = function (l) { return l.prelim + ' preliminary, ' + l.r1 + ' round 1, ' + l.r2 + ' round 2, ' + l.r3 + ' round 3, ' + l.spare + ' spare'; };
    return '<div id="bb"><section class="card qz-card"><div class="card__head"><h2>' + esc(v.level) + ' words</h2><span class="tag tag--plain">' + b.total + ' in all</span></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Stage</th><th>Words</th><th>Used for</th></tr></thead><tbody>' +
      '<tr><td>Preliminary</td><td>' + b.prelim + '</td><td>One behind each number on the board; every contestant spells ' + v.rules.pre + '</td></tr>' +
      '<tr><td>Round 1</td><td>' + b.r1 + '</td><td>' + b.envelopes.length + ' envelopes: ' + (b.envelopes.map(function (e) { return esc(e.name) + ' (' + e.n + ')'; }).join(', ') || 'none') + '</td></tr>' +
      '<tr><td>Round 2</td><td>' + b.r2 + '</td><td>Quick fire, shared out between the ' + v.rules.keep + ' contestants</td></tr>' +
      '<tr><td>Round 3</td><td>' + b.r3 + '</td><td>' + b.themes.length + ' themes: ' + (b.themes.map(function (e) { return esc(e.name) + ' (' + e.n + ')'; }).join(', ') || 'none') + '</td></tr>' +
      '<tr><td>Spare</td><td>' + b.spare + '</td><td>Tie-breaks and replacing a faulty word</td></tr></tbody></table></div>' +
      (b.short.length ? '<div class="card__body">' + b.short.map(function (s) { return '<p class="qz-warn">' + esc(s) + '</p>'; }).join('') + '</div>' : '') + '</section>' +
      '<section class="card qz-card"><div class="card__head"><h2>Replace the words</h2></div><div class="card__body"><div class="stack">' +
      '<p>Import the spelling bee committee’s sheet. It replaces every word of the levels in the sheet (Junior, Senior or both). Columns: Level, Stage (Preliminary, Round 1, Round 2, Round 3 or Spare), Group (the envelope for Round 1, the theme for Round 3, empty otherwise), Word, and Meaning if the word master wants one to read out.</p>' +
      '<label class="btn btn--quiet" style="cursor:pointer">Choose a spreadsheet file (.csv)<input type="file" id="bb-file" accept=".csv,text/csv,text/plain" hidden></label>' +
      '<textarea class="input qz-csv" id="bb-csv" rows="5" placeholder="…or copy the rows in Excel or Google Sheets, heading row included, and paste them here">' + esc(st.csv) + '</textarea>' +
      '<button class="btn btn--primary" id="bb-preview">Check the sheet</button>' +
      (p ? '<div class="qz-preview">' + (p.error ? '<p class="qz-warn">' + esc(p.error) + '</p>' : '') + '<p><b>' + p.count + (p.count === 1 ? ' word' : ' words') + ' read.</b> ' + p.levels.map(function (l) { return esc(l.level) + ': ' + line(l); }).join(' · ') + '</p>' +
        p.problems.map(function (x) { return '<p class="qz-warn">' + esc(x) + '</p>'; }).join('') + p.levels.map(function (l) { return l.short.map(function (x) { return '<p class="qz-warn">' + esc(l.level) + ': ' + esc(x) + '</p>'; }).join(''); }).join('') +
        (p.imported ? '<p class="qz-ok">Imported. These are now the words.</p>' : !p.problems.length && p.count ? '<button class="btn btn--primary" id="bb-import">Replace the ' + p.levels.map(function (l) { return esc(l.level); }).join(' and ') + ' words with these</button>' : '') + '</div>' : '') +
      '<button class="btn btn--quiet" id="bb-export">Download the current words</button></div></div></section></div>';
  }
  function drawConsole(el, v) {
    var tabs = [['run', 'Run the bee'], ['buzzers', 'Buzzers (' + v.stations.filter(function (s) { return s.ok; }).length + (v.stations.some(function (s) { return !s.ok; }) ? ' + ' + v.stations.filter(function (s) { return !s.ok; }).length + ' waiting' : '') + ')'], ['bank', 'Words']];
    el.innerHTML = '<div class="tabs">' + ['Junior', 'Senior'].map(function (l) { return '<button class="tab' + (l === st.level ? ' is-active' : '') + '" data-level="' + l + '">' + l + '</button>'; }).join('') + '<span class="qz-gap"></span>' +
      tabs.map(function (t) { return '<button class="tab' + (t[0] === st.tab ? ' is-active' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      (st.tab === 'buzzers' ? buzzersTab(v) : st.tab === 'bank' ? bankTab(v) : runTab(v));
    $$('[data-level]', el).forEach(function (b) { b.addEventListener('click', function () { st.level = b.dataset.level; keep(LKEY, st.level); st.preview = null; st.who = ''; st.sig = ''; el.innerHTML = '<p class="gm-wait">Loading…</p>'; poll(); }); });
    $$('[data-tab]', el).forEach(function (b) { b.addEventListener('click', function () { st.tab = b.dataset.tab; st.sig = ''; take(st.v); }); });
    var ws = $('#bee-who', el); if (ws) ws.addEventListener('change', function () { st.who = ws.value; });
    $$('[data-a]', el).forEach(function (b) { b.addEventListener('click', function () {
      var a = b.dataset.a, extra = {};
      if (b.dataset.ok) extra.ok = b.dataset.ok === '1';
      if (b.dataset.f) extra.f = b.dataset.f;
      if (b.dataset.c) extra.c = b.dataset.c;
      if (/-call$/.test(a)) { if (!st.who) { toast('Choose who is coming forward'); return; } extra.c = st.who; }
      var go = function () { host(a, extra).then(function (r) { if (/-call$/.test(a) && r && !r.error) st.who = ''; }); };
      if (b.dataset.confirm) C.confirmBox('Are you sure?', esc(b.dataset.confirm), b.textContent, go); else go();
    }); });
    $$('#qz-stage [data-num]', el).forEach(function (b) { b.addEventListener('click', function () { host('pre-pick', { num: Number(b.dataset.num) }); }); });
    $$('#qz-stage [data-env]', el).forEach(function (b) { b.addEventListener('click', function () { host('r1-env', { env: b.dataset.env }); }); });
    $$('[data-redo]', el).forEach(function (b) { b.addEventListener('click', function () { C.confirmBox('Let ' + esc(b.dataset.name) + ' spell again?', 'The saved words and score of this turn are removed, and the contestant is called again with new words. Use this only when a turn went wrong.', 'Remove the turn', function () { host(b.dataset.redo, { c: b.dataset.c }); }); }); });
    $$('[data-copy]', el).forEach(function (b) { b.addEventListener('click', function () { copy(b.dataset.copy, 'Link copied'); }); });
    $$('[data-accept]', el).forEach(function (b) { b.addEventListener('click', function () { host('station-accept', { id: b.dataset.accept }); }); });
    $$('[data-sremove]', el).forEach(function (b) { b.addEventListener('click', function () { C.confirmBox('Remove this buzzer?', 'It stops working until it is accepted again.', 'Remove', function () { host('station-remove', { id: b.dataset.sremove }); }); }); });
    $$('[data-swho]', el).forEach(function (s) { s.addEventListener('change', function () { host('station-who', { id: s.dataset.swho, who: s.value }); }); });
    var full = $('#qz-full', el); if (full) full.addEventListener('click', function () { var s = $('#qz-stage'), f = s.requestFullscreen || s.webkitRequestFullscreen; if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else if (f) f.call(s); });
    bindBank(el);
  }
  function bindBank(el) {
    if (!$('#bb', el)) return;
    var me = C.me(), csv = $('#bb-csv', el), redraw = function () { st.sig = ''; take(st.v); };
    var bank = function (action) { return post('bank', { code: me && me.code, by: me && me.name, action: action, csv: st.csv }); };
    csv.addEventListener('input', function () { st.csv = csv.value; });
    $('#bb-file', el).addEventListener('change', function (e) { var f = e.target.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { st.csv = String(rd.result); st.preview = null; redraw(); toast('File loaded. Select Check the sheet.'); }; rd.readAsText(f); });
    var show = function (p) { st.preview = p; redraw(); };
    $('#bb-preview', el).addEventListener('click', function () { if (!st.csv.trim()) { toast('Choose a file or paste the rows first'); return; } bank('preview').then(show, offline); });
    var im = $('#bb-import', el); if (im) im.addEventListener('click', function () { C.confirmBox('Replace the words?', 'The current words of ' + st.preview.levels.map(function (l) { return esc(l.level); }).join(' and ') + ' are replaced with the ' + st.preview.count + ' in this sheet.', 'Replace', function () { bank('import').then(function (p) { if (p.imported) st.csv = ''; show(p); poll(); }, function (e) { if (e && e.problems) show(e); else offline(e); }); }); });
    $('#bb-export', el).addEventListener('click', function () { bank('export').then(function (r) { var m = C.modal('Download the words', '<p>Every word of the spelling bee. Keep this file within the spelling bee committee.</p>', '<button class="btn btn--quiet" data-close>Close</button><a class="btn btn--primary" id="bb-dl" download="spelling-bee-words.csv">Download spelling-bee-words.csv</a>'); try { $('#bb-dl', m.root).href = URL.createObjectURL(new Blob([r.csv], { type: 'text/csv' })); } catch (e) {} }, offline); });
  }

  function draw() {
    var el = $('#bee'); if (!el || !st.v) return;
    /* confetti, once, when the final result comes up on the audience screen or the console */
    var G = window.CAMP_GAMES, won = (st.route === 'screen' || (st.route === 'console' && st.tab === 'run')) && !st.v.live && !st.v.last && !!st.v.result;
    if (won && st.fx !== st.v.level && G && G.fx) G.fx('win');
    st.fx = won ? st.v.level : '';
    if (st.route === 'console') drawConsole(el, st.v); else if (st.route === 'typist') drawTypist(el, st.v); else if (st.route === 'screen') drawScreen(el, st.v); else if (st.route === 'station') drawStation(el, st.v);
    tickClock();
  }
  var routeOf = function (p) { if (p[0] !== 'bee') return ''; if (p[1] === 'screen') return 'screen'; if (p[1] === 'typist') return C.canEdit() ? 'typist' : ''; if (C.PUBLIC || p[1] === 'buzzer') return 'station'; return C.canEdit() ? 'console' : ''; };
  C.view.bee = function (sub) {
    var r = routeOf(['bee', sub]);
    if (r === 'screen' || r === 'station') return '<div class="qz qz--' + r + '" id="bee"><p class="gm-wait">Connecting…</p></div>';
    if (sub === 'typist') return C.head('Spelling bee', 'Typist', 'Type the letters as each contestant spells. They show on the audience screen.', '<a class="btn btn--quiet" href="#/bee">Back to the console</a>') +
      (r ? '<div id="bee"><p class="gm-wait">Connecting…</p></div>' : C.me() ? '<section class="card"><div class="card__body"><p>Your account does not include the spelling bee. Ask an admin to add it.</p></div></section>' : '<section class="card"><div class="card__body"><p>Sign in to type the letters.</p><p style="margin-top:12px"><button class="btn btn--primary" data-signin>Sign in</button></p></div></section>');
    return C.head('Competitions', 'Spelling bee', 'Run the Junior and Senior spelling bee: three words each in the preliminary round, then a final of envelopes, quick fire and buzzers for the top five.', '<a class="btn btn--quiet" href="#/bee/typist" target="_blank" rel="noopener">Open the typist page</a><a class="btn btn--quiet" href="live.html#/bee/screen" target="_blank" rel="noopener">Open the audience screen</a>') +
      (r ? '<div class="qz qz--console" id="bee"><p class="gm-wait">Loading…</p></div>' : C.me() ? '<section class="card"><div class="card__body"><p>Your account does not include the spelling bee. Ask an admin to add it.</p></div></section>' : '<section class="card"><div class="card__body"><p>Sign in to run the spelling bee.</p><p style="margin-top:12px"><button class="btn btn--primary" data-signin>Sign in to run the spelling bee</button></p></div></section>');
  };
  /* called by camp.js after every page is drawn, after the quiz's own bind (which clears is-quiz on other pages) */
  window.CAMP_BEE = {
    bind: function (p) {
      var r = routeOf(p);
      if (r === 'screen' || r === 'station') document.body.classList.add('is-quiz');   /* full window, no camp header or menu */
      if (!r) { stop(); return; }
      st.sig = ''; start(r);
      if (st.v) draw();
    }
  };
})();
