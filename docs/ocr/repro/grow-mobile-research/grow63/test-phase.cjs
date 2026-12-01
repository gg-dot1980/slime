'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, 'ocr-grow63.html'), 'utf8');
for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(match[1]);
const start = html.indexOf('function chooseGrowthPhase63(');
const end = html.indexOf('function chooseJoystickAim60(', start);
const choose = Function(html.slice(start,end)+'\nreturn chooseGrowthPhase63;')();
function route(first,food,prey,early,extra={}) {
  return {first, score:5, wallOK:true, spawnWallOK:true, risk:0, wallCost:0,
    endGap:50, clearance:50, immediateGap:50,
    aimEvidence60:{foodGrowth:food, visiblePreyGrowth:prey, earlyNpcGrowth:early},...extra};
}
const food=route(1,3,0,0), prey=route(2,0,4,0), close=route(2,0,4,4), empty=route(0,0,0,0);
assert.equal(choose(prey,[food],59).first,food.first);
assert.equal(choose(close,[food],59),close);
assert.equal(choose(food,[prey],60).first,prey.first);
assert.equal(choose(empty,[food],60).first,food.first);
for (const failure of [{wallOK:false},{spawnWallOK:false},{risk:1},{immediateGap:10},
                       {clearance:10},{endGap:0},{wallCost:1},{wall47:{penalty:1}}]) {
  assert.equal(choose(food,[{...prey,...failure}],60),food);
}
// The original escape fixtures compare all prior observable fields. Project out only
// the newly added, informational prey-gain field for the inherited deep-equality test.
const legacyFile=path.join(__dirname,'../grow61/test-escape.cjs');
const source=fs.readFileSync(legacyFile,'utf8');
const marker='  return rest;';
assert.equal(source.split(marker).length,2);
const test=source.replace(marker,'  if(rest.aimEvidence60) delete rest.aimEvidence60.visiblePreyGrowth;\n'+marker);
vm.runInNewContext(test,{require,console,process:{argv:[null,null,
  path.join(__dirname,'../grow60/ocr-grow60.html'),path.join(__dirname,'ocr-grow63.html')]}});
console.log('Passed phase boundary, incidental prey, food fallback and eight safety checks.');
