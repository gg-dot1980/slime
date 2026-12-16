import os
from fast import attach
mobile=os.getenv("MOBILE")=="1"
import asyncio,sys,time,json
from playwright.async_api import async_playwright
async def trial(browser,v,i,sem):
 async with sem:
  p=await browser.new_page(has_touch=mobile,is_mobile=mobile,viewport={'width':402,'height':753} if mobile else {'width':2560,'height':1440},locale='zh-TW',reduced_motion='reduce')
  if mobile:await attach(p)
  p.on('pageerror',lambda e:print('error',str(e)[:160],flush=True))
  await p.goto('http://127.0.0.1:4174/ocr-a63m')
  await p.select_option('#edition',v)
  await p.click('#start')
  f=p.frame_locator('#game')
  await f.locator('#overlay.hidden').wait_for(state='attached')
  dim=await f.locator('canvas').evaluate('c=>[c.width,c.height]')
  assert dim==([384,467] if mobile else [2250,1308]),dim
  print(v,i,dim,flush=True)
  t=time.time();steps=[]
  while True:
   d=await p.evaluate("""()=>{let doc=document.querySelector('iframe').contentDocument,q=id=>doc.getElementById(id);return [q('time').textContent,q('size').textContent,q('eaten').textContent,document.querySelector('#action').textContent,q('overlay').classList.contains('hidden')?'':q('title').textContent,q('description').innerText,({...window.claudeFinStats,delivery:doc.defaultView.delivery})]}""")
   clock,size,eaten,action,end,desc,stats=d
   if len(steps)==0 or time.time()-steps[-1][0]>14:
    steps.append([time.time(),clock,size,action]);print(v,i,clock,size,action,stats,flush=True)
   if end or clock<'02:30' or time.time()-t>400:break
   await asyncio.sleep(.4)
  row=dict(version=v,trial=i,canvas=dim,clock=clock,hud=size,eaten=eaten,settlement=end or 'cutoff',description=desc if end else '',stats=stats,steps=steps)
  with open(sys.argv[1]+'.jsonl','a') as out:print(json.dumps(row,ensure_ascii=False),file=out)
  print('END',v,i,clock,size,end,flush=True)
  await p.close()
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'])
  sem=asyncio.Semaphore(int(sys.argv[3]))
  await asyncio.gather(*(trial(b,v,i,sem) for i in range(1,int(sys.argv[2])+1) for v in ['v2.22','v2.13']))
  await b.close()
asyncio.run(main())
