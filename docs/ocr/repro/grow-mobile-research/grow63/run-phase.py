"""Use the frozen mobile protocol; record visible HUD and displayed NPC gains."""
import json
import os
from pathlib import Path
import signal
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "grow60/runner"))
import run

OBSERVE = """() => {
  const samples = [], swallows = [];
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
    samples.push({at:rec.capture.end, size:rec.hud, eligible:p.eligibleNpc||0,
      phase:p.growthPhase63?.priority||null, turned:!!p.growthPhase63?.turned,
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
        with path.open("x") as stream:
            json.dump(data,stream,separators=(',',':'))

if __name__ == "__main__":
    run.attempt = observed_attempt
    def interrupted(_signum, _frame):
        raise KeyboardInterrupt()
    signal.signal(signal.SIGTERM, interrupted)
    run.main()
