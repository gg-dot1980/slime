"""Independently verify the frozen Grow81 QHD desktop ledger (Python standard library)."""
import argparse
from collections import Counter
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import math
from pathlib import Path
import re
import sys

EDITIONS = ("v2.13", "v2.22")
GAMES = {
    "v2.13": ("src/game-v2.13.html", "94944ef137412e93817754791c64cf7803a94f25222a8922fe8aa6936ea46d97"),
    "v2.22": ("src/game.html", "d0349b70c0be4666142f0ed880adb1b1636bcd6d7bf32a13d0d90246899c6d14"),
}
WINS = {"成功過關！", "You win!"}
DEATHS = {"被大史萊姆吞掉了", "You were eaten!"}
HEX = re.compile(r"[0-9a-f]{64}")
VALID = ("win", "death", "timeout")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def frozen(protocol_path, expected, source_root, runner):
    raw = protocol_path.read_bytes()
    require(HEX.fullmatch(expected) and sha(raw) == expected, "Unrecognized protocol bytes")
    protocol = json.loads(raw)
    env = protocol["environment"]
    require(protocol["deadlineSeconds"] == 150 and env["viewport"] == [2560, 1440]
            and env["canvas"] == [2250, 1308] and env["dpr"] == 1, "Wrong desktop contract")
    source = protocol["sourceHashes"]
    for filename, pin in GAMES.values():
        require(source.get(filename) == pin, f"Original game pin differs: {filename}")
    originals = {filename for filename, _ in GAMES.values()}
    candidates = [p for p in source if p not in originals and p.endswith(".html")]
    require(len(candidates) == 1, "Expected exactly one frozen controller HTML")
    for filename, digest in source.items():
        path = (source_root / filename).resolve()
        require(path.is_relative_to(source_root.resolve()) and sha(path.read_bytes()) == digest,
                f"Frozen file differs: {filename}")
    require(sha(runner.read_bytes()) == protocol["runnerSha256"], "Frozen runner bytes differ")
    return {"candidateSha256": source[candidates[0]], "runnerSha256": protocol["runnerSha256"],
            "sourceHashes": source}


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def verify_start(row, candidate, seen):
    edition = row["version"]
    native = row["nativeStart"]
    token = native["runIdSha256"]
    require(isinstance(token, str) and HEX.fullmatch(token) and token not in seen,
            "Native run identity missing or reused")
    require(native["edition"] == edition and native["framePath"] == "/" + edition
            and native["candidateSha256"] == candidate and native["gameSha256"] == GAMES[edition][1],
            "Native start is not bound to this edition, candidate and original")
    seen.add(token)


def valid_result(row, starts):
    outcome, edition = row["outcome"], row["version"]
    require(row["slot"] in starts and row["nativeStart"] == starts[row["slot"]],
            "Result start disagrees with durable native-start event")
    token = row["nativeStart"]["runIdSha256"]
    require(row["released"] is True and row["canvas"] == [2250, 1308]
            and type(row["keyboardDown"]) is int and row["keyboardDown"] > 0,
            "Release, keyboard, or canvas evidence missing")
    seconds, size = row["gameSeconds"], row["terminalSize"]
    require(number(seconds) and seconds > 0 and number(size) and size > 0, "Invalid time or size")
    if row.get("visibleResult"):
        label = row["visibleResult"]
        require(label in WINS | DEATHS and (label not in WINS or size >= 200),
                "Contradictory or unknown visible settlement")
        score = row["nativeScore"]
        require(score["edition"] == edition and score["runIdSha256"] == token
                and type(score["scoreCount"]) is int and score["scoreCount"] == 1
                and number(score["seconds"]) and score["seconds"] == seconds
                and number(score["size"]) and score["size"] == size,
                "Native fractional score is missing, contradictory or belongs to a different start")
        expected = "timeout" if seconds > 150 else "win" if label in WINS else "death"
        require(outcome == expected, "Outcome disagrees with bound fractional time and visible settlement")
    else:
        hud = row.get("remainingHud", "")
        require(outcome == "timeout" and seconds >= 150 and not row.get("nativeScore")
                and re.fullmatch(r"[0-9]{2}:[0-5][0-9]", hud),
                "Missing visible settlement or verified HUD deadline")
        minutes, remain = map(int, hud.split(":"))
        require(minutes * 60 + remain < 150, "HUD has not passed the 150-second deadline")


def count_version(slots, results, edition, active=None):
    selected = [s for s in slots if slots[s] == edition]
    end = Counter(results[s] for s in selected if s in results)
    incomplete = [s for s in selected if s not in results]
    running = int(active in incomplete)
    return {"reserved": len(selected), "valid": sum(end[k] for k in VALID),
            **{k: end[k] for k in (*VALID, "invalid")},
            "incomplete": len(incomplete) - running, "running": running}


def next_reservation(slots, results):
    # At the next reservation every earlier open start has lost its single-writer turn.
    counts = [count_version(slots, results, v) for v in EDITIONS]
    require(all(c["invalid"] + c["incomplete"] <= 3 for c in counts),
            "New reservation after replacement budget was exhausted")
    if len(slots) < 60:
        return len(slots) + 1
    for edition_index, c in enumerate(counts):
        if c["valid"] < 30:
            return 61 + 3 * edition_index + (c["reserved"] - 30)
    raise ValueError("Reservation after completion")


def evaluate(raw, pin, candidate, writer_held):
    rows = [json.loads(line) for line in raw.splitlines()]
    require(rows and rows[0] == {"event": "protocol", "fingerprint": pin},
            "Ledger belongs to a different protocol")
    slots, results, starts, seen = {}, {}, {}, set()
    for row in rows[1:]:
        slot, edition, event = row["slot"], row["version"], row["event"]
        require(type(slot) is int and 1 <= slot <= 66 and row.get("smoke") is False, "Invalid formal slot")
        expected = EDITIONS[(slot - 1) % 2] if slot <= 60 else EDITIONS[int(slot > 63)]
        require(edition == expected, f"Slot {slot} edition disagrees with plan")
        if event == "reserve":
            require(slot == next_reservation(slots, results) and slot not in slots,
                    f"Unexpected reservation {slot}")
            slots[slot] = edition
        elif event == "native-start":
            require(slots and slot == max(slots) and slot not in results and slot not in starts,
                    f"Unexpected native start for slot {slot}")
            verify_start(row, candidate, seen)
            starts[slot] = row["nativeStart"]
        else:
            require(event == "result" and slots and slot == max(slots) and slot not in results,
                    f"Slot {slot} is not the unsettled current reservation")
            outcome = row["outcome"]
            if outcome == "invalid":
                require(isinstance(row.get("error"), str) and row["error"].strip(), "Invalid slot lacks cause")
                if row.get("nativeStart") is not None:
                    require(slot in starts and row["nativeStart"] == starts[slot], "Invalid-result start mismatch")
            else:
                require(outcome in VALID, "Unknown outcome")
                valid_result(row, starts)
            results[slot] = outcome
    current = max(slots) if writer_held and slots else None
    counts = {v: count_version(slots, results, v, current) for v in EDITIONS}
    for edition, c in counts.items():
        native_slots = [s for s in starts if slots[s] == edition]
        c["nativeStarts"] = len(native_slots)
        c["incompleteNativeStarts"] = sum(s not in results and s != current for s in native_slots)
    require(all(c["valid"] <= 30 for c in counts.values()), "Too many valid results")
    if any(c["invalid"] + c["incomplete"] > 3 for c in counts.values()):
        state = "void"
    elif all(c["valid"] == 30 for c in counts.values()):
        state = "passed" if all(c["win"] >= 15 for c in counts.values()) else "failed"
    else:
        state = "in_progress"
    return {"state": state, "counts": counts, "ledgerSha256": sha(raw), "protocolSha256": pin,
            "writerLockHeldAtSnapshot": writer_held}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("log", type=Path)
    p.add_argument("--protocol", type=Path, default=Path(__file__).with_name("protocol.json"))
    p.add_argument("--protocol-sha256", required=True, help="SHA-256 verified against pre-start Git commit")
    p.add_argument("--source-root", type=Path, required=True, help="Directory containing all sourceHashes paths")
    p.add_argument("--runner", type=Path, help="Defaults to run.py beside protocol.json")
    p.add_argument("--receipt", type=Path, help="Recheck a prior snapshot and its recorded lock state")
    p.add_argument("--emit", type=Path, help="Write the verification receipt")
    p.add_argument("--export-log", type=Path, help="Write the exact ledger bytes verified")
    args = p.parse_args()
    runner = args.runner or args.protocol.with_name("run.py")
    files = frozen(args.protocol, args.protocol_sha256, args.source_root, runner)
    if args.receipt:
        history = json.loads(args.receipt.read_bytes())
        held = history["writerLockHeldAtSnapshot"]
        require(type(held) is bool, "Invalid saved writer lock state")
        raw = args.log.read_bytes()
    else:
        # Use the runner's lock. A live snapshot is informational until a full terminal receipt exists.
        lock_path = args.log.with_suffix(".lock")
        require(lock_path.is_file(), "Original runner lock is missing; use a verified snapshot receipt")
        with lock_path.open("rb") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                held = False
            except BlockingIOError:
                held = True
            raw = args.log.read_bytes()
    doc = evaluate(raw, args.protocol_sha256, files["candidateSha256"], held) | files
    doc["observedAt"] = history["observedAt"] if args.receipt else datetime.now(timezone.utc).isoformat()
    if args.receipt:
        require(history == doc, "Saved receipt disagrees with verified source or ledger")
    protected = {p.resolve() for p in [args.log, args.protocol, runner, args.log.with_suffix(".lock")]}
    protected.update((args.source_root / f).resolve() for f in files["sourceHashes"])
    outputs = [p.resolve() for p in (args.emit, args.export_log) if p]
    require(len(set(outputs)) == len(outputs) and not protected.intersection(outputs), "Output aliases an input")
    if args.export_log:
        args.export_log.write_bytes(raw)
    if args.emit:
        args.emit.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(doc, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.exit(f"Verification failed: {error}")
