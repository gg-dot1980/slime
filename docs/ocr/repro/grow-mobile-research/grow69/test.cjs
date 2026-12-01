'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname,'ocr-grow69.html'),'utf8');
const helpers = fs.readFileSync(path.join(__dirname,'pursuit.js'),'utf8');
assert(html.includes(helpers));
const {features69,route69,matchEdge69} = Function(helpers + '\nreturn {features69,route69,matchEdge69}')();
const base = {x:1,y:0, wallOK:true, spawnWallOK:true, clearance:30, immediateGap:32,
  endGap:40, wallCost:0, risk:2, score:20, gain:12, aimEvidence60:{visiblePreyGrowth:12}};
const chain = {...base,x:0,y:1,aimEvidence60:{visiblePreyGrowth:12,pairValue69:8}};
const far = {...base,x:-1,y:0,clearance:45};
const routes = [base,chain,far];
assert.equal(route69(base,routes,false,true).action69,'pair');
features69.pair=false;
assert.equal(route69(base,routes,false,true),base);
features69.pair=true;
assert.equal(route69(base,routes,true,true).action69,'after-clearance');
assert.equal(route69(base,routes,true,false).action69,'pair');
for(const change of [{risk:3},{wallOK:false},{clearance:29},{immediateGap:31},{endGap:39},{gain:11}]){
  assert.equal(route69(base,[{...chain,...change}],false,true),base);
}
const anchor={x:-152,y:5,vx:-30,vy:0,at:1000,seen:800,upper:40,visualR:35,fill:[90,110,80]};
const body={npc:true,x:-158,y:7,edge69:true,clipped:true,labelSeen:true,fill69:[89,108,81],visualR:33};
assert.equal(matchEdge69([body],anchor,null,1100,70),body);
for(const change of [{isRed:true},{blocked:true},{labelSeen:false},{fill69:[120,70,30]},{visualR:25}]){
  assert.equal(matchEdge69([{...body,...change}],anchor,null,1100,70),null);
}
assert.equal(matchEdge69([body,{...body,x:-150}],anchor,null,1100,70),null);
assert.equal(matchEdge69([body],anchor,null,1300,70),null);
assert.equal(matchEdge69([body],{...anchor,seen:480},null,1100,70),null);
assert.equal(matchEdge69([body],anchor,null,1100,40),null);
const inherited=fs.readFileSync(path.join(__dirname,'../grow68/test.cjs'),'utf8')
  .replaceAll('ocr-grow68.html','ocr-grow69.html').replace("'self-outline.js'","'../grow68/self-outline.js'");
vm.runInNewContext(inherited,{require,__dirname,console});
console.log('Passed pair and after-bite route selection, risk vetoes, edge continuity and ambiguity controls.');
