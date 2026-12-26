/* Knockout sports: the fixtures and the bracket as downloadable images (1080 x 1350, camp flyer style).
   The background is assets/img/sports-board.jpg, exported from the Figma "Graphics" page frame
   "Dashboard / Sports board background (fixtures, bracket)": pattern, Youth-wing tab, 36th ITC logo, theme,
   mosque and social footer. Everything else is drawn here on a canvas in Hanken Grotesk.
   camp.js hands over plain data (koData): { name, category, teams, champion, rounds: [{ name, matches }], third },
   match = { a, b, sa, sb, pa, pb, bye, win, when, label }. Raise BG_VERSION when the background changes. */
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
    var label = what + (d.category ? '  ·  ' + d.category : '') + '  ·  ' + d.teams + (d.teams === 1 ? ' zone' : ' zones');
    x.font = '700 23px ' + HF; label = fit(x, label, 820); var pw = x.measureText(label).width + 56;
    x.shadowColor = 'rgba(8,8,51,.3)'; x.shadowBlur = 14; x.shadowOffsetY = 6; rrect(x, 540 - pw / 2, 306, pw, 48, 24); x.fillStyle = grad(x, 306, 354, '#fde3cc', '#f6a565'); x.fill(); x.shadowColor = 'transparent';
    x.fillStyle = NAVY; x.fillText(label, 540, 338);
  }
  function tagline(x, d) {
    if (!d.champion) return;
    x.textAlign = 'center'; x.font = '800 30px ' + HF; x.fillStyle = '#ffffff'; x.shadowColor = 'rgba(8,8,51,.4)'; x.shadowBlur = 12;
    x.fillText(fit(x, 'Champions: ' + d.champion, 900), 540, 1228); x.shadowColor = 'transparent';
  }
  /* one match: an optional strip (date and time, label) over the two zones with their scores */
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

  /* the matches of round `only` (with the third-place match beside the final), or of every round when `only` is not given */
  function roundsOf(d, only, done) {
    var rounds = d.rounds.map(function (r) { return { name: r.name, list: r.matches.filter(function (m) { return !m.bye; }) }; });
    if (d.third) rounds[rounds.length - 1].list.push(d.third);
    if (done) rounds.forEach(function (r) { r.list = r.list.filter(played); });
    return rounds.filter(function (r, i) { return r.list.length && (only === undefined || only === i); });
  }
  /* fixtures: the matches in a grid of cards. One round: one or two columns of large cards, no heading (the pill names the round).
     Every round: a heading for each, and more columns (then scaled down) when there are many. */
  function fixtures(x, d, only, done) {
    var rounds = roundsOf(d, only, done), single = only !== undefined;
    var HEAD = single ? 0 : 44, CH = single ? 128 : 104, GAP = single ? 16 : 12, avail = BOTTOM - TOP, cols = 2, H = 0;
    var height = function (c) { return rounds.reduce(function (n, r) { return n + HEAD + Math.ceil(r.list.length / c) * (CH + GAP); }, 0); };
    if (single) cols = rounds[0].list.length <= 4 ? 1 : 2; else for (cols = 2; cols < 4 && height(cols) > avail; cols++) {}
    H = height(cols); var w = single && cols === 1 ? 640 : (CW - (cols - 1) * GAP) / cols, k = Math.min(single ? 1.5 : 1, avail / H, 1000 / (cols * w + (cols - 1) * GAP)), y = 0;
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
        row.forEach(function (m, j) { card(x, m, a + j * (w + GAP), y, w, CH, single ? 38 : 30, single ? 28 : cols === 2 ? 23 : cols === 3 ? 21 : 19); });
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

  function image(kind, d, only) {
    if (!d || !d.rounds || !d.rounds.length) return;
    C.toast('Preparing the image…');
    Promise.all([loadBg(), fonts()]).then(function (got) {
      var cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
      var x = cv.getContext('2d'); x.drawImage(got[0], 0, 0, 1080, 1350);
      var anyPlayed = d.rounds.some(function (r) { return r.matches.some(played); }), one = only === undefined ? null : roundsOf(d, only)[0];
      if (only !== undefined && !one) { C.toast('This round has no matches'); return; }
      if (kind === 'results' && !anyPlayed) { C.toast('No match has a result yet'); return; }
      var what = kind === 'bracket' ? 'Knockout bracket' : kind === 'results' ? 'Results' : !one ? (anyPlayed ? 'Fixtures and results' : 'Fixtures') : (one.list.length === 1 ? one.name : only === d.rounds.length - 1 ? 'Final and third place' : one.name + (one.list.every(played) ? ' results' : one.list.some(played) ? ' fixtures and results' : ' fixtures'));
      header(x, d, what);
      if (kind === 'bracket') bracket(x, d); else fixtures(x, d, only, kind === 'results');
      if (kind === 'bracket' || !one || only === d.rounds.length - 1) tagline(x, d);
      var url; try { url = cv.toDataURL('image/jpeg', 0.92); } catch (e) { C.toast('This browser could not make the image'); return; }
      var title = kind === 'bracket' ? 'Bracket image' : kind === 'results' ? 'Results image' : one ? one.name + ' image' : 'Fixtures image';
      var file = (d.name + (d.category ? ' ' + d.category : '') + ' ' + (kind === 'bracket' ? 'bracket' : kind === 'results' ? 'results' : (one ? one.name + ' ' : '') + 'fixtures')).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.jpg';
      C.modal(title, '<img class="gm-shot" src="' + url + '" alt="' + C.esc(d.name) + ' ' + (kind === 'bracket' ? 'bracket' : kind === 'results' ? 'results' : 'fixtures') + '"><p class="gm-note">If the download does not start, press and hold the picture to save it.</p>', '<button class="btn btn--quiet" data-close>Close</button><a class="btn btn--primary" download="' + file + '" href="' + url + '">Download</a>');
    }, function () { C.toast('Could not load the image background. Check your connection.'); });
  }
  window.CAMP_SPORT = { image: image };
})();
