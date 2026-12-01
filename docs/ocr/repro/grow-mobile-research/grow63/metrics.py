"""Calculate time to HUD 60 and observed prey growth from automated decisions."""
import json
import statistics
from collections import Counter

def sample_metrics(data):
    samples, swallows = data['samples'], data.get('swallows')
    assert samples and all(a['at'] <= b['at'] for a,b in zip(samples,samples[1:]))
    first, last=samples[0],samples[-1]
    threshold=next((s for s in samples if s['size']>=60),None)
    cross=threshold['at'] if threshold else None
    result=dict(frames=len(samples),initialSize=first['size'],lastSampleSize=last['size'],
                secondsTo60=(cross-first['at'])/1000 if threshold else None,
                sizeAfter50s=next((s['size'] for s in samples if s['at']>=first['at']+50000),None))
    if swallows is not None:
        # Events after the first HUD >=60 are assigned to the hunt phase;
        # the crossing swallow precedes that sample and is excluded.
        earlyEnd = cross if cross is not None else last['at']
        early = [s for s in swallows if first['at'] <= s['at'] <= earlyEnd]
        result.update(preOrCrossPreyEvents=len(early),preOrCrossPreyGain=round(sum(s['gain'] for s in early),2))
        after=[s for s in swallows if cross is not None and cross < s['at'] <= last['at']]
        span=(last['at']-cross)/1000 if cross is not None else None
        gain=round(sum(e['gain'] for e in after),2)
        late=[s for s in samples if cross is not None and s['at'] >= cross]
        result.update(postDecisions=len(late),postEligible=sum(bool(s.get('eligible')) for s in late),
                      postTargeted=sum(s.get('kind')=='prey' for s in late))
        phase=Counter(('preFood' if s['size']<60 else 'postFood') if s.get('phase')=='foodGrowth' else 'postPrey' for s in samples if s.get('phase'))
        result.update(postSeconds=span,postPreyEvents=len(after),postPreyGain=gain,
                      postPreyGainPer10s=10*gain/span if span else None,ruleSelections=dict(phase))
    return result

def summarize(rounds):
    ages=[r['secondsTo60'] for r in rounds if r['secondsTo60'] is not None]
    out=dict(starts=len(rounds),wins=sum(r['outcome']=='win' for r in rounds),
             deaths=sum(r['outcome']=='death' for r in rounds),deadlines=sum(r['outcome']=='deadline' for r in rounds),
             reached60=len(ages),medianSecondsTo60=statistics.median(ages) if ages else None,
             medianFinalSize=statistics.median(r['lastSize'] for r in rounds),
             finalSizeRange=[min(r['lastSize'] for r in rounds),max(r['lastSize'] for r in rounds)])
    if all('postSeconds' in r for r in rounds):
        span=sum(r['postSeconds'] or 0 for r in rounds)
        gain=sum(r['postPreyGain'] for r in rounds)
        out.update(preOrCrossPreyEvents=sum(r['preOrCrossPreyEvents'] for r in rounds),
                   preOrCrossPreyGain=round(sum(r['preOrCrossPreyGain'] for r in rounds),2),postDecisions=sum(r['postDecisions'] for r in rounds),postEligible=sum(r['postEligible'] for r in rounds),
                   postTargeted=sum(r['postTargeted'] for r in rounds),postPreyEvents=sum(r['postPreyEvents'] for r in rounds),postSeconds=span,
                   postPreyGain=round(gain,2),postPreyGainPer10s=10*gain/span if span else None)
        changes=Counter()
        for r in rounds:changes.update(r['ruleSelections'])
        out['ruleSelections']=dict(changes)
    return out
