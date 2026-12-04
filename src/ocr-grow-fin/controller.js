// Capture visible pixels and evaluate the same movement routes for every game edition.
// Grow75 perception and hunting planner, adapted to a single decision path.
const GrowFin = (() => {
const out=document.createElement('canvas'),ctx=out.getContext('2d',{willReadFrequently:true});
function isPlayerComponent(p,radius,cx,cy){if(!radius)return false;const offset=Math.hypot(p.x-cx,p.y-cy);return offset<=radius*.65&&p.r>=radius*.45&&p.r<=radius*1.55}
// Estimate only the coordinate normal to one cropped edge. The original
// radius, tangential coordinate and clipped hazard classification remain in use.
function clippedCenter49(rgb, w, h, step, queue, count, cols, bounds, masks, part, playerRadius) {
  const {left, right, top, bottom} = bounds;
  const touches = [left === 0, right === cols - 1, top === 0, bottom === Math.ceil(h / step) - 1];
  if (touches.filter(Boolean).length !== 1 || part.r < 16 * step) return null;
  const x0 = left * step, x1 = (right + 1) * step, y0 = top * step, y1 = (bottom + 1) * step;
  if (masks.some(m => x1 >= m.x - step && x0 <= m.x + m.w + step &&
                      y1 >= m.y - step && y0 <= m.y + m.h + step)) return null;
  const playerDx = Math.max(x0 - w / 2, w / 2 - x1, 0);
  const playerDy = Math.max(y0 - h / 2, h / 2 - y1, 0);
  if (Math.hypot(playerDx, playerDy) <= playerRadius + 2 * step) return null;

  const vertical = touches[2] || touches[3];
  const low = touches[0] || touches[2];
  const tangentSpan = vertical ? part.bw : part.bh;
  const normalSpan = vertical ? part.bh : part.bw;
  if (normalSpan < tangentSpan * .48 || normalSpan > tangentSpan * 1.05) return null;

  // Take the bounding silhouette of the actual connected component. Interior
  // names, highlights and small holes cannot contribute false rim points.
  const rowCount = bottom - top + 1, colCount = right - left + 1;
  const rowLeft = new Int32Array(rowCount).fill(cols), rowRight = new Int32Array(rowCount).fill(-1);
  const colTop = new Int32Array(colCount).fill(Math.ceil(h / step)), colBottom = new Int32Array(colCount).fill(-1);
  const colors = new Map();
  let dominant = 0, sampled = 0;
  const stride = Math.max(1, Math.floor(count / 256));
  for (let i = 0; i < count; i++) {
    const cell = queue[i], x = cell % cols, y = Math.floor(cell / cols);
    rowLeft[y - top] = Math.min(rowLeft[y - top], x);
    rowRight[y - top] = Math.max(rowRight[y - top], x);
    colTop[x - left] = Math.min(colTop[x - left], y);
    colBottom[x - left] = Math.max(colBottom[x - left], y);
    if (i % stride === 0) {
      const index = (y * step * w + x * step) * 4;
      const color = (rgb[index] << 16) | (rgb[index + 1] << 8) | rgb[index + 2];
      const hits = (colors.get(color) || 0) + 1;
      colors.set(color, hits);
      dominant = Math.max(dominant, hits);
      sampled++;
    }
  }
  if (dominant < sampled * .85) return null;

  const rim = [];
  function addCell(x, y) {
    if (x < left || x > right || y < top || y > bottom) return;
    const normalCell = vertical ? y : x;
    const last = vertical ? Math.ceil(h / step) - 1 : cols - 1;
    if ((low ? normalCell : last - normalCell) <= 1) return;
    rim.push([x * step, y * step]);
  }
  const rowStride = Math.max(1, Math.ceil(rowCount / 32));
  const colStride = Math.max(1, Math.ceil(colCount / 32));
  for (let i = 0; i < rowCount; i += rowStride) {
    addCell(rowLeft[i], top + i);
    addCell(rowRight[i], top + i);
  }
  for (let i = 0; i < colCount; i += colStride) {
    addCell(left + i, colTop[i]);
    addCell(left + i, colBottom[i]);
  }
  if (rim.length < 24) return null;
  // Least-squares circle fit, centred on the sample mean for conditioning.
  let mx = 0, my = 0;
  for (const [x, y] of rim) { mx += x; my += y; }
  mx /= rim.length; my /= rim.length;
  let xx = 0, yy = 0, xy = 0, xz = 0, yz = 0;
  for (const [x, y] of rim) {
    const dx = x - mx, dy = y - my, z = dx * dx + dy * dy;
    xx += dx * dx; yy += dy * dy; xy += dx * dy; xz += dx * z; yz += dy * z;
  }
  const det = xx * yy - xy * xy;
  if (det <= .05 * xx * yy || det <= 0) return null;
  const cx = mx + (xz * yy - yz * xy) / (2 * det);
  const cy = my + (yz * xx - xz * xy) / (2 * det);
  const distances = rim.map(([x, y]) => Math.hypot(x - cx, y - cy));
  const radius = distances.reduce((sum, d) => sum + d, 0) / distances.length;
  if (Math.abs(radius - tangentSpan / 2) > .08 * radius) return null;
  const errors = distances.map(d => Math.abs(d - radius)).sort((a, b) => a - b);
  if (errors[Math.floor(errors.length * .95)] > .055 * radius + step / 2 ||
      errors.at(-1) > .1 * radius + step) return null;
  const delta = vertical ? cy - part.y : cx - part.x;
  const tangentShift = vertical ? cx - part.x : cy - part.y;
  if ((low ? -delta : delta) < Math.max(2 * step, .06 * radius) ||
      Math.abs(delta) > .55 * radius || Math.abs(tangentShift) > .1 * radius) return null;
  return {x: vertical ? part.x : cx, y: vertical ? cy : part.y};
}

function components(data,w,h,scale,uiMasks=[],edgePlayerRadius=0){
 const W=Math.ceil(w/scale),H=Math.ceil(h/scale),n=W*H,mask=new Uint8Array(n),seen=new Uint8Array(n),hues=new Uint16Array(n),rgb=data.data,sqrt3=Math.sqrt(3);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  if(uiMasks.some(rect=>x*scale>=rect.x&&x*scale<=rect.x+rect.w&&y*scale>=rect.y&&y*scale<=rect.y+rect.h))continue;
  const p=((y*scale)*w+x*scale)*4,r=rgb[p],g=rgb[p+1],b=rgb[p+2],max=Math.max(r,g,b),min=Math.min(r,g,b),i=y*W+x;
  if(max>64){mask[i]=1;hues[i]=max-min<8?65535:Math.round((Math.atan2(sqrt3*(g-b),2*r-g-b)*180/Math.PI+360)%360)%360}
 }
 const found=[],queue=new Int32Array(n);
 for(let i=0;i<n;i++){
  if(!mask[i]||seen[i])continue;
  const seedHue=hues[i],sameColor=j=>{if(seedHue===65535||hues[j]===65535)return seedHue===hues[j];const delta=Math.abs(hues[j]-seedHue);return delta<=22||delta>=338};
  let head=0,tail=0;queue[tail++]=i;seen[i]=1;let area=0,minX=W,minY=H,maxX=0,maxY=0,sx=0,sy=0;
  while(head<tail){
   const q=queue[head++],x=q%W,y=(q/W)|0;area++;sx+=x;sy+=y;if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
   let j;if(x>0){j=q-1;if(mask[j]&&!seen[j]&&sameColor(j)){seen[j]=1;queue[tail++]=j}}if(x+1<W){j=q+1;if(mask[j]&&!seen[j]&&sameColor(j)){seen[j]=1;queue[tail++]=j}}if(y>0){j=q-W;if(mask[j]&&!seen[j]&&sameColor(j)){seen[j]=1;queue[tail++]=j}}if(y+1<H){j=q+W;if(mask[j]&&!seen[j]&&sameColor(j)){seen[j]=1;queue[tail++]=j}}
  }
  const bw=maxX-minX+1,bh=maxY-minY+1,diam=Math.max(bw,bh)*scale,cx=(sx/area+.5)*scale,cy=(sy/area+.5)*scale;
  const aspect=Math.max(bw,bh)/Math.min(bw,bh),density=area/(bw*bh),textLike=aspect>2.4&&density<.55;
  if(area>=7&&diam>=9&&density>=.28&&aspect<=12&&!textLike){found.push({hue:seedHue,x:cx,y:cy,r:diam/2,area,bw:bw*scale,bh:bh*scale,clipped:minX<=1||minY<=1||maxX>=W-2||maxY>=H-2||uiMasks.some(rect=>(maxX+1)*scale>=rect.x-scale&&minX*scale<=rect.x+rect.w+scale&&(maxY+1)*scale>=rect.y-scale&&minY*scale<=rect.y+rect.h+scale)});
   const part = found.at(-1);
   if (edgePlayerRadius > 0 && part.clipped && part.r >= 16 * scale) {
     const center = clippedCenter49(rgb, w, h, scale, queue, tail, W,
       {left:minX,right:maxX,top:minY,bottom:maxY}, uiMasks, part, edgePlayerRadius);
     if (center) part.center49 = center;
   }
  }
 }
 return found
}
function canvasUiMasks(w,h,pixelRatio=1){
 // The supported game versions paint only the minimap into this canvas. Other HUD panels are DOM overlays and must not hide arena pixels.
 const miniWidth=Math.min(144*pixelRatio,w*.26),miniHeight=miniWidth*9/13;
 return [{x:w-miniWidth-27*pixelRatio,y:58*pixelRatio,w:miniWidth+27*pixelRatio,h:miniHeight+42*pixelRatio}]
}
function detectMinimap(image,w,h,pixelRatio=1){
 const width=Math.min(144*pixelRatio,w*.26),height=width*9/13,x=w-width-15*pixelRatio,y=70*pixelRatio;
 if(width<40||x<0||y+height>h)return null;
 const data=image.data,W=Math.ceil(width),H=Math.ceil(height),red=new Uint8Array(W*H),green=new Uint8Array(W*H),seen=new Uint8Array(W*H),queue=new Int32Array(W*H),threats=[];
 let mapBackground=0;
 for(let yy=0;yy<H;yy++)for(let xx=0;xx<W;xx++){
  const px=Math.floor(x+xx),py=Math.floor(y+yy);if(px>=w||py>=h)continue;
  const i=(py*w+px)*4,r=data[i],g=data[i+1],b=data[i+2],j=yy*W+xx;
  if(Math.abs(r-32)<=2&&Math.abs(g-50)<=2&&Math.abs(b-56)<=2)mapBackground++;
  red[j]=r>205&&r-g>55&&r-b>65&&g<185?1:0;
  green[j]=r>110&&r<200&&g>190&&g-r>35&&g-b>15?1:0;
 }
 if(mapBackground<W*H*.25)return null;
 // Separate red islands; overlapping dots remain one group with greater area/weight.
 for(let i=0;i<red.length;i++)if(red[i]&&!seen[i]){
  let head=0,tail=0,area=0,sx=0,sy=0;queue[tail++]=i;seen[i]=1;
  while(head<tail){const j=queue[head++],xx=j%W,yy=(j/W)|0;area++;sx+=xx;sy+=yy;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=xx+dx,ny=yy+dy;if(nx<0||nx>=W||ny<0||ny>=H)continue;const k=ny*W+nx;if(red[k]&&!seen[k]){seen[k]=1;queue[tail++]=k}}
  }
  if(area>=Math.max(2,pixelRatio*pixelRatio*1.5))threats.push({x:sx/area+.5,y:sy/area+.5,area,weight:1+Math.min(2,Math.max(0,Math.sqrt(area/Math.PI)/pixelRatio-1.2))*.4})
 }
 // A filled green disk identifies the player; the thin camera rectangle must not qualify.
 const disk=[],ring=[],coreRadius=2.2*pixelRatio,outerRadius=4.4*pixelRatio;
 for(let dy=-Math.ceil(outerRadius);dy<=Math.ceil(outerRadius);dy++)for(let dx=-Math.ceil(outerRadius);dx<=Math.ceil(outerRadius);dx++){const d=Math.hypot(dx,dy);if(d<=coreRadius)disk.push([dx,dy]);else if(d>=3.7*pixelRatio&&d<=outerRadius)ring.push([dx,dy])}
 let player=null,best=-Infinity;
 for(let yy=Math.ceil(coreRadius);yy<H-Math.ceil(coreRadius);yy++)for(let xx=Math.ceil(coreRadius);xx<W-Math.ceil(coreRadius);xx++)if(green[yy*W+xx]){
  const coverage=offsets=>{let hits=0,total=0;for(const [dx,dy] of offsets){const nx=xx+dx,ny=yy+dy;if(nx<0||nx>=W||ny<0||ny>=H)continue;total++;hits+=green[ny*W+nx]}return total?hits/total:0},filled=coverage(disk),score=filled-coverage(ring)*.25;
  if(filled>=.82&&score>best){best=score;player={x:xx+.5,y:yy+.5}}
 }
 const opportunities=[];const visited=new Set();for(let yy=0;yy<H;yy++)for(let xx=0;xx<W;xx++){const i=(Math.floor(y+yy)*w+Math.floor(x+xx))*4;if(data[i]>115&&data[i+1]>140&&data[i+2]>130&&data[i+1]-data[i]<55&&Math.abs(data[i]-data[i+2])<40&&!visited.has(yy*W+xx)){let area=0,sx=0,sy=0;const todo=[[xx,yy]];while(todo.length){const [a,b]=todo.pop(),k=b*W+a;if(a<0||a>=W||b<0||b>=H||visited.has(k))continue;visited.add(k);const q=(Math.floor(y+b)*w+Math.floor(x+a))*4;if(!(data[q]>115&&data[q+1]>140&&data[q+2]>130&&data[q+1]-data[q]<55&&Math.abs(data[q]-data[q+2])<40))continue;area++;sx+=a;sy+=b;todo.push([a-1,b],[a+1,b],[a,b-1],[a,b+1]);}if(area>=Math.max(1,2*pixelRatio*pixelRatio)&&area<100*pixelRatio*pixelRatio)opportunities.push({x:sx/area,y:sy/area,area});}}return player?{x,y,width,height,pixelRatio,player,threats,opportunities}:null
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
function highlightRadius(image,w,h,p){
 if(p.clipped||p.r<18)return p.r;const data=image.data,colors=[];
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const x=Math.round(p.x+p.r*.32)+dx,y=Math.round(p.y-p.r*.28)+dy;if(x<0||x>=w||y<0||y>=h)continue;const i=(y*w+x)*4;colors.push([data[i],data[i+1],data[i+2]]);}
 if(!colors.length)return p.r;const base=[0,1,2].map(k=>colors.map(c=>c[k]).sort((a,b)=>a-b)[colors.length>>1]);let area=0,sx=0,sy=0;
 for(let y=Math.max(0,Math.floor(p.y-p.r*.7));y<p.y-p.r*.12;y++)for(let x=Math.max(0,Math.floor(p.x-p.r*.65));x<p.x+p.r*.02;x++){if(x>=w||y>=h)continue;const i=(y*w+x)*4;if([0,1,2].every(k=>data[i+k]>base[k]+9)&&[0,1,2].reduce((n,k)=>n+data[i+k]-base[k],0)>40){area++;sx+=x+.5;sy+=y+.5;}}
 if(area<4)return p.r;const dx=p.x-sx/area,dy=p.y-sy/area,estimate=(dx*.25+dy*.33)/(.25*.25+.33*.33),expected=Math.PI*.18*.09*estimate*estimate;
 return estimate>p.r*.7&&estimate<p.r*1.4&&area>expected*.45&&area<expected*1.6?estimate:p.r;
}
let imageState=null;
function detectVisibleWalls(image,w,h,ratio){
 const s=4,nx=Math.ceil(w/s),ny=Math.ceil(h/s),rows=new Uint16Array(ny),cols=new Uint16Array(nx),px=image.data;
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=((j*s)*w+i*s)*4,a=px[k],b=px[k+1],c=px[k+2];if(a>=40&&a<=95&&b>=85&&b<=150&&c>=75&&c<=140&&b-a>=30&&b-a<=60&&b-c>=5&&b-c<=20){rows[j]++;cols[i]++;}}
 function lines(counts,opposite){const groups=[];for(let i=0;i<counts.length;i++)if(counts[i]/opposite>=.55){const x=i*s,g=groups.at(-1);if(g&&x-g.at(-1)<=s)g.push(x);else groups.push([x]);}return groups.filter(g=>g.at(-1)-g[0]<=20).map(g=>g.reduce((a,b)=>a+b,0)/g.length);}
 const result=[null,null,null,null];for(const x of lines(cols,ny)){const k=x<w/2?0:1,v=Math.abs(x-w/2)/ratio;result[k]=result[k]===null?v:Math.min(result[k],v);}for(const y of lines(rows,nx)){const k=y<h/2?2:3,v=Math.abs(y-h/2)/ratio;result[k]=result[k]===null?v:Math.min(result[k],v);}return result.some(v=>v!==null)?result:null;
}
// Recover one visible predator only when its body has merged into the player
// component.  This reads rendered name/warning pixels; it does not inspect game
// objects.  The v2.22 renderer places the name at the NPC centre and the
// warning one radius plus 12 pixels above it (glyph-centre to glyph-centre).
function mergedWarningActors50(image, w, h, ratio, playerRadius, rawParts, retainedParts) {
  if (!image?.data || !Number.isFinite(playerRadius) || playerRadius <= 0 ||
      !Array.isArray(rawParts) || !Array.isArray(retainedParts)) return [];
  const data = image.data, scale = Math.max(.5, Number.isFinite(ratio) ? ratio : 1);
  // The translucent warning is composited over the NPC body before the
  // controller's QHD readback is downscaled.  Use its channel deltas so the
  // glyph remains visible on tan/grey bodies, then require the name pairing.
  const dangerPixel = i => data[i] > 150 && data[i + 1] > 105 && data[i + 2] > 95 &&
    data[i] - data[i + 1] > 25 && data[i + 1] - data[i + 2] >= 0 &&
    data[i + 1] - data[i + 2] < 30;
  const namePixel = i => Math.min(data[i], data[i + 1], data[i + 2]) > 200 &&
    Math.max(data[i], data[i + 1], data[i + 2]) -
      Math.min(data[i], data[i + 1], data[i + 2]) < 40;
  const playerParts = rawParts.filter(p => isPlayerComponent(p, playerRadius, w / 2, h / 2));
  if (!playerParts.length) return [];
  const pad = 18 * scale;
  const left = Math.max(0, Math.floor(Math.min(...playerParts.map(p => p.x - p.r * 1.08)) - pad));
  const right = Math.min(w, Math.ceil(Math.max(...playerParts.map(p => p.x + p.r * 1.08)) + pad));
  const top = Math.max(0, Math.floor(Math.min(...playerParts.map(p => p.y - p.r * 1.18)) - pad));
  const bottom = Math.min(h, Math.ceil(Math.max(...playerParts.map(p => p.y + p.r * 1.08)) + pad));
  const roiWidth = right - left, roiHeight = bottom - top;
  if (roiWidth < 1 || roiHeight < 1 || roiWidth * roiHeight > 1200000) return [];

  function glyphs(predicate) {
    const n = roiWidth * roiHeight, mask = new Uint8Array(n), seen = new Uint8Array(n), queue = new Int32Array(n);
    for (let y = 0; y < roiHeight; y++) for (let x = 0; x < roiWidth; x++) {
      const p = y * roiWidth + x, i = ((top + y) * w + left + x) * 4;
      if (predicate(i)) mask[p] = 1;
    }
    const out = [];
    for (let seed = 0; seed < n; seed++) {
      if (!mask[seed] || seen[seed]) continue;
      let head = 0, tail = 0, area = 0, sx = 0, sy = 0;
      let minX = w, minY = h, maxX = 0, maxY = 0;
      queue[tail++] = seed; seen[seed] = 1;
      while (head < tail) {
        const q = queue[head++], rx = q % roiWidth, ry = (q / roiWidth) | 0;
        const x = left + rx, y = top + ry;
        area++; sx += x + .5; sy += y + .5;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = rx + dx, ny = ry + dy;
          if (nx < 0 || nx >= roiWidth || ny < 0 || ny >= roiHeight) continue;
          const k = ny * roiWidth + nx;
          if (mask[k] && !seen[k]) { seen[k] = 1; queue[tail++] = k; }
        }
      }
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      if (area <= 120 * scale * scale && bw <= 18 * scale && bh <= 18 * scale)
        out.push({x: sx / area, y: sy / area, area, minX, maxX, minY, maxY});
    }
    return out;
  }

  function runs(predicate, minArea) {
    const pieces = glyphs(predicate).sort((a, b) => a.minX - b.minX || a.minY - b.minY);
    const runs = [];
    for (const piece of pieces) {
      let best = null, bestGap = Infinity;
      for (const run of runs) {
        const overlap = Math.min(run.maxY, piece.maxY) - Math.max(run.minY, piece.minY) + 1;
        const gap = piece.minX > run.maxX ? piece.minX - run.maxX - 1 :
          run.minX > piece.maxX ? run.minX - piece.maxX - 1 : 0;
        if (overlap >= -2 * scale && gap <= 5 * scale && gap < bestGap) { best = run; bestGap = gap; }
      }
      if (!best) {
        runs.push({...piece, pieces: 1, sx: piece.x * piece.area, sy: piece.y * piece.area});
      } else {
        best.area += piece.area; best.sx += piece.x * piece.area; best.sy += piece.y * piece.area;
        best.minX = Math.min(best.minX, piece.minX); best.maxX = Math.max(best.maxX, piece.maxX);
        best.minY = Math.min(best.minY, piece.minY); best.maxY = Math.max(best.maxY, piece.maxY);
        best.pieces++;
      }
    }
    return runs.map(r => ({...r, x: r.sx / r.area, y: r.sy / r.area,
      width: r.maxX - r.minX + 1, height: r.maxY - r.minY + 1}))
      .filter(r => r.area >= minArea * scale * scale && r.width >= 5 * scale &&
        r.width <= 42 * scale && r.height >= 3 * scale && r.height <= 16 * scale);
  }

  const warnings = runs(dangerPixel, 3), names = runs(namePixel, 5);
  const recovered = [];
  for (const warning of warnings) {
    let match = null, score = Infinity;
    for (const name of names) {
      const dy = name.y - warning.y, radius = dy - 12 * scale;
      if (Math.abs(name.x - warning.x) > 18 * scale || radius < playerRadius * 1.075 ||
          radius > 205 * scale) continue;
      const value = Math.abs(name.x - warning.x) + Math.abs(radius - Math.min(200 * scale, radius)) * .02;
      if (value < score) { score = value; match = {name, radius}; }
    }
    if (!match) continue;
    const x = match.name.x, y = match.name.y, radius = match.radius;
    const merged = playerParts.some(p => Math.hypot(x - p.x, y - p.y) <= p.r * 1.04);
    if (!merged) continue;
    if (retainedParts.some(p => p.r >= Math.max(20 * scale, playerRadius * .25) &&
        Math.hypot(x - p.x, y - p.y) <= Math.max(28 * scale, radius * .42))) continue;
    if (recovered.some(p => Math.hypot(x - p.x, y - p.y) <= Math.max(16 * scale, radius * .25))) continue;
    recovered.push({x, y, r: radius, visualR: radius, originalRadius: radius,
      npc: true, labelSeen: true, localReliable: false, stalled: 0, blocked: false,
      isRed: true, clipped: false, dangerRadius: radius, vx: 0, vy: 0,
      geometryAccepted: 0, confidence: null, mergedWarning50: true});
  }
  return recovered;
}



function readImage(source,radius,now,predictedVelocity=null){
 const scale=Math.min(1,2000/source.width),w=Math.round(source.width*scale),h=Math.round(source.height*scale);if(!w||!h)throw Error('遊戲畫面尚未就緒');
 if(out.width!==w)out.width=w;if(out.height!==h)out.height=h;ctx.drawImage(source,0,0,w,h);const image=ctx.getImageData(0,0,w,h);const pixels=new Uint32Array(image.data.buffer,image.data.byteOffset,image.data.byteLength/4),ratio=w/(source.clientWidth||w);
 const prior=imageState;let same=prior?.pixels.length===pixels.length&&prior.width===w&&prior.height===h;if(same)for(let i=0;i<pixels.length;i++)if(pixels[i]!==prior.pixels[i]){same=false;break;}if(same)return prior.analysis;
 const map0=detectMinimap(image,w,h,ratio),visibleWalls=detectVisibleWalls(image,w,h,ratio),map=map0?{...map0,visibleWalls}:visibleWalls?{visibleWalls}:null,r=radius*ratio,rawParts=components(image,w,h,Math.max(1,Math.ceil(w/700)),canvasUiMasks(w,h,ratio),r),parts=rawParts.filter(p=>!rawParts.some(q=>q!==p&&q.r>p.r*1.8&&Math.hypot(p.x-q.x,p.y-q.y)<q.r*.8&&!(p.r>=r*.98&&p.hue!==65535&&q.hue!==65535&&Math.min(Math.abs(p.hue-q.hue),360-Math.abs(p.hue-q.hue))>22&&hasSlimeLabel(image,w,h,p)))).filter(p=>!isPlayerComponent(p,r,w/2,h/2)&&p.r>4*ratio&&!(p.r<=Math.max(20*ratio,r*.48)&&Math.hypot(p.x-w/2,p.y-h/2)<r*1.2&&(p.hue===65535||!hasSlimeLabel(image,w,h,p))));
 if(map)map.growMarkers=growMarkers(image,w,h,map);
 if(map){map.observedAt=now;map.viewWidth=w/ratio;map.viewHeight=h/ratio;}
 const dt=Math.max(.04,Math.min(.4,(now-(prior?.timestamp??now-100))/1000)),previous=prior?.objects||[];let camera=predictedVelocity?{...predictedVelocity}:{x:0,y:0};
 if(!predictedVelocity&&map?.player&&prior?.analysis.map?.player){const old=prior.analysis.map;camera={x:(map.player.x/map.width-old.player.x/old.width)*10400/dt,y:(map.player.y/map.height-old.player.y/old.height)*7200/dt};}
 const shifts=[];for(const p of parts.filter(p=>p.r<=20*ratio)){const x=(p.x-w/2)/ratio,y=(p.y-h/2)/ratio;let best=null,error=35;for(const q of previous.filter(q=>!q.npc)){const dist=Math.hypot(q.x-x-(prior.analysis.velocity.x||0)*dt,q.y-y-(prior.analysis.velocity.y||0)*dt);if(Math.abs(q.r-p.r/ratio)<3&&dist<error){error=dist;best=q;}}if(best)shifts.push({x:(best.x-x)/dt,y:(best.y-y)/dt});}
 let measuredCamera=null;if(shifts.length>=3){const median=k=>shifts.map(p=>p[k]).sort((a,b)=>a-b)[shifts.length>>1];measuredCamera={x:median('x'),y:median('y')};camera=predictedVelocity?{x:predictedVelocity.x*.6+median('x')*.4,y:predictedVelocity.y*.6+median('y')*.4}:{x:median('x'),y:median('y')};}
 camera.x=Math.max(-400,Math.min(400,camera.x));camera.y=Math.max(-400,Math.min(400,camera.y));const oldVelocity=prior?.analysis.velocity||{x:0,y:0},velocity=predictedVelocity?{...camera}:{x:oldVelocity.x*.75+camera.x*.25,y:oldVelocity.y*.75+camera.y*.25};
 const used=new Set(),objects=parts.map(p=>{const visualR=p.r/ratio,labelSeen=hasSlimeLabel(image,w,h,p),npc=labelSeen||visualR>20,originalRadius=npc?highlightRadius(image,w,h,p)/ratio:visualR,geometry=npc?refineSlimeGeometry(image,w,h,p):null,center=geometry||p.center49||p,x=(center.x-w/2)/ratio,y=(center.y-h/2)/ratio,r=geometry?geometry.r/ratio:originalRadius;let match=null,error=100;for(const q of previous){if(used.has(q)||q.npc!==npc||Math.abs(q.r-r)>Math.max(6,r*.2))continue;const dist=Math.hypot(q.x+(q.vx-camera.x)*dt-x,q.y+(q.vy-camera.y)*dt-y);if(dist<error){error=dist;match=q;}}if(match)used.add(match);const clamp=v=>Math.max(-200,Math.min(200,v));const stalled=npc&&Math.hypot(x,y)<(radius+r)*.74&&prior?.radius===radius?(match?.stalled||0)+dt:0;return {x,y,r,visualR,...(p.center49?{centerFit49:true}:{}),geometryAccepted:geometry?1:0,confidence:geometry?geometry.confidence:null,originalRadius,npc,labelSeen,localReliable:!p.clipped&&labelSeen&&Math.max(p.bw,p.bh)/Math.min(p.bw,p.bh)<=1.4&&p.area*Math.max(1,Math.ceil(w/700))**2/(p.bw*p.bh)>=.5,stalled,blocked:stalled>.5,isRed:npc&&hasDangerLabel(image,w,h,p,ratio),clipped:p.clipped,dangerRadius:p.clipped?r+50:r,vx:npc&&match?clamp((match.vx||0)*.65+((x-match.x)/dt+(measuredCamera?.x??camera.x))*.35):0,vy:npc&&match?clamp((match.vy||0)*.65+((y-match.y)/dt+(measuredCamera?.y??camera.y))*.35):0};});
 {for(const p of mergedWarningActors50(image,w,h,ratio,r,rawParts,parts)){p.x=(p.x-w/2)/ratio;p.y=(p.y-h/2)/ratio;p.r/=ratio;p.visualR/=ratio;p.originalRadius/=ratio;p.dangerRadius/=ratio;objects.push(p);}}
 const analysis={objects,map,velocity};imageState={radius,width:w,height:h,pixels,timestamp:now,objects,analysis};return analysis;
}
function hudSpeed(r,text){const values=/RGB\s*(\d+)\s*·\s*(\d+)\s*·\s*(\d+)/.exec(text||''),color=values?values.slice(1).map(Number):[98,218,169],brightness=(.2126*color[0]+.7152*color[1]+.0722*color[2])/255;return Math.max(92,260-Math.max(0,r-25)*.65)*(.72+brightness*.58)*1.38;}
function growMarkers(image,w,h,map){
 if(!map?.player||!image?.data)return [];
 const q=map.pixelRatio||1,W=Math.ceil(map.width),H=Math.ceil(map.height),kind=new Uint8Array(W*H),seen=new Uint8Array(W*H),out=[];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const X=Math.floor(map.x+x),Y=Math.floor(map.y+y);if(X<0||Y<0||X>=w||Y>=h)continue;const i=(Y*w+X)*4,r=image.data[i],g=image.data[i+1],b=image.data[i+2];kind[y*W+x]=r>=240&&g>=120&&g<=158&&b>=110&&b<=150?2:r>=200&&r<=217&&g>=228&&g<=244&&b>=215&&b<=233?1:r>=140&&r<=185&&g>=220&&b>=185&&b<=224?3:0;}
 for(let i=0;i<kind.length;i++)if((kind[i]===1||kind[i]===2)&&!seen[i]){const color=kind[i],todo=[i],points=[];seen[i]=1;while(todo.length){const k=todo.pop(),x=k%W,y=(k/W)|0;points.push([x,y]);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const a=x+dx,b=y+dy,j=b*W+a;if(a>=0&&a<W&&b>=0&&b<H&&!seen[j]&&kind[j]===color){seen[j]=1;todo.push(j);}}}
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys),bw=r-l+1,bh=b-t+1,x=xs.reduce((a,b)=>a+b,0)/points.length+.5,y=ys.reduce((a,b)=>a+b,0)/points.length+.5;
 let mixed=false;for(let Y=Math.max(0,t-1);Y<=Math.min(H-1,b+1);Y++)for(let X=Math.max(0,l-1);X<=Math.min(W-1,r+1);X++){const k=kind[Y*W+X];if(k===3||k&&k!==color)mixed=true;}
 // A resolved white component is not rejected merely for proximity to the player.
 // The expanded mixed-color box still rejects green/white contact and camera strokes.
 // No food is painted here. Reject borders, text, player/camera strokes and touching colors.
 if(l<=0||t<=0||r>=W-1||b>=H-1||points.length<Math.max(2,q*q)||bw>7*q+1||bh>7*q+1||Math.max(bw,bh)/Math.min(bw,bh)>1.8||points.length/(bw*bh)<.45||mixed||(color===2&&Math.hypot(x-map.player.x,y-map.player.y)<=6*q))continue;
 let core=0;for(const [X,Y]of points){const i=((Math.floor(map.y)+Y)*w+Math.floor(map.x)+X)*4;if(image.data[i]===211&&image.data[i+1]===238&&image.data[i+2]===225)core++;}
 // Exact pale core area only: antialias/tint cannot increase this lower estimate.
 // NPC map radius = clamp(worldRadius/38,1.2,3); player marker is fixed3.
 const sizeLower=color===1&&Math.max(bw,bh)/Math.min(bw,bh)<=1.2&&points.length/(bw*bh)>=.7?38*Math.sqrt(core*.98/Math.PI)/q:0;
 const sizeUpper=color===1&&Math.max(bw,bh)<5*q?38*(Math.max(bw,bh)/q+1)/2:0;
 out.push({x,y,red:color===2,area:points.length,sizeLower,sizeUpper,source:'visible-minimap'});
 }return out;
}
function refineSlimeGeometry(image, w, h, p) {
  if (!image?.data || !p || p.clipped || ![p.x,p.y,p.r,w,h].every(Number.isFinite) || p.r < 13 || w < 1 || h < 1) return null;
  const rgb = image.data, V = p.r, alpha0 = 48/255;
  const pixel = (x,y) => {
    x=Math.round(x);y=Math.round(y);
    if(x<0||y<0||x>=w||y>=h)return null;
    const i=(y*w+x)*4;return [rgb[i],rgb[i+1],rgb[i+2]];
  };
  const median = a => a.sort((a,b)=>a-b)[a.length>>1];
  const samples=[];
  for(const [dx,dy] of [[.28,-.28],[.28,.20],[0,.40],[-.15,.35],[.40,0]])
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++) {
      const c=pixel(p.x+dx*V+x,p.y+dy*V+y);if(c)samples.push(c);
    }
  if(samples.length<30)return null;
  const base=[0,1,2].map(k=>median(samples.map(c=>c[k])));
  const sameBody=c=>Math.max(...c.map((v,k)=>Math.abs(v-base[k])))<=5;
  const baseSupport=samples.filter(sameBody).length/samples.length;
  if(baseSupport<.62||Math.max(...base)<55||Math.max(...base)>225)return null;

  // Broad enough to tolerate a shifted component centroid, but excludes most
  // lower-body text. Text edge pixels still have to pass full ellipse checks.
  const x0=Math.max(0,Math.floor(p.x-.78*V)),x1=Math.min(w-1,Math.ceil(p.x+.18*V));
  const y0=Math.max(0,Math.floor(p.y-.82*V)),y1=Math.min(h-1,Math.ceil(p.y+.08*V));
  const W=x1-x0+1,H=y1-y0+1,N=W*H;
  if(W<5||H<5||N>250000)return null;
  const weights=new Float32Array(N),alphas=new Float32Array(N),seen=new Uint8Array(N),queue=new Int32Array(N);
  const b0=base[0],b1=base[1],b2=base[2],d0=255-b0,d1=255-b1,d2=255-b2;
  for(let yy=0;yy<H;yy++)for(let xx=0;xx<W;xx++){
    const j=yy*W+xx,i=((y0+yy)*w+x0+xx)*4;
    // Scalar channels avoid two temporary arrays per ROI pixel. Keep divisions
    // and addition order identical to the reference implementation.
    // Most ROI pixels are unhighlighted body. These are exactly the original
    // min/max alpha bounds, evaluated early before the other channel work.
    const ar=(rgb[i]-b0)/d0;if(!(ar>=.025&&ar<=.30))continue;
    const ag=(rgb[i+1]-b1)/d1;if(!(ag>=.025&&ag<=.30))continue;
    const ab=(rgb[i+2]-b2)/d2;if(!(ab>=.025&&ab<=.30))continue;
    const lo=Math.min(ar,ag,ab),hi=Math.max(ar,ag,ab),m=(ar+ag+ab)/3;
    // The white label's opaque interior is rejected by the upper alpha bound.
    if(lo>=.025&&hi<=.30&&hi-lo<=.065&&m>=.04){alphas[j]=m;weights[j]=Math.min(1.15,m/alpha0);}
  }
  const candidates=[];
  for(let seed=0;seed<N;seed++){
    if(!weights[seed]||seen[seed])continue;
    let head=0,tail=0,sum=0,sx=0,sy=0,sxx=0,syy=0,sxy=0,aa=0,edge=false;
    queue[tail++]=seed;seen[seed]=1;
    while(head<tail){
      const j=queue[head++],xx=j%W,yy=(j/W)|0,q=weights[j],x=x0+xx+.5,y=y0+yy+.5;
      sum+=q;sx+=q*x;sy+=q*y;sxx+=q*x*x;syy+=q*y*y;sxy+=q*x*y;aa+=q*alphas[j];
      edge ||= xx===0||yy===0||xx===W-1||yy===H-1;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const nx=xx+dx,ny=yy+dy,k=ny*W+nx;
        if(nx>=0&&ny>=0&&nx<W&&ny<H&&!seen[k]&&weights[k]){seen[k]=1;queue[tail++]=k;}
      }
    }
    if(edge||sum<8||tail<8||aa/sum<.11||aa/sum>.235)continue;
    const hx=sx/sum,hy=sy/sum,cxx=sxx/sum-hx*hx,cyy=syy/sum-hy*hy,cxy=sxy/sum-hx*hy;
    const disc=Math.hypot(cxx-cyy,2*cxy),l1=(cxx+cyy+disc)/2,l2=(cxx+cyy-disc)/2;
    if(l2<=.16||l1<=l2)continue;
    const a=2*Math.sqrt(l1),b=2*Math.sqrt(l2),axisRatio=a/b;
    const angle=.5*Math.atan2(2*cxy,cxx-cyy);
    const angleError=Math.abs(Math.atan2(Math.sin(2*(angle+.5)),Math.cos(2*(angle+.5)))/2);
    const rA=a/.18,rB=b/.09,rArea=Math.sqrt(sum/(Math.PI*.18*.09));
    const r=(rA+rB+rArea)/3,axisError=Math.abs(rA-rB)/r,areaError=Math.abs(rArea-(rA+rB)/2)/r;
    if(axisRatio<1.65||axisRatio>2.35||angleError>.25||axisError>.20||areaError>.15||r<V*.70||r>V*1.45)continue;
    const x=hx+.25*r,y=hy+.33*r;
    if(Math.hypot(x-p.x,y-p.y)>V*.42)continue;
    // A highlight from a different overlapping sprite must also agree with the
    // proposed actor's inner body colour. Allow limited occlusion, not a shell.
    let bodyHits=0,bodyCount=0;
    for(let j=0;j<12;j++){
      const t=j*Math.PI/6,c=pixel(x+Math.cos(t)*r*.56,y+Math.sin(t)*r*.56);
      if(c){bodyCount++;if(sameBody(c))bodyHits++;}
    }
    const bodySupport=bodyHits/Math.max(1,bodyCount);
    if(bodyCount<10||bodySupport<.66)continue;
    const confidence=Math.max(0,Math.min(.99,.99-.35*axisError-.35*areaError-.20*angleError-.12*(1-baseSupport)-.12*(1-bodySupport)));
    candidates.push({x,y,r,confidence});
  }
  // Two plausible highlights imply a merged/ambiguous component. Abstain.
  return candidates.length===1?candidates[0]:null;
}



function chaseEvidence46(old, bodies, meals, r, map, now, npcToast) {
  const player = map?.player;
  if (npcToast || !Number.isFinite(now) || !Number.isFinite(player?.x) || !Number.isFinite(player?.y) ||
      !(map.width > 0 && map.height > 0)) return null;
  const worldX = player.x / map.width * 10400, worldY = player.y / map.height * 7200;
  const dt = old ? (now-old.at)/1000 : NaN;
  const close = o => Math.hypot(o.x,o.y) <= .72*(r+o.r);
  const local = o => o?.npc && !o.mapOnly && !o.food && !o.isRed && !o.mapRed && !o.clipped && !o.blocked &&
    o.geometryAccepted === 1 && o.localReliable === true && o.edible === true;
  const stateFor = o => ({x:worldX+o.x,y:worldY+o.y,r:o.r,vx:o.vx,vy:o.vy,at:now,
    anchorAt:now,anchorDistance:Math.hypot(o.x,o.y),stagnant:0});
  let matched=null, next=null;
  if (old && dt>=0 && dt<=1.5) {
    const px = old.x+old.vx*dt, py = old.y+old.vy*dt;
    // At the measured native map resolution, one quantized marker pixel spans dozens of world units.
    const gate = Math.max(60,1.35*Math.max(10400/map.width,7200/map.height))+30*dt;
    const candidates = bodies.filter(o => Math.abs(o.r-old.r)<=Math.max(3,old.r*.08) &&
      Math.hypot(worldX+o.x-px,worldY+o.y-py)<=gate);
    if (candidates.length===1 && local(candidates[0]) && !close(candidates[0])) {
      const b = candidates[0];
      matched = meals.find(o=>o.npc && o.x===b.x && o.y===b.y && o.r===b.r);
      if (matched) {
        next = stateFor(matched);
        const distance=next.anchorDistance, age=now-old.anchorAt;
        if (old.anchorDistance-distance<=6 && age<=1500) {
          if (age>=600) next.stagnant=Math.min(2,old.stagnant+1);
          else Object.assign(next,{anchorAt:old.anchorAt,anchorDistance:old.anchorDistance,stagnant:old.stagnant});
        }
      }
    }
  }
  return {
    stalled:next?.stagnant===2?matched:null,
    remember(target, escaping) {
      if (escaping || !local(target) || close(target))return null;
      if (matched && target.x===matched.x && target.y===matched.y && target.r===matched.r)return next;
      return stateFor(target);
    },
    stagnant:next?.stagnant||0,
  };
}

// Grow47 applies Claude22's wall-only score to Grow46's existing trajectory.
// Distances are body-edge world units derived solely from the visible map.
function wallEvidence47(walls, r, mapOK) {
  if (!mapOK || !Array.isArray(walls) || walls.length !== 4 ||
      !walls.every(Number.isFinite) || !Number.isFinite(r) || r <= 0) return null;
  return {penalty:0,min:null,end:null,collided:false,samples:0};
}
function observeWall47(state, walls, r, x, y, k) {
  if (!state || state.collided || k > 15) return;
  const t=k*.1;
  const wd=Math.min(walls[0]+x,walls[1]-x,walls[2]+y,walls[3]-y)-r;
  state.samples++;
  state.min=state.min===null?wd:Math.min(state.min,wd);
  if (k===15) state.end=wd;
  if (wd<0) {state.penalty+=400;state.collided=true;}
  else if (wd<150) state.penalty+=(150-wd)*.6/(t+.3);
}

// Used only after the v2.22 immunity threshold when the parent has no chosen goal.
function forageFinish43(foods,map,r,speed,prior) {
  if (!map?.player || !(map.width>0) || !(map.height>0) || !Number.isFinite(map.observedAt)) return null;
  const now=map.observedAt, W=10400, H=7200, px=map.player.x*W/map.width, py=map.player.y*H/map.height;
  const distance=Math.hypot, gap=Math.max(0,200-r);
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const old=prior && now>=prior.at && now-prior.at<=1500 ? prior : null;
  const bans=(old?.bans||[]).filter(b=>b.until>now);
  const current=old?.active;
  const choices=[];
  function consider(kind,x,y,utility,detail){
    const wx=clamp(px+x,r+18,W-r-18),wy=clamp(py+y,r+18,H-r-18);
    const dx=wx-px,dy=wy-py,d=distance(dx,dy);
    if(d<22 || bans.some(b=>b.kind===kind&&distance(b.x-wx,b.y-wy)<(kind==='food'?95:340)))return;
    const same=current?.kind===kind && distance(current.x-wx,current.y-wy)<(kind==='food'?75:235);
    const since=(!same||r>current.radius)?now:current.since;
    const best=(!same||r>current.radius)?d:current.best;
    const advanced=d<best-70;
    const progress=(!same||advanced||r>current.radius)?now:current.progress;
    if(same && (now-progress>1500 || now-since>(kind==='food'?2200:6500) ||
        kind==='group'&&d<r+55&&now-since>500)){
      bans.push({kind,x:wx,y:wy,until:now+6500});
      return;
    }
    choices.push({kind,x:dx,y:dy,wx,wy,utility:utility*(same?1.22:1),detail,
      active:{kind,x:wx,y:wy,since,best:advanced?d:best,progress,radius:r}});
  }
  // Food lies on the arena floor. Clamp the player's destination and check that
  // its reachable centre intersects the separate food pickup radius.
  const visible=foods.filter(f=>f.r>=4&&f.r<=18);
  for(const f of visible){
    const u=clamp(px+f.x,r+18,W-r-18)-px,v=clamp(py+f.y,r+18,H-r-18)-py;
    const length=distance(u,v);
    if(length<=speed*2.2+r || distance(u-f.x,v-f.y)>r+.45*f.r)continue;
    let foodGain=0,count=0;
    for(const q of visible){
      const t=clamp((q.x*u+q.y*v)/(length*length),0,1);
      if(distance(q.x-u*t,q.y-v*t)<r+.45*q.r){foodGain+=Math.max(.38,Math.min(13,q.r)*.035);count++;}
    }
    if(count<2)continue;
    const eta=Math.max(.18,(length-r*.70)/speed);
    const value=Math.min(gap,foodGain);
    const utility=(gap<=foodGain+.45?8:2.4)*value/(eta+.45);
    consider('food',u,v,utility,{visibleFood:count,estimatedFoodGain:value});
  }
  const valid=choices.filter(c=>!bans.some(b=>b.kind===c.kind&&distance(b.x-c.wx,b.y-c.wy)<(c.kind==='food'?95:340)));
  valid.sort((a,b)=>b.utility-a.utility);
  const win=valid[0];
  const memory={at:now,bans:bans.slice(-8),active:win?.active||null};
  if(!win)return {memory,target:null};
  return {memory,target:{x:win.x,y:win.y,r:0,npc:false,vx:0,vy:0,mapOnly:win.kind==='group',
    finish43Kind:win.kind,...win.detail,utility:clamp(win.utility*3,2,10)}};
}

function chooseRoute(objects, r, map, speed, v, old, gameVersion, now, npcToast) {
  const finite = Number.isFinite;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const hypot = Math.hypot;
  const dirs = [
    {x: 1, y: 0, name: '東'}, {x: Math.SQRT1_2, y: Math.SQRT1_2, name: '東南'},
    {x: 0, y: 1, name: '南'}, {x: -Math.SQRT1_2, y: Math.SQRT1_2, name: '西南'},
    {x: -1, y: 0, name: '西'}, {x: -Math.SQRT1_2, y: -Math.SQRT1_2, name: '西北'},
    {x: 0, y: -1, name: '北'}, {x: Math.SQRT1_2, y: -Math.SQRT1_2, name: '東北'}
  ];
  const stop = reason => ({x: 0, y: 0, name: '等待可靠畫面', strategy: 'grow-fin',
    mapStatus: 'lost', reason, gain: 0, clearance: 0, threats: 0, escaping: false,
    recovering: false, target: null});
  if (!Array.isArray(objects) || !finite(r) || r < 1 || !finite(speed) || speed <= 0)
    return stop('invalid-visible-input');
  if (map?.stale || finite(map?.observedAt) && typeof performance !== 'undefined' &&
      performance.now() - map.observedAt > 600) return stop('stale-visible-frame');
  v = {x: finite(v?.x) ? clamp(v.x, -600, 600) : 0,
    y: finite(v?.y) ? clamp(v.y, -600, 600) : 0};
  old = old || {x: 1, y: 0};
  const ox = finite(old.x) ? old.x : 1, oy = finite(old.y) ? old.y : 0;
  const cappedGame = /(?:^|\/)v2\.22(?:$|[/?#])/.test(String(gameVersion || ''));
  // HUD rounds radius. At displayed 186 the lower bound 185.5 exceeds 200/1.08.
  const immune = cappedGame && r >= 186;
  const playerLow = Math.max(1, r - .5), playerHigh = r + .5;
  const mapOK = finite(map?.player?.x) && finite(map?.player?.y) && map.width > 0 && map.height > 0;
  const pixelWorld = mapOK ? Math.max(10400 / map.width, 7200 / map.height) * (map.pixelRatio || 1) : 0;
  const mapPoint = m => ({x: (m.x - map.player.x) / map.width * 10400,
    y: (m.y - map.player.y) / map.height * 7200});
  const walls = [0, 1, 2, 3].map(i => {
    if (finite(map?.visibleWalls?.[i])) return Math.max(0, map.visibleWalls[i]);
    if (!mapOK) return Infinity;
    const p = map.player;
    return [p.x / map.width * 10400, (1 - p.x / map.width) * 10400,
      p.y / map.height * 7200, (1 - p.y / map.height) * 7200][i];
  });
  const wallReserve = r + Math.max(28, speed * .17);
  const recovering = walls.some(w => w < wallReserve);
  const source = objects.filter(o => o && finite(o.x) && finite(o.y) && finite(o.r) && o.r > 0);
  const foods = source.filter(o => !o.npc && !o.clipped && !o.blocked && o.r <= 22)
    .sort((a, b) => hypot(a.x, a.y) - hypot(b.x, b.y)).slice(0, 100);
  const bodies = [];
  // Keep a single larger description for coincident aliases, not duplicate meals.
  for (const o of source.filter(o => o.npc).sort((a, b) => b.r - a.r)) {
    if (bodies.some(q => hypot(q.x - o.x, q.y - o.y) < Math.max(12, Math.min(q.r, o.r) * .32))) continue;
    const reliable = o.localReliable === true;
    const error = Math.max(reliable ? 1.4 : 2.5, o.r * (reliable ? .07 : o.labelSeen ? .10 : .15));
    let lower = Math.max(1, o.r - error), upper = o.r + error;
    if (finite(o.rUpper)) upper = Math.max(upper, o.rUpper);
    if (finite(o.rLower)) lower = Math.min(lower, Math.max(1, o.rLower));
    if (finite(o.visualR) && o.visualR > 0) {
      upper = Math.max(upper, o.visualR * .88);
      lower = Math.max(lower, o.visualR * .72);
    }
    if (o.clipped) upper = Math.max(upper, o.dangerRadius || 0, o.r + 45);
    if (cappedGame) { lower = Math.min(200, lower); upper = Math.min(200, upper); }
    bodies.push({...o, lower, upper, vx: finite(o.vx) ? clamp(o.vx, -200, 200) : 0,
      vy: finite(o.vy) ? clamp(o.vy, -200, 200) : 0, mapRed: false});
  }
  const reds = [];
  if (mapOK && !immune) {
    const markers = [...(map.growMarkers || []).filter(m => m.red === true), ...(map.threats || [])];
    for (const m of markers) {
      if (!finite(m.x) || !finite(m.y)) continue;
      const p = mapPoint(m);
      if (reds.some(q => hypot(q.x - p.x, q.y - p.y) < Math.max(55, pixelWorld * 1.6))) continue;
      const match = bodies.map(o => ({o, d: hypot(o.x - p.x, o.y - p.y)}))
        .sort((a, b) => a.d - b.d)[0];
      if (match && match.d < Math.max(95, pixelWorld * 1.5, match.o.upper * .7)) {
        match.o.mapRed = true;
        // A clipped fragment's centroid need not be the NPC centre.
        if (match.o.clipped) { match.o.x = p.x; match.o.y = p.y; }
        reds.push({...p, matched: true});
      } else {
        const areaRadius = Math.sqrt(Math.max(1, m.area || 4) / Math.PI) /
          (map.pixelRatio || 1) * 38;
        const body = cappedGame ? 200 : Math.max(114, r * 1.12, areaRadius) + 25;
        reds.push({...p, matched: false, upper: body,
          uncertainty: Math.max(20, pixelWorld * .65)});
      }
    }
  }
  const hazards = [], meals = [];
  let neutralCount = 0, uncertainCount = 0;
  const gainFor = body => Math.min(Math.max(0, 200 - r),
    .75 * (Math.sqrt(r * r + .55 * body * body) - r));
  for (const o of bodies) {
    const red = o.isRed || o.mapRed;
    if (red && !immune) o.upper = Math.max(o.upper, Math.min(cappedGame ? 200 : Infinity, playerHigh * 1.12));
    o.edible = !o.clipped && !o.blocked && !red && o.upper * 1.08 <= playerLow;
    if (o.edible) meals.push({...o, growth: gainFor(Math.min(o.r, o.upper)), food: false});
    if (immune || o.upper < playerLow * 1.08) { if (!o.edible) neutralCount++; continue; }
    const chance = red || o.clipped ? 1 : clamp((o.upper - playerLow * 1.08) /
      Math.max(2, o.upper - o.lower), .12, 1);
    const hard = red || o.clipped || chance >= .45;
    if (!hard) uncertainCount++;
    hazards.push({...o, hard, weight: hard ? 1 : chance * .8,
      buffer: o.clipped ? 22 : 10, mapOnly: false});
  }
  const priorVelocity53 = old.velocityMedian53;
  const stallStartedAt53 = priorVelocity53?.hud === r ? priorVelocity53.stallStartedAt : now;
  const history53 = priorVelocity53?.hud === r && Array.isArray(priorVelocity53.history) ?
    priorVelocity53.history.slice(-2) : [];
  const sameTarget53 = (prior, current, dt, currentPlayerV) => {
    if (!prior || !current || dt <= 0 || dt > 1.5 ||
        Math.abs(current.r - prior.r) > Math.max(8, prior.r * .14)) return false;
    const px = prior.x + (prior.vx || 0) * dt -
      ((prior.playerV?.x || 0) + (currentPlayerV?.x || 0)) * .5 * dt;
    const py = prior.y + (prior.vy || 0) * dt -
      ((prior.playerV?.y || 0) + (currentPlayerV?.y || 0)) * .5 * dt;
    return hypot(current.x - px, current.y - py) <= Math.max(180, speed * dt * .9, r * 1.25);
  };
  let appliedVelocity53 = null;
  if (now - stallStartedAt53 >= 4000 && history53.length >= 2) {
    const prior = history53[history53.length - 1], dt = (now - prior.recordAt) / 1000;
    const candidates53 = meals.filter(o => o.npc && !o.food &&
      Math.abs(o.r - prior.r) <= Math.max(8, prior.r * .14))
      .map(o => { const px = prior.x + (prior.vx || 0) * dt -
          ((prior.playerV?.x || 0) + (v.x || 0)) * .5 * dt,
        py = prior.y + (prior.vy || 0) * dt -
          ((prior.playerV?.y || 0) + (v.y || 0)) * .5 * dt;
        return {o, distance: hypot(o.x - px, o.y - py)}; })
      .filter(x => x.distance <= Math.max(180, speed * dt * .9, r * 1.25))
      .sort((a, b) => a.distance - b.distance);
    const match53 = candidates53[0];
    if (match53 && sameTarget53(prior, match53.o, dt, v)) {
      const median53 = values => values.slice().sort((a, b) => a - b)[1];
      match53.o.rawVx53 = match53.o.vx || 0; match53.o.rawVy53 = match53.o.vy || 0;
      match53.o.vx = median53([history53[0].vx || 0, history53[1].vx || 0, match53.o.rawVx53]);
      match53.o.vy = median53([history53[0].vy || 0, history53[1].vy || 0, match53.o.rawVy53]);
      appliedVelocity53 = {vx: match53.o.vx, vy: match53.o.vy, distance: match53.distance};
    }
  }
  for (const o of reds) if (!o.matched) hazards.push({...o, hard: true,
    weight: .65, buffer: o.uncertainty, mapOnly: true, vx: 0, vy: 0});
  // Unseen distant red dots cannot veto every local direction.
  const localHazards = hazards.filter(o => hypot(o.x, o.y) <
    .72 * (r + o.upper) + speed * 2.5 + 240)
    .sort((a, b) => (hypot(a.x, a.y) - .72 * (r + a.upper)) -
      (hypot(b.x, b.y) - .72 * (r + b.upper))).slice(0, 36);
  for (const o of foods) meals.push({...o, vx: 0, vy: 0,
    growth: Math.min(200 - r, Math.max(.38, Math.min(13, o.r) * .035)), food: true});
  const progress = chaseEvidence46(old.chase46, bodies, meals, r, map, now, npcToast);
  const stalled = progress?.stalled;
  const oldTarget = old.target;
  function intercept(o, maxTime = 6) {
    const contact = o.npc ? .68 * (r + Math.min(o.r, o.upper || o.r)) : r + .45 * o.r;
    for (let t = .1; t <= maxTime; t += .1) {
      if (hypot(o.x + (o.vx || 0) * t, o.y + (o.vy || 0) * t) <=
          contact + speed * Math.max(0, t - .12)) return t;
    }
    return Infinity;
  }
  function corridorPressure(o, eta) {
    const tx = o.x + (o.vx || 0) * Math.min(eta, 1.5), ty = o.y + (o.vy || 0) * Math.min(eta, 1.5);
    const len2 = tx * tx + ty * ty;
    let p = 0;
    for (const h of localHazards) {
      const u = clamp((h.x * tx + h.y * ty) / Math.max(1, len2), 0, 1);
      const gap = hypot(h.x - tx * u, h.y - ty * u) - .72 * (r + h.upper) - h.buffer;
      if (gap < 80) p += h.weight * (gap < 0 ? 1.8 : (80 - gap) / 100);
    }
    return p;
  }
  const goals = [];
  for (const o of meals) {
    if (o.food) continue;
    const eta = intercept(o);
    if (!finite(eta) || eta > 3 && o.growth < 1.1) continue;
    const continuity = oldTarget?.npc && !oldTarget.mapOnly &&
      hypot(oldTarget.x - o.x, oldTarget.y - o.y) < Math.max(80, r) ? 1.13 : 1;
    const pressure = corridorPressure(o, eta);
    goals.push({...o, eta, utility: o.growth / (eta + .55) * continuity / (1 + pressure), mapOnly: false});
  }
  goals.sort((a, b) => b.utility - a.utility);
  goals.splice(5);
  // White dots are scouting destinations only. A body must be observed and
  // classified before it can contribute a predicted swallow/growth reward.
  if (mapOK) {
    const dots = Array.isArray(map.growMarkers) ? map.growMarkers.filter(m => m.red === false) : map.opportunities || [];
    const hw = (map.viewWidth || 1200) * .5, hh = (map.viewHeight || 700) * .5;
    const scouts = [];
    for (const m of dots) {
      if (!finite(m.x) || !finite(m.y)) continue;
      const p = mapPoint(m), distance = hypot(p.x, p.y);
      if (distance < 300 || distance > speed * 8 + r ||
          Math.abs(p.x) < hw * .85 && Math.abs(p.y) < hh * .85 ||
          bodies.some(o => hypot(o.x - p.x, o.y - p.y) < Math.max(100, o.upper * .65))) continue;
      const estimate = Math.min(r * .8, Math.sqrt(Math.max(2, m.area || 4) / Math.PI) /
        (map.pixelRatio || 1) * 38);
      const eta = distance / speed, pressure = corridorPressure(p, eta);
      const utility = clamp(gainFor(estimate) * .42 / (eta + .8), .10, 1.45) / (1 + pressure);
      scouts.push({...p, r: estimate, npc: true, mapOnly: true, vx: 0, vy: 0,
        growth: 0, eta, utility, pursuitOnly: true});
    }
    scouts.sort((a, b) => b.utility - a.utility);
    goals.push(...scouts.slice(0, 3));
  }
  // Include a few real food targets so an empty NPC view does not mean drifting.
  for (const o of foods.slice(0, 12)) {
    const eta = intercept(o, 3);
    if (finite(eta)) goals.push({...o, npc: false, mapOnly: false, eta,
      utility: Math.max(.38, Math.min(13, o.r) * .035) / (eta + .65)});
  }
  goals.sort((a, b) => b.utility - a.utility);
  // With a visible interceptable NPC, keep Grow55's complete choice.
  // Otherwise use the longer food route as the approach target; food
  // pickups still earn short-horizon gain only once in the parent simulator.
  const canForage75 = immune && r < 200 && !goals.some(o => o.npc && !o.mapOnly);
  // Let the parent collect nearby food when those visible pickups could
  // already finish from the conservative lower edge of the rounded HUD.
  const enoughNearby75 = canForage75 && foods.filter(o =>
    hypot(o.x, o.y) <= speed * 2.2 + r + .45 * o.r).length * .38 >= 200 - playerLow;
  const forage75 = canForage75 && !enoughNearby75
    ? forageFinish43(foods, map, r, speed, old.forage75) : null;
  const targets = forage75?.target ? [forage75.target] : goals.slice(0, 7);
  const reachableMeals = meals.filter(o => hypot(o.x, o.y) < speed * 2.5 + r + o.r).slice(0, 100);
  const oldModeEscape = old.escaping === true;
  const escapeHold54Input = old.escapeHold54?.active === true ? old.escapeHold54 : null;
  const startHazardGap = localHazards.filter(o => o.hard).reduce((g, o) =>
    Math.min(g, hypot(o.x, o.y) - .72 * (r + o.upper) - o.buffer), 1e6);
  // Match Claude22: estimate world walls from the visible minimap player.
  // Grow46 retains its separate visibleWalls-first hard safety checks.
  const wallDistances47=mapOK?[map.player.x/map.width*10400,
    (1-map.player.x/map.width)*10400,map.player.y/map.height*7200,
    (1-map.player.y/map.height)*7200]:null;
  const paths = [];
  const dt = .1, follow = 1 - Math.exp(-4.2 * dt), steps = 22, turnAt = 6;
  for (let first = 0; first < 8; first++) for (let second = 0; second < 8; second++) {
    let x = 0, y = 0, vx = v.x, vy = v.y, gain = 0, growth = 0, risk = 0;
    let clearance = 1e6, immediateGap = 1e6, endGap = 1e6, wallOK = true, wallCost = 0;
    const picked = new Set();
    const wall47=wallEvidence47(wallDistances47,r,mapOK);
    let stagnantFirstLeg = false, penalty46 = 0;
    for (let k = 1; k <= steps; k++) {
      const t = k * dt, d = dirs[k <= turnAt ? first : second];
      vx += (d.x * speed - vx) * follow; vy += (d.y * speed - vy) * follow;
      x += vx * dt; y += vy * dt;
      const change = [x, -x, y, -y];
      observeWall47(wall47,wallDistances47,r,x,y,k);
      for (let i = 0; i < 4; i++) if (finite(walls[i])) {
        const distance = walls[i] + change[i];
        const hardFloor = Math.min(walls[i], r + 14);
        if (distance < hardFloor - 2) wallOK = false;
        wallCost += Math.max(0, (wallReserve - distance) / Math.max(40, wallReserve)) ** 2 / steps;
      }
      if (stalled && first !== second && k === turnAt) {
        const after = hypot(stalled.x+stalled.vx*t-x, stalled.y+stalled.vy*t-y);
        stagnantFirstLeg = hypot(stalled.x,stalled.y)-after <= 6;
      }
      endGap = 1e6;
      for (const h of localHazards) {
        const hx = h.x + (h.vx || 0) * t, hy = h.y + (h.vy || 0) * t;
        const gap = hypot(hx - x, hy - y) - .72 * (playerHigh + h.upper) - h.buffer;
        if (h.hard) {
          if (t <= 1.6) clearance = Math.min(clearance, gap);
          if (t <= .6) immediateGap = Math.min(immediateGap, gap);
          endGap = Math.min(endGap, gap);
        }
        risk += h.weight * Math.max(0, 1 - gap / 85) ** 2 / steps;
      }
      for (let i = 0; i < reachableMeals.length; i++) {
        if (picked.has(i)) continue;
        const o = reachableMeals[i], contact = o.food ? r + .45 * o.r : .68 * (r + o.r);
        if (hypot(o.x + (o.vx || 0) * t - x, o.y + (o.vy || 0) * t - y) < contact) {
          picked.add(i); const g = Math.min(Math.max(0, 200 - r - growth), o.growth);
          growth += g; gain += g / (t + .65);
          if (o === stalled && stagnantFirstLeg && k > turnAt) penalty46 += .75*g/(t+.65);
        }
      }
    }
    let approach = 0, target = null;
    for (const o of targets) {
      const before = hypot(o.x, o.y), after = hypot(o.x + (o.vx || 0) * 1.4 - x, o.y + (o.vy || 0) * 1.4 - y);
      const captured = !o.mapOnly && [...picked].some(i => {
        const meal = reachableMeals[i];
        return !!meal.npc === !!o.npc && Math.abs(meal.x - o.x) < 1e-6 && Math.abs(meal.y - o.y) < 1e-6;
      });
      // Reaching a target is full progress. Scoring only the endpoint would
      // perversely reward waiting/turning away instead of taking an early meal.
      const progress = captured ? 1 : clamp((before - after) / Math.max(speed * .8, before), -.6, 1);
      const value = o.utility * progress;
      if (value > approach) { approach = value; target = o; }
    }
    const d = dirs[first], maintain = d.x * ox + d.y * oy;
    const momentum = speed ? (d.x * v.x + d.y * v.y) / speed : 0;
    // With no useful target, keep moving to reveal new food/NPCs. Do not
    // accumulate an arbitrary search-direction preference when targets exist.
    const explore = targets.length ? 0 : .35 * maintain + .15 * momentum;
    const score = gain * 2 + approach * 4.2 - risk * 12 - wallCost * 7 +
      maintain * .13 + (first === second ? .04 : 0) + explore;
    paths.push({...d, first, second, score, gain: growth, discountedGain: gain,
      approach, target, clearance, immediateGap, endGap, wallOK, wallCost, risk,
      endX: x, endY: y, penalty46, wall47});
  }
  const bounded = paths.filter(p => p.wallOK);
  const safe = bounded.filter(p => p.clearance > 14);
  let chosen, escaping = false, baseline46=null, beforeWall47=null, routeSwitchGap51=false;
  const forceEscape54 = escapeHold54Input !== null;
  if (safe.length) {
    if (stalled && safe.some(p=>p.penalty46>0)) {
      baseline46=safe.reduce((best,p)=>p.score>best.score || (p.score===best.score && p.clearance>best.clearance) ? p : best);
    }
    for (const p of safe) {
      p.discountedGain -= p.penalty46;
      p.score -= 2*p.penalty46;
    }
    // Freeze the complete Grow46 choice before applying the wall preference.
    beforeWall47=safe.reduce((best,p)=>p.score>best.score ||
      (p.score===best.score && p.clearance>best.clearance) ? p : best);
    // Only already feasible paths receive this penalty. Emergency scores,
    // including their score tiebreak, remain byte-for-byte Grow46.
    for (const p of safe) p.score-=p.wall47?.penalty||0;
    safe.sort((a, b) => b.score - a.score || b.clearance - a.clearance);
    chosen = safe[0];
    const switchedRoute51 = Number.isInteger(old.first) && Number.isInteger(old.second) &&
      (chosen.first !== old.first || chosen.second !== old.second);
    if (switchedRoute51 && chosen.endGap < 0) {
      const gapRoute51 = [...safe].sort((a, b) => b.endGap - a.endGap ||
        b.clearance - a.clearance || b.score - a.score)[0];
      if (gapRoute51.endGap > 0) { chosen = gapRoute51; routeSwitchGap51 = true; }
    }
  } else {
    escaping = true;
    // A shared initial overlap must not make all paths tie and flip randomly.
    // Favour a viable immediate trajectory, then opening distance at its end.
    const pool = bounded.length ? bounded : paths;
    let fx = 0, fy = 0;
    for (const h of localHazards.filter(o => o.hard)) {
      const distance = hypot(h.x, h.y) || 1;
      const weight = 1 / Math.max(60, distance - .72 * (r + h.upper));
      fx -= h.x / distance * weight; fy -= h.y / distance * weight;
    }
    const fl = hypot(fx, fy) || 1;
    const escapeScore = p => clamp(p.immediateGap, -160, 120) * .7 +
      clamp(p.endGap - startHazardGap, -500, 500) * .8 - p.wallCost * 40 +
      (p.x * fx + p.y * fy) / fl * 22 + (p.x * ox + p.y * oy) * 6;
    pool.sort((a, b) => escapeScore(b) - escapeScore(a) || b.score - a.score);
    chosen = pool[0];
  }
  let retreatChoice54 = null;
  if (forceEscape54 && safe.length && (chosen.clearance < r || chosen.endGap < 0)) {
    const normalChoice54 = chosen, pool54 = bounded.length ? bounded : paths;
    let fx54 = 0, fy54 = 0;
    for (const h of localHazards.filter(o => o.hard)) {
      const distance54 = hypot(h.x, h.y) || 1;
      const weight54 = 1 / Math.max(60, distance54 - .72 * (r + h.upper));
      fx54 -= h.x / distance54 * weight54; fy54 -= h.y / distance54 * weight54;
    }
    const fl54 = hypot(fx54, fy54) || 1;
    const escapeScore54 = p => clamp(p.immediateGap, -160, 120) * .7 +
      clamp(p.endGap - startHazardGap, -500, 500) * .8 - p.wallCost * 40 +
      (p.x * fx54 + p.y * fy54) / fl54 * 22 + (p.x * ox + p.y * oy) * 6;
    chosen = [...pool54].sort((a, b) => escapeScore54(b) - escapeScore54(a) ||
      b.score - a.score)[0] || normalChoice54;
    retreatChoice54 = {baselineFirst:normalChoice54.first,baselineSecond:normalChoice54.second,
      baselineGain:normalChoice54.gain,baselineClearance:normalChoice54.clearance,
      baselineEndGap:normalChoice54.endGap,changed:normalChoice54.first!==chosen.first ||
        normalChoice54.second!==chosen.second};
  }
  let immediatePriority55 = null;
  if (forceEscape54) {
    const pool55 = bounded.length ? bounded : paths;
    if (pool55.length && pool55.every(p => p.immediateGap < 0)) {
      const baselineChoice55 = chosen;
      chosen = [...pool55].sort((a, b) => b.immediateGap - a.immediateGap ||
        b.endGap - a.endGap || b.score - a.score)[0] || baselineChoice55;
      immediatePriority55 = {active:true,baselineFirst:baselineChoice55.first,
        baselineSecond:baselineChoice55.second,baselineImmediateGap:baselineChoice55.immediateGap,
        baselineEndGap:baselineChoice55.endGap,changed:baselineChoice55.first !== chosen.first ||
          baselineChoice55.second !== chosen.second};
    }
  }
  const escapeSafeFrames54 = forceEscape54 ?
    (chosen.clearance >= 14 ? (escapeHold54Input.safeFrames || 0) + 1 : 0) : 0;
  const activatedEscape54 = !forceEscape54 && escaping && chosen.clearance <= 0;
  const releasedEscape54 = forceEscape54 && escapeSafeFrames54 >= 2;
  const escapeHold54 = {
    immediatePriority55,
    active: activatedEscape54 || forceEscape54 && !releasedEscape54,
    safeFrames: activatedEscape54 ? 0 : escapeSafeFrames54,
    forced: forceEscape54,
    released: releasedEscape54,
    triggerClearance: activatedEscape54 ? chosen.clearance : escapeHold54Input?.triggerClearance ?? null,
    retreatChoice54
  };
  if (forceEscape54) escaping = true;
  const target = chosen.target && {...chosen.target};
  let nextHistory53 = [];
  if (target?.npc && !target.mapOnly) {
    const current53 = {recordAt: now, x: target.x, y: target.y, r: target.r,
      vx: target.rawVx53 ?? target.vx ?? 0, vy: target.rawVy53 ?? target.vy ?? 0,
      playerV: {x: v.x, y: v.y}};
    const prior53 = history53[history53.length - 1], dt53 = prior53 ? (now - prior53.recordAt) / 1000 : 0;
    nextHistory53 = prior53 && sameTarget53(prior53, current53, dt53, v) ?
      [...history53, current53].slice(-2) : [current53];
  }
  return {...chosen, target, escapeHold54, ...(forage75 ? {forage75: forage75.memory} : {}),
    velocityMedian53:{hud:r,stallStartedAt:stallStartedAt53,history:nextHistory53,
      applied:!!appliedVelocity53,median:appliedVelocity53},
    wallTracking47:{enabled:!!chosen.wall47,applied:!escaping&&!!chosen.wall47,
      scoredPaths:escaping?0:safe.filter(p=>p.wall47?.penalty>0).length,
      chosenPenalty:escaping?0:chosen.wall47?.penalty||0,
      baselineFirst:beforeWall47?.first??chosen.first,baselineSecond:beforeWall47?.second??chosen.second,
      baselinePenalty:beforeWall47?.wall47?.penalty||0,
      baselineEnd:beforeWall47?.wall47?.end??null,chosenEnd:chosen.wall47?.end??null,
      firstChanged:!!beforeWall47&&beforeWall47.first!==chosen.first,
      routeChanged:!!beforeWall47&&(beforeWall47.first!==chosen.first||beforeWall47.second!==chosen.second)},
    chase46:progress?.remember(target,escaping) ?? null,
    tracking46:{observedAt:now,npcToast:!!npcToast,stagnant:progress?.stagnant||0,discountedPaths:safe.filter(p=>p.penalty46>0).length,
      chosenPenalty:escaping?0:chosen.penalty46,baselineFirst:baseline46?.first??(beforeWall47||chosen).first,
      baselineSecond:baseline46?.second??(beforeWall47||chosen).second,
      preWallFirst:(beforeWall47||chosen).first,preWallSecond:(beforeWall47||chosen).second,
      firstChanged:!!baseline46&&baseline46.first!==(beforeWall47||chosen).first,
      routeChanged:!!baseline46&&(baseline46.first!==(beforeWall47||chosen).first||baseline46.second!==(beforeWall47||chosen).second)}, strategy: 'grow-fin', mapStatus: mapOK ? 'visible' : 'main-view',
    reason: escaping ? 'escape' : target?.finish43Kind === 'food' ? 'forage75-food-route' : immune ? 'cap200-finish' : target?.mapOnly ? 'scout-visible-dot' :
      target?.npc ? 'intercept-growth' : 'food-and-exploration',
    threats: localHazards.length, escaping, recovering, immune,
    eligibleNpc: meals.filter(o => !o.food).length, neutralNpc: neutralCount,
    uncertainNpc: uncertainCount, scoutTargets: targets.filter(o => o.mapOnly).length,
    wallKnown: walls.filter(finite).length, projectedR: r + chosen.gain, routeSwitchGap51};
}



return { readImage, chooseRoute, hudSpeed, reset(){ imageState=null; } };
})();
