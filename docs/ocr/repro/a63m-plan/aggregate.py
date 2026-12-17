"""Summarize private whole-game observations by unique NPC and by 30-second window."""
from pathlib import Path
import csv,json,sys,statistics as st
from analyze import blocked,D
def write(name,rows):
 with (D/name).open('w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
  w.writeheader();w.writerows(rows)
def metrics(r,arm):
 obs=r['observer'];t=r['elapsed'];end=r['end'];dead=obs['death'] is not None
 won=not dead and end!='cutoff' and r['size']>=200 and t<=150.000001
 assert won or dead or (end=='cutoff' and t>=149.999)
 assert r['steps']==sum(x['ticks'] for x in obs['bins'])
 label='death' if dead else 'win' if won else 'timeout'
 score=0 if dead else 200 if won else r['size']
 windows=[]
 for j,b in enumerate(obs['bins']):
  lo=30*j;hi=lo+30
  objs=[a for a in obs['objects'] if a['primary'] is not None and lo<=a['primary']<hi]
  allfood=[a for a in obs['objects'] if a['allFood'] and lo<=a['first']<hi]
  inside=[a for a in objs if a['enter'] is not None]
  eaten5=[a for a in inside if a['ate'] is not None and a['ate']-a['enter']<=5]
  censored=[a for a in inside if a['ate'] is None and a['enter']+5>t]
  bites=[a for a in obs['bites'] if lo<a['t']<=hi+1e-9 and (j==0 or a['t']>lo+1e-9)]
  selected=[a for a in objs if a['selected'] is not False]
  windows.append(dict(arm=arm,fromSec=lo,toSec=hi,exposure=round(max(0,min(hi,t)-lo),3),anyFood=len(allfood),primary=len(objs),visible=sum(a['visible'] for a in objs),full=sum(a['full'] for a in objs),hit=sum(a['hit'] for a in objs),safe=sum(a['safe'] for a in objs),selected=len(selected),selectedEaten=sum(a['ate'] is not None for a in selected),within300=len(inside),censored=len(censored),eaten5=len(eaten5),bites=len(bites),growth=round(sum(a['net'] for a in bites),3),**b))
 assert sum(b['bites'] for b in windows)==len(obs['bites'])
 totals={k:sum(x[k] for x in windows) for k in ['primary','visible','hit','safe','selected','selectedEaten','within300','censored','eaten5','bites','guard','turns']}
 hazards=[a for a in obs['objects'] if a['threat']]
 killer=next((a for a in hazards if dead and a['id']==obs['death']['id']),None)
 case='unobserved' if not killer else 'false-safe-observed' if killer['falseSafe'] else 'seen' if killer['dangerHit'] else 'no-match'
 return dict(arm=arm,seconds=t,actual=r['size'],score=score,outcome=label,firstBite=round(obs['bites'][0]['t'],3) if obs['bites'] else None,danger=len(hazards),falseSafe=sum(a['falseSafe'] for a in hazards),killerHistory=case if dead else '',**totals),windows
def main(folder,stage):
 rows=[];windows=[];arms=['base','off'] if stage=='baseline' else list('ABCD')
 for path in sorted(Path(folder).glob(stage+'-*.json')):
  x=json.loads(path.read_text())
  assert [r['arm'] for r in x['results']]==arms
  common=dict(version=x['v'],view='M' if x['m'] else 'Q',block=x['block'])
  for r in x['results']:
   summary,bins=metrics(r,r['arm'])
   rows.append({**common,**summary})
   windows.extend({**common,**b} for b in bins)
 assert len(rows)==(96 if stage=='baseline' else 64)
 stats=[]
 for version,view in sorted({(a['version'],a['view']) for a in rows}):
  group=[x for x in rows if (x['version'],x['view'])==(version,view)]
  parts={}
  for arm in arms:
   s=sorted([a for a in group if a['arm']==arm],key=lambda x:x['block'])
   assert [x['block'] for x in s]==list(range(6 if stage=='baseline' else 4))
   parts[arm]=[a['score'] for a in s]
   stats.append(dict(version=version,view=view,arm=arm,wins=sum(a['outcome']=='win' for a in s),deaths=sum(a['outcome']=='death' for a in s),avg=round(st.mean(parts[arm]),3),**{k:sum(x[k] for x in s) for k in ['primary','visible','hit','safe','selected','selectedEaten','within300','censored','eaten5','bites','guard','turns']}))
  if stage=='baseline':
   diffs=[a-b for a,b in zip(parts['base'],parts['off'])]
   stats[-2]['guardEffect']=blocked(diffs)
  else:
   z=list(zip(*parts.values()))
   stats[-4]['effects']={key:blocked([fn(*s) for s in z]) for key,fn in dict(perception=lambda a,b,c,d:(b-a+d-c)/2,input=lambda a,b,c,d:(c-a+d-b)/2,interaction=lambda a,b,c,d:d-b-c+a).items()}
 write(stage+'-games.csv',rows);write(stage+'-windows.csv',windows)
 (D/(stage+'-summary.json')).write_text(json.dumps(stats,indent=2))
if __name__=='__main__':main(*sys.argv[1:])
