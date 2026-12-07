/* Zone submissions: each zone's coordinator puts forward the zone's representatives for the competitions
   (all except class exams and paper presentation), on the zone page (/live#/zone).

   - Every zone has its own code (db.zoneCodes, never sent to the public). Officers see the codes on the
     Zone submissions page and send each one to that zone's coordinator. A wrong code counts towards the
     same wrong-code limit as the officers' code.
   - What a zone sends waits in db.nominations with status 'pending'. Nothing goes into the participant list
     or a competition until an officer has checked the name against the camp registration (registered and
     paid) and accepted it, on the Zone submissions page (camp.js / zone.js); officers can also reject it
     with a reason, which the zone sees.
   - A zone can put forward names while submissions are open (settings.zoneClosed not set), the competition
     is still Upcoming and, for a knockout, the draw has not been made; never more than the competition
     allows (perZone, squadMax), counting names already accepted and names awaiting a check. */
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   /* no 0/O, 1/I/L, so codes can be read out on a call */
const clean = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/* the competitions zones put forward representatives for */
const zoneComp = (c) => c.type !== 'Class exam' && !/^paper presentation/i.test(c.name || '');

function newCode(taken) {
  for (;;) {
    let s = ''; const b = crypto.randomBytes(6);
    for (const x of b) s += ALPHABET[x % ALPHABET.length];
    if (!taken || !taken.has(s)) return s;
  }
}
/* gives every zone a code (called when data is loaded or restored) */
function ensureCodes(d) {
  if (!d.zoneCodes || typeof d.zoneCodes !== 'object' || Array.isArray(d.zoneCodes)) d.zoneCodes = {};
  const taken = new Set(Object.values(d.zoneCodes).map(clean));
  for (const z of d.zones || []) if (!d.zoneCodes[z.name]) { const c = newCode(taken); taken.add(c); d.zoneCodes[z.name] = c; }
}
function renewCode(d, zone) {
  if (!(d.zones || []).some((z) => z.name === zone)) return;
  ensureCodes(d);
  d.zoneCodes[zone] = newCode(new Set(Object.values(d.zoneCodes).map(clean)));
}

module.exports = function (getDb, save, settle) {
  const zoneFor = (code) => {
    const c = clean(code), db = getDb();
    if (c.length < 6) return '';
    return Object.keys(db.zoneCodes || {}).filter((z) => clean(db.zoneCodes[z]) === c)[0] || '';
  };
  const limitOf = (c) => (c.entrant === 'zone' ? c.squadMax : c.perZone) || 0;
  /* the names a zone already has in a competition (accepted, or added by officers) */
  function entered(c, zone) {
    const db = getDb(), person = (id) => db.participants.find((p) => p.id === id);
    if (c.entrant === 'zone') { const e = db.entries.find((x) => x.comp === c.id && x.zone === zone); return e ? (e.squad || []).slice() : []; }
    return db.entries.filter((e) => e.comp === c.id && person(e.participant) && person(e.participant).zone === zone).map((e) => e.participant);
  }
  const openFor = (c) => !getDb().settings.zoneClosed && c.status === 'Upcoming' && !c.bracket;

  function view(zone) {
    const db = getDb(), nameOf = (id) => (db.participants.find((p) => p.id === id) || {}).name || '';
    return {
      zone, open: !db.settings.zoneClosed,
      comps: db.competitions.filter(zoneComp).map((c) => ({
        id: c.id, name: c.name, category: c.category, type: c.type, entrant: c.entrant, rank: c.rank, status: c.status, notes: c.notes,
        gender: c.gender, cats: c.cats, classes: c.classes, limit: limitOf(c), open: openFor(c), drawn: !!c.bracket,
        entered: entered(c, zone).map((id) => ({ id, name: nameOf(id) })),
      })),
      people: db.participants.filter((p) => p.zone === zone).map((p) => ({ id: p.id, no: p.no, name: p.name, gender: p.gender, cls: p.cls, category: p.category }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      noms: db.nominations.filter((n) => n.zone === zone).map((n) => ({ id: n.id, comp: n.comp, participant: n.participant, name: n.name, gender: n.gender, cls: n.cls, reg: n.reg, status: n.status, reason: n.reason, at: n.at })),
    };
  }

  /* answers /api/zone...; returns false for other paths */
  return async function handle(req, res, url, h) {
    const { send, readBody, attempt, TOO_MANY } = h;
    if (!url.pathname.startsWith('/api/zone')) return false;
    const db = getDb();
    const who = (code) => attempt(req, () => zoneFor(code));
    const refuse = (z) => send(res, z === null ? 429 : 403, { error: z === null ? TOO_MANY : 'That zone code is not right. Check it with the camp officers.' });

    if (url.pathname === '/api/zone' && req.method === 'GET') {
      let code = ''; try { code = decodeURIComponent(req.headers['x-zone-code'] || ''); } catch (e) {}
      const z = who(code); if (!z) return refuse(z), true;
      return send(res, 200, view(z)), true;
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Not allowed' }), true;
    const body = await readBody(req), z = who(body.zcode);
    if (!z) return refuse(z), true;

    if (url.pathname === '/api/zone/nominate') {
      const c = db.competitions.find((x) => x.id === body.comp && zoneComp(x));
      if (!c) return send(res, 404, { error: 'That competition is not on the list' }), true;
      if (!openFor(c)) return send(res, 409, { error: db.settings.zoneClosed ? 'Submissions are closed.' : 'This competition has started, so its list is closed. Speak to the camp officers.' }), true;
      let rec;
      if (body.participant) {
        const p = db.participants.find((x) => x.id === body.participant && x.zone === z);
        if (!p) return send(res, 400, { error: 'Pick a delegate from your zone’s list' }), true;
        rec = { participant: p.id, name: p.name, gender: p.gender || '', cls: p.cls || '', reg: '' };
      } else {
        const name = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        if (name.length < 3) return send(res, 400, { error: 'Type the delegate’s full name' }), true;
        if (['Male', 'Female'].indexOf(body.gender) < 0) return send(res, 400, { error: 'Choose brother or sister' }), true;
        rec = { participant: '', name, gender: body.gender, cls: String(body.cls || '').slice(0, 60), reg: String(body.reg || '').trim().slice(0, 40) };
      }
      const live = db.nominations.filter((n) => n.zone === z && n.comp === c.id && n.status !== 'rejected');
      const have = entered(c, z), key = rec.name.toLowerCase();
      if ((rec.participant && have.indexOf(rec.participant) > -1) || live.some((n) => (rec.participant && n.participant === rec.participant) || n.name.toLowerCase() === key))
        return send(res, 409, { error: rec.name + ' is already on your list for this competition' }), true;
      const lim = limitOf(c), counted = have.length + live.filter((n) => n.status === 'pending').length;
      if (lim && counted >= lim) return send(res, 409, { error: 'Your zone already has ' + lim + (lim === 1 ? ' name' : ' names') + ' for this competition, the most it allows. Withdraw one to put forward someone else.' }), true;
      if (db.nominations.filter((n) => n.zone === z).length >= 400) return send(res, 409, { error: 'Your zone has sent too many names. Speak to the camp officers.' }), true;
      db.nominations.push(Object.assign({ id: 'n' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), zone: z, comp: c.id }, rec, { status: 'pending', reason: '', at: new Date().toISOString() }));
      db.version += 1; await settle(save());
      return send(res, 200, view(z)), true;
    }
    if (url.pathname === '/api/zone/withdraw') {
      const i = db.nominations.findIndex((n) => n.id === body.id && n.zone === z && n.status === 'pending');
      if (i < 0) return send(res, 409, { error: 'Only names still awaiting a check can be withdrawn' }), true;
      db.nominations.splice(i, 1); db.version += 1; await settle(save());
      return send(res, 200, view(z)), true;
    }
    return send(res, 404, { error: 'Not found' }), true;
  };
};
module.exports.ensureCodes = ensureCodes;
module.exports.renewCode = renewCode;
module.exports.zoneComp = zoneComp;
