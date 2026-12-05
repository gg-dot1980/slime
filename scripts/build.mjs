import {createHash} from 'node:crypto';
import {buildGuiAssets, loadResearch} from './ocr-gui-design.mjs';
import {renderQhd} from './ocr-best-ranking.mjs';
import {buildBestControllers} from './ocr-best-controllers.mjs';
import {makeGrowBundle as makeClaudeBundle} from './claude-games.mjs';
import {hostClaude} from './host-claude.mjs';
import {readFile,readdir,mkdir,writeFile,rm} from 'node:fs/promises';
const html=await readFile('src/game.html','utf8'),current=html.match(/SLIME ARENA · (v[\d.]+)/)[1];
const games={};
for(const file of await readdir('src')){const match=file.match(/^game-(v[\d.]+)\.html$/);if(match)games[match[1]]=await readFile('src/'+file,'utf8');}
games[current]=html;
const versions=Object.keys(games).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true})).map(version=>({version,path:'/'+version,current:version===current}));
const manifest={currentVersion:current,currentPath:'/',versions};
let worker=await readFile('src/worker.js','utf8');
const growFin = await readFile('src/ocr-grow-fin/index.html','utf8');
worker=worker.replace('__GROW_FIN_HTML__',()=>JSON.stringify(growFin));
const claudeFin = await readFile('src/ocr-claude-fin/index.html','utf8');
worker=worker.replace('__CLAUDE_FIN_HTML__',()=>JSON.stringify(claudeFin));
const analysisPage = (await readFile('tools/recording-analysis/index.html', 'utf8')).replace(
  '<!-- hosted-reader-tools -->',
  '<p class="note"><a href="/recording-analysis/client.mjs" download>下載站主匯出工具</a>。匯出時加上 <code>--video-dir videos</code> 可一併儲存影片。</p>'
);
const scripts = [...analysisPage.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
if (scripts.length !== 1) throw Error('Expected one embedded analysis script for CSP');
const analysisHash = createHash('sha256').update(scripts[0][1].replace(/\r\n?/g, '\n')).digest('base64');
worker = worker.replace('__RECORDING_ANALYSIS_SCRIPT_HASH__', () => analysisHash);
const recorderAssets = [
  ['__RECORD_HTML__', 'src/record.html'],
  ['__RECORDING_ANALYSIS_HTML__', 'tools/recording-analysis/index.html'],
  ['__RECORDING_CLIENT_JS__', 'tools/recording-analysis/client.mjs']
];
for (const [placeholder, path] of recorderAssets) {
  const encoded = JSON.stringify(placeholder === '__RECORDING_ANALYSIS_HTML__' ? analysisPage : await readFile(path, 'utf8'));
  worker = worker.replace(placeholder, () => encoded);
}
for (const [marker, path] of [['// @recording-read-auth', 'src/recording-read-auth.js'], ['// @recording-video-store', 'src/recording-video-store.js'], ['// @recorder-api', 'src/recorder-api.js']]) {
  const code = await readFile(path, 'utf8');
  worker = worker.replace(marker, () => code);
}
worker=worker.replace('__SITEMAP_XML__',JSON.stringify(await readFile('src/sitemap.xml','utf8'))).replace('__ROBOTS_TXT__',JSON.stringify(await readFile('src/robots.txt','utf8')));
const grow = await readFile('src/ocr-grow55.html', 'utf8');

const claude=hostClaude(await readFile('src/ocr-claude.html','utf8')).replace('__GROW_GAMES__',JSON.stringify(makeClaudeBundle(games,current)).replaceAll('<','\\u003c'));
worker=worker.replace('__OCR_CLAUDE_HTML__',()=>JSON.stringify(claude));
for(const [token,value] of [['__DEMO_HTML__',await readFile('src/demo.html','utf8')],['__DEMO_VIDEO__',(await readFile('media/slime-demo-v2.mp4')).toString('base64')],['__GAME_HTML__',html],['__GAMES__',games],['__VERSIONS__',manifest],['__CONTROLLER_HTML__',await readFile('src/controller.html','utf8')],['__RELEASE_HTML__',await readFile('src/release.html','utf8')],['__OCR1_HTML__',await readFile('src/ocr1.html','utf8')],['__OCR_HTML__',await readFile('src/ocr.html','utf8')],['__OCR_TEST_HTML__',await readFile('src/ocr-test.html','utf8')],['__OCR3_HTML__',await readFile('src/ocr3.html','utf8')],['__OCR2_HTML__',await readFile('src/ocr2.html','utf8')]])worker=worker.replace(token,JSON.stringify(value));
const research = await loadResearch(grow, claude);
const candidates = research.releases.filter(row => row.research && row.entry.family === 'grow').reverse();
const growNav = '<nav aria-label="Grow 研究版"><strong>Grow 研究版</strong> ' + candidates.map(({entry}) =>
  '<a style="display:inline-block;padding:.3rem" href="/ocr-all?release=' + entry.id + '">' + entry.version + '</a>'
).join(' ') + '</nav>';
worker=worker.replace('__OCR_GROW_HTML__',()=>JSON.stringify(grow.replace('</header>', growNav + '</header>')));
const guiAssets = await buildGuiAssets(research, games, current);
worker = worker.replace('__OCR_GUI_DESIGN_ASSETS__', () => JSON.stringify(guiAssets));
const bestPages = {
  '/ocr-best': (await readFile('src/ocr-best.html', 'utf8')).replace('<!-- QHD results -->', () => renderQhd(research))
    .replace('<!-- Research versions -->', () => 'Grow' + research.currentGrow + '、Claude' + research.currentClaude),
  ...await buildBestControllers(games, current)
};
worker = worker.replace('__OCR_BEST_PAGES__', () => JSON.stringify(bestPages));
await rm('dist',{recursive:true,force:true});await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js',worker);
