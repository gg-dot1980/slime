"""Measure two real Chromium contacts under the candidate transport using synthetic controls."""
import argparse
import json
from pathlib import Path
from time import monotonic
from playwright.sync_api import sync_playwright
from touch import TouchAdapter

HERE = Path(__file__).resolve().parent
FIXTURE = """<meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0}button{position:absolute;top:120px;width:90px;height:90px;touch-action:none}
#joy{left:16px}#boost{left:244px}#nub{pointer-events:none}</style>
<button id="joy"><span id="nub">joy</span></button><button id="boost">boost</button><script>
window.ends=[];
for (const ctrl of [joy,boost]) {
 const move = e => { if(ctrl!==joy) return;
  const r=joy.getBoundingClientRect();nub.style.transform='translate('+(e.clientX-r.left-r.width/2)+'px,'+(e.clientY-r.top-r.height/2)+'px)'; };
 ctrl.onpointerdown=e=>{ctrl.setPointerCapture(e.pointerId);move(e)};
 ctrl.onpointermove=move;
 ctrl.onpointerup=ctrl.onpointercancel=e=>{
  if(ctrl===joy)nub.style.transform='none';
  window.ends.push({name:ctrl.id,trusted:e.isTrusted,at:performance.timeOrigin+performance.now()});
 };
}</script>"""
FRAME = """<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0}iframe{width:384px;height:467px;border:0}</style><iframe id="game" src="/controls"></iframe>"""
INIT = """() => {
window.guard=createPursuitGuard(()=>performance.now(),setTimeout,clearTimeout,(x,y,b,end)=>{
 game.contentWindow.__growTouchBridge.analog(x,y,b,end===null?null:performance.timeOrigin+end);
});
}"""
def run(browser):
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=str(browser), args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            page = chromium.new_page(viewport={'width':402,'height':753}, has_touch=True, is_mobile=True, device_scale_factor=1)
            page.route('http://fixture.local/**',lambda route:route.fulfill(content_type='text/html',
                       body=FIXTURE if route.request.url.endswith('/controls') else FRAME))
            touch = TouchAdapter(page)
            page.goto('http://fixture.local/')
            page.add_script_tag(path=HERE/'pursuit-expiry.js')
            page.evaluate(INIT)
            margins={}
            for mode in ('page-guard','receiver-only'):
                end=page.evaluate("""mode => {
                  const end=performance.now()+850, epoch=performance.timeOrigin+end;
                  if(mode==='page-guard')guard.submit({x:.6,y:.8,boost:true,active:true,uncertainUntil:end});
                  else game.contentWindow.__growTouchBridge.analog(.6,.8,true,epoch);
                  return epoch;
                }""", mode)
                touch.pump()
                assert touch.summary()['activeContacts']==['boost','joy']
                limit=monotonic()+3
                while touch.summary()['activeContacts'] and monotonic()<limit:
                    page.wait_for_timeout(12)
                    touch.pump()
                state=touch.summary()
                assert not state['activeContacts'] and state['receiver']['overdueHolds']==0
                ends=page.evaluate("() => game.contentWindow.ends.slice(-2)")
                assert sorted(p['name'] for p in ends)==['boost','joy'] and all(p['trusted'] for p in ends)
                margins[mode]=round(end-max(p['at'] for p in ends),1)
                assert margins[mode]>0
            before=touch.summary()['dispatched']['touchStart']
            page.evaluate("""() => { const past=performance.now()-1;
              guard.submit({x:1,y:0,boost:true,active:true,uncertainUntil:past});
              game.contentWindow.__growTouchBridge.analog(1,0,true,performance.timeOrigin+past); }""")
            touch.pump(); touch.release()
            state=touch.summary()
            assert state['dispatched']['touchStart']==before and state['receiver']['droppedExpired']>0
            assert not state['receiver']['active'] and state['receiver']['maxSimultaneous']==2
            print(json.dumps({'releaseBeforeDeadlineMs':margins,'maxSimultaneous':2,'overdueHolds':0,
                              'expiredNewContacts':0,'gameStarts':0}))
        finally:
            chromium.close()
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--chromium',required=True,type=Path)
    run(p.parse_args().chromium)
