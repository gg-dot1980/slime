// Paired integration controls. Inputs are synthetic and never scored as games.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const html = fs.readFileSync(path.join(__dirname,'ocr-grow69.html'),'utf8');
const core = html.slice(html.indexOf('function isPlayerComponent('),html.indexOf('let totals46='));
const plan = Function('const performance={now:()=>1000};' + core + `
return (objects,edition,bite69,feature,enabled)=>{
  Object.assign(features69,{edge:true,after:true,pair:true,[feature]:enabled});
  const map={width:100,height:69,player:{x:50,y:35},viewWidth:384,viewHeight:467,
    pixelRatio:1,growMarkers:[],threats:[],bite69};
  const d=planGrow47(objects,85,map,260,{x:0,y:0},{x:1,y:0},edition,1000,false,true);
  return {x:d.x,y:d.y,action:d.review69?.action,clearance:d.clearance};
}`)();
const cases = [
  {feature:'pair',edition:'v2.22',bite:false,inputs:[[-77,-126,24],[-143,-104,30],[116,-40,45]]},
  {feature:'after',edition:'v2.13',bite:true,inputs:[[-86,73,43],[11,83,21],[90,139,100,true]]}
];
for(const {feature,edition,bite,inputs} of cases){
  const objects=inputs.map(([x,y,r,red=false])=>({npc:true,x,y,r,visualR:r,originalRadius:r,
    geometryAccepted:1,labelSeen:true,localReliable:true,dangerRadius:r,vx:0,vy:0,isRed:red}));
  const on=plan(objects,edition,bite,feature,true), off=plan(objects,edition,bite,feature,false);
  assert(Math.hypot(on.x-off.x,on.y-off.y)>1);
  assert.equal(on.action,feature==='after'?'after-clearance':'pair');
  if(feature==='after') assert(on.clearance>=off.clearance+8);
  console.log(JSON.stringify({feature,edition,on,off}));
}
