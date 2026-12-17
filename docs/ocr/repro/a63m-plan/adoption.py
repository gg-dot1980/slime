"""Chromium input bench. No game loop or server. Step original physics after each command."""
from run import D,V,game,os,json,time,sha
from playwright.sync_api import sync_playwright
from math import sin,cos,pi
def send(client,points,kind):
 client.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=points))
def pt(box,i,x=0,y=0):
 return dict(id=i,x=box['x']+box['width']*(.5+.36*x),y=box['y']+box['height']*(.5+.36*y))
def bench(b,v,touch):
 w,h=(384,467) if touch else (2250,1308)
 p=b.new_page(viewport=dict(width=402 if touch else 2560,height=753 if touch else 1440),has_touch=touch,device_scale_factor=1)
 raw=game(v)
 assert sha(raw)==json.loads((D/'protocol.json').read_text())['games'][v]
 s=raw.replace('player.vx+=(ix*speed','window.applied=[ix,iy,boosting,speed,player.vx,player.vy];player.vx+=(ix*speed').replace('requestAnimationFrame(loop)','void 0').replace('function loop(t)',"""window.read63=()=>[+keys.has('ArrowRight')-keys.has('ArrowLeft')+joyVec.x,+keys.has('ArrowDown')-keys.has('ArrowUp')+joyVec.y,boosting];window.prep63=()=>{reset();ui.overlay.classList.add('hidden');running=true;useJoystick()};
 window.probe=()=>new Promise(resolve=>requestAnimationFrame(()=>{
  slimes.length=0;foods.length=0;player.x=W/2;player.y=H/2;
  update(1/60);
  const [x,y,z,s,u,v]=applied;
  const residual=Math.hypot(player.vx-u-(x*s-u)*.07,player.vy-v-(y*s-v)*.07);
  resolve([x,y,z,residual<1e-7]);
 }));
 window.pause63=setPaused;function loop(t)""")
 def route(r):
  if r.request.url=='http://localhost/':r.fulfill(content_type='text/html',body=f'<iframe width="{w}" height="{h}" src="/game"></iframe>')
  elif r.request.url=='http://localhost/game':r.fulfill(content_type='text/html; charset=utf-8',body=s)
  else:r.abort()
 p.route('**/*',route);p.goto('http://localhost/')
 f=p.frames[1];dims=f.evaluate('()=>{let c=document.querySelector("canvas");return [c.width,c.height,devicePixelRatio]}')
 assert dims==[w,h,1],dims
 f.evaluate('prep63()');f.evaluate("()=>{document.body.tabIndex=0; document.body.focus()}")
 c=p.context.new_cdp_session(p)
 j=f.locator('#joy').bounding_box();a=f.locator('#boost').bounding_box()
 events=[];prev=set()
 for i in range(100):
  angle=i*pi/4;dx,dy=(cos(angle),sin(angle)) if i%10!=9 else (0,0)
  boost=i%5 not in (3,4)
  start=time.perf_counter()
  if touch:
   points=[pt(j,1,dx,dy)]+([pt(a,2)] if boost else [])
   if i==0 or boost!=old:
    if i:send(c,[],'touchEnd')
    send(c,points,'touchStart')
   else:send(c,points,'touchMove')
   old=boost
  else:
   keys={k for k,on in zip(['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Space'],[dx>.3,dx<-.3,dy>.3,dy<-.3,boost]) if on}
   for key in prev-keys:p.keyboard.up(key)
   for key in keys-prev:p.keyboard.down(key)
   prev=keys
  for frame in (1,2):
   x,y,z,velocity=f.evaluate("probe()")
   ok=velocity and z==boost and (x*dx+y*dy>.9 if dx or dy else abs(x)+abs(y)<.1)
   if ok:break
  events.append([i,ok,round(1000*(time.perf_counter()-start),2),frame,velocity])
 if touch:send(c,[],'touchEnd')
 for key in prev:p.keyboard.up(key)
 released=f.evaluate('read63()')==[0,0,False]
 def interrupt(action):
  if touch:send(c,[pt(j,1,1,0),pt(a,2)],'touchStart')
  else:p.keyboard.down('ArrowRight');p.keyboard.down('Space')
  held=f.evaluate('read63()')
  f.evaluate(action)
  cleared=f.evaluate('read63()')==[0,0,False]
  if touch:send(c,[],'touchEnd')
  else:p.keyboard.up('ArrowRight');p.keyboard.up('Space')
  f.evaluate('pause63(false)')
  return held[0]>.9 and held[2] and cleared and f.evaluate('read63()')==[0,0,False]
 paused=interrupt("pause63(true)")
 blurred=interrupt("dispatchEvent(new Event('blur'))")
 p.close();ms=sorted(x[2] for x in events)
 return dict(v=v,touch=touch,dims=dims,received=sum(x[1] for x in events),released=released,pause=paused,blur=blurred,p50=ms[49],p95=ms[94],events=events)
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
  rows=[]
  for v in V:
   for m in [True,False]:
    r=bench(b,v,m);rows.append(r);print(v,m,r['received'],r['released'],r['pause'],r['blur'],flush=True)
  (D/'physics-adopt.json').write_text(json.dumps(rows))
  (D/'adopt-summary.json').write_text(json.dumps([{k:v for k,v in r.items() if k!='events'} for r in rows],indent=2))
  b.close()
