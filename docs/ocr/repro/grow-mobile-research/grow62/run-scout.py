"""Run the frozen mobile protocol and capture visible, automated scout decisions."""
import json
import os
from pathlib import Path
import signal
import sys

root = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root / 'grow60/runner'))
import run

sample = """() => {
  window.scoutSamples = [];
  window.ocrTestRecord = rec => {
    const p = rec.planOutput, t = p.target, m = rec.map;
    window.scoutSamples.push({i: window.scoutSamples.length,
      capturedAt: {end: rec.capture.end}, hud: rec.hud, mapStatus: p.mapStatus,
      map: m && {width:m.width, height:m.height, player:m.player, stale:m.stale},
      target: t && {x:t.x,y:t.y}, kind:t?.mapOnly?'white-scout':t?.npc?'main-view-NPC':t?'food':'none',
      eligibleNpc:p.eligibleNpc || 0, escaping:p.escaping, applied:!!p.scoutMemory62?.applied,
      foodGrowth: p.aimEvidence60?.foodGrowth, clearance: p.clearance});
  };
}"""
original_attempt = run.attempt

def attempt(db, slot, page, touch, ready):
    page.evaluate(sample)
    try:
        original_attempt(db,slot,page,touch,ready)
    finally:
        rows = page.evaluate("() => window.scoutSamples")
        path = Path(os.environ['SCOUT_TRACE_DIR']) / f"{slot}-{ready['edition']}.jsonl"
        with path.open('x') as out:
            for row in rows:
                print(json.dumps(row,separators=(',',':')),file=out)

if __name__ == '__main__':
    run.attempt = attempt
    def interrupted(_number, _frame):
        raise KeyboardInterrupt()
    signal.signal(signal.SIGTERM, interrupted)
    run.main()
