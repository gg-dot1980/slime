"""Offline event audit. Only publish counts and de-identified temporal references."""
from aggregate import D,Path,json,write,st,sys
from verify import interval
from collections import Counter
rows=[];candidates=[];losses=[];timeline=[];danger=[]
for file in sorted(Path(sys.argv[1]).glob('baseline-*.json')):
 x=json.loads(file.read_text())
 for r in x['results']:
  obs=r['observer'];t=r['elapsed'];dead=obs['death'] is not None
  key=dict(version=x['v'],view='M' if x['m'] else 'Q',block=x['block'],arm=r['arm'])
  for o in obs['objects']:
   start=o['selected']
   if start is False:continue
   hit=o['ate'] is not None and 0<=o['ate']-start<=5
   censored=not hit and start+5>t
   rows.append(dict(**key,at=start,hit=hit,censored=censored))
   if not censored and start>2:candidates.append(dict(**key,at=start,outcome='eat' if hit else 'miss'))
  if dead:candidates.append(dict(**key,at=t,outcome='death'))
  late=obs['tail']
  for event in late:
   timeline.append(dict(**key,**{k:v for k,v in event.items() if k!='chosen'},target=bool(event['chosen'])))
  primary=[o for o in obs['objects'] if o['primary'] is not None]
  selected=[o for o in primary if o['selected'] is not False]
  if dead:
   cause='death'
   d=obs['death'];threshold=.72*(d['r']+d['player'])
   danger.append(dict(**key,seconds=d['t'],playerR=round(d['player'],3),opponentR=round(d['r'],3),contactThreshold=round(threshold,3),exceeds400=threshold>400))
   threat=next((o for o in obs['objects'] if o['id']==obs['death']['id']),None)
   detail='not-sampled' if not threat else 'unsafe-label-observed' if threat['falseSafe'] else 'detected' if threat['dangerHit'] else 'unmatched'
  elif r['end']!='cutoff' and r['size']>=200:cause='success';detail='-'
  else:
   cause='timeout'
   if not late:detail='unknown'
   elif all(not e['meals'] for e in late):detail='no-primary-at-tail-samples'
   elif not any(e['chosen'] for e in late):detail='no-target-at-tail-samples'
   elif not any(b['t']>120 for b in obs['bites']):detail='no-bite-in-tail'
   else:detail='growth-insufficient'
  losses.append(dict(**key,outcome=cause,signal=detail,seconds=t,size=r['size'],pursuits=len(selected),unconverted=sum(o['ate'] is None for o in selected),netNPC=round(sum(b['net'] for b in obs['bites']),3)))
assert len(losses)==96
write('outcomes.csv',losses)
if timeline:write('late-samples.csv',timeline)
write('contact.csv',danger)
# Take one per version and view where possible, then fill from distinct runs.
picks=[];used=set()
for typ in ['death','miss','eat']:
 subset=[x for x in candidates if x['outcome']==typ and x['arm']=='base']
 for pair in sorted({(c['version'],c['view']) for c in subset})+[None]*8:
  if sum(r['outcome']==typ for r in picks)>=8:break
  for c in subset:
   run=tuple(c[k] for k in ['version','view','block','arm'])
   if run in used or (pair and run[:2]!=pair):continue
   used.add(run);picks.append(dict(**c,fromSec=round(max(0,c['at']-2),3),toSec=round(c['at']+(0 if typ=='death' else 5),3)))
   break
write('event-index.csv',picks)
valid=[x for x in rows if not x['censored']]
def predict(test,trained):
 def smooth(s):return (1+sum(x['hit'] for x in s))/(2+len(s))
 return smooth([x for x in trained if x['view']==test['view'] and x['version']==test['version']]),smooth(trained)
results=[]
for k in range(6):
 train=[r for r in valid if r['block']!=k]
 for r in valid:
  if r['block']==k:results.append((k,int(r['hit']),*predict(r,train)))
def describe(a):
 n=len(a);positive=sum(t[1] for t in a)
 return dict(n=n,positive=positive,rate=round(positive/n,5),predicted=round(st.mean(t[2] for t in a),5),blocks=len(set(t[0] for t in a)))
summary=dict(target='first matched selection of primary NPC within 400 to swallow in 5s',scope='descriptive only; both arms within seed blocks, not independent games',events=len(rows),censored=len(rows)-len(valid),coverage=len(valid)/len(rows),**describe(results))
summary['brier']=[round(st.mean((r[1]-r[j])**2 for r in results),6) for j in (2,3)]
summary['bins']=[dict(lower=i/5,**describe(a)) for i in range(5) if (a:=[r for r in results if i/5<=r[2]<(i+1)/5])]
summary['strata']=[]
for v in sorted({r['version'] for r in valid}):
 for view in ['M','Q']:
  a=[r for r in valid if r['version']==v and r['view']==view]
  if a:summary['strata'].append(dict(version=v,view=view,n=len(a),eaten=sum(r['hit'] for r in a)))
summary['locators']=dict(Counter(x['outcome'] for x in picks))
(D/'event-calibration.json').write_text(json.dumps(summary,indent=2)+'\n')
print(summary['events'],summary['brier'],summary['locators'])
