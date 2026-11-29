'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const candidate = fs.readFileSync(process.argv[2] || path.join(__dirname, 'ocr-grow56.html'), 'utf8');
const parent = fs.readFileSync(process.argv[3] || path.join(__dirname, '../../grow-55-public/ocr-grow55.html'), 'utf8');

function between(text, start, end) {
  const from = text.indexOf(start), to = text.indexOf(end, from);
  assert(from >= 0 && to > from);
  return text.slice(from, to);
}

for (const match of candidate.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(match[1]);
assert(candidate.includes('<option value="grow-23" selected>Grow56'));
assert(candidate.includes("source.ownerDocument.defaultView.matchMedia('(pointer: coarse)').matches"));
const extract = vm.runInNewContext(between(candidate, 'function mobileScoutDots56', 'function growMapInputs')+'\nmobileScoutDots56');
const readPlan = html => vm.runInNewContext(between(html, 'function planGrow23','let totals46=')+'\nplanGrow47');
const baseline = readPlan(parent), plan = readPlan(candidate);
const baseMap = {x:269.16,y:70,width:99.84,height:69.12,viewWidth:384,viewHeight:467,pixelRatio:1,
  player:{x:50.5,y:34.5},growMarkers:[],threats:[],opportunities:[{x:59.5,y:33.5,area:4}]};
function imageAt(x, y, addition, removeCore=false) {
  const data = new Uint8ClampedArray(384*467*4);
  const set = (a,b,colour) => data.set(colour,((70+b)*384+269+a)*4);
  for (const [dx,dy] of [[0,0],[1,0],[0,1],[1,1]]) set(x+dx,y+dy,[146,175,161,255]);
  if (!removeCore) set(x,y,[211,238,225,255]);
  if (addition) set(x+2,y,addition);
  return {data};
}
const clean = imageAt(59,33), dots = extract(clean,384,467,baseMap);
assert.equal(dots.length,1);
assert.equal(dots[0].x,60);
assert.equal(dots[0].y,34);
assert.equal(dots[0].mobileScout56,true);
const pixelChecks = [
 ['red neighbour',imageAt(59,33,[255,138,126,255]),384,467,baseMap],
 ['green neighbour',imageAt(59,33,[163,243,209,255]),384,467,baseMap],
 ['no pale core',imageAt(59,33,null,true),384,467,baseMap],
 ['wrong width',clean,385,467,baseMap],
 ['wrong height',clean,384,468,baseMap],
 ['DPR two',clean,384,467,{...baseMap,pixelRatio:2}],
 ['near player',clean,384,467,{...baseMap,player:{x:58,y:35}}],
 ['already strong',clean,384,467,{...baseMap,growMarkers:[{x:60,y:34,red:false}]}],
 ['map border',imageAt(0,33),384,467,{...baseMap,opportunities:[{x:.5,y:33.5,area:4}]}],
];
for (const [name,img,w,h,map] of pixelChecks) assert.equal(extract(img,w,h,map).length,0,name);

const old = {x:1,y:0}, r=85, speed=300, velocity={x:0,y:0};
const edible={x:-95,y:12,r:42,visualR:42,localReliable:true,labelSeen:true,npc:true,clipped:false,vx:0,vy:0};
const collision={x:20,y:0,r:150,visualR:150,npc:true,isRed:true,localReliable:true,labelSeen:true,vx:0,vy:0};
const versions=['v2.13','v2.22'], results={};
for (const version of versions) {
  const run = (fn,map,objects=[],heading=old) => fn(objects,r,map,speed,velocity,heading,version,0,false);
  const augmented={...baseMap,mobileScoutDots56:dots};
  const scout=run(plan,augmented);
  assert(scout.target?.mobileScout56 && scout.target?.mapOnly && scout.target?.pursuitOnly);
  assert.equal(scout.gain,0); assert.equal(scout.eligibleNpc,0); assert.equal(scout.target.growth,0);
  const checks = [
    ['existing local edible NPC',baseMap,[edible],{...old,target:{...edible,mapOnly:false}}],
    ['qualified strong scout',{...baseMap,growMarkers:[{x:40.5,y:35,area:4,red:false}]},[],old],
    ['active prior escape',baseMap,[],{...old,escaping:true}],
    ['immediate local collision',baseMap,[collision],old],
    ['previous forced retreat',baseMap,[collision],{...old,escaping:true,escapeHold54:{active:true,safeFrames:0}}],
    ['red directly on corridor',{...baseMap,threats:[{x:55.5,y:34.5,area:8}]},[],old],
    ['unreachable weak point',{...baseMap,mobileScoutDots56:[{x:99,y:69,red:false,mobileScout56:true,area:4}]},[],old],
  ];
  for (const [name,map,objects,heading] of checks) {
    const a=run(baseline,map,objects,heading), b=run(plan,{...map,mobileScoutDots56:map.mobileScoutDots56||dots},objects,heading);
    assert.equal(JSON.stringify(a),JSON.stringify(b),version+' '+name);
    if (name==='existing local edible NPC') assert(a.target?.npc && !a.target?.mapOnly && a.eligibleNpc===1);
    if (name==='immediate local collision') assert(a.escaping);
  }
  results[version]={newScoutSelected:true, syntheticNewScoutGain:scout.gain,exactBaselineCounterexamples:checks.length};
}
console.log(JSON.stringify({parsed:true,pixelNegativeControls:pixelChecks.length,versions:results},null,2));
