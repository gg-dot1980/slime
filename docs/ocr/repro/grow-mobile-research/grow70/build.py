"""Rebuild Grow70 from its frozen standalone parent."""
import hashlib
from pathlib import Path
import sys
parent,output=map(Path,sys.argv[1:])
assert hashlib.sha256(parent.read_bytes()).hexdigest()=='dd6f7bea778388959678c5242f0b02307f866ea1b63d8d7baecb439f527bc28d'
s=parent.read_text()
def edit(old,new,n=1):
    global s
    assert s.count(old)==n,old
    s=s.replace(old,new)
edit(" if (portraitMobile && map?.player)", """ const mobile70=runStrategy==='grow-23' && source.clientWidth>=300 && source.clientWidth<=540 &&
   source.clientHeight>source.clientWidth && source.clientHeight<=1000 &&
   source.ownerDocument?.defaultView?.matchMedia?.('(pointer: coarse)').matches;
 if(map && mobile70) map.mobilePursuit70=true;
 if (portraitMobile && map?.player)""")
edit("    geometry=runStrategy", """    inside70=p.x-p.bw/2>2 && p.x+p.bw/2<w-2 && p.y-p.bh/2>2 && p.y+p.bh/2<h-2,
    masked70=mobile70 && radius>=60 && labelSeen && p.clipped && inside70 && p.r>18*ratio &&
      p.r<radius*ratio*1.18 && Math.min(p.bw,p.bh)>.78*Math.max(p.bw,p.bh),
    fit70=masked70?refineSlimeGeometry(image,w,h,{...p,clipped:false}):null,
    measured70=fit70 && fit70.confidence>=.90 && Math.hypot(fit70.x-p.x,fit70.y-p.y)<.15*p.r &&
      fit70.r*1.08+2*ratio < (radius-.5)*ratio && !hasDangerLabel(image,w,h,p,ratio),
    geometry=measured70?fit70:runStrategy""")
edit("clipped:p.clipped,dangerRadius:p.clipped?r+50:r,", """clipped:p.clipped,dangerRadius:p.clipped?r+50:r,
    ...(measured70?{maskUpper70:Math.max(r*1.08+2,visualR*.90+2)}:{}),""")
edit('const sideBound59 = finite(o.edgeUpper69)', 'const sideBound59 = finite(o.maskUpper70) || finite(o.edgeUpper69)',2)
edit('o.edgeUpper69 ?? o.sideUpper59','o.maskUpper70 ?? o.edgeUpper69 ?? o.sideUpper59',2)
edit('if (portraitMobile && radius>=60 && npc && labelSeen)', 'if (mobile70 && radius>=60 && npc && labelSeen)')
edit('anchor,velocity,now,r) {','anchor,velocity,now,r,halfWidth=192) {')
edit('Math.abs(anchor.x)<192-','Math.abs(anchor.x)<halfWidth-')
edit('map?.viewWidth===384 && map.viewHeight===467 && map.pixelRatio===1 &&','(map?.mobilePursuit70 || map?.viewWidth===384 && map.viewHeight===467 && map.pixelRatio===1) &&')
edit('prior?.anchor,velocity,now,r);','prior?.anchor,velocity,now,r,map.viewWidth/2);')
edit('const after=features69.after &&', 'const after=features69.after && map.viewWidth===384 && map.viewHeight===467 && map.pixelRatio===1 &&')
output.write_text(s)
