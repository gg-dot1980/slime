'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const readline = require('node:readline');
const {selectEdgeContinuations, preservesSafety, matchedRoutes} = require('./continuity.cjs');

function extract(source, start, end) {
  const a=source.indexOf(start), b=source.indexOf(end,a+start.length);
  assert(a>=0 && b>a);
  return source.slice(a,b);
}

function decorate(source) {
  return source.replaceAll('return {...chosen, target, strategy:',
    'return {...chosen, target, __safe59:safe, strategy:')
    .replaceAll('return {...chosen, target, escapeHold54,',
      'return {...chosen, target, __safe59:safe, escapeHold54,');
}

function loadGrow59(filename) {
  const source = fs.readFileSync(filename,'utf8');
  assert.equal(crypto.createHash('sha256').update(source).digest('hex'),
    'cd7c75bd04d94c4fc433b6d0632bdbb3e39337f76e30025f53ef343b79710826');
  const detector = extract(source,'function clippedCenter49(','function detectMinimap(')
    .replace('found.push({hue:seedHue,','found.push({minX,maxX,minY,maxY,hue:seedHue,');
  const labels = extract(source,'function hasSlimeLabel(','function highlightRadius(');
  const planner = extract(decorate(source),'function isPlayerComponent(','let totals46=');
  return {
    plan:Function('performance','module',planner + '\nreturn planGrow47;')(undefined,undefined),
    detect:Function(detector + labels + '\nreturn {components,canvasUiMasks,hasSlimeLabel,hasDangerLabel};')()
  };
}

function measuredParts(detector, pixels, row) {
  if (!pixels) return [];
  const data = {data:Buffer.from(pixels,'base64')};
  const masks = detector.canvasUiMasks(384,467);
  const radiusOf = o => o.visualR ?? o.r;
  return detector.components(data,384,467,1,masks,row.hud).flatMap(p => {
    const observed = row.objects.map((o,index)=>({o,index})).filter(({o}) =>
      o.npc && Math.abs(radiusOf(o)-p.r)<=1.5 &&
      Math.hypot(o.x-(p.center49?.x ?? p.x)+192,o.y-(p.center49?.y ?? p.y)+233.5)<=3
    );
    if(observed.length!==1) return [];
    const [{o,index}]=observed;
    return [{index,x:o.x,y:o.y,radius:p.r,hue:p.hue,named:o.labelSeen===true &&
      detector.hasSlimeLabel(data,384,467,p),red:o.isRed || o.blocked || o.playerOutline57 ||
      detector.hasDangerLabel(data,384,467,p,1),
      left:p.minX,right:p.maxX,top:p.minY,bottom:p.maxY,width:p.bw,height:p.bh,
      density:p.area/(p.bw*p.bh),otherBoundary:p.minX<=1 ||
        masks.some(m=>p.maxX+2>=m.x && p.minX-1<=m.x+m.w &&
          p.maxY+2>=m.y && p.minY-1<=m.y+m.h)}];
  });
}

function runPlan(plan,row,objects,heading,edition) {
  return plan(objects,row.hud,row.map,row.speed,row.velocity,heading,edition,
    row.map?.observedAt ?? row.recordAt,/^(吞下|Ate )/.test(row.toast || ''));
}

async function main(candidate,archive,edition,member) {
  const {plan,detect}=loadGrow59(candidate);
  const fixture = spawn('python3',[path.join(__dirname,'read-fixtures.py'),archive,member],
    {stdio:['ignore','pipe','inherit']});
  const completion = new Promise((resolve,reject)=>{
    fixture.once('error',reject);
    fixture.once('close',code=>code===0?resolve():reject(Error('Fixture read failed: '+code)));
  });
  const result={edition,frames:0,pixelFrames:0,anchors:0,attempts:0,baselineParity:0,matches:[]};
  let tracks=[],heading,previousFrame;
  for await (const line of readline.createInterface({input:fixture.stdout})) {
    const {row,pixels}=JSON.parse(line);
    if(!row.frame || !row.hud) continue;
    const time=row.capturedAt?.end ?? row.recordAt;
    if(row.i !== previousFrame+1) tracks=[];
    previousFrame=row.i;
    result.frames++;
    if(pixels) result.pixelFrames++;
    heading ??= {...row.direction};
    const baseline = runPlan(plan,row,row.objects,heading,edition);
    if(baseline.reason===row.reason && baseline.eligibleNpc===row.eligibleNpc &&
       baseline.escaping===row.escaping && Math.hypot(baseline.x-row.direction.x,baseline.y-row.direction.y)<1e-9)
      result.baselineParity++;
    const originalHeading=heading;
    if(baseline.mapStatus!=='lost') heading=baseline;
    const next = selectEdgeContinuations(tracks,measuredParts(detect,pixels,row),row.hud,time);
    tracks=next.tracks;
    result.anchors+=tracks.filter(t=>t.links===0).length;
    for (const match of next.matches) {
      const tests=[];
      for(const dx of [-4,0,4]) for(const dy of [-4,0,4]) {
        const x=match.centerX+dx, y=match.part.y+dy;
        const objects=row.objects.map((o,index)=>index!==match.part.index?o:
          {...o,x,y,sideUpper59:match.upper});
        tests.push({x,y,decision:runPlan(plan,row,objects,originalHeading,edition)});
      }
      result.attempts++;
      const routes=matchedRoutes(baseline,tests);
      const centered=tests[4];
      const ids=items=>new Set(items.map(p=>p.first*8+p.second));
      const toward=(centered.decision.__safe59 || []).filter(p=>
        p.target?.sideBound59Applied && p.x*centered.x+p.y*centered.y>0);
      const original=ids(baseline.__safe59 || []);
      const preserved=ids((baseline.__safe59 || []).filter(p=>preservesSafety(p,baseline)));
      result.matches.push({frame:row.i,upper:match.upper,link:match.links,
        baselineReason:baseline.reason,allTrialsEdible:tests.every(t=>t.decision.eligibleNpc>baseline.eligibleNpc),
        nominalRoutesToward:toward.length,
        nominalAlsoOriginalSafe:toward.filter(p=>original.has(p.first*8+p.second)).length,
        nominalPreservesSafety:toward.filter(p=>preserved.has(p.first*8+p.second)).length,
        nominalDirectionChanges:toward.filter(p=>p.first!==baseline.first).length,
        robustNondegradingRoutes:routes.length});
    }
  }
  await completion;
  console.log(JSON.stringify(result,null,2));
}

main(...process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1;});
