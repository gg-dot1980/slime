// Compare short, continuous steering commands against the native heading before size 65.
// Score each food at most once and include a turn after the first 0.35 seconds.
function earlyFoodChain(base,objects,r,map,speed,velocity,old,edition,now,toast,analog){
  if(r>=65 || !analog || !map?.player || map.stale || base.recovering || base.mapStatus==='lost')
    return base;
  const hyp=Math.hypot;
  const scene=perceptionSignals.scene;
  if(!scene)return base;
  const foods=objects.filter(o=>!o.npc&&!o.mapOnly&&o.r>=4&&o.r<=17&&hyp(o.x,o.y)>r-3);
  const prey=scene.meals.filter(o=>o.npc&&!o.mapOnly&&!o.ghost95&&o.edible&&o.r>7&&o.r<r/1.08);
  if(foods.length===0 && prey.length===0)return base;
  const dangers=scene.hazards.filter(o=>o.hard&&!o.ghost95&&(!o.mapOnly||o.mapRed||o.isRed)&&hyp(o.x,o.y)<570);
  const walls=[map.player.x/map.width*10400,(1-map.player.x/map.width)*10400,
     map.player.y/map.height*7200,(1-map.player.y/map.height)*7200];
  for(let i=0;i<4;i++)if(Number.isFinite(map.visibleWalls?.[i]))walls[i]=map.visibleWalls[i];
  let bx=base.x,by=base.y;
  if(!base.joystickAim60){bx=Math.abs(bx)>.25?Math.sign(bx):0;by=Math.abs(by)>.25?Math.sign(by):0}
  const bd=hyp(bx,by)||1;bx/=bd;by/=bd;
  const meals=foods.map(f=>({x:f.x,y:f.y,vx:0,vy:0,reach:r+.5*f.r-.8,gain:.4}));
  for(const q of prey)meals.push({x:q.x,y:q.y,vx:q.vx||0,vy:q.vy||0,reach:.69*(r+q.r),gain:.75*(Math.sqrt(r*r+.55*q.r*q.r)-r)});
  const dirs=[[bx,by]];
  for(let i=0;i<24;i++){const a=i*Math.PI/12;dirs.push([Math.cos(a),Math.sin(a)]);}
  for(const q of meals){const x=q.x+.33*q.vx-.13*velocity.x,y=q.y+.33*q.vy-.13*velocity.y,n=hyp(x,y);if(n>0)dirs.push([x/n,y/n]);}
  const steer=(s,dx,dy,steps)=>{
    let {x,y,vx,vy,t,hits,gain,risk,lastDanger}=s;
    for(let i=0;i<steps;i++){
      t+=.10;
      // Empirical 60-Hz steering response integrated over one 100-ms controller period.
      x+=dx*speed*.10+(vx-dx*speed)*.079; y+=dy*speed*.10+(vy-dy*speed)*.079;
      vx+=(dx*speed-vx)*.353;vy+=(dy*speed-vy)*.353;
      const ox=x,oy=y;
      x=Math.max(Math.min(0,r-walls[0]),Math.min(Math.max(0,walls[1]-r),x));
      y=Math.max(Math.min(0,r-walls[2]),Math.min(Math.max(0,walls[3]-r),y));
      risk+=.0007*hyp(x-ox,y-oy);
      let gap=Infinity;
      for(const q of dangers){const rad=q.upper||q.r||r*1.5;
        const a=hyp(q.x+(q.vx||0)*t-x,q.y+(q.vy||0)*t-y)-.72*(rad+r)-(q.mapOnly?22:6);
        gap=Math.min(gap,a);}
      if(gap<25)risk=Math.max(risk,Math.min(100,Math.max(0,25-gap))/(1+t)*.2);
      lastDanger=gap;
      for(let j=0;j<Math.min(30,meals.length);j++){const mask=1<<j;if(hits&mask)continue;
        const q=meals[j];if(hyp(q.x+q.vx*t-x,q.y+q.vy*t-y)<=q.reach){
          gain+=q.gain/(.5+t);hits|=mask;}}
    }
    return {x,y,vx,vy,t,hits,gain,risk,lastDanger};
  };
  const start={x:0,y:0,vx:velocity.x,vy:velocity.y,t:0,hits:0,gain:0,risk:0,lastDanger:Infinity};
  const scratch=[];
  for(const [dx,dy] of dirs){
    const early=steer(start,dx,dy,4),direct=steer(early,dx,dy,5);
    const align=(dx*bx+dy*by);
    const score=direct.gain-direct.risk+.16*align+.035*(dx*old.x+dy*old.y);
    scratch.push({dx,dy,early,score});
  }
  // A profitable curved route can begin with a different command than the direct ray.
  const baseOption=scratch[0];
  scratch.sort((a,b)=>b.score-a.score);
  const options=[baseOption,...scratch.slice(0,5)];
  for(const q of options){for(const [dx,dy] of dirs){
    const tail=steer(q.early,dx,dy,5);
    q.score=Math.max(q.score,tail.gain-tail.risk+.16*(q.dx*bx+q.dy*by)+.035*(q.dx*old.x+q.dy*old.y));
  }}
  const best=options.reduce((a,b)=>a.score>b.score?a:b);
  if(best.score<baseOption.score+.16||best===baseOption)return base;
  return {...base,x:best.dx,y:best.dy,joystickAim60:{kind:'early-food-chain'}};
}
