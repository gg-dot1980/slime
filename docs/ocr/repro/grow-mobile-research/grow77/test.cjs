const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
function load(path) {
  const html=fs.readFileSync(path,'utf8');
  const src=html.slice(html.indexOf('function planGrow23('),html.indexOf('let totals46='));
  return vm.runInNewContext(src+'\nplanGrow47');
}
const before=load(process.argv[2]), after=load(process.argv[3]);
const map={width:144,height:100,player:{x:72,y:50},observedAt:1000,viewWidth:2250,viewHeight:1308,growMarkers:[]};
function scene(gap,moving,clipped=false) {
  const npc=(x,y,r,vx,vy)=>({x,y,r,vx,vy,npc:true,geometryAccepted:1,localReliable:true,clipped:false,labelSeen:true});
  return [{...npc(265,0,93,-12,0),clipped},npc(265,gap,83,-12,moving? -62:62),{x:220,y:10,r:10,npc:false}];
}
function decide(f,objects,version,r=100) {return f(objects,r,map,180,{x:0,y:0},{x:1,y:0},version,1000,false)}
const same=(objects,version,r)=>assert.equal(JSON.stringify(decide(before,objects,version,r)),JSON.stringify(decide(after,objects,version,r)));
for (const gap of [100,138,155,450]) same(scene(gap,true),'v2.13',100);
same(scene(160,false),'v2.22',100);same(scene(450,true),'v2.22',100);same(scene(143,true,true),'v2.22',100);same(scene(144,true),'v2.22',190);
const a=decide(before,scene(143,true),'v2.22'), b=decide(after,scene(143,true),'v2.22');
assert.ok(b.threats>a.threats || b.clearance<a.clearance,JSON.stringify([a.threats,b.threats,a.clearance,b.clearance]));
console.log('Verified fast-closing pair, receding/distant pairs, clipped body, immune HUD and four v2.13 controls');
