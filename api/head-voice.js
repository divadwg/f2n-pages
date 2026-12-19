// The shared record of head-voice settings (projects.f2n.co/head-voice).
// POST saves, replaces or removes one anonymous record. GET returns the typical setting for each group of people.
// A record holds dial values, a few answers, and numbers measured from a recording. No audio and no address is stored.
const { put, get, list, del } = require('@vercel/blob');

const DIALS = { pitch: [-40, 10], size: [-30, 10], chest: [0, 100], depth: [-6, 18], nose: [-16, 8], noseat: [700, 2000], warmth: [-6, 16], edge: [-20, 6], clarity: [0, 100], ess: [0, 100], diction: [0, 100], steady: [0, 100], pace: [-15, 25], lively: [-50, 100] };
const RESTING = { noseat: 1200 }; // where a dial sits when untouched, if not at zero
const SEX = ['female', 'male', 'other'];
const AGE = ['under 20', '20s', '30s', '40s', '50s', '60s', '70 plus'];
const LISTEN = { 'phone speaker': 'speaker', 'computer speakers': 'speaker', 'earbuds': 'phones', 'headphones': 'phones' };
const VOICE = { pitchHz: [40, 500], spreadSt: [0, 24], low: [-80, 0], mid: [-80, 0], upper: [-80, 0], top: [-80, 0], centroidHz: [50, 8000], secs: [1, 12] };
const MIN_GROUP = 3;      // a group's typical setting is only given out once this many people are in it
const MAX_RECORDS = 1000;
const ORIGINS = /^https:\/\/((projects|pages)\.f2n\.co|f2n-pages[a-z0-9-]*\.vercel\.app)$|^http:\/\/localhost(:\d+)?$/;

function num(v, lo, hi) { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 10) / 10)) : null; }
function clean(b) {
  if (!b || typeof b !== 'object' || !b.dials || typeof b.dials !== 'object') return null;
  const dials = {};
  let given = 0;
  for (const k in DIALS) {
    if (b.dials[k] === undefined) { dials[k] = RESTING[k] || 0; continue; } // a dial added after someone's copy of the page was made counts as untouched
    const v = num(b.dials[k], DIALS[k][0], DIALS[k][1]); if (v === null) return null; dials[k] = v; given++;
  }
  if (given < 4) return null;
  const voice = {}, bv = b.voice && typeof b.voice === 'object' ? b.voice : {};
  for (const k in VOICE) voice[k] = bv[k] === null || bv[k] === undefined ? null : num(bv[k], VOICE[k][0], VOICE[k][1]);
  const close = [1, 2, 3, 4].indexOf(Number(b.close)) >= 0 ? Number(b.close) : null;
  return {
    v: 3, day: new Date().toISOString().slice(0, 10),
    sex: SEX.indexOf(b.sex) >= 0 ? b.sex : null, age: AGE.indexOf(b.age) >= 0 ? b.age : null,
    listening: Object.prototype.hasOwnProperty.call(LISTEN, b.listening) ? b.listening : null,
    close, dials, voice
  };
}
function median(a) { a = a.slice().sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
function summarise(records) {
  const used = records.filter(r => r && r.dials && r.close !== 1); // a setting its owner called "not close" teaches nothing
  const buckets = {};
  for (const r of used) {
    const L = r.listening ? LISTEN[r.listening] : null, S = r.sex === 'female' || r.sex === 'male' ? r.sex : null, A = r.age || null;
    const keys = ['all'];
    if (L) keys.push(L);
    if (S) keys.push(S);
    if (L && S) keys.push(L + '|' + S);
    if (S && A) keys.push(S + '|' + A);
    if (L && S && A) keys.push(L + '|' + S + '|' + A);
    for (const k of keys) (buckets[k] = buckets[k] || []).push(r);
  }
  const groups = {};
  for (const k in buckets) {
    if (buckets[k].length < MIN_GROUP) continue;
    const dials = {};
    for (const d in DIALS) dials[d] = Math.round(median(buckets[k].map(r => r.dials[d] === undefined ? (RESTING[d] || 0) : Number(r.dials[d]) || 0)) * 2) / 2;
    groups[k] = { n: buckets[k].length, dials };
  }
  return { shared: records.length, used: used.length, minGroup: MIN_GROUP, groups };
}
async function readAll(prefix) {
  const blobs = []; let cursor;
  do {
    const page = await list({ prefix, limit: 1000, cursor });
    blobs.push(...page.blobs); cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor && blobs.length < MAX_RECORDS);
  const out = [];
  for (let i = 0; i < blobs.length && i < MAX_RECORDS; i += 25) {
    const part = await Promise.all(blobs.slice(i, i + 25).map(async b => {
      try {
        const r = await get(b.url, { access: 'private' });
        if (!r || r.statusCode !== 200 || !r.stream) return null;
        return JSON.parse(await new Response(r.stream).text());
      } catch (e) { return null; }
    }));
    out.push(...part.filter(Boolean));
  }
  return out;
}

module.exports = async function handler(req, res) {
  try {
    const origin = req.headers && req.headers.origin;
    if (origin && !ORIGINS.test(origin)) return res.status(403).json({ error: 'origin' });
    const test = (req.query && req.query.test === '1') || (req.body && req.body.test === true);
    const prefix = test ? 'head-voice/test/' : 'head-voice/records/';

    if (req.method === 'GET') {
      const summary = summarise(await readAll(prefix));
      res.setHeader('Cache-Control', test ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=86400');
      return res.status(200).json(summary);
    }
    if (req.method === 'POST') {
      const b = req.body;
      if (!b || typeof b !== 'object' || JSON.stringify(b).length > 4000) return res.status(400).json({ error: 'body' });
      if (typeof b.cid !== 'string' || !/^[a-z0-9]{16}$/.test(b.cid)) return res.status(400).json({ error: 'cid' });
      const path = prefix + b.cid + '.json';
      res.setHeader('Cache-Control', 'no-store');
      if (b.remove === true) {
        const found = await list({ prefix: path, limit: 1 });
        if (found.blobs.length) await del(found.blobs[0].url);
        return res.status(200).json({ ok: true, removed: found.blobs.length });
      }
      const record = clean(b);
      if (!record) return res.status(400).json({ error: 'record' });
      await put(path, JSON.stringify(record), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    console.error('head-voice', e && e.message);
    return res.status(500).json({ error: 'server' });
  }
};
module.exports._test = { clean, summarise };
