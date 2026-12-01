'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'occlusion.js'),'utf8');
const [hidden,finish]=Function(src+'\nreturn [occludedPoint66,finishBlind66]')();
const dot={x:15,y:10,area:4,lower:20};
const map={player:{x:10.5,y:10},growMarkers:[],width:100,height:69};
const heading={x:1,y:0,blindState66:{at:500,player:{x:10,y:10}},
  mapHistory65:{frames:[{at:400,dots:[dot]},{at:500,dots:[dot]}]}};
const point=hidden(map,{},heading,600,65);assert(point && point.x===15 && point.seen===500);
for(const markers of [[{...dot,red:false}],[{...dot,x:17,red:true}]])
  assert.equal(hidden({...map,growMarkers:markers},{},heading,600,65),null);
assert.equal(hidden(map,{},{...heading,x:-1},600,65),null);
assert.equal(hidden(map,{},{...heading,blindState66:{...heading.blindState66,point}},2400,65),null);
const p={x:0,y:1,eligibleNpc:0,mapStatus:'visible',aimEvidence60:{foodGrowth:1},
  clearance:80,immediateGap:80,endGap:50,gain:1,discountedGain:1,risk:0,wallCost:0,wallOK:true};
const better={...p,x:1,y:0,aimEvidence60:{foodGrowth:1,blindEntry66:.7}};
const ctx={routes:[better],describe:v=>v};
assert.equal(finish(p,ctx,point,map,650,65).scoutView64.mode,'occluded');
for(const mode of ['escaping','recovering','nearWall58','eligibleNpc'])
  assert(!finish({...p,[mode]:true},ctx,point,map,650,65).scoutView64);
assert(!finish(p,{...ctx,routes:[{...better,endGap:40}]},point,map,650,65).scoutView64);
const html=fs.readFileSync(path.join(__dirname,'ocr-grow66.html'),'utf8');
for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(m[1]);
const inherited=fs.readFileSync(path.join(__dirname,'../grow64/test-view.cjs'),'utf8').replaceAll('ocr-grow64.html','ocr-grow66.html');
vm.runInNewContext(inherited,{require,__dirname,console});
console.log('Verified hidden-point continuity, expiry, contradictions, route choice, protected decisions and inherited cases.');
