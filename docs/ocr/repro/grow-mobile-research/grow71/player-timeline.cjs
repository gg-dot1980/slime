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
for(const [j,row] of rows.entries()){
 bytes=fs.readFileSync(folder+'/p'+k+'/'+j+'.raw');now=row.at;
 const a=readImage(obj,row.size,now);capture=[];heading=planGrow47(a.objects,row.size,a.map,260,a.velocity,heading,runGameVersion,now,false,true);
 outRows.push(capture.map(o=>({x:(o.x+201)*135/402,y:(o.y+773/(503/402)/2)*135/402,r:o.r,upper:o.upper,edible:o.edible,red:o.isRed||o.mapRed,clipped:o.clipped,label:o.labelSeen,selected:!!heading.target?.npc && !heading.target.mapOnly && Math.hypot(heading.target.x-o.x, heading.target.y-o.y)<5,maskFit:Number.isFinite(o.maskUpper70)})));
}return outRows;`);
for(const c of JSON.parse(fs.readFileSync(path.join(folder,'labels.json')))){
 const frames=runner(c.frames,c.case,fs,folder);
 const rows=c.centers.map((pt,i)=>{
 if(!pt)return null;
 const [x,y]=pt;
 const o=frames[i].filter(o=>Math.hypot(o.x-x,o.y-y)<10 && o.r>23).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
 return o?[Math.round(o.r),Math.round(o.upper),Number(!!o.edible),Number(o.selected),Number(o.clipped),Number(!!o.red)]:null;
 });
 console.log(JSON.stringify({case:c.case,rows}));
}