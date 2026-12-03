"""Compare a completed public stage with the independent private-ledger review."""
import argparse
import json
import math
from pathlib import Path


EDITIONS = ('v2.13', 'v2.22')
ONE_START = {'accepted': 1, 'blocked': 0}
WIN = {'成功過關！', 'You win!'}
DEATH = {'被大史萊姆吞掉了', 'You were eaten!'}
TIMEOUT = {'時間到！未達成目標', "Time's up!"}


def read(path):
    return json.loads(path.read_bytes())


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def seconds(display):
    minutes, remainder = map(int, display.split(':'))
    return 60 * minutes + remainder


def check_input(ready, native_start, terminal, game_hash, candidate_hash):
    require(ready['navigationSha256'] == {'candidate': candidate_hash, 'game': game_hash}, 'loaded files')
    require(ready['outer'] == [402, 753] and ready['canvas'] == ready['css'] == [384, 467], 'canvas geometry')
    require(ready['dpr'] == ready['gameDpr'] == 1 and ready['coarse'] and ready['maxTouchPoints'] == 2,
            'touch geometry')
    require(ready['correctStrategy'] and ready['browserTouch'], 'input mode and strategy')
    require(native_start['active'] and native_start['hidden'] and native_start['gate'] == ONE_START
            and native_start['serial'] == ready['serial'], 'native start')
    require(terminal['releaseVerified'] and terminal['controlVerified'] and terminal['controllerStopped']
            and not terminal['errorRecorded'] and terminal['releaseErrorCount'] == 0
            and terminal['postStopGate'] == ONE_START, 'release and original start gate')
    touch = terminal['touch']
    rc = touch['receiver']
    require(touch['releasedContactCount'] == 0 and rc['activeCount'] == 0 and rc['nub'] == [0, 0], 'active controls')
    require(not any(rc[key] for key in ('unexpectedKeys', 'blockedKeyboardEvents', 'untrustedPointers', 'overdueHolds')),
            'unexpected inputs or overdue holds')
    require(rc['maxSimultaneous'] == 2, 'no simultaneous steering and boost')
    for key in ('joy', 'boost'):
        require(rc['downs'][key] > 0 and rc['downs'][key] == rc['ups'][key] + rc['cancels'][key],
                'native contact balance for ' + key)


def derive(terminal, raw_review, used_runs):
    view = terminal['lastVisible']
    require(view['size'] == raw_review['lastVisibleSize'] and view['remaining'] == raw_review['lastVisibleRemaining'],
            'last visible HUD')
    if not view['result']:
        require(not view['ending'] and not view['overlay'] and seconds(view['remaining']) < 150
                and terminal['gameSeconds'] == 150 and not terminal['nativeScore'], 'live cutoff')
        return 'deadline'
    receipt = terminal['scoreReceipt']
    token = receipt['runIdSha256']
    require(token not in used_runs and receipt['matchesEdition'] and receipt['originalGameFrame'], 'native run identity')
    used_runs.add(token)
    elapsed = terminal['nativeScore']['seconds']
    size = terminal['nativeScore']['size']
    require(elapsed == terminal['gameSeconds'] == receipt['seconds'] == raw_review['nativeSeconds'], 'fractional seconds')
    require(size == receipt['size'] == raw_review['nativeSize'], 'native game size')
    require(math.floor(elapsed) == seconds(view['settlementClock']) and view['title'] == raw_review['visibleResultTitle'],
            'visible settlement')
    if view['title'] in WIN:
        require(size >= 200 and (view['settlementReports200'] or view['size'] >= 200), 'winning size')
        return 'win' if elapsed <= 150 else 'late-win'
    if view['title'] in DEATH:
        return 'death'
    require(view['title'] in TIMEOUT and elapsed == 300, 'native timeout')
    return 'game-timeout'


def check(public, report, phase):
    independent = report['phases'][phase]
    require(independent['supplied'] and independent['eventsSha256'], 'Independent report has no original ' + phase + ' ledger')
    progress = read(public / 'progress.json')
    require(progress['candidateSha256'] == report['candidateSha256'] and progress['frozenCommit'] == report['checkedGitCommit'],
            'public and reviewed freeze identities differ')
    require(progress['throughSequence'] == independent['eventCount']
            and progress['sourceEventPrefixSha256'] == independent['eventsSha256'], 'public and private event cutoffs differ')
    count = 4 if phase == 'explore' else 12
    require(progress['plannedPerEdition'] == count and progress['phase'] == phase, 'stage name or denominator')
    require(progress['originalGameSha256'] == report['originalGameSha256'] and progress['runnerSha256'] == report['runnerSha256'],
            'source hashes differ')
    occupied = [slot for slot in independent['slots'] if slot['reserved']]
    expected_files = {f"slot-{item['slot']:02}.json" for item in occupied}
    require({p.name for p in public.glob('slot-*.json')} == expected_files, 'missing or additional slot file')
    wins = {edition: 0 for edition in EDITIONS}
    documents = set()
    runs = set()
    seq = 0
    unknown = 0
    for n, item in enumerate(occupied, 1):
        edition = EDITIONS[(n-1) % 2]
        slot = read(public / f'slot-{n:02}.json')
        try:
            require(item['slot'] == n == slot['slot'] and item['edition'] == edition == slot['edition'], 'slot identity')
            require(item['nativeStart'] == slot['nativeStarted'] and item['resultRecorded'] == slot['terminal'],
                    'mismatched native start or terminal state')
            events = slot['events']
            stages = [event['stage'] for event in events]
            require(stages[0] == 'start-intent' and ('native-start' not in stages or stages[1]=='native-start')
                    and (not slot['terminal'] or stages[-1]=='result'), 'event order')
            for event in events:
                seq += 1
                require(event['seq'] == seq and len(event['sourceEventSha256']) == 64, 'event position or fingerprint')
            ready = events[0]['ready']
            document = ready['documentSha256']
            terminal = events[-1]
            if not item['resultRecorded']:
                continue
            if terminal['lastVisible'] is None:
                evidence = item['terminalEvidence']
                require(document not in documents and len(document)==64, 'duplicate or absent reserved document')
                require(item['reported'] == terminal['outcome'] == 'unknown' and item['derived'] is None
                        and not item['independentlyVerified'] and terminal['errorRecorded']
                        and not terminal['releaseVerified'] and not terminal['controllerStopped']
                        and terminal['gameSeconds'] is None and terminal['scoreReceipt'] is None
                        and not terminal['nativeScore'] and evidence['lastVisibleSize'] is None
                        and evidence['releaseVerifiedByRunner'] is False, 'interrupted slot entered as a verified result')
                documents.add(document)
                unknown += 1
                continue
            require(document not in documents and document == terminal['lastVisible']['documentSha256'], 'document identity')
            documents.add(document)
            if not item['independentlyVerified'] and item['reported'] == 'deadline':
                view = terminal['lastVisible']
                native = terminal['nativeScore']
                recorded = item['terminalEvidence']
                require(item['derived'] is None and terminal['outcome'] == 'deadline'
                        and not view['result'] and not view['ending'] and not view['overlay']
                        and terminal['gameSeconds'] == 150 and seconds(view['remaining']) < 150
                        and native['seconds'] == recorded['nativeSeconds'] > 150
                        and native['size'] == recorded['nativeSize'] < 200
                        and view['size'] == recorded['lastVisibleSize']
                        and view['remaining'] == recorded['lastVisibleRemaining'],
                        'unverified deadline with conflicting score evidence')
                check_input(ready, events[1], terminal, report['originalGameSha256'][edition], report['candidateSha256'])
                unknown += 1
                continue
            if not item['independentlyVerified']:
                require(item['derived'] is None and item['reported'] == terminal['outcome']
                        and terminal['outcome'] in ('unknown','abort'), 'unknown scored as a verified result')
                recorded = item['terminalEvidence']
                require(terminal['releaseVerified']==recorded['releaseVerifiedByRunner'] and
                        terminal['lastVisible']['size']==recorded['lastVisibleSize'] and
                        terminal['lastVisible']['remaining']==recorded['lastVisibleRemaining'], 'unverified slot HUD/controls')
                want = item['inputEvidence']
                receiver = terminal['touch']['receiver']
                require(receiver['overdueHolds']==want['overdueHolds'] and receiver['maxLateMs']==want['maxLateMs'],
                        'unverified slot timing receipt')
                unknown += 1
                continue
            check_input(ready, events[1], terminal, report['originalGameSha256'][edition], report['candidateSha256'])
            outcome = derive(terminal, item['terminalEvidence'], runs)
            require(terminal['outcome'] == outcome == item['derived'], 'derived outcome')
            wins[edition] += outcome == 'win'
        except (KeyError, ValueError, TypeError, IndexError) as exc:
            raise ValueError(f'{phase} slot {n}: {exc}') from exc
    require(seq == independent['eventCount'], 'total event count differs')
    for edition in EDITIONS:
        require(wins[edition] == progress['editions'][edition]['win'] == independent['editions'][edition]['verifiedWins'],
                edition + ' win count differs')
    return {'stage': phase, 'publicEvents': seq, 'sourceJournalSha256': independent['eventsSha256'],
            'wins': wins, 'plannedPerEdition': count, 'unverifiedSlots': unknown,
            'reservations':len(occupied), 'allSlotsSettled':progress['allSlotsSettled']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report', required=True, type=Path)
    parser.add_argument('--public', required=True, type=Path, help='directory containing explore/ and, when present, confirm/')
    parser.add_argument('--phase', required=True, choices=('explore', 'confirm'))
    args = parser.parse_args()
    print(json.dumps(check(args.public / args.phase, read(args.report), args.phase), indent=2))
