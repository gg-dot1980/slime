import {createHash} from 'node:crypto';
import {readFile,readdir,mkdir,writeFile,cp,rm} from 'node:fs/promises';
const html=await readFile('src/game.html','utf8'),current=html.match(/SLIME ARENA · (v[\d.]+)/)[1];
const games={};
for(const file of await readdir('src')){const match=file.match(/^game-(v[\d.]+)\.html$/);if(match)games[match[1]]=await readFile('src/'+file,'utf8');}
games[current]=html;
const versions=Object.keys(games).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true})).map(version=>({version,path:'/'+version,current:version===current}));
const manifest={currentVersion:current,currentPath:'/',versions};
const readText = path => readFile(path, 'utf8');
const analysis = await readText('tools/recording-analysis/index.html');
const embeddedScripts = [...analysis.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
if (embeddedScripts.length !== 1) throw Error('Expected one embedded analysis script');
const scriptHash = createHash('sha256').update(embeddedScripts[0][1].replace(/\r\n?/g, '\n')).digest('base64');
const content = {
  __RECORDING_ANALYSIS_HTML__: analysis,
  __RECORDING_ANALYSIS_CSP__: `default-src 'none'; script-src 'sha256-${scriptHash}'; style-src 'unsafe-inline'; connect-src 'none'; media-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  __RECORD_HTML__: await readText('src/record.html'),
  __GAME_HTML__: html,
  __GAMES__: games,
  __VERSIONS__: manifest,
  __CONTROLLER_HTML__: await readText('src/controller.html'),
  __RELEASE_HTML__: await readText('src/release.html'),
  __OCR1_HTML__: await readText('src/ocr1.html'),
  __OCR_HTML__: await readText('src/ocr.html'),
  __OCR_TEST_HTML__: await readText('src/ocr-test.html'),
  __OCR3_HTML__: await readText('src/ocr3.html'),
  __OCR2_HTML__: await readText('src/ocr2.html')
};

// Insert only into the original Worker template. Native source can contain
// dollar replacement patterns and strings that resemble other placeholders.
let template = await readText('src/worker.js');
for (const file of ['recording-video-store', 'recorder-api']) {
  const marker = '// @' + file;
  if (template.split(marker).length !== 2) throw Error('Missing or repeated Worker marker ' + marker);
  const source = await readText('src/' + file + '.js');
  if (/__[A-Z][A-Z0-9_]*__/.test(source)) throw Error('Unexpected Worker placeholder in ' + file);
  template = template.replace(marker, () => source);
}
const used = new Set();
const worker = template.replace(/__[A-Z][A-Z0-9_]*__/g, token => {
  if (!Object.hasOwn(content, token)) throw Error('Unknown Worker placeholder: ' + token);
  used.add(token);
  return JSON.stringify(content[token]);
});
for (const token of Object.keys(content)) {
  if (!used.has(token)) throw Error('Missing Worker placeholder: ' + token);
}

await rm('dist',{recursive:true,force:true});await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js',worker);
await cp('.openai/hosting.json','dist/.openai/hosting.json');
