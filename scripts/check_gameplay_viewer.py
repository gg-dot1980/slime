#!/usr/bin/env python3
"""Exercise a standalone recording viewer in Chromium with synthetic local files.

Usage: CHROMIUM_PATH=/path/to/chrome python check_gameplay_viewer.py /path/to/index.html
Requires Python Playwright, FFmpeg (libvpx), and Chromium.
"""
import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright


DETAILED = {
    'id': 'synthetic-gameplay', 'version': 'synthetic',
    'video': {'fileName': 'synthetic-gameplay.webm', 'offsetMs': 300},
    'events': [
        [0, 'h', 1, 0, 30], [100, 'h', 90, 20, 30],
        [500, 'start'], [600, 'h', 10, 0, 30],
        [1000, 'h', 12, 1, 29], [1200, 'v', 1, 0, 1, 'k'],
        [2100, 'h', 12, 1, 28], [3000, 'h', 12, 1, 27],
        [3400, 'v', -1, 0, 1, 'k'], [4100, 'h', 12, 1, 26],
        [4350, 'v', -1, 0, 0, 'k'], [4500, 'h', 12, 1, 26],
        [5700, 'h', 21, 2, 25], [6500, 'h', 21, 2, 24],
        [7000, 'result', 'clear'], [7350, 'h', 99, 6, 0],
        [9000, 'h', 111, 6, 0], [10000, 'end', 'clear'],
    ],
}
INTERRUPTIONS = {
    'id': 'interruptions', 'events': [
        [0, 'start'], [0, 'h', 10, 0, 20], [0, 'v', 1, 0, 1, 'j'],
        [1000, 'h', 10, 0, 19], [1500, 'pause', 1],
        [2000, 'h', 400, 50, 18], [2400, 'v', -1, 0, 1, 'j'],
        [4300, 'h', 600, 90, 16], [5000, 'pause', 0],
        [5200, 'h', 20, 1, 15], [5300, 'v', -1, 0, 1, 'j'],
        [5600, 'h', 23, 1, 14], [5800, 'v', -1, 0, 0, 'j'],
        [6050, 'blur'], [6200, 'h', 200, 10, 13],
        [6400, 'v', 1, 0, 1, 'j'], [6800, 'v', -1, 0, 1, 'j'],
        [6900, 'focus'], [7050, 'h', 26, 3, 12], [8200, 'h', 26, 3, 11],
        [8400, 'hid', 1], [9400, 'h', 99, 10, 10], [10000, 'hid', 0],
        [10200, 'h', 50, 5, 9], [11500, 'h', 50, 5, 8],
        [14800, 'h', 200, 10, 5], [15600, 'h', 200, 10, 4], [16000, 'end', 'eaten'],
    ],
}
LEGACY = {'id': 'old', 'events': [
    [200, 'h', 10, 0, 50], [1000, 'h', 15, 1, 49],
    [2000, 'h', 15, 1, 48], [3000, 'h', 15, 2, 47], [4000, 'h', 15, 2, 46],
]}
SPARSE = {'id': 'sparse', 'result': 'clear', 'size': 180, 'eaten': 24, 'seconds': 60,
          'events': [[0, 'h', 12, 0, 60], [10000, 'h', 180, 24, 50], [11000, 'end', 'clear']]}
EMPTY = {'id': 'empty', 'size': 120, 'eaten': 15, 'events': []}


def upload(page, obj, movie=None):
    payloads = [{'name': 'synthetic.json', 'mimeType': 'application/json',
                 'buffer': json.dumps(obj).encode()}]
    if movie:
        payloads.append({'name': movie.name, 'mimeType': 'video/webm', 'buffer': movie.read_bytes()})
    page.locator('#file').set_input_files(payloads)
    page.locator('#msg').filter(has_text='目前共').wait_for()


def seek_buttons(page):
    return page.locator('#gameplayList button[data-seek]')


def starts(page):
    return seek_buttons(page).evaluate_all('(buttons) => buttons.map(b => Number(b.dataset.seek))')


def verify_starts(page, expected):
    actual = starts(page)
    assert actual == expected, (actual, expected, page.locator('#gameplayList').inner_text())


def verify_intervals(page, intervals):
    times = seek_buttons(page).all_inner_texts()
    assert times == intervals, (times, intervals)


def verify_timeline(page, t):
    page.wait_for_function('t => Number(document.getElementById("scrub").value) === t', arg=t)
    assert page.locator('#eventRows tr.current').count() == 1
    assert page.locator('#playhead').evaluate('node => !node.hasAttribute("hidden")')


def run(viewer, browser, movie):
    failures, network = [], []
    context = browser.new_context(viewport={'width': 1150, 'height': 780})
    context.set_offline(True)
    context.on('page', lambda page: page.on('pageerror', lambda error: failures.append(str(error))))
    context.on('request', lambda request: network.append(request.url) if request.url.startswith(('http:', 'https:')) else None)
    page = context.new_page()
    page.set_default_timeout(4500)

    def open_viewer():
        page.goto(viewer.as_uri())

    open_viewer()
    upload(page, {'format': 'slime-rec-1', 'runs': [DETAILED]}, movie)
    assert '玩法分析' in page.locator('#gameplayTitle').inner_text()
    assert '已配對 1 部影片' in page.locator('#msg').inner_text()
    page.wait_for_function('document.getElementById("player").readyState >= 2')
    verify_starts(page, [4500, 1000, 1200, 2400])
    verify_intervals(page, ['0:04.500–0:05.700', '0:01.000–0:04.500',
                            '0:01.200–0:04.350', '0:02.400–0:03.400'])
    findings = page.locator('#gameplayList').inner_text()
    assert all(detail in findings for detail in ['12 → 21', '+9', '3.5 秒', '180°']), findings
    for index, t in enumerate(starts(page)):
        seek_buttons(page).nth(index).click()
        verify_timeline(page, t)
        page.wait_for_function('t => { const v = document.getElementById("player"); return !v.seeking && Math.abs(v.currentTime - (t - 300)/1000) < 0.025; }', arg=t)
    print('PASS four findings, pre-start/result cutoffs, real WebM and all offset-adjusted jumps')

    open_viewer()
    upload(page, INTERRUPTIONS)
    verify_starts(page, [5200, 0])
    verify_intervals(page, ['0:05.200–0:05.600', '0:00.000–0:01.500'])
    assert page.locator('#player').is_hidden()
    seek_buttons(page).first.click()
    verify_timeline(page, 5200)
    print('PASS pause, blur, hidden and missing-time boundaries, no-video jump')

    open_viewer()
    upload(page, [LEGACY, SPARSE, EMPTY])
    page.locator('tr[data-id="old"]').click()
    verify_starts(page, [200])
    seek_buttons(page).first.click()
    verify_timeline(page, 200)
    for run_id in ['sparse', 'empty']:
        page.locator(f'tr[data-id="{run_id}"]').click()
        verify_starts(page, [])
        assert page.locator('#gameplayCoverage').inner_text().strip()
        assert 'NaN' not in page.locator('#gameplayList').inner_text()
    page.locator('tr[data-id="old"]').press('Enter')
    verify_starts(page, [200])
    page.set_viewport_size({'width': 375, 'height': 700})
    seek_buttons(page).first.focus()
    seek_buttons(page).first.press('Enter')
    verify_timeline(page, 200)
    print('PASS legacy HUD-only run, ingestion-count plateau reset, sparse/empty runs, run switching and keyboard jump')
    open_viewer()
    upload(page, {'id': 'thresholds', 'events': [
        [0, 'h', 10, 0], [0, 'v', 1, 0, 0], [100, 'v', 0, 1, 0],
        [200, 'v', 0, 0, 0], [300, 'v', 0, -1, 0],
        [2500, 'h', 10, 0], [3000, 'h', 10, 0], [4500, 'kd', 'a'],
        [5501, 'h', 90, 10], [5650, 'end', 'timeout'], [5800, 'h', 190, 11],
    ]})
    verify_intervals(page, ['0:00.000–0:03.000', '0:00.000–0:00.100'])
    assert '90°' in page.locator('#gameplayList').inner_text()
    print('PASS exact 3s/90°/2.5s thresholds, zero-vector reset, HUD-only gap despite intervening input, first end cutoff')
    open_viewer()
    upload(page, {'id': 'partial-hud', 'events': [
        [0, 'h', 8], [600, 'h', 14], [1000, 'h', None, None], [1200, 'h', 25],
        [1300, 'v', 1, 0, 1], [1400, 'v', 1, 0, 0], [1600, 'end'],
    ]})
    verify_intervals(page, ['0:00.000–0:00.600', '0:01.300–0:01.400'])
    assert '8 → 14' in page.locator('#gameplayList').inner_text()
    print('PASS partial HUD evidence, null sample break and zero unsupported flat claims')
    assert not failures, failures
    assert not network, network
    print('PASS offline import and zero browser errors')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('viewer', type=Path)
    parser.add_argument('--chromium', default=os.environ.get('CHROMIUM_PATH'))
    args = parser.parse_args()
    viewer = args.viewer.resolve(strict=True)
    with tempfile.TemporaryDirectory() as td:
        movie = Path(td) / 'synthetic-gameplay.webm'
        subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i',
                        'testsrc2=size=80x48:rate=8', '-t', '8', '-an', '-c:v', 'libvpx',
                        '-threads', '1', '-g', '8', str(movie)], check=True)
        with sync_playwright() as playwright:
            with playwright.chromium.launch(executable_path=args.chromium, args=['--no-sandbox']) as browser:
                print('Chromium', browser.version)
                run(viewer, browser, movie)


if __name__ == '__main__':
    main()
