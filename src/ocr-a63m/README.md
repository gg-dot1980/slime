# A63M · 軌跡避險

[開啟單局](https://slime.gameson.cc/ocr-a63m) · [Claude Fin 基底](../ocr-claude-fin/) · [新增規劃邏輯](guard.js)

研究版。選擇 v2.13 或 v2.22 後按「開始單局」。原版仍有五分鐘，研究勝局須於前 150 遊戲秒達體型 200 並出現成功結算。畫面體型經過四捨五入，不能單憑 200 判勝。練習入口使用原版 HTML，CSP 禁用網路連線，不送排行榜。紀錄留在瀏覽器。

## 研究問題

遊戲在敵方體型達玩家 1.08 倍時可判定死亡，危險標籤及小地圖紅點分別要超過 1.10、1.12 倍才出現。白點也可能致命。大型 NPC 在接觸前又容易被玩家遮住。

沿用 Claude Fin 的亮斑幾何、HUD 速度、Grow46 獵捕與小地圖策略。A63M 在輸出方向前，依亮斑估計、可見外框與危險標籤估計體型上界。短暫失去輪廓時保留最多 490 毫秒，按相對速度外推。以 4.2 的速度響應率積分玩家慣性，每 90 毫秒取樣至 0.9 秒。原方向有碰撞風險才比較八向，轉彎要付出代價，避免追逐被頻繁打斷。v2.22 的 NPC 體型上限是 200，因此 HUD 到 186 後停用額外避險。v2.13 沒有這個上限。

這層預測假設短期等速，無法事先知道突然分裂、衝刺或新生成的 NPC。不同自然局不能用來證明相較基底的因果提升。

## 重建與複驗

從 ocr 分支根目錄執行。需 Node 22 以上、Python 3、Playwright、Chromium。測試檔名前綴每批須不同。

```sh
node src/ocr-a63m/build.mjs
node src/ocr-a63m/check.mjs
npm run build
node scripts/preview.mjs --port 4174
```

另一個終端在同一台主機執行下列命令。最後兩個參數為每版局數與同時開啟的頁面數。

```sh
CHROME=/usr/bin/chromium python src/ocr-a63m/test.py desktop 4 4
python src/ocr-a63m/report.py desktop.jsonl
MOBILE=1 CHROME=/usr/bin/chromium python src/ocr-a63m/test.py phone 4 4
```

手機測試使用 402×753 外窗，固定 384×467 可見畫布，將方向與加速轉送成 Chromium 搖桿和第二觸點。網站本身隨螢幕調整，控制器送方向鍵與空白鍵。桌機為 2560×1440 外窗、2250×1308 畫布。DPR 1。每局新頁面，隨機自然開局。測試以可見結算和倒數判讀，遊玩時間僅顯示 02:30 的成功局另列邊界，未核對小數秒前不計入勝數。
