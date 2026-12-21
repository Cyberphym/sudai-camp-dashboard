/* Virtual games: the live quiz (server side in game.js).
   #/games  officers run the game from here, usually on the projector: pick a category, share the code, start.
   #/play   delegates join on their phones with the code and a name (no account), on the public page or the dashboard.
   Both pages ask the server every second while a game is on. The leaderboard can be downloaded as an image
   in the style of the camp flyers (background in assets/img/game-board.jpg).
   ES5 on purpose, like camp.js, for old phones. */
(function () {
  'use strict';
  var C = window.CAMP; if (!C) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var esc = C.esc, toast = C.toast;
  var TKEY = 'sudai-game', PKEY = 'sudai-game-player';
  var LETTERS = ['A', 'B', 'C', 'D'];
  var st = { v: null, at: 0, route: '', poll: null, tick: null, busy: false, sig: '' };
  var mine = (function () { try { return JSON.parse(localStorage.getItem(TKEY)) || {}; } catch (e) { return {}; } })();   /* { t: token } of this phone's player */
  var keepMine = function () { try { localStorage.setItem(TKEY, JSON.stringify(mine)); } catch (e) {} };
  var player = (function () { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })();   /* last name and zone, to fill in next time */

  /* ---------------------------------------------------------------- sound
     Made in the browser with the Web Audio API, no sound files. No music or instruments: short tones, a soft clock tick
     while a question is open, and a quiet wind-like background in the lobby and between questions. The mute button
     (in the header, and beside the officer's controls) is remembered on this device. */
  var SKEY = 'sudai-game-sound';
  var muted = (function () { try { return localStorage.getItem(SKEY) === 'off'; } catch (e) { return false; } })();
  var AC = null, master = null, wind = null;
  function ctx() {
    if (!AC) {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
      try { AC = new A(); master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination); } catch (e) { return null; }
      /* sound is allowed a moment after the first tap: start the background then */
      AC.onstatechange = function () { if (AC.state === 'running') cue(null, st.v); };
    }
    if (AC.state === 'suspended' && AC.resume) AC.resume();
    return AC;
  }
  /* browsers only allow sound after the person has touched the page */
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { if (st.route) ctx(); }, true); });
  var live = function () { return !muted && AC && AC.state === 'running' ? AC : null; };
  function tone(f, d, o) {
    o = o || {}; var c = live(); if (!c) return;
    var t = c.currentTime + (o.at || 0), osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g); g.connect(master); osc.start(t); osc.stop(t + d + 0.05);
  }
  function noiseBuf(c, secs) { var b = c.createBuffer(1, Math.floor(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  function whoosh(d, o) {
    o = o || {}; var c = live(); if (!c) return;
    var t = c.currentTime + (o.at || 0), src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = noiseBuf(c, d + 0.1); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(o.f1 || 400, t); f.frequency.exponentialRampToValueAtTime(o.f2 || 3000, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol || 0.1, t + d * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + d + 0.1);
  }
  var sfx = {
    count: function () { tone(740, 0.12, { vol: 0.18 }); },
    go: function () { tone(988, 0.16, { vol: 0.2 }); tone(1480, 0.24, { at: 0.08, vol: 0.14 }); },
    clock: function (last) { tone(last ? 1500 : 1200, 0.035, { type: 'triangle', vol: last ? 0.12 : 0.05 }); },
    tap: function () { tone(420, 0.08, { to: 700, vol: 0.15 }); },
    right: function () { tone(880, 0.14, { vol: 0.2 }); tone(1318, 0.3, { at: 0.11, vol: 0.2 }); },
    wrong: function () { tone(240, 0.32, { to: 150, type: 'triangle', vol: 0.22 }); },
    timeUp: function () { tone(330, 0.28, { to: 220, type: 'triangle', vol: 0.15 }); },
    reveal: function () { whoosh(0.4, { f1: 400, f2: 3000, vol: 0.12 }); tone(1047, 0.4, { at: 0.25, vol: 0.15 }); },
    join: function () { tone(660, 0.07, { vol: 0.1 }); tone(990, 0.09, { at: 0.06, vol: 0.1 }); },
    win: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.24, { at: i * 0.11, vol: 0.18 }); }); whoosh(0.7, { at: 0.4, f1: 5000, f2: 9000, vol: 0.05 }); },
    lose: function () { tone(392, 0.26, { type: 'triangle', vol: 0.14 }); tone(311, 0.5, { at: 0.22, type: 'triangle', vol: 0.12 }); }
  };
  /* the quiet background: soft noise through a slowly moving low-pass filter, like wind */
  function ambient(on) {
    if (!(on && live())) {
      if (wind) { var w = wind; wind = null; try { w.g.gain.setTargetAtTime(0.0001, AC.currentTime, 0.4); setTimeout(function () { try { w.src.stop(); w.lfo.stop(); } catch (e) {} }, 1500); } catch (e) {} }
      return;
    }
    if (wind) return;
    var c = AC, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    src.buffer = noiseBuf(c, 4); src.loop = true; f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 0.8;
    lfo.frequency.value = 0.08; lg.gain.value = 220; lfo.connect(lg); lg.connect(f.frequency);
    g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.setTargetAtTime(0.05, c.currentTime, 1.2);
    src.connect(f); f.connect(g); g.connect(master); src.start(); lfo.start();
    wind = { src: src, g: g, lfo: lfo };
  }
  var SPK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
  function muteBtn(extra) {
    return '<button type="button" class="gm-mute' + (extra ? ' ' + extra : '') + (muted ? ' is-off' : '') + '" aria-pressed="' + muted + '" title="' + (muted ? 'Sound is off: select to turn it on' : 'Sound is on: select to mute') + '">' +
      SPK + (muted ? '<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : '<path d="M16 8.5a4.5 4.5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>') +
      '</svg><span>' + (muted ? 'Sound off' : 'Sound on') + '</span></button>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.gm-mute'); if (!b) return;
    muted = !muted; try { localStorage.setItem(SKEY, muted ? 'off' : 'on'); } catch (x) {}
    $$('.gm-mute').forEach(function (x) { x.outerHTML = muteBtn(x.classList.contains('gm-mute--ctl') ? 'gm-mute--ctl' : 'gm-mute--head'); });
    if (muted) ambient(false); else { ctx(); setTimeout(function () { sfx.tap(); cue(null, st.v); }, 60); }
  });
  /* the mute button in the page header, beside "Live", on the game pages only */
  function headMute(on) {
    var old = $('.gm-mute--head'); if (old) old.parentNode.removeChild(old);
    if (!on) return;
    var net = $('#net'), wrap = document.createElement('div'); wrap.innerHTML = muteBtn('gm-mute--head');
    if (net) net.parentNode.insertBefore(wrap.firstChild, net); else { var h = $('header'); if (h) h.appendChild(wrap.firstChild); }
  }
  /* what to play when a new answer comes from the server */
  function cue(prev, v) {
    if (!v || !v.game || !st.route) { ambient(false); return; }
    ambient(v.phase === 'lobby' || v.phase === 'reveal');
    if (!prev || prev.game !== v.game) return;
    var moved = prev.phase !== v.phase || prev.idx !== v.idx, host = st.route === 'games';
    if (moved) st.lastSec = null;
    if (moved && v.phase === 'question') sfx.go();
    if (moved && v.phase === 'reveal') { if (host) sfx.reveal(); else if (v.me && v.me.answer == null) sfx.timeUp(); }
    if (!host && v.me && v.me.got != null && !(prev.me && prev.me.got != null && prev.idx === v.idx)) (v.me.got ? sfx.right : sfx.wrong)();
    if (host && v.phase === 'lobby' && prev.phase === 'lobby' && v.players > prev.players) sfx.join();
  }

  /* ---------------------------------------------------------------- talking to the server */
  var hostHeader = function () { var me = C.me(); return me && me.code ? { 'X-Camp-Code': encodeURIComponent(me.code) } : {}; };
  function get(host) {
    var q = host ? 'host=1' : 't=' + encodeURIComponent(mine.t || '') + '&r=' + (st.v && st.v.rev && st.v.me ? st.v.rev : 0);
    return fetch('api/game?' + q, { cache: 'no-store', headers: host ? hostHeader() : {} }).then(function (r) { return r.json().then(function (d) { if (!r.ok) throw d; return d; }); });
  }
  function post(path, body) {
    return fetch('api/game/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { d.status = r.status; throw d; } return d; }); });
  }
  var offline = function (e) { toast(e && e.error ? e.error : 'Could not reach the camp server. Check your connection.'); };
  function host(action, extra) {
    if (st.busy) return Promise.resolve();
    var me = C.me(), body = { code: me && me.code, by: me && me.name, action: action };
    for (var k in extra || {}) body[k] = extra[k];
    st.busy = true;
    return post('host', body).then(function (v) { st.busy = false; take(v); }, function (e) { st.busy = false; offline(e); });
  }
  /* a new answer from the server; draws again only when something changed */
  function take(v) {
    if (!v || v.same) { tickTimer(); return; }
    var prev = st.v; st.v = v; st.at = Date.now();
    cue(prev, v);
    if (v.gone && mine.t) { mine = {}; keepMine(); }
    var sig = JSON.stringify(v, function (k, x) { return k === 'left' ? undefined : x; });
    if (sig === st.sig) { tickTimer(); return; }
    st.sig = sig; draw();
  }
  function startPolling(route) {
    st.route = route;
    if (st.poll) return;
    var go = st.go = function () { if (document.hidden || !st.route || st.fetching) return; st.fetching = true; get(st.route === 'games').then(function (v) { st.fetching = false; take(v); }, function (e) { st.fetching = false; if (e && e.error) { stopPolling(); toast(e.error); } }); };
    go(); st.poll = setInterval(go, 1000); st.tick = setInterval(tickTimer, 200);
  }
  function stopPolling() { clearInterval(st.poll); clearInterval(st.tick); st.poll = st.tick = null; st.route = ''; st.sig = ''; }

  /* seconds left in the question, counted on this device between answers from the server */
  var leftMs = function () { var v = st.v; return v && v.left ? Math.max(0, v.left - (Date.now() - st.at)) : 0; };
  function tickTimer() {
    var v = st.v; if (!v || !v.left) return;
    var ms = leftMs(), n = $('#gm-secs'), bar = $('#gm-bar');
    if (n) n.textContent = Math.ceil(ms / 1000);
    /* a tick for each second: 3, 2, 1 before a question, then a soft clock while it is open (louder in the last five seconds) */
    var sec = Math.ceil(ms / 1000);
    if (sec !== st.lastSec) { st.lastSec = sec; if (v.phase === 'countdown' && sec >= 1 && sec <= 3) sfx.count(); else if (v.phase === 'question' && sec > 0 && sec < v.seconds) sfx.clock(sec <= 5); }
    if (bar && v.phase === 'question') bar.style.width = (100 * ms / (v.seconds * 1000)) + '%';
    /* the countdown or the answer pause has run out here: ask the server straight away rather than at the next poll */
    if (ms === 0 && v.phase !== 'question' && st.go && Date.now() - st.at > 300) st.go();
  }
  /* "Question 3 is coming": the 3-second countdown before each question */
  var countdown = function (v) { return '<div class="gm-count"><p class="gm-eyebrow">' + (v.idx === 0 ? 'Get ready' : 'Next question') + '</p><p class="gm-count__q">Question ' + (v.idx + 1) + ' of ' + v.total + '</p><span id="gm-secs">' + Math.max(1, Math.ceil(leftMs() / 1000)) + '</span></div>'; };
  /* classic mode moves on by itself after showing the answer */
  var autoNext = function (v) { return v.mode === 'classic' && v.phase === 'reveal' ? '<p class="gm-note">' + (v.idx + 1 < v.total ? 'Next question' : 'Final results') + ' in <b id="gm-secs">' + Math.ceil(leftMs() / 1000) + '</b></p>' : ''; };

  /* ---------------------------------------------------------------- shared bits */
  var ord = C.ord;
  var liveLink = function () { return C.mode() === 'server' ? location.origin + location.pathname.replace(/[^/]*$/, '') + 'live' : 'live.html'; };
  /* a link that opens Play with the game code filled in */
  var joinLink = function (pin) { var l = liveLink(); return (/^https?:/.test(l) ? l : location.href.replace(/[^/]*(#.*)?$/, '') + l) + '#/play/' + pin; };
  function copy(text, done) {
    var ok = function () { toast(done); }, old = function () {
      var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
      var r = false; try { r = document.execCommand('copy'); } catch (e) {} document.body.removeChild(t);
      if (r) ok(); else toast('Could not copy. ' + text);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, old); else old();
  }
  var zones = function () { return (C.db().zones || []).map(function (z) { return typeof z === 'string' ? z : z.name; }).filter(Boolean); };
  /* the top three on steps: 2nd, 1st, 3rd from left to right; players on the same score share a place */
  var CROWN = '<svg class="gm-pod__crown" viewBox="0 0 64 40" aria-hidden="true"><path d="M6 34L2 8l17 13L32 2l13 19 17-13-4 26z" fill="#f2c94c" stroke="#b8860b" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="2.5" r="2.5" fill="#fff4c2"/></svg>';
  /* how many players stand on the podium: the first three who scored at least one point */
  var podCount = function (top) { var n = 0; while (n < 3 && top[n] && top[n].score > 0) n++; return n; };
  /* opts.places (quiz competition, spelling bee): the list is a finished result, so everyone in the first three stands on it,
     each with the place given in `pos`, and no score is shown when there is none */
  function podium(top, opts) {
    opts = opts || {};
    var pos = [], i, n = opts.places ? Math.min(3, top.length) : podCount(top);
    for (i = 0; i < n; i++) pos[i] = opts.places ? Math.min(3, top[i].pos || i + 1) : i && top[i].score === top[i - 1].score ? pos[i - 1] : i + 1;
    return '<div class="gm-pod' + (opts.small ? ' gm-pod--sm' : '') + '">' + [1, 0, 2].map(function (i) {
      var p = i < n ? top[i] : null; if (!p) return '<div class="gm-pod__col gm-pod__col--' + (i + 1) + ' is-empty"><div class="gm-pod__step"></div></div>';
      var me = opts.me && p.name === opts.me, initials = p.name.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
      return '<div class="gm-pod__col gm-pod__col--' + (i + 1) + ' gm-pod__col--m' + pos[i] + (me ? ' is-me' : '') + '">' +
        '<div class="gm-pod__who">' + (pos[i] === 1 ? CROWN : '') + '<span class="gm-pod__face">' + esc(initials) + '</span><b>' + esc(p.name) + (me ? ' <em>(you)</em>' : '') + '</b>' + (p.zone ? '<small>' + esc(p.zone) + '</small>' : '') + (p.score == null ? '' : '<span class="gm-pod__score">' + p.score + '</span>') + '</div>' +
        '<div class="gm-pod__step"><span>' + pos[i] + '</span><small>' + ['', 'Gold', 'Silver', 'Bronze'][pos[i]] + '</small></div></div>';
    }).join('') + '</div>';
  }
  function topList(list, opts) {
    opts = opts || {};
    var rows = list.slice(0, opts.max || list.length), pos = 0;
    return '<ol class="gm-top">' + rows.map(function (p, i) {
      if (i === 0 || p.score !== rows[i - 1].score) pos = i + 1;
      if (i < (opts.from || 0)) return '';
      return '<li class="' + (pos <= 3 && p.score > 0 ? 'is-' + pos : '') + (opts.me && p.name === opts.me ? ' is-me' : '') + '"><span class="gm-top__pos">' + pos + '</span><span class="gm-top__name">' + esc(p.name) + (p.zone ? '<small>' + esc(p.zone) + '</small>' : '') + '</span><span class="gm-top__score">' + p.score + '</span></li>';
    }).join('') + '</ol>';
  }
  function answers(v, opts) {
    opts = opts || {};
    var shown = v.right != null && (v.phase === 'reveal' || v.phase === 'final'), most = Math.max.apply(null, (v.counts || [0]).concat(1));
    return '<div class="gm-ans' + (shown ? ' is-shown' : '') + '">' + v.q.a.map(function (a, i) {
      var cls = 'gm-ans__b gm-ans__b--' + i + (shown && i === v.right ? ' is-right' : '') + (shown && i !== v.right ? ' is-wrong' : '') + (opts.mine === i ? ' is-mine' + (opts.got === true ? ' is-got' : opts.got === false ? ' is-miss' : '') : '');
      var count = shown && v.counts ? '<span class="gm-ans__count"><i style="width:' + (100 * v.counts[i] / most) + '%"></i>' + v.counts[i] + '</span>' : '';
      var inner = '<span class="gm-ans__l">' + LETTERS[i] + '</span><span class="gm-ans__t">' + esc(a) + '</span>' + count;
      return opts.tap ? '<button class="' + cls + '" data-ans="' + i + '"' + (opts.mine != null ? ' disabled' : '') + '>' + inner + '</button>' : '<div class="' + cls + '">' + inner + '</div>';
    }).join('') + '</div>';
  }
  var timer = function (v) { return '<div class="gm-timer"><span id="gm-secs">' + Math.ceil(leftMs() / 1000) + '</span><div class="gm-timer__track"><i id="gm-bar" style="width:' + (100 * leftMs() / (v.seconds * 1000)) + '%"></i></div></div>'; };
  var qhead = function (v) { return '<p class="gm-eyebrow">Question ' + (v.idx + 1) + ' of ' + v.total + ' · ' + esc(v.q.cat || v.category) + '</p>'; };

  function draw() {
    var el = $('#gm'); if (!el || !st.v) return;
    if (st.route === 'play') drawPlay(el, st.v); else if (st.route === 'games') drawHost(el, st.v);
    tickTimer();
  }

  /* ---------------------------------------------------------------- delegates: #/play */
  C.view.play = function () {
    return '<div class="gm gm--play" id="gm"><p class="gm-wait">Connecting to the game…</p></div>';
  };
  /* the code from a shared join link (#/play/1234); dropped from the address once the player is in */
  var linkPin = function () { var m = /^#\/play\/(\d{4})/.exec(location.hash); return m ? m[1] : ''; };
  var dropLinkPin = function () { if (linkPin() && history.replaceState) history.replaceState(null, '', location.href.replace(/#.*$/, '#/play')); };
  function joinForm(el) {
    var zs = zones();
    el.innerHTML = '<section class="gm-card gm-join"><p class="gm-eyebrow">Virtual games</p><h1>Join the game</h1><p>Enter the code on the screen and your name. You only play for tonight’s game: no account needed.</p>' +
      '<div class="stack">' + C.fg('Game code', '<input class="input gm-pin" id="gj-pin" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0000" value="' + esc(linkPin()) + '">') + C.fg('Your name', C.txt('gj-name', player.name || '', 'text', 'As your friends know you')) +
      C.fg('Zone', C.sel('gj-zone', zs, player.zone || '', 'Choose your zone')) + '<button class="btn btn--primary gm-go" id="gj-go">Join</button></div></section>';
    var go = function () {
      var pin = $('#gj-pin').value.replace(/\D/g, ''), name = $('#gj-name').value.trim(), zone = $('#gj-zone').value;
      if (pin.length !== 4) { $('#gj-pin').classList.add('is-invalid'); toast('The game code has 4 digits'); return; }
      if (name.length < 2) { $('#gj-name').classList.add('is-invalid'); toast('Enter your name'); return; }
      player = { name: name, zone: zone }; try { localStorage.setItem(PKEY, JSON.stringify(player)); } catch (e) {}
      $('#gj-go').disabled = true;
      post('join', { pin: pin, name: name, zone: zone, t: mine.t }).then(function (d) { mine = { t: d.t }; keepMine(); st.sig = ''; dropLinkPin(); take(d.view); }, function (e) { $('#gj-go').disabled = false; offline(e); });
    };
    $('#gj-go').addEventListener('click', go);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.closest('.gm-join')) go(); });
  }
  /* ---------------------------------------------------------------- effects: right/wrong mark, buzz, confetti */
  var ICON = {
    right: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 25l7 7 15-16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    wrong: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M15 15l18 18M33 15L15 33" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    time: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="14" fill="none" stroke="currentColor" stroke-width="4"/><path d="M24 18v8l5 4M20 7h8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>'
  };
  var calm = function () { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  /* once per moment (key): a short buzz on phones that have one */
  function once(key) { if (st.once === key) return false; st.once = key; return true; }
  function buzz(p) { try { if (navigator.vibrate && !calm()) navigator.vibrate(p); } catch (e) {} }
  /* kind 'win': confetti in the camp colours falls over the screen; 'lose': a few soft grey drops drift down */
  function fx(kind) {
    if (calm()) return;
    var old = $('#gm-fx'); if (old) old.parentNode.removeChild(old);
    var cv = document.createElement('canvas'), ctx = cv.getContext && cv.getContext('2d'); if (!ctx) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2), W = window.innerWidth, H = window.innerHeight, win = kind === 'win';
    cv.id = 'gm-fx'; cv.className = 'gm-fx'; cv.width = W * dpr; cv.height = H * dpr; ctx.scale(dpr, dpr);
    document.body.appendChild(cv);
    var cols = win ? ['#e6284b', '#f2c94c', '#2f9e6b', '#3aa0e6', '#ffffff', '#c9a227'] : ['#8a8fa3', '#a9adbd', '#6f7487'];
    var ps = [], n = win ? 160 : 26, i;
    for (i = 0; i < n; i++) ps.push(win ? {
      x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35, vx: (Math.random() - .5) * 16, vy: -6 - Math.random() * 12,
      w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[i % cols.length], d: Math.random() * 400
    } : { x: Math.random() * W, y: -20 - Math.random() * H * .6, vx: 0, vy: 1.5 + Math.random() * 1.5, w: 3, h: 10 + Math.random() * 8, r: 0, vr: 0, c: cols[i % cols.length], d: 0 });
    var t0 = Date.now(), life = win ? 4200 : 3000;
    (function frame() {
      var t = Date.now() - t0; if (t > life || !cv.parentNode) { if (cv.parentNode) cv.parentNode.removeChild(cv); return; }
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.min(1, (life - t) / 800) * (win ? 1 : .45);
      ps.forEach(function (p) {
        if (t < p.d) return;
        if (win) { p.vx *= .985; p.vy = Math.min(p.vy + .32, 5); p.x += p.vx + Math.sin((t + p.d) / 300); p.r += p.vr; } else p.vy += .02;
        p.y += p.vy;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        if (win) { ctx.scale(1, Math.cos(p.r * 2)); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); } else { ctx.beginPath(); ctx.ellipse ? ctx.ellipse(0, 0, p.w, p.h / 2, 0, 0, 7) : ctx.rect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.fill(); }
        ctx.restore();
      });
      (window.requestAnimationFrame || function (f) { setTimeout(f, 16); })(frame);
    })();
  }
  /* the big right/wrong panel a player sees as soon as they answer */
  function feedback(v, me) {
    var got = me.got, k = got ? 'right' : 'wrong';
    /* a bold strip above the answers, which stay on screen with the player's pick outlined */
    return '<div class="gm-fb gm-fb--bar gm-fb--' + k + '"><span class="gm-fb__icon">' + ICON[k] + '</span><div><p class="gm-fb__h">' + (got ? 'Correct! +' + me.pts : 'Wrong answer') + '</p>' +
      '<p class="gm-fb__wait">' + (got ? '' : 'The right answer shows when the question closes. ') + v.answered + ' of ' + v.players + ' have answered.</p></div></div>';
  }
  function drawPlay(el, v) {
    if (!mine.t || !v.me || !v.game) { if (!$('.gm-join', el)) joinForm(el); return; }
    var me = v.me, out = '';
    if (v.phase === 'lobby') {
      out = '<section class="gm-card gm-center"><p class="gm-eyebrow">' + esc(v.category) + ' · game ' + esc(v.pin) + '</p><h1>You’re in, ' + esc(me.name) + '!</h1>' + (me.zone ? '<p>' + esc(me.zone) + '</p>' : '') +
        (me.ready ? '<p class="gm-big">Ready</p><p>Waiting for the host to start. ' + v.ready + ' of ' + v.players + ' players are ready.</p>' : '<button class="btn btn--primary gm-go" id="gp-ready">I’m ready</button><p>' + v.players + ' player' + (v.players === 1 ? '' : 's') + ' in the game so far.</p>') +
        '<p><a class="link" href="#" id="gp-leave">Leave the game</a></p></section>';
    } else if (v.phase === 'countdown') {
      out = '<section class="gm-card gm-center gm-fill">' + countdown(v) + '<p>' + me.score + ' points so far</p></section>';
    } else if (v.phase === 'question') {
      out = '<section class="gm-card gm-card--stage gm-fill">' + qhead(v) + timer(v) + '<h2 class="gm-q">' + esc(v.q.text) + '</h2>' + (me.answer != null && me.got != null ? feedback(v, me) : '') + answers(v, { tap: 1, mine: me.answer, got: me.got }) + '</section>';
      if (me.got != null && once('a' + v.game + ':' + v.idx)) buzz(me.got ? 40 : [60, 60, 60]);
    } else if (v.phase === 'reveal') {
      var right = me.answer === v.right, none = me.answer == null;
      out = '<section class="gm-card gm-center gm-result ' + (right ? 'is-right' : none ? 'is-none' : 'is-wrong') + '"><p class="gm-eyebrow">Question ' + (v.idx + 1) + ' of ' + v.total + '</p>' +
        '<span class="gm-fb__icon">' + ICON[right ? 'right' : none ? 'time' : 'wrong'] + '</span><h1>' + (right ? 'Correct! +' + me.pts : none ? 'Time up' : 'Wrong answer') + '</h1>' +
        (right ? '' : '<p class="gm-result__ans">The right answer: <b>' + LETTERS[v.right] + '. ' + esc(v.q.a[v.right]) + '</b></p>') + '<p class="gm-big">' + me.score + ' points</p><p>You are ' + ord(me.rank) + ' of ' + v.players + '.</p>' + autoNext(v) + '</section>' +
        '<section class="gm-card"><p class="gm-eyebrow">Top five</p>' + topList(v.top || [], { me: me.name }) + '</section>';
    } else if (v.phase === 'final') {
      var onPod = me.score > 0 && me.rank > 0 && me.rank <= 3;
      out = '<section class="gm-card gm-center gm-end ' + (onPod ? 'is-podium' : 'is-off') + '"><p class="gm-eyebrow">Final results · ' + esc(v.category) + '</p>' + (onPod ? '<p class="gm-end__medal gm-end__medal--' + me.rank + '">' + ['', 'Gold', 'Silver', 'Bronze'][me.rank] + '</p>' : '') +
        '<h1>' + (onPod ? 'You made the top three!' : me.score ? 'You finished ' + ord(me.rank) : 'No points this time') + '</h1>' + (onPod ? '<p>You finished ' + ord(me.rank) + ' of ' + v.players + '.</p>' : '<p>Not on the podium tonight. Try again tomorrow!</p>') + '<p class="gm-big">' + me.score + ' points</p><p>' + me.correct + ' of ' + (v.idx + 1) + ' answers right.</p>' +
        '<div class="gm-row"><button class="btn btn--primary" id="gp-img">Download leaderboard image</button><button class="btn btn--quiet" id="gp-done">Done</button></div></section>' +
        '<section class="gm-card"><p class="gm-eyebrow">Podium</p>' + podium(v.top || [], { me: me.name, small: 1 }) + ((v.top || []).length > podCount(v.top || []) ? topList(v.top || [], { me: me.name, max: 5, from: podCount(v.top || []) }) : '').replace(/<\/ol>$/, me.rank > 5 ? '<li class="is-me"><span class="gm-top__pos">' + me.rank + '</span><span class="gm-top__name">' + esc(me.name) + (me.zone ? '<small>' + esc(me.zone) + '</small>' : '') + '</span><span class="gm-top__score">' + me.score + '</span></li></ol>' : '</ol>') + '</section>';
    }
    el.innerHTML = out;
    if (v.phase === 'final' && once('f' + v.game)) { fx(onPod ? 'win' : 'lose'); (onPod ? sfx.win : sfx.lose)(); buzz(onPod ? [80, 60, 80, 60, 160] : 120); }
    var r = $('#gp-ready'); if (r) r.addEventListener('click', function () { r.disabled = true; post('ready', { t: mine.t }).then(take, offline); });
    var lv = $('#gp-leave'); if (lv) lv.addEventListener('click', function (e) { e.preventDefault(); post('leave', { t: mine.t }).then(null, function () {}); mine = {}; keepMine(); st.sig = ''; joinForm(el); });
    $$('[data-ans]', el).forEach(function (b) { b.addEventListener('click', function () {
      sfx.tap(); var c = Number(b.dataset.ans); $$('[data-ans]', el).forEach(function (x) { x.disabled = true; }); b.classList.add('is-mine');
      post('answer', { t: mine.t, idx: v.idx, c: c }).then(take, function (e) { if (e && e.view) take(e.view); offline(e); });
    }); });
    var im = $('#gp-img'); if (im) im.addEventListener('click', function () { boardImage({ category: v.category, date: new Date().toISOString(), questions: v.idx + 1, players: v.top || [] }, me.name); });
    var dn = $('#gp-done'); if (dn) dn.addEventListener('click', function () { mine = {}; keepMine(); st.sig = ''; joinForm(el); });
  }

  /* ---------------------------------------------------------------- officers: #/games */
  C.view.games = function () {
    var past = (C.db().games || []);
    return C.head('Virtual games', 'Virtual games', 'A live quiz on phones, shown on the projector. Pick a category, share the code, and start when everyone is ready.', '<a class="btn btn--quiet" href="#/play">Join as a player</a>') +
      (C.canEdit() ? '<div class="gm gm--host" id="gm"><p class="gm-wait">Loading…</p></div>' : C.me() ? '<section class="card"><div class="card__body"><p>Your account does not include Virtual games. Ask an admin to add it.</p></div></section>' : '<section class="card"><div class="card__body"><p>Sign in to run a game. Players join at <b>' + esc(liveLink()) + '</b>, under Play.</p><p style="margin-top:12px"><button class="btn btn--primary" data-signin>Sign in to run a game</button></p></div></section>') +
      '<section class="card" style="margin-top:24px"><div class="card__head"><h2>Past games</h2></div>' + (past.length ? '<div class="table-wrap gm-past"><table><thead><tr><th>Date</th><th>Category</th><th>Players</th><th>Winner</th><th></th></tr></thead><tbody>' + past.map(function (g) {
        var w = g.players[0];
        return '<tr><td>' + esc(C.fmtWhen(g.date)) + '</td><td>' + esc(g.category) + '<br><small>' + g.questions + ' questions</small></td><td>' + g.players.length + '</td><td>' + (w ? esc(w.name) + (w.zone ? ', ' + esc(w.zone) : '') + ' (' + w.score + ')' : '') + '</td>' +
          '<td class="gm-past__act"><button class="btn btn--sm" data-gimg="' + esc(g.id) + '">Leaderboard image</button>' + (C.canEdit() ? ' <button class="btn btn--sm btn--quiet" data-gdel="' + esc(g.id) + '">Delete</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty"><b>No games yet</b>Finished games are kept here with their leaderboard.</div>') + '</section>';
  };
  function setup(el, v) {
    var cats = v.categories || [];
    el.innerHTML = '<section class="card"><div class="card__head"><h2>Start a game</h2></div><div class="card__body"><div class="form-grid">' +
      C.fg('Category', C.sel('gh-cat', cats.map(function (c) { return [c.id, c.name + ' (' + c.count + ' questions)']; }), cats[0] && cats[0].id), true) +
      C.fg('How the game moves on', C.sel('gh-mode', [['classic', 'Classic: the next question comes by itself'], ['host', 'Officer-paced: you move to the next question']], 'classic'), true,
        'Classic: a question closes when everyone has answered or time runs out, the answer shows for 5 seconds, then the next question. Officer-paced: the answer stays on screen until you select Next question. Every question starts with a 3-second countdown.') +
      C.fg('Questions', C.sel('gh-count', [10, 15, 20, 25, 30], 15)) + C.fg('Seconds for each question', C.sel('gh-secs', [10, 15, 20, 30, 45], 15)) +
      '</div><p style="margin-top:16px">' + (cats.length ? '<button class="btn btn--primary" id="gh-create">Create game</button>' : 'No questions are installed yet (the quiz folder on the server is empty).') + '</p>' +
      '<p class="gm-note">Questions not asked in an earlier game come first, so each night gets new ones until a category runs out.</p></div></section>';
    var b = $('#gh-create'); if (b) b.addEventListener('click', function () { host('create', { category: $('#gh-cat').value, count: Number($('#gh-count').value), seconds: Number($('#gh-secs').value), mode: $('#gh-mode').value }); });
  }
  function drawHost(el, v) {
    if (!v.game) return setup(el, v);
    var stage = '', ctl = '';
    if (v.phase === 'lobby') {
      var list = v.list || [];
      stage = '<div class="gm-lobby"><div class="gm-joinat">' + (window.CAMP_QR ? '<div class="gm-qrbox"><div class="gm-qr">' + window.CAMP_QR.svg(joinLink(v.pin)) + '</div><p class="gm-qr__cap">Scan to join</p></div>' : '') + '<div class="gm-codebox"><p class="gm-eyebrow">Game code</p><p class="gm-code">' + esc(v.pin) + '</p>' +
        '<div class="gm-share"><button class="gm-share__b" data-copy="code">' + ICON.copy + '<span>Copy code</span></button><button class="gm-share__b" data-copy="link">' + ICON.link + '<span>Copy link</span></button>' + (navigator.share ? '<button class="gm-share__b" data-share>' + ICON.share + '<span>Share</span></button>' : '') + '</div>' +
        '<p>or go to <b>' + esc(liveLink().replace(/^https?:\/\//, '')) + '</b> → Play</p><p class="gm-joinat__cat">' + esc(v.category) + ' · ' + v.total + ' questions</p></div></div>' +
        '<div class="gm-players"><p class="gm-eyebrow">' + v.players + ' joined · ' + v.ready + ' ready</p><ul>' + list.map(function (p) { return '<li class="' + (p.ready ? 'is-ready' : '') + '" data-pl="' + esc(p.id) + '" title="Select to remove">' + esc(p.name) + (p.zone ? ' <small>' + esc(p.zone) + '</small>' : '') + '</li>'; }).join('') + '</ul>' + (list.length ? '' : '<p>Waiting for players…</p>') + '</div></div>';
      ctl = '<button class="btn btn--primary" data-h="start"' + (v.players ? '' : ' disabled') + '>Start the game</button><button class="btn btn--quiet" data-h="end" data-confirm="Cancel this game? Everyone who joined is sent back.">Cancel game</button>';
    } else if (v.phase === 'countdown') {
      stage = countdown(v);
      ctl = '<button class="btn btn--quiet" data-h="end" data-confirm="End the game now? The leaderboard so far becomes the final result.">End game</button>';
    } else if (v.phase === 'question' || v.phase === 'reveal') {
      stage = qhead(v) + (v.phase === 'question' ? timer(v) : '') + '<h2 class="gm-q">' + esc(v.q.text) + '</h2>' + answers(v) +
        (v.phase === 'question' ? '<p class="gm-note">' + v.answered + ' of ' + v.players + ' have answered</p>' : autoNext(v) + '<div class="gm-reveal-top"><p class="gm-eyebrow">Top five</p>' + topList((v.top || []).slice(0, 5)) + '</div>');
      ctl = v.phase === 'question' ? '<button class="btn btn--primary" data-h="reveal">Show the answer now</button>' : '<button class="btn ' + (v.mode === 'classic' ? 'btn--quiet' : 'btn--primary') + '" data-h="next">' + (v.mode === 'classic' ? 'Go on now' : v.idx + 1 < v.total ? 'Next question' : 'Show final results') + '</button>';
      ctl += '<button class="btn btn--quiet" data-h="end" data-confirm="End the game now? The leaderboard so far becomes the final result.">End game</button>';
    } else {
      var top = v.top || [];
      stage = '<p class="gm-eyebrow">Final results · ' + esc(v.category) + '</p>' + podium(top) + (top.length > podCount(top) ? '<div class="gm-reveal-top">' + topList(top, { from: podCount(top), max: 50 }) + '</div>' : '');
      ctl = '<button class="btn btn--primary" id="gh-img">Download leaderboard image</button><button class="btn btn--quiet" data-h="close">Close game</button>';
    }
    if (v.phase === 'final' && once('h' + v.game)) { fx('win'); sfx.win(); }
    el.innerHTML = '<div class="gm-stage" id="gm-stage">' + stage + '</div><div class="gm-ctl">' + ctl + '<button class="btn btn--quiet" id="gh-full">Full screen</button>' + muteBtn('gm-mute--ctl') + '</div>';
    $$('[data-h]', el).forEach(function (b) { b.addEventListener('click', function () { var a = b.dataset.h; if (b.dataset.confirm) C.confirmBox('Are you sure?', b.dataset.confirm, a === 'end' && v.phase === 'lobby' ? 'Cancel game' : 'End game', function () { host(a); }); else host(a); }); });
    var invite = function () { return 'Join tonight\u2019s SUDAI Youth-wing virtual game (' + v.category + '). Game code: ' + v.pin + '. Open ' + joinLink(v.pin) + ' on your phone.'; };
    $$('[data-copy]', el).forEach(function (b) { b.addEventListener('click', function () {
      var what = b.dataset.copy; copy(what === 'code' ? String(v.pin) : joinLink(v.pin), what === 'code' ? 'Game code copied' : 'Join link copied: it opens the game with the code filled in');
    }); });
    $$('[data-share]', el).forEach(function (b) { b.addEventListener('click', function () {
      navigator.share({ title: 'SUDAI virtual game', text: invite().replace(/ Open .*$/, ''), url: joinLink(v.pin) }).then(null, function (e) { if (!e || e.name !== 'AbortError') copy(invite(), 'Invitation copied'); });
    }); });
    $$('[data-pl]', el).forEach(function (li) { li.addEventListener('click', function () { C.confirmBox('Remove this player?', esc(li.textContent) + ' is taken out of the game.', 'Remove', function () { host('remove', { player: li.dataset.pl }); }); }); });
    var im = $('#gh-img'); if (im) im.addEventListener('click', function () { boardImage({ category: v.category, date: new Date().toISOString(), questions: v.idx + 1, players: v.top || [] }); });
    $('#gh-full').addEventListener('click', function () { var s = $('#gm'); var f = s.requestFullscreen || s.webkitRequestFullscreen; if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else if (f) f.call(s); });
  }

  /* ---------------------------------------------------------------- leaderboard image (1080 x 1350, camp flyer style) */
  var bg = null;
  function loadBg() { return bg || (bg = new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { bg = null; no(); }; i.src = 'assets/img/game-board.jpg'; })); }
  function fonts() { if (!document.fonts || !document.fonts.load) return Promise.resolve(); return Promise.all(['800 40px "Hanken Grotesk"', '700 20px "Hanken Grotesk"', '600 20px "Hanken Grotesk"'].map(function (f) { return document.fonts.load(f); })).catch(function () {}); }
  var HF = '"Hanken Grotesk", "Helvetica Neue", Arial, sans-serif';
  function rrect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function fit(x, s, max) { if (x.measureText(s).width <= max) return s; while (s.length > 1 && x.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; }
  function grad(x, y0, y1, a, b) { var g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  function boardImage(res, meName) {
    toast('Preparing the image…');
    Promise.all([loadBg(), fonts()]).then(function (got) {
      var img = got[0], cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
      var x = cv.getContext('2d'); x.drawImage(img, 0, 0, 1080, 1350); x.textBaseline = 'alphabetic';
      /* title, with "Leaderboard" in script already in the background */
      x.textAlign = 'center'; x.font = '800 74px ' + HF; x.shadowColor = 'rgba(8,8,51,.35)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
      x.fillStyle = grad(x, 200, 270, '#ffffff', '#cfeafb'); x.fillText('VIRTUAL GAMES', 540, 268); x.shadowColor = 'transparent';
      /* pill: category, date, players */
      var when = new Date(res.date), label = res.category + '  ·  ' + (isNaN(when) ? '' : when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + '  ·  ') + res.players.length + ' players';
      x.font = '700 23px ' + HF; label = fit(x, label, 820); var pw = x.measureText(label).width + 56;
      x.shadowColor = 'rgba(8,8,51,.3)'; x.shadowBlur = 14; x.shadowOffsetY = 6; rrect(x, 540 - pw / 2, 418, pw, 48, 24); x.fillStyle = grad(x, 418, 466, '#fde3cc', '#f6a565'); x.fill(); x.shadowColor = 'transparent';
      x.fillStyle = '#2b2a7e'; x.fillText(label, 540, 450);
      /* rows: top ten, plus this player's own row when they are further down */
      var list = res.players, rows = [], pos = 0, meAt = -1;
      list.forEach(function (p, i) { if (i === 0 || p.score !== list[i - 1].score) pos = i + 1; p._pos = pos; if (meName && p.name === meName) meAt = i; });
      rows = list.slice(0, 10); if (meAt >= 10) rows.push(null, list[meAt]);
      var y = 496, h = 58, gap = 8, x0 = 49, w = 982;
      if (rows.length < 10) y += Math.round((10 - rows.length) * (h + gap) / 2);
      rows.forEach(function (p) {
        if (!p) { x.fillStyle = '#ffffff'; x.font = '800 30px ' + HF; x.textAlign = 'center'; x.fillText('···', 540, y + 24); y += 36; return; }
        var me = meName && p.name === meName;
        x.shadowColor = 'rgba(8,8,51,.22)'; x.shadowBlur = 14; x.shadowOffsetY = 6; rrect(x, x0, y, w, h, 14);
        x.fillStyle = me ? grad(x, y, y + h, '#fde3cc', '#f6a565') : grad(x, y, y + h, '#f6fbff', '#dcefff'); x.fill(); x.shadowColor = 'transparent';
        x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke();
        var medal = { 1: ['#ffe38a', '#d99a14'], 2: ['#f4f6fa', '#a9b3c4'], 3: ['#f6c08f', '#b8692e'] }[p._pos];
        x.beginPath(); x.arc(x0 + 40, y + h / 2, 21, 0, Math.PI * 2); x.fillStyle = medal ? grad(x, y + 8, y + h - 8, medal[0], medal[1]) : '#2b2a7e'; x.fill();
        x.textAlign = 'center'; x.font = '800 21px ' + HF; x.fillStyle = medal ? '#2b2a7e' : '#ffffff'; x.fillText(String(p._pos), x0 + 40, y + h / 2 + 7);
        x.textAlign = 'right'; x.font = '800 30px ' + HF; x.fillStyle = '#2b2a7e'; x.fillText(String(p.score), x0 + w - 26, y + h / 2 + 10);
        var sw = x.measureText(String(p.score)).width; x.font = '600 17px ' + HF; x.fillStyle = '#0a75b8';
        if (p.correct != null) x.fillText(p.correct + ' right', x0 + w - 26 - sw - 18, y + h / 2 + 7);
        x.textAlign = 'left'; x.font = '800 27px ' + HF; x.fillStyle = '#2b2a7e';
        var name = fit(x, p.name, 470); x.fillText(name, x0 + 78, y + h / 2 + 9);
        if (p.zone) { var nw = x.measureText(name).width; x.font = '600 18px ' + HF; x.fillStyle = '#0a75b8'; x.fillText(fit(x, p.zone, 600 - nw), x0 + 78 + nw + 14, y + h / 2 + 8); }
        y += h + gap;
      });
      /* tagline over the mosque silhouette */
      x.textAlign = 'center'; x.font = '800 30px ' + HF; x.fillStyle = '#ffffff'; x.shadowColor = 'rgba(8,8,51,.4)'; x.shadowBlur = 12;
      x.fillText(rows.length ? 'Well played, ' + (list[0] ? fit(x, list[0].name, 420) : '') + '!' : 'No players', 540, 1228); x.shadowColor = 'transparent';
      var url; try { url = cv.toDataURL('image/jpeg', 0.92); } catch (e) { toast('This browser could not make the image'); return; }
      var file = 'virtual-games-' + String(res.category).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + (isNaN(when) ? 'leaderboard' : when.toISOString().slice(0, 10)) + '.jpg';
      var m = C.modal('Leaderboard image', '<img class="gm-shot" src="' + url + '" alt="Leaderboard"><p class="gm-note">If the download does not start, press and hold the picture to save it.</p>', '<button class="btn btn--quiet" data-close>Close</button><a class="btn btn--primary" download="' + file + '" href="' + url + '">Download</a>');
      return m;
    }, function () { toast('Could not load the image background. Check your connection.'); });
  }

  /* past games: image and delete */
  function bindPast() {
    $$('[data-gimg]').forEach(function (b) { b.addEventListener('click', function () { var g = (C.db().games || []).filter(function (x) { return x.id === b.dataset.gimg; })[0]; if (g) boardImage(g); }); });
    $$('[data-gdel]').forEach(function (b) { b.addEventListener('click', function () { var g = (C.db().games || []).filter(function (x) { return x.id === b.dataset.gdel; })[0]; if (!g) return;
      C.confirmBox('Delete this game?', 'The ' + esc(g.category) + ' game of ' + esc(C.fmtWhen(g.date)) + ' and its leaderboard are removed.', 'Delete', function () { C.say([{ c: 'games', id: g.id, v: null }], 'Deleted the ' + g.category + ' virtual game of ' + C.fmtWhen(g.date)); }); }); });
  }

  /* called by camp.js after every page is drawn */
  window.CAMP_GAMES = {
    podium: podium, fx: fx,   /* the quiz competition and the spelling bee end on the same podium and confetti */
    bind: function (p) {
      var route = p[0] === 'play' ? 'play' : p[0] === 'games' && C.canEdit() ? 'games' : '';
      document.body.classList.toggle('is-play', p[0] === 'play');
      if (p[0] === 'games') bindPast();
      headMute(!!route);
      if (!route) { stopPolling(); ambient(false); return; }
      if (st.route !== route) { st.v = null; st.sig = ''; }
      st.sig = ''; startPolling(route);
      if (st.v) draw();
    }
  };
})();
