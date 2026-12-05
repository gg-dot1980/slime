import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {isolateGrowGame} from '../../scripts/claude-games.mjs';

// The Claude11 phase1-minimap trial was built from gg-dot1980/slime@dcd55dd.
// The OCR3 v3 release is gg-dot1980/slime@15f077f. Pin their original blobs
// before configuring the game and the controls on these two launch pages.
async function controllerSource(path, blob) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const header = 'blob ' + Buffer.byteLength(source) + '\0';
  if (createHash('sha1').update(header).update(source).digest('hex') !== blob) {
    throw Error('Unexpected upstream controller source: ' + path);
  }
  return source;
}

function claude11(source, game) {
  const version = 'v2.22';
  const path = '/' + version;
  const bundle = {entries: {[path]: {version, html: isolateGrowGame(game, version)}},
    options: [{value: path, label: version}]};
  return source
    .replace('<title>OCR Claude 靜態測試</title>', '<title>Claude11 · v2.22</title>')
    .replace(/<header class="test-banner">[\s\S]*?<\/header>/, '')
    .replace(/<h1>先吃得到，再長大<\/h1><p>[\s\S]*?<\/p>/,
      '<a href="/ocr-best">返回勝率比較</a><h1>Claude11 · v2.22</h1><p>遭遇多個大型 NPC 時，優先選擇較安全的逃離方向。</p>')
    .replace('v2.13 不送榜實驗遊戲', 'v2.22 不送榜實驗遊戲')
    .replace('<select id="gameChoice">', '<select id="gameChoice" disabled>')
    .replace('預設 v2.13；切換會停止並清空本局。', '正在載入 v2.22')
    .replace(/<select id="strategy">[\s\S]*?<\/select><p class="muted">[\s\S]*?<\/p>/,
      '<select id="strategy" disabled><option value="claude-11" selected>Claude11</option></select>')
    .replace(/<section class="experiment" id="grow-6">[\s\S]*?(?=<script>)/, '')
    .replace("gameChoice.value='/v2.13'", "gameChoice.value='/v2.22'")
    .replace('已就緒；B grow-6／A test-026', '已就緒 · Claude11')
    .replace('__GROW_GAMES__', () => JSON.stringify(bundle).replaceAll('<', '\\u003c'));
}

function ocr3(source, game) {
  // The native planner reads the iframe src path for its v2.13 split rule.
  // Keep that path, while serving the isolated v2.13 document through srcdoc.
  const document = isolateGrowGame(game, 'v2.13');
  const srcdoc = document.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return source
    .replace('<title>OCR3 成長路徑控制</title>', '<title>OCR3 v3 · v2.13</title>')
    .replace('<iframe id="game" src="/v2.13" title="Slime">',
      () => '<iframe id="game" src="/v2.13" title="v2.13 不送榜遊戲" srcdoc="' + srcdoc + '">')
    .replace('<a class="back" href="/ocr">所有 OCR</a>', '<a class="back" href="/ocr-best">返回勝率比較</a>')
    .replace(/<div class="url-picker">[\s\S]*?<\/div>/,
      '<div class="url-picker"><label for="gameChoice">遊戲版本</label><select id="gameChoice" disabled><option value="/v2.13" selected>v2.13</option></select></div>')
    .replace(/const gameChoice=\$\('gameChoice'\),customUrl=[\s\S]*?(?=game.onload=)/, '')
    .replace(/async function loadGameVersions\(\)\{[\s\S]*?(?=function setViewport\(\))/, '')
    .replace('setViewport();loadGameVersions();', 'setViewport();');
}

export async function otherBestControllers(games, current) {
  if (!games[current] || !games['v2.22'] || !games['v2.13']) {
    throw Error('Missing game source for OCR Best presets');
  }
  const [claudeSource, ocr3Source] = await Promise.all([
    controllerSource('./claude11.html', '3f4d74d26d7d91bb9f9edccfb24c2d21f378fe0c'),
    controllerSource('../ocr3.html', '50411573946f05dd4bb556d72a6721e3dcb75f3b')
  ]);
  return {
    '/ocr-best/run/claude11/v2.22': claude11(claudeSource, games['v2.22']),
    '/ocr-best/run/ocr3/v2.13': ocr3(ocr3Source, games['v2.13'])
  };
}
