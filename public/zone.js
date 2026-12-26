/* Zone submissions (server side in zones.js).
   #/zone         zone coordinators, on the public page (/live#/zone) or the dashboard: open their zone with its zone code,
                  then put forward representatives for each competition (all except class exams and paper presentation):
                  picked from the zone's delegates on the participant list, or typed in when they are not on it yet.
   #/submissions  officers: a list of zones; selecting one opens a window with its names. Check each name against the camp registration (registered and paid), then accept it (it joins
                  the competition; a typed name is first matched to a participant or added as one) or reject it with a
                  reason the zone sees. Also the zone codes, and the switch that opens or closes submissions.
   ES5 on purpose, like camp.js, for old phones. */
(function () {
  'use strict';
  var C = window.CAMP; if (!C) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var esc = C.esc, toast = C.toast, fg = C.fg, sel = C.sel;
  var ZKEY = 'sudai-zone-code';
  var TYPES = ['Qur’an', 'Quiz', 'Sport', 'Other'];
  var zs = { code: (function () { try { return localStorage.getItem(ZKEY) || ''; } catch (e) { return ''; } })(), v: null, err: '', loading: false, sig: '', newOpen: {}, poll: null };
  var ss = { tab: 'zones', from: '', comp: '' };   /* comp: the competition the officers' page is filtered by */

  /* ---------------------------------------------------------------- talking to the server */
  function load(quiet) {
    if (!zs.code) return;
    zs.loading = true; if (!quiet) C.render();
    fetch('api/zone', { headers: { 'X-Zone-Code': encodeURIComponent(zs.code) }, cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (x) {
        zs.loading = false;
        if (!x.ok) { zs.err = x.d.error || 'Could not open your zone. Try again.'; zs.v = null; if (x.status === 403) { zs.typed = zs.code; forget(); } C.render(); return; }
        zs.err = ''; var sig = JSON.stringify(x.d), changed = sig !== zs.sig; zs.v = x.d; zs.sig = sig;
        if (!quiet || (changed && !busyTyping())) C.render();
      })
      .catch(function () { zs.loading = false; if (!quiet) { zs.err = 'No connection. Check the internet and try again.'; C.render(); } });
  }
  function post(path, body, done) {
    body.zcode = zs.code;
    return fetch('api/zone/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (x) {
        if (!x.ok) { toast(x.d.error || 'That was not saved. Try again.'); if (x.status === 403) { forget(); zs.v = null; C.render(); } return; }
        zs.v = x.d; zs.sig = JSON.stringify(x.d); if (done) done(); C.render();
      })
      .catch(function () { toast('No connection. Nothing was sent; try again.'); });
  }
  function forget() { zs.code = ''; zs.sig = ''; try { localStorage.removeItem(ZKEY); } catch (e) {} }
  /* do not redraw the page under someone who is filling in a name */
  function busyTyping() {
    var a = document.activeElement; if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && a.closest('#page')) return true;
    return $$('#page [data-pick], #page .zn-new input').some(function (i) { return i.value; });
  }

  /* ---------------------------------------------------------------- zone page */
  var personLabel = function (p) { return (p.no ? p.no + ' · ' : '') + p.name + (p.cls ? ' · ' + p.cls : ''); };
  function rule(c) {
    var lim = c.limit, bits = [];
    var who = c.type === 'Sport' ? 'player' : 'representative';
    if (c.entrant === 'zone') bits.push(lim === 1 ? 'One ' + who + ' for your zone' : 'Your zone’s team' + (lim ? ', up to ' + lim + ' ' + who + 's' : ''));
    else bits.push(lim === 1 ? 'One representative per zone' : lim ? 'Up to ' + lim + ' representatives per zone' : 'Your zone’s representatives');
    var el = C.eligText(c); if (el) bits.push(el.replace(/\.$/, ''));
    return esc(bits.join('. ') + '.') + (c.notes ? ' <span class="zn-notes">' + esc(c.notes) + '</span>' : '');
  }
  function zoneCard(c, v) {
    var mine = v.noms.filter(function (n) { return n.comp === c.id; }), pend = mine.filter(function (n) { return n.status === 'pending'; }), rej = mine.filter(function (n) { return n.status === 'rejected'; });
    var used = c.entered.length + pend.length, full = c.limit && used >= c.limit, canAdd = v.open && c.open && !full;
    var rows = c.entered.map(function (x) { return '<li><span class="zn-name">' + esc(x.name) + '</span><span class="tag tag--good">Confirmed</span></li>'; }).join('') +
      pend.map(function (n) { return '<li><span class="zn-name">' + esc(n.name) + (n.cls ? '<small>' + esc(n.cls) + '</small>' : '') + '</span><span class="tag tag--warn">Awaiting check</span>' + (v.open && c.open ? '<button class="link" data-withdraw="' + esc(n.id) + '">Withdraw</button>' : '') + '</li>'; }).join('') +
      rej.map(function (n) { return '<li class="is-off"><span class="zn-name">' + esc(n.name) + '<small>' + esc(n.reason || 'Not found in the camp registration') + '</small></span><span class="tag tag--bad">Not accepted</span></li>'; }).join('');
    var people = v.people.length, open = zs.newOpen[c.id] || !people;
    var form = !canAdd ? '<p class="zn-shut">' + (!v.open ? 'Submissions are closed.' : !c.open ? (c.drawn ? 'The draw has been made, so this list is closed.' : 'This competition has started, so this list is closed.') : 'Your list is full. Withdraw a name to put forward someone else.') + '</p>' :
      (people ? '<div class="zn-add"><input class="input" list="zn-people" data-pick="' + c.id + '" placeholder="Pick a delegate from your zone" autocomplete="off"><button class="btn btn--primary" data-put="' + c.id + '">Put forward</button></div>' +
        (open ? '' : '<button class="link zn-toggle" data-newname="' + c.id + '">Not on the list? Type their name</button>') : '') +
      (open ? '<div class="zn-new" data-newform="' + c.id + '">' + (people ? '<p class="zn-hint">Not on the list yet: the officers check their registration before accepting.</p>' : '') + '<div class="form-grid">' +
        fg('Full name', '<input class="input" data-f="name" autocomplete="off">', true) +
        fg('Brother or sister', sel('', [['Male', 'Brother'], ['Female', 'Sister']], c.gender || '', 'Choose…').replace(' id=""', ' data-f="gender"')) +
        fg('Class', sel('', C.db().settings.classes || [], '', 'Choose…').replace(' id=""', ' data-f="cls"')) +
        fg('Registration number', '<input class="input" data-f="reg" placeholder="If you have it" autocomplete="off">', true) +
        '</div><button class="btn btn--primary" data-putnew="' + c.id + '">Put forward</button></div>' : '');
    return '<section class="card zn-comp' + (canAdd ? '' : ' is-shut') + '"><div class="card__head"><h2>' + esc(C.compLabel(c)) + '</h2><span class="zn-count">' + (c.limit ? used + ' of ' + c.limit : used + (used === 1 ? ' name' : ' names')) + '</span></div>' +
      '<div class="card__body"><p class="zn-rule">' + rule(c) + '</p>' + (rows ? '<ul class="zn-list">' + rows + '</ul>' : '') + form + '</div></section>';
  }
  C.view.zone = function () {
    var v = zs.v;
    if (!v) return C.head('Zone representatives', 'Put forward your zone’s representatives', 'For zone coordinators. Each zone has its own zone code, sent by the camp officers. Enter it to see your zone’s competitions and put forward your representatives.', '') +
      '<section class="card zn-sign"><div class="card__body"><form id="zn-form" class="stack" autocomplete="off">' +
      fg('Zone code', '<input class="input zn-code" id="zn-code" autocapitalize="characters" spellcheck="false" placeholder="6 letters and numbers" value="' + esc(zs.code || zs.typed || '') + '">') +
      (zs.err ? '<p class="zn-err" role="alert">' + esc(zs.err) + '</p>' : '') +
      '<button class="btn btn--primary" type="submit"' + (zs.loading ? ' disabled' : '') + '>' + (zs.loading ? 'Opening…' : 'Open my zone') + '</button></form></div></section>';
    var n = function (s) { return v.noms.filter(function (x) { return x.status === s; }).length; }, acc = v.comps.reduce(function (t, c) { return t + c.entered.length; }, 0);
    return C.head('Zone representatives', esc(v.zone) + ' zone', 'Put forward your representatives for each competition. The camp officers check every name against the camp registration (registered and paid) before it counts, and each name here shows where it stands.', '<button class="btn btn--quiet" id="zn-out">Use another zone code</button>') +
      (!v.open ? '<p class="zn-closed">Submissions are closed. Speak to the camp officers about any change.</p>' : '') +
      '<div class="zn-sum"><span><b>' + n('pending') + '</b> awaiting a check</span><span><b>' + acc + '</b> confirmed</span><span><b>' + n('rejected') + '</b> not accepted</span></div>' +
      '<datalist id="zn-people">' + v.people.map(function (p) { return '<option value="' + esc(personLabel(p)) + '">'; }).join('') + '</datalist>' +
      TYPES.map(function (t) {
        /* a finished competition the zone has no names in is left out */
        var list = v.comps.filter(function (c) { return (TYPES.indexOf(c.type) > -1 ? c.type : 'Other') === t && (c.status !== 'Completed' || c.entered.length || v.noms.some(function (n) { return n.comp === c.id; })); }); if (!list.length) return '';
        return '<h2 class="zn-group">' + esc(t === 'Other' ? 'Other competitions' : t === 'Sport' ? 'Sports' : t) + '</h2><div class="zn-grid">' + list.map(function (c) { return zoneCard(c, v); }).join('') + '</div>';
      }).join('');
  };
  function bindZone() {
    var f = $('#zn-form');
    if (f) {
      if (zs.code && !zs.v && !zs.loading && !zs.err) load();
      f.addEventListener('submit', function (e) {
        e.preventDefault(); var code = $('#zn-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (code.length < 6) { zs.err = 'Type the zone code you were sent (6 letters and numbers).'; C.render(); return; }
        zs.code = code; zs.err = ''; try { localStorage.setItem(ZKEY, code); } catch (x) {} load();
      });
      return;
    }
    var v = zs.v, comp = function (id) { return v.comps.filter(function (c) { return c.id === id; })[0]; };
    $('#zn-out').addEventListener('click', function () { forget(); zs.v = null; zs.err = ''; C.render(); });
    $$('[data-newname]').forEach(function (b) { b.addEventListener('click', function () { zs.newOpen[b.dataset.newname] = true; C.render(); var i = $('[data-newform="' + b.dataset.newname + '"] [data-f="name"]'); if (i) i.focus(); }); });
    $$('[data-withdraw]').forEach(function (b) { b.addEventListener('click', function () {
      var nm = v.noms.filter(function (x) { return x.id === b.dataset.withdraw; })[0]; if (!nm) return;
      C.confirmBox('Withdraw ' + esc(nm.name) + '?', 'They are taken off your list for this competition. You can put forward someone else.', 'Withdraw', function () { post('withdraw', { id: nm.id }, function () { toast(nm.name + ' withdrawn'); }); });
    }); });
    /* ask before putting forward someone who does not seem to fit (the officers check anyway) */
    var check = function (c, p, go) {
      var why = C.whyNot(c, p); if (!why.length) return go();
      C.confirmBox(esc(p.name) + ' may not be eligible', esc(why.join('; ')) + '.<br><br>Put them forward only if you are sure; the officers will check.', 'Put forward anyway', go);
    };
    $$('[data-put]').forEach(function (b) { b.addEventListener('click', function () {
      var c = comp(b.dataset.put), val = $('[data-pick="' + c.id + '"]').value.trim();
      var p = v.people.filter(function (x) { return personLabel(x) === val; })[0] || v.people.filter(function (x) { return x.name.toLowerCase() === val.toLowerCase(); })[0];
      if (!p) { toast(val ? 'Pick a name from the list, or type their name below' : 'Pick a delegate first'); if (val) { zs.newOpen[c.id] = true; C.render(); } return; }
      check(c, p, function () { post('nominate', { comp: c.id, participant: p.id }, function () { toast(p.name + ' put forward'); }); });
    }); });
    $$('[data-putnew]').forEach(function (b) { b.addEventListener('click', function () {
      var c = comp(b.dataset.putnew), box = $('[data-newform="' + c.id + '"]'), f = function (k) { return $('[data-f="' + k + '"]', box).value.trim(); };
      var p = { name: f('name').replace(/\s+/g, ' '), gender: f('gender'), cls: f('cls'), reg: f('reg') };
      if (p.name.length < 3) { toast('Type their full name'); return; }
      if (!p.gender) { toast('Choose brother or sister'); return; }
      /* typed names have no participant category yet, so only gender and class are checked here */
      check(Object.assign({}, c, { cats: null }), p, function () { post('nominate', { comp: c.id, name: p.name, gender: p.gender, cls: p.cls, reg: p.reg }, function () { zs.newOpen[c.id] = false; toast(p.name + ' put forward'); }); });
    }); });
  }

  /* ---------------------------------------------------------------- officers' page */
  var zoneLink = function () { return location.origin + location.pathname.replace(/[^/]*$/, '') + 'live#/zone'; };
  var COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  var meName = function () { var m = C.me(); return m ? m.name : 'Officer'; };
  function copyText(text, done) {
    var fallback = function () { var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(t); done(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }
  var message = function (zone, code) { return 'Put forward ' + zone + ' zone’s representatives for the camp competitions at ' + zoneLink() + ' with your zone code: ' + code; };
  /* one name a zone put forward, as a line in that zone's window */
  function subItem(n, db) {
    var c = C.byId('competitions', n.comp), p = n.participant && C.byId('participants', n.participant);
    var guess = !p && db.participants.filter(function (x) { return x.name.toLowerCase() === n.name.toLowerCase(); })[0];
    var why = c && p ? C.whyNot(c, p) : c ? C.whyNot(Object.assign({}, c, { cats: null }), n) : [];
    var who = '<span class="cell-title">' + esc(n.name) + '</span><span class="zn-meta">' + esc([C.gName(n.gender), n.cls, n.reg ? 'Reg. no. ' + n.reg : ''].filter(Boolean).join(' · ')) + '</span>' +
      '<span class="zn-match' + (p ? ' is-on' : '') + '">' + (p ? 'On the participant list as ' + esc(p.no) : guess ? 'Possible match: ' + esc(guess.no + ' ' + guess.name + ' (' + guess.zone + ')') : 'Not on the participant list yet') + '</span>' +
      (why.length && n.status === 'pending' ? '<span class="zn-why">May not fit: ' + esc(why.join('; ')) + '</span>' : '') +
      (n.status === 'accepted' ? '<span class="zn-meta">Accepted by ' + esc(n.by || 'an officer') + (n.done ? ', ' + esc(C.fmtWhen(n.done)) : '') + '</span>' : n.status === 'rejected' ? '<span class="zn-meta">Not accepted: ' + esc(n.reason || 'no reason given') + '</span>' : '<span class="zn-meta">Sent ' + esc(C.fmtWhen(n.at)) + '</span>');
    var acts = n.status === 'pending' ? '<button class="btn btn--primary btn--sm" data-accept="' + esc(n.id) + '">Accept</button><button class="btn btn--quiet btn--sm" data-reject="' + esc(n.id) + '">Reject</button>' :
      n.status === 'accepted' ? '<span class="tag tag--good">Accepted</span>' : '<span class="tag tag--bad">Not accepted</span><button class="link" data-reopen="' + esc(n.id) + '">Check again</button>';
    return '<li class="zn-item"><div class="zn-item__who">' + who + '</div><div class="zn-item__acts">' + acts + '<button class="link zn-remove" data-remove="' + esc(n.id) + '">Remove</button></div></li>';
  }
  var plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };
  var nomsOf = function (zone) { return (C.db().nominations || []).filter(function (n) { return (!zone || n.zone === zone) && (!ss.comp || n.comp === ss.comp); }); };
  var compName = function () { var c = ss.comp && C.byId('competitions', ss.comp); return c ? C.compLabel(c) : ''; };
  var pendingOf = function (zone) { return nomsOf(zone).filter(function (n) { return n.status === 'pending'; }); };
  /* a zone's window: everyone the zone put forward, competition by competition, with the officers' buttons */
  function openZone(zone) {
    var db = C.db(), noms = nomsOf(zone), pend = noms.filter(function (n) { return n.status === 'pending'; }).length;
    var count = function (s) { return noms.filter(function (n) { return n.status === s; }).length; };
    var order = db.competitions.map(function (c) { return c.id; }), ids = noms.map(function (n) { return n.comp; }).filter(function (x, i, a) { return a.indexOf(x) === i; })
      .sort(function (x, y) { return (order.indexOf(x) < 0 ? 999 : order.indexOf(x)) - (order.indexOf(y) < 0 ? 999 : order.indexOf(y)); });
    var rank = { pending: 0, rejected: 1, accepted: 2 };
    var body = !noms.length ? '<p>This zone has no names on its list' + (compName() ? ' for ' + esc(compName()) : '') + ' now.</p>' :
      '<div class="zn-sum"><span><b>' + noms.length + '</b> ' + (noms.length === 1 ? 'name' : 'names') + '</span><span><b>' + pend + '</b> awaiting a check</span><span><b>' + count('accepted') + '</b> accepted</span><span><b>' + count('rejected') + '</b> not accepted</span></div>' +
      ids.map(function (id) {
        var c = C.byId('competitions', id), list = noms.filter(function (n) { return n.comp === id; }).sort(function (x, y) { return rank[x.status] - rank[y.status] || (x.at < y.at ? -1 : 1); });
        return '<h3 class="zn-group">' + (c ? esc(C.compLabel(c)) : 'Removed competition') + ' <span>' + plural(list.length, 'name', 'names') + '</span></h3><ul class="zn-items">' + list.map(function (n) { return subItem(n, db); }).join('') + '</ul>';
      }).join('');
    var m = C.modal(esc(zone) + ' zone' + (compName() ? ': ' + esc(compName()) : ''), body, '<button class="btn btn--quiet" data-close>Close</button>' + (pend ? '<button class="btn btn--primary" id="zn-allzone">Approve all (' + pend + ')</button>' : ''));
    $('.modal__box', m.root).classList.add('modal__box--wide');
    var nom = function (id) { return noms.filter(function (n) { return n.id === id; })[0]; };
    var on = function (attr, fn) { $$('[data-' + attr + ']', m.root).forEach(function (b) { b.addEventListener('click', function () { var n = nom(b.getAttribute('data-' + attr)); if (n) { ss.from = zone; fn(n); } }); }); };
    on('accept', accept); on('reject', reject); on('remove', removeNom); on('reopen', checkAgain);
    var all = $('#zn-allzone', m.root); if (all) all.addEventListener('click', function () { ss.from = zone; approveAll(zone); });
  }
  /* after an officer's action that started in a zone's window, show that window again with what changed */
  function back() { var z = ss.from; ss.from = ''; if (z) openZone(z); }
  function backOnCancel() { $$('#modal-root [data-close]').forEach(function (b) { b.addEventListener('click', function () { setTimeout(back, 0); }); }); }
  function checkAgain(n) {
    var rec = JSON.parse(JSON.stringify(n)); delete rec.id; rec.status = 'pending'; rec.reason = ''; delete rec.done;
    C.say([{ c: 'nominations', id: n.id, v: rec }], 'Moved ' + n.name + ' (' + n.zone + ') back to awaiting a check').then(function (ok) { if (ok) toast(n.name + ' is awaiting a check again'); back(); });
  }
  /* Approve all: every name awaiting a check (of one zone, or of all zones) is accepted in one go. A name not on the participant list
     is matched to a delegate of the same zone with the same name, or added as a new participant. The limits still hold: a name that
     would put a zone over its number of representatives or team members stays awaiting a check. */
  function planAll(zone) {
    var db = C.db(), people = db.participants.slice(), entries = db.entries.map(function (e) { return JSON.parse(JSON.stringify(e)); });
    var ops = [], changed = {}, left = [], done = 0, added = 0, misfit = 0;
    var same = function (x, y) { return String(x).replace(/\s+/g, ' ').trim().toLowerCase() === String(y).replace(/\s+/g, ' ').trim().toLowerCase(); };
    var person = function (id) { return people.filter(function (x) { return x.id === id; })[0]; };
    pendingOf(zone).sort(function (x, y) { return x.at < y.at ? -1 : 1; }).forEach(function (n, i) {
      var c = C.byId('competitions', n.comp); if (!c) { left.push('the competition was removed'); return; }
      var p = (n.participant && person(n.participant)) || people.filter(function (x) { return x.zone === n.zone && same(x.name, n.name); })[0], fresh = false;
      if (!p) {
        if (String(n.name || '').trim().length < 3 || !n.gender) { left.push('no name, or brother or sister not given'); return; }
        p = { id: C.uid('p') + i, no: C.nextNo(added), name: n.name, gender: n.gender, category: '', zone: n.zone, cls: n.cls || '', house: '', phone: '', reg: n.reg || '' }; fresh = true;
      }
      if (c.entrant === 'zone') {
        if (c.bracket) { left.push('the draw has been made'); return; }
        var e = entries.filter(function (x) { return x.comp === c.id && x.zone === n.zone; })[0];
        if (e) {
          e.squad = e.squad || [];
          if (e.squad.indexOf(p.id) < 0) { if (c.squadMax && e.squad.length >= c.squadMax) { left.push('the zone’s team list is full'); return; } e.squad.push(p.id); changed[e.id] = 1; }
        } else { e = { id: C.uid('e') + i, comp: c.id, zone: n.zone, score: '', squad: [p.id] }; entries.push(e); changed[e.id] = 1; }
      } else if (!entries.some(function (x) { return x.comp === c.id && x.participant === p.id; })) {
        var have = entries.filter(function (x) { var q = x.comp === c.id && x.participant && person(x.participant); return q && q.zone === p.zone; }).length;
        if (c.perZone && have >= c.perZone) { left.push('the zone already has its ' + (c.perZone === 1 ? 'representative' : c.perZone + ' representatives')); return; }
        var ne = { id: C.uid('e') + i, comp: c.id, participant: p.id, score: '' }; entries.push(ne); changed[ne.id] = 1;
      }
      if (fresh) { people.push(p); added++; var pv = JSON.parse(JSON.stringify(p)); delete pv.id; ops.push({ c: 'participants', id: p.id, v: pv }); }
      if (C.whyNot(c, p).length) misfit++;
      var rec = JSON.parse(JSON.stringify(n)); delete rec.id; rec.status = 'accepted'; rec.participant = p.id; rec.reason = ''; rec.by = meName(); rec.done = new Date().toISOString();
      ops.push({ c: 'nominations', id: n.id, v: rec }); done++;
    });
    entries.forEach(function (e) { if (!changed[e.id]) return; var v = JSON.parse(JSON.stringify(e)); delete v.id; delete v._pos; ops.push({ c: 'entries', id: e.id, v: v }); });
    /* participants first, then their entries, then the names themselves */
    var kind = { participants: 0, entries: 1, nominations: 2 }; ops.sort(function (x, y) { return kind[x.c] - kind[y.c]; });
    var why = left.filter(function (x, i, a) { return a.indexOf(x) === i; });
    return { ops: ops, done: done, added: added, misfit: misfit, left: left.length, why: why };
  }
  function approveAll(zone) {
    var pl = planAll(zone), of = (zone ? ' from ' + zone + ' zone' : '') + (compName() ? ' for ' + compName() : '');
    var stay = pl.left ? ' ' + plural(pl.left, 'name stays', 'names stay') + ' awaiting a check (' + pl.why.join('; ') + ').' : '';
    if (!pl.done) { toast(pl.left ? 'None can be approved: ' + pl.why.join('; ') : 'Nothing is awaiting a check'); back(); return; }
    C.confirmBox('Approve ' + plural(pl.done, 'name', 'names') + esc(of) + '?',
      (pl.done === 1 ? 'The name joins its competition' : 'All ' + pl.done + ' names join their competitions') + ' without being checked one by one against the camp registration (registered and paid).' +
      (pl.added ? ' ' + plural(pl.added, 'person who is', 'people who are') + ' not on the participant list yet ' + (pl.added === 1 ? 'is' : 'are') + ' added to it.' : '') +
      (pl.misfit ? ' ' + plural(pl.misfit, 'name does', 'names do') + ' not fit the rules of the competition and ' + (pl.misfit === 1 ? 'is' : 'are') + ' approved anyway.' : '') + esc(stay),
      'Approve all', function () {
        C.say(pl.ops, 'Approved ' + plural(pl.done, 'name', 'names') + ' put forward by ' + (zone ? zone + ' zone' : 'zones') + (compName() ? ' for ' + compName() : '')).then(function (ok) { if (ok) toast(plural(pl.done, 'name', 'names') + ' approved' + (pl.left ? ', ' + pl.left + ' left awaiting a check' : '')); back(); });
      });
    backOnCancel();
  }
  C.view.submissions = function () {
    var db = C.db();
    if (!C.canEdit() && C.me()) return C.head('Zone submissions', 'Representatives put forward by zones', 'Your account does not include Zone submissions. Ask an admin to add it.', '');
    if (!C.canEdit()) return C.head('Zone submissions', 'Representatives put forward by zones', 'Zone coordinators put forward their representatives on the zone page. Only signed-in officers can see and check them.', '<button class="btn btn--primary" data-signin>Sign in to check</button>');
    var every = db.nominations || [];
    var compsUsed = every.map(function (n) { return n.comp; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).map(function (id) { return C.byId('competitions', id); }).filter(Boolean)
      .sort(function (x, y) { return db.competitions.indexOf(x) - db.competitions.indexOf(y); });
    if (ss.comp && !compsUsed.some(function (c) { return c.id === ss.comp; })) ss.comp = '';
    var all = nomsOf(''), count = function (s, z) { return all.filter(function (n) { return n.status === s && (!z || n.zone === z); }).length; };
    var zones = all.map(function (n) { return n.zone; }).filter(function (z, i, a) { return a.indexOf(z) === i; });
    var tabs = [['zones', 'Zones', zones.length]].concat(C.can('zones') ? [['codes', 'Zone codes', null]] : []);
    if (ss.tab !== 'codes' || !C.can('zones')) ss.tab = 'zones';   /* the zones' codes are for accounts with Zone submissions; only an admin gives a new one */
    var top = C.head('Zone submissions', 'Representatives put forward by zones', 'Zone coordinators put forward their representatives on the zone page, with their zone’s code. Select a zone to see its names. Check each name against the camp registration (registered and paid) before accepting it: an accepted name joins the competition.',
      '<label class="switch"><input type="checkbox" id="zn-openall"' + (db.settings.zoneClosed ? '' : ' checked') + '><i></i><span>Zones can put forward names</span></label>') +
      '<div class="tabs">' + tabs.map(function (t) { return '<button class="tab' + (ss.tab === t[0] ? ' is-active' : '') + '" data-ztab="' + t[0] + '">' + t[1] + (t[2] != null ? ' (' + t[2] + ')' : '') + '</button>'; }).join('') + '</div>';
    if (ss.tab === 'codes') {
      var codes = db.zoneCodes || {}, link = zoneLink();
      return top + '<section class="card"><div class="card__body"><div class="stack"><p>Send each zone coordinator the zone page link and their zone’s code (“Copy message” puts both in one message for WhatsApp). A coordinator only sees and changes their own zone’s list. If a code gets out, ' + (C.can('admin') ? 'give that zone a new one' : 'ask an admin to give that zone a new one') + ': the old one stops working at once.</p>' +
        fg('Zone page', '<div class="zn-linkrow"><input class="input" id="zn-link" readonly value="' + esc(link) + '"><button class="btn" id="zn-copylink">Copy link</button></div>') + '</div></div>' +
        '<div class="table-wrap"><table class="cards zn-codes"><thead><tr><th>Zone</th><th>Code</th><th></th></tr></thead><tbody>' +
        db.zones.map(function (z) { return z.name; }).sort().map(function (z) { return '<tr><td data-main><span class="cell-title">' + esc(z) + '</span></td><td data-l="Code"><span class="zn-codecell"><code class="zn-code-val">' + esc(codes[z] || '—') + '</code>' + (codes[z] ? '<button type="button" class="zn-copy" data-copycode="' + esc(z) + '" title="Copy ' + esc(z) + '’s code" aria-label="Copy ' + esc(z) + '’s code">' + COPY + '</button>' : '') + '</span></td><td class="acts"><button class="link" data-copymsg="' + esc(z) + '">Copy message</button>' + (C.can('admin') ? ' <button class="link" data-newcode="' + esc(z) + '">New code</button>' : '') + '</td></tr>'; }).join('') +
        '</tbody></table></div></section>';
    }
    var pend = count('pending');
    zones.sort(function (x, y) { return (count('pending', y) ? 1 : 0) - (count('pending', x) ? 1 : 0) || x.localeCompare(y); });
    var num = function (n, tone) { return n ? '<span class="tag tag--' + tone + '">' + n + '</span>' : '<span class="zn-nil">0</span>'; };
    return top + '<section class="card"><div class="toolbar zn-bar"><div class="zn-sum"><span><b>' + all.length + '</b> ' + (all.length === 1 ? 'name' : 'names') + '</span><span><b>' + pend + '</b> awaiting a check</span><span><b>' + count('accepted') + '</b> accepted</span><span><b>' + count('rejected') + '</b> not accepted</span></div>' +
      '<div class="zn-bar__right"><label class="field">' + sel('zn-fc', compsUsed.map(function (c) { return [c.id, C.compLabel(c)]; }), ss.comp, 'All competitions').replace('class="input"', '') + '</label>' + (pend ? '<button class="btn btn--primary" id="zn-all">Approve all (' + pend + ')</button>' : '') + '</div></div>' +
      (zones.length ? '<div class="table-wrap"><table class="cards zn-zones"><thead><tr><th>Zone</th><th>Names</th><th>Awaiting check</th><th>Accepted</th><th>Not accepted</th><th></th></tr></thead><tbody>' +
        zones.map(function (z) { return '<tr><td data-main><button class="link cell-title" data-zone="' + esc(z) + '">' + esc(z) + '</button></td><td data-l="Names">' + nomsOf(z).length + '</td><td data-l="Awaiting check">' + num(count('pending', z), 'warn') + '</td><td data-l="Accepted">' + num(count('accepted', z), 'good') + '</td><td data-l="Not accepted">' + num(count('rejected', z), 'bad') + '</td><td class="acts"><button class="btn btn--sm" data-zone="' + esc(z) + '">View names</button></td></tr>'; }).join('') + '</tbody></table></div>' :
        '<div class="empty"><b>No names yet</b>' + (ss.comp ? 'No zone has put anyone forward for this competition.' : 'Names zones put forward appear here, zone by zone. Send each coordinator their zone’s code from Zone codes.') + '</div>') + '</section>';
  };

  function finish(n, c, p) {
    var why = C.whyNot(c, p); if (p.zone !== n.zone) why.unshift('they are on the participant list for ' + p.zone + ', not ' + n.zone);
    var go = function () {
      var db = C.db(), ops = [];
      if (c.entrant === 'zone') {
        if (c.bracket) { toast('The draw for ' + C.compLabel(c) + ' has been made, so team lists are fixed'); back(); return; }
        var e = db.entries.filter(function (x) { return x.comp === c.id && x.zone === n.zone; })[0];
        if (e) {
          var sq = (e.squad || []).slice();
          if (sq.indexOf(p.id) < 0) { if (c.squadMax && sq.length >= c.squadMax) { toast(n.zone + '’s team list is already full (' + c.squadMax + ')'); back(); return; } sq.push(p.id); }
          var er = JSON.parse(JSON.stringify(e)); delete er.id; er.squad = sq; ops.push({ c: 'entries', id: e.id, v: er });
        } else ops.push({ c: 'entries', id: C.uid('e'), v: { comp: c.id, zone: n.zone, score: '', squad: [p.id] } });
      } else if (!db.entries.some(function (x) { return x.comp === c.id && x.participant === p.id; })) {
        var have = db.entries.filter(function (x) { var q = x.comp === c.id && C.byId('participants', x.participant); return q && q.zone === p.zone; }).length;
        if (c.perZone && have >= c.perZone) { toast(p.zone + ' already has ' + (c.perZone === 1 ? 'its representative' : c.perZone + ' representatives') + ' in this competition'); back(); return; }
        ops.push({ c: 'entries', id: C.uid('e'), v: { comp: c.id, participant: p.id, score: '' } });
      }
      var rec = JSON.parse(JSON.stringify(n)); delete rec.id; rec.status = 'accepted'; rec.participant = p.id; rec.reason = ''; rec.by = meName(); rec.done = new Date().toISOString();
      ops.push({ c: 'nominations', id: n.id, v: rec });
      C.say(ops, 'Accepted ' + p.name + ' (' + n.zone + ') for ' + C.compLabel(c)).then(function (ok) { if (ok) toast(p.name + ' accepted for ' + C.compLabel(c)); back(); });
    };
    if (why.length) { C.confirmBox(esc(p.name) + ' may not fit', esc(why.join('; ')) + '.', 'Accept anyway', go); backOnCancel(); } else go();
  }
  function accept(n) {
    var db = C.db(), c = C.byId('competitions', n.comp); if (!c) { toast('That competition no longer exists'); return; }
    var p = n.participant && C.byId('participants', n.participant); if (p) return finish(n, c, p);
    var lab = function (x) { return x.no + ' · ' + x.name + ' · ' + x.zone; };
    var pool = db.participants.slice().sort(function (a, b) { return (a.zone === n.zone ? 0 : 1) - (b.zone === n.zone ? 0 : 1) || a.name.localeCompare(b.name); });
    var guess = pool.filter(function (x) { return x.name.toLowerCase() === n.name.toLowerCase(); })[0];
    var m = C.modal('Accept ' + esc(n.name), '<p>' + esc(n.name) + ' (' + esc(n.zone) + ') is not on the participant list. Accept only once you have checked that they have registered and paid for camp.</p>' +
      fg('Registered delegate', '<input class="input" id="zm-find" list="zm-list" autocomplete="off" placeholder="Type a name, zone or camp number" value="' + (guess ? esc(lab(guess)) : '') + '"><datalist id="zm-list">' + pool.map(function (x) { return '<option value="' + esc(lab(x)) + '">'; }).join('') + '</datalist>', true, 'Pick them if they are on the list. If not, add them as a new participant.'),
      '<button class="btn btn--quiet" id="zm-new" style="margin-right:auto">Add as a new participant</button><button class="btn btn--quiet" data-close>Cancel</button><button class="btn btn--primary" id="zm-ok">Accept</button>');
    $('#zm-ok', m.root).addEventListener('click', function () {
      var val = $('#zm-find', m.root).value.trim(), hit = pool.filter(function (x) { return lab(x) === val; })[0];
      if (!hit) { toast('Pick a delegate from the list, or add them as a new participant'); return; }
      m.close(); finish(n, c, hit);
    });
    backOnCancel();
    $('#zm-new', m.root).addEventListener('click', function () {
      m.close(); C.participantModal(null, { name: n.name, gender: n.gender, zone: n.zone, cls: n.cls, reg: n.reg, after: function (pid) { var p2 = C.byId('participants', pid); if (p2) finish(n, c, p2); } }); backOnCancel();
    });
  }
  function reject(n) {
    var c = C.byId('competitions', n.comp);
    var m = C.modal('Do not accept ' + esc(n.name), '<p>' + esc(n.zone) + ' zone will see this reason beside the name' + (c ? ' for ' + esc(C.compLabel(c)) : '') + '.</p>' + fg('Reason', '<textarea class="input" id="zr-why" style="min-height:80px" placeholder="For example: not found in the camp registration, or registration not paid"></textarea>', true),
      '<button class="btn btn--quiet" data-close>Cancel</button><button class="btn btn--primary" id="zr-ok">Do not accept</button>');
    $('#zr-ok', m.root).addEventListener('click', function () {
      var rec = JSON.parse(JSON.stringify(n)); delete rec.id; rec.status = 'rejected'; rec.reason = $('#zr-why', m.root).value.trim().slice(0, 200) || 'Not found in the camp registration'; rec.by = meName(); rec.done = new Date().toISOString();
      m.close(); C.say([{ c: 'nominations', id: n.id, v: rec }], 'Did not accept ' + n.name + ' (' + n.zone + ')' + (c ? ' for ' + C.compLabel(c) : '')).then(back);
    });
    backOnCancel();
  }
  /* an officer takes a name off a zone's list, whatever its status. An accepted name also leaves the competition (its entry, or its place
     on the zone's team list) while the competition has not started; after that the competition page is where results are changed. */
  function removeNom(n) {
    var db = C.db(), c = C.byId('competitions', n.comp), ops = [{ c: 'nominations', id: n.id, v: null }], extra = '', kept = false;
    if (n.status === 'accepted' && c && n.participant) {
      var open = c.status === 'Upcoming' && !c.bracket;
      if (c.entrant === 'zone') {
        var e = db.entries.filter(function (x) { return x.comp === c.id && x.zone === n.zone && (x.squad || []).indexOf(n.participant) > -1; })[0];
        if (e && open) {
          var sq = e.squad.filter(function (id) { return id !== n.participant; });
          if (!sq.length && (e.score === '' || e.score == null)) ops.push({ c: 'entries', id: e.id, v: null });
          else { var er = JSON.parse(JSON.stringify(e)); delete er.id; er.squad = sq; ops.push({ c: 'entries', id: e.id, v: er }); }
          extra = ' They also come off ' + esc(n.zone) + '’s team list.';
        } else if (e) kept = true;
      } else {
        var pe = db.entries.filter(function (x) { return x.comp === c.id && x.participant === n.participant; })[0];
        if (pe && open) { ops.push({ c: 'entries', id: pe.id, v: null }); extra = ' They also leave the competition.'; } else if (pe) kept = true;
      }
    }
    if (kept) extra = ' ' + esc(C.compLabel(c)) + ' has started, so they stay in it; change that on the competition’s page.';
    C.confirmBox('Remove ' + esc(n.name) + '?', esc(n.name) + ' is taken off ' + esc(n.zone) + ' zone’s list' + (c ? ' for ' + esc(C.compLabel(c)) : '') + '.' + extra + ' The zone can put forward someone else.', 'Remove', function () {
      C.say(ops, 'Removed ' + n.name + ' (' + n.zone + ')' + (c ? ' from ' + C.compLabel(c) : '')).then(function (ok) { if (ok) toast(n.name + ' removed'); back(); });
    });
    backOnCancel();
  }
  function bindSubs() {
    var db = C.db();
    $$('[data-ztab]').forEach(function (b) { b.addEventListener('click', function () { ss.tab = b.dataset.ztab; C.render(); }); });
    var oa = $('#zn-openall'); if (oa) oa.addEventListener('change', function () { C.say([{ settings: { zoneClosed: !oa.checked } }], oa.checked ? 'Opened zone submissions' : 'Closed zone submissions').then(function (ok) { if (ok) toast(oa.checked ? 'Zones can put forward names' : 'Zone submissions closed'); }); });
    $$('[data-zone]').forEach(function (b) { b.addEventListener('click', function () { openZone(b.dataset.zone); }); });
    var fc = $('#zn-fc'); if (fc) fc.addEventListener('change', function () { ss.comp = fc.value; C.render(); });
    var aa = $('#zn-all'); if (aa) aa.addEventListener('click', function () { ss.from = ''; approveAll(''); });
    var cl = $('#zn-copylink'); if (cl) cl.addEventListener('click', function () { copyText(zoneLink(), function () { toast('Link copied'); }); });
    $$('[data-copycode]').forEach(function (b) { b.addEventListener('click', function () { var z = b.dataset.copycode; copyText((db.zoneCodes || {})[z] || '', function () { toast(z + '’s code copied'); }); }); });
    $$('[data-copymsg]').forEach(function (b) { b.addEventListener('click', function () { var z = b.dataset.copymsg; copyText(message(z, (db.zoneCodes || {})[z] || ''), function () { toast('Message for ' + z + ' copied'); }); }); });
    $$('[data-newcode]').forEach(function (b) { b.addEventListener('click', function () {
      var z = b.dataset.newcode;
      C.confirmBox('Give ' + esc(z) + ' a new code?', 'The old code stops working at once, also on phones already using it. Send the new one to the zone’s coordinator.', 'New code', function () { C.say([{ zoneCode: z }], 'New zone code for ' + z).then(function (ok) { if (ok) toast(z + ' has a new code'); }); });
    }); });
  }

  window.CAMP_ZONE = {
    bind: function (p) {
      var route = p && p[0];
      if (route !== 'zone' && zs.poll) { clearInterval(zs.poll); zs.poll = null; }
      if (route === 'zone') {
        bindZone();
        /* check for officers' decisions now and then while the page is open */
        if (!zs.poll) zs.poll = setInterval(function () { if (zs.v && !document.hidden && location.hash.indexOf('#/zone') === 0) load(true); }, 20000);
      }
      if (route === 'submissions') bindSubs();
    }
  };
})();
