"""Use Grow69's fixed eight native-game slots and record additional size decisions."""
from pathlib import Path
import runpy
import signal

parent=runpy.run_path(str(Path(__file__).resolve().parent.parent/'grow69/run.py'))['parent']
observer="""() => {
 const previous = window.ocrTestRecord;
 window.ocrTestRecord = rec => {
   previous(rec);
   const s=window.phaseTrace.samples.at(-1);
   s.maskFits70=rec.objects.filter(o=>Number.isFinite(o.maskUpper70)).length;
   s.maskTarget70=Number.isFinite(rec.planOutput?.target?.maskUpper70);
 };
}"""
parent.OBSERVE=f'() => {{ ({parent.OBSERVE})(); ({observer})(); }}'
if __name__=='__main__':
    parent.run.attempt=parent.observed_attempt
    signal.signal(signal.SIGTERM,getattr(parent,'interrupted',signal.default_int_handler))
    parent.run.main()
