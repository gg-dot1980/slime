# 彩點生存實驗場 · 正式站發行分支

從原色史萊姆競技場 Sites **v285** 建置。包含四個遊戲版本、官方玩法示範影片、排行榜、OCR 系列與兩個 Fin 控制器，以及可自行啟用的操作紀錄與錄影。此分支可重建排除原站專屬網域驗證檔的 v285 公開 Worker；Cloudflare 副本站另有名稱、網域與營運者設定。

[![部署到我的 Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fgg-dot1980%2Fslime%2Ftree%2Fpublish)

## 部署到自己的帳戶

1. 按上方按鈕，登入 Cloudflare 並連結自己的 GitHub 或 GitLab。選擇新儲存庫與 Worker 名稱。請依 [LICENSE](LICENSE) 使用自己的產品名稱與儲存庫名。
2. 同意在自己的帳戶建立 D1 與 R2。帳戶需可使用 Workers、D1、R2，首次使用 R2 可能需要先啟用服務。保留精靈偵測到的建置指令 `npm run build` 與部署指令 `npm run deploy`。
3. 完成後打開自己的 Worker 網址。首頁直接遊玩，`/demo` 播放影片，`/ocr` 選策略。排行榜從空白開始。首次部署會初始化資料庫，後續部署只套用新 migration。

遊戲預設顯示「彩點生存實驗場」，可在 [deploy/profile.json](deploy/profile.json) 設定副本名稱。正式站來源、發布對照與檔案雜湊見[版本紀錄](docs/RELEASES.md)。

### 啟用玩家操作紀錄

副本站若要開放 `/record`，請在自己副本的 `wrangler.jsonc` → `vars` 填妥以下四個公開營運資訊，再發布。這樣後續從 Git 部署時也會沿用。未填時仍可玩遊戲、看 Demo 與使用 OCR，記錄頁及記錄 API 回應 503。開放前請確認畫面的保存期間與用途適用於自己的站。

| 變數 | 內容 |
|---|---|
| `OPERATOR_EMAIL` | 處理玩家請求的電子信箱 |
| `OPERATOR_REGION` | 實際處理地區，如 Taiwan |
| `PUBLICATION_REPO` | 自己用來發表已授權對局的 GitHub 儲存庫完整網址 |
| `PLAYER_POLICY_URL` | 自己的 HTTPS 玩家資料政策網址 |

需要授權讀取原始紀錄時，將自己管理的 Ed25519 讀者名單設為 Worker **secret** `SLIME_RECORDING_READERS`。以空陣列撤銷全部讀者。請使用 Cloudflare 的加密 Secret 欄位，僅在私人環境管理名單。不要將任何金鑰提交至 Git 或填入前端設定。站主正式站的資料、影片錄製桶和讀者授權不會複製過來。套件內的 MP4 是公開玩法示範。

### 本機使用

需 Node.js 22.13 以上。從乾淨目錄執行：

```sh
git clone --single-branch --branch publish https://github.com/gg-dot1980/slime.git chromatic-field-lab
cd chromatic-field-lab
npm ci
npm run dev
```

打開 Wrangler 顯示的本地網址。開發模式會建置 Worker，並套用本機 D1 migrations；本機 D1、R2 留在 `.wrangler/`。驗證指令如下。

```sh
npm run build
npm run verify
npx wrangler deploy --dry-run
```

手動部署時，先登入自己的 Cloudflare 帳戶、建立 D1 與 R2，將 `wrangler.jsonc` 的示例資料庫 ID、資源名稱替換為自己的，再執行 `npm run deploy`。一鍵部署精靈會處理資源綁定。已有資料庫的站主應先核對 migration 歷史；這套首次初始化流程適用於全新資料庫。

## 入口

| 路徑 | 內容 |
|---|---|
| `/`、`/v2.13`、`/v2.20`、`/v2.21`、`/v2.22` | 正式遊戲，首頁 v2.22 |
| `/demo`、`/demo/slime-demo-v2.mp4` | 玩法頁與可分段播放的 MP4 |
| `/ocr`、`/ocr-all`、`/ocr-best` | 索引、策略控制台與成績 |
| `/ocr-grow-fin`、`/ocr-claude-fin` | 獨立 Fin 控制器 |
| `/ocr-grow`、`/ocr-claude`、`/ocr1`、`/ocr2`、`/ocr3`、`/ocr-test` | 研究控制器與歷史系列 |
| `/release`、`/controller.html` | 遊戲版本說明與控制頁 |
| `/record`、`/recording-analysis` | 經同意的玩家記錄、回放與分析 |

資料庫綁定為 `DB`，影片物件儲存綁定為 `BUCKET`，Demo 靜態檔綁定為 `ASSETS`。七張應用資料表為 `devices`、`runs`、`daily_scores`、`daily_version_scores`、`recordings`、`recording_chunks`、`recording_read_nonces`。Wrangler 另行追蹤已套用的 migration。程式碼與素材授權見 [LICENSE](LICENSE)、[第三方聲明](THIRD_PARTY_NOTICES.md)；[原站玩家政策](PLAYER-DATA.md)保留作為來源紀錄。
