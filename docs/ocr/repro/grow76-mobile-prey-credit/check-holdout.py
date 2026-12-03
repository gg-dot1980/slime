"""Run the conditional private holdout from the original OCR4 workspace."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PRIVATE = HERE / "holdout-private"
EDITIONS = {"v2.13": "game-v2.13.html", "v2.22": "game.html"}
PARENT = ROOT / "frozen76/docs/ocr/repro/grow-mobile-research/grow76/planner.js"
BIND = ("seed", "initial", "edition", "mode", "gameSha256", "drawEvery", "screen", "limit", "browser")


def read(path):
    return json.loads(path.read_bytes())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def require(test, why):
    if not test:
        raise ValueError(why)


def check_row(row, version, seed, controller_sha, game_sha):
    require(row["edition"] == version and row["seed"] == seed and
            row["controllerSha256"] == controller_sha and row["gameSha256"] == game_sha,
            "Source or context mismatch")
    require(row["mode"] == "private-seeded-fixed-step" and row["drawEvery"] == 6 and
            row["screen"] == [384, 467] and row["limit"] == 150, "Invalid diagnostic settings")
    require(0 <= row["elapsed"] <= 150 and row["outcome"] in ("win", "death", "cutoff"),
            "Incomplete diagnostic outcome")
    require((row["outcome"] == "win") == ("200" in row["milestones"] and row["size"] >= 200),
            "Inconsistent diagnostic outcome")


def summarize(row):
    sample = next((s[1] for s in row["samples"] if s[0] == 60), None)
    return {"outcome": row["outcome"], "seconds": row["elapsed"], "size": row["size"],
            "sizeAt60": sample, "bitesBy60": sum(b[0] <= 60 for b in row["bites"])}


def run():
    reg = read(HERE / "holdout-protocol.json")
    require(read(ROOT / "desktop78/independent/final.json")["conclusion"] in ("passed","failed","void"),
            "Desktop audit still open")
    context_path = PRIVATE / "contexts.json"
    require(digest(context_path) == reg["contextFileSha256"], "Private commitment mismatch")
    for name, pin in reg["simulationFilesSha256"].items():
        require(digest(ROOT / "sim" / name) == pin, "Simulation file mismatch")
    ctx = read(context_path)["contexts"]
    flat = [n for v in EDITIONS for n in ctx[v]]
    require(len(set(flat)) == 12 and all(len(ctx[v]) == 6 for v in EDITIONS), "Context count mismatch")
    files = {"parent": PARENT, "candidate": HERE / "planner.js"}
    for kind, path in files.items():
        require(digest(path) == reg[kind+"Sha256"], "Controller mismatch")
    games = ROOT / "frozen76/src"
    game_sha = {v:digest(games / name) for v,name in EDITIONS.items()}
    expected = read(ROOT / "upstream/desktop78/progress.json")["sourceHashes"]
    require(all(game_sha[v] == expected["src/"+name] for v,name in EDITIONS.items()), "Game mismatch")
    dispatches = [json.loads(line) for line in (HERE/"private/journal.jsonl").read_bytes().splitlines()]
    dev_keys = [f"{v}-dev-{i+1}" for v,count in reg["developmentPairs"].items() for i in range(count)]
    require(dispatches == [{"key": k, "event":"dispatch"} for k in dev_keys], "Development ledger mismatch")
    gain = dict.fromkeys(EDITIONS, 0)
    for key in dev_keys:
        v = key.split("-")[0]
        a = read(ROOT/"nav/mobile-finish-value/paired-private"/(key+"-parent.jsonl"))
        b = read(HERE/"private"/(key+".jsonl"))
        require(all(a[k] == b[k] for k in BIND) and a["seed"] not in flat, "Development pair mismatch")
        for row, role in ((a,"parent"),(b,"candidate")):
            check_row(row,v,a["seed"],reg[role+"Sha256"],game_sha[v])
        gain[v] += int(b["outcome"] == "win") - int(a["outcome"] == "win")
    if max(gain.values()) <= 0:
        print("Development trigger not met", gain)
        return
    journal = PRIVATE/"dispatch.jsonl"
    started = [json.loads(line)["key"] for line in journal.read_bytes().splitlines()] if journal.exists() else []
    planned = [f"{v}-{i+1}-{role}" for v in EDITIONS for i in range(6) for role in files]
    require(started == planned[:len(started)], "Unexpected holdout dispatches")
    pairs = []
    for v in EDITIONS:
        for i, seed in enumerate(ctx[v], 1):
            rows = {}
            for role,path in files.items():
                key = f"{v}-{i}-{role}"
                result = PRIVATE/(key+".jsonl")
                if key not in started:
                    require(not result.exists(), "Result without dispatch")
                    with journal.open("a") as f:
                        f.write(json.dumps({"key":key})+"\n")
                        f.flush()
                        os.fsync(f.fileno())
                    with (PRIVATE/"runner.log").open("ab") as log:
                        subprocess.run([sys.executable,str(ROOT/"sim/run.py"),"--controller",str(path),
                            "--edition",v,"--seeds",str(seed),"--draw-every","6","--jobs","1",
                            "--games",str(games),"--out",str(result)],stdout=log,stderr=log,check=True)
                require(result.is_file(), "Dispatched holdout without result: "+key)
                row = read(result)
                check_row(row,v,seed,reg[role+"Sha256"],game_sha[v])
                rows[role] = row
            require(all(rows["parent"][k] == rows["candidate"][k] for k in BIND), "Held-out pair mismatch")
            pairs.append({"edition":v,"context":i,**{role:summarize(r) for role,r in rows.items()}})
            tmp = HERE/"holdout-results.tmp"
            tmp.write_text(json.dumps({"contextFileSha256":reg["contextFileSha256"],"developmentNetWins":gain,
                "naturalStarts":0,"pairs":pairs},indent=2)+"\n")
            tmp.replace(HERE/"holdout-results.json")


if __name__ == "__main__":
    with (ROOT/"upstream/desktop78/coordinator.lock").open("a") as desktop, (Path(tempfile.gettempdir())/f"grow-mobile-browser-{os.getuid()}.lock").open("a") as browser:
        for lock in (desktop,browser):
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        run()
