"""Aggregate manually checked contact windows and the independent pixel screen."""
import argparse
from collections import Counter
import json
from statistics import median
from pathlib import Path


def summarize(windows, pixels, manual):
    groups = []
    cases = []
    for cohort, group in windows.items():
        summary = pixels[cohort]['counts']
        marks = manual[cohort]
        assert summary['frames'] == group['earlyFrames']
        by_frame = {r['i']:r for r in pixels[cohort]['signals']}
        tally = Counter()
        for row in group['unselectedEligible']:
            # The default records the manual sheet finding: a bright fragment
            # of the player border without a verifiable detached edible body.
            label = marks['unselectedOverrides'].get(str(row['i']),'player_outline')
            tally[label] += 1
        assert set(marks['unselectedOverrides']).issubset(
            str(row['i']) for row in group['unselectedEligible'])
        control_hits = 0
        for event, annotation in zip(group['events'], marks['events'], strict=True):
            assert event['onset']['i'] == annotation['end']
            frames = {r['i']:r for r in event['frames']}
            ready = frames[annotation['firstConfirmed']]
            partial = frames[annotation['firstBorder']]
            onset = event['onset']
            assert partial['recordAt'] < ready['recordAt'] < onset['recordAt']
            assert ready['kind'] == 'main-view-NPC' and ready['eligibleNpc'] >= 1
            path = [r for r in frames.values() if ready['i'] <= r['i'] < onset['i']]
            gaps = [r['i'] for r in path if r['kind'] != 'main-view-NPC']
            assert gaps == annotation['interruptions']
            in_band = 50 <= event['before']['hud'] <= 79
            if in_band:
                assert any(c['matchedSelected'] for c in by_frame[ready['i']]['candidates'])
                control_hits += 1
            cases.append({
                'cohort':cohort, 'hudBefore':event['before']['hud'], 'hudAfter':onset['hud'],
                'strictlyInBand':in_band, 'framesAvailable':len(frames),
                'windowMs':round(onset['recordAt']-event['frames'][0]['recordAt']),
                'firstBorderToReadyMs':round(ready['recordAt']-partial['recordAt']),
                'firstMatchedSelectionBeforeToastMs':round(onset['recordAt']-ready['recordAt']),
                'matchedSelectionOnFirstConfirmedFrame':True,
                'confirmedToBiteFrames':len(path),'matchedSelections':len(path)-len(gaps),
            })
        groups.append({'cohort':cohort,'frames':group['earlyFrames'],
                       'sourceSha256':group['sourceSha256'],
                       'unselectedReportedEdible':dict(tally),
                       'pixelScreen':summary,'inBandPositiveControlsMatched':control_hits})
    in_band = [case for case in cases if case['strictlyInBand']]
    return {
        'groups':groups,'cases':cases,'inBandBites':len(in_band),
        'firstConfirmedSelected':sum(c['matchedSelectionOnFirstConfirmedFrame'] for c in in_band),
        'medianFirstSelectionBeforeToastMs':round(median(
            c['firstMatchedSelectionBeforeToastMs'] for c in in_band)),
        'formalNewStarts':0,
    }


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('windows',type=Path)
    parser.add_argument('pixel_screen',type=Path)
    parser.add_argument('review_marks',type=Path)
    args=parser.parse_args()
    print(json.dumps(summarize(*(json.loads(path.read_text()) for path in
                               (args.windows,args.pixel_screen,args.review_marks))),
                     ensure_ascii=False,indent=2))
