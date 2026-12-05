import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source = await readFile(new URL('../src/recording-video-store.js', import.meta.url), 'utf8');
const {storeRecordingVideo, readRecordingVideo, recordingVideoInfo, limit} = Function(source +
  '\nreturn {storeRecordingVideo, readRecordingVideo, recordingVideoInfo, limit:REC_VIDEO_MAX_BYTES}')();
const id = 'test-recording', url = 'https://slime.example/api/recordings/' + id + '/video';
const objects = new Map();
const bucket = {
  async head(key) { return objects.get(key) || null; },
  async put(key, body, options) {
    assert.equal(options.onlyIf.get('If-None-Match'), '*');
    const bytes = new Uint8Array(await new Response(body).arrayBuffer());
    if (objects.has(key)) return null;
    const object = {...options, size: bytes.length, body: bytes};
    objects.set(key, object);
    return object;
  },
  async get(key) { return objects.get(key) || null; }
};
function upload(data, extraHeaders = {}, key = id) {
  const request = new Request(url, {method: 'POST', body: data, duplex: 'half', headers: {
    'Content-Type': 'video/webm; codecs="vp9"', 'X-Recording-Offset-Ms': '35',
    'X-Recording-Duration-Ms': '1250', ...extraHeaders
  }});
  return storeRecordingVideo(request, bucket, key);
}

assert.equal(recordingVideoInfo(null), null);
const cors = {'Access-Control-Allow-Origin': '*'};
const missing = await readRecordingVideo(bucket, id, cors);
assert.equal(missing.status, 404);
assert.equal(missing.headers.get('Access-Control-Allow-Origin'), '*');
for (const [headers, status] of [
  [{'Content-Type': 'text/html'}, 415],
  [{'X-Recording-Offset-Ms': '-1'}, 400],
  [{'X-Recording-Duration-Ms': '0'}, 400],
  [{'X-Recording-Duration-Ms': ''}, 400],
  [{'Content-Length': 'junk'}, 400],
  [{'Content-Length': String(limit + 1)}, 413]
]) {
  assert.equal((await upload('abc', headers)).status, status);
}
assert.equal((await upload('')).status, 400);
let cancelled = false;
const page = new Uint8Array(65536);
const oversize = new ReadableStream({
  pull(controller) { controller.enqueue(page); },
  cancel() { cancelled = true; }
});
assert.equal((await upload(oversize)).status, 413);
assert.equal(cancelled, true);
assert.equal(objects.size, 0);

const results = await Promise.all([
  upload('one', {'Content-Length': '3'}),
  upload('second', {'Content-Type': 'video/mp4;codecs=avc1.42E01E'})
]);
const bodies = await Promise.all(results.map(response => response.json()));
assert.ok(bodies.every(body => body.saved));
assert.equal(bodies.filter(body => body.duplicate).length, 1);
assert.deepEqual(bodies[0].video, bodies[1].video);
const retry = await (await upload('replacement')).json();
assert.equal(retry.duplicate, true);
assert.deepEqual(retry.video, bodies[0].video);
const downloaded = await readRecordingVideo(bucket, id, cors);
const text = await downloaded.text();
const isFirst = !bodies[0].duplicate;
assert.equal(text, isFirst ? 'one' : 'second');
assert.deepEqual(retry.video, {mimeType: isFirst ? 'video/webm' : 'video/mp4',
  bytes: text.length, offsetMs: 35, durationMs: 1250});
assert.equal(downloaded.headers.get('Content-Type'), retry.video.mimeType);
assert.equal(downloaded.headers.get('Content-Length'), String(text.length));
assert.equal(downloaded.headers.get('Cache-Control'), 'no-store');
assert.equal(downloaded.headers.get('Access-Control-Allow-Origin'), '*');
const chunked = await (await upload('unknown size', {}, 'another-recording')).json();
assert.equal(chunked.video.bytes, 12);
console.log('Recording video storage checks passed.');
