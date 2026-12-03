// Inward-facing floor can disappear before collision as the two slimes overlap.
// Retain only a repeated, closing corner fit in world coordinates for 0.65 s.
function makeCornerMemory(){
  let tracks=[];
  return (samples,px,py,now)=>{
    tracks=tracks.filter(t=>now-t.seen<=650);
    for(const item of samples){
      const {threat,oColor}=item,wx=threat.x+px,wy=threat.y+py,range=Math.hypot(threat.x,threat.y);
      const match=tracks.filter(t=>!t.updated&&now>t.seen&&now-t.seen<=220&&
        t.color.every((p,i)=>Math.abs(p-oColor[i])<=4)&&Math.hypot(t.x-wx,t.y-wy)<72)
        .sort((a,b)=>Math.hypot(a.x-wx,a.y-wy)-Math.hypot(b.x-wx,b.y-wy))[0];
      if(match){
        const dt=(now-match.seen)/1000;
        const vx=Math.max(-155,Math.min(155,(wx-match.x)/dt)),vy=Math.max(-155,Math.min(155,(wy-match.y)/dt));
        Object.assign(match,{x:wx,y:wy,vx,vy,r:threat.r,keep:range<match.range-3,range,seen:now,updated:true});
      }else tracks.push({x:wx,y:wy,vx:threat.vx,vy:threat.vy,r:threat.r,keep:false,range,seen:now,color:oColor,updated:true});
    }
    const retained=[];
    for(const t of tracks){
      if(t.keep&&!t.updated){
        const dt=(now-t.seen)/1000;
        retained.push({x:t.x+t.vx*dt-px,y:t.y+t.vy*dt-py,r:t.r,vx:t.vx,vy:t.vy,red:true,corner:true,color:t.color,dangerChance:.78*(1-dt*.6)});
      }
      t.updated=false;
    }
    return retained;
  };
}
