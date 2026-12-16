"""Regenerate diagnostic summaries from exported, de-identified records."""
from pathlib import Path
from statistics import mean
import sys,json,random,csv
D=Path(__file__).resolve().parent
def save(name,data):
 (D/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
def read(name):
 return [json.loads(x) for x in (D/name).read_text().splitlines()]
def score(x):
 return min(x['size'],200) if x['end']=='cutoff' or x['size']>=200 else 0
def blocked(xs):
 m=mean(xs);rng=random.Random(42)
 t=sorted(mean(rng.choices(xs,k=len(xs))) for _ in range(2000))
 return dict(mean=round(m,4),positive=sum(x>0 for x in xs),values=[round(x,4) for x in xs],ci=[round(t[49],4),round(t[1949],4)])
def summarize():
 checks=read('check.jsonl');branches=read('branch.jsonl')
 versions=['v2.13','v2.22'];blocks=sorted(set(x['block'] for x in branches))
 assert len(checks)==16 and len(set(x['id'] for x in checks))==16
 assert all(len(set(r['hash'] for r in x['results']))==1 and all(r['steps']==300 for r in x['results']) for x in checks)
 assert len(set(x['id'] for x in branches))==len(branches)
 assert all(all(r['prefix'] for r in x['results']) for x in branches)
 save('det-check.json',{x['id']:x['results'][0]['hash'] for x in checks})
 save('replay-index.json',{x['id']:x['results'][2]['hash'] for x in checks})
 counts={v:{str(t):sum(x['at']==t and x['v']==v and x['results'][0]['steps']>t*10 for x in branches) for t in [30,90]} for v in versions}
 branches=[x for x in branches if x['results'][0]['steps']>x['at']*10]
 assert all(n>=4 for c in counts.values() for n in c.values())
 out={}
 for i,arm in [(1,'memory'),(2,'margin')]:
  groups={};both=[];deaths={}
  for v in versions:
   rows=[x for x in branches if x['v']==v]
   diffs=[]
   for k in blocks:
    pair=[x['results'] for x in rows if x['block']==k]
    assert 1<=len(pair)<=2
    diffs.append(mean(score(p[i])-score(p[0]) for p in pair))
   groups[v]=blocked(diffs);both.append(diffs)
   deaths[v]=[sum(score(r['results'][j])==0 for r in rows) for j in (0,i)]
  pooled=blocked(list(map(mean,zip(*both))))
  changed=sum(x['results'][i]['hash']!=x['results'][0]['hash'] for x in branches)
  ok=len(blocks)==8 and pooled['mean']>=3 and pooled['positive']>4 and all(x['mean']>=0 for x in groups.values()) and all(a>=b for a,b in deaths.values())
  out[arm]=dict(groups=groups,pooled=pooled,deaths=deaths,changed=changed,screen=ok)
 # Calibration target is a binary observation per branch, not a pass probability.
 # Exclude entire seed blocks and use only the unmodified baseline.
 data=[]
 for x in branches:
  r=x['results'][0];before=r['samples'][x['at']//30-1]
  data.append((x['block'],x['v'],x['at'],int(score(r)-before>=20)))
 pred=[]
 for k,v,t,y in data:
  train=[a for a in data if a[0]!=k]
  def prob(a):return (sum(z[-1] for z in a)+1)/(len(a)+2)
  pred.append([k,v,t,y,prob([a for a in train if a[1:3]==(v,t)]),prob(train)])
 bins=[]
 for l,h in [(0,.5),(.5,1)]:
  a=[z for z in pred if l<=z[4]<h]
  if a:bins.append(dict(low=l,n=len(a),blocks=len(set(x[0] for x in a)),p=mean(x[4] for x in a),actual=mean(x[3] for x in a),sufficient=False))
 brier=[round(mean((x[j]-x[3])**2 for x in pred),5) for j in (4,5)]
 save('calibration.json',dict(target='30s penalized terminal minus starting HUD >=20',brier=brier,bins=bins,predictions=pred))
 with (D/'funnel.csv').open('w') as f:
  writer=csv.writer(f);writer.writerow(['id','visible_edible_observations','matched','danger','false_safe','shield_steps','unread_steps'])
  for x in checks+branches:
   s=x['results'][0]['stats'];writer.writerow([x['id']]+[s[q] for q in ['edible','detected','danger','falseSafe','shield','miss']])
 with (D/'loss-cases.csv').open('w') as f:
  w=csv.writer(f);w.writerow(['id','arm','elapsed','final','score','hud30','hud60','hud90','hud120','hud150'])
  for x in branches:
   for r in x['results']:w.writerow([x['id'],r['arm'],r['elapsed'],r['size'],score(r),*r['samples'],*['']*(5-len(r['samples']))])
 inputs=json.loads((D/'preflight.json').read_text())
 save('progress.json',dict(date='2026-12-17',repeat=32,replay=16,judgeTests=len(json.loads((D/'judge-tests.json').read_text())),commands=sum(x['received'] for x in inputs),branchRuns=96,comparable=counts,candidates=out,brier=brier,formal=0,eligible=False))
if __name__=='__main__':
 if len(sys.argv)>1:
  for stage in ['check','branch']:
   items=[json.loads(p.read_text()) for p in sorted(Path(sys.argv[1]).glob(stage+'-*.json'))]
   assert len(items)==dict(check=16,branch=32)[stage]
   (D/(stage+'.jsonl')).write_text(''.join(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n' for x in items))
 summarize()
