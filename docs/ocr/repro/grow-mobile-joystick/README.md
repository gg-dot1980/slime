# OCR Grow 手機直向搖桿測試

此組測量 Grow50 之後已凍結候選在桌機 Chromium 模擬手機上的過關率。兩個版本各有 4 個探索名額。若兩版都取得 4 個有效結果、各至少 2 勝，同一候選可進入獨立確認，每版固定 12 個新名額。測試同時改變視野、介面與輸入方式，因此與桌機的差異反映整組條件。用同一份候選 HTML 與相同過關規則執行。

| 項目 | 手機模擬組設定 |
|---|---|
| 瀏覽器 | Linux Chrome Headless Shell，手機直向、觸控、DPR 1 |
| 視野 | 外窗 402 × 753，遊戲原生 CSS 畫布 384 × 467 |
| 方向 | 依候選方向推動可見的螢幕搖桿，轉向時移動同一觸點，停止時放開 |
| 加速 | 策略要求加速時，第二觸點按住可見的加速鍵，與方向觸點分別釋放 |
| 遊戲 | v2.13 和 v2.22 的原版 Git blobs，在本機同源 iframe 內執行 |
| 勝利 | 可見成功結算，體型達 200，遊戲耗時最多 150 秒 |
| 排程 | 每次一個瀏覽器。已開始的桌機獨立確認優先。桌機探索失敗的候選仍須完成本次手機組 |

## 執行

需要 Python、Playwright 與研究使用的 Linux Chrome Headless Shell。從同一個已提交的凍結版本取得候選 HTML、凍結記錄中的 SHA-256 及原版遊戲目錄。把下列變數設為該候選 HTML 的絕對路徑、已核對的 SHA-256、含兩版遊戲原檔的 `src` 目錄、瀏覽器執行檔，以及本組唯一的私人工作目錄。

私人還原根目錄下，這個批次固定使用 `grow-mobile-joystick/batches/<候選完整 SHA-256>/` 作為 `MOBILE_BATCH_DIR`。首次啟動前，把候選、批次路徑與執行端登記在私人檢查點。同一執行端以檔案鎖保護批次；若要換機，先查原執行端與最後一份持久 ledger，確認原程序已停止並還原原帳。若已登記批次卻缺少最新帳本，先找回開局紀錄再續跑。

```bash
cd docs/ocr/repro/grow-mobile-joystick
python3 run.py preflight --candidate "$CANDIDATE_HTML" --sha256 "$FROZEN_SHA256" --game-root "$GAME_SRC" --chromium "$BROWSER_BIN"
python3 run.py run --candidate "$CANDIDATE_HTML" --sha256 "$FROZEN_SHA256" --game-root "$GAME_SRC" --chromium "$BROWSER_BIN" --state-dir "$MOBILE_BATCH_DIR"
python3 run.py summary --sha256 "$FROZEN_SHA256" --state-dir "$MOBILE_BATCH_DIR"
```

續跑時先讀該私人目錄的摘要，確認批次持有者與已占名額。遇中斷沿用原目錄與來源。環境遺失時先從配對私人記錄還原該批次狀態。每版列出預定名額、已開局、取得有效結果、勝、死亡、截止、中止與未知。完整 4 局時以「勝數 / 4」及百分比報告。若因中斷而無法確認是否已開局，保留占用名額並標示不完整；兩版各列自己的分母。實際遊戲輸出與逐局證據留在私人紀錄。公開彙總記載來源、條件、實際分母與結果。

## 獨立確認

上面的 `run` 和 `summary` 預設為探索。使用同一組變數及同一個 `MOBILE_BATCH_DIR`，明確指定確認階段。

```bash
python3 run.py run --phase confirm --candidate "$CANDIDATE_HTML" --sha256 "$FROZEN_SHA256" --game-root "$GAME_SRC" --chromium "$BROWSER_BIN" --state-dir "$MOBILE_BATCH_DIR"
python3 run.py summary --phase confirm --sha256 "$FROZEN_SHA256" --state-dir "$MOBILE_BATCH_DIR"
```

探索沿用 `<SHA256>.sqlite3`，確認另存 `<SHA256>.confirm.sqlite3`。開啟及續跑確認時，runner 會讀取原探索帳本，比對候選 SHA-256、原版遊戲、runner 與觸控程式、Chrome 執行檔、Playwright 版本、視窗與畫布尺寸、DPR 和評分條件。探索的中止、未知、未結名額均不算有效結果。首次開啟確認會記下合格探索逐筆事件的 SHA-256，續跑時須能讀取同一份探索紀錄。舊帳本可用原本的摘要命令查看；已開始的舊批次應還原其原始 runner 與依賴續跑。

確認交錯執行 v2.13、v2.22，各版從零計數，分別報告勝數和有效分母。每版湊滿 12 個有效結果後，`plannedStartWinPercent` 才會顯示該版的勝數 / 12 百分比。中斷時保留已登記的名額，續跑先將未結名額記為未知，再接續原定名額。兩階段不得合併計分或補抽。

同一執行端、同一 OS 使用者與暫存目錄下，手機 preflight、探索與確認共用排他鎖。自然局另保留原批次鎖。換機時須先停止舊執行端，並從私人檢查點還原配對帳本。

## 輸入驗證

2026-11-27 使用 Linux Chrome Headless Shell 151.0.7922.34 與 Playwright 1.62.0，在兩版原遊戲各進行一次雙指診斷。測試從可見小地圖量測向右移動速度。相對於只推搖桿，同時按住加速鍵時，v2.13 量得 1.39 倍，v2.22 量得 1.38 倍。兩版均驗證持續轉向、先放開任一觸點及中止釋放，遊戲接收到的方向與加速皆為可信的觸控事件。這兩次測試達成操作斷言即停止。下一個凍結候選的探索勝率待實測。

```bash
python3 test_touch.py --chromium "$BROWSER_BIN"
python3 smoke.py --src "$GAME_SRC" --chromium "$BROWSER_BIN" --private-log "$NEW_PRIVATE_DIAGNOSTIC_LOG"
python3 test_batch.py
```
