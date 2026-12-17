"""Compact public measurements. No inputs, seeds or identities leave the private workspace."""
import json,sys,csv,hashlib,statistics as st,math
from pathlib import Path
D=Path(__file__).resolve().parent
V=['v2.13','v2.22'];K=['wide','narrow','serial','batch']
def sha(data):return hashlib.sha256(data).hexdigest()
def save(path,x):(D/path).write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def validate(rows):
 assert len(rows)==32 and len({r['browser'] for r in rows})==1
 assert [(r['block'],r['v'],r['kind']) for r in rows]==[(i,v,k) for i in range(4) for v in V for k in K[i:]+K[:i]]
 for r in rows:
  assert r['arm']=='base' and 0<r['seconds']<=60.041 and (r['end']!='cutoff' or r['seconds']>=60)
  assert 0<=r['late']<=1 and r['size']>0 and r['wall']>0
  assert math.isclose(r['ratio'],r['seconds']/r['wall'])
  assert r['decisions']>0 and r['lateN']==round(r['late']*r['decisions'])
  assert r['missingN']==round(r['unmatched']*r['decisions'])
  assert len(r['digest'])==64
def publish(raw):
 rows=[]
 for line in raw.read_bytes().splitlines():
  r=json.loads(line);e=r.pop('events')
  assert all(len(a)==10 for a in e)
  assert all(a[0]<=b[0] and a[6]<b[6] for a,b in zip(e,e[1:]))
  assert r['p95']==sorted(a[3] for a in e)[int(.95*len(e))]
  assert math.isclose(r['repeat'],sum(a[5]==b[5] for a,b in zip(e,e[1:]))/max(1,len(e)-1))
  delays=sorted(a[8] for a in e if a[8] is not None)
  assert r['apply95']==delays[int(.95*len(delays))]
  r.update(decisions=len(e),lateN=sum(a[4] or a[3]>200 for a in e),missingN=len(e)-len(delays),digest=sha(line))
  rows.append(r)
 validate(rows)
 save('pairs-public.json',rows)
def stats(rows):
 def summary(v,k):
  s=[r for r in rows if r['kind']==k and (v=='all' or r['v']==v)]
  mid=lambda key:round(st.median(r[key] for r in s),5)
  low=lambda key:min(r[key] for r in s)
  high=lambda key:max(r[key] for r in s)
  return dict(version=v,kind=k,n=len(s),score=round(st.mean(score(r) for r in s),3),dead=sum(not score(r) for r in s),ratio=mid('ratio'),minRatio=round(low('ratio'),5),late=mid('late'),worstLate=high('late'),p95=mid('p95'),maxP95=high('p95'),capture=mid('capture95'),compute=mid('compute95'),apply=mid('apply95'),paint=mid('paintFPS'),repeat=mid('repeat'),worstRepeat=high('repeat'),worstMiss=high('unmatched'),released=all(r['released'] for r in s),eligible=all(not issues(r) for r in s))
 def score(r):return min(200,r['size']) if r['end']=='cutoff' or r['size']>=200 else 0
 def issues(r):
  return [k for k,b in [('speed',r['ratio']<.90),('late',r['late']>.01),('unmatched',r['unmatched']>.01),('release',not r['released'])] if b]
 groups=[summary(v,k) for v in ['all']+V for k in K]
 errors=[dict(v=r['v'],block=r['block'],kind=r['kind'],issues=issues(r)) for r in rows if issues(r)]
 pairs=[]
 for v in V:
  for a,b in [('narrow','wide'),('serial','narrow'),('batch','narrow'),('batch','serial')]:
   get=lambda k:[score(r) for r in rows if r['v']==v and r['kind']==k]
   d=[round(x-y,3) for x,y in zip(get(a),get(b))]
   pairs.append(dict(version=v,contrast=a+'-'+b,delta=d,mean=round(st.mean(d),3),positive=sum(x>0 for x in d)))
 touches=[r for r in groups if r['version']=='all' and r['kind'] in K[2:] and r['eligible']]
 selected=min(touches,key=lambda r:r['p95'])['kind'] if touches else None
 return dict(groups=groups,pairs=pairs,failed=errors,preferred=selected,freeze=not errors,total=sum(r['decisions'] for r in rows),browser=rows[0]['browser'])
if len(sys.argv)>1:publish(Path(sys.argv[1]))
rows=json.loads((D/'pairs-public.json').read_text());validate(rows)
result=stats(rows)
save('pairs-summary.json',result)
with (D/'input-pairs.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
 w.writeheader();w.writerows(rows)
print('freeze',result['freeze'],'preferred',result['preferred'],'flagged',len(result['failed']))
