import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const base = 'https://slime.gameson.cc';
const page = await worker.fetch(new Request(base + '/ocr-best'), {});
assert.equal(page.status, 200);
const html = await page.text();
const timeline = html.match(/<details class="chronology"[\s\S]*?<\/details>/)?.[0];
assert.match(timeline, /id="latest-only" checked/);
assert.match(html, /#latest-only:checked ~ .sheet tr\[data-latest="false"\]/);
const rows = [...timeline.matchAll(/<tr data-release="([^"]+)" data-latest="(true|false)">([\s\S]*?)<\/tr>/g)];
const defaults = rows.filter(row => row[2] === 'true').map(row => row[1]);
assert.deepEqual(defaults.sort(), ['claude-fin','grow-fin','ocr1','ocr2','ocr3','timing-2']);
const times = rows.map(row => {
  const time = row[3].match(/datetime="([^"]+)"/)?.[1];
  if (!time) assert.ok(row[3].includes('日期待核實'));
  return time ? Date.parse(time) : -Infinity;
});
assert.deepEqual(times, [...times].sort((a,b) => b-a));
assert.equal(rows.length, new Set(rows.map(row=>row[1])).size);
for (const match of timeline.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes('id="' + match[1] + '"'));
const acceptance = html.match(/<section aria-labelledby="acceptance-title">([\s\S]*?)<\/section>/)[1];
assert.match(acceptance, /<h3>Grow77<\/h3>[\s\S]*?23\/30/);
assert.match(acceptance, /<h3>Grow75<\/h3>[\s\S]*?13\/30/);
assert.match(html, /<h3>Claude49、Grow55 並列<\/h3>/);
assert.match(html, /Grow76<\/a>，1\/4（25%）/);
console.log('PASS /ocr-best, ' + rows.length + ' dated strategies, six series defaults and separate cohort winners.');
