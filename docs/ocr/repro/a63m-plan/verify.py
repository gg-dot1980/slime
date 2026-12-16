"""Offline receipt checker. Use only with an independently reviewed registration."""
from pathlib import Path
from collections import Counter
import json,hashlib,math,sys
D=Path(__file__).resolve().parent
P=json.loads((D/'protocol.json').read_text())
stages={'explore':(4,2),'confirm':(12,6),'formal':(30,15)}
def require(b):
 if not b:raise ValueError('invalid receipt or slot')
def judge(r):
 require(r['id']==r['run'] and bool(r['id']) and r['released'] is True)
 if r['event'] in ['blur','crash']:return 'invalid'
 s,t=r['size'],r['seconds']
 require(all(type(x) in [float,int] and math.isfinite(x) and x>=0 for x in (s,t)))
 if t>150:return 'timeout'
 if r['event']=='death':return 'death'
 if r['event']=='cutoff' and t==150:return 'timeout'
 require(r['event']=='success' and s>=200)
 return 'win'
def interval(k,n):
 z=1.96;p=k/n;a=1+z*z/n;b=p+z*z/(2*n);d=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))
 return [round((b-d)/a,4),round((b+d)/a,4)]
def audit(reg,rows,folder):
 conf=reg['candidate']
 require(len(conf)==64 and bytes.fromhex(conf) and reg['eligible'] is True and reg['games']==P['games'])
 require(hashlib.sha256((folder/'candidate.js').read_bytes()).hexdigest()==conf)
 seen=set();report={};i=0
 for stage,(n,k) in stages.items():
  counts={g:Counter() for g in P['groups']}
  for slot in range(1,n+1):
   for group,c in counts.items():
    while True:
     r=rows[i];i+=1
     require((r['stage'],r['slot'],r['group'],r['candidate'])==(stage,slot,group,conf))
     require(r['id'] not in seen and r['mode']=='natural' and not set(r)&{'seed','truth','switch','clock'})
     seen.add(r['id'])
     v,kind=group.split('/')
     require(r['game']==P['games'][v] and r['viewport']==([2560,1440,2250,1308,1] if kind=='keyboard' else [402,753,384,467,1]))
     h=r['sha256'];require(len(h)==64 and bytes.fromhex(h))
     data=(folder/(h+'.json')).read_bytes()
     require(hashlib.sha256(data).hexdigest()==h)
     x=json.loads(data);require(x['id']==r['id'] and set(x)=={'id','run','event','seconds','size','released'})
     result=judge(x);c[result]+=1
     if result!='invalid':break
     require(c['invalid']<=P['limits'][stage])
  report[stage]={g:dict(c,interval=interval(c['win'],n),passed=c['win']>=k) for g,c in counts.items()}
  if any(c['win']<k for c in counts.values()):break
 require(i==len(rows))
 return report
def test():
 out=[]
 for patch,want in [({},'win'),({'seconds':149.999},'win'),({'seconds':150.001},'timeout'),({'size':199},'reject'),({'event':'death'},'death'),({'event':'cutoff'},'timeout'),({'event':'cutoff','seconds':148},'reject'),({'run':'other'},'reject'),({'event':'blur'},'invalid'),({'event':'crash'},'invalid'),({'seconds':-1},'reject'),({'released':False},'reject'),({'size':None},'reject'),({'event':'hud'},'reject'),({'id':''},'reject')]:
  r=dict(id='a',run='a',size=200,seconds=150,event='success',released=True);r.update(patch)
  try:got=judge(r)
  except ValueError:got='reject'
  require(want==got);out.append([patch,got])
 return out
if __name__=='__main__':
 if len(sys.argv)==1:print(json.dumps(test(),indent=1))
 else:
  f=Path(sys.argv[1])
  print(json.dumps(audit(json.loads((f/'registration.json').read_text()),[json.loads(x) for x in (f/'runs.jsonl').read_text().splitlines()],f),indent=1))
