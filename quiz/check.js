/* Checks the virtual games question banks: node quiz/check.js [file ...]
   Each file in quiz/ is { "category": "...", "questions": [ { "q": "question", "a": ["right answer", "wrong", "wrong", "wrong"], "src": "optional note" } ] }.
   The first answer is the right one; the game shuffles them for players. */
const fs = require('fs'), path = require('path');
const dir = __dirname;
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f));
let bad = 0;
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').replace(/[.?!]+$/, '').trim();
for (const f of files) {
  let d; try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.log(f + ': not valid JSON: ' + e.message); bad++; continue; }
  const errs = [], seen = new Set();
  if (!d.category || typeof d.category !== 'string') errs.push('missing "category"');
  if (!Array.isArray(d.questions) || !d.questions.length) errs.push('missing "questions"');
  (d.questions || []).forEach((x, i) => {
    const n = '#' + (i + 1) + ' ';
    if (!x || typeof x.q !== 'string' || x.q.trim().length < 8) return errs.push(n + 'question text missing or too short');
    if (x.q.length > 170) errs.push(n + 'question longer than 170 characters');
    if (!Array.isArray(x.a) || x.a.length !== 4) return errs.push(n + 'needs exactly 4 answers');
    x.a.forEach((a) => { if (typeof a !== 'string' || !a.trim()) errs.push(n + 'empty answer'); else if (a.length > 60) errs.push(n + 'answer longer than 60 characters: ' + a); });
    if (new Set(x.a.map(norm)).size !== 4) errs.push(n + 'two answers are the same');
    if (x.a.some((a) => /\b(all|none|both) of the (above|these)\b/i.test(a))) errs.push(n + '"all/none of the above" does not work once answers are shuffled');
    const k = norm(x.q); if (seen.has(k)) errs.push(n + 'repeats an earlier question'); seen.add(k);
  });
  console.log(path.basename(f) + ': ' + (d.category || '?') + ', ' + ((d.questions || []).length) + ' questions' + (errs.length ? '\n  ' + errs.join('\n  ') : ', all fine'));
  if (errs.length) bad++;
}
process.exit(bad ? 1 : 0);
