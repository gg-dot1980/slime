# OCR 分組測試彙總

| 檔案 | 適用資料 |
| --- | --- |
| [Grow 早期桌機對照](grow-desktop.md) | Grow27 起的自然探索、恢復組、不同視野及固定種子，分表保留 |
| [Grow45](grow45.json) · [Grow46](grow46.json) | QHD 探索及 Grow46 獨立確認，保留兩遊戲版本的原分母 |
| [Grow47](grow47.json) · [Grow48](grow48.json) · [Grow49](grow49.json) | QHD 各四局探索；確認狀態另記 |
| [Grow49 近身威脅回放](grow49-close-threat-replay.md) | v2.22 原四局的 149 筆留存決策，含三個死局與勝局對照，新增自然開局 0 |
| [Claude 公開結果](claude-results.json) | 策略／遊戲／批次的原始彙總、執行速度、可用計時精度與限制 |
| [固定種子回放](replay-determinism.json) · [HUD 吞食推算校準](hud-calibration.json) | 2026-12-01 回放工具驗證（17 局逐幀一致）與玩家記錄檢查 3 的校準，說明見 [REPLAY.md](../REPLAY.md)；不計入勝率 |
| [歷代 OCR 及 OCR4 篩選](../LEGACY-TESTS.md) | OCR2 固定種子、OCR3 的 180 秒及 150 秒重算、OCR4 的多版本 A/B |

[Grow 與 Claude 的逐版解讀](../GROW-CLAUDE.md)說明哪些批次使用相同條件。Grow45–48 的 JSON 保留原公開彙總的位元內容。Grow49 從[封帳文件](https://github.com/gg-dot1980/slime/blob/0ec23d98966f04e88aa9c54ec1c5a409597669e9/docs/ocr/repro/grow-49-public/results/natural.md)擷取整組局數，Claude 彙整檔在各組標出固定來源。

Grow49 末段回放與後續離線檢查的研究提交可從[固定檢查點](https://github.com/gg-dot1980/slime/blob/844d417cbc5c69fa536a562e4552a2de6551d572/docs/ocr/GROW-CHECKPOINT.md)回讀。
