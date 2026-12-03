# Grow76 · 依手機視野與抵達時間評估未確認獵物

未確認獵物若無法在可用觀測時間內進入足以量測的畫面，收益會被高估。期望縮短中段成長時間；也可能錯過遠方獵物。

| 研究記錄 | 本版選擇 |
|---|---|
| 來源及父版 | Grow74，手機凍結提交 56086bb66c00312e7db2304b573c2db00f6e1040。 |
| 玩家觀察與限制 | 此前新增三局玩家彙總在150秒內0/3，一局165.8秒成功。玩家畫布402×618、DPR3，正式驗收384×467、DPR1；玩家資料只用於定位中後段差距。 |
| 跨分支採用或排除 | Grow74手機五局截止體型93至131；Grow75桌機v2.22為13/30，17個敗局中14個在體型186前結束。兩個平台各自計分。 |
| 事前指標及反例 | 雙版自然各4局至少2勝才另開各12局至少6勝；原生150秒內體型至少200、可見成功與可信雙指。 |

## 凍結與重製

獨立檔為 `docs/ocr/repro/grow-mobile-research/grow76/ocr-grow76.html`，SHA-256 為 `7ac5f67d27086fc024de8efa97c47e5c72e6b11009b0217038ed5e5f87a1b71c`。策略選項為 `grow-76`。每次建立 `createController(edition)`，所得函式接收可見畫布、HUD 體型／混色／吞食訊息及時間，輸出方向與加速。遊戲 v2.13 及 v2.22 由選單與原版畫面核對。各檔案及遊戲來源指紋列於 [freeze.json](freeze.json)。

只改對未確認遠方獵物的預期收益。依可見速度以1.25秒預測能否進入畫面量測區；v2.13不可達時收益為零，v2.22保留一半收益。已確認和近場目標、追蹤時限、輸入和原遊戲維持父版規格。

固定開局／診斷證據：私人固定時步：v2.13開發父版1/4、修改2/4，留出均0/6。v2.22開發父版1/6、修改0/6，修改版5局存活至截止、最高189.27。未證明自然勝率提升。其他配對與負結果均見paired.json；可用補丁單獨從父版重建。。正式自然成績：凍結時待測，後續引用同一候選 SHA-256 的獨立報告或帳本摘要。公開結果依兩版分列；每版探索 4 局至少 2 勝，雙版合格才啟動獨立確認各 12 局、各至少 6 勝。控制器只以遊戲內 150 秒內到達體型 200 且出現成功結算記勝。

從此提交乾淨 checkout 的根目錄執行。將 `CHROMIUM_BIN` 設到本機 Chromium 的實際執行檔，`PRIVATE_DIR` 設到用來儲存本次診斷及批次的目錄。Python、Playwright、瀏覽器及觸控條件參見下方重跑說明；使用不同瀏覽器的執行另記錄指紋。

```sh
export CANDIDATE_DIR="$PWD/docs/ocr/repro/grow-mobile-research/grow76"
export MOBILE_TOOLS="$CANDIDATE_DIR/verify"
python3 "$MOBILE_TOOLS/check-freeze.py" --game-src "$PWD/src"
python3 "$MOBILE_TOOLS/build.py" "$CANDIDATE_DIR/planner.js" grow-76 /tmp/ocr-grow76-rebuilt.html
cmp "$CANDIDATE_DIR/ocr-grow76.html" /tmp/ocr-grow76-rebuilt.html
python3 -m http.server 8000 --bind 127.0.0.1
```

以 http://127.0.0.1:8000/docs/ocr/repro/grow-mobile-research/grow76/ocr-grow76.html 進入，在兩版分別選「開始」「停止」。Ctrl+C 結束靜態服務。正式 runner 使用外窗 402×753、畫布 384×467、DPR 1、每次一個自然瀏覽器、約 10 Hz 控制器；遊戲使用原生瀏覽器時鐘及雙觸點，每次量測接收的事件和搖桿回中。[雙版觸控、正式帳本及命令](verify/README.md)

追蹤未確認獵物的最長時限為 1.5 秒。頁面與可信輸入接收器提前 150 ms 開始放開搖桿與加速。瀏覽器與作業系統排程會影響實際送達時間，runner 遇到觀測到的逾時持續觸點會標記操作失敗。合成控制測試使用兩個實際瀏覽器觸點，但不啟動原版遊戲。可執行 `node "$MOBILE_TOOLS/test-expiry.cjs"` 及 `python3 "$MOBILE_TOOLS/test-expiry.py" --chromium "$CHROMIUM_BIN"`。另執行 `python3 "$MOBILE_TOOLS/test-receipts.py"` 覆核每個帳本實際導覽指紋、原生小數秒紀錄綁定及結束後的單次起跑閘。`runIdSha256` 為本地一次性隨機代碼的單向摘要。附加研究檔與研究摘要的指紋列於 freeze。

第一個不可變 Git 提交由外部索引補記。可在任何該分支 checkout 用 `git log --diff-filter=A --format=%H -- docs/ocr/repro/grow-mobile-research/grow76/ocr-grow76.html` 回讀實作提交。
