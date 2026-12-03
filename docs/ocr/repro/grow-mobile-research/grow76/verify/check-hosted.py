"""Verify the research menu, exact production HTML/game bytes, practice CSP and joystick controls."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origin',required=True,help='Origin without a path')
    parser.add_argument('--chromium',required=True)
    args=parser.parse_args()
    origin=args.origin.rstrip('/')
    if urlsplit(origin).path:parser.error('Supply only the website origin')
    base=Path(__file__).resolve().parent.parent
    f=json.loads((base/'freeze.json').read_text())
    ident=f['strategyOption']; route='/ocr-all/'+f['candidate']
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium)
        try:
            ctx=browser.new_context(viewport={'width':402,'height':753},is_mobile=True,
                                    has_touch=True,device_scale_factor=1,locale='zh-TW')
            controller=ctx.request.get(origin+route)
            if controller.status!=200 or hashlib.sha256(controller.body()).hexdigest()!=f['candidateSha256']:
                raise ValueError('Published controller body differs from the frozen candidate')
            for edition,game in f['originalGames'].items():
                resp=ctx.request.get(origin+'/'+edition+'?ocr-practice=1')
                if resp.status!=200 or hashlib.sha256(resp.body()).hexdigest()!=game['sha256']:
                    raise ValueError('Published original game differs: '+edition)
                if "connect-src 'none'" not in resp.headers.get('content-security-policy',''):
                    raise ValueError('Missing practice-only fetch restriction: '+edition)
            pg=ctx.new_page();errors=[];ranks=[]
            pg.on('pageerror',lambda e:errors.append(str(e)))
            pg.goto(origin+'/ocr-grow')
            link=pg.locator('a[href="/ocr-all?release='+ident+'"]').first
            href=link.get_attribute('href',timeout=5000)
            pg.goto(origin+href)
            pg.on('response',lambda r:ranks.append(r.url) if '/api/' in r.url and not r.url.endswith('/api/versions') else None)
            for edition in f['supportedGameVersions']:
                pg.wait_for_function('!document.getElementById("run").disabled')
                if pg.locator('#gameChoice').input_value()!='/'+edition:
                    pg.locator('#gameChoice').select_option('/'+edition)
                pg.wait_for_function("""v => !document.getElementById('run').disabled &&
                  document.querySelector('#controllerFrame').contentDocument.querySelector('#game').contentDocument.URL.endsWith('/'+v+'?ocr-practice=1')""",arg=edition)
                actual=pg.evaluate("""() => {const w=controllerFrame.contentWindow;
                  return {path:w.location.pathname,strategy:w.ocrLabStatus().strategy,
                  version:w.ocrLabStatus().version,canvas:[w.game.contentDocument.querySelector('canvas').width,w.game.contentDocument.querySelector('canvas').height]};}""")
                if actual!={'path':route,'strategy':ident,'version':edition,'canvas':[384,467]}:
                    raise ValueError('Mounted release, edition or canvas mismatch: '+str(actual))
                pg.locator('#run').click()
                try:
                    pg.wait_for_function("""() => {const w=controllerFrame.contentWindow,s=w.ocrLabStatus(),d=w.game.contentDocument;
                      return s.active && (s.command.x || s.command.y) && d.getElementById('nub').style.transform &&
                        document.getElementById('status').dataset.state==='running';}""",timeout=8000)
                    observed=pg.evaluate("controllerFrame.contentWindow.ocrLabStatus().command")
                finally:
                    if pg.locator('#stop').is_enabled():pg.locator('#stop').click()
                pg.wait_for_function("""() => {const s=controllerFrame.contentWindow.ocrLabStatus();
                  return !s.active && !s.command.x && !s.command.y && !s.command.boost && !s.held.length;}""")
                print(json.dumps({'stage':'published-page-operation','edition':edition,'identity':actual,'command':observed,'released':True},ensure_ascii=False),flush=True)
            if errors or ranks:raise ValueError('Published page errors or unexpected online API responses: '+str([errors,ranks]))
            print(json.dumps({'candidateSha256':f['candidateSha256'],'browser':browser.version,'diagnosticStarts':2,'formalStarts':0,'pageErrors':[],'rankingResponses':[]}))
        finally:
            browser.close()
if __name__=='__main__':main()
