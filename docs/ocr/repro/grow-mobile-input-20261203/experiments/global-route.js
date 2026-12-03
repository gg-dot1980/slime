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
function makeRoute(){
 let oldGoal=null,oldAim=0,playerHeading=0;
 const hypot=Math.hypot, pi=Math.PI;
 return function route(me, actors, foods, t) {
  const {x:px,y:py,r,speed}=me;
  const nearby=actors.filter(s=>hypot(s.x-px,s.y-py)<1000),hazards=nearby.filter(s=>s.risk);
  const goals=[];
  for(const s of actors) {
   if(!s.edible)continue;
   const range=hypot(s.x-px,s.y-py),capture=.72*(r+s.r), eta=Math.max(0,range-capture)/speed;
   const x=s.x+s.vx*Math.min(eta,1.3),y=s.y+s.vy*Math.min(eta,1.3);
   const gain=.75*(Math.sqrt(r*r+.55*s.r*s.r)-r);
   const near=oldGoal&&hypot(s.x-oldGoal.x,s.y-oldGoal.y)<70;
   goals.push({x,y,gain,utility:gain/(.50+eta)*(near?1.15:1),range,key:s});
  }
  let best=null;
  for(const g of goals){
   let follow=0;
   if(g.range>300)for(const next of goals){
    if(next===g)continue;
    const d=hypot(g.x-next.x,g.y-next.y);follow=Math.max(follow,next.gain/(4+d/speed));
   }
   let score=g.utility + .24*follow/(1+g.range/2500);
   const dx=g.x-px,dy=g.y-py,dist=hypot(dx,dy)||1;
   for(const h of hazards){
    const hx=h.x-px,hy=h.y-py,along=(hx*dx+hy*dy)/dist;
    if(along < 0 || along>dist+120)continue;
    const clearance=hypot(hx-dx/dist*Math.min(dist,along),hy-dy/dist*Math.min(along,dist))-.72*(r+h.r);
    if(clearance<30)score*=.58;
   }
   if(!best||score>best.score)best={...g,score};
  }
  if(best)oldGoal=best.key; else oldGoal=null;
  const target=best?Math.atan2(best.y-py,best.x-px):oldAim;
  let ideal=target, hi=-Infinity,act='prey';
  const n=48,turn=[target,oldAim,...nearby.filter(s=>s.edible).map(s=>Math.atan2(s.y-py,s.x-px)),...foods.map(s=>Math.atan2(s.y-py,s.x-px))];
  for(let i=0;i<n;i++)turn.push(i*2*pi/n);
  for(const a of turn){
   const dx=Math.cos(a),dy=Math.sin(a);
   const vx=me.vx||0,vy=me.vy||0;
   let reward=(best?Math.max(.16,Math.min(2.5,best.utility)):.05)*Math.cos(a-target)+.045*Math.cos(a-oldAim);
   let foodReward=0, dangerCost=0, edgeCost=0;
   for(const horizon of [.25,.55,.95,1.40]){
    const residual=(1-Math.exp(-4.2*horizon))/4.2;
    const xx=px+dx*speed*(horizon-residual)+vx*residual,yy=py+dy*speed*(horizon-residual)+vy*residual;
    const clearance=Math.min(xx-r,10400-r-xx,yy-r,7200-r-yy);
    if(clearance<20)edgeCost=Math.max(edgeCost,Math.min(3,(20-clearance)/100)/(1+horizon));
    for(const h of hazards){
     const hx=h.x+(h.vx||0)*horizon,hy=h.y+(h.vy||0)*horizon, c=hypot(xx-hx,yy-hy)-.72*(r+h.r);
     if(c<55)dangerCost=Math.max(dangerCost,(c<0?10+Math.min(300,-c)/14:(55-c)/14)/(1+.5*horizon));
    }
   }
   for(const f of foods){
    const fx=f.x-px,fy=f.y-py,along=fx*dx+fy*dy,side=Math.abs(fx*dy-fy*dx);
    if(along<0||side>r+14)continue;
    const alignment=Math.min(1,Math.max(0,(r+14-side)/15));
    foodReward+=alignment*.38/(.40+Math.max(0,along-r)/speed);
   }
   reward+=foodReward*(r<75?1:.58)-dangerCost-edgeCost;
   if(reward>hi){hi=reward;ideal=a;act=dangerCost>0?'avoid':foodReward>1?'graze':'prey'}
  }
  oldAim=ideal;return {x:Math.cos(ideal),y:Math.sin(ideal),action:act};
 };
}
function createController(edition) {
  const mapReader=createSlimeMapReader(edition),route=makeRoute(),memory=new Map();
  const buffer=document.createElement('canvas'),context=buffer.getContext('2d',{willReadFrequently:true});
  let last=null,vx=0,vy=0,step=0;
  return function decide(source,r,color,toast,bite,now){
    if(buffer.width!==source.width||buffer.height!==source.height){buffer.width=source.width;buffer.height=source.height}
    context.drawImage(source,0,0);
    const image=context.getImageData(0,0,buffer.width,buffer.height);
    const result=mapReader(image,r,now), local=readLocalActors(image,r), pos=result.player||last||{x:5200,y:3600};
    const rgb=color.match(/\d+/g)?.slice(0,3).map(Number)||[110,190,160];
    const speed=Math.max(92,260-(r-25)*.65)*(.72+.58*(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2])/255)*1.38;
    if(last){
      const dt=Math.max(.05,Math.min(.3,(now-last.now)/1000));
      vx=.54*vx+.46*Math.max(-speed,Math.min(speed,(pos.x-last.x)/dt));
      vy=.54*vy+.46*Math.max(-speed,Math.min(speed,(pos.y-last.y)/dt));
    }
    last={x:pos.x,y:pos.y,now};
    const actors=result.actors.map(o=>{
      const prev=memory.get(o.id);
      let radius=o.r;
      if(prev&&o.confidence<.65)radius=prev.r;
      if(!o.red && radius<48 && r<55)radius=Math.min(r*.76,36);
      // A bright dot can remain above the swallowing threshold until locally identified.
      const eligible=!o.red&&(o.confidence>.65||Math.hypot(o.dx,o.dy)<800);
      const hw=Math.hypot(o.dx,o.dy), thin=hw<620;
      const estimated=o.red ? Math.max(o.r,Math.min(edition==='v2.13'?400:200,1.8*r)):radius;
      const a={id:o.id,x:o.x,y:o.y,r:estimated,vx:o.vx,vy:o.vy,risk:o.red,edible:eligible,thin,obs:o};
      if(o.red&&o.confidence>.8&&o.r>110)a.r=Math.max(a.r,Math.min(edition==='v2.13'?400:200,2.2*r));
      return a;
    });
    let matched=new Set();
    for(const b of local.bodies.sort((p,q)=>Number(!!q.optical)-Number(!!p.optical))){
      const x=pos.x+b.x,y=pos.y+b.y;
      let best=null,ds=Infinity;
      for(const a of actors){
        if(matched.has(a))continue;
        const d=Math.hypot(a.x-x,a.y-y);
        if(d<ds&&d<95+(a.obs?.confidence<.6?90:0)){ds=d;best=a}
      }
      if(!best){best={id:null,x,y,r:b.r,vx:0,vy:0};actors.push(best);}
      matched.add(best);
      if(!b.clipped||b.optical||Math.abs(best.r-b.r)<25){
        best.x=x;best.y=y;best.r=b.r;
        best.risk=b.red||b.r>r*1.045;
        best.edible=!b.red&&b.r<r*.948;
      }else if(b.red){
        best.risk=true;best.edible=false;best.r=Math.max(best.r,b.r);
      }
    }
    for(const a of actors){
      if(!a.id)continue;
      const prev=memory.get(a.id);
      if(matched.has(a)){
        if(!prev||!prev.local||now-prev.local>400 || (prev.risk===a.risk))memory.set(a.id,{r:a.r,risk:a.risk,edible:a.edible,local:now,seen:now});
      }else if(prev&&prev.local&&now-prev.local<1600){
        a.r=prev.r;a.risk=prev.risk||a.obs.red;a.edible=prev.edible&&!a.risk;
      }else if(!prev||!prev.local){memory.set(a.id,{r:a.r,risk:a.risk,edible:a.edible,local:null,seen:now});}
    }
    if(++step%100===0){for(const [id,val] of memory){if(now-val.seen>7000)memory.delete(id)}}
    const foods=local.meals.map(f=>({x:pos.x+f.x,y:pos.y+f.y}));
    return {...route({...pos,r,speed,vx,vy},actors,foods,now/1000),active:true,boost:true};
  };
}
