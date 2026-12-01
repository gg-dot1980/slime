'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const [observedFile, parentFile, proposalFile, edition, samples] = process.argv.slice(2);
function planner(file) {
  const h=fs.readFileSync(file,'utf8');
  const start=h.indexOf('function isPlayerComponent('), end=h.indexOf('let totals46=');
  assert(start>=0 && end>start);
  return Function('performance',h.slice(start,end)+'\nreturn planGrow47;')(undefined);
}
const observed=planner(observedFile),parent=planner(parentFile),proposal=planner(proposalFile);
const counts={};
let old={x:1,y:0},memory;
for(const line of fs.readFileSync(samples,'utf8').trim().split('\n')){
  const r=JSON.parse(line);
  const args=[r.objects,r.hud,r.map,r.speed,r.velocity,old,edition,r.capturedAt.timestamp??r.map?.observedAt??r.recordAt,/^(吞下|Ate )/.test(r.toast||''),true];
  const actual=observed(...args);
  assert(Math.hypot(actual.x-r.direction.x,actual.y-r.direction.y)<1e-8 && actual.reason===r.reason && Math.abs(actual.clearance-r.clearance)<1e-8);
  args[5]={...old,scoutMemory62:memory};
  const base=parent(...args),alt=proposal(...args);
  const k=r.hud<60?'under60':'from60';
  const c=counts[k]??={frames:0,turned:0,foodHigher:0,preyHigher:0,escapeChanges:0,lowerClearance:0};
  c.frames++;
  const turn=Math.hypot(alt.x-base.x,alt.y-base.y)>1e-8;
  if(turn){
    c.turned++;
    if(base.escaping||alt.escaping)c.escapeChanges++;
    if(alt.clearance<base.clearance-1e-8){c.lowerClearance++;(c.clearanceDrops??=[]).push([base.clearance,alt.clearance]);}
    if(alt.aimEvidence60?.foodGrowth>base.aimEvidence60?.foodGrowth+1e-8)c.foodHigher++;
    if(alt.aimEvidence60?.earlyNpcGrowth>base.aimEvidence60?.earlyNpcGrowth+1e-8)c.preyHigher++;
  }
  memory=base.scoutMemory62;
  if(actual.mapStatus!=='lost')old=actual;
}
console.log(JSON.stringify(counts));
