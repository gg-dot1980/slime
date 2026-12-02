"""Smoke test player-recorded CSS geometry and trusted touch, outside scored games."""
import hashlib
import json
from pathlib import Path
import sys
import time
from playwright.sync_api import sync_playwright

here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'grow60/runner'))
import run
import touch

def smoke(binary, game_root, full=False):
    candidate=(here/'ocr-grow70.html').read_bytes()
    freeze=json.loads((here/'freeze.json').read_text())
    assert hashlib.sha256(candidate).hexdigest()==freeze['candidateSha256']
    games={ed:(game_root/path).read_bytes() for ed,path in run.GAME_FILES.items()}
    for ed,source in games.items():
        assert hashlib.sha256(source).hexdigest()==freeze['originalGames'][ed]['sha256']
    # CDP touch coordinates and getBoundingClientRect are both in CSS pixels at zoom 1.
    assert 'devicePixelRatio !== 1 || win.devicePixelRatio !== 1' in touch.GEOMETRY
    touch.GEOMETRY=touch.GEOMETRY.replace('devicePixelRatio !== 1 || win.devicePixelRatio !== 1',
                                         'devicePixelRatio !== 3 || win.devicePixelRatio !== 3')
    results={}
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=str(binary),args=['--no-sandbox'])
        for ed in games:
            with browser.new_context(viewport={'width':420,'height':997},device_scale_factor=3,
                                     is_mobile=True,has_touch=True,locale='zh-TW') as ctx:
                run.install_routes(ctx,'/candidate',candidate,games)
                page=ctx.new_page()
                page.add_init_script(script=run.START_GATE)
                adapter=touch.TouchAdapter(page)
                page.goto(run.ORIGIN+'/candidate?lab=mobile')
                page.wait_for_function("() => !document.querySelector('#go').disabled")
                page.select_option('#gameChoice','/'+ed)
                page.wait_for_function("ed=>document.querySelector('#game').contentDocument.URL.endsWith('/'+ed) && !document.querySelector('#go').disabled",arg=ed)
                page.locator('#game').scroll_into_view_if_needed()
                snap=page.evaluate(run.SNAPSHOT)
                assert snap['css']==[402,618] and snap['canvas']==[503,773] and snap['gameDpr']==3 and snap['coarse'],snap
                page.evaluate("""() => {window.phoneFrames=[];window.phoneCounts={mask:0,target:0,post60:0};window.ocrTestRecord=r=>{window.phoneFrames.push(!!r.map?.mobilePursuit70);window.phoneCounts.mask+=r.objects.filter(o=>Number.isFinite(o.maskUpper70)).length;window.phoneCounts.target+=Number.isFinite(r.planOutput?.target?.maskUpper70);window.phoneCounts.post60+=r.hud>=60;};
                  document.querySelector('#game').contentWindow.__mobileStartGate.arm();document.querySelector('#go').click();}""")
                outcome=elapsed=None
                start=time.monotonic()
                while True:
                    status=page.evaluate(run.SNAPSHOT)
                    assert status['css']==snap['css'] and status['canvas']==snap['canvas']
                    assert status['startGate']=={'accepted':1,'blocked':0}
                    outcome,elapsed=run.classify(status) or (None,None)
                    if outcome: break
                    if status['ending']: adapter.release()
                    else:
                        assert status['active'] and not status['overlay'] and not status['paused']
                        adapter.pump()
                    if not full and page.evaluate('window.phoneFrames.filter(Boolean).length')>=4:break
                    assert time.monotonic()-start<240
                    page.wait_for_timeout(16)
                end=run.stop(page,adapter,False,snap['serial'])
                summary=end['touch']
                frames=page.evaluate('window.phoneFrames.filter(Boolean).length')
                assert frames>=4 and end['releaseVerified'] and summary['receiver']['downs']['joy']>0
                results[ed]=dict(css=snap['css'],buffer=snap['canvas'],dpr=3,frames=frames,
                                 joystickDown=summary['receiver']['downs']['joy'],release=True)
                if full:
                    results[ed].update(outcome=outcome,elapsedGameSeconds=elapsed,finalSize=status['size'],
                                       **page.evaluate('window.phoneCounts'))
        browser.close()
    return results

if __name__=='__main__':
    with run.browser_lock():
        print(json.dumps(smoke(Path(sys.argv[1]).resolve(),Path(sys.argv[2]),'--games' in sys.argv[3:]),indent=2))
