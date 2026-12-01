"""Build Grow67 from the frozen Grow66 standalone controller."""
import hashlib
import sys
from pathlib import Path

parent, output = map(Path, sys.argv[1:])
assert hashlib.sha256(parent.read_bytes()).hexdigest() == '65e1c845104b4dbdaf34f038073fbda8395a47fdd36cd5662a50e01e5df4bdd7'
source = parent.read_text()
def replace(old, new, count):
    global source
    assert source.count(old) == count, old
    source = source.replace(old, new)

replace('function readImage(',Path(__file__).with_name('food-pair.js').read_text()+'\nfunction readImage(',1)
replace('  return {x,y,r,visualR,','''  const foodPair = portraitMobile && radius>=60 && npc && !labelSeen && !p.clipped && !geometry
    ? foodPair67(image,p) : null;
  return {x,y,r,visualR,...(foodPair ? {foodPair67:foodPair} : {}),''',1)
replace('    if (o.edible && !o.playerOutline57) meals.push(',
'''    if (o.edible && o.foodPair67) foods.push(...o.foodPair67);
    else if (o.edible && !o.playerOutline57) meals.push(''',2)
output.write_text(source)
