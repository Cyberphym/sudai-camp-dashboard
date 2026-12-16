/* "I will be there" card: a delegate adds a photo and a name and downloads or shares a 1080 x 1350 graphic
   saying "I will be at the 36th SUDAI ITC insha'Allah", in the camp flyer style. Page: /live#/there (also
   #/there on the dashboard). Everything happens in the browser: the photo is drawn on a canvas and is never
   sent to the server. The background (assets/img/attend-card.jpg) comes from the Figma "Graphics" page frame
   "Attendance / I will be at the 36th ITC", with the script word added in Blacklife; the photo goes in the
   arch (480 x 540 from 300,462: a half circle on top, rounded corners below), the name on a peach pill over
   its bottom edge and the zone under that.
   ES5 on purpose, like camp.js, for old phones. */
(function () {
  'use strict';
  var C = window.CAMP; if (!C) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var esc = C.esc, toast = C.toast;
  var W = 1080, H = 1350, AX = 300, AY = 462, AW = 480, AH = 540, CX = AX + AW / 2, CY = AY + AH / 2, MAXSIDE = 1600, FILE = 'I-will-be-at-the-36th-ITC.jpg';
  var HF = '"Hanken Grotesk", "Helvetica Neue", Arial, sans-serif';
  /* kept while the page is open, so the card survives the page redrawing itself when camp data changes */
  var st = { name: '', zone: '', img: null, zoom: 1, dx: 0, dy: 0, rot: 0 };
  /* browsers keep pictures for a day: raise this number whenever attend-card.jpg changes, so everyone gets the new one at once */
  var BG_VERSION = 2;
  var bg = null, queued = false;

  function loadBg() { return bg || (bg = new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { bg = null; no(); }; i.src = 'assets/img/attend-card.jpg?v=' + BG_VERSION; })); }
  function fonts() { if (!document.fonts || !document.fonts.load) return Promise.resolve(); return Promise.all(['800 44px "Hanken Grotesk"', '700 30px "Hanken Grotesk"'].map(function (f) { return document.fonts.load(f); })).catch(function () {}); }
  function rrect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  var zoneNames = function () { return (C.db().zones || []).map(function (z) { return typeof z === 'string' ? z : z.name; }).filter(Boolean); };

  /* ---------------------------------------------------------------- the photo */
  /* the arch the photo shows through */
  function arch(x) { var r = AW / 2, c = 26; x.beginPath(); x.moveTo(AX, AY + r); x.arc(CX, AY + r, r, Math.PI, 0); x.lineTo(AX + AW, AY + AH - c); x.arcTo(AX + AW, AY + AH, AX + AW - c, AY + AH, c); x.lineTo(AX + c, AY + AH); x.arcTo(AX, AY + AH, AX, AY + AH - c, c); x.closePath(); }
  /* the photo's size on the card: it always covers the arch, and zoom makes it larger */
  function photoBox() {
    var turned = st.rot % 2 === 1, iw = turned ? st.img.height : st.img.width, ih = turned ? st.img.width : st.img.height;
    var s = Math.max(AW / iw, AH / ih) * st.zoom;
    return { s: s, w: iw * s, h: ih * s };
  }
  /* keeps the photo from being dragged so far that the arch shows a gap */
  function clamp() {
    if (!st.img) return;
    var b = photoBox(), mx = (b.w - AW) / 2, my = (b.h - AH) / 2;
    st.dx = Math.max(-mx, Math.min(mx, st.dx)); st.dy = Math.max(-my, Math.min(my, st.dy));
  }
  /* a photo from a phone camera can be 12 megapixels: keep a copy no larger than MAXSIDE, which old phones can redraw */
  function takePhoto(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || 'image/')) { toast('Choose a picture file'); return; }
    var url = URL.createObjectURL(file), im = new Image();
    im.onload = function () {
      var k = Math.min(1, MAXSIDE / Math.max(im.width, im.height)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k));
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      st.img = cv; st.zoom = 1; st.dx = 0; st.dy = 0; st.rot = 0;
      C.render();
    };
    im.onerror = function () { URL.revokeObjectURL(url); toast('That picture could not be opened. Try another one.'); };
    im.src = url;
  }

  /* ---------------------------------------------------------------- drawing the card */
  function paint(cv, back, preview) {
    var x = cv.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.shadowColor = 'transparent'; x.globalAlpha = 1;
    x.drawImage(back, 0, 0, W, H);
    x.save(); arch(x); x.clip();
    if (st.img) {
      var b = photoBox();
      x.translate(CX + st.dx, CY + st.dy); x.rotate(st.rot * Math.PI / 2);
      x.drawImage(st.img, -st.img.width * b.s / 2, -st.img.height * b.s / 2, st.img.width * b.s, st.img.height * b.s);
    } else if (preview) {
      /* nothing chosen yet: a faint figure and a prompt */
      x.fillStyle = 'rgba(255,255,255,.16)';
      x.beginPath(); x.arc(CX, CY - 60, 92, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.arc(CX, AY + AH + 30, 200, Math.PI, 0); x.fill();
      x.fillStyle = 'rgba(255,255,255,.85)'; x.textAlign = 'center'; x.font = '700 30px ' + HF; x.fillText('Your photo here', CX, CY + 96);
    }
    x.restore();
    /* the name, on a pill that overlaps the bottom of the arch */
    var name = st.name.replace(/\s+/g, ' ').trim(), shown = name || (preview ? 'Your name' : '');
    if (shown) {
      var size = 46; x.font = '800 ' + size + 'px ' + HF;
      while (size > 26 && x.measureText(shown).width > 800) { size -= 2; x.font = '800 ' + size + 'px ' + HF; }
      while (shown.length > 1 && x.measureText(shown).width > 800) shown = shown.slice(0, -2) + '…';
      var tw = x.measureText(shown).width, pw = Math.max(260, tw + 88), ph = 84, px = CX - pw / 2, py = 964;
      var g = x.createLinearGradient(0, py, 0, py + ph); g.addColorStop(0, '#fde3cc'); g.addColorStop(1, '#f6a565');
      x.save(); x.shadowColor = 'rgba(8,8,51,.45)'; x.shadowBlur = 26; x.shadowOffsetY = 10; rrect(x, px, py, pw, ph, ph / 2); x.fillStyle = g; x.fill(); x.restore();
      x.globalAlpha = name ? 1 : 0.55; x.fillStyle = '#2b2a7e'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(shown, CX, py + ph / 2 + 2); x.textBaseline = 'alphabetic'; x.globalAlpha = 1;
    }
    if (st.zone) {
      x.font = '700 30px ' + HF; x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.shadowColor = 'rgba(8,8,51,.5)'; x.shadowBlur = 12;
      x.fillText(st.zone + ' zone', CX, 1090); x.shadowColor = 'transparent';
    }
    /* the challenge to whoever sees the card, between the name (and zone) and the date and venue */
    var cy = st.zone ? 1158 : 1138, cg = x.createLinearGradient(0, cy - 36, 0, cy + 6); cg.addColorStop(0, '#fff3e6'); cg.addColorStop(1, '#f8b987');
    x.font = '800 46px ' + HF; x.textAlign = 'center'; x.fillStyle = cg; x.shadowColor = 'rgba(8,8,51,.55)'; x.shadowBlur = 14; x.shadowOffsetY = 3;
    x.fillText('Will you be there?', CX, cy); x.shadowColor = 'transparent'; x.shadowOffsetY = 0;
  }
  function redraw() {
    if (queued) return; queued = true;
    (window.requestAnimationFrame || setTimeout)(function () {
      queued = false; var cv = $('#at-cv'); if (!cv) return;
      Promise.all([loadBg(), fonts()]).then(function (r) { if ($('#at-cv') === cv) paint(cv, r[0], true); }, function () { var n = $('#at-note'); if (n) n.textContent = 'Could not load the card. Check your connection and reload the page.'; });
    });
  }
  /* the finished card as a file, for Download and Share */
  function finished() {
    if (!st.img) { toast('Add your photo first'); return null; }
    if (!st.name.replace(/\s+/g, '')) { toast('Type your name first'); return null; }
    return Promise.all([loadBg(), fonts()]).then(function (r) {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H; paint(cv, r[0], false);
      return cv.toDataURL('image/jpeg', 0.92);
    });
  }
  function toFile(url) {
    var bin = atob(url.split(',')[1]), n = bin.length, a = new Uint8Array(n), i;
    for (i = 0; i < n; i++) a[i] = bin.charCodeAt(i);
    try { return new File([a], FILE, { type: 'image/jpeg' }); } catch (e) { return null; }
  }
  var failed = function () { toast('This browser could not make the picture. Try another browser.'); };

  /* ---------------------------------------------------------------- the page */
  C.view.there = function () {
    var zones = zoneNames(), has = !!st.img;
    return C.head('36th SUDAI ITC', 'I will be there', 'Add your photo and your name, then download the card and share it on your status.') +
      '<div class="at"><div class="at-card"><canvas id="at-cv" class="at-cv' + (has ? ' has-photo' : '') + '" width="' + W + '" height="' + H + '" role="img" aria-label="Your card: I will be at the 36th SUDAI ITC insha\'Allah"></canvas></div>' +
      '<section class="card at-form"><div class="card__body"><div class="stack">' +
      C.fg('Your name', '<input class="input" id="at-name" type="text" maxlength="40" autocomplete="name" placeholder="As you want it on the card" value="' + esc(st.name) + '">') +
      (zones.length ? C.fg('Your zone (optional)', C.sel('at-zone', zones, st.zone, 'Leave out')) : '') +
      '<label class="btn ' + (has ? 'btn--quiet' : 'btn--primary') + ' at-pick">' + (has ? 'Change the photo' : 'Choose your photo') + '<input type="file" id="at-file" accept="image/*" hidden></label>' +
      (has ? '<div class="at-tune"><label for="at-zoom">Zoom</label><input type="range" id="at-zoom" min="1" max="3" step="0.01" value="' + st.zoom + '"><button class="btn btn--sm btn--quiet" id="at-rot">Turn</button></div><p class="at-hint">Drag the photo inside the frame to move it.</p>' : '') +
      '<button class="btn btn--primary" id="at-save">Download the card</button>' +
      (navigator.share ? '<button class="btn btn--quiet" id="at-share">Share</button>' : '') +
      '<p class="at-hint" id="at-note">Your photo stays on this device. It is not sent to the camp or kept anywhere.</p>' +
      '</div></div></section></div>';
  };

  function bindDrag(cv) {
    var drag = null;
    /* where on the 1080 x 1350 card a touch or click landed */
    var at = function (e) { var r = cv.getBoundingClientRect(), p = e.touches && e.touches[0] ? e.touches[0] : e, k = W / r.width; return { x: (p.clientX - r.left) * k, y: (p.clientY - r.top) * k }; };
    var down = function (e) { if (!st.img) return; var p = at(e); if (p.x < AX || p.x > AX + AW || p.y < AY || p.y > AY + AH) return; drag = { x: p.x, y: p.y, dx: st.dx, dy: st.dy }; if (e.type === 'mousedown') e.preventDefault(); };
    var move = function (e) { if (!drag) return; var p = at(e); st.dx = drag.dx + p.x - drag.x; st.dy = drag.dy + p.y - drag.y; clamp(); redraw(); if (e.cancelable) e.preventDefault(); };
    var up = function () { drag = null; };
    cv.addEventListener('mousedown', down); cv.addEventListener('mousemove', move); cv.addEventListener('mouseup', up); cv.addEventListener('mouseleave', up);
    /* a touch that starts outside the arch scrolls the page as usual */
    cv.addEventListener('touchstart', down, { passive: true }); cv.addEventListener('touchmove', move, { passive: false }); cv.addEventListener('touchend', up); cv.addEventListener('touchcancel', up);
  }

  /* called by camp.js after every page is drawn */
  window.CAMP_ATTEND = {
    bind: function (p) {
      /* on the public page the card stands alone: no menu, so people who follow the link just make their card */
      document.body.classList.toggle('is-there', p[0] === 'there');
      if (p[0] !== 'there') return;
      var cv = $('#at-cv'); if (!cv) return;
      redraw(); bindDrag(cv);
      var name = $('#at-name'), zone = $('#at-zone'), file = $('#at-file'), zoom = $('#at-zoom'), rot = $('#at-rot'), share = $('#at-share');
      name.addEventListener('input', function () { st.name = name.value; redraw(); });
      if (zone) zone.addEventListener('change', function () { st.zone = zone.value; redraw(); });
      file.addEventListener('change', function () { takePhoto(file.files && file.files[0]); });
      if (zoom) zoom.addEventListener('input', function () { st.zoom = Number(zoom.value) || 1; clamp(); redraw(); });
      if (rot) rot.addEventListener('click', function () { st.rot = (st.rot + 1) % 4; st.dx = 0; st.dy = 0; redraw(); });
      $('#at-save').addEventListener('click', function () {
        var f = finished(); if (!f) return;
        f.then(function (url) {
          C.modal('Your card', '<img class="at-shot" src="' + url + '" alt="Your card"><p class="at-hint">If the download does not start, press and hold the picture to save it.</p>', '<button class="btn btn--quiet" data-close>Close</button><a class="btn btn--primary" download="' + FILE + '" href="' + url + '">Download</a>');
        }, failed);
      });
      if (share) share.addEventListener('click', function () {
        var f = finished(); if (!f) return;
        f.then(function (url) {
          var file = toFile(url), data = { files: [file], title: 'I will be at the 36th SUDAI ITC', text: 'I will be at the 36th SUDAI ITC insha\'Allah. 24 Dec 2026 – 1 Jan 2027, Sango High School, Ota.' };
          if (!file || !navigator.canShare || !navigator.canShare({ files: [file] })) { toast('This phone cannot share pictures from here. Download the card instead.'); return; }
          navigator.share(data).then(null, function (e) { if (!e || e.name !== 'AbortError') toast('Could not share. Download the card instead.'); });
        }, failed);
      });
    }
  };
})();
