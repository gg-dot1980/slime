from hashlib import sha256
from pathlib import Path
import argparse
here=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description='Build the experimental v2.22 edge hazard tracker restricted to complete visual dropouts on frozen Grow80.')
parser.add_argument('base',type=Path)
parser.add_argument('output',type=Path)
args=parser.parse_args()
base=args.base
assert sha256(base.read_bytes()).hexdigest()=='b7164e6161691850177ad07d50fb6052cfbc2762d4b448b2ce7cdbfdfae50a39'
s=base.read_text()
i=s.rindex('function createCurrentEditionController(edition){')
prefix=s[:i]
part=s[i:]
part=part.replace('const mapRead=createSlimeMapReader(edition), route=makeRoute(true,.5);',
    'const mapRead=createSlimeMapReader(edition), route=makeRoute(true,.5);\n  const retainEdge=createEdgeHazardMemory();',1)
part=part.replace('if(m)bodies[matched[i]]=body;else bodies.push(body);',
    'body.confirmedSafeOptical=!!o.optical && !body.red && o.rMax < (r-.5)*1.08;\n      if(m)bodies[matched[i]]=body;else bodies.push(body);',1)
part=part.replace('const allowed=pursuit.filter(bodies,px,py,r,now);',
    'retainEdge(bodies,px,py,r,now);\n    const allowed=pursuit.filter(bodies,px,py,r,now);',1)
assert part.count('retainEdge(')==1 and part.count('confirmedSafeOptical')==1
args.output.write_text(prefix+(here/'memory.js').read_text()+'\n'+part)
