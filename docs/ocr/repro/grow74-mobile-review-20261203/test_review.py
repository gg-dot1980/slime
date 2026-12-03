"""Synthetic offline journals for the exact Grow74 schema. Never opens a browser."""
import hashlib
import json
import argparse
import sys
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest

import review

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_RELEASE = ROOT/'runner/remote-clean/docs/ocr/repro/grow-mobile-research/grow74'
DEFAULT_GAMES = ROOT/'runner/up'
PIN = 'd66904cf176ba9f3c9fe4e22b5fdd915b10a120d37219613765509fa5923fbba'


def fixture(contract, edition, variant, serial, sequence):
    nonce = f'{sequence:032x}'
    url = f'{review.ORIGIN}/lab/candidate/{PIN}?lab=mobile&load={nonce}'
    geometry = dict(viewport=review.OUTER, iframe=[9, 42, 384, 467], canvas=review.CANVAS, dpr=1, zoom=1,
                    gameZoom=1, touchPoints=2, coarse=True)
    for name, x in [('joy', 300), ('boost', 70)]:
        geometry[name] = dict(x=x,y=400,left=x-30,top=370,width=60,height=60,hit=False)
    ready = dict(url=url, gameUrl=f'{review.ORIGIN}/{edition}', foreground=True, outer=review.OUTER,
                 dpr=1, gameDpr=1, canvas=review.CANVAS, css=review.CANVAS, coarse=True, maxTouchPoints=2,
                 overlay=True, result=False, ending=False, active=False, fireworks=False, endingTitle='', paused=False,
                 edition=edition, remaining='05:00', size=25, strategy=contract['strategy'], input='browser-touch', held=[],
                 serial=serial, startGate=review.ZERO, button='開始遊戲', title='', description='', controls=geometry,
                 navigationSha256={'candidate': PIN, 'game': review.GAME_HASH[edition]})
    live = {k:v for k,v in ready.items() if k not in ('navigationSha256','controls')}
    live.update(active=True,overlay=False,edition=None,startGate=review.ONE,remaining='04:59')
    start = [('start-intent',dict(version=edition,visible=ready)),
             ('native-start',dict(transition=dict(active=True,hidden=True,gate=review.ONE,serial=serial))),
             ('observation',dict(visible=live))]
    if variant == 'open':
        return start
    if variant == 'unknown':
        return [*start,('result',dict(outcome='unknown',releaseVerified=False,error='synthetic interruption'))]
    receiver=dict(serial=serial,active=[],nub=[0,0],unexpectedKeys=0,blockedKeyboardEvents=0,untrustedPointers=0,
                  overdueHolds=0,maxLateMs=0,maxSimultaneous=2,downs={'joy':1,'boost':1},ups={'joy':1,'boost':1},
                  moves={'joy':2,'boost':0},cancels={'joy':0,'boost':0})
    touch=dict(activeContacts=[], directionChecks=2, minimumDirectionDot=.999, receiver=receiver,
               requiredPointers={'joy':2,'boost':2,'simultaneous':2},dispatched={'touchStart':1,'touchEnd':1})
    result=dict(releaseVerified=True,controlVerified=True,releaseErrors=[],error=None,postStopGate=review.ONE,
                controller={'active':False,'held':[],'input':'browser-touch','version':edition,'strategy':contract['strategy'],
                            'command':{'x':0,'y':0,'boost':False}},touch=touch,firstVisibleEnding=None,nativeScore=None,scoreReceipt=None)
    if variant == 'deadline':
        result.update(outcome=variant,visibleOutcome=variant,gameSeconds=150,lastVisible=dict(live,remaining='02:29',size=194))
        return [*start,('result',result)]
    size, sec = (88,75.01) if variant=='death' else (200,150.016 if variant=='late-win' else 150.0)
    display = '01:15' if variant=='death' else '02:30'
    title = '被大史萊姆吞掉了' if variant=='death' else '成功過關！'
    first = dict(live,remaining='03:44' if variant=='death' else '02:29',size=size,
                 ending=True,fireworks=variant!='death',endingTitle=title)
    last = dict(first,active=False,ending=False,endingTitle='',fireworks=False,overlay=True,result=True,
                edition=edition,title=title,button='再玩一次',description='遊玩時間 '+display)
    score = dict(size=size,seconds=sec)
    receipt = dict(score,edition=edition,frameUrl=f'{review.ORIGIN}/{edition}',
                   runIdSha256=hashlib.sha256(nonce.encode()).hexdigest())
    result.update(outcome=variant,visibleOutcome=variant,gameSeconds=sec,nativeScore=score,scoreReceipt=receipt,
                  lastVisible=last,firstVisibleEnding=first)
    return [*start,('observation',dict(firstEnding=first)),('result',result)]


class ActualSchemaReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.contract = review.release_facts(DEFAULT_RELEASE, DEFAULT_GAMES, PIN)[0]

    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.explore = Path(self.temp.name)/'explore.sqlite3'
        self.confirm = Path(self.temp.name)/'confirm.sqlite3'

    def make(self, path, phase, outcomes, parent=None, mutate=None):
        count = review.TARGETS[phase][0]
        plan = list(review.EDITIONS)*count
        contract = dict(self.contract,plan=plan)
        if phase=='confirm':
            contract.update(phase=phase,explorationEventsSha256=parent)
        with sqlite3.connect(path) as db:
            db.executescript('CREATE TABLE frozen(id INTEGER PRIMARY KEY,value TEXT NOT NULL); '
                             'CREATE TABLE events(seq INTEGER PRIMARY KEY,slot INTEGER,stage TEXT,utc TEXT,data TEXT);')
            db.execute('INSERT INTO frozen VALUES(1,?)',(review.canonical(contract),))
            seq=0
            for slot, kind in enumerate(outcomes,1):
                events = fixture(contract,plan[slot-1],kind,2,slot+(1000 if phase=='confirm' else 0))
                if mutate:
                    mutate(slot,events)
                for stage, data in events:
                    seq+=1
                    stamp=f'2026-12-03T{1 if phase=="explore" else 2:02}:{seq//60:02}:{seq%60:02}+00:00'
                    db.execute('INSERT INTO events VALUES(?,?,?,?,?)',(seq,slot,stage,stamp,review.canonical(data)))
        return review.read_journal(path)[2]

    def report(self, confirm=False):
        return review.Reviewer().run(DEFAULT_RELEASE,DEFAULT_GAMES,self.explore,
                                     self.confirm if confirm else None,PIN)

    def test_absent_and_empty_are_not_failed_explorations(self):
        r=review.Reviewer().run(DEFAULT_RELEASE,DEFAULT_GAMES,None,None,PIN)
        self.assertEqual(r['status'],'INCOMPLETE'); self.assertEqual(r['phases']['confirm']['evidenceStatus'],'NO_LEDGER_SUPPLIED')
        self.make(self.explore,'explore',[])
        r=self.report();self.assertEqual(r['phases']['explore']['evidenceStatus'],'NO_STARTS_RECORDED')
        self.assertIsNone(r['phases']['explore']['editions']['v2.22']['winsOverPlanned'])

    def test_all_thresholds_and_independent_link(self):
        parent=self.make(self.explore,'explore',['win']*4+['late-win','death','deadline','death'])
        self.make(self.confirm,'confirm',['win']*12+['deadline']*12,parent)
        before=hashlib.sha256(self.confirm.read_bytes()).digest()
        r=self.report(True);self.assertEqual(r['status'],'PASS',r['issues']);self.assertEqual(before,hashlib.sha256(self.confirm.read_bytes()).digest())
        self.assertEqual(r['phases']['explore']['editions']['v2.13']['outcomes']['late-win'],1)
        for edition in review.EDITIONS:
            self.assertEqual(r['phases']['confirm']['editions'][edition]['winsOverPlanned'],'6/12')

    def test_mixed_denominators_do_not_qualify(self):
        self.make(self.explore,'explore',['win','win','win','deadline','win','deadline','win','deadline'])
        r=self.report();self.assertEqual(r['status'],'NOT_MET',r['issues']);self.assertFalse(r['phases']['explore']['qualified'])

    def test_wrong_exploration_root_rejected(self):
        self.make(self.explore,'explore',['win']*8);self.make(self.confirm,'confirm',['win']*24,'0'*64)
        self.assertEqual(self.report(True)['status'],'UNVERIFIABLE')

    def test_false_boundary_win_rejected(self):
        def fake(slot, events):
            if slot==1: events[-1][1].update(outcome='win',visibleOutcome='win')
        self.make(self.explore,'explore',['late-win']+['win']*7,mutate=fake)
        r=self.report();self.assertEqual(r['status'],'UNVERIFIABLE');self.assertEqual(r['phases']['explore']['slots'][0]['derived'],'late-win')

    def test_missing_or_contradictory_receipts_fail_closed(self):
        modifications = {
            'navigation': lambda es: es[0][1]['visible'].pop('navigationSha256'),
            'score': lambda es: es[-1][1]['scoreReceipt'].update(edition='v2.22'),
            'gate': lambda es: es[-1][1]['postStopGate'].update(accepted=2),
            'geometry': lambda es: es[0][1]['visible']['controls'].update(gameZoom=2),
            'trusted': lambda es: es[-1][1]['touch']['receiver'].update(untrustedPointers=1),
            'held': lambda es: es[-1][1]['touch']['receiver'].update(overdueHolds=1),
        }
        for tag, modify in modifications.items():
            with self.subTest(tag=tag):
                # The synthetic gate objects are shared constants. Copy data before modifying.
                def mutate(slot, events):
                    if slot==1:
                        for i,(k,v) in enumerate(events):events[i]=(k,json.loads(json.dumps(v)))
                        modify(events)
                path=Path(self.temp.name)/(tag+'.sqlite3');self.make(path,'explore',['win'],mutate=mutate)
                r=review.Reviewer().run(DEFAULT_RELEASE,DEFAULT_GAMES,path,None,PIN)
                self.assertEqual(r['status'],'UNVERIFIABLE',r)

    def test_reservation_open_or_interrupted_never_cleared(self):
        self.make(self.explore,'explore',['open']);r=self.report();self.assertEqual(r['status'],'INCOMPLETE')
        self.assertEqual(r['phases']['explore']['editions']['v2.13']['unverifiedReserved'],1)
        self.explore.unlink();self.make(self.explore,'explore',['unknown']);self.assertEqual(self.report()['status'],'UNVERIFIABLE')

    def test_digest_reuse_and_unknown_input_files(self):
        def fake(slot,es):
            if slot==2:es[-1][1]['scoreReceipt']['runIdSha256']=hashlib.sha256(f'{1:032x}'.encode()).hexdigest()
        self.make(self.explore,'explore',['win','win'],mutate=fake)
        self.assertEqual(self.report()['status'],'UNVERIFIABLE')
        missing=Path(self.temp.name)/'never-created.sqlite3'
        r=review.Reviewer().run(DEFAULT_RELEASE,DEFAULT_GAMES,missing,None,PIN)
        self.assertFalse(missing.exists());self.assertEqual(r['status'],'UNVERIFIABLE')

if __name__=='__main__':
    args=argparse.ArgumentParser(add_help=False)
    args.add_argument('--release',type=Path,default=DEFAULT_RELEASE)
    args.add_argument('--game-root',type=Path,default=DEFAULT_GAMES)
    paths,unittest_args=args.parse_known_args()
    DEFAULT_RELEASE,DEFAULT_GAMES=paths.release,paths.game_root
    unittest.main(argv=[sys.argv[0],*unittest_args],verbosity=2)
