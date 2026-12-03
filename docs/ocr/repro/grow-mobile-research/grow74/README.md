# Grow74 · 可見體型不確定區間與有時限的手機獵物追蹤

保留敵人體型的可見歷史下界及量測誤差，預期能減少捨入誤差造成的致命追逐。未確認的獵物最多追蹤 1.5 秒，避免同一模糊訊號長時間引導搖桿。

| 研究記錄 | 本版選擇 |
|---|---|
| 來源及父版 | Grow72 光學辨識。v2.13 直接對照為可見出生與標記體型界限；v2.22 為同一套分段風險規劃、尚未設追蹤時限的版本。 |
| 玩家觀察與限制 | 新增玩家開局共 3 局，2 局早死，1 局 165.8 秒過關，150 秒成功 0/3。其畫布與正式標準不同。只採彙總與經授權的既有觀察。 |
| 跨分支採用或排除 | Claude 公開實驗中，放寬鄰近紅點條件增加到達白點卻未吞食的次數；本版保留可吃與危險來源。固定時步 Grow72 同組基準及直接父版完整列於 research-results.json。 |
| 事前指標及反例 | 固定樣本觀察到達 150 體型與致死碰撞；正式自然探索逐版各 4 局至少 2 勝後，才進獨立確認逐版各 12 局至少 6 勝。 |

## 凍結與重製

獨立檔為 `docs/ocr/repro/grow-mobile-research/grow74/ocr-grow74.html`，SHA-256 為 `d66904cf176ba9f3c9fe4e22b5fdd915b10a120d37219613765509fa5923fbba`。策略選項為 `grow-74`。每次建立 `createController(edition)`，所得函式接收可見畫布、HUD 體型／混色／吞食訊息及時間，輸出方向與加速。遊戲 v2.13 及 v2.22 由選單與原版畫面核對。各檔案及遊戲來源指紋列於 [freeze.json](freeze.json)。

v2.13 保留已確認目標的體型下界。v2.22 將捨入和量測幅度納入局部危險區間。兩版使用同一可見輸出介面、逐次追蹤截止、輸入放手查核與小數秒計分。詳見 [事前假說與玩家／分支證據](research-protocol.md)、[逐版固定樣本](research-results.json)、[控制器來源驗證](verify-controller.py)。

固定開局／診斷證據：固定時步 v2.13 新版 1/4、同組直接父版 0/4；v2.22 新版 1/6、無追蹤時限對照 2/6、Grow72 基準 0/6。每次失敗與研究截止均計入分母；v2.22 的上限降低同組獲勝數。正式自然成績：凍結時待測，後續引用同一候選 SHA-256 的獨立報告或帳本摘要。公開結果依兩版分列；每版探索 4 局至少 2 勝，雙版合格才啟動獨立確認各 12 局、各至少 6 勝。控制器只以遊戲內 150 秒內到達體型 200 且出現成功結算記勝。

從此提交乾淨 checkout 的根目錄執行。將 `CHROMIUM_BIN` 設到本機 Chromium 的實際執行檔，`PRIVATE_DIR` 設到用來儲存本次診斷及批次的目錄。Python、Playwright、瀏覽器及觸控條件參見下方重跑說明；使用不同瀏覽器的執行另記錄指紋。

```sh
export CANDIDATE_DIR="$PWD/docs/ocr/repro/grow-mobile-research/grow74"
export MOBILE_TOOLS="$CANDIDATE_DIR/verify"
python3 "$MOBILE_TOOLS/check-freeze.py" --game-src "$PWD/src"
python3 "$MOBILE_TOOLS/build.py" "$CANDIDATE_DIR/planner.js" grow-74 /tmp/ocr-grow74-rebuilt.html
cmp "$CANDIDATE_DIR/ocr-grow74.html" /tmp/ocr-grow74-rebuilt.html
python3 -m http.server 8000 --bind 127.0.0.1
```

以 http://127.0.0.1:8000/docs/ocr/repro/grow-mobile-research/grow74/ocr-grow74.html 進入，在兩版分別選「開始」「停止」。Ctrl+C 結束靜態服務。正式 runner 使用外窗 402×753、畫布 384×467、DPR 1、每次一個自然瀏覽器、約 10 Hz 控制器；遊戲使用原生瀏覽器時鐘及雙觸點，每次量測接收的事件和搖桿回中。[雙版觸控、正式帳本及命令](verify/README.md)

追蹤未確認獵物的最長時限為 1.5 秒。頁面與可信輸入接收器提前 150 ms 開始放開搖桿與加速。瀏覽器與作業系統排程會影響實際送達時間，runner 遇到觀測到的逾時持續觸點會標記操作失敗。合成控制測試使用兩個實際瀏覽器觸點，但不啟動原版遊戲。可執行 `node "$MOBILE_TOOLS/test-expiry.cjs"` 及 `python3 "$MOBILE_TOOLS/test-expiry.py" --chromium "$CHROMIUM_BIN"`。另執行 `python3 "$MOBILE_TOOLS/test-receipts.py"` 覆核每個帳本實際導覽指紋、原生小數秒紀錄綁定及結束後的單次起跑閘。`runIdSha256` 為本地一次性隨機代碼的單向摘要。附加研究檔與研究摘要的指紋列於 freeze。

第一個不可變 Git 提交由外部索引補記。可在任何該分支 checkout 用 `git log --diff-filter=A --format=%H -- docs/ocr/repro/grow-mobile-research/grow74/ocr-grow74.html` 回讀實作提交。
