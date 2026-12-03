# Grow72 手機搖桿與加速複驗

在 v2.13、v2.22 的原版遊戲上，Grow72 的同一個規劃器可經雙指輸入驅動搖桿及加速，停止後兩指均已釋放。這次收據的正式自然對局為 **0 局**。收據使用歷史測試頁識別 `grow-74`，代表 Grow72 的雙版輸入轉接頁；這個編號沒有獨立策略成績，亦未發布為 Grow74 或 OCR4。

| 量測項目 | v2.13 | v2.22 |
|---|---:|---:|
| 頁內合成 PointerEvent 與停止釋放 | 通過 | 通過 |
| 瀏覽器可信雙觸點與停止釋放 | 通過 | 通過 |
| 測試方向 (0.6, −0.8) 的搖桿位移，CSS px | (24.18, −32.24) | (24.18, −32.24) |
| 加速／普通移動速度比 | 1.334 | 1.327 |

速度比來自短程小地圖位移量測。機制檢查另含只放開加速、取消觸點，以及兩個未全部完成的初版診斷。[環境、完整收據與校驗值](input-receipt.json)

## 從乾淨 checkout 重建

從本篇所在的 Git 提交開啟儲存庫，在根目錄執行以下命令。第一段只使用 Git 與 Python 標準函式庫。原版 Grow72 的另一筆提交固定為完整 SHA，兩個遊戲檔直接取本 checkout 的 `src/`。

```sh
set -eu
export REPRO="$PWD/docs/ocr/repro/grow-mobile-input-20261203"
export MOBILE_TOOLS="$REPRO/runner"
export REPRO_TMP="$(mktemp -d)"
export GROW72_COMMIT=7a9e8b458931d216695a0e96fe22b2ce0aad402f
git fetch --depth=1 origin "$GROW72_COMMIT"
git show "$GROW72_COMMIT:docs/ocr/repro/grow-mobile-research/grow72/ocr-grow72.html" > "$REPRO_TMP/original.html"
python3 "$REPRO/rebuild.py" --original "$REPRO_TMP/original.html" --output "$REPRO_TMP/build"
export CANDIDATE_HTML="$REPRO_TMP/build/staging.html"
export FROZEN_SHA256=555b67dc29bc227f6921cf1b532503fdc7d5781754b48949c7b7cf3a1c5514f3
```

重建程式驗 Grow72 原檔 SHA-256 `fb2dc27b5e65e660eb150575966969725ab296aba2c1624ddbd2ffaca077ec53`，擷取規劃器並將硬編的遊戲版號改為參數，再核對工具、輸入轉接頁與各研究規劃器的指紋。若位元組不一致會以非零結束。產生的 `baseline.js` SHA-256 為 `214bb965835d874e752c6340d6bff0f1fe59cae8d7ef816917be44122f62cb8f`。每次重建請使用空的輸出目錄。[原版 Grow72 提交](https://github.com/gg-dot1980/slime/tree/7a9e8b458931d216695a0e96fe22b2ce0aad402f/docs/ocr/repro/grow-mobile-research/grow72)

## 輸入驗證

本次環境為 Linux x86_64、Python 3.12.16、Playwright 1.62.0、Chrome Headless Shell 158.0.8127.91。若已取得相同執行檔，先將絕對路徑設為 `CHROMIUM_BIN`。若未指定，以下命令會安裝 Playwright 對應的 Chromium 並印出本機指紋；不同瀏覽器的觀察可另存一份收據。

```sh
python3 -m venv "$REPRO_TMP/venv"
. "$REPRO_TMP/venv/bin/activate"
python -m pip install playwright==1.62.0
if [ -z "${CHROMIUM_BIN:-}" ]; then
  python -m playwright install chromium
  export CHROMIUM_BIN="$(python -c 'from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()')"
fi
"$CHROMIUM_BIN" --version
sha256sum "$CHROMIUM_BIN"
python "$MOBILE_TOOLS/test_batch.py"
python "$MOBILE_TOOLS/run.py" preflight --candidate "$CANDIDATE_HTML" --sha256 "$FROZEN_SHA256" --game-root "$PWD/src" --chromium "$CHROMIUM_BIN"
python "$MOBILE_TOOLS/check-page.py" --candidate "$CANDIDATE_HTML" --sha256 "$FROZEN_SHA256" --game-root "$PWD/src" --chromium "$CHROMIUM_BIN"
python "$MOBILE_TOOLS/smoke.py" --src "$PWD/src" --chromium "$CHROMIUM_BIN" --private-log "$REPRO_TMP/input-diagnostic.jsonl"
```

預期 preflight 回傳 `starts: 0`、雙版就緒、直向外窗 402×753、畫布 CSS 與 backing 均為 384×467、DPR 1、兩個觸點。頁面診斷各版分別啟動兩次，核對頁內控制與瀏覽器可信輸入。smoke 各版啟動短程操作，核對任意角搖桿、加速及完整釋放；速度比隨開局及執行狀況變動。本機迴路由 Playwright 提供相同來源的原始遊戲，遊戲排名連線由測試路由隔離。操作診斷與自然對局分開計數。Ctrl+C 結束操作。

## 路線與成長研究

- 同一起點重播三條軌跡，核對真正碰撞的 NPC、各幀最小餘裕與 16 個固定方向的反例。[逐幀碰撞](collision-case.md)
- 體型 65 前的短程食物轉向，以及全圖追獵配合近距安全檢查，均已做同開局對照。重建會一併產生原固定時步介面的兩個研究規劃器。此處提供公開來源及不含私人成份的統計。[食物與獵物結果](food-and-prey.md) · [規劃程式](experiments)
- 正式 OCR4 驗收使用同一凍結策略、runner、可信觸控、遊戲時鐘及可見成功結算。v2.13、v2.22 須先各四局至少兩勝，再各十二局至少六勝。此轉接頁用於重建上述輸入收據。[Grow 接續索引](../../GROW-CHECKPOINT.md)
