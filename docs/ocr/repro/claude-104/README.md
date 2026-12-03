# claude-104：截斷身體沿用小地圖點的大小（決定性 iPhone，無效）

2026-12-03（台灣時間）。分支 `ocr`。凍結來源見 [freeze.json](freeze.json)，數據見 [exploration.json](exploration.json)。

C38.mem104 (small view, v2.22 and v2.13 via claude-103's port): minimap white dots outside the untrusted edge band are tracked with their dot size (rEst x1.058, cap 114 -> 200) and world velocity for 2.5 s and carried by prediction; a clipped non-red on-screen body within max(120, size) + 100 px/s of drift of a sized track gets that size (mem104), and the planner judges it by upper = size x1.15, lower = size x0.85 (edible if upper x1.08 <= player). Otherwise claude-103.

## 結果（決定性 iPhone v2.22，種子 72001～72010，和 claude-100 同種子）

記住的大小中位數偏大 1.27 倍，配到的獵物仍是中性；另外 5% 配錯成大 1.8 倍以上的 NPC（危險）。10 局結果和 claude-100 完全相同。

沒有做真實時間評比。
