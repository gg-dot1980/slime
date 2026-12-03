// Compare the food-and-prey route with the native local escape using the same visual contacts.
function preferLocalEscape(base, global, r, speed, velocity, map, edition) {
  if(base.mapStatus==='lost' || !map?.player||base.recovering) return true;
  if(edition==='v2.22'&&r>=186)return false;
  const hazards=(perceptionSignals.scene?.hazards||[]).filter(o=>
    o.hard && (o.mapOnly || !o.ghost95&&!o.playerOutline57&&!o.selfOutline68) &&
    Math.hypot(o.x,o.y) < 650 +.72*(r+(o.upper||o.r)));
  if(!hazards.length)return false;
  let nx=base.x,ny=base.y;
  if(!base.joystickAim60){nx=Math.abs(nx)>.25?Math.sign(nx):0;ny=Math.abs(ny)>.25?Math.sign(ny):0}
  const norm=Math.hypot(nx,ny)||1;
  nx/=norm;ny/=norm;
  let walls=[map.player.x/map.width*10400,(1-map.player.x/map.width)*10400,
     map.player.y/map.height*7200,(1-map.player.y/map.height)*7200];
  walls=walls.map((d,i)=>Number.isFinite(map.visibleWalls?.[i])?map.visibleWalls[i]:d);
  function route(dx,dy) {
    let minimum=Infinity;
    for(let i=1;i<=7;i++){
      const t=.17*i, lag=(1-Math.exp(-4.2*t))/4.2;
      const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
      const x=clamp(speed*dx*(t-lag)+velocity.x*lag,Math.min(0,r-walls[0]),Math.max(0,walls[1]-r));
      const y=clamp(speed*dy*(t-lag)+velocity.y*lag,Math.min(0,r-walls[2]),Math.max(0,walls[3]-r));
      for(const o of hazards){
        const mr=.72*(r+(o.upper||o.r||r*1.2));
        const uncertainty=o.mapOnly?45:o.clipped?17:8;
        const gap=Math.hypot(o.x+(o.vx||0)*t-x,o.y+(o.vy||0)*t-y)-mr-uncertainty;
        minimum=Math.min(minimum,gap);
      }
    }
    return minimum;
  }
  const g=route(global.x,global.y);
  return g<35 && route(nx,ny)>g+2 || g<0&&base.escaping;
}
