import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';

const source = await readFile(new URL('../src/recording-read-auth.js', import.meta.url), 'utf8');
const authorize = Function(source + '\nreturn authorizeRecordingRead;')();
const sql = new DatabaseSync(':memory:');
let dbWrites = 0;
const DB = {
  prepare(query) {
    const args = [];
    return {
      bind(...values) { args.push(...values); return this; },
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
assert.equal(await authorize(await signed(), {SLIME_RECORDING_READERS: env.SLIME_RECORDING_READERS}), false);
console.log('Recording read auth: valid signature, concurrent replay, revocation, URL binding, timing and fail-closed checks passed.');
