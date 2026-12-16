"""Batch simultaneous key changes into one native two-finger touch per heading."""
async def attach(page):
 session=await page.context.new_cdp_session(page)
 active=False
 async def emit(source,points):
  nonlocal active
  if not points and not active:return
  event='touchEnd' if not points else 'touchMove' if active else 'touchStart'
  active=bool(points)
  await session.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=points))
 await page.expose_binding('touchInput',emit)
 await page.add_init_script("""if(window===top){
  const css=document.createElement('style');css.textContent='.stage{height:469px!important}';
  addEventListener('DOMContentLoaded',()=>document.head.append(css));
 }else{
  const held=new Set(); let busy=false,dirty=false;
  window.delivery={count:0,latest:0,max:0,miss:0};
  async function send(){
    dirty=true;if(busy)return;busy=true;
    while(dirty){
      dirty=false;
      let t=performance.now(),d=window.delivery;
      const f=frameElement.getBoundingClientRect();
      function point(id,key,x=0,y=0){
        const b=document.getElementById(key).getBoundingClientRect();
        return {id,x:f.left+b.left+b.width*(.5+.32*x),y:f.top+b.top+b.height*(.5+.32*y)};
      }
      const x=held.has('ArrowRight')-held.has('ArrowLeft'),y=held.has('ArrowDown')-held.has('ArrowUp');
      await top.touchInput(held.size?[point(1,'joy',x,y),point(2,'boost')]:[]);
      d.count++;d.latest=Math.round(performance.now()-t);d.max=Math.max(d.max,d.latest);
      const nub=getComputedStyle(document.getElementById('nub')).transform;
      if(held.size&&nub!=='none'){
       const m=new DOMMatrix(nub);
       if(Math.abs(m.e-x*40/Math.hypot(x,y))>6||Math.abs(m.f-y*40/Math.hypot(x,y))>6)d.miss++;
      }
    }
    busy=false;
  }
  let timer;
  for(const type of ['keydown','keyup'])addEventListener(type,e=>{
   if(e.isTrusted)return;
   e.stopImmediatePropagation();e.preventDefault();
   if(type==='keydown')held.add(e.key);else held.delete(e.key);
   clearTimeout(timer);timer=setTimeout(send,0);
  },true)
 }""")
