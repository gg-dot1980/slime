// Same-origin recorder uploads. The public Worker does not serve stored runs or video.
const REC_RESULTS = new Set(['clear', 'timeout', 'eaten', 'aborted']);
const REC_MAX_CHUNK = 262144;      // bytes per chunk upload
const REC_MAX_EVENTS = 20000;      // events per chunk
const REC_MAX_CHUNKS = 400;        // chunks per recording
const REC_DAILY_LIMIT = 300;       // recordings per recorder id per day
let recTablesReady = false;

const recJson = (value, status = 200) => Response.json(value, {
  status, headers: {'Cache-Control': 'no-store'}
});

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
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Missing JSON body');
  const data = new Uint8Array(limit);
  let offset = 0;
  for (;;) {
    const {value, done} = await reader.read();
    if (done) break;
    if (offset + value.length > limit) {
      await reader.cancel();
      throw Error('payload too large');
    }
    data.set(value, offset);
    offset += value.length;
  }
  const body = JSON.parse(new TextDecoder().decode(data.subarray(0, offset)));
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new SyntaxError('Expected JSON object');
  return body;
}

const recText = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const recNum = (value, min, max) => Number.isFinite(value) && value >= min && value <= max ? value : null;

function recConsent(raw, receivedAt) {
  if (raw?.version !== 'record-2026-12-01-v3' || raw.operations !== true ||
      typeof raw.video !== 'boolean' || typeof raw.publicRun !== 'boolean' ||
      typeof raw.publicVideo !== 'boolean' || typeof raw.publicName !== 'string' ||
      !Number.isSafeInteger(raw.acceptedAt) || raw.acceptedAt <= 0) return null;

  const publicName = recText(raw.publicName, 40);
  if (publicName !== raw.publicName || Boolean(publicName) !== raw.publicRun ||
      (raw.publicVideo && !(raw.publicRun && raw.video))) return null;
  return {version: raw.version, operations: true, video: raw.video, publicRun: raw.publicRun,
    publicName, publicVideo: raw.publicVideo, acceptedAt: raw.acceptedAt, receivedAt};
}

function recClient(raw, request, consent) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const out = {
    consent,
    ua: recText(request.headers.get('User-Agent'), 240),
    lang: recText(c.lang, 24),
    vw: recNum(c.vw, 0, 10000), vh: recNum(c.vh, 0, 10000),
    gw: recNum(c.gw, 0, 10000), gh: recNum(c.gh, 0, 10000),
    dpr: recNum(c.dpr, 0, 10), touch: Boolean(c.touch), coarse: Boolean(c.coarse),
    recorder: recText(c.recorder, 24)
  };
  return JSON.stringify(out);
}

async function recordingApi(request, env, url, games) {
  if (request.method !== 'POST') return new Response(null, {
    status: 405, headers: {Allow: 'POST', 'Cache-Control': 'no-store'}
  });
  if (request.headers.get('Origin') !== url.origin) return recJson({error: '來源不符'}, 403);
  const parts = url.pathname.replace(/\/$/, '').split('/').slice(3);
  const [id, action] = parts;
  if (parts.length && !(parts.length === 2 && ['chunks', 'video'].includes(action) &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))) {
    return recJson({error: 'not found'}, 404);
  }
  try {
    const db = database(env);
    await recEnsureTables(db);
    if (!id) {
      const body = await recBody(request, 4096);
      const version = recText(body.version, 16);
      if (!Object.hasOwn(games, version)) return recJson({error: '遊戲版本無效'}, 400);
      const recorder = recText(body.recorder, 64);
      if (!/^[a-f0-9]{16,64}$/.test(recorder)) return recJson({error: 'recorder id invalid'}, 400);
      const day = dayKey();
      const token = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
      const rid = crypto.randomUUID(), now = Date.now();
      const consent = recConsent(body.consent, now);
      if (!consent) return recJson({error: '請重新開啟記錄頁並確認本版授權'}, 400);
      const created = await db.prepare(`INSERT INTO recordings (id,token,recorder,day,version,label,client,started,updated)
        SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM recordings WHERE recorder=? AND day=?) < ?`)
        .bind(rid, await hash(token), recorder, day, version, recText(body.label, 40), recClient(body.client, request, consent), now, now,
          recorder, day, REC_DAILY_LIMIT).run();
      if (!created.meta.changes) return recJson({error: '今日記錄數已達上限'}, 429);
      return recJson({id: rid, token, day});
    }

    if (action === 'video') {
      const token = request.headers.get('X-Recording-Token') || '';
      const row = await db.prepare('SELECT token,client FROM recordings WHERE id=?').bind(id).first();
      if (!row || !/^[a-f0-9]{48}$/.test(token) || row.token !== await hash(token)) return recJson({error: '找不到此記錄'}, 404);
      const consent = JSON.parse(row.client || '{}').consent;
      if (consent?.video !== true) return recJson({error: '此局缺少影片授權'}, 403);
      return await storeRecordingVideo(request, env.BUCKET, id);
    }
    const body = await recBody(request, REC_MAX_CHUNK);
    const row = await db.prepare('SELECT * FROM recordings WHERE id=?').bind(id).first();
    if (!row || row.token !== await hash(String(body.token || ''))) return recJson({error: '找不到此記錄'}, 404);
    const seq = body.seq;
    if (!Number.isInteger(seq) || seq < 0 || seq >= REC_MAX_CHUNKS) return recJson({error: 'seq invalid'}, 400);
    const events = Array.isArray(body.events) ? body.events : null;
    if (!events || events.length > REC_MAX_EVENTS || !events.every(e => Array.isArray(e) && e.length <= 12 && Number.isFinite(e[0]))) return recJson({error: 'events invalid'}, 400);
    const now = Date.now(), final = body.final && typeof body.final === 'object' ? body.final : null;
    const result = final ? REC_RESULTS.has(final.result) ? final.result : 'aborted' : null;
    // D1 batch is one transaction: counters and final state change only for
    // a newly inserted sequence, even if a beacon races the regular upload.
    const [inserted] = await db.batch([
      db.prepare('INSERT OR IGNORE INTO recording_chunks (recording,seq,created,events,data) VALUES (?,?,?,?,?)')
        .bind(id, seq, now, events.length, JSON.stringify(events)),
      db.prepare(`UPDATE recordings SET chunks=chunks+1, events=events+?, updated=?,
        result=CASE WHEN ended IS NULL THEN ? ELSE result END,
        size=CASE WHEN ended IS NULL THEN ? ELSE size END,
        eaten=CASE WHEN ended IS NULL THEN ? ELSE eaten END,
        seconds=CASE WHEN ended IS NULL THEN ? ELSE seconds END,
        ended=COALESCE(ended,?) WHERE id=? AND changes()=1`)
        .bind(events.length, now, result, final ? recNum(final.size, 0, 1000) : null,
          Number.isInteger(final?.eaten) && final.eaten >= 0 && final.eaten <= 100000 ? final.eaten : null,
          final ? recNum(final.seconds, 0, 3600) : null, final ? now : null, id)
    ]);
    const fresh = inserted.meta.changes === 1;
    return recJson({saved: true, seq, duplicate: !fresh, final: Boolean(final)});
  } catch (error) {
    const message = String(error?.message || error);
    if (error instanceof SyntaxError || /payload too large|JSON/.test(message)) return recJson({error: 'bad input'}, 400);
    return recJson({error: 'recording storage unavailable'}, 503);
  }
}
