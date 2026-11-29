#!/usr/bin/env python3
"""End-to-end check for /record + /api/recordings.

Plays one real game per version in headless Chromium until the game itself ends
(clear / timeout / eaten), plus one mobile-joystick run and one aborted run, then
verifies the stored recordings through the same read API the analysis page uses.

  npm run build && node scripts/record-dev-server.mjs --port 4180 &
  python3 scripts/check-recorder.py --base http://localhost:4180 [--versions v2.13,v2.22]

Prints a JSON summary (no images). Exit code 0 only when every assertion passes.
"""
import argparse, json, os, random, sys, time
from urllib.parse import urlencode
from recording_test_client import get as signed_get
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', default='http://localhost:4180')
ap.add_argument('--versions', default='')
ap.add_argument('--label', default='e2e-%d' % int(time.time()))
ap.add_argument('--max-seconds', type=int, default=330)
args = ap.parse_args()
BASE = args.base.rstrip('/')


def get(path):
    return signed_get(BASE, path)


versions = [v for v in args.versions.split(',') if v] or [v['version'] for v in get('/api/versions')['versions']]
KEYS = ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']


def overlay_result(frame):
    return frame.evaluate("""() => { const o = document.getElementById('overlay');
      return o && !o.classList.contains('hidden') ? document.getElementById('title').textContent.trim() : null }""")


def open_recorder(p, version, label, mobile=False):
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    opts = dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2) if mobile \
        else dict(viewport={'width': 1280, 'height': 800})
    ctx = browser.new_context(locale='zh-TW', **opts)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{BASE}/record?v={version}&label={label}')
    page.click('#agree')
    page.wait_for_function("() => document.getElementById('game').contentDocument?.getElementById('start')")
    frame = page.frame_locator('#game')
    gf = page.frames[1]
    return browser, page, frame, gf, errors


def desktop_run(version):
    rng = random.Random(version)
    with sync_playwright() as p:
        browser, page, frame, gf, errors = open_recorder(p, version, args.label)
        frame.locator('#start').click()
        t0 = time.time(); paused_once = False; result = None
        while time.time() - t0 < args.max_seconds:
            result = overlay_result(gf)
            if result: break
            k1, k2 = rng.choice(KEYS), rng.choice(KEYS)
            page.keyboard.down(k1); page.keyboard.down(k2)
            if rng.random() < .25: page.keyboard.down(' ')
            time.sleep(rng.uniform(.3, 1.2))
            page.keyboard.up(' '); page.keyboard.up(k1); page.keyboard.up(k2)
            if not paused_once and time.time() - t0 > 4:
                page.keyboard.press('Escape'); time.sleep(.6); page.keyboard.press('Escape'); paused_once = True
        status = page.text_content('#status')
        time.sleep(6.5)  # one flush interval
        status_after = page.text_content('#status')
        browser.close()
        return {'version': version, 'mode': 'desktop', 'title': result, 'pageErrors': errors, 'status': status_after, 'wall': round(time.time() - t0)}


def mobile_run(version):
    with sync_playwright() as p:
        browser, page, frame, gf, errors = open_recorder(p, version, args.label + '-m', mobile=True)
        frame.locator('#start').click()
        time.sleep(1)
        # Headless Chromium has no orientation sensor; make sure the joystick is active.
        if gf.evaluate("() => document.getElementById('tiltToggle').getAttribute('aria-pressed')") == 'true':
            frame.locator('#tiltToggle').click()
        bb = frame.locator('#boost').bounding_box()
        page.mouse.move(bb['x'] + 20, bb['y'] + 20); page.mouse.down(); time.sleep(.4); page.mouse.up()
        box = frame.locator('#joy').bounding_box()
        cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        page.mouse.move(cx, cy); page.mouse.down()
        for i in range(8):
            page.mouse.move(cx + 40 * (1 if i % 2 else -1), cy - 30, steps=4); time.sleep(.2)
        page.mouse.up()
        ended_naturally = overlay_result(gf)
        # Switching version mid-run must close the run as "aborted".
        other = [v for v in versions if v != version][0] if len(versions) > 1 else version
        page.select_option('#version', other)
        time.sleep(6.5)
        browser.close()
        return {'version': version, 'mode': 'mobile-joystick-aborted', 'pageErrors': errors, 'endedBeforeAbort': ended_naturally}


def verify(label, version, expect, mobile=False):
    items = get('/api/recordings?' + urlencode({'label': label, 'version': version}))['items']
    assert len(items) == 1, (label, version, len(items))
    meta = items[0]
    detail = get('/api/recordings/' + meta['id'])
    ev = detail['events']
    types = {e[1] for e in ev}
    times = [e[0] for e in ev]
    checks = {
        'result': meta['result'],
        'expectedResult': expect,
        'resultOk': meta['result'] in expect,
        'eventsStored': meta['events'], 'eventsReturned': len(ev), 'countsMatch': meta['events'] == len(ev),
        'chunks': meta['chunks'], 'ordered': times == sorted(times),
        'types': sorted(types),
        'finalSize': meta['size'], 'finalEaten': meta['eaten'], 'seconds': meta['seconds'],
        'gameRect': [meta['client'].get('gw'), meta['client'].get('gh')],
    }
    need = {'start', 'end', 'h', 'v', 'rs', 'ctl'}
    need |= {'pd', 'pu'} if mobile else {'kd', 'ku', 'pause'}
    checks['missingTypes'] = sorted(need - types)
    last_h = [e for e in ev if e[1] == 'h'][-1]
    checks['finalMatchesHud'] = meta['size'] == last_h[2] and meta['eaten'] == last_h[3]
    if mobile:
        checks['joystickVector'] = any(e[1] == 'v' and 'j' in str(e[5]) for e in ev)
        checks['boostPointer'] = any(e[1] == 'pd' and e[6] == 'boost' for e in ev)
    checks['pass'] = checks['resultOk'] and checks['countsMatch'] and checks['ordered'] and not checks['missingTypes'] \
        and checks['finalMatchesHud'] and checks.get('joystickVector', True) and checks.get('boostPointer', True)
    return {'version': version, 'label': label, **checks}


with ThreadPoolExecutor(max_workers=len(versions) + 1) as pool:
    futures = [pool.submit(desktop_run, v) for v in versions] + [pool.submit(mobile_run, versions[-1])]
    runs = [f.result() for f in futures]

results = [verify(args.label, v, ['clear', 'timeout', 'eaten']) for v in versions]
mobile = runs[-1]
# The random joystick walk can (rarely) be eaten before the version switch; then the natural result is expected.
results.append(verify(args.label + '-m', versions[-1], ['aborted'] if not mobile['endedBeforeAbort'] else ['eaten', 'timeout', 'clear'], mobile=True))
for r in runs: assert not r['pageErrors'], r
ok = all(r['pass'] for r in results)
print(json.dumps({'base': BASE, 'label': args.label, 'runs': runs, 'verified': results, 'result': 'pass' if ok else 'fail'}, ensure_ascii=False, indent=1))
sys.exit(0 if ok else 1)
