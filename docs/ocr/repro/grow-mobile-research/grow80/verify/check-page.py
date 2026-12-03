"""Check both published-page and trusted-runner inputs. Diagnostic starts only."""
import argparse
from contextlib import contextmanager
import json
from pathlib import Path
import time

from playwright.sync_api import sync_playwright

from run import (ORIGIN, START_GATE, VIEWPORT, VERSIONS, browser_lock,
                 install_routes, load_sources, prepared, sha, stop)

AUDIT = """() => {
  const d = game.contentDocument;
  const observation = {downs:{joy:0,boost:0},ups:{joy:0,boost:0},trusted:0,untrusted:0,
    keyboard:0,held:[],maxSimultaneous:0};
  const held = new Map();
  d.addEventListener('keydown', () => observation.keyboard++);
  for (const name of ['pointerdown','pointerup','pointercancel']) {
    d.addEventListener(name, event => {
      const target = event.target.closest?.('#joy,#boost')?.id;
      if (!target) return;
      if (event.isTrusted) observation.trusted++; else observation.untrusted++;
      if (name==='pointerdown') {observation.downs[target]++;held.set(event.pointerId,target);}
      else {observation.ups[target]++;held.delete(event.pointerId);}
      observation.held=[...held.values()].sort();
      observation.maxSimultaneous=Math.max(observation.maxSimultaneous,held.size);
    }, true);
  }
  game.contentWindow.readPageAudit=()=>({
    ...observation,
    nub:d.getElementById('nub').style.transform,
    tilt:d.getElementById('tiltToggle').getAttribute('aria-pressed')
  });
}"""

@contextmanager
def native_page(browser, candidate, games, version):
    ctx = browser.new_context(viewport=VIEWPORT, is_mobile=True, has_touch=True, device_scale_factor=1,
                              locale='zh-TW', service_workers='block')
    try:
        install_routes(ctx, '/ocr4', candidate, games)
        page = ctx.new_page()
        page.add_init_script(START_GATE)
        url = ORIGIN + '/ocr4?game=' + version
        response = page.goto(url)
        assert response.status == 200 and sha(response.body()) == sha(candidate)
        page.wait_for_function("() => !go.disabled")
        assert page.evaluate("() => game.contentDocument.URL") == ORIGIN + '/' + version + '?ocr-practice=1'
        yield page, None, None
    finally:
        ctx.close()


def probe(browser, candidate, games, strategy, pin, version, trusted):
    context = prepared(browser, candidate, games, pin, version, strategy) if trusted else native_page(browser, candidate, games, version)
    with context as (page, touch, ready):
        page.evaluate(AUDIT)
        page.evaluate("() => {game.contentWindow.__mobileStartGate.arm();go.click()}")
        assert page.evaluate("game.contentWindow.__mobileStartGate.state()") == {'accepted':1,'blocked':0}
        snapshots = []
        end = time.monotonic() + 2
        while time.monotonic() < end:
            if touch:
                touch.pump()
            snapshots.append(page.evaluate("() => ({status:ocrLabStatus(),controls:game.contentWindow.readPageAudit()})"))
            page.wait_for_timeout(25)
        if touch:
            release = stop(page, touch, cancel=False, serial=ready['serial'])
            assert release['releaseVerified'], release
        else:
            page.locator('#stop').evaluate('e => e.click()')
        final = page.evaluate("() => ({status:ocrLabStatus(),controls:game.contentWindow.readPageAudit()})")
        moved = any(v['controls']['nub'] not in ('','translate(0px, 0px)','translate(0px)') and v['status']['active'] for v in snapshots)
        c = final['controls']
        assert moved and c['downs']['joy'] and c['downs']['boost'] and c['maxSimultaneous']==2, final
        assert c['keyboard']==0 and c['held']==[] and not final['status']['active'] and final['status']['held']==[], final
        assert not c['untrusted' if trusted else 'trusted'] and c['trusted' if trusted else 'untrusted'], c
        return {'type':'page-operation-diagnostic','edition':version,'strategy':strategy,
                'candidateSha256':pin,'input':final['status']['input'],'result':'pass',
                'starts':1,'released':True,'controls':c}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candidate',type=Path,required=True)
    parser.add_argument('--sha256',required=True)
    parser.add_argument('--game-root',type=Path,required=True)
    parser.add_argument('--chromium',required=True)
    args=parser.parse_args()
    candidate,games,strategy=load_sources(args)
    with browser_lock(None),sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium)
        try:
            for version in VERSIONS:
                for trusted in (False,True):
                    print(json.dumps({'event':'diagnostic-intent','version':version,'trusted':trusted}), flush=True)
                    print(json.dumps(probe(browser,candidate,games,strategy,args.sha256,version,trusted)), flush=True)
        finally:
            browser.close()

if __name__=='__main__':
    main()
