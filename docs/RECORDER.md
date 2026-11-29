# 遊戲錄影與操作記錄

從遊戲開始畫面點「錄影與操作記錄」，或開啟 `/record` 後選擇遊戲版本。直接在原頁面遊玩時不會啟用記錄。可使用 `/record?v=v2.13` 預選版本。

## 玩家使用

1. 閱讀記錄設定並同意後，開始遊戲就會記錄操作。預設只記錄鍵盤、搖桿、傾斜、觸控、畫面尺寸與遊戲顯示的數值。
2. 需要影片時，先勾選「同意錄製並上傳無聲遊戲影片」，再開始新的一局。僅擷取遊戲場景及遊戲資訊，不會要求麥克風、相機或桌面分享權限。影片格式取決於瀏覽器支援的編碼。無法錄影的瀏覽器仍可記錄操作。
3. 一局結束後，在「本頁錄影」查看上傳狀態、下載影片或重試。「匯出操作」會下載本頁各局的 JSON。關閉頁面前請先完成上傳並下載需要的檔案。
4. 在分析頁同時選取 JSON 和影片。影片依檔名或局號與操作配對，也可選取單局再手動加入影片。拖曳時間軸或點選事件，可查看當時的方向、加速、按鍵與 HUD。舊版純操作記錄也可匯入。[離線分析頁](../tools/recording-analysis/index.html)

## 檔案與儲存

`slime-rec-1` 的每局包含遊戲版本、結果與 `events`。每筆事件的第一欄是相對開局的毫秒，第二欄是類型。主要類型包括按鍵 `kd/ku`、指標 `pd/pm/pu/pc`、方向與加速 `v`、傾斜 `or`、HUD `h`、開始及結算 `start/end`。附影片時，`video` 可包含檔名、格式、大小、起點偏移及時長。JSON 和影片分別下載。

Worker 使用 D1 綁定 `DB` 保存操作，以 R2 綁定 `BUCKET` 保存同一局的影片。每局影片上限為 64 MiB。此公開版本提供玩家上傳及本機檔案分析，伺服器讀取功能停用。

## 本機執行

在 Node.js 22.13 以上執行 `npm run build` 和 `npm run dev`，再開啟 `http://localhost:4173/record`。開發伺服器以記憶體模擬 D1 和影片儲存，結束程序後清除資料。分析頁也可從 `/recording-analysis` 開啟。瀏覽器測試需安裝對應語言的 Playwright 及 Chromium。影片擷取測試另需 FFmpeg（含 ffprobe）。

```sh
node scripts/check-record-video-client.mjs
node scripts/check-recording-upload.mjs
python3 scripts/check-recording-analysis.py
```
