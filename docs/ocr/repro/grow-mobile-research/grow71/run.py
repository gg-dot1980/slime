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
   s.edgeFits71=rec.objects.filter(o=>o.entryFit71===true).length;
   s.edgeTarget71=rec.planOutput?.target?.entryFit71===true;
 };
}"""
parent.OBSERVE=f'() => {{ ({parent.OBSERVE})(); ({observer})(); }}'
if __name__=='__main__':
    parent.run.attempt=parent.observed_attempt
    signal.signal(signal.SIGTERM,getattr(parent,'interrupted',signal.default_int_handler))
    parent.run.main()
