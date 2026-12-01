"""Build Grow68 from the pinned Grow67 mobile controller."""
import hashlib
import sys
from pathlib import Path

parent, output = map(Path, sys.argv[1:])
if hashlib.sha256(parent.read_bytes()).hexdigest() != '78ab8b0150557c480a7e922432cd57f54c38ae1e8746fb2298759fe37edb6156':
    raise ValueError('Expected frozen Grow67 controller')
source = parent.read_text()

def replace(old, new, count):
    global source
    if source.count(old) != count:
        raise ValueError(f'Expected {count} matches for {old}')
    source = source.replace(old, new)

replace('function readImage(', Path(__file__).with_name('self-outline.js').read_text()+'\nfunction readImage(',1)
replace('  return {x,y,r,visualR,...(foodPair', '  const object = {x,y,r,visualR,...(foodPair',1)
end = 'vy:npc&&match?clamp((match.vy||0)*.65+((y-match.y)/dt+(measuredCamera?.y??camera.y))*.35):0};'
replace(end, end+'''
  if (portraitMobile && radius >= 60 && selfOutline68(image,radius,p,object)) object.selfOutline68 = true;
  return object;''',1)
replace('o.edible = (!o.clipped', 'o.edible = !o.selfOutline68 && (!o.clipped',2)
output.write_text(source)
