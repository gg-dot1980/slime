// Unified decision path: the same rules for every edition and view size; only game physics differs by edition.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('controller.js',import.meta.url),'utf8');
const rules=JSON.parse(await readFile(new URL('rules.json',import.meta.url),'utf8'));
const ctx={document:{createElement:()=>({getContext:()=>({})})},performance,window:{}};ctx.window=ctx;
const api=vm.runInNewContext(source+';ClaudeFin',ctx);
assert.deepEqual([...api.rules],rules.on,'controller rule list matches rules.json');
assert.equal(api.base,'claude-103');
// No edition or view switch is left in the decision code.
for(const pattern of [/runStrategy/,/runGameVersion\s*===/,/gameVersion\s*===/,/viewWidth\s*\|\|\s*\d+\)\s*<\s*700/,/innerWidth/,/===\s*"v\d/,/"v\d[^"]*"\s*===/,/test\(String\(gameVersion/])
  assert.ok(!pattern.test(source.replace(/^\/\/.*$/mg,'')),'switch left in controller: '+pattern);
// Physics only.
const p13=api.physicsFor('v2.13'),p21=api.physicsFor('v2.21'),p22=api.physicsFor('v2.22'),p30=api.physicsFor('v2.30');
assert.deepEqual([p13.scaled,p13.cap,p13.spawnMax(100)],[false,null,155]);
assert.deepEqual([p21.scaled,p21.cap,p21.spawnMax(100)],[true,null,620]);
assert.deepEqual([p22.scaled,p22.cap,p22.spawnMax(100)],[true,200,200]);
assert.equal(p30.cap200,true);
console.log('Claude Fin: one rule set ('+rules.on.length+' rules on), physics-only edition table.');
