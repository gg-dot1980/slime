"""Apply the Grow65 minimap search policy to the frozen Grow64 research source."""
import hashlib
from pathlib import Path
import sys

source, destination=map(Path,sys.argv[1:])
assert hashlib.sha256(source.read_bytes()).hexdigest()=="b77d4b1573012dbed185568f02e25094f882e047424752c30d432339915d3ae7"
html=source.read_text()
def edit(old,new,n):
    global html
    assert html.count(old)==n,old
    html=html.replace(old,new)
core=Path(__file__).with_name("search.js").read_text()
edit("function insideSearchView64(",core+"\nfunction insideSearchView64(",1)
edit("const dots = Array.isArray(map.growMarkers) ? map.growMarkers.filter(m => m.red === false) : map.opportunities || [];",
     "const dots = map.white65 || (Array.isArray(map.growMarkers) ? map.growMarkers.filter(m => m.red === false) : map.opportunities || []);",2)
edit("growth: 0, eta, utility, pursuitOnly: true,", "growth: 0, eta, utility, pursuitOnly: true, ...(map.white65 && !m.mobileScout56 ? {marker65:m} : {}),",2)
i="      const near = scouts.filter"
a=html.index(i); b=html.index("\n    }",a)
edit(html[a:b],"      viewDots64.push(...region65(scouts,map,r,speed));",2)
edit("insideSearchView64(p.x-x, p.y-y, p.r, r)","insideSearchView64(p.x+(p.marker65.vx||0)*Math.min(t,.8)-x, p.y+(p.marker65.vy||0)*Math.min(t,.8)-y, p.r, r)",2)
edit("{routes:safe, describe:describeChoice58}", "{routes:safe, describe:describeChoice58, region:viewDots64}",2)
i="  const contexts = active ? new Map() : null;"
a=html.index(i); b=html.index("  let choice;",a)
edit(html[a:b],"""  const observed = active && map.player && map.width>0 && map.height>0 && Array.isArray(map.growMarkers) && Number.isFinite(now)
    ? mapTracks65(map,now,heading?.mapHistory65) : null;
  const contexts = observed ? new Map() : null;
  const base = planGrowParent62(objects,r,observed ? {...map,white65:observed.dots} : map,speed,velocity,heading,edition,now,toast,analog,contexts);
  const finish = d => {
    if (observed) Object.defineProperty(d,'mapHistory65',{value:observed.memory});
    return d;
  };
  const context = contexts?.get(base.aimEvidence60);
  if (!context || base.eligibleNpc || base.escaping || base.recovering || base.nearWall58 ||
      base.mapStatus!=='visible') return finish(base);
  const anchor=context.region[0], predictedX=anchor.x+(anchor.marker65.vx||0)*.8,
        predictedY=anchor.y+(anchor.marker65.vy||0)*.8;
  const remaining = route=>Math.hypot(predictedX-route.endX,predictedY-route.endY);
  const oldTime=base.aimEvidence60.viewEntry64?.t ?? Infinity;
""",1)
edit("    if (!entry || entry.t+.299999>oldTime || Math.hypot(route.x-base.x,route.y-base.y)<1e-8) continue;",
"""    if (Math.hypot(route.x-base.x,route.y-base.y)<1e-8) continue;
    if (entry ? entry.t+.299999>oldTime :
        (Number.isFinite(oldTime) || remaining(base)-remaining(route)<Math.max(100,.4*speed))) continue;""",1)
a=html.index("    if (!choice || entry.t<choice");b=html.index("\n}",a)
edit(html[a:b],"""    const bestTime=choice?.aimEvidence60.viewEntry64?.t ?? Infinity;
    const time=entry?.t ?? Infinity;
    if (!choice || time<bestTime || (time===bestTime &&
        (Number.isFinite(time) ? route.score>choice.score : remaining(route)<remaining(choice)))) choice=route;
  }
  if (!choice) return finish(base);
  const entry=choice.aimEvidence60.viewEntry64, dot=entry?.dot || anchor;
  return finish({...context.describe({...choice,target:dot}),scoutView64:{
    mode:entry?'entry':'approach',entry:entry?.t ?? null,parentEntry:Number.isFinite(oldTime)?oldTime:null,
    moving:Number.isFinite(dot.marker65.vx),neighbors:dot.region65.neighbors,
    danger:dot.region65.danger,likelySmall:dot.region65.likelySmall}});""",1)
destination.write_text(html)
