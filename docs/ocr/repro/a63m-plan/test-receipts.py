"""Synthetic accounting tests only. Do not use fixture output as game results."""
from verify import P,stages,audit,require,hashlib,json,Path
from tempfile import TemporaryDirectory
from copy import deepcopy
with TemporaryDirectory() as tmp:
 folder=Path(tmp)
 fixture=b'fixture only';(folder/'candidate.js').write_bytes(fixture)
 digest=hashlib.sha256(fixture).hexdigest()
 reg=dict(eligible=True,candidate=digest,games=P['games'])
 rows=[]
 def row(stage,slot,group,event='success'):
  version,kind=group.split('/')
  uid='fixture-'+str(len(rows))
  r=dict(id=uid,run=uid,event=event,size=200,seconds=150,released=True)
  data=json.dumps(r).encode();h=hashlib.sha256(data).hexdigest()
  (folder/(h+'.json')).write_bytes(data)
  return dict(id=uid,stage=stage,slot=slot,group=group,mode='natural',sha256=h,candidate=digest,game=P['games'][version],viewport=[2560,1440,2250,1308,1] if kind=='keyboard' else [402,753,384,467,1])
 for stage,(n,k) in stages.items():
  for slot in range(1,n+1):
   for group in P['groups']:
    rows.append(row(stage,slot,group,'success' if slot<=k else 'death'))
 report=audit(reg,rows,folder)
 require(all(x['passed'] for s in report.values() for x in s.values()))
 def reject(batch):
  try:audit(reg,batch,folder)
  except (ValueError,IndexError,KeyError,FileNotFoundError):return
  raise AssertionError('accepted malformed batch')
 for patch in [dict(seed=1),dict(truth=True),dict(clock='virtual'),dict(switch=True),dict(id=rows[0]['id']),dict(sha256=rows[0]['sha256']),dict(slot=2),dict(group='bad'),dict(candidate='x'),dict(game='x'),dict(mode='replay'),dict(viewport=[1,2])]:
  batch=deepcopy(rows);batch[1].update(patch);reject(batch)
 reject(rows[:-1]);reject(rows+[rows[-1]])
 spare=row('formal',1,P['groups'][0],'blur')
 rows.insert(128,spare)
 report=audit(reg,rows,folder)
 require(report['formal'][P['groups'][0]]['invalid']==1)
 for _ in range(3):rows.insert(128,row('formal',1,P['groups'][0],'crash'))
 reject(rows)
 print('PASS: thresholds, provenance fields, order, duplicate, missing and replacement cases')
