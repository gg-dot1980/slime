const v213Factory = (() => {
  "use strict";
// BEGIN MATURE-SIZE HISTORY
// On the early edition NPCs only grow while alive. Retain a reliable observed
// lower radius bound while a clearly separated dot keeps a consistent trajectory.
// The upper estimate only discounts small, still-isolated targets for valuation.
function createMonotoneReader(){
 let tracks=new Map();
 return (world,hud,now)=>{
    const next=new Map(),actors=world.actors;
    for(const p of actors){
      const previous=tracks.get(p.id),nearby=actors.some(q=>q.id!==p.id&&!q.age&&Math.hypot(q.x-p.x,q.y-p.y)<240);
      const clean=!p.age && p.confidence>.8 && !nearby && Math.hypot(p.dx,p.dy)>500;
      const dt=previous?(now-previous.now)/1000:0;
      const continuous=previous&&dt<1.4&&Math.hypot(previous.x+previous.vx*dt-p.x,previous.y+previous.vy*dt-p.y)<100 &&
         (!Number.isFinite(p.rMax)||p.rMax+10>=previous.lo);
      let lo=continuous?previous.lo:0, softUpper=continuous?previous.hi:Infinity,previousClean=continuous&&previous.clean;
      if(nearby){softUpper=Infinity;lo=clean?p.rMin:0;}
      if(clean&&previousClean){
        lo=Math.max(lo,p.rMin||0,p.red?(hud-.5)*1.12:0);
        if(Number.isFinite(p.rMax))softUpper=Math.min(p.rMax,softUpper+1.7*dt);
        if(previous.red&&!p.red&&hud>=previous.hud)softUpper=Math.min(softUpper,(hud+.5)*1.12+1);
      }else softUpper+=1.9*dt;
      if(clean && hud<=25.5 && !p.red)softUpper=Math.min(softUpper,23);
      if(softUpper<lo)softUpper=Infinity;
      next.set(p.id,{x:p.x,y:p.y,vx:p.vx,vy:p.vy,lo,hi:softUpper,clean,red:p.red,hud,now});
      if(lo>p.rMin+1)p.rMin=lo;
      p.persistedLower=lo;p.softUpper=softUpper;
    }
    tracks=next;
    return world;
 };
}
// Conservatively annotate the existing minimap tracks with player-visible
// evidence. Call once per controller tick; use a fresh reader at game start.
function createSlimeSizeHistory(edition) {
  const cap=edition==='v2.22'?200:Infinity;
  let past=[],memory=new Map(),previousHud=null,first=true,prevNow=-Infinity;
  const dist=(x,y,a,b)=>Math.hypot(x-a,y-b);
  function birthIntervals(hud,initial,lower,upper){
    const a=initial?25:hud-.5,b=initial?25:hud+.5;
    const priors=edition==='v2.22'?[[.48*a,.88*b],[1.16*a,2.88*b],[3.44*a,6.2*b]]:[[12,22],[29,72],[86,155]];
    return priors.map(([low,high])=>[Math.max(lower,Math.min(cap,low)),Math.min(upper,Math.min(cap,high),1.12*b)])
      .filter(([lo,hi])=>lo<=hi);
  }
  return function decorate(image,map,hud,now){
    if(!map?.player||!Number.isFinite(hud))return map;
    const {width:w,data:d}=image,mw=Math.min(144,w*.26),scale=mw/10400,left=w-mw-15,top=70;
    const fx=Math.floor(left),fy=Math.floor(top),nx=Math.ceil(mw)+1,ny=Math.ceil(7200*scale)+1;
    // Any visible marking, including a view rectangle or a player dot, makes
    // that earlier neighbourhood ineligible as evidence of clear space.
    const occ=new Uint8Array(nx*ny);
    for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const i=((fy+y)*w+fx+x)*4;
      occ[y*nx+x]=Math.abs(d[i]-32)>5||Math.abs(d[i+1]-50)>5||Math.abs(d[i+2]-56)>5?1:0;
    }
    if(now<=prevNow||now-prevNow>350){past=[];memory=new Map();}
    prevNow=now;
    const isolated=(o,range)=>!map.actors.some(q=>q!==o&&q.age<.45&&dist(o.x,o.y,q.x,q.y)<range);
    function clearPatch(p,a,rad){
      const x=left-fx+a.x*scale,y=top-fy+a.y*scale;
      if(x-rad<1||y-rad<1||x+rad>=nx-1||y+rad>=ny-1)return false;
      for(let yy=Math.floor(y-rad);yy<=Math.ceil(y+rad);yy++)for(let xx=Math.floor(x-rad);xx<=Math.ceil(x+rad);xx++){
        const dx=xx+.5-x,dy=yy+.5-y;if(dx*dx+dy*dy<=rad*rad&&p[yy*nx+xx])return false;
      }
      return true;
    }
    function isolatedWhite(a){
      const cx=left-fx+a.x*scale,cy=top-fy+a.y*scale;
      if(cx<5||cy<5||cx>nx-5||cy>ny-5)return false;
      let sum=0,sx=0,sy=0,bright=0;
      const cells=[];
      for(let y=Math.floor(cy-4.7);y<=cy+4.7;y++)for(let x=Math.floor(cx-4.7);x<=cx+4.7;x++){
        const dx=x+.5-cx,dy=y+.5-cy;if(dx*dx+dy*dy>4.7*4.7)continue;
        const i=((fy+y)*w+fx+x)*4, rr=d[i]-32,gg=d[i+1]-50,bb=d[i+2]-56;
        const alpha=(rr*179+gg*188+bb*169)/95906;
        if(alpha>.04 && (Math.abs(rr-179*alpha)>9||Math.abs(gg-188*alpha)>9||Math.abs(bb-169*alpha)>9))return false;
        if(alpha>.04){sum+=alpha;sx+=(x+.5)*alpha;sy+=(y+.5)*alpha;}
        if(alpha>.72)bright++;
        cells.push([x+.5,y+.5,Math.max(0,alpha)]);
      }
      if(sum<3||sum>30||bright<1)return false;
      const x=sx/sum,y=sy/sum,rad=Math.sqrt(sum/Math.PI);
      if(Math.hypot(x-cx,y-cy)>.78)return false;
      let error=0;
      for(const v of cells){
        const ideal=Math.max(0,Math.min(1,rad+.5-Math.hypot(v[0]-x,v[1]-y)));
        error+=Math.abs(ideal-v[2]);
      }
      return error/sum<.29;
    }
    const result=[],newMemory=new Map();
    for(const a of map.actors){
      const old=memory.get(a.id),near=dist(a.x,a.y,map.player.x,map.player.y),nowClean=a.age===0&&a.confidence>=.82;
      const highNow=a.fitSource==='full'||a.fitSource==='new'||a.fitSource===undefined;
      const sat=(a.markerRadius??Math.min(3,a.r/38))>=2.67;
      let disk=null;
      const cleanDisk=()=>disk??(disk=isolatedWhite(a));
      const cleanCurrent=a.age===0&&near>630 && (nowClean&&highNow||!a.red&&cleanDisk());
      const observedMin=a.rMin||0,observedMax=Math.min(cap,a.rMax??Infinity);
      let claim=old?.claim, transition=old?.transition??null,birth=old?.birth??null;
      // Position and colour checks ensure that an old track does not transfer
      // its size estimate across a split or a sudden neighbouring detection.
      const reassigned=old&&dist(old.x,old.y,a.x,a.y)>Math.max(100,240*(now-old.t)/1000);
      if(reassigned){claim=null;transition=null;birth=null;}
      if(!old||reassigned||(!birth&&!claim&&a.age===0&&!a.red&&near>630)) {
        const initial=first&&hud===25&&dist(map.player.x,map.player.y,5200,3600)<55;
        const radius=a.markerRadius??Math.min(3,Math.max(1.2,a.r/38));
        const clearBefore=past.length>=3&&past.at(-1).t-past.at(-3).t>=130&&now-past.at(-3).t<=460&&
          past.slice(-3).every(p=>clearPatch(p.occ,a,3.15));
        if(!a.red&&cleanCurrent&&near>=640&&near<=2130&&isolated(a,Math.max(300,(radius+1.0)/scale))&&(initial||clearBefore)){
          const ints=birthIntervals(hud,initial,observedMin,observedMax);
          if(ints.length)birth={t:now,size:hud,initial,saw:1,lo:ints[0][0],hi:ints.at(-1)[1],intervals:ints,confirmed:initial};
        }
      }else if(birth&&!birth.confirmed){
        if(a.red||a.age>0||!cleanCurrent||now-birth.t>400||!isolated(a,300))birth=null;
        else if(now-birth.t>=45)birth={...birth,confirmed:true,saw:2};
      }
      if(!reassigned&&old?.red&&!a.red&&cleanCurrent&&old.clean&&previousHud!==null&&hud>previousHud+1&&
         now-old.t<=230&&Math.abs(old.marker-(a.markerRadius??3))<.5 && isolated(a,350)){
        const lo=Math.max(observedMin,1.12*(previousHud-.5)),hi=Math.min(observedMax,1.12*(hud+.5));
        if(lo<=hi)transition={t:now,lo,hi};
      }
      if(a.red){
        birth=null;transition=null;claim=null;
      }else{
        if(birth?.confirmed&&!claim&&now-birth.t<450)
          claim={source:birth.initial?'initial-white':'isolated-birth',t:birth.t,lo:birth.lo,hi:birth.hi};
        if(transition&&now-transition.t<30)claim={source:'red-to-white',...transition};
      }
      let evidence=null;
      if(claim){
        const age=(now-claim.t)/1000;
        const contact=map.actors.some(q=>q.id!==a.id&&q.age<.65&&dist(a.x,a.y,q.x,q.y)<Math.max(230,.72*(Math.min(claim.hi,200)+Math.min(220,q.rMax??220))+90));
        if(age>7||a.red||reassigned||contact&&age>.12||a.age>.40){claim=null;}
        else{
          // Small food can increase size between measurements. An unknown close
          // NPC contact retires the inference. These working bounds are labelled.
          const lo=Math.max(observedMin,claim.lo-.8),hi=Math.min(observedMax,claim.hi+.45+age*.95);
          if(lo<=hi)evidence={source:claim.source,ageSeconds:age,lower:lo,upper:hi,positivePrey:hi*1.08<hud-.5,
            uncertainGrowth:age>.05,birthIntervals:birth?.intervals??null};
          else claim=null;
        }
      }
      result.push({...a,sizeEvidence:evidence,birthPrey:!!evidence?.positivePrey&&(evidence.source==='isolated-birth'||evidence.source==='initial-white')});
      newMemory.set(a.id,{x:a.x,y:a.y,red:a.red,t:now,clean:cleanCurrent,marker:a.markerRadius??3,claim,birth,transition});
    }
    first=false;previousHud=hud;memory=newMemory;past.push({occ,t:now});past=past.slice(-4);
    return {...map,actors:result};
  };
}
// BEGIN SHARED PLANNER
// One observation window per unresolved target. A delayed frame, a brief detour
// or a change between local-body and minimap IDs does not restart the window.
function createUncertainPursuit(maxMs=1500){
 const entries=[];
 function locate(target,px,py,now){
  const x=px+target.x,y=py+target.y;
  const direct=entries.find(e=>e.ids.has(target.observationKey));
  if(direct)return direct;
  let best=null,dBest=Infinity;
  for(const e of entries){
   const dt=(now-e.seen)/1000;
   if(dt>3 || Math.abs(e.r-target.r)>Math.max(9,.32*target.r))continue;
   const dist=Math.hypot(x-e.x-e.vx*dt,y-e.y-e.vy*dt);
   if(dist<Math.min(110,28+80*dt)&&dist<dBest){best=e;dBest=dist;}
  }
  return best;
 }
 function refresh(entry,target,px,py,now){
  entry.ids.add(target.observationKey);entry.seen=now;entry.x=px+target.x;entry.y=py+target.y;
  entry.r=target.r;entry.vx=target.vx||0;entry.vy=target.vy||0;
 }
 return {
  filter(bodies,px,py,r,now){
   for(let i=entries.length-1;i>=0;i--)if(now-entries[i].seen>10000)entries.splice(i,1);
   return bodies.map(target=>{
    if(!target.observationKey||target.red||target.r*1.08>r)return target;
    const e=locate(target,px,py,now);
    if(!e)return target;
    refresh(e,target,px,py,now);
    if(!target.unresolved){entries.splice(entries.indexOf(e),1);return target;}
    return now-e.start>=maxMs?{...target,r,excludedFromPursuit:true}:target;
   });
  },
  selected(targets,px,py,now){
   let expiresAt=null;
   for(const o of targets){
    if(!o.unresolved||!o.observationKey)continue;
    let e=locate(o,px,py,now);
    if(!e){e={ids:new Set(),start:now};entries.push(e);}
    refresh(e,o,px,py,now);
    expiresAt=Math.min(expiresAt??Infinity,e.start+maxMs);
   }
   return expiresAt;
  },
 };
}
// Radius belief from the painted marker bounds, the red threshold, observed
// appearance time and previous unoccluded readings. The intervals for new NPCs
// follow the documented game edition; never identifies a hidden random draw.
function createRadiusBelief(edition){
 const histories=new Map(),n=edition==='v2.22'?201:321;
 function distribution(hud){
   const w=new Float64Array(n),scale=edition==='v2.22'?hud/25:1;
   for(const [lo,hi,mass] of [[12,22,.38],[29,72,.40],[86,155,.22]]){
     const a=lo*scale,b=hi*scale;
     for(let k=Math.max(2,Math.floor(a));k<=Math.min(n-2,Math.ceil(b));k++)
       w[k]+=mass*Math.max(0,Math.min(k+.5,b)-Math.max(k-.5,a))/(b-a);
     if(b>n-1.5)w[n-1]+=mass*Math.min(1,(b-n+1.5)/(b-a));
   }
   // Newly visible actors may have grown or returned after another actor occluded them.
   for(let i=4;i<n;i++)w[i]=.70*w[i]+.30/(n-4);
   return w;
 }
 let initHUD=null,prior=null;
 return (o,hud,now)=>{
   if(hud!==initHUD){prior=distribution(hud);initHUD=hud;}
   const prev=histories.get(o.id),old=prev&&now-prev.now<1800?prev.w:null;
   const invDt=old?Math.min(1,(now-prev.now)/1000):0, w=new Float64Array(n);
   let sum=0;
   const highConf=o.confidence>.75,radMin=highConf?o.rMin:0,radMax=highConf?o.rMax:Infinity;
   for(let i=3;i<n;i++){
     const wrongHue=o.red?i<(hud-.5)*1.12:i>(hud+.5)*1.12;
     let err=Math.max(0,radMin-i,i-radMax),obs=(wrongHue?.005:1)*Math.exp(-.5*(err/4.2)**2);
     if(old){
       const evolved=(1-invDt*.6)*old[i]+invDt*.40*old[i-1]+invDt*.20*(old[Math.max(0,i-3)]||0);
       w[i]=obs*(.962*evolved+.038*prior[i]);
     }else w[i]=obs*prior[i];
     sum+=w[i];
   }
   if(!sum)return {edible:0,danger:1,opportunity:hud*.75,hazard:hud*1.25};
   let ed=0,dd=0,second=0,quant=0,hazard=n-1;
   for(let i=0;i<n;i++){
     w[i]/=sum;if(i*1.08<=hud){ed+=w[i];second+=w[i]*i*i;}
     if(i>=hud*1.08)dd+=w[i];
   }
   for(let i=Math.ceil(hud*1.08);i<n;i++){quant+=w[i];if(quant>=.76*dd){hazard=i;break;}}
   if(!o.age)histories.set(o.id,{w,now});
   return {edible:ed,danger:dd,opportunity:ed>.001?Math.sqrt(second/ed):0,hazard};
 };
}
// Reads the arena minimap painted on the game canvas at its CSS resolution.
// No game globals, drawing hooks, random sources, or input handlers are used.
function createSlimeMapReader(edition = 'v2.22') {
  const limit = edition === 'v2.13' ? Infinity : 200;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  let prev = [], nextId = 1, prevPlayer = null;
  // Camera centres can be recovered to a physical pixel from background grid lines.
  // The minimap chooses the corresponding 160-world-unit period.
  function grid(image, approximate, horizontal) {
    const {width:w, height:h, data:d} = image, span = horizontal ? w : h, cross = horizontal ? h : w;
    const counts = new Float32Array(160);
    for (let j=6; j<cross; j+=13) for (let u=2;u<span-2;u++) {
      const x=horizontal?u:j,y=horizontal?j:u;
      if (x>w-w*.26-28 && y>=57 && y<=170) continue;
      const i=(y*w+x)*4, delta=d[i]-25;
      if (delta<1 || delta>11 || Math.abs(d[i+1]-42-delta)>2 || Math.abs(d[i+2]-48-delta)>2) continue;
      counts[u%160]+=delta;
    }
    let best=0, score=0;
    for (let j=0;j<160;j++) {
      const s=counts[j]+counts[(j+1)%160];
      if(s>score){best=j;score=s;}
    }
    if (score < 48) return approximate;
    const line=(best+.5+counts[(best+1)%160]/score)%160;
    const phase=span/2-line;
    return phase+160*Math.round((approximate-phase)/160);
  }
  const kernels=[];
  // Precompute coverage of a subpixel dot for the small raster templates.
  for(const dx of [.25,.75])for(const dy of [.25,.75])for(const r of [1.2,1.65,2.15,2.6,3]){
    const core=[],ring=[];let area=0;
    for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){
      const d=Math.hypot(x+.5-dx,y+.5-dy);
      if(d<r+.5){const a=clamp(r+.5-d,0,1);core.push({x,y,a});area+=a;}
      else if(d<r+1.1)ring.push({x,y});
    }
    kernels.push({dx,dy,r,core,ring,area});
  }
  let strided=null;
  return function read(image, hud, now) {
    const {width:w,height:h,data}=image, mw=Math.min(144,w*.26), s=mw/10400, mx=w-mw-15,my=70;
    const x0=Math.floor(mx)-4,y0=my-4,nx=Math.ceil(mw)+9,ny=Math.ceil(s*7200)+9,N=nx*ny;
    const red=new Float32Array(N),white=new Float32Array(N),green=new Float32Array(N);
    const playerPx=[];
    for(let y=0;y<ny;y++) for(let x=0;x<nx;x++){
      const j=y*nx+x,i=((y0+y)*w+x0+x)*4;
      const r=data[i]-32,g=data[i+1]-50,b=data[i+2]-56;
      if (r<4 && g<4 && b<4) continue;
      const R=.00614795*r+.00837385*g-.01582702*b;
      const W=-.00007340*r-.03980929*g+.05027979*b;
      const G=-.00273171*r+.04014118*g-.04176074*b;
      const onMap=x0+x+.5>=mx-.45 && x0+x+.5 < mx+mw+.45 && y0+y+.5>=my-.4 && y0+y+.5<my+7200*s+.45;
      if(onMap && G>=-.085 && R>=-.10 && W>=-.10 && R+W+G<1.22){
        red[j]=R>.085?Math.min(1,R):0;
        white[j]=W>.10?Math.min(1,W):0;
      }
      if(G>.14 && Math.abs(R)<.45 && Math.abs(W)<.55 && r>10){
        green[j]=Math.min(1,G);
        if(G>.80 && Math.abs(r-131)<8 && Math.abs(g-193)<8 && Math.abs(b-153)<8)playerPx.push(j);
      }
    }
    if(playerPx.length<6) return {player:null,actors:[]};
    // A UI border or text never forms a compact disk of dashboard green.
    let bx=0,by=0,best=-1;
    for(const j of playerPx){
      const cx=j%nx,cy=Math.floor(j/nx);
      let score=0;
      for(let yy=-2;yy<=2;yy++) for(let xx=-2;xx<=2;xx++) if(xx*xx+yy*yy<=5)
        score+=green[(cy+yy)*nx+cx+xx]||0;
      if(score>best){best=score;bx=cx;by=cy;}
    }
    let total=0,sumX=0,sumY=0;
    for(let y=Math.max(0,by-7);y<=Math.min(ny-1,by+7);y++) for(let x=Math.max(0,bx-7);x<=Math.min(nx-1,bx+7);x++){
      const a=green[y*nx+x];
      if(a<.15)continue;
      sumX+=(x+.5)*a;sumY+=(y+.5)*a;total+=a;
    }
    let px=grid(image,(sumX/total+x0-mx)/s,true),py=grid(image,(sumY/total+y0-my)/s,false);
    px=clamp(px,hud-.5,10400-hud+.5);py=clamp(py,hud-.5,7200-hud+.5);
    const player={x:px,y:py};
    const mxP=mx+px*s-x0,myP=my+py*s-y0;
    const raw=[];
    for(const [weights,isRed] of [[red,true],[white,false]]){
      const seen=new Uint8Array(N),q=new Int32Array(N);
      for(let j=0;j<N;j++){
        if(seen[j]||weights[j]<.14)continue;
        let n=1,l=0,minX=nx,maxX=-1,minY=ny,maxY=-1,mass=0,sx=0,sy=0;
        q[0]=j;seen[j]=1;
        while(l<n){
          const i=q[l++],x=i%nx,y=(i/nx)|0, a=weights[i];mass+=a;sx+=a*(x+.5);sy+=a*(y+.5);
          minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
          for(const k of [i-1,i+1,i-nx,i+nx])if(k>=0&&k<N&&!seen[k]&&weights[k]>=.14){q[n++]=k;seen[k]=1;}
        }
        if(mass<2.25)continue;
        const hits=[];
        // Recover antialiased coverage outside the connected core.
        let fringe=0,fx=0,fy=0;
        for(let y=minY-1;y<=maxY+1;y++) for(let x=minX-1;x<=maxX+1;x++){
          const a=weights[y*nx+x];if(a>0 && a<.14){fringe+=a;fx+=a*(x+.5);fy+=a*(y+.5);}
        }
        mass+=fringe;sx+=fx;sy+=fy;
        const cx=sx/mass,cy=sy/mass,rr=Math.sqrt(mass/Math.PI),ww=maxX-minX+1,hh=maxY-minY+1;
        let irregular=ww>7 || hh>7 || Math.max(ww,hh)>Math.min(ww,hh)+2 || rr>3.1;
        const close=Math.hypot(mxP-cx,myP-cy)<rr+4.3;
        let edge=false;
        if(cx+x0-mx<rr+.7||cy+y0-my<rr+.7||mx+mw-cx-x0<rr+.7||my+s*7200-cy-y0<rr+.7)edge=true;
        if(irregular){
          if(!strided||strided.nx!==nx){
            strided={nx,k:kernels.map(k=>({...k,off:Int16Array.from(k.core,p=>p.y*nx+p.x),
              val:Float32Array.from(k.core,p=>p.a),out:Int16Array.from(k.ring,p=>p.y*nx+p.x)}))};
          }
          const local=new Float32Array(N);
          for(let p=0;p<n;p++)local[q[p]]=weights[q[p]];
          const candidates=[];
          for(let yy=minY;yy<=maxY;yy++)for(let xx=minX;xx<=maxX;xx++){
            const start=yy*nx+xx;if(local[start]<.4)continue;
            for(const k of strided.k){
              let match=0,miss=0,boundary=0;
              for(let u=0;u<k.off.length;u++){
                const v=local[start+k.off[u]]||0,a=k.val[u];match+=Math.min(v,a);miss+=Math.max(0,a-v);
              }
              if(match<k.area*.82)continue;
              for(let u=0;u<k.out.length;u++)boundary+=1-(local[start+k.out[u]]||0);
              const score=match-4*miss+boundary/k.out.length*4;
              if(score>2.3)candidates.push({k,start,score});
            }
          }
          candidates.sort((a,b)=>b.score-a.score);
          for(const c of candidates){
            const {k,start}=c;let support=0;
            for(let u=0;u<k.off.length;u++) support+=Math.min(k.val[u],local[start+k.off[u]]||0);
            if(support<Math.max(2.5,k.area*.69))continue;
            const x=start%nx+k.dx,y=Math.floor(start/nx)+k.dy;
            if(hits.some(h=>Math.hypot(h.x-x,h.y-y)<Math.min(h.rad,k.r)*1.2))continue;
            hits.push({x,y,rad:k.r,uncertain:true});
            for(let u=0;u<k.off.length;u++){const j=start+k.off[u];local[j]=Math.max(0,local[j]-k.val[u]);}
          }
        }else{
          hits.push({x:cx,y:cy,rad:rr,uncertain:edge||close});
        }
        for(const m of hits){
          const x=(m.x+x0-mx)/s,y=(m.y+y0-my)/s,nearDist=Math.hypot(px-x,py-y);
          if(x<-.5||y<-.5||x>10400.5||y>7200.5||(!isRed&&nearDist<225))continue;
          const rad=m.rad,uncertain=m.uncertain||nearDist<425;
          const minColor=isRed?(hud-.5)*1.12:0,maxColor=isRed?limit:Math.min(limit,(hud+.5)*1.12);
          const rMin=Math.min(maxColor,Math.max(minColor,(!uncertain&&rad>1.35)?(rad-.15)*38:0));
          const rMax=Math.max(rMin,Math.min(maxColor,(!uncertain&&rad<2.78)?(rad+.22)*38:Infinity));
          const r=clamp(rad<=1.3?Math.min(hud*.75,38):rad*38,rMin,rMax);
          raw.push({x,y,r,rMin,rMax,red:isRed,confidence:uncertain?.48:.94});
        }
      }
    }
    const dt=prevPlayer?Math.max(.01,(now-prevPlayer.now)/1000):.1;
    const options=[];
    for(let i=0;i<raw.length;i++)for(let k=0;k<prev.length;k++){
      const a=raw[i],p=prev[k],t=Math.min(dt,.4);
      const ds=Math.hypot(a.x-p.x-p.vx*t,a.y-p.y-p.vy*t);
      const switchCost=a.red===p.red?0:((hud===prevPlayer?.hud)?125:40);
      if(ds<150+Math.min(200,p.age*125)){
        options.push({i,k,cost:ds+switchCost+Math.min(48,Math.abs(a.r-p.r))*.4});
      }
    }
    options.sort((a,b)=>a.cost-b.cost);
    const matched=new Set();
    for(const {i,k} of options){
      if(raw[i].id || matched.has(k))continue;
      const o=raw[i],p=prev[k];matched.add(k);o.id=p.id;
      const since=Math.max(.06,(now-p.lastSeen)/1000);
      o.vx=.68*p.vx+.32*clamp((o.x-p.lastX)/since,-270,270);
      o.vy=.68*p.vy+.32*clamp((o.y-p.lastY)/since,-270,270);
      if(o.confidence<.6 && p.confidence>.65 && p.red===o.red){
        o.rMin=Math.max(o.rMin,p.rMin-2);o.rMax=Math.max(o.rMin,Math.min(o.rMax,p.rMax+2));o.r=clamp(p.r,o.rMin,o.rMax);
      }
    }
    for(const o of raw){
      o.id||=nextId++;o.vx||=0;o.vy||=0;o.age=0;o.lastSeen=now;o.lastX=o.x;o.lastY=o.y;
    }
    if(dt<1)for(let k=0;k<prev.length;k++){
      const p=prev[k],age=(now-p.lastSeen)/1000;
      if(matched.has(k)||age>1.45)continue;
      const x=p.lastX+p.vx*age,y=p.lastY+p.vy*age;
      if(Math.hypot(x-px,y-py)>635||raw.some(o=>p.red===o.red&&Math.hypot(x-o.x,y-o.y)<80))continue;
      raw.push({...p,x,y,age,confidence:Math.min(.55,p.confidence)});
    }
    for(const o of raw){o.dx=o.x-px;o.dy=o.y-py;}
    prev=raw;prevPlayer={x:px,y:py,hud,now};
    return {player,actors:raw};
  };
}
function hasSlimeLabel(image,w,h,p){
 if(p.r<6)return false;
 const data=image.data,halfWidth=Math.min(40,p.r*.65),halfHeight=Math.min(7,p.r*.25);
 let bright=0;
 for(let y=Math.max(0,Math.floor(p.y-halfHeight));y<=Math.min(h-1,p.y+halfHeight);y+=2)
  for(let x=Math.max(0,Math.floor(p.x-halfWidth));x<=Math.min(w-1,p.x+halfWidth);x+=2){
   const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];
   if(Math.min(r,g,b)>200&&Math.max(r,g,b)-Math.min(r,g,b)<40)bright++;
  }
 return bright>=3
}
function hasDangerLabel(image,w,h,p,ratio){
 let hits=0;const data=image.data;
 for(let y=Math.max(0,Math.floor(p.y-p.r*1.35-20*ratio));y<Math.min(h,p.y-p.r*.65);y++)for(let x=Math.max(0,Math.floor(p.x-24*ratio));x<Math.min(w,p.x+24*ratio);x++){
 const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];if(r>225&&g>130&&g<210&&b>115&&b<200&&r-g>40&&g-b<40)hits++;
 }return hits>=Math.max(3,5*ratio*ratio);
}
function recoverHighlight103(image,objects,playerRadius,prior,now,camera){
  const {width:w,height:h,data:px}=image,seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
  const alpha=48/255;
  const dy=[-1,1,-w,w];
  const mask=(x,y)=>x<1||x>=w-1||y<1||y>=h-1||(x>w-Math.min(144,w*.26)-26&&y>=59&&y<151);
  const isBody=(i,r,g,b)=>Math.abs(px[i]-r)<4&&Math.abs(px[i+1]-g)<4&&Math.abs(px[i+2]-b)<4;
  for(let y=2;y<h-2;y+=3){
    for(let x=2;x<w-4;x+=2){
      const idx=y*w+x,i=idx*4;
      if(seen[idx]||mask(x,y)||px[i]<74||px[i+1]<74||px[i+2]<75)continue;
      // Seek the left border of a solid highlight. Its pigment is white with known opacity.
      let left=i-12;
      if(px[i]-px[left]<6||px[i+1]-px[left+1]<6||px[i+2]-px[left+2]<5)continue;
      if(Math.abs(px[i]-(px[left]+(255-px[left])*alpha))>3||
         Math.abs(px[i+1]-(px[left+1]+(255-px[left+1])*alpha))>3||
         Math.abs(px[i+2]-(px[left+2]+(255-px[left+2])*alpha))>3)continue;
      const r=px[left],g=px[left+1],b=px[left+2],dr=255-r,dg=255-g,db=255-b;
      let n=1,area=0,sx=0,sy=0,sxx=0,syy=0,sxy=0;
      let cut=false;queue[0]=idx;seen[idx]=1;
      for(let k=0;k<n;k++){
        const j=queue[k],xx=j%w,yy=(j-xx)/w,j4=j*4;
        const weight=Math.min(1,((px[j4]-r)/dr+(px[j4+1]-g)/dg+(px[j4+2]-b)/db)/(3*alpha));
        area+=weight;sx+=weight*xx;sy+=weight*yy;sxx+=weight*xx*xx;syy+=weight*yy*yy;sxy+=weight*xx*yy;
        if(mask(xx,yy)){cut=true;continue;}
        for(const step of dy){
          const q=j+step,qi=q*4;if(seen[q])continue;
          const ar=(px[qi]-r)/dr,ag=(px[qi+1]-g)/dg,ab=(px[qi+2]-b)/db;
          if(ar<.020||ar>.23||ag<.020||ag>.23||ab<.020||ab>.23||Math.max(ar,ag,ab)-Math.min(ar,ag,ab)>.042)continue;
          seen[q]=1;queue[n++]=q;
        }
      }
      if(cut||area<8||area>3200)continue;
      const hx=sx/area,hy=sy/area,xx=sxx/area-hx*hx,yy=syy/area-hy*hy,xy=sxy/area-hx*hy;
      const diff=Math.hypot(xx-yy,2*xy),angle=.5*Math.atan2(2*xy,xx-yy);
      if(Math.abs(angle+.5)>.20||diff<=0)continue;
      const a=Math.sqrt(2*(xx+yy+diff)),bminor=Math.sqrt(2*(xx+yy-diff));
      const radius=Math.sqrt(area/(Math.PI*.18*.09));
      if(!Number.isFinite(bminor)||Math.abs(a/.18-radius)>Math.max(2,.11*radius)||
        Math.abs(bminor/.09-radius)>Math.max(2,.11*radius))continue;
      const cx=hx+.5+.25*radius,cy=hy+.5+.33*radius;
      const rx=cx-w/2,ry=cy-h/2;if(Math.hypot(rx,ry)<Math.max(9,playerRadius*.65))continue;
      let ring=0,expected=0;
      for(let s=0;s<12;s++){
        const theta=s*Math.PI/6,nx=Math.round(cx+Math.cos(theta)*radius*.54),ny=Math.round(cy+Math.sin(theta)*radius*.54);
        if(mask(nx,ny))continue;
        expected++;if(isBody((ny*w+nx)*4,r,g,b))ring++;
      }
      if(expected<3||ring<Math.max(3,expected*.48))continue;
      const p={x:cx,y:cy,r:radius};
      const aliases=objects.filter(o=>o.npc&&Math.hypot(o.x-rx,o.y-ry)<Math.max(6,.37*radius)).sort((a,b)=>Math.hypot(a.x-rx,a.y-ry)-Math.hypot(b.x-rx,b.y-ry));
      const o=aliases[0]||{vx:0,vy:0,blocked:false,stalled:0};
      const named=hasSlimeLabel(image,w,h,p);
      if(!named&&ring<Math.max(4,expected*.67))continue;
      const near=prior?.objects?.filter(q=>q.optical103&&Math.abs(q.r-radius)<Math.max(2,.04*radius)&&
        Math.hypot(rx-q.x-(q.vx-camera.x)*(now-prior.timestamp)/1000,ry-q.y-(q.vy-camera.y)*(now-prior.timestamp)/1000)<Math.max(12,.3*radius))||[];
      const estimate=near.length===1?(radius+near[0].r)/2:radius;
      const er=Math.max(.6,.012*estimate);
      Object.assign(o,{x:rx,y:ry,r:estimate,npc:true,optical103:true,fitError103:er,calibrated95:true,labelSeen:named||o.labelSeen,
        confidence:.98,originalRadius:estimate,visualR:o.visualR||estimate,dangerRadius:estimate+er,geometryAccepted:1,
        maskUpper70:estimate+er,localReliable:true,blocked:false,isRed:o.isRed||hasDangerLabel(image,w,h,p,1)});
      if(!aliases.length)objects.push(o);
    }
  }
}

// Recover food and slime bodies independently from the movement plan. The minimap and player
// have their own pigment and must be excluded from foreground components.
function readLocalActors(image, size) {
  const {width:w,height:h,data}=image;
  const stride=3, nx=Math.ceil(w/stride), ny=Math.ceil(h/stride);
  const n=nx*ny, types=new Int8Array(n), seen=new Uint8Array(n), queue=new Int32Array(n);
  const region=1+w-Math.min(144,w*.26)-26, mask=(x,y)=>x>=region&&y>=57&&y<165;
  const foods=[[242,84,91],[255,209,102],[69,184,172],[82,135,232],[177,110,232]]
    .map(row=>row.map((c,i)=>Math.round(.88*c+.12*[25,42,48][i])));
  const classify=new Map();
  function pigment(r,g,b) {
    const rgb=(r<<16)+(g<<8)+b;
    let t=classify.get(rgb);
    if(t!==undefined)return t;
    t=6;
    for(let i=0;i<foods.length;i++) if(Math.abs(r-foods[i][0])+Math.abs(g-foods[i][1])+Math.abs(b-foods[i][2])<10){t=1+i;break;}
    classify.set(rgb,t);
    return t;
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=i*stride,y=j*stride,k=(y*w+x)*4;
    if(mask(x,y))continue;
    const r=data[k],g=data[k+1],b=data[k+2];
    if(Math.max(r,g,b)<75||Math.max(r,g,b)-Math.min(r,g,b)<17&&r>220)continue;
    types[j*nx+i]=pigment(r,g,b);
  }
  const meals=[], bodies=[];
  const hsvx=(j)=>{const x=(j%nx)*stride,y=(j/nx|0)*stride;return (y*w+x)*4;};
  for(let k=0;k<n;k++){
    if(!types[k]||seen[k])continue;
    const type=types[k], start=hsvx(k);
    let a=0,b=1,sx=0,sy=0,loX=w,loY=h,hiX=0,hiY=0,masked=false;
    queue[0]=k;seen[k]=1;
    while(a<b){
      const j=queue[a++],xx=j%nx,yy=j/nx|0,x=xx*stride,y=yy*stride;
      sx+=x;sy+=y;loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y);
      if(mask(x+3,y)||mask(x-3,y)||mask(x,y+3)||mask(x,y-3))masked=true;
      for(const jj of [xx?j-1:-1,xx<nx-1?j+1:-1,j-nx,j+nx]){
        if(jj<0||jj>=n||types[jj]!==type||seen[jj])continue;
        if(type===6){
          const col=hsvx(jj);
          if(Math.abs(data[col]-data[start])+Math.abs(data[col+1]-data[start+1])+Math.abs(data[col+2]-data[start+2])>19)continue;
        }
        seen[jj]=1;queue[b++]=jj;
      }
    }
    if(b<5)continue;
    const x=sx/b-w/2,y=sy/b-h/2,r=Math.sqrt(b*stride*stride/Math.PI),dw=hiX-loX+stride,dh=hiY-loY+stride;
    if(type<=5){
      if(r>=3&&r<20&&Math.hypot(x,y)>size*.74)meals.push({x,y,r,kind:'food'});
      continue;
    }
    const centerX=(loX+hiX)/2+.5-w/2,centerY=(loY+hiY)/2+.5-h/2;
    if(type===6 && r>=8 && b>=24) {
      const cut=masked || loX<=3 || loY<=3 || hiX>=w-4 || hiY>=h-4;
      if(cut && Math.max(dw,dh)>Math.max(36,1.4*size)) {
        const sameSelf = [
          [.18,.35],[-.15,-.4],[-.35,.11],[.35,-.13]
        ].some(([ox,oy])=>{
          const k=(Math.round(h/2+oy*size)*w+Math.round(w/2+ox*size))*4;
          return Math.abs(data[k]-data[start])+Math.abs(data[k+1]-data[start+1])+Math.abs(data[k+2]-data[start+2])<20;
        });
        if(!sameSelf) {
          // Reconstruct the boundary normals that point toward open arena floor.
          // An occluding player and an image boundary are not outward body edges.
          const arcs=new Map();
          for(let z=0;z<b;z++){
            const j=queue[z],xx=j%nx,yy=j/nx|0;
            if(xx<1||yy<1||xx>=nx-1||yy>=ny-1)continue;
            const x=xx*stride,y=yy*stride;
            if(mask(x,y)||Math.hypot(x-w/2,y-h/2)<size*.96)continue;
            const rx=x-w/2,ry=y-h/2,rr=Math.hypot(rx,ry);
            const key=Math.floor((Math.atan2(ry,rx)+Math.PI)*12/Math.PI);
            const prev=arcs.get(key);
            if(!prev || prev.rr>rr)arcs.set(key,{rx,ry,rr});
          }
          const estimated=Math.min(250,Math.max(size*1.16,Math.max(dw,dh)*.57));
          for(const p of arcs.values()){
            const {rr,rx,ry}=p;
            // Place proxy circles just behind the visible facing contour.
            const rad=Math.max(size*1.10,Math.min(estimated,110)),off=rad*.79+Math.max(0,estimated*.12);
            if(rr>size*.80)bodies.push({x:rx*(1+off/rr),y:ry*(1+off/rr),r:rad,rMin:rad,rMax:rad,red:true,kind:'rim',clipped:true});
          }
        }
      }
    }
    if(r<7||Math.hypot(x,y)<.90*size)continue;
    const clipped=masked||loX<=3||loY<=3||hiX>=w-4||hiY>=h-4;
    const rVisual=(dw+dh)/4;
    if(Math.abs(dw-dh)>.50*Math.max(dw,dh)||!hasSlimeLabel(image,w,h,{x:centerX+w/2,y:centerY+h/2,r:rVisual})||b*9<dw*dh*.38)continue;
    const isRed=hasDangerLabel(image,w,h,{x:centerX+w/2,y:centerY+h/2,r:rVisual},1);
    bodies.push({x:centerX,y:centerY,r:rVisual,rMin:rVisual*.85-2,rMax:clipped?rVisual*1.55+8:rVisual*1.28+2,red:isRed,kind:'body',clipped,pigment:[data[start],data[start+1],data[start+2]]});
  }
  const optical=[];
  recoverHighlight103(image,optical,size,null,0,{x:0,y:0});
  for(const o of optical){
    const i=bodies.findIndex(p=>Math.hypot(p.x-o.x,p.y-o.y)<Math.max(12,.48*o.r));
    const refined={x:o.x,y:o.y,r:o.r,rMin:o.r-o.fitError103-1,rMax:o.r+o.fitError103+1,red:o.isRed,kind:'body',optical:true};
    if(i>=0)bodies[i]=refined;else bodies.push(refined);
  }
  return {meals,bodies};
}
// Pure routing reference. Object and food observations are relative to player.
function makeRoute(requireReachableObservation = false, remoteWeight = 0) {
  let lx=1,ly=0,lastAction="";
  const worldW=10400,worldH=7200,hyp=Math.hypot;
  return function choose({px,py,vx,vy,r,foods,bodies},mix){
    const rgb=mix?.match(/RGB\D+([\d]+)\D+([\d]+)\D+([\d]+)/);
    const luma=rgb?(rgb[1]*.2126+rgb[2]*.7152+rgb[3]*.0722)/255:.6;
    const speed=Math.max(92,260-Math.max(0,r-25)*.65)*(.72+.58*luma)*1.38;
    const dangers=bodies.filter(o=>o.r>=r*1.08&&hyp(o.x,o.y)<1100);
    function observationWeight(o){
      if(!requireReachableObservation||!o.unresolved||o.local)return 1;
      // A partial contour needs to enter the visible mobile canvas before
      // the existing uncertainty deadline. Keep confirmed prey at all ranges.
      const time=1.25;
      const predictedX=o.x+o.vx*time, predictedY=o.y+o.vy*time;
      const distance=hyp(Math.max(0,Math.abs(predictedX)-162),Math.max(0,Math.abs(predictedY)-203));
      return distance<=speed*time ? 1 : remoteWeight;
    }
    const prey=bodies.filter(o=>o.r*1.08<=r && observationWeight(o)>0);
    const choices=[];
    for(let a=0;a<40;a++){
      const t=a*Math.PI/20; choices.push([Math.cos(t),Math.sin(t)]);
    }
    const sub=6,dt=.23,window=sub*dt;
    const gains=prey.map(o=>{
      const d=hyp(o.x,o.y),t0=Math.min(2,d/(speed+1)),x=o.x+t0*o.vx,y=o.y+t0*o.vy;
      const nd=hyp(x,y)||1,wait=Math.max(.12,(nd-.72*(o.r+r))/speed);
      const gain=.75*(Math.sqrt(r*r+.55*o.r*o.r)-r)*(o.preyChance??1)*observationWeight(o);
      choices.push([x/nd,y/nd]);
      return {...o,gain,wait,dx:x/nd,dy:y/nd};
    });
    for(const f of foods){const d=hyp(f.x,f.y)||1;choices.push([f.x/d,f.y/d]);}
    let best=-Infinity,bx=lx,by=ly,chosenPursuits=[];
    for(const [dx,dy] of choices){
      let score=0, x=0,y=0, u=vx,v=vy, danger=0, wall=0;
      const foodHit=new Set(),npcHit=new Set();
      for(let i=1;i<=sub;i++){
        const t=dt*i, decay=Math.exp(-4.2*dt),slow=(1-decay)/4.2;
        x+=speed*dx*dt+(u-speed*dx)*slow; y+=speed*dy*dt+(v-speed*dy)*slow;
        u=speed*dx+(u-speed*dx)*decay;v=speed*dy+(v-speed*dy)*decay;
        const mx=Math.max(r-px,Math.min(worldW-r-px,x)),my=Math.max(r-py,Math.min(worldH-r-py,y));
        wall=Math.max(wall,hyp(mx-x,my-y)/speed);x=mx;y=my;
        for(const o of dangers){
          const gap=hyp(o.x+o.vx*t-x,o.y+o.vy*t-y)-.72*(r+o.r);
          const buffer=25+.05*r+t*11;
          danger=Math.max(danger,Math.max(0,1-gap/buffer)*Math.exp(-.8*t)*Math.sqrt(o.dangerChance??1));
        }
        for(const f of foods){
          if(!foodHit.has(f)&&hyp(f.x-x,f.y-y)<r+9){score+=.41*Math.exp(-.25*t);foodHit.add(f);}
        }
        for(const o of gains){
          if(!npcHit.has(o)&&hyp(o.x+o.vx*t-x,o.y+o.vy*t-y)<.72*(r+o.r)){
            score+=o.gain*Math.exp(-.35*t);npcHit.add(o);
          }
        }
      }
      let continuation=0,follow=null;
      for(const o of gains){
        if(npcHit.has(o))continue;
        const dist=hyp(o.x+o.vx*window-x,o.y+o.vy*window-y),wait=Math.max(0,(dist-.72*(r+o.r))/speed);
        const value=o.gain/(1.5+wait)*2.3+Math.max(-1,dx*o.dx+dy*o.dy)*Math.min(1,o.gain*.1);
        if(value>continuation){continuation=value;follow=o;}
      }
      score+=continuation+.41*(lx*dx+ly*dy) - 200*danger-15*wall;
      if(score>best){
        best=score;bx=dx;by=dy;chosenPursuits=[...npcHit];
        if(follow&&dx*follow.dx+dy*follow.dy>.52)chosenPursuits.push(follow);
      }
    }
    lx=bx;ly=by;
    return {x:bx,y:by,active:true,boost:true,action:'route',chosenPursuits};
  };
}
function createImmuneFinish() {
  const trail=[];let dx0=1,dy0=0,lastMark=-Infinity;
  return (scene,now) => {
    const {px,py,r,foods,bodies}=scene;
    if(now-lastMark>=700){trail.push({px,py,now});lastMark=now;}
    while(trail.length&&now-trail[0].now>24000)trail.shift();
    const h=Math.hypot,speed=260;
    let best=-Infinity,dir=null;
    const directions=Array.from({length:48},(_,i)=>[Math.cos(i*Math.PI/24),Math.sin(i*Math.PI/24)]);
    const prey=bodies.filter(b=>b.local?b.r<r*.84:!b.ghost&&!b.signal&&!b.red&&b.r<95);
    for(const p of prey){const d=h(p.x,p.y)||1;directions.push([p.x/d,p.y/d]);}
    for(const [dx,dy] of directions){
      const reach=900,ex=Math.max(r,Math.min(10400-r,px+dx*reach)),ey=Math.max(r,Math.min(7200-r,py+dy*reach)),eff=h(ex-px,ey-py);
      let gain=0;
      for(const f of foods){
        const along=f.x*dx+f.y*dy,across=Math.abs(f.x*dy-f.y*dx);
        if(along>0 && across<r+7)gain+=.42*Math.exp(-along/550);
      }
      for(const b of prey){
        const d=h(b.x,b.y),along=b.x*dx+b.y*dy,across=Math.abs(b.x*dy-b.y*dx);
        const reward=Math.min(200-r,.78*(Math.sqrt(r*r+.55*b.r*b.r)-r));
        if(along>0&&across<.65*(r+b.r))gain+=reward*Math.exp(-d/750);
      }
      let fresh=950;
      for(const t of trail)fresh=Math.min(fresh,h(ex-t.px,ey-t.py));
      const score=gain+1.1*fresh/900+.72*(dx*dx0+dy*dy0)+.85*Math.min(1,eff/900);
      if(score>best){best=score;dir=[dx,dy];}
    }
    [dx0,dy0]=dir;
    return {x:dx0,y:dy0,active:true,boost:true,action:'immune-finish'};
  };
}
// Measures the warning ring painted on the arena floor. Radius is the visible HUD value.
// The output is an aggregate when more than one predator contributes to the same ring.
function createSlimeWarningReader() {
  const directions=Array.from({length:80},(_,i)=>[Math.cos(i*Math.PI/40),Math.sin(i*Math.PI/40)]);
  let last=null;
  return function readWarning(image,size,world,actors,now) {
    const {data,width:w,height:h}=image,ox=w/2,oy=h/2, bins=new Uint16Array(200);
    let samples=0;
    function pixel(rad,dir){
      const x=Math.floor(ox+dir[0]*rad),y=Math.floor(oy+dir[1]*rad);
      return x>0&&y>0&&x<w&&y<h?(y*w+x)*4:-1;
    }
    for(const dir of directions){
      const outer=pixel(size+16.5,dir),inner=pixel(size+5.7,dir);
      if(outer<0||inner<0) continue;
      // The floor alone has RGB (25,42,48). Grid lines, actors and UI are excluded.
      if(data[outer]!==25||data[outer+1]!==42||data[outer+2]!==48||
         data[inner]!==25||data[inner+1]!==42||data[inner+2]!==48)continue;
      let best=-1;
      for(const dr of [10.15,11.05,11.95]){
        const i=pixel(size+dr,dir); if(i<0)continue;
        const r=data[i]-25,g=data[i+1]-42,b=data[i+2]-48;
        if(r<0||r>190||Math.abs(g-r*(63/230))>1.8||Math.abs(b-r*(52/230))>1.8)continue;
        best=Math.max(best,r);
      }
      if(best>=0){bins[best]++;samples++;}
    }
    if(samples<5){last=null;return {visible:false,samples};}
    let best=0,maxCount=0;
    for(let i=0;i<190;i++){
      const n=bins[i]+(bins[i-1]||0)+(bins[i+1]||0);
      if(n>maxCount || n===maxCount&&bins[i]>bins[best]){maxCount=n;best=i;}
    }
    if(maxCount<4||maxCount<samples*.60){last=null;return {visible:false,samples};}
    const delta=(best*bins[best]+(best-1)*(bins[best-1]||0)+(best+1)*(bins[best+1]||0))/maxCount;
    if(delta<1){last=null;return {visible:true,active:false,samples,confidence:maxCount/samples};}
    const range=Math.max(0,300*(1-delta/80.5));
    const closing=last&&now-last.now>20&&now-last.now<500?(last.range-range)*1000/(now-last.now):null;
    const observed=actors.filter(a=>a.red&&a.age<.9);
    const ranked=observed.map(a=>({a,dist:Math.hypot(a.x-world.x,a.y-world.y)}))
      .filter(v=>v.dist<575 && Math.abs(v.dist-range)<205)
      .sort((a,b)=>Math.abs(a.dist-range)-Math.abs(b.dist-range));
    let nearest=null;
    if(ranked.length && (ranked.length===1 || Math.abs(ranked[1].dist-range)-Math.abs(ranked[0].dist-range)>80)){
      const {a,dist}=ranked[0];
      if(dist>1 && !(ranked.some((b,i)=>i&&b.dist<265))){
        const nx=(a.x-world.x)/dist,ny=(a.y-world.y)/dist;
        nearest={id:a.id,x:nx*range,y:ny*range,mapDistance:dist};
      }
    }
    last={range,now};
    return {visible:true,active:true,samples,confidence:maxCount/samples,range,closing,nearest};
  };
}
// Estimate plausible hidden predator bearings from the observed ring ranges,
// player positions and visible red contacts. No actor IDs or game state needed.
function createWarningTrack(){
  const read=createSlimeWarningReader();let sequence=[],clearHistory=[],lastSignal=null;
  const hyp=Math.hypot;
  const vels=[[0,0],...Array.from({length:8},(_,k)=>[90*Math.cos(k*Math.PI/4),90*Math.sin(k*Math.PI/4)])];
  return (image,r,world,now,bodies,out)=>{
    const {x:px,y:py}=world.player,signal=read(image,r,world.player,world.actors,now);
    if(!signal.active){
      if(signal.visible){clearHistory.push({px,py,now});clearHistory=clearHistory.filter(q=>now-q.now<=700);}
      if(signal.visible||!sequence.length||now-sequence.at(-1).now>200){sequence=[];lastSignal=null;}
      return;
    }
    const range=signal.range;
    sequence.push({px,py,range,now});sequence=sequence.filter(q=>now-q.now<=900);
    const observed=bodies.filter(b=>b.red&&hyp(b.x,b.y)<620);
    const candidates=[];
    for(let a=0;a<48;a++){
      const angle=a*Math.PI/24,x=Math.cos(angle)*range,y=Math.sin(angle)*range,wx=px+x,wy=py+y;
      let best=Infinity,vx=0,vy=0;
      for(const [ux,uy] of vels){
        let fit=0;
        for(const q of sequence){
          const dt=(now-q.now)/1000;
          const err=hyp(wx-ux*dt-q.px,wy-uy*dt-q.py)-q.range;
          fit+=Math.min(err*err,20000);
        }
        for(const q of clearHistory){
          const dt=(now-q.now)/1000;
          if(dt>1.1)continue;
          const short=Math.max(0,299-hyp(wx-ux*dt-q.px,wy-uy*dt-q.py));
          fit+=short*short*2;
        }
        fit=fit/sequence.length + (ux*ux+uy*uy)*.008;
        if(fit<best){best=fit;vx=ux;vy=uy;}
      }
      // The marker may have been partially hidden by the green player circle.
      let close=130,size=Math.max(120,r*1.14),local=false;
      for(const b of observed){
        const e=hyp(x-b.x,y-b.y);
        if(e<close){close=e;size=b.r;local=b.local;}
      }
      if(signal.nearest){const m=signal.nearest;close=Math.min(close,hyp(x-m.x,y-m.y));}
      // Retain a physically consistent bearing across adjacent decisions.
      const drift=lastSignal&&now-lastSignal.now<250?Math.min(180,hyp(wx-lastSignal.x,wy-lastSignal.y)):80;
      const weight=local?.20:.018;
      const score=best+weight*close*close+.012*drift*drift;
      candidates.push({x,y,vx,vy,score,r:Math.max(r*1.1,close>75?145:75,size),red:true,signal:true,angle});
    }
    candidates.sort((a,b)=>a.score-b.score);
    const best=candidates[0];lastSignal={x:px+best.x,y:py+best.y,now};out.push(best);
    for(const c of candidates){
      if(c.score>best.score+1450)break;
      if(hyp(c.x-best.x,c.y-best.y)>range*.9){out.push(c);break;}
    }
  };
}
// BEGIN V213 DECISION
function createOlderEditionController(edition){
  const mapRead=createSlimeMapReader(edition), route=makeRoute(true);
  const cv=document.createElement('canvas');cv.width=384;cv.height=467;
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  const pursuit=createUncertainPursuit();const infer=createRadiusBelief(edition);let last=null,history=[],nextId=1;const decorateSize=createSlimeSizeHistory(edition), mono=createMonotoneReader(); const finish=createImmuneFinish(); const warning=createWarningTrack();
  return (canvas,r,mix,bite,newBite,now)=>{
    ctx.drawImage(canvas,0,0,384,467);
    const image=ctx.getImageData(0,0,384,467), world=decorateSize(image,mapRead(image,r,now),r,now);
    if(edition==='v2.13'&&world.player)mono(world,r,now);
    if(!world.player)return {x:0,y:0,active:false,action:'wait'};
    const px=world.player.x,py=world.player.y,delta=last?Math.max(.02,(now-last.now)/1000):.1;
    const vx=last?.vx*.1+(px-(last?.px??px))/delta*.9||0,vy=last?.vy*.1+(py-(last?.py??py))/delta*.9||0;
    last={px,py,vx,vy,now};
    const picked=readLocalActors(image,r);
    const ambiguous=[];const bodies=world.actors.map(o=>{
      const ev=o.sizeEvidence;
      if(ev)o={...o,rMin:Math.max(o.rMin,ev.lower),rMax:Math.min(o.rMax,ev.upper),r:Math.max(ev.lower,Math.min(ev.upper,o.r))};
      const belief=infer(o,r,now);
      if(edition==='v2.13'&&o.persistedLower){
        belief.opportunity=Math.min(r/1.08,Math.max(o.persistedLower,belief.opportunity));
        if(o.persistedLower>r/1.08)belief.edible=0;
        if(Number.isFinite(o.softUpper)&&o.softUpper<belief.opportunity)
          belief.opportunity=Math.max(o.persistedLower,o.softUpper-2);
      }
      if(ev?.positivePrey){belief.edible=1;belief.danger=0;belief.opportunity=Math.max(ev.lower,Math.min(ev.upper,belief.opportunity||o.r));}
      else if(ev&&ev.lower>=(r+.5)*1.08){belief.edible=0;belief.danger=1;belief.hazard=ev.upper;}
      let er=o.r;
      if(o.red)er=Math.max(r*1.1,er);
      else if(o.rMin<6&&o.r<52)er=Math.min(r*.78,28);
      else if(o.rMin>=95 && !Number.isFinite(o.rMax-200))er=Math.min(r*.9,135);
      else if(o.r>99 && o.rMax>=r*.99)er=Math.min(r*.895,Math.max(o.r,138));
      const empty={observationKey:'map-'+o.id,unresolved:!Number.isFinite(o.rMax)||o.rMax*1.08>r-.5,x:o.dx,y:o.dy,red:o.red,vx:o.vx,vy:o.vy,dot:o.id};
      if(o.red)return {...empty,r:Math.max(r*1.12,belief.hazard),dangerChance:1};
      if(belief.danger>.10 || edition==='v2.13' && r>=90 && (o.r>=96||o.rMin>=92)&&o.rMax>=r*1.075&&Math.hypot(o.dx,o.dy)<440)ambiguous.push({...empty,r:Math.max(r*1.10,belief.hazard),dangerChance:Math.max(.18,belief.danger),uncertain:true});
      return {...empty,r:belief.edible>.12?Math.min(r*.925,belief.opportunity):r,preyChance:belief.edible};
    });
    const associations=[];
    for(const [i,o] of picked.bodies.entries()){
      for(const [k,b] of bodies.entries()){
        const dist=Math.hypot(b.x-o.x,b.y-o.y);
        if(b.red && o.rMax<r*1.08 || !b.red && o.rMin>r*1.16)continue;
        if(dist<140)associations.push({i,k,cost:dist+Math.min(45,Math.abs(b.r-o.r)*.35)+(o.red&&!b.red?75:0)});
      }
    }
    associations.sort((a,b)=>a.cost-b.cost);
    const done=new Set(),occupied=new Set(),matched={};
    for(const p of associations){if(done.has(p.i)||occupied.has(p.k))continue;done.add(p.i);occupied.add(p.k);matched[p.i]=p.k;}
    const current=[];
    for(const [i,o] of picked.bodies.entries()){
      const m=bodies[matched[i]],ax=o.x+px,ay=o.y+py;
      const h=history.filter(h=>!h.used).map(h=>({h,e:Math.hypot(h.x+h.vx*delta-ax,h.y+h.vy*delta-ay)+.4*Math.abs(h.r-o.r)})).sort((a,b)=>a.e-b.e)[0];
      const prior=h?.e<55?h.h:null,ovx=prior?.vx??m?.vx??0,ovy=prior?.vy??m?.vy??0;
      const ux=prior?.x!==undefined?.7*ovx+.3*Math.max(-230,Math.min(230,(ax-prior.x)/delta)):ovx;
      const uy=prior?.x!==undefined?.7*ovy+.3*Math.max(-230,Math.min(230,(ay-prior.y)/delta)):ovy;
      if(prior)prior.used=true;
      const measured=o.r;
      let er=measured;
      if(m?.red||o.red)er=Math.max(er,r*1.1);
      const localId=prior?.id??nextId++;
      const body={observationKey:m?.observationKey||'body-'+localId,unresolved:!!o.clipped&&!o.optical||o.rMax*1.08>r-.5,x:o.x,y:o.y,r:er,vx:ux,vy:uy,red:m?.red||o.red,local:true};
      if(m)bodies[matched[i]]=body;else bodies.push(body);
      const oldDanger=!!prior?.dangerous;
      const uncertainAfterGrowth=edition==='v2.22' && (oldDanger||r>=90) && er<r*1.08 &&
        o.rMax>=(r-.5)*1.08 && (o.optical||!o.clipped||o.r>=r*.97);
      if(uncertainAfterGrowth){
        ambiguous.push({...body,r:Math.max(r*1.09,Math.min(o.rMax,er*1.14+3)),dangerChance:oldDanger?.50:Math.max(.20,Math.min(.9,(o.rMax-(r-.5)*1.08)/Math.max(1,o.rMax-o.rMin))),uncertain:true});
      }
      current.push({dangerous:er>=r*1.08 || uncertainAfterGrowth,id:localId,x:ax,y:ay,vx:ux,vy:uy,r:er,used:false});
    }
    history=current;
    bodies.push(...ambiguous);
    warning(image,r,world,now,bodies,bodies);
    const allowed=pursuit.filter(bodies,px,py,r,now);
    if(edition==='v2.22'&&r>=186)return finish({px,py,r,foods:picked.meals,bodies:allowed.filter(o=>!o.unresolved)},now);
    const {chosenPursuits,...movement}=route({px,py,vx,vy,r,foods:picked.meals,bodies:allowed},mix);
    const expiresAt=pursuit.selected(chosenPursuits,px,py,now);
    return expiresAt===null?movement:{...movement,uncertainUntil:expiresAt};
  };
}
// BEGIN V222 DECISION
function createCurrentEditionController(edition){
  const mapRead=createSlimeMapReader(edition), route=makeRoute(true,.5);
  const cv=document.createElement('canvas');cv.width=384;cv.height=467;
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  const pursuit=createUncertainPursuit();const infer=createRadiusBelief(edition);let last=null,history=[],nextId=1; const finish=createImmuneFinish(); const warning=createWarningTrack();
  return (canvas,r,mix,bite,newBite,now)=>{
    ctx.drawImage(canvas,0,0,384,467);
    const image=ctx.getImageData(0,0,384,467), world=mapRead(image,r,now);
    if(!world.player)return {x:0,y:0,active:false,action:'wait'};
    const px=world.player.x,py=world.player.y,delta=last?Math.max(.02,(now-last.now)/1000):.1;
    const vx=last?.vx*.1+(px-(last?.px??px))/delta*.9||0,vy=last?.vy*.1+(py-(last?.py??py))/delta*.9||0;
    last={px,py,vx,vy,now};
    const picked=readLocalActors(image,r);
    const ambiguous=[];const bodies=world.actors.map(o=>{
      const belief=infer(o,r,now);
      let er=o.r;
      if(o.red)er=Math.max(r*1.1,er);
      else if(o.rMin<6&&o.r<52)er=Math.min(r*.78,28);
      else if(o.rMin>=95 && !Number.isFinite(o.rMax-200))er=Math.min(r*.9,135);
      else if(o.r>99 && o.rMax>=r*.99)er=Math.min(r*.895,Math.max(o.r,138));
      const empty={observationKey:'map-'+o.id,unresolved:!Number.isFinite(o.rMax)||o.rMax*1.08>r-.5,x:o.dx,y:o.dy,red:o.red,vx:o.vx,vy:o.vy,dot:o.id};
      if(o.red)return {...empty,r:Math.max(r*1.12,belief.hazard),dangerChance:1};
      if(belief.danger>.10 || edition==='v2.13' && r>=90 && (o.r>=96||o.rMin>=92)&&o.rMax>=r*1.075&&Math.hypot(o.dx,o.dy)<440)ambiguous.push({...empty,r:Math.max(r*1.10,belief.hazard),dangerChance:Math.max(.18,belief.danger),uncertain:true});
      return {...empty,r:belief.edible>.12?Math.min(r*.925,belief.opportunity):r,preyChance:belief.edible};
    });
    const associations=[];
    for(const [i,o] of picked.bodies.entries()){
      for(const [k,b] of bodies.entries()){
        const dist=Math.hypot(b.x-o.x,b.y-o.y);
        if(b.red && o.rMax<r*1.08 || !b.red && o.rMin>r*1.16)continue;
        if(dist<140)associations.push({i,k,cost:dist+Math.min(45,Math.abs(b.r-o.r)*.35)+(o.red&&!b.red?75:0)});
      }
    }
    associations.sort((a,b)=>a.cost-b.cost);
    const done=new Set(),occupied=new Set(),matched={};
    for(const p of associations){if(done.has(p.i)||occupied.has(p.k))continue;done.add(p.i);occupied.add(p.k);matched[p.i]=p.k;}
    const current=[];
    for(const [i,o] of picked.bodies.entries()){
      const m=bodies[matched[i]],ax=o.x+px,ay=o.y+py;
      const h=history.filter(h=>!h.used).map(h=>({h,e:Math.hypot(h.x+h.vx*delta-ax,h.y+h.vy*delta-ay)+.4*Math.abs(h.r-o.r)})).sort((a,b)=>a.e-b.e)[0];
      const prior=h?.e<55?h.h:null,ovx=prior?.vx??m?.vx??0,ovy=prior?.vy??m?.vy??0;
      const ux=prior?.x!==undefined?.7*ovx+.3*Math.max(-230,Math.min(230,(ax-prior.x)/delta)):ovx;
      const uy=prior?.x!==undefined?.7*ovy+.3*Math.max(-230,Math.min(230,(ay-prior.y)/delta)):ovy;
      if(prior)prior.used=true;
      const measured=o.r;
      let er=measured;
      if(m?.red||o.red)er=Math.max(er,r*1.1);
      const localId=prior?.id??nextId++;
      const body={observationKey:m?.observationKey||'body-'+localId,unresolved:!!o.clipped&&!o.optical||o.rMax*1.08>r-.5,x:o.x,y:o.y,r:er,vx:ux,vy:uy,red:m?.red||o.red,local:true};
      if(m)bodies[matched[i]]=body;else bodies.push(body);
      const oldDanger=!!prior?.dangerous;
      const uncertainAfterGrowth=edition==='v2.22' && (oldDanger||r>=90) && er<r*1.08 &&
        o.rMax>=(r-.5)*1.08 && (o.optical||!o.clipped||o.r>=r*.97);
      if(uncertainAfterGrowth){
        ambiguous.push({...body,r:Math.max(r*1.09,Math.min(o.rMax,er*1.14+3)),dangerChance:oldDanger?.50:Math.max(.20,Math.min(.9,(o.rMax-(r-.5)*1.08)/Math.max(1,o.rMax-o.rMin))),uncertain:true});
      }
      current.push({dangerous:er>=r*1.08 || uncertainAfterGrowth,id:localId,x:ax,y:ay,vx:ux,vy:uy,r:er,used:false});
    }
    history=current;
    bodies.push(...ambiguous);
    warning(image,r,world,now,bodies,bodies);
    const allowed=pursuit.filter(bodies,px,py,r,now);
    if(edition==='v2.22'&&r>=186)return finish({px,py,r,foods:picked.meals,bodies:allowed.filter(o=>!o.unresolved)},now);
    const {chosenPursuits,...movement}=route({px,py,vx,vy,r,foods:picked.meals,bodies:allowed},mix);
    const expiresAt=pursuit.selected(chosenPursuits,px,py,now);
    return expiresAt===null?movement:{...movement,uncertainUntil:expiresAt};
  };
}
// BEGIN EDITION SELECTOR
function createController(edition) {
  if (edition === 'v2.13') return createOlderEditionController(edition);
  if (edition === 'v2.22') return createCurrentEditionController(edition);
  throw new Error('Unsupported game edition: ' + edition);
}

  return createController;
})();

const v222Factory = (() => {
  "use strict";
// BEGIN MATURE-SIZE HISTORY
// On the early edition NPCs only grow while alive. Retain a reliable observed
// lower radius bound while a clearly separated dot keeps a consistent trajectory.
// The upper estimate only discounts small, still-isolated targets for valuation.
function createMonotoneReader(){
 let tracks=new Map();
 return (world,hud,now)=>{
    const next=new Map(),actors=world.actors;
    for(const p of actors){
      const previous=tracks.get(p.id),nearby=actors.some(q=>q.id!==p.id&&!q.age&&Math.hypot(q.x-p.x,q.y-p.y)<240);
      const clean=!p.age && p.confidence>.8 && !nearby && Math.hypot(p.dx,p.dy)>500;
      const dt=previous?(now-previous.now)/1000:0;
      const continuous=previous&&dt<1.4&&Math.hypot(previous.x+previous.vx*dt-p.x,previous.y+previous.vy*dt-p.y)<100 &&
         (!Number.isFinite(p.rMax)||p.rMax+10>=previous.lo);
      let lo=continuous?previous.lo:0, softUpper=continuous?previous.hi:Infinity,previousClean=continuous&&previous.clean;
      if(nearby){softUpper=Infinity;lo=clean?p.rMin:0;}
      if(clean&&previousClean){
        lo=Math.max(lo,p.rMin||0,p.red?(hud-.5)*1.12:0);
        if(Number.isFinite(p.rMax))softUpper=Math.min(p.rMax,softUpper+1.7*dt);
        if(previous.red&&!p.red&&hud>=previous.hud)softUpper=Math.min(softUpper,(hud+.5)*1.12+1);
      }else softUpper+=1.9*dt;
      if(clean && hud<=25.5 && !p.red)softUpper=Math.min(softUpper,23);
      if(softUpper<lo)softUpper=Infinity;
      next.set(p.id,{x:p.x,y:p.y,vx:p.vx,vy:p.vy,lo,hi:softUpper,clean,red:p.red,hud,now});
      if(lo>p.rMin+1)p.rMin=lo;
      p.persistedLower=lo;p.softUpper=softUpper;
    }
    tracks=next;
    return world;
 };
}
// Conservatively annotate the existing minimap tracks with player-visible
// evidence. Call once per controller tick; use a fresh reader at game start.
function createSlimeSizeHistory(edition) {
  const cap=edition==='v2.22'?200:Infinity;
  let past=[],memory=new Map(),previousHud=null,first=true,prevNow=-Infinity;
  const dist=(x,y,a,b)=>Math.hypot(x-a,y-b);
  function birthIntervals(hud,initial,lower,upper){
    const a=initial?25:hud-.5,b=initial?25:hud+.5;
    const priors=edition==='v2.22'?[[.48*a,.88*b],[1.16*a,2.88*b],[3.44*a,6.2*b]]:[[12,22],[29,72],[86,155]];
    return priors.map(([low,high])=>[Math.max(lower,Math.min(cap,low)),Math.min(upper,Math.min(cap,high),1.12*b)])
      .filter(([lo,hi])=>lo<=hi);
  }
  return function decorate(image,map,hud,now){
    if(!map?.player||!Number.isFinite(hud))return map;
    const {width:w,data:d}=image,mw=Math.min(144,w*.26),scale=mw/10400,left=w-mw-15,top=70;
    const fx=Math.floor(left),fy=Math.floor(top),nx=Math.ceil(mw)+1,ny=Math.ceil(7200*scale)+1;
    // Any visible marking, including a view rectangle or a player dot, makes
    // that earlier neighbourhood ineligible as evidence of clear space.
    const occ=new Uint8Array(nx*ny);
    for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const i=((fy+y)*w+fx+x)*4;
      occ[y*nx+x]=Math.abs(d[i]-32)>5||Math.abs(d[i+1]-50)>5||Math.abs(d[i+2]-56)>5?1:0;
    }
    if(now<=prevNow||now-prevNow>350){past=[];memory=new Map();}
    prevNow=now;
    const isolated=(o,range)=>!map.actors.some(q=>q!==o&&q.age<.45&&dist(o.x,o.y,q.x,q.y)<range);
    function clearPatch(p,a,rad){
      const x=left-fx+a.x*scale,y=top-fy+a.y*scale;
      if(x-rad<1||y-rad<1||x+rad>=nx-1||y+rad>=ny-1)return false;
      for(let yy=Math.floor(y-rad);yy<=Math.ceil(y+rad);yy++)for(let xx=Math.floor(x-rad);xx<=Math.ceil(x+rad);xx++){
        const dx=xx+.5-x,dy=yy+.5-y;if(dx*dx+dy*dy<=rad*rad&&p[yy*nx+xx])return false;
      }
      return true;
    }
    function isolatedWhite(a){
      const cx=left-fx+a.x*scale,cy=top-fy+a.y*scale;
      if(cx<5||cy<5||cx>nx-5||cy>ny-5)return false;
      let sum=0,sx=0,sy=0,bright=0;
      const cells=[];
      for(let y=Math.floor(cy-4.7);y<=cy+4.7;y++)for(let x=Math.floor(cx-4.7);x<=cx+4.7;x++){
        const dx=x+.5-cx,dy=y+.5-cy;if(dx*dx+dy*dy>4.7*4.7)continue;
        const i=((fy+y)*w+fx+x)*4, rr=d[i]-32,gg=d[i+1]-50,bb=d[i+2]-56;
        const alpha=(rr*179+gg*188+bb*169)/95906;
        if(alpha>.04 && (Math.abs(rr-179*alpha)>9||Math.abs(gg-188*alpha)>9||Math.abs(bb-169*alpha)>9))return false;
        if(alpha>.04){sum+=alpha;sx+=(x+.5)*alpha;sy+=(y+.5)*alpha;}
        if(alpha>.72)bright++;
        cells.push([x+.5,y+.5,Math.max(0,alpha)]);
      }
      if(sum<3||sum>30||bright<1)return false;
      const x=sx/sum,y=sy/sum,rad=Math.sqrt(sum/Math.PI);
      if(Math.hypot(x-cx,y-cy)>.78)return false;
      let error=0;
      for(const v of cells){
        const ideal=Math.max(0,Math.min(1,rad+.5-Math.hypot(v[0]-x,v[1]-y)));
        error+=Math.abs(ideal-v[2]);
      }
      return error/sum<.29;
    }
    const result=[],newMemory=new Map();
    for(const a of map.actors){
      const old=memory.get(a.id),near=dist(a.x,a.y,map.player.x,map.player.y),nowClean=a.age===0&&a.confidence>=.82;
      const highNow=a.fitSource==='full'||a.fitSource==='new'||a.fitSource===undefined;
      const sat=(a.markerRadius??Math.min(3,a.r/38))>=2.67;
      let disk=null;
      const cleanDisk=()=>disk??(disk=isolatedWhite(a));
      const cleanCurrent=a.age===0&&near>630 && (nowClean&&highNow||!a.red&&cleanDisk());
      const observedMin=a.rMin||0,observedMax=Math.min(cap,a.rMax??Infinity);
      let claim=old?.claim, transition=old?.transition??null,birth=old?.birth??null;
      // Position and colour checks ensure that an old track does not transfer
      // its size estimate across a split or a sudden neighbouring detection.
      const reassigned=old&&dist(old.x,old.y,a.x,a.y)>Math.max(100,240*(now-old.t)/1000);
      if(reassigned){claim=null;transition=null;birth=null;}
      if(!old||reassigned||(!birth&&!claim&&a.age===0&&!a.red&&near>630)) {
        const initial=first&&hud===25&&dist(map.player.x,map.player.y,5200,3600)<55;
        const radius=a.markerRadius??Math.min(3,Math.max(1.2,a.r/38));
        const clearBefore=past.length>=3&&past.at(-1).t-past.at(-3).t>=130&&now-past.at(-3).t<=460&&
          past.slice(-3).every(p=>clearPatch(p.occ,a,3.15));
        if(!a.red&&cleanCurrent&&near>=640&&near<=2130&&isolated(a,Math.max(300,(radius+1.0)/scale))&&(initial||clearBefore)){
          const ints=birthIntervals(hud,initial,observedMin,observedMax);
          if(ints.length)birth={t:now,size:hud,initial,saw:1,lo:ints[0][0],hi:ints.at(-1)[1],intervals:ints,confirmed:initial};
        }
      }else if(birth&&!birth.confirmed){
        if(a.red||a.age>0||!cleanCurrent||now-birth.t>400||!isolated(a,300))birth=null;
        else if(now-birth.t>=45)birth={...birth,confirmed:true,saw:2};
      }
      if(!reassigned&&old?.red&&!a.red&&cleanCurrent&&old.clean&&previousHud!==null&&hud>previousHud+1&&
         now-old.t<=230&&Math.abs(old.marker-(a.markerRadius??3))<.5 && isolated(a,350)){
        const lo=Math.max(observedMin,1.12*(previousHud-.5)),hi=Math.min(observedMax,1.12*(hud+.5));
        if(lo<=hi)transition={t:now,lo,hi};
      }
      if(a.red){
        birth=null;transition=null;claim=null;
      }else{
        if(birth?.confirmed&&!claim&&now-birth.t<450)
          claim={source:birth.initial?'initial-white':'isolated-birth',t:birth.t,lo:birth.lo,hi:birth.hi};
        if(transition&&now-transition.t<30)claim={source:'red-to-white',...transition};
      }
      let evidence=null;
      if(claim){
        const age=(now-claim.t)/1000;
        const contact=map.actors.some(q=>q.id!==a.id&&q.age<.65&&dist(a.x,a.y,q.x,q.y)<Math.max(230,.72*(Math.min(claim.hi,200)+Math.min(220,q.rMax??220))+90));
        if(age>7||a.red||reassigned||contact&&age>.12||a.age>.40){claim=null;}
        else{
          // Small food can increase size between measurements. An unknown close
          // NPC contact retires the inference. These working bounds are labelled.
          const lo=Math.max(observedMin,claim.lo-.8),hi=Math.min(observedMax,claim.hi+.45+age*.95);
          if(lo<=hi)evidence={source:claim.source,ageSeconds:age,lower:lo,upper:hi,positivePrey:hi*1.08<hud-.5,
            uncertainGrowth:age>.05,birthIntervals:birth?.intervals??null};
          else claim=null;
        }
      }
      result.push({...a,sizeEvidence:evidence,birthPrey:!!evidence?.positivePrey&&(evidence.source==='isolated-birth'||evidence.source==='initial-white')});
      newMemory.set(a.id,{x:a.x,y:a.y,red:a.red,t:now,clean:cleanCurrent,marker:a.markerRadius??3,claim,birth,transition});
    }
    first=false;previousHud=hud;memory=newMemory;past.push({occ,t:now});past=past.slice(-4);
    return {...map,actors:result};
  };
}
// BEGIN SHARED PLANNER
// One observation window per unresolved target. A delayed frame, a brief detour
// or a change between local-body and minimap IDs does not restart the window.
function createUncertainPursuit(maxMs=1500){
 const entries=[];
 function locate(target,px,py,now){
  const x=px+target.x,y=py+target.y;
  const direct=entries.find(e=>e.ids.has(target.observationKey));
  if(direct)return direct;
  let best=null,dBest=Infinity;
  for(const e of entries){
   const dt=(now-e.seen)/1000;
   if(dt>3 || Math.abs(e.r-target.r)>Math.max(9,.32*target.r))continue;
   const dist=Math.hypot(x-e.x-e.vx*dt,y-e.y-e.vy*dt);
   if(dist<Math.min(110,28+80*dt)&&dist<dBest){best=e;dBest=dist;}
  }
  return best;
 }
 function refresh(entry,target,px,py,now){
  entry.ids.add(target.observationKey);entry.seen=now;entry.x=px+target.x;entry.y=py+target.y;
  entry.r=target.r;entry.vx=target.vx||0;entry.vy=target.vy||0;
 }
 return {
  filter(bodies,px,py,r,now){
   for(let i=entries.length-1;i>=0;i--)if(now-entries[i].seen>10000)entries.splice(i,1);
   return bodies.map(target=>{
    if(!target.observationKey||target.red||target.r*1.08>r)return target;
    const e=locate(target,px,py,now);
    if(!e)return target;
    refresh(e,target,px,py,now);
    if(!target.unresolved){entries.splice(entries.indexOf(e),1);return target;}
    return now-e.start>=maxMs?{...target,r,excludedFromPursuit:true}:target;
   });
  },
  selected(targets,px,py,now){
   let expiresAt=null;
   for(const o of targets){
    if(!o.unresolved||!o.observationKey)continue;
    let e=locate(o,px,py,now);
    if(!e){e={ids:new Set(),start:now};entries.push(e);}
    refresh(e,o,px,py,now);
    expiresAt=Math.min(expiresAt??Infinity,e.start+maxMs);
   }
   return expiresAt;
  },
 };
}
// Radius belief from the painted marker bounds, the red threshold, observed
// appearance time and previous unoccluded readings. The intervals for new NPCs
// follow the documented game edition; never identifies a hidden random draw.
function createRadiusBelief(edition){
 const histories=new Map(),n=edition==='v2.22'?201:321;
 function distribution(hud){
   const w=new Float64Array(n),scale=edition==='v2.22'?hud/25:1;
   for(const [lo,hi,mass] of [[12,22,.38],[29,72,.40],[86,155,.22]]){
     const a=lo*scale,b=hi*scale;
     for(let k=Math.max(2,Math.floor(a));k<=Math.min(n-2,Math.ceil(b));k++)
       w[k]+=mass*Math.max(0,Math.min(k+.5,b)-Math.max(k-.5,a))/(b-a);
     if(b>n-1.5)w[n-1]+=mass*Math.min(1,(b-n+1.5)/(b-a));
   }
   // Newly visible actors may have grown or returned after another actor occluded them.
   for(let i=4;i<n;i++)w[i]=.70*w[i]+.30/(n-4);
   return w;
 }
 let initHUD=null,prior=null;
 return (o,hud,now)=>{
   if(hud!==initHUD){prior=distribution(hud);initHUD=hud;}
   const prev=histories.get(o.id),old=prev&&now-prev.now<1800?prev.w:null;
   const invDt=old?Math.min(1,(now-prev.now)/1000):0, w=new Float64Array(n);
   let sum=0;
   const highConf=o.confidence>.75,radMin=highConf?o.rMin:0,radMax=highConf?o.rMax:Infinity;
   for(let i=3;i<n;i++){
     const wrongHue=o.red?i<(hud-.5)*1.12:i>(hud+.5)*1.12;
     let err=Math.max(0,radMin-i,i-radMax),obs=(wrongHue?.005:1)*Math.exp(-.5*(err/4.2)**2);
     if(old){
       const evolved=(1-invDt*.6)*old[i]+invDt*.40*old[i-1]+invDt*.20*(old[Math.max(0,i-3)]||0);
       w[i]=obs*(.962*evolved+.038*prior[i]);
     }else w[i]=obs*prior[i];
     sum+=w[i];
   }
   if(!sum)return {edible:0,danger:1,opportunity:hud*.75,hazard:hud*1.25};
   let ed=0,dd=0,second=0,quant=0,hazard=n-1;
   for(let i=0;i<n;i++){
     w[i]/=sum;if(i*1.08<=hud){ed+=w[i];second+=w[i]*i*i;}
     if(i>=hud*1.08)dd+=w[i];
   }
   for(let i=Math.ceil(hud*1.08);i<n;i++){quant+=w[i];if(quant>=.76*dd){hazard=i;break;}}
   if(!o.age)histories.set(o.id,{w,now});
   return {edible:ed,danger:dd,opportunity:ed>.001?Math.sqrt(second/ed):0,hazard};
 };
}
// Reads the arena minimap painted on the game canvas at its CSS resolution.
// No game globals, drawing hooks, random sources, or input handlers are used.
function createSlimeMapReader(edition = 'v2.22') {
  const limit = edition === 'v2.13' ? Infinity : 200;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  let prev = [], nextId = 1, prevPlayer = null;
  // Camera centres can be recovered to a physical pixel from background grid lines.
  // The minimap chooses the corresponding 160-world-unit period.
  function grid(image, approximate, horizontal) {
    const {width:w, height:h, data:d} = image, span = horizontal ? w : h, cross = horizontal ? h : w;
    const counts = new Float32Array(160);
    for (let j=6; j<cross; j+=13) for (let u=2;u<span-2;u++) {
      const x=horizontal?u:j,y=horizontal?j:u;
      if (x>w-w*.26-28 && y>=57 && y<=170) continue;
      const i=(y*w+x)*4, delta=d[i]-25;
      if (delta<1 || delta>11 || Math.abs(d[i+1]-42-delta)>2 || Math.abs(d[i+2]-48-delta)>2) continue;
      counts[u%160]+=delta;
    }
    let best=0, score=0;
    for (let j=0;j<160;j++) {
      const s=counts[j]+counts[(j+1)%160];
      if(s>score){best=j;score=s;}
    }
    if (score < 48) return approximate;
    const line=(best+.5+counts[(best+1)%160]/score)%160;
    const phase=span/2-line;
    return phase+160*Math.round((approximate-phase)/160);
  }
  const kernels=[];
  // Precompute coverage of a subpixel dot for the small raster templates.
  for(const dx of [.25,.75])for(const dy of [.25,.75])for(const r of [1.2,1.65,2.15,2.6,3]){
    const core=[],ring=[];let area=0;
    for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){
      const d=Math.hypot(x+.5-dx,y+.5-dy);
      if(d<r+.5){const a=clamp(r+.5-d,0,1);core.push({x,y,a});area+=a;}
      else if(d<r+1.1)ring.push({x,y});
    }
    kernels.push({dx,dy,r,core,ring,area});
  }
  let strided=null;
  return function read(image, hud, now) {
    const {width:w,height:h,data}=image, mw=Math.min(144,w*.26), s=mw/10400, mx=w-mw-15,my=70;
    const x0=Math.floor(mx)-4,y0=my-4,nx=Math.ceil(mw)+9,ny=Math.ceil(s*7200)+9,N=nx*ny;
    const red=new Float32Array(N),white=new Float32Array(N),green=new Float32Array(N);
    const playerPx=[];
    for(let y=0;y<ny;y++) for(let x=0;x<nx;x++){
      const j=y*nx+x,i=((y0+y)*w+x0+x)*4;
      const r=data[i]-32,g=data[i+1]-50,b=data[i+2]-56;
      if (r<4 && g<4 && b<4) continue;
      const R=.00614795*r+.00837385*g-.01582702*b;
      const W=-.00007340*r-.03980929*g+.05027979*b;
      const G=-.00273171*r+.04014118*g-.04176074*b;
      const onMap=x0+x+.5>=mx-.45 && x0+x+.5 < mx+mw+.45 && y0+y+.5>=my-.4 && y0+y+.5<my+7200*s+.45;
      if(onMap && G>=-.085 && R>=-.10 && W>=-.10 && R+W+G<1.22){
        red[j]=R>.085?Math.min(1,R):0;
        white[j]=W>.10?Math.min(1,W):0;
      }
      if(G>.14 && Math.abs(R)<.45 && Math.abs(W)<.55 && r>10){
        green[j]=Math.min(1,G);
        if(G>.80 && Math.abs(r-131)<8 && Math.abs(g-193)<8 && Math.abs(b-153)<8)playerPx.push(j);
      }
    }
    if(playerPx.length<6) return {player:null,actors:[]};
    // A UI border or text never forms a compact disk of dashboard green.
    let bx=0,by=0,best=-1;
    for(const j of playerPx){
      const cx=j%nx,cy=Math.floor(j/nx);
      let score=0;
      for(let yy=-2;yy<=2;yy++) for(let xx=-2;xx<=2;xx++) if(xx*xx+yy*yy<=5)
        score+=green[(cy+yy)*nx+cx+xx]||0;
      if(score>best){best=score;bx=cx;by=cy;}
    }
    let total=0,sumX=0,sumY=0;
    for(let y=Math.max(0,by-7);y<=Math.min(ny-1,by+7);y++) for(let x=Math.max(0,bx-7);x<=Math.min(nx-1,bx+7);x++){
      const a=green[y*nx+x];
      if(a<.15)continue;
      sumX+=(x+.5)*a;sumY+=(y+.5)*a;total+=a;
    }
    let px=grid(image,(sumX/total+x0-mx)/s,true),py=grid(image,(sumY/total+y0-my)/s,false);
    px=clamp(px,hud-.5,10400-hud+.5);py=clamp(py,hud-.5,7200-hud+.5);
    const player={x:px,y:py};
    const mxP=mx+px*s-x0,myP=my+py*s-y0;
    const raw=[];
    for(const [weights,isRed] of [[red,true],[white,false]]){
      const seen=new Uint8Array(N),q=new Int32Array(N);
      for(let j=0;j<N;j++){
        if(seen[j]||weights[j]<.14)continue;
        let n=1,l=0,minX=nx,maxX=-1,minY=ny,maxY=-1,mass=0,sx=0,sy=0;
        q[0]=j;seen[j]=1;
        while(l<n){
          const i=q[l++],x=i%nx,y=(i/nx)|0, a=weights[i];mass+=a;sx+=a*(x+.5);sy+=a*(y+.5);
          minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
          for(const k of [i-1,i+1,i-nx,i+nx])if(k>=0&&k<N&&!seen[k]&&weights[k]>=.14){q[n++]=k;seen[k]=1;}
        }
        if(mass<2.25)continue;
        const hits=[];
        // Recover antialiased coverage outside the connected core.
        let fringe=0,fx=0,fy=0;
        for(let y=minY-1;y<=maxY+1;y++) for(let x=minX-1;x<=maxX+1;x++){
          const a=weights[y*nx+x];if(a>0 && a<.14){fringe+=a;fx+=a*(x+.5);fy+=a*(y+.5);}
        }
        mass+=fringe;sx+=fx;sy+=fy;
        const cx=sx/mass,cy=sy/mass,rr=Math.sqrt(mass/Math.PI),ww=maxX-minX+1,hh=maxY-minY+1;
        let irregular=ww>7 || hh>7 || Math.max(ww,hh)>Math.min(ww,hh)+2 || rr>3.1;
        const close=Math.hypot(mxP-cx,myP-cy)<rr+4.3;
        let edge=false;
        if(cx+x0-mx<rr+.7||cy+y0-my<rr+.7||mx+mw-cx-x0<rr+.7||my+s*7200-cy-y0<rr+.7)edge=true;
        if(irregular){
          if(!strided||strided.nx!==nx){
            strided={nx,k:kernels.map(k=>({...k,off:Int16Array.from(k.core,p=>p.y*nx+p.x),
              val:Float32Array.from(k.core,p=>p.a),out:Int16Array.from(k.ring,p=>p.y*nx+p.x)}))};
          }
          const local=new Float32Array(N);
          for(let p=0;p<n;p++)local[q[p]]=weights[q[p]];
          const candidates=[];
          for(let yy=minY;yy<=maxY;yy++)for(let xx=minX;xx<=maxX;xx++){
            const start=yy*nx+xx;if(local[start]<.4)continue;
            for(const k of strided.k){
              let match=0,miss=0,boundary=0;
              for(let u=0;u<k.off.length;u++){
                const v=local[start+k.off[u]]||0,a=k.val[u];match+=Math.min(v,a);miss+=Math.max(0,a-v);
              }
              if(match<k.area*.82)continue;
              for(let u=0;u<k.out.length;u++)boundary+=1-(local[start+k.out[u]]||0);
              const score=match-4*miss+boundary/k.out.length*4;
              if(score>2.3)candidates.push({k,start,score});
            }
          }
          candidates.sort((a,b)=>b.score-a.score);
          for(const c of candidates){
            const {k,start}=c;let support=0;
            for(let u=0;u<k.off.length;u++) support+=Math.min(k.val[u],local[start+k.off[u]]||0);
            if(support<Math.max(2.5,k.area*.69))continue;
            const x=start%nx+k.dx,y=Math.floor(start/nx)+k.dy;
            if(hits.some(h=>Math.hypot(h.x-x,h.y-y)<Math.min(h.rad,k.r)*1.2))continue;
            hits.push({x,y,rad:k.r,uncertain:true});
            for(let u=0;u<k.off.length;u++){const j=start+k.off[u];local[j]=Math.max(0,local[j]-k.val[u]);}
          }
        }else{
          hits.push({x:cx,y:cy,rad:rr,uncertain:edge||close});
        }
        for(const m of hits){
          const x=(m.x+x0-mx)/s,y=(m.y+y0-my)/s,nearDist=Math.hypot(px-x,py-y);
          if(x<-.5||y<-.5||x>10400.5||y>7200.5||(!isRed&&nearDist<225))continue;
          const rad=m.rad,uncertain=m.uncertain||nearDist<425;
          const minColor=isRed?(hud-.5)*1.12:0,maxColor=isRed?limit:Math.min(limit,(hud+.5)*1.12);
          const rMin=Math.min(maxColor,Math.max(minColor,(!uncertain&&rad>1.35)?(rad-.15)*38:0));
          const rMax=Math.max(rMin,Math.min(maxColor,(!uncertain&&rad<2.78)?(rad+.22)*38:Infinity));
          const r=clamp(rad<=1.3?Math.min(hud*.75,38):rad*38,rMin,rMax);
          raw.push({x,y,r,rMin,rMax,red:isRed,confidence:uncertain?.48:.94});
        }
      }
    }
    const dt=prevPlayer?Math.max(.01,(now-prevPlayer.now)/1000):.1;
    const options=[];
    for(let i=0;i<raw.length;i++)for(let k=0;k<prev.length;k++){
      const a=raw[i],p=prev[k],t=Math.min(dt,.4);
      const ds=Math.hypot(a.x-p.x-p.vx*t,a.y-p.y-p.vy*t);
      const switchCost=a.red===p.red?0:((hud===prevPlayer?.hud)?125:40);
      if(ds<150+Math.min(200,p.age*125)){
        options.push({i,k,cost:ds+switchCost+Math.min(48,Math.abs(a.r-p.r))*.4});
      }
    }
    options.sort((a,b)=>a.cost-b.cost);
    const matched=new Set();
    for(const {i,k} of options){
      if(raw[i].id || matched.has(k))continue;
      const o=raw[i],p=prev[k];matched.add(k);o.id=p.id;
      const since=Math.max(.06,(now-p.lastSeen)/1000);
      o.vx=.68*p.vx+.32*clamp((o.x-p.lastX)/since,-270,270);
      o.vy=.68*p.vy+.32*clamp((o.y-p.lastY)/since,-270,270);
      if(o.confidence<.6 && p.confidence>.65 && p.red===o.red){
        o.rMin=Math.max(o.rMin,p.rMin-2);o.rMax=Math.max(o.rMin,Math.min(o.rMax,p.rMax+2));o.r=clamp(p.r,o.rMin,o.rMax);
      }
    }
    for(const o of raw){
      o.id||=nextId++;o.vx||=0;o.vy||=0;o.age=0;o.lastSeen=now;o.lastX=o.x;o.lastY=o.y;
    }
    if(dt<1)for(let k=0;k<prev.length;k++){
      const p=prev[k],age=(now-p.lastSeen)/1000;
      if(matched.has(k)||age>1.45)continue;
      const x=p.lastX+p.vx*age,y=p.lastY+p.vy*age;
      if(Math.hypot(x-px,y-py)>635||raw.some(o=>p.red===o.red&&Math.hypot(x-o.x,y-o.y)<80))continue;
      raw.push({...p,x,y,age,confidence:Math.min(.55,p.confidence)});
    }
    for(const o of raw){o.dx=o.x-px;o.dy=o.y-py;}
    prev=raw;prevPlayer={x:px,y:py,hud,now};
    return {player,actors:raw};
  };
}
function hasSlimeLabel(image,w,h,p){
 if(p.r<6)return false;
 const data=image.data,halfWidth=Math.min(40,p.r*.65),halfHeight=Math.min(7,p.r*.25);
 let bright=0;
 for(let y=Math.max(0,Math.floor(p.y-halfHeight));y<=Math.min(h-1,p.y+halfHeight);y+=2)
  for(let x=Math.max(0,Math.floor(p.x-halfWidth));x<=Math.min(w-1,p.x+halfWidth);x+=2){
   const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];
   if(Math.min(r,g,b)>200&&Math.max(r,g,b)-Math.min(r,g,b)<40)bright++;
  }
 return bright>=3
}
function hasDangerLabel(image,w,h,p,ratio){
 let hits=0;const data=image.data;
 for(let y=Math.max(0,Math.floor(p.y-p.r*1.35-20*ratio));y<Math.min(h,p.y-p.r*.65);y++)for(let x=Math.max(0,Math.floor(p.x-24*ratio));x<Math.min(w,p.x+24*ratio);x++){
 const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];if(r>225&&g>130&&g<210&&b>115&&b<200&&r-g>40&&g-b<40)hits++;
 }return hits>=Math.max(3,5*ratio*ratio);
}
function recoverHighlight103(image,objects,playerRadius,prior,now,camera){
  const {width:w,height:h,data:px}=image,seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
  const alpha=48/255;
  const dy=[-1,1,-w,w];
  const mask=(x,y)=>x<1||x>=w-1||y<1||y>=h-1||(x>w-Math.min(144,w*.26)-26&&y>=59&&y<151);
  const isBody=(i,r,g,b)=>Math.abs(px[i]-r)<4&&Math.abs(px[i+1]-g)<4&&Math.abs(px[i+2]-b)<4;
  for(let y=2;y<h-2;y+=3){
    for(let x=2;x<w-4;x+=2){
      const idx=y*w+x,i=idx*4;
      if(seen[idx]||mask(x,y)||px[i]<74||px[i+1]<74||px[i+2]<75)continue;
      // Seek the left border of a solid highlight. Its pigment is white with known opacity.
      let left=i-12;
      if(px[i]-px[left]<6||px[i+1]-px[left+1]<6||px[i+2]-px[left+2]<5)continue;
      if(Math.abs(px[i]-(px[left]+(255-px[left])*alpha))>3||
         Math.abs(px[i+1]-(px[left+1]+(255-px[left+1])*alpha))>3||
         Math.abs(px[i+2]-(px[left+2]+(255-px[left+2])*alpha))>3)continue;
      const r=px[left],g=px[left+1],b=px[left+2],dr=255-r,dg=255-g,db=255-b;
      let n=1,area=0,sx=0,sy=0,sxx=0,syy=0,sxy=0;
      let cut=false;queue[0]=idx;seen[idx]=1;
      for(let k=0;k<n;k++){
        const j=queue[k],xx=j%w,yy=(j-xx)/w,j4=j*4;
        const weight=Math.min(1,((px[j4]-r)/dr+(px[j4+1]-g)/dg+(px[j4+2]-b)/db)/(3*alpha));
        area+=weight;sx+=weight*xx;sy+=weight*yy;sxx+=weight*xx*xx;syy+=weight*yy*yy;sxy+=weight*xx*yy;
        if(mask(xx,yy)){cut=true;continue;}
        for(const step of dy){
          const q=j+step,qi=q*4;if(seen[q])continue;
          const ar=(px[qi]-r)/dr,ag=(px[qi+1]-g)/dg,ab=(px[qi+2]-b)/db;
          if(ar<.020||ar>.23||ag<.020||ag>.23||ab<.020||ab>.23||Math.max(ar,ag,ab)-Math.min(ar,ag,ab)>.042)continue;
          seen[q]=1;queue[n++]=q;
        }
      }
      if(cut||area<8||area>3200)continue;
      const hx=sx/area,hy=sy/area,xx=sxx/area-hx*hx,yy=syy/area-hy*hy,xy=sxy/area-hx*hy;
      const diff=Math.hypot(xx-yy,2*xy),angle=.5*Math.atan2(2*xy,xx-yy);
      if(Math.abs(angle+.5)>.20||diff<=0)continue;
      const a=Math.sqrt(2*(xx+yy+diff)),bminor=Math.sqrt(2*(xx+yy-diff));
      const radius=Math.sqrt(area/(Math.PI*.18*.09));
      if(!Number.isFinite(bminor)||Math.abs(a/.18-radius)>Math.max(2,.11*radius)||
        Math.abs(bminor/.09-radius)>Math.max(2,.11*radius))continue;
      const cx=hx+.5+.25*radius,cy=hy+.5+.33*radius;
      const rx=cx-w/2,ry=cy-h/2;if(Math.hypot(rx,ry)<Math.max(9,playerRadius*.65))continue;
      let ring=0,expected=0;
      for(let s=0;s<12;s++){
        const theta=s*Math.PI/6,nx=Math.round(cx+Math.cos(theta)*radius*.54),ny=Math.round(cy+Math.sin(theta)*radius*.54);
        if(mask(nx,ny))continue;
        expected++;if(isBody((ny*w+nx)*4,r,g,b))ring++;
      }
      if(expected<3||ring<Math.max(3,expected*.48))continue;
      const p={x:cx,y:cy,r:radius};
      const aliases=objects.filter(o=>o.npc&&Math.hypot(o.x-rx,o.y-ry)<Math.max(6,.37*radius)).sort((a,b)=>Math.hypot(a.x-rx,a.y-ry)-Math.hypot(b.x-rx,b.y-ry));
      const o=aliases[0]||{vx:0,vy:0,blocked:false,stalled:0};
      const named=hasSlimeLabel(image,w,h,p);
      if(!named&&ring<Math.max(4,expected*.67))continue;
      const near=prior?.objects?.filter(q=>q.optical103&&Math.abs(q.r-radius)<Math.max(2,.04*radius)&&
        Math.hypot(rx-q.x-(q.vx-camera.x)*(now-prior.timestamp)/1000,ry-q.y-(q.vy-camera.y)*(now-prior.timestamp)/1000)<Math.max(12,.3*radius))||[];
      const estimate=near.length===1?(radius+near[0].r)/2:radius;
      const er=Math.max(.6,.012*estimate);
      Object.assign(o,{x:rx,y:ry,r:estimate,npc:true,optical103:true,fitError103:er,calibrated95:true,labelSeen:named||o.labelSeen,
        confidence:.98,originalRadius:estimate,visualR:o.visualR||estimate,dangerRadius:estimate+er,geometryAccepted:1,
        maskUpper70:estimate+er,localReliable:true,blocked:false,isRed:o.isRed||hasDangerLabel(image,w,h,p,1)});
      if(!aliases.length)objects.push(o);
    }
  }
}

// Recover food and slime bodies independently from the movement plan. The minimap and player
// have their own pigment and must be excluded from foreground components.
function readLocalActors(image, size) {
  const {width:w,height:h,data}=image;
  const stride=3, nx=Math.ceil(w/stride), ny=Math.ceil(h/stride);
  const n=nx*ny, types=new Int8Array(n), seen=new Uint8Array(n), queue=new Int32Array(n);
  const region=1+w-Math.min(144,w*.26)-26, mask=(x,y)=>x>=region&&y>=57&&y<165;
  const foods=[[242,84,91],[255,209,102],[69,184,172],[82,135,232],[177,110,232]]
    .map(row=>row.map((c,i)=>Math.round(.88*c+.12*[25,42,48][i])));
  const classify=new Map();
  function pigment(r,g,b) {
    const rgb=(r<<16)+(g<<8)+b;
    let t=classify.get(rgb);
    if(t!==undefined)return t;
    t=6;
    for(let i=0;i<foods.length;i++) if(Math.abs(r-foods[i][0])+Math.abs(g-foods[i][1])+Math.abs(b-foods[i][2])<10){t=1+i;break;}
    classify.set(rgb,t);
    return t;
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=i*stride,y=j*stride,k=(y*w+x)*4;
    if(mask(x,y))continue;
    const r=data[k],g=data[k+1],b=data[k+2];
    if(Math.max(r,g,b)<75||Math.max(r,g,b)-Math.min(r,g,b)<17&&r>220)continue;
    types[j*nx+i]=pigment(r,g,b);
  }
  const meals=[], bodies=[];
  const hsvx=(j)=>{const x=(j%nx)*stride,y=(j/nx|0)*stride;return (y*w+x)*4;};
  for(let k=0;k<n;k++){
    if(!types[k]||seen[k])continue;
    const type=types[k], start=hsvx(k);
    let a=0,b=1,sx=0,sy=0,loX=w,loY=h,hiX=0,hiY=0,masked=false;
    queue[0]=k;seen[k]=1;
    while(a<b){
      const j=queue[a++],xx=j%nx,yy=j/nx|0,x=xx*stride,y=yy*stride;
      sx+=x;sy+=y;loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y);
      if(mask(x+3,y)||mask(x-3,y)||mask(x,y+3)||mask(x,y-3))masked=true;
      for(const jj of [xx?j-1:-1,xx<nx-1?j+1:-1,j-nx,j+nx]){
        if(jj<0||jj>=n||types[jj]!==type||seen[jj])continue;
        if(type===6){
          const col=hsvx(jj);
          if(Math.abs(data[col]-data[start])+Math.abs(data[col+1]-data[start+1])+Math.abs(data[col+2]-data[start+2])>19)continue;
        }
        seen[jj]=1;queue[b++]=jj;
      }
    }
    if(b<5)continue;
    const x=sx/b-w/2,y=sy/b-h/2,r=Math.sqrt(b*stride*stride/Math.PI),dw=hiX-loX+stride,dh=hiY-loY+stride;
    if(type<=5){
      if(r>=3&&r<20&&Math.hypot(x,y)>size*.74)meals.push({x,y,r,kind:'food'});
      continue;
    }
    const centerX=(loX+hiX)/2+.5-w/2,centerY=(loY+hiY)/2+.5-h/2;
    if(type===6 && r>=8 && b>=24) {
      const cut=masked || loX<=3 || loY<=3 || hiX>=w-4 || hiY>=h-4;
      if(cut && Math.max(dw,dh)>Math.max(36,1.4*size)) {
        const sameSelf = [
          [.18,.35],[-.15,-.4],[-.35,.11],[.35,-.13]
        ].some(([ox,oy])=>{
          const k=(Math.round(h/2+oy*size)*w+Math.round(w/2+ox*size))*4;
          return Math.abs(data[k]-data[start])+Math.abs(data[k+1]-data[start+1])+Math.abs(data[k+2]-data[start+2])<20;
        });
        if(!sameSelf) {
          // Reconstruct the boundary normals that point toward open arena floor.
          // An occluding player and an image boundary are not outward body edges.
          const arcs=new Map();
          for(let z=0;z<b;z++){
            const j=queue[z],xx=j%nx,yy=j/nx|0;
            if(xx<1||yy<1||xx>=nx-1||yy>=ny-1)continue;
            const x=xx*stride,y=yy*stride;
            if(mask(x,y)||Math.hypot(x-w/2,y-h/2)<size*.96)continue;
            const rx=x-w/2,ry=y-h/2,rr=Math.hypot(rx,ry);
            const key=Math.floor((Math.atan2(ry,rx)+Math.PI)*12/Math.PI);
            const prev=arcs.get(key);
            if(!prev || prev.rr>rr)arcs.set(key,{rx,ry,rr});
          }
          const estimated=Math.min(250,Math.max(size*1.16,Math.max(dw,dh)*.57));
          for(const p of arcs.values()){
            const {rr,rx,ry}=p;
            // Place proxy circles just behind the visible facing contour.
            const rad=Math.max(size*1.10,Math.min(estimated,110)),off=rad*.79+Math.max(0,estimated*.12);
            if(rr>size*.80)bodies.push({x:rx*(1+off/rr),y:ry*(1+off/rr),r:rad,rMin:rad,rMax:rad,red:true,kind:'rim',clipped:true});
          }
        }
      }
    }
    if(r<7||Math.hypot(x,y)<.90*size)continue;
    const clipped=masked||loX<=3||loY<=3||hiX>=w-4||hiY>=h-4;
    const rVisual=(dw+dh)/4;
    if(Math.abs(dw-dh)>.50*Math.max(dw,dh)||!hasSlimeLabel(image,w,h,{x:centerX+w/2,y:centerY+h/2,r:rVisual})||b*9<dw*dh*.38)continue;
    const isRed=hasDangerLabel(image,w,h,{x:centerX+w/2,y:centerY+h/2,r:rVisual},1);
    bodies.push({x:centerX,y:centerY,r:rVisual,rMin:rVisual*.85-2,rMax:clipped?rVisual*1.55+8:rVisual*1.28+2,red:isRed,kind:'body',clipped,pigment:[data[start],data[start+1],data[start+2]]});
  }
  const optical=[];
  recoverHighlight103(image,optical,size,null,0,{x:0,y:0});
  for(const o of optical){
    const i=bodies.findIndex(p=>Math.hypot(p.x-o.x,p.y-o.y)<Math.max(12,.48*o.r));
    const refined={x:o.x,y:o.y,r:o.r,rMin:o.r-o.fitError103-1,rMax:o.r+o.fitError103+1,red:o.isRed,kind:'body',optical:true};
    if(i>=0)bodies[i]=refined;else bodies.push(refined);
  }
  return {meals,bodies};
}
// Pure routing reference. Object and food observations are relative to player.
function makeRoute(requireReachableObservation = false, remoteWeight = 0) {
  let lx=1,ly=0,lastAction="";
  const worldW=10400,worldH=7200,hyp=Math.hypot;
  return function choose({px,py,vx,vy,r,foods,bodies},mix){
    const rgb=mix?.match(/RGB\D+([\d]+)\D+([\d]+)\D+([\d]+)/);
    const luma=rgb?(rgb[1]*.2126+rgb[2]*.7152+rgb[3]*.0722)/255:.6;
    const speed=Math.max(92,260-Math.max(0,r-25)*.65)*(.72+.58*luma)*1.38;
    const dangers=bodies.filter(o=>o.r>=r*1.08&&hyp(o.x,o.y)<1100);
    function observationWeight(o){
      if(!requireReachableObservation||!o.unresolved||o.local)return 1;
      // A partial contour needs to enter the visible mobile canvas before
      // the existing uncertainty deadline. Keep confirmed prey at all ranges.
      const time=1.25;
      const predictedX=o.x+o.vx*time, predictedY=o.y+o.vy*time;
      const distance=hyp(Math.max(0,Math.abs(predictedX)-162),Math.max(0,Math.abs(predictedY)-203));
      return distance<=speed*time ? 1 : remoteWeight;
    }
    const prey=bodies.filter(o=>o.r*1.08<=r && observationWeight(o)>0);
    const choices=[];
    for(let a=0;a<40;a++){
      const t=a*Math.PI/20; choices.push([Math.cos(t),Math.sin(t)]);
    }
    const sub=6,dt=.23,window=sub*dt;
    const gains=prey.map(o=>{
      const d=hyp(o.x,o.y),t0=Math.min(2,d/(speed+1)),x=o.x+t0*o.vx,y=o.y+t0*o.vy;
      const nd=hyp(x,y)||1,wait=Math.max(.12,(nd-.72*(o.r+r))/speed);
      const gain=.75*(Math.sqrt(r*r+.55*o.r*o.r)-r)*(o.preyChance??1)*observationWeight(o);
      choices.push([x/nd,y/nd]);
      return {...o,gain,wait,dx:x/nd,dy:y/nd};
    });
    for(const f of foods){const d=hyp(f.x,f.y)||1;choices.push([f.x/d,f.y/d]);}
    let best=-Infinity,bx=lx,by=ly,chosenPursuits=[];
    for(const [dx,dy] of choices){
      let score=0, x=0,y=0, u=vx,v=vy, danger=0, wall=0;
      const foodHit=new Set(),npcHit=new Set();
      for(let i=1;i<=sub;i++){
        const t=dt*i, decay=Math.exp(-4.2*dt),slow=(1-decay)/4.2;
        x+=speed*dx*dt+(u-speed*dx)*slow; y+=speed*dy*dt+(v-speed*dy)*slow;
        u=speed*dx+(u-speed*dx)*decay;v=speed*dy+(v-speed*dy)*decay;
        const mx=Math.max(r-px,Math.min(worldW-r-px,x)),my=Math.max(r-py,Math.min(worldH-r-py,y));
        wall=Math.max(wall,hyp(mx-x,my-y)/speed);x=mx;y=my;
        for(const o of dangers){
          const gap=hyp(o.x+o.vx*t-x,o.y+o.vy*t-y)-.72*(r+o.r);
          const buffer=25+.05*r+t*11;
          danger=Math.max(danger,Math.max(0,1-gap/buffer)*Math.exp(-.8*t)*Math.sqrt(o.dangerChance??1));
        }
        for(const f of foods){
          if(!foodHit.has(f)&&hyp(f.x-x,f.y-y)<r+9){score+=.41*Math.exp(-.25*t);foodHit.add(f);}
        }
        for(const o of gains){
          if(!npcHit.has(o)&&hyp(o.x+o.vx*t-x,o.y+o.vy*t-y)<.72*(r+o.r)){
            score+=o.gain*Math.exp(-.35*t);npcHit.add(o);
          }
        }
      }
      let continuation=0,follow=null;
      for(const o of gains){
        if(npcHit.has(o))continue;
        const dist=hyp(o.x+o.vx*window-x,o.y+o.vy*window-y),wait=Math.max(0,(dist-.72*(r+o.r))/speed);
        const value=o.gain/(1.5+wait)*2.3+Math.max(-1,dx*o.dx+dy*o.dy)*Math.min(1,o.gain*.1);
        // An uncaptured prey can only be eaten after the simulated window.
        const credited=Math.min(value,o.gain*Math.exp(-.35*(window+wait)));
        if(credited>continuation){continuation=credited;follow=o;}
      }
      score+=continuation+.41*(lx*dx+ly*dy) - 200*danger-15*wall;
      if(score>best){
        best=score;bx=dx;by=dy;chosenPursuits=[...npcHit];
        if(follow&&dx*follow.dx+dy*follow.dy>.52)chosenPursuits.push(follow);
      }
    }
    lx=bx;ly=by;
    return {x:bx,y:by,active:true,boost:true,action:'route',chosenPursuits};
  };
}
function createImmuneFinish() {
  const trail=[];let dx0=1,dy0=0,lastMark=-Infinity;
  return (scene,now) => {
    const {px,py,r,foods,bodies}=scene;
    if(now-lastMark>=700){trail.push({px,py,now});lastMark=now;}
    while(trail.length&&now-trail[0].now>24000)trail.shift();
    const h=Math.hypot,speed=260;
    let best=-Infinity,dir=null;
    const directions=Array.from({length:48},(_,i)=>[Math.cos(i*Math.PI/24),Math.sin(i*Math.PI/24)]);
    const prey=bodies.filter(b=>b.local?b.r<r*.84:!b.ghost&&!b.signal&&!b.red&&b.r<95);
    for(const p of prey){const d=h(p.x,p.y)||1;directions.push([p.x/d,p.y/d]);}
    for(const [dx,dy] of directions){
      const reach=900,ex=Math.max(r,Math.min(10400-r,px+dx*reach)),ey=Math.max(r,Math.min(7200-r,py+dy*reach)),eff=h(ex-px,ey-py);
      let gain=0;
      for(const f of foods){
        const along=f.x*dx+f.y*dy,across=Math.abs(f.x*dy-f.y*dx);
        if(along>0 && across<r+7)gain+=.42*Math.exp(-along/550);
      }
      for(const b of prey){
        const d=h(b.x,b.y),along=b.x*dx+b.y*dy,across=Math.abs(b.x*dy-b.y*dx);
        const reward=Math.min(200-r,.78*(Math.sqrt(r*r+.55*b.r*b.r)-r));
        if(along>0&&across<.65*(r+b.r))gain+=reward*Math.exp(-d/750);
      }
      let fresh=950;
      for(const t of trail)fresh=Math.min(fresh,h(ex-t.px,ey-t.py));
      const score=gain+1.1*fresh/900+.72*(dx*dx0+dy*dy0)+.85*Math.min(1,eff/900);
      if(score>best){best=score;dir=[dx,dy];}
    }
    [dx0,dy0]=dir;
    return {x:dx0,y:dy0,active:true,boost:true,action:'immune-finish'};
  };
}
// Measures the warning ring painted on the arena floor. Radius is the visible HUD value.
// The output is an aggregate when more than one predator contributes to the same ring.
function createSlimeWarningReader() {
  const directions=Array.from({length:80},(_,i)=>[Math.cos(i*Math.PI/40),Math.sin(i*Math.PI/40)]);
  let last=null;
  return function readWarning(image,size,world,actors,now) {
    const {data,width:w,height:h}=image,ox=w/2,oy=h/2, bins=new Uint16Array(200);
    let samples=0;
    function pixel(rad,dir){
      const x=Math.floor(ox+dir[0]*rad),y=Math.floor(oy+dir[1]*rad);
      return x>0&&y>0&&x<w&&y<h?(y*w+x)*4:-1;
    }
    for(const dir of directions){
      const outer=pixel(size+16.5,dir),inner=pixel(size+5.7,dir);
      if(outer<0||inner<0) continue;
      // The floor alone has RGB (25,42,48). Grid lines, actors and UI are excluded.
      if(data[outer]!==25||data[outer+1]!==42||data[outer+2]!==48||
         data[inner]!==25||data[inner+1]!==42||data[inner+2]!==48)continue;
      let best=-1;
      for(const dr of [10.15,11.05,11.95]){
        const i=pixel(size+dr,dir); if(i<0)continue;
        const r=data[i]-25,g=data[i+1]-42,b=data[i+2]-48;
        if(r<0||r>190||Math.abs(g-r*(63/230))>1.8||Math.abs(b-r*(52/230))>1.8)continue;
        best=Math.max(best,r);
      }
      if(best>=0){bins[best]++;samples++;}
    }
    if(samples<5){last=null;return {visible:false,samples};}
    let best=0,maxCount=0;
    for(let i=0;i<190;i++){
      const n=bins[i]+(bins[i-1]||0)+(bins[i+1]||0);
      if(n>maxCount || n===maxCount&&bins[i]>bins[best]){maxCount=n;best=i;}
    }
    if(maxCount<4||maxCount<samples*.60){last=null;return {visible:false,samples};}
    const delta=(best*bins[best]+(best-1)*(bins[best-1]||0)+(best+1)*(bins[best+1]||0))/maxCount;
    if(delta<1){last=null;return {visible:true,active:false,samples,confidence:maxCount/samples};}
    const range=Math.max(0,300*(1-delta/80.5));
    const closing=last&&now-last.now>20&&now-last.now<500?(last.range-range)*1000/(now-last.now):null;
    const observed=actors.filter(a=>a.red&&a.age<.9);
    const ranked=observed.map(a=>({a,dist:Math.hypot(a.x-world.x,a.y-world.y)}))
      .filter(v=>v.dist<575 && Math.abs(v.dist-range)<205)
      .sort((a,b)=>Math.abs(a.dist-range)-Math.abs(b.dist-range));
    let nearest=null;
    if(ranked.length && (ranked.length===1 || Math.abs(ranked[1].dist-range)-Math.abs(ranked[0].dist-range)>80)){
      const {a,dist}=ranked[0];
      if(dist>1 && !(ranked.some((b,i)=>i&&b.dist<265))){
        const nx=(a.x-world.x)/dist,ny=(a.y-world.y)/dist;
        nearest={id:a.id,x:nx*range,y:ny*range,mapDistance:dist};
      }
    }
    last={range,now};
    return {visible:true,active:true,samples,confidence:maxCount/samples,range,closing,nearest};
  };
}
// Estimate plausible hidden predator bearings from the observed ring ranges,
// player positions and visible red contacts. No actor IDs or game state needed.
function createWarningTrack(){
  const read=createSlimeWarningReader();let sequence=[],clearHistory=[],lastSignal=null;
  const hyp=Math.hypot;
  const vels=[[0,0],...Array.from({length:8},(_,k)=>[90*Math.cos(k*Math.PI/4),90*Math.sin(k*Math.PI/4)])];
  return (image,r,world,now,bodies,out)=>{
    const {x:px,y:py}=world.player,signal=read(image,r,world.player,world.actors,now);
    if(!signal.active){
      if(signal.visible){clearHistory.push({px,py,now});clearHistory=clearHistory.filter(q=>now-q.now<=700);}
      if(signal.visible||!sequence.length||now-sequence.at(-1).now>200){sequence=[];lastSignal=null;}
      return;
    }
    const range=signal.range;
    sequence.push({px,py,range,now});sequence=sequence.filter(q=>now-q.now<=900);
    const observed=bodies.filter(b=>b.red&&hyp(b.x,b.y)<620);
    const candidates=[];
    for(let a=0;a<48;a++){
      const angle=a*Math.PI/24,x=Math.cos(angle)*range,y=Math.sin(angle)*range,wx=px+x,wy=py+y;
      let best=Infinity,vx=0,vy=0;
      for(const [ux,uy] of vels){
        let fit=0;
        for(const q of sequence){
          const dt=(now-q.now)/1000;
          const err=hyp(wx-ux*dt-q.px,wy-uy*dt-q.py)-q.range;
          fit+=Math.min(err*err,20000);
        }
        for(const q of clearHistory){
          const dt=(now-q.now)/1000;
          if(dt>1.1)continue;
          const short=Math.max(0,299-hyp(wx-ux*dt-q.px,wy-uy*dt-q.py));
          fit+=short*short*2;
        }
        fit=fit/sequence.length + (ux*ux+uy*uy)*.008;
        if(fit<best){best=fit;vx=ux;vy=uy;}
      }
      // The marker may have been partially hidden by the green player circle.
      let close=130,size=Math.max(120,r*1.14),local=false;
      for(const b of observed){
        const e=hyp(x-b.x,y-b.y);
        if(e<close){close=e;size=b.r;local=b.local;}
      }
      if(signal.nearest){const m=signal.nearest;close=Math.min(close,hyp(x-m.x,y-m.y));}
      // Retain a physically consistent bearing across adjacent decisions.
      const drift=lastSignal&&now-lastSignal.now<250?Math.min(180,hyp(wx-lastSignal.x,wy-lastSignal.y)):80;
      const weight=local?.20:.018;
      const score=best+weight*close*close+.012*drift*drift;
      candidates.push({x,y,vx,vy,score,r:Math.max(r*1.1,close>75?145:75,size),red:true,signal:true,angle});
    }
    candidates.sort((a,b)=>a.score-b.score);
    const best=candidates[0];lastSignal={x:px+best.x,y:py+best.y,now};out.push(best);
    for(const c of candidates){
      if(c.score>best.score+1450)break;
      if(hyp(c.x-best.x,c.y-best.y)>range*.9){out.push(c);break;}
    }
  };
}
// BEGIN V213 DECISION
function createOlderEditionController(edition){
  const mapRead=createSlimeMapReader(edition), route=makeRoute(true);
  const cv=document.createElement('canvas');cv.width=384;cv.height=467;
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  const pursuit=createUncertainPursuit();const infer=createRadiusBelief(edition);let last=null,history=[],nextId=1;const decorateSize=createSlimeSizeHistory(edition), mono=createMonotoneReader(); const finish=createImmuneFinish(); const warning=createWarningTrack();
  return (canvas,r,mix,bite,newBite,now)=>{
    ctx.drawImage(canvas,0,0,384,467);
    const image=ctx.getImageData(0,0,384,467), world=decorateSize(image,mapRead(image,r,now),r,now);
    if(edition==='v2.13'&&world.player)mono(world,r,now);
    if(!world.player)return {x:0,y:0,active:false,action:'wait'};
    const px=world.player.x,py=world.player.y,delta=last?Math.max(.02,(now-last.now)/1000):.1;
    const vx=last?.vx*.1+(px-(last?.px??px))/delta*.9||0,vy=last?.vy*.1+(py-(last?.py??py))/delta*.9||0;
    last={px,py,vx,vy,now};
    const picked=readLocalActors(image,r);
    const ambiguous=[];const bodies=world.actors.map(o=>{
      const ev=o.sizeEvidence;
      if(ev)o={...o,rMin:Math.max(o.rMin,ev.lower),rMax:Math.min(o.rMax,ev.upper),r:Math.max(ev.lower,Math.min(ev.upper,o.r))};
      const belief=infer(o,r,now);
      if(edition==='v2.13'&&o.persistedLower){
        belief.opportunity=Math.min(r/1.08,Math.max(o.persistedLower,belief.opportunity));
        if(o.persistedLower>r/1.08)belief.edible=0;
        if(Number.isFinite(o.softUpper)&&o.softUpper<belief.opportunity)
          belief.opportunity=Math.max(o.persistedLower,o.softUpper-2);
      }
      if(ev?.positivePrey){belief.edible=1;belief.danger=0;belief.opportunity=Math.max(ev.lower,Math.min(ev.upper,belief.opportunity||o.r));}
      else if(ev&&ev.lower>=(r+.5)*1.08){belief.edible=0;belief.danger=1;belief.hazard=ev.upper;}
      let er=o.r;
      if(o.red)er=Math.max(r*1.1,er);
      else if(o.rMin<6&&o.r<52)er=Math.min(r*.78,28);
      else if(o.rMin>=95 && !Number.isFinite(o.rMax-200))er=Math.min(r*.9,135);
      else if(o.r>99 && o.rMax>=r*.99)er=Math.min(r*.895,Math.max(o.r,138));
      const empty={observationKey:'map-'+o.id,unresolved:!Number.isFinite(o.rMax)||o.rMax*1.08>r-.5,x:o.dx,y:o.dy,red:o.red,vx:o.vx,vy:o.vy,dot:o.id};
      if(o.red)return {...empty,r:Math.max(r*1.12,belief.hazard),dangerChance:1};
      if(belief.danger>.10 || edition==='v2.13' && r>=90 && (o.r>=96||o.rMin>=92)&&o.rMax>=r*1.075&&Math.hypot(o.dx,o.dy)<440)ambiguous.push({...empty,r:Math.max(r*1.10,belief.hazard),dangerChance:Math.max(.18,belief.danger),uncertain:true});
      return {...empty,r:belief.edible>.12?Math.min(r*.925,belief.opportunity):r,preyChance:belief.edible};
    });
    const associations=[];
    for(const [i,o] of picked.bodies.entries()){
      for(const [k,b] of bodies.entries()){
        const dist=Math.hypot(b.x-o.x,b.y-o.y);
        if(b.red && o.rMax<r*1.08 || !b.red && o.rMin>r*1.16)continue;
        if(dist<140)associations.push({i,k,cost:dist+Math.min(45,Math.abs(b.r-o.r)*.35)+(o.red&&!b.red?75:0)});
      }
    }
    associations.sort((a,b)=>a.cost-b.cost);
    const done=new Set(),occupied=new Set(),matched={};
    for(const p of associations){if(done.has(p.i)||occupied.has(p.k))continue;done.add(p.i);occupied.add(p.k);matched[p.i]=p.k;}
    const current=[];
    for(const [i,o] of picked.bodies.entries()){
      const m=bodies[matched[i]],ax=o.x+px,ay=o.y+py;
      const h=history.filter(h=>!h.used).map(h=>({h,e:Math.hypot(h.x+h.vx*delta-ax,h.y+h.vy*delta-ay)+.4*Math.abs(h.r-o.r)})).sort((a,b)=>a.e-b.e)[0];
      const prior=h?.e<55?h.h:null,ovx=prior?.vx??m?.vx??0,ovy=prior?.vy??m?.vy??0;
      const ux=prior?.x!==undefined?.7*ovx+.3*Math.max(-230,Math.min(230,(ax-prior.x)/delta)):ovx;
      const uy=prior?.x!==undefined?.7*ovy+.3*Math.max(-230,Math.min(230,(ay-prior.y)/delta)):ovy;
      if(prior)prior.used=true;
      const measured=o.r;
      let er=measured;
      if(m?.red||o.red)er=Math.max(er,r*1.1);
      const localId=prior?.id??nextId++;
      const body={observationKey:m?.observationKey||'body-'+localId,unresolved:!!o.clipped&&!o.optical||o.rMax*1.08>r-.5,x:o.x,y:o.y,r:er,vx:ux,vy:uy,red:m?.red||o.red,local:true};
      if(m)bodies[matched[i]]=body;else bodies.push(body);
      const oldDanger=!!prior?.dangerous;
      const uncertainAfterGrowth=edition==='v2.22' && (oldDanger||r>=90) && er<r*1.08 &&
        o.rMax>=(r-.5)*1.08 && (o.optical||!o.clipped||o.r>=r*.97);
      if(uncertainAfterGrowth){
        ambiguous.push({...body,r:Math.max(r*1.09,Math.min(o.rMax,er*1.14+3)),dangerChance:oldDanger?.50:Math.max(.20,Math.min(.9,(o.rMax-(r-.5)*1.08)/Math.max(1,o.rMax-o.rMin))),uncertain:true});
      }
      current.push({dangerous:er>=r*1.08 || uncertainAfterGrowth,id:localId,x:ax,y:ay,vx:ux,vy:uy,r:er,used:false});
    }
    history=current;
    bodies.push(...ambiguous);
    warning(image,r,world,now,bodies,bodies);
    const allowed=pursuit.filter(bodies,px,py,r,now);
    if(edition==='v2.22'&&r>=186)return finish({px,py,r,foods:picked.meals,bodies:allowed.filter(o=>!o.unresolved)},now);
    const {chosenPursuits,...movement}=route({px,py,vx,vy,r,foods:picked.meals,bodies:allowed},mix);
    const expiresAt=pursuit.selected(chosenPursuits,px,py,now);
    return expiresAt===null?movement:{...movement,uncertainUntil:expiresAt};
  };
}
// BEGIN V222 DECISION
function createCurrentEditionController(edition){
  const mapRead=createSlimeMapReader(edition), route=makeRoute(true,.5);
  const cv=document.createElement('canvas');cv.width=384;cv.height=467;
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  const pursuit=createUncertainPursuit();const infer=createRadiusBelief(edition);let last=null,history=[],nextId=1; const finish=createImmuneFinish(); const warning=createWarningTrack();
  return (canvas,r,mix,bite,newBite,now)=>{
    ctx.drawImage(canvas,0,0,384,467);
    const image=ctx.getImageData(0,0,384,467), world=mapRead(image,r,now);
    if(!world.player)return {x:0,y:0,active:false,action:'wait'};
    const px=world.player.x,py=world.player.y,delta=last?Math.max(.02,(now-last.now)/1000):.1;
    const vx=last?.vx*.1+(px-(last?.px??px))/delta*.9||0,vy=last?.vy*.1+(py-(last?.py??py))/delta*.9||0;
    last={px,py,vx,vy,now};
    const picked=readLocalActors(image,r);
    const ambiguous=[];const bodies=world.actors.map(o=>{
      const belief=infer(o,r,now);
      let er=o.r;
      if(o.red)er=Math.max(r*1.1,er);
      else if(o.rMin<6&&o.r<52)er=Math.min(r*.78,28);
      else if(o.rMin>=95 && !Number.isFinite(o.rMax-200))er=Math.min(r*.9,135);
      else if(o.r>99 && o.rMax>=r*.99)er=Math.min(r*.895,Math.max(o.r,138));
      const empty={observationKey:'map-'+o.id,unresolved:!Number.isFinite(o.rMax)||o.rMax*1.08>r-.5,x:o.dx,y:o.dy,red:o.red,vx:o.vx,vy:o.vy,dot:o.id};
      if(o.red)return {...empty,r:Math.max(r*1.12,belief.hazard),dangerChance:1};
      if(belief.danger>.10 || edition==='v2.13' && r>=90 && (o.r>=96||o.rMin>=92)&&o.rMax>=r*1.075&&Math.hypot(o.dx,o.dy)<440)ambiguous.push({...empty,r:Math.max(r*1.10,belief.hazard),dangerChance:Math.max(.18,belief.danger),uncertain:true});
      return {...empty,r:belief.edible>.12?Math.min(r*.925,belief.opportunity):r,preyChance:belief.edible};
    });
    const associations=[];
    for(const [i,o] of picked.bodies.entries()){
      for(const [k,b] of bodies.entries()){
        const dist=Math.hypot(b.x-o.x,b.y-o.y);
        if(b.red && o.rMax<r*1.08 || !b.red && o.rMin>r*1.16)continue;
        if(dist<140)associations.push({i,k,cost:dist+Math.min(45,Math.abs(b.r-o.r)*.35)+(o.red&&!b.red?75:0)});
      }
    }
    associations.sort((a,b)=>a.cost-b.cost);
    const done=new Set(),occupied=new Set(),matched={};
    for(const p of associations){if(done.has(p.i)||occupied.has(p.k))continue;done.add(p.i);occupied.add(p.k);matched[p.i]=p.k;}
    const current=[];
    for(const [i,o] of picked.bodies.entries()){
      const m=bodies[matched[i]],ax=o.x+px,ay=o.y+py;
      const h=history.filter(h=>!h.used).map(h=>({h,e:Math.hypot(h.x+h.vx*delta-ax,h.y+h.vy*delta-ay)+.4*Math.abs(h.r-o.r)})).sort((a,b)=>a.e-b.e)[0];
      const prior=h?.e<55?h.h:null,ovx=prior?.vx??m?.vx??0,ovy=prior?.vy??m?.vy??0;
      const ux=prior?.x!==undefined?.7*ovx+.3*Math.max(-230,Math.min(230,(ax-prior.x)/delta)):ovx;
      const uy=prior?.x!==undefined?.7*ovy+.3*Math.max(-230,Math.min(230,(ay-prior.y)/delta)):ovy;
      if(prior)prior.used=true;
      const measured=o.r;
      let er=measured;
      if(m?.red||o.red)er=Math.max(er,r*1.1);
      const localId=prior?.id??nextId++;
      const body={observationKey:m?.observationKey||'body-'+localId,unresolved:!!o.clipped&&!o.optical||o.rMax*1.08>r-.5,x:o.x,y:o.y,r:er,vx:ux,vy:uy,red:m?.red||o.red,local:true};
      if(m)bodies[matched[i]]=body;else bodies.push(body);
      const oldDanger=!!prior?.dangerous;
      const uncertainAfterGrowth=edition==='v2.22' && (oldDanger||r>=90) && er<r*1.08 &&
        o.rMax>=(r-.5)*1.08 && (o.optical||!o.clipped||o.r>=r*.97);
      if(uncertainAfterGrowth){
        ambiguous.push({...body,r:Math.max(r*1.09,Math.min(o.rMax,er*1.14+3)),dangerChance:oldDanger?.50:Math.max(.20,Math.min(.9,(o.rMax-(r-.5)*1.08)/Math.max(1,o.rMax-o.rMin))),uncertain:true});
      }
      current.push({dangerous:er>=r*1.08 || uncertainAfterGrowth,id:localId,x:ax,y:ay,vx:ux,vy:uy,r:er,used:false});
    }
    history=current;
    bodies.push(...ambiguous);
    warning(image,r,world,now,bodies,bodies);
    const allowed=pursuit.filter(bodies,px,py,r,now);
    if(edition==='v2.22'&&r>=186)return finish({px,py,r,foods:picked.meals,bodies:allowed.filter(o=>!o.unresolved)},now);
    const {chosenPursuits,...movement}=route({px,py,vx,vy,r,foods:picked.meals,bodies:allowed},mix);
    const expiresAt=pursuit.selected(chosenPursuits,px,py,now);
    return expiresAt===null?movement:{...movement,uncertainUntil:expiresAt};
  };
}
// BEGIN EDITION SELECTOR
function createController(edition) {
  if (edition === 'v2.13') return createOlderEditionController(edition);
  if (edition === 'v2.22') return createCurrentEditionController(edition);
  throw new Error('Unsupported game edition: ' + edition);
}

  return createController;
})();

function createController(edition) {
  if (edition === 'v2.13') return v213Factory(edition);
  if (edition === 'v2.22') return v222Factory(edition);
  throw Error('Unsupported game edition: ' + edition);
}
