# Grow80 · v2.22 未吞食獵物的收益上限

在預測路徑內立即吞食應優先於沿路靠近後仍未吞食。

| 研究記錄 | 本版選擇 |
|---|---|
| 來源及父版 | Grow76 手機控制器（74efd3257df69abbb66e8555e0725de05b2ca4cb）。 |
| 玩家觀察與限制 | 輸入僅使用目前可見的畫布、HUD 與吞食提示。 |
| 跨分支採用或排除 | 三個單一靜止獵物合成場景中，原策略均掠過獵物，限制後均預測接觸。 |
| 事前指標及反例 | 每版自然探索 4 局至少 2 勝，再各 12 局至少 6 勝，150 遊戲秒內體型達 200 且有可見成功。 |

## 凍結與重製

獨立檔為 `docs/ocr/repro/grow-mobile-research/grow80/ocr-grow80.html`，SHA-256 為 `84438bc98ad753d483acf30785d05243c5d8c162e867a97071a24042c231eb45`。策略選項為 `grow-80`。每次建立 `createController(edition)`，所得函式接收可見畫布、HUD 體型／混色／吞食訊息及時間，輸出方向與加速。遊戲 v2.13 及 v2.22 由選單與原版畫面核對。各檔案及遊戲來源指紋列於 [freeze.json](freeze.json)。

v2.22 對遠期未吞食的獵物收益設定折現上限。v2.13 使用 Grow76 原控制器。

固定開局／診斷證據：三個單獵物合成場景與一個純食物對照均可用公開的 check.cjs 重現。凍結時自然開局為零。。正式自然成績：凍結時待測，後續引用同一候選 SHA-256 的獨立報告或帳本摘要。公開結果依兩版分列；每版探索 4 局至少 2 勝，雙版合格才啟動獨立確認各 12 局、各至少 6 勝。控制器只以遊戲內 150 秒內到達體型 200 且出現成功結算記勝。

從此提交乾淨 checkout 的根目錄執行。將 `CHROMIUM_BIN` 設到本機 Chromium 的實際執行檔，`PRIVATE_DIR` 設到用來儲存本次診斷及批次的目錄。Python、Playwright、瀏覽器及觸控條件參見下方重跑說明；使用不同瀏覽器的執行另記錄指紋。

```sh
export CANDIDATE_DIR="$PWD/docs/ocr/repro/grow-mobile-research/grow80"
export MOBILE_TOOLS="$CANDIDATE_DIR/verify"
python3 "$MOBILE_TOOLS/check-freeze.py" --game-src "$PWD/src"
python3 "$MOBILE_TOOLS/build.py" "$CANDIDATE_DIR/planner.js" grow-80 /tmp/ocr-grow80-rebuilt.html
cmp "$CANDIDATE_DIR/ocr-grow80.html" /tmp/ocr-grow80-rebuilt.html
python3 -m http.server 8000 --bind 127.0.0.1
```

以 http://127.0.0.1:8000/docs/ocr/repro/grow-mobile-research/grow80/ocr-grow80.html 進入，在兩版分別選「開始」「停止」。Ctrl+C 結束靜態服務。正式 runner 使用外窗 402×753、畫布 384×467、DPR 1、每次一個自然瀏覽器、約 10 Hz 控制器；遊戲使用原生瀏覽器時鐘及雙觸點，每次量測接收的事件和搖桿回中。[雙版觸控、正式帳本及命令](verify/README.md)

追蹤未確認獵物的最長時限為 1.5 秒。頁面與可信輸入接收器提前 150 ms 開始放開搖桿與加速。瀏覽器與作業系統排程會影響實際送達時間，runner 遇到觀測到的逾時持續觸點會標記操作失敗。合成控制測試使用兩個實際瀏覽器觸點，但不啟動原版遊戲。可執行 `node "$MOBILE_TOOLS/test-expiry.cjs"` 及 `python3 "$MOBILE_TOOLS/test-expiry.py" --chromium "$CHROMIUM_BIN"`。另執行 `python3 "$MOBILE_TOOLS/test-receipts.py"` 覆核每個帳本實際導覽指紋、原生小數秒紀錄綁定及結束後的單次起跑閘。`runIdSha256` 為本地一次性隨機代碼的單向摘要。附加研究檔與研究摘要的指紋列於 freeze。

第一個不可變 Git 提交由外部索引補記。可在任何該分支 checkout 用 `git log --diff-filter=A --format=%H -- docs/ocr/repro/grow-mobile-research/grow80/ocr-grow80.html` 回讀實作提交。
