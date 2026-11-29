#!/usr/bin/env python3
"""Check tools/recording-analysis/index.html against a running recorder API.

Opens the analysis page from disk (file://, i.e. a different origin than the site,
so CORS is exercised), loads every recording, and compares its numbers with the
API. Also exercises recorder JSON export -> analysis JSON import, and every CSV export.

  python3 scripts/check-recording-analysis.py --base http://localhost:4180
"""
import argparse, csv, io, json, pathlib, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', default='http://localhost:4180')
ap.add_argument('--page', default=str(pathlib.Path(__file__).resolve().parent.parent / 'tools/recording-analysis/index.html'))
args = ap.parse_args()
BASE = args.base.rstrip('/')


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=30) as r:
        return json.loads(r.read())


api = get('/api/recordings?limit=500')['items']
assert api, 'no recordings on server; run scripts/check-recorder.py first'
api_by_id = {m['id']: m for m in api}
out = {'apiRecordings': len(api)}

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(accept_downloads=True, viewport={'width': 1280, 'height': 900})
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(pathlib.Path(args.page).as_uri() + '?site=' + BASE + '&autoload=1')
    page.wait_for_function("() => /已從/.test(document.getElementById('msg').textContent) || document.getElementById('msg').className==='err'", timeout=60000)
    out['message'] = page.text_content('#msg')
    runs = page.evaluate("() => window.__slimeAnalysis.runs.map(r => ({id: r.id, version: r.version, result: r.result, size: r.size, eaten: r.eaten, seconds: r.seconds, events: r.events.length, control: r.control, moving: r.movingFrac}))")
    out['pageRuns'] = len(runs)
    def differs(r, m):
        if not m or m['result'] != r['result'] or m['events'] != r['events']: return True
        # Finished runs must match the stored final; open runs fall back to the last HUD sample.
        return m['result'] is not None and (m['size'] != r['size'] or m['eaten'] != r['eaten'])
    mismatch = [r['id'] for r in runs if differs(r, api_by_id.get(r['id']))]
    out['mismatchedRuns'] = mismatch
    out['versionRows'] = page.locator('#versionTable tbody tr').count()
    out['runRows'] = page.locator('#runTable tbody tr').count()
    out['growthLines'] = page.locator('#growth polyline').count()
    out['dirBars'] = page.locator('#dirs path').count()
    out['controls'] = sorted({r['control'] for r in runs})
    page.locator('#runTable tbody tr').first.click()
    out['detailVisible'] = page.locator('#detailPanel').is_visible()
    out['detailStrip'] = page.locator('#detail rect').count()

    exports = {}
    for btn in ['csvRuns', 'csvSamples', 'csvEvents', 'json']:
        with page.expect_download() as d:
            page.click('#' + btn)
        text = pathlib.Path(d.value.path()).read_text(encoding='utf-8-sig')
        if btn == 'json':
            exports[btn] = len(json.loads(text)['runs'])
        else:
            rows = list(csv.reader(io.StringIO(text)))
            exports[btn] = len(rows) - 1
    out['exports'] = exports
    out['eventsCsvMatches'] = exports['csvEvents'] == sum(r['events'] for r in runs)
    out['runsCsvMatches'] = exports['csvRuns'] == len(runs) == exports['json']

    # Recorder export -> analysis import, in a fresh analysis page (no site data).
    rec = ctx.new_page()
    rec.goto(BASE + '/record?v=v2.22&label=import-check')
    if rec.locator('#agree').is_visible(): rec.click('#agree')
    rec.wait_for_function("() => document.getElementById('game').contentDocument?.getElementById('start')")
    rec.frame_locator('#game').locator('#start').click()
    for k in ['d', 's', 'a', 'w']:
        rec.keyboard.down(k); time.sleep(.4); rec.keyboard.up(k)
    with rec.expect_download() as d:
        rec.click('#export')
    exported = json.loads(pathlib.Path(d.value.path()).read_text())
    out['recorderExportRuns'] = len(exported['runs'])
    out['recorderExportEvents'] = len(exported['runs'][-1]['events'])
    fresh = ctx.new_page()
    fresh.on('pageerror', lambda e: errors.append(str(e)))
    fresh.goto(pathlib.Path(args.page).as_uri())
    fresh.set_input_files('#file', d.value.path())
    fresh.wait_for_function("() => window.__slimeAnalysis.runs.length > 0")
    imported = fresh.evaluate("() => window.__slimeAnalysis.runs.map(r => ({events: r.events.length, version: r.version, control: r.control, moving: r.movingFrac}))")
    out['importedRuns'] = imported
    out['pageErrors'] = errors
    browser.close()

ok = (not mismatch and out['pageRuns'] == len(api) and out['versionRows'] >= 1 and out['growthLines'] >= 1 and out['dirBars'] > 0
      and out['detailVisible'] and out['eventsCsvMatches'] and out['runsCsvMatches'] and not errors
      and out['recorderExportEvents'] > 0 and imported and imported[-1]['events'] == out['recorderExportEvents']
      and imported[-1]['version'] == 'v2.22' and imported[-1]['control'] == '鍵盤')
out['result'] = 'pass' if ok else 'fail'
print(json.dumps(out, ensure_ascii=False, indent=1))
sys.exit(0 if ok else 1)
