# Grow79 桌機自然驗收

**桌機未達標。** 每版須完成 30 個有效局，其中至少 15 局在 150 遊戲秒內達到體型 200 並有可見成功結算。

| 版本 | 預留 | 有效 | 勝 | 死亡 | 截止 | 無效 | 中斷 |
|---|---:|---:|---:|---:|---:|---:|---:|
| v2.13 | 31 | 30 | 20 | 3 | 7 | 0 | 1 |
| v2.22 | 31 | 30 | 12 | 11 | 7 | 0 | 1 |

獨立核對程式從固定 Git 提交讀取原始逐局帳本，重算開局指紋、原生成績、可見結算、時限與分母，並核對每筆結果和 evidence.json。已核實 62 個不同原生開局。已開局但缺少終局的名額，按原登記列入中斷。

受測提交 `d768a20d744bc697f3bc1d8be2d30653e8759d5e`。登記提交 `5757280b7056c1bf7c9e3906b0ad9f73883b685f`。
[逐局證據](https://github.com/gg-dot1980/slime/tree/22ca179b81cf44a00f0bedeaf645cb254ed7ac4c/docs/ocr/repro/ocr4-grow79-qhd-20261204/) · [獨立重算結果](independent/crosscheck.json) · [核對程式](independent/crosscheck.py)

[手機 Grow80 探索獨立核對](https://github.com/gg-dot1980/slime/blob/2915b0b1e55cfbd7be4971becba596c3890d6646/docs/ocr/repro/grow80-mobile-natural-20261204/review/README.md)為 v2.13、v2.22 各 0/4，確認階段零開局。OCR4 正式發布仍待手機與桌機均達標。
