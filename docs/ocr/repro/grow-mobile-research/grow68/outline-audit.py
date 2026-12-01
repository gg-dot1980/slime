"""Audit all frozen Grow67 mobile frames with HUD >=60 and inspect nearby prey selections.

Usage: python outline-audit.py /path/to/private/Grow67/trace [--review-dir PRIVATE_DIRECTORY]
Stdout contains only aggregate counts. Optional local review crops retain frame indices.
"""
import argparse
import json
import math
import struct
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

FOOD = ((242,84,91),(255,209,102),(69,184,172),(82,135,232),(177,110,232))
FILL = [tuple(round(.88*c+.12*b) for c,b in zip(rgb,(25,42,48))) for rgb in FOOD]

def food_fraction(image, target):
    x, y, r = 192 + target['x'], 233.5 + target['y'], .9 * target['r']
    rgb = image.load()
    counts = [0] * len(FILL)
    samples = 0
    for py in range(max(0,math.floor(y-r)), min(467,math.ceil(y+r)+1)):
        for px in range(max(0,math.floor(x-r)), min(384,math.ceil(x+r)+1)):
            if (px+.5-x)**2 + (py+.5-y)**2 > r*r:
                continue
            samples += 1
            for i, fill in enumerate(FILL):
                if all(abs(v-c) <= 3 for v,c in zip(rgb[px,py],fill)):
                    counts[i] += 1
    return max(counts)/samples if samples else 0

def run(trace, review):
    if review:
        review.mkdir(parents=True,exist_ok=True)
    rows = []
    minimum_gap = None
    fractions = []
    paths = {}
    with tempfile.TemporaryFile(mode='w+t') as hitlog:
        worker = Path(__file__).with_name('audit-frames.cjs')
        with subprocess.Popen(['node',worker],stdin=subprocess.PIPE,stdout=hitlog) as child:
            for slot in range(1,9):
                edition = 'v2.13' if slot%2 else 'v2.22'
                name = f'{slot}-{edition}'
                folder = trace/name
                samples = json.loads((trace/(name+'.json')).read_text())['samples']
                row = dict(slot=slot,edition=edition,post60Frames=0,outlineFrames=0,outlineObjects=0)
                if slot != 1:
                    row.update(nearbyPreySelections=0,paletteMatchedFrames=0,paletteMatchedEncounters=0)
                last = None
                for i, sample in enumerate(samples):
                    size = sample['size']
                    if size < 60:
                        continue
                    filename = folder/f'{i}.png'
                    paths[slot,i] = filename
                    with Image.open(filename) as image:
                        assert image.size == (384,467) and isinstance(size,int)
                        rgb = image.convert('RGB')
                        child.stdin.write(struct.pack('<IIII',slot,int(edition=='v2.22'),i,size))
                        child.stdin.write(rgb.convert('RGBA').tobytes())
                    row['post60Frames'] += 1
                    t = sample.get('target') or {}
                    if slot==1 or sample['kind']!='prey' or (t.get('r') or 0)<=0 or math.hypot(t['x'],t['y'])>1.3*size:
                        continue
                    row['nearbyPreySelections'] += 1
                    fraction = food_fraction(rgb,t)
                    if fraction < .30:
                        continue
                    row['paletteMatchedFrames'] += 1
                    fractions.append(fraction)
                    now = sample['at']
                    same = False
                    if last:
                        dt = now-last[0]
                        minimum_gap = dt if minimum_gap is None else min(dt,minimum_gap)
                        same = (0<=dt<=250 and math.hypot(t['x']-last[1],t['y']-last[2])<=50)
                    if not same:
                        row['paletteMatchedEncounters'] += 1
                    last = now,t['x'],t['y']
                    if review:
                        x,y = round(192+t['x']),round(233.5+t['y'])
                        rgb.crop((x-28,y-28,x+28,y+28)).resize((168,168)).save(review/f'food-{name}-{i}.png')
                rows.append(row)
            child.stdin.close()
            if child.wait():
                raise RuntimeError('Frozen controller replay failed')
        hitlog.seek(0)
        for line in hitlog:
            event = json.loads(line)
            slot,i = event['slot'],event['index']
            rows[slot-1]['outlineFrames'] += 1
            rows[slot-1]['outlineObjects'] += len(event['hits'])
            if review:
                with Image.open(paths[slot,i]) as image:
                    img = image.convert('RGB')
                draw = ImageDraw.Draw(img)
                for obj in event['hits']:
                    x,y,r = 192+obj['x'],233.5+obj['y'],obj['r']
                    draw.ellipse((x-r,y-r,x+r,y+r),outline='yellow',width=1)
                img.save(review/f'outline-{slot}-{i}.png')
    return dict(
        source='Frozen Grow67 exploration screenshots of automated play; all eight slots.',
        comparison='Frozen Grow68 readImage on the same pixels, independently per frame.',
        originalFailureSlot=1,independentSlots=list(range(2,9)),bySlot=rows,
        totalPost60Frames=sum(r['post60Frames'] for r in rows),
        independentPost60Frames=sum(r['post60Frames'] for r in rows[1:]),
        nearbyPreySelections=sum(r['nearbyPreySelections'] for r in rows[1:]),
        paletteMatchedFrames=sum(r['paletteMatchedFrames'] for r in rows[1:]),
        paletteMatchedEncounters=sum(r['paletteMatchedEncounters'] for r in rows[1:]),
        encounterRule='Same slot, successive matched observations <=250 ms apart and centers <=50 px apart.',
        shortestSameSlotGapMs=round(minimum_gap,1) if minimum_gap is not None else None,
        paletteCoverageRange=[round(min(fractions),4), round(max(fractions),4)] if fractions else None)

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('trace',type=Path)
    parser.add_argument('--review-dir',type=Path)
    args=parser.parse_args()
    print(json.dumps(run(args.trace,args.review_dir),indent=2))
