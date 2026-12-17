"""Second pass. Diagnostic wall-clock input comparison. Never submit a score."""
from inputs import *
import sys
from pathlib import Path
from run import load
def trial(b,v,kind,seed,duration,arm='base'):
 m=kind!='wide';touch=kind in ['serial','batch']
 w,h=(384,467) if m else (2250,1308)
 p=b.new_page(viewport=dict(width=402 if m else 2560,height=753 if m else 1440),has_touch=touch,device_scale_factor=1,locale='zh-TW')
 raw=game(v);assert sha(raw)==json.loads((D/'protocol.json').read_text())['games'][v]
 engine=(D/'engine.js').read_text().replace('state63=seed;startGame();','state63=seed;useJoystick();startGame();')
 src=raw.replace('function loop(t)',engine+'\nfunction loop(t)')
 src=src.replace('function draw(){','function draw(){window.paints=(window.paints||0)+1;').replace('player.vx+=(ix*speed','window.steps63.push([performance.now(),ix,iy,boosting]);player.vx+=(ix*speed').replace('window.lab={','window.steps63=[];window.lab={')
 ctl=load().replace('ctx.drawImage(source, 0, 0, w, h)','void 0').replace('ctx.getImageData(0, 0, w, h)','source.image')
 assert 'source.image' in ctl
 src=src.replace('update(dt);frameSkip++',f'update(dt);if(!window.snapshot63 && (elapsed>={duration} || gameEnding))window.snapshot63=lab.score();frameSkip++')
 src=src.replace('window.steps63=[];', 'window.steps63=[];window.released63=()=>!keys.size&&!boosting&&!drag&&!joyVec.x&&!joyVec.y;')
 assert 'snapshot63' in src
 def route(r):
  if r.request.url=='http://localhost/':r.fulfill(content_type='text/html; charset=utf-8',body=f'<body style="margin:0"><iframe style="border:none" width="{w}" height="{h}" src="/game"></iframe><script>'+''+'</script>')
  elif r.request.url=='http://localhost/game':r.fulfill(content_type='text/html; charset=utf-8',body=src)
  else:r.abort()
 p.route('**/*',route);p.goto('http://localhost/')
 f=p.frames[1];c=p.context.new_cdp_session(p)
 p.evaluate("""([v,a])=>{window.variant=a;window.frames63=0;function tick(){window.frames63++;requestAnimationFrame(tick)}tick()}""",[v,arm])
 p.evaluate((D/"relay.js").read_text(),[ctl,v,arm])
 f.evaluate("n=>{document.body.tabIndex=0;document.body.focus();lab.begin(n)}",seed)
 start=time.perf_counter()
 assert f.evaluate('()=>{let c=document.querySelector("canvas");return [c.width,c.height,devicePixelRatio]}')==[w,h,1]
 j=f.locator('#joy').bounding_box();a=f.locator('#boost').bounding_box()
 prev=set();active=False;events=[];captures=[]
 while True:
  t=time.perf_counter()
  if t-start>duration*3:raise TimeoutError('slow host')
  score=f.evaluate('window.snapshot63||lab.score()')
  if score['elapsed']>=duration or score['end']!='cutoff':break
  x,y,discard,paint,started,computed,capture=p.evaluate('moving=>decide63(moving)',active)
  go=bool(x or y)
  if touch:
   pts=[pt(j,1,x,y),pt(a,2)]
   if go and not active:
    if kind=='serial':send(c,pts[:1],'touchStart')
    send(c,pts,'touchStart')
   elif go:
    if kind=='serial':send(c,pts[:1],'touchMove')
    else:send(c,pts,'touchMove')
   elif active:send(c,[],'touchEnd')
  else:
   keys={k for k,on in zip(['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Space'],[x>.25,x<-.25,y>.25,y<-.25,go]) if on}
   for key in sorted(prev-keys):p.keyboard.up(key)
   for key in sorted(keys-prev):p.keyboard.down(key)
   prev=keys
  active=go
  dt=time.perf_counter()-t
  captures.append(round(capture,3))
  events.append([score['elapsed'],x,y,round(dt*1000,2),discard,paint,started,round(computed,3)])
  time.sleep(max(0,.1-dt))
 wall=time.perf_counter()-start
 if touch and active:send(c,[],'touchEnd')
 for k in prev:p.keyboard.up(k)
 fps=p.evaluate('frames63')/wall
 steps,paints,clear=f.evaluate('''()=>[steps63,paints,released63()]''')
 p.close()
 from math import hypot
 delays=[];mismatch=0
 for i,e in enumerate(events):
  _,x,y,_,_,_,startAt,cost=e
  if not touch:
   x,y=(int(x>.25)-int(x<-.25)),(int(y>.25)-int(y<-.25))
  endAt=events[i+1][6]+events[i+1][7] if i+1<len(events) else startAt+cost+100
  applied=None
  for ft,dx,dy,z in steps:
   if ft<startAt+cost:continue
   if ft>=endAt:break
   if z==bool(x or y) and (dx*x+dy*y>.9*hypot(x,y) if x or y else hypot(dx,dy)<.1):
    applied=round(ft-startAt,2);delays.append(applied);break
  e.extend([applied,captures[i]])
  if applied is None:mismatch+=1
 delays.sort()
 assert len(events)>0
 observed=dict(released=clear,capture95=sorted(captures)[int(.95*len(captures))],paintFPS=paints/wall,repeat=sum(a[5]==b[5] for a,b in zip(events,events[1:]))/max(1,len(events)-1),unmatched=mismatch/len(events),apply95=delays[int(.95*len(delays))] if delays else None,compute95=sorted(e[7] for e in events)[int(.95*len(events))],browser=b.version)
 lag=sorted(x[3] for x in events)
 return dict(v=v,kind=kind,arm=arm,seconds=score['elapsed'],size=score['size'],end=score['end'],wall=wall,ratio=score['elapsed']/wall,fps=fps,p95=lag[int(.95*len(lag))],late=sum(x[4] or x[3]>200 for x in events)/len(events),events=events,**observed)
if __name__=='__main__':
 pilot=sys.argv[1]=='pilot'
 assert pilot or sys.argv[1]=='pairs'
 keys=json.loads(Path(os.environ['PRIVATE_SPLITS']).read_text())
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
  if not pilot:
   rows=json.loads((D/'adopt-summary.json').read_text())
   assert len(rows)==8 and all(x['received']>=99 and x['pause'] and x['blur'] and x['released'] for x in rows)
  for i in range(1 if pilot else 4):
   for v in V[:1 if pilot else 2]:
    kinds=['wide','narrow','serial','batch']
    for route in kinds[i:]+kinds[:i]:
     row=trial(b,v,route,keys[sys.argv[1]]+i,5 if pilot else 60)
     row['block']=i
     print(json.dumps(row),flush=True)
     # Keep the full rotated block, including slow trials. No automatic freeze.
  b.close()
