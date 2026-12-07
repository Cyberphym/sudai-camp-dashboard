/* A small QR code maker for the virtual games join link (no outside code). Byte mode, error correction level M,
   versions 1 to 10 (up to 213 bytes), the smallest version that fits. Follows ISO/IEC 18004.
   window.CAMP_QR.svg(text, px) gives an SVG string; window.CAMP_QR.matrix(text) gives the modules (true = dark).
   ES5 on purpose, like camp.js. */
(function (root) {
  'use strict';
  /* per version: total codewords, error-correction codewords per block, number of blocks (level M) */
  var TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
  var ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  var BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  var ALIGN = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  function mul(x, y) { var z = 0, i; for (i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function divisor(deg) {
    var r = [], i, j, root = 1; for (i = 0; i < deg - 1; i++) r.push(0); r.push(1);
    for (i = 0; i < deg; i++) { for (j = 0; j < r.length; j++) { r[j] = mul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = mul(root, 2); }
    return r;
  }
  function remainder(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= mul(c, f); }); });
    return r;
  }
  function bytesOf(text) { var s = unescape(encodeURIComponent(text)), out = [], i; for (i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); return out; }

  function codewords(bytes, ver) {
    var dataLen = TOTAL[ver] - ECC[ver] * BLOCKS[ver], bits = [], i;
    var put = function (val, n) { for (var k = n - 1; k >= 0; k--) bits.push((val >>> k) & 1); };
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, dataLen * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    var data = []; for (i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (i = 0; data.length < dataLen; i++) data.push(i % 2 ? 0x11 : 0xEC);
    /* split into blocks (short ones first), add error correction, interleave */
    var nb = BLOCKS[ver], el = ECC[ver], raw = TOTAL[ver], nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = divisor(el), blocks = [], k = 0;
    for (i = 0; i < nb; i++) {
      var d = data.slice(k, k + shortLen - el + (i < nShort ? 0 : 1)); k += d.length;
      var blk = d.concat(remainder(d, div)); if (i < nShort) blk.splice(d.length, 0, 0); blocks.push(blk);
    }
    var out = [];
    for (i = 0; i < blocks[0].length; i++) blocks.forEach(function (b, j) { if (i !== shortLen - el || j >= nShort) out.push(b[i]); });
    return out;
  }

  function build(ver, cw, mask) {
    var n = ver * 4 + 17, m = [], fn = [], x, y, i, j;
    for (y = 0; y < n; y++) { m.push([]); fn.push([]); for (x = 0; x < n; x++) { m[y].push(false); fn[y].push(false); } }
    var set = function (x, y, d) { m[y][x] = d; fn[y][x] = true; };
    for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = c[0] + dx, yy = c[1] + dy;
        if (xx >= 0 && xx < n && yy >= 0 && yy < n) set(xx, yy, d !== 2 && d !== 4);
      }
    });
    var al = ALIGN[ver], last = al.length - 1;
    for (i = 0; i < al.length; i++) for (j = 0; j < al.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      for (var ay = -2; ay <= 2; ay++) for (var ax = -2; ax <= 2; ax++) set(al[i] + ax, al[j] + ay, Math.max(Math.abs(ax), Math.abs(ay)) !== 1);
    }
    format(m, fn, n, 0);
    if (ver >= 7) {
      var rem = ver; for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var vb = ver << 12 | rem;
      for (i = 0; i < 18; i++) { var bit = ((vb >>> i) & 1) === 1, a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, bit); set(b, a, bit); }
    }
    /* the data, in two-module columns zig-zagging up and down from the bottom right */
    var k = 0;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < n; vert++) for (j = 0; j < 2; j++) {
        x = right - j; var up = ((right + 1) & 2) === 0; y = up ? n - 1 - vert : vert;
        if (!fn[y][x] && k < cw.length * 8) { m[y][x] = ((cw[k >>> 3] >>> (7 - (k & 7))) & 1) === 1; k++; }
      }
    }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (!fn[y][x] && flip(mask, x, y)) m[y][x] = !m[y][x];
    format(m, fn, n, mask);
    return m;
  }
  function flip(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 === 0; case 1: return y % 2 === 0; case 2: return x % 3 === 0; case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; case 5: return x * y % 2 + x * y % 3 === 0;
      case 6: return (x * y % 2 + x * y % 3) % 2 === 0; default: return ((x + y) % 2 + x * y % 3) % 2 === 0;
    }
  }
  /* format information: level M (00) and the mask, twice around the finders, plus the dark module */
  function format(m, fn, n, mask) {
    var data = mask, rem = data, i; for (i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    var bits = (data << 10 | rem) ^ 0x5412, bit = function (i) { return ((bits >>> i) & 1) === 1; };
    var set = function (x, y, d) { m[y][x] = d; fn[y][x] = true; };
    for (i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  }
  /* a simple penalty score to pick the clearest mask: long runs, 2x2 blocks and dark/light balance */
  function penalty(m) {
    var n = m.length, p = 0, x, y, run, dark = 0;
    for (y = 0; y < n; y++) {
      run = 1; for (x = 1; x < n; x++) { if (m[y][x] === m[y][x - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
      run = 1; for (x = 1; x < n; x++) { if (m[x][y] === m[x - 1][y]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
    }
    for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (m[y][x]) dark++;
    return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  }

  function matrix(text) {
    var bytes = bytesOf(text), ver;
    for (ver = 1; ver <= 10; ver++) if (4 + (ver < 10 ? 8 : 16) + bytes.length * 8 <= (TOTAL[ver] - ECC[ver] * BLOCKS[ver]) * 8) break;
    if (ver > 10) return null;
    var cw = codewords(bytes, ver), best = null, bestP = Infinity;
    for (var mask = 0; mask < 8; mask++) { var mm = build(ver, cw, mask), p = penalty(mm); if (p < bestP) { bestP = p; best = mm; } }
    return best;
  }
  /* an SVG with a white quiet zone of 4 modules around it */
  function svg(text, px) {
    var m = matrix(text); if (!m) return '';
    var n = m.length, q = 4, size = n + q * 2, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) d += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" width="' + (px || size * 4) + '" height="' + (px || size * 4) + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#141422"/></svg>';
  }
  var api = { matrix: matrix, svg: svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CAMP_QR = api;
})(this);
