# 玩家操作記錄（/record）與分析頁

文件版本 v2 · 2026-11-29（台灣時間）。基準 commit：`ocr` 分支 `6990136`（claude-42 凍結）。

兩個頁面分工：

| 頁面 | 位置 | 作用 |
| --- | --- | --- |
| 操作記錄頁 | 網站 `/record`（`src/record.html`，Worker 路由） | 玩家選版本後照常遊玩；自動逐局記錄操作並上傳到網站 D1 |
| 分析頁 | 網站 `/recording-analysis` 或 GitHub `tools/recording-analysis/index.html` | 在瀏覽器本機匯入 JSON，依版本彙總、畫圖、匯出 CSV／JSON |

## 記錄頁

- 網址：`https://slime.gameson.cc/record`，可帶 `?v=v2.13&label=測試者A`。版本清單來自 `/api/versions`，目前為 v2.22、v2.21、v2.20、v2.13。
- 遊戲以同源 iframe 載入原版 `/<版本>`，**遊戲檔、玩法與畫面不變**；記錄頁只在 iframe 外掛被動監聽（不呼叫 `preventDefault`）。頂端多一條約 38px 的記錄列，遊戲依自身 1.72 比例縮放。
- 首次使用需按「同意並開始」。按「開始遊戲」即開一筆記錄，結算畫面出現即結束；切換版本、關閉分頁或 App 切到背景時以 `sendBeacon` 補送，關頁的局標 `aborted`。
- 頁面標 `noindex`，未加入 sitemap。

### 記錄內容（格式 `slime-rec-1`）

每筆事件 `[距開局毫秒, 類型, …]`：

| 類型 | 欄位 |
| --- | --- |
| `kd` / `ku` | 遊戲控制鍵（方向、加速等） |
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

清單與單局詳情都需要有效的 Ed25519 簽章。未設定讀者、清單無效、金鑰已撤銷或簽章過期均回 HTTP 401。寫入使用同源玩家的逐局 token；讀取資格不授予修改資料的權限。

### 新增或撤銷讀者

Ed25519 是用於數位簽章的非對稱演算法。每位讀者各自在自己的電腦使用 Node.js 22 以上與 OpenSSL 3。在私人的工作目錄下載網站 `/recording-analysis/client.mjs`，存為 `slime-recordings.mjs`，或直接使用本儲存庫的 `tools/recording-analysis/client.mjs`。

```sh
node slime-recordings.mjs init --key reader.pem
node slime-recordings.mjs public --key reader.pem
```

第一個指令建立加密的 PKCS#8 私鑰，由本人在終端機輸入保護密碼。第二個指令輸出一個僅含 `kty`、`crv`、`x` 的公開 JWK，例如 `{"kty":"OKP","crv":"Ed25519","x":"<公鑰的 43 個 base64url 字元>"}`。交給站主的是第二個指令的輸出。

站主將公鑰物件加入私人檔案庫的 `slime.pub` JSON 陣列，保留其他成員；相同 `x` 僅需一筆。要撤銷時移除對應物件。`[]` 表示目前沒有授權讀者。託管站由站主的每小時同步流程更新伺服器端清單並發布生效；如需提前生效可要求立即同步。自行部署時，將同一份公鑰陣列設為 Worker 環境變數 `SLIME_RECORDING_READERS` 並套用環境變更。讀者能讀取全部記錄，撤銷會阻止其後的請求，既有下載副本由讀者保管。

**給另一位 AI 的提示詞**

> 請在我自己的裝置上，使用 Slime 官方的 slime-recordings.mjs 產生一組新的 Ed25519 簽章金鑰。用新的私鑰檔名，由我在本機終端機輸入加密密碼。不要顯示、傳送或上傳密碼與私鑰。用 public 指令輸出公開 JWK。若我有站主權限並且明確要求加入此讀者，先重新讀取私人檔案庫的 slime.pub，再把這筆公鑰依 x 去重加入原陣列，保留其他成員；完成後讓我知道何時同步生效。若你只能對話，請提供本機操作指令並等我交付公鑰。

### 下載記錄與分析

```sh
node slime-recordings.mjs export --key reader.pem --out recordings.json
```

用 `--site https://你的網域` 指定其他部署，`--limit` 調整讀取上限。金鑰留在本機；CLI 為每一頁與單局 GET 分別簽署來源、路徑、查詢、讀者公鑰、時間與隨機 nonce。Worker 比對授權名單及簽章後，在 D1 以唯一鍵阻止重送。輸出檔含玩家操作資料，請存放在私人的資料夾。

English: Each reader generates an encrypted Ed25519 key locally and shares only their public JWK. The site owner registers or revokes readers in the private `slime.pub` JSON array. Self-hosted deployments load the array from `SLIME_RECORDING_READERS`. Sign each read with the local CLI and import its JSON export into the analysis page.

資料表：`recordings`、`recording_chunks`（`drizzle/0002_recordings.sql`，`db/schema.ts`）。Worker 首次呼叫也會 `CREATE TABLE IF NOT EXISTS` 相同結構，所以即使部署流程沒有套用遷移也能運作。

## 分析頁

1. 開啟正式站 `/recording-analysis`，或下載 `tools/recording-analysis/index.html` 後直接開啟。
2. 按「匯入 JSON」，選取簽章 CLI 下載的檔案或玩家在記錄頁匯出的 JSON。分析與匯出都在瀏覽器本機進行。
3. 內容：總覽、各版本彙總（局數、過關率、被吃／逾時／中止、終局體型與過關秒數中位數、操作頻率、移動與加速比例、主要操作方式）、各版本體型成長中位數曲線、八方向移動分布、可排序逐局表、單局體型＋方向／加速時間軸。
4. 匯出：逐局 CSV、100ms 取樣 CSV（size/eaten/剩餘秒/dx/dy/加速，適合模型或統計）、原始事件 CSV、JSON。

## 本機驗證

先執行 `npm run build` 和 `node scripts/check-recording-read-auth.mjs`。完整瀏覽器檢查需要 Node.js 22.13 以上、Python 的 Playwright 與 cryptography，以及 Chromium。開發伺服器只監聽 loopback，使用測試用 SQLite。以下測試公私鑰僅限本機開發，不用於正式站。

```sh
test_dir=$(mktemp -d)
export SLIME_TEST_KEY="$test_dir/reader.pem"
openssl genpkey -algorithm ED25519 -out "$SLIME_TEST_KEY"
export SLIME_RECORDING_READERS="[$(node tools/recording-analysis/client.mjs public --key "$SLIME_TEST_KEY")]"
node scripts/record-dev-server.mjs --port 4180 &
server_pid=$!
python3 scripts/check-recorder.py --base http://127.0.0.1:4180
python3 scripts/check-recording-analysis.py --base http://127.0.0.1:4180
kill "$server_pid"
rm -rf "$test_dir"
```

`check-recording-read-auth.mjs` 核對簽章、重送、撤銷、網址綁定與過期處理。`check-recorder.py` 執行四版桌機遊戲與手機觸控，透過簽章 GET 核對逐局事件。`check-recording-analysis.py` 核對本機記錄匯入、CSV／JSON 匯出與記錄頁匯出再匯入。若要選擇 Chromium 執行檔，設定 `CHROMIUM_PATH`。真機 iOS、Android 的傾斜與切到背景後補送，仍需實機驗證。
