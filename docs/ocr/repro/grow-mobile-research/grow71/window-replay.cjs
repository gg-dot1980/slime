'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const html = fs.readFileSync(process.argv[2], 'utf8');
let core = html.slice(html.indexOf('function isPlayerComponent('), html.indexOf('let totals46='));
core=core.replaceAll('if (o.edible && o.foodPair67) foods.push','track.push({...o}); if (o.edible && o.foodPair67) foods.push');
const run = Function('frames', 'runGameVersion', 'flags', `
let track=[],bytes, now = 0;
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
  track=[];heading=planGrow47(a.objects,row.size,a.map,260,a.velocity,heading,runGameVersion,now,false,true);
  return {bodies:track.map(o=>[o.x,o.y,o.r,!!o.edible,!!o.entryFit71,!!o.clipped,!!(o.isRed||o.mapRed)]),
    targetXY:heading.target?.npc&&!heading.target.mapOnly?[heading.target.x,heading.target.y]:null, escaping:heading.escaping,maskTarget:Number.isFinite(heading.target?.maskUpper70),target:heading.target?.npc && !heading.target?.mapOnly,i:row.i, edge:!!heading.review69?.edgeSelected, after:!!heading.review69?.after,
    forecast:!!heading.aimEvidence60?.pairValue69, action:heading.review69?.action, eligible:heading.eligibleNpc, x:heading.x,y:heading.y};
});
`);
const rows = JSON.parse(fs.readFileSync(0,'utf8')).map(r=>({...r,buffer:fs.readFileSync(r.path)}));
console.log(JSON.stringify(run(rows,process.argv[3],{})));
