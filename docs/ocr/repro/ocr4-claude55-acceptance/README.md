# OCR4 正式驗收批次：claude-55（v2.13、v2.22）

建立：2026-11-30（台灣時間）。狀態：**流程已凍結，尚未執行**。本頁和 [protocol.json](protocol.json) 在實跑前提交到 `test/ocr-test`，結果另以新 commit 追加，不改寫本流程。

## 使用者決定（2026-11-30）

- **範圍**：只驗 v2.13 與 v2.22；v2.20、v2.21 不在這次驗收範圍。見 [SPEC v1.2](../../SPEC.md)。
- **局數**：每個版本 30 局有效局，150 秒內過關 ≥15 局才算達標。
- **中止處理**：基礎設施錯誤（頁面崩潰、工具錯誤、誤判停止、未知）不計入分母，在該版本批末補跑。每個版本最多補跑 3 局，超過就整批作廢。原紀錄保留。
- **獨立核對**：Claude 執行，Codex 從同一個 commit 核對。

## 受測內容

| 項目 | 值 |
|---|---|
| 受測分支／commit | `ocr` @ `79c5197b0fd89a242d0f12510aa673ce5954d90a` |
| 策略 | claude-55（[ocr 分支紀錄](https://github.com/gg-dot1980/slime/blob/ocr/docs/ocr/repro/claude-55/README.md)） |
| 控制器 | `src/ocr-claude.html`，Git blob `6fd7faf1456703bc1287d44efbcb53bd69e338d7` |
| 遊戲 | v2.13 `src/game-v2.13.html`、v2.22 `src/game.html`，sha256 見 protocol.json；正式部署是否相同未核對 |
| 測試腳本 | `scripts/ocr-claude-batch.mjs`，sha256 `97eeb83a…` |
| 環境 | Linux 雲端工作區、Google Chrome for Testing 153.0.8010.12（Playwright 1.63.0）、Node 22.23.5、視窗 2560×1440、DPR 1、鍵盤操作、本機 preview 伺服器；是模擬桌機，不是實體硬體 |
| 順序 | v2.13、v2.22 交替，共 60 局 |
| 判定 | 以遊戲內時間和可見結算判定；150 秒內出現過關結算才是合格勝利；死亡和 150 秒截止都是有效失敗 |
| 隨機性 | 遊戲使用 Math.random，seed 未控制、未記錄 |

## 執行命令

見 protocol.json 的 `commands`。逐局原始紀錄只留私人環境，GitHub 只放無像素的逐局結果列與彙總。

## 結果（2026-11-30～12-01 執行，結果追加，流程未改）

| 版本 | 有效局 | 150 秒內過關 | 死亡 | 150 秒截止 | 基礎設施錯誤／補跑 | 門檻 ≥15 |
|---|---|---|---|---|---|---|
| v2.13 | 30 | **15** | 0 | 15 | 0／0 | 達標（剛好） |
| v2.22 | 30 | **12** | 6 | 12 | 0／0 | **未達標** |

**判定：未通過。** SPEC v1.2 要求兩個版本各自達標，v2.22 只有 12/30。v2.13 剛好在門檻上，不構成單獨發布的依據。逐局結果（無像素）見 [evidence.json](evidence.json)；逐局原始紀錄留在私人環境。

Codex 獨立核對：待執行。核對方式：從 `ocr` @ 79c5197 確認 protocol.json 列出的 hash，核對 evidence.json 逐局列與計數一致，必要時抽樣重跑幾局比對結果分布。不發布 /ocr4。
