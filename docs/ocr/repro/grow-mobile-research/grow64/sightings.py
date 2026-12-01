"""Independently locate candidate named prey. Cache hit indices for image review."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'grow63/encounters'))
from pixels import candidates

def inspect(trace, output):
    samples=json.loads(trace.read_text())['samples']
    folder=trace.parent/trace.stem
    hits=[]
    late=[(i,s) for i,s in enumerate(samples) if s['size']>=60]
    assert len(list(folder.glob('*.png')))==len(late)
    thumbs=[]
    for i,s in late:
        with Image.open(folder/f'{i}.png') as image:
            assert image.size==(384,467)
            for x,y,r in candidates(image,s['size']):
                key=f"{i}.{len(hits)}"
                hits.append(dict(id=key,i=i,x=x,y=y,r=r))
                span=max(32,min(108,r+10))
                cx,cy=192+x,233.5+y
                thumb=image.crop((int(cx-span),int(cy-span),int(cx+span),int(cy+span))).convert('RGB').resize((85,85))
                thumbs.append((key,thumb))
    for start in range(0,len(thumbs),48):
        items=thumbs[start:start+48]
        sheet=Image.new('RGB',(6*92,((len(items)+5)//6)*104))
        draw=ImageDraw.Draw(sheet)
        for j,(key,thumb) in enumerate(items):
            x,y=j%6*92,j//6*104
            sheet.paste(thumb,(x,y+16));draw.text((x,y),key,fill='white')
        sheet.save(output.parent/f'{trace.stem}-review-{start}.jpg')
    output.write_text(json.dumps(dict(frames=len(late),hits=hits)))
if __name__=='__main__':
    inspect(Path(sys.argv[1]),Path(sys.argv[2]))
