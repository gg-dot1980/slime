# Grow61 手機近身避險

Grow61 從 Grow60 的固定手機研究版本接續。以原版 v2.13 與 v2.22 遊戲、402×753 外窗、384×467 畫布、DPR 1、原生搖桿與第二觸點加速測試。遊戲與候選雜湊、環境版本、固定名額及 runner 見 [freeze.json](freeze.json)。本版只供手機研究。

## 策略

玩家結算紀錄顯示，新比對的 17 場死亡有 13 場終局體型低於 70。較早的影片也曾見玩家持續加速時遭大型史萊姆近身吞食。GitHub 的 Claude 玩家分析另顯示，限時勝局轉向幅度平均較小。這些觀察用來選擇回放檢查的情境，不能單獨推論轉向造成死亡。 [Claude 玩家分析與計畫](https://github.com/gg-dot1980/slime/blob/e2a159c2db512884875f75f0873394aafcdc4354/docs/ocr/NEXT-PLAN-CLAUDE.md)。

Grow60 的 86 對相鄰逃生決策中有 21 對轉向至少 90°。照原安全指標重算，沒有一對能維持前一方向且保住所有安全指標。個別片段可見，已在撤退時，原策略仍可能為了增加遠端淨空而選中前 0.6 秒預測接觸的路線。

Grow61 在 v2.22、體型 40–74、手機幾何與強制撤退同時成立時重檢此情形。若當前仍有空隙而原路線將在 0.6 秒內進入預測接觸範圍，從既有路線挑選 1.6 秒淨空大於 14、到 2.2 秒的每個模擬步均有間隙、符合牆界且牆成本不升高的路線。優先最大化近端淨空，條件不足時保留原選擇。v2.13 沿用原策略，供同一測試流程的回歸對照。

## 回放與實跑

沿用一局 Grow60 v2.22 診斷的原畫面觀測與前一決策。1,488/1,488 筆重現原策略，其中 92 筆處於體型 40–74 且正在逃生。Grow61 改選 2 次，前 0.6 秒預測最小間隙分別由 −52.47 到 +48.35、由 −31.51 到 +16.85。兩筆的牆成本及預測補食和總成長相同。其餘 1,486 筆決策輸出一致。這是固定輸入下的替代路線預測。13 個固定案例另覆蓋成功改選、起點重疊、無退路、靠牆、過期畫面、手機幾何與遊戲版本。 [驗證輸出](validation.json)。

從乾淨的倉庫根目錄執行。前兩個命令核對策略與手機操作，第三個命令啟動固定探索。環境變數 `BROWSER_BIN` 指向凍結的 Chromium，`MOBILE_BATCH_DIR` 依[手機搖桿指南](../../grow-mobile-joystick/README.md)指向本候選的私人批次目錄。

```bash
grow_dir=docs/ocr/repro/grow-mobile-research
candidate="$grow_dir/grow61/ocr-grow61.html"
candidate_sha=$(sha256sum "$candidate" | cut -d' ' -f1)
node "$grow_dir/grow61/test-escape.cjs" "$grow_dir/grow60/ocr-grow60.html" "$candidate"
python3 "$grow_dir/grow61/run-escape.py" preflight --candidate "$candidate" --sha256 "$candidate_sha" --game-root src --chromium "$BROWSER_BIN"
python3 "$grow_dir/grow61/run-escape.py" run --candidate "$candidate" --sha256 "$candidate_sha" --game-root src --chromium "$BROWSER_BIN" --state-dir "$MOBILE_BATCH_DIR"
```

加入相同 SHA 的私人診斷 JSONL 作為 Node 指令的第三個參數即可重跑回放。實跑使用凍結的 Grow60 runner，額外記錄 Grow61 實際採用新退路的次數。探索雙版各 4 局，每版均有 4 個有效結果且至少 2 勝才另開獨立確認。遊戲隨機種子未固定。
