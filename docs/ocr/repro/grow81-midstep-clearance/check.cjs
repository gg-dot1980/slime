const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(process.argv[2], 'utf8');
const code = html.slice(html.indexOf('function planGrow23('),html.indexOf('let totals46='));
const plan = vm.runInNewContext(code+'\nplanGrow47');
const trial=fs.readFileSync(process.argv[3],'utf8');
const revised=vm.runInNewContext(trial.slice(trial.indexOf('function planGrow23('),trial.indexOf('let totals46='))+'\nplanGrow47');
const speed = 220;
function minimumCenterDistance(distance,route,rate,stepFrames) {
  let x=0,y=0,vx=speed,vy=0,minimum=Infinity;
  const dt=1/rate,follow=4.2*dt;
  for(let k=1;k<=Math.round(1.6*rate);k++) {
    const dir=(k<=Math.round(.6*rate)?route.first:route.second)*Math.PI/4;
    vx+=(speed*Math.cos(dir)-vx)*follow;
    vy+=(speed*Math.sin(dir)-vy)*follow;
    x+=vx*dt;y+=vy*dt;
    if(k%stepFrames===0) minimum=Math.min(minimum,Math.hypot(distance-x,y));
  }
  return minimum;
}
const map={width:144,height:144*9/13,player:{x:72,y:50},growMarkers:[],threats:[],viewWidth:2250,viewHeight:1308};
const changed=[];
for (let distance=235;distance<=250;distance++) {
  const body={x:distance,y:0,r:155,npc:true,vx:0,vy:0,localReliable:true,geometryAccepted:1,labelSeen:true,clipped:false,isRed:true};
  const args=[[body],120,map,speed,{x:speed,y:0},{x:1,y:0}];
  const run=(f,v)=>f(...args,v,1000,false);
  const parent=run(plan,'v2.22'), child=run(revised,'v2.22');
  assert.equal(JSON.stringify(run(plan,'v2.13')),JSON.stringify(run(revised,'v2.13')));
  const thresholdOffset=minimumCenterDistance(distance,parent,60,6)-parent.clearance;
  const actual=minimumCenterDistance(distance,child,60,1)-thresholdOffset;
  assert.ok(Math.abs(child.clearance-actual)<1e-6);
  if(parent.escaping!==child.escaping)changed.push(distance);
  assert.equal(child.escaping,actual<14);
  console.log(JSON.stringify({actual,distance,parentGap:parent.clearance,childGap:child.clearance,parentEscape:parent.escaping,childEscape:child.escaping}));
}
assert.deepEqual(changed,[243]);
