"""Replay saved 384x467 native screenshots through the frozen Grow59 reader.

This is an offline diagnostic only: it does not start a game or occupy a formal slot.
"""

import base64
import json
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
FRAMES = ROOT / "private/pair58-native-diagnostic/frames"
ROWS = ROOT / "private/pair58-native-diagnostic/samples.jsonl"
BROWSER = Path("/workspace/scratch/3458b1754c43/sync39/browser/chrome-headless-shell-linux64/chrome-headless-shell")

sys.path.insert(0, str(HERE / "runner"))
import run as runner  # noqa: E402


def main():
    rows = [json.loads(line) for line in ROWS.read_text().splitlines()]
    source = (HERE / "ocr-grow59.html").read_bytes()
    marker = b"gameChoice.onchange=loadGrowGame;window.ocrLabStatus="
    hook = (b"window.__grow59Replay={read:readImage,plan:planGrow47,reset(){runStrategy='grow-23';"
            b"runGameVersion='v2.22';previous=[];imageState=null;}};" + marker)
    assert source.count(marker) == 1
    source = source.replace(marker, hook)
    games = {edition: (ROOT / "mobile-continuation/grow-repo/src" / filename).read_bytes()
             for edition, filename in runner.GAME_FILES.items()}
    results = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=str(BROWSER), headless=True)
        context = browser.new_context(viewport=runner.VIEWPORT, device_scale_factor=1,
                                      is_mobile=True, has_touch=True)
        try:
            runner.install_routes(context, "/grow59-replay", source, games)
            page = context.new_page()
            page.goto(runner.ORIGIN + "/grow59-replay", wait_until="load")
            page.wait_for_function("() => !!window.__grow59Replay")
            page.evaluate("() => window.__grow59Replay.reset()")
            for row in rows:
                if not (700 <= row["i"] <= 725 or 1055 <= row["i"] <= 1078):
                    continue
                data = base64.b64encode((FRAMES / row["frame"]).read_bytes()).decode()
                observed = page.evaluate("""async ({data,hud,now,speed,velocity,heading}) => {
                  let c=document.getElementById('replay59');
                  if(!c){c=document.createElement('canvas');c.id='replay59';c.width=384;c.height=467;
                    c.style.width='384px';c.style.height='467px';document.body.append(c);}
                  const image=new Image();image.src='data:image/png;base64,'+data;
                  await image.decode();c.getContext('2d').drawImage(image,0,0);
                  const a=window.__grow59Replay.read(c,hud,now,{x:0,y:0});
                  const decision=window.__grow59Replay.plan(a.objects,hud,a.map,speed,velocity,heading,
                    'v2.22',now,false);
                  return {objects:(a?.objects||[]).filter(o=>o.npc&&o.clipped).map(o=>({
                    r:o.r,visualR:o.visualR,x:o.x,y:o.y,labelSeen:o.labelSeen,
                    centerFit49:o.centerFit49||false,sideTrack59:o.sideTrack59||0,
                    sideUpper59:o.sideUpper59??null
                  })),decision:{x:decision.x,y:decision.y,reason:decision.reason,
                    eligibleNpc:decision.eligibleNpc,threats:decision.threats,
                    sideBound59Count:decision.sideBound59Count,target:decision.target&&{
                      x:decision.target.x,y:decision.target.y,r:decision.target.r,
                      sideBound59Applied:!!decision.target.sideBound59Applied}}};
                }""", {"data": data, "hud": row["hud"], "now": row["recordAt"],
                         "speed": row["speed"], "velocity": row["velocity"],
                         "heading": row["planInput"]["heading"]})
                if observed["objects"]:
                    results.append({"i": row["i"], "hud": row["hud"], **observed})
        finally:
            context.close()
            browser.close()
    print(json.dumps(results, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
