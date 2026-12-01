'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const [source, edition, input, output] = process.argv.slice(2);
const html = fs.readFileSync(source,'utf8');
let code=html.slice(html.indexOf('function isPlayerComponent('),html.indexOf('let totals46='));
const marker='if (o.edible && !o.playerOutline57) meals.push({...o, growth: gainFor(Math.min(o.r, o.upper)), food: false});';
assert.equal(code.split(marker).length,3);
code=code.split(marker).join(marker+' if (o.edible && !o.playerOutline57) record(o);');
let found;
const record=o=>found.set(JSON.stringify([o.x,o.y,o.r]),o);
const plan=Function('performance','record',code+'\nreturn planGrow47;')(undefined,record);
let previous={x:1,y:0};
const frames=[];
for (const line of fs.readFileSync(input,'utf8').trim().split('\n')) {
  const r=JSON.parse(line);found=new Map();
  const out=plan(r.objects,r.hud,r.map,r.speed,r.velocity,previous,edition,
      r.capturedAt.timestamp??r.map?.observedAt??r.recordAt,/^(吞下|Ate )/.test(r.toast||''),true);
  assert(Math.hypot(out.x-r.direction.x,out.y-r.direction.y)<1e-8 && out.reason===r.reason && Math.abs(out.clearance-r.clearance)<1e-8);
  assert.equal(found.size,r.eligibleNpc??0);
  frames.push([...found.values()].map(o=>({x:o.x,y:o.y,r:o.r,visualR:o.visualR,clipped:!!o.clipped,
    label:!!o.labelSeen,reliable:!!o.localReliable,geometry:o.geometryAccepted,upper:o.upper})));
  if(out.mapStatus!=='lost')previous=out;
}
fs.writeFileSync(output,JSON.stringify(frames));
