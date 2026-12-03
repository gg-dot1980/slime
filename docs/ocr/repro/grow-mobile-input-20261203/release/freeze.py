"""Freeze a selected visible controller and all reproduction tools in a new Grow release directory."""
import argparse
import hashlib
from importlib.metadata import version
import json
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
TOOLS = HERE.parent / 'runner'
TEMPLATES = HERE / 'templates'
RUNTIME = ('run.py', 'touch.py', 'touch-bridge.js', 'mobile_ledger.py')
OTHER = ('check-freeze.py','check-hosted.py','check-page.py','smoke.py','test_batch.py','README.md','build.py','mobile-page.html','mobile-client.js','pursuit-expiry.js','test-expiry.cjs','test-expiry.py','test-receipts.py')
GAMES = {'v2.13':('game-v2.13.html','16d41cdf2997baf0b3af33567b201d2dfb835427'),
         'v2.22':('game.html','30af12f7608da91514711ecdbc01b57654ab2eab')}

def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()

def single(path):
    body = path.read_text()
    if (not re.search(r'function\s+createController\s*\(', body) or '</script' in body.lower()
        or re.search(r'\b(?:window\.diagnostic|referenceObservation\s*\(|seedReset\s*\(|joyVec\s*=|trueScene\.)',body)):
        raise ValueError('Factory must be standalone visible-only createController(edition): ' + path.name)
    return body

def blend(factories):
    chunks=[]
    for label,path in zip(('v213','v222'),factories):
        chunks.append(f'const {label}Factory = (() => {{\n  "use strict";\n' + single(path) + '\n  return createController;\n})();')
    chunks.append("""function createController(edition) {
  if (edition === 'v2.13') return v213Factory(edition);
  if (edition === 'v2.22') return v222Factory(edition);
  throw Error('Unsupported game edition: ' + edition);
}""")
    return '\n\n'.join(chunks)+'\n'

def markdown(info,number,release_pin,rel):
    return f"""# Grow{number} · {info['title']}

{info['hypothesis']}

| 研究記錄 | 本版選擇 |
|---|---|
| 來源及父版 | {info['parent']} |
| 玩家觀察與限制 | {info['playerObservation']} |
| 跨分支採用或排除 | {info['upstreamObservation']} |
| 事前指標及反例 | {info['criterion']} |

## 凍結與重製

獨立檔為 `{rel}/ocr-grow{number}.html`，SHA-256 為 `{release_pin}`。策略選項為 `grow-{number}`。每次建立 `createController(edition)`，所得函式接收可見畫布、HUD 體型／混色／吞食訊息及時間，輸出方向與加速。遊戲 v2.13 及 v2.22 由選單與原版畫面核對。各檔案及遊戲來源指紋列於 [freeze.json](freeze.json)。

{info['changes']}

固定開局／診斷證據：{info['localEvidence']}。正式自然成績：凍結時待測，後續引用同一候選 SHA-256 的獨立報告或帳本摘要。公開結果依兩版分列；每版探索 4 局至少 2 勝，雙版合格才啟動獨立確認各 12 局、各至少 6 勝。控制器只以遊戲內 150 秒內到達體型 200 且出現成功結算記勝。

從此提交乾淨 checkout 的根目錄執行。將 `CHROMIUM_BIN` 設到本機 Chromium 的實際執行檔，`PRIVATE_DIR` 設到用來儲存本次診斷及批次的目錄。Python、Playwright、瀏覽器及觸控條件參見下方重跑說明；使用不同瀏覽器的執行另記錄指紋。

```sh
export CANDIDATE_DIR="$PWD/{rel}"
export MOBILE_TOOLS="$CANDIDATE_DIR/verify"
python3 "$MOBILE_TOOLS/check-freeze.py" --game-src "$PWD/src"
python3 "$MOBILE_TOOLS/build.py" "$CANDIDATE_DIR/planner.js" grow-{number} /tmp/ocr-grow{number}-rebuilt.html
cmp "$CANDIDATE_DIR/ocr-grow{number}.html" /tmp/ocr-grow{number}-rebuilt.html
python3 -m http.server 8000 --bind 127.0.0.1
```

以 http://127.0.0.1:8000/{rel}/ocr-grow{number}.html 進入，在兩版分別選「開始」「停止」。Ctrl+C 結束靜態服務。正式 runner 使用外窗 402×753、畫布 384×467、DPR 1、每次一個自然瀏覽器、約 10 Hz 控制器；遊戲使用原生瀏覽器時鐘及雙觸點，每次量測接收的事件和搖桿回中。[雙版觸控、正式帳本及命令](verify/README.md)

追蹤未確認獵物的最長時限為 1.5 秒。頁面與可信輸入接收器提前 150 ms 開始放開搖桿與加速。瀏覽器與作業系統排程會影響實際送達時間，runner 遇到觀測到的逾時持續觸點會標記操作失敗。合成控制測試使用兩個實際瀏覽器觸點，但不啟動原版遊戲。可執行 `node "$MOBILE_TOOLS/test-expiry.cjs"` 及 `python3 "$MOBILE_TOOLS/test-expiry.py" --chromium "$CHROMIUM_BIN"`。另執行 `python3 "$MOBILE_TOOLS/test-receipts.py"` 覆核每個帳本實際導覽指紋、原生小數秒紀錄綁定及結束後的單次起跑閘。`runIdSha256` 為本地一次性隨機代碼的單向摘要。附加研究檔與研究摘要的指紋列於 freeze。

第一個不可變 Git 提交由外部索引補記。可在任何該分支 checkout 用 `git log --diff-filter=A --format=%H -- {rel}/ocr-grow{number}.html` 回讀實作提交。
"""

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--factory',type=Path)
    p.add_argument('--editions',nargs=2,metavar=('V213_JS','V222_JS'),type=Path)
    p.add_argument('--number',type=int,default=74)
    p.add_argument('--parent-dir',type=Path,required=True,help='Directory receiving new growN')
    p.add_argument('--game-src',type=Path,required=True)
    p.add_argument('--research',type=Path,required=True,help='Reviewed public research summary JSON')
    p.add_argument('--evidence',nargs='*',default=[],type=Path,help='Reviewed public research/verification files copied by their basename')
    p.add_argument('--chromium',type=Path,required=True)
    args=p.parse_args()
    if bool(args.factory)==bool(args.editions):p.error('Use --factory OR --editions')
    if args.number<=50:p.error('Expected post-Grow50 release number')
    root=args.parent_dir.resolve();root.mkdir(parents=True,exist_ok=True)
    number=args.number;name=f'grow{number}';target=root/name
    if target.exists():p.error('Refusing to overwrite a frozen directory')
    info=json.loads(args.research.read_text())
    for k in ('title','parent','hypothesis','playerObservation','upstreamObservation','criterion','changes','localEvidence'):
        if not isinstance(info.get(k),str) or not info[k].strip():p.error('Missing public research summary: '+k)
    browser_hash=sha(args.chromium)
    browser_version=subprocess.check_output([str(args.chromium.resolve()),'--version'],text=True).strip()
    sources={}
    for edition,(filename,blob) in GAMES.items():
        path=args.game_src/filename;b=path.read_bytes()
        if hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()!=blob:raise ValueError(f'Original game mismatch: {edition}')
        sources[edition]={'path':'src/'+filename,'gitBlob':blob,'sha256':sha(path)}
    with TemporaryDirectory(dir=root) as tmp:
        tree=Path(tmp)/name;tree.mkdir();verify=tree/'verify';verify.mkdir()
        factory=tree/'planner.js';factory.write_text(single(args.factory) if args.factory else blend(args.editions))
        if args.editions:
            for e,f in zip(('v213','v222'),args.editions):shutil.copyfile(f,tree/(e+'-source.js'))
        for f in RUNTIME+OTHER:
            source=TEMPLATES/f if (TEMPLATES/f).exists() else TOOLS/f
            shutil.copyfile(source,verify/f)
        for original in [args.research, *args.evidence]:
            evidence_name = 'research-summary.json' if original == args.research else original.name
            if (tree/evidence_name).exists() or evidence_name in {'README.md','CHECKPOINT.md','freeze.json',f'ocr-{name}.html'}:
                raise ValueError('Duplicate or reserved evidence name: '+evidence_name)
            shutil.copyfile(original,tree/evidence_name)
        pins={k:version(k) for k in ('playwright','pyee','greenlet','typing_extensions')}
        (verify/'requirements.txt').write_text(''.join(k+'=='+v+'\n' for k,v in pins.items()))
        standalone=tree/f'ocr-{name}.html'
        subprocess.run([sys.executable,str(verify/'build.py'),str(factory),f'grow-{number}',str(standalone)],check=True)
        subprocess.run(['node','--check',str(factory)],check=True)
        pin=sha(standalone);rel='docs/ocr/repro/grow-mobile-research/'+name
        public_files={str(f.relative_to(tree)):sha(f) for f in sorted(tree.rglob('*')) if f.is_file()}
        freeze={'candidate':name,'parent':info['parent'],'strategy':info['title'],'strategyOption':f'grow-{number}',
                'candidatePath':rel+'/'+standalone.name,'candidateSha256':pin,'supportedGameVersions':list(GAMES),
                'originalGames':sources,'publicDependenciesSha256':public_files,
                'factory':{'entry':'createController(edition)','input':'visible canvas, HUD size/mix/bite and monotonic clock','output':'normalized joystick x/y, active and boost','versionSelection':'visible game edition'},
                'geometry':{'outer':[402,753],'cssCanvas':[384,467],'backingCanvas':[384,467],'dpr':1,'zoom':1,'iframe':'same-origin'},
                'clock':{'game':'browser requestAnimationFrame, unmodified native game','decisionMs':100,'nativeSeconds':300,'deadlineGameSeconds':150,'goalSize':200,'initialSize':25},
                'input':{'formal':'trusted 2-contact Chromium touch: joystick and independent boost; release+cancel audited','web':'synthetic pointer events on the same two native controls','uncertainPursuit':{'observationDeadlineMs':1500,'releaseLeadMs':150,'clock':'performance.now() in parent, timeOrigin mapped into child; independent host monotonic deadline','overdue':'An observed physical hold past a deadline invalidates the attempt.'}},
                'runtime':{'os':platform.platform(),'architecture':platform.machine(),'python':platform.python_version(),'node':subprocess.check_output(['node','--version'],text=True).strip(),'playwright':version('playwright'),'pythonDependencies':pins,'chromium':browser_version,'chromiumSha256':browser_hash},
                'formalMobile':{'phase':'not-started-at-freeze','explorePerEdition':4,'exploreRequiredWins':2,'confirmPerEdition':12,'confirmRequiredWins':6},
                'researchMenuEligible':True,'deploymentEligible':False}
        (tree/'freeze.json').write_text(json.dumps(freeze,ensure_ascii=False,indent=2)+'\n')
        (tree/'README.md').write_text(markdown(info,number,pin,rel))
        (tree/'CHECKPOINT.md').write_text(
            f'# Grow{number} 凍結檢查點\n\n候選 `{rel}/{standalone.name}` · SHA-256 `{pin}`。'
            f'父版／研究來源：{info["parent"]}。凍結時雙遊戲原檔、規劃器、頁面、runner 和編譯環境的指紋見 [freeze.json](freeze.json)。\n\n'
            '| 目標 | 凍結時狀態 | 下一個可核對的產物 |\n|---|---|---|\n'
            '| 雙版自然探索 | 尚未開局，v2.13 0/4、v2.22 0/4 | 先核對是否有同雜湊帳本、兩版 preflight，再沿原批次執行 |\n'
            '| 雙版獨立確認 | 探索尚待執行 | 同一候選、同一 runner 的兩份分開帳本與逐版摘要 |\n'
            '| 研究選單與正式路由 | 此處只凍結來源 | 以不可變 Git 提交、Sites 版本、實際路由內容及逐版驗收報告補記 |\n\n'
            '後續結果用獨立提交追加。根部短檢查點應連回該版本、列出凍結提交與已占用的名額。'
            '在外部帳本沒有核對前，避免重開一批相同候選。\n'
        )
        # Same-filesystem atomic installation keeps a partially prepared release private.
        subprocess.run([sys.executable,str(verify/'check-freeze.py'),'--game-src',str(args.game_src)],check=True)
        tree.rename(target)
    print(json.dumps({'candidate':name,'directory':str(target),'sha256':pin,'sources':sources},ensure_ascii=False))

if __name__=='__main__':
    main()
