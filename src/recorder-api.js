// Player-input recorder API (inlined into the Worker by scripts/build.mjs).
// Stores only user operations (keys, pointer/joystick, tilt angles, HUD numbers);
// never screenshots, canvas pixels, nicknames or the game's device cookie.
const REC_RESULTS = new Set(['clear', 'timeout', 'eaten', 'aborted']);
const REC_MAX_CHUNK = 262144;      // bytes per chunk upload
const REC_MAX_EVENTS = 20000;      // events per chunk
const REC_MAX_CHUNKS = 400;        // chunks per recording
const REC_DAILY_LIMIT = 300;       // recordings per recorder id per day
let recTablesReady = false;

const recCors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'X-Recording-Key',
  'Access-Control-Max-Age': '86400'
};
const recJson = (value, status = 200, cors = false) => Response.json(value, {status, headers: {'Cache-Control': 'no-store', ...(cors ? recCors : {})}});

async function recEnsureTables(db) {
  if (recTablesReady) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS recordings (id TEXT PRIMARY KEY NOT NULL, token TEXT NOT NULL, recorder TEXT NOT NULL, day TEXT NOT NULL, version TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', client TEXT NOT NULL DEFAULT '{}', started INTEGER NOT NULL, updated INTEGER NOT NULL, chunks INTEGER NOT NULL DEFAULT 0, events INTEGER NOT NULL DEFAULT 0, result TEXT, size REAL, eaten INTEGER, seconds REAL, ended INTEGER)"),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_recordings_version_started ON recordings (version, started)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_recordings_recorder_day ON recordings (recorder, day)'),
    db.prepare('CREATE TABLE IF NOT EXISTS recording_chunks (recording TEXT NOT NULL, seq INTEGER NOT NULL, created INTEGER NOT NULL, events INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (recording, seq))')
  ]);
  recTablesReady = true;
}

async function recBody(request, limit) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > limit) throw Error('payload too large');
  const raw = await request.text();
  if (raw.length > limit) throw Error('payload too large');
  return JSON.parse(raw);
}

const recText = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const recNum = (value, min, max) => Number.isFinite(value) && value >= min && value <= max ? value : null;

function recClient(raw, request) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const out = {
    ua: recText(request.headers.get('User-Agent'), 240),
    lang: recText(c.lang, 24),
    vw: recNum(c.vw, 0, 10000), vh: recNum(c.vh, 0, 10000),
    gw: recNum(c.gw, 0, 10000), gh: recNum(c.gh, 0, 10000),
    dpr: recNum(c.dpr, 0, 10), touch: Boolean(c.touch), coarse: Boolean(c.coarse),
    recorder: recText(c.recorder, 24)
  };
  return JSON.stringify(out);
}

function recAuthorized(request, env, url) {
  const key = env.RECORDING_READ_KEY;
  if (!key) return true;
  return (request.headers.get('X-Recording-Key') || url.searchParams.get('key') || '') === key;
}

function recMeta(row) {
  let client = {};
  try { client = JSON.parse(row.client || '{}'); } catch {}
  return {
    id: row.id, recorder: String(row.recorder).slice(0, 8), day: row.day, version: row.version,
    label: row.label, client, started: row.started, updated: row.updated, chunks: row.chunks,
    events: row.events, result: row.result ?? null, size: row.size ?? null, eaten: row.eaten ?? null,
    seconds: row.seconds ?? null, ended: row.ended ?? null
  };
}

async function recordingApi(request, env, url, games) {
  if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: recCors});
  try {
    const db = database(env);
    await recEnsureTables(db);
    const parts = url.pathname.replace(/\/$/, '').split('/').slice(3); // after /api/recordings
    const id = parts[0] ? decodeURIComponent(parts[0]) : '';

    if (request.method === 'GET') {
      if (!recAuthorized(request, env, url)) return recJson({error: 'recording key required'}, 401, true);
      if (!id) {
        const where = [], args = [];
        const version = url.searchParams.get('version');
        if (version) { where.push('version=?'); args.push(version); }
        const label = url.searchParams.get('label');
        if (label) { where.push('label=?'); args.push(label); }
        const result = url.searchParams.get('result');
        if (result === 'open') where.push('result IS NULL');
        else if (result) { where.push('result=?'); args.push(result); }
        const from = Number(url.searchParams.get('from'));
        if (Number.isFinite(from) && from > 0) { where.push('started>=?'); args.push(from); }
        const to = Number(url.searchParams.get('to'));
        if (Number.isFinite(to) && to > 0) { where.push('started<?'); args.push(to); }
        const before = Number(url.searchParams.get('before'));
        if (Number.isFinite(before) && before > 0) { where.push('started<?'); args.push(before); }
        const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 200));
        const sql = 'SELECT * FROM recordings' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY started DESC LIMIT ?';
        const rows = (await db.prepare(sql).bind(...args, limit).all()).results || [];
        const items = rows.map(recMeta);
        return recJson({items, next: items.length === limit ? items[items.length - 1].started : null}, 200, true);
      }
      const row = await db.prepare('SELECT * FROM recordings WHERE id=?').bind(id).first();
      if (!row) return recJson({error: 'not found'}, 404, true);
      const chunks = (await db.prepare('SELECT seq,data FROM recording_chunks WHERE recording=? ORDER BY seq').bind(id).all()).results || [];
      const events = [];
      for (const chunk of chunks) { try { events.push(...JSON.parse(chunk.data)); } catch {} }
      return recJson({...recMeta(row), format: 'slime-rec-1', events}, 200, true);
    }

    if (request.method !== 'POST') return recJson({error: 'method not allowed'}, 405);
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return recJson({error: '來源不符'}, 403);

    if (!id) {
      const body = await recBody(request, 4096);
      const version = recText(body.version, 16);
      if (!Object.hasOwn(games, version)) return recJson({error: '遊戲版本無效'}, 400);
      const recorder = recText(body.recorder, 64);
      if (!/^[a-f0-9]{16,64}$/.test(recorder)) return recJson({error: 'recorder id invalid'}, 400);
      const day = dayKey();
      const count = await db.prepare('SELECT COUNT(*) AS n FROM recordings WHERE recorder=? AND day=?').bind(recorder, day).first();
      if ((count?.n || 0) >= REC_DAILY_LIMIT) return recJson({error: '今日記錄數已達上限'}, 429);
      const token = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
      const rid = crypto.randomUUID(), now = Date.now();
      await db.prepare('INSERT INTO recordings (id,token,recorder,day,version,label,client,started,updated) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(rid, await hash(token), recorder, day, version, recText(body.label, 40), recClient(body.client, request), now, now).run();
      return recJson({id: rid, token, day});
    }

    if (parts[1] !== 'chunks') return recJson({error: 'not found'}, 404);
    const body = await recBody(request, REC_MAX_CHUNK);
    const row = await db.prepare('SELECT * FROM recordings WHERE id=?').bind(id).first();
    if (!row || row.token !== await hash(String(body.token || ''))) return recJson({error: '找不到此記錄'}, 404);
    const seq = body.seq;
    if (!Number.isInteger(seq) || seq < 0 || seq >= REC_MAX_CHUNKS) return recJson({error: 'seq invalid'}, 400);
    const events = Array.isArray(body.events) ? body.events : null;
    if (!events || events.length > REC_MAX_EVENTS || !events.every(e => Array.isArray(e) && e.length <= 12 && Number.isFinite(e[0]))) return recJson({error: 'events invalid'}, 400);
    const now = Date.now(), statements = [];
    const inserted = await db.prepare('INSERT OR IGNORE INTO recording_chunks (recording,seq,created,events,data) VALUES (?,?,?,?,?)')
      .bind(id, seq, now, events.length, JSON.stringify(events)).run();
    const fresh = (inserted?.meta?.changes ?? 1) > 0;
    if (fresh) statements.push(db.prepare('UPDATE recordings SET chunks=chunks+1, events=events+?, updated=? WHERE id=?').bind(events.length, now, id));
    const final = body.final && typeof body.final === 'object' ? body.final : null;
    if (final && !row.ended) {
      const result = REC_RESULTS.has(final.result) ? final.result : 'aborted';
      statements.push(db.prepare('UPDATE recordings SET result=?, size=?, eaten=?, seconds=?, ended=?, updated=? WHERE id=?')
        .bind(result, recNum(final.size, 0, 1000), Number.isInteger(final.eaten) && final.eaten >= 0 && final.eaten <= 100000 ? final.eaten : null,
          recNum(final.seconds, 0, 3600), now, now, id));
    }
    if (statements.length) await db.batch(statements);
    return recJson({saved: true, seq, duplicate: !fresh, final: Boolean(final)});
  } catch (error) {
    const message = String(error?.message || error);
    if (/payload too large|JSON/.test(message)) return recJson({error: 'bad input'}, 400);
    return recJson({error: 'recording storage unavailable'}, 503, request.method === 'GET');
  }
}
