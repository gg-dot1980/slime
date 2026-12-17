import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import site from '../../../../dist/server/index.js';
const cfg=JSON.parse(await readFile(new URL('protocol.json', import.meta.url),'utf8'));
const get=(path,method='GET')=>site.fetch(new Request('https://slime.gameson.cc'+path,{method}),{});
const home=await (await get('/ocr-a63m')).text();
assert(home.includes("['v2.13','v2.20','v2.21','v2.22'].includes(version)"));
assert(home.includes('href="/ocr-a63m/plan"'));
const versions=(await (await get('/api/versions')).json()).versions.map(x=>x.version);
for(const [v,sha] of Object.entries(cfg.games)){
 assert(versions.includes(v));
 const path='/'+v+'?ocr-practice=1', r=await get(path);
 assert.equal(r.status,200);
 assert.equal(r.headers.get('Content-Security-Policy'),"connect-src 'none'");
 assert.equal(createHash('sha256').update(await r.text()).digest('hex'),sha);
 assert.equal(await (await get(path,'HEAD')).text(),'');
 console.log(v,'verified');
}
const page=await (await get('/ocr-a63m/plan')).text();
assert.equal(page,await readFile(new URL('../../../../src/ocr-a63m/OCR4-Experiment-Plan.html',import.meta.url),'utf8'));
assert.equal((await get('/ocr-a63m/plan','POST')).status,405);
