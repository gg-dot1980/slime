// Estimate one corner silhouette from connected fill points facing visible floor.
// Dimensions are in game canvas pixels, relative to the player's visible centre.
function readCornerArc(image, components, count, columns, stride, edges, size, pigmentIndex) {
  if (size < 80 || size >= 186 || count < 22) return null;
  const {width, height, data} = image;
  const {loX, hiX, loY, hiY} = edges;
  const left = loX < stride, right = hiX >= width - stride;
  const top = loY < stride, bottom = hiY >= height - stride;
  if (left === right || top === bottom) return null;
  if (Math.max(hiX-loX,hiY-loY) < size*.35) return null;
  const signX = left ? 1 : -1, signY = top ? 1 : -1;
  const farX = left ? hiX : loX, farY = top ? hiY : loY;
  const rows = [];
  const cols = [];
  // Take the inward extreme of each row / column. Other actors, names,
  // highlights and the player can hide some of the leading boundary.
  for(let n=0;n<count;n++){
    const index=components[n], iy=Math.floor(index/columns), ix=index%columns;
    const x=ix*stride, y=iy*stride;
    if (rows[iy] === undefined || signX*(x-rows[iy]) > 0) rows[iy]=x;
    if (cols[ix] === undefined || signY*(y-cols[ix]) > 0) cols[ix]=y;
  }
  const surface=[];
  function sample(x,y,dx,dy) {
    if(x<stride || x>=width-stride || y<stride || y>=height-stride) return;
    for(const step of [5,9,13]) {
      const xx=x+step*dx, yy=y+step*dy;
      if(xx<0 || xx>=width || yy<0 || yy>=height) return;
      const k=(yy*width+xx)*4;
      const a=data[k]-25,b=data[k+1]-42,c=data[k+2]-48;
      if(a>=-1 && a<=15 && Math.abs(a-b)<=3 && Math.abs(a-c)<=3){
        surface.push({x:x+.5-width/2,y:y+.5-height/2});break;
      }
    }
  }
  for(let iy=0;iy<rows.length;iy+=2) if(rows[iy]!==undefined)sample(rows[iy],iy*stride,signX,0);
  for(let ix=0;ix<cols.length;ix+=2) if(cols[ix]!==undefined)sample(ix*stride,cols[ix],0,signY);
  if(surface.length<5)return null;
  return {surface,signX,signY,farX:farX+.5-width/2,farY:farY+.5-height/2,
          pigment:[data[pigmentIndex],data[pigmentIndex+1],data[pigmentIndex+2]]};
}

function matchCornerArc(edge, actors, hud) {
  const {surface,signX,signY,farX,farY} = edge;
  const seenReds=actors.filter(a=>a.red && a.age<=.65 && signX*a.dx<0 && signY*a.dy<0 && Math.hypot(a.dx,a.dy)<660);
  if(!seenReds.length)return null;
  const hypotheses=[];
  for(let radius=Math.max(22,hud*.45);radius<=235;radius+=6){
    const nominalX=farX-signX*radius, nominalY=farY-signY*radius;
    let best=null;
    for(const adjustX of [-.18,-.06,.06,.18])for(const adjustY of [-.18,-.06,.06,.18]){
      const x=nominalX+signX*radius*adjustX,y=nominalY+signY*radius*adjustY;
      let sum=0,xx=0,yy=0;
      for(const p of surface){
        const d=Math.hypot(p.x-x,p.y-y)||1,e=d-radius;
        sum+=Math.min(e*e,900);xx+=(p.x-x)/d;yy+=(p.y-y)/d;
      }
      const spread=1-Math.hypot(xx,yy)/surface.length;
      if(spread<.026)continue;
      const loss=Math.sqrt(sum/surface.length);
      if(!best||loss<best.loss)best={x,y,loss,radius};
    }
    if(best)hypotheses.push(best);
  }
  if(!hypotheses.length)return null;
  const best=hypotheses.reduce((a,b)=>a.loss<b.loss?a:b);
  if(best.loss>Math.max(8,best.radius*.075))return null;
  const admissible=hypotheses.filter(h=>h.loss<=best.loss+Math.max(2.8,best.radius*.022));
  const minimum=Math.min(...admissible.map(h=>h.radius));
  const dRed=o=>Math.hypot(o.dx-best.x,o.dy-best.y);
  const red=seenReds.sort((a,b)=>dRed(a)-dRed(b))[0],dist=dRed(red);
  if(dist>Math.min(205,75+.66*best.radius))return null;
  const dir=(red.dx*best.x+red.dy*best.y)/(Math.hypot(red.dx,red.dy)*Math.hypot(best.x,best.y));
  if(dir<.78||minimum<hud*.70||best.radius<hud*.94)return null;
  const whiteCloser=actors.some(o=>!o.red&&o.age<.35&&Math.hypot(o.dx-best.x,o.dy-best.y)<Math.min(100,dist*.62));
  if(whiteCloser)return null;
  return {x:best.x,y:best.y,r:Math.min(200,Math.max(hud*1.12,best.radius)),vx:red.vx||0,vy:red.vy||0,
          red:true,corner:true,dangerChance:.78};
}
