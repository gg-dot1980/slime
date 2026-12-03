# 手機搖桿雙版驗證

從該候選的凍結 Git 提交取得本目錄、候選目錄（獨立 HTML、同層 `freeze.json`）以及同一次 checkout 的 `src/game-v2.13.html`、`src/game.html`。下列命令由 Git 根目錄執行。把 `MOBILE_TOOLS` 與 `CANDIDATE_DIR` 指向該 release 說明所列的目錄。目標為原生成功結算、體型 200、150 遊戲秒以內。

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install playwright==1.62.0
python -m playwright install chromium
export GAME_SRC="$PWD/src"
export CANDIDATE_HTML="$(python -c 'import json,os,pathlib; p=pathlib.Path(os.environ["CANDIDATE_DIR"]); f=json.loads((p/"freeze.json").read_text()); print(p/pathlib.Path(f["candidatePath"]).name)')"
export FROZEN_SHA256="$(python -c 'import json,os,pathlib; print(json.loads((pathlib.Path(os.environ["CANDIDATE_DIR"])/"freeze.json").read_text())["candidateSha256"])')"
python "$MOBILE_TOOLS/test_batch.py"
python "$MOBILE_TOOLS/run.py" preflight --candidate "$CANDIDATE_HTML" --sha256 "$FROZEN_SHA256" --game-root "$GAME_SRC" --chromium "$CHROMIUM_BIN"
```

`CHROMIUM_BIN` 請設為 Chromium 可執行檔的絕對路徑。這次操作環境為 Linux x86_64、Python 3.12.16、Playwright 1.62.0、Chrome Headless Shell 158.0.8127.91，瀏覽器執行檔 SHA-256 為 `08d4d32ba8cadf24d815c13eabba519cfc8052df66b75836738e94d3f97e4ed7`。若改用其他 build，保留自己的 preflight 指紋。程式會比較執行檔、runner、遊戲與候選的雜湊，禁止將不同執行條件的資料接入同一批次。Node 只在候選來源另有建置需求時使用。

Preflight 的兩版 `ready` 各應顯示 402×753 外窗、384×467 CSS／實際畫布、DPR 1、兩個觸點、正確版號、可見的 05:00 與尚未開始的遊戲。它核對實際瀏覽器載入的原檔和凍結 HTML。下列兩組為另計的操作診斷，會在原版自然生成的遊戲中啟動、短暫移動並停止。它們不占用探索或確認名額。

```sh
python "$MOBILE_TOOLS/check-page.py" --candidate "$CANDIDATE_HTML" --sha256 "$FROZEN_SHA256" --game-root "$GAME_SRC" --chromium "$CHROMIUM_BIN"
python "$MOBILE_TOOLS/smoke.py" --src "$GAME_SRC" --chromium "$CHROMIUM_BIN" --private-log "$PRIVATE_DIR/input-diagnostic.jsonl"
```

獨立網頁讓相同方向及加速命令驅動螢幕上的搖桿和加速鍵。一般頁內程式送出的 PointerEvent 帶有 `isTrusted=false`。正式 runner 改用外部瀏覽器的可信雙觸點。遊戲接收到的兩指、原生搖桿與指令的方向內積（至少 0.99）、放開及取消都有核對。原版遊戲內碼維持凍結的 Git 內容，控制器輸入只來自畫布和可見 HUD。check-page 使用候選本身，要求短測出現方向和加速；smoke 測試任意角、只放開其中一指、緊急放開及畫面小地圖位移速度。網站手動操作可從 release 入口選擇遊戲並按「開始」「停止」。

先逐一核對已登記的執行端、候選雜湊與批次目錄；如有同一候選的原帳本，先讀摘要後接續。新的獨立執行可設 `MOBILE_BATCH_DIR="$PRIVATE_DIR/batches/$FROZEN_SHA256"`。各版探索固定四局、各至少二勝，確認另開各十二局且各至少六勝。中斷名額保留，狀態不明的名額不能重新抽。確認和探索使用相同的外窗、輸入、瀏覽器、自然亂數與候選。

```sh
python "$MOBILE_TOOLS/run.py" run --phase explore --candidate "$CANDIDATE_HTML" --sha256 "$FROZEN_SHA256" --game-root "$GAME_SRC" --chromium "$CHROMIUM_BIN" --state-dir "$MOBILE_BATCH_DIR"
python "$MOBILE_TOOLS/run.py" summary --phase explore --sha256 "$FROZEN_SHA256" --state-dir "$MOBILE_BATCH_DIR"
python "$MOBILE_TOOLS/run.py" run --phase confirm --candidate "$CANDIDATE_HTML" --sha256 "$FROZEN_SHA256" --game-root "$GAME_SRC" --chromium "$CHROMIUM_BIN" --state-dir "$MOBILE_BATCH_DIR"
python "$MOBILE_TOOLS/run.py" summary --phase confirm --sha256 "$FROZEN_SHA256" --state-dir "$MOBILE_BATCH_DIR"
```

Ctrl+C 會釋放觸點並保存本次中止或未知狀態。若程序直接消失，續跑從帳本保留該局名額。

正式評測同時核對可見原生結算與原版遊戲送出的成績。每局從新瀏覽器環境開始，保留名額後，只接受該局已驗證遊戲框架送往本機的 `POST /api/profile`、`/api/runs` 和 `/api/scores`。計分器位於 Python，發給遊戲單局識別碼，帳本只存分數中的體型和遊戲秒數。收分端點回傳空物件；控制器無法從評測端點讀取分數或排名。

結算面板只顯示整秒。計分時核對原生秒數取整是否與面板一致；原生成功結算、體型至少 200 且時間 ≤150.000 秒才計勝。例如 150.016 秒即使兩個畫面時鐘同時顯示 02:30，仍記為逾時勝利。原生成績缺失、互相矛盾或與面板不符會記為未知，保留名額並停止該次執行。遊戲仍在進行而倒數低於 02:30 時，帳本將 `deadline` 的 `gameSeconds` 記為規定門檻 150，並在 `lastVisible.remaining` 保留當下觀察值。

可用 `python "$MOBILE_TOOLS/test_batch.py"` 離線重做邊界、收分路由、放開控制與中斷續跑測試。用 `python "$MOBILE_TOOLS/build.py" planner.js grow-N output.html` 重製候選獨立檔，再比對輸出的 SHA-256。
