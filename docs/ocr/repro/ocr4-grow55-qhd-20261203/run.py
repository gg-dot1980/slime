"""Run one predeclared desktop acceptance batch with an isolated local score sink."""
import argparse
import contextlib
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
SOURCE = pathlib.Path("docs/ocr/repro/grow-55-public/ocr-grow55.html")
VERSIONS = ("v2.13","v2.22")
ORIGINAL = {"v2.13": pathlib.Path("src/game-v2.13.html"), "v2.22": pathlib.Path("src/game.html")}
WRAPPER = b'<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0}header{height:88px}iframe{display:block;border:0;width:100%;height:calc(100vh - 88px)}</style><header>Grow55 QHD acceptance</header><iframe id=candidate src="/candidate"></iframe>'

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
        data=json.loads(self.rfile.read(int(self.headers.get("Content-Length","0"))) or b'{}')
        if self.path == "/api/runs":
            self.answer(200,b'{"run":"offline-test"}')
        elif self.path == "/api/scores":
            self.server.score={k:data[k] for k in ("size","eaten","seconds")}
            self.answer(200,b'{}')
        elif self.path == "/api/profile":
            self.answer(200,b'{}')
        else:
            self.answer(404,b'{}')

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
  status:c.document.querySelector('#status').textContent, keyboard:f.__keyAudit,
  remaining:clock.split(':').reduce((n,v)=>n*60+Number(v),0)};
}"""

def append(log, event):
    with log.open("a") as out:
        print(json.dumps(event,ensure_ascii=False),file=out,flush=True)
        os.fsync(out.fileno())

def run_one(browser, srv, log, slot, version, smoke):
    ctx=browser.new_context(viewport={"width":2560,"height":1440},device_scale_factor=1,locale="zh-TW")
    page=ctx.new_page()
    closed=[]
    page.on("pageerror",lambda e:closed.append(str(e)))
    srv.score=None
    t0=time.monotonic()
    row={"slot":slot,"version":version,"ts":utc(),"smoke":smoke}
    # Record reservations *before* any possible start. Crashed unfinished reservations are invalid.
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
        game=next(f for f in page.frames if f.url.endswith("/"+version))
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
        while True:
            page.wait_for_timeout(240)
            s=page.evaluate(STATUS)
            assert s["visible"] and not closed,(s["visible"],closed)
            if s["remaining"]!=last_clock:
                last_clock=s["remaining"]
                last_progress=time.monotonic()
            for t in (30,60,90,120):
                if 300-s["remaining"]>=t and t not in phase_sizes:
                    phase_sizes[t]=s["size"]
            if s["label"]:
                until=time.monotonic()+3
                while srv.score is None and time.monotonic()<until:time.sleep(.03)
                score=srv.score
                assert score is not None,"no native game score"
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
        con.locator("#focusStop38").click()
        after=page.evaluate(STATUS)
        keys=after["keyboard"]
        assert keys["boost"] and keys["direction"] and not keys["held"] and not after["controller"]["held"] and not after["controller"]["active"],"key emission/release verification failed"
        row.update(released=True,phaseSizes=phase_sizes,keyboardDown=keys["down"],canvas=s["canvas"])
    except Exception as e:
        row.update(outcome="invalid",error=f"{type(e).__name__}: {e}"[:600])
        with contextlib.suppress(Exception): page.frame_locator("#candidate").locator("#focusStop38").click(timeout=1600)
    finally:
        ctx.close()
    row.update(event="result",wallSeconds=round(time.monotonic()-t0,2))
    append(log,row)
    print(json.dumps(row,ensure_ascii=False),flush=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--repo",type=pathlib.Path,required=True)
    parser.add_argument("--out",type=pathlib.Path,required=True)
    parser.add_argument("--chrome",required=True)
    parser.add_argument("--smoke",action="store_true")
    args=parser.parse_args()
    protocol=json.loads((HERE/"protocol.json").read_text())
    root=args.repo.resolve()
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
    t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
    def ledger():
        return [json.loads(line) for line in args.out.read_text().splitlines()] if args.out.exists() else []
    def check_budget(rows):
        for version in VERSIONS:
            reserve={r["slot"] for r in rows if r["event"]=="reserve" and r["version"]==version}
            valid={r["slot"] for r in rows if r["event"]=="result" and r["version"]==version and r["outcome"] in ("win","death","timeout")}
            if len(reserve-valid)>3:
                sys.exit(f"Batch void, {version} exceeded three invalid or incomplete reservations")
    if not args.smoke:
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
        for slot in range(2 if args.smoke else 60):
            rows=ledger()
            if not args.smoke:check_budget(rows)
            if any(r["event"]=="reserve" and r["slot"]==slot+1 for r in rows):continue
            run_one(browser,srv,args.out,slot+1,VERSIONS[slot%2],args.smoke)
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
        if not args.smoke:check_budget(ledger())
        browser.close()
    srv.shutdown()

if __name__=="__main__":main()
