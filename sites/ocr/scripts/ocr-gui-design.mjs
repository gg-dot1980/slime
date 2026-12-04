import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {makeGrowBundle} from './claude-games.mjs';
import {hostClaude} from './host-claude.mjs';

import {releaseTimes, claudeOrder} from './ocr-release-times.mjs';

const directory = 'src/ocr-gui-design';
const read = path => readFile(path, 'utf8');
const games = ['v2.13', 'v2.22'];

function nativeChoices(html) {
  const select = html.match(/<select id="strategy">([\s\S]*?)<\/select>/)?.[1];
  if (!select) throw new Error('Missing native OCR strategy menu');
  return Array.from(select.matchAll(/<option value="([^"]+)"[^>]*>([^<]+)<\/option>/g),
    ([, value, label]) => ({value, label}));
}

function evidenceText(record) {
  const text = [];
  for (const [key, label] of [['explore', 'QHD 探索'], ['confirm', 'QHD 獨立確認'], ['mobile', '手機搖桿探索']]) {
    if (record[key]) text.push(label + ' ' + record[key].map(([wins, total], i) =>
      games[i] + ' 過關 ' + wins + '/' + total).join('、') + '。');
  }
  if (record.explore && !record.confirm) text.push('尚無獨立確認成績。');
  if (record.note) text.push(record.note);
  return text.join(' ');
}

export async function loadResearch(growHtml, claudeHtml) {
  const {refs, records} = JSON.parse(await read(directory + '/research.json'));
  const growOptions = nativeChoices(growHtml);
  const currentGrow = Number(growOptions.map(option => option.label.match(/^Grow(\d+)\b/i)?.[1] || 0).sort((a,b) => b-a)[0]);
  const claudeOptions = nativeChoices(claudeHtml);
  const currentClaude = Math.max(...claudeOptions.map(option => Number(/^claude-(\d+)$/.exec(option.value)?.[1] || 0)));
  const seen = new Set();
  const releases = records.map(record => {
    if (seen.has(record.id) || !/^(grow|claude)-\d+$/.test(record.id)) throw new Error('Invalid release ' + record.id);
    seen.add(record.id);
    const [family, number] = record.id.split('-');
    const name = (family === 'grow' ? 'Grow' : 'Claude') + number;
    const base = 'https://github.com/gg-dot1980/slime/blob/' + (record.reportRef || refs[family]) + '/';
    const folder = record.research ? 'docs/ocr/repro/' + record.report.split('/').slice(0, -1).join('/') : 'docs/ocr/repro/' + record.id + (family === 'grow' ? '-public' : '');
    const reportUrl = base + 'docs/ocr/repro/' + record.report;
    const entry = {id: record.id, family, version: name, evidenceUrl: reportUrl, evidence: evidenceText(record)};
    if (record.title) {
      entry.title = record.title;
      entry.label = name + ' · ' + record.title;
      entry.description = record.description || record.title;
      entry.url = record.research || record.report.endsWith('freeze.json') ? reportUrl : base + folder + '/README.md';
      entry.archiveUrl = base.replace('/blob/', '/tree/') + folder;
      const sourceBase = record.sourceRef ? 'https://github.com/gg-dot1980/slime/blob/' + record.sourceRef + '/' : base;
      entry.sourceUrl = sourceBase + (record.sourcePath || (family === 'grow' ? folder + '/ocr-grow' + number + '.html' :
        record.report.endsWith('freeze.json') ? 'src/ocr-claude.html' : 'strategies/claude/' + record.id + '.html'));
    }
    if (family === 'claude') {
      if (!claudeOptions.some(option => option.value === record.id)) throw new Error('Missing native strategy ' + record.id);
      entry.strategyValue = record.id;
      if (record.hash) entry.controllerRoute = '/ocr-all/claude' + number;
    } else if (record.hash) {
      entry.strategyValue = record.strategyOption || 'grow-23';
      if (record.supportedGameVersions) entry.supportedGameVersions = record.supportedGameVersions;
      entry.controllerRoute = Number(number) === currentGrow ? '/ocr-all/grow' : '/ocr-all/grow' + number;
    }
    for (const [key, count] of [['explore',4], ['confirm',12], ['mobile',4]]) {
      if (!record[key]) continue;
      if (record[key].length !== games.length || record[key].some(([wins, total]) =>
        total !== count || !Number.isInteger(wins) || wins < 0 || wins > total)) throw new Error('Invalid ' + key + ' ' + record.id);
    }
    return {...record, entry};
  });
  for (const [family, number] of [['grow', currentGrow], ['claude', currentClaude]]) {
    if (!seen.has(family + '-' + number)) throw new Error('Add the current ' + family + ' release and its published evidence to research.json');
  }
  const claudeIds = claudeOptions.filter(option => option.value.startsWith('claude-')).map(option => option.value);
  claudeIds.push('claude-fin');
  for (const id of claudeIds) {
    if (!releaseTimes[id]?.time) throw new Error('Missing first public Claude release time for ' + id);
  }
  return {releases, currentGrow, currentClaude, growOptions, claudeOptions, claudeIds: claudeIds.sort(claudeOrder)};
}

export async function buildGuiAssets(research, gameFiles, current) {
  const assets = [['test', ['text/html', await read(directory + '/test.html')]]];
  let index = await read(directory + '/index.html');
  const payload = {...research, releases: research.releases.map(record => record.entry)};
  for (const [file, type] of [['style.css', 'text/css'], ['catalog.js', 'text/javascript'], ['runtime.js', 'text/javascript']]) {
    let body = await read(directory + '/' + file);
    if (file === 'catalog.js') body = body.replace('__OCR_RESEARCH__', () => JSON.stringify(payload));
    const digest = createHash('sha256').update(body).digest('hex').slice(0,16);
    const revision = 'assets/' + digest + '/' + file;
    assets.push([file, [type, body]], [revision, file]);
    index = index.replace('/ocr-all/' + file, '/ocr-all/' + revision);
  }
  assets.push(['', ['text/html', index]]);
  for (const {hash, entry, research: isResearch, fixedGame} of research.releases.filter(record => record.hash)) {
    const isGrow = entry.family === 'grow';
    const slug = entry.id.replace('-', '');
    const path = (isGrow ? 'src/ocr-' : directory + '/') + slug + '.html';
    const raw = await read(path);
    if (createHash('sha256').update(raw).digest('hex') !== hash) throw new Error('Frozen controller mismatch ' + path);
    const controller = fixedGame ? raw.replace('<footer>', '<div hidden><select id="strategy"><option value="' + entry.strategyValue + '" selected>' + entry.version + '</option></select><select id="gameChoice" hidden><option value="/' + fixedGame + '">' + fixedGame + '</option></select></div><footer>') : raw;
    if (!nativeChoices(controller).some(option => option.value === entry.strategyValue)) throw new Error('Missing frozen option ' + entry.id);
    if (entry.controllerRoute === '/ocr-all/grow') continue;
    let page = controller;
    if (isGrow && isResearch && !entry.supportedGameVersions) {
      const displayed = raw.match(/<h1>(Grow\d+ · [^<]+)<\/h1>/)?.[1];
      if (!displayed) throw new Error('Missing Grow heading ' + entry.id);
      const label = entry.version + ' · ' + entry.title;
      page = controller.replaceAll(displayed, label)
        .replace(/OCR Grow \d+<\/strong>/, 'OCR ' + entry.version + '</strong>')
        .replace(/Grow\d+ 手機研究候選／/, entry.version + ' 手機研究候選／');
      if (!label.startsWith(displayed)) page = page.replace(/(<h1>[^<]+<\/h1>)<p>[^<]*<\/p>/, '$1');
    }
    const html = isGrow ? page : hostClaude(raw, {sortMenu: false}).replace('__GROW_GAMES__', () =>
      JSON.stringify(makeGrowBundle(gameFiles,current)).replaceAll('<', '\\u003c'));
    assets.push([slug, ['text/html', html]]);
  }
  return assets;
}
