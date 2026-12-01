// Food interiors use the five game colors at 88% opacity over the arena.
// Their narrow borders can touch while the two flat interiors stay separate.
function foodPair67(image, part) {
  if (part.r <= 20 || part.r > 35 || part.clipped) return null;
  const {width, height, data} = image;
  const reach = Math.ceil(2 * part.r + 3);
  const left = Math.max(0, Math.floor(part.x) - reach);
  const top = Math.max(0, Math.floor(part.y) - reach);
  const w = Math.min(width - left, 2 * reach + 1);
  const h = Math.min(height - top, 2 * reach + 1);
  const colors = [[242,84,91],[255,209,102],[69,184,172],[82,135,232],[177,110,232]];
  const bg = [25,42,48];
  const fills=colors.map(c=>c.map((v,i)=>Math.round(.88*v+.12*bg[i])));
  const matches=(p,c)=>Math.abs(data[p]-c[0])<=3 && Math.abs(data[p+1]-c[1])<=3 &&
    Math.abs(data[p+2]-c[2])<=3;
  const votes=fills.map(()=>0);
  for (let dy=-12; dy<=12; dy+=4) for (let dx=-12; dx<=12; dx+=4) {
    const x=Math.round(part.x)+dx,y=Math.round(part.y)+dy;
    if (x<0 || y<0 || x>=width || y>=height) continue;
    const i=fills.findIndex(c=>matches(4*(y*width+x),c));
    if (i>=0) votes[i]++;
  }
  const most=Math.max(...votes);
  if (most<6) return null;
  const fill=fills[votes.indexOf(most)];
  const mask = new Uint8Array(w*h);
  for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
    const p=4*((top+y)*width+left+x);
    if (matches(p,fill)) mask[y*w+x]=1;
  }
  const disks=[], queue=new Int32Array(w*h);
  for (let i=0; i<mask.length; i++) {
    if (!mask[i]) continue;
    let head=0,tail=1,sx=0,sy=0,x0=w,x1=0,y0=h,y1=0;
    queue[0]=i; mask[i]=0;
    while (head<tail) {
      const j=queue[head++], x=j%w, y=Math.floor(j/w);
      sx+=x+.5; sy+=y+.5;
      x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y);
      for (const k of [x>0?j-1:-1,x+1<w?j+1:-1,j-w,j+w]) {
        if (mask[k]) {mask[k]=0;queue[tail++]=k;}
      }
    }
    const bw=x1-x0+1,bh=y1-y0+1,r=Math.sqrt(tail/Math.PI);
    if (r<4 || r>17 || Math.max(bw,bh)>1.16*Math.min(bw,bh) ||
        tail/(bw*bh)<.68 || tail/(bw*bh)>.88) continue;
    const x=left+sx/tail,y=top+sy/tail;
    if (Math.hypot(x-part.x,y-part.y)>part.r) continue;
    disks.push({x,y,r:r+1,area:tail});
  }
  if (disks.length!==2) return null;
  const [a,b]=disks, distance=Math.hypot(a.x-b.x,a.y-b.y);
  const span=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))+a.r+b.r;
  const area=a.area+b.area;
  if (Math.abs(distance-a.r-b.r)>3 || Math.abs(span-2*part.r)>3 ||
      area<.68*part.area || area>part.area ||
      Math.hypot((a.x*a.area+b.x*b.area)/area-part.x,
                 (a.y*a.area+b.y*b.area)/area-part.y)>2) return null;
  return disks.map(p=>({x:p.x-width/2,y:p.y-height/2,r:p.r,npc:false}));
}
