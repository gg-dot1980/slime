const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function factory(file){
  const s=fs.readFileSync(file,'utf8');
  return vm.runInNewContext(s.slice(s.indexOf('function makeRoute('),s.indexOf('function createImmuneFinish('))+';makeRoute');
}
const prior=factory(process.argv[2]);
const trial=factory(process.argv[3]);
function scene(r,n){
  return {px:5000,py:3500,r,vx:0,vy:0,foods:Array.from({length:n},(_,i)=>({x:-228-i*6,y:i*3})),
    bodies:[{x:560,y:0,r:Math.min(148,r*.7),local:true,vx:0,vy:0}]};
}
for(const r of [48,90,125,150])assert.equal(JSON.stringify(prior(true)(scene(r,10))),JSON.stringify(trial(true)(scene(r,10))));
const s=scene(196,16),a=prior(true)(s),b=trial(true)(s);
console.log(JSON.stringify({parent:a.x,candidate:b.x}));
assert.ok(a.x>0 && b.x<0);
