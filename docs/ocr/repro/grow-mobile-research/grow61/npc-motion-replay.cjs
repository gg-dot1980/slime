'use strict';
// Compare the frozen planner against a two-observation prey velocity.
// Inputs are local records from automated runs. Only aggregated results leave this script.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const [candidate, recorded, trace, gridFile, edition, output] = process.argv.slice(2);
const rows = fs.readFileSync(trace,'utf8').trim().split('\n').map(JSON.parse);
const grid = JSON.parse(fs.readFileSync(gridFile));
assert.equal(rows.length,grid.length);
const key = o => JSON.stringify([o.x,o.y,o.r]);
const stamp = row => row.capturedAt.end;
const dist = (x,y) => Math.hypot(x,y);
const clamp = x => Math.min(200,Math.max(-200,x));
function tracked(o) {
  return o.npc && o.labelSeen && o.localReliable && !o.clipped && !o.playerOutline57 && !o.isRed && !o.blocked;
}
function linker(prev,cur,dx,dy,dt) {
  const links=new Map(),reverse=new Map();
  for (const b of cur) {
    const matches=prev.filter(a => Math.abs(a.r-b.r)<=Math.max(3,b.r*.12) &&
      dist(b.x-a.x+dx,b.y-a.y+dy)<=Math.sqrt(2)*200*dt+3);
    for (const a of matches) reverse.set(a,(reverse.get(a)??0)+1);
    if(matches.length===1) links.set(b,matches[0]);
  }
  for(const [b,a] of links) if(reverse.get(a)!==1) links.delete(b);
  return links;
}
let nextId=0;
const frames=rows.map((r,i)=>({bodies:r.objects.filter(tracked),seen:new Map(),i}));
for(const [i,f] of frames.entries()){
  const r=rows[i]; assert.equal(r.i,grid[i].i);
  const dt=i?(stamp(r)-stamp(rows[i-1]))/1000:0,v=grid[i].v;
  const dx=v?v.x*dt:0,dy=v?v.y*dt:0;
  const prev=i?frames[i-1]:null;
  const pairs=prev && v ? linker(prev.bodies,f.bodies,dx,dy,dt) : new Map();
  for(const b of f.bodies){
    const a=pairs.get(b),h=a?prev.seen.get(key(a)):null;
    const point={id:h?h.id:nextId++,x:(h?.x??0)+(a?b.x-a.x+dx:0),y:(h?.y??0)+(a?b.y-a.y+dy:0)};
    if(a){point.vx=clamp((b.x-a.x+dx)/dt);point.vy=clamp((b.y-a.y+dy)/dt);}
    f.seen.set(key(b),point);
  }
  f.byId=new Map([...f.seen.values()].map(p=>[p.id,p]));
}
function planner(file) {
  const html=fs.readFileSync(file,'utf8');
  let s=html.slice(html.indexOf('function isPlayerComponent('),html.indexOf('let totals46='));
  const replace=(a,b)=>{assert.equal(s.split(a).length-1,2);s=s.split(a).join(b);};
  replace('meals.push({...o, growth: gainFor','meals.push({...o, ...updateMeal(o), growth: gainFor');
  replace('let firstLeg, foodGrowth = 0, earlyNpcGrowth = 0;', 'const contacts=new Map(); let firstLeg, foodGrowth = 0, earlyNpcGrowth = 0;');
  replace('picked.add(i); const g','if (aimableBody60(o)) contacts.set(key(o),t); picked.add(i); const g');
  replace('approach, target, clearance, immediateGap, endGap, wallOK, wallCost, risk,','contacts, approach, target, clearance, immediateGap, endGap, wallOK, wallCost, risk,');
  replace('return {...chosen, target,','return {...chosen, assess: route=>evaluatePath(route.first,route.second,route.first>=8 ? {x:route.x,y:route.y,name:route.name}:undefined), target,');
  return Function('performance','key','updateMeal',s+'\nreturn planGrow47;')(undefined,key,o=>hook(o));
}
let hook=()=>null;
const basePlan=planner(candidate),recordPlan=candidate===recorded?basePlan:planner(recorded);
const same=(a,b)=>dist(a.x-b.x,a.y-b.y)<1e-8;
const counts={frames:rows.length,trackedEdibleFrames:0,changed:0,earlierNew:0,earlierBoth:0,guarded:0,escapeChanged:0};
const errors={3:[],6:[]};
const intercept={testedFrames:0,safeEarlyFrames:0,safeEarlyTracks:new Set(),laterVisible:0,laterContact:0,safeEarlierUnderGrid:0};
let old={x:1,y:0};
for(const [i,r] of rows.entries()){
  const f=frames[i],edible=new Set();
  const args=[r.objects,r.hud,r.map,r.speed,r.velocity,old,edition,r.capturedAt.timestamp??r.map?.observedAt??r.recordAt,/^(吞下|Ate )/.test(r.toast||''),true];
  hook=()=>null;const actual=recordPlan(...args);
  assert(same(actual,r.direction)&&actual.reason===r.reason&&Math.abs(actual.clearance-r.clearance)<1e-8);
  hook=o=>{if(tracked(o)) edible.add(key(o));return null;}; const base=basePlan(...args);
  if(actual.mapStatus!=='lost'){const {assess,contacts,...next}=actual;old=next;}
  const eligible=f.bodies.filter(o=>edible.has(key(o)) && f.seen.get(key(o)).vx!==undefined);
  if(!eligible.length) continue;
  counts.trackedEdibleFrames++;
  for(const o of eligible){
    const p=f.seen.get(key(o));
    for(const n of [3,6]){
      const j=i+n,to=frames[j]?.byId.get(p.id);
      if(!to)continue;
      const dt=(stamp(rows[j])-stamp(r))/1000;
      if(Math.abs(dt-n*.1)>.055)continue;
      const x=to.x-p.x,y=to.y-p.y;
      errors[n].push({id:p.id,base:dist(o.vx*dt-x,o.vy*dt-y),new:dist(p.vx*dt-x,p.vy*dt-y)});
    }
  }
  hook=o=>{const p=edible.has(key(o))&&f.seen.get(key(o));return p&&p.vx!==undefined?{vx:p.vx,vy:p.vy}:null;};
  const alt=basePlan(...args);
  // Aim at the prey's predicted world position after 0.3 s, allowing for inertia.
  // Only preceding/current observations influence the route. Later points score it.
  if(base.assess && alt.assess && !base.escaping && !base.recovering && !args[5].escaping && !args[5].escapeHold54?.active){
    intercept.testedFrames++;
    let picked=null;
    const models=[base,alt],original=models.map(m=>m.assess(base));
    const keep=(a,b)=>b.wallOK&&(!a.spawnWallOK||b.spawnWallOK)&&b.immediateGap>14&&b.clearance>14&&b.endGap>=0&&
      ['clearance','immediateGap','endGap','gain','discountedGain'].every(k=>b[k]>=a[k]-1e-8)&&b.wallCost<=a.wallCost+1e-8&&
      (b.wall47?.penalty??0)<=(a.wall47?.penalty??0)+1e-8&&b.risk<=a.risk+1e-8&&b.aimEvidence60.foodGrowth>=a.aimEvidence60.foodGrowth-1e-8;
    let earlyUnderGrid=false;
    const inertia=[1,2,3].reduce((a,k)=>a+.1*Math.exp(-.42*k),0);
    for(const o of eligible){
      const p=f.seen.get(key(o));
      const hx=o.x+p.vx*.3-r.velocity.x*inertia, hy=o.y+p.vy*.3-r.velocity.y*inertia;
      const norm=dist(hx,hy);if(!norm)continue;
      const x=hx/norm,y=hy/norm;
      if(same(base,{x,y}))continue;
      for(const second of [0,1,2,3,4,5,6,7,16]){
        const route={x,y,first:16,second,name:'intercept'};
        const proposed=models.map(m=>m.assess(route));
        const ahead=proposed.map((v,j)=>{
          const time=v.contacts.get(key(o))??Infinity;
          return time<=.60001 && time+.099<=(original[j].contacts.get(key(o))??Infinity);
        });
        if(!proposed.every((v,j)=>keep(original[j],v)))continue;
        if(ahead[1])earlyUnderGrid=true;
        if(ahead.every(Boolean) && (!picked||proposed[1].gain>picked.gain))picked={p,o,x,y,gain:proposed[1].gain};
      }
    }
    if(earlyUnderGrid)intercept.safeEarlierUnderGrid++;
    if(picked){
      intercept.safeEarlyFrames++;intercept.safeEarlyTracks.add(picked.p.id);
      const later=frames[i+3]?.byId.get(picked.p.id);
      if(later&&Math.abs((stamp(rows[i+3])-stamp(r))/1000-.3)<=.055){
        intercept.laterVisible++;
        const wx=picked.o.x+later.x-picked.p.x,wy=picked.o.y+later.y-picked.p.y;
        if(dist(wx-r.velocity.x*inertia-picked.x*r.speed*(.3-inertia),wy-r.velocity.y*inertia-picked.y*r.speed*(.3-inertia))<.68*(r.hud+picked.o.r))intercept.laterContact++;
      }
    }
  }
  if(same(base,alt))continue;
  counts.changed++;
  if(base.escaping||alt.escaping)counts.escapeChanged++;
  if(!base.assess||!alt.assess)continue;
  const pairs=[base,alt].map(m=>[m.assess(base),m.assess(alt)]);
  const earlier=pairs.map(([a,b])=>[...b.contacts].filter(([k,t])=>edible.has(k)&&t<=.60001&&t+.099<=(a.contacts.get(k)??Infinity)).map(([k])=>k));
  if(earlier[1].length)counts.earlierNew++;
  if(!earlier[0].some(k=>earlier[1].includes(k)))continue;
  counts.earlierBoth++;
  const holds=pairs.every(([a,b])=>b.wallOK&&(!a.spawnWallOK||b.spawnWallOK)&&
    ['clearance','immediateGap','endGap','gain'].every(k=>b[k]>=a[k]-1e-8)&&b.wallCost<=a.wallCost+1e-8&&b.risk<=a.risk+1e-8&&b.aimEvidence60.foodGrowth>=a.aimEvidence60.foodGrowth-1e-8);
  if(holds&&!base.escaping&&!alt.escaping&&!base.recovering&&!alt.recovering)counts.guarded++;
}
function median(xs){if(!xs.length)return null; const s=xs.slice().sort((a,b)=>a-b),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;}
function summarize(xs){
 const tracks=new Map();for(const r of xs){if(!tracks.has(r.id))tracks.set(r.id,[]);tracks.get(r.id).push(r.new-r.base);}
 return {points:xs.length,tracks:tracks.size,originalMedianPx:median(xs.map(r=>r.base)),candidateMedianPx:median(xs.map(r=>r.new)),improvedTracks:[...tracks.values()].filter(v=>median(v)<0).length,trackMedianPairedDifference:median([...tracks.values()].map(median))};
}
const result={edition,counts,intercept:{...intercept,safeEarlyTracks:intercept.safeEarlyTracks.size},horizons:Object.fromEntries([3,6].map(n=>[n/10,summarize(errors[n])]))};
fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n'); console.log(JSON.stringify(result));
