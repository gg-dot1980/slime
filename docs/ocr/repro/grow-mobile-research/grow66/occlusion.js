// All positions in the remembered point are in absolute visible minimap pixels.
function occludedPoint66(map, observed, heading, now, hud) {
  const previous=heading?.blindState66;
  if (!previous || now<=previous.at || now-previous.at>250) return null;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const contradicted=p=>map.growMarkers.some(m=>dist(m,p)<(m.red?3.5:1.6));
  const allowed=p=>!contradicted(p) && now-p.seen<=1600 && dist(p,map.player)<=p.distance+.65 &&
      dist(p,map.player)>1.1;
  if (previous.point && allowed(previous.point)) return previous.point;
  const recent=heading.mapHistory65?.frames;
  if (!recent || recent.length<2) return null;
  const latest=recent[recent.length-1], prior=recent[recent.length-2];
  if (latest.at!==previous.at || latest.at-prior.at>250) return null;
  const candidates=[];
  for (const m of latest.dots) {
    const distance=dist(previous.player,m);
    if (distance<2.5 || distance>7 || (m.lower>45.6 && m.lower>=(hud-.5)/1.08)) continue;
    const aligned=((m.x-previous.player.x)*heading.x+(m.y-previous.player.y)*heading.y)/distance;
    if (aligned<.70 || dist(m,map.player)>distance+.25) continue;
    if (prior.dots.filter(d=>dist(d,m)<=1.25).length!==1 ||
        latest.dots.some(d=>d!==m && dist(d,m)<2.25)) continue;
    const p={x:m.x,y:m.y,seen:latest.at,distance,r:Math.min(hud*.8,38*Math.sqrt(m.area/Math.PI))};
    if (allowed(p)) candidates.push(p);
  }
  return candidates.length===1 ? candidates[0] : null;
}

function finishBlind66(d, context, point, map, now, hud) {
  if (!point || !context || d.eligibleNpc || d.escaping || d.recovering || d.nearWall58 ||
      d.mapStatus!=='visible' || d.target?.npc && !d.target.mapOnly) return d;
  const old=d.aimEvidence60?.blindEntry66 ?? Infinity;
  let choice;
  for (const route of context.routes) {
    const t=route.aimEvidence60?.blindEntry66;
    if (t==null || t+.199999>old || Math.hypot(route.x-d.x,route.y-d.y)<1e-8) continue;
    if (!route.wallOK || (d.spawnWallOK && !route.spawnWallOK) ||
        route.clearance<=14 || route.immediateGap<=14 || route.endGap<0 ||
        ['gain','discountedGain','clearance','immediateGap','endGap'].some(k=>!(route[k]>=d[k]-1e-8)) ||
        route.risk>d.risk+1e-8 || route.wallCost>d.wallCost+1e-8 ||
        (route.wall47?.penalty||0)>(d.wall47?.penalty||0)+1e-8 ||
        route.aimEvidence60.foodGrowth<d.aimEvidence60.foodGrowth-1e-8) continue;
    if (!choice || t<choice.aimEvidence60.blindEntry66 ||
        (t===choice.aimEvidence60.blindEntry66 && route.score>choice.score)) choice=route;
  }
  if (!choice) return d;
  const target={x:(point.x-map.player.x)*10400/map.width,y:(point.y-map.player.y)*7200/map.height,
                r:point.r,mapOnly:true,npc:true,growth:0};
  return {...context.describe({...choice,target}),scoutView64:{
    mode:'occluded',moving:false,neighbors:0,entry:choice.aimEvidence60.blindEntry66,
    lastX:point.x,lastY:point.y,ageMs:now-point.seen}};
}
