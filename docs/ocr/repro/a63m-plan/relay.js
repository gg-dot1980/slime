// Transfer the original scaled RGBA capture. Only one decision in flight.
async ([controller,version,variant])=>{
 const worker=new Worker(URL.createObjectURL(new Blob([`
 const window=self, document={createElement:()=>new OffscreenCanvas(1,1)};
 `,controller,`
 onmessage=({data:m})=>{
  if(m.version){ClaudeFin.reset(m.version);window.variant=m.variant;postMessage(true);return}
  const {image,width,height,clientWidth,hud,mixText,text,visible,moving,start}=m;
  const now=start-performance.timeOrigin;
  const doc={getElementById:()=>({textContent:text,classList:{contains:()=>visible}})};
  const d=ClaudeFin.step({canvas:{image,width,height,clientWidth},hud,mixText,doc,now,moving});
  postMessage(!d||d.discard||d.mapStatus==='lost'?[0,0,!!d?.discard]:[d.x||0,d.y||0,false]);
 } `],{type:'text/javascript'})));
 const call=(m,list=[])=>new Promise((resolve,reject)=>{
  worker.onmessage=e=>resolve(e.data);worker.onerror=e=>reject(Error(e.message));
  worker.postMessage(m,list)
 });
 await call({version,variant});
 const dst=document.createElement('canvas'),ctx=dst.getContext('2d',{willReadFrequently:true});
 window.decide63=async moving=>{
  const doc=document.querySelector('iframe').contentDocument,win=doc.defaultView;
  const paint=win.paints,started=win.performance.now(),start=performance.timeOrigin+performance.now();
  const src=doc.querySelector('canvas'),{width,height,clientWidth}=src;
  const scale=Math.min(1,2000/width),w=Math.round(width*scale),h=Math.round(height*scale);
  if(dst.width!==w)dst.width=w;if(dst.height!==h)dst.height=h;
  ctx.drawImage(src,0,0,w,h);
  const image=ctx.getImageData(0,0,w,h),toast=doc.getElementById('toast');
  const capture=win.performance.now()-started;
  const d=await call({image,width,height,clientWidth,start,moving,hud:+doc.getElementById('size').textContent,
    mixText:doc.getElementById('mix').textContent,text:toast?.textContent,visible:toast?.classList.contains('show')},[image.data.buffer]);
  return [...d,paint,started,win.performance.now()-started,capture];
 };
}
