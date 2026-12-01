"""Replay fixed decision windows from the Grow68 private evidence."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from PIL import Image

here = Path(__file__).resolve().parent
windows = [(7, 1445, 1457), (6, 1352, 1378), (8, 1160, 1199)]
def replay(trace, selected=windows):
    result = {}
    for slot, start, stop in selected:
        edition = 'v2.13' if slot % 2 else 'v2.22'
        key = f'{slot}-{edition}'
        data = json.loads((trace / (key + '.json')).read_text())
        with tempfile.TemporaryDirectory() as tmp:
            rows = []
            for i in range(start, stop + 1):
                sample = data['samples'][i]
                at = sample['at']
                bite = any(data['samples'][i-1]['at'] < s['at'] <= at for s in data['swallows'])
                path = Path(tmp) / f'{i}.rgba'
                with Image.open(trace / key / f'{i}.png') as img:
                    assert img.size == (384, 467)
                    path.write_bytes(img.convert('RGBA').tobytes())
                rows.append(dict(i=i, at=at, size=sample['size'], bite=bite, path=str(path)))
            output = subprocess.check_output(['node', str(here/'replay.cjs'), edition],
                                             input=json.dumps(rows), text=True)
            result[key] = json.loads(output)
    return result

if __name__ == '__main__':
    selected = [tuple(map(int, sys.argv[2:5]))] if len(sys.argv)>2 else windows
    print(json.dumps(replay(Path(sys.argv[1]), selected), indent=2))
