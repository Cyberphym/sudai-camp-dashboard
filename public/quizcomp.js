/* Quiz competition (server side in quizcomp.js). Three pages, all asking the server every second:
   #/quiz on the dashboard      the quiz master's console (officers): stations, preliminary runs, the final, questions
   /live#/quiz                  a contestant station: shows a code until the quiz master accepts it, then the questions
   /live#/quiz/screen           the audience screen for the projector (also #/quiz/screen on the dashboard)
   Which answer is right is only ever sent after a final or sudden-death question has closed, never in the
   preliminary round, where a question can come up again for a later zone.
   ES5 on purpose, like camp.js, for old devices. */
(function () {
  'use strict';
  var C = window.CAMP; if (!C) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var esc = C.esc, toast = C.toast;
  var TKEY = 'sudai-quiz-station', LKEY = 'sudai-quiz-level', LETTERS = ['A', 'B', 'C', 'D'];
  var read = function (k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  var keep = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var st = { v: null, at: 0, route: '', poll: null, tick: null, sig: '', busy: false, fetching: false, level: read(LKEY) === 'Senior' ? 'Senior' : 'Junior', tab: 'quiz', zone: '', csv: '', qcode: '', preview: null };
  var token = read(TKEY);

  /* ---------------------------------------------------------------- talking to the server */
  var codeHeader = function () { var me = C.me(); return me && me.code ? { 'X-Camp-Code': encodeURIComponent(me.code) } : {}; };
  function json(r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok && !d.station && !d.level) { d.status = r.status; throw d; } return d; }); }
  function post(path, body) { return fetch('api/quiz/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(json); }
  function get() {
    if (st.route === 'console') return fetch('api/quiz/host?level=' + st.level, { cache: 'no-store', headers: codeHeader() }).then(json);
    if (st.route === 'screen') return fetch('api/quiz/screen', { cache: 'no-store' }).then(json);
    if (!token) return post('station/hello', {});
    return fetch('api/quiz/station?t=' + encodeURIComponent(token), { cache: 'no-store' }).then(json).then(function (v) { return v.gone ? post('station/hello', {}) : v; });
  }
  var offline = function (e) { toast(e && e.error ? e.error : 'Could not reach the camp server. Check the connection.'); };
  function take(v) {
    if (!v) return;
    if (v.station && v.station.t && v.station.t !== token) { token = v.station.t; keep(TKEY, token); }
    if (v.error) toast(v.error);
    st.v = v; st.at = Date.now();
    var sig = JSON.stringify(v, function (k, x) { return k === 'left' || k === 'error' ? undefined : x; }) + st.level + st.tab;
    if (sig === st.sig) { tickClock(); return; }
    /* typing in the questions tab must not be interrupted by the next answer from the server */
    if (st.route === 'console' && st.tab === 'bank' && st.sig && $('#qb')) { st.sig = sig; return; }
    st.sig = sig; draw();
  }
  function poll() { if (document.hidden || !st.route || st.fetching) return; st.fetching = true; var r = st.route; get().then(function (v) { st.fetching = false; if (st.route === r) take(v); }, function (e) { st.fetching = false; if (e && e.status === 403) { stop(); toast(e.error || 'Sign in again'); } }); }
  function start(route) { if (st.route !== route) { st.v = null; st.sig = ''; } st.route = route; if (!st.poll) { st.poll = setInterval(poll, 1000); st.tick = setInterval(tickClock, 200); } poll(); }
  function stop() { clearInterval(st.poll); clearInterval(st.tick); st.poll = st.tick = null; st.route = ''; st.sig = ''; }
  function host(action, extra) {
    if (st.busy) return Promise.resolve();
    var me = C.me(), body = { code: me && me.code, by: me && me.name, level: st.level, action: action }, k;
    for (k in extra || {}) body[k] = extra[k];
    st.busy = true;
    return post('host', body).then(function (v) { st.busy = false; take(v); return v; }, function (e) { st.busy = false; offline(e); });
  }
  function station(path, body) {
    if (st.busy) return; st.busy = true; body.t = token;
    post('station/' + path, body).then(function (v) { st.busy = false; if (v.gone) { token = ''; poll(); } else take(v); }, function (e) { st.busy = false; offline(e); });
  }

  /* ---------------------------------------------------------------- the clock */
  var leftMs = function () { var L = st.v && st.v.live; if (!L || !L.left) return 0; return L.paused ? L.left : Math.max(0, L.left - (Date.now() - st.at)); };
  var mmss = function (ms) { var s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); };
  function tickClock() {
    var L = st.v && st.v.live, n = $('#qz-secs'), bar = $('#qz-bar'); if (!L || !n) return;
    var ms = leftMs(); n.textContent = L.kind === 'run' && L.phase === 'open' ? mmss(ms) : Math.ceil(ms / 1000);
    if (bar) bar.style.width = (100 * ms / L.total) + '%';
    n.parentNode.classList.toggle('is-low', L.phase === 'open' && ms < 10000);
    /* time is up here: ask the server now rather than at the next second */
    if (!L.paused && ms === 0 && L.left && Date.now() - st.at > 400) poll();
  }
  var clock = function (L) { return '<div class="qz-clock' + (L.paused ? ' is-paused' : '') + '"><span id="qz-secs"></span><div class="qz-clock__track"><i id="qz-bar"></i></div>' + (L.paused ? '<b>Paused</b>' : '') + '</div>'; };

  /* ---------------------------------------------------------------- pieces shared by the three pages */
  function options(L, o) {
    o = o || {}; var shown = L.phase === 'shown' && L.right != null, mine = o.pick != null ? o.pick : L.c;
    return '<div class="qz-opts' + (shown ? ' is-shown' : '') + '">' + L.q.a.map(function (a, i) {
      var cls = 'qz-opt' + (shown && i === L.right ? ' is-right' : '') + (mine === i ? ' is-pick' : '');
      var inner = '<span class="qz-opt__l">' + LETTERS[i] + '</span><span class="qz-opt__t">' + esc(a) + '</span>';
      return o.tap ? '<button class="' + cls + '" data-c="' + i + '">' + inner + '</button>' : '<div class="' + cls + '">' + inner + '</div>';
    }).join('') + '</div>';
  }
  function board(L, tap) {
    var out = '', n;
    for (n = 1; n <= L.board.n; n++) { var gone = L.board.gone.indexOf(n) > -1, cur = L.num === n; out += tap && !gone && !cur ? '<button class="qz-num" data-num="' + n + '">' + n + '</button>' : '<span class="qz-num' + (gone ? ' is-gone' : '') + (cur ? ' is-cur' : '') + '">' + n + '</span>'; }
    return '<div class="qz-board">' + out + '</div>';
  }
  function scores(v, turnZone) {
    if (!v.final) return '';
    return '<ul class="qz-scores">' + v.final.rows.slice().sort(function (a, b) { return a.seed - b.seed; }).map(function (r) { return '<li class="' + (r.zone === turnZone ? 'is-turn' : '') + '"><small>' + esc(r.zone) + '</small><b>' + r.score + '</b></li>'; }).join('') + '</ul>';
  }
  function rankList(rows, o) {
    o = o || {};
    if (!rows.length) return '<p class="qz-note">' + (o.empty || 'No scores yet.') + '</p>';
    return '<ol class="qz-rank">' + rows.slice(0, o.max || 100).map(function (r, i) {
      return '<li class="' + (o.medals && r.pos <= 3 ? 'is-m' + r.pos : '') + (o.line && i === o.line - 1 && rows.length > o.line ? ' is-line' : '') + '"><span class="qz-rank__pos">' + r.pos + '</span><span class="qz-rank__zone">' + esc(r.zone) + '</span><span class="qz-rank__score">' + r.score + '</span></li>';
    }).join('') + '</ol>';
  }
  var eyebrow = function (t) { return '<p class="qz-eyebrow">' + t + '</p>'; };
  var lastChip = function (L) { return L.last == null ? '' : '<span class="qz-chip ' + (L.last === true ? 'is-ok' : L.last === 'skip' ? '' : 'is-no') + '">' + (L.last === true ? 'Correct' : L.last === 'skip' ? 'Skipped' : 'Wrong') + '</span>'; };
  var verdict = function (L) { return '<p class="qz-verdict ' + (L.ok ? 'is-ok' : 'is-no') + '">' + (L.ok ? 'Correct: 1 point for ' + esc(L.zone) : L.c == null ? 'No answer in time' : 'Wrong answer') + '</p>'; };

  /* the final result: the medal zones on the podium (the one the virtual games use), the other finalists listed under it.
     While zones are still level on a medal place, the plain list shows instead, until sudden death has separated them. */
  var settled = function (v) { var r = v.final && v.final.done ? v.final.rows : []; return r.length > 0 && !r.slice(0, 4).some(function (x, i) { return x.pos !== i + 1; }); };
  function result(v) {
    var G = window.CAMP_GAMES, rows = v.final.rows;
    if (!G || !G.podium || !settled(v)) return '<div class="qz-cols">' + rankList(rows, { medals: true }) + '</div>';
    return G.podium(rows.slice(0, 3).map(function (r) { return { name: r.zone, score: r.score, pos: r.pos }; }), { places: 1 }) + (rows.length > 3 ? '<div class="qz-cols qz-rest">' + rankList(rows.slice(3)) + '</div>' : '');
  }
  /* what the audience sees; the console shows the same above its controls (tap = the quiz master can pick the number) */
  function stage(v, tap) {
    var L = v.live, h = '';
    if (!L) {
      if (v.last) return eyebrow(esc(v.level) + ' quiz · Preliminary round') + '<div class="qz-big"><p>' + esc(v.last.zone) + '</p><b>' + v.last.score + '</b><small>' + (v.last.kept ? 'correct answers · ' + v.last.wrong + ' wrong · ' + v.last.skipped + ' skipped' : 'This run was cancelled and does not count') + '</small></div>';
      if (v.final) return eyebrow(esc(v.level) + ' quiz · ' + (v.final.done ? 'Final result' : 'Final')) + '<h2 class="qz-h">' + (v.final.done ? (v.published ? 'Final result' : 'The final is over') : 'The final is about to continue') + '</h2>' + (v.final.done ? result(v) : '<div class="qz-cols">' + rankList(v.final.rows) + '</div>');
      return eyebrow(esc(v.level) + ' quiz · Preliminary round') + '<h2 class="qz-h">' + (v.prelim.rows.length ? 'Standings after ' + v.prelim.rows.length + (v.prelim.rows.length === 1 ? ' zone' : ' zones') : 'Waiting for the first zone') + '</h2>' +
        (v.prelim.rows.length ? '<div class="qz-cols">' + rankList(v.prelim.rows, { max: 12, line: v.prelim.places }) + '</div><p class="qz-note">The top ' + v.prelim.places + ' zones go to the final.</p>' : '<p class="qz-note">Each zone has ' + (v.rules ? v.rules.run / 60 : 2) + ' minutes. One point for every correct answer.</p>');
    }
    if (L.kind === 'run') {
      h = eyebrow(esc(L.level) + ' quiz · Preliminary round') + '<div class="qz-runhead"><h2 class="qz-h">' + esc(L.zone) + '</h2><div class="qz-score"><small>Score</small><b>' + L.score + '</b></div></div>';
      if (L.phase === 'countdown') return h + '<div class="qz-big"><p>Get ready</p><b id="qz-secs"></b></div>';
      return h + clock(L) + (L.q ? '<p class="qz-qn">Question ' + L.n + (L.q.cat ? ' · ' + esc(L.q.cat) : '') + ' ' + lastChip(L) + '</p><h3 class="qz-q">' + esc(L.q.text) + '</h3>' + options(L) : '');
    }
    if (L.kind === 'turn') {
      h = eyebrow(esc(L.level) + ' quiz · Final · ' + esc(L.cat) + ' · Turn ' + L.t + ' of ' + L.of) + '<h2 class="qz-h">' + esc(L.zone) + (L.phase === 'pick' ? ': pick a number' : L.num ? ' · Number ' + L.num : '') + '</h2>';
      if (L.phase === 'pick') return h + board(L, tap) + scores(v, L.zone);
      return h + (L.phase === 'open' ? clock(L) : L.phase === 'shown' ? verdict(L) : '<p class="qz-note">The question shows when the quiz master starts the clock.</p>') + (L.q ? '<h3 class="qz-q">' + esc(L.q.text) + '</h3>' + options(L) : '') + scores(v, L.zone);
    }
    h = eyebrow(esc(L.level) + ' quiz · Sudden death') + '<h2 class="qz-h">' + (L.stage === 'prelim' ? 'For a place in the final' : 'For the medal places') + '</h2>' +
      '<ul class="qz-sd">' + L.zones.map(function (z) { var r = L.results && L.results[z]; return '<li class="' + (r ? (r.ok ? 'is-ok' : 'is-no') : L.answered.indexOf(z) > -1 ? 'is-in' : '') + '">' + esc(z) + '<small>' + (r ? (r.ok ? 'Correct' + (r.place ? ' · ' + C.ord(r.place) : '') + (r.ms != null ? ' · ' + (r.ms / 1000).toFixed(1) + ' s' : '') : r.c == null ? 'No answer' : 'Wrong') : L.answered.indexOf(z) > -1 ? 'Answered' : L.phase === 'open' ? 'Thinking…' : '') + '</small></li>'; }).join('') + '</ul>';
    return h + (L.phase === 'open' ? clock(L) : L.phase === 'ready' ? '<p class="qz-note">The same question for every zone. It shows when the quiz master starts the clock. The fastest right answer ranks first.</p>' : '') + (L.q ? '<h3 class="qz-q">' + esc(L.q.text) + '</h3>' + options(L) : '');
  }

  /* ---------------------------------------------------------------- audience screen */
  function drawScreen(el, v) { el.innerHTML = '<div class="qz-stage" id="qz-stage">' + stage(v) + '</div>'; }

  /* ---------------------------------------------------------------- contestant station */
  function drawStation(el, v) {
    var s = v.station || {}, L = v.live, h, tap = false;
    if (!s.ok) h = '<div class="qz-big"><p>Station code</p><b class="qz-code">' + esc(s.code || '····') + '</b><small>Tell the quiz master this code. The quiz starts here once the station is accepted.</small></div>';
    else if (!L) h = v.last && (!s.zone || s.zone === v.last.zone) ? stage(v) : eyebrow(esc(v.level) + ' quiz' + (s.zone ? ' · ' + esc(s.zone) : '')) + '<div class="qz-big"><p>Waiting for the quiz master</p><small>' + (s.zone ? 'This station belongs to ' + esc(s.zone) + '.' : 'Station ' + esc(s.code) + ' is ready.') + '</small></div>' + scores(v);
    else if (L.kind === 'run') {
      if (s.zone && s.zone !== L.zone) h = eyebrow(esc(L.level) + ' quiz · Preliminary round') + '<div class="qz-big"><p>' + esc(L.zone) + ' is taking its run</p><small>Wait for the quiz master.</small></div>';
      else if (L.phase === 'countdown') h = stage(v);
      else { tap = L.can;
        h = '<div class="qz-runhead"><h2 class="qz-h">' + esc(L.zone) + '</h2><div class="qz-score"><small>Score</small><b>' + L.score + '</b></div></div>' + clock(L) +
          (L.q ? '<p class="qz-qn">Question ' + L.n + ' ' + lastChip(L) + '</p><h3 class="qz-q">' + esc(L.q.text) + '</h3>' + options(L, { tap: tap }) + '<button class="qz-skip" id="qz-skip"' + (tap ? '' : ' disabled') + '>Skip this question</button>' : ''); }
    } else if (L.kind === 'turn') {
      if (L.mine && L.phase === 'pick') h = eyebrow('Final · ' + esc(L.cat)) + '<h2 class="qz-h">Your turn: pick a number</h2>' + board(L, true) + scores(v, L.zone);
      else if (L.mine && L.phase === 'open') { tap = L.can; h = eyebrow('Final · ' + esc(L.cat) + ' · Number ' + L.num) + clock(L) + '<h3 class="qz-q">' + esc(L.q.text) + '</h3>' + options(L, { tap: tap }); }
      else h = stage(v);
    } else {
      if (L.mine && L.phase === 'open') { tap = L.can; h = eyebrow('Sudden death') + clock(L) + '<h3 class="qz-q">' + esc(L.q.text) + '</h3>' + options(L, { tap: tap, pick: L.c }) + (L.c != null ? '<p class="qz-note">Answer locked in. Waiting for the other zones.</p>' : ''); }
      else h = stage(v);
    }
    el.innerHTML = '<div class="qz-stage qz-stage--station" id="qz-stage">' + h + '</div>';
    $$('[data-c]', el).forEach(function (b) { if (!tap) { b.disabled = true; return; } b.addEventListener('click', function () { $$('[data-c]', el).forEach(function (x) { x.disabled = true; }); b.classList.add('is-pick'); station('answer', { n: L.n, c: Number(b.dataset.c) }); }); });
    var sk = $('#qz-skip', el); if (sk) sk.addEventListener('click', function () { sk.disabled = true; station('answer', { n: L.n, skip: true }); });
    $$('[data-num]', el).forEach(function (b) { b.addEventListener('click', function () { station('pick', { num: Number(b.dataset.num) }); }); });
  }

  /* ---------------------------------------------------------------- quiz master's console */
  var liveBase = function () { return C.mode() === 'server' ? location.origin + location.pathname.replace(/[^/]*$/, '') + 'live' : 'live.html'; };
  function copy(text, done) { var ok = function () { toast(done); }; try { navigator.clipboard.writeText(text).then(ok, function () { toast(text); }); } catch (e) { toast(text); } }
  var btn = function (a, label, o) { o = o || {}; return '<button class="btn ' + (o.primary ? 'btn--primary' : 'btn--quiet') + '" data-a="' + a + '"' + (o.confirm ? ' data-confirm="' + esc(o.confirm) + '"' : '') + (o.off ? ' disabled' : '') + '>' + label + '</button>'; };

  function controls(v) {
    var L = v.live, lv = esc(v.level), h = '', note = '';
    if (v.busy) return '<p class="qz-warn">The ' + esc(v.busy) + ' quiz is in progress on the stations. Switch to ' + esc(v.busy) + ' to carry on, or finish it first.</p>';
    if (L && L.kind === 'run') h = (L.paused ? btn('resume', 'Resume the clock', { primary: 1 }) : btn('pause', 'Pause the clock')) + btn('run-skip', 'Drop this question') + btn('run-end', 'End the run now', { confirm: 'End ' + L.zone + '’s run now? The score so far is kept.' }) + btn('run-void', 'Cancel the run', { confirm: 'Cancel this run? No score is kept and ' + L.zone + ' can take its run again.' });
    else if (L && L.kind === 'turn') {
      if (L.phase === 'pick') { note = esc(L.zone) + ' picks a number on its station, or call it out and select it on the board above.'; if (v.final.turn === 0) h = btn('final-undo', 'Undo the final set-up', { confirm: 'Go back to the preliminary round? No final question has been asked yet.' }); }
      else if (L.phase === 'ready') h = btn('turn-open', 'Start the clock', { primary: 1 }) + btn('turn-replace', 'Replace this question', { confirm: 'Replace this question with a spare? Use this if the question is faulty.' });
      else if (L.phase === 'open') h = (L.paused ? btn('resume', 'Resume the clock', { primary: 1 }) : btn('pause', 'Pause the clock')) + btn('turn-replace', 'Replace this question', { confirm: 'Replace this question with a spare? The clock starts again when you are ready.' });
      else h = btn('turn-next', L.t < L.of ? 'Next turn' : 'Finish the final', { primary: 1 }) + btn('turn-replace', 'Void and replace this question', { confirm: 'Void this question and give ' + L.zone + ' a spare instead? The answer just given is not counted.' });
    } else if (L) {
      if (L.phase === 'ready') h = btn('sd-open', 'Start the clock', { primary: 1 }) + btn('sd-replace', 'Replace this question') + btn('sd-cancel', 'Cancel');
      else if (L.phase === 'open') h = (L.paused ? btn('resume', 'Resume the clock', { primary: 1 }) : btn('pause', 'Pause the clock')) + btn('sd-replace', 'Replace this question');
      else h = btn('sd-next', 'Record this result', { primary: 1 }) + btn('sd-replace', 'Void and ask another');
      /* zones without a station: the quiz master enters the answer each one gave */
      if (L.phase !== 'ready' && L.byHand && L.byHand.length) h += L.byHand.map(function (z) { return '<p class="qz-hand"><span><b>' + esc(z) + '</b> has no station. Its answer:</span>' + LETTERS.map(function (l, i) { return '<button class="btn btn--quiet" data-sdz="' + esc(z) + '" data-sdc="' + i + '">' + l + '</button>'; }).join('') + '</p>'; }).join('');
    } else {
      var tie = v.tie ? '<p class="qz-warn"><b>' + v.tie.zones.map(esc).join(', ') + '</b> are level ' + (v.tie.stage === 'prelim' ? 'on the last place in the final' : 'on a medal place') + '. Sudden death decides it.' + (v.tie.missing.length ? ' Without a station of its own: ' + v.tie.missing.map(esc).join(', ') + '. Give each one a station under Stations, or start anyway: those zones answer aloud or on paper and you enter their answer here.' : '') + '</p>' : '';
      if (v.stage === 'prelim') {
        var todo = v.zones.filter(function (z) { return !z.run; }), opts = todo.filter(function (z) { return z.entered; }).concat(todo.filter(function (z) { return !z.entered; }));
        if (opts.length && !opts.some(function (z) { return z.name === st.zone; })) st.zone = '';
        h = '<span class="qz-pick">' + C.sel('qz-zone', opts.map(function (z) { return [z.name, z.name + (z.entered ? '' : ' (no team entered)')]; }), st.zone, 'Choose the zone…') + '</span>' + btn('run-start', 'Start the run', { primary: 1 }) +
          (v.tie ? btn('sd-start', 'Start sudden death') : btn('final-setup', 'Set up the final', { off: v.prelim.rows.length < 2, confirm: 'Close the preliminary round and set up the final for the top ' + v.prelim.places + ' zones? No more preliminary runs can be taken after this.' }));
        note = v.prelim.rows.length + ' of ' + v.zones.length + ' zones have taken their run.';
      } else if (v.waiting) h = btn('final-go', 'Continue the final', { primary: 1 });
      else if (v.stage === 'finished') h = v.tie ? btn('sd-start', 'Start sudden death', { primary: 1 }) : btn('publish', 'Publish the result', { primary: 1, confirm: 'Put the ' + v.level + ' quiz result into the medal table? The competition is marked as completed.' });
      else if (v.stage === 'published') note = 'The result is in the medal table. <a href="#/competition/' + (v.comp ? v.comp.id : '') + '"><u>See the competition</u></a>';
      h = tie + h;
    }
    /* for the quiz master only (not on the stage, which may be on the projector): the right answer of a final or sudden-death question */
    if (L && L.kind !== 'run' && L.q && L.right > -1 && L.phase !== 'shown') note = 'Right answer, for you only: <b>' + LETTERS[L.right] + '. ' + esc(L.q.a[L.right]) + '</b>';
    return '<div class="qz-ctl">' + h + '<button class="btn btn--quiet" id="qz-full">Full screen</button></div>' + (note ? '<p class="qz-ctlnote">' + note + '</p>' : '');
  }
  function quizTab(v) {
    var pre = v.prelim.rows, F = v.final;
    return '<div class="qz-stage" id="qz-stage">' + stage(v, true) + '</div>' + controls(v) +
      (F ? '<section class="card qz-card"><div class="card__head"><h2>Final</h2><span class="tag tag--plain">' + (F.done ? 'Finished' : 'Turn ' + Math.min(F.turn + 1, F.total) + ' of ' + F.total) + '</span></div><div class="table-wrap"><table><thead><tr><th>Place</th><th>Zone</th><th>Points</th><th>Preliminary place</th></tr></thead><tbody>' +
        F.rows.map(function (r) { return '<tr><td>' + C.ord(r.pos) + '</td><td>' + esc(r.zone) + '</td><td>' + r.score + '</td><td>' + C.ord(r.seed) + '</td></tr>'; }).join('') + '</tbody></table></div></section>' : '') +
      '<section class="card qz-card"><div class="card__head"><h2>Preliminary round</h2><span class="tag tag--plain">' + pre.length + ' of ' + v.zones.length + ' zones</span></div>' +
      (pre.length ? '<div class="table-wrap"><table><thead><tr><th>Place</th><th>Zone</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th></th></tr></thead><tbody>' + pre.map(function (r, i) {
        return '<tr' + (i === v.prelim.places - 1 && pre.length > v.prelim.places ? ' class="qz-cut"' : '') + '><td>' + C.ord(r.pos) + '</td><td>' + esc(r.zone) + (v.prelim.through.indexOf(r.zone) > -1 ? ' <span class="tag tag--good">Final</span>' : '') + '</td><td><b>' + r.score + '</b></td><td>' + r.wrong + '</td><td>' + r.skipped + '</td>' +
          '<td class="qz-acts"><button class="btn btn--sm" data-detail="' + esc(r.zone) + '">Answers</button>' + (F ? '' : ' <button class="btn btn--sm btn--quiet" data-again="' + esc(r.zone) + '">Run again</button>') + '</td></tr>'; }).join('') + '</tbody></table></div>'
        : '<div class="empty"><b>No runs yet</b>Accept a station, choose a zone above and start its run.</div>') + '</section>' +
      '<p class="qz-reset"><button class="btn btn--sm btn--quiet" data-a="reset" data-confirm="Clear every ' + esc(v.level) + ' run, the final and the scores, for example after a rehearsal? The questions stay. A result already published stays in the competition until an officer changes it there.">Reset the ' + esc(v.level) + ' quiz</button></p>';
  }
  function stationsTab(v) {
    var base = liveBase(), zs = v.zones.map(function (z) { return z.name; });
    return '<section class="card qz-card"><div class="card__head"><h2>Links to open</h2></div><div class="card__body"><div class="stack">' +
      '<p><b>Contestant stations:</b> on each device open the link below. It shows a 4-character code; accept that code here.</p><div class="qz-link"><input class="input" readonly value="' + esc(base + '#/quiz') + '"><button class="btn btn--sm" data-copy="' + esc(base + '#/quiz') + '">Copy</button></div>' +
      '<p><b>Audience screen:</b> open this on the laptop connected to the projector.</p><div class="qz-link"><input class="input" readonly value="' + esc(base + '#/quiz/screen') + '"><button class="btn btn--sm" data-copy="' + esc(base + '#/quiz/screen') + '">Copy</button></div></div></div></section>' +
      '<section class="card qz-card"><div class="card__head"><h2>Stations</h2><span class="tag tag--plain">' + v.stations.filter(function (s) { return s.ok; }).length + ' accepted</span></div>' +
      (v.stations.length ? '<div class="table-wrap"><table><thead><tr><th>Code</th><th>Status</th><th>Zone</th><th></th></tr></thead><tbody>' + v.stations.map(function (s) {
        return '<tr><td><b class="qz-scode">' + esc(s.code) + '</b></td><td>' + (s.ok ? '<span class="tag tag--' + (s.on ? 'good' : 'bad') + '">' + (s.on ? 'Connected' : 'Not responding') + '</span>' : '<span class="tag tag--warn">Waiting to be accepted</span>') + '</td>' +
          '<td>' + (s.ok ? '<select class="input qz-szone" data-szone="' + s.id + '"><option value="">Shared (preliminary runs)</option>' + zs.map(function (z) { return '<option' + (z === s.zone ? ' selected' : '') + '>' + esc(z) + '</option>'; }).join('') + '</select>' : '') + '</td>' +
          '<td class="qz-acts">' + (s.ok ? '' : '<button class="btn btn--sm btn--primary" data-accept="' + s.id + '">Accept</button> ') + '<button class="btn btn--sm btn--quiet" data-sremove="' + s.id + '">Remove</button></td></tr>'; }).join('') + '</tbody></table></div>'
        : '<div class="empty"><b>No stations yet</b>Open the contestant link on a device and its code appears here.</div>') +
      '<div class="card__body"><p class="qz-hint">Preliminary round: one shared station is enough. Final and sudden death: give each zone its own station by choosing the zone beside its code. Only accepted stations can answer.</p></div></section>';
  }
  function bankTab(v) {
    var b = v.bank, p = st.preview;
    return '<div id="qb"><section class="card qz-card"><div class="card__head"><h2>' + esc(v.level) + ' questions</h2><span class="tag tag--plain">' + b.total + ' in all</span></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Category</th><th>Preliminary</th><th>Final</th><th>Spare</th></tr></thead><tbody>' + b.cats.map(function (c) { return '<tr><td>' + esc(c.name) + '</td><td>' + c.prelim + '</td><td>' + c.final + '</td><td>' + c.spare + '</td></tr>'; }).join('') +
      '<tr><td><b>Total</b></td><td><b>' + b.prelim + '</b></td><td><b>' + b.final + '</b></td><td><b>' + b.spare + '</b></td></tr></tbody></table></div>' +
      (b.short.length ? '<div class="card__body">' + b.short.map(function (s) { return '<p class="qz-warn">' + esc(s) + '</p>'; }).join('') + '</div>' : '') + '</section>' +
      '<section class="card qz-card"><div class="card__head"><h2>Replace the questions</h2></div><div class="card__body"><div class="stack">' +
      '<p>Import the quiz committee’s spreadsheet. It replaces every question of the levels in the sheet (Junior, Senior or both). Columns: Level, Round (Preliminary, Final or Spare), Category, Question, Option A, Option B, Option C, Option D, Correct (the letter).</p>' +
      (v.bankLocked ? C.fg('Quiz committee’s code', '<input class="input" id="qb-code" type="password" autocomplete="off" value="' + esc(st.qcode) + '">', false, 'Needed to download or replace the questions.') : '') +
      '<label class="btn btn--quiet" style="cursor:pointer">Choose a spreadsheet file (.csv)<input type="file" id="qb-file" accept=".csv,text/csv,text/plain" hidden></label>' +
      '<textarea class="input qz-csv" id="qb-csv" rows="5" placeholder="…or copy the rows in Excel or Google Sheets, heading row included, and paste them here">' + esc(st.csv) + '</textarea>' +
      '<button class="btn btn--primary" id="qb-preview">Check the sheet</button>' +
      (p ? '<div class="qz-preview">' + (p.error ? '<p class="qz-warn">' + esc(p.error) + '</p>' : '') + '<p><b>' + p.count + (p.count === 1 ? ' question' : ' questions') + ' read.</b> ' + p.levels.map(function (l) { return esc(l.level) + ': ' + l.prelim + ' preliminary, ' + l.final + ' final, ' + l.spare + ' spare'; }).join(' · ') + '</p>' +
        p.problems.map(function (x) { return '<p class="qz-warn">' + esc(x) + '</p>'; }).join('') + p.levels.map(function (l) { return l.short.map(function (x) { return '<p class="qz-warn">' + esc(l.level) + ': ' + esc(x) + '</p>'; }).join(''); }).join('') +
        (p.imported ? '<p class="qz-ok">Imported. These are now the questions.</p>' : !p.problems.length && p.count ? '<button class="btn btn--primary" id="qb-import">Replace the ' + p.levels.map(function (l) { return esc(l.level); }).join(' and ') + ' questions with these</button>' : '') + '</div>' : '') +
      '<button class="btn btn--quiet" id="qb-export">Download the current questions</button></div></div></section></div>';
  }
  function drawConsole(el, v) {
    var tabs = [['quiz', 'Run the quiz'], ['stations', 'Stations (' + v.stations.filter(function (s) { return s.ok; }).length + (v.stations.some(function (s) { return !s.ok; }) ? ' + ' + v.stations.filter(function (s) { return !s.ok; }).length + ' waiting' : '') + ')'], ['bank', 'Questions']];
    el.innerHTML = '<div class="tabs">' + ['Junior', 'Senior'].map(function (l) { return '<button class="tab' + (l === st.level ? ' is-active' : '') + '" data-level="' + l + '">' + l + ' quiz</button>'; }).join('') + '<span class="qz-gap"></span>' +
      tabs.map(function (t) { return '<button class="tab' + (t[0] === st.tab ? ' is-active' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      (st.tab === 'stations' ? stationsTab(v) : st.tab === 'bank' ? bankTab(v) : quizTab(v));
    $$('[data-level]', el).forEach(function (b) { b.addEventListener('click', function () { st.level = b.dataset.level; keep(LKEY, st.level); st.preview = null; st.sig = ''; el.innerHTML = '<p class="gm-wait">Loading…</p>'; poll(); }); });
    $$('[data-tab]', el).forEach(function (b) { b.addEventListener('click', function () { st.tab = b.dataset.tab; st.sig = ''; take(st.v); }); });
    var zs = $('#qz-zone', el); if (zs) zs.addEventListener('change', function () { st.zone = zs.value; });
    $$('[data-a]', el).forEach(function (b) { b.addEventListener('click', function () {
      var a = b.dataset.a, extra = {};
      if (a === 'run-start') { if (!st.zone) { toast('Choose the zone taking its run'); return; } extra.zone = st.zone; }
      var go = function () { host(a, extra).then(function (r) { if (a === 'run-start' && r && !r.error) st.zone = ''; }); };
      if (b.dataset.confirm) C.confirmBox('Are you sure?', esc(b.dataset.confirm), b.textContent, go); else go();
    }); });
    $$('[data-sdz]', el).forEach(function (b) { b.addEventListener('click', function () { host('sd-answer', { zone: b.dataset.sdz, c: Number(b.dataset.sdc) }); }); });
    $$('#qz-stage [data-num]', el).forEach(function (b) { b.addEventListener('click', function () { host('turn-pick', { num: Number(b.dataset.num) }); }); });
    $$('[data-again]', el).forEach(function (b) { b.addEventListener('click', function () { var z = b.dataset.again; C.confirmBox('Let ' + esc(z) + ' run again?', 'Its saved run is removed, so it can take a new one. Use this only when a run went wrong.', 'Remove the run', function () { host('run-delete', { zone: z }); }); }); });
    $$('[data-detail]', el).forEach(function (b) { b.addEventListener('click', function () { var me = C.me();
      post('host', { code: me && me.code, level: st.level, action: 'detail', zone: b.dataset.detail }).then(function (r) { var d = r.detail; if (!d) return;
        C.modal(esc(d.zone) + ': ' + d.score + ' correct', '<p>' + d.wrong + ' wrong, ' + d.skipped + ' skipped · ' + esc(C.fmtWhen(d.at)) + (d.by ? ' · quiz master ' + esc(d.by) : '') + '</p><div class="table-wrap qz-detail"><table><thead><tr><th>#</th><th>Question</th><th>Answered</th><th>Right answer</th><th>Time</th></tr></thead><tbody>' +
          d.answers.map(function (a, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(a.q) + '</td><td class="' + (a.ok ? 'qz-yes' : 'qz-nope') + '">' + (a.skipped ? 'Skipped' : esc(a.given)) + '</td><td>' + esc(a.right) + '</td><td>' + (a.ms / 1000).toFixed(1) + 's</td></tr>'; }).join('') + '</tbody></table></div>', '<button class="btn btn--primary" data-close>Close</button>'); }, offline); }); });
    $$('[data-copy]', el).forEach(function (b) { b.addEventListener('click', function () { copy(b.dataset.copy, 'Link copied'); }); });
    $$('[data-accept]', el).forEach(function (b) { b.addEventListener('click', function () { host('station-accept', { id: b.dataset.accept }); }); });
    $$('[data-sremove]', el).forEach(function (b) { b.addEventListener('click', function () { C.confirmBox('Remove this station?', 'It can no longer answer until it is accepted again.', 'Remove', function () { host('station-remove', { id: b.dataset.sremove }); }); }); });
    $$('[data-szone]', el).forEach(function (s) { s.addEventListener('change', function () { host('station-zone', { id: s.dataset.szone, zone: s.value }); }); });
    var full = $('#qz-full', el); if (full) full.addEventListener('click', function () { var s = $('#qz-stage'), f = s.requestFullscreen || s.webkitRequestFullscreen; if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else if (f) f.call(s); });
    bindBank(el);
  }
  function bindBank(el) {
    if (!$('#qb', el)) return;
    var me = C.me(), csv = $('#qb-csv', el), code = $('#qb-code', el), redraw = function () { st.sig = ''; take(st.v); };
    var bank = function (action) { return post('bank', { code: me && me.code, by: me && me.name, qcode: st.qcode, action: action, csv: st.csv }); };
    csv.addEventListener('input', function () { st.csv = csv.value; });
    if (code) code.addEventListener('input', function () { st.qcode = code.value; });
    $('#qb-file', el).addEventListener('change', function (e) { var f = e.target.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { st.csv = String(rd.result); st.preview = null; redraw(); toast('File loaded. Select Check the sheet.'); }; rd.readAsText(f); });
    var show = function (p) { st.preview = p; redraw(); };
    $('#qb-preview', el).addEventListener('click', function () { if (!st.csv.trim()) { toast('Choose a file or paste the rows first'); return; } bank('preview').then(show, offline); });
    var im = $('#qb-import', el); if (im) im.addEventListener('click', function () { C.confirmBox('Replace the questions?', 'The current questions of ' + st.preview.levels.map(function (l) { return esc(l.level); }).join(' and ') + ' are replaced with the ' + st.preview.count + ' in this sheet.', 'Replace', function () { bank('import').then(function (p) { if (p.imported) st.csv = ''; show(p); poll(); }, function (e) { if (e && e.problems) show(e); else offline(e); }); }); });
    $('#qb-export', el).addEventListener('click', function () { bank('export').then(function (r) { var m = C.modal('Download the questions', '<p>Every question with its answer. Keep this file within the quiz committee.</p>', '<button class="btn btn--quiet" data-close>Close</button><a class="btn btn--primary" id="qb-dl" download="quiz-questions.csv">Download quiz-questions.csv</a>'); try { $('#qb-dl', m.root).href = URL.createObjectURL(new Blob([r.csv], { type: 'text/csv' })); } catch (e) {} }, offline); });
  }

  function draw() {
    var el = $('#qz'); if (!el || !st.v) return;
    if (st.route === 'console') drawConsole(el, st.v); else if (st.route === 'screen') drawScreen(el, st.v); else if (st.route === 'station') drawStation(el, st.v);
    /* confetti, once, when the final result comes up on the audience screen or the console */
    var G = window.CAMP_GAMES, won = st.route !== 'station' && !st.v.live && !st.v.last && settled(st.v) && !!$('.gm-pod', el);
    if (won && st.fx !== st.v.level && G && G.fx) G.fx('win');
    st.fx = won ? st.v.level : '';
    tickClock();
  }
  var routeOf = function (p) { if (p[0] !== 'quiz') return ''; if (p[1] === 'screen') return 'screen'; if (C.PUBLIC || p[1] === 'station') return 'station'; return C.canEdit() ? 'console' : ''; };
  C.view.quiz = function (sub) {
    var r = routeOf(['quiz', sub]);
    if (r === 'screen' || r === 'station') return '<div class="qz qz--' + r + '" id="qz"><p class="gm-wait">Connecting…</p></div>';
    return C.head('Competitions', 'Quiz competition', 'Run the Junior and Senior quiz: a timed preliminary run for every zone, then a final for the top five on their own stations.', '<a class="btn btn--quiet" href="live.html#/quiz/screen" target="_blank" rel="noopener">Open the audience screen</a>') +
      (r ? '<div class="qz qz--console" id="qz"><p class="gm-wait">Loading…</p></div>' : C.me() ? '<section class="card"><div class="card__body"><p>Your account does not include the quiz competition. Ask an admin to add it.</p></div></section>' : '<section class="card"><div class="card__body"><p>Sign in to run the quiz.</p><p style="margin-top:12px"><button class="btn btn--primary" data-signin>Sign in to run the quiz</button></p></div></section>');
  };
  /* called by camp.js after every page is drawn */
  window.CAMP_QUIZ = {
    bind: function (p) {
      var r = routeOf(p);
      document.body.classList.toggle('is-quiz', r === 'screen' || r === 'station');
      if (!r) { stop(); return; }
      st.sig = ''; start(r);
      if (st.v) draw();
    }
  };
})();
