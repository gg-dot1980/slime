"""Private, paired viewport diagnostic using the frozen Grow59 and native touch."""
import argparse
import base64
import json
import os
from pathlib import Path
import sys
import time

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
WORK = HERE.parents[1]
FREEZE = WORK / 'private/mobile-candidate59/freeze.json'
CANDIDATE = FREEZE.with_name('ocr-grow59.html')
GAMES = WORK / 'mobile-continuation/grow-repo/src'
CHROME = WORK.parent / 'browser/chrome-headless-shell-linux64/chrome-headless-shell'
EDITION = 'v2.22'


def write(path, data):
    with path.open('x') as stream:
        json.dump(data, stream, ensure_ascii=False, indent=2)


def configure_geometry(formal):
    install_routes = formal.install_routes

    def routes(context, path, candidate, games):
        install_routes(context, path, candidate, games)
        context.add_init_script("""
          if (window === top) document.addEventListener('DOMContentLoaded', () => {
            const s = document.createElement('style');
            s.textContent = '.layout{padding:0!important}.stage{border:0!important;' +
            'border-radius:0!important;min-height:0!important}.stage iframe{' +
            'width:402px!important;height:618px!important;max-height:none!important}';
            document.head.append(s);
          }, {once:true});
        """)

    formal.install_routes = routes
    formal.VIEWPORT = {'width':402, 'height':753}
    formal.CANVAS = [402, 618]


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    parser.add_argument('--preflight', action='store_true')
    parser.add_argument('--candidate', type=Path, default=CANDIDATE)
    parser.add_argument('--runner', type=Path, default=FREEZE.parent/'runner')
    parser.add_argument('--game-root', type=Path, default=GAMES)
    parser.add_argument('--chrome', type=Path, default=CHROME)
    parser.add_argument('--reference-frame', nargs=2, action='append', default=[],
                        metavar=('PNG', 'HUD_SIZE'))
    cli = parser.parse_args()
    if cli.reference_frame and not cli.preflight:
        parser.error('--reference-frame requires --preflight')
    sys.path.insert(0, str(cli.runner.resolve()))
    import run as formal
    from mobile_ledger import browser_lock

    pin = json.loads(cli.candidate.with_name('freeze.json').read_text())['candidateSha256']
    args = argparse.Namespace(command='run', sha256=pin, candidate=cli.candidate, game_root=cli.game_root)
    candidate, games = formal.load_sources(args)
    html = candidate.decode()
    detector = html[html.index('function clippedCenter49('):html.index('function detectMinimap(')]
    detector += html[html.index('function hasSlimeLabel('):html.index('function highlightRadius(')]
    measure = (HERE / 'paired.js').read_text()
    configure_geometry(formal)
    with browser_lock(), sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=str(cli.chrome), headless=True)
        try:
            with formal.prepared(browser, candidate, games, pin, EDITION) as (page, touch, ready):
                page.evaluate('() => {' + detector + measure + '\n}')
                page.evaluate('() => viewportPair(90)')
                if cli.preflight:
                    page.evaluate('() => viewportPairSelfTest()')
                    reference_counts = []
                    for filename, size in cli.reference_frame:
                        png = base64.b64encode(Path(filename).read_bytes()).decode()
                        pair = page.evaluate('arg => viewportPairReference(arg)',
                                             {'png':png,'size':int(size)})
                        reference_counts.append({k:len(pair[k]) for k in
                                                 ('wide','narrow','clippedByCrop')})
                    print(json.dumps({'canvas':ready['canvas'], 'touch':ready['maxTouchPoints'],
                                      'starts':ready['startGate']['accepted'], 'probe':'ok',
                                      'referenceCounts':reference_counts}))
                    return
                cli.output.mkdir(mode=0o700)
                write(cli.output/'start-intent.json', {'sha256':pin, 'edition':EDITION,
                      'geometry':ready['canvas'], 'official':False,'limit':1})
                transition = page.evaluate("""() => {
                  const w=document.querySelector('#game').contentWindow;
                  w.__mobileStartGate.arm(); document.getElementById('go').click();
                  return {active:ocrLabStatus().active, gate:w.__mobileStartGate.state()};
                }""")
                write(cli.output/'started.json',transition)
                started = time.monotonic()
                next_probe = started
                last = ready
                reason = 'interrupted'
                error = None
                try:
                    assert transition == {'active':True,'gate':{'accepted':1,'blocked':0}}
                    with (cli.output/'pairs.jsonl').open('x', buffering=1) as stream:
                        while True:
                            last=page.evaluate(formal.SNAPSHOT)
                            formal.check_view(last,ready['url'],EDITION)
                            assert last['startGate']=={'accepted':1,'blocked':0}
                            outcome=formal.classify(last)
                            if outcome:
                                reason=outcome[0]
                                break
                            remaining=formal.clock(last['remaining'])
                            if last['ending']:
                                touch.release()
                            elif last['active'] and not last['overlay'] and not last['paused']:
                                if remaining is not None and remaining<=150:
                                    reason='diagnostic-cutoff'
                                    break
                                touch.pump()
                                if time.monotonic()>=next_probe and last['size'] is not None:
                                    pair=page.evaluate('size => viewportPair(size)',last['size'])
                                    pair['remaining']=remaining
                                    stream.write(json.dumps(pair,separators=(',', ':'))+'\n')
                                    next_probe=time.monotonic()+.20
                            else:
                                raise RuntimeError('Visible controller lifecycle changed')
                            if time.monotonic()-started>205:
                                raise RuntimeError('Watchdog expired')
                            page.wait_for_timeout(14)
                except BaseException as exc:
                    error=repr(exc)
                    raise
                finally:
                    release=formal.stop(page,touch,cancel=error is not None,serial=ready['serial'])
                    write(cli.output/'result.json',{'reason':reason, 'error':error,'last':last,
                          'release':release,'touchVerified':formal.controls_verified(release['touch']),
                          'elapsed':round(time.monotonic()-started,2)})
        finally:
            browser.close()


if __name__ == '__main__':
    main()
