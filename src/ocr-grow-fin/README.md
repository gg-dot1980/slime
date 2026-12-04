# Grow Fin
單局頁位於 /ocr-grow-fin，從同源 /api/versions 載入可選的原版遊戲。控制器擷取畫布像素、可見 HUD 與小地圖，用同一套候選路徑評分選擇食物、可攔截的 NPC、探索或避險。以 Grow75 的辨識與獵食規劃器為基礎，所有版本統一進入 chooseRoute；v2.22 的體型上限按該版物理規則處理。每次手動開局重置追蹤狀態，以方向鍵及空白鍵控制遊戲，原生結算或可見時間達 150 遊戲秒後停止。手機使用相同控制器與網頁輸入。本頁不代表 OCR4 勝率認證。
    
在此目錄執行 `node build.mjs` 重建單一 HTML，`node check.mjs` 核對四版控制決策，再於儲存庫根目錄執行 `npm run build` 產生 Worker。
