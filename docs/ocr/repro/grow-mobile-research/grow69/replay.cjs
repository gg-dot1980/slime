'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, 'ocr-grow69.html'), 'utf8');
const core = html.slice(html.indexOf('function isPlayerComponent('), html.indexOf('let totals46='));
const run = Function('frames', 'runGameVersion', 'flags', `
let bytes, now = 0;
const performance={now:()=>now}, w=384,h=467,window={},out={},runStrategy='grow-23',timing={capture(){}};
const ctx={drawImage(){},getImageData(){return {data:new Uint8ClampedArray(bytes),width:w,height:h}}};
` + core + `
Object.assign(features69, flags);
const obj={width:w,height:h,clientWidth:w,clientHeight:h,ownerDocument:{defaultView:{devicePixelRatio:1,matchMedia(){return {matches:true}}}}};
let heading={x:1,y:0};
return frames.map(row=>{
  bytes=row.buffer; now=row.at;
  const a=readImage(obj,row.size,now);
  a.map.bite69=row.bite;
  heading=planGrow47(a.objects,row.size,a.map,260,a.velocity,heading,runGameVersion,now,false,true);
  return {i:row.i, edge:!!heading.review69?.edgeSelected, after:!!heading.review69?.after,
    forecast:!!heading.aimEvidence60?.pairValue69, action:heading.review69?.action, eligible:heading.eligibleNpc, x:heading.x,y:heading.y};
});
`);
const rows = JSON.parse(fs.readFileSync(0,'utf8')).map(r=>({...r,buffer:fs.readFileSync(r.path)}));
const ranges=rs=>rs.map(r=>r.i);
const full=run(rows,process.argv[2],{}), report={};
for(const feature of ['edge','after','pair']){
  const off=run(rows,process.argv[2],{[feature]:false});
  report[feature]={directionDifferences:ranges(full.filter((v,i)=>Math.hypot(v.x-off[i].x,v.y-off[i].y)>1e-6)),
    eligibleDifferences:ranges(full.filter((v,i)=>v.eligible!==off[i].eligible))};
  const field=feature==='pair'?'forecast':feature;
  Object.assign(report[feature],{on:ranges(full.filter(v=>v[field])), off:ranges(off.filter(v=>v[field]))});
}
if(process.argv[2]==='v2.13' && rows[0].i===1445) assert.deepEqual(report.edge.on,[1451,1452,1453,1454,1455]);
console.log(JSON.stringify(report));
