const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(process.argv[2], 'utf8');
const code = html.slice(html.indexOf('function planGrow23('),html.indexOf('let totals46='));
const plan = vm.runInNewContext(code+'\nplanGrow47');
const trial=fs.readFileSync(process.argv[3],'utf8');
const revised=vm.runInNewContext(trial.slice(trial.indexOf('function planGrow23('),trial.indexOf('let totals46='))+'\nplanGrow47');
const speed = 220;
function clearanceTrace(distance,route,rate,old) {
  let x=0,y=0,vx=speed,vy=0,minimum=Infinity;
  const dt=1/rate,follow=old?1-Math.exp(-4.2*dt):4.2*dt;
  for(let k=1;k<=Math.round(1.6*rate);k++) {
    const dir=(k<=Math.round(.6*rate)?route.first:route.second)*Math.PI/4;
    vx+=(speed*Math.cos(dir)-vx)*follow;
    vy+=(speed*Math.sin(dir)-vy)*follow;
    x+=vx*dt;y+=vy*dt;
    minimum=Math.min(minimum,Math.hypot(distance-x,y));
  }
  return minimum;
}
const map={width:144,height:144*9/13,player:{x:72,y:50},growMarkers:[],threats:[],viewWidth:2250,viewHeight:1308};
const cases=[];
for(let distance=190;distance<=340;distance+=1) {
  const body={x:distance,y:0,r:155,npc:true,vx:0,vy:0,localReliable:true,
    geometryAccepted:1,labelSeen:true,clipped:false,isRed:true};
  const route=plan([body],120,map,speed,{x:speed,y:0},{x:1,y:0},'v2.22',1000,false);
  if(route.escaping||route.clearance<15||route.clearance>25)continue;
  const old=clearanceTrace(distance,route,10,true);
  const atRate=rate=>Number((route.clearance+clearanceTrace(distance,route,rate,false)-old).toFixed(2));
  if(atRate(60)>=14)continue;
  const args=[[body],120,map,speed,{x:speed,y:0},{x:1,y:0}];
  const b=revised(...args,'v2.22',1000,false);
  assert.equal(JSON.stringify(plan(...args,'v2.13',1000,false)),JSON.stringify(revised(...args,'v2.13',1000,false)));
  const nativeTrial=clearanceTrace(distance,b,60,false)-(old-route.clearance);
  assert.ok(Math.abs(b.clearance-nativeTrial)<1.5,'Revised clearance does not reproduce native turning');
  assert.ok(Math.abs(b.clearance-nativeTrial)<Math.abs(route.clearance-atRate(60)),'Prediction error did not improve');
  cases.push({distance,first:route.first,second:route.second,predicted:route.clearance,revisedGap:b.clearance,revisedEscape:b.escaping,at30:atRate(30),at60:atRate(60),at120:atRate(120)});
}
assert.deepEqual(cases.map(c=>c.distance),[239,240,241,242,243]);
assert.equal(cases.filter(c=>c.revisedEscape).length,4);
console.log(JSON.stringify(cases));
// Check actual steering with an edible NPC to either side of the hazard.
for (const preyY of [-180,180]) {
  const body=(x,y,r,red)=>({x,y,r,npc:true,vx:0,vy:0,localReliable:true,
    geometryAccepted:1,labelSeen:true,clipped:false,isRed:red});
  const args=[[body(260,0,155,true),body(260,preyY,68,false)],120,map,speed,
    {x:speed,y:0},{x:1,y:0},'v2.22',1000,false];
  const before=plan(...args),after=revised(...args);
  const gained=clearanceTrace(260,after,60,false)-clearanceTrace(260,before,60,false);
  assert.notEqual(before.first,after.first);
  assert.ok(gained>10,'The new first direction did not gain true reference clearance');
  console.log(JSON.stringify({preyY,oldFirst:before.first,newFirst:after.first,
    gainInNativeMinimumDistance:Number(gained.toFixed(2))}));
}
