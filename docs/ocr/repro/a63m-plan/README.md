# OCR4 共同規則實驗室

[線上互動計畫](https://slime.gameson.cc/ocr-a63m/plan) · [單檔 HTML](../../../../src/ocr-a63m/OCR4-Experiment-Plan.html) · [進度快照](progress.json) · [分支決定](decision-02.md) · [待驗假說](hypotheses.md)

本輪是開發預試。沒有送正式排行榜，沒有將合成、回放、歷史紀錄或改過時鐘的執行算成自然局。進度勾選只保存在使用者瀏覽器。

| 工作 | 可檢視的證據 | 邊界 |
|---|---|---|
| 01–04 | [規格](protocol.json)、[盤點](assets.csv)、[物理](physics.json)、[切分](splits.json) | 舊 A63M 仍依版本套用尾段條件 |
| 05–09 | [接線](preflight.json)、[15 個裁判案例](judge-tests.json)、[重跑與回放](check.jsonl) | 每 0.1 秒比較輸入與物件彙總滾動雜湊。沒有全狀態快照 |
| 10–12 | [輸入](input-trace.json)、[負載](performance.json) | 各版各輸入 100 次。事件欄為序號、是否送達、往返毫秒、額外等待幀數。未驗物理採用，5 秒預試不能替代 60 秒配對 |
| 13–18 | [取樣](funnel.csv)、[截止體型](loss-cases.csv) | 本表先用短測驗資料格式。觀測數可重複，未按 NPC 去重。整局基準、吞食漏斗、四臂與玩家對照待測 |
| 19–22 | [校準](calibration.json)、[固定案例](regression.json)、[分支](branch.jsonl) | 窄畫布鍵盤預試，不代表手機雙指或正式階段通過 |
| 23–30 | [收據檢查器](verify.py)、[判定](verdict.md) | 未凍結、未送測，禁止把預試併入正式分母 |
| 31–32 | [交付檢核](release-checklist.md) | 未驗實機，未替換正式遊戲 |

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
python "$D/realtime.py" pairs > "$OUT/pairs.jsonl"
```

先確認輸入、失焦與負載。若不合格應停止。通過再依序執行 baseline、factorial、branch。factorial 需將 PAIRS 指向合格配對檔，TOUCH 設為 batch 或 serial。A 至 D 交叉原標註或校正已配對框、實測延遲或零延遲。延遲按 60 Hz 量化循環使用，窄畫布仍以鍵盤近似，不能驗收觸控。

```sh
python "$D/run.py" baseline "$OUT"
python "$D/run.py" factorial "$OUT"
python "$D/run.py" branch "$OUT"
python "$D/analyze.py" "$OUT"
```

holdout 只供合格候選另批使用。不要重複用開發種子。realtime.trial 可對照同一種子的不同 arm。verify.py 接收獨立登記的本機證據目錄，依序檢查 registration.json、candidate.js、runs.jsonl 及內容定址的 SHA256.json 結算收據。只核對紀錄，無法自行證明收據來源、候選資格或瀏覽器沒有注入。送測前需獨立核實採集端與提交雜湊。
