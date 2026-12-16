"""Turn controller key intent into real Chromium touch input. No game state reads."""
async def attach(page):
 session=await page.context.new_cdp_session(page)
 held=set()
 active=False
 async def emit(source,key,down):
  nonlocal active
  if down:held.add(key)
  else:held.discard(key)
  if not held and not active:return
  # visible game controls; finger two holds boost
  joy=await page.frame_locator('#game').locator('#joy').bounding_box()
  boost=await page.frame_locator('#game').locator('#boost').bounding_box()
  if not joy or not boost:raise RuntimeError('missing touch controls')
  dx=('ArrowRight'in held)-('ArrowLeft'in held)
  dy=('ArrowDown'in held)-('ArrowUp'in held)
  def point(b,i,x=0,y=0):
   return dict(id=i,x=b['x']+b['width']*(.5+.32*x),y=b['y']+b['height']*(.5+.32*y))
  points=[point(joy,1,dx,dy),point(boost,2)] if held else []
  event='touchEnd' if not held else 'touchMove' if active else 'touchStart'
  active=bool(held)
  await session.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=points))
 await page.expose_binding('directionInput',emit)
 await page.add_init_script("""if(window===top){
  const css=document.createElement('style');css.textContent='.stage{height:469px!important}';
  addEventListener('DOMContentLoaded',()=>document.head.append(css));
 }else{
  let queue=Promise.resolve();
  for(const type of ['keydown','keyup'])addEventListener(type,e=>{
   if(e.isTrusted)return;
   e.stopImmediatePropagation();e.preventDefault();
   queue=queue.then(()=>top.directionInput(e.key,type==='keydown'));
  },true)
 }""")
