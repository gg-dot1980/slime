import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';

const preview = spawn(process.execPath, ['scripts/preview.mjs'], {
  env: {...process.env, PORT: '0', HOST: '127.0.0.1'}, stdio: ['ignore', 'pipe', 'inherit']
});
const closed = once(preview, 'close');
try {
  const lines = createInterface({input: preview.stdout});
  const {value} = await lines[Symbol.asyncIterator]().next();
  assert.match(value || '', /^Preview: http:\/\/localhost:\d+$/);
  const origin = value.split(' ').at(-1).replace('localhost', '127.0.0.1');
  const url = origin + '/api/recordings';
  const json = (path, data, from = origin) => fetch(path, {method: 'POST',
    headers: {'Content-Type': 'application/json', Origin: from}, body: JSON.stringify(data)});
  const document = await (await fetch(origin, {headers: {'Sec-Fetch-Dest': 'document'}})).text();
  assert.match(document, /href="\/record\?v=/);
  const frame = await (await fetch(origin, {headers: {'Sec-Fetch-Dest': 'iframe'}})).text();
  assert.doesNotMatch(frame, /href="\/record\?v=/);
  const page = await fetch(origin + '/recording-analysis');
  assert.match(page.headers.get('Content-Security-Policy'), /connect-src 'none'/);
  assert.match(page.headers.get('Content-Security-Policy'), /media-src blob:/);
  assert.equal((await fetch(origin + '/recording-analysis/missing')).status, 404);

  const data = {version: 'v2.22', recorder: '0'.repeat(32), label: 'fixture'};
  assert.equal((await json(url, data, 'http://other.invalid')).status, 403);
  assert.equal((await json(url, data)).status, 400);
  data.consent = {version: 'record-2026-12-01-v3', operations: true,
    publicRun: false, publicName: '', publicVideo: false, video: false, acceptedAt: Date.now()};
  for (const invalid of [{publicRun: 'true'}, {publicRun: true}, {publicName: 'sample'},
    {publicVideo: true}, {publicRun: true, publicName: 'sample', publicVideo: true},
    {version: 'record-2026-12-01-v2'}, {version: 'record-2026-12-01-v1', publicAggregate: true}]) {
    assert.equal((await json(url, {...data, consent: {...data.consent, ...invalid}})).status, 400);
  }
  const published = {...data.consent, publicRun: true, publicName: 'sample', publicVideo: true, video: true};
  assert.equal((await json(url, {...data, consent: published})).status, 200);
  const plain = await (await json(url, data)).json();
  assert.equal((await fetch(url + '/' + plain.id + '/video', {method: 'POST', body: 'test',
    headers: {Origin: origin, 'X-Recording-Token': plain.token}})).status, 403);
  data.consent.video = true;
  const created = await json(url, data);
  assert.equal(created.status, 200);
  const {id, token} = await created.json();
  const run = url + '/' + id;
  const chunk = {token, seq: 0, events: [[0, 'start', data.version], [100, 'end', 'aborted']],
    final: {result: 'aborted', size: 25, eaten: 0, seconds: 0.1}};
  assert.equal((await (await json(run + '/chunks', chunk)).json()).duplicate, false);
  assert.equal((await (await json(run + '/chunks', chunk)).json()).duplicate, true);
  function video(payload, extra = {}) {
    return fetch(run + '/video', {method: 'POST', body: payload, headers: {
      Origin: origin, 'Content-Type': 'video/webm', 'X-Recording-Token': token,
      'X-Recording-Offset-Ms': '10', 'X-Recording-Duration-Ms': '100', ...extra
    }});
  }
  assert.equal((await video('test', {'Content-Type': 'text/plain'})).status, 415);
  assert.equal((await video('test', {'X-Recording-Duration-Ms': '0'})).status, 400);
  assert.equal((await video('test', {'X-Recording-Token': ''})).status, 404);
  const saved = await (await video(new Uint8Array([1, 2, 3, 4]))).json();
  assert.equal(saved.duplicate, false);
  assert.deepEqual(saved.video, {mimeType: 'video/webm', bytes: 4, offsetMs: 10, durationMs: 100});
  const retry = await (await video('different')).json();
  assert.equal(retry.duplicate, true);
  assert.deepEqual(retry.video, saved.video);
  for (const path of [url, run, run + '/video']) {
    assert.equal((await fetch(path)).status, 405);
    assert.equal((await fetch(path, {method: 'HEAD'})).status, 405);
  }
  console.log('Passed recorder entry, local analysis policy, uploads, retries and read restrictions.');
} finally {
  preview.kill();
  await closed;
}
