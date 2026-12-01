"""Use the frozen mobile protocol; record visible HUD and displayed NPC gains."""
import base64
import json
import os
from pathlib import Path
import signal
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "grow60/runner"))
import run

OBSERVE = """() => {
  const samples = [], swallows = [];
  window.searchFrames64 = [];
  window.phaseTrace = {samples, swallows};
  const doc = document.querySelector('#game').contentDocument;
  const toast = doc.getElementById('toast');
  if (!toast) throw Error('Visible game toast element missing');
  new MutationObserver(changes => {
    for (const change of changes) for (const node of change.addedNodes) {
      const match = /^(?:吞下|Ate ).*?\\+\\s*(\\d+(?:\\.\\d+)?)/.exec(node.textContent || '');
      if (match) swallows.push({at:performance.now(), gain:Number(match[1])});
    }
  }).observe(toast, {childList:true});
  window.ocrTestRecord = rec => {
    const p = rec.planOutput;
    if (rec.hud >= 60) {
      const arena=doc.querySelector('#world');
      window.searchFrames64.push({i:samples.length,png:arena.toDataURL('image/png').split(',')[1]});
    }
    samples.push({at:rec.capture.end, size:rec.hud, eligible:p.eligibleNpc||0,
      pairs:(rec.objects||[]).filter(o=>o.foodPair67).map(o=>({x:o.x,y:o.y,r:o.r})),
      target:p.target ? {x:p.target.x,y:p.target.y,r:p.target.r} : null,
      player:rec.map?.player ? {x:rec.map.player.x,y:rec.map.player.y}:null,
      waypoint:p.scoutView64 && p.target?.mapOnly && rec.map?.player ? {
        x:rec.map.player.x+p.target.x*rec.map.width/10400,
        y:rec.map.player.y+p.target.y*rec.map.height/7200} : null,
      search:p.scoutView64||null, phase:p.growthPhase63?.priority||null, turned:!!p.growthPhase63?.turned,
      escape:!!p.escaping, kind:p.target?.mapOnly?'scout':p.target?.npc?'prey':p.target?'food':'none'});
  };
}"""

attempt = run.attempt
def observed_attempt(db, slot, page, touch, ready):
    page.evaluate(OBSERVE)
    try:
        attempt(db, slot, page, touch, ready)
    finally:
        data = page.evaluate("() => window.phaseTrace")
        path = Path(os.environ["PHASE_TRACE_DIR"]) / f"{slot}-{ready['edition']}.json"
        frames = path.parent / path.stem
        frames.mkdir()
        while True:
            chunk = page.evaluate("() => window.searchFrames64.splice(0, 20)")
            if not chunk: break
            for item in chunk:
                (frames / f"{item['i']}.png").write_bytes(base64.b64decode(item['png'],validate=True))
        with path.open("x") as stream:
            json.dump(data,stream,separators=(',',':'))

if __name__ == "__main__":
    run.attempt = observed_attempt
    def interrupted(_signum, _frame):
        raise KeyboardInterrupt()
    signal.signal(signal.SIGTERM, interrupted)
    run.main()
