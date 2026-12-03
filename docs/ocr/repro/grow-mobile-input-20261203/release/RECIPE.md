# 手機候選凍結與網站整合

以下以 Grow74 為路徑示例。先在儲存庫根目錄設定公開工具路徑。

```sh
export MOBILE_INPUT_TOOLS="$PWD/docs/ocr/repro/grow-mobile-input-20261203"
```

1. 在公開研究分支核對下一版可用編號、目前 HEAD、父版、已占用的手機批次與當前遊戲來源。凍結的 HTML、公開依賴及文案置於 `docs/ocr/repro/grow-mobile-research/grow74`。各分支其他實驗產物依當前工作流程交付。本次工具提交的正式自然開局數為 0。
2. 確定要測的策略及公開的事前假說，準備 UTF-8 JSON 物件，字串欄位為 `title`、`parent`、`hypothesis`、`playerObservation`、`upstreamObservation`、`criterion`、`changes`、`localEvidence`。各自填入有來源的正例與反例、實際來源及版本、既有結果的時鐘和分母。尚缺資料可具體說明。請先核對公共版本未包含私人種子、玩家識別、原始影片或手動擷取的逐局資料。
3. 若兩版選用不同方法，兩個 JS 都須實作 `createController(edition)`，以獨立詞法作用域串接，再依原生 UI 已核對的版本選擇。輸入是可見畫布、HUD、吞食提示及時間。方向和加速交由同一輸入器。使用單一策略檔則傳 `--factory public-planner.js` 取代 `--editions`。

```sh
python "$MOBILE_INPUT_TOOLS/release/freeze.py" --number 74 \
  --editions "$PUBLIC_JS_V213" "$PUBLIC_JS_V222" \
  --parent-dir "$PUBLIC_CHECKOUT/docs/ocr/repro/grow-mobile-research" \
  --game-src "$PUBLIC_CHECKOUT/src" --research "$PUBLIC_RESEARCH_JSON" \
  --chromium "$CHROMIUM_BIN"
```

產出 `ocr-grow74.html`、`planner.js`、需要時的分版來源、`verify/`、`freeze.json`、`README.md`、`CHECKPOINT.md`。工具優先從同一提交的 `release/templates/` 複製本版時限適配器，其他正式 runner 檔來自 `grow-mobile-input-20261203/runner/`，再記下該版實體內容指紋。它在暫存目錄完成建置與校驗後才安裝整個目錄，已有目錄則先讀取其 freeze。候選 SHA-256 是獨立 HTML 的位元組指紋；Git 提交在凍結後才存在，必須由另一提交或索引引用。

4. 跑 `verify/test_batch.py`、重新建置 HTML 並 `cmp`，再依 `verify/README.md` 核對兩版原始檔與前置檢查。提交前在短 `docs/ocr/GROW-CHECKPOINT.md` 加一筆版本、候選 SHA、名額狀態、README 與唯一下一步，保留其他團隊／版本的既有內容。在 `GROW-VERSIONS.md` 依現有格式登記。回讀遠端完整提交及 frozen 路徑/雜湊；獨立驗證者從該提交重新取得候選並執行公開操作測試。將 `MOBILE_TOOLS` 指向 release 裡的 `verify`，使用 `pip install -r "$MOBILE_TOOLS/requirements.txt"` 取得凍結的 Python 依賴；`check-freeze.py --game-src "$PUBLIC_CHECKOUT/src"` 會逐檔校驗並重建 HTML。
5. 部署研究選單時，從當下 Sites 原始碼的正式 checkout（可能與此測試基準不同）執行下列修改。工具比對已知程式碼，遇到上游差異時保留現行版本並人工合併。新增的研究選單記錄以不可變 commit 連回來源；有獨立報告提交時另傳 `--report-ref`。對原 `/ocr-all` 的其他 Grow/Claude 版本，仍採用其已登錄的策略名稱和流程。

```sh
python "$MOBILE_INPUT_TOOLS/release/integrate-site.py" --site "$SITE_CHECKOUT" \
  --release-dir "$PUBLIC_CHECKOUT/docs/ocr/repro/grow-mobile-research/grow74" \
  --source-ref "$FROZEN_GIT_COMMIT" --note "$VERIFIED_PUBLIC_SUMMARY"
(cd "$SITE_CHECKOUT" && node scripts/build.mjs)
```

預期 `/ocr-grow` 可前往 `/ocr-all?release=grow-74`，目錄中的 `strategyValue` 為 `grow-74`，實際 `/ocr-all/grow74` 與凍結 HTML 位元組相同。實際角色須能在兩版都開始移動、加速、停止、回中。以頂層選單觀察開始後維持「執行中」，遊戲回報結束時正確結束。獨立版本的 iframe 會抓取 `/v2.13?ocr-practice=1` 或 `/v2.22?ocr-practice=1`，原始遊戲 bytes 不變，HTTP 回應加上 `Content-Security-Policy: connect-src 'none'`，防止實戰練習送榜。網站普通遊戲及既有版本照原途徑載入。驗證命令為 `python "$MOBILE_TOOLS/check-hosted.py" --origin "$SITE_ORIGIN" --chromium "$CHROMIUM_BIN"`，該命令先核對原始碼及禁止排名連線的回應標頭，再開兩局短暫的操作測試。

6. 正式探索、確認與正式路由分開。兩個階段均保留既定每版 4 局及 12 局名額、原始遊戲、同一輸入與判定、時限、可見終局及規格要求的獨立覆核；desktop/mobile 分別驗證。研究整合不會建立 `/ocr4`。舊版 worker 對陌生路徑回傳一般遊戲 HTTP 200，故只看狀態碼不能驗證發布。正式條件及授權皆已成立後，若所選正式入口為本候選，可在 worker 的 GUI 路由分支之前把 `/ocr4`（及斜線別名）明確映射到 `serveGui(request, '/ocr-all/grow74', '/ocr-all')`。若是合併桌機／手機頁面，使用已驗證的正式分流，手機端仍指向同一凍結控制器。同步更新 `/ocr` 的正式索引，發布後從索引與直接網址比對實際 iframe、兩版來源、HTML 雜湊／入口及操作，記錄部署版本與時間。

傳入 `--evidence` 可將已審閱的公開診斷及驗證檔以原檔名一起凍結。`--research` 的摘要固定存成 `research-summary.json`。新版頁面、橋接及 trusted touch 有提前 150 ms 的追蹤放手機制；在 release 的 verify 目錄執行 `node test-expiry.cjs` 與 `python3 test-expiry.py --chromium "$CHROMIUM_BIN"` 可測量。歷史輸入收據和小數秒 regression 使用各自對應的固定版本。
