"""Build the public single-file Grow66 from the exact Grow65 controller."""
import hashlib,sys
from pathlib import Path
src,out=map(Path,sys.argv[1:]);assert hashlib.sha256(src.read_bytes()).hexdigest()=='7555d62963ee7b4e532ca559453d6ff689ea63443aff7085ce3076378f148af5'
s=src.read_text()
def edit(a,b,n):
    global s
    assert s.count(a)==n,a
    s=s.replace(a,b)
edit('function insideSearchView64(',Path(__file__).with_name('occlusion.js').read_text()+'\nfunction insideSearchView64(',1)
edit('  const base = planGrowParent62(objects,r,observed ? {...map,white65:observed.dots}',
'''  const blind=observed ? occludedPoint66(map,observed,heading,now,r) : null;
  const blindPath=blind ? {x:(blind.x-map.player.x)*10400/map.width,y:(blind.y-map.player.y)*7200/map.height,
      r:blind.r,ttl:(1600-now+blind.seen)/1000} : null;
  const base = planGrowParent62(objects,r,observed ? {...map,white65:observed.dots,blindPath}''',1)
edit("    if (observed) Object.defineProperty(d,'mapHistory65',{value:observed.memory});",
'''    if (observed) {
      d=finishBlind66(d,contexts.get(d.aimEvidence60),blind,map,now,r);
      Object.defineProperty(d,'mapHistory65',{value:observed.memory});
      if (!d.escaping && !d.recovering && !d.eligibleNpc && !d.nearWall58 && d.mapStatus==='visible')
        Object.defineProperty(d,'blindState66',{value:{at:now,player:map.player,point:blind}});
    }''',1)
edit('if (!context || base.eligibleNpc','if (!context?.region.length || base.eligibleNpc',1)
edit('    let viewEntry64;','    let viewEntry64, blindEntry66;',2)
edit('      if (!viewEntry64 && viewDots64.length) {','''      if (map?.blindPath && blindEntry66==null && t<=map.blindPath.ttl &&
          insideSearchView64(map.blindPath.x-x,map.blindPath.y-y,map.blindPath.r,r)) blindEntry66=t;
      if (!viewEntry64 && viewDots64.length) {''',2)
edit('...(viewEntry64 ? {viewEntry64} : {})','...(viewEntry64 ? {viewEntry64} : {}), ...(blindEntry66!=null ? {blindEntry66} : {})',2)
edit('if (viewDots64.length && chosen.aimEvidence60','if ((viewDots64.length || map?.blindPath) && chosen.aimEvidence60',2)
out.write_text(s)
