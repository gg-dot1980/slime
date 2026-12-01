'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function load(p) {
  const s=fs.readFileSync(path.join(__dirname,p),'utf8');
  return Function('performance',s.slice(s.indexOf('function isPlayerComponent('),s.indexOf('let totals46='))+'\nreturn planGrow47;')(undefined);
}
const baseline=load('../grow63/ocr-grow63.html'),parent=load('../grow65/ocr-grow65.html'),candidate=load('ocr-grow66.html');
const [edition,trace]=process.argv.slice(2);
let previous={x:1,y:0}, history,blind;
const result={frames:0,changedVs65:0,under60:0,eligible:0,escaping:0,protectedChanges:0,occluded:0,armedFrames:0,search:0,approach:0,moving:0,neighbors:0};
for(const line of fs.readFileSync(trace,'utf8').trim().split('\n')){
  const r=JSON.parse(line);
  const args=[r.objects,r.hud,r.map,r.speed,r.velocity,previous,edition,
    r.capturedAt.timestamp??r.map?.observedAt??r.recordAt,/^(吞下|Ate )/.test(r.toast||''),true];
  const base=baseline(...args);
  assert(Math.hypot(base.x-r.direction.x,base.y-r.direction.y)<1e-8 && base.reason===r.reason && Math.abs(base.clearance-r.clearance)<1e-8);
  args[5]={...previous,mapHistory65:history};
  const par=parent(...args);
  args[5].blindState66=blind;
  const next=candidate(...args);
  const changed=Math.hypot(next.x-par.x,next.y-par.y)>1e-8;
  const protectedMode=r.hud<60 || base.eligibleNpc || base.escaping || base.recovering;
  if(changed && protectedMode) result.protectedChanges++;
  assert(!(changed && protectedMode));
  assert.equal(changed,next.scoutView64?.mode==='occluded');
  if (next.blindState66?.point) result.armedFrames++;
  if(changed) {
    result.occluded++;
    assert(next.scoutView64.ageMs<=1600 && next.scoutView64.entry*1000<=1600-next.scoutView64.ageMs+.01);
    for(const k of ['gain','discountedGain','clearance','immediateGap','endGap']) assert(next[k]>=par[k]-1e-8,k);
    assert(next.risk<=par.risk+1e-8 && next.wallCost<=par.wallCost+1e-8);
  }
  if(next.scoutView64) {
    assert(r.hud>=60 && !next.escaping && !next.recovering && !next.eligibleNpc && next.target?.mapOnly);
    for(const k of ['gain','discountedGain','clearance','immediateGap','endGap']) assert(next[k]>=base[k]-1e-8,k);
    assert(next.risk<=base.risk+1e-8 && next.wallCost<=base.wallCost+1e-8 && next.aimEvidence60.foodGrowth>=base.aimEvidence60.foodGrowth-1e-8);
    result.search++;
    result.approach+=Number(next.scoutView64.mode==='approach');
    result.moving+=Number(next.scoutView64.moving);
    result.neighbors+=Number(next.scoutView64.neighbors>0);
  }
  if(base.mapStatus!=='lost') {previous=base;history=next.mapHistory65;blind=next.blindState66;}
  result.frames++; result.changedVs65+=Number(changed); result.under60+=Number(r.hud<60);
  result.eligible+=Number(!!base.eligibleNpc); result.escaping+=Number(!!base.escaping);
}
console.log(JSON.stringify(result));
