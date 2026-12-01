// Each snapshot uses absolute minimap coordinates. Player movement cannot create dot velocity.
function mapTracks65(map, now, previous) {
  const dots = map.growMarkers.filter(m => !m.red).map(m => ({
    x:m.x, y:m.y, area:m.area, lower:m.sizeLower, upper:m.sizeUpper
  }));
  const past = previous && now > previous.at && now-previous.at <= 260
    ? previous.frames.filter(f => now-f.at <= 850) : [];
  const frame = {at:now, dots};
  const middle = past.find(f => now-f.at <= 350 && now-f.at >= 140);
  const anchor = past.find(f => now-f.at >= 420);

  function match(point, list, gate) {
    let best, first=Infinity, second=Infinity;
    for (const other of list) {
      if (Math.max(point.area,other.area) > 2.4*Math.min(point.area,other.area)+1) continue;
      const distance=Math.hypot(point.x-other.x, point.y-other.y);
      if (distance < first) { second=first; first=distance; best=other; }
      else if (distance < second) second=distance;
    }
    return first<=gate && second-first>.8 ? best : null;
  }
  const motion = new Map();
  if (middle && anchor) {
    const dt=(now-anchor.at)/1000, split=(middle.at-anchor.at)/(now-anchor.at);
    for (const dot of dots) {
      const old=match(dot,anchor.dots,1.25+4.5*dt);
      if (!old || match(old,dots,1.25+4.5*dt)!==dot) continue;
      const dx=dot.x-old.x, dy=dot.y-old.y;
      if (Math.hypot(dx,dy)<.8) continue;
      const mid=match({...dot,x:old.x+dx*split,y:old.y+dy*split},middle.dots,1.1);
      if (!mid || match(mid,dots,1.4+4.5*(now-middle.at)/1000)!==dot) continue;
      const vx=dx*10400/map.width/dt, vy=dy*7200/map.height/dt;
      if (Math.hypot(vx,vy)<=460) motion.set(dot,{vx,vy});
    }
  }
  return {memory:{at:now,frames:[...past,frame]},dots:dots.map(d=>({...d,...motion.get(d)}))};
}

// Rank a region around each safe-looking white dot and retain alternatives in the same region.
function region65(scouts, map, hud, speed) {
  const reds=map.growMarkers.filter(m=>m.red).map(m=>({
    x:(m.x-map.player.x)*10400/map.width, y:(m.y-map.player.y)*7200/map.height
  }));
  const radius=Math.max(500,2*speed);
  const viable=scouts.filter(p=>p.marker65 && !(p.marker65.lower>45.6 && p.marker65.lower>=(hud-.5)/1.08));
  for (const dot of viable) {
    const m=dot.marker65;
    const likelySmall=m.upper>0 && m.upper<(hud-.5)/1.08;
    const neighbors=viable.filter(q=>q!==dot && Math.hypot(q.x-dot.x,q.y-dot.y)<radius);
    const danger=reds.reduce((sum,q)=>sum+Math.max(0,1-Math.hypot(q.x-dot.x,q.y-dot.y)/radius),0);
    dot.region65={neighbors:neighbors.length,danger,likelySmall,
      score:(likelySmall?1.3:1)*(1+.55*Math.min(3,neighbors.length))/
        ((1+dot.eta*.45)*(1+danger*2))};
  }
  viable.sort((a,b)=>b.region65.score-a.region65.score || a.eta-b.eta);
  const safer=viable.filter(p=>p.region65.danger<1.4);
  if (!safer.length) return [];
  const best=safer[0];
  return safer.filter(p=>Math.hypot(best.x-p.x,best.y-p.y)<=radius).slice(0,4);
}
