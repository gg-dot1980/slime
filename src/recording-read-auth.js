// Only the worker loads the reader list. Each signature covers one exact URL.
function decodeRecordingBase64url(text, size) {
  if (typeof text !== 'string' || text.length !== Math.ceil(size * 4 / 3) ||
      !/^[A-Za-z0-9_-]+$/.test(text)) return null;
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  const canonical = btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  if (binary.length !== size || canonical !== text) return null;
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function authorizeRecordingRead(request, env) {
  try {
    const url = new URL(request.url);
    if (request.method !== 'GET' || !/^\/api\/recordings(?:\/[A-Za-z0-9_-]+(?:\/video)?)?\/?$/.test(url.pathname)) return false;
    const key = request.headers.get('X-Slime-Key');
    const timestamp = request.headers.get('X-Slime-Time');
    const nonce = request.headers.get('X-Slime-Nonce');
    const signature = decodeRecordingBase64url(request.headers.get('X-Slime-Signature'), 64);
    const rawKey = decodeRecordingBase64url(key, 32);
    if (!rawKey || !signature || !decodeRecordingBase64url(nonce, 16)) return false;

    const now = Math.floor(Date.now() / 1000);
    if (!/^[1-9][0-9]{0,11}$/.test(timestamp) ||
        Number(timestamp) < now - 60 || Number(timestamp) > now + 15) return false;
    const readers = JSON.parse(env.SLIME_RECORDING_READERS);
    if (!Array.isArray(readers) || !readers.every(reader =>
      reader && reader.kty === 'OKP' && reader.crv === 'Ed25519' &&
      !Object.hasOwn(reader, 'd') && decodeRecordingBase64url(reader.x, 32)
    ) || !readers.some(reader => reader.x === key)) return false;

    const message = ['slime-recordings-v1', 'GET', url.origin, url.pathname + url.search, key, timestamp, nonce].join('\n');
    const publicKey = await crypto.subtle.importKey('raw', rawKey, 'Ed25519', false, ['verify']);
    if (!await crypto.subtle.verify('Ed25519', publicKey, signature, new TextEncoder().encode(message))) return false;

    // D1's transactional batch + primary key lets only one simultaneous reader
    // claim this signed request. Retain it through the last valid second.
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS recording_read_nonces (reader TEXT NOT NULL, nonce TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(reader, nonce))'
    ).run();
    const [, claim] = await env.DB.batch([
      env.DB.prepare('DELETE FROM recording_read_nonces WHERE expires < ?').bind(now),
      env.DB.prepare('INSERT INTO recording_read_nonces(reader,nonce,expires) VALUES(?,?,?) ON CONFLICT(reader,nonce) DO NOTHING')
        .bind(key, nonce, Number(timestamp) + 60)
    ]);
    return claim.success === true && claim.meta.changes === 1;
  } catch {
    return false;
  }
}
