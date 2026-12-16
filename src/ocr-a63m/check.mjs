import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const dir=new URL('.',import.meta.url);
const source=readFileSync(new URL('guard.js',dir),'utf8');
const page=readFileSync(new URL('index.html',dir),'utf8');
assert(page.includes(source));
assert(page.includes('?ocr-practice=1'));
const east={x:1,y:0}, v={x:200,y:0};
const body={npc:true,x:150,y:0,r:82,visualR:85,geometryAccepted:1,vx:0,vy:0};
function setup(){
 const guard=vm.runInNewContext(source+';guard');
 return (objects,t,r=50)=>guard(east,{objects},r,250,v,east,t,'v2.22');
}
const run=setup();
assert.equal(run([],100),east);
assert(run([body],200).shield);
assert(run([],300).shield);
assert.equal(run([],800),east);
assert.equal(setup()([{...body,r:35,visualR:35}],100),east);
assert.equal(setup()([{...body,r:200,visualR:200}],100,186),east);
console.log('A63M guard OK');
