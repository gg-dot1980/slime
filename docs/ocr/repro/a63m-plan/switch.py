"""Isolated diagnostic. Run from repository root. Outputs only public summaries in the specified working directory."""
import os,sys,json,hashlib,asyncio,time,itertools,random
from pathlib import Path
from playwright.async_api import async_playwright
D=Path(__file__).resolve().parent
V=['v2.13','v2.22','v2.20','v2.21']
def game(v):return Path('src/game'+('' if v=='v2.22' else '-'+v)+'.html').read_text()
def sha(x):return hashlib.sha256(x.encode()).hexdigest()
def load(factorial=False):
 s=Path('src/ocr-a63m/index.html').read_text().split('<script>')[1].split('</script>')[0]
 anchor='const d = guard(decideFin('
 assert s.count(anchor)==1
 s=s.replace(anchor,"window.seenObjects=analysis.objects; const d = guard(decideFin(")
 s=s.replace('if(version===\'v2.22\' && r>=186)return plan;',"""if(window.variant==='off')return plan;
 if(version==='v2.22' && r>=186)return plan;""")
 s=s.replace('now-a.seen>490','now-a.seen>(window.variant==="memory"?750:490)').replace('margin=23+.055*speed','margin=(window.variant==="margin"?14:23)+.055*speed')
 if factorial:
  # Only matched, unclipped, non-map observations. Do not add objects.
  s=s.replace('window.seenObjects=analysis.objects;',"""
  if(['B','D'].includes(window.variant)){
    const pool=doc.defaultView.lab.visible();
    for (const o of analysis.objects){
      if(!o.npc||o.clipped||o.mapOnly)continue;
      const candidates=pool.filter(([x,y,r])=>Math.hypot(o.x-x,o.y-y)<Math.max(12,r*.45));
      if(candidates.length!==1)continue;
      const hit=candidates[0];pool.splice(pool.indexOf(hit),1);
      o.r=hit[2];o.isRed=o.r>=1.08*hud;
    }
  }
  window.seenObjects=analysis.objects;""")
 return s
async def main():
 stage=sys.argv[1];out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
 cfg=json.loads((D/'protocol.json').read_text())
 assert all(sha(game(v))==cfg['games'][v] for v in V)
 assert sha(Path('src/ocr-a63m/index.html').read_text())==cfg['controller']
 runner=(D/'diagnostic.js').read_text()
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
  sem=asyncio.Semaphore(int(os.getenv('PAGES','2')))
  async def group(v,m,k,at=0):
   async with sem:
    name=f"{stage}-{v}-{'M' if m else 'Q'}-{k}-{at}"
    fn=out/(name+'.json')
    if fn.exists():return
    w,h=(384,467) if m else (2250,1308)
    seed=json.loads(Path(os.environ['PRIVATE_SPLITS']).read_text())[stage]+k
    src=game(v).replace('requestAnimationFrame(loop)', 'void 0')
    src=src.replace('function loop(t)',(D/'engine.js').read_text()+'\nfunction loop(t)')
    a=load(stage=="factorial"); assert 'window.lab=' in src
    execute=runner
    if stage in ('coreBranch','stressBranch'):
     from variants import candidate
     a=candidate()
     execute=execute.replace('return {dims,samples','return {interventions:window.changes63||0,dims,samples')
    if stage in ('baseline','factorial'):
     from collect import observe
     src,execute=observe(src,runner)
    virtualTouch=m and stage in ('baseline','factorial','holdout','coreBranch','stressBranch')
    if virtualTouch:
     from collect import touch
     src,execute=touch(src,execute)
    lags=[]
    if stage=='factorial':
     records=[json.loads(line) for line in Path(os.environ['PAIRS']).read_text().splitlines()]
     matching=[r for r in records if r['v']==v and r['block']==k and r['kind']==(os.environ['TOUCH'] if m else 'wide')]
     assert len(matching)==1 and matching[0]['ratio']>=.9 and matching[0]['late']<=.01
     lags=[e[3] for e in matching[0]['events']]
     assert lags
    async def once(arm,tape=None):
     p=await b.new_page(viewport={'width':402 if virtualTouch else w,'height':753 if virtualTouch else h},has_touch=virtualTouch,locale='zh-TW')
     errors=[]
     p.on('pageerror',lambda err: errors.append(str(err)[:120]))
     async def route(r):
      path=r.request.url
      if path=='http://localhost/':await r.fulfill(content_type='text/html',body=f'<body style="margin:0"><iframe style="border:none" width="{w}" height="{h}" src="/game"></iframe><script>'+a+'</script>')
      elif path=='http://localhost/game':await r.fulfill(content_type='text/html; charset=utf-8',body=src)
      else:await r.abort()
     await p.route('**/*',route)
     await p.goto('http://localhost/')
     x=await p.evaluate(execute,dict(version=v,seed=seed,seconds=30 if stage=='check' else at+30 if at else 150,at=at,arm=arm,tape=tape,lags=lags))
     await p.close()
     assert not errors,errors[:2]
     assert x['dims']==[w,h],x['dims']
     return x
    results=[];prefix=None
    for arm in dict(coreBranch=['base','yield','large'],stressBranch=['base','yield','large'],check=['base','repeat','replay'],factorial=list('ABCD'),baseline=['base','off'],branch=['base','memory','margin'],holdout=['base',os.getenv('ARM','memory')])[stage]:
     x=await once(arm,moves if arm=='replay' else None)
     trace=x.pop('trace');actions=x.pop('moves');x.pop('measure')
     if not results:prefix=trace;moves=actions
     span=len(prefix) if stage=='check' else at*10
     same=trace[:span]==prefix[:span] and actions[:span]==moves[:span]
     results.append(dict(arm=arm,**x,steps=len(trace),prefix=same,hash=sha(json.dumps([trace,actions]))))
    record=dict(id=name,v=v,m=m,block=k,at=at,input="virtual-stick" if virtualTouch else "keyboard",results=results,browser=b.version)
    with fn.open('x') as f:json.dump(record,f,ensure_ascii=False)
    print(name,[(x['size'],x['prefix']) for x in results],flush=True)
  if stage in ('coreBranch','stressBranch'):jobs=[group(v,True,k,t) for k in range(8) for v in (V[:2] if stage=='coreBranch' else V[2:]) for t in [30,90]]
  elif stage=='factorial':jobs=[group(v,m,k) for k in range(4) for m in [True,False] for v in V[:2]]
  elif stage=='branch':jobs=[group(v,True,k,t) for k in range(8) for v in V[:2] for t in [30,90]]
  else:jobs=[group(v,m,k) for k in range(2 if stage=='check' else 6) for m in [True,False] for v in V]
  await asyncio.gather(*jobs)
  await b.close()
if __name__=='__main__':asyncio.run(main())
