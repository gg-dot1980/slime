# 玩家操作記錄（/record）與分析頁

文件版本 v1 · 2026-11-29（台灣時間）。基準 commit：`ocr` 分支 `6990136`（claude-42 凍結）。

兩個頁面分工：

| 頁面 | 位置 | 作用 |
| --- | --- | --- |
| 操作記錄頁 | 網站 `/record`（`src/record.html`，Worker 路由） | 玩家選版本後照常遊玩；自動逐局記錄操作並上傳到網站 D1 |
| 分析頁 | GitHub `tools/recording-analysis/index.html`（單一 HTML，可直接開啟） | 從網站 `/api/recordings` 讀資料，依版本彙總、畫圖、匯出 CSV／JSON |

## 記錄頁

- 網址：`https://slime.gameson.cc/record`，可帶 `?v=v2.13&label=測試者A`。版本清單來自 `/api/versions`，目前為 v2.22、v2.21、v2.20、v2.13。
- 遊戲以同源 iframe 載入原版 `/<版本>`，**遊戲檔、玩法與畫面不變**；記錄頁只在 iframe 外掛被動監聽（不呼叫 `preventDefault`）。頂端多一條約 38px 的記錄列，遊戲依自身 1.72 比例縮放。
- 首次使用需按「同意並開始」。按「開始遊戲」即開一筆記錄，結算畫面出現即結束；切換版本、關閉分頁或 App 切到背景時以 `sendBeacon` 補送，關頁的局標 `aborted`。
- 頁面標 `noindex`，未加入 sitemap。

### 記錄內容（格式 `slime-rec-1`）

每筆事件 `[距開局毫秒, 類型, …]`：

| 類型 | 欄位 |
| --- | --- |
| `kd` / `ku` | 按鍵（同遊戲的正規化：單字元轉小寫） |
| `pd` / `pm` / `pu` / `pc` | 指標 x、y（遊戲畫面比例 0–1）、pointerId；`pd` 另含種類與目標元素 id（`joy`、`boost`…）。移動 40ms 節流，未按下的滑鼠 200ms |
| `v` | 50ms 取樣、變化才記：合成操作向量 dx、dy（與遊戲相同的鍵盤＋搖桿組合並截至長度 1）、加速 0/1、來源 `k`／`j` |
| `or` | 傾斜 beta、gamma（100ms 節流） |
| `h` | HUD 體型、吞食、剩餘秒（變化才記） |
| `pause`、`blur`、`focus`、`hid` | 暫停、失焦、分頁隱藏 |
| `ctl`、`rs`、`ui` | 控制模式（`tilt`/`joystick`，`+` 表示傾斜已啟用）、遊戲畫面尺寸、按鈕點擊 |
| `start`、`end` | 開局版本、結果 `clear`／`eaten`／`timeout`／`aborted` |

不記錄：遊戲畫面／像素、暱稱、排行榜裝置 cookie、輸入框內按鍵。玩家位置與 NPC 等遊戲內部狀態無法在不改遊戲的前提下取得，因此不在資料內。

## API（Worker，同一 D1 binding `DB`）

| 方法 | 路徑 | 說明 |
| --- | --- | --- |
| POST | `/api/recordings` | 開新記錄 `{version, recorder, label, client}` → `{id, token}`；同源限定，每個 recorder id 每日 300 筆 |
| POST | `/api/recordings/:id/chunks` | `{token, seq, events, final?}`；每塊 ≤256KB、≤20000 筆，seq 重送冪等 |
| GET | `/api/recordings?version=&label=&result=&from=&to=&before=&limit=` | 清單（新到舊，最多 500，`next` 為下一頁 `before`） |
| GET | `/api/recordings/:id` | 中繼資料＋依 seq 合併的全部事件 |

GET 回 `Access-Control-Allow-Origin: *`，讓 GitHub 上或本機開啟的分析頁可讀。若 Worker 環境設定 `RECORDING_READ_KEY`，GET 需帶 `X-Recording-Key` 標頭或 `?key=`；未設定則公開可讀（資料為匿名操作）。

資料表：`recordings`、`recording_chunks`（`drizzle/0002_recordings.sql`，`db/schema.ts`）。Worker 首次呼叫也會 `CREATE TABLE IF NOT EXISTS` 相同結構，所以即使部署流程沒有套用遷移也能運作。

## 分析頁

1. 開啟 `tools/recording-analysis/index.html`（下載後雙擊，或任何靜態主機；可加 `?site=https://slime.gameson.cc&autoload=1`）。
2. 輸入網站網址（預設正式站）、可選金鑰與篩選，按「從網站載入」；也可匯入記錄頁「匯出」或本頁「匯出 JSON」的檔案。
3. 內容：總覽、各版本彙總（局數、過關率、被吃／逾時／中止、終局體型與過關秒數中位數、操作頻率、移動與加速比例、主要操作方式）、各版本體型成長中位數曲線、八方向移動分布、可排序逐局表、單局體型＋方向／加速時間軸。
4. 匯出：逐局 CSV、100ms 取樣 CSV（size/eaten/剩餘秒/dx/dy/加速，適合模型或統計）、原始事件 CSV、JSON。

## 驗證（2026-11-29，本機 headless Chromium 158，Node 22.23）

```sh
npm run build
node scripts/record-dev-server.mjs --port 4180 &      # node:sqlite 模擬 D1
python3 scripts/check-recorder.py --base http://localhost:4180
python3 scripts/check-recording-analysis.py --base http://localhost:4180
python3 scripts/init-local-db.py /tmp/new.sqlite      # 三個遷移
```

- `check-recorder.py`：四個版本各一局桌機鍵盤實玩至遊戲自行結算（本次皆為 `eaten`），外加手機尺寸觸控搖桿＋加速鍵並中途切版（`aborted`）。核對：結果、事件數＝回傳數、時間遞增、必要事件類型、最終體型／吞食＝最後 HUD、搖桿向量與加速鍵觸控。結果 5/5 pass。
- `check-recording-analysis.py`：以 file:// 開分析頁（跨來源，驗證 CORS），載入筆數與 API 相同、逐局數值一致、四種匯出筆數正確；記錄頁匯出 JSON → 分析頁匯入一致。pass。
- 既有 25 條路由（遊戲、OCR、sitemap、`/api/versions` 等）新舊建置逐位元組相同；`check-sitemap`、`check-ocr-index`、`check-grow-versions` pass。`check-ocr-grow-routes` 需要淺層 clone 中不存在的歷史 commit，改動前後同樣無法執行。
- 未驗證：`clear`／`timeout` 兩種結果只核對了三個結算標題字串存在於四個版本（中英文），隨機操作未實際達成；真機 iOS／Android 的傾斜與分頁切換補送；正式 Sites／D1 部署。
