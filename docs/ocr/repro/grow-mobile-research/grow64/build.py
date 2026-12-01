"""Build the Grow64 mobile search policy from a pinned Grow63 HTML."""
from pathlib import Path
import hashlib
import sys
source,destination=map(Path,sys.argv[1:])
assert hashlib.sha256(source.read_bytes()).hexdigest()=='935dc6b482a4b80745aef1fb97497cf0f0b1989487a5edcee0b5d15e18bfbf96'
s=source.read_text()
def replace(a,b,n):
    global s
    assert s.count(a)==n,a
    s=s.replace(a,b)
replace('deferred58, aim60) {','deferred58, aim60, contexts64) {',2)
replace('npcToast, analogJoystick = false) {','npcToast, analogJoystick = false, contexts64) {',1)
replace('npcToast,deferred58,aim60);','npcToast,deferred58,aim60,contexts64);',1)
replace('function planGrow47(objects, r, map, speed, velocity, heading, edition, now, toast, analog = false) {','function planGrowParent62(objects, r, map, speed, velocity, heading, edition, now, toast, analog, contexts64) {',1)
replace('heading, edition, now, toast, analog);','heading, edition, now, toast, analog, contexts64);',1)
replace('  // White dots are scouting destinations only.', '''  const viewDots64 = [];
  // White dots are scouting destinations only.''',2)
replace('    if (map.scoutFocus62) {','''    if (contexts64 && !meals.some(o => !o.food)) {
      const near = scouts.filter(p => !p.mobileScout56 && Math.hypot(p.x,p.y) <= speed*2.2+290);
      near.sort((a,b) => a.eta-b.eta);
      viewDots64.push(...near.slice(0,4));
    }
    if (map.scoutFocus62) {''',2)
replace('    let firstLeg, foodGrowth', '    let viewEntry64;\n    let firstLeg, foodGrowth',2)
replace('      x += vx * dt; y += vy * dt;', '''      x += vx * dt; y += vy * dt;
      if (!viewEntry64 && viewDots64.length) {
        const dot = viewDots64.find(p => insideSearchView64(p.x-x, p.y-y, p.r, r));
        if (dot) viewEntry64 = {t, dot};
      }''',2)
replace('firstLeg, foodGrowth, earlyNpcGrowth, visiblePreyGrowth}', 'firstLeg, foodGrowth, earlyNpcGrowth, visiblePreyGrowth, ...(viewEntry64 ? {viewEntry64} : {})}',2)
replace('  function describeChoice58(chosen) {','''  function describeChoice58(chosen) {
    if (viewDots64.length && chosen.aimEvidence60 && !escaping && !recovering) {
      contexts64.set(chosen.aimEvidence60, {routes:safe, describe:describeChoice58});
    }''',2)
anchor='let totals46=null;'
replace(anchor,'''// Use a visible minimap dot as a search waypoint, without assigning it prey growth.
function insideSearchView64(x,y,radius,hud) {
  const margin = Math.max(16, radius);
  if (Math.abs(x)+margin>192 || Math.abs(y)+margin>233.5 ||
      Math.hypot(x,y)<.9*hud+margin) return false;
  // The on-screen minimap and its caption obscure this part of the arena.
  return !(x+192+margin>253 && y+233.5+margin>54 && y+233.5-margin<174);
}

function planGrow47(objects, r, map, speed, velocity, heading, edition, now, toast, analog = false) {
  const active = analog && r>=60 && map?.viewWidth===384 && map.viewHeight===467 &&
    map.pixelRatio===1 && !map.stale && !heading?.escaping && !heading?.escapeHold54?.active;
  const contexts = active ? new Map() : null;
  const base = planGrowParent62(objects,r,map,speed,velocity,heading,edition,now,toast,analog,contexts);
  const context = contexts?.get(base.aimEvidence60);
  if (!context || base.eligibleNpc || base.escaping || base.recovering || base.nearWall58 ||
      base.mapStatus!=='visible') return base;
  const oldTime=base.aimEvidence60.viewEntry64?.t ?? Infinity;
  let choice;
  for (const route of context.routes) {
    const entry=route.aimEvidence60?.viewEntry64;
    if (!entry || entry.t+.299999>oldTime || Math.hypot(route.x-base.x,route.y-base.y)<1e-8) continue;
    if (!route.wallOK || (base.spawnWallOK && !route.spawnWallOK) ||
        route.clearance<=14 || route.immediateGap<=14 || route.endGap<0 ||
        ['clearance','immediateGap','endGap','gain','discountedGain'].some(k=>!(route[k]>=base[k]-1e-8)) ||
        route.risk>base.risk+1e-8 || route.wallCost>base.wallCost+1e-8 ||
        (route.wall47?.penalty||0)>(base.wall47?.penalty||0)+1e-8 ||
        route.aimEvidence60.foodGrowth<base.aimEvidence60.foodGrowth-1e-8) continue;
    if (!choice || entry.t<choice.aimEvidence60.viewEntry64.t ||
        (entry.t===choice.aimEvidence60.viewEntry64.t && route.score>choice.score)) choice=route;
  }
  if (!choice) return base;
  const {t,dot}=choice.aimEvidence60.viewEntry64;
  return {...context.describe({...choice,target:dot}),
    scoutView64:{parentEntry:Number.isFinite(oldTime)?oldTime:null,entry:t}};
}

'''+anchor,1)
destination.write_text(s)
