"""Fixed, independently journaled exploration and confirmation cohorts."""

from collections import Counter
from contextlib import closing, contextmanager, nullcontext
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
from tempfile import gettempdir


VERSIONS = ("v2.13", "v2.22")
PLAN = VERSIONS * 4
PLANS = {"explore": PLAN, "confirm": VERSIONS * 12}
OUTCOMES = {"win", "late-win", "death", "game-timeout", "deadline", "abort", "unknown"}


def digest_argument(value):
    if not re.fullmatch("[a-f0-9]{64}", value):
        raise ValueError("Expected a lowercase SHA-256 digest")
    return value


def encode(value):
    return json.dumps(value, separators=(",", ":"), sort_keys=True, allow_nan=False)


def database_path(directory, pin, phase="explore"):
    if phase not in PLANS:
        raise ValueError("Unknown mobile phase")
    suffix = ".confirm.sqlite3" if phase == "confirm" else ".sqlite3"
    return Path(directory) / (digest_argument(pin) + suffix)


@contextmanager
def exclusive(path):
    lock = os.open(path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
    finally:
        os.close(lock)


@contextmanager
def browser_lock(directory=None):
    """Serialize mobile preflights and runs on this host; honor existing batch locks."""
    cohort = nullcontext()
    if directory is not None:
        directory = Path(directory)
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        cohort = exclusive(directory / "mobile-browser.lock")
    with exclusive(Path(gettempdir()) / f"grow-mobile-browser-{os.getuid()}.lock"), cohort:
        yield


def frozen(db):
    value = db.execute("SELECT value FROM frozen WHERE id=1").fetchone()
    if not value:
        raise ValueError("Missing frozen cohort contract")
    contract = json.loads(value[0])
    phase = contract.get("phase", "explore")
    if phase not in PLANS or contract.get("plan") != list(PLANS[phase]):
        raise ValueError("Invalid frozen mobile phase or slot plan")
    return contract


@contextmanager
def reader(directory, pin, phase):
    path = database_path(directory, pin, phase)
    if not path.is_file():
        raise FileNotFoundError(f"Missing {phase} ledger: {path}")
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("BEGIN")
        contract = frozen(db)
        if contract.get("candidateSha256") != pin or contract.get("phase", "explore") != phase:
            raise ValueError("Ledger does not match requested candidate or phase")
        yield db


def qualifying_exploration(directory, pin, contract):
    """Gate on both complete editions and identify the exact prerequisite journal."""
    with reader(directory, pin, "explore") as db:
        expected = dict(contract, candidateSha256=pin, plan=PLAN)
        if encode(frozen(db)) != encode(expected):
            raise ValueError("Exploration contract differs from the confirmation runtime")
        if not {"browser", "browserSha256", "playwright", "canvas", "viewport", "dpr", "touchPoints",
                "strategy", "sizeTarget", "deadlineGameSeconds", "sourceBlobs",
                "sourceSha256", "runnerSha256"}.issubset(contract):
            raise ValueError("Exploration is missing its runtime, source or geometry contract")
        for _, stage, data in rows(db):
            if stage == "result" and data.get("controlVerified") is not True:
                raise ValueError("Exploration has a result without verified touch delivery")
        totals = summarize(db)["editions"]
        if any(not edition["allFourVerified"] or edition["wins"] < 2 for edition in totals.values()):
            raise ValueError("Confirmation requires four verified outcomes and at least two wins per edition")
        journal = hashlib.sha256()
        for row in db.execute("SELECT seq,slot,stage,utc,data FROM events ORDER BY seq"):
            journal.update((encode(row) + "\n").encode())
        return journal.hexdigest()


@contextmanager
def writer(directory, pin, contract, phase="explore"):
    directory = Path(directory)
    path = database_path(directory, pin, phase)
    plan = PLANS[phase]
    cohort = dict(contract, candidateSha256=pin, plan=plan)
    if phase == "confirm":
        cohort.update(phase=phase, explorationEventsSha256=qualifying_exploration(directory, pin, contract))
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with exclusive(str(path) + ".lock"):
        os.close(os.open(path, os.O_CREAT | os.O_RDWR, 0o600))
        with closing(sqlite3.connect(path)) as db:
            db.execute("PRAGMA synchronous=FULL")
            db.execute("PRAGMA journal_mode=DELETE")
            db.executescript(f"""
                CREATE TABLE IF NOT EXISTS frozen (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS events (
                    seq INTEGER PRIMARY KEY, slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND {len(plan)}),
                    stage TEXT NOT NULL, utc TEXT NOT NULL, data TEXT NOT NULL
                );
                CREATE UNIQUE INDEX IF NOT EXISTS once_per_slot ON events(slot,stage)
                    WHERE stage IN ('start-intent','native-start','result');
            """)
            serialized = encode(cohort)
            with db:
                db.execute("INSERT OR IGNORE INTO frozen VALUES(1,?)", (serialized,))
            if db.execute("SELECT value FROM frozen").fetchone()[0] != serialized:
                raise ValueError("Frozen candidate cohort contract differs from this runner")
            yield db


def rows(db):
    return [(slot, stage, json.loads(data))
            for slot, stage, data in db.execute("SELECT slot,stage,data FROM events ORDER BY seq")]


def slot_states(records, plan=PLAN):
    states = {}
    for slot, stage, data in records:
        if stage == "start-intent":
            if slot in states or slot != len(states) + 1:
                raise ValueError("Out-of-order or duplicate slot")
            if not 1 <= slot <= len(plan) or data.get("version") != plan[slot - 1]:
                raise ValueError("Slot or edition differs from frozen order")
            if any(state["result"] is None for state in states.values()):
                raise ValueError("Another slot remains open")
            states[slot] = {"native": False, "result": None}
        else:
            state = states.get(slot)
            if state is None or state["result"] is not None:
                raise ValueError("Unexpected event outside an open slot")
            if stage == "native-start" and not state["native"]:
                state["native"] = True
            elif stage == "result":
                if data.get("outcome") not in OUTCOMES:
                    raise ValueError("Unknown result kind")
                if data["outcome"] != "unknown" and not (state["native"] and data.get("releaseVerified") is True):
                    raise ValueError("A scored result needs native-start and release evidence")
                state["result"] = data
            elif stage != "observation":
                raise ValueError("Unexpected event or duplicate native-start")
    return states


def append(db, slot, stage, data):
    plan = frozen(db)["plan"]
    with db:
        slot_states([*rows(db), (slot, stage, data)], plan)
        db.execute("INSERT INTO events(slot,stage,utc,data) VALUES (?,?,?,?)",
                   (slot, stage, datetime.now(timezone.utc).isoformat(), encode(data)))


def summarize(db):
    contract = frozen(db)
    plan = contract["plan"]
    phase = contract.get("phase", "explore")
    states = slot_states(rows(db), plan)
    totals = {}
    for edition in VERSIONS:
        selected = [state for slot, state in states.items() if plan[slot - 1] == edition]
        counts = Counter((state["result"] or {"outcome": "unknown"})["outcome"] for state in selected)
        native = sum(state["native"] for state in selected)
        totals[edition] = {
            "planned": plan.count(edition), "attempts": len(selected),
            "completed": sum(counts[k] for k in ("win", "late-win", "death", "game-timeout", "deadline")),
            "observedNativeStarts": native,
            "unverifiedStarts": sum(not state["native"] for state in selected),
            "openAttempts": sum(state["result"] is None for state in selected),
            "outcomes": {k: counts[k] for k in sorted(OUTCOMES)}, "wins": counts["win"],
            "winsPerAttempt": counts["win"] / len(selected) if native else None,
            "winsPerAttemptPercent": round(100 * counts["win"] / len(selected), 2) if native else None,
        }
        planned = totals[edition]["planned"]
        verified = totals[edition]["completed"] == planned
        if phase == "explore":
            totals[edition]["allFourVerified"] = verified
            totals[edition]["fourStartWinPercent"] = 25 * counts["win"] if verified else None
        else:
            totals[edition]["allPlannedVerified"] = verified
            totals[edition]["plannedStartWinPercent"] = round(100 * counts["win"] / planned, 2) if verified else None
    complete = len(states) == len(plan) and all(state["result"] for state in states.values())
    label = "mobile-exploration" if phase == "explore" else "mobile-confirmation"
    return {"candidateSha256": contract["candidateSha256"], "phase": label,
            "editions": totals, "allSlotsSettled": complete}


def read_summary(directory, pin, phase="explore"):
    with reader(directory, pin, phase) as db:
        return summarize(db)
