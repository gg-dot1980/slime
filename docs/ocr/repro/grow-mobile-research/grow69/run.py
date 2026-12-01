"""Observe the three features on the existing Grow68 native mobile protocol."""
import importlib.util
from pathlib import Path
import runpy
import signal

base = Path(__file__).resolve().parent.parent / 'grow68/run.py'
parent = runpy.run_path(str(base))['parent']
observer = """() => {
 const prior = window.ocrTestRecord;
 window.ocrTestRecord = rec => {
   prior(rec);
   const s=window.phaseTrace.samples.at(-1),p=rec.planOutput;
   s.pursuit=p.review69||null;
   s.pairValue=p.aimEvidence60?.pairValue69||0;
   s.bite=!!rec.map?.bite69;
 };
}"""
parent.OBSERVE = f'() => {{ ({parent.OBSERVE})(); ({observer})(); }}'
if __name__=='__main__':
    parent.run.attempt=parent.observed_attempt
    signal.signal(signal.SIGTERM,parent.interrupted if hasattr(parent,'interrupted') else signal.default_int_handler)
    parent.run.main()
