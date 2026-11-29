# Grow58 手機近牆偵察研究

凍結條件見 [freeze.json](freeze.json)，三局同畫面路徑回放與凍結時的測試分母見 [validation.json](validation.json)。完整候選在 [ocr-grow58.html](ocr-grow58.html)。這個版本僅供研究。

當窄畫布上缺少可追獵物時，先驗證能否以安全的向內路線為下一個遭遇留下空間。範圍限於觸控手機 384×467，HUD 體型 70–105，距最近單一牆面小於 8 個原生小地圖像素。原版若已朝內、正在逃生或有可食身體，就沿用原決策。其餘情形限於同一偵察目標或同為無目標時選路，要求向內第一步、投影終點離牆距離較佳，原有安全間隙、風險、靠牆扣分、目標進展與捕食收益的比較均通過。路徑預測可驗證改向，實際收益由自然對局計算。

在此目錄執行兩項免開局檢查：

```sh
node public-check.cjs ../grow57/ocr-grow57.html ocr-grow58.html
node check-telemetry.cjs
```

自然手機對局使用本目錄附的 [runner](runner/validation.md) 與兩個原版遊戲。依共用手機流程先執行 preflight，再以相同 hash 依序執行探索。只有兩版探索都有效完成 4 局且各至少 2 勝，才各另開 12 個獨立名額確認。
