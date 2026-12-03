"""Read the three pinned Git commits to independently check the completed Grow75 desktop batch.

Usage: python witness.py --repo /path/to/clone
The clone may be bare. It must contain all three commits. This script only reads Git.
"""
import argparse
from collections import Counter
from datetime import datetime
import hashlib
from itertools import groupby
import json
import math
from pathlib import Path
import re
import subprocess


CANDIDATE = "d7352933ee343d3940b41801e7a9708f9db869bd"
REGISTRATION = "65cc9f271fc41541c1fb6e1f5fd36d48f9df6c5f"
TERMINAL = "9aed484f909bb9ea99dc9e153efb56ae9dea4f29"
DIRECTORY = "docs/ocr/repro/ocr4-grow75-qhd-20261203/"
CANDIDATE_PATH = "docs/ocr/repro/grow-mobile-research/grow75/ocr-grow75.html"
GAME = {"v2.13": "src/game-v2.13.html", "v2.22": "src/game.html"}
CANDIDATE_HASHES = {
    "src/game-v2.13.html": "94944ef137412e93817754791c64cf7803a94f25222a8922fe8aa6936ea46d97",
    "src/game.html": "d0349b70c0be4666142f0ed880adb1b1636bcd6d7bf32a13d0d90246899c6d14",
    CANDIDATE_PATH: "d2a0ab2fc5b934e6504587be4ae6bd3cbee6e82b4523c18fb687e60fb6ebf900",
}
PREFIX_HASHES = {
    153: "7332ee146c06ef7c50c9e037e4030b08f0322f88e60227dc1ae5813c56374d3d",
    156: "6764be09b35970a169f9709a61cf5c75a035c0c84af30e898e046c687b61437b",
    174: "1b975271a12fe68259d3b2a6e62c664f6536c4860da9e376ab0a2510325dd2ad",
}
WIN = {"成功過關！", "You win!"}
DEATH = {"被大史萊姆吞掉了", "You were eaten!"}


def check(test, message):
    if not test:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_rows(data):
    return [json.loads(line) for line in data.splitlines()]


def positive_number(value):
    return type(value) in (float, int) and math.isfinite(value) and value > 0


def audit(repo):
    def blob(commit, path):
        return subprocess.check_output(["git", "-C", str(repo), "show", commit + ":" + path])

    def evidence(name):
        return blob(TERMINAL, DIRECTORY + name)

    protocol_bytes = blob(REGISTRATION, DIRECTORY + "protocol.json")
    protocol = json.loads(protocol_bytes)
    registration = json.loads(blob(REGISTRATION, DIRECTORY + "registration.json"))
    protocol_digest = digest(protocol_bytes)
    check(registration["protocolSha256"] == protocol_digest, "preregistration digest mismatch")
    check(registration["testedCommit"] == protocol["testedCommit"] == CANDIDATE, "candidate differs")
    check(protocol["sourceHashes"] == CANDIDATE_HASHES, "unexpected source pins")
    check(protocol["deadlineSeconds"] == 150 and protocol["formalAtRegistration"] ==
          {"v2.13": 0, "v2.22": 0}, "registration or deadline differs")
    for path, expected in CANDIDATE_HASHES.items():
        check(digest(blob(CANDIDATE, path)) == expected, "candidate mismatch at " + path)
    for name, field in [("run.py", "runnerSha256"), ("verify.py", "verifierSha256")]:
        original = blob(REGISTRATION, DIRECTORY + name)
        check(digest(original) == protocol[field] and evidence(name) == original, name + " differs")
    check(evidence("protocol.json") == protocol_bytes, "terminal protocol differs")

    preflight = read_rows(evidence("preflight.jsonl"))
    check([row["edition"] for row in preflight] == list(GAME), "preflight edition order")
    for row in preflight:
        version = row["edition"]
        expected_hashes = {"/candidate": CANDIDATE_HASHES[CANDIDATE_PATH],
                           "/" + version: CANDIDATE_HASHES[GAME[version]]}
        check(row["starts"] == 0 and row["canvas"] == [2250, 1308]
              and row["hashes"] == expected_hashes, "preflight start, geometry or hash")
    smoke = read_rows(evidence("smoke.jsonl"))
    check(all(row["smoke"] is True for row in smoke), "smoke row mislabeled")
    check([(r["version"], r["outcome"]) for r in smoke if r["event"] == "result"] ==
          [(v, "smoke") for v in GAME], "smoke results differ")
    smoke_tokens = {r["nativeStart"]["runIdSha256"] for r in smoke if r["event"] == "native-start"}
    check(len(smoke_tokens) == 2, "missing separate smoke start")

    raw = evidence("natural-desktop.jsonl")
    lines = raw.splitlines(keepends=True)
    for length, observed_hash in PREFIX_HASHES.items():
        check(digest(b"".join(lines[:length])) == observed_hash, "an observed prefix changed")
    head, *rows = read_rows(raw)
    check(head == {"event": "protocol", "fingerprint": protocol_digest}, "formal header")
    groups = [(slot, list(group)) for slot, group in groupby(rows, key=lambda r: r["slot"])]
    # The terminal claim under review is exactly sixty primaries with no replacement or loss.
    check([slot for slot, group in groups] == list(range(1, 61)), "reservation order or count")
    counts = {v: Counter() for v in GAME}
    winning_seconds = {v: [] for v in GAME}
    cutoff_rows = {v: [] for v in GAME}
    route_observations = []
    tokens = set()
    last_finished = None
    for slot, group in groups:
        version = "v2.13" if slot % 2 else "v2.22"
        def confirm(condition, message):
            check(condition, f"slot {slot}: {message}")
        confirm([r["event"] for r in group] == ["reserve", "native-start", "result"], "event order")
        confirm(all(r["smoke"] is False and r["version"] == version for r in group), "formal edition")
        reserve, start, result = group
        born = datetime.fromisoformat(reserve["ts"]).timestamp()
        confirm(last_finished is None or born >= last_finished - .025, "overlapping slots")
        confirm(datetime.fromisoformat(start["ts"]).timestamp() >= born, "start before reservation")
        confirm(result["ts"] == reserve["ts"], "result reservation stamp")
        last_finished = born + result["wallSeconds"]
        identity = start["nativeStart"]
        token = identity["runIdSha256"]
        confirm(bool(re.fullmatch("[0-9a-f]{64}", token))
                and token not in tokens and token not in smoke_tokens, "reused run")
        tokens.add(token)
        confirm(identity == {"edition": version, "framePath": "/" + version, "runIdSha256": token,
                             "candidateSha256": CANDIDATE_HASHES[CANDIDATE_PATH],
                             "gameSha256": CANDIDATE_HASHES[GAME[version]]}, "native start binding")
        confirm(result["nativeStart"] == identity, "result/start mismatch")
        confirm(result["canvas"] == [2250, 1308] and result["released"] is True
                and type(result["keyboardDown"]) is int and result["keyboardDown"] >= 2, "keyboard/geometry")
        size = result["terminalSize"]
        seconds = result["gameSeconds"]
        confirm(positive_number(seconds) and positive_number(size), "time or size")
        confirm(result["wallSeconds"] >= seconds - .1, "game time exceeds wall duration")
        if "visibleResult" in result:
            label = result["visibleResult"]
            confirm(label in WIN | DEATH, "unknown settlement")
            score = result["nativeScore"]
            confirm(score["edition"] == version and score["runIdSha256"] == token
                    and score["scoreCount"] == 1 and score["seconds"] == seconds
                    and score["size"] == size, "score identity, size or time")
            confirm(label not in WIN or size >= 200, "undersize success")
            kind = "timeout" if seconds > 150 else ("win" if label in WIN else "death")
            counts[version]["visibleNativeScores"] += 1
            if kind == "win":
                winning_seconds[version].append(seconds)
        else:
            confirm(result["remainingHud"] == "02:29" and "nativeScore" not in result
                    and seconds == 150, "cutoff evidence")
            kind = "timeout"
            cutoff_rows[version].append({"slot": slot, "hudSize": size})
        confirm(result["outcome"] == kind, "derived outcome disagrees")
        counts[version]["valid"] += 1
        counts[version][kind] += 1
        prev = 0
        for sample in result["lateSamples"]:
            when = sample["hudElapsed"]
            confirm(120 <= when <= 150 and when >= prev + 5, "late-sample window")
            prev = when
            if "forage75-food-route" in sample["detail"]:
                route_observations.append({"version": version, "slot": slot, "elapsedHud": when,
                                           "hudSize": sample["hudSize"], "outcome": kind})
    passed = all(v["valid"] == 30 and v["win"] >= 15 for v in counts.values())
    state = "passed" if passed else "failed"
    receipt = json.loads(evidence("progress.json"))
    check(not receipt["writerLockHeldAtSnapshot"] and receipt["state"] == state
          and receipt["ledgerSha256"] == digest(raw), "terminal state or snapshot digest")
    for version, tally in counts.items():
        expected = receipt["counts"][version]
        for field in ("valid", "win", "death", "timeout"):
            check(tally[field] == expected[field], f"{version}: different {field} count")
        check(expected["reserved"] == expected["nativeStarts"] == 30
              and all(expected[field] == 0 for field in ("incomplete", "running", "invalid")),
              f"{version}: missing primary slot")
        tally.update({"reserved": 30, "nativeStarts": 30, "incomplete": 0,
                      "invalid": 0, "running": 0, "replacements": 0})
    return {
        "candidateCommit": CANDIDATE, "registrationCommit": REGISTRATION, "evidenceCommit": TERMINAL,
        "ledgerSha256": digest(raw), "protocolSha256": protocol_digest, "status": state,
        "counts": counts, "matchingPrefixHashesByLineCount": PREFIX_HASHES,
        "nativeWinSeconds": {v: {"min": min(s), "max": max(s)} for v, s in winning_seconds.items()},
        "hudCutoffsAt0229": cutoff_rows, "sampledFoodRoute": route_observations,
        "scope": [
            "Static source and archived receipts. No browser was started for this review.",
            "Visible endings are DOM observations with a matching fractional score from the original game.",
            "The runner observed browser-synthesized direction and space events and release. The archive stores a keydown total and a release flag.",
            "The original game advances by requestAnimationFrame delta capped at 40 ms. A cutoff row records the 150-second boundary and the floor-formatted remaining HUD clock.",
            "The original game uses native Math.random without a supplied or recorded seed. The archive contains no replay seed, per-frame pixels, key stream or independent NPC path truth.",
            "The sampled reason string is read from the controller's public diagnostic display. Sparse samples cannot establish frequency, absence between samples, or the cause of a win.",
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, required=True, help="worktree or bare Git clone")
    print(json.dumps(audit(parser.parse_args().repo), indent=2, ensure_ascii=False))
