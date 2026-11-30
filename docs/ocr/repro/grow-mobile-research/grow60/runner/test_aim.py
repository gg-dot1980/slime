"""Verify the angular command reaches a visible joystick through trusted touch."""

import argparse
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

from mobile_ledger import browser_lock
from touch import TouchAdapter


ORIGIN = "http://127.0.0.1:19453"
PARENT = ('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'
          '<iframe id="game" src="/fixture" style="width:384px;height:467px;border:0"></iframe>')
FIXTURE = """<!doctype html>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body { margin:0; }
canvas { display:block; }
#joy, #boost { position:absolute; top:335px; touch-action:none; }
#joy { left:12px; width:100px; height:100px; border-radius:50%; background:#f90; }
#boost { left:275px; width:80px; height:80px; }
</style>
<canvas width="384" height="467"></canvas>
<div id="joy"></div><button id="boost">Boost</button>
<script>
const joy = document.getElementById('joy');
for (const type of ['pointerdown', 'pointermove']) {
  joy.addEventListener(type, e => {
    if (type === 'pointerdown') joy.setPointerCapture(e.pointerId);
    const r = joy.getBoundingClientRect();
    joy.dataset.sample = JSON.stringify({
      x: e.clientX - r.left - r.width / 2,
      y: e.clientY - r.top - r.height / 2,
      trusted: e.isTrusted && e.pointerType === 'touch'
    });
  });
}
</script>"""


def dispatch(page, x, y, keys, previous=()):
    page.evaluate("""([x, y, keys, previous]) => {
      const frame = document.querySelector('iframe').contentWindow;
      frame.__growTouchBridge.setAim(x, y);
      for (const key of previous) if (!keys.includes(key))
        frame.dispatchEvent(new frame.KeyboardEvent('keyup', {key}));
      for (const key of keys) frame.dispatchEvent(new frame.KeyboardEvent('keydown', {key}));
    }""", [x, y, list(keys), list(previous)])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", required=True, type=Path)
    args = parser.parse_args()
    with browser_lock(), sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=str(args.chromium), headless=True)
        try:
            page = browser.new_page(viewport={"width": 402, "height": 753}, is_mobile=True, has_touch=True)
            fixture = {ORIGIN + "/": PARENT, ORIGIN + "/fixture": FIXTURE}
            page.route("**/*", lambda route: route.fulfill(content_type="text/html", body=fixture[route.request.url])
                       if route.request.url in fixture else route.abort())
            touch = TouchAdapter(page)
            page.goto(ORIGIN + "/")
            joy = page.frame_locator("#game").locator("#joy")
            chord = ("ArrowRight", "ArrowDown", " ")
            for angle, keys in ((math.pi / 8, chord), (-math.pi / 8, ("ArrowRight", "ArrowUp", " "))):
                dispatch(page, math.cos(angle), math.sin(angle), keys, previous=chord)
                touch.pump()
                sample = joy.evaluate("e => JSON.parse(e.dataset.sample)")
                assert sample["trusted"]
                assert abs(math.atan2(sample["y"], sample["x"]) - angle) < .04, sample
                assert touch.summary()["activeContacts"] == ["boost", "joy"]
                chord = keys
            dispatch(page, None, None, ("ArrowRight", " "), previous=chord)
            touch.pump()
            sample = joy.evaluate("e => JSON.parse(e.dataset.sample)")
            assert sample["trusted"] and abs(sample["y"]) < 1 and sample["x"] > 0, sample
            dispatch(page, None, None, (), previous=("ArrowRight", " "))
            touch.pump()
            touch.release()
            audit = touch.summary()["receiver"]
            assert audit["analogCommands"] == 2 and audit["active"] == [] and audit["maxSimultaneous"] == 2
            print("PASS: trusted two-finger ±22.5° steering, keyboard-chord fallback, and full release")
        finally:
            browser.close()


if __name__ == "__main__":
    main()
