# 手機終盤吞食收益診斷

Grow76 的 v2.13 第 5 局於 150 遊戲秒截止，末次 HUD 體型為 196。這一局的畫面摘要不能還原結算前所有食物與獵物的位置。為測試終盤是否過度重視單一獵物，從 Grow76 凍結的 planner.js 改一個評分項目：以達到 200 尚需增加的體型限制預期吞食收益，並預留 HUD 四捨五入的 0.5。維持原有風險、輸入與可見資料來源。

合成視野中，體型 196、左側有 16 粒近食、右側有一隻較遠獵物時，父版向右，調整後向左。體型 48、90、125、150 的控制案例與父版逐欄相同。v2.22 達到免疫體型後即使用另一個終盤函式，這個修改只影響原路線規劃函式。此處交付實作差異與可重製測例。這項診斷的自然開局數為零。

```sh
p=docs/ocr/repro/grow-mobile-research/grow76/planner.js
d=docs/ocr/repro/grow76-mobile-finish-value
patch -o /tmp/grow76-finish-planner.js "$p" "$d/finish-value.patch"
node "$d/check.cjs" "$p" /tmp/grow76-finish-planner.js
```

22 組配對、44 個私有固定開局已完成，沒有一組改變勝負。v2.13 開發組兩者均 2/4，保留組均 0/6；v2.22 開發組與保留組均 0/6。20 組的軌跡指紋完全相同。此修改不進自然驗收。[逐次分組結果](paired-results.json)
