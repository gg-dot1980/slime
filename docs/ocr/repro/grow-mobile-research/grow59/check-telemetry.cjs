// Exercise the exact Grow59 telemetry block after the freshness guard.
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {runInNewContext} = require('node:vm');
const assert = require('node:assert/strict');
const html = readFileSync(process.argv[2] || resolve(__dirname,'ocr-grow59.html'),'utf8');
const a = html.indexOf("  if (d.mapStatus === 'lost') release();");
const b = html.indexOf('  if (d.tracking46',a);
const guard = html.lastIndexOf('if(decisionAgeMs>200)',a);
assert.ok(a>0 && b>a && guard>html.lastIndexOf('function tick(',a) && html.slice(guard,a).includes('return;'));
const declared=html.match(/let sideBound59 = (\{.*?\});/)[0];
const snapshot=html.slice(html.indexOf('window.ocrLabStatus='),html.indexOf('loadVersions();',html.indexOf('window.ocrLabStatus=')));
const ctx={window:{},held:new Set(),active:true,runGameVersion:'v2.22',runStrategy:'grow-23',
  wallScout58:{applied:0,lastWall:null,last:null}};
const apply=runInNewContext(declared+'\n'+snapshot+'\n(d,move,release)=>{'+html.slice(a,b)+'}',ctx);
const view=()=>JSON.parse(JSON.stringify(ctx.window.ocrLabStatus().sideBound59));
let moves=0,releases=0;
const drive=d=>apply(d,()=>{moves++;},()=>{releases++;});
assert.deepEqual(view(),{applied:0,decisions:0,lastCount:0});
drive({mapStatus:'lost',sideBound59Count:2});
assert.deepEqual(view(),{applied:0,decisions:0,lastCount:0});
drive({mapStatus:'visible',sideBound59Count:0});
drive({mapStatus:'visible',sideBound59Count:1});
drive({mapStatus:'visible',sideBound59Count:2});
assert.deepEqual(view(),{applied:2,decisions:3,lastCount:2});
assert.equal(moves,3);assert.equal(releases,1);
console.log('OK: only applied fresh decisions count; lost and ordinary decisions do not.');
