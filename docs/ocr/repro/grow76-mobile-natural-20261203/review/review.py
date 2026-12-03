"""Offline independent receipt review. No Playwright, browser, or release code imports."""
from argparse import ArgumentParser
from collections import Counter
from contextlib import closing
from datetime import datetime
import hashlib
import json
import math
from pathlib import Path
import re
import sqlite3
import subprocess
import sys

EDITIONS = ("v2.13", "v2.22")
NAMES = dict(zip(EDITIONS, ("game-v2.13.html", "game.html")))
BLOBS = dict(zip(EDITIONS, ("16d41cdf2997baf0b3af33567b201d2dfb835427",
                           "30af12f7608da91514711ecdbc01b57654ab2eab")))
GAME_HASH = dict(zip(EDITIONS, ("94944ef137412e93817754791c64cf7803a94f25222a8922fe8aa6936ea46d97",
                               "d0349b70c0be4666142f0ed880adb1b1636bcd6d7bf32a13d0d90246899c6d14")))
CORE = ("run.py", "mobile_ledger.py", "touch.py", "touch-bridge.js")
ORIGIN = "http://127.0.0.1:19453"
OUTER = [402, 753]
CANVAS = [384, 467]
ONE = {"accepted": 1, "blocked": 0}
ZERO = {"accepted": 0, "blocked": 0}
TARGETS = {"explore": (4, 2), "confirm": (12, 6)}
TITLES = {"成功過關！": "win", "You win!": "win", "時間到！未達成目標": "game-timeout",
          "Time's up!": "game-timeout", "被大史萊姆吞掉了": "death", "You were eaten!": "death"}
FINAL = {"win", "late-win", "death", "game-timeout", "deadline"}


def canonical(obj):
    return json.dumps(obj, sort_keys=True, allow_nan=False, separators=(",", ":"))


def parse(data):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("duplicate JSON key " + key)
            result[key] = value
        return result

    def nonfinite(value):
        raise ValueError("nonfinite JSON " + value)
    obj = json.loads(data, object_pairs_hook=unique, parse_constant=nonfinite)
    if not isinstance(obj, dict):
        raise ValueError("expected JSON object")
    return obj


def digest(content):
    return hashlib.sha256(content).hexdigest()


def need(condition, message):
    if not condition:
        raise ValueError(message)


def counter(n):
    return type(n) is int and n >= 0


def number(n):
    return type(n) in (int, float) and math.isfinite(n)


def same(obj, expected):
    for key, value in expected.items():
        need(key in obj, "missing " + key)
        # Distinguish booleans from zero/one integers in geometry, gates and controls.
        need(canonical(obj[key]) == canonical(value), key + " differs from expected " + canonical(value))


def clock(value):
    match = re.fullmatch(r"([0-9]{2}):([0-5][0-9])", value or "")
    need(match is not None, "invalid visible clock " + repr(value))
    return 60 * int(match[1]) + int(match[2])


def release_facts(path, game_root, expected_pin):
    manifest = path / "freeze.json" if path.is_dir() else path
    root = manifest.parent.resolve()
    frozen = parse(manifest.read_bytes())
    name = frozen["candidate"]
    match = re.fullmatch(r"grow([1-9][0-9]*)", name)
    need(match and int(match[1]) > 50, "invalid frozen research candidate")
    page = "ocr-" + name + ".html"
    pin = digest((root / page).read_bytes())
    if expected_pin is not None:
        need(expected_pin == pin, "external candidate SHA-256 differs")
    same(frozen, dict(candidateSha256=pin, strategyOption="grow-" + match[1], supportedGameVersions=list(EDITIONS)))
    need(Path(frozen["candidatePath"]).parts[-2:] == (name, page), "wrong candidatePath")
    same(frozen["formalMobile"], dict(explorePerEdition=4, exploreRequiredWins=2, confirmPerEdition=12, confirmRequiredWins=6))
    same(frozen["geometry"], dict(outer=OUTER, cssCanvas=CANVAS, backingCanvas=CANVAS, dpr=1, zoom=1, iframe="same-origin"))
    same(frozen["clock"], dict(nativeSeconds=300, initialSize=25, goalSize=200, deadlineGameSeconds=150, decisionMs=100))
    hashes = frozen["publicDependenciesSha256"]
    required = {page, "planner.js", *("verify/" + n for n in CORE)}
    need(required <= hashes.keys(), "missing dependency hashes " + str(sorted(required - hashes.keys())))
    for item, expected in hashes.items():
        target = (root / item).resolve()
        need(not Path(item).is_absolute() and target.is_relative_to(root) and target.is_file(), "invalid dependency path " + item)
        need(digest(target.read_bytes()) == expected, "frozen dependency hash mismatch " + item)
    for edition, filename in NAMES.items():
        data = (game_root / filename).read_bytes()
        blob = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        need(digest(data) == GAME_HASH[edition] and blob == BLOBS[edition], "original bytes differ " + edition)
        same(frozen["originalGames"][edition], dict(path="src/" + filename, sha256=GAME_HASH[edition], gitBlob=BLOBS[edition]))
    runtime = frozen["runtime"]
    browser = re.search(r"\b([0-9]+(?:\.[0-9]+){3})$", runtime["chromium"])
    need(browser and re.fullmatch("[0-9a-f]{64}", runtime["chromiumSha256"]), "unverifiable browser identity")
    contract = dict(schema=1, candidateSha256=pin, browser=browser[1], browserSha256=runtime["chromiumSha256"],
                    viewport={"width": 402, "height": 753}, canvas=CANVAS, dpr=1, touchPoints=2,
                    control="analog joystick and independent trusted boost", strategy=frozen["strategyOption"],
                    scoring="visible native settlement and matching original fractional score",
                    sizeTarget=200, deadlineGameSeconds=150, sourceBlobs=BLOBS, sourceSha256=GAME_HASH,
                    runnerSha256={n: hashes["verify/" + n] for n in CORE})
    for key in ("playwright", "os", "architecture", "python"):
        need(isinstance(runtime[key], str) and runtime[key], "missing runtime " + key)
        contract[key] = runtime[key]
    return contract, "overdueHolds" in (root / "verify/touch-bridge.js").read_text(), frozen


def read_journal(path):
    # The actual runner explicitly uses DELETE journals. Refuse a WAL/hot copy
    # before sqlite3 can create a shared memory sidecar. Read one transaction.
    with path.open("rb") as stream:
        header = stream.read(100)
    need(header[:16] == b"SQLite format 3\0" and header[18:20] == b"\x01\x01",
         "expected the frozen runner's standalone rollback-mode SQLite file")
    uri = path.resolve().as_uri() + "?mode=ro"
    with closing(sqlite3.connect(uri, uri=True, timeout=5)) as db:
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA temp_store=MEMORY")
        db.execute("BEGIN")
        need(db.execute("PRAGMA quick_check").fetchall() == [("ok",)], "SQLite integrity check failed")
        schema = dict(db.execute("SELECT name,type FROM sqlite_schema WHERE name IN ('frozen','events')"))
        need(schema == {"frozen": "table", "events": "table"}, "expected base tables frozen and events")
        contracts = db.execute("SELECT id,value FROM frozen").fetchall()
        need(len(contracts) == 1 and contracts[0][0] == 1, "expected one frozen contract")
        rows = db.execute("SELECT seq,slot,stage,utc,data FROM events ORDER BY seq").fetchall()
    journal_hash = hashlib.sha256()
    for row in rows:
        journal_hash.update((canonical(row) + "\n").encode())
    return parse(contracts[0][1]), rows, journal_hash.hexdigest()


def check_view(v, ref, edition, strategy, gate):
    same(v, dict(url=ref["url"], gameUrl=ORIGIN + "/" + edition, outer=OUTER, dpr=1, gameDpr=1,
                 canvas=CANVAS, css=CANVAS, coarse=True, maxTouchPoints=2, foreground=True,
                 strategy=strategy, input="browser-touch", serial=ref["serial"], startGate=gate, paused=False))
    need(counter(ref["serial"]) and ref["serial"] > 0, "invalid native document serial")
    need(0 <= clock(v["remaining"]) <= 300, "visible clock outside native range")
    need(counter(v["size"]) and v["size"] >= 25, "missing or invalid visible HUD size")
    for key in ("overlay", "result", "ending", "active", "fireworks"):
        need(type(v[key]) is bool, "invalid " + key)
    if v["overlay"]:
        same(v, dict(edition=edition))
    else:
        same(v, dict(edition=None))
    if not v["ending"]:
        same(v, dict(endingTitle="", fireworks=False))


def ready_geometry(v):
    same(v, dict(active=False, held=[], overlay=True, result=False, ending=False, remaining="05:00", size=25))
    need(v["button"].lower() in ("開始遊戲", "play"), "missing visible native Start")
    c = v["controls"]
    same(c, dict(viewport=OUTER, canvas=CANVAS, dpr=1, zoom=1, gameZoom=1, touchPoints=2, coarse=True))
    x, y, w, h = c["iframe"]
    need(all(number(k) for k in (x, y, w, h)) and [w, h] == CANVAS and x >= 0 and y >= 0
         and x + w <= OUTER[0] and y + h <= OUTER[1], "native iframe geometry")
    for name in ("joy", "boost"):
        point = c[name]
        need(all(number(point[k]) for k in ("x", "y", "left", "top", "width", "height"))
             and point["width"] > 0 and point["height"] > 0
             and x <= point["left"] <= point["x"] < point["left"] + point["width"] <= x + w
             and y <= point["top"] <= point["y"] < point["top"] + point["height"] <= y + h,
             "invalid measured " + name + " control")


def check_release(result, serial, expiry, edition, strategy):
    same(result, dict(releaseVerified=True, controlVerified=True, releaseErrors=[], error=None))
    same(result["controller"], dict(active=False, held=[], input='browser-touch', version=edition, strategy=strategy,
                                    command={'x': 0, 'y': 0, 'boost': False}))
    same(result, dict(postStopGate=ONE))
    t = result["touch"]
    same(t, dict(activeContacts=[]))
    need(counter(t["directionChecks"]) and t["directionChecks"] > 0 and number(t["minimumDirectionDot"])
         and .99 <= t["minimumDirectionDot"] <= 1.000001, "actual joystick direction unverified")
    r = t["receiver"]
    same(r, dict(serial=serial, active=[], nub=[0, 0], unexpectedKeys=0, blockedKeyboardEvents=0, untrustedPointers=0))
    if expiry:
        same(r, dict(overdueHolds=0, maxLateMs=0))
    demand = t["requiredPointers"]
    need(all(counter(demand[k]) for k in ("joy", "boost", "simultaneous"))
         and 0 < demand["simultaneous"] <= min(demand["joy"], demand["boost"]),
         "no verified simultaneous steering and boost demand")
    for key in ("joy", "boost"):
        for kind in ("downs", "moves", "ups", "cancels"):
            need(counter(r[kind][key]), "invalid native pointer count " + kind + "." + key)
        need(r["downs"][key] == r["ups"][key] + r["cancels"][key], "unbalanced native " + key)
        need(not demand[key] or r["downs"][key] > 0, "native receiver never accepted " + key)
    need(type(r["maxSimultaneous"]) is int and 1 <= r["maxSimultaneous"] <= 2
         and (not demand["simultaneous"] or r["maxSimultaneous"] == 2), "simultaneous contact demand/delivery mismatch")
    dispatched = t["dispatched"]
    need(all(counter(n) for n in dispatched.values()) and dispatched.get("touchStart", 0) > 0
         and dispatched.get("touchEnd", 0) + dispatched.get("touchCancel", 0) > 0, "CDP touch dispatch/release missing")


def classify(result, edition, ids):
    v = result["lastVisible"]
    seconds = result["gameSeconds"]
    need(number(seconds), "missing gameSeconds")
    if not v["result"]:
        same(v, dict(ending=False, overlay=False, active=True))
        same(result, dict(nativeScore=None, scoreReceipt=None, firstVisibleEnding=None))
        need(clock(v["remaining"]) < 150 and seconds == 150, "live cutoff requires visible remaining below 02:30")
        return "deadline"

    same(v, dict(overlay=True, ending=False, edition=edition))
    need(v["button"].lower() in ("再玩一次", "play again"), "missing visible replay button")
    kind = TITLES.get(v["title"])
    need(kind, "unrecognized native visible settlement")
    rec, score = result["scoreReceipt"], result["nativeScore"]
    need(isinstance(rec, dict) and isinstance(score, dict), "missing original fractional score or scoreReceipt")
    same(rec, dict(frameUrl=ORIGIN + "/" + edition, edition=edition))
    token = rec["runIdSha256"]
    need(isinstance(token, str) and re.fullmatch("[a-f0-9]{64}", token), "invalid original run digest")
    need(token not in ids, "original run digest reused across slots or phases")
    ids.add(token)
    s, size = score["seconds"], score["size"]
    need(all(number(n) for n in (s, size, rec["seconds"], rec["size"])) and s == seconds == rec["seconds"]
         and size == rec["size"] and 0 <= s <= 300 and size >= 25, "original fractional score contradicts receipt")
    need(edition != "v2.22" or size <= 200, "v2.22 native size exceeds its cap")
    display = re.search(r"(?:遊玩時間|Play time)\s*(\d{2}:[0-5]\d)\b", v["description"], re.I)
    need(display and clock(display[1]) == math.floor(s), "native seconds and visible play time disagree")
    if kind == "win":
        need(size >= 200 and (v["size"] >= 200 or re.search(r"體型已達\s*200|reached size\s+200\b", v["description"], re.I)),
             "winning size unverified")
        return "win" if s <= 150 else "late-win"
    need(size < 200 and (kind != "game-timeout" or s == 300), "terminal result contradicts native size or time")
    return kind


class Reviewer:
    def __init__(self):
        self.issues = []
        self.sessions = set()
        self.runs = set()

    def check(self, place, routine, *args, **kwargs):
        try:
            return routine(*args, **kwargs)
        except (ValueError, KeyError, TypeError, IndexError, OSError, OverflowError, sqlite3.Error) as exc:
            detail = f"missing field {exc}" if isinstance(exc, KeyError) else str(exc)
            self.issues.append({"where": place, "detail": detail})
            return None

    def new_session(self, url, pin):
        pattern = re.escape(ORIGIN + "/lab/candidate/" + pin) + r"\?lab=mobile&load=([a-f0-9]{32})"
        match = re.fullmatch(pattern, url)
        need(match, "candidate URL or fresh load nonce differs")
        need(match[1] not in self.sessions, "candidate load nonce reused across slots or phases")
        self.sessions.add(match[1])

    def slot(self, tag, edition, events, contract, expiry):
        stages = [ev[0] for ev in events]
        intent, native, result = (stages.count(stage) for stage in ("start-intent", "native-start", "result"))
        summary = dict(edition=edition, reserved=bool(intent), nativeStart=False,
                       resultRecorded=bool(result), reported=None, derived=None, independentlyVerified=False)
        if not stages:
            return summary
        first_issue = len(self.issues)
        expected_stages = ["start-intent"] + (["native-start"] if native else [])
        expected_stages += ["observation"] * stages.count("observation") + (["result"] if result else [])
        self.check(tag, need, stages == expected_stages and (native or "observation" not in stages),
                   "unexpected, duplicated or out-of-order event stages")
        data = {stage: obj for stage, obj in events}
        start = data.get("start-intent", {})
        ready = start.get("visible", {})
        strategy = contract["strategy"]
        self.check(tag + ".reservation", same, start, {"version": edition})
        self.check(tag + ".load", self.new_session, ready.get("url"), contract["candidateSha256"])
        self.check(tag + ".ready", check_view, ready, ready, edition, strategy, ZERO)
        self.check(tag + ".initial-controls", ready_geometry, ready)
        self.check(tag + ".navigation", same, ready, {"navigationSha256": {"candidate": contract["candidateSha256"], "game": GAME_HASH[edition]}})
        serial = ready.get("serial")
        if native:
            before = len(self.issues)
            self.check(tag + ".native-start", same, data["native-start"],
                       {"transition": {"active": True, "hidden": True, "gate": ONE, "serial": serial}})
            summary["nativeStart"] = len(self.issues) == before and serial is not None and native == 1
        first = None
        remaining = 300
        flashes = []
        for i, (stage, obs) in enumerate(events):
            if stage != "observation":
                continue
            place = f"{tag}.observation[{i}]"
            if set(obs) not in ({"visible"}, {"firstEnding"}):
                self.issues.append(dict(where=place, detail="unrecognized observation"))
                continue
            field, v = next(iter(obs.items()))
            self.check(place, check_view, v, ready, edition, strategy, ONE)
            if not isinstance(v, dict):
                continue
            if field == "firstEnding":
                self.check(place, need, first is None and v.get("ending") is True, "duplicated or non-ending firstEnding")
                first = v
            elif not v.get("ending"):
                self.check(place, same, v, {"active": True, "overlay": False, "result": False})
            if v.get("ending"):
                flashes.append(v)
            elif first is not None:
                self.check(place, need, False, "live play resumed after native ending")
            value = self.check(place, clock, v.get("remaining"))
            if value is not None:
                self.check(place, need, value <= remaining, "native countdown increased")
                remaining = value
        if not result:
            return summary
        r = data["result"]
        summary["reported"] = r.get("outcome")
        last = r.get("lastVisible") or {}
        native_score = r.get("nativeScore") or {}
        summary["terminalEvidence"] = {
            "nativeSeconds": native_score.get("seconds"), "nativeSize": native_score.get("size"),
            "visibleResultTitle": last.get("title") if last.get("result") else None,
            "lastVisibleRemaining": last.get("remaining"), "lastVisibleSize": last.get("size"),
            "controlVerifiedByRunner": r.get("controlVerified"), "releaseVerifiedByRunner": r.get("releaseVerified"),
            "recordedCutoffSeconds": r.get("gameSeconds") if not native_score else None,
        }
        touch = r.get('touch') or {}
        receiver = touch.get('receiver') or {}
        summary['inputEvidence'] = {
            'overdueHolds': receiver.get('overdueHolds'), 'maxLateMs': receiver.get('maxLateMs'),
            'maxSimultaneous': receiver.get('maxSimultaneous'), 'receiverActiveAfterStop': receiver.get('active'),
            'nativeDowns': receiver.get('downs'), 'nativeUps': receiver.get('ups'), 'nativeCancels': receiver.get('cancels'),
            'directionChecks': touch.get('directionChecks'), 'minimumDirectionDot': touch.get('minimumDirectionDot'),
            'releaseErrorCount': len(r.get('releaseErrors') or []),
        }
        if r.get("outcome") in ("unknown", "abort"):
            return summary
        self.check(tag + ".outcome", need, r.get("outcome") in FINAL and native == 1, "invalid result or no native start")
        self.check(tag + ".release", check_release, r, serial, expiry, edition, strategy)
        v = r.get("lastVisible", {})
        self.check(tag + ".lastVisible", check_view, v, ready, edition, strategy, ONE)
        final_time = self.check(tag + ".lastVisible", clock, v.get("remaining"))
        if final_time is not None:
            self.check(tag, need, final_time <= remaining, "terminal countdown increased")
        self.check(tag + ".firstVisibleEnding", same, r, dict(firstVisibleEnding=first))
        for flash in flashes:
            self.check(tag + ".ending", same, flash, dict(endingTitle=v.get("title"), fireworks=TITLES.get(v.get("title")) == "win"))
        outcome = self.check(tag + ".score", classify, r, edition, self.runs)
        summary["derived"] = outcome
        self.check(tag + ".labels", same, r, dict(outcome=outcome, visibleOutcome=outcome))
        summary["independentlyVerified"] = outcome in FINAL and len(self.issues) == first_issue
        return summary

    def phase(self, phase, path, expected, expiry):
        before = len(self.issues)
        count, threshold = TARGETS[phase]
        plan = list(EDITIONS) * count
        report = dict(planned=len(plan), perEditionThreshold=threshold, supplied=path is not None, slots=[], editions={})
        rows, contract, journal_hash = [], {}, None
        begin, end = None, None
        if path is not None:
            journal = self.check(phase + ".sqlite", read_journal, path)
            if journal is not None:
                contract, rows, journal_hash = journal
                self.check(phase + ".contract", same, contract, dict(expected, plan=plan))
                self.check(phase, need, contract.get("phase", "explore") == phase, "wrong phase")
        report["eventsSha256"] = journal_hash
        report["eventCount"] = len(rows) if journal_hash is not None else None
        by_slot = {i: [] for i in range(1, len(plan) + 1)}
        previous = 0
        for index, (seq, slot, stage, stamp, raw) in enumerate(rows, 1):
            tag = f"{phase}.event[{seq}]"
            self.check(tag, need, seq == index, "sequence gap")
            if type(slot) is not int or slot not in by_slot:
                self.issues.append(dict(where=tag, detail="slot outside fixed denominator"))
                continue
            if slot != previous:
                self.check(tag, need, slot == previous + 1 and (not previous or by_slot[previous] and by_slot[previous][-1][0] == "result"),
                           "slots not previously settled in consecutive order")
            previous = slot
            dt = self.check(tag, datetime.fromisoformat, stamp)
            if dt is not None and dt.utcoffset() is not None:
                self.check(tag, need, end is None or dt >= end, "UTC event timestamps ran backwards")
                begin = dt if begin is None else begin
                end = dt
            else:
                self.check(tag, need, False, "missing UTC event timezone")
            obj = self.check(tag, parse, raw)
            by_slot[slot].append((stage, {} if obj is None else obj))
        for i, edition in enumerate(plan, 1):
            tag = f"{phase}.slot[{i}]"
            r = self.check(tag, self.slot, tag, edition, by_slot[i], expected, expiry)
            if r is None:
                stages = {stage for stage, _ in by_slot[i]}
                r = dict(edition=edition, reserved="start-intent" in stages, nativeStart=False, resultRecorded="result" in stages,
                         reported=None, derived=None, independentlyVerified=False)
            report["slots"].append(dict(slot=i, **r))
        for edition in EDITIONS:
            members = [s for s in report["slots"] if s["edition"] == edition]
            verified = [s for s in members if s["independentlyVerified"]]
            wins = sum(s["derived"] == "win" for s in verified)
            reserved = sum(s["reserved"] for s in members)
            report["editions"][edition] = dict(planned=count, reservations=reserved if journal_hash is not None else None,
                    verifiedNativeStarts=sum(s["nativeStart"] for s in members), resultRows=sum(s["resultRecorded"] for s in members),
                    verifiedOutcomes=len(verified), unresolved=count - len(verified), unverifiedReserved=max(0,reserved-len(verified)),
                    verifiedWins=wins, winsOverPlanned=f"{wins}/{count}" if len(verified)==count else None,
                    outcomes=dict(Counter(s["derived"] for s in verified)),
                    verifiedWinPercent=100 * wins/count if len(verified) == count else None)
        report["allVerified"] = len(self.issues) == before and all(v["unresolved"] == 0 for v in report["editions"].values())
        report["qualified"] = report["allVerified"] and all(v["verifiedWins"] >= threshold for v in report["editions"].values())
        if path is None:
            report['evidenceStatus']='NO_LEDGER_SUPPLIED'
        elif journal_hash is None or len(self.issues)>before:
            report['evidenceStatus']='UNVERIFIABLE'
        elif not rows:
            report['evidenceStatus']='NO_STARTS_RECORDED'
        elif report['allVerified']:
            report['evidenceStatus']='COMPLETE'
        elif all(s['resultRecorded'] for s in report['slots']):
            report['evidenceStatus']='SETTLED_WITH_UNVERIFIED_OUTCOMES'
        else:
            report['evidenceStatus']='PARTIAL'
        report['firstEventUtc']=begin.isoformat() if begin else None
        report['lastEventUtc']=end.isoformat() if end else None
        return report, contract, begin, end

    def run(self, release, games, explore, confirm, expected_pin, repo=None, commit=None):
        report = {"status": "UNVERIFIABLE", "issues": self.issues, "phases": {}}
        facts = self.check("release", release_facts, release, games, expected_pin)
        if facts is None:
            return report
        contract, expiry, manifest = facts
        frozen_path = release / 'freeze.json' if release.is_dir() else release
        frozen_hash = digest(frozen_path.read_bytes())
        if repo is not None or commit is not None:
            try:
                need(repo is not None and isinstance(commit,str) and re.fullmatch(r'[0-9a-f]{40}',commit),
                     'supply a checkout and a full immutable Git commit together')
                path = 'docs/ocr/repro/grow-mobile-research/' + manifest['candidate'] + '/freeze.json'
                upstream = subprocess.run(['git','--no-replace-objects','-C',str(repo),'show',f'{commit}:{path}'],
                                          check=True,capture_output=True).stdout
                need(digest(upstream)==frozen_hash,'working freeze differs from the immutable release')
            except (ValueError, OSError, subprocess.CalledProcessError) as exc:
                self.issues.append({'where':'release.commit','detail':str(exc)})
                return report
        report.update(candidate=manifest["candidate"], candidateSha256=contract["candidateSha256"],
                      originalGameSha256=GAME_HASH, runnerSha256=contract["runnerSha256"],
                      dependenciesChecked=len(manifest["publicDependenciesSha256"]), externalPinChecked=expected_pin is not None,
                      freezeSha256=frozen_hash, checkedGitCommit=commit, reviewerSha256=digest(Path(__file__).read_bytes()))
        er, ec, _, end = self.phase("explore", explore, contract, expiry)
        report["phases"]["explore"] = er
        cr, cc, begin, _ = self.phase("confirm", confirm, contract, expiry)
        report["phases"]["confirm"] = cr
        if confirm is not None:
            if explore is not None and explore.exists() and confirm.exists():
                self.check("confirm.link", need, not explore.samefile(confirm), "same SQLite file used for both phases")
            self.check("confirm.link", need, er["qualified"], "confirmation lacks independently qualifying exploration")
            self.check("confirm.link", need, isinstance(er["eventsSha256"], str) and cc.get("explorationEventsSha256") == er["eventsSha256"],
                       "confirmation references different exploration event bytes")
            stripped = lambda v: {k: data for k, data in v.items() if k not in ("plan", "phase", "explorationEventsSha256")}
            self.check("confirm.contract", same, {"runtime": stripped(cc)}, {"runtime": stripped(ec)})
            if begin is not None:
                self.check("confirm.chronology", need, end is not None and begin >= end, "confirmation started before exploration settled")
        if not self.issues:
            if er["allVerified"] and not er["qualified"] or er["qualified"] and cr["allVerified"] and not cr["qualified"]:
                report["status"] = "NOT_MET"
            elif er["qualified"] and cr["qualified"]:
                report["status"] = "PASS"
            elif any(s["resultRecorded"] and not s["independentlyVerified"] for p in (er, cr) for s in p["slots"]):
                report["status"] = "UNVERIFIABLE"
                for phase,p in report['phases'].items():
                    for s in p['slots']:
                        if s['resultRecorded'] and not s['independentlyVerified']:
                            self.issues.append({'where': f"{phase}.slot[{s['slot']}]", 'detail':
                                f"reserved slot settled {s['reported']}; the game outcome cannot be independently verified"})
            else:
                report["status"] = "INCOMPLETE"
        return report


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("--release", type=Path, required=True, help="frozen release directory or freeze.json")
    p.add_argument("--game-root", type=Path, required=True, help="directory of both original HTML files")
    p.add_argument("--explore", type=Path, help="original exploration SQLite ledger (read only)")
    p.add_argument("--confirm", type=Path, help="separate confirmation SQLite ledger (read only)")
    p.add_argument("--expected-sha256", help="optional previously published candidate digest")
    p.add_argument("--repo",type=Path,help="local Git checkout with the immutable frozen commit")
    p.add_argument("--commit",help="full verified Git commit of the release freeze.json")
    args = p.parse_args()
    output = Reviewer().run(args.release, args.game_root, args.explore, args.confirm, args.expected_sha256, args.repo, args.commit)
    print(json.dumps(output, indent=2, ensure_ascii=False, allow_nan=False))
    return {"PASS": 0, "NOT_MET": 1, "INCOMPLETE": 2, "UNVERIFIABLE": 3}[output["status"]]


if __name__ == "__main__":
    sys.exit(main())
