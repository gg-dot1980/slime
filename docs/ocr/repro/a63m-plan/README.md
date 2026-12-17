# OCR4 共同規則實驗室

[線上互動計畫](https://slime.gameson.cc/ocr-a63m/plan) · [單檔 HTML](../../../../src/ocr-a63m/OCR4-Experiment-Plan.html) · [進度快照](progress.json) · [分支決定](decision-02.md) · [待驗假說](hypotheses.md)

本輪已完成第 10–12 項四路配對診斷。沒有送正式排行榜，沒有將合成、回放、歷史紀錄或改過時鐘的執行算成自然局。進度勾選只保存在使用者瀏覽器。

| 工作 | 可檢視的證據 | 邊界 |
|---|---|---|
| 01–04 | [規格](protocol.json)、[盤點](assets.csv)、[物理](physics.json)、[切分](splits.json) | 舊 A63M 仍依版本套用尾段條件 |
| 05–09 | [接線](preflight.json)、[15 個裁判案例](judge-tests.json)、[重跑與回放](check.jsonl) | 每 0.1 秒比較輸入與物件彙總滾動雜湊。沒有全狀態快照 |
| 10–12 | [物理採用](adopt-summary.json)、[四路實測](input-pairs.csv)、[鎖定條件](environment.lock) | 800 次採用、32 局四路配對。舊版負載是 5 秒先導測試 |
| 13–18 | [取樣](funnel.csv)、[截止體型](loss-cases.csv) | 本表先用短測驗資料格式。觀測數可重複，未按 NPC 去重。整局基準、吞食漏斗、四臂與玩家對照待測 |
| 19–22 | [校準](calibration.json)、[固定案例](regression.json)、[分支](branch.jsonl) | 窄畫布鍵盤預試，不代表手機雙指或正式階段通過 |
| 23–30 | [收據檢查器](verify.py)、[判定](verdict.md) | 未凍結、未送測，禁止把預試併入正式分母 |
| 31–32 | [交付檢核](release-checklist.md) | 未驗實機，未替換正式遊戲 |

## 第 10–12 項結果

[方法](paired-protocol.md) · [彙總](pairs-summary.json) · [歷史檔核對](history-assets.csv)

四路各 8 局，大畫布鍵盤平均體型 68.84、小畫布鍵盤 60.40、逐指 54.52、合併雙指 59.68。依每局送達 p95 的中位數選擇合併雙指。合併雙指體型在 7/8 對高於逐指，但每版僅 4 個種子。獨立執行緒只在離線實驗使用。舊 A63M 單局網頁維持原控制器與按鍵操作，練習選單透過網站路由擴為四版。

執行 `python "$D/summarize-pairs.py"` 可重算上表。另批私有重跑使用 `python "$D/adoption.py"` 後以 `python "$D/pairs.py" pairs` 標準輸出寫至新私有 JSONL。使用臨時資料夾，不要提交逐指令輸出。切換至新批次前先比對 protocol、檔案雜湊與私有分組。公開檔只含摘要與逐局原始列的 SHA-256。

## 重算與重跑

在 ocr 分支根目錄使用 Python 3.12。重算公開結果只用標準庫。重新產生影像輸入需要 Playwright Python 和 Chromium，CHROME 指向執行檔。版本見 check.jsonl。使用離線瀏覽器，所有外連由測試路由攔截。

```sh
D=docs/ocr/repro/a63m-plan
python "$D/analyze.py"
python "$D/verify.py"
python "$D/inventory.py"
python "$D/inputs.py"
python "$D/regression.py"
```

自行產生一份私有 JSON，鍵為 splits.json 的 blocks 各名稱，值為互不重疊的整數起點。PRIVATE_SPLITS 指向該檔。每批使用空白私有輸出目錄，避免續跑時混用舊結果。原批次只公開區塊代號，無法從公開檔還原相同開局。

```sh
python "$D/run.py" check "$OUT"
python "$D/realtime.py" pilot > "$OUT/pilot.jsonl"
python "$D/pairs.py" pairs > "$OUT/pairs.jsonl"
```

先確認輸入、失焦與負載。若不合格應停止。通過再依序執行 baseline、factorial、branch。factorial 需將 PAIRS 指向合格配對檔，TOUCH 設為 batch 或 serial。A 至 D 交叉原標註或校正已配對框、實測延遲或零延遲。延遲按 60 Hz 量化循環使用，小畫布使用虛擬搖桿呼叫原指標事件處理器，不能驗收真實觸控。

```sh
python "$D/run.py" baseline "$OUT"
python "$D/run.py" factorial "$OUT"
python "$D/run.py" branch "$OUT"
python "$D/analyze.py" "$OUT"
```

holdout 只供合格候選另批使用。不要重複用開發種子。realtime.trial 可對照同一種子的不同 arm。verify.py 接收獨立登記的本機證據目錄，依序檢查 registration.json、candidate.js、runs.jsonl 及內容定址的 SHA256.json 結算收據。只核對紀錄，無法自行證明收據來源、候選資格或瀏覽器沒有注入。送測前需獨立核實採集端與提交雜湊。
