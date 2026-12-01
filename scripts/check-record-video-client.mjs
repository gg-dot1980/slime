// Requires Playwright, Chromium and FFmpeg. Set CHROMIUM_PATH to use an external browser binary.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { setTimeout as wait } from 'node:timers/promises';

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/lib/chromium/chromium') ? '/usr/bin/chromium' : undefined);
const browser = await chromium.launch({executablePath, args: ['--no-sandbox']});
const origin = 'http://localhost:7843';
const versions = [{version: 'v2.22', current: true}, {version: 'v2.21', current: false}];
const recorder = await readFile(new URL('../src/record.html', import.meta.url), 'utf8');
const games = new Map();
for (const [index, version] of versions.entries()) {
  const path = index ? '../src/game-v2.21.html' : '../src/game.html';
  const html = await readFile(new URL(path, import.meta.url), 'utf8');
  // Trigger the real timeout/end overlay on the next update without a five-minute wait.
  assert.ok(html.includes('if(elapsed>=300)'));
  games.set('/' + version.version, html.replace('if(elapsed>=300)', "if(elapsed>=300 || document.body.hasAttribute('data-test-timeout'))"));
}
const fixtureNickname = 'ExampleNickname';

async function fixture({legacy = false, unsupported = false, portrait = false, webmOnly = false} = {}) {
  const context = await browser.newContext({locale: 'en-US', reducedMotion: 'reduce',
    viewport: portrait ? {width: 400, height: 780} : {width: 1040, height: 680}});
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({legacy, unsupported, webmOnly, fixtureNickname}) => {
    if (webmOnly && window.MediaRecorder) {
      const supported = MediaRecorder.isTypeSupported.bind(MediaRecorder);
      MediaRecorder.isTypeSupported = type => !type.startsWith('video/mp4') && supported(type);
    }
    if (unsupported) Object.defineProperty(window, 'MediaRecorder', {value: undefined});
    if (window !== top) {
      localStorage.setItem('slimeArenaNickname', fixtureNickname);
      return;
    }
    if (legacy) localStorage.setItem('slimeRecorderConsent', '1');
    window.compositedText = new Set();
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      window.compositedText.add(String(text));
      return original.call(this, text, ...args);
    };
  }, {legacy, unsupported, webmOnly, fixtureNickname});
  const records = [], videoAttempts = [];
  const service = {acceptVideo: true};
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (path === '/record' || games.has(path)) return route.fulfill({contentType: 'text/html; charset=utf-8', body: games.get(path) || recorder});
    if (path === '/api/versions') return route.fulfill({json: {versions}});
    if (path === '/api/recordings') {
      const record = {id: randomUUID(), token: randomUUID(), chunks: []};
      record.consent = request.postDataJSON().consent;
      records.push(record);
      assert.ok(!request.postData().includes(fixtureNickname));
      return route.fulfill({json: {id: record.id, token: record.token}});
    }
    const match = /^\/api\/recordings\/([^/]+)\/(chunks|video)$/.exec(path);
    if (match) {
      const record = records.find(r => r.id === match[1]);
      assert.ok(record, 'each upload uses its own allocated recording ID');
      if (match[2] === 'chunks') {
        const chunk = request.postDataJSON();
        assert.equal(chunk.token, record.token);
        assert.ok(!request.postData().includes(fixtureNickname));
        record.chunks[chunk.seq] = chunk;
        return route.fulfill({json: {saved: true}});
      }
      const headers = request.headers(), body = request.postDataBuffer();
      assert.equal(headers['x-recording-token'], record.token);
      assert.match(headers['content-type'], /^video\/(mp4|webm)$/);
      const offset = Number(headers['x-recording-offset-ms']), duration = Number(headers['x-recording-duration-ms']);
      assert.ok(Number.isInteger(offset) && offset >= 0 && offset < 2500);
      assert.ok(Number.isInteger(duration) && duration > 0 && duration < 30000);
      videoAttempts.push({id: record.id, body, offset, duration});
      return service.acceptVideo ? route.fulfill({json: {saved: true}}) : route.fulfill({status: 503, json: {error: 'retry fixture'}});
    }
    return route.fulfill({json: {run: 'fixture'}});
  });
  await page.goto(origin + '/record');
  const game = page.frameLocator('#game');
  await game.locator('#start').waitFor();
  return {context, page, game, records, videoAttempts, service, errors};
}

async function eventually(check, message) {
  for (let i = 0; i < 150; i++) { if (check()) return; await wait(80); }
  assert.fail(message);
}

async function timeoutGame(game) {
  await game.locator('body').evaluate(el => el.setAttribute('data-test-timeout', ''));
}

async function downloadFrom(page, trigger) {
  const downloadPromise = page.waitForEvent('download');
  await trigger.click();
  const download = await downloadPromise;
  assert.equal(await download.failure(), null);
  return download.path();
}

async function eventExport(page) {
  const path = await downloadFrom(page, page.locator('#export'));
  return JSON.parse(await readFile(path, 'utf8')).runs;
}

async function legacyRun() {
  const {page, game, records, videoAttempts, errors, context} = await fixture({legacy: true});
  assert.ok(await page.locator('#consent').isVisible(), 'old consent requires the current notice');
  assert.equal(records.length, 0);
  assert.equal(await page.locator('#publicChoice').isChecked(), false);
  assert.equal(await page.locator('#videoChoice').isChecked(), false);
  await page.locator('#agree').click();
  await game.locator('#start').click();
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.up('ArrowLeft');
  await page.locator('#version').selectOption('v2.21');
  await eventually(() => records[0]?.chunks.some(c => c.final?.result === 'aborted'), 'switch closes the run');
  const [r] = await eventExport(page), types = r.events.map(e => e[1]);
  assert.equal(r.id, records[0].id);
  assert.deepEqual(r.consent, records[0].consent);
  assert.equal(r.result, 'aborted');
  assert.equal(r.consent.publicRun, false);
  assert.equal(r.consent.video, false);
  assert.equal(r.version, 'v2.22');
  assert.ok(types.includes('kd') && types.includes('ku'));
  assert.equal(videoAttempts.length, 0, 'old consent never uploads media');
  assert.deepEqual(errors, []);
  await context.close();
}

async function videoRun() {
  const {page, game, records, videoAttempts, service, errors, context} = await fixture({portrait: true});
  assert.equal(await page.locator('#videoChoice').isChecked(), false);
  await page.locator('#publicChoice').check();
  await page.locator('#agree').click();
  assert.equal(await page.locator('#consent').isVisible(), true);
  assert.equal(records.length, 0);
  assert.equal(await page.locator('#publicVideoChoice').isDisabled(), true);
  await page.locator('#suggestName').click();
  const chosenName = await page.locator('#publicName').inputValue();
  await page.locator('#videoChoice').check();
  assert.equal(await page.locator('#publicVideoChoice').isChecked(), false);
  await page.locator('#agree').click();
  service.acceptVideo = false;
  await game.locator('#start').click();
  const viewport = await game.locator('#world').boundingBox();
  await page.keyboard.down('d');
  await page.keyboard.up('d');
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await game.locator('#pauseButton').click();
  await wait(160);
  await game.locator('#resumeButton').click();
  await game.locator('body').evaluate(() => {
    const event = new Event('deviceorientation');
    Object.assign(event, {beta: 12.34, gamma: -4.56});
    window.dispatchEvent(event);
  });
  const joy = await game.locator('#joy').boundingBox();
  const cx = joy.x + joy.width / 2, cy = joy.y + joy.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + joy.width / 3, cy, {steps: 6});
  await wait(150);
  await page.mouse.up();
  const boost = await game.locator('#boost').boundingBox();
  await page.mouse.move(boost.x + boost.width / 2, boost.y + boost.height / 2);
  await page.mouse.down();
  await wait(150);
  await page.mouse.up();
  await wait(1100);
  await timeoutGame(game);
  await eventually(() => videoAttempts.length && records[0]?.chunks.some(c => c.final?.result === 'timeout'), 'run and media reach server independently');
  const [r] = await eventExport(page);
  assert.equal(r.id, records[0].id);
  const events = r.events;
  assert.deepEqual(events, records[0].chunks.flatMap(c => c.events), 'local export preserves every cloud event');
  assert.ok(events.some(e => e[1] === 'ui' && e[2] === 'start'), 'initial start control is retained');
  for (const type of ['kd','ku','pause','pd','pu','h','v','ctl','rs','end']) assert.ok(events.some(e => e[1] === type), type);
  assert.ok(events.some(e => e[1] === 'pause' && e[2] === 1) && events.some(e => e[1] === 'pause' && e[2] === 0));
  assert.ok(events.some(e => e[1] === 'pd' && e.includes('boost')));
  assert.ok(events.some(e => e[1] === 'v' && e[4] === 1));
  assert.ok(events.some(e => e[1] === 'or' && e[2] === 12.34 && e[3] === -4.56));
  assert.ok(events.some(e => e[1] === 'v' && e[2] > 0.4 && e.includes('j')), 'joystick movement reaches input vectors');
  assert.ok(events.every(e => Number.isInteger(e[0]) && e[0] >= 0 && e[0] <= events.at(-1)[0]), 'every event is on the bounded run clock');
  const down = events.find(e => e[1] === 'kd' && e[2] === 'd'), up = events.find(e => e[1] === 'ku' && e[2] === 'd');
  assert.ok(down && up && up[0] >= down[0], 'matching keyboard edges retain their original order');
  assert.ok(Math.abs(events.at(-1)[0] - (videoAttempts[0].duration + videoAttempts[0].offset)) < 1000);
  const text = await page.evaluate(() => [...window.compositedText].join(' '));
  assert.match(text, /\d:\d{2}/, 'game clock is painted into the recorded canvas');
  assert.match(text, /Game paused/);
  assert.match(text, /Time's up!/);
  assert.match(text, /Size/);
  assert.match(text, /Eaten/);
  assert.match(text, /↗/);
  assert.ok(!text.includes(fixtureNickname), 'private game input is excluded from canvas overlays');
  await page.locator('#recordings').click();
  const videoPath = await downloadFrom(page, page.locator('[data-action="download"]').last());
  assert.ok(videoAttempts[0].body.equals(await readFile(videoPath)), 'download and upload share the same bytes');
  const metadata = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-of','json',videoPath]));
  assert.deepEqual(metadata.streams.map(s => s.codec_type), ['video'], 'file contains exactly one silent video track');
  const stream = metadata.streams[0];
  assert.ok(stream.height > stream.width && Math.abs(stream.width / stream.height - viewport.width / viewport.height) < .025, 'portrait arena proportions are retained');
  const pixels = execFileSync('ffmpeg', ['-v','error','-i',videoPath,'-frames:v','1','-vf','scale=40:40','-pix_fmt','rgb24','-f','rawvideo','-']);
  const colors = new Set();
  for (let i = 0; i + 2 < pixels.length; i += 3) colors.add(pixels.readUIntBE(i, 3));
  assert.ok(colors.size > 80, 'encoded first frame contains the arena and HUD');
  const failedAttempts = videoAttempts.length;
  service.acceptVideo = true;
  await page.locator('[data-action="retry"]').last().click();
  await eventually(() => videoAttempts.length > failedAttempts, 'explicit retry reaches the existing run');
  assert.equal(videoAttempts.at(-1).id, videoAttempts[0].id);
  assert.ok(videoAttempts.at(-1).body.equals(videoAttempts[0].body));
  await page.locator('#closeRuns').click();
  await game.locator('body').evaluate(el => {
    el.removeAttribute('data-test-timeout');
    const world = document.getElementById('world');
    world.tabIndex = -1;
    world.focus();
  });
  await page.keyboard.press('Enter');
  await game.locator('#pauseButton').waitFor();
  await wait(380);
  await page.locator('#version').selectOption('v2.21');
  await eventually(() => records.length === 2 && records[1].chunks.some(c => c.final?.result === 'aborted') &&
    videoAttempts.some(a => a.id === records[1].id), 'version switch finishes media for the second run');
  const exported = await eventExport(page);
  assert.deepEqual(exported.map(item => item.id), records.map(item => item.id));
  assert.ok(exported[1].events.some(e => e[1] === 'kd' && e[2] === 'Enter'), 'keyboard start is retained');
  assert.ok(!exported[1].events.some(e => e[1] === 'pd' && e.includes('boost')), 'inputs stay with their own round');
  assert.deepEqual(errors, []);
  assert.equal(records[0].consent.publicRun, true);
  assert.equal(records[0].consent.publicName, chosenName);
  assert.equal(records[0].consent.publicVideo, false);
  assert.equal(records[0].consent.video, true);
  console.log('Decoded silent ' + stream.codec_name + ' ' + stream.width + '×' + stream.height + ' with ' + events.length + ' synchronized events');
  await context.close();
}

async function fallbackRun() {
  const {page, game, records, videoAttempts, errors, context} = await fixture({legacy: true, webmOnly: true});
  await page.locator('#about').click();
  await page.locator('#videoChoice').check();
  await page.locator('#agree').click();
  await game.locator('#start').click();
  const viewport = await game.locator('#world').boundingBox();
  await wait(500);
  await timeoutGame(game);
  await eventually(() => videoAttempts.length && records[0]?.chunks.some(c => c.final), 'fallback media is uploaded');
  await page.locator('#recordings').click();
  const media = await downloadFrom(page, page.locator('[data-action="download"]').last());
  const info = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-show_format','-of','json',media]));
  assert.match(info.format.format_name, /webm/);
  assert.deepEqual(info.streams.map(s => s.codec_type), ['video']);
  const [v] = info.streams;
  assert.ok(Math.abs(v.width / v.height - viewport.width / viewport.height) < .025, 'landscape arena proportions are retained');
  execFileSync('ffmpeg', ['-v','error','-i',media,'-frames:v','1','-f','null','-']);
  assert.deepEqual(errors, []);
  console.log('Decoded fallback ' + v.codec_name + ' ' + v.width + '×' + v.height);
  await context.close();
}

async function unsupportedRun() {
  const {page, game, records, videoAttempts, errors, context} = await fixture({unsupported: true});
  const choice = page.locator('#videoChoice');
  if (await choice.isEnabled()) await choice.check();
  await page.locator('#agree').click();
  await game.locator('#start').click();
  await timeoutGame(game);
  await eventually(() => records[0]?.chunks.some(c => c.final?.result === 'timeout'), 'events survive unavailable MediaRecorder');
  assert.equal(videoAttempts.length, 0);
  assert.deepEqual(errors, []);
  await context.close();
}

try {
  await legacyRun();
  await videoRun();
  await fallbackRun();
  await unsupportedRun();
  console.log('PASS events-only consent, version change, mobile input, video opt-in, export, timeout, silent download, upload retry, unsupported media.');
} finally {
  await browser.close();
}
