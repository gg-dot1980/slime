'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const [source, original, proposal, edition, input] = process.argv.slice(2);
function readPlanner(file) {
  const html = fs.readFileSync(file,'utf8');
  return Function('performance',html.slice(html.indexOf('function isPlayerComponent('),html.indexOf('let totals46='))+'\nreturn planGrow47;')(undefined);
}
const control = readPlanner(source), observed = source === original ? control : readPlanner(original), modified = readPlanner(proposal);
let previous = {x:1,y:0}, memory;
const counts={frames:0,retained:0,turned:0,saferOrEqual:0, closerToRetainedTarget:0, fewerFoodGains:0, reducedImmediateGap:0};
for(const line of fs.readFileSync(input,'utf8').trim().split('\n')) {
  const r=JSON.parse(line);
  const args=[r.objects,r.hud,r.map,r.speed,r.velocity,previous,edition,r.capturedAt.timestamp??r.map?.observedAt??r.recordAt,/^(吞下|Ate )/.test(r.toast||''),true];
  const actual=observed(...args);
  assert(Math.hypot(actual.x-r.direction.x,actual.y-r.direction.y)<1e-8 && actual.reason===r.reason && Math.abs(actual.clearance-r.clearance)<1e-8);
  const base=observed===control?actual:control(...args);
  args[5]={...previous,scoutMemory62:memory};
  const proposed=modified(...args);
  memory=proposed.scoutMemory62;
  const retained=Boolean(memory?.applied);
  const turned=Math.hypot(proposed.x-base.x,proposed.y-base.y)>1e-8;
  assert(!turned || retained);
  if(retained){
    assert(proposed.target?.mapOnly && base.target?.mapOnly && !base.eligibleNpc && !proposed.escaping && !base.escaping);
    assert(['clearance','immediateGap','endGap','discountedGain','gain'].every(k=>proposed[k]>=base[k]-1e-8));
    counts.retained++;
    if(turned){
      counts.turned++;
      const target = proposed.target;
      const remaining = route => Math.hypot(target.x-route.aimEvidence60.firstLeg.x,
                                            target.y-route.aimEvidence60.firstLeg.y);
      if(remaining(proposed)<remaining(base)-1e-8)counts.closerToRetainedTarget++;
    }
    if(proposed.aimEvidence60.foodGrowth<base.aimEvidence60.foodGrowth-1e-8)counts.fewerFoodGains++;
    if(proposed.immediateGap<base.immediateGap-1e-8)counts.reducedImmediateGap++;
    counts.saferOrEqual++;
  }
  if(actual.mapStatus!=='lost')previous=actual;
  counts.frames++;
}
console.log(JSON.stringify(counts));
