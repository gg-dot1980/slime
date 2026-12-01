'use strict';
const fs = require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const [parentFile,candidateFile,edition,trace]=process.argv.slice(2);
function load(p){
 const s=fs.readFileSync(p,'utf8');
 for(const block of s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(block[1]);
 return Function('performance',s.slice(s.indexOf('function isPlayerComponent('),s.indexOf('let totals46='))+'\nreturn planGrow47;')(undefined);
}
const old=load(parentFile),next=load(candidateFile);
let previous={x:1,y:0};
const count={frames:0,under60:0,eligibleFrames:0,escapeFrames:0,turned:0,fromNoEntry:0};
for(const line of fs.readFileSync(trace,'utf8').trim().split('\n')){
 const r=JSON.parse(line);
 const args=[r.objects,r.hud,r.map,r.speed,r.velocity,previous,edition,r.capturedAt.timestamp??r.map?.observedAt??r.recordAt,/^(吞下|Ate )/.test(r.toast||''),true];
 const a=old(...args),b=next(...args);
 assert(Math.hypot(a.x-r.direction.x,a.y-r.direction.y)<1e-8 && a.reason===r.reason && Math.abs(a.clearance-r.clearance)<1e-8);
 const turned=Math.hypot(a.x-b.x,a.y-b.y)>1e-8;
 assert.equal(turned,!!b.scoutView64);
 if(r.hud<60)count.under60++;
 if(a.eligibleNpc)count.eligibleFrames++;
 if(a.escaping)count.escapeFrames++;
 if(turned){
   assert(r.hud>=60 && !a.eligibleNpc && !a.escaping && !a.recovering && !b.escaping && b.target?.mapOnly);
   assert(['clearance','immediateGap','endGap','gain','discountedGain'].every(k=>b[k]>=a[k]-1e-8));
   assert(b.risk<=a.risk+1e-8 && b.wallCost<=a.wallCost+1e-8 && b.aimEvidence60.foodGrowth>=a.aimEvidence60.foodGrowth-1e-8);
   const {parentEntry,entry}=b.scoutView64;assert(entry<=2.200001 && (parentEntry===null||parentEntry-entry>=.299999));
   count.turned++;count.fromNoEntry+=Number(parentEntry===null);
 }
 if(a.mapStatus!=='lost')previous=a;
 count.frames++;
}
console.log(JSON.stringify(count));
