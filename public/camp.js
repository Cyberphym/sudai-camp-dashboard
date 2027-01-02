/* SUDAI camp dashboard: schedule, activity logs, participants, competitions and leaderboards.
   One page, hash routes, no dependencies.
   - With server.js running, every device shares the same data (saved in camp-data.json on that computer).
   - Opened on its own (no server), it keeps the data in this browser only, which is handy for trying it out. */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var uid = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var t12 = function (t) { if (!t) return ''; var p = t.split(':'), h = Number(p[0]); return (h % 12 || 12) + ':' + p[1] + (h < 12 ? 'am' : 'pm'); };
  var fmtWhen = function (d) { var x = new Date(d); return isNaN(x) ? d : x.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  var ord = function (n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  var initials = function (n) { return n.split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ''; }).join('').toUpperCase(); };
  var ICON = {
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z', cal: 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14v10z',
    people: 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.330 0-7 1.170-7 3.500V19h14v-2.500C15 14.170 10.330 13 8 13zm8 0c-.290 0-.620.020-.970.050A4.200 4.200 0 0 1 17 16.500V19h6v-2.500c0-2.330-4.670-3.500-7-3.500z',
    star: 'M12 17.270L18.180 21l-1.640-7.030L22 9.240l-7.190-.610L12 2 9.190 8.630 2 9.240l5.460 4.730L5.820 21z', chart: 'M5 9.200h3V19H5V9.200zM10.600 5h2.800v14h-2.800V5zm5.600 8H19v6h-2.800v-6z',
    key: 'M12.65 10C11.83 7.67 9.61 6 7 6c-3.31 0-6 2.69-6 6s2.69 6 6 6c2.61 0 4.83-1.67 5.65-4H17v4h4v-4h2v-4H12.65zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z',
    cog: 'M19.140 12.940a7.070 7.070 0 0 0 0-1.880l2.030-1.580a.500.500 0 0 0 .120-.610l-1.920-3.320a.500.500 0 0 0-.590-.220l-2.390.960a7 7 0 0 0-1.620-.940l-.360-2.540A.490.490 0 0 0 13.920 2h-3.840a.490.490 0 0 0-.480.410l-.360 2.540a7 7 0 0 0-1.620.940l-2.390-.960a.490.490 0 0 0-.590.220L2.720 8.470a.480.480 0 0 0 .120.610l2.030 1.580a7.070 7.070 0 0 0 0 1.880l-2.030 1.580a.500.500 0 0 0-.120.610l1.920 3.320c.120.220.370.290.590.220l2.390-.960c.500.380 1.030.700 1.620.940l.360 2.540c.050.240.240.410.480.410h3.840c.240 0 .440-.170.470-.410l.360-2.540a7 7 0 0 0 1.620-.940l2.390.960c.220.080.470 0 .590-.220l1.920-3.320a.480.480 0 0 0-.120-.610l-2.010-1.580zM12 15.600A3.600 3.600 0 1 1 12 8.400a3.600 3.600 0 0 1 0 7.200z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z', search: 'M9.500 3a6.500 6.500 0 0 1 4.940 10.730l.270.270h.790l5 5-1.500 1.500-5-5v-.790l-.270-.270A6.500 6.500 0 1 1 9.500 3zm0 2a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z',
    menu: 'M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z', inbox: 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 12h-4a3 3 0 0 1-6 0H5V5h14v10z',
    bee: 'M5 4v3h5.500v12h3V7H19V4H5z',
    quiz: 'M12 2a10 10 0 100 20 10 10 0 000-20zm1 17h-2v-2h2v2zm2.070-7.750l-.900.920C13.450 12.900 13 13.500 13 15h-2v-.500c0-1.100.450-2.100 1.170-2.830l1.240-1.260A2 2 0 1010 9H8a4 4 0 118 0c0 .880-.360 1.680-.930 2.250z', game: 'M21 6H3a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.500 2a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3zm4-3a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3z'
  };
  var icon = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICON[k] + '"/></svg>'; };

  /* ---------------------------------------------------------------- data */
  var KEY = 'sudai-camp-db-v1', MEKEY = 'sudai-camp-me';
  var db = null, mode = 'local', me = null;
  try { me = JSON.parse(localStorage.getItem(MEKEY)); } catch (e) {}
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var COLLECTIONS = ['sessions', 'logs', 'participants', 'competitions', 'entries', 'games', 'nominations'];
  function applyLocal(ops, note) {
    ops.forEach(function (op) {
      if (op.settings) { for (var k in op.settings) db.settings[k] = op.settings[k]; return; }
      if (!Array.isArray(db[op.c])) return;   /* changes only the server makes, such as a new zone code */
      var list = db[op.c], i = list.map(function (r) { return r.id; }).indexOf(op.id);
      if (op.v === null) { if (i > -1) list.splice(i, 1); }
      else { var rec = clone(op.v); rec.id = op.id; if (i > -1) list[i] = rec; else list.push(rec); }
    });
    if (note) { db.activity.unshift({ who: me ? me.name : 'Officer', what: note, when: new Date().toISOString() }); db.activity.length = Math.min(db.activity.length, 300); }
  }
  function upgradeSeed(db, SEED) {
    /* adds competitions (and the sports timetable) that were put into the starting list after this data was first created, brings the untouched
       ones up to date, and takes out untouched ones that were dropped from the list (sisters' table tennis, c7; the mixed spelling bee, c9, split into junior and senior in starting list 9) */
    if ((db.settings.seedVersion || 1) >= (SEED.settings.seedVersion || 1)) return false;
    /* the sports timetable (items sp01, sp02 ...) arrived with starting list 6; added once, so an item an officer deletes stays deleted */
    if ((db.settings.seedVersion || 1) < 6) SEED.sessions.forEach(function (ss) { if (/^sp\d/.test(ss.id) && !db.sessions.some(function (x) { return x.id === ss.id; })) db.sessions.push(JSON.parse(JSON.stringify(ss))); });
    /* the CBS programs (items cbs01, cbs02 ...) arrived with starting list 8, also added once; they replace the placeholder "Radio ITC / Crew session / CBS" items where those were never logged or changed */
    if ((db.settings.seedVersion || 1) < 8) {
      SEED.sessions.forEach(function (ss) { if (/^cbs\d/.test(ss.id) && !db.sessions.some(function (x) { return x.id === ss.id; })) db.sessions.push(JSON.parse(JSON.stringify(ss))); });
      db.sessions = db.sessions.filter(function (x) { return !(x.title === 'Radio ITC / Crew session / CBS' && !db.logs.some(function (l) { return l.id === x.id; })); });
    }
    /* starting list 9 shows gender as brothers and sisters: the sports categories "Male" and "Female" are renamed (a label only, so also where results exist) */
    if ((db.settings.seedVersion || 1) < 9) db.competitions.forEach(function (c) { if (c.category === 'Male') c.category = 'Brothers'; else if (c.category === 'Female') c.category = 'Sisters'; });
    /* starting list 10 gives the Qur'an and Quiz competitions their Junior (JS 3 and below) or Senior (SS 1 to SS 3) classes: a rule that only
       warns, so it is added whatever their status, but never over classes an officer has set, nor a note they wrote */
    if ((db.settings.seedVersion || 1) < 10) ['c1', 'c2', 'c3', 'c4'].forEach(function (id) {
      var cur = db.competitions.filter(function (c) { return c.id === id; })[0], sc = SEED.competitions.filter(function (c) { return c.id === id; })[0];
      if (!cur || !sc) return; if (!(cur.classes || []).length) cur.classes = sc.classes.slice(); if (!cur.notes) cur.notes = sc.notes;
    });
    /* starting list 12: one representative per zone in each Qur'an competition, a team of two in each Quiz competition.
       Limits only, so set whatever the status, but never over a limit an officer has set */
    if ((db.settings.seedVersion || 1) < 12) db.competitions.forEach(function (c) {
      if ((c.id === 'c1' || c.id === 'c2') && c.perZone == null && c.entrant === 'participant') c.perZone = 1;
      if ((c.id === 'c3' || c.id === 'c4') && c.squadMax == null && c.entrant === 'zone') c.squadMax = 2;
    });
    var used = function (c) { return db.entries.some(function (e) { return e.comp === c.id; }); }, fresh = function (c) { return !c.bracket && c.status === 'Upcoming'; };
    db.competitions = db.competitions.filter(function (c) { return ['c7', 'c9'].indexOf(c.id) < 0 || used(c) || !fresh(c); });
    SEED.competitions.forEach(function (sc, i) {
      var cur = db.competitions.filter(function (c) { return c.id === sc.id; })[0];
      /* a new one goes just after the one before it in the starting list, so the sisters' exam sits beside the brothers' */
      if (!cur) { var prev = i ? db.competitions.map(function (c) { return c.id; }).indexOf(SEED.competitions[i - 1].id) : -1; db.competitions.splice(prev > -1 ? prev + 1 : db.competitions.length, 0, JSON.parse(JSON.stringify(sc))); return; }
      if (!fresh(cur)) return;
      if (!used(cur)) { cur.name = sc.name; cur.type = sc.type; cur.category = sc.category; cur.entrant = sc.entrant; cur.rank = sc.rank; }
      ['medals', 'unit', 'squadMax', 'perZone', 'gender', 'classes'].forEach(function (k) { if (sc[k] != null && cur[k] == null) cur[k] = sc[k]; });
      if (!cur.notes && sc.notes) cur.notes = sc.notes;
    });
    if (!db.settings.classes) db.settings.classes = SEED.settings.classes.slice();
    db.settings.seedVersion = SEED.settings.seedVersion; return true;
  }
  /* fill in anything a saved copy or backup is missing (same rules as normalise() in server.js) */
  function normalise(d) {
    var S = window.CAMP_SEED;
    ['sessions', 'logs', 'participants', 'competitions', 'entries', 'activity', 'games', 'nominations'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; });
    if (!Array.isArray(d.days) || !d.days.length) d.days = clone(S.days);
    if (!Array.isArray(d.zones) || !d.zones.length) d.zones = clone(S.zones);
    if (!d.settings || typeof d.settings !== 'object' || Array.isArray(d.settings)) d.settings = {};
    if (!Array.isArray(d.settings.categories)) d.settings.categories = S.settings.categories.slice();
    if (!d.settings.campName) d.settings.campName = S.settings.campName;
    d.version = Number(d.version) || 1;
    delete d.access; delete d.locked; delete d.same;
    return d;
  }
  /* signed-in officers send the code when reading, so the server includes phone and registration numbers */
  var codeHeader = function () { return me && me.code ? { 'X-Camp-Code': encodeURIComponent(me.code) } : {}; };
  /* the server answered without the officer's data: the stored code is no longer accepted (it was changed) */
  function checkAccess(d) {
    /* the server says which account this is with every full copy, so a change an admin makes reaches the device */
    if (me && d.access === 'full' && d.me) { if (!d.me.main) me.name = d.me.name; me.user = d.me.user; me.role = d.me.role; me.areas = d.me.areas; saveMe(); }
    if (!me || !me.code || d.access !== 'public' || d.locked) return;
    me = null; try { localStorage.removeItem(MEKEY); } catch (e) {}
    toast('Your sign-in is no longer accepted. Sign in again.');
  }
  var store = {
    init: function () {
      return (location.protocol === 'file:' ? Promise.reject() : fetch('api/state', { cache: 'no-store', headers: codeHeader() })).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { if (!d.sessions) throw 0; checkAccess(d); db = d; mode = 'server'; })
        .catch(function () { mode = 'local'; try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {} if (!db || !db.sessions) db = clone(window.CAMP_SEED); normalise(db); if (upgradeSeed(db, window.CAMP_SEED)) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} } });
    },
    /* save a list of changes; returns a promise */
    commit: function (ops, note) {
      applyLocal(ops, mode === 'local' ? note : null);
      if (mode === 'local') { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} return Promise.resolve(true); }
      return fetch('api/op', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: me && me.code, by: me && me.name, ops: ops, note: note }) })
        .then(function (r) {
          if (r.status === 403) return r.json().catch(function () { return {}; }).then(function (d) {
            /* denied: signed in, but the account does not include this section; otherwise the sign-in itself was refused */
            if (d.denied) toast(d.error); else { me = null; localStorage.removeItem(MEKEY); toast('Your sign-in was not accepted. Sign in again.'); }
            return store.refresh(true).then(function () { return false; }); });
          /* any other refusal (for example too many wrong codes): show why and reload the server's copy, which drops the unsaved change */
          if (!r.ok) return r.json().catch(function () { return {}; }).then(function (d) { toast(d.error || 'The change was not saved. Try again.'); return store.refresh(true).then(function () { return false; }); });
          return r.json().then(function (d) { db = d; return true; });
        })
        .catch(function () { toast('Could not reach the camp server. Check the Wi-Fi and try again.'); return false; });
    },
    refresh: function (force) {
      if (mode !== 'server') return Promise.resolve();
      return fetch('api/state?v=' + (force ? 0 : db.version), { cache: 'no-store', headers: codeHeader() }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { setOnline(true); if (d.same) return; checkAccess(d); db = d; softRender(); }).catch(function () { setOnline(false); });
    }
  };
  var online = true;
  function setOnline(v) { if (online === v) return; online = v; var el = $('#net'); if (el) { el.textContent = v ? 'Live' : 'Offline'; el.className = 'tag tag--' + (v ? 'good' : 'bad'); } }
  /* re-draw after new data arrives, unless someone is typing or a dialog is open */
  function softRender() { var a = document.activeElement; if ($('#modal-root').innerHTML || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest('#page'))) { pending = true; return; } render(); }
  var pending = false;

  var PUBLIC = !!window.CAMP_PUBLIC;   /* live.html: the read-only page shared with everyone */
  /* Accounts: an admin can change everything; an officer only the sections ticked for their account (the server
     checks this too). can('zones') asks about one section; canEdit() asks about the section of the page being shown. */
  var SECTIONS = [['schedule', 'Schedule'], ['participants', 'Participants'], ['competitions', 'Competitions'], ['zones', 'Zone submissions'], ['quiz', 'Quiz competition'], ['bee', 'Spelling bee'], ['games', 'Virtual games']];
  var AREA = { overview: 'schedule', schedule: 'schedule', participants: 'participants', competitions: 'competitions', competition: 'competitions', leaderboard: 'competitions', submissions: 'zones', quiz: 'quiz', bee: 'bee', games: 'games', settings: 'admin', accounts: 'admin' };
  var can = function (area) { return !!me && !PUBLIC && (mode !== 'server' || me.role === 'admin' || (area !== 'admin' && (me.areas || []).indexOf(area) > -1)); };
  var canEdit = function (area) { return can(area || AREA[(location.hash.replace(/^#\/?/, '') || 'overview').split('/')[0]] || 'admin'); };
  var saveMe = function () { try { localStorage.setItem(MEKEY, JSON.stringify(me)); } catch (e) {} };
  var byId = function (c, id) { return db[c].filter(function (r) { return r.id === id; })[0]; };
  var say = function (ops, note) { return store.commit(ops, note).then(function (ok) { render(); return ok; }); };

  /* ---------------------------------------------------------------- competition maths */
  var num = function (v) { return v === '' || v == null || isNaN(Number(v)) ? null : Number(v); };
  var TYPES = ['Qur’an', 'Quiz', 'Sport', 'Class exam', 'Other'];
  var RANKS = [['high', 'Highest score wins'], ['low', 'Lowest wins (a time, for example)'], ['manual', 'Enter positions directly'], ['top3', 'Top three only (class exams)'], ['knockout', 'Knockout: fixtures and match scores']];
  var MEDAL = ['', 'Gold', 'Silver', 'Bronze'];
  var entrantName = function (c, e) { if (c.entrant === 'zone') return e.zone; var p = byId('participants', e.participant); return p ? p.name : 'Removed participant'; };
  var entrantZone = function (c, e) { if (c.entrant === 'zone') return e.zone; var p = byId('participants', e.participant); return p ? p.zone : ''; };
  var entrantHouse = function (c, e) { if (c.entrant === 'zone') return ''; var p = byId('participants', e.participant); return p ? p.house || '' : ''; };
  /* entries of one competition with their position; 1st, 2nd and 3rd earn gold, silver and bronze for the zone.
     Entries without a result come last, with no position. */
  /* place in a tie-break (for example a head-to-head) between entries on the same score: 1 beats 2; none entered comes last */
  var tbOf = function (e) { var n = num(e.tb); return n === null ? 999 : n; };
  /* entries whose score equals another entry's, so a tie-break place can be entered for them */
  function tiedIds(list) { var seen = {}; list.forEach(function (e) { if (e.score !== '' && e.score != null) seen[e.score] = (seen[e.score] || 0) + 1; }); return list.filter(function (e) { return seen[e.score] > 1; }).map(function (e) { return e.id; }); }
  function ranked(c) {
    if (isKO(c)) return koRanked(c);
    var list = db.entries.filter(function (e) { return e.comp === c.id; }), how = c.rank === 'top3' ? 'manual' : c.rank || 'high';
    var scored = list.filter(function (e) { return e.score !== '' && e.score != null && !isNaN(Number(e.score)) && (how !== 'manual' || Number(e.score) >= 1); })
      .sort(function (a, b) { return (how === 'high' ? Number(b.score) - Number(a.score) : Number(a.score) - Number(b.score)) || (how !== 'manual' ? tbOf(a) - tbOf(b) : 0); });
    scored.forEach(function (e, i) { e._pos = how === 'manual' ? Math.round(Number(e.score)) : i && Number(scored[i - 1].score) === Number(e.score) && tbOf(scored[i - 1]) === tbOf(e) ? scored[i - 1]._pos : i + 1; });
    var rest = list.filter(function (e) { return scored.indexOf(e) < 0; }); rest.forEach(function (e) { e._pos = 0; });
    return scored.concat(rest);
  }
  /* medal table across completed competitions, grouped by zone, house or individual. Ranked by points (gold 5, silver 3, bronze 1;
     Lawal, 2 Jan 2027, it was 4, 2 and 1); on equal points, more golds first, then more silvers */
  var PTS = { g: 5, s: 3, b: 1 };
  var RANK_RULE = 'Ranked by points: gold 5, silver 3, bronze 1. On equal points, more golds go first, then more silvers';
  function standings(group) {
    var map = {};
    db.competitions.filter(function (c) { return c.status === 'Completed'; }).forEach(function (c) {
      ranked(c).forEach(function (e) {
        if (!e._pos || e._pos > 3) return;
        var key = group === 'zone' ? entrantZone(c, e) : group === 'house' ? entrantHouse(c, e) : c.entrant === 'participant' ? e.participant : '';
        if (!key) return;
        var row = map[key] || (map[key] = { key: key, g: 0, s: 0, b: 0, n: 0, p: 0 });
        row.n += 1; if (e._pos === 1) row.g += 1; if (e._pos === 2) row.s += 1; if (e._pos === 3) row.b += 1; row.p = row.g * PTS.g + row.s * PTS.s + row.b * PTS.b;
      });
    });
    var rows = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.p - a.p || b.g - a.g || b.s - a.s || String(a.key).localeCompare(String(b.key)); });
    rows.forEach(function (r, i) { var p = rows[i - 1]; r.pos = p && p.p === r.p && p.g === r.g && p.s === r.s ? p.pos : i + 1; });
    return rows;
  }
  var medals = function (r) { return '<span class="medals"><i class="m m--1">' + r.g + '</i><i class="m m--2">' + r.s + '</i><i class="m m--3">' + r.b + '</i></span>'; };

  /* ---------------------------------------------------------------- shell */
  var MENU = [['#/overview', 'Overview', 'home'], ['#/schedule', 'Schedule', 'cal'], ['#/participants', 'Participants', 'people'], ['#/competitions', 'Competitions', 'star'], ['#/leaderboard', 'Leaderboard', 'chart'], ['#/submissions', 'Zone submissions', 'inbox'], ['#/quiz', 'Quiz competition', 'quiz'], ['#/bee', 'Spelling bee', 'bee'], ['#/games', 'Virtual games', 'game'], ['#/settings', 'Settings', 'cog']];
  var PUBNAV = [['#/leaderboard', 'Medal table'], ['#/competitions', 'Results'], ['#/schedule', 'Schedule'], ['#/play', 'Play'], ['#/there', 'I will be there']];
  function shell(crumb, inner) {
    var hash = location.hash || (PUBLIC ? '#/leaderboard' : '#/overview');
    if (PUBLIC) return '<div class="pub"><header class="pub__top"><img src="assets/img/logo-white.svg" alt="SUDAI Youth-wing"><div class="pub__name"><b>' + esc(db.settings.campName) + '</b><small>' + esc(db.settings.theme || '') + '</small></div>' + (mode === 'server' ? '<span id="net" class="tag tag--' + (online ? 'good' : 'bad') + '">' + (online ? 'Live' : 'Offline') + '</span>' : '') + '</header>' +
      '<nav class="pub__nav" aria-label="Sections">' + PUBNAV.map(function (m) { var on = hash.indexOf(m[0]) === 0 || (m[0] === '#/competitions' && hash.indexOf('#/competition/') === 0); return '<a class="' + (on ? 'is-active' : '') + '" href="' + m[0] + '">' + m[1] + '</a>'; }).join('') + '</nav>' +
      '<main class="page view-in" id="page">' + inner + '</main><footer class="pub__foot">Updates on its own every few seconds. ' + esc(db.settings.venue || '') + '</footer></div>';
    return '<div class="shell"><aside class="side" id="side"><div class="side__brand"><img src="assets/img/logo-white.svg" alt="SUDAI Youth-wing"><span>Camp</span></div>' +
      '<nav class="side__nav" aria-label="Dashboard"><p class="side__group">' + esc(db.settings.campName) + '</p>' + MENU.concat(mode === 'server' && can('admin') ? [['#/accounts', 'Accounts', 'key']] : []).map(function (m) { var on = hash.indexOf(m[0]) === 0 || (m[0] === '#/competitions' && hash.indexOf('#/competition/') === 0); return '<a class="side__link' + (on ? ' is-active' : '') + '" href="' + m[0] + '">' + icon(m[2]) + '<span>' + m[1] + '</span></a>'; }).join('') + '</nav>' +
      '<div class="side__foot">' + (me ? 'Signed in as <a href="#/settings">' + esc(me.name) + '</a> · <a href="#" id="signout">Sign out</a>' : 'Viewing only · <a href="#" data-signin>Sign in to edit</a>') + '<br>' + (mode === 'server' ? 'Shared camp data' : 'Saved on this device only') + ' · <a href="live.html" target="_blank" rel="noopener">Public page</a></div></aside>' +
      '<div class="main"><header class="top"><button class="top__burger" id="burger" aria-label="Menu">' + icon('menu') + '</button><p class="top__crumb">' + crumb + '</p><div class="top__right">' +
      (mode === 'server' ? '<span id="net" class="tag tag--' + (online ? 'good' : 'bad') + '">' + (online ? 'Live' : 'Offline') + '</span>' : '<span class="tag tag--warn">This device only</span>') +
      (me ? '<a class="avatar" href="#/settings" title="' + esc(me.name) + '">' + esc(initials(me.name)) + '</a>' : '<button class="btn btn--sm" data-signin>Sign in to edit</button>') + '</div></header>' +
      '<main class="page view-in" id="page">' + inner + '</main></div></div>';
  }
  var head = function (eyebrow, title, sub, actions) { return '<div class="ph"><div><p class="eyebrow">' + eyebrow + '</p><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><div class="ph__actions">' + (actions || '') + '</div></div>'; };
  var toast = function (msg) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#toasts').appendChild(t); setTimeout(function () { t.remove(); }, 3600); };
  function modal(title, body, actions) {
    var root = $('#modal-root'); root.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="modal__box"><h2>' + title + '</h2>' + body + '<div class="modal__actions">' + actions + '</div></div></div>';
    var close = function () { root.innerHTML = ''; if (pending) { pending = false; render(); } };
    $('.modal', root).addEventListener('mousedown', function (e) { if (e.target.classList.contains('modal')) close(); });
    $('.modal', root).addEventListener('click', function (e) { if (e.target.closest('[data-close]')) close(); });
    var first = $('input:not([type=hidden]), select, textarea', root); if (first) first.focus();
    return { root: root, close: close };
  }
  function confirmBox(title, text, yes, fn) { var m = modal(title, '<p>' + text + '</p>', '<button class="btn btn--quiet" data-close>Cancel</button><button class="btn btn--primary" id="yes">' + yes + '</button>'); $('#yes', m.root).addEventListener('click', function () { m.close(); fn(); }); }
  var fg = function (label, control, wide, hint) { return '<div class="fg' + (wide ? ' fg--wide' : '') + '"><label>' + label + '</label>' + control + (hint ? '<small>' + hint + '</small>' : '') + '</div>'; };
  /* gender is stored as 'Male' or 'Female' (as in the registration CSV) but always shown as brother or sister */
  var GENDERS = [['Male', 'Brother'], ['Female', 'Sister']], gName = function (g) { return g === 'Male' ? 'Brother' : g === 'Female' ? 'Sister' : g || ''; };
  var sel = function (id, options, value, blank) { return '<select class="input" id="' + id + '">' + (blank != null ? '<option value="">' + blank + '</option>' : '') + options.map(function (o) { var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(v) === String(value) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>'; };
  var txt = function (id, value, type, ph) { return '<input class="input" id="' + id + '" type="' + (type || 'text') + '" value="' + esc(value == null ? '' : value) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>'; };
  var TONE = { Held: 'good', Completed: 'good', 'In progress': 'info', 'Not held': 'bad', Rescheduled: 'warn', Upcoming: 'plain' };
  var tag = function (s) { return '<span class="tag tag--' + (TONE[s] || 'plain') + '">' + esc(s) + '</span>'; };
  var need = function () { if (canEdit()) return true; if (me && !PUBLIC) toast('Your account does not include this section. Ask an admin to add it.'); else signIn(); return false; };

  function signIn(then) {
    var srv = mode === 'server';
    var m = modal('Sign in to edit', '<p>Anyone can view the dashboard. To add or change records, ' + (srv ? 'sign in with your username and password. An admin creates your account.' : 'enter your name.') + '</p><div class="stack">' + (srv ? fg('Username', txt('si-name', me && me.user ? me.user : '', 'text')) + fg('Password', txt('si-code', '', 'password')) : fg('Your name', txt('si-name', me ? me.name : '', 'text', 'e.g. Bro. Hassan (Director of Studies)'))) + '</div>',
      '<button class="btn btn--quiet" data-close>Cancel</button><button class="btn btn--primary" id="si-go">Sign in</button>');
    var go = function () {
      var name = $('#si-name', m.root).value.trim(), pw = srv ? $('#si-code', m.root).value.trim() : '';
      if (name.length < 2) { $('#si-name', m.root).classList.add('is-invalid'); return; }
      /* what the device sends with every request: the main admin's access code, or "username:password" */
      var code = srv ? (name.toLowerCase() === 'admin' ? pw : name.toLowerCase() + ':' + pw) : '';
      /* reload from the server first, so the officer has the phone and registration numbers before editing anyone */
      var done = function (who) { me = who ? { name: who.name, code: code, user: who.user, role: who.role, areas: who.areas } : { name: name, code: code }; saveMe(); m.close(); toast('Signed in as ' + me.name); store.refresh(true).then(function () { render(); if (then) then(); }); };
      if (!srv) return done();
      fetch('api/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code }) }).then(function (r) { return r.json(); }).then(function (d) { if (d.ok) done(d.me); else { $('#si-code', m.root).classList.add('is-invalid'); toast(d.error || 'That username or password is not right'); } }).catch(function () { toast('Could not reach the camp server'); });
    };
    $('#si-go', m.root).addEventListener('click', go);
    m.root.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
  }

  /* ---------------------------------------------------------------- views */
  var view = {};
  var today = function () { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var dayOf = function (date) { return db.days.filter(function (d) { return d.date === date; })[0]; };
  var sessionsOn = function (date) { return db.sessions.filter(function (s) { return s.date === date; }).sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; }); };
  var logOf = function (sid) { return db.logs.filter(function (l) { return l.id === sid; })[0]; };
  var compLabel = function (c) { return c.name + (!c.category ? '' : /\(/.test(c.category) ? ': ' + c.category : ' (' + c.category + ')'); };
  var KINDS = ['Session', 'Lecture', 'Class', 'Competition', 'Activity', 'Ceremony', 'Prayer', 'Meal', 'Routine', 'Logistics', 'CBS'];
  var minor = function (s) { return /Prayer|Meal|Routine/.test(s.kind); };
  /* a sports match: linked to a Sport competition, or run by the Sports Department */
  var isSport = function (s) { var c = s.competition && byId('competitions', s.competition); return (c && c.type === 'Sport') || s.facilitator === 'Sports Department'; };

  function sessionRow(s) {
    var l = logOf(s.id), now = isNow(s);
    return '<li data-session="' + s.id + '" class="srow' + (now ? ' is-now' : '') + (minor(s) ? ' is-minor' : '') + (s.kind === 'CBS' ? ' is-cbs' : '') + '"><span class="srow__time">' + t12(s.start) + '<small>' + t12(s.end) + '</small></span><div class="rowlist__main"><span class="rowlist__title" style="white-space:normal">' + esc(s.title) + '</span><span class="rowlist__meta">' + (s.kind === 'CBS' ? '<span class="cbs-mark">CBS</span>' + (s.facilitator && s.facilitator !== 'CBS Department' ? esc(s.facilitator) : 'Camp Broadcasting Service') : esc(s.kind) + (s.facilitator ? ' · ' + esc(s.facilitator) : '')) + (l && l.headcount ? ' · ' + esc(l.headcount) + ' present' : '') + '</span></div>' + (now ? '<span class="tag tag--info">Now</span>' : '') + (l && l.status ? tag(l.status) : '') + '</li>';
  }
  function isNow(s) { if (s.date !== today()) return false; var d = new Date(), t = pad(d.getHours()) + ':' + pad(d.getMinutes()); return s.end > s.start ? t >= s.start && t < s.end : t >= s.start; }

  view.overview = function () {
    var ps = db.participants, zonesIn = {}; ps.forEach(function (p) { if (p.zone) zonesIn[p.zone] = 1; });
    var done = db.competitions.filter(function (c) { return c.status === 'Completed'; }).length;
    var day = dayOf(today()) || db.days[0], list = sessionsOn(day.date), d = new Date(), t = pad(d.getHours()) + ':' + pad(d.getMinutes());
    var focus = day.date === today() ? list.filter(function (s) { return isNow(s) || s.start > t; }).slice(0, 5) : list.filter(function (s) { return !minor(s); }).slice(0, 5);
    var held = db.logs.filter(function (l) { return l.status === 'Held'; }).length;
    var stat = function (href, label, num, sub, dark) { return '<a class="stat' + (dark ? ' stat--dark' : '') + '" href="' + href + '"><p class="stat__label">' + label + '</p><p class="stat__num">' + num + '</p><p class="stat__sub">' + sub + '</p></a>'; };
    var zs = standings('zone').slice(0, 8);
    var results = db.competitions.filter(function (c) { return c.status === 'Completed'; }).slice(-4).reverse().map(function (c) { var top = ranked(c).filter(function (e) { return e._pos && e._pos <= 3; }), zn = function (e) { return c.entrant === 'zone' ? '' : ' (' + esc(entrantZone(c, e)) + ')'; }; return '<li><div class="rowlist__main"><a class="rowlist__title" href="#/competition/' + c.id + '">' + esc(compLabel(c)) + '</a><span class="rowlist__meta">' + top.map(function (e) { return MEDAL[e._pos] + ': ' + esc(entrantName(c, e)) + zn(e); }).join(' · ') + '</span></div>' + tag('Completed') + '</li>'; }).join('');
    return head(esc(db.settings.theme || 'Camp dashboard'), esc(db.settings.campName), esc(db.settings.venue || ''), can('participants') ? '<a class="btn btn--primary" href="#/participants">' + icon('plus') + 'Add participants</a>' : '') +
      '<div class="grid grid--stats">' + stat('#/participants', 'Participants', ps.length, Object.keys(zonesIn).length + ' zones represented', 1) + stat('#/competitions', 'Competitions', done + ' of ' + db.competitions.length, 'completed') + stat('#/schedule', 'Sessions logged', held, 'marked as held') + stat('#/leaderboard', 'Leading zone', zs[0] ? esc(zs[0].key) : '—', zs[0] ? zs[0].p + ' point' + (zs[0].p === 1 ? '' : 's') + ': ' + zs[0].g + ' gold, ' + zs[0].s + ' silver, ' + zs[0].b + ' bronze' : 'No results yet') + '</div>' +
      '<div class="grid grid--2"><div class="grid"><section class="card"><div class="card__head"><h2>' + (day.date === today() ? 'Now and next' : 'Starts ' + esc(day.label)) + '</h2><a class="link" href="#/schedule/' + day.date + '">Full day</a></div><ul class="rowlist">' + (focus.map(sessionRow).join('') || '<li><div class="rowlist__main"><span class="rowlist__meta">Nothing more scheduled today.</span></div></li>') + '</ul></section>' +
      '<section class="card"><div class="card__head"><h2>Latest results</h2><a class="link" href="#/competitions">All competitions</a></div>' + (results ? '<ul class="rowlist">' + results + '</ul>' : '<div class="empty"><b>No results yet</b>Results appear here when a competition is marked as completed.</div>') + '</section></div>' +
      '<div class="grid"><section class="card"><div class="card__head"><h2>Zone medal table</h2><a class="link" href="#/leaderboard">Leaderboard</a></div><div class="card__body">' + (zs.length ? '<ul class="rowlist" style="margin:-20px">' + zs.map(function (z) { return '<li><span class="pos pos--' + (z.pos <= 3 ? z.pos : 0) + '">' + ord(z.pos) + '</span><div class="rowlist__main"><span class="rowlist__title">' + esc(z.key) + '</span></div>' + medals(z) + '</li>'; }).join('') + '</ul>' : '<p>Medals are counted when competitions are completed.</p>') + '</div></section>' +
      '<section class="card"><div class="card__head"><h2>Recent activity</h2></div>' + (db.activity.length ? '<ul class="rowlist">' + db.activity.slice(0, 7).map(function (a) { return '<li><div class="rowlist__main"><span class="rowlist__title" style="white-space:normal">' + esc(a.what) + '</span><span class="rowlist__meta">' + esc(a.who) + ' · ' + fmtWhen(a.when) + '</span></div></li>'; }).join('') + '</ul>' : '<div class="empty"><b>Nothing logged yet</b>Changes made by officers are listed here.</div>') + '</section></div></div>';
  };

  var sched = { all: false, cbs: true, sport: true };
  view.schedule = function (date) {
    var day = dayOf(date) || dayOf(today()) || db.days[0], list = sessionsOn(day.date), shown = list.filter(function (s) { return (sched.all || !minor(s)) && (sched.cbs || s.kind !== 'CBS') && (sched.sport || !isSport(s)); });
    var logged = list.filter(function (s) { var l = logOf(s.id); return l && l.status; }).length;
    return head('Schedule', esc(day.label), list.length + ' items · ' + logged + ' logged. Select an item to record what happened.', '<label class="switch"><input type="checkbox" id="showall"' + (sched.all ? ' checked' : '') + '><i></i><span>Show prayers, meals and routine</span></label><label class="switch"><input type="checkbox" id="showcbs"' + (sched.cbs ? ' checked' : '') + '><i></i><span>Show CBS programs</span></label><label class="switch"><input type="checkbox" id="showsport"' + (sched.sport ? ' checked' : '') + '><i></i><span>Show sports matches</span></label>' + (canEdit() ? '<button class="btn btn--primary" id="add-session">' + icon('plus') + 'Add item</button>' : '')) +
      '<div class="tabs">' + db.days.map(function (d) { return '<a class="tab' + (d.date === day.date ? ' is-active' : '') + '" href="#/schedule/' + d.date + '">' + esc(d.label) + (d.date === today() ? ' · Today' : '') + '</a>'; }).join('') + '</div>' +
      '<section class="card"><ul class="rowlist rowlist--click">' + (shown.map(sessionRow).join('') || '<li><div class="rowlist__main"><span class="rowlist__meta">Nothing scheduled.</span></div></li>') + '</ul></section>';
  };
  function sessionModal(s, isNew) {
    var l = logOf(s.id) || {}, ed = can('schedule'), c = s.competition && byId('competitions', s.competition);
    var body = '<div class="form-grid">' +
      (ed ? fg('Title', txt('s-title', s.title), true) + fg('Day', sel('s-date', db.days.map(function (d) { return [d.date, d.label]; }), s.date)) + fg('Type', sel('s-kind', KINDS, s.kind)) + fg('Starts', txt('s-start', s.start, 'time')) + fg('Ends', txt('s-end', s.end, 'time')) + fg('Facilitator or speaker', txt('s-fac', s.facilitator), true)
        : '<div class="fg fg--wide"><p><b>' + esc(dayOf(s.date).label) + ', ' + t12(s.start) + ' to ' + t12(s.end) + '</b>' + (s.facilitator ? '<br>' + esc(s.facilitator) : '') + '</p></div>') +
      (isNew ? '' : '<div class="fg fg--wide"><p class="eyebrow" style="margin-top:8px">Activity log</p></div>' + fg('What happened', sel('l-status', ['Held', 'Not held', 'Rescheduled'], l.status, 'Not logged yet')) + fg('Number present', txt('l-head', l.headcount, 'number')) + fg('Actual start', txt('l-start', l.start, 'time')) + fg('Actual end', txt('l-end', l.end, 'time')) + fg('Notes', '<textarea class="input" id="l-notes" style="min-height:90px">' + esc(l.notes || '') + '</textarea>', true, l.by ? 'Last logged by ' + esc(l.by) + ', ' + fmtWhen(l.when) : '')) +
      '</div>' + (c ? '<p style="margin-top:12px"><a class="link" href="#/competition/' + c.id + '" data-close>Open ' + esc(compLabel(c)) + ' results</a></p>' : '');
    var m = modal(isNew ? 'Add schedule item' : esc(s.title), body, (ed && !isNew ? '<button class="btn btn--quiet" id="s-del" style="margin-right:auto">Delete</button>' : '') + '<button class="btn btn--quiet" data-close>' + (ed ? 'Cancel' : 'Close') + '</button>' + (ed ? '<button class="btn btn--primary" id="s-save">Save</button>' : PUBLIC ? '' : '<button class="btn btn--primary" id="s-signin">Sign in to log</button>'));
    if (!ed) { $$('.modal select, .modal input, .modal textarea', m.root).forEach(function (el) { el.disabled = true; }); if (PUBLIC) return; $('#s-signin', m.root).addEventListener('click', function () { m.close(); signIn(function () { sessionModal(s); }); }); return; }
    $('#s-save', m.root).addEventListener('click', function () {
      var v = function (id) { var el = $('#' + id, m.root); return el ? el.value.trim() : ''; };
      if (!v('s-title') || !v('s-start') || !v('s-end')) { toast('Give the item a title, a start and an end time'); return; }
      var ns = { title: v('s-title'), date: v('s-date'), kind: v('s-kind'), start: v('s-start'), end: v('s-end'), facilitator: v('s-fac'), competition: s.competition || '' }, ops = [{ c: 'sessions', id: s.id, v: ns }], note = isNew ? 'Added “' + ns.title + '” to ' + dayOf(ns.date).label : '';
      if (!isNew) { var nl = { status: v('l-status'), headcount: v('l-head'), start: v('l-start'), end: v('l-end'), notes: v('l-notes') }, changed = ['status', 'headcount', 'start', 'end', 'notes'].some(function (k) { return String(nl[k] || '') !== String(l[k] || ''); });
        if (changed) { nl.by = me.name; nl.when = new Date().toISOString(); ops.push({ c: 'logs', id: s.id, v: nl }); note = 'Logged “' + ns.title + '”' + (nl.status ? ' as ' + nl.status.toLowerCase() : '') + (nl.headcount ? ', ' + nl.headcount + ' present' : ''); }
        else if (JSON.stringify(ns) !== JSON.stringify({ title: s.title, date: s.date, kind: s.kind, start: s.start, end: s.end, facilitator: s.facilitator || '', competition: s.competition || '' })) note = 'Updated “' + ns.title + '” in the schedule'; }
      m.close(); say(ops, note).then(function (ok) { if (ok) toast('Saved'); });
    });
    var del = $('#s-del', m.root); if (del) del.addEventListener('click', function () { m.close(); confirmBox('Delete this item?', '“' + esc(s.title) + '” and its log are removed from the schedule.', 'Delete', function () { say([{ c: 'sessions', id: s.id, v: null }, { c: 'logs', id: s.id, v: null }], 'Removed “' + s.title + '” from the schedule'); }); });
  }

  var pstate = { q: '', zone: '', cat: '', cls: '', gender: '', page: 1 };
  function pFiltered() {
    var q = pstate.q.toLowerCase();
    return db.participants.filter(function (p) { return (!q || (p.name + ' ' + p.no + ' ' + (p.house || '') + ' ' + (p.reg || '')).toLowerCase().indexOf(q) > -1) && (!pstate.zone || p.zone === pstate.zone) && (!pstate.cat || p.category === pstate.cat) && (!pstate.gender || p.gender === pstate.gender) && (!pstate.cls || p.cls === pstate.cls); })
      .sort(function (a, b) { return a.no < b.no ? -1 : 1; });
  }
  view.participants = function () {
    var rows = pFiltered(), per = 25, pages = Math.max(1, Math.ceil(rows.length / per)); if (pstate.page > pages) pstate.page = pages;
    var zones = db.zones.map(function (z) { return z.name; }).sort();
    return head('Participants', 'Camp delegates', db.participants.length + ' on the list. Every registered camp delegate is a participant and can be entered in any competition.', '<button class="btn btn--quiet" id="p-export">Export</button>' + (canEdit() ? '<button class="btn" id="p-import">Import list</button><button class="btn btn--primary" id="p-add">' + icon('plus') + 'Add participant</button>' : '')) +
      '<section class="card"><div class="toolbar"><span class="toolbar__label">Filter by:</span><label class="field field--search">' + icon('search') + '<input id="p-q" type="search" placeholder="Search name, camp or registration number..." value="' + esc(pstate.q) + '"></label>' +
      '<label class="field">' + sel('p-zone', zones, pstate.zone, 'All zones').replace('class="input"', '') + '</label><label class="field">' + sel('p-cls', db.settings.classes || [], pstate.cls, 'All classes').replace('class="input"', '') + '</label><label class="field">' + sel('p-cat', db.settings.categories, pstate.cat, 'All categories').replace('class="input"', '') + '</label><label class="field">' + sel('p-gender', [['Male', 'Brothers'], ['Female', 'Sisters']], pstate.gender, 'Brothers and sisters').replace('class="input"', '') + '</label><span class="toolbar__count">' + rows.length + ' of ' + db.participants.length + '</span></div>' +
      (rows.length ? '<div class="table-wrap"><table class="cards"><thead><tr><th>Camp no.</th><th>Name</th><th>Gender</th><th>Zone</th><th>Class</th><th>Category</th></tr></thead><tbody>' + rows.slice((pstate.page - 1) * per, pstate.page * per).map(function (p) { return '<tr data-p="' + p.id + '"><td><span class="cell-num">' + esc(p.no) + '</span></td><td data-main><span class="cell-title">' + esc(p.name) + '</span></td><td>' + esc(gName(p.gender) || '—') + '</td><td>' + esc(p.zone || '—') + '</td><td>' + esc(p.cls || '—') + '</td><td>' + esc(p.category || '—') + '</td></tr>'; }).join('') + '</tbody></table></div><div class="pager"><span>Page ' + pstate.page + ' of ' + pages + '</span><div><button class="btn btn--quiet btn--sm" data-page="-1"' + (pstate.page <= 1 ? ' disabled' : '') + '>Previous</button><button class="btn btn--quiet btn--sm" data-page="1"' + (pstate.page >= pages ? ' disabled' : '') + '>Next</button></div></div>'
        : '<div class="empty"><b>' + (db.participants.length ? 'Nobody matches these filters' : 'No participants yet') + '</b>' + (db.participants.length ? 'Clear the search or filters.' : 'Import the registration list, or add campers one by one as they arrive.') + '</div>') + '</section>';
  };
  var nextNo = function (offset) { var max = db.participants.reduce(function (m, p) { var n = Number(String(p.no).replace(/\D/g, '')); return n > m ? n : m; }, 0); return 'C' + String(max + 1 + (offset || 0)).padStart(3, '0'); };
  /* opts (when adding from a competition): { zone, lockZone, after: function (id, record) } */
  function participantModal(p, opts) {
    opts = opts || {};
    var isNew = !p; p = p || { name: opts.name || '', reg: opts.reg || '', gender: opts.gender || '', zone: opts.zone || '', cls: opts.cls || '', category: '', house: '', phone: '' };
    var zones = db.zones.map(function (z) { return z.name; }).sort(), ed = canEdit();
    var entries = isNew ? [] : db.entries.filter(function (e) { return e.participant === p.id; });
    var m = modal(isNew ? 'Add participant' : esc(p.name), '<div class="form-grid">' + fg('Full name', txt('p-name', p.name), true) + fg('Gender', sel('p-g', GENDERS, p.gender, 'Choose…')) + fg('Category', sel('p-c', db.settings.categories, p.category, 'Choose…')) + fg('Zone', sel('p-z', zones, p.zone, 'Choose…')) + fg('Class', sel('p-k', db.settings.classes || [], p.cls, 'Choose…')) + fg('House or group', txt('p-h', p.house, 'text', 'Optional')) + fg('Phone', txt('p-ph', p.phone, 'tel', 'Optional'), true) + '</div>' +
      (entries.length ? '<p class="eyebrow" style="margin-top:16px">Competitions</p><ul class="rowlist">' + entries.map(function (e) { var c = byId('competitions', e.comp); if (!c) return ''; var r = ranked(c).filter(function (x) { return x.id === e.id; })[0]; return '<li><div class="rowlist__main"><a class="rowlist__title" href="#/competition/' + c.id + '" data-close>' + esc(compLabel(c)) + '</a><span class="rowlist__meta">' + (e.score !== '' && e.score != null ? 'Result ' + esc(e.score) + (r && r._pos ? ' · ' + ord(r._pos) + (r._pos <= 3 ? ' (' + MEDAL[r._pos] + ')' : '') : '') : 'No score yet') + '</span></div></li>'; }).join('') + '</ul>' : ''),
      (ed && !isNew ? '<button class="btn btn--quiet" id="p-del" style="margin-right:auto">Remove</button>' : '') + '<button class="btn btn--quiet" data-close>' + (ed ? 'Cancel' : 'Close') + '</button>' + (ed ? '<button class="btn btn--primary" id="p-save">Save</button>' : ''));
    if (!ed) { $$('.modal select, .modal input', m.root).forEach(function (el) { el.disabled = true; }); return; }
    if (opts.lockZone) $('#p-z', m.root).disabled = true;
    $('#p-save', m.root).addEventListener('click', function () {
      var v = function (id) { return $('#' + id, m.root).value.trim(); }, name = v('p-name');
      if (name.length < 3 || !v('p-g') || !v('p-z')) { toast('Name, gender and zone are needed'); return; }
      var dup = db.participants.filter(function (x) { return x.id !== p.id && x.name.toLowerCase() === name.toLowerCase() && x.zone === v('p-z') && x.gender === v('p-g'); })[0];
      var rec = { no: p.no || nextNo(), name: name, gender: v('p-g'), category: v('p-c'), zone: v('p-z'), cls: v('p-k'), house: v('p-h'), phone: v('p-ph'), reg: p.reg || '' };
      var go = function () { var pid = p.id || uid('p'); m.close(); say([{ c: 'participants', id: pid, v: rec }], isNew ? 'Added participant ' + name + ' (' + rec.zone + ')' : 'Updated participant ' + name).then(function (ok) { if (!ok) return; toast(isNew ? name + ' added as ' + rec.no : 'Saved'); if (opts.after) opts.after(pid, rec); }); };
      if (dup) { m.close(); confirmBox('Possible duplicate', esc(dup.name) + ' from ' + esc(dup.zone) + ' is already on the list as ' + esc(dup.no) + '. Add anyway?', 'Add anyway', go); } else go();
    });
    var del = $('#p-del', m.root); if (del) del.addEventListener('click', function () { m.close(); confirmBox('Remove this participant?', esc(p.name) + ' and their competition entries are removed.', 'Remove', function () { say([{ c: 'participants', id: p.id, v: null }].concat(entries.map(function (e) { return { c: 'entries', id: e.id, v: null }; })), 'Removed participant ' + p.name); }); });
  }
  /* Import the camp registration list: upload a CSV file or paste rows. A header row is recognised
     (name or first/last name, gender, zone, class, category, house, phone, registration number);
     without one the columns are read as Full name, Gender, Zone, Class, Category, House. */
  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false, i, ch;
    text = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    var delim = (text.split('\n')[0].match(/\t/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? '\t' : (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    /* pasted spreadsheet rows use tabs; make every line use the same separator */
    if (delim !== '\t' && text.indexOf('\t') > -1) text = text.split('\n').map(function (l) { return l.indexOf('\t') < 0 ? l : l.split('\t').map(function (c) { return '"' + c.replace(/"/g, '""') + '"'; }).join(delim); }).join('\n');
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell.trim()); cell = ''; }
      else if (ch === '\n') { row.push(cell.trim()); cell = ''; if (row.some(function (c) { return c; })) rows.push(row); row = []; }
      else cell += ch;
    }
    row.push(cell.trim()); if (row.some(function (c) { return c; })) rows.push(row);
    return rows;
  }
  var HEADERS = { name: /^(full ?name|name|participant|delegate)s?$/i, first: /^(first ?name|given ?name)$/i, last: /^(last ?name|surname|family ?name)$/i, other: /^(other ?names?|middle ?name)$/i, gender: /^(gender|sex)$/i, zone: /^zone$/i, cls: /^class$/i, category: /^(category|participant category|level)$/i, house: /^(house|group|house or group)$/i, phone: /^(phone|phone ?number|mobile|tel)$/i, reg: /^(application ?(no|number)\.?|registration ?(no|number)\.?|reg\.? ?no\.?|camp registration)$/i };
  function importModal() {
    var m = modal('Import participants', '<p>Every registered camp delegate is a participant. Upload the registration list as a <b>CSV file</b>, or paste rows below.</p>' +
      '<label class="btn" style="cursor:pointer;align-self:flex-start">Choose CSV file<input type="file" id="im-file" accept=".csv,.tsv,.txt,text/csv" hidden></label><p class="rowlist__meta" id="im-name">Columns recognised by their headings: Name (or First name and Last name), Gender, Zone, Class, Category, House, Phone, Registration number.</p>' +
      '<textarea class="input" id="im-text" style="min-height:170px;font:14px/1.6 monospace" placeholder="Full name, Gender, Zone, Class, Category, House&#10;Aminah Bello, Sister, Agege, Upper 1, Secondary&#10;Musa Akande, Brother, Sango, Lower B"></textarea><div id="im-out" style="margin-top:4px"></div>', '<button class="btn btn--quiet" data-close>Cancel</button><button class="btn" id="im-check">Check list</button><button class="btn btn--primary" id="im-go" hidden>Import</button>');
    var rows = [];
    function parse() {
      var seen = {}; db.participants.forEach(function (p) { seen[(p.name + '|' + p.gender + '|' + p.zone).toLowerCase()] = 'already on the list'; });
      var table = parseCSV($('#im-text', m.root).value), map = null, classes = db.settings.classes || [];
      if (table.length && table[0].some(function (h) { return HEADERS.name.test(h) || HEADERS.first.test(h) || HEADERS.gender.test(h) || HEADERS.zone.test(h); })) {
        map = {}; table[0].forEach(function (h, i) { for (var k in HEADERS) if (HEADERS[k].test(h) && map[k] == null) map[k] = i; }); table = table.slice(1);
      }
      var pos = { name: 0, gender: 1, zone: 2, cls: 3, category: 4, house: 5 };
      rows = table.map(function (a, i) {
        var get = function (k) { var ix = map ? map[k] : pos[k]; return ix == null ? '' : String(a[ix] || '').trim(); };
        var name = map && map.name == null ? [get('first'), get('other'), get('last')].filter(Boolean).join(' ') : get('name');
        var g = get('gender'), zraw = get('zone'), craw = get('category'), klraw = get('cls');
        var r = { name: name.replace(/\s+/g, ' '), gender: /^(f|sis|girl|woman)/i.test(g) ? 'Female' : /^(m|bro|boy|man)/i.test(g) ? 'Male' : '', house: get('house'), phone: get('phone'), reg: get('reg'), problems: [], line: i + (map ? 2 : 1) };
        var zkey = zraw.toLowerCase().replace(/\s+(zone|branch)$/, ''), z = db.zones.filter(function (x) { return x.name.toLowerCase() === zkey; })[0]; r.zone = z ? z.name : '';
        var c = db.settings.categories.filter(function (x) { return craw && x.toLowerCase().indexOf(craw.toLowerCase()) === 0; })[0]; r.category = c || '';
        var kl = classes.filter(function (x) { return klraw && (x.toLowerCase() === klraw.toLowerCase() || x.toLowerCase().indexOf(klraw.toLowerCase()) === 0); })[0]; r.cls = kl || '';
        if (r.name.length < 3) r.problems.push('name missing'); if (!r.gender) r.problems.push('gender missing'); if (!r.zone) r.problems.push(zraw ? 'zone “' + zraw + '” not recognised' : 'zone missing');
        if (craw && !c) r.problems.push('category “' + craw + '” not recognised'); if (klraw && !kl) r.problems.push('class “' + klraw + '” not recognised');
        var k = (r.name + '|' + r.gender + '|' + r.zone).toLowerCase(); if (seen[k]) r.problems.push(seen[k]); else seen[k] = 'same as line ' + r.line; return r;
      });
      var bad = rows.filter(function (r) { return r.problems.length; });
      $('#im-out', m.root).innerHTML = !rows.length ? '<p>Choose a file or paste at least one line.</p>' : '<p><b>' + (rows.length - bad.length) + ' of ' + rows.length + ' ready.</b>' + (map ? ' Headings found: ' + esc(Object.keys(map).map(function (k) { return { name: 'name', first: 'first name', last: 'last name', other: 'other name', cls: 'class', reg: 'registration number' }[k] || k; }).join(', ')) + '.' : '') + (bad.length ? ' ' + bad.length + ' need fixing, or import only the ready ones:' : '') + '</p>' + (bad.length ? '<ul class="rowlist" style="max-height:160px;overflow:auto">' + bad.slice(0, 200).map(function (r) { return '<li><div class="rowlist__main"><span class="rowlist__title" style="white-space:normal">Line ' + r.line + ': ' + esc(r.name || '(blank)') + '</span><span class="rowlist__meta">' + esc(r.problems.join('; ')) + '</span></div></li>'; }).join('') + '</ul>' : '');
      var go = $('#im-go', m.root), n = rows.length - bad.length; go.hidden = !n; go.textContent = 'Import ' + n + ' participant' + (n === 1 ? '' : 's');
    }
    $('#im-file', m.root).addEventListener('change', function (e) {
      var f = e.target.files[0]; if (!f) return;
      if (/\.(xlsx?|numbers)$/i.test(f.name)) { toast('Save the spreadsheet as CSV first (File → Save As or Export → CSV), then choose that file'); e.target.value = ''; return; }
      var rd = new FileReader(); rd.onload = function () { $('#im-text', m.root).value = String(rd.result); $('#im-name', m.root).textContent = f.name + ' loaded. Check the list, then import.'; parse(); }; rd.readAsText(f);
    });
    $('#im-check', m.root).addEventListener('click', parse);
    $('#im-go', m.root).addEventListener('click', function () {
      parse(); var good = rows.filter(function (r) { return !r.problems.length; }); if (!good.length) return;
      var ops = good.map(function (r, i) { return { c: 'participants', id: uid('p') + i, v: { no: nextNo(i), name: r.name, gender: r.gender, zone: r.zone, cls: r.cls, category: r.category, house: r.house, phone: r.phone, reg: r.reg } }; });
      m.close(); say(ops, 'Imported ' + good.length + ' participants').then(function (ok) { if (ok) toast(good.length + ' participants imported'); });
    });
  }
  function exportModal(name, header, lines) {
    var cell = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var csv = header.map(cell).join(',') + '\n' + lines.map(function (r) { return r.map(cell).join(','); }).join('\n');
    var m = modal('Export ' + name, '<p>' + lines.length + ' rows as a spreadsheet file (CSV).</p><textarea class="input" readonly style="min-height:160px;font:13px/1.5 monospace">' + esc(csv) + '</textarea>', '<button class="btn btn--quiet" data-close>Close</button><button class="btn" id="copy">Copy</button><a class="btn btn--primary" id="dl" download="' + name.toLowerCase().replace(/\s+/g, '-') + '.csv">Download</a>');
    try { $('#dl', m.root).href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); } catch (e) {}
    $('#copy', m.root).addEventListener('click', function () { $('textarea', m.root).select(); try { navigator.clipboard.writeText(csv); } catch (e) { document.execCommand('copy'); } toast('Copied'); });
  }

  /* for a class exam, offer the delegates of that class (and, for a brothers' or sisters' exam, that gender) when classes have been filled in; otherwise everyone */
  /* who may enter: gender ('Male' or 'Female'), participant categories (cats) and classes; empty means anyone.
     Returns the reasons a delegate does not fit, so officers can be warned (they may still add them). */
  function whyNot(c, p) {
    var out = [], cats = c.cats || [], cls = c.classes || [];
    if (!p) return out;
    if (c.gender && p.gender !== c.gender) out.push('this competition is for ' + (c.gender === 'Male' ? 'brothers' : 'sisters') + (p.gender ? '' : ', and no gender is recorded for them'));
    if (cats.length && cats.indexOf(p.category) < 0) out.push('it is for ' + cats.join(' or ') + (p.category ? ' (they are ' + p.category + ')' : ', and no category is recorded for them'));
    if (cls.length && cls.indexOf(p.cls) < 0) out.push('it is for ' + cls.join(', ') + (p.cls ? ' (they are in ' + p.cls + ')' : ', and no class is recorded for them'));
    return out;
  }
  var eligText = function (c) { var bits = []; if (c.gender) bits.push(c.gender === 'Male' ? 'brothers' : 'sisters'); if ((c.cats || []).length) bits.push(c.cats.join(' or ')); if ((c.classes || []).length) bits.push(c.classes.join(', ')); return bits.length ? 'Open to ' + bits.join('; ') + '.' : ''; };
  /* ask before adding someone who does not fit; go() runs when they fit or the officer chooses to add anyway */
  function eligible(c, people, go) {
    var bad = people.map(function (p) { return { p: p, why: whyNot(c, p) }; }).filter(function (x) { return x.why.length; });
    if (!bad.length) return go();
    confirmBox(bad.length === 1 ? esc(bad[0].p.name) + ' may not be eligible' : bad.length + ' delegates may not be eligible', bad.slice(0, 8).map(function (x) { return '<b>' + esc(x.p.name) + '</b>: ' + esc(x.why.join('; ')) + '.'; }).join('<br>') + (bad.length > 8 ? '<br>… and ' + (bad.length - 8) + ' more.' : '') + '<br><br>Check with the competition coordinator before going ahead.', 'Add anyway', go);
  }
  function examClass(c) { return (c.classes || [])[0] || c.category; }
  function classPool(c) { if (c.type !== 'Class exam' || !examClass(c)) return db.participants; var own = db.participants.filter(function (p) { return p.cls === examClass(c) && (!c.gender || p.gender === c.gender); }); return own.length ? own : db.participants; }
  var cstate = { type: '' };
  view.competitions = function () {
    var types = TYPES.filter(function (t) { return db.competitions.some(function (c) { return (c.type || 'Other') === t; }); });
    if (cstate.type && types.indexOf(cstate.type) < 0) cstate.type = '';
    var rows = db.competitions.filter(function (c) { return !cstate.type || (c.type || 'Other') === cstate.type; }).map(function (c) {
      var r = ranked(c), s = c.session && byId('sessions', c.session), lead = r.filter(function (e) { return e._pos === 1; })[0];
      return '<tr data-c="' + c.id + '"><td data-main><span class="cell-title">' + esc(c.name) + '</span></td><td>' + esc(c.type || 'Other') + '</td><td>' + esc(c.category || '—') + '</td><td>' + (isKO(c) ? 'Zone teams, knockout' : c.rank === 'top3' ? 'Top three students' : c.entrant === 'zone' ? 'Zone teams' : 'Zone representatives') + '</td><td>' + (s ? esc(dayOf(s.date).label) + ', ' + t12(s.start) : '—') + '</td><td>' + r.length + '</td><td>' + (lead ? esc(c.entrant === 'zone' ? lead.zone : entrantName(c, lead) + ' (' + entrantZone(c, lead) + ')') : '—') + '</td><td data-status>' + tag(c.status) + '</td></tr>';
    }).join('');
    return head('Competitions', 'Competitions and results', 'Every competition is between zones: Qur’an, quiz, sports and class exams. 1st, 2nd and 3rd earn the zone a gold, silver and bronze once the competition is marked as completed.', canEdit() ? '<button class="btn btn--primary" id="c-add">' + icon('plus') + 'New competition</button>' : '') +
      (types.length > 1 ? '<div class="tabs"><button class="tab' + (!cstate.type ? ' is-active' : '') + '" data-ctype="">All</button>' + types.map(function (t) { return '<button class="tab' + (cstate.type === t ? ' is-active' : '') + '" data-ctype="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>' : '') +
      '<section class="card">' + (rows ? '<div class="table-wrap"><table class="cards"><thead><tr><th>Competition</th><th>Type</th><th>Category</th><th>Entered as</th><th>When</th><th>Entries</th><th>Gold</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="empty"><b>No competitions yet</b>Add the first one.</div>') + '</section>';
  };
  function competitionModal(c) {
    var isNew = !c; c = c || { name: '', type: cstate.type || 'Sport', category: '', entrant: 'participant', rank: 'high', status: 'Upcoming', session: '', notes: '' };
    var sessions = db.sessions.filter(function (s) { return !minor(s); }).map(function (s) { return [s.id, dayOf(s.date).label + ', ' + t12(s.start) + ' · ' + s.title.slice(0, 50)]; });
    var m = modal(isNew ? 'New competition' : 'Edit competition', '<div class="form-grid">' + fg('Name', txt('c-name', c.name, 'text', 'e.g. 100m Race, Football, Tajweed Class Exam'), true) + fg('Type', sel('c-type', TYPES, c.type || 'Other')) + fg('Category', txt('c-cat', c.category, 'text', 'e.g. Junior, Senior, Sisters')) + fg('Each zone enters', sel('c-ent', [['participant', 'Named representatives'], ['zone', 'A team (the zone itself)']], c.entrant)) + fg('How the winner is decided', sel('c-rank', RANKS, c.rank || 'high')) +
      '<div class="fg fg--wide" id="c-ko"><div class="form-grid">' + fg('Medals', sel('c-med', [['top3', 'Gold, silver and bronze (third-place match)'], ['champion', 'Gold to the champion only']], c.medals || 'top3')) + fg('Match scores', sel('c-unit', UNITS, unitOf(c))) + '</div></div>' +
      fg('Most players on a team list', txt('c-sq', c.squadMax, 'number', 'No limit'), false, '1 for a single representative, as in table tennis.').replace('<div class="fg"', '<div class="fg" id="c-sqw"') +
      '<div class="fg fg--wide" id="c-elig"><p class="eyebrow" style="margin:8px 0 0">Who can enter</p><p style="margin:0;font-size:14px">Leave a part blank for anyone. Officers are warned when they add someone who does not fit, and can still add them.</p></div>' +
      fg('Gender', sel('c-gen', [['', 'Brothers and sisters'], ['Male', 'Brothers only'], ['Female', 'Sisters only']], c.gender || '')).replace('<div class="fg"', '<div class="fg" id="c-genw"') +
      fg('Participant categories', '<div class="checks" id="c-cats">' + db.settings.categories.map(function (x) { return '<label><input type="checkbox" value="' + esc(x) + '"' + ((c.cats || []).indexOf(x) > -1 ? ' checked' : '') + '>' + esc(x) + '</label>'; }).join('') + '</div>', true).replace('<div class="fg fg--wide"', '<div class="fg fg--wide" id="c-catw"') +
      fg('Classes', '<div class="checks" id="c-cls">' + (db.settings.classes || []).map(function (x) { return '<label><input type="checkbox" value="' + esc(x) + '"' + ((c.classes || []).indexOf(x) > -1 ? ' checked' : '') + '>' + esc(x) + '</label>'; }).join('') + '</div>', true).replace('<div class="fg fg--wide"', '<div class="fg fg--wide" id="c-clsw"') +
      fg('Most representatives per zone', txt('c-pz', c.perZone, 'number', 'No limit')).replace('<div class="fg"', '<div class="fg" id="c-pzw"') + fg('Linked schedule item', sel('c-ses', sessions, c.session, 'None'), true) + fg('Notes or rules', '<textarea class="input" id="c-notes" style="min-height:80px">' + esc(c.notes || '') + '</textarea>', true) + '</div>' + (!isNew && db.entries.some(function (e) { return e.comp === c.id; }) ? '<p style="margin-top:8px">“Each zone enters” cannot be changed once entries exist.</p>' : ''),
      (!isNew ? '<button class="btn btn--quiet" id="c-del" style="margin-right:auto">Delete</button>' : '') + '<button class="btn btn--quiet" data-close>Cancel</button><button class="btn btn--primary" id="c-save">Save</button>');
    if (!isNew && db.entries.some(function (e) { return e.comp === c.id; })) $('#c-ent', m.root).disabled = true;
    var syncForm = function () { var rk = $('#c-rank', m.root).value; $('#c-ko', m.root).hidden = rk !== 'knockout'; $('#c-pzw', m.root).hidden = rk === 'knockout' || rk === 'top3' || $('#c-ent', m.root).value !== 'participant'; $('#c-sqw', m.root).hidden = rk !== 'knockout' && $('#c-ent', m.root).value !== 'zone'; };
    $('#c-rank', m.root).addEventListener('change', syncForm); $('#c-ent', m.root).addEventListener('change', syncForm); syncForm();
    $('#c-save', m.root).addEventListener('click', function () {
      var v = function (id) { return $('#' + id, m.root).value.trim(); }; if (v('c-name').length < 3) { toast('Give the competition a name'); return; }
      var id = c.id || uid('c'), rec = { name: v('c-name'), type: v('c-type'), category: v('c-cat'), entrant: v('c-ent'), rank: v('c-rank'), status: c.status, session: v('c-ses'), notes: v('c-notes') };
      var whole = function (id) { var n = parseInt(v(id), 10); return n > 0 ? n : 0; };
      if (rec.rank === 'knockout') { rec.medals = v('c-med'); rec.unit = v('c-unit'); }
      if ((rec.rank === 'knockout' || rec.entrant === 'zone') && whole('c-sq')) rec.squadMax = whole('c-sq');
      else if (rec.entrant === 'participant' && rec.rank !== 'top3' && whole('c-pz')) rec.perZone = whole('c-pz');
      var ticked = function (id) { return $$('#' + id + ' input:checked', m.root).map(function (x) { return x.value; }); };
      if (v('c-gen')) rec.gender = v('c-gen'); if (ticked('c-cats').length) rec.cats = ticked('c-cats'); if (ticked('c-cls').length) rec.classes = ticked('c-cls');
      if (c.bracket && (rec.medals || 'top3') !== (c.medals || 'top3')) { toast('Start the draw again before changing the medals'); return; }
      if (rec.rank === 'top3') rec.entrant = db.entries.some(function (e) { return e.comp === c.id; }) ? rec.entrant : 'participant';
      if (rec.rank === 'knockout') { if (rec.entrant !== 'zone' && db.entries.some(function (e) { return e.comp === c.id; })) { toast('A knockout is played by zone teams. Remove the current entries first.'); return; } rec.entrant = 'zone'; }
      if (c.heats) rec.heats = c.heats;
      if (c.bracket) { if (rec.rank !== 'knockout') { toast('Start the draw again before changing how this competition is decided'); return; } rec.bracket = c.bracket; }
      m.close(); say([{ c: 'competitions', id: id, v: rec }], (isNew ? 'Created competition ' : 'Updated competition ') + compLabel(rec)).then(function (ok) { if (ok && isNew) location.hash = '#/competition/' + id; });
    });
    var del = $('#c-del', m.root); if (del) del.addEventListener('click', function () { m.close(); confirmBox('Delete this competition?', esc(compLabel(c)) + ' and all its entries and scores are removed.', 'Delete', function () { store.commit([{ c: 'competitions', id: c.id, v: null }].concat(db.entries.filter(function (e) { return e.comp === c.id; }).map(function (e) { return { c: 'entries', id: e.id, v: null }; })), 'Deleted competition ' + compLabel(c)).then(function () { location.hash = '#/competitions'; }); }); });
  }
  /* heats (egg/sack race): c.heats = { groups: [[entry id]], win: [entry id or ''] }. The entries are drawn at random into heats,
     an officer selects the winner of each heat, and only the winners (the finalists) get a result, so the final gives the medals. */
  function heatsOf(c) {
    if (!c.heats || !c.heats.groups) return null;
    return c.heats.groups.map(function (g, i) { var list = g.map(function (id) { return byId('entries', id); }).filter(function (e) { return e && e.comp === c.id; }), w = (c.heats.win || [])[i] || '';
      return { no: i + 1, list: list, win: list.some(function (e) { return e.id === w; }) ? w : '' }; });
  }
  function finalists(c) { var h = heatsOf(c); return h ? h.map(function (x) { return x.win; }).filter(Boolean) : null; }
  function drawHeats(c, n) {
    var t = db.entries.filter(function (e) { return e.comp === c.id; }).map(function (e) { return e.id; }), g = [], w = [];
    for (var i = t.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = t[i]; t[i] = t[j]; t[j] = x; }
    for (var k = 0; k < n; k++) { g.push([]); w.push(''); }
    t.forEach(function (id, k) { g[k % n].push(id); });
    return { groups: g, win: w };
  }
  view.competition = function (id) {
    var c = byId('competitions', id); if (!c) return head('Competitions', 'Not found', 'This competition no longer exists.', '<a class="btn" href="#/competitions">Back</a>');
    if (isKO(c)) return view.knockout(c);
    var hs = heatsOf(c), fin = finalists(c), all = ranked(c), r = fin ? all.filter(function (e) { return fin.indexOf(e.id) > -1; }) : all, ed = canEdit(), s = c.session && byId('sessions', c.session), top3 = c.rank === 'top3', how = top3 ? 'manual' : c.rank || 'high', resLabel = how === 'manual' ? 'Position' : how === 'low' ? 'Time or result' : 'Score';
    var tied = how === 'manual' ? [] : tiedIds(r), tbCol = tied.length > 0 || r.some(function (e) { return num(e.tb) !== null; });
    var rows = r.map(function (e) {
      return '<tr data-e="' + e.id + '"' + (e._pos && e._pos <= 3 ? ' class="is-top"' : '') + '><td><span class="pos pos--' + (e._pos && e._pos <= 3 ? e._pos : 0) + '">' + (e._pos ? ord(e._pos) : '—') + '</span></td><td data-main><span class="cell-title">' + esc(entrantName(c, e)) + '</span></td>' + (c.entrant === 'participant' ? '<td>' + esc(entrantZone(c, e) || '—') + '</td>' : '') +
        '<td data-l="' + resLabel + '">' + (ed ? '<input class="input score" type="number" step="' + (how === 'manual' ? '1' : 'any') + '" min="' + (how === 'manual' ? '1' : '') + '"' + (top3 ? ' max="3"' : '') + ' inputmode="decimal" data-score="' + e.id + '" value="' + esc(e.score == null ? '' : e.score) + '" aria-label="' + resLabel + ' for ' + esc(entrantName(c, e)) + '">' : esc(e.score === '' || e.score == null ? '—' : e.score)) + '</td>' + (tbCol ? (tied.indexOf(e.id) < 0 && num(e.tb) === null ? '<td></td>' : '<td data-l="Tie-break place">' + (ed && tied.indexOf(e.id) > -1 ? '<input class="input score" type="number" step="1" min="1" inputmode="numeric" data-tb="' + e.id + '" value="' + esc(e.tb == null ? '' : e.tb) + '" aria-label="Tie-break place for ' + esc(entrantName(c, e)) + '">' : esc(num(e.tb) === null ? '—' : e.tb)) + '</td>') : '') + '<td data-l="Medal">' + (e._pos && e._pos <= 3 ? '<i class="m m--' + e._pos + '">' + MEDAL[e._pos] + '</i>' : '—') + '</td>' + (ed || c.entrant === 'zone' ? '<td' + (c.entrant === 'zone' ? ' class="acts"' : '') + '>' + (c.entrant === 'zone' && (ed || (e.squad || []).length) ? '<button class="link" data-squad="' + e.id + '">' + (ed ? 'Team list' : 'View team') + ' (' + (e.squad || []).length + ')</button> ' : '') + (ed ? '<button class="link" data-remove="' + e.id + '">Remove</button>' : '') + '</td>' : '') + '</tr>';
    }).join('');
    return head('Competitions', esc(compLabel(c)), (s ? esc(dayOf(s.date).label) + ', ' + t12(s.start) + ' to ' + t12(s.end) + '. ' : '') + esc(c.type || 'Other') + '. ' + (top3 ? 'Medals go to each student’s zone.' : c.entrant === 'zone' ? 'Each zone competes as a team.' : 'Each zone presents representatives; medals go to their zone.') + ' ' + (top3 ? 'Only the top three students are entered, in order: 1st, 2nd, 3rd' : RANKS.filter(function (x) { return x[0] === how; })[0][1]) + '.' + (c.perZone && c.entrant === 'participant' && !top3 ? ' Each zone enters ' + (c.perZone === 1 ? 'one representative' : 'up to ' + c.perZone) + '.' : '') + (eligText(c) ? ' ' + esc(eligText(c)) : '') + (c.notes ? ' ' + esc(c.notes) : ''),
      '<a class="btn btn--quiet" href="#/competitions">All competitions</a><button class="btn btn--quiet" id="c-print">Print results</button>' + (c.type === 'Sport' ? '<button class="btn btn--quiet" id="c-sched">Schedule image</button>' : '') + (ed && c.type === 'Sport' && !top3 && !hs && all.length >= 4 && c.status !== 'Completed' ? '<button class="btn btn--quiet" id="c-heats">Draw heats</button>' : '') + (ed ? '<button class="btn btn--quiet" id="c-edit">Edit</button>' : '')) +
      '<div class="edit"><div>' + (!hs ? '' : '<section class="card"><div class="card__head"><h2>Heats</h2><span class="toolbar__count">' + fin.length + ' of ' + hs.length + ' winners chosen</span></div>' +
        '<div class="toolbar"><span class="heats__note">The winner of each heat goes to the final. ' + (ed ? 'Select the winner in each heat.' : '') + '</span>' + (ed && c.status !== 'Completed' ? '<button class="btn btn--sm btn--quiet" id="h-redraw">Draw again</button><button class="btn btn--sm btn--quiet" id="h-clear">Remove heats</button>' : '') + '</div>' +
        '<div class="heats">' + hs.map(function (h, i) { return '<div class="heat"><p class="heat__title">Heat ' + h.no + '</p>' + (h.list.length ? h.list.map(function (e) { var won = h.win === e.id, z = entrantZone(c, e);
          return '<div class="heat__row' + (won ? ' is-win' : '') + '"><span><b>' + esc(z || entrantName(c, e)) + '</b>' + (c.entrant === 'participant' ? '<small>' + esc(entrantName(c, e)) + '</small>' : '') + '</span>' + (ed && c.status !== 'Completed' ? '<button class="btn btn--sm ' + (won ? 'btn--primary' : 'btn--quiet') + '" data-hwin="' + i + '|' + e.id + '" aria-pressed="' + won + '">' + (won ? 'Winner ✓' : 'Winner') + '</button>' : won ? '<i class="heat__won">Winner ✓</i>' : '') + '</div>'; }).join('') : '<p class="heat__none">No one in this heat</p>') + '</div>'; }).join('') + '</div></section>') +
      '<section class="card"><div class="card__head"><h2>' + (top3 ? 'Top three students' : hs ? (c.status === 'Completed' ? 'Final results' : 'Final') : c.status === 'Completed' ? 'Final results' : 'Entries and scores') + '</h2>' + tag(c.status) + '</div>' +
      (ed && !hs && !(top3 && r.length >= 3) ? '<div class="toolbar"><label class="field" style="flex:1;min-width:220px">' + (c.entrant === 'zone' ? sel('e-add', db.zones.map(function (z) { return z.name; }).sort().filter(function (z) { return !r.some(function (e) { return e.zone === z; }); }), '', 'Add a zone…') : '<input id="e-find" list="e-list" placeholder="' + (top3 ? 'Add the ' + ord(r.length + 1) + ' placed student: type a name, zone or camp number' : 'Add a zone’s representative: type a name, zone or camp number') + '" autocomplete="off"><datalist id="e-list">' + classPool(c).filter(function (p) { return !r.some(function (e) { return e.participant === p.id; }); }).map(function (p) { return '<option value="' + esc(p.no + ' · ' + p.name + ' · ' + p.zone) + '">'; }).join('') + '</datalist>').replace('class="input"', '') + '</label>' + (c.entrant === 'participant' ? '<button class="btn" id="e-go">Add</button><button class="btn btn--quiet" id="e-new">' + icon('plus') + 'New participant</button>' : '') + '<span class="toolbar__count">' + r.length + (top3 ? ' of 3' : '') + ' entered</span></div>' : '') +
      (rows ? '<div class="table-wrap"><table class="results"><thead><tr><th>Position</th><th>' + (c.entrant === 'zone' ? 'Zone' : 'Representative') + '</th>' + (c.entrant === 'participant' ? '<th>Zone</th>' : '') + '<th>' + resLabel + '</th>' + (tbCol ? '<th>Tie-break place</th>' : '') + '<th>Medal</th>' + (ed || c.entrant === 'zone' ? '<th></th>' : '') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' : hs ? '<div class="empty"><b>No finalists yet</b>The winner of each heat appears here. Then enter each finalist’s result: the first three take the medals.</div>' : '<div class="empty"><b>No entries yet</b>' + (ed ? (top3 ? 'Add the three top students, starting with 1st. They take gold, silver and bronze for their zones.' : 'Add the ' + (c.entrant === 'zone' ? 'zones' : 'representatives each zone presents') + ', then enter each result.') : 'Entries appear here once officers add them.') + '</div>') + '</section></div>' +
      '<aside class="sticky"><section class="card side-card"><div class="card__head"><h2>Status</h2></div><div class="card__body"><div class="stack">' + (ed ? ['Upcoming', 'In progress', 'Completed'].map(function (st) { return '<button class="btn' + (c.status === st ? ' btn--primary' : '') + '" data-cstatus="' + st + '">' + st + '</button>'; }).join('') + '<p>Results save as you type them. Mark as completed to add the medals to the leaderboard.</p>' : tag(c.status) + '<p>Sign in to enter scores.</p>') + '</div></div></section>' + (ed && tied.length ? '<section class="card side-card"><div class="card__head"><h2>Level scores</h2></div><div class="card__body"><p>Entries on the same score share a place. If a tie-break is held (for example a head-to-head), enter each one’s tie-break place: 1 for the winner, 2 for the next.</p></div></section>' : '') + '</aside></div>';
  };

  /* ---------------------------------------------------------------- knockout competitions (football and the like)
     Zones register a team (squad drawn from that zone's registered delegates). When every team is in, an officer
     confirms "Generate fixtures": teams are shuffled into a single-elimination bracket (byes where the number of
     teams is not 2, 4, 8, 16 ...). Scores are entered match by match; winners move on automatically.
     Gold = winner of the final, silver = runner-up, bronze = winner of the third-place match; or, with medals: 'champion',
     gold to the winner of the final only and no third-place match. unit: 'goals' (default; a level score goes to penalties),
     'sets' or 'games' (a match cannot end level). squadMax: the most players on a zone's team list.
     The bracket is stored on the competition record: { rounds: [[match]], third: match|null }, match = { a, b, sa, sb, pa, pb }. */
  var isKO = function (c) { return c.rank === 'knockout'; };
  var champOnly = function (c) { return c.medals === 'champion'; };
  var UNITS = [['goals', 'Goals (a draw goes to penalties)'], ['sets', 'Sets won'], ['games', 'Games won']];
  var unitOf = function (c) { return c.unit === 'sets' || c.unit === 'games' ? c.unit : 'goals'; };
  var player = function (c, n) { return n === 1 ? 'player' : 'players'; };
  var koSummary = function (c) { return (c.squadMax === 1 ? 'Knockout between zone representatives.' : 'Knockout between zone teams.') + (champOnly(c) ? ' Gold to the winner of the final; there is no third-place match.' : ' Gold to the winner of the final, silver to the runner-up, bronze to the winner of the third-place match.') + (unitOf(c) !== 'goals' ? ' Matches are recorded as ' + unitOf(c) + ' won.' : ''); };
  var teamsOf = function (c) { return db.entries.filter(function (e) { return e.comp === c.id; }); };
  function mWinner(m) {
    if (!m) return null;
    if (m.a && !m.b && m.bye) return m.a; if (m.b && !m.a && m.bye) return m.b;
    var sa = num(m.sa), sb = num(m.sb); if (!m.a || !m.b || sa === null || sb === null) return null;
    if (sa !== sb) return sa > sb ? m.a : m.b;
    var pa = num(m.pa), pb = num(m.pb); if (pa === null || pb === null || pa === pb) return null;
    return pa > pb ? m.a : m.b;
  }
  var mLoser = function (m) { var w = mWinner(m); return !w || m.bye ? null : w === m.a ? m.b : m.a; };
  var mPlayed = function (m) { return !!mWinner(m) && !m.bye; };
  var roundName = function (count, i, total) { return count === 1 ? 'Final' : count === 2 ? 'Semi-finals' : count === 4 ? 'Quarter-finals' : 'Round of ' + count * 2; };
  function buildBracket(zones, noThird) {
    var t = zones.slice(); for (var i = t.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = t[i]; t[i] = t[j]; t[j] = x; }
    var size = 2; while (size < t.length) size *= 2;
    var byes = size - t.length, first = [], k = 0;
    for (var m = 0; m < size / 2; m++) first.push(m < byes ? { a: t[k++], b: '', bye: true } : { a: t[k++], b: t[k++] });
    /* spread the byes through the draw instead of stacking them at the top */
    for (var s = first.length - 1; s > 0; s--) { var r = Math.floor(Math.random() * (s + 1)), y = first[s]; first[s] = first[r]; first[r] = y; }
    var rounds = [first]; for (var n = size / 4; n >= 1; n /= 2) { var list = []; for (var q = 0; q < n; q++) list.push({ a: '', b: '' }); rounds.push(list); }
    var b = { rounds: rounds, third: rounds.length >= 2 && !noThird ? { a: '', b: '' } : null };
    settle(b); return b;
  }
  /* carry winners forward; if an earlier result changes, the later matches it fed are cleared */
  function settle(b) {
    var put = function (m, side, team) { if ((m[side] || '') !== (team || '')) { m[side] = team || ''; m.sa = ''; m.sb = ''; m.pa = ''; m.pb = ''; } };
    for (var r = 1; r < b.rounds.length; r++) b.rounds[r].forEach(function (m, i) {
      var fa = b.rounds[r - 1][2 * i], fb = b.rounds[r - 1][2 * i + 1];
      put(m, 'a', mWinner(fa)); put(m, 'b', mWinner(fb));
    });
    if (b.third) { var semi = b.rounds[b.rounds.length - 2]; put(b.third, 'a', mLoser(semi[0])); put(b.third, 'b', mLoser(semi[1])); b.third.bye = !!(semi[0].bye || semi[1].bye); }
  }
  function koRanked(c) {
    var teams = teamsOf(c), b = c.bracket, pos = {};
    if (b) { var fin = b.rounds[b.rounds.length - 1][0], w = mWinner(fin); if (w) { pos[w] = 1; if (!champOnly(c)) pos[mLoser(fin)] = 2; }
      if (b.third && !champOnly(c)) { var tw = mWinner(b.third); if (tw) { pos[tw] = 3; var tl = mLoser(b.third); if (tl) pos[tl] = 4; } } }
    teams.forEach(function (e) { e._pos = pos[e.zone] || 0; });
    return teams.slice().sort(function (x, y) { return (x._pos || 99) - (y._pos || 99) || x.zone.localeCompare(y.zone); });
  }
  /* when a match is played: the timetable item linked to this competition whose title names the round (and the match number, if it has one) */
  function matchSlot(c, ref) {
    var b = c.bracket, list = db.sessions.filter(function (s) { return s.competition === c.id; }).sort(function (x, y) { return (x.date + x.start).localeCompare(y.date + y.start); });
    var fin = function (s) { return /final/i.test(s.title) && !/semi|quarter/i.test(s.title); }, s = null;
    if (ref === 'third') s = list.filter(function (x) { return /third/i.test(x.title); })[0] || list.filter(fin)[0];
    else { var ri = Number(ref.split('-')[0]), mi = Number(ref.split('-')[1]), n = b.rounds[ri].length;
      var c2 = list.filter(n === 1 ? fin : function (x) { return (n === 2 ? /semi-final/i : n === 4 ? /quarter-final/i : new RegExp('round of ' + n * 2 + '\\b', 'i')).test(x.title); });
      var numbered = c2.filter(function (x) { var k = /(?:match|final)\s+(\d+)/i.exec(x.title); return k && Number(k[1]) === mi + 1; });
      s = numbered[0] || (c2.length === 1 ? c2[0] : c2.length === n ? c2[mi] : null); }
    return s || null;
  }
  function shortDay(iso) { var d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  /* the day only: match times are not shown on the bracket or its images (Lawal, 26 Dec 2026); the timetable has them */
  function matchWhen(c, ref) { var s = matchSlot(c, ref); return s ? shortDay(s.date) : ''; }
  /* today (0) or tomorrow (1) on this device, as 2026-12-26 */
  function isoDay(off) { var d = new Date(); d.setDate(d.getDate() + (off || 0)); var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  /* a sport that is not a knockout (skipping, egg/sack race): its day and the zones taking part, for the schedule image (sportimg.js) */
  function schedData(c) {
    var s = (c.session && byId('sessions', c.session)) || db.sessions.filter(function (x) { return x.competition === c.id; }).sort(function (x, y) { return (x.date + x.start).localeCompare(y.date + y.start); })[0];
    var d = s ? new Date(s.date + 'T12:00:00') : null, zones = [], k = s ? s.title.indexOf(':') : -1, note = k > -1 ? s.title.slice(k + 1).replace(/\([^)]*\)/g, '').trim() : '';
    db.entries.filter(function (e) { return e.comp === c.id; }).forEach(function (e) { var z = entrantZone(c, e); if (z && zones.indexOf(z) < 0) zones.push(z); });
    var hs = heatsOf(c), label = function (e) { return entrantZone(c, e) || entrantName(c, e); };
    return { name: c.name, category: c.category || '', teams: zones.length, zones: zones.sort(), heats: !hs ? null : hs.map(function (h) { var w = h.win && byId('entries', h.win); return { name: 'Heat ' + h.no, zones: h.list.map(label), win: w ? label(w) : '' }; }), note: note ? note.charAt(0).toUpperCase() + note.slice(1) : '',
      day: !d ? '' : isNaN(d) ? s.date : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) };
  }
  /* the bracket as plain data for the downloadable images (sportimg.js) */
  function koData(c) {
    var b = c.bracket, one = function (m, ref, label) { var s = m.bye ? null : matchSlot(c, ref);
      return { a: m.a, b: m.b, sa: m.sa, sb: m.sb, pa: m.pa, pb: m.pb, bye: !!m.bye, win: mWinner(m), when: s ? shortDay(s.date) : '', date: s ? s.date : '', day: s ? shortDay(s.date) : '', time: s ? t12(s.start) : '', at: s ? s.date + s.start : '', label: label || '' }; };
    var fin = b.rounds[b.rounds.length - 1][0];
    return { id: c.id, name: c.name, category: c.category || '', unit: unitOf(c) === 'goals' ? '' : unitOf(c), status: c.status, teams: teamsOf(c).length, champion: mWinner(fin) || '',
      rounds: b.rounds.map(function (round, ri) { return { name: roundName(round.length), matches: round.map(function (m, mi) { return one(m, ri + '-' + mi); }) }; }),
      third: b.third && !b.third.bye ? one(b.third, 'third', 'Third place') : null };
  }
  function matchCard(c, m, ref, label) {
    var w = mWinner(m), ed = canEdit() && c.status !== 'Completed' && m.a && m.b && !m.bye, when = m.bye ? '' : matchWhen(c, ref);
    var side = function (team, s, p, other) { return '<div class="mt' + (w && w === team ? ' is-win' : '') + (!team ? ' is-tbd' : '') + '"><span>' + (team ? esc(team) : (m.bye && other ? 'Bye' : 'To be decided')) + '</span><b>' + (num(s) === null ? '' : esc(s)) + (num(p) !== null ? ' <small>(' + esc(p) + ')</small>' : '') + '</b></div>'; };
    return '<div class="match' + (ed ? ' is-edit' : '') + (mPlayed(m) ? ' is-done' : '') + '"' + (ed ? ' data-match="' + ref + '" tabindex="0" role="button"' : '') + '>' + (label ? '<p class="match__label">' + label + '</p>' : '') + (when ? '<p class="match__when">' + esc(when) + '</p>' : '') + side(m.a, m.sa, m.pa, m.b) + side(m.b, m.sb, m.pb, m.a) + (ed && !mPlayed(m) ? '<p class="match__cta">Enter score</p>' : '') + '</div>';
  }
  view.knockout = function (c) {
    var ed = canEdit(), teams = teamsOf(c).sort(function (x, y) { return x.zone.localeCompare(y.zone); }), b = c.bracket, s = c.session && byId('sessions', c.session);
    var r = koRanked(c), medalists = r.filter(function (e) { return e._pos && e._pos <= 3; });
    var free = db.zones.map(function (z) { return z.name; }).sort().filter(function (z) { return !teams.some(function (e) { return e.zone === z; }); });
    var teamRows = teams.map(function (e) { var n = (e.squad || []).length, avail = db.participants.filter(function (p) { return p.zone === e.zone; }).length;
      return '<li><div class="rowlist__main"><span class="rowlist__title">' + esc(e.zone) + '</span><span class="rowlist__meta">' + n + (c.squadMax > 1 ? ' of ' + c.squadMax : '') + ' ' + player(c, n) + ' registered' + (ed && !n ? ' · ' + avail + ' delegate' + (avail === 1 ? '' : 's') + ' from this zone at camp' : '') + '</span></div>' + (e._pos && e._pos <= 3 ? '<i class="m m--' + e._pos + '">' + MEDAL[e._pos] + '</i>' : '') + '<button class="btn btn--sm btn--quiet" data-squad="' + e.id + '">' + (ed && !b ? 'Team list' : 'View team') + '</button>' + (ed && !b ? '<button class="link" data-remove="' + e.id + '">Remove</button>' : '') + '</li>'; }).join('');
    var bracket = !b ? '' : '<section class="card"><div class="card__head"><h2>Fixtures and results</h2>' + tag(c.status) + '</div><div class="toolbar ko-dl"><span>Download as an image</span><label class="field ko-dl__round"><select id="ko-round" aria-label="Fixtures of a round"><option value="">Fixtures of a round…</option>' + b.rounds.map(function (round, ri) { return round.some(function (m) { return !m.bye; }) ? '<option value="' + ri + '">' + roundName(round.length) + '</option>' : ''; }).join('') + '</select></label><button class="btn btn--sm btn--quiet" data-koimg="today">Today\'s results</button><button class="btn btn--sm btn--quiet" data-koimg="tomorrow">Tomorrow\'s fixtures</button><button class="btn btn--sm btn--quiet" data-koimg="results">All results</button><button class="btn btn--sm btn--quiet" data-koimg="bracket">Bracket</button></div><div class="bracket">' + b.rounds.map(function (round, ri) {
      return '<div class="bracket__round"><p class="bracket__title">' + roundName(round.length) + '</p>' + round.map(function (m, mi) { return matchCard(c, m, ri + '-' + mi); }).join('') + (ri === b.rounds.length - 1 && b.third ? matchCard(c, b.third, 'third', 'Third place') : '') + '</div>'; }).join('') + '</div></section>';
    var pending = b ? b.rounds.reduce(function (n, round) { return n + round.filter(function (m) { return !m.bye && !mPlayed(m); }).length; }, 0) + (b.third && !b.third.bye && !mPlayed(b.third) ? 1 : 0) : 0;
    return head('Competitions', esc(compLabel(c)), (s ? esc(dayOf(s.date).label) + ', ' + t12(s.start) + '. ' : '') + koSummary(c) + (eligText(c) ? ' ' + esc(eligText(c)) : '') + (c.notes ? ' ' + esc(c.notes) : ''),
      '<a class="btn btn--quiet" href="#/competitions">All competitions</a><button class="btn btn--quiet" id="c-print">Print</button>' + (ed ? '<button class="btn btn--quiet" id="c-edit">Edit</button>' : '')) +
      '<div class="edit"><div class="grid">' + bracket +
      '<section class="card"><div class="card__head"><h2>Teams</h2><span class="tag">' + teams.length + ' zone' + (teams.length === 1 ? '' : 's') + '</span></div>' +
      (ed && !b ? '<div class="toolbar"><label class="field" style="flex:1;min-width:220px">' + sel('e-add', free, '', 'Register a zone’s team…').replace('class="input"', '') + '</label></div>' : '') +
      (teamRows ? '<ul class="rowlist">' + teamRows + '</ul>' : '<div class="empty"><b>No teams yet</b>' + (ed ? 'Register each zone, then add its team list from the delegates registered at camp.' : 'Teams appear here once officers register them.') + '</div>') + '</section></div>' +
      '<aside class="sticky"><section class="card side-card"><div class="card__head"><h2>' + (b ? 'Progress' : 'Fixtures') + '</h2></div><div class="card__body"><div class="stack">' +
      (!b ? '<p>' + (teams.length < 2 ? 'Register at least two zones to draw the fixtures.' : teams.length + ' teams registered. When every zone is in, generate the fixtures. The draw is random and cannot be changed afterwards without starting again.') + '</p>' + (ed ? '<button class="btn btn--primary" id="ko-draw"' + (teams.length < 2 ? ' disabled' : '') + '>Generate fixtures</button>' : '')
        : (medalists.length ? '<ul class="rowlist" style="margin:0 -20px">' + medalists.map(function (e) { return '<li><i class="m m--' + e._pos + '">' + MEDAL[e._pos] + '</i><div class="rowlist__main"><span class="rowlist__title">' + esc(e.zone) + '</span></div></li>'; }).join('') + '</ul>' : '') +
          '<p>' + (c.status === 'Completed' ? 'Completed. Medals are on the leaderboard.' : pending ? pending + ' match' + (pending === 1 ? '' : 'es') + ' still to play.' + (ed ? ' Select a match to enter its score.' : '') : 'All matches played.') + '</p>' +
          (ed ? (c.status !== 'Completed' ? '<button class="btn btn--primary" id="ko-finish"' + (pending ? ' disabled' : '') + '>Mark as completed</button>' : '<button class="btn" id="ko-reopen">Reopen to correct a score</button>') + (c.status !== 'Completed' ? '<button class="btn btn--quiet" id="ko-reset">Start the draw again</button>' : '') : '')) +
      '</div></div></section></aside></div>';
  };
  function squadModal(c, e) {
    var ed = canEdit() && !c.bracket, pool = db.participants.filter(function (p) { return p.zone === e.zone; }).sort(function (a, b) { return a.name.localeCompare(b.name); }), picked = e.squad || [];
    var list = ed ? pool : pool.filter(function (p) { return picked.indexOf(p.id) > -1; });
    var m = modal(esc(e.zone) + ' team', (ed ? '<p>Tick ' + (c.squadMax === 1 ? 'the player representing this zone' : c.squadMax ? 'up to ' + c.squadMax + ' players for this zone’s team list' : 'the players on this zone’s team list') + '. Only delegates registered at camp from ' + esc(e.zone) + ' are shown.</p>' : '') +
      (list.length ? '<ul class="rowlist squad" style="max-height:50vh;overflow:auto;margin:0 -24px">' + list.map(function (p) { return '<li><label class="switch" style="flex:1">' + (ed ? '<input type="checkbox" value="' + p.id + '"' + (picked.indexOf(p.id) > -1 ? ' checked' : '') + '><i></i>' : '') + '<span><b>' + esc(p.name) + '</b> <small>' + esc(p.no) + (p.category ? ' · ' + esc(p.category) : '') + (ed && whyNot(c, p).length ? ' · <span style="color:var(--red)">may not be eligible</span>' : '') + '</small></span></label></li>'; }).join('') + '</ul>'
        : '<div class="empty"><b>' + (ed ? 'No delegates from ' + esc(e.zone) + ' are registered yet' : 'No players listed') + '</b>' + (ed ? 'Add them on the Participants page first, then come back.' : '') + '</div>'),
      (ed ? '<button class="btn btn--quiet" id="sq-new" style="margin-right:auto">' + icon('plus') + 'New participant</button>' : '') + '<button class="btn btn--quiet" data-close>' + (ed ? 'Cancel' : 'Close') + '</button>' + (ed && list.length ? '<button class="btn btn--primary" id="sq-save">Save team list</button>' : ''));
    var nw = $('#sq-new', m.root); if (nw) nw.addEventListener('click', function () { var ticked = $$('input:checked', m.root).map(function (x) { return x.value; }); m.close(); if (c.squadMax && ticked.length >= c.squadMax) { toast('This team list is full (' + c.squadMax + ' ' + player(c, c.squadMax) + ')'); return; } participantModal(null, { zone: e.zone, lockZone: true, after: function (pid) { var rec = clone(e); delete rec.id; delete rec._pos; rec.squad = ticked.concat([pid]); say([{ c: 'entries', id: e.id, v: rec }], 'Added a new player to the ' + e.zone + ' team list for ' + compLabel(c)).then(function () { squadModal(byId('competitions', c.id), byId('entries', e.id)); }); } }); });
    var sv = $('#sq-save', m.root); if (sv) sv.addEventListener('click', function () { var ids = $$('input:checked', m.root).map(function (x) { return x.value; }); if (c.squadMax && ids.length > c.squadMax) { toast('A team list has at most ' + c.squadMax + ' ' + player(c, c.squadMax) + '. Untick ' + (ids.length - c.squadMax) + '.'); return; } var rec = clone(e); delete rec.id; delete rec._pos; rec.squad = ids; m.close(); eligible(c, ids.map(function (id) { return byId('participants', id); }).filter(function (p) { return p && (e.squad || []).indexOf(p.id) < 0; }), function () { say([{ c: 'entries', id: e.id, v: rec }], 'Saved ' + e.zone + ' team list (' + ids.length + ' players) for ' + compLabel(c)).then(function (ok) { if (ok) toast('Team list saved'); }); }); });
  }
  function matchModal(c, ref) {
    var b = c.bracket, m = ref === 'third' ? b.third : b.rounds[ref.split('-')[0]][ref.split('-')[1]];
    var u = unitOf(c), ul = u === 'goals' ? '' : ' (' + u + ' won)';
    var box = modal(esc(m.a) + ' v ' + esc(m.b), '<div class="form-grid">' + fg(esc(m.a) + ul, txt('m-sa', m.sa, 'number')) + fg(esc(m.b) + ul, txt('m-sb', m.sb, 'number')) + '<div class="fg fg--wide" id="m-pens" hidden><p style="margin:4px 0 8px">The scores are level. Enter the penalty shoot-out result to decide who goes through.</p><div class="form-grid">' + fg(esc(m.a) + ' penalties', txt('m-pa', m.pa, 'number')) + fg(esc(m.b) + ' penalties', txt('m-pb', m.pb, 'number')) + '</div></div></div>',
      (mPlayed(m) ? '<button class="btn btn--quiet" id="m-clear" style="margin-right:auto">Clear result</button>' : '') + '<button class="btn btn--quiet" data-close>Cancel</button><button class="btn btn--primary" id="m-save">Save result</button>');
    var v = function (id) { return $('#' + id, box.root).value.trim(); }, pens = $('#m-pens', box.root);
    var sync = function () { pens.hidden = u !== 'goals' || !(v('m-sa') !== '' && v('m-sa') === v('m-sb')); }; sync();
    $('#m-sa', box.root).addEventListener('input', sync); $('#m-sb', box.root).addEventListener('input', sync);
    var commit = function (clear) {
      var rec = clone(c); delete rec.id; var nb = rec.bracket, nm = ref === 'third' ? nb.third : nb.rounds[ref.split('-')[0]][ref.split('-')[1]];
      if (clear) { nm.sa = ''; nm.sb = ''; nm.pa = ''; nm.pb = ''; }
      else {
        if (v('m-sa') === '' || v('m-sb') === '' || Number(v('m-sa')) < 0 || Number(v('m-sb')) < 0) { toast('Enter both scores'); return; }
        nm.sa = Number(v('m-sa')); nm.sb = Number(v('m-sb')); nm.pa = ''; nm.pb = '';
        if (nm.sa === nm.sb && u !== 'goals') { toast('A match is won on ' + u + ', so the two numbers cannot be the same'); return; }
        if (nm.sa === nm.sb) { if (v('m-pa') === '' || v('m-pb') === '' || v('m-pa') === v('m-pb')) { toast('A knockout match needs a winner: enter the penalties'); return; } nm.pa = Number(v('m-pa')); nm.pb = Number(v('m-pb')); }
      }
      settle(nb); box.close();
      say([{ c: 'competitions', id: c.id, v: rec }], clear ? 'Cleared ' + m.a + ' v ' + m.b + ' in ' + compLabel(c) : compLabel(c) + ': ' + m.a + ' ' + nm.sa + (nm.pa !== '' ? ' (' + nm.pa + ')' : '') + ' – ' + nm.sb + (nm.pb !== '' ? ' (' + nm.pb + ')' : '') + ' ' + m.b).then(function (ok) { if (ok) toast(clear ? 'Result cleared' : 'Result saved'); });
    };
    $('#m-save', box.root).addEventListener('click', function () { commit(false); });
    var cl = $('#m-clear', box.root); if (cl) cl.addEventListener('click', function () { commit(true); });
    box.root.addEventListener('keydown', function (e) { if (e.key === 'Enter') commit(false); });
  }
  function bindKnockout(c) {
    var setC = function (change, note, msg) { var rec = clone(c); delete rec.id; change(rec); return say([{ c: 'competitions', id: c.id, v: rec }], note).then(function (ok) { if (ok && msg) toast(msg); }); };
    var ea = $('#e-add'); if (ea) ea.addEventListener('change', function () { if (ea.value) say([{ c: 'entries', id: uid('e'), v: { comp: c.id, zone: ea.value, score: '', squad: [] } }], 'Registered ' + ea.value + ' for ' + compLabel(c)); });
    $$('[data-squad]').forEach(function (b) { b.addEventListener('click', function () { squadModal(c, byId('entries', b.dataset.squad)); }); });
    $$('[data-remove]').forEach(function (b) { b.addEventListener('click', function () { var e = byId('entries', b.dataset.remove); confirmBox('Remove this team?', esc(e.zone) + ' and its team list are taken out of ' + esc(compLabel(c)) + '.', 'Remove', function () { say([{ c: 'entries', id: e.id, v: null }], 'Removed ' + e.zone + ' from ' + compLabel(c)); }); }); });
    var dr = $('#ko-draw'); if (dr) dr.addEventListener('click', function () {
      var teams = teamsOf(c), empty = teams.filter(function (e) { return !(e.squad || []).length; });
      confirmBox('Generate the fixtures?', teams.length + ' zones will be drawn at random into a knockout bracket.' + (empty.length ? ' <b>' + empty.length + ' zone' + (empty.length === 1 ? ' has' : 's have') + ' no ' + (c.squadMax === 1 ? 'player named' : 'team list') + ' yet</b> (' + esc(empty.map(function (e) { return e.zone; }).join(', ')) + ').' : '') + ' After this, teams can no longer be added or removed.', 'Generate fixtures', function () {
        setC(function (rec) { rec.bracket = buildBracket(teams.map(function (e) { return e.zone; }), champOnly(c)); rec.status = 'In progress'; }, 'Generated the fixtures for ' + compLabel(c) + ' (' + teams.length + ' teams)', 'Fixtures generated'); }); });
    $$('[data-match]').forEach(function (el) { var open = function () { matchModal(c, el.dataset.match); }; el.addEventListener('click', open); el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }); });
    var kr = $('#ko-round'); if (kr) kr.addEventListener('change', function () { if (kr.value !== '' && window.CAMP_SPORT) window.CAMP_SPORT.image('fixtures', koData(c), Number(kr.value)); kr.value = ''; });
    $$('[data-koimg]').forEach(function (bt) { bt.addEventListener('click', function () { var k = bt.dataset.koimg; if (window.CAMP_SPORT) window.CAMP_SPORT.image(k, koData(c), k === 'today' ? isoDay(0) : k === 'tomorrow' ? isoDay(1) : undefined); }); });
    var fin = $('#ko-finish'); if (fin) fin.addEventListener('click', function () { setC(function (rec) { rec.status = 'Completed'; }, compLabel(c) + ' marked as completed', 'Completed. Medals added to the leaderboard'); });
    var ro = $('#ko-reopen'); if (ro) ro.addEventListener('click', function () { setC(function (rec) { rec.status = 'In progress'; }, 'Reopened ' + compLabel(c)); });
    var rs = $('#ko-reset'); if (rs) rs.addEventListener('click', function () { confirmBox('Start the draw again?', 'The fixtures and every score entered for ' + esc(compLabel(c)) + ' are removed. The teams and their lists are kept.', 'Remove fixtures', function () { setC(function (rec) { delete rec.bracket; rec.status = 'Upcoming'; }, 'Removed the fixtures for ' + compLabel(c)); }); });
  }

  var lb = { tab: 'zone' };
  /* the 39 zones at the 36th ITC, from the Registry Department's report (Lawal, 2 Jan 2027): the zones' medal table, on the page and
     on the image, lists all of them, those without a medal level on the last place. "Robiyan 2" is in the report but not in the
     zone list (its "Robiyan 1" is Robiyan, "Agbado 1" Agbado and "Agbado 2" Agbado 2-Arije). Replace it after each camp. */
  var AT_CAMP = ['Ado-Odo', 'Agbara', 'Atan', 'Ibereko/Badagry', 'Idiroko', 'Ijoko', 'Iyana-Iyesi', 'Kajola', 'Otta', 'Robiyan', 'Robiyan 2', 'Sango', 'Agbado', 'Agbado 2-Arije', 'Agege', 'Ijede', 'Mushin', 'Ojokoro', 'Olowora', 'Oshodi',
    'Aiyetoro-Itele', 'Ajah/Ibeju Lekki', 'Eko 1', 'Eko 2', 'Estate Ipaja', 'Idimu', 'Igbesa', 'Sabo Oniba', 'Shasha', 'Akure', 'Ibadan 1', 'Ibadan 2', 'Kwara', 'Abeokuta 1', 'Akute', 'Ifo', 'Ilepa', 'Mowe Ibafo', 'Papa'];
  function lbRows(tab) {
    var rows = standings(tab); if (tab !== 'zone' || !rows.length) return rows;
    var have = {}; rows.forEach(function (r) { have[r.key] = 1; });
    var last = rows.length + 1;
    AT_CAMP.filter(function (z) { return !have[z]; }).sort().forEach(function (z) { rows.push({ key: z, g: 0, s: 0, b: 0, n: 0, p: 0, pos: last }); });
    return rows;
  }
  view.leaderboard = function () {
    var hasHouse = db.participants.some(function (p) { return p.house; }), tabs = [['zone', 'Zones'], ['house', 'Houses'], ['person', 'Individuals']].filter(function (t) { return t[0] !== 'house' || hasHouse; });
    if (!tabs.some(function (t) { return t[0] === lb.tab; })) lb.tab = 'zone';
    var rows = lbRows(lb.tab), done = db.competitions.filter(function (c) { return c.status === 'Completed'; }).length;
    var name = function (r) { if (lb.tab !== 'person') return esc(r.key); var p = byId('participants', r.key); return p ? esc(p.name) + ' <span class="rowlist__meta">' + esc(p.zone) + '</span>' : 'Removed participant'; };
    return head('Leaderboard', 'Medal table', RANK_RULE + '. From the ' + done + ' completed competition' + (done === 1 ? '' : 's') + ' of ' + db.competitions.length + '.', '<button class="btn btn--quiet" id="lb-print">Print</button>') +
      '<div class="tabs">' + tabs.map(function (t) { return '<button class="tab' + (t[0] === lb.tab ? ' is-active' : '') + '" data-lb="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<section class="card">' + (rows.length ? '<div class="table-wrap"><table class="results medal-table"><thead><tr><th>Position</th><th>' + (lb.tab === 'zone' ? 'Zone' : lb.tab === 'house' ? 'House' : 'Participant') + '</th><th>Gold</th><th>Silver</th><th>Bronze</th><th>Total</th><th>Points</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr' + (r.p && r.pos <= 3 ? ' class="is-top"' : '') + '><td><span class="pos pos--' + (r.p && r.pos <= 3 ? r.pos : 0) + '">' + ord(r.pos) + '</span></td><td data-main><span class="cell-title">' + name(r) + '</span></td><td data-l="Gold"><i class="m m--1">' + r.g + '</i></td><td data-l="Silver"><i class="m m--2">' + r.s + '</i></td><td data-l="Bronze"><i class="m m--3">' + r.b + '</i></td><td data-l="Total">' + r.n + '</td><td data-l="Points"><b>' + r.p + '</b></td>' +
        /* phones: the three medals in one line under the name (hidden on wider screens) */
        '<td class="mt-medals"><span><i class="m m--1">' + r.g + '</i> gold</span><span><i class="m m--2">' + r.s + '</i> silver</span><span><i class="m m--3">' + r.b + '</i> bronze</span></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty"><b>No medals yet</b>The table fills in when the first competition is marked as completed.</div>') + '</section>';
  };

  /* Print on the Leaderboard page: the table of the tab being shown, as images on the camp board (medals() in sportimg.js) */
  /* the Gift/Medal ranking of the 35th ITC (the committee's sheet, Lawal, 2 Jan 2027), shown beside this year's on the zones' medal
     table image: zone: [points, rank]. Zones not on that sheet read "Not on the board". Replace it after each camp. */
  var LAST_YEAR = { 'Agege': [41, 1], 'Shasha': [38, 2], 'Estate Ipaja': [28, 3], 'Otta': [17, 4], 'Idimu': [16, 5], 'Ojokoro': [15, 6], 'Olowora': [15, 7], 'Aiyetoro-Itele': [12, 8], 'Ijoko': [11, 9], 'Sabo Oniba': [7, 10],
    'Agbara': [6, 11], 'Robiyan': [6, 12], 'Mowe Ibafo': [6, 13], 'Agbado': [6, 14], 'Eko 2': [5, 15], 'Mushin': [5, 16], 'Igbesa': [2, 17], 'Eko 1': [1, 18], 'Iyana-Iyesi': [1, 19], 'Ajah/Ibeju Lekki': [0, 20], 'Ilepa': [0, 21], 'Atan': [0, 22],
    'Ibadan 3': [0, 23], 'Ijede': [0, 24], 'Ifo': [0, 25], 'Ado-Odo': [0, 26], 'Abeokuta 2': [0, 27], 'Minna-Abuja': [0, 28], 'Idiroko': [0, 29], 'Ibereko/Badagry': [0, 30], 'Sango': [0, 31], 'Oshodi': [0, 32], 'Ibadan 1': [0, 33], 'Papa': [0, 34] };
  function lbPrint() {
    if (!window.CAMP_SPORT || !window.CAMP_SPORT.medals) { window.print(); return; }
    var done = db.competitions.filter(function (c) { return c.status === 'Completed'; }).length;
    var rows = lbRows(lb.tab).map(function (r) { var p = lb.tab === 'person' ? byId('participants', r.key) : null; return { pos: r.pos, name: lb.tab === 'person' ? (p ? p.name : 'Removed participant') : r.key, sub: p ? p.zone : '', g: r.g, s: r.s, b: r.b, n: r.n, p: r.p }; });
    window.CAMP_SPORT.medals({ group: lb.tab === 'zone' ? 'Zones' : lb.tab === 'house' ? 'Houses' : 'Individuals', label: lb.tab === 'zone' ? 'Zone' : lb.tab === 'house' ? 'House' : 'Participant', done: done, total: db.competitions.length, pts: PTS, last: lb.tab === 'zone' ? LAST_YEAR : null, rows: rows });
  }

  view.settings = function () {
    var s = db.settings, ed = canEdit();
    return head('Settings', 'Camp settings', mode === 'server' ? 'This dashboard is shared: everyone connected to the camp server sees the same data.' : 'No camp server found, so data is kept in this browser only. Start server.js on the camp laptop to share it across devices.', ed ? '<button class="btn btn--primary" id="set-save">Save settings</button>' : '') +
      '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))"><section class="card"><div class="card__head"><h2>Camp</h2></div><div class="card__body"><div class="stack">' + fg('Camp name', txt('set-name', s.campName)) + fg('Theme', txt('set-theme', s.theme)) + fg('Venue', txt('set-venue', s.venue)) + '</div></div></section>' +
      '<section class="card"><div class="card__head"><h2>Medals and categories</h2></div><div class="card__body"><div class="stack">' + '<p>Every competition awards a gold, silver and bronze to the zones placed 1st, 2nd and 3rd. ' + RANK_RULE + '.</p>' + fg('Classes', '<textarea class="input" id="set-classes" style="min-height:150px">' + esc((s.classes || []).join('\n')) + '</textarea>', false, 'One per line.') + fg('Participant categories', '<textarea class="input" id="set-cats" style="min-height:110px">' + esc(s.categories.join('\n')) + '</textarea>', false, 'One per line.') + '</div></div></section>' +
      '<section class="card"><div class="card__head"><h2>Officer</h2></div><div class="card__body"><div class="stack">' + (me ? '<p>Signed in as <b>' + esc(me.name) + '</b>' + (mode === 'server' ? ' (' + (me.role === 'admin' ? 'admin' : 'officer') + ')' : '') + '. Your name is recorded on every log and change you make.</p>' + (mode === 'server' && me.role !== 'admin' ? '<p>You can change: ' + (SECTIONS.filter(function (x) { return can(x[0]); }).map(function (x) { return esc(x[1]); }).join(', ') || 'nothing yet. Ask an admin to add your sections') + '.</p>' : '') + '<div>' + (mode === 'server' && me.user && me.user !== 'admin' ? '<button class="btn" id="set-pw">Change my password</button> ' : '') + '<button class="btn" id="set-out">Sign out</button></div>' : '<p>You are viewing only.</p><button class="btn btn--primary" data-signin>Sign in to edit</button>') + '</div></div></section>' +
      '<section class="card"><div class="card__head"><h2>Public page</h2></div><div class="card__body"><div class="stack"><p>A read-only page for everyone to follow the medal table, results and schedule. It updates on its own and has no sign-in.</p>' + fg('Link to share', '<input class="input" id="pub-link" readonly value="' + esc(location.protocol === 'file:' ? 'live.html' : location.origin + location.pathname.replace(/[^/]*$/, '') + 'live.html') + '">', false, mode === 'server' ? (/^(localhost|127\.)/.test(location.hostname) ? 'This is the camp laptop’s own address. For other people, share the “On other devices” address shown in the server window, with /live on the end.' : 'Works for anyone who can reach this address: people on the camp Wi-Fi, or everyone if the dashboard is hosted online.') : 'Start the camp server to get a link other devices can open.') + '<div><button class="btn" id="pub-copy">Copy link</button> <a class="btn btn--quiet" href="live.html" target="_blank" rel="noopener">Open public page</a></div></div></div></section>' +
      (ed && db.participants.length ? '<section class="card"><div class="card__head"><h2>Participants</h2></div><div class="card__body"><div class="stack"><p>Clear the participant list, for example to remove test data before importing this year’s registrations. The schedule, competitions and logs stay.</p><button class="btn btn--quiet" id="p-clear">Remove all ' + db.participants.length + ' participants</button></div></div></section>' : '') +
      '<section class="card"><div class="card__head"><h2>Backup</h2></div><div class="card__body"><div class="stack"><p>Download a full copy of the camp data at the end of each day.' + (mode === 'server' ? ' The server also keeps one copy per day in its “backups” folder.' : '') + '</p><button class="btn" id="bk-down">Download backup</button>' + (ed ? '<label class="btn btn--quiet" style="cursor:pointer">Restore from a backup file<input type="file" id="bk-up" accept=".json,application/json" hidden></label>' + (mode === 'local' ? '<button class="btn btn--quiet" id="bk-reset">Clear everything on this device</button>' : '') : '') + '</div></div></section></div>';
  };

  /* ---------------------------------------------------------------- router and events */
  function render() {
    var hash = location.hash.replace(/^#\/?/, '') || (PUBLIC ? 'leaderboard' : 'overview'), p = hash.split('/'), inner, crumb;
    if (PUBLIC && ['leaderboard', 'competitions', 'competition', 'schedule', 'play', 'zone', 'quiz', 'bee', 'there'].indexOf(p[0]) < 0) { p = ['leaderboard']; hash = 'leaderboard'; }
    if (p[0] === 'competition') { inner = view.competition(p[1]); crumb = 'Competitions / <b>Results</b>'; }
    else if (view[p[0]]) { inner = view[p[0]](p[1]); crumb = '<b>' + ({ overview: 'Overview', schedule: 'Schedule', participants: 'Participants', competitions: 'Competitions', leaderboard: 'Leaderboard', settings: 'Settings', accounts: 'Accounts', games: 'Virtual games', play: 'Play a game', zone: 'Zone representatives', submissions: 'Zone submissions', quiz: 'Quiz competition', bee: 'Spelling bee', there: 'I will be there' }[p[0]]) + '</b>'; }
    else { inner = head('Not found', 'This page does not exist', '', '<a class="btn" href="#/overview">Go to overview</a>'); crumb = ''; }
    var y = window.scrollY, same = render.last === hash; render.last = hash; pending = false;
    $('#app').innerHTML = shell(crumb, inner); document.body.classList.remove('nav-open');
    if (same) { $('#page').classList.remove('view-in'); window.scrollTo(0, y); } else window.scrollTo(0, 0);
    bind(p);
  }
  function bind(p) {
    if (!PUBLIC) $('#burger').addEventListener('click', function () { document.body.classList.toggle('nav-open'); });
    if (!PUBLIC) $('.main').addEventListener('click', function (e) { if (document.body.classList.contains('nav-open') && !e.target.closest('#burger')) document.body.classList.remove('nav-open'); });
    $$('[data-signin]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); signIn(); }); });
    /* after signing out, reload the public copy so phone numbers do not stay on this device's screen */
    var out = function (e) { if (e) e.preventDefault(); me = null; try { localStorage.removeItem(MEKEY); } catch (x) {} toast('Signed out'); store.refresh(true).then(render); };
    var so = $('#signout'); if (so) so.addEventListener('click', out);
    if (window.CAMP_GAMES) window.CAMP_GAMES.bind(p);
    if (window.CAMP_ZONE) window.CAMP_ZONE.bind(p);
    if (window.CAMP_QUIZ) window.CAMP_QUIZ.bind(p);
    if (window.CAMP_BEE) window.CAMP_BEE.bind(p);
    if (window.CAMP_ATTEND) window.CAMP_ATTEND.bind(p);
    $$('[data-session]').forEach(function (li) { li.addEventListener('click', function () { sessionModal(byId('sessions', li.dataset.session)); }); });

    if (p[0] === 'schedule') {
      $('#showall').addEventListener('change', function (e) { sched.all = e.target.checked; render(); });
      $('#showcbs').addEventListener('change', function (e) { sched.cbs = e.target.checked; render(); });
      $('#showsport').addEventListener('change', function (e) { sched.sport = e.target.checked; render(); });
      var as = $('#add-session'); if (as) as.addEventListener('click', function () { var d = dayOf(p[1]) || dayOf(today()) || db.days[0]; sessionModal({ id: uid('s'), title: '', date: d.date, kind: 'Session', start: '', end: '', facilitator: '' }, true); });
    }
    if (p[0] === 'participants') {
      var q = $('#p-q'), t; q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { pstate.q = q.value; pstate.page = 1; render(); var n = $('#p-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); });
      [['p-zone', 'zone'], ['p-cls', 'cls'], ['p-cat', 'cat'], ['p-gender', 'gender']].forEach(function (x) { $('#' + x[0]).addEventListener('change', function (e) { pstate[x[1]] = e.target.value; pstate.page = 1; render(); }); });
      $$('[data-page]').forEach(function (b) { b.addEventListener('click', function () { pstate.page += Number(b.dataset.page); render(); }); });
      $$('tr[data-p]').forEach(function (tr) { tr.addEventListener('click', function () { participantModal(byId('participants', tr.dataset.p)); }); });
      $('#p-export').addEventListener('click', function () { exportModal('Participants', ['Camp no.', 'Name', 'Gender', 'Zone', 'Class', 'Category', 'House', 'Phone', 'Registration number'], pFiltered().map(function (x) { return [x.no, x.name, gName(x.gender), x.zone, x.cls, x.category, x.house, x.phone, x.reg]; })); });
      var pa = $('#p-add'); if (pa) pa.addEventListener('click', function () { participantModal(); });
      var pi = $('#p-import'); if (pi) pi.addEventListener('click', importModal);
    }
    if (p[0] === 'competitions') {
      $$('tr[data-c]').forEach(function (tr) { tr.addEventListener('click', function () { location.hash = '#/competition/' + tr.dataset.c; }); });
      var ca = $('#c-add'); if (ca) ca.addEventListener('click', function () { competitionModal(); });
      $$('[data-ctype]').forEach(function (b) { b.addEventListener('click', function () { cstate.type = b.dataset.ctype; render(); }); });
    }
    if (p[0] === 'competition') {
      var c = byId('competitions', p[1]); if (!c) return;
      $('#c-print').addEventListener('click', function () { window.print(); });
      var sch = $('#c-sched'); if (sch) sch.addEventListener('click', function () { if (window.CAMP_SPORT) window.CAMP_SPORT.image('schedule', schedData(c)); });
      var ce = $('#c-edit'); if (ce) ce.addEventListener('click', function () { competitionModal(c); });
      if (isKO(c)) return bindKnockout(c);
      var setHeats = function (h, note, done) { var rec = clone(c); delete rec.id; if (h) rec.heats = h; else delete rec.heats; say([{ c: 'competitions', id: c.id, v: rec }], note).then(function (ok) { if (ok && done) toast(done); }); };
      var askHeats = function () { var n = db.entries.filter(function (e) { return e.comp === c.id; }).length, opts = []; for (var k = 2; k <= Math.min(8, Math.floor(n / 2)); k++) opts.push(k);
        var m = modal('Draw the heats', '<p>' + n + ' entries are drawn at random into heats. The winner of each heat goes to the final, and the first three in the final take the medals.</p><label class="field"><span>Number of heats</span><select id="h-n">' + opts.map(function (k) { return '<option value="' + k + '"' + (k === Math.min(4, opts[opts.length - 1]) ? ' selected' : '') + '>' + k + ' heats (' + (n % k ? Math.floor(n / k) + ' or ' + Math.ceil(n / k) : n / k) + ' in each)</option>'; }).join('') + '</select></label>', '<button class="btn btn--quiet" data-close>Cancel</button><button class="btn btn--primary" id="h-go">Draw heats</button>');
        $('#h-go', m.root).addEventListener('click', function () { var k = Number($('#h-n', m.root).value); m.close(); setHeats(drawHeats(c, k), 'Drew ' + k + ' heats for ' + compLabel(c), 'Heats drawn'); }); };
      var ch = $('#c-heats'); if (ch) ch.addEventListener('click', askHeats);
      var hr = $('#h-redraw'); if (hr) hr.addEventListener('click', function () { confirmBox('Draw the heats again?', 'Everyone is drawn into new heats and the winners chosen so far are cleared.', 'Draw again', askHeats); });
      var hc = $('#h-clear'); if (hc) hc.addEventListener('click', function () { confirmBox('Remove the heats?', 'The competition goes back to one list of entries. Results already entered stay.', 'Remove heats', function () { setHeats(null, 'Removed the heats from ' + compLabel(c), 'Heats removed'); }); });
      $$('[data-hwin]').forEach(function (b) { b.addEventListener('click', function () { var k = Number(b.dataset.hwin.split('|')[0]), id = b.dataset.hwin.split('|')[1], h = clone(c.heats), e = byId('entries', id); h.win = h.win || [];
        var off = h.win[k] === id; h.win[k] = off ? '' : id; setHeats(h, (off ? 'Cleared the winner of heat ' : entrantName(c, e) + (c.entrant === 'zone' ? '' : ' (' + entrantZone(c, e) + ')') + ' won heat ') + (k + 1) + ' in ' + compLabel(c)); }); });
      $$('[data-cstatus]').forEach(function (b) { b.addEventListener('click', function () { if (c.status === b.dataset.cstatus) return; var rec = clone(c); delete rec.id; rec.status = b.dataset.cstatus; say([{ c: 'competitions', id: c.id, v: rec }], compLabel(c) + ' marked as ' + rec.status.toLowerCase()).then(function (ok) { if (ok) toast('Marked as ' + rec.status.toLowerCase()); }); }); });
      var addEntry = function (rec, label) {
        var p = rec.participant && byId('participants', rec.participant), lim = c.entrant === 'participant' && c.rank !== 'top3' && c.perZone;
        if (p && lim && db.entries.filter(function (e) { var q = e.comp === c.id && byId('participants', e.participant); return q && q.zone === p.zone; }).length >= lim) { toast(p.zone + ' already has ' + (lim === 1 ? 'its representative' : lim + ' representatives') + ' in this competition'); return; }
        if (p && !rec._checked) { rec._checked = 1; return eligible(c, [p], function () { addEntry(rec, label); }); }
        delete rec._checked;
        say([{ c: 'entries', id: uid('e'), v: rec }], 'Entered ' + label + ' for ' + compLabel(c)).then(function () { var f = $('#e-find'); if (f) f.focus(); }); };
      var ea = $('#e-add'); if (ea) ea.addEventListener('change', function () { if (ea.value) addEntry({ comp: c.id, zone: ea.value, score: '' }, ea.value); });
      var ef = $('#e-find'), eg = $('#e-go');
      if (ef) { var pick = function () { var v = ef.value.trim().toLowerCase(); if (!v) return; var taken = db.entries.filter(function (e) { return e.comp === c.id; }).map(function (e) { return e.participant; }), pool = classPool(c).filter(function (x) { return taken.indexOf(x.id) < 0; });
          var hit = pool.filter(function (x) { return (x.no + ' · ' + x.name + ' · ' + x.zone).toLowerCase() === v || x.no.toLowerCase() === v; })[0] || (function () { var m = pool.filter(function (x) { return (x.name + ' ' + x.zone).toLowerCase().indexOf(v) > -1; }); return m.length === 1 ? m[0] : null; })();
          if (!hit) { toast(db.participants.length ? 'Pick one participant from the list' : 'Add participants first, on the Participants page'); return; } addEntry({ comp: c.id, participant: hit.id, score: c.rank === 'top3' ? [1, 2, 3].filter(function (n) { return !db.entries.some(function (e) { return e.comp === c.id && Number(e.score) === n; }); })[0] || 3 : '' }, hit.name); };
        $('#e-new').addEventListener('click', function () { participantModal(null, { cls: c.type === 'Class exam' ? examClass(c) : '', gender: c.gender || '', after: function (pid, rec) { addEntry({ comp: c.id, participant: pid, score: c.rank === 'top3' ? [1, 2, 3].filter(function (n) { return !db.entries.some(function (e) { return e.comp === c.id && Number(e.score) === n; }); })[0] || 3 : '' }, rec.name); } }); });
        eg.addEventListener('click', pick); ef.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); pick(); } }); ef.addEventListener('change', function () { if (/ · .+ · /.test(ef.value)) pick(); }); }
      $$('[data-score]').forEach(function (inp) { inp.addEventListener('change', function () { var e = byId('entries', inp.dataset.score); if (!e) return; var rec = clone(e); delete rec.id; delete rec._pos; rec.score = inp.value === '' ? '' : Number(inp.value); rec.by = me.name; var nextId = (function () { var all = $$('[data-score]'), i = all.indexOf(inp); return document.activeElement && document.activeElement.dataset.score ? document.activeElement.dataset.score : all[i + 1] ? null : null; })();
          store.commit([{ c: 'entries', id: e.id, v: rec }], 'Recorded ' + entrantName(c, e) + (c.entrant === 'zone' ? '' : ' (' + entrantZone(c, e) + ')') + ': ' + (rec.score === '' ? 'cleared' : rec.score) + ' in ' + compLabel(c)).then(function () { render(); if (nextId) { var n = $('[data-score="' + nextId + '"]'); if (n) { n.focus(); n.select(); } } }); }); });
      $$('[data-squad]').forEach(function (b) { b.addEventListener('click', function () { squadModal(c, byId('entries', b.dataset.squad)); }); });
      $$('[data-tb]').forEach(function (inp) { inp.addEventListener('change', function () { var e = byId('entries', inp.dataset.tb); if (!e) return; var rec = clone(e); delete rec.id; delete rec._pos; rec.tb = inp.value === '' ? '' : Math.max(1, Math.round(Number(inp.value))); rec.by = me.name;
          say([{ c: 'entries', id: e.id, v: rec }], 'Recorded tie-break place ' + (rec.tb === '' ? 'cleared' : rec.tb) + ' for ' + entrantName(c, e) + ' in ' + compLabel(c)); }); });
      $$('[data-remove]').forEach(function (b) { b.addEventListener('click', function () { var e = byId('entries', b.dataset.remove); confirmBox('Remove this entry?', esc(entrantName(c, e)) + ' is taken out of ' + esc(compLabel(c)) + '.', 'Remove', function () { say([{ c: 'entries', id: e.id, v: null }], 'Removed ' + entrantName(c, e) + ' from ' + compLabel(c)); }); }); });
    }
    if (p[0] === 'leaderboard') { $$('[data-lb]').forEach(function (b) { b.addEventListener('click', function () { lb.tab = b.dataset.lb; render(); }); }); $('#lb-print').addEventListener('click', lbPrint); }
    if (p[0] === 'accounts') bindAccounts();
    if (p[0] === 'settings') {
      if (!canEdit()) $$('#page .input:not(#pub-link)').forEach(function (el) { el.disabled = true; });
      var ss = $('#set-save'); if (ss) ss.addEventListener('click', function () { var cats = $('#set-cats').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); say([{ settings: { campName: $('#set-name').value.trim() || db.settings.campName, theme: $('#set-theme').value.trim(), venue: $('#set-venue').value.trim(), categories: cats.length ? cats : db.settings.categories, classes: $('#set-classes').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean) } }], 'Updated camp settings').then(function (ok) { if (ok) toast('Settings saved'); }); });
      var o2 = $('#set-out'); if (o2) o2.addEventListener('click', out);
      var cp = $('#set-pw'); if (cp) cp.addEventListener('click', function () {
        var m = modal('Change my password', '<div class="stack">' + fg('New password', txt('pw-a', '', 'password'), false, 'At least 6 characters.') + fg('New password again', txt('pw-b', '', 'password')) + '</div>', '<button class="btn btn--quiet" data-close>Cancel</button><button class="btn btn--primary" id="pw-go">Change password</button>');
        $('#pw-go', m.root).addEventListener('click', function () {
          var a = $('#pw-a', m.root).value.trim(), b = $('#pw-b', m.root).value.trim();
          if (a !== b) { $('#pw-b', m.root).classList.add('is-invalid'); toast('The two passwords are not the same'); return; }
          accountCall({ action: 'password', password: a }).then(function (ok) { if (!ok) return; me.code = me.user + ':' + a; saveMe(); m.close(); toast('Password changed'); });
        });
      });
      $('#pub-copy').addEventListener('click', function () { var el = $('#pub-link'); el.disabled = false; el.select(); try { navigator.clipboard.writeText(el.value); } catch (e) { document.execCommand('copy'); } toast('Link copied'); });
      $('#bk-down').addEventListener('click', function () { var json = JSON.stringify(db), name = 'camp-backup-' + today() + '.json'; var m = modal('Download backup', '<p>A full copy of the schedule, logs, participants, competitions and scores.</p>', '<button class="btn btn--quiet" data-close>Close</button><a class="btn btn--primary" id="dl" download="' + name + '">Download ' + name + '</a>'); try { $('#dl', m.root).href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); } catch (e) {} });
      var up = $('#bk-up'); if (up) up.addEventListener('change', function () { var f = up.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { var data; try { data = JSON.parse(rd.result); } catch (e) {} if (!data || typeof data !== 'object' || !Array.isArray(data.sessions) || !Array.isArray(data.participants)) { toast('That file is not a camp backup'); return; } normalise(data);
          confirmBox('Restore this backup?', 'Everything currently in the dashboard is replaced with the backup (' + data.participants.length + ' participants, ' + data.competitions.length + ' competitions).', 'Restore', function () {
            if (mode === 'local') { db = data; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} toast('Backup restored'); render(); return; }
            fetch('api/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: me.code, data: data }) }).then(function (r) { return r.json(); }).then(function (d) { if (d.error) { toast(d.error); return; } db = d; toast('Backup restored'); render(); }).catch(function () { toast('Could not reach the camp server'); }); }); }; rd.readAsText(f); });
      var pc = $('#p-clear'); if (pc) pc.addEventListener('click', function () {
        var ids = {}; db.participants.forEach(function (p) { ids[p.id] = 1; });
        var gone = db.entries.filter(function (e) { return e.participant && ids[e.participant]; }), teams = db.entries.filter(function (e) { return (e.squad || []).some(function (id) { return ids[id]; }); });
        confirmBox('Remove all ' + db.participants.length + ' participants?', 'Everyone on the participant list is removed' + (gone.length ? ', with their ' + gone.length + ' competition entr' + (gone.length === 1 ? 'y' : 'ies') : '') + (teams.length ? '. ' + teams.length + ' zone team' + (teams.length === 1 ? ' stays' : 's stay') + ' registered with an empty team list' : '') + '. This cannot be undone here: download a backup first if you may need the list again.' + (mode === 'server' ? ' The server also keeps a copy from just before the removal.' : ''), 'Remove all participants', function () {
          var n = db.participants.length, ops = db.participants.map(function (p) { return { c: 'participants', id: p.id, v: null }; })
            .concat(gone.map(function (e) { return { c: 'entries', id: e.id, v: null }; }))
            .concat(teams.map(function (e) { var rec = clone(e); delete rec.id; delete rec._pos; rec.squad = []; return { c: 'entries', id: e.id, v: rec }; }));
          say(ops, 'Removed all ' + n + ' participants').then(function (ok) { if (ok) toast(n + ' participants removed'); });
        });
      });
      var rs = $('#bk-reset'); if (rs) rs.addEventListener('click', function () { confirmBox('Clear everything on this device?', 'All participants, logs and scores in this browser are removed and the starting timetable comes back.', 'Clear', function () { try { localStorage.removeItem(KEY); } catch (e) {} db = clone(window.CAMP_SEED); toast('Cleared'); render(); }); });
    }
  }

  /* Accounts (admins only): who can sign in, and which sections each officer can change */
  function accountCall(body) {
    body.code = me && me.code;
    return fetch('api/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { toast(d.error || 'That was not saved. Try again.'); return false; } db = d; return true; }); })
      .catch(function () { toast('Could not reach the camp server. Check the Wi-Fi and try again.'); return false; });
  }
  view.accounts = function () {
    var why = mode !== 'server' ? 'Accounts work when the dashboard runs on the camp server.' : !me ? 'Sign in as an admin to see and manage accounts.' : !can('admin') ? 'Only an admin can see and manage accounts.' : '';
    if (why) return head('Accounts', 'Who can sign in', why, !me && mode === 'server' ? '<button class="btn btn--primary" data-signin>Sign in</button>' : '');
    var names = {}; SECTIONS.forEach(function (x) { names[x[0]] = x[1]; });
    var list = (db.accounts || []).slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    return head('Accounts', 'Who can sign in', 'Each person signs in with their own username and password. An admin can do everything. An officer sees everything and can change only the sections ticked for them.', '<button class="btn btn--primary" id="ac-add">' + icon('plus') + 'Add account</button>') +
      '<section class="card"><div class="table-wrap"><table class="cards ac-table"><thead><tr><th>Name</th><th>Username</th><th>Level</th><th>Can change</th><th></th></tr></thead><tbody>' +
      '<tr><td data-main><span class="cell-title">Main admin</span></td><td data-l="Username">admin</td><td data-l="Level"><span class="tag tag--good">Admin</span></td><td data-l="Can change">Everything</td><td class="acts"><span class="ac-note">Its password is the access code set on the server. It cannot be removed.</span></td></tr>' +
      list.map(function (a) { var adm = a.role === 'admin';
        return '<tr><td data-main><span class="cell-title">' + esc(a.name) + '</span></td><td data-l="Username">' + esc(a.user) + '</td><td data-l="Level"><span class="tag' + (adm ? ' tag--good' : '') + '">' + (adm ? 'Admin' : 'Officer') + '</span></td><td data-l="Can change">' + (adm ? 'Everything' : (a.areas || []).map(function (x) { return esc(names[x] || x); }).join(', ') || 'Nothing (view only)') + '</td><td class="acts"><button class="link" data-acedit="' + esc(a.id) + '">Edit</button> <button class="link" data-acdel="' + esc(a.id) + '">Remove</button></td></tr>'; }).join('') +
      '</tbody></table></div></section>';
  };
  function accountModal(a) {
    var areas = a ? a.areas || [] : [];
    var m = modal(a ? 'Edit account' : 'Add account', '<div class="stack">' + fg('Name', txt('ac-name', a ? a.name : '', 'text', 'e.g. Bro. Hassan (Director of Studies)'), false, 'Recorded on every log and change they make.') + fg('Username', txt('ac-user', a ? a.user : ''), false, '3 to 20 letters or numbers, no spaces.') + fg(a ? 'New password' : 'Password', txt('ac-pw', ''), false, a ? 'Leave empty to keep the password they have.' : 'At least 6 characters. Give it to the person yourself; they can change it under Settings.') +
      fg('Level', sel('ac-role', [['officer', 'Officer: only the sections ticked below'], ['admin', 'Admin: everything, with accounts and settings']], a ? a.role : 'officer')) +
      '<div class="fg" id="ac-areas"><label>Sections this officer can change</label>' + SECTIONS.map(function (x) { return '<label class="ac-check"><input type="checkbox" value="' + x[0] + '"' + (areas.indexOf(x[0]) > -1 ? ' checked' : '') + '><span>' + esc(x[1]) + '</span></label>'; }).join('') + '<small>With none ticked, the officer can sign in and see everything, but change nothing.</small></div></div>',
      '<button class="btn btn--quiet" data-close>Cancel</button><button class="btn btn--primary" id="ac-save">' + (a ? 'Save account' : 'Add account') + '</button>');
    var role = $('#ac-role', m.root), show = function () { $('#ac-areas', m.root).style.display = role.value === 'admin' ? 'none' : ''; };
    role.addEventListener('change', show); show();
    $('#ac-save', m.root).addEventListener('click', function () {
      var user = $('#ac-user', m.root).value.trim().toLowerCase(), pw = $('#ac-pw', m.root).value.trim(), mine = a && me.user === a.user;
      accountCall({ action: 'save', id: a ? a.id : undefined, name: $('#ac-name', m.root).value.trim(), user: user, password: pw, role: role.value, areas: $$('#ac-areas input:checked', m.root).map(function (c) { return c.value; }) }).then(function (ok) {
        if (!ok) return;
        /* an admin who changed their own username or password stays signed in */
        if (mine) { me.code = user + ':' + (pw || me.code.slice(me.code.indexOf(':') + 1)); me.user = user; saveMe(); }
        m.close(); toast(a ? 'Account saved' : 'Account added'); store.refresh(true).then(render);
      });
    });
  }
  function bindAccounts() {
    var add = $('#ac-add'); if (add) add.addEventListener('click', function () { accountModal(null); });
    var find = function (id) { return (db.accounts || []).filter(function (a) { return a.id === id; })[0]; };
    $$('[data-acedit]').forEach(function (b) { b.addEventListener('click', function () { var a = find(b.dataset.acedit); if (a) accountModal(a); }); });
    $$('[data-acdel]').forEach(function (b) { b.addEventListener('click', function () { var a = find(b.dataset.acdel); if (!a) return;
      confirmBox('Remove ' + esc(a.name) + '’s account?', esc(a.name) + ' will not be able to sign in any more. Everything they recorded stays.', 'Remove', function () { accountCall({ action: 'delete', id: a.id }).then(function (ok) { if (ok) { toast('Account removed'); store.refresh(true).then(render); } }); }); }); });
  }

  /* virtual games (games.js) draws its own pages with these */
  window.CAMP = { view: view, esc: esc, toast: toast, modal: modal, confirmBox: confirmBox, fg: fg, sel: sel, txt: txt, head: head, signIn: signIn, canEdit: canEdit, can: can, say: say, ord: ord, fmtWhen: fmtWhen, icon: icon,
    db: function () { return db; }, me: function () { return me; }, mode: function () { return mode; }, PUBLIC: PUBLIC,
    /* zone submissions (zone.js) also uses these */
    whyNot: whyNot, eligText: eligText, compLabel: compLabel, gName: gName, uid: uid, nextNo: nextNo, byId: byId, participantModal: participantModal, render: render, tag: tag };

  window.addEventListener('hashchange', render);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('#modal-root').innerHTML) { $('#modal-root').innerHTML = ''; if (pending) render(); } });
  document.addEventListener('focusout', function () { setTimeout(function () { if (pending) softRender(); }, 50); });
  store.init().then(function () {
    render();
    if (mode === 'server') setInterval(function () { if (!document.hidden) store.refresh(); }, 4000);
    setInterval(function () { if (/^#\/(overview|schedule)?/.test(location.hash || '#/overview')) softRender(); }, 60000);
  });
})();
