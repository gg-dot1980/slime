const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const path = require('node:path');
const factory = vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'memory.js'), 'utf8') + ';createEdgeHazardMemory');
function scenario(x, times, after, extra=[]) {
  const apply = factory();
  for (const t of times) apply([{x,y:5,r:130,local:true,red:true}], 500, 700, 118, t);
  const bodies = extra.slice();
  apply(bodies, 500, 700, 118, after);
  return bodies.filter(b=>b.retainedEdge).length;
}
assert.equal(scenario(170,[0,100,200],300),1);
assert.equal(scenario(170,[0,100,200],1051),0);
assert.equal(scenario(170,[0],100),0);
assert.equal(scenario(20,[0,100,200],300),0);
assert.equal(scenario(170,[0,100,200],300,[{x:171,y:5,r:130,red:true}]),0);
assert.equal(scenario(170,[0,100,200],300,[{x:171,y:6,r:80,confirmedSafeOptical:true}]),0);
assert.equal(scenario(170,[0,100,200],300,[{x:-175,y:0,r:140,local:true,red:true}]),0);
assert.equal(scenario(170,[0,100,200],300,[{x:-175,y:0,r:70,local:true,red:false}]),1);
console.log('Eight synthetic controls passed.');
