const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const create = vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'pursuit-expiry.js'), 'utf8') + '\ncreatePursuitGuard');
let now=0, next=0, last;
const timers=new Map(), all=new Map();
const guard=create(()=>now, (fn,ms)=>{
  const id=++next;
  const row={fn, at:now+ms};
  timers.set(id,row); all.set(id,row);
  return id;
}, id=>timers.delete(id), (...v)=>{last=v});
const submit=(end,x=1)=>guard.submit({active:true,x,y:0,boost:true,uncertainUntil:end});
const neutral=()=>assert.deepEqual(last,[0,0,false,null]);
function tick(at) {
  now=at;
  for(const [id,t] of timers) if(t.at<=now) {timers.delete(id); t.fn();}
}
submit(1500); tick(1349); assert.equal(last[0],1);
tick(1350); neutral();
now=1600; submit(1500); neutral();
submit(1750); neutral();
submit(NaN); neutral();
submit(3100); const stale=next; now=1700; submit(null,-1); all.get(stale).fn(); assert.deepEqual(last,[-1,0,true,null]);
submit(3000); const fromOldEdition=next; guard.release(); neutral(); submit(null); all.get(fromOldEdition).fn(); assert.equal(last[0],1);
now=2600; submit(3000); now=2650; guard.beforeDecision(); neutral(); now=3001; submit(3000); neutral();
now=3100; submit(4500); now=3101; guard.submit({active:false}); neutral();
console.log('PASS: early release, exact boundary, elapsed processing, invalid end, renewal, stop/edition change, pre-vision release, inactive');
