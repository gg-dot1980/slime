import json,subprocess,tempfile,sys
from pathlib import Path
from PIL import Image
import numpy as np
from scipy import ndimage
import math
def candidates(image,hud):
    rgb=np.asarray(image.convert('RGB'))
    hi,lo=rgb.max(axis=2),rgb.min(axis=2)
    mask=hi>=84
    mask[69:147,269:370]=False
    white=(lo>=196)&(hi-lo<=50)
    labels,count=ndimage.label(mask,structure=np.ones((3,3),dtype=np.uint8))
    areas=np.bincount(labels.ravel(),minlength=count+1)
    out=[]
    for index,(ys,xs) in enumerate(ndimage.find_objects(labels),1):
        x0,x1,y0,y1=xs.start,xs.stop,ys.start,ys.stop
        w,h=x1-x0,y1-y0
        r=max(w,h)/2
        if not (12<=r<=.92*hud and min(w,h)/max(w,h)>=.55):continue
        if x0>265 and x1<374 and y0>64 and y1<151:continue
        if areas[index]/(w*h)<.53:continue
        x,y=(x0+x1)/2,(y0+y1)/2
        if math.hypot(x-192,y-233.5)<.63*hud:continue
        dx,dy=min(22,.64*r),min(8,.32*r)
        core=np.s_[int(y-dy):int(y+dy)+1,int(x-dx):int(x+dx)+1]
        if np.count_nonzero(white[core] & (labels[core]==index))>=9:out.append((x-192,y-233.5,r))
    return out


here=Path(__file__).resolve().parent
trace_root,output=map(Path,sys.argv[1:3])
output.mkdir(parents=True,exist_ok=True)
def inspect_frames(stem,samples):
 hits=[]
 for i,s in enumerate(samples):
  hud=s['size']
  if hud<60:continue
  with Image.open(trace_root/stem/f'{i}.png') as img:
   for x,y,r in candidates(img,hud):
    if r<=.92*hud and .75*(math.sqrt(hud*hud+.55*r*r)-hud)>=4:hits.append(i)
 return hits

for v in (70,71):
 allrows=[]
 for f in sorted(trace_root.glob('*-v2.*.json')):
  stem=f.stem; ss=json.loads(f.read_text())['samples']; hit=inspect_frames(stem,ss)
  idx=sorted({i for h in hit for i in range(max(h-7,0),min(len(ss),h+7)) if ss[i]['size']>=60})
  runs=[]
  for i in idx:
   if not runs or i!=runs[-1][-1]+1:runs.append([])
   runs[-1].append(i)
  for inds in runs:
   with tempfile.TemporaryDirectory() as tmp:
    rows=[]
    for i in inds:
     path=Path(tmp)/str(i);path.write_bytes(Image.open(trace_root/stem/f'{i}.png').convert('RGBA').tobytes());rows.append(dict(i=i,at=ss[i]['at'],size=ss[i]['size'],bite=ss[i]['bite'],path=str(path)))
    out=json.loads(subprocess.check_output(['node',str(here/'window-replay.cjs'),str(here.parent/f'grow{v}'/f'ocr-grow{v}.html'),stem[2:]],input=json.dumps(rows),text=True))
    allrows.extend([{**r,'slot':stem[0]} for r in out])
 (output/f'windows{v}.json').write_text(json.dumps(allrows))
 print(v,len(allrows),sum(any(o[4] for o in r['bodies']) for r in allrows),flush=True)
