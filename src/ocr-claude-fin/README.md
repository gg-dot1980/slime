# Claude Fin
單局頁位於 /ocr-claude-fin，是 Claude 系列的終點版本。頁面設計沿用 [/ocr-grow-fin](https://github.com/gg-dot1980/slime/tree/feat/grow-evaluation-20261125/src/ocr-grow-fin)：從同源 /api/versions 載入可選的原版遊戲，每次手動開一局，打到原版顯示勝利、被吞或時間到才放開按鍵，保留原版結算畫面。

控制器只用看得到的畫布像素、HUD 與小地圖。規則集取自 claude-103（真實時間 iPhone 測試中最好的一組），但拿掉所有遊戲版本和畫面大小的分流：每個版本、每種畫面都走同一條決策路徑（Grow46 規劃器加上 Claude 的 23 條規則，清單見 [rules.json](rules.json)）。只有遊戲物理依版本不同：NPC 生成大小是否隨玩家放大（v2.20 起）、NPC 是否有 200 上限（v2.22 起）。這兩項只影響牆邊生成區的大小，以及「體型 186 以上不會被吃」的免疫收尾。

手機會先把遊戲切到螢幕搖桿，避免傾斜感測干擾。控制器透過方向鍵與空白鍵操作；單次決策超過 200 ms 就丟棄，放開按鍵後重讀畫面。原版暫停時放開按鍵，恢復後繼續同一局。頁尾的結算與決策紀錄存在同一瀏覽器，可跨局查閱。

## 檔案
- `controller.js`：由 `derive.mjs` 從 `src/ocr-claude.html`（claude-108 頁面，SHA-256 已固定）機械產生，不要手改。
- `ui.js`、`history.js`、`template.html`：單局流程與紀錄，沿用 Grow Fin。
- `index.html`：`node build.mjs` 組成的單一頁面，由 Worker 提供。

## 指令
```bash
TOOLS_DIR=<含 acorn、terser 的目錄> node derive.mjs   # 重新產生 controller.js 與 rules.json
node build.mjs                                       # 組成 index.html
node check.mjs                                       # 規則清單、無分流、物理表
node --test check-lifecycle.mjs                      # 單局流程與紀錄
PLAYWRIGHT_DIR=<dir> node check-shadow.mjs <out.json> [局數] [秒數] [iphone|qhd]   # 與 claude-103 逐決策比對
```
之後在儲存庫根目錄執行 `npm run build` 產生 Worker。測試結果見 [docs/ocr/repro/claude-fin](../../docs/ocr/repro/claude-fin/README.md)。
