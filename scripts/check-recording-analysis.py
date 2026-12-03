#!/usr/bin/env python3
"""Verify signed read -> offline analysis -> CSV/JSON and recorder export -> offline import."""
import argparse
import csv
import io
import json
import os
from pathlib import Path
import tempfile
import time

from playwright.sync_api import sync_playwright
from recording_test_client import get

ap = argparse.ArgumentParser()
ap.add_argument('--base', default='http://127.0.0.1:4180')
ap.add_argument('--page', type=Path, default=Path(__file__).resolve().parents[1] / 'tools/recording-analysis/index.html')
args = ap.parse_args()
base = args.base.rstrip('/')
items = get(base, '/api/recordings?limit=500')['items']
assert items, 'Run check-recorder.py first to create local test recordings.'
runs = [get(base, '/api/recordings/' + meta['id']) for meta in items]
errors = []
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    data = Path(tmp, 'runs.json')
    data.write_text(json.dumps({'format': 'slime-rec-1', 'runs': runs}))
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    ctx = browser.new_context(accept_downloads=True, viewport={'width': 1280, 'height': 900})
    page = ctx.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(args.page.resolve().as_uri())
    page.set_input_files('#file', data)
    page.locator('#runTable tbody tr').first.wait_for()
    assert page.locator('#runTable tbody tr').count() == len(runs)
    page.locator('#runTable tbody tr').first.click()
    assert page.locator('#detailPanel').is_visible()
    assert page.locator('#versionTable tbody tr').count() == len({r['version'] for r in runs})
    assert page.locator('#dirs path').count() > 0
    for button in ('csvRuns', 'csvSamples', 'csvEvents', 'json'):
        with page.expect_download() as pending:
            page.click('#' + button)
        text = Path(pending.value.path()).read_text(encoding='utf-8-sig')
        if button == 'json':
            output = {r['id']: r for r in json.loads(text)['runs']}
            for meta, run in zip(items, runs):
                exported = output[run['id']]
                assert exported['events'] == run['events'] and len(run['events']) == meta['events']
                if meta['result']:
                    assert all(exported[f] == meta[f] for f in ('result', 'size', 'eaten', 'seconds'))
        else:
            rows = list(csv.reader(io.StringIO(text)))[1:]
            if button == 'csvRuns': assert len(rows) == len(runs)
            elif button == 'csvEvents': assert len(rows) == sum(len(r['events']) for r in runs)
            else: assert rows

    rec = ctx.new_page()
    rec.goto(base + '/record?v=v2.22&label=import-check')
    if rec.locator('#agree').is_visible(): rec.click('#agree')
    rec.frame_locator('#game').locator('#start').click()
    for key in ('d', 's', 'a', 'w'):
        rec.keyboard.down(key); time.sleep(.4); rec.keyboard.up(key)
    with rec.expect_download() as pending:
        rec.click('#export')
    local_file = pending.value.path()
    exported = json.loads(Path(local_file).read_text())
    assert exported['runs'][-1]['events']
    page.reload()
    page.set_input_files('#file', local_file)
    page.locator('#runTable tbody tr').first.wait_for()
    with page.expect_download() as pending:
        page.click('#json')
    actual = json.loads(Path(pending.value.path()).read_text())
    assert actual['runs'][-1]['events'] == exported['runs'][-1]['events']
    assert not errors, errors
    browser.close()
print(f'PASS signed list/detail, offline import, four exports, and recorder round-trip ({len(items)} local runs)')
