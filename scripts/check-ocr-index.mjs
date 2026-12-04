import worker from '../dist/server/index.js';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
for(const [name,expected] of [['ocr','選擇 OCR 控制器'],['ocr1','OCR1 控制器 v86'],['ocr2','OCR2 · 成長路徑控制'],['ocr3','OCR3 · 成長路徑控制']])for(const path of ['/'+name,'/'+name+'/','/'+name+'.html']){const response=await worker.fetch(new Request('https://slime.gameson.cc'+path),{}),html=await response.text();assert.equal(response.status,200);assert(html.includes(expected),path);if(name==='ocr'){assert(!html.includes('<iframe'));assert.equal((html.match(/<svg /g)||[]).length,5);
const entries = [...html.matchAll(/<a[^>]+class="enter" href="([^"]+)"/g)];
assert.deepEqual(entries.map(link => link[1]), [
  'https://slime.gameson.cc/ocr-grow-fin', 'https://slime.gameson.cc/ocr-claude-fin', '/ocr1', '/ocr2', '/ocr3'
]);
for (const link of entries.slice(0,2)) assert(link[0].includes('target="_blank" rel="noopener"'));
for(const id of ['ocr1','ocr2','ocr3'])assert(html.includes('href="/'+id+'"'));}else assert(html.includes('href="/ocr">所有 OCR'));}
const moved=readFileSync('src/ocr1.html','utf8');assert.equal(createHash('sha256').update(moved.match(/<script>([\s\S]*)<\/script>/)[1]).digest('hex'),'25081bc57f0e978a824ff516559b4fa713e2934b15f444261274b2437da1fae2','original OCR controller script remains unchanged');const v=await (await worker.fetch(new Request('https://slime.gameson.cc/api/versions'),{})).json();assert(v.versions.some(x=>x.version==='v2.13'));console.log('PASS 12 OCR routes, 5 icons/links, index return links, original OCR logic and version API');
