"""Retain Grow67's native touch protocol, screen captures and visible swallow events."""
import importlib.util
from pathlib import Path
import signal

here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('grow67_observer', here.parent / 'grow67/run.py')
parent = importlib.util.module_from_spec(spec)
spec.loader.exec_module(parent)

# Snapshot filtered candidates from the controller's visible-image analysis.
# Keep source geometry and per-frame planner inputs privately to diagnose a changed decision.
extra = """() => {
  const recordParent = window.ocrTestRecord;
  window.ocrTestRecord = rec => {
    recordParent(rec);
    const sample = window.phaseTrace.samples.at(-1);
    sample.clock = rec.hudTime;
    const outlines = rec.objects.filter(o => o.selfOutline68 === true);
    sample.outlines = outlines.map(o => ({x:o.x, y:o.y, r:o.r}));
    if (outlines.length) {
      sample.frameInput = rec.planInput;
      sample.frameOutput = rec.planOutput;
      sample.direction = rec.direction;
      sample.edition = rec.planOutput.strategy==='grow-55' ? 'v2.22' : 'v2.13';
      sample.observedAt = rec.map?.observedAt ?? rec.capture.start;
      sample.capture = rec.capture;
      const toast = document.querySelector('#game').contentDocument.getElementById('toast');
      sample.npcToast = sample.edition === 'v2.22' && toast?.classList.contains('show') &&
        /^(?:吞下|Ate )/.test(toast.textContent);
    }
  };
}"""
parent.OBSERVE = f'() => {{ ({parent.OBSERVE})(); ({extra})(); }}'
if __name__ == '__main__':
    parent.run.attempt = parent.observed_attempt
    def interrupted(_signum, _frame):
        raise KeyboardInterrupt()
    signal.signal(signal.SIGTERM, interrupted)
    parent.run.main()
