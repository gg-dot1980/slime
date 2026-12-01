// Shared by both native game planners. Switches also support frozen-frame ablation.
const features69 = {pair:true, edge:true, after:true};
function fill69(image,p) {
  const colors=[];
  for(const dx of [-.24,0,.24]) for(const dy of [-.25,.22,.35]) {
    const x=Math.round(p.x+dx*p.bw), y=Math.round(p.y+dy*p.bh);
    if(x<0 || x>=image.width || y<0 || y>=image.height) continue;
    const i=4*(y*image.width+x);
    colors.push([image.data[i],image.data[i+1],image.data[i+2]]);
  }
  if(colors.length<5) return null;
  return [0,1,2].map(k=>colors.map(c=>c[k]).sort((a,b)=>a-b)[colors.length>>1]);
}
function matchEdge69(objects,anchor,velocity,now,r) {
  if(!anchor || now<=anchor.at || now-anchor.at>190 || now-anchor.seen>600 ||
     anchor.upper*1.08>r-2) return null;
  const dt=(now-anchor.at)/1000;
  const px=anchor.x+((anchor.vx||0)-(velocity?.x||0))*dt;
  const py=anchor.y+((anchor.vy||0)-(velocity?.y||0))*dt;
  const near=objects.filter(o=>o.npc && Math.hypot(o.x-px,o.y-py)<Math.max(42,anchor.upper));
  if(near.length!==1) return null;
  const o=near[0];
  if(!o.edge69 || !o.clipped || !o.labelSeen || !o.fill69 || o.isRed || o.blocked ||
     o.selfOutline68 || o.playerOutline57 || o.foodPair67 ||
     Math.sign(o.x)!==Math.sign(anchor.x) || Math.abs(anchor.x)<192-1.6*anchor.upper ||
     Math.abs(o.visualR-anchor.visualR)>Math.max(5,.15*anchor.visualR) ||
     o.fill69.some((v,k)=>Math.abs(v-anchor.fill[k])>12)) return null;
  return o;
}
function safe69(p,base) {
  return p.wallOK && (!base.spawnWallOK || p.spawnWallOK) && p.clearance>14 &&
    p.immediateGap>14 && p.endGap>=0 && p.clearance>=base.clearance-1e-8 &&
    p.immediateGap>=base.immediateGap-1e-8 && p.endGap>=base.endGap-1e-8 &&
    p.wallCost<=base.wallCost+1e-8 && p.risk<=base.risk+1e-8 &&
    (p.wall47?.penalty||0)<=(base.wall47?.penalty||0)+1e-8;
}
function route69(base,routes,after,hasHazards) {
  let best=base;
  if(after && hasHazards && (base.clearance<65 || base.immediateGap<65)) {
    for(const p of routes) if(safe69(p,base) && p.clearance>=base.clearance+8 &&
        (best===base || p.clearance>best.clearance || p.clearance===best.clearance && p.score>best.score)) best=p;
    if(best!==base) return {...best,action69:'after-clearance'};
  }
  if(!features69.pair) return base;
  const value=p=>p.aimEvidence60?.pairValue69||0;
  for(const p of routes) if(value(p)>value(best)+.1 && safe69(p,base) &&
      p.aimEvidence60.visiblePreyGrowth>=base.aimEvidence60.visiblePreyGrowth-1e-8 &&
      p.gain>=base.gain-1e-8) best=p;
  return best===base?base:{...best,action69:'pair'};
}
function planGrow47(objects,r,map,speed,velocity,heading,edition,now,toast,analog=false) {
  const native=analog && r>=60 && map?.viewWidth===384 && map.viewHeight===467 && map.pixelRatio===1 &&
    !map.stale && Number.isFinite(now);
  if(!native) return planParent68(objects,r,map,speed,velocity,heading,edition,now,toast,analog);
  const prior=heading?.pursuit69;
  const after=features69.after && (map.bite69 || (prior && now-prior.biteAt<=350));
  const edge=features69.edge && !after && !heading?.escaping && !heading?.escapeHold54?.active &&
    matchEdge69(objects,prior?.anchor,velocity,now,r);
  const list=edge?objects.map(o=>o===edge?{...o,edgeUpper69:Math.max(prior.anchor.upper,o.visualR+3)}:o):objects;
  const old=after?{...heading,target:null,chase46:null}:heading;
  const d=planParent68(list,r,{...map,after69:!!after},speed,velocity,old,edition,now,toast,analog);
  const target=d.target;
  let anchor=null;
  if(!d.escaping && !d.recovering && target?.edible && !target.mapOnly && target.fill69 &&
      (aimableBody60(target) || target.edgeUpper69)) {
    anchor={x:target.x,y:target.y,vx:target.vx,vy:target.vy,fill:target.fill69,
      upper:target.edgeUpper69?prior.anchor.upper:Math.max(target.upper,target.visualR+3),
      visualR:target.edgeUpper69?prior.anchor.visualR:target.visualR,
      at:now,seen:target.edgeUpper69?prior.anchor.seen:now};
  }
  Object.defineProperty(d,'pursuit69',{value:{anchor,biteAt:map.bite69?now:(prior?.biteAt??-Infinity)}});
  if(edge || after || d.action69) d.review69={edgeMatched:!!edge,edgeSelected:!!target?.edgeUpper69,
    after:!!after,action:d.action69||null,pairValue:d.aimEvidence60?.pairValue69||0};
  return d;
}
