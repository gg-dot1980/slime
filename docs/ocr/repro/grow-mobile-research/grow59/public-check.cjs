'use strict';

// node public-check.cjs <Grow57 HTML> <Grow58 HTML>
// All fixtures are constructed here. No saved game, browser or library is required.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const [parentFile, candidateFile] = process.argv.slice(2);
assert(parentFile && candidateFile, 'Pass the Grow57 HTML, followed by the Grow58 HTML.');
function load(file, candidate) {
  const html = fs.readFileSync(file, 'utf8');
  for (const script of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(script[1]);
  const start = html.indexOf('function isPlayerComponent(');
  const end = html.indexOf('let totals46=', start);
  assert(start>=0 && end>start, 'Planner source boundaries');
  const exports = candidate ? '{plan:planGrow47, choose:chooseInward58}' : '{plan:planGrow47}';
  return vm.runInNewContext(html.slice(start,end)+'\n('+exports+')');
}
const baseline = load(parentFile,false);
const candidate = load(candidateFile,true);
const versions = ['v2.13','v2.22'];
const map = {
  width:99.84, height:69.12, viewWidth:384, viewHeight:467, pixelRatio:1,
  player:{x:50,y:6.5}, growMarkers:[], threats:[], opportunities:[], mobileScoutDots56:[]
};
const direct = {x:1,y:0};
const weak = {x:54,y:6.5,red:false,area:4,mobileScout56:true};
const strong = {x:54,y:8.5,red:false,area:4};
const edible = {x:75,y:0,r:30,visualR:30,geometryAccepted:1,npc:true,localReliable:true,labelSeen:true};
const food = {x:90,y:0,r:10,visualR:10,clipped:false,npc:false};
const collision = {x:20,y:0,r:150,visualR:150,npc:true,isRed:true,localReliable:true,labelSeen:true};
const plain = obj => JSON.parse(JSON.stringify(obj));
const result = {};
for (const version of versions) {
  function run(plan,s={}) {
    return plan(s.objects??[],s.size??85,s.map===undefined?map:s.map,300,
      s.velocity??{x:0,y:0},s.heading??direct,version,1000,false);
  }
  function identical(name,s,check) {
    const parent=run(baseline.plan,s), changed=run(candidate.plan,s);
    if (check) check(parent);
    const comparable=plain(changed); delete comparable.sideBound59Count;
    assert.deepEqual(comparable,plain(parent),version+' '+name);
  }
  const accepted = [
    ['no target',map,undefined],
    ['same strong scout',{...map,growMarkers:[strong]},false],
    ['same accepted weak scout',{...map,mobileScoutDots56:[weak]},true],
    ['strong scout wins arbitration',{...map,growMarkers:[strong],mobileScoutDots56:[weak]},false],
    ['unreachable weak scout falls back',{...map,mobileScoutDots56:[{...weak,x:99}]},undefined]
  ];
  for (const [name,testMap,scoutWeak] of accepted) {
    const a=run(baseline.plan,{map:testMap}), b=run(candidate.plan,{map:testMap});
    assert(a.y<=0 && b.y>0 && b.endY>Math.max(0,a.endY),version+' '+name);
    if (scoutWeak===undefined) assert.equal(a.target,null);
    else {
      assert(a.target.mapOnly && a.target.pursuitOnly);
      assert.equal(!!a.target.mobileScout56,scoutWeak);
    }
    assert.deepEqual(plain(b.target),plain(a.target));
    assert.deepEqual(plain(b.nearWall58),{
      wall:'top',startDistanceMinimapPx:6.5,
      targetKind:scoutWeak===undefined?'none':scoutWeak?'weak-scout':'scout',
      originalDirection:a.name,selectedDirection:b.name,originalFirst:a.first,selectedFirst:b.first,
      originalInwardWorld:a.endY,selectedInwardWorld:b.endY
    });
    for(const k of ['tracking46','wallTracking47','escapeHold54','velocityMedian53','chase46']){
      if (a[k]!==undefined) assert.deepEqual(plain(b[k]),plain(a[k]),'retain '+k);
    }
    for (const k of ['escaping','recovering','threats','eligibleNpc','reason']) assert.equal(b[k],a[k]);
    for (const k of ['clearance','immediateGap','endGap','gain','discountedGain','approach']) assert(b[k]>=a[k],k);
    assert(b.wallOK && b.risk<=a.risk && b.wallCost<=a.wallCost && b.clearance>14 && b.endGap>=0);
  }
  const finePointer = {...map};
  delete finePointer.mobileScoutDots56; // readImage sets this array only on portraitMobile with a player.
  const controls = [
    ['ordinary desktop',{map:{...finePointer,viewWidth:1200,viewHeight:700}}],
    ['same-size fine-pointer desktop',{map:finePointer}],
    ['wrong aspect',{map:{...map,viewHeight:466}}],
    ['different pixel ratio',{map:{...map,pixelRatio:2}}],
    ['below size interval',{size:69}],['above size interval',{size:106}],
    ['eight-pixel boundary',{map:{...map,player:{x:50,y:8}}}],
    ['ambiguous nearest wall',{map:{...map,player:{x:6.5,y:6.5}}}],
    ['already inward',{heading:{x:0,y:1}},d=>assert(d.y>0)],
    ['stale screen',{map:{...map,stale:true}},d=>assert.equal(d.mapStatus,'lost')],
    ['prior escape',{heading:{...direct,escaping:true}}],
    ['active escape hold',{heading:{...direct,escapeHold54:{active:true,safeFrames:0}}}],
    ['current escape',{objects:[collision]},d=>assert(d.escaping)],
    ['visible food',{objects:[food]},d=>assert(d.target && !d.target.npc)],
    ['visible edible body',{objects:[edible],map:{...map,mobileScoutDots56:[weak]}},d=>assert(d.target.npc && !d.target.mapOnly && d.eligibleNpc>0)],
    ['wall recovery',{map:{...map,player:{x:50,y:1}}},d=>assert(d.recovering)]
  ];
  for (const [name,s,check] of controls) identical(name,s,check);
  const sideBody={x:-150,y:90,r:42,visualR:42,sideTrack59:2,sideUpper59:44,
    clipped:true,npc:true,labelSeen:true,localReliable:false,geometryAccepted:0,
    dangerRadius:92,vx:0,vy:0};
  const sideAccepted=run(candidate.plan,{size:60,objects:[sideBody]});
  assert.equal(sideAccepted.sideBound59Count,1,version+' accepted side bound counted');
  assert.equal(sideAccepted.eligibleNpc,1,version+' accepted side bound is edible');
  assert(sideAccepted.target?.npc && sideAccepted.target.sideBound59Applied,
    version+' accepted side body selected');
  for (const [name,size,body] of [
    ['first frame',60,{...sideBody,sideTrack59:1,sideUpper59:null}],
    ['below band',49,sideBody],['above band',106,sideBody],
    ['red body',60,{...sideBody,isRed:true}]
  ]) {
    const rejected=run(candidate.plan,{size,objects:[body]});
    assert.equal(rejected.eligibleNpc,0,version+' '+name);
    assert.equal(rejected.sideBound59Count,0,version+' '+name+' not counted');
  }
  const unsafe=run(candidate.plan,{size:60,objects:[{...sideBody,sideUpper59:58}]});
  assert.equal(unsafe.sideBound59Count,1,version+' unsafe upper still measured');
  assert.equal(unsafe.eligibleNpc,0,version+' unsafe upper remains a hazard');
  result[version]={accepted:accepted.length,unchanged:controls.length};
}

// Isolate individual vetoes which need not occur independently on full planner routes.
const scout={mapOnly:true,npc:true,mobileScout56:true};
const base={id:'base',x:1,y:0,endX:60,endY:10,target:scout,approach:.4,clearance:30,
  immediateGap:30,endGap:30,risk:.1,gain:2,discountedGain:1.5,wallCost:.1,
  wall47:{penalty:1},spawnWallOK:true,wallOK:true,score:1};
const alt={...base,id:'alt',x:0,y:1,endY:70,score:.9};
const describe = p => ({id:p.id});
const compare = (opts={}) => candidate.choose(opts.base??base,opts.paths??[base,alt],describe,
  opts.deferred,opts.map??map,opts.size??85,opts.old??direct,opts.retreating??false,opts.meals??[]);
assert.equal(compare().id,'alt');
const admissions=[
  {size:70},{size:105},
  {base:{...base,target:null},paths:[{...alt,target:null}]}
];
for(const o of admissions)assert.equal(compare(o).id,'alt');
const vetoes=[
  ['wrong target reference',{target:{...scout}}], ['parallel first leg',{x:1,y:0}],
  ['new endpoint behind original',{endY:9}],['no net inward progress',{endY:0}],
  ['same net inward progress',{endY:10}],['impaired approach',{approach:.39}],
  ['wall violation',{wallOK:false}],['spawn reserve lost',{spawnWallOK:false}],
  ['higher wall cost',{wallCost:.11}],['higher wall penalty',{wall47:{penalty:1.1}}],
  ['hard safety boundary',{clearance:14}],['less hard clearance',{clearance:29}],
  ['lower immediate gap',{immediateGap:29}],['lower endpoint gap',{endGap:29}],
  ['greater threat risk',{risk:.11}],['less gain',{gain:1.9}],
  ['less discounted gain',{discountedGain:1.4}]
];
for(const [name,delta] of vetoes)assert.equal(compare({paths:[{...alt,...delta}]}).id,'base',name);
assert.equal(compare({base:{...base,endGap:-20},paths:[{...alt,endGap:-1}]}).id,'base','negative endpoint');
assert.equal(compare({meals:[{food:false}]}).id,'base','local edible regardless of current target');
assert.equal(compare({retreating:true}).id,'base','escaping or recovering');
for(const [player,nx,ny] of [[{x:6,y:34},1,0],[{x:94,y:34},-1,0],[{x:50,y:6},0,1],[{x:50,y:64},0,-1]]){
  const initial={...base,x:-nx,y:-ny,endX:0,endY:0};
  const next={...alt,x:nx,y:ny,endX:nx*70,endY:ny*70};
  assert.equal(compare({base:initial,paths:[next],map:{...map,player}}).id,'alt');
}
const deferred=new Map();
const raw=compare({deferred});
assert.equal(raw.id,'base');
assert.equal(deferred.get(raw)().id,'alt','only resolve after selecting the original arbitration branch');
console.log(JSON.stringify({versions:result,individualRouteVetoes:vetoes.length+1,
  individualStateVetoes:2,orientationChecks:4,deferredArbitration:true},null,2));
