"""Screen native screenshots independently of logged target/edibility decisions."""
import argparse
from collections import Counter
from io import BytesIO
import json
from math import hypot
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from windows import COHORTS, frame_path

WIDTH, HEIGHT = 384, 467
CONNECTIVITY = np.ones((3,3), dtype=np.uint8)


def candidates(image, hud):
    rgb = np.asarray(image.convert('RGB'))
    hi, lo = rgb.max(axis=2), rgb.min(axis=2)
    # Arena and ordinary grid lines are darker than this screen. Bright central
    # letters are counted independently. Exclude the minimap and its caption.
    mask = hi >= 84
    mask[57:171,256:] = False
    white = (lo >= 196) & (hi-lo <= 50)
    labels,count = ndimage.label(mask,structure=CONNECTIVITY)
    if not count:
        return []
    areas = np.bincount(labels.ravel(), minlength=count+1)
    result = []
    for index,bounds in enumerate(ndimage.find_objects(labels),1):
        ys,xs = bounds
        x0,x1,y0,y1 = xs.start,xs.stop,ys.start,ys.stop
        width,height = x1-x0,y1-y0
        radius = max(width,height)/2
        if not (12 <= radius <= .9*hud and min(width,height)/max(width,height) >= .72):
            continue
        if (x0<=1 or y0<=1 or x1>=WIDTH-1 or y1>=HEIGHT-1 or
            (x1>253 and y1>54 and y0<174)):
            continue
        area = int(areas[index])
        if area/(width*height) < .53:
            continue
        x,y = (x0+x1)/2,(y0+y1)/2
        if hypot(x-WIDTH/2,y-HEIGHT/2) < .88*hud + .72*radius:
            continue
        # Count the game's high-contrast lettering inside a central box.
        dx,dy = min(22, .64*radius),min(8, .32*radius)
        core = np.s_[int(y-dy):int(y+dy)+1,int(x-dx):int(x+dx)+1]
        ink = int(np.count_nonzero(white[core] & (labels[core] == index)))
        if ink < 9:
            continue
        result.append({'x':x-WIDTH/2,'y':y-HEIGHT/2,'r':radius,'letters':ink})
    return result


def selected_body(candidate, row):
    target=row.get('target') or {}
    if row['kind'] != 'main-view-NPC' or target.get('mapOnly') or not target.get('npc'):
        return False
    radius=target.get('visualR',target['r'])
    return (hypot(candidate['x']-target['x'],candidate['y']-target['y']) <=
            max(12,.35*candidate['r']) and
            abs(radius-candidate['r']) <= max(5,.22*candidate['r']))


def preview(z, directory, data, output):
    # Review all flagged frames with an unmatched body, including singleton flags.
    data = [d for d in data if any(not p['matchedSelected'] for p in d['candidates'])]
    if not data:
        return
    for page in range(0,len(data),20):
        batch=data[page:page+20]
        w,h,row_title,cols=192,234,19,5
        sheet=Image.new('RGB',(w*cols,((len(batch)+cols-1)//cols)*(h+row_title)),'#10191d')
        title=ImageDraw.Draw(sheet)
        for i,item in enumerate(batch):
            im=Image.open(BytesIO(z.read(frame_path(directory,item)))).convert('RGB')
            im=im.resize((w,h),Image.Resampling.LANCZOS)
            box=ImageDraw.Draw(im)
            for p in item['candidates']:
                x,y,r=(p['x']+WIDTH/2)/2,(p['y']+HEIGHT/2)/2,p['r']/2+2
                box.ellipse((x-r,y-r,x+r,y+r),outline='#ffd275')
            x,y=i%cols*w,i//cols*(h+row_title)
            sheet.paste(im,(x,y+row_title))
            title.text((x+4,y+3),f"{item['i']} R{item['hud']} {item['kind']}",fill='white')
        sheet.save(output.with_name(output.stem+f'-{page//20+1}.jpg'))


def main(archive, output):
    output.mkdir(parents=True,exist_ok=True)
    result = {}
    with ZipFile(archive) as z:
        names=set(z.namelist())
        for cohort,directory in COHORTS:
            counts=Counter(frames=0,flaggedFrames=0,unselectedFlaggedFrames=0,
                           flaggedBodies=0,matchedSelectedBodies=0,unmatchedBodyFrames=0)
            signals=[]
            rows=(json.loads(line) for line in z.open(f'{directory}/samples.jsonl'))
            for row in rows:
                if not 50 <= (row.get('hud') or 0) <= 79 or row.get('originalCanvas') != [WIDTH,HEIGHT]:
                    continue
                member=frame_path(directory,row)
                if member not in names:
                    continue
                with Image.open(BytesIO(z.read(member))) as image:
                    if image.size != (WIDTH,HEIGHT):
                        continue
                    found=candidates(image,row['hud'])
                counts['frames']+=1
                if not found:
                    continue
                counts['flaggedFrames']+=1
                if row['kind'] != 'main-view-NPC':
                    counts['unselectedFlaggedFrames']+=1
                for candidate in found:
                    candidate['matchedSelected']=selected_body(candidate,row)
                selected=sum(candidate['matchedSelected'] for candidate in found)
                counts['flaggedBodies']+=len(found)
                counts['matchedSelectedBodies']+=selected
                counts['unmatchedBodyFrames']+=int(selected!=len(found))
                signals.append({key:row[key] for key in ('i','hud','frame','kind','eligibleNpc')}
                               | {'candidates':found})
            result[cohort]={'counts':dict(counts),'signals':signals}
            preview(z,directory,signals,output/f'{cohort}-pixel-screen.jpg')
    (output/'pixel-screen.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({key:data['counts'] for key,data in result.items()},indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('archive',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    main(args.archive,args.output)
