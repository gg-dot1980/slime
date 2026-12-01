'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'search.js'),'utf8');
const {mapTracks65,region65}=Function(src+'\nreturn {mapTracks65,region65};')();
const dot=(x,y)=>({x,y,area:4,sizeLower:20,sizeUpper:48,red:false});
function sequence(fn){
  let res;
  for(let t=0;t<=800;t+=100){
    const map={width:100,height:70,player:{x:8+t*.004,y:3},growMarkers:fn(t)};
    res=mapTracks65(map,t,res?.memory);
  }
  return res;
}
assert.equal(sequence(()=>[dot(20,30)]).dots[0].vx,undefined);
assert(Math.abs(sequence(t=>[dot(20+t*.002,30)]).dots[0].vx-208)<1e-7);
assert(sequence(t=>[dot(20+t*.002,30),dot(20.5+t*.002,30)]).dots.every(d=>d.vx===undefined));
assert.equal(sequence(t=>t<600?[dot(20,30)]:[]).dots.length,0);
const scout=(x,y,lower=20)=>({x,y,eta:Math.hypot(x,y)/320,marker65:{lower,upper:48}});
const map={width:104,height:72,player:{x:0,y:0},growMarkers:[]};
assert(region65([scout(700,0),scout(-800,0),scout(-850,180)],map,60,320)[0].x<0);
assert.equal(region65([scout(900,0,61)],map,60,320).length,0);
map.growMarkers=[{red:true,x:-8,y:0},{red:true,x:-8.5,y:1}];
assert.equal(region65([scout(700,0),scout(-800,0),scout(-850,180)],map,60,320)[0].x,700);
const html=fs.readFileSync(path.join(__dirname,'ocr-grow65.html'),'utf8');
for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(m[1]);
const inherited=fs.readFileSync(path.join(__dirname,'../grow64/test-view.cjs'),'utf8').replaceAll('ocr-grow64.html','ocr-grow65.html');
vm.runInNewContext(inherited,{require,__dirname,console});
console.log('Passed stationary, moving, ambiguous, missing, clustered, size and danger cases.');
