// The planner reads each archived screen independently. The added return fields
// only expose the already computed meal and hazard lists from each edition.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const key=o=>JSON.stringify([o.x,o.y,o.r]);
function planner(file) {
  const html=fs.readFileSync(path.join(__dirname,file),'utf8');
  let src=html.slice(html.indexOf('function isPlayerComponent('),html.indexOf('let totals46='));
  const marker='eligibleNpc: meals.filter(o => !o.food).length,';
  assert.equal(src.split(marker).length,3);
  src=src.replaceAll(marker,'replayMeals:meals.filter(o=>!o.food), replayHazards:hazards, '+marker);
  const evaluate=Function('raw','radius','runGameVersion','inject',`
    const performance={now:()=>10}, w=384,h=467,window={},out={},runStrategy='grow-23',timing={capture(){}};
    const ctx={drawImage(){},getImageData(){return {data:new Uint8ClampedArray(raw),width:w,height:h}}};
    `+src+`
    const source={width:w,height:h,clientWidth:w,clientHeight:h,ownerDocument:{
       defaultView:{devicePixelRatio:1,matchMedia(){return {matches:true}}}}};
    const a=readImage(source,radius,0);
    if (inject) {
      const b=a.objects.find(o=>o.npc && Math.hypot(o.x-inject[0],o.y-inject[1])<3);
      if(!b) throw Error('red control object absent');
      b.isRed=true;
    }
    const p=planGrow47(a.objects,radius,a.map,260,{x:0,y:0},{x:1,y:0},runGameVersion,10,false,true);
    if (!p.replayMeals || !p.replayHazards) throw Error(p.reason);
    return {objects:a.objects.filter(o=>o.npc), meals:p.replayMeals, hazards:p.replayHazards,
       escaping:p.escaping, direction:[p.x,p.y], clearance:p.clearance};
  `);
  return evaluate;
}
const hazardKeys = hazards=>hazards.map(o=>JSON.stringify([
  o.x,o.y,o.r,o.lower,o.upper,o.hard,o.weight,o.buffer,o.vx,o.vy,o.mapOnly,o.isRed,o.mapRed
])).sort();
const parent=planner('../grow67/ocr-grow67.html'), candidate=planner('ocr-grow68.html');
function unique(objects,point) {
  return objects.filter(o=>Math.hypot(o.x-point[0],o.y-point[1])<3);
}
const groups={};
for (const row of JSON.parse(fs.readFileSync(process.argv[2],'utf8'))) {
  const {group,landmark,size,edition}=row;
  const bytes=fs.readFileSync(row.raw);
  const a=parent(bytes,size,edition), b=candidate(bytes,size,edition);
  const t=groups[group]??={frames:0,framesWithBaselineMeal:0,framesWithCandidateMeal:0,
    changedMealSet:0,changedHazardSet:0,baselineEscapeFrames:0,changedEscapeState:0,
    changedEscapeDirection:0,landmarks:0,baselineLandmarkEdible:0,candidateLandmarkEdible:0,
    landmarkMarkedSelf:0,forcedRedTrials:0,forcedRedRetained:0};
  t.frames++;
  const am=a.meals.map(key).sort(),bm=b.meals.map(key).sort();
  t.framesWithBaselineMeal+=Number(am.length>0); t.framesWithCandidateMeal+=Number(bm.length>0);
  t.changedMealSet+=Number(JSON.stringify(am)!==JSON.stringify(bm));
  t.changedHazardSet+=Number(JSON.stringify(hazardKeys(a.hazards))!==JSON.stringify(hazardKeys(b.hazards)));
  t.baselineEscapeFrames+=Number(!!a.escaping); t.changedEscapeState+=Number(a.escaping!==b.escaping);
  t.changedEscapeDirection+=Number(!!a.escaping && JSON.stringify(a.direction)!==JSON.stringify(b.direction));
  if (landmark) {
    const ao=unique(a.objects,landmark),bo=unique(b.objects,landmark);
    assert.equal(ao.length,1,'expected one body at annotated position');
    assert.equal(bo.length,1,'candidate lost the annotated body geometry');
    t.landmarks++;
    t.baselineLandmarkEdible+=Number(am.includes(key(ao[0])));
    t.candidateLandmarkEdible+=Number(bm.includes(key(bo[0])));
    t.landmarkMarkedSelf+=Number(!!bo[0].selfOutline68);
    if (group==='developmentFalseTargets') for (const game of ['v2.13','v2.22']) {
      const x=parent(bytes,size,game,landmark),y=candidate(bytes,size,game,landmark);
      const hasMarkedRed=r=>unique(r.hazards,landmark).some(h=>h.isRed && h.hard);
      assert(hasMarkedRed(x),'injected body was not a baseline red hazard');
      t.forcedRedTrials++;
      t.forcedRedRetained+=Number(hasMarkedRed(y) && !unique(y.meals,landmark).length &&
        JSON.stringify(hazardKeys(x.hazards))===JSON.stringify(hazardKeys(y.hazards)));
    }
  }
}
console.log(JSON.stringify(groups,null,2));
