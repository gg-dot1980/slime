import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { otherBestControllers } from '../src/ocr-best-engines/other-controllers.mjs';

// Frozen pages from gg-dot1980/slime, d2f427aa5b53bae577bbca1cce0dfe8137e0bd2a.
// Grow15/16 retain their original embedded, fixed-canvas games. Grow46 uses
// the versioned same-origin game and measures the native responsive canvas.
const sources = [
  {
    name: 'Grow15', key: 'grow-15', games: ['v2.13', 'v2.22'],
    path: 'src/ocr-best-engines/grow15.html',
    sha256: 'bbb5ce95c2b80ee406c3b9256ac80134140dc54764a2643048b46a4f087895ba',
    description: '以亮斑估計 NPC 的中心與半徑，畫布固定為 2000×1163。'
  },
  {
    name: 'Grow16', key: 'grow-16', games: ['v2.22'],
    path: 'src/ocr-best-engines/grow16.html',
    sha256: '60aa5a7174de315f0e73d5a8737f62fb52e7cafdf08a5c06ea31fba378fba72b',
    description: '體型未達 186 時，將已確認的紅色 NPC 尺寸上界設為 200。畫布固定為 2000×1163。'
  },
  {
    name: 'Grow46', key: 'grow-23', games: ['v2.13', 'v2.22'],
    path: 'src/ocr-grow46.html',
    sha256: '2d1e128ecd0efd976a3578158f62ea2d1875105bd4f77d247dcf4c90ca5b87aa'
  }
];

const nativeGameHashes = {
  'v2.13': '94944ef137412e93817754791c64cf7803a94f25222a8922fe8aa6936ea46d97',
  'v2.22': 'd0349b70c0be4666142f0ed880adb1b1636bcd6d7bf32a13d0d90246899c6d14'
};

function hash(text) {
  return createHash('sha256').update(text).digest('hex');
}

function fixedCanvasPreset(html, version) {
  const literal = /^const growGames=(.+);$/m;
  const bundle = JSON.parse(html.match(literal)[1]);
  const path = '/' + version;
  const entry = bundle.entries[path];
  if (entry?.version !== version) throw new Error('Missing frozen game ' + version);
  const selected = { entries: { [path]: entry }, options: [{ label: version, value: path }] };
  const serialized = JSON.stringify(selected).replaceAll('<', '\\u003c');
  return html.replace(literal, () => 'const growGames=' + serialized + ';')
    .replace(/gameChoice\.value='\/v2\.\d+';/, () => `gameChoice.value='${path}';`)
    .replace('<script src="/lab/harness.js"></script>', '')
    .replace('<label for="viewScale">遊戲視野</label>', '')
    .replace('共用辨識 test-033；各版原規則隔離副本。只讀畫面及可見 HUD，不寫排行榜。A/B 並非勝率驗收。',
      '控制器讀取遊戲畫面與可見 HUD，這個實驗副本停用排行榜。');
}

function nativeCanvasPreset(html, version, games) {
  if (hash(games[version]) !== nativeGameHashes[version]) {
    throw new Error('Historical Grow46 game changed: ' + version);
  }
  const path = '/' + version;
  // Keep loadGrowGame's version check, native event listeners and fixed URL.
  // A preset already has its game, so the all-version menu needs no API call.
  return html.replace("<select id=\"gameChoice\"></select>",
    () => `<select id="gameChoice"><option selected value="${path}">${version}</option></select>`)
    .replace("let versions=new Map([['/v2.13','v2.13']]);",
      () => `const versions=new Map([['${path}','${version}']]);`)
    .replace(/async function loadVersions\(\)\{[\s\S]+?\n\}\ngameChoice\.onchange/, 'gameChoice.onchange')
    .replace(';loadVersions();', ';loadGrowGame();')
    .replace('共用辨識 test-033；使用同網域原遊戲 iframe。只讀畫面及可見 HUD；原遊戲可能提交排行榜，批次測試須在隔離環境執行。A/B 並非勝率驗收。',
      '控制器讀取原遊戲的畫面及可見 HUD。原遊戲沿用站內排行榜設定。')
    .replace('保持頁面前景。Grow-23 不送出', '保持頁面前景。Grow46 不送出');
}

function preparePreset(html, source, version, games) {
  const title = source.name + ' · ' + version;
  const header = '<header class="test-banner"><a href="/ocr-best">← 返回策略推薦</a></header>';
  let page = html.replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(/<header class="test-banner">[\s\S]*?<\/header>/, () => header)
    .replace(/<select id="strategy">[\s\S]*?<\/select>/, () =>
      `<select id="strategy"><option selected value="${source.key}">${source.name}</option></select>`)
    .replace(/<p id="gameVersion" class="muted">[^<]*<\/p>/,
      () => `<p id="gameVersion" class="muted">正在載入 ${version}</p>`)
    .replace(/已就緒；(?:B grow-12／A test-026|Grow46 候選／Grow-12 舊基線)/, () => ' 已就緒 · ' + source.name);
  if (source.description) {
    page = page.replace(/(<h1>[^<]*<\/h1>)<p>[^<]*<\/p>/, (_, heading) =>
      heading + '<p>' + source.description + '</p>');
    return fixedCanvasPreset(page, version);
  }
  return nativeCanvasPreset(page, version, games);
}

export async function buildBestControllers(games, current) {
  const pages = await otherBestControllers(games, current);
  for (const source of sources) {
    const html = await readFile(source.path, 'utf8');
    if (hash(html) !== source.sha256) throw new Error('Historical OCR controller changed: ' + source.path);
    for (const version of source.games) {
      const route = '/ocr-best/run/' + source.name.toLowerCase() + '/' + version;
      pages[route] = preparePreset(html, source, version, games);
    }
  }
  return pages;
}
