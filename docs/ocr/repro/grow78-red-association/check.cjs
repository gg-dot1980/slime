const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const [base, variant] = process.argv.slice(2).map(path => {
  const html = fs.readFileSync(path, 'utf8');
  const source = html.slice(html.indexOf('function planGrow23('), html.indexOf('let totals46='));
  return vm.runInNewContext(source + '\nplanGrow47');
});
function decide(planner, bodies, markers, edition = 'v2.22') {
  const map = {width:144,height:144*9/13,player:{x:72,y:50},growMarkers:[],
    threats:markers.map(x => ({x:72+x*144/10400,y:50,area:15})),viewWidth:2250,viewHeight:1308};
  return planner(bodies,120,map,180,{x:0,y:0},{x:1,y:0},edition,1000,false);
}
const body = (x,r) => ({x,y:0,r,npc:true,geometryAccepted:1,localReliable:true,
  labelSeen:true,clipped:false,vx:0,vy:0});
// Repeat the movement integration against the SAME stationary, unresolved
// red marker for both decisions, independently of the returned clearance.
function minimumDistance(markerX, path) {
  let x=0, y=0, vx=0, vy=0, min=markerX;
  const follow=1-Math.exp(-4.2*.1);
  for (let i=1;i<=16;i++) {
    const angle=(i<=6 ? path.first : path.second)*Math.PI/4;
    vx+=(180*Math.cos(angle)-vx)*follow;
    vy+=(180*Math.sin(angle)-vy)*follow;
    x+=.1*vx; y+=.1*vy;
    min=Math.min(min,Math.hypot(markerX-x,y));
  }
  return min;
}
for (const x of [260,300,340]) {
  const small = body(x+80,60);
  const a=decide(base,[small],[x]), b=decide(variant,[small],[x]);
  assert.equal(a.eligibleNpc,0);
  assert.equal(b.eligibleNpc,1);
  assert.equal(b.threats,1);
  const parentDistance=minimumDistance(x,a), trialDistance=minimumDistance(x,b);
  assert.ok(trialDistance > parentDistance);
  console.log(JSON.stringify({markerDistance:x,parentDistance,trialDistance,parentGap:a.clearance,trialGap:b.clearance,
    parentRoute:[a.first,a.second],trialRoute:[b.first,b.second]}));
}
const small=body(380,60);
for (const [bodies, markers, edition] of [
  [[small],[],'v2.22'], [[body(380,190)],[300],'v2.22'],
  [[{...small,clipped:true}],[300],'v2.22'],
  [[{...small,geometryAccepted:0}],[300],'v2.22'], [[small],[300],'v2.13']
]) {
  assert.equal(JSON.stringify(decide(base,bodies,markers,edition)),
    JSON.stringify(decide(variant,bodies,markers,edition)));
}
