"""Audit independently visible high-value NPCs in Grow68's post-60 mobile frames.

Run scan TRACE_JSON PRIVATE_DIR for each round; inspect PRIVATE_DIR/*.jpg, then
summarize TRACE_DIR PRIVATE_DIR REVIEW_JSON. REVIEW_JSON maps each round stem to
{"inspected": N, "exclude": [hit ID, ...]}. All images and hit positions stay private.
Public counts concern these screen-defined encounters only. A later toast cannot
identify the swallowed NPC. Time windows use the browser's monotonic clock.
"""
import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'grow63/encounters'))
from pixels import candidates, matches


def read(p):
    return json.loads(p.read_text())


def projected_gain(hud, r):
    return .75 * (math.sqrt(hud*hud + .55*r*r) - hud)


def scan(trace, dest):
    dest.mkdir(exist_ok=True, parents=True)
    samples = read(trace)['samples']
    result = []
    gallery = []
    observed = [(i,s) for i,s in enumerate(samples) if s['size'] >= 60]
    assert len(list(trace.with_suffix('').glob('*.png'))) == len(observed)
    for i,s in observed:
        with Image.open(trace.with_suffix('')/f'{i}.png') as image:
            assert image.size == (384, 467)
            hud = s['size']
            for x,y,r in candidates(image,hud):
                gain = projected_gain(hud,r)
                if r > .8*hud or gain < 5:
                    continue
                cx,cy = 192+x,233.5+y
                radius = math.ceil(r + min(20,.4*r))
                crop = image.crop((int(cx-radius),int(cy-radius),
                                   int(cx+radius),int(cy+radius))).convert('RGB')
                # Take the dominant body color away from its text and outer rim.
                core = image.crop((int(cx-.35*r),int(cy+.28*r),
                                   int(cx+.35*r),int(cy+.55*r))).convert('RGB')
                color = np.median(np.array(core).reshape(-1,3),axis=0).astype(int).tolist()
                key = f'{i}.{len(result)}'
                selected = s['kind']=='prey' and s.get('target') and matches((x,y,r),s['target'])
                result.append(dict(id=key,i=i,at=s['at'],x=x,y=y,r=r,gain=gain,rgb=color,
                                   selected=bool(selected)))
                gallery.append((key,crop.resize((100,100))))
    for offset in range(0,len(gallery),40):
        group = gallery[offset:offset+40]
        sheet = Image.new('RGB',(600,120*((len(group)+5)//6)),color=(25,29,34))
        draw = ImageDraw.Draw(sheet)
        for j,(key,im) in enumerate(group):
            xx,yy=j%6*100,j//6*120
            sheet.paste(im,(xx,yy))
            draw.text((xx+2,yy+100),key)
        sheet.save(dest/f'{trace.stem}-hits-{offset}.jpg')
    (dest/f'{trace.stem}-hits.json').write_text(json.dumps(dict(observed=len(observed),hits=result)))


def group_hits(hits):
    # Only an unambiguous one-to-one continuation joins two detections.
    byframe = {}
    for h in hits:
        byframe.setdefault(h['i'],[]).append(h)
    tracks = []
    for index,frame in sorted(byframe.items()):
        possible = {}
        for j,h in enumerate(frame):
            possible[j] = []
            for k,track in enumerate(tracks):
                last = track[-1]
                dt = h['at']-last['at']
                if not 0<dt<=250 or not 0<index-last['i']<=2: continue
                if max(abs(a-b) for a,b in zip(h['rgb'],last['rgb']))>14: continue
                if abs(h['r']-last['r'])>max(5,.12*last['r']): continue
                if math.hypot(h['x']-last['x'],h['y']-last['y']) <= 6 + .65*dt:
                    possible[j].append(k)
        for j,h in enumerate(frame):
            ids = possible[j]
            if len(ids)==1 and sum(ids[0] in choices for choices in possible.values())==1:
                tracks[ids[0]].append(h)
            else:
                tracks.append([h])
    return tracks


def totals(root,dest,review):
    result = []
    review = read(review)
    for trace in sorted(root.glob('*-v2.*.json')):
        slot,edition = trace.stem.split('-')
        row = dict(slot=int(slot),edition=edition)
        data = read(trace)
        cache = read(dest/(trace.stem+'-hits.json'))
        hits = cache['hits']
        value = review[trace.stem]
        assert value['inspected'] == len(hits)
        excluded = set(value['exclude'])
        assert excluded <= {h['id'] for h in hits}
        accepted = [h for h in hits if h['id'] not in excluded]
        tracks = group_hits(accepted)
        post = [s for s in data['samples'] if s['size']>=60]
        observed_s = (post[-1]['at']-post[0]['at'])/1000 if post else 0
        complete = [t for t in tracks if t[0]['at']+1600<=data['samples'][-1]['at']]
        def later(t):
            return [v['gain'] for v in data['swallows'] if 0<v['at']-t[0]['at']<=1600]
        # The first jointly visible frame can already have a selected target. A
        # later selection counts only if it geometrically matches during the track.
        first_pick = [next((h['at']-t[0]['at'] for h in t if h['selected']),None) for t in tracks]
        large_toasts = [e for e in data['swallows'] if post and
                        post[0]['at'] < e['at'] <= post[-1]['at'] and e['gain']>=5]
        lookback = [e for e in large_toasts if e['at']>=post[0]['at']+1600]
        prior_visible = sum(any(0<=e['at']-h['at']<=1600 for h in accepted) for e in lookback)
        row.update(postFrames=cache['observed'],postBrowserSeconds=round(observed_s,3),
                   inspected=len(hits),rejected=len(excluded),visibleFrames=len({h['i'] for h in accepted}),
                   encounters=len(tracks),selectedEncounters=sum(v is not None for v in first_pick),
                   selectedAtFirstSight=sum(v==0 for v in first_pick),
                   selectedLaterWhileVisible=sum(v is not None and v>0 for v in first_pick),
                   largeSwallowToasts=len(large_toasts),fullLookbackLargeSwallows=len(lookback),
                   largeSwallowsWithPriorVisibleHit=prior_visible,
                   completeToastWindows=len(complete),nearAnyToast=sum(bool(later(t)) for t in complete),
                   nearToastOfAtLeastFive=sum(any(g>=5 for g in later(t)) for t in complete),
                   selectedWithNearToastOfAtLeastFive=sum(any(h['selected'] for h in t) and
                                                        any(g>=5 for g in later(t)) for t in complete))
        result.append(row)
    assert sorted(v['slot'] for v in result)==list(range(1,9))
    byedition = {ed:{k:round(sum(r[k] for r in result if r['edition']==ed),3)
                     for k in result[0] if k not in ('slot','edition')} for ed in ('v2.13','v2.22')}
    return dict(radiusRatioMax=.8,projectedGainMin=5,toastWindowMs=1600,rounds=result,editions=byedition)


def prior_toast_windows(root):
    """Check whether this screen definition can see known high-gain swallows."""
    spans = []
    for trace in sorted(root.glob('*-v2.*.json')):
        data = read(trace)
        post = [(i,s) for i,s in enumerate(data['samples']) if s['size']>=60]
        if not post:
            continue
        for event in data['swallows']:
            if event['gain']<5 or not post[0][1]['at']+1600<=event['at']<=post[-1][1]['at']:
                continue
            best = None
            for i,s in post:
                if not 0<=event['at']-s['at']<=1600:
                    continue
                with Image.open(trace.with_suffix('')/f'{i}.png') as im:
                    for x,y,r in candidates(im,s['size']):
                        if r<=.8*s['size']:
                            g=projected_gain(s['size'],r)
                            best=g if best is None else max(best,g)
            spans.append(dict(displayedGain=event['gain'],
                              maxEstimatedGain=round(best,2) if best is not None else None,
                              highValueHit=best is not None and best>=5))
    return dict(completeHighGainWindows=len(spans),windowsWithHit=sum(v['highValueHit'] for v in spans),
                windows=spans)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    subs=parser.add_subparsers(dest='command',required=True)
    for name,fields in [('scan',('trace','dest')),('summarize',('root','dest','review'))]:
        sub=subs.add_parser(name)
        for field in fields: sub.add_argument(field,type=Path)
        if name=='summarize':
            sub.add_argument('--calibrate',action='append',nargs=2,metavar=('VERSION','TRACE_DIR'),default=[])
    args=parser.parse_args()
    if args.command=='scan':scan(args.trace,args.dest)
    else:
        report=totals(args.root,args.dest,args.review)
        report['archivedCalibration']={version:prior_toast_windows(Path(path)) for version,path in args.calibrate}
        print(json.dumps(report,indent=2))
