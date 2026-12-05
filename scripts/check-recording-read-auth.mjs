import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {createHash, randomBytes} from 'node:crypto';

const source = await readFile(new URL('../src/recording-read-auth.js', import.meta.url), 'utf8');
const authorize = Function(source + '\nreturn authorizeRecordingRead;')();
const sql = new DatabaseSync(':memory:');
let dbWrites = 0;
const DB = {
  prepare(query) {
    const args = [];
    return {
      bind(...values) { args.push(...values); return this; },
      first() { return sql.prepare(query).get(...args); },
      all() { return {results: sql.prepare(query).all(...args)}; },
      run() {
        dbWrites++;
        return {success: true, meta: sql.prepare(query).run(...args)};
      }
    };
  },
  batch(statements) {
    sql.exec('BEGIN');
    try {
      const result = statements.map(s => s.run());
      sql.exec('COMMIT');
      return result;
    } catch (err) {
      sql.exec('ROLLBACK');
      throw err;
    }
  }
};
const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const reader = await crypto.subtle.exportKey('jwk', keys.publicKey);
const env = {DB, SLIME_RECORDING_READERS: JSON.stringify([reader])};
const base = 'https://slime.example/api/recordings?limit=5';
async function signed(time = Math.floor(Date.now() / 1000), target = base) {
  const url = new URL(target);
  const nonce = randomBytes(16).toString('base64url');
  const message = ['slime-recordings-v1', 'GET', url.origin, url.pathname + url.search, reader.x, time, nonce].join('\n');
  const sig = await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(message));
  return new Request(url, {headers: {
    'X-Slime-Key': reader.x, 'X-Slime-Time': String(time), 'X-Slime-Nonce': nonce,
    'X-Slime-Signature': Buffer.from(sig).toString('base64url')
  }});
}
assert.equal(await authorize(new Request(base), env), false);
const request = await signed();
for (const url of [base + '0', base.replace('slime.', 'other.'), base.replace('recordings', 'runs')]) {
  assert.equal(await authorize(new Request(url, {headers: request.headers}), env), false);
}
assert.equal(await authorize(new Request(base, {method: 'POST', headers: request.headers}), env), false);
assert.equal(await authorize(await signed(1), env), false);
assert.equal(await authorize(await signed(Math.floor(Date.now() / 1000) + 300), env), false);
for (const list of ['', '{}', '[]', '{', JSON.stringify([{...reader, d: 'private'}]), JSON.stringify([reader, {}])]) {
  assert.equal(await authorize(request, {DB, SLIME_RECORDING_READERS: list}), false);
}
assert.equal(dbWrites, 0);
const results = await Promise.all([authorize(request, env), authorize(request, env)]);
assert.deepEqual(results.sort(), [false, true]);
assert.equal(await authorize(request, env), false);
assert.equal(await authorize(await signed(), env), true);
const detail = await signed(undefined, 'https://slime.example/api/recordings/record-id');
assert.equal(await authorize(new Request(base, {headers: detail.headers}), env), false);
assert.equal(await authorize(detail, env), true);
const videoUrl = 'https://slime.example/api/recordings/record-id/video';
const video = await signed(undefined, videoUrl);
assert.equal(await authorize(new Request(videoUrl), env), false);
assert.equal(await authorize(new Request(detail.url, {headers: video.headers}), env), false);
assert.equal(await authorize(await signed(undefined, videoUrl + '/extra'), env), false);
assert.equal(await authorize(video, env), true);
assert.equal(await authorize(video, env), false);
assert.equal(await authorize(await signed(), {SLIME_RECORDING_READERS: env.SLIME_RECORDING_READERS}), false);
const videoStore = await readFile(new URL('../src/recording-video-store.js', import.meta.url), 'utf8');
const apiSource = await readFile(new URL('../src/recorder-api.js', import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const api = Function('database', 'hash', [source, videoStore, apiSource, 'return recordingApi;'].join('\n'))(e => e.DB, digest);
const handle = request => api(request, env, new URL(request.url), {});
const collectionUrl = 'https://slime.example/api/recordings';
const id = crypto.randomUUID(), token = randomBytes(24).toString('hex');
const detailUrl = collectionUrl + '/' + id;
let videoReads = 0, videoHeadCalls = 0;
let savedVideo;
env.BUCKET = {
  async head() { videoHeadCalls++; return savedVideo; },
  async get() { videoReads++; return savedVideo; },
  async put(key, bytes, options) {
    if (savedVideo) return null;
    const body = new Uint8Array(await new Response(bytes).arrayBuffer());
    return savedVideo = {size: body.byteLength, body, ...options};
  }
};
assert.equal((await handle(await signed(undefined, collectionUrl))).status, 200);
sql.prepare("INSERT INTO recordings (id, token, recorder, day, version, started, updated) VALUES (?, ?, 'fixture', 'day', 'v-test', 1, 1)").run(id, digest(token));
const oldDetail = await (await handle(await signed(undefined, detailUrl))).json();
assert.equal(oldDetail.video, null);
assert.deepEqual(oldDetail.events, []);
assert.equal(videoHeadCalls, 1);
const listed = await (await handle(await signed(undefined, collectionUrl))).json();
assert.equal(listed.items.length, 1);
assert.equal(videoHeadCalls, 1);
const binaryUrl = detailUrl + '/video';
function post(origin, credential) {
  return handle(new Request(binaryUrl, {method: 'POST', body: 'test', headers: {
    Origin: origin, 'X-Recording-Token': credential, 'Content-Type': 'video/mp4',
    'X-Recording-Offset-Ms': '42', 'X-Recording-Duration-Ms': '80'
  }}));
}
assert.equal((await post('https://other.example', token)).status, 403);
assert.equal((await post('https://slime.example', 'wrong')).status, 404);
assert.equal(videoHeadCalls, 1);
assert.equal((await post('https://slime.example', token)).status, 403);
const client = {consent: {version: 'record-2026-12-01-v3', operations: true, video: true,
  publicRun: false, publicName: '', publicVideo: false, acceptedAt: Date.now()}};
sql.prepare('UPDATE recordings SET client=? WHERE id=?').run(JSON.stringify(client), id);
assert.equal((await post('https://slime.example', token)).status, 200);
assert.equal((await handle(new Request(binaryUrl))).status, 401);
assert.equal((await handle(new Request(binaryUrl, {headers: {'X-Recording-Token': token}}))).status, 401);
assert.equal((await handle(new Request(binaryUrl, {headers: (await signed(undefined, detailUrl)).headers}))).status, 401);
assert.equal(videoReads, 0);
const mediaRequest = await signed(undefined, binaryUrl);
const media = await handle(mediaRequest);
assert.equal(media.status, 200);
assert.equal(await media.text(), 'test');
assert.equal(media.headers.get('Cache-Control'), 'no-store');
assert.equal(media.headers.get('Access-Control-Allow-Origin'), '*');
assert.equal((await handle(mediaRequest)).status, 401);
const savedDetail = await (await handle(await signed(undefined, detailUrl))).json();
assert.deepEqual(savedDetail.video, {mimeType: 'video/mp4', bytes: 4, offsetMs: 42, durationMs: 80});
assert.deepEqual(savedDetail.events, []);
console.log('Recording read authorization and recording/video route integration checks passed.');
