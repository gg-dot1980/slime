"""Warm the baseline on the same seed. Inspect pre-guard direction on its actual chosen path."""
from run import D,game,sha,load,json,asyncio,Path,os,sys,async_playwright
from collect import observe,touch
from aggregate import write
import csv
async def main(folder):
 rows=list(csv.DictReader((D/'event-index.csv').open()))
 assert len(rows)==24
 sem=asyncio.Semaphore(int(os.getenv('PAGES','4')))
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
  async def once(row):
   async with sem:
    v=row['version'];m=row['view']=='M';k=int(row['block'])
    record=json.loads((Path(folder)/f"baseline-{v}-{row['view']}-{k}-0.json").read_text())
    assert record['browser']==b.version and row['arm']=='base'
    ref=record['results'][0]
    seed=json.loads(Path(os.environ['PRIVATE_SPLITS']).read_text())['baseline']+k
    src=game(v).replace('requestAnimationFrame(loop)','void 0').replace('function loop(t)',(D/'engine.js').read_text()+'\nfunction loop(t)')
    src,runner=observe(src,(D/'diagnostic.js').read_text())
    if m:src,runner=touch(src,runner)
    a=load().replace("if(window.variant==='off')return plan;","window.before63=[plan.x,plan.y];if(window.variant==='off')return plan;")
    runner=runner.replace("let samples=[]","let check=[],samples=[]").replace("w.observe63(i,", """if(i/10>=FROM && i/10<=TO){
      const changed=window.before63[0]!==d.x||window.before63[1]!==d.y;
      check.push([+changed,+!!d.shield,+!!d.escaping,+!!d.target?.npc,(window.seenObjects||[]).filter(o=>o.npc&&o.clipped).length]);
    }
    w.observe63(i,""".replace('FROM',row['fromSec']).replace('TO',row['toSec'])).replace('return {observer:', 'return {check,observer:')
    w,h=(384,467) if m else (2250,1308)
    p=await b.new_page(viewport={'width':402 if m else w,'height':753 if m else h},has_touch=m,locale='zh-TW')
    async def route(r):
     if r.request.url=='http://localhost/':await r.fulfill(content_type='text/html',body=f'<body style="margin:0"><iframe style="border:none" width="{w}" height="{h}" src="/game"></iframe><script>'+a+'</script>')
     elif r.request.url=='http://localhost/game':await r.fulfill(content_type='text/html; charset=utf-8',body=src)
     else:await r.abort()
    await p.route('**/*',route);await p.goto('http://localhost/')
    x=await p.evaluate(runner,dict(version=v,seed=seed,seconds=150,at=0,arm='base',tape=None,lags=[]))
    await p.close()
    assert x['check'] and sha(json.dumps([x['trace'],x['moves']]))==ref['hash'],row
    changes,shield,escape,target,clips=map(sum,zip(*x['check']))
    print(v,row['view'],k,row['outcome'],changes,flush=True)
    return dict(**row,matched=True,samples=len(x['check']),turnChanges=changes,shield=shield,escaping=escape,npcTarget=target,clippedObservations=clips)
  result=await asyncio.gather(*[once(r) for r in rows])
  write('shadow.csv',result)
  await b.close()
if __name__=='__main__':asyncio.run(main(sys.argv[1]))
