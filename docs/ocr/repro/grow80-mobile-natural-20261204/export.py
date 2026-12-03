"""Export a redacted, prefix-verifiable checkpoint of the Grow80 non-player cohort."""
import argparse
from collections import Counter
from contextlib import closing
from datetime import datetime
import hashlib
import json
import math
from pathlib import Path
import re
import sqlite3

PIN = '84438bc98ad753d483acf30785d05243c5d8c162e867a97071a24042c231eb45'
COMMIT = '30f8ab33668a572d89efb172522c5fe43292a08f'
EDITIONS = ('v2.13', 'v2.22')
OUTCOMES = ('win','death','deadline','late-win','game-timeout','unknown','abort')
TITLES = ('成功過關！','You win!','被大史萊姆吞掉了','You were eaten!','時間到！未達成目標',"Time\x27s up!")
STAGES = ('start-intent','native-start','observation','result')
def encode(x):
    return json.dumps(x, sort_keys=True, separators=(',',':'), allow_nan=False)
def sha(b):
    return hashlib.sha256(b).hexdigest()
def digest(s):
    return s if isinstance(s,str) and re.fullmatch('[0-9a-f]{64}',s) else None
def num(x):
    return x if type(x) in (int,float) and math.isfinite(x) else None
def flag(x):
    return x if type(x) is bool else None
def numeric(d, keys):
    return {k:num(d[k]) for k in keys if k in d}
def bools(d, keys):
    return {k:flag(d[k]) for k in keys if k in d}
def vec(x,n):
    return x if isinstance(x,list) and len(x)==n and all(num(i) is not None for i in x) else None
def clock(s):
    return s if isinstance(s,str) and re.fullmatch(r'[0-9]{1,2}:[0-5][0-9]',s) else None
def gate(x):
    return numeric(x or {},('accepted','blocked'))
def view(v, strategy):
    if not v: return None
    p={**numeric(v,('serial','size','dpr','gameDpr','maxTouchPoints')),**bools(v,('active','foreground','coarse','overlay','result','ending','paused','fireworks')),
       'remaining':clock(v.get('remaining')),'startGate':gate(v.get('startGate')),
       'outer':vec(v.get('outer'),2),'canvas':vec(v.get('canvas'),2),'css':vec(v.get('css'),2),
       'title':v.get('title') if v.get('title') in TITLES else None,
       'endingTitle':v.get('endingTitle') if v.get('endingTitle') in TITLES else None,
       'edition':v.get('edition') if v.get('edition') in EDITIONS else None,
       'browserTouch':v.get('input')=='browser-touch','correctStrategy':v.get('strategy')==strategy}
    text=v.get('description','')
    t=re.search(r'(?:遊玩時間|play time)\s*([0-9]+:[0-5][0-9])\b',text,re.I)
    if t: p['settlementClock']=clock(t[1])
    if v.get('result'): p['settlementReports200']=bool(re.search(r'體型已達\s*200|reached size\s+200\b',text,re.I))
    if 'navigationSha256' in v:
        p['navigationSha256']={k:digest(v['navigationSha256'].get(k)) for k in ('candidate','game')}
    if v.get('controls'):
        c=v['controls']; p['controlGeometry']={**numeric(c,('dpr','zoom','gameZoom','touchPoints')),**bools(c,('coarse',)),
            'viewport':vec(c.get('viewport'),2),'canvas':vec(c.get('canvas'),2),'iframe':vec(c.get('iframe'),4),
            **{k:numeric(c.get(k,{}),('x','y','left','top','width','height')) for k in ('joy','boost')}}
    if 'url' in v: p['documentSha256']=sha(v['url'].encode())
    return p
def touch(x):
    x=x or {}; r=x.get('receiver') or {}
    return {**numeric(x,('directionChecks','minimumDirectionDot','maxPollAgeMs','supersededChanges')),
       'releasedContactCount':len(x['activeContacts']) if 'activeContacts' in x else None,
       'requiredPointers':numeric(x.get('requiredPointers',{}),('joy','boost','simultaneous')),
       'dispatched':numeric(x.get('dispatched',{}),('touchStart','touchMove','touchEnd','touchCancel')),
       'receiver':{**numeric(r,('serial','unexpectedKeys','blockedKeyboardEvents','untrustedPointers','overdueHolds','maxLateMs','maxSimultaneous')),
          'nub':vec(r.get('nub'),2),'activeCount':len(r['active']) if 'active' in r else None,
          **{k:numeric(r.get(k,{}),('joy','boost')) for k in ('downs','moves','ups','cancels')}}}
def event(stage,d,edition,strategy):
    if stage=='start-intent': return {'edition':edition,'ready':view(d['visible'],strategy)}
    if stage=='native-start':
        t=d['transition'];return {**bools(t,('active','hidden')),**numeric(t,('serial',)),'gate':gate(t.get('gate'))}
    if stage=='observation':
        key='firstEnding' if 'firstEnding' in d else 'visible'
        v=d[key]
        return {key: view(v,strategy) if key=='firstEnding' else {**numeric(v,('size','serial')),'remaining':clock(v['remaining'])}}
    r=d.get('scoreReceipt') or {}; c=d.get('controller') or {}
    out=d['outcome']
    if out not in OUTCOMES: raise ValueError('Unexpected outcome')
    return {'outcome':out,'gameSeconds':num(d.get('gameSeconds')),'nativeScore':numeric(d.get('nativeScore') or {},('size','seconds')),
            'scoreReceipt':{'runIdSha256':digest(r.get('runIdSha256')),'matchesEdition':r.get('edition')==edition,
                            'originalGameFrame':r.get('frameUrl')=='http://127.0.0.1:19453/'+edition,
                            **numeric(r,('seconds','size'))} if r else None,
            'lastVisible':view(d.get('lastVisible'),strategy),'firstVisibleEnding':view(d.get('firstVisibleEnding'),strategy),
            **bools(d,('controlVerified','releaseVerified')),'postStopGate':gate(d.get('postStopGate')),
            'touch':touch(d.get('touch')),'controllerStopped':c.get('active') is False and c.get('held')==[],
            'errorRecorded':bool(d.get('error')),'releaseErrorCount':len(d.get('releaseErrors',[]))}
def export(dbpath,phase):
    plan=list(EDITIONS)*(4 if phase=='explore' else 12)
    with closing(sqlite3.connect(dbpath.resolve().as_uri()+'?mode=ro',uri=True)) as db:
        db.execute('PRAGMA query_only=ON'); db.execute('BEGIN')
        c=json.loads(db.execute('SELECT value FROM frozen WHERE id=1').fetchone()[0])
        if (c.get('candidateSha256'),c.get('phase','explore'),c['plan'])!=(PIN,phase,plan): raise ValueError('Wrong cohort')
        rows=db.execute('SELECT seq,slot,stage,utc,data FROM events ORDER BY seq').fetchall()
    last=max((i for i,r in enumerate(rows) if r[2]!='observation'), default=-1)
    if last<0: return None
    journal=hashlib.sha256(); seq_previous=0; slots={}; allcounts={v:Counter() for v in EDITIONS}
    for seq,slot,stage,utc,raw in rows[:last+1]:
        assert stage in STAGES and seq==seq_previous+1 and 1<=slot<=len(plan);seq_previous=seq
        d=json.loads(raw);edition=plan[slot-1];stamp=datetime.fromisoformat(utc).isoformat()
        if stage=='start-intent':
            assert slot==len(slots)+1 and (slot==1 or slots[slot-1]['terminal']) and d['version']==edition
            slots[slot]={'slot':slot,'edition':edition,'nativeStarted':False,'terminal':False,'events':[]}
            allcounts[edition]['reserved']+=1
        s=slots[slot];assert not s['terminal']
        if stage=='native-start': assert not s['nativeStarted'];s['nativeStarted']=True;allcounts[edition]['nativeStarted']+=1
        if stage=='result': s['terminal']=True;allcounts[edition][d['outcome']]+=1
        row=(encode((seq,slot,stage,utc,raw))+'\n').encode()
        journal.update(row)
        s['events'].append({'seq':seq,'stage':stage,'utc':stamp,'sourceEventSha256':sha(row),**event(stage,d,edition,c['strategy'])})
    counts={v:{k:cnt[k] for k in ('reserved','nativeStarted',*OUTCOMES)} for v,cnt in allcounts.items()}
    summary={'candidateSha256':PIN,'frozenCommit':COMMIT,'phase':phase,'plannedPerEdition':len(plan)//2,
             'editions':counts,'throughSequence':seq_previous,'sourceEventPrefixSha256':journal.hexdigest(),
             'allSlotsSettled':len(slots)==len(plan) and slots[len(plan)]['terminal'],
             'originalGameSha256':{v:digest(c['sourceSha256'][v]) for v in EDITIONS},
             'browserSha256':digest(c['browserSha256']),'runnerSha256':{k:digest(c['runnerSha256'].get(k)) for k in ('run.py','mobile_ledger.py','touch.py','touch-bridge.js')}}
    if phase=='confirm':summary['explorationEventsSha256']=digest(c.get('explorationEventsSha256'))
    return summary,slots
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('state',type=Path);p.add_argument('out',type=Path);args=p.parse_args()
    manifest={}
    for phase,suffix in [('explore','.sqlite3'),('confirm','.confirm.sqlite3')]:
        path=args.state/(PIN+suffix)
        if not path.is_file(): continue
        result=export(path,phase)
        if result is None:continue
        summary,slots=result;folder=args.out/phase;folder.mkdir(parents=True,exist_ok=True)
        for name,v in [('progress.json',summary),*((f'slot-{s:02}.json',slot) for s,slot in slots.items())]:
            out=folder/name; b=(json.dumps(v,ensure_ascii=False,sort_keys=True,indent=1,allow_nan=False)+'\n').encode();out.write_bytes(b)
            manifest[f'{phase}/{name}']=hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()
    print(json.dumps(manifest))
if __name__=='__main__':main()
