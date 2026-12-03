"""Recompute the desktop cohort from immutable Git blobs, without importing the runner or its verifier."""
import argparse
from collections import Counter
from datetime import datetime
from decimal import Decimal
from hashlib import sha256
from itertools import groupby
import json
from pathlib import Path
import re
import subprocess

REG = "65cc9f271fc41541c1fb6e1f5fd36d48f9df6c5f"
SOURCE = "d7352933ee343d3940b41801e7a9708f9db869bd"
REPRO = "docs/ocr/repro/ocr4-grow75-qhd-20261203/"
STRATEGY = "docs/ocr/repro/grow-mobile-research/grow75/"
VERSIONS = ("v2.13", "v2.22")
EDITION_FILES = {
    "v2.13": ("src/game-v2.13.html", "94944ef137412e93817754791c64cf7803a94f25222a8922fe8aa6936ea46d97"),
    "v2.22": ("src/game.html", "d0349b70c0be4666142f0ed880adb1b1636bcd6d7bf32a13d0d90246899c6d14"),
}
WON = ("成功過關！", "You win!")
DIED = ("被大史萊姆吞掉了", "You were eaten!")
DIGEST = re.compile(r"[a-f0-9]{64}")


def demand(test, detail):
    if not test:
        raise ValueError(detail)


def digest(raw):
    return sha256(raw).hexdigest()


def decode(data):
    def object_pairs(pairs):
        result = dict(pairs)
        demand(len(result) == len(pairs), "duplicate JSON keys")
        return result
    def invalid(_):
        raise ValueError("non-finite number")
    return json.loads(data, parse_float=Decimal, parse_constant=invalid, object_pairs_hook=object_pairs)


def read_commit(directory, commit, path):
    return subprocess.check_output(["git", "--no-replace-objects", "-C", str(directory), "show", commit+":"+path])


def assess(directory, commit, final):
    def artifact(name):
        return read_commit(directory, commit, REPRO+name)
    demand(bool(re.fullmatch(r"[a-f0-9]{40}",commit)), "use the full evidence SHA")
    registration = read_commit(directory, REG, REPRO+"protocol.json")
    p = decode(registration)
    demand(artifact("protocol.json") == registration and p["testedCommit"]==SOURCE and p["deadlineSeconds"]==150,
           "prestart contract substitution")
    pins = {"protocol.json":digest(registration)}
    for filename, key in [("run.py","runnerSha256"), ("verify.py","verifierSha256")]:
        registering = read_commit(directory, REG, REPRO+filename)
        demand(registering == artifact(filename) and digest(registering)==p[key], "pinned tool changed "+filename)
        pins[filename]=p[key]
    freeze = decode(read_commit(directory, SOURCE, STRATEGY+"freeze.json"))
    candidate = STRATEGY+"ocr-grow75.html"
    pins["candidate"] = digest(read_commit(directory, SOURCE, candidate))
    demand(p["sourceHashes"][candidate]==freeze["candidateSha256"]==pins["candidate"], "wrong candidate")
    for edition,(path,expected) in EDITION_FILES.items():
        contents = read_commit(directory, SOURCE, path)
        actual = digest(contents)
        demand(actual == expected == p["sourceHashes"][path] == freeze["originalGames"][edition]["sha256"],
               "different original "+edition)
        pins[edition]=actual
    demand(p["environment"]["viewport"]==[2560,1440] and p["environment"]["canvas"]==[2250,1308]
           and p["environment"]["dpr"]==1 and p["strategy"]=="grow75" and p["selector"]=="grow-23",
           "wrong settings")
    ledger = artifact("natural-desktop.jsonl")
    report = decode(artifact("progress.json"))
    demand(digest(ledger)==report["ledgerSha256"] and pins["protocol.json"]==report["protocolSha256"]
           and report["candidateSha256"]==pins["candidate"] and report["runnerSha256"]==pins["run.py"]
           and report["sourceHashes"]==p["sourceHashes"], "progress not bound to ledger/source")
    events = [decode(line) for line in ledger.splitlines()]
    demand(events.pop(0)=={"event":"protocol","fingerprint":pins["protocol.json"]}, "invalid ledger header")
    held = report["writerLockHeldAtSnapshot"]
    demand(type(held) is bool and (not final or not held), "not a closed receipt")
    counts = {v:Counter() for v in VERSIONS}
    identities, ledger_slots, outcomes = set(), [], []
    last_reserve = None
    for slot, members in groupby(events,key=lambda row:row["slot"]):
        rows = list(members)
        demand(type(slot) is int and 1<=slot<=66 and (not ledger_slots or slot>ledger_slots[-1]["slot"]),
               "invalid or repeated slot")
        ver = VERSIONS[(slot-1)%2] if slot<=60 else VERSIONS[int(slot>=64)]
        demand(all(r["version"]==ver and r["smoke"] is False for r in rows), f"wrong edition in {slot}")
        s = counts[ver]
        demand(all(c["invalid"]+c["incomplete"]<=3 for c in counts.values()), "continued void batch")
        if slot<=60:
            demand(slot==len(ledger_slots)+1, "primary reservation skipped")
        else:
            first_short = next((v for v in VERSIONS if counts[v]["valid"]<30),None)
            demand(len(ledger_slots)>=60 and ver==first_short and s["valid"]<30 and
                   slot==(61 if ver==VERSIONS[0] else 64)+s["reserved"]-30, "wrong replacement")
        kinds = [r["event"] for r in rows]
        demand(kinds in (["reserve"],["reserve","native-start"],["reserve","result"],
                         ["reserve","native-start","result"]), f"wrong event sequence in {slot}")
        early = datetime.fromisoformat(rows[0]["ts"])
        demand(last_reserve is None or early >= last_reserve,"nonmonotone reservations")
        last_reserve=early
        start = None
        if "native-start" in kinds:
            start = rows[1]["nativeStart"]
            demand(datetime.fromisoformat(rows[1]["ts"])>=early, f"native start predates reserve {slot}")
            token=start["runIdSha256"]
            demand(start["edition"]==ver and start["framePath"]=="/"+ver and start["gameSha256"]==pins[ver]
                   and start["candidateSha256"]==pins["candidate"] and DIGEST.fullmatch(token) and token not in identities,
                   f"unbound or duplicate start in {slot}")
            identities.add(token)
            s["nativeStarts"]+=1
        s["reserved"]+=1
        last = rows[-1] if kinds[-1]=="result" else None
        ledger_slots.append({"slot":slot,"version":ver,"reservedAt":rows[0]["ts"],"result":last})
        if last is None:
            is_live = held and rows[-1] == events[-1]
            s["running" if is_live else "incomplete"]+=1
            if start and not is_live:
                s["incompleteNativeStarts"]+=1
            continue
        if last["outcome"]=="invalid":
            demand(bool(last["error"]) and (not last.get("nativeStart") or last["nativeStart"]==start),
                   "unexplained invalid result")
            s["invalid"]+=1
            continue
        demand(start is not None and last["nativeStart"]==start and last["released"] is True and
               last["canvas"]==[2250,1308] and type(last["keyboardDown"]) is int and last["keyboardDown"]>0,
               f"input/source mismatch {slot}")
        sec,size=last["gameSeconds"],last["terminalSize"]
        demand(type(sec) in (int,Decimal) and type(size) in (int,Decimal) and sec>0 and size>0,
               "invalid numeric score")
        label = last.get("visibleResult")
        if label:
            score = last["nativeScore"]
            demand(score["runIdSha256"]==start["runIdSha256"] and score["edition"]==ver and
                   type(score["scoreCount"]) is int and score["scoreCount"]==1 and
                   score["seconds"]==sec and score["size"]==size, f"unmatched native score {slot}")
            demand(label in WON+DIED and (label not in WON or size>=200),"invalid settlement")
            won_in_time = label in WON and sec<=150
            died_in_time = label in DIED and sec<=150
            result = "win" if won_in_time else "death" if died_in_time else "timeout"
        else:
            clock=last["remainingHud"]
            demand(re.fullmatch(r"[0-9]{2}:[0-5][0-9]",clock) and
                   int(clock[:2])*60+int(clock[-2:])<150 and sec>=150 and not last.get("nativeScore"),
                   f"unverified deadline {slot}")
            result="timeout"
        demand(result==last["outcome"], f"disputed result {slot}")
        s[result]+=1
        s["valid"]+=1
        outcomes.append({"slot":slot,"edition":ver,"outcome":result,"nativeSettlement":bool(label),
                         "seconds":str(sec),"size":str(size),"lateSuccess":bool(label in WON and sec>150)})
    for edition,c in counts.items():
        normalized={k:c[k] for k in ("reserved","nativeStarts","valid","win","death","timeout","invalid",
                                      "incomplete","incompleteNativeStarts","running")}
        demand(normalized==report["counts"][edition], "counts differ "+edition)
    verdict="in_progress"
    if any(c["invalid"]+c["incomplete"]>3 for c in counts.values()):
        verdict="void"
    elif all(c["valid"]==30 for c in counts.values()):
        verdict="passed" if min(c["win"] for c in counts.values())>=15 else "failed"
    demand(verdict==report["state"],"disputed final decision")
    if final:
        evidence=decode(artifact("evidence.json"))
        demand(verdict!="in_progress" and evidence==dict(report,reservations=ledger_slots),
               "final evidence/receipt not identical to recomputed slot list")
    return {"evidenceCommit":commit,"registeredCommit":REG,"testedCommit":SOURCE,
            "checkedHashes":pins,"ledgerSha256":digest(ledger),"conclusion":verdict,
            "counts":report["counts"],"uniqueRunIds":len(identities),"outcomes":outcomes}


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("git_directory",type=Path)
    p.add_argument("evidence_commit")
    p.add_argument("--midrun",action="store_true",help="Explicitly permit a nonterminal progress receipt")
    p.add_argument("--write",type=Path)
    args=p.parse_args()
    answer=assess(args.git_directory,args.evidence_commit,not args.midrun)
    if args.write:
        args.write.write_text(json.dumps(answer,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({k:v for k,v in answer.items() if k!="outcomes"},ensure_ascii=False))
