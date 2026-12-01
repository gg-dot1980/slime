import hashlib,sys
from pathlib import Path
parent,output=map(Path,sys.argv[1:])
assert hashlib.sha256(parent.read_bytes()).hexdigest()=='c59db34486d7f02bacedbfe196f8711f6ae09c56ef83b7b5108a6796980262a4'
s=parent.read_text()
def edit(old,new,n=1):
 global s
 assert s.count(old)==n,old
 s=s.replace(old,new)
edit('function planGrow47(',Path(__file__).with_name('pursuit.js').read_text()+'\nfunction planParent68(')
edit('   const part = found.at(-1);','''   const part = found.at(-1);
   part.edge69=(minX<=1 || maxX>=W-2) && minY>1 && maxY<H-2 &&
     !uiMasks.some(rect=>(maxX+1)*scale>=rect.x-scale && minX*scale<=rect.x+rect.w+scale &&
       (maxY+1)*scale>=rect.y-scale && minY*scale<=rect.y+rect.h+scale);''')
edit('  if (portraitMobile && radius >= 60 && selfOutline68', '''  if (portraitMobile && radius>=60 && npc && labelSeen) {
    object.fill69=fill69(image,p); object.edge69=!!p.edge69;
  }
  if (portraitMobile && radius >= 60 && selfOutline68''')
edit('    const sideBound59 = finite(o.sideUpper59)', '    const sideBound59 = finite(o.edgeUpper69) || finite(o.sideUpper59)',2)
edit('Math.max(upper, o.sideUpper59)','Math.max(upper, o.edgeUpper69 ?? o.sideUpper59)',2)
edit('    let firstLeg, foodGrowth', '    let firstMeal69=null,pairValue69=0;\n    let firstLeg, foodGrowth',2)
edit('          if (aim60 && aimableBody60(o)) visiblePreyGrowth += g;', '''          if (aim60 && aimableBody60(o)) {
            visiblePreyGrowth += g;
            if (features69.pair && r>=60 && g>0) {
              if (!firstMeal69) firstMeal69={o,t,g};
              else if (t-firstMeal69.t<=1.4 && firstMeal69.o.x*o.x+firstMeal69.o.y*o.y>0)
                pairValue69=Math.max(pairValue69,(firstMeal69.g+g)/(1+t));
            }
          }''',2)
edit('aimEvidence60: {firstLeg, foodGrowth','aimEvidence60: {...(pairValue69?{pairValue69}:{}),firstLeg, foodGrowth',2)
edit('    chosen = chooseGrowthPhase63(chosen, safe, r);','    chosen = route69(chooseGrowthPhase63(chosen, safe, r),safe,map.after69,localHazards.length>0);',2)
edit('  const baseline = chooseInward58(chosen','  if(chosen.action69) return describeChoice58(chosen);\n  const baseline = chooseInward58(chosen',2)
edit('let grow23OverrunStreak=0','let lastBiteNode69=null;\nlet grow23OverrunStreak=0')
edit('  const analogJoystick =', '''  const visibleToast69=doc.getElementById('toast');
  const node69=visibleToast69?.firstChild;
  if(analysis.map) analysis.map.bite69=!!node69 && node69!==lastBiteNode69 &&
    visibleToast69.classList.contains('show') && /^(?:吞下|Ate )/.test(node69.textContent);
  lastBiteNode69=node69;
  const analogJoystick =''')
output.write_text(s)
