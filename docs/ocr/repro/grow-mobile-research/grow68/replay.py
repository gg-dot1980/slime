"""Replay preselected controls from the private Grow67 exploration archive."""
from collections import Counter
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

# Full-resolution screenshot annotations (player-relative x/y).
# Each identifies a separate body visually overlapping the player's silhouette.
OVERLAPS = {554:(-38,81), 976:(65,73), 1032:(115,-18), 1033:(114,-21),
            1057:(-39,103), 1058:(-18,103), 1059:(8,112), 1060:(33,110),
            1061:(47,109), 1062:(46,110), 1063:(34,111), 1064:(15,112)}
FALSE_STARTS = (1003,1007,1020,1038,1064,1085)

def select(current, parent, work):
    manifest = []
    def add(group, trace, samples, i, landmark=None):
        game = trace.stem.split('-', 1)[1]
        image = trace.with_suffix('') / f'{i}.png'
        raw = work / f'{group}-{trace.stem}-{i}.rgba'
        with Image.open(image) as im:
            assert im.size == (384,467)
            raw.write_bytes(im.convert('RGBA').tobytes())
        manifest.append(dict(group=group, raw=str(raw), size=samples[i]['size'], edition=game,
                             landmark=landmark))

    for origin, folder, slots in [('grow66',parent,(6,8)), ('grow67',current,range(1,9))]:
        for slot in slots:
            edition='v2.13' if slot%2 else 'v2.22'
            trace=folder/f'{slot}-{edition}.json'
            d=json.loads(trace.read_text())
            s=d['samples']
            if origin=='grow67' and slot==1:
                for i in FALSE_STARTS:
                    target=s[i]['target']
                    assert s[i]['kind']=='prey'
                    add('developmentFalseTargets',trace,s,i,[target['x'],target['y']])
                continue
            windows=0
            for e in d['swallows']:
                indices=[i for i,q in enumerate(s) if q['size']>=60 and 0<=e['at']-q['at']<=800]
                if indices:
                    windows+=1
                    for i in indices:
                        mark=OVERLAPS.get(i) if origin=='grow66' and slot==6 else None
                        add(origin+'Swallow',trace,s,i,mark)
            if origin=='grow66':
                assert windows=={6:4,8:1}[slot]
                continue
            assert windows == {2:1,3:4,4:0,5:2,6:0,7:2,8:2}[slot]
            if slot==6:
                for i in (1061,1062):
                    target=s[i]['target']
                    assert s[i]['kind']=='prey'
                    add('holdoutNamedBody',trace,s,i,[target['x'],target['y']])
            starts=[i for i,q in enumerate(s) if q['size']>=60 and q['escape'] and
                    (i==0 or s[i-1]['size']<60 or not s[i-1]['escape'])]
            for i in starts[:4]:
                add('holdoutEscapeStarts',trace,s,i)
    assert Counter(row['group'] for row in manifest) == {
        'developmentFalseTargets':6, 'grow66Swallow':40, 'grow67Swallow':88,
        'holdoutEscapeStarts':16, 'holdoutNamedBody':2}
    return manifest

if __name__=='__main__':
    # Extract grow67-mobile-exploration.zip, then pass its trace/ and parent66/.
    with tempfile.TemporaryDirectory() as tmp:
        work=Path(tmp)
        rows=select(Path(sys.argv[1]),Path(sys.argv[2]),work)
        manifest=work/'manifest.json'
        manifest.write_text(json.dumps(rows))
        subprocess.run(['node',Path(__file__).with_name('pixel-replay.cjs'),manifest],check=True)
