"""Diagnostic wall-clock input comparison. Never submit a score."""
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
 def route(r):
  if r.request.url=='http://localhost/':r.fulfill(content_type='text/html; charset=utf-8',body=f'<body style="margin:0"><iframe style="border:none" width="{w}" height="{h}" src="/game"></iframe><script>'+load()+'</script>')
  elif r.request.url=='http://localhost/game':r.fulfill(content_type='text/html; charset=utf-8',body=src)
  else:r.abort()
 p.route('**/*',route);p.goto('http://localhost/')
 f=p.frames[1];c=p.context.new_cdp_session(p)
 p.evaluate("""([v,a])=>{ClaudeFin.reset(v);window.variant=a;window.frames63=0;function tick(){window.frames63++;requestAnimationFrame(tick)}tick()}""",[v,arm])
 f.evaluate("n=>{document.body.tabIndex=0;document.body.focus();lab.begin(n)}",seed)
 start=time.perf_counter()
 assert f.evaluate('()=>{let c=document.querySelector("canvas");return [c.width,c.height,devicePixelRatio]}')==[w,h,1]
 j=f.locator('#joy').bounding_box();a=f.locator('#boost').bounding_box()
 prev=set();active=False;events=[]
 while True:
  t=time.perf_counter()
  if t-start>duration*3:raise TimeoutError('slow host')
  score=f.evaluate('lab.score()')
  if score['elapsed']>=duration or score['end']!='cutoff':break
  x,y,discard=p.evaluate("""moving=>{
    const doc=document.querySelector('iframe').contentDocument;
    const d=ClaudeFin.step({canvas:doc.querySelector('canvas'),hud:+doc.getElementById('size').textContent,mixText:doc.getElementById('mix').textContent,doc,now:performance.now(),moving});
    return !d||d.discard||d.mapStatus==='lost'?[0,0,!!d?.discard]:[d.x||0,d.y||0,false]
  }""",active)
  go=bool(x or y)
  if touch:
   pts=[pt(j,1,x,y),pt(a,2)]
   if go and not active:
    if kind=='serial':send(c,pts[:1],'touchStart')
    send(c,pts,'touchStart')
   elif go:send(c,pts,'touchMove')
   elif active:send(c,[],'touchEnd')
  else:
   keys={k for k,on in zip(['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Space'],[x>.25,x<-.25,y>.25,y<-.25,go]) if on}
   for key in sorted(prev-keys):p.keyboard.up(key)
   for key in sorted(keys-prev):p.keyboard.down(key)
   prev=keys
  active=go
  dt=time.perf_counter()-t
  events.append([score['elapsed'],x,y,round(dt*1000,2),discard])
  time.sleep(max(0,.1-dt))
 wall=time.perf_counter()-start
 if touch and active:send(c,[],'touchEnd')
 for k in prev:p.keyboard.up(k)
 fps=p.evaluate('frames63')/wall;p.close()
 lag=sorted(x[3] for x in events)
 return dict(v=v,kind=kind,arm=arm,seconds=score['elapsed'],size=score['size'],end=score['end'],wall=wall,ratio=score['elapsed']/wall,fps=fps,p95=lag[int(.95*len(lag))],late=sum(x[4] or x[3]>200 for x in events)/len(events),events=events)
if __name__=='__main__':
 pilot=sys.argv[1]=='pilot'
 assert pilot or sys.argv[1]=='pairs'
 keys=json.loads(Path(os.environ['PRIVATE_SPLITS']).read_text())
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
  for i in range(1 if pilot else 4):
   for v in V[:1 if pilot else 2]:
    kinds=['wide','narrow','serial','batch']
    for route in kinds[i:]+kinds[:i]:
     row=trial(b,v,route,keys[sys.argv[1]]+i,5 if pilot else 60)
     row['block']=i
     print(json.dumps(row),flush=True)
     if not pilot and (row['ratio']<.9 or row['late']>.01):sys.exit('Performance gate failed. Diagnose before continuing.')
  b.close()
