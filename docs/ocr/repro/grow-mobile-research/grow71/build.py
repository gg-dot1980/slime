"""Bound the size of newly entering NPCs from a verified interior highlight."""
import hashlib,sys
from pathlib import Path
parent,output=map(Path,sys.argv[1:])
assert hashlib.sha256(parent.read_bytes()).hexdigest()=='0cf8710c129faa7cd698d6e2a0b896c2c33d4041f535f86a281e87dc943ac386'
s=parent.read_text()
def edit(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
edit('   part.edge69=',"""   part.entryEdges71=Number(minX<=1)+Number(maxX>=W-2)+Number(minY<=1)+Number(maxY>=H-2);
   part.edge69=""")
edit("    fit70=masked70?", """    edgeCount71=p.entryEdges71,
    entry71=mobile70 && radius>=60 && labelSeen && p.clipped && !masked70 && edgeCount71===1 &&
      p.r>=20*ratio && p.r<radius*ratio && Math.min(p.bw,p.bh)>.66*Math.max(p.bw,p.bh),
    fit70=(masked70||entry71)?""")
edit("    geometry=measured70?fit70:", """    entryFit71=entry71 && fit70 && fit70.confidence>=.91 &&
      Math.hypot(fit70.x-p.x,fit70.y-p.y)<.28*p.r &&
      Math.min(fit70.x,w-fit70.x,fit70.y,h-fit70.y)>.55*fit70.r &&
      Math.max(fit70.r*1.12+3*ratio,p.r*1.03+2*ratio)*1.08<(radius-.5)*ratio &&
      !hasDangerLabel(image,w,h,p,ratio),
    geometry=(entryFit71||measured70)?fit70:""")
edit("    measured70=fit70 &&","    measured70=masked70 && fit70 &&")
edit("...(measured70?{maskUpper70:","...(entryFit71?{entryFit71:true,maskUpper70:Math.max(r*1.12+3,visualR*1.03+2)}:measured70?{maskUpper70:")
output.write_text(s)
