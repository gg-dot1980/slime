"""Locate early mobile swallow windows in the private diagnostic archive."""
import argparse
import hashlib
import json
from io import BytesIO
from math import ceil
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

from PIL import Image, ImageDraw


COHORTS = (
    ('grow56-v213', 'mobile-continuation/private/grow56-v213-edge-20261129'),
    ('grow56-v222', 'mobile-continuation/private/grow56-v222-contour-20261129'),
    ('grow57-v222', 'private/pair58-native-diagnostic'),
)
PREFIXES = ('吞下', 'Ate ')
LABELS = {'main-view-NPC':'NPC', 'white-scout':'scout', 'food':'food', 'none':'none'}


def frame_path(directory, row):
    frame = row.get('frame')
    return str(PurePosixPath(directory)/'frames'/Path(frame).name) if frame else ''


def find_windows(z, directory):
    raw = z.read(f'{directory}/samples.jsonl')
    rows = [json.loads(line) for line in raw.splitlines()]
    names = set(z.namelist())
    def has_frame(row):
        return row.get('originalCanvas') == [384, 467] and frame_path(directory, row) in names

    def in_band(row):
        return 50 <= (row.get('hud') or 0) <= 79
    windows = []
    for index, row in enumerate(rows[1:], 1):
        toast = row.get('toast') or ''
        if not in_band(row) or not toast.startswith(PREFIXES) or toast == rows[index - 1].get('toast'):
            continue
        selected = []
        for sample in reversed(rows[:index + 1]):
            delta = row['recordAt'] - sample['recordAt']
            if delta > 2000:
                break
            if delta >= 0 and has_frame(sample):
                selected.append(sample)
        if not any(sample['i'] < row['i'] for sample in selected):
            continue
        windows.append({
            'onset': row, 'before': rows[index-1], 'frames': list(reversed(selected)),
            'after': [r for r in rows[index+1:index+5] if has_frame(r)],
        })
    return {
        'sourceSha256': hashlib.sha256(raw).hexdigest(),
        'allRows': len(rows),
        'earlyRows': sum(in_band(row) for row in rows),
        'earlyFrames': sum(in_band(row) and has_frame(row) for row in rows),
        'unselectedEligible': [
            row for row in rows if in_band(row) and has_frame(row) and row['eligibleNpc'] > 0
            and row['kind'] != 'main-view-NPC'
        ],
        'events': windows,
    }


def sheet(z, directory, window, destination, *, indices=None):
    before = window['frames']
    rows = before + window['after']
    if indices is not None:
        rows = [r for r in rows if r['i'] in indices]
    columns = 4
    width, height, head = 216, 263, 23
    img = Image.new('RGB', (columns*width, ceil(len(rows)/columns)*(height+head)), '#10191d')
    draw = ImageDraw.Draw(img)
    onset = window['onset']
    for i, row in enumerate(rows):
        x, y = i%columns*width, i//columns*(height+head)
        frame = Image.open(BytesIO(z.read(frame_path(directory,row)))).convert('RGB')
        frame.thumbnail((width,height),Image.Resampling.LANCZOS)
        img.paste(frame,(x,y+head))
        delta = round(row['recordAt']-onset['recordAt'])
        phase = 'E' if row['i']==onset['i'] else ' '
        draw.text((x+3,y+4),
                  f"{phase} {row['i']} {delta:+}ms R{row['hud']} {LABELS.get(row['kind'], '?')} e{row['eligibleNpc']}",
                  fill='#a3f3d1' if phase=='E' else '#e9f7f4')
    img.save(destination)


def unselected_sheet(z, directory, rows, destination):
    if not rows:
        return
    columns = 5
    cell_w, cell_h, title = 192, 234, 19
    result = Image.new('RGB',(columns*cell_w,ceil(len(rows)/columns)*(cell_h+title)),'#10191d')
    labels = ImageDraw.Draw(result)
    for i, row in enumerate(rows):
        left, top = i%columns*cell_w, i//columns*(cell_h+title)
        frame = Image.open(BytesIO(z.read(frame_path(directory,row)))).convert('RGB')
        frame = frame.resize((cell_w,cell_h),Image.Resampling.LANCZOS)
        marks=ImageDraw.Draw(frame)
        for obj in row['objects']:
            if not obj.get('npc') or obj.get('isRed') or obj.get('clipped'):
                continue
            if (obj['r']+max(1.4,.07*obj['r']))*1.08>row['hud']-.5:
                continue
            x,y=(obj['x']+192)/2,(obj['y']+233.5)/2
            r=max(5,obj.get('visualR',obj['r'])/2+2)
            marks.ellipse((x-r,y-r,x+r,y+r),outline='#ffd275',width=1)
        result.paste(frame,(left,top+title))
        labels.text((left+4,top+3),f"{row['i']} R{row['hud']} {LABELS[row['kind']]}",fill='white')
    result.save(destination)


def main(archive, output):
    output.mkdir(parents=True, exist_ok=True)
    result = {}
    with ZipFile(archive) as z:
        for cohort, directory in COHORTS:
            group = find_windows(z, directory)
            for event in group['events']:
                identifier = str(event['onset']['i'])
                sheet(z,directory,event,output/f'{cohort}-{identifier}.jpg')
            unselected_sheet(z,directory,group['unselectedEligible'],output/f'{cohort}-unselected.jpg')
            result[cohort] = group
    (output/'windows.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
    print(json.dumps({c:{**{k:v for k,v in x.items() if k not in ('events','unselectedEligible')},
        'unselectedEligibleFrames':len(x['unselectedEligible']),'events':[
        {'first':w['frames'][0]['i'],'onset':w['onset']['i'],'before':w['before']['hud'],'after':w['onset']['hud'],
         'availableFrames':len(w['frames'])} for w in x['events']]} for c,x in result.items()},indent=2))


if __name__ == '__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('archive',type=Path)
    ap.add_argument('output',type=Path)
    args=ap.parse_args()
    main(args.archive,args.output)
