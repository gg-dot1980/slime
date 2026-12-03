"""Rebuild the single-mechanism food contact experiment."""
from hashlib import sha256
from pathlib import Path
import sys
src=Path(sys.argv[1]).read_bytes()
assert sha256(src).hexdigest()=='1c9dea6bfea6f0e8efbe428a81d630f84c1a4889cd8ab52b4e7d44b278bb236d'
s=src.decode()
a='        x+=speed*dx*dt+(u-speed*dx)*slow; y+=speed*dy*dt+(v-speed*dy)*slow;'
b='          if(!foodHit.has(f)&&hyp(f.x-x,f.y-y)<r+9)'
assert s.count(a)==s.count(b)==1
s=s.replace(a,'        const prevX=x, prevY=y;\n'+a)
s=s.replace(b,'''          const sx=x-prevX, sy=y-prevY, lengthSquared=sx*sx+sy*sy;
          const along=lengthSquared ? Math.max(0,Math.min(1,((f.x-prevX)*sx+(f.y-prevY)*sy)/lengthSquared)) : 0;
          if(!foodHit.has(f)&&hyp(f.x-prevX-along*sx,f.y-prevY-along*sy)<r+9)''')
Path(sys.argv[2]).write_text(s)
