# Grow Fin
單局頁位於 /ocr-grow-fin，從同源 /api/versions 載入可選的原版遊戲。控制器擷取畫布像素、可見 HUD 與小地圖，用同一套候選路徑評分選擇食物、可攔截的 NPC、探索或避險。以 Grow75 的辨識與獵食規劃器為基礎，所有版本統一進入 chooseRoute。v2.22 的體型上限按該版物理規則處理。

每次手動開局會重置追蹤狀態。控制器透過方向鍵及空白鍵操作，到原版遊戲顯示勝利、被吞或時間到才放開按鍵，保留原版結算畫面。原版暫停期間會放開按鍵，恢復後繼續同一局。手機使用相同控制器與網頁輸入。

在此目錄執行 `node build.mjs` 重建單一 HTML，`node check.mjs` 核對四版控制決策，`node --test check-lifecycle.mjs` 驗證單局流程，再於儲存庫根目錄執行 `npm run build` 產生 Worker。
