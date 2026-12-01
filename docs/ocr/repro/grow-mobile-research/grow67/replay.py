"""Compare the identified Grow66 episode and the 800 ms before each post-60 swallow."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

trace = Path(sys.argv[1])
script = Path(__file__).with_name('pixel-replay.cjs')
with tempfile.TemporaryDirectory() as temp:
    work = Path(temp)
    rows = []
    for slot in (6, 8):
        stem = f'{slot}-v2.22'
        data = json.loads((trace / (stem + '.json')).read_text())
        samples = data['samples']
        groups = {'touching_food': list(range(986, 999))} if slot == 6 else {}
        for event in data['swallows']:
            ids = [i for i, s in enumerate(samples) if s['size'] >= 60 and 0 <= event['at'] - s['at'] <= 800]
            if ids:
                groups[f'swallow_{slot}_{ids[-1]}'] = ids
        for group, ids in groups.items():
            for i in ids:
                raw = work / f'{stem}-{i}.rgba'
                with Image.open(trace / stem / f'{i}.png') as image:
                    assert image.size == (384, 467)
                    raw.write_bytes(image.convert('RGBA').tobytes())
                rows.append(dict(group=group,raw=str(raw),size=samples[i]['size'],edition='v2.22'))
    manifest = work / 'manifest.json'
    manifest.write_text(json.dumps(rows))
    subprocess.run(['node', script, manifest],check=True)
