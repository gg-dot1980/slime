import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {runInNewContext, Script} from 'node:vm';
import worker from '../dist/server/index.js';

async function page(path, type = 'text/html') {
  const res = await worker.fetch(new Request(new URL(path, 'https://slime.gameson.cc')), {});
  assert.equal(res.status, 200, path);
  assert.ok(res.headers.get('content-type').includes(type), path);
  return res.text();
}

const data = JSON.parse(await readFile('src/ocr-gui-design/research.json', 'utf8'));
const [index, best, all, gui, catJs, guiJs, grow, claude] = await Promise.all([
  page('/ocr'), page('/ocr-best'), page('/ocr-all'), page('/ocr-gui-design'),
  page('/ocr-all/catalog.js','javascript'), page('/ocr-all/runtime.js','javascript'), page('/ocr-grow'), page('/ocr-claude')
]);
assert.equal(all, gui);
assert.deepEqual([...index.matchAll(/<a\b[^>]*class="enter"[^>]*href="([^"]+)"/g)].map(match => match[1]),
  ['/ocr-grow-fin','/ocr-claude-fin','/ocr-all','/ocr-best','/ocr1','/ocr2','/ocr3','/ocr-test','/ocr-grow','/ocr-claude']);
for (const [name, type, source] of [['catalog.js', 'javascript', catJs], ['runtime.js', 'javascript', guiJs],
  ['style.css', 'text/css', await page('/ocr-all/style.css','text/css')]]) {
  const hash = createHash('sha256').update(source).digest('hex').slice(0,16);
  const path = '/ocr-all/assets/' + hash + '/' + name;
  assert.ok(all.includes(path), 'Missing content-addressed ' + name);
  assert.equal(await page(path, type), source);
}
new Script(guiJs);
const browser = {window: {}};
runInNewContext(catJs, browser);
const catalog = browser.window.OCR_CONSOLE_CATALOG;
const byId = new Map(catalog.history.map(rec => [rec.id, rec]));
assert.equal(byId.size, catalog.history.length);
assert.equal(await page('/ocr-all/grow'), grow);
assert.equal(await page('/ocr-all/claude'), claude);
const maxGrow = Number(catalog.currentGrow.split('-')[1]);
const maxClaude = Math.max(...data.records.filter(row => row.id.startsWith('claude-')).map(row => Number(row.id.slice(7))));
for (let i = 1; i <= maxGrow; i++) assert.ok(byId.has('grow-' + i), 'Missing Grow history ' + i);
const nativeMenu = claude.match(/<select id="strategy">([\s\S]*?)<\/select>/)[1];
const options = [...nativeMenu.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]);
for (const id of options.filter(value => value.startsWith('claude-'))) assert.ok(byId.has(id), 'Missing history ' + id);
const nativeDefault = nativeMenu.match(/<option value="([^"]+)" selected>/)[1];
assert.equal(nativeDefault, 'grow-6', 'standalone Claude retains its upstream default');
for (const family of catalog.families) {
  const latest = catalog.history.find(record => record.family === family.id && (record.strategyValue || record.controllerRoute));
  assert.equal(catalog.latestByFamily[family.id], latest.id);
}
for (const id of ['grow-fin','claude-fin']) {
  const fin = byId.get(id);
  const newer = catalog.history.find(record => record.family === fin.family && /^\w+-\d+$/.test(record.id) &&
    Number(record.id.split('-')[1]) > fin.afterNumber && (record.strategyValue || record.controllerRoute));
  assert.equal(catalog.latestByFamily[fin.family], newer?.id || id);
  const html = await page(fin.controllerRoute);
  assert(html.includes('id="edition"') && html.includes('id="start"') && html.includes('<h1>' + fin.version + '</h1>'));
}
const publicTimes = JSON.parse(await readFile('src/ocr-best-engines/release-times.json', 'utf8'));
const expectedClaude = Object.keys(publicTimes).filter(id => id.startsWith('claude-')).sort((a, b) =>
  Date.parse(publicTimes[b].time) - Date.parse(publicTimes[a].time) || b.localeCompare(a, 'en', {numeric: true}));
const upstreamMenu = (await readFile('src/ocr-claude.html', 'utf8')).match(/<select id="strategy">([\s\S]*?)<\/select>/)[1];
const upstreamValues = [...upstreamMenu.matchAll(/<option value="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual([...options].sort(), upstreamValues.sort());
const references = options.filter(id => !id.startsWith('claude-'));
assert.deepEqual(options, [...expectedClaude.filter(id => id !== 'claude-fin'), ...references]);
assert.deepEqual(Array.from(catalog.claudeMenu, o => o.value), [...expectedClaude, ...references]);
assert.deepEqual(Array.from(catalog.history.filter(row => row.family === 'claude'), row => row.id), expectedClaude);
const rankedClaude = [...best.matchAll(/<tr data-release="(claude-[^"]+)"/g)].map(match => match[1]);
assert.deepEqual(rankedClaude, expectedClaude);
assert.deepEqual(Array.from(catalog.claudeOptions, o => o.value), options);
assert.equal(Math.max(...options.map(o => Number(/^claude-(\d+)$/.exec(o)?.[1] || 0))), maxClaude);
assert.ok(grow.includes('Grow' + maxGrow + ' ·'));
const results = data.records.filter(r => r.confirm);
const qhd = best.slice(best.indexOf('<section aria-labelledby="qhd-title"'),best.indexOf('<section aria-labelledby="fixed-title"'));
assert.match(qhd, /2250 × 1308/);
for (const [index, version] of ['v2.13','v2.22'].entries()) {
  const high = Math.max(...results.map(row => row.confirm[index][0]));
  const card = [...qhd.matchAll(/<article class="card">([\s\S]+?)<\/article>/g)].map(m => m[1]).find(s => s.includes(version));
  const hrefs = [...card.matchAll(/href="([^"]+)"/g)].map(m => new URL(m[1].replaceAll('&amp;','&'),'https://slime.gameson.cc'));
  const expected = results.filter(row => row.confirm[index][0] === high).map(row => row.id).sort();
  assert.deepEqual(hrefs.map(url => url.searchParams.get('release')).sort(), expected);
  assert.ok(hrefs.every(url => url.pathname === '/ocr-all' && url.searchParams.get('game') === version));
  assert.ok(card.includes(high + '/12'));
}
for (const row of data.records) {
  const rec = byId.get(row.id);
  assert.ok(rec.evidenceUrl.endsWith(row.report));
  if (row.confirm) {
    assert.ok(qhd.includes(rec.evidenceUrl) && rec.strategyValue, row.id);
    assert.ok(rec.evidence.includes(row.confirm[0].join('/')) && rec.evidence.includes(row.confirm[1].join('/')));
  }
  if (!row.hash) continue;
  const html = await page(rec.controllerRoute);
  const picker = html.match(/<select id="strategy">([\s\S]*?)<\/select>/)[1];
  assert.ok(picker.includes('value="' + rec.strategyValue + '"'), row.id);
  if (rec.family === 'grow') {
    const frozen = await readFile('src/ocr-' + row.id.replace('-', '') + '.html', 'utf8');
    assert.equal(createHash('sha256').update(frozen).digest('hex'), row.hash, row.id);
    if (row.supportedGameVersions) {
      assert.equal(html, frozen, row.id);
      const response = await worker.fetch(new Request('https://slime.gameson.cc' + rec.controllerRoute), {});
      assert.match(response.headers.get('cache-control'), /no-transform/);
      assert.deepEqual(Array.from(rec.supportedGameVersions), row.supportedGameVersions);
    } else if (row.research) {
      // The hosted status identifies the chosen revision. Compare all scripts including embedded games.
      const expected = frozen.replace(/(已就緒；)Grow\d+( 手機研究候選／)/, '$1' + rec.version + '$2');
      const scripts = source => [...source.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi)].map(match => match[0]);
      assert.ok(scripts(expected).length, row.id);
      assert.deepEqual(scripts(html), scripts(expected), row.id);
    } else {
      assert.equal(html.replace(/<nav aria-label="Grow 研究版">[\s\S]*?<\/nav>/, ''), frozen, row.id);
    }
  } else {
    assert.ok(html.includes('srcdoc') && !html.includes('__GROW_GAMES__'));
    assert.ok(html.includes('claude-' + rec.id.split('-')[1] + ' 實驗版'));
  }
}
for (const path of ['/ocr-best/run/grow15/v2.13','/ocr-best/run/grow16/v2.22','/ocr-best/run/grow46/v2.22','/ocr-best/run/claude11/v2.22','/ocr-best/run/ocr3/v2.13','/ocr-all/test']) await page(path);
console.log('Grow' + maxGrow + ', Claude' + maxClaude + ', ' + catalog.history.length +
  ' history records, ' + results.length + ' comparable confirmations. Index, controls, frozen releases and both rankings passed.');
