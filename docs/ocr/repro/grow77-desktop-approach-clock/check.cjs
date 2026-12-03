const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const html = fs.readFileSync(process.argv[2], 'utf8');
assert.equal(crypto.createHash('sha256').update(html).digest('hex'),
  'dc560eb74a13931bed971b7afc5ed88098dd4245835e8d9365ce0405f294456e');
const variant = fs.readFileSync(process.argv[3], 'utf8');
const [parent, trial] = [html, variant].map(page => {
  const scope = page.slice(page.indexOf('function planGrow23('), page.indexOf('let totals46='));
  return vm.runInNewContext(scope + '\nplanGrow47');
});
function finalGap(npc, path) {
  let x=0, y=0, vx=0, vy=0;
  const follow=1-Math.exp(-4.2*0.1);
  for(let step=0; step<22; step++) {
    const angle=(step<6 ? path.first : path.second)*Math.PI/4;
    vx+=(180*Math.cos(angle)-vx)*follow;
    vy+=(180*Math.sin(angle)-vy)*follow;
    x+=vx*0.1;
    y+=vy*0.1;
  }
  return Math.hypot(npc.x+2.2*npc.vx-x,npc.y+2.2*npc.vy-y);
}
const map={width:144,height:100,player:{x:72,y:50},observedAt:1000,viewWidth:2250,viewHeight:1308,growMarkers:[]};
const body = (x,y,vx,vy) => ({x,y,vx,vy,r:65,npc:true,geometryAccepted:1,localReliable:true,clipped:false,labelSeen:true});
const decide = (f,npc,v) => f([npc],135,map,180,{x:0,y:0},{x:1,y:0},v,1000,false);
const controls = [body(520,0,0,0),body(380,200,0,0)];
for(const npc of controls) assert.equal(JSON.stringify(decide(parent,npc,'v2.22')),JSON.stringify(decide(trial,npc,'v2.22')));
for(const npc of [...controls, body(340,150,100,-90)]) assert.equal(JSON.stringify(decide(parent,npc,'v2.13')),JSON.stringify(decide(trial,npc,'v2.13')));
for(const npc of [body(450,0,40,120),body(460,60,60,110),body(460,-60,60,100),body(350,-110,100,120)]) {
  const a=decide(parent,npc,'v2.22'), b=decide(trial,npc,'v2.22');
  const oldGap=finalGap(npc,a),newGap=finalGap(npc,b);
  assert.ok(newGap < oldGap);
  console.log(JSON.stringify({oldGap,newGap,scene:[npc.x,npc.y,npc.vx,npc.vy],parent:[a.first,a.second,a.gain],trial:[b.first,b.second,b.gain]}));
}
