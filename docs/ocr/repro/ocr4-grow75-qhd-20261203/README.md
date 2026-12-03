# Grow75 桌機 QHD 正式驗收事前登記

本批的兩個版本各預定 30 個有效自然對局，兩版都要至少 15 勝。開局時選原生 Grow-23 選單所載入的 Grow75 控制器。有效勝局須有原版遊戲的可見成功結算、體型至少 200，且原生結算時間不超過 150.000 遊戲秒。環境為 Linux x86-64、Chromium Headless Shell 158.0.8127.91、Python 3.12.16、Playwright 1.62.0；外窗 2560×1440，遊戲畫布 2250×1308，DPR 1，桌機方向鍵及空白鍵。兩份原版遊戲和 HTML 的確切指紋在 protocol.json，另釘選評測程式與瀏覽器執行檔。

Grow55 的前批因 v2.13 有 3 個無效及 1 個未結名額而作廢，21 個名額沿用前批原帳。v2.22 四個截止的末體型是 196、200（150.0877 秒）、179 和 195。Grow75 只改 v2.22 的終盤食物路線選擇；依受測提交的凍結檔與機制測例重製。本批兩個桌機版本都從零預登記。手機有獨立的候選及帳本。

## 實際執行與覆核

從本次 **事前登記的固定提交** 取得本目錄。另在乾淨目錄取出 protocol.json 的 `testedCommit`，保留三個 `sourceHashes` 的原始路徑。提供已核對 SHA 的瀏覽器至 CHROME_BIN，原始碼目錄至 CHECKOUT。本批所有人工與排程接手者共用同一個正式 RUNS 資料夾，執行前核對遠端逐局進度與原帳。已丟失的本機名額需標未知。

```sh
python -m pip install playwright==1.62.0
python test-score.py
python test_verify.py
python run.py --repo "$CHECKOUT" --chrome "$CHROME_BIN" --out "$RUNS/preflight.jsonl" --preflight
```

雙版前置檢查會掛載並核對實際遊戲與控制器回應、幾何及停止狀態，開局數為零。所有瀏覽器模式都先測試主機共用鎖，手機正在跑時會讓出資源。保留原工作區和每版所有名額，正式新批只可執行一次下列起始形式。每次一個新名額方便在每局後同步原帳與終局；省略該選項則連續跑剩餘名額。唯有兩個版本、各次數及資料來源都已核對後才開正式局。

```sh
python run.py --repo "$CHECKOUT" --chrome "$CHROME_BIN" --out "$RUNS/natural-desktop.jsonl" --fresh --max-new-slots 1
python run.py --repo "$CHECKOUT" --chrome "$CHROME_BIN" --out "$RUNS/natural-desktop.jsonl" --max-new-slots 1
```

順序是 v2.13、v2.22 交替的 60 個主要名額，再依協議於批末分版補足。每版最多 3 個無效或中斷名額，超過即整批作廢。已預留和失去結果的名額不得再抽。同局的原生開始、終止時的按鍵放開、有效或無效結果均留在追加式帳本。沒有結算的 150 秒 cutoff 以原版可見倒數進入 02:29 確認。原版顯示成功而小數秒超過 150.000，仍計逾時。

每局只接受該原版 frame 發出的唯一啟動請求，當場保存去識別的啟動指紋，原生分數還須提交相同局別的 run token。受測控制器可取得的輸入維持畫布、HUD 及鍵盤。局末摘要每約 5 秒讀一次可見 HUD、行動和 #detail 中的原因碼，自遊戲第 120 秒起至截止；摘要可能略過短暫選路，只用於辨別機制與反例。帳本僅存本批自然測試，沒有玩家金鑰、姓名、錄影或自訂種子。

獨立核對時，請從事前登記提交另取 protocol.json 的 SHA-256 至 `PROTOCOL_SHA`。用同一固定提交的唯讀副本及受測遊戲目錄重算。快照分享者執行 `--emit` 及 `--export-log` 保存同一時點的逐局資料與鎖狀態。獨立核對者收到分享的快照，使用 `--receipt` 保存原時點的執行中／中斷判讀。

```sh
python verify.py "$RUNS/natural-desktop.jsonl" --protocol protocol.json --protocol-sha256 "$PROTOCOL_SHA" --source-root "$CHECKOUT" --emit "$RUNS/progress.json" --export-log "$RUNS/public-snapshot.jsonl"
python verify.py "$RUNS/public-snapshot.jsonl" --protocol protocol.json --protocol-sha256 "$PROTOCOL_SHA" --source-root "$CHECKOUT" --receipt "$RUNS/progress.json"
```

發布仍需完整雙版本桌機、手機獨立驗收及線上驗證。此文件釘選測試條件，登記時兩個版本正式開局均為零。
