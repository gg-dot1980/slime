"""Rebuild Grow75 from the published Grow55 HTML and Grow43 food-route module."""
import argparse
import hashlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPRO = HERE.parent.parent
BASE = "089f8b8e1dad3b1a7696c5b941d3783154c1b680c2f53eeaf3c114024b4327a4"
FORAGE = "2a21f28d3834662cf407c85c8c51984b80ad29d481c6625fd626b237f098890b"


def source(path, expected):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f"Unexpected source digest: {path}")
    return raw.decode("utf-8")


def once(text, old, new):
    if text.count(old) != 1:
        raise ValueError("Unexpected anchor: " + old[:65])
    return text.replace(old, new)


def build(parent, original_forage):
    html = source(parent, BASE)
    forage = source(original_forage, FORAGE)
    # Port Grow43's food-route and abandoned-target memory, excluding its
    # separate white-dot group search. A QHD lookahead must exceed Grow55's
    # existing projection and include multiple still-visible food contacts.
    start = forage.index("  // White markers are conservative")
    end = forage.index("  const valid=choices.filter", start)
    forage = forage[:start] + forage[end:]
    forage = once(forage, "if(!length||distance(u-f.x,v-f.y)>r+.45*f.r)continue;",
                  "if(length<=speed*2.2+r || distance(u-f.x,v-f.y)>r+.45*f.r)continue;")
    forage = once(forage, "    const eta=Math.max", "    if(count<2)continue;\n    const eta=Math.max")
    html = once(html, "function planHunt47(", forage + "\nfunction planHunt47(")
    prefix, hunt = html.split("function planHunt47(", 1)
    html = prefix + "function planHunt47(" + once(hunt, "  const targets = goals.slice(0, 7);\n  const reachableMeals = meals.filter(o => hypot(o.x, o.y) < speed * 2.5 + r + o.r).slice(0, 100);", """  // With a visible interceptable NPC, keep Grow55's complete choice.
  // Otherwise use the longer food route as the approach target; food
  // pickups still earn short-horizon gain only once in the parent simulator.
  const canForage75 = immune && r < 200 && !goals.some(o => o.npc && !o.mapOnly);
  // Let the parent collect nearby food when those visible pickups could
  // already finish from the conservative lower edge of the rounded HUD.
  const enoughNearby75 = canForage75 && foods.filter(o =>
    hypot(o.x, o.y) <= speed * 2.2 + r + .45 * o.r).length * .38 >= 200 - playerLow;
  const forage75 = canForage75 && !enoughNearby75
    ? forageFinish43(foods, map, r, speed, old.forage75) : null;
  const targets = forage75?.target ? [forage75.target] : goals.slice(0, 7);
  const reachableMeals = meals.filter(o => hypot(o.x, o.y) < speed * 2.5 + r + o.r).slice(0, 100);""")
    html = once(html, "  return {...chosen, target, escapeHold54,",
                "  return {...chosen, target, escapeHold54, ...(forage75 ? {forage75: forage75.memory} : {}),")
    html = html.replace("Grow55 · 立即間隙優先逃逸", "Grow75 · 桌機尾程補食")
    html = once(html, ">OCR Grow 55<", ">OCR Grow 75<")
    html = once(html, "Grow55 · v2.22 立即間隙優先逃逸", "Grow75 · v2.22 桌機尾程補食")
    html = once(html, "Grow55 候選／Grow-12 舊基線", "Grow75 候選／Grow-12 舊基線")
    description = "v2.13 沿用 Grow38。v2.22 沿用 Grow54；僅在逃逸保持中且所有可行路徑的 0.6 秒立即間隙都為負時，先最大化立即間隙，再比較 2.2 秒終點間隙；其餘選路不變。"
    html = once(html, description, "桌機 v2.22 體型達 186 且沒有可攔截 NPC 時，瞄準同屏、可達且超出短程規劃範圍的多粒食物路線。v2.13 使用 Grow55 的原規劃器。")
    html = once(html, "routeChanged:!!baseline46&&(baseline46.first!==(beforeWall47||chosen).first||baseline46.second!==(beforeWall47||chosen).second)}, strategy: 'grow-55', mapStatus: mapOK ? 'visible' : 'main-view',\n    reason: escaping ? 'escape' : immune ? 'cap200-finish'",
                "routeChanged:!!baseline46&&(baseline46.first!==(beforeWall47||chosen).first||baseline46.second!==(beforeWall47||chosen).second)}, strategy: 'grow-55', mapStatus: mapOK ? 'visible' : 'main-view',\n    reason: escaping ? 'escape' : target?.finish43Kind === 'food' ? 'forage75-food-route' : immune ? 'cap200-finish'")
    if html.count("strategy: 'grow-55'") != 2:
        raise ValueError("Unexpected active strategy tags")
    return html.replace("strategy: 'grow-55'", "strategy: 'grow-75'").encode("utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parent", type=Path, default=REPRO/"grow-55-public/ocr-grow55.html")
    parser.add_argument("--forage", type=Path, default=REPRO/"grow-43-public/endgame.js")
    parser.add_argument("--output", type=Path, default=HERE/"ocr-grow75.html")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    result = build(args.parent, args.forage)
    if args.check:
        if args.output.read_bytes() != result:
            raise SystemExit("Rebuild differs from frozen HTML")
    else:
        args.output.write_bytes(result)
    print(hashlib.sha256(result).hexdigest())
