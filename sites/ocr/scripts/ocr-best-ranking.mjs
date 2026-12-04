import {readFileSync} from 'node:fs';

const releaseTimes = JSON.parse(readFileSync(new URL('../src/ocr-best-engines/release-times.json', import.meta.url)));
const chronology = (a, b) => (releaseTimes[b]?.time || '').localeCompare(releaseTimes[a]?.time || '') ||
  (b === 'ocr2' ? 'ocr2-v5' : b).localeCompare(a === 'ocr2' ? 'ocr2-v5' : a, 'en', {numeric: true});
function dateLabel(id) {
  const date = releaseTimes[id]?.time;
  return date ? '<time datetime="' + date + '">' + date.slice(0,10) + '</time>' : '日期待核實';
}

const acceptance = [
  ['grow-79',20,12,'ocr4-grow79-qhd-20261204/FINAL.md'],
  ['grow-78',21,10,'ocr4-grow78-qhd-20261203/FINAL.md'],
  ['grow-77',23,8,'ocr4-grow77-qhd-20261203/FINAL.md'],
  ['grow-75',21,13,'ocr4-grow75-qhd-20261203/FINAL.md'],
  ['claude-55',15,12,'ocr4-claude55-acceptance/evidence.json']
];
const acceptanceBase = 'https://github.com/gg-dot1980/slime/blob/db7b64e61a42aef408f9a0c0ea26586c5a27b29f/docs/ocr/repro/';
function renderAcceptance(rows) {
  const byId = new Map(rows.map(row => [row.id,row]));
  const scores = acceptance.map(([id,v213,v222,report]) => ({row:byId.get(id),wins:[v213,v222],report}))
    .sort((a,b) => chronology(a.row.id,b.row.id));
  const comparable = scores.filter(score => score.row.entry.family === 'grow');
  const leaders = versions.map((version,i) => {
    const best = Math.max(...comparable.map(score => score.wins[i]));
    const tied = comparable.filter(score => score.wins[i] === best);
    return '<article class="card"><p class="game">' + version + '</p><h3>' +
      tied.map(score => score.row.entry.version).join('、') + '</h3><p class="score">' + formatScore([best,30]) +
      '</p><div class="actions">' + tied.map(score => entryLink(score.row,version)).join('　') + '</div></article>';
  }).join('');
  const table = scores.map(({row,wins,report}) => '<tr><th scope="row"><a href="' + acceptanceBase + report +
    '">' + row.entry.version + '</a><span class="sub">' + dateLabel(row.id) + '</span></th>' +
    wins.map((val,i) => '<td>' + formatScore([val,30]) + '　' + entryLink(row,versions[i]) + '</td>').join('') + '</tr>').join('');
  return '<section aria-labelledby="acceptance-title"><div class="section-head"><div><h2 id="acceptance-title">桌機 QHD · 每版 30 局驗收</h2>' +
    '<p>Grow 批次使用原生結算收據與小數秒，每版 30 局有效自然對局，時限 150 遊戲秒。</p></div></div><div class="cards">' +
    leaders + '</div><details class="sources"><summary>各策略成績與原始報告</summary><div class="sheet"><table><thead><tr>' +
    '<th scope="col">策略</th><th scope="col">v2.13</th><th scope="col">v2.22</th></tr></thead><tbody>' +
    table + '</tbody></table></div><p>Claude55 另依其驗收規約，以可見結算及整數遊戲秒記錄。表中列為參考，最佳策略卡採用 Grow 同規約批次。</p></details></section>';
}

function timeline(rows) {
  const entries = new Map();
  for (const row of rows.filter(row => row.mobile || row.confirm || row.explore || row.id === 'claude-55')) {
    const {id, version, evidenceUrl, strategyValue} = row.entry;
    const links = [];
    if (strategyValue) links.push('<a href="/ocr-all?release=' + id + '">開啟策略</a>');
    links.push('<a href="' + (row.mobileReport || evidenceUrl) + '">實測紀錄</a>');
    entries.set(id, [version,links.join('　')]);
  }
  const extras = {
    'claude-fin':['Claude Fin','/ocr-claude-fin'], 'grow-fin':['Grow Fin','/ocr-grow-fin'],
    'timing-2':['OCR Test timing-2','/ocr-test'],
    'grow-15':['Grow15','/ocr-best/run/grow15/v2.13'], 'grow-16':['Grow16','/ocr-best/run/grow16/v2.22'],
    'grow-18':['Grow18','#early-grow'], 'grow-22':['Grow22','#early-grow'], 'grow-23':['Grow23','#early-grow'],
    'grow-39':['Grow39','#early-grow'], 'ocr3':['OCR3 v3','/ocr3'],
    'claude-11':['Claude11','/ocr-best/run/claude11/v2.22'], 'ocr1':['OCR1 v86','/ocr1'],
    'ocr2':['OCR2 v5','/ocr2'], 'ocr2-v3':['OCR2 v3','#legacy-ocr']
  };
  for (const n of [23,24,25,26]) extras['test-0' + n] = ['OCR Test test-0' + n,'#test-sources'];
  for (const n of [1,2,3,4]) extras['claude-' + n] = ['Claude' + n, '/ocr-all?release=claude-' + n];
  for (const [id,,,report] of acceptance) {
    const row = rows.find(row => row.id === id);
    entries.set(id,[row.entry.version,'<a href="/ocr-all?release=' + id + '">開啟策略</a>　<a href="' +
      acceptanceBase + report + '">驗收紀錄</a>']);
  }
  for (const [id,[name,href]] of Object.entries(extras)) {
    entries.set(id,[name,'<a href="' + href + '">' + (href.startsWith('#') ? '查看紀錄' : '開啟策略') + '</a>']);
  }
  const seenFamilies = new Set();
  const list = [...entries.keys()].sort(chronology).map(id => {
    const [name,links] = entries.get(id);
    const date = releaseTimes[id] ? '<a href="https://github.com/gg-dot1980/slime/commit/' +
      releaseTimes[id].commit + '">' + dateLabel(id) + '</a>' : dateLabel(id);
    const family = id === 'timing-2' ? 'test' : id.split('-')[0];
    const latest = !seenFamilies.has(family);
    seenFamilies.add(family);
    return '<tr data-release="' + id + '" data-latest="' + latest + '"><th scope="row">' + name + '</th><td>' + date + '</td><td>' + links + '</td></tr>';
  }).join('');
  return '<details class="chronology" id="strategy-timeline" open><summary>全部策略（' + entries.size +
    '） · 由新到舊</summary><p>收錄本頁列有成績或驗證狀態的策略。點選台灣日期可查看首次公開提交。</p>' +
    '<input type="checkbox" id="latest-only" checked aria-controls="release-table"> <label for="latest-only">只顯示各系列最新版</label>' +
    '<div class="sheet"><table id="release-table"><thead><tr><th scope="col">策略</th><th scope="col">公開日期</th><th scope="col">入口</th></tr></thead><tbody>' + list + '</tbody></table></div></details>';
}
const versions = ['v2.13', 'v2.22'];

function winners(rows, stage, gameIndex) {
  const eligible = rows.filter(row => row[stage]);
  if (!eligible.length) return [];
  const wins = Math.max(...eligible.map(row => row[stage][gameIndex][0]));
  return eligible.filter(row => row[stage][gameIndex][0] === wins);
}

function entryLink(row, version) {
  const {id, version: name, strategyValue, evidenceUrl} = row.entry;
  return strategyValue
    ? '<a class="run" href="/ocr-all?release=' + id + '&amp;game=' + version + '">開啟 ' + name + '</a>'
    : '<a class="run" href="' + evidenceUrl + '">' + name + ' 紀錄</a>';
}

function formatScore([wins, total]) {
  return wins + '/' + total + '（' + (100 * wins / total).toLocaleString('zh-TW', {maximumFractionDigits: 1}) + '%）';
}

export function renderQhd(research) {
  const rows = [...research.releases].sort((a,b) => chronology(a.id,b.id));
  const confirmed = rows.filter(row => row.confirm);
  const dual = confirmed.filter(row => row.confirm.every(([wins, total]) => wins * 2 >= total));
  const cards = versions.map((version, i) => {
    const best = winners(confirmed, 'confirm', i);
    const [wins, total] = best[0].confirm[i];
    const names = best.map(row => row.entry.version).join('、');
    const links = best.map(row => entryLink(row, version)).join('　');
    const percent = (100 * wins / total).toLocaleString('zh-TW', {maximumFractionDigits: 1});
    return '<article class="card"><p class="game">' + version + '</p><h3>' + names +
      (best.length > 1 ? ' 並列' : '') + '</h3><p class="score"><strong>' + percent + '%</strong><span>' +
      (best.length > 1 ? '各 ' : '') + wins + '/' + total + ' 局過關</span></p><div class="actions">' + links + '</div></article>';
  }).join('');
  const compared = confirmed.map(row => '<tr><th scope="row"><a href="' + row.entry.evidenceUrl + '">' +
    row.entry.version + '</a><span class="sub">' + dateLabel(row.id) + '</span></th>' + row.confirm.map((score,i) => '<td>' + formatScore(score) + '　' +
    entryLink(row, versions[i]) + (row.id === 'claude-47' && i === 1 ? '<small class="sub">另批確認 4/12，首批含 2 局中止。</small>' : '') + '</td>').join('') + '</tr>').join('');
  const explore = versions.map((v,i) => {
    const leaders = winners(rows, 'explore', i);
    return '<p>' + v + ' 的最高探索紀錄為 ' + formatScore(leaders[0].explore[i]) + '，由 ' +
      leaders.map(row => '<a href="' + row.entry.evidenceUrl + '">' + row.entry.version + '</a>').join('、') + ' 取得。</p>';
  }).join('');
  const both = dual.length ? dual.map(row => row.entry.version + ' 在兩版各 ' + row.confirm.map(formatScore).join('、'))
    .join('。') + '，達到兩版各 6/12 的門檻。' : '兩版各 6/12 的目標仍在驗證。';
  const mobile = rows.filter(row => row.mobile);
  const touch = versions.map((v,i) => {
    const best = winners(mobile, 'mobile', i);
    if (!best.length) return '';
    return '<p>' + v + (best[0].mobile[i][0] === 0 ? ' 的 ' + best.length + ' 個已測策略各為 0/4。' :
      ' 最高為 ' + best.map(row => '<a href="/ocr-all?release=' + row.id + '&amp;game=' + v + '">' + row.entry.version + '</a>').join('、') + '，' + formatScore(best[0].mobile[i]) + '。') + '</p>';
  }).join('');
  return timeline(rows) + renderAcceptance(rows) + '<section aria-labelledby="qhd-title"><div class="section-head"><div><h2 id="qhd-title">QHD 寬畫面最佳策略</h2>' +
    '<p>2560 × 1440 視窗，2250 × 1308 畫布。每版獨立確認 12 局，150 遊戲秒內達體型 200 並成功結算。</p>' +
    '<p>' + both + '</p></div></div><div class="cards">' + cards + '</div>' +
    '<details class="sources"><summary>查看各策略的獨立確認與來源</summary><div class="sheet"><table>' +
    '<thead><tr><th scope="col">策略與實測來源</th><th scope="col">v2.13</th><th scope="col">v2.22</th></tr></thead>' +
    '<tbody>' + compared + '</tbody></table></div><p>Claude55 的 v2.13 獨立確認為 6/12。v2.22 沿用 Claude49 的同一路徑，未另開確認批次。<a href="https://github.com/gg-dot1980/slime/blob/2c394228b1c07c70214e22c75bb2b86bc7ef3088/docs/ocr/repro/claude-55/README.md">原始紀錄</a></p></details>' +
    '<details class="sources"><summary>查看 QHD 四局探索</summary>' + explore + '</details>' +
    (touch ? '<details class="sources"><summary>查看手機搖桿四局探索</summary><p>402 × 753 觸控模擬視窗，384 × 467 遊戲畫布。</p>' + touch +
      '<p>Grow74 的 v2.13 和 Grow76 的 v2.22 各有 1 局結局未知，保留在原開局分母。</p><div class="links">' +
      mobile.filter(row => row.mobileReport).map(row => '<a href="' + row.mobileReport + '">' + row.entry.version + ' 開局與結算</a>').join('') + '</div></details>' : '') +
    '</section>';
}
