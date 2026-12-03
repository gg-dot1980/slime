"""Run one predeclared desktop acceptance batch with an isolated local score sink."""
import argparse
import contextlib
import math
import secrets
import tempfile
import datetime
import fcntl
import hashlib
import http.server
import json
import os
import platform
import importlib.metadata
import pathlib
import sys
import threading
import time
import urllib.parse
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
SOURCE = pathlib.Path("docs/ocr/repro/grow-mobile-research/grow79/ocr-grow79.html")
VERSIONS = ("v2.13","v2.22")
ORIGINAL = {"v2.13": pathlib.Path("src/game-v2.13.html"), "v2.22": pathlib.Path("src/game.html")}
WRAPPER = b'<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0}header{height:88px}iframe{display:block;border:0;width:100%;height:calc(100vh - 88px)}</style><header>Grow79 QHD acceptance</header><iframe id=candidate src="/candidate"></iframe>'

def utc():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *unused):
        pass
    def answer(self, status, data, mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        self.end_headers()
        try:
            self.wfile.write(data)
        except BrokenPipeError:
            pass
    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/trial":
            self.answer(200, WRAPPER, "text/html; charset=utf-8")
        elif path == "/candidate":
            self.answer(200, (self.server.root/SOURCE).read_bytes(), "text/html; charset=utf-8")
        elif path in ("/v2.13","/v2.22"):
            self.answer(200, (self.server.root/ORIGINAL[path[1:]]).read_bytes(),"text/html; charset=utf-8")
        elif path == "/api/versions":
            self.answer(200,json.dumps({"versions":[{"path":"/"+v,"version":v} for v in VERSIONS],"currentPath":"/v2.22","currentVersion":"v2.22"}).encode())
        else:
            self.answer(404,b'{}')
    def do_POST(self):
        self.answer(405, b'{}')


class NativeReceipt:
    """Accept one native start from the bound original frame in this context."""

    def __init__(self, origin, edition):
        self.origin = origin
        self.edition = edition
        self.frame = None
        self.token = None
        self.score = None
        self.score_count = 0
        self.on_start = None
        self.conflict = False

    def route(self, route):
        req = route.request
        path = urllib.parse.urlsplit(req.url).path
        if req.method != "POST":
            return route.continue_()
        if (req.frame != self.frame or self.frame is None or
                req.url != self.origin + path or self.frame.url != self.origin + "/" + self.edition):
            return route.fulfill(status=403, json={})
        try:
            body = json.loads(req.post_data or "")
            if not isinstance(body, dict):
                raise ValueError()
        except ValueError:
            return route.fulfill(status=400, json={})
        if path == "/api/profile":
            return route.fulfill(json={})
        if path == "/api/runs" and self.token is None and body.get("version") == self.edition:
            self.token = secrets.token_hex(24)
            if self.on_start: self.on_start()
            return route.fulfill(json={"run": self.token})
        if path == "/api/scores" and self.token and body.get("run") == self.token:
            size, seconds = body.get("size"), body.get("seconds")
            if (all(type(v) in (float, int) and math.isfinite(v) for v in (size, seconds)) and
                    size > 0 and 0 < seconds <= 301):
                if self.score is not None:
                    if size == self.score["size"] and seconds == self.score["seconds"]:
                        return route.fulfill(json={})  # Idempotent delivery of the same original score.
                    self.conflict = True
                    return route.fulfill(status=409, json={})
                self.score = {"edition": self.edition, "runIdSha256": self.fingerprint(),
                              "seconds": seconds, "size": size, "scoreCount": 1}
                self.score_count += 1
                return route.fulfill(json={})
        self.conflict = True
        return route.fulfill(status=409, json={})

    def fingerprint(self):
        return hashlib.sha256(self.token.encode()).hexdigest()

STATUS="""() => {
 const c=document.querySelector('#candidate').contentWindow, f=c.document.querySelector('#game').contentWindow;
 const d=f.document, el=(id)=>d.getElementById(id), cv=el('world'), clock=el('time').textContent;
 const visible=n=>n.getClientRects().length>0 && f.getComputedStyle(n).visibility!=='hidden';
 const end=el('gameEnding').classList.contains('visible')&&visible(el('gameEnding'));
 const final=!el('overlay').classList.contains('hidden')&&visible(el('overlay'))&&/再玩一次|play again/i.test(el('start').textContent);
 return {canvas:[cv.width,cv.height], css:[cv.clientWidth,cv.clientHeight], dpr:f.devicePixelRatio,
  game: d.querySelector('.eyebrow').textContent, clock, size:Number(el('size').textContent),
  label:end?el('endingTitle').textContent:final?el('title').textContent:null,
  visible:!document.hidden&&!c.document.hidden&&!d.hidden, controller:c.ocrLabStatus(),
  action:c.document.querySelector('#action').textContent, detail:c.document.querySelector('#detail').textContent,
  status:c.document.querySelector('#status').textContent, keyboard:f.__keyAudit,
  remaining:clock.split(':').reduce((n,v)=>n*60+Number(v),0)};
}"""

def append(log, event):
    with log.open("a") as out:
        print(json.dumps(event,ensure_ascii=False),file=out,flush=True)
        os.fsync(out.fileno())

def run_one(browser, srv, log, slot, version, smoke, preflight=False):
    ctx=browser.new_context(viewport={"width":2560,"height":1440},device_scale_factor=1,locale="zh-TW")
    page=ctx.new_page()
    closed=[]
    page.on("pageerror",lambda e:closed.append(str(e)))
    origin = f"http://127.0.0.1:{srv.server_port}"
    receipt = NativeReceipt(origin, version)
    ctx.route("**/api/*", receipt.route)
    navigation = {}
    def capture(response):
        if response.request.is_navigation_request():
            navigation[(response.request.frame, response.url)] = response
    page.on("response", capture)
    t0=time.monotonic()
    row={"slot":slot,"version":version,"ts":utc(),"smoke":smoke}
    # Record reservations *before* any possible start. Crashed unfinished reservations are invalid.
    if not preflight:
        append(log,{**row,"event":"reserve"})
    try:
        page.goto(f"http://127.0.0.1:{srv.server_port}/trial")
        page.wait_for_function("() => document.querySelector('#candidate')?.contentDocument?.querySelector('#go')?.disabled===false")
        con=page.frame_locator("#candidate")
        con.locator("#exitFocus38").click()
        con.locator("#gameChoice").select_option("/"+version)
        con.locator("#enterFocus38").click()
        page.wait_for_function("v=>{const d=document.querySelector('#candidate').contentDocument; return !d.querySelector('#go').disabled && d.querySelector('#gameVersion').textContent.includes(v)}",arg=version)
        page.wait_for_function("() => document.querySelector('#candidate').contentDocument.querySelector('#game').contentDocument?.querySelector('canvas')?.width===2250")
        s=page.evaluate(STATUS)
        assert s["canvas"]==[2250,1308] and s["css"]==[2250,1308] and s["dpr"]==1 and version in s["game"]
        assert s["visible"] and s["size"]==25 and s["remaining"]==300
        assert con.locator("#strategy").input_value()=="grow-23"
        parent = page.locator("#candidate").element_handle().content_frame()
        game = parent.locator("#game").element_handle().content_frame()
        nav_hashes = {}
        for frame, path, local in [(parent, "/candidate", SOURCE), (game, "/" + version, ORIGINAL[version])]:
            response = navigation[(frame, origin + path)]
            assert response.status == 200 and response.frame == frame and frame.url == origin + path
            actual = hashlib.sha256(response.body()).hexdigest()
            assert actual == srv.hashes[str(local)], "navigation contents differ from freeze"
            nav_hashes[path] = actual
        if preflight:
            assert receipt.token is None and not s["controller"]["active"] and not s["controller"]["held"]
            return {"edition": version, "starts": 0, "canvas": s["canvas"], "hashes": nav_hashes}
        def record_start():
            row["nativeStart"] = {"edition": version, "framePath": "/" + version,
                                  "runIdSha256": receipt.fingerprint(), "candidateSha256": nav_hashes["/candidate"],
                                  "gameSha256": nav_hashes["/" + version]}
            append(log, {"slot":slot, "version":version, "smoke":smoke, "ts":utc(),
                         "event":"native-start", "nativeStart":row["nativeStart"]})
        receipt.on_start = record_start
        receipt.frame = game
        game.evaluate("""() => {
         const audit=window.__keyAudit={down:0,up:0,held:[],direction:false,boost:false};
         const held=new Set();
         for (const type of ['keydown','keyup']) window.addEventListener(type,e=>{
          if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))return;
          if(type==='keydown'){held.add(e.key); audit.down++; if(e.key===' ')audit.boost=true;else audit.direction=true;}
          else{held.delete(e.key);audit.up++;} audit.held=[...held];
         },true);
        }""")
        con.locator("#focusGo38").click()
        begin=time.monotonic()
        last_clock=300
        last_progress=begin
        phase_sizes={}
        late_samples=[]
        row["lateSamples"] = late_samples
        while True:
            page.wait_for_timeout(240)
            s=page.evaluate(STATUS)
            assert s["visible"] and not closed,(s["visible"],closed)
            assert not receipt.conflict, "conflicting native per-game score"
            elapsed = 300 - s["remaining"]
            if 120 <= elapsed <= 150 and (not late_samples or elapsed >= late_samples[-1]["hudElapsed"] + 5):
                late_samples.append({"hudElapsed": elapsed, "hudSize": s["size"],
                                     "action": s["action"][:100], "detail": s["detail"][:200]})
            if s["remaining"]!=last_clock:
                last_clock=s["remaining"]
                last_progress=time.monotonic()
            for t in (30,60,90,120):
                if 300-s["remaining"]>=t and t not in phase_sizes:
                    phase_sizes[t]=s["size"]
            if s["label"]:
                until=time.monotonic()+3
                while receipt.score is None and time.monotonic()<until:page.wait_for_timeout(30)
                score=receipt.score
                assert score is not None and not receipt.conflict,"no unique native game score"
                row["nativeScore"]=score
                won=s["label"] in ("成功過關！","You win!")
                dead=s["label"] in ("被大史萊姆吞掉了","You were eaten!")
                assert won or dead,"unknown visible ending "+s["label"]
                assert not won or score["size"]>=200,"visible settlement contradicts size"
                result=("win" if won else "death") if score["seconds"]<=150 else "timeout"
                row.update(outcome=result,gameSeconds=score["seconds"],terminalSize=score["size"],visibleResult=s["label"])
                break
            if s["remaining"]<150: # ceil(used) >150; native settlement above resolves borderline frames.
                row.update(outcome="timeout",gameSeconds=150,terminalSize=s["size"],remainingHud=s["clock"])
                break
            assert s["controller"]["active"] and s["controller"]["version"]==version,s["status"]
            assert time.monotonic()-last_progress<24 and time.monotonic()-begin<460,"game clock stalled"
            if smoke and 300-s["remaining"]>=4:
                row.update(outcome="smoke",remainingHud=s["clock"],terminalSize=s["size"])
                break
        assert "nativeStart" in row and not receipt.conflict, "native start identity missing"
        con.locator("#focusStop38").click()
        after=page.evaluate(STATUS)
        keys=after["keyboard"]
        assert keys["boost"] and keys["direction"] and not keys["held"] and not after["controller"]["held"] and not after["controller"]["active"],"key emission/release verification failed"
        row.update(released=True,phaseSizes=phase_sizes,keyboardDown=keys["down"],canvas=s["canvas"])
    except Exception as e:
        if preflight: raise
        row.update(outcome="invalid",error=f"{type(e).__name__}: {e}"[:600])
        with contextlib.suppress(Exception): page.frame_locator("#candidate").locator("#focusStop38").click(timeout=1600)
    finally:
        with contextlib.suppress(Exception): ctx.close()
    row.update(event="result",wallSeconds=round(time.monotonic()-t0,2))
    append(log,row)
    print(json.dumps(row,ensure_ascii=False),flush=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--repo",type=pathlib.Path,required=True)
    parser.add_argument("--out",type=pathlib.Path,required=True)
    parser.add_argument("--preflight",action="store_true",help="Check the two frozen game views without starting either one")
    parser.add_argument("--fresh",action="store_true",help="Register an empty formal ledger; default resumes an existing ledger")
    parser.add_argument("--max-new-slots",type=int,help="Optional reservation count per process, for durable per-slot synchronization")
    parser.add_argument("--chrome",required=True)
    parser.add_argument("--smoke",action="store_true")
    args=parser.parse_args()
    protocol=json.loads((HERE/"protocol.json").read_text())
    root=args.repo.resolve()
    if args.max_new_slots is not None and args.max_new_slots < 1: parser.error("positive slot count required")
    if sum([args.smoke, args.preflight, args.fresh]) > 1: parser.error("choose a single batch mode")
    # The trusted mobile runner takes the same host lock before using a browser.
    host_lock = open(pathlib.Path(tempfile.gettempdir()) / f"grow-mobile-browser-{os.getuid()}.lock", "a+")
    try:
        fcntl.flock(host_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("Another mobile or desktop browser holds the host lock; no slot reserved.",file=sys.stderr)
        sys.exit(75)
    assert digest(pathlib.Path(args.chrome)) == protocol["environment"]["chromiumSha256"]
    for path,sha in protocol["sourceHashes"].items():
        assert digest(root/path)==sha,path
    if not args.smoke:
        assert digest(pathlib.Path(__file__))==protocol["runnerSha256"]
    args.out.parent.mkdir(exist_ok=True,parents=True)
    lock=args.out.with_suffix(".lock").open("a+")
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    if args.smoke and args.out.exists():sys.exit("smoke output exists")
    srv=http.server.ThreadingHTTPServer(("127.0.0.1",0),Handler)
    srv.root=root
    srv.hashes=protocol["sourceHashes"]
    t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
    def ledger():
        return [json.loads(line) for line in args.out.read_text().splitlines()] if args.out.exists() else []
    def check_budget(rows):
        for version in VERSIONS:
            reserve={r["slot"] for r in rows if r["event"]=="reserve" and r["version"]==version}
            valid={r["slot"] for r in rows if r["event"]=="result" and r["version"]==version and r["outcome"] in ("win","death","timeout")}
            if len(reserve-valid)>3:
                sys.exit(f"Batch void, {version} exceeded three invalid or incomplete reservations")
    if not args.smoke and not args.preflight:
        if args.out.exists() == args.fresh:
            sys.exit("Fresh registration requires an absent ledger; resume requires the original local ledger")
        environment=protocol["environment"]
        assert platform.platform()==environment["platform"] and platform.python_version()==environment["python"]
        assert importlib.metadata.version("playwright")==environment["playwright"]
        identity={"event":"protocol","fingerprint":digest(HERE/"protocol.json")}
        if ledger():
            assert ledger()[0]==identity,"run identity mismatch"
        else:
            append(args.out,identity)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chrome,headless=True)
        if not args.smoke: assert browser.version==protocol["environment"]["chromium"],browser.version
        if args.preflight:
            for edition in VERSIONS:
                print(json.dumps(run_one(browser,srv,args.out,0,edition,False,True),ensure_ascii=False))
            return
        added=0
        for slot in range(2 if args.smoke else 60):
            rows=ledger()
            if not args.smoke:check_budget(rows)
            if any(r["event"]=="reserve" and r["slot"]==slot+1 for r in rows):continue
            run_one(browser,srv,args.out,slot+1,VERSIONS[slot%2],args.smoke)
            added+=1
            if not args.smoke: check_budget(ledger())
            if added==args.max_new_slots:return
        if not args.smoke:
            for i,v in enumerate(VERSIONS):
                for retry in range(3):
                    rows=ledger()
                    check_budget(rows)
                    valid=[r for r in rows if r["event"]=="result" and r["version"]==v and r["outcome"] in ("win","death","timeout")]
                    if len(valid)>=30:break
                    slot=61+i*3+retry
                    if any(r["event"]=="reserve" and r["slot"]==slot for r in rows):continue
                    run_one(browser,srv,args.out,slot,v,False)
                    added+=1
                    check_budget(ledger())
                    if added==args.max_new_slots:return
        if not args.smoke:check_budget(ledger())
        browser.close()
    srv.shutdown()

if __name__=="__main__":main()
