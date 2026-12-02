// Prefer a persistent, unvisited waypoint when growth and visible food both fall.
let laneSamples = [], laneDryTrail = [], laneWaypoint = null, lanePrevious = -Infinity;
function laneChoice(base, objects, r, map, speed, v, old, edition, now, toast, analog) {
  if (now <= lanePrevious || r < 150 || r >= 186) {
    laneSamples = []; laneDryTrail = []; laneWaypoint = null;
  }
  lanePrevious = now;
  const facts = window.audit95;
  if (!analog || edition !== 'v2.22' || r < 150 || r >= 186 || !facts ||
      !map?.player || map.stale || !map.width || !map.height || !speed) return base;
  const sx = 10400 / map.width, sy = 7200 / map.height;
  const gx = map.player.x * sx, gy = map.player.y * sy, hyp = Math.hypot;
  const food = objects.filter(o => !o.npc && !o.clipped && !o.blocked && !o.mapOnly &&
    o.r >= 4 && o.r <= 17 && hyp(o.x,o.y) >= r - 5);
  laneSamples.push({time:now, size:r, count:food.length});
  laneSamples = laneSamples.filter(p => now - p.time <= 2900);
  const recent = laneSamples.filter(p => now - p.time <= 900);
  const lowFood = recent.reduce((n,p) => n + p.count,0) <= .8 * recent.length;
  const stalled = now - laneSamples[0].time >= 2600 && r - laneSamples[0].size <= 1;
  if (lowFood && stalled && (!laneDryTrail.length || now-laneDryTrail.at(-1).time >= 800)) {
    laneDryTrail = laneDryTrail.filter(p => now-p.time < 60000);
    laneDryTrail.push({x:gx,y:gy,time:now});
  }
  const protectedAction = base.recovering || base.escaping || base.mapStatus === 'lost' ||
    old?.escapeHold54?.active || base.pass100 || base.passStart100 || base.passEvent100 ||
    (base.target?.npc && !base.target.mapOnly && base.target.edible) ||
    facts.meals.some(q => q.npc && !q.mapOnly && !q.blocked && q.edible && !q.ghost95);
  const canPickUp = food.some(q => {
    const s = Math.min(.85*speed,Math.max(0,q.x*base.x + q.y*base.y));
    return hyp(q.x-s*base.x,q.y-s*base.y) < r + .45*q.r;
  });
  if (protectedAction || !stalled || !lowFood || canPickUp) {
    laneWaypoint = null;
    return base;
  }
  const dots = (map.growMarkers || []).map(q=>({
    x:(q.x-map.player.x)*sx,y:(q.y-map.player.y)*sy,red:q.red,area:q.area,upper:q.sizeUpper
  })).filter(q=>hyp(q.x,q.y)<2100);
  const unsafe = facts.hazards.filter(q => q.hard && !q.mapOnly && !q.ghost95);
  const reds = dots.filter(q=>q.red===true);
  const leads = dots.filter(q=>q.red===false && q.area>=2 && q.area<=19 &&
    (!q.upper || q.upper<=r*.9) && hyp(q.x,q.y)>280);
  const directions = Array.from({length:16},(_,k)=>k*Math.PI/8);
  directions.push(Math.atan2(base.y,base.x));
  for (const q of leads) directions.push(Math.atan2(q.y,q.x));
  if (laneWaypoint && (now>=laneWaypoint.until || hyp(laneWaypoint.x-gx,laneWaypoint.y-gy)<170)) laneWaypoint=null;
  const priorAngle = laneWaypoint ? Math.atan2(laneWaypoint.y-gy,laneWaypoint.x-gx) : null;
  if (priorAngle!==null) directions.push(priorAngle);
  const distance = Math.min(940,Math.max(600,speed*3.2));
  const trail = laneDryTrail.filter(p=>now-p.time>2200);
  let best = null;
  for (const angle of directions) {
    const dx=Math.cos(angle),dy=Math.sin(angle),x=distance*dx,y=distance*dy;
    const inside = Math.min(gx+x,10400-gx-x,gy+y,7200-gy-y);
    if (inside<r+60) continue;
    let blocked=false;
    for (const q of unsafe) {
      // Compare future positions at the same time, including own turning inertia.
      let px=0,py=0,vx=v.x,vy=v.y;
      for (let i=1;i<=6;i++) {
        vx+=(dx*speed-vx)*.62; vy+=(dy*speed-vy)*.62; px+=vx*.25;py+=vy*.25;
        if (hyp(px-q.x-(q.vx||0)*i*.25,py-q.y-(q.vy||0)*i*.25) <
            .72*(r+(q.upper||q.r||200))+(q.buffer||15)+35) { blocked=true; break; }
      }
      if (blocked) break;
    }
    if (blocked) continue;
    let redClearance=1000;
    for (const q of reds) {
      const start=hyp(q.x,q.y);
      const d=Math.max(0,Math.min(distance,q.x*dx+q.y*dy));
      const gap=hyp(q.x-d*dx,q.y-d*dy);
      if (d>20 && gap<Math.min(start-10,330)) {blocked=true;break;}
      redClearance=Math.min(redClearance,hyp(q.x-x,q.y-y),d>20?gap:1000);
    }
    if (blocked) continue;
    let lead=0;
    for (const q of leads) {
      const finish=hyp(q.x-x,q.y-y),start=hyp(q.x,q.y);
      lead=Math.max(lead,Math.max(0,1-finish/900)*Math.min(1,Math.max(0,start-finish)/400));
    }
    const novelty=trail.reduce((sep,q)=>Math.min(sep,hyp(q.x-gx-x,q.y-gy-y)),750);
    const score=2*lead+1.8*novelty/750+1.6*Math.min(1,redClearance/800)+
      .55*Math.min(1,inside/700)+.32*(base.x*dx+base.y*dy)+
      (priorAngle===null?0:1.2*Math.cos(angle-priorAngle));
    if (!best || score>best.score) best={dx,dy,x:gx+x,y:gy+y,score,angle};
  }
  if (!best) {laneWaypoint=null;return base;}
  if (priorAngle===null || Math.cos(best.angle-priorAngle)<.91) {
    laneWaypoint={x:best.x,y:best.y,until:now+2600};
  }
  return {...base,x:best.dx,y:best.dy,joystickAim60:{kind:'mid-lane'}};
}
