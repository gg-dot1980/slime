'use strict';
// Shadow-test withholding prey credit for a small, unconfirmed object on the player's rim.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const [file,edition,trace,eligibleFile,output] = process.argv.slice(2);
const html=fs.readFileSync(file,'utf8');
const program=html.slice(html.indexOf('function isPlayerComponent('),html.indexOf('let totals46='));
const plan=Function('performance',program+'\nreturn planGrow47;')(undefined);
const eligible=JSON.parse(fs.readFileSync(eligibleFile,'utf8'));
let history={x:1,y:0},previous=null;
const evidence=[];
for(const line of fs.readFileSync(trace,'utf8').trim().split('\n')){
  const row=JSON.parse(line);
  const args=[row.objects,row.hud,row.map,row.speed,row.velocity,history,edition,row.capturedAt.timestamp??row.map?.observedAt??row.recordAt,/^(吞下|Ate )/.test(row.toast||''),true];
  const base=plan(...args);
  assert(Math.hypot(base.x-row.direction.x,base.y-row.direction.y)<1e-8&&base.reason===row.reason&&Math.abs(base.clearance-row.clearance)<1e-8);
  // Previous frames with a compatible visible NPC support either a real approach or a persistent signal.
  const dt=previous?(row.capturedAt.end-previous.capturedAt.end)/1000:0;
  const withheld=row.objects.filter(o=>{
    if(row.hud<60 || !previous || dt<.075 || dt>.14 || !o.npc || o.isRed || o.clipped ||
        o.localReliable || o.geometryAccepted!==0 || !o.labelSeen || o.r>13 || o.r<=0 ||
        o.playerOutline57 || !eligible[row.i].some(b=>b.x===o.x&&b.y===o.y&&b.r===o.r)) return false;
    const range=Math.hypot(o.x,o.y);
    if(range<.8*row.hud || range>1.2*row.hud)return false;
    return !previous.objects.some(p=>p.npc && !p.playerOutline57 && !p.isRed &&
      Math.abs(o.r-p.r)<=Math.max(4,p.r*.15) &&
      Math.hypot(o.x-p.x+(row.velocity.x-(p.vx||0))*dt,o.y-p.y+(row.velocity.y-(p.vy||0))*dt)<=35);
  });
  if(withheld.length){
    args[0]=row.objects.map(o=>withheld.includes(o)?{...o,playerOutline57:true}:o);
    const alt=plan(...args);
    const guarded = !base.escaping && !alt.escaping && !base.recovering && !alt.recovering &&
      !history.escaping && !history.escapeHold54?.active && alt.wallOK && (!base.spawnWallOK||alt.spawnWallOK) &&
      alt.immediateGap>14 && alt.clearance>14 && alt.endGap>=0 &&
      ['clearance','immediateGap','endGap'].every(k=>alt[k]>=base[k]-1e-8) &&
      (alt.aimEvidence60?.foodGrowth??0)>=(base.aimEvidence60?.foodGrowth??0)-1e-8 &&
      alt.risk<=base.risk+1e-8 && alt.wallCost<=base.wallCost+1e-8 &&
      (alt.wall47?.penalty??0)<=(base.wall47?.penalty??0)+1e-8;
    evidence.push({i:row.i,guarded,baseClearance:base.clearance,altClearance:alt.clearance,masked:withheld.map(o=>({x:o.x,y:o.y,r:o.r})),removed:base.eligibleNpc-alt.eligibleNpc,
      targeted:withheld.some(o=>base.target?.npc&&!base.target.mapOnly&&o.x===base.target.x&&o.y===base.target.y),
      turned:Math.hypot(alt.x-base.x,alt.y-base.y)>1e-8,escapeChanged:alt.escaping!==base.escaping,
      foodDifference:(alt.aimEvidence60?.foodGrowth??0)-(base.aimEvidence60?.foodGrowth??0),
      clearanceDifference:alt.clearance-base.clearance});
  }
  if(base.mapStatus!=='lost')history=base;
  previous=row;
}
fs.writeFileSync(output,JSON.stringify(evidence));
