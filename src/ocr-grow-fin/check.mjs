import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('controller.js',import.meta.url),'utf8');
const api=vm.runInNewContext(source+';GrowFin',{document:{createElement:()=>({getContext:()=>({})})},performance});
const map={width:144,height:100,player:{x:72,y:50},growMarkers:[],threats:[],viewWidth:1200,viewHeight:700};
for(const edition of ['v2.13','v2.20','v2.21','v2.22']){
  const args=[[],50,map,200,{x:0,y:0},{x:1,y:0},edition,performance.now(),false];
  const clear=api.chooseRoute(...args);
  assert.ok(Number.isFinite(clear.x)&&Number.isFinite(clear.y));
  args[0]=[{npc:true,r:130,x:115,y:0,vx:0,vy:0,isRed:true,localReliable:true,labelSeen:true}];
  const escape=api.chooseRoute(...args);
  assert.ok(escape.escaping);
  args[2]={...map,stale:true};
  assert.equal(api.chooseRoute(...args).mapStatus,'lost');
}
console.log('Four editions: movement, immediate danger and stale-frame release passed.');
