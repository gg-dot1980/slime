"""Verify the standalone controller and recover its two measured source modules."""
import argparse
import hashlib
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent
EXPECTED = {
    "controller.js": "8ca3bd343030f4369fb59787936d450adeeb5020f262438df25404e3990a809c",
    "v2.13.js": "1fbd1d19f9eaf587aacf2260e6fc4fc2a8608243179640f89e742cf90d5a00ed",
    "v2.22.js": "6b9089e055dbf4c9496a4532fea3f9f6bb8dfbe66586210983447aafdea2f23a",
}
PARTS = ("MATURE-SIZE HISTORY", "SHARED PLANNER", "V213 DECISION", "V222 DECISION", "EDITION SELECTOR")

def section(text, name, after):
    start = f"// BEGIN {name}\n"
    end = f"// BEGIN {after}\n"
    assert text.count(start) == text.count(end) == 1
    return text.split(start, 1)[1].split(end, 1)[0]

def verify(output):
    source = (ROOT / "planner.js").read_bytes()
    code = source.decode("utf-8")
    history, shared, older, newer = [section(code, a, b) for a, b in zip(PARTS, PARTS[1:])]
    older = older.replace("function createOlderEditionController(", "function createOpticalRoute(", 1)
    newer = newer.replace("function createCurrentEditionController(", "function createOpticalRoute(", 1)
    items = {"controller.js": source, "v2.13.js": (history + shared + older).encode(),
             "v2.22.js": (shared + newer).encode()}
    for name, payload in items.items():
        digest = hashlib.sha256(payload).hexdigest()
        if digest != EXPECTED[name]:
            raise ValueError(f"{name}: unexpected SHA-256 {digest}")
        print(digest, name)
    subprocess.run(["node", "--check", str(ROOT / "planner.js")], check=True)
    test = """
const guard = createUncertainPursuit();
const old = {observationKey:'map-4',unresolved:true,x:145,y:20,vx:3,vy:0,r:45};
const local = {...old,observationKey:'body-8',x:148};
function check(value, label) { if(!value) throw Error(label); }
check(guard.selected([old],10,20,100)===1600,'first observation deadline');
check(guard.filter([local],10,20,71,1599)[0].r===45,'local identity before deadline');
check(guard.filter([local],10,20,71,1600)[0].excludedFromPursuit,'1.5-second cutoff');
check(guard.filter([{...local,unresolved:false}],10,20,71,1700)[0].r===45,'new confirmed size');
console.log('OK: standalone syntax, selected-target deadline, identity handover, positive reclassification');
"""
    subprocess.run(["node", "-"], input=code + "\n" + test, text=True, check=True)
    if output is not None:
        output.mkdir(exist_ok=False, parents=True)
        for name, payload in items.items():
            if name != "controller.js":
                (output / name).write_bytes(payload)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--extract", type=Path, help="Create a new directory with both reconstructed modules")
    verify(parser.parse_args().extract)
