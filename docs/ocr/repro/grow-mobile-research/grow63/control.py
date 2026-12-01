"""Collect two Grow62 diagnostic controls with Grow63's visible-gain observer."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
loader = importlib.util.spec_from_file_location('phase_runner', here / 'run-phase.py')
phase = importlib.util.module_from_spec(loader)
loader.loader.exec_module(phase)
run = phase.run

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-root', required=True, type=Path)
    parser.add_argument('--chromium', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    out = args.output.resolve()
    parent = here.parent/'grow62'
    freeze = json.loads((parent/'freeze.json').read_text())
    pin = freeze['candidateSha256']
    if hashlib.sha256(args.chromium.read_bytes()).hexdigest() != freeze['contract']['browserSha256']:
        raise ValueError('Chromium differs from the exploration browser')
    candidate, games = run.load_sources(argparse.Namespace(command='run',candidate=parent/'ocr-grow62.html',
                                        game_root=args.game_root,sha256=pin))

    def save(db, slot, stage, data):
        if stage != 'observation':
            with (out/'events.jsonl').open('a') as stream:
                print(json.dumps(dict(slot=slot, stage=stage, data=data)),file=stream)
    (out/'trace').mkdir(parents=True,exist_ok=True)
    os.environ['PHASE_TRACE_DIR']=str(out/'trace')
    with run.browser_lock(out), (out/'started').open('x'), sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path=str(args.chromium))
        run.append=save
        try:
            for slot, edition in enumerate(('v2.13','v2.22'),1):
                with run.prepared(browser,candidate,games,pin,edition) as (page,touch,ready):
                    phase.observed_attempt(None,slot,page,touch,ready)
        finally:
            browser.close()

if __name__=='__main__':
    main()
