"""Verify the frozen Grow55 desktop batch. Use --receipt when verifying a GitHub snapshot."""
import argparse
import collections
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("log", type=pathlib.Path)
parser.add_argument("--protocol", type=pathlib.Path, default=HERE / "protocol.json")
parser.add_argument("--receipt", type=pathlib.Path, help="Recheck a previously exported progress receipt")
parser.add_argument("--export-log", type=pathlib.Path, help="Write the exact verified JSONL bytes")
parser.add_argument("--emit", type=pathlib.Path, help="Write a receipt with counts and lock state")
args = parser.parse_args()
if not args.protocol.exists() and args.protocol == HERE / "protocol.json":
    args.protocol = HERE / "protocol/protocol.json"

if args.receipt:
    historical = json.loads(args.receipt.read_text())
    running = historical["writerLockHeldAtSnapshot"]
else:
    # If free, hold the same lock as the runner so a restart cannot race the snapshot.
    lock = args.log.with_suffix(".lock").open("a+")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        running = False
    except BlockingIOError:
        running = True

raw = args.log.read_bytes()
rows = [json.loads(line) for line in raw.splitlines()]
log_hash = hashlib.sha256(raw).hexdigest()
protocol_hash = hashlib.sha256(args.protocol.read_bytes()).hexdigest()
assert rows and rows[0] == {"event": "protocol", "fingerprint": protocol_hash}
if args.receipt:
    assert historical["ledgerSha256"] == log_hash
    assert historical["protocolSha256"] == protocol_hash

active_slot = rows[-1].get("slot") if running and rows[-1]["event"] == "reserve" else None
reservations = {}
results = {}
versions = ("v2.13", "v2.22")
for row in rows[1:]:
    event, slot = row["event"], row["slot"]
    if slot <= 60:
        expected_version = versions[(slot - 1) % 2]
    else:
        expected_version = versions[int(slot > 63)]
    assert 1 <= slot <= 66 and row["version"] == expected_version and row["smoke"] is False
    if event == "reserve":
        assert slot not in reservations and (not reservations or slot > max(reservations))
        if slot <= 60:
            assert slot == len(reservations) + 1
        else:
            assert all(i in reservations for i in range(1, 61))
            assert sum(r["outcome"] in ("win", "death", "timeout") for r in results.values()
                       if r["version"] == expected_version) < 30
        reservations[slot] = row
        continue
    assert event == "result" and slot in reservations and slot not in results
    results[slot] = row
    outcome = row["outcome"]
    assert outcome in ("win", "death", "timeout", "invalid")
    if outcome == "invalid":
        assert row["error"]
        continue
    assert row["released"] is True and row["canvas"] == [2250, 1308] and row["keyboardDown"] > 0
    if outcome == "win":
        assert row["visibleResult"] in ("成功過關！", "You win!")
        assert row["terminalSize"] >= 200 and 0 < row["gameSeconds"] <= 150
    elif outcome == "death":
        assert row["visibleResult"] in ("被大史萊姆吞掉了", "You were eaten!")
        assert 0 < row["gameSeconds"] <= 150
    else:
        assert row["gameSeconds"] >= 150
        if "remainingHud" in row:
            minutes, seconds = map(int, row["remainingHud"].split(":"))
            assert 60 * minutes + seconds < 150
        else:
            assert row["gameSeconds"] > 150 and row["visibleResult"]

counts = {}
for v in versions:
    slots = [slot for slot, reservation in reservations.items() if reservation["version"] == v]
    outcomes = collections.Counter(results[s]["outcome"] for s in slots if s in results)
    unfinished = [s for s in slots if s not in results]
    active = int(active_slot in unfinished)
    counts[v] = {
        "reserved": len(slots),
        "valid": sum(outcomes[k] for k in ("win", "death", "timeout")),
        **{k: outcomes[k] for k in ("win", "death", "timeout", "invalid")},
        "incomplete": len(unfinished) - active,
        "running": active,
    }
assert all(c["valid"] <= 30 for c in counts.values())
complete = all(c["valid"] == 30 for c in counts.values())
if any(c["invalid"] + c["incomplete"] > 3 for c in counts.values()):
    state = "void"
elif complete:
    state = "passed" if all(c["win"] >= 15 for c in counts.values()) else "failed"
else:
    state = "in_progress"
summary = {
    "protocolSha256": protocol_hash,
    "ledgerSha256": log_hash,
    "observedAt": historical["observedAt"] if args.receipt else datetime.now(timezone.utc).isoformat(),
    "writerLockHeldAtSnapshot": running,
    "state": state,
    "counts": counts,
}
if args.receipt:
    assert summary == historical, "receipt disagrees with the ledger"
print(json.dumps(summary, ensure_ascii=False))
if args.emit:
    args.emit.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
if args.export_log:
    args.export_log.write_bytes(raw)
