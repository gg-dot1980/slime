const fs=require('fs'),path=require('path');
const [html,folder]=process.argv.slice(2);
const h=fs.readFileSync(html,'utf8');
let code=h.slice(h.indexOf('function isPlayerComponent('),h.indexOf('let totals46='));
const marker='if (o.edible && o.foodPair67) foods.push';
code=code.replaceAll(marker,'capture.push({...o}); '+marker);
const runner=Function('rows','k','fs','folder',`
let now=0,bytes,capture=[];const w=503,h=773,performance={now:()=>now},window={},out={},runStrategy='grow-23',runGameVersion='v2.22',timing={capture(){}};
const ctx={drawImage(){},getImageData(){return {data:new Uint8ClampedArray(bytes),width:w,height:h}}};
`+code+`
const obj={width:w,height:h,clientWidth:402,clientHeight:618,ownerDocument:{defaultView:{devicePixelRatio:3,matchMedia(){return {matches:true}}}}};
let heading={x:1,y:0};const outRows=[];
for(const row of rows.slice(0,3)){
 bytes=fs.readFileSync(folder+'/'+k+'-'+row.j+'.native');now=row.at;
 const a=readImage(obj,row.size,now);capture=[];heading=planGrow47(a.objects,row.size,a.map,260,a.velocity,heading,runGameVersion,now,false,true);
 outRows.push(capture.map(o=>({x:(o.x+201)*135/402,y:(o.y+773/(503/402)/2)*135/402,r:o.r,upper:o.upper,edible:o.edible,red:o.isRed||o.mapRed,clipped:o.clipped,label:o.labelSeen,maskFit:Number.isFinite(o.maskUpper70)})));
}return outRows;`);
for(const c of JSON.parse(fs.readFileSync(path.join(folder,'inputs70.json')))){
 const frames=runner(c.rows,c.k,fs,folder);
 const sets=frames.map(bodies=>Array.from(new Set(bodies.filter(o=>o.edible).map(o=>[o.x.toFixed(2),o.y.toFixed(2)].join(',')))).sort());
 let match=null;
 if(c.annotation){
   const [x,y,r]=c.annotation;
   match=frames[1].filter(o=>Math.hypot(o.x-x,o.y-y)<=Math.max(4,r*.7))
     .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0]||null;
 }
 console.log(JSON.stringify({index:c.k,match,ediblePositions:sets,maskFitFrames:frames.filter(a=>a.some(o=>o.maskFit)).length}));
}
