"""Compare independently segmented visible bodies to the replay's eligible objects."""
import sys,json,math
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
from scipy import ndimage

def candidates(image,hud):
    rgb=np.asarray(image.convert('RGB'))
    hi,lo=rgb.max(axis=2),rgb.min(axis=2)
    mask=hi>=84
    mask[57:171,256:]=False
    white=(lo>=196)&(hi-lo<=50)
    labels,count=ndimage.label(mask,structure=np.ones((3,3),dtype=np.uint8))
    areas=np.bincount(labels.ravel(),minlength=count+1)
    out=[]
    for index,(ys,xs) in enumerate(ndimage.find_objects(labels),1):
        x0,x1,y0,y1=xs.start,xs.stop,ys.start,ys.stop
        w,h=x1-x0,y1-y0
        r=max(w,h)/2
        if not (12<=r<=.9*hud and min(w,h)/max(w,h)>=.72):continue
        if x0<=1 or y0<=1 or x1>=383 or y1>=466 or (x1>253 and y1>54 and y0<174):continue
        if areas[index]/(w*h)<.53:continue
        x,y=(x0+x1)/2,(y0+y1)/2
        if math.hypot(x-192,y-233.5)<.88*hud+.72*r:continue
        dx,dy=min(22,.64*r),min(8,.32*r)
        core=np.s_[int(y-dy):int(y+dy)+1,int(x-dx):int(x+dx)+1]
        if np.count_nonzero(white[core] & (labels[core]==index))>=9:out.append((x-192,y-233.5,r))
    return out

def matches(hit,body):
    x,y,r=hit
    return math.hypot(x-body['x'],y-body['y'])<=max(12,.35*r) and abs((body.get('visualR') or body['r'])-r)<=max(5,.22*r)

def screen(p):
    rows=[json.loads(line) for line in (p/'samples.jsonl').read_text().splitlines()]
    bodies=json.loads((p/'edible.json').read_text())
    assert len(rows)==len(bodies)
    positive=[]
    for r,objs in zip(rows,bodies):
        if r['hud']<60:continue
        with Image.open(p/'frames'/r['frame']) as im:
            assert im.size==(384,467)
            hits=candidates(im,r['hud'])
        chosen=r['target'] if r['kind']=='main-view-NPC' else None
        positive.append(dict(i=r['i'],at=r['capturedAt']['end'],
            hits=[dict(x=h[0],y=h[1],r=h[2],edible=any(matches(h,b) for b in objs),
                       selected=bool(chosen and matches(h,chosen))) for h in hits]))
    (p/'pixel-results.json').write_text(json.dumps(positive))
    points=[h for f in positive for h in f['hits']]
    print(p.name,'post60',len(positive),'independent',len(points),'eligible',sum(h['edible'] for h in points),'selected',sum(h['selected'] for h in points))
if __name__=='__main__':screen(Path(sys.argv[1]))
