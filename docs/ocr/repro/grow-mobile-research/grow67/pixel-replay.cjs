// Evaluate each archived frame independently with identical speed, heading and camera assumptions.
const fs=require('node:fs'),path=require('node:path');
const manifest=JSON.parse(fs.readFileSync(process.argv[2]));
function load(file) {
  const html=fs.readFileSync(path.join(__dirname,file),'utf8');
  return Function('bytes','radius','runGameVersion',`
    const performance={now:()=>10},w=384,h=467,window={},out={},runStrategy='grow-23',timing={capture(){}};
    const ctx={drawImage(){},getImageData(){return {data:new Uint8ClampedArray(bytes),width:w,height:h}}};
    `+html.slice(html.indexOf('function isPlayerComponent('),html.indexOf('let totals46='))+`
    const src={width:w,height:h,clientWidth:w,clientHeight:h,ownerDocument:{
      defaultView:{devicePixelRatio:1,matchMedia(){return {matches:true}}}}};
    const a=readImage(src,radius,0);
    const p=planGrow47(a.objects,radius,a.map,260,{x:0,y:0},{x:1,y:0},runGameVersion,10,false,true);
    if (p.mapStatus==="lost") throw Error(p.reason); return {eligible:p.eligibleNpc, pairs:a.objects.filter(o=>o.foodPair67).length,
      named:a.objects.filter(o=>o.npc && o.labelSeen).length, escape:p.escaping};
  `);
}
const parent=load('../grow66/ocr-grow66.html'), candidate=load('ocr-grow67.html');
const totals={};
for(const row of manifest){
  const raw=fs.readFileSync(row.raw);
  const a=parent(raw,row.size,row.edition),b=candidate(raw,row.size,row.edition);
  const t=totals[row.group]??={frames:0,parentEligible:0,candidateEligible:0,pairFrames:0,
    changedEligibility:0,changedNamedCount:0,changedEscape:0};
  t.frames++;t.parentEligible+=Number(a.eligible>0);t.candidateEligible+=Number(b.eligible>0);
  t.pairFrames+=Number(b.pairs>0);t.changedEligibility+=Number(a.eligible!==b.eligible);
  t.changedNamedCount+=Number(a.named!==b.named);t.changedEscape+=Number(a.escape!==b.escape);
}
console.log(JSON.stringify(totals,null,2));
