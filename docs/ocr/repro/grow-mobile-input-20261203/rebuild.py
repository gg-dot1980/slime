"""Build the exact measured Grow72 input staging page and its two research planners."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
TOOLS = HERE / "runner"
EXPERIMENTS = HERE / "experiments"
SOURCE = "docs/ocr/repro/grow-mobile-research/grow72/ocr-grow72.html"
PINS = {
    "baseline.js": "214bb965835d874e752c6340d6bff0f1fe59cae8d7ef816917be44122f62cb8f",
    "staging.html": "555b67dc29bc227f6921cf1b532503fdc7d5781754b48949c7b7cf3a1c5514f3",
    "fixed-step-baseline.js": "fd306f46233436ed3a2a694ea6510956b5c1b3d716e3ebe37205b61f47f5badd",
    "food-chain-planner.js": "5c1dba875aa557d608d73a7bf86083ed87ff2ebd4ca1619c54d7a9e2a8f66ef4",
    "hybrid-planner.js": "ab005679d16e69f8e1c01d2c147aef70b72cc0a24a9b363220279dcc7ac98be0",
}


def check(data, expected, description):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"SHA-256 mismatch: {description}")
    return data


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"Missing or repeated source anchor: {old}")
    return text.replace(old, new)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--original", required=True, type=Path, help="HTML from the pinned Grow72 commit")
    parser.add_argument("--output", required=True, type=Path, help="New or empty build directory")
    args = parser.parse_args()
    if args.output.exists() and any(args.output.iterdir()):
        parser.error("The build directory must be empty")
    receipt = json.loads((HERE / "input-receipt.json").read_text())
    # Only these three files build the measured staging HTML. The historical
    # receipt pins its original runner at commit 5acd458. The current scorer
    # is versioned independently so a bug fix cannot invalidate the old page.
    for name in ("build.py", "mobile-page.html", "mobile-client.js"):
        check((TOOLS / name).read_bytes(), receipt["toolsSha256"][name], name)
    current = json.loads((HERE / "precision-verification.json").read_text())
    for name, pin in current["runnerSha256"].items():
        check((TOOLS / name).read_bytes(), pin, name)
    html = check(args.original.read_bytes(), receipt["upstreamSha256"], SOURCE).decode()
    scripts = re.findall(r"<script>(.*?)</script>", html, re.DOTALL)
    originals = [s for s in scripts if "function createGrow72Controller() {" in s]
    if len(originals) != 1:
        raise ValueError("Expected one frozen Grow72 controller factory")
    original = originals[0]
    factory = replace_once(original, "function createGrow72Controller() {", "function createController(runGameVersion) {")
    factory = replace_once(factory, " runGameVersion='v2.22',", "")
    diagnostic = replace_once(original, "createGrow72Controller() {", "createGrow72Controller(edition) {")
    diagnostic = replace_once(diagnostic, "runGameVersion='v2.22',", "runGameVersion=edition,")
    entry = "function planGrow47(...args){return laneChoice(pacePlan(...args),...args);}"
    food = replace_once(diagnostic, entry, (EXPERIMENTS / "food-chain.js").read_text() +
                        "\nfunction planGrow47(...args){return earlyFoodChain(laneChoice(pacePlan(...args),...args),...args);}")
    hybrid = replace_once(diagnostic, "let heading={x:1,y:0},velocity=", (EXPERIMENTS / "hybrid.js").read_text() +
                          "\nconst getGlobal=createGlobalController(edition);\nlet heading={x:1,y:0},velocity=")
    hybrid = replace_once(hybrid, "const plan=planGrow47", "let plan=planGrow47")
    marker = "  moving=plan.mapStatus!=='lost';"
    hybrid = replace_once(hybrid, marker, """  const global=getGlobal(source,size,mixText,bite,newBite,now);
  if(!preferLocalEscape(plan,global,size,speed,velocity,analysis.map,runGameVersion)){
    plan={...plan,x:global.x,y:global.y,joystickAim60:{kind:'global-'+global.action}};
  }
""" + marker)
    hybrid += "\n" + replace_once((EXPERIMENTS / "global-route.js").read_text(), "function createController(edition)",
                                   "function createGlobalController(edition)")
    generated = {"baseline.js":factory, "fixed-step-baseline.js":diagnostic, "food-chain-planner.js":food, "hybrid-planner.js":hybrid}
    args.output.mkdir(parents=True, exist_ok=True)
    for name, text in generated.items():
        (args.output / name).write_bytes(check(text.encode(), PINS[name], name))
    output = args.output / "staging.html"
    subprocess.run([sys.executable, str(TOOLS / "build.py"), str(args.output / "baseline.js"), "grow-74", str(output)], check=True)
    check(output.read_bytes(), PINS[output.name], output.name)
    contract = receipt["contract"]
    games = {}
    for edition, filename in [("v2.13", "game-v2.13.html"), ("v2.22", "game.html")]:
        games[edition] = {"path":"src/"+filename, "gitBlob":contract["sourceBlobs"][edition], "sha256":contract["sourceSha256"][edition]}
    freeze = {"candidate": "grow74", "strategyOption":"grow-74", "candidatePath":"staging.html",
              "candidateSha256":PINS["staging.html"], "status":"input-diagnostic-only",
              "deploymentEligible":False, "originalGames":games}
    (args.output / "freeze.json").write_text(json.dumps(freeze, indent=2)+"\n")
    print(json.dumps({"sourceCommit":receipt["sourceCommit"], "sha256":PINS}, indent=2))


if __name__ == "__main__":
    main()
