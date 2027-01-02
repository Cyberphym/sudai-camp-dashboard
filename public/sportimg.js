/* Knockout sports: the fixtures and the bracket as downloadable images (1080 x 1350, camp flyer style).
   The background is assets/img/sports-board.jpg, exported from the Figma "Graphics" page frame
   "Dashboard / Sports board background (fixtures, bracket)": pattern, Youth-wing tab, 36th ITC logo, theme,
   mosque and social footer. Everything else is drawn here on a canvas in Hanken Grotesk.
   camp.js hands over plain data (koData): { name, category, unit, teams, champion, rounds: [{ name, matches }], third },
   match = { a, b, sa, sb, pa, pb, bye, win, when, date, day, time, at, label }. Raise BG_VERSION when the background changes. */
(function () {
  'use strict';
  var C = window.CAMP, BG_VERSION = 1, bg = null;
  var HF = '"Hanken Grotesk", "Helvetica Neue", Arial, sans-serif', NAVY = '#2b2a7e', BLUE = '#0a75b8';
  var X0 = 49, CW = 982, TOP = 392, BOTTOM = 1150;
  function loadBg() { return bg || (bg = new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { bg = null; no(); }; i.src = 'assets/img/sports-board.jpg?v=' + BG_VERSION; })); }
  function fonts() { if (!document.fonts || !document.fonts.load) return Promise.resolve(); return Promise.all(['800 40px "Hanken Grotesk"', '700 20px "Hanken Grotesk"', '600 20px "Hanken Grotesk"'].map(function (f) { return document.fonts.load(f); })).catch(function () {}); }
  function rrect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function fit(x, s, max) { if (x.measureText(s).width <= max) return s; while (s.length > 1 && x.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; }
  function grad(x, y0, y1, a, b) { var g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  function has(v) { return v !== '' && v !== null && v !== undefined; }
  function played(m) { return !!m.win && !m.bye; }

  /* title and pill, shared by both images */
  function header(x, d, what) {
    x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = '800 74px ' + HF; x.shadowColor = 'rgba(8,8,51,.35)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
    x.fillStyle = grad(x, 200, 270, '#ffffff', '#cfeafb'); x.fillText(fit(x, String(d.name).toUpperCase(), 960), 540, 268); x.shadowColor = 'transparent';
    var label = what + (d.category ? '  ·  ' + d.category : '') + (d.teams ? '  ·  ' + d.teams + (d.teams === 1 ? ' zone' : ' zones') : '');
    x.font = '700 23px ' + HF; label = fit(x, label, 820); var pw = x.measureText(label).width + 56;
    x.shadowColor = 'rgba(8,8,51,.3)'; x.shadowBlur = 14; x.shadowOffsetY = 6; rrect(x, 540 - pw / 2, 306, pw, 48, 24); x.fillStyle = grad(x, 306, 354, '#fde3cc', '#f6a565'); x.fill(); x.shadowColor = 'transparent';
    x.fillStyle = NAVY; x.fillText(label, 540, 338);
  }
  function tagline(x, d) {
    if (!d.champion) return;
    x.textAlign = 'center'; x.font = '800 30px ' + HF; x.fillStyle = '#ffffff'; x.shadowColor = 'rgba(8,8,51,.4)'; x.shadowBlur = 12;
    x.fillText(fit(x, 'Champions: ' + d.champion, 900), 540, 1228); x.shadowColor = 'transparent';
  }
  /* one match on the bracket: an optional strip (date and time, label) over the two zones with their scores */
  function card(x, m, a, b, w, h, strip, fs) {
    x.shadowColor = 'rgba(8,8,51,.22)'; x.shadowBlur = 12; x.shadowOffsetY = 5; rrect(x, a, b, w, h, 10);
    x.fillStyle = grad(x, b, b + h, '#f6fbff', '#dcefff'); x.fill(); x.shadowColor = 'transparent';
    x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke();
    var pad = Math.max(8, Math.round(fs * 0.7)), top = b, done = played(m);
    if (strip) {
      x.font = '700 ' + Math.round(fs * 0.68) + 'px ' + HF; x.textAlign = 'left'; x.fillStyle = BLUE;
      var lw = 0; if (m.label) { x.textAlign = 'right'; x.fillStyle = '#c2410c'; x.fillText(m.label, a + w - pad, b + strip - 5); lw = x.measureText(m.label).width + 10; x.textAlign = 'left'; x.fillStyle = BLUE; }
      x.fillText(fit(x, m.when || (m.label ? '' : 'Time to be announced'), w - pad * 2 - lw), a + pad, b + strip - 5); top = b + strip;
    }
    var lh = (h - (top - b)) / 2;
    x.strokeStyle = 'rgba(43,42,126,.14)'; x.lineWidth = 1; x.beginPath(); x.moveTo(a + pad, top + lh); x.lineTo(a + w - pad, top + lh); x.stroke();
    [[m.a, m.sa, m.pa, m.b], [m.b, m.sb, m.pb, m.a]].forEach(function (t, i) {
      var y = top + lh * i + lh / 2 + fs * 0.36, won = done && m.win === t[0], score = has(t[1]) ? String(t[1]) + (has(t[2]) ? ' (' + t[2] + ')' : '') : '', sw = 0;
      if (score) { x.textAlign = 'right'; x.font = '800 ' + fs + 'px ' + HF; x.fillStyle = won ? NAVY : '#6b7896'; x.fillText(score, a + w - pad, y); sw = x.measureText(score).width + 10; }
      x.textAlign = 'left';
      if (!t[0]) { x.font = '600 ' + Math.round(fs * 0.86) + 'px ' + HF; x.fillStyle = '#8a94ad'; x.fillText(fit(x, m.bye && t[3] ? 'Bye' : 'To be decided', w - pad * 2 - sw), a + pad, y); return; }
      x.font = (won || !done ? '800 ' : '600 ') + fs + 'px ' + HF; x.fillStyle = done && !won ? '#6b7896' : NAVY;
      x.fillText(fit(x, t[0], w - pad * 2 - sw), a + pad, y);
    });
  }

  /* a zone's crest: a shield with its initials (the zones have no badges) */
  function initials(n) { var w = String(n).split(/[\s\-]+/).filter(Boolean); return (w.length > 1 ? w[0].charAt(0) + w[1].charAt(0) : String(n).slice(0, 2)).toUpperCase(); }
  function crest(x, cx, cy, s, name, dim, gold) {
    var w = s * 0.43, t = cy - s / 2;
    x.save(); if (dim) x.globalAlpha = 0.5;
    x.beginPath(); x.moveTo(cx - w, t); x.lineTo(cx + w, t); x.lineTo(cx + w, t + s * 0.52); x.quadraticCurveTo(cx + w, t + s * 0.84, cx, t + s); x.quadraticCurveTo(cx - w, t + s * 0.84, cx - w, t + s * 0.52); x.closePath();
    x.shadowColor = 'rgba(8,8,51,.25)'; x.shadowBlur = 8; x.shadowOffsetY = 3; x.fillStyle = name ? grad(x, t, t + s, '#3d3ba8', '#0a75b8') : '#c3cbdb'; x.fill(); x.shadowColor = 'transparent';
    x.lineJoin = 'round'; x.lineWidth = Math.max(2, s * 0.06); x.strokeStyle = gold ? '#f5b942' : '#ffffff'; x.stroke();
    x.textAlign = 'center'; x.font = '800 ' + Math.round(s * 0.36) + 'px ' + HF; x.fillStyle = '#ffffff'; x.fillText(name ? initials(name) : '?', cx, cy + s * 0.08);
    x.restore();
  }
  /* one match, football style: a dark strip (round or day; no times, Lawal 26 Dec 2026), a crest and name on each side, the score or VS in the middle */
  function match(x, m, a, b, w, h, strip, unit) {
    var SH = 34, done = played(m), top = b + SH, s = 64, cy = top + 14 + s / 2, nf = w >= 600 ? 26 : w >= 440 ? 21 : 17, ny = cy + s / 2 + nf + 8, mx = a + w / 2;
    x.shadowColor = 'rgba(8,8,51,.28)'; x.shadowBlur = 16; x.shadowOffsetY = 6; rrect(x, a, b, w, h, 14); x.fillStyle = grad(x, b, b + h, '#ffffff', '#e4f1fd'); x.fill(); x.shadowColor = 'transparent';
    x.save(); rrect(x, a, b, w, h, 14); x.clip(); x.fillStyle = grad(x, b, b + SH, '#2b2a7e', '#1b1a5c'); x.fillRect(a, b, w, SH);
    x.fillStyle = '#e6284b'; x.fillRect(a, b + SH - 3, w, 3); x.restore();
    x.textAlign = 'center'; x.font = '700 ' + (w >= 440 ? 15 : 13) + 'px ' + HF; x.fillStyle = m.label ? '#fde3cc' : '#ffffff'; x.fillText(fit(x, strip.toUpperCase(), w - 28), mx, b + 22);
    [[m.a, a + w * 0.21, m.b], [m.b, a + w * 0.79, m.a]].forEach(function (t) {
      var won = done && m.win === t[0];
      crest(x, t[1], cy, s, t[0], done && !won, won);
      x.textAlign = 'center'; x.font = (t[0] && (won || !done) ? '800 ' : '600 ') + nf + 'px ' + HF; x.fillStyle = !t[0] ? '#8a94ad' : done && !won ? '#6b7896' : NAVY;
      x.fillText(fit(x, t[0] || (m.bye && t[2] ? 'Bye' : 'To be decided'), w * 0.4), t[1], ny);
    });
    if (done) {
      var bw = Math.min(170, w * 0.3), fs = Math.round(Math.min(s * 0.66, bw * 0.34));
      rrect(x, mx - bw / 2, cy - s / 2 + 2, bw, s - 4, 10); x.fillStyle = grad(x, cy - s / 2, cy + s / 2, '#2b2a7e', '#141422'); x.fill();
      x.font = '800 ' + fs + 'px ' + HF; x.fillStyle = '#ffffff'; x.fillText(m.sa + '  –  ' + m.sb, mx, cy + fs * 0.35);
      x.font = '700 ' + (w >= 440 ? 13 : 11) + 'px ' + HF; x.fillStyle = has(m.pa) ? '#c2410c' : BLUE; x.fillText(has(m.pa) ? 'PENALTIES ' + m.pa + ' – ' + m.pb : unit ? 'RESULT' : 'FULL TIME', mx, ny - 3);
    } else {
      var r = s * 0.4; x.beginPath(); x.arc(mx, cy, r, 0, Math.PI * 2); x.fillStyle = '#e6284b'; x.fill();
      x.font = '800 ' + Math.round(r * 0.8) + 'px ' + HF; x.fillStyle = '#ffffff'; x.fillText('VS', mx, cy + r * 0.29);
      x.strokeStyle = 'rgba(43,42,126,.18)'; x.lineWidth = 2; x.beginPath(); x.moveTo(mx - r - 10, cy); x.lineTo(mx - w * 0.1, cy); x.moveTo(mx + r + 10, cy); x.lineTo(mx + w * 0.1, cy); x.stroke();
    }
  }

  /* the matches of round `only` (with the third-place match beside the final), or of every round when `only` is not given */
  function roundsOf(d, only, done) {
    var rounds = d.rounds.map(function (r) { return { name: r.name, list: r.matches.filter(function (m) { return !m.bye; }).map(function (m) { m.round = r.name; return m; }) }; });
    if (d.third) { d.third.round = 'Third place'; rounds[rounds.length - 1].list.push(d.third); }
    if (done) rounds.forEach(function (r) { r.list = r.list.filter(played); });
    return rounds.filter(function (r, i) { return r.list.length && (only === undefined || only === i); });
  }
  /* the matches on the timetable for one day (2026-12-27), in time order, whatever their round; only those played when `done` */
  function dayOf(d, date, done) {
    var list = []; roundsOf(d, undefined, done).forEach(function (r) { r.list.forEach(function (m) { if (m.date === date) list.push(m); }); });
    list.sort(function (p, q) { return p.at < q.at ? -1 : p.at > q.at ? 1 : 0; });
    return list.length ? [{ name: '', list: list }] : [];
  }
  /* fixtures: the matches in a grid of cards. One round or one day: one or two columns of large cards, no heading (the pill says which).
     Every round: a heading for each, and more columns (then scaled down) when there are many. `by` is 'round', 'day' or 'all'. */
  function fixtures(x, rounds, by, unit) {
    var single = by !== 'all';
    var HEAD = single ? 0 : 44, CH = 160, GAP = single ? 18 : 12, avail = BOTTOM - TOP, cols = 2, H = 0;
    var height = function (c) { return rounds.reduce(function (n, r) { return n + HEAD + Math.ceil(r.list.length / c) * (CH + GAP); }, 0); };
    if (single) cols = rounds[0].list.length <= 4 ? 1 : 2; else for (cols = 2; cols < 3 && height(cols) > avail; cols++) {}
    H = height(cols); var w = single && cols === 1 ? 660 : (CW - (cols - 1) * GAP) / cols, k = Math.min(single ? 1.4 : 1, avail / H, 1000 / (cols * w + (cols - 1) * GAP)), y = 0;
    var strip = function (m) { var p = by === 'day' ? [m.label || String(m.round || '').replace(/finals$/, 'final')] : [m.label, m.day || (played(m) ? '' : 'Day to be announced')]; return p.filter(Boolean).join('  ·  '); };
    x.save(); x.translate(540, TOP + Math.max(0, (avail - H * k) / 2)); x.scale(k, k); x.translate(-540, 0);
    rounds.forEach(function (r) {
      if (single) return grid(r);
      x.textAlign = 'center'; x.font = '800 22px ' + HF; x.fillStyle = '#ffffff'; x.shadowColor = 'rgba(8,8,51,.4)'; x.shadowBlur = 8;
      x.fillText(r.name.toUpperCase(), 540, y + 30); x.shadowColor = 'transparent';
      var tw = x.measureText(r.name.toUpperCase()).width; x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(X0, y + 22); x.lineTo(540 - tw / 2 - 18, y + 22); x.moveTo(540 + tw / 2 + 18, y + 22); x.lineTo(X0 + CW, y + 22); x.stroke();
      y += HEAD; grid(r);
    });
    x.restore();
    function grid(r) {
      for (var i = 0; i < r.list.length; i += cols) {
        var row = r.list.slice(i, i + cols), rw = row.length * w + (row.length - 1) * GAP, a = 540 - rw / 2;
        row.forEach(function (m, j) { match(x, m, a + j * (w + GAP), y, w, CH, strip(m), unit); });
        y += CH + GAP;
      }
    }
  }

  /* bracket: one column a round, each match midway between the two that feed it */
  function bracket(x, d) {
    var R = d.rounds.length, n0 = d.rounds[0].matches.length, TITLE = 40, top = TOP + TITLE, avail = BOTTOM - top;
    var gap = R > 4 ? 22 : 30, cw = Math.min(420, (CW - (R - 1) * gap) / R), total = R * cw + (R - 1) * gap, left = 540 - total / 2;
    var slot = Math.min(150, avail / n0), strip = slot >= 70, ch = strip ? Math.min(n0 <= 4 ? 96 : 76, slot - 26) : slot - 8, fs = Math.max(11, Math.min(24, Math.round(ch * 0.27)));
    var used = slot * n0, y0 = top + (avail - used) / 2;
    if (d.third && R >= 2) { var need = ch / 2 + 52 + ch - (used / 2); if (need > 0) y0 -= Math.min(need / 2, (avail - used) / 2); }
    var mid = function (r, i) { return y0 + slot * Math.pow(2, r) * (i + 0.5); }, titleY = Math.max(TOP + 22, mid(0, 0) - ch / 2 - (strip ? 22 : 0) - 26);
    d.rounds.forEach(function (round, r) {
      var a = left + r * (cw + gap);
      x.textAlign = 'center'; x.font = '800 ' + (R > 4 ? 15 : 18) + 'px ' + HF; x.fillStyle = '#ffffff'; x.shadowColor = 'rgba(8,8,51,.4)'; x.shadowBlur = 8;
      x.fillText(fit(x, round.name.toUpperCase(), cw), a + cw / 2, titleY); x.shadowColor = 'transparent';
      round.matches.forEach(function (m, i) {
        var cy = mid(r, i);
        if (r < R - 1) { var ny = mid(r + 1, Math.floor(i / 2)), mx = a + cw + gap / 2; x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 2; x.beginPath(); x.moveTo(a + cw, cy); x.lineTo(mx, cy); x.lineTo(mx, ny); x.lineTo(a + cw + gap, ny); x.stroke(); }
        if (strip && m.when) { x.textAlign = 'left'; x.font = '700 ' + Math.max(11, Math.round(fs * 0.66)) + 'px ' + HF; x.fillStyle = '#cfeafb'; x.fillText(fit(x, m.when, cw), a + 4, cy - ch / 2 - 6); }
        card(x, m, a, cy - ch / 2, cw, ch, 0, fs);
      });
    });
    if (d.third && R >= 2) {
      var ta = left + (R - 1) * (cw + gap), ty = mid(R - 1, 0) + ch / 2 + 52;
      x.textAlign = 'left'; x.font = '800 ' + Math.max(12, Math.round(fs * 0.72)) + 'px ' + HF; x.fillStyle = '#fde3cc';
      x.fillText(fit(x, 'THIRD PLACE' + (d.third.when ? '  ·  ' + d.third.when : ''), cw), ta + 4, ty - 8);
      card(x, d.third, ta, ty, cw, ch, 0, fs);
    }
  }

  /* the heats of a race: a card a heat (dark strip with its name, then its zones; the winner gets a gold edge and "Winner") */
  function heats(x, list, y) {
    var cols = list.length <= 2 ? list.length : list.length <= 6 ? 2 : 3, GAP = 16, SH = 40, RH = 48, most = list.reduce(function (m, h) { return Math.max(m, h.zones.length); }, 1);
    var w = cols === 1 ? 560 : (CW - (cols - 1) * GAP) / cols, CH = SH + most * RH + 12, rows = Math.ceil(list.length / cols), H = rows * (CH + GAP) - GAP, avail = BOTTOM - y, k = Math.min(1.15, avail / H), fs = cols === 3 ? 20 : 24;
    x.save(); x.translate(540, y + Math.max(0, (avail - H * k) / 2)); x.scale(k, k); x.translate(-540, 0);
    for (var i = 0; i < list.length; i += cols) {
      var row = list.slice(i, i + cols), rw = row.length * w + (row.length - 1) * GAP, a = 540 - rw / 2, top = (i / cols) * (CH + GAP);
      row.forEach(function (h, j) {
        var ca = a + j * (w + GAP);
        x.shadowColor = 'rgba(8,8,51,.28)'; x.shadowBlur = 16; x.shadowOffsetY = 6; rrect(x, ca, top, w, CH, 14); x.fillStyle = grad(x, top, top + CH, '#ffffff', '#e4f1fd'); x.fill(); x.shadowColor = 'transparent';
        x.save(); rrect(x, ca, top, w, CH, 14); x.clip(); x.fillStyle = grad(x, top, top + SH, '#2b2a7e', '#1b1a5c'); x.fillRect(ca, top, w, SH); x.fillStyle = '#e6284b'; x.fillRect(ca, top + SH - 3, w, 3); x.restore();
        x.textAlign = 'center'; x.font = '800 18px ' + HF; x.fillStyle = '#ffffff'; x.fillText(h.name.toUpperCase(), ca + w / 2, top + 26);
        h.zones.forEach(function (z, q) {
          var cy = top + SH + 6 + q * RH + RH / 2, won = h.win === z, tag = 0;
          if (q) { x.strokeStyle = 'rgba(43,42,126,.12)'; x.lineWidth = 1; x.beginPath(); x.moveTo(ca + 16, cy - RH / 2); x.lineTo(ca + w - 16, cy - RH / 2); x.stroke(); }
          crest(x, ca + 36, cy, 36, z, h.win && !won, won);
          if (won) { x.textAlign = 'right'; x.font = '800 14px ' + HF; x.fillStyle = '#c2410c'; x.fillText('WINNER', ca + w - 18, cy + 5); tag = x.measureText('WINNER').width + 14; }
          x.textAlign = 'left'; x.font = (h.win && !won ? '600 ' : '800 ') + fs + 'px ' + HF; x.fillStyle = h.win && !won ? '#6b7896' : NAVY; x.fillText(fit(x, z, w - 84 - tag), ca + 64, cy + fs * 0.35);
        });
      });
    }
    x.restore();
  }

  /* a sport that is not a knockout: its day, then every zone taking part as a chip with its crest */
  function schedule(x, d) {
    var y = TOP + 4, bw = 700, n = d.zones.length;
    x.shadowColor = 'rgba(8,8,51,.3)'; x.shadowBlur = 16; x.shadowOffsetY = 6; rrect(x, 540 - bw / 2, y, bw, 92, 14); x.fillStyle = grad(x, y, y + 92, '#2b2a7e', '#141422'); x.fill(); x.shadowColor = 'transparent';
    x.save(); rrect(x, 540 - bw / 2, y, bw, 92, 14); x.clip(); x.fillStyle = '#e6284b'; x.fillRect(540 - bw / 2, y + 87, bw, 5); x.restore();
    x.textAlign = 'center'; x.font = '800 42px ' + HF; x.fillStyle = '#ffffff'; x.fillText(fit(x, (d.day || 'Day to be announced').toUpperCase(), bw - 40), 540, y + 60);
    y += 92;
    if (d.note) { x.font = '700 24px ' + HF; x.fillStyle = '#fde3cc'; x.shadowColor = 'rgba(8,8,51,.4)'; x.shadowBlur = 8; x.fillText(fit(x, d.note, 900), 540, y + 40); x.shadowColor = 'transparent'; y += 44; }
    y += 26; var head = d.heats ? 'HEATS  ·  THE WINNER OF EACH HEAT GOES TO THE FINAL' : n ? 'ZONES TAKING PART' : 'ZONES TO BE ANNOUNCED';
    x.font = '800 22px ' + HF; x.fillStyle = '#ffffff'; x.shadowColor = 'rgba(8,8,51,.4)'; x.shadowBlur = 8; x.fillText(head, 540, y + 30); x.shadowColor = 'transparent';
    var tw = x.measureText(head).width; x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(X0, y + 22); x.lineTo(540 - tw / 2 - 18, y + 22); x.moveTo(540 + tw / 2 + 18, y + 22); x.lineTo(X0 + CW, y + 22); x.stroke();
    y += 56; if (d.heats) return heats(x, d.heats, y); if (!n) return;
    var cols = n <= 8 ? 2 : n <= 21 ? 3 : 4, GAP = 14, CH = 68, w = (CW - (cols - 1) * GAP) / cols, rows = Math.ceil(n / cols), H = rows * (CH + GAP) - GAP, avail = BOTTOM - y, k = Math.min(1, avail / H), fs = cols === 2 ? 26 : cols === 3 ? 22 : 18;
    x.save(); x.translate(540, y + Math.max(0, (avail - H * k) / 2)); x.scale(k, k); x.translate(-540, 0);
    for (var i = 0; i < n; i += cols) {
      var row = d.zones.slice(i, i + cols), rw = row.length * w + (row.length - 1) * GAP, a = 540 - rw / 2, top = (i / cols) * (CH + GAP);
      row.forEach(function (z, j) {
        var ca = a + j * (w + GAP);
        x.shadowColor = 'rgba(8,8,51,.25)'; x.shadowBlur = 12; x.shadowOffsetY = 5; rrect(x, ca, top, w, CH, 12); x.fillStyle = grad(x, top, top + CH, '#ffffff', '#e4f1fd'); x.fill(); x.shadowColor = 'transparent';
        crest(x, ca + 40, top + CH / 2, 46, z);
        x.textAlign = 'left'; x.font = '800 ' + fs + 'px ' + HF; x.fillStyle = NAVY; x.fillText(fit(x, z, w - 84), ca + 72, top + CH / 2 + fs * 0.35);
      });
    }
    x.restore();
  }

  /* kind: 'schedule' (a sport that is not a knockout; d from schedData), 'fixtures' (only = the round's number), 'results' (every match played), 'bracket',
     'today' (only = a date: that day's results) or 'tomorrow' (only = a date: that day's fixtures) */
  function image(kind, d, only) {
    if (!d || (kind !== 'schedule' && (!d.rounds || !d.rounds.length))) return;
    var day = kind === 'today' || kind === 'tomorrow', rounds, what, name, by = 'all';
    var anyPlayed = (d.rounds || []).some(function (r) { return r.matches.some(played); }) || (d.third && played(d.third));
    if (kind === 'schedule') { what = 'Schedule'; name = 'schedule'; }
    else if (kind === 'bracket') { what = 'Knockout bracket'; name = 'bracket'; }
    else if (day) {
      rounds = dayOf(d, only, kind === 'today'); by = 'day';
      if (!rounds.length) { C.toast(kind === 'today' ? 'No match on the timetable for today has a result yet' : 'No match is on the timetable for tomorrow'); return; }
      what = (kind === 'today' ? 'Results' : 'Fixtures') + '  ·  ' + rounds[0].list[0].day; name = (kind === 'today' ? 'results ' : 'fixtures ') + rounds[0].list[0].day;
    } else if (kind === 'results') {
      if (!anyPlayed) { C.toast('No match has a result yet'); return; }
      rounds = roundsOf(d, undefined, true); what = 'Results'; name = 'results';
    } else {
      rounds = roundsOf(d, only);
      if (!rounds.length) { C.toast('This round has no matches'); return; }
      if (only === undefined) { what = anyPlayed ? 'Fixtures and results' : 'Fixtures'; name = 'fixtures'; }
      else { var one = rounds[0]; by = 'round'; name = one.name + ' fixtures';
        what = one.list.length === 1 ? one.name : only === d.rounds.length - 1 ? 'Final and third place' : one.name + (one.list.every(played) ? ' results' : one.list.some(played) ? ' fixtures and results' : ' fixtures'); }
    }
    C.toast('Preparing the image…');
    Promise.all([loadBg(), fonts()]).then(function (got) {
      var cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
      var x = cv.getContext('2d'); x.drawImage(got[0], 0, 0, 1080, 1350);
      header(x, d, what);
      if (kind === 'schedule') schedule(x, d); else if (kind === 'bracket') bracket(x, d); else fixtures(x, rounds, by, d.unit);
      if (kind === 'bracket' || kind === 'results' || (kind === 'fixtures' && (only === undefined || only === d.rounds.length - 1))) tagline(x, d);
      var url; try { url = cv.toDataURL('image/jpeg', 0.92); } catch (e) { C.toast('This browser could not make the image'); return; }
      var title = name.charAt(0).toUpperCase() + name.slice(1) + ' image';
      var file = (d.name + (d.category ? ' ' + d.category : '') + ' ' + name).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.jpg';
      C.modal(title, '<img class="gm-shot" src="' + url + '" alt="' + C.esc(d.name + ' ' + name) + '"><p class="gm-note">If the download does not start, press and hold the picture to save it.</p>', '<button class="btn btn--quiet" data-close>Close</button><a class="btn btn--primary" download="' + file + '" href="' + url + '">Download</a>');
    }, function () { C.toast('Could not load the image background. Check your connection.'); });
  }
  /* The medal table as one image (the Leaderboard page's Print button; Lawal, 2 Jan 2027: one page, laid out like the Gift/Medal
     ranking sheets of the 34th and 35th ITC): the table style of the handbook's meal ticket page (white card, blue header row, pale
     ruled rows) on the camp board, with the points of each medal beside its count and, for zones, last year's points and rank
     (d.last = { zone: [points, rank] }; a zone not in it reads "Not on the board"). d = { group, label, done, total, pts: { g, s, b }, last,
     rows: [{ pos, name, sub, g, s, b, n, p }] }; the rows shrink to fit, and only a table of more than 50 rows makes a second image. */
  var MCHIP = ['#f6d77a', '#d9dde3', '#e8b98f'], MBOTTOM = 1238;
  function medalPage(x, d, rows) {
    var P = d.pts || { g: 5, s: 3, b: 1 }, L = d.last, cw0 = L ? 66 : 74, MCOL = [['RANK', L ? 64 : 80], ['', 0], ['GOLD', cw0], ['POINT', cw0, '(' + P.g + ')'], ['SILVER', cw0], ['POINT', cw0, '(' + P.s + ')'], ['BRONZE', cw0], ['POINT', cw0, '(' + P.b + ')'], ['TOTAL', L ? 80 : 92]];
    if (L) MCOL.push(['LAST YEAR', 78, 'POINTS'], ['LAST YEAR', 86, 'RANK']);
    var PAD = 12, HH = 58, a = X0 + PAD, w = CW - PAD * 2, avail = MBOTTOM - TOP - PAD * 2 - HH, rh = Math.max(14, Math.min(56, Math.floor(avail / rows.length))), th = HH + rh * rows.length, top = TOP + PAD;
    var cols = MCOL.map(function (c) { return c[1]; }); cols[1] = w - cols.reduce(function (n, v) { return n + v; }, 0);
    var at = function (i) { return a + cols.slice(0, i).reduce(function (n, v) { return n + v; }, 0); }, fs = Math.max(10, Math.min(24, Math.round(rh * 0.6)));
    x.shadowColor = 'rgba(8,8,51,.3)'; x.shadowBlur = 18; x.shadowOffsetY = 8; rrect(x, X0, TOP, CW, th + PAD * 2, 16); x.fillStyle = '#ffffff'; x.fill(); x.shadowColor = 'transparent';
    x.save(); rrect(x, a, top, w, th, 12); x.clip();
    var g = x.createLinearGradient(a, 0, a + w, 0); g.addColorStop(0, '#3e4095'); g.addColorStop(1, '#0082c6'); x.fillStyle = g; x.fillRect(a, top, w, HH);
    x.textBaseline = 'middle';
    MCOL.forEach(function (c, i) {
      var cx = at(i) + cols[i] / 2, my = top + HH / 2 + 1, chip = i === 2 ? 0 : i === 4 ? 1 : i === 6 ? 2 : -1;
      x.font = '800 15px ' + HF;
      if (chip > -1) { if (L) x.font = '800 13px ' + HF; rrect(x, at(i) + 4, my - 15, cols[i] - 8, 30, 6); x.fillStyle = MCHIP[chip]; x.fill(); x.fillStyle = '#1d1c4f'; x.textAlign = 'center'; x.fillText(c[0], cx, my); return; }
      x.fillStyle = '#ffffff';
      if (i === 1) { x.textAlign = 'left'; x.font = '800 17px ' + HF; x.fillText(String(d.label).toUpperCase(), at(i) + 16, my); return; }
      x.textAlign = 'center';
      if (c[2] != null) { if (i > 8) x.font = '800 13px ' + HF; x.fillText(c[0], cx, my - 10); x.fillText(c[2], cx, my + 10); } else { x.font = '800 17px ' + HF; x.fillText(c[0], cx, my); }
    });
    rows.forEach(function (r, k) {
      var y = top + HH + k * rh, mid = y + rh / 2 + 1, pt = [r.g * P.g, r.s * P.s, r.b * P.b];
      x.fillStyle = k % 2 ? '#f4faff' : '#ffffff'; x.fillRect(a, y, w, rh);
      x.textAlign = 'center'; x.font = '800 ' + fs + 'px ' + HF; x.fillStyle = r.p && r.pos <= 3 ? '#e2231a' : '#1d1c4f'; x.fillText(String(r.pos), at(0) + cols[0] / 2, mid);
      x.textAlign = 'left'; x.fillStyle = '#1d1c4f'; var nm = fit(x, r.name, cols[1] - 28); x.fillText(nm, at(1) + 16, mid);
      if (r.sub) { var used = x.measureText(nm).width + 12; x.font = '600 ' + Math.round(fs * 0.78) + 'px ' + HF; x.fillStyle = '#5b6b86'; if (cols[1] - 28 - used > 50) x.fillText(fit(x, r.sub, cols[1] - 28 - used), at(1) + 16 + used, mid); }
      [r.g, r.s, r.b].forEach(function (v, i) {
        var ci = 2 + i * 2, cw = Math.min(52, cols[ci] - 22), chh = Math.max(12, Math.min(32, rh - 6)), cx = at(ci) + cols[ci] / 2;
        rrect(x, cx - cw / 2, y + (rh - chh) / 2, cw, chh, chh / 2); x.fillStyle = MCHIP[i]; x.globalAlpha = v ? 1 : 0.35; x.fill(); x.globalAlpha = 1;
        x.textAlign = 'center'; x.font = '800 ' + fs + 'px ' + HF; x.fillStyle = '#1d1c4f'; x.fillText(String(v), cx, mid);
        x.font = '700 ' + fs + 'px ' + HF; x.fillStyle = pt[i] ? '#1d1c4f' : '#8a97ad'; x.fillText(String(pt[i]), at(ci + 1) + cols[ci + 1] / 2, mid);
      });
      x.font = '800 ' + Math.round(fs * 1.08) + 'px ' + HF; x.fillStyle = r.p ? '#0a75b8' : '#8a97ad'; x.fillText(String(r.p), at(8) + cols[8] / 2, mid);
      if (L) {
        var ly = L[r.name]; x.fillStyle = '#8f1d1d';
        x.font = '700 ' + fs + 'px ' + HF; x.fillText(ly ? String(ly[0]) : '-', at(9) + cols[9] / 2, mid);
        if (ly) x.fillText(C.ord(ly[1]), at(10) + cols[10] / 2, mid);
        else if (rh >= 26) { var nf = Math.min(13, Math.round(rh * 0.36)); x.font = '700 ' + nf + 'px ' + HF; x.fillText('Not on', at(10) + cols[10] / 2, mid - nf * 0.55); x.fillText('the board', at(10) + cols[10] / 2, mid + nf * 0.55); }
        else { x.font = '700 9px ' + HF; x.fillText('Not on the board', at(10) + cols[10] / 2, mid); }
      }
    });
    x.strokeStyle = '#b9d9f2'; x.lineWidth = 1; x.beginPath();
    for (var k = 1; k <= rows.length; k++) { x.moveTo(a, top + HH + k * rh - 0.5); x.lineTo(a + w, top + HH + k * rh - 0.5); }
    for (var i = 1; i < cols.length; i++) { x.moveTo(at(i) + 0.5, top + HH); x.lineTo(at(i) + 0.5, top + th); }
    x.stroke(); x.restore();
    rrect(x, a + 0.5, top + 0.5, w - 1, th - 1, 12); x.strokeStyle = '#b9d9f2'; x.stroke(); x.textBaseline = 'alphabetic';
    return TOP + th + PAD * 2;
  }
  function printImages(urls) {
    var root = document.getElementById('print-root'); if (!root) { root = document.createElement('div'); root.id = 'print-root'; document.body.appendChild(root); }
    root.innerHTML = urls.map(function (u) { return '<img src="' + u + '" alt="">'; }).join('');
    var done = function () { document.body.classList.remove('is-imgprint'); root.innerHTML = ''; window.removeEventListener('afterprint', done); };
    document.body.classList.add('is-imgprint'); window.addEventListener('afterprint', done);
    setTimeout(function () { window.print(); }, 60);
  }
  function medals(d) {
    if (!d || !d.rows || !d.rows.length) { C.toast('No medals yet'); return; }
    C.toast('Preparing the image…');
    Promise.all([loadBg(), fonts()]).then(function (got) {
      var pages = Math.ceil(d.rows.length / 50), per = Math.ceil(d.rows.length / pages), urls = [], base = ('medal table ' + d.group).toLowerCase().replace(/[^a-z0-9]+/g, '-');
      for (var i = 0; i < pages; i++) {
        var cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
        var x = cv.getContext('2d'); x.drawImage(got[0], 0, 0, 1080, 1350);
        header(x, { name: 'Medal table' }, (d.group === 'Zones' ? 'Zonal Rankings' : d.group === 'Houses' ? 'House Rankings' : 'Individual Rankings') + (pages > 1 ? '  ·  Page ' + (i + 1) + ' of ' + pages : ''));
        medalPage(x, d, d.rows.slice(i * per, (i + 1) * per));
        try { urls.push(cv.toDataURL('image/jpeg', 0.92)); } catch (e) { C.toast('This browser could not make the image'); return; }
      }
      var body = urls.map(function (u, i) { return '<img class="gm-shot" src="' + u + '" alt="Medal table' + (pages > 1 ? ', page ' + (i + 1) : '') + '">' + (pages > 1 ? '<p class="gm-note" style="text-align:center;margin:8px 0 18px"><a class="link" download="' + base + '-' + (i + 1) + '.jpg" href="' + u + '">Download page ' + (i + 1) + '</a></p>' : ''); }).join('');
      var m = C.modal('Medal table image', body + '<p class="gm-note">If the download does not start, press and hold the picture to save it.</p>', '<button class="btn btn--quiet" data-close>Close</button><button class="btn" id="mt-print">Print</button>' + (pages > 1 ? '' : '<a class="btn btn--primary" download="' + base + '.jpg" href="' + urls[0] + '">Download</a>'));
      m.root.querySelector('#mt-print').addEventListener('click', function () { printImages(urls); });
    }, function () { C.toast('Could not load the image background. Check your connection.'); });
  }
  window.CAMP_SPORT = { image: image, medals: medals };
})();
