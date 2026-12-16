"""Chromium input bench. No game loop or server. Measure receipt by handlers."""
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
 s=raw.replace('requestAnimationFrame(loop)','void 0').replace('function loop(t)',"""window.read63=()=>[+keys.has('ArrowRight')-keys.has('ArrowLeft')+joyVec.x,+keys.has('ArrowDown')-keys.has('ArrowUp')+joyVec.y,boosting];window.prep63=()=>{ui.overlay.classList.add('hidden');running=true;useJoystick()};function loop(t)""")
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
  for frame in range(3):
   x,y,z=f.evaluate("read63()" if not frame else "new Promise(resolve=>requestAnimationFrame(()=>resolve(read63())))")
   ok=z==boost and (x*dx+y*dy>.9 if dx or dy else abs(x)+abs(y)<.1)
   if ok:break
  events.append([i,ok,round(1000*(time.perf_counter()-start),2),frame])
 if touch:send(c,[],'touchEnd')
 for key in prev:p.keyboard.up(key)
 released=f.evaluate('read63()')==[0,0,False]
 f.evaluate("dispatchEvent(new Event('blur'))")
 blurred=f.evaluate('read63()')==[0,0,False]
 p.close();ms=sorted(x[2] for x in events)
 return dict(v=v,touch=touch,dims=dims,received=sum(x[1] for x in events),released=released,blur=blurred,p50=ms[49],p95=ms[94],events=events)
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
  rows=[]
  for v in V:
   for m in [True,False]:
    r=bench(b,v,m);rows.append(r);print(v,m,r['received'],r['released'],flush=True)
  (D/'input-trace.json').write_text(json.dumps(rows))
  (D/'preflight.json').write_text(json.dumps([{k:v for k,v in r.items() if k!='events'} for r in rows],indent=2))
  b.close()
