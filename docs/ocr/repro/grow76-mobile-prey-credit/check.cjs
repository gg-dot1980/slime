const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
function load(p){
 const s=fs.readFileSync(p,'utf8');
 return vm.runInNewContext(s.slice(s.indexOf('function makeRoute('),s.indexOf('function createImmuneFinish('))+';makeRoute');
}
const before=load(process.argv[2]),after=load(process.argv[3]);
const r=100,mix='RGB 148 148 148';
const speed=(260-(r-25)*.65)*(.72+.58*148/255)*1.38;
function sample(dir,food,prey){
 const scene={px:5200,py:3600,r,vx:0,vy:0,foods:food,bodies:prey};
 const d=dir(true)(scene,mix);
 let x=0,y=0,u=0,v=0,hit=false;
 for(let i=0;i<6;i++){
   const dt=.23, decay=Math.exp(-4.2*dt),slow=(1-decay)/4.2;
   x+=speed*d.x*dt+(u-speed*d.x)*slow;y+=speed*d.y*dt+(v-speed*d.y)*slow;
   u=speed*d.x+(u-speed*d.x)*decay;v=speed*d.y+(v-speed*d.y)*decay;
   if(prey.some(p=>Math.hypot(p.x-x,p.y-y)<.72*(r+p.r))) hit=true;
 }
 return {dx:d.x,dy:d.y,hit};
}
assert.deepEqual(sample(before,[{x:90,y:0}],[]),sample(after,[{x:90,y:0}],[]));
for(const distance of [220,300,360]){
 const body=[{x:distance,y:0,r:65,vx:0,vy:0,local:true}];
 const original=sample(before,[],body), revised=sample(after,[],body);
 console.log(JSON.stringify({distance,original,revised}));
 assert.equal(original.hit,false);assert.equal(revised.hit,true);
}
