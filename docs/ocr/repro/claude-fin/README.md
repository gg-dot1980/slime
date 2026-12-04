# Claude Fin：Claude 系列終點（統一規則控制器）

2026-12-04（台灣時間）。分支 `ocr`。頁面 `/ocr-claude-fin`，來源 [src/ocr-claude-fin](../../../../src/ocr-claude-fin/README.md)，凍結資料見 [freeze.json](freeze.json)，彙總見 [results.json](results.json)。依使用者要求，Fin 是 Claude 系列的最後一版，之後不再新增 claude-NN 候選。

## 為什麼做 Fin

claude-1～108 的程式都集中在 `src/ocr-claude.html`，用 97 個 `runStrategy==='claude-NN'` 旗標，再加上「是不是 v2.22」「畫面寬是否 <700px」兩種分流疊在一起。同一個候選在桌機 v2.13 走 planGrow23（claude-55 的路徑），在桌機 v2.22 走 planHunt46 的桌機規則，在手機上又走另一組。使用者 12-04 指出，期待的是一套規則處理所有畫面和版本。

## 系列回顧（摘要）

| 階段 | 版本 | 做法 | 結果 |
|---|---|---|---|
| 自建規則 | 1～31 | 在同一頁累加食物、白點、圓弧估半徑、危險記憶、避牆 | 0 勝；拆解顯示瓶頸在決策 |
| 移植 Grow46 | 32～55 | 搬入 Grow46 規劃器，再只改 v2.22 | claude-49 首次兩版通過確認；claude-55 正式驗收 v2.13 15/30 通過、v2.22 12/30 未通過 |
| v2.22 後段存活 | 56～69 | 牆邊生成區、落單獵物、免疫後收尾、鎖定目標 | 桌機 v2.22 約 43～50% |
| 手機 | 70～108 | 截斷辨識、白點獵捕、決定性分支工具、真實時間 iPhone 成對、防包圍 | claude-100 真實時間 iPhone 死亡 10→3，過關 1/16 |

有效的改進幾乎都來自先找到死因或卡關原因再改（56、64、100）。靠猜測或調參數的候選大多無效。驗證方法最後收斂到「真實時間、跑滿 150 秒、同種子、死亡精確重播」。

## Fin 的規則

以 claude-103 為規則集（真實時間 iPhone 最好的一組；v2.22 上和 claude-100 逐幀相同），由 [derive.mjs](../../../../src/ocr-claude-fin/derive.mjs) 機械轉換：
1. 策略固定為 claude-103，常數化後只留下開著的 23 條規則（[rules.json](../../../../src/ocr-claude-fin/rules.json)），其餘實驗程式全部移除。控制器從 270 KB 降到 94 KB。
2. 「v2.22 路徑」和「小畫面（<700px）」兩種分流一律打開：每個版本、每種畫面都用 planHunt46 加上同一組規則。planGrow23（舊的 v2.13 桌機路徑）不再使用。
3. 只保留遊戲物理的版本差異：
   - v2.13 的 NPC 生成大小固定（最大 155）；v2.20 起隨玩家放大（×R/25）；v2.22 起上限 200。
   - 這只影響牆邊生成區的大小，以及只在有 200 上限時才有的「體型 186 以上免疫、收尾」。

| 規則 | 來源 | 作用 |
|---|---|---|
| pursuit | claude-41 | 模擬大型 NPC 會追玩家 |
| standoff、wallAware | 46、47 | 與較大的 NPC 保持距離；牆邊當危險區 |
| lateMeal | 49 | 體型 120 起食物價值 ×0.3，改追小地圖白點 |
| spawnWall、cap200 | 56 | 避開牆邊生成區；體型 200 的 NPC 在免疫前一律當危險 |
| isoLate、midGap | 58、60 | 體型 100～185 偏好落單獵物；70～99 要求更大的安全餘裕 |
| finish、inspect | 64、66 | 免疫後吃看得出大小的白點與食物，並主動去看大小不明的白點 |
| calm、commit | 68、69 | 沒有近身硬威脅時不做軟性避讓；鎖定目標、方向遲滯 |
| clipArc、bigSafe、softClip | 86、90、91 | 截斷 NPC 用弧線擬合判斷；體型 100 起截斷不吃；小的截斷身體改當軟危險 |
| whiteHunt、huntFix、huntGate、hunt92、hunt93、splitWhite | 87～94 | 小地圖白點獵捕：依抵達時間選目標、鎖定、相連白點拆開 |
| cruise99、crowd100 | 99、100 | 維持方向；大 NPC 聚集時提早離開 |

## 驗證

### 1. 與 claude-103 逐決策比對（決定性，iPhone 402×618）

claude 主控台頁以虛擬時鐘播放 claude-103。每次決策後，Fin 的決策函式用同一份畫面辨識、速度和時間自行決策（自己的記憶），比對方向。每版 3 個種子（70001～70003）、各 150 秒、各 1497 次決策。

| 版本 | 方向相同 | 說明 |
|---|---|---|
| v2.22 | 4491/4491（100%） | 完全相同 |
| v2.13 | 3632/4491（81%） | 差異只來自物理修正：claude-103 在 v2.13 也用 v2.22 的牆邊生成大小 |
| v2.13，Fin 改用 claude-103 的生成大小 | 4491/4491（100%） | 確認轉換本身沒有改變其他行為 |

所以 iPhone 上 Fin 就是 claude-103（v2.13 只差牆邊生成區的物理修正），claude-100／103 已有的真實時間結果直接適用。

### 2. 桌機 QHD 2250×1308：Fin 與 claude-103 同種子成對（真實時間）

這是 Fin 行為真正改變的地方：claude-103 在桌機走 claude-55／69 的桌機路徑，Fin 改走和手機相同的規則。種子 81001～81012，每版 6 對，跑到結算或 150 秒。

| 版本 | 策略 | 150 秒內過關 | 死亡 | 截止 | 吃 NPC 中位 |
|---|---|---|---|---|---|
| v2.22 | Fin | 3/6 | 2 | 1 | 13.5 |
| v2.22 | claude-103 | 3/6 | 1 | 2 | 12.5 |
| v2.13 | Fin | 2/6 | 0 | 4 | 20.0 |
| v2.13 | claude-103 | 5/6 | 0 | 1 | 17.5 |

- v2.22 兩者相當。Fin 的 2 次死亡兇手只大 1.18、1.22 倍（後段體型接近的 NPC），和手機上剩下的死因相同。
- v2.13 Fin 較差：同種子中 claude-103 過關、Fin 沒過關的有 3 對，反過來 0 對（雙尾符號檢定 p=0.25，樣本小）。Fin 吃更多 NPC，但每隻較小（NPC 成長中位 83.5 對 101.5）：手機的白點獵捕規則在桌機寬視野會去追太小的獵物，舊的 planGrow23 桌機路徑在這裡比較有效。
- 決策逾時丟棄：每局 0～1 次（每局 1382～1775 次決策），不影響結果。

### 3. 真實時間 iPhone（Fin，種子 60001～60006）

真實時間、iPhone 402×618、不經觸控橋、跑滿 150 秒，每版 6 局。參考值是同方法、同種子起點（60001～60016）的前一天結果。

| 版本 | 策略 | 局數 | 過關 | 死亡 | 最終體型中位 | 到 150 | 吃 NPC 中位 |
|---|---|---|---|---|---|---|---|
| v2.22 | Fin | 6 | 0 | 2 | 117 | 1 | 11.5 |
| v2.22 | claude-100（參考） | 16 | 1 | 3 | 130 | 6 | 14 |
| v2.13 | Fin | 6 | 0 | 0 | 108 | 0 | 14.5 |
| v2.13 | claude-103（參考） | 16 | 0 | 0 | 114.5 | 0 | 16.5 |

- 決策和 claude-103 相同，差異屬於真實時間的隨機變化（每局的時間點不同）；6 局分辨不出差異。
- v2.22 的 2 次死亡兇手大 1.66、1.78 倍。v2.13 一樣沒有死亡，也沒有一局到 150。
- 逾時丟棄 0 次。

## 結論

- Fin 做到了單一規則：一條決策路徑，版本差異只剩遊戲物理。
- 在使用者的主要環境（iPhone）上，Fin 等同 claude-103，也就是 Claude 系列真實時間最好的版本。
- 代價在桌機 v2.13：統一後 2/6，原分流版本 5/6。這是「一套規則」的真實成本，也說明手機和桌機最好的獵食方式不同。若之後要繼續，應找一條能隨視野大小自然調整的通用規則（例如依畫面可見範圍決定追獵的最小獵物大小），而不是加回版本分流。
- 目前所有 Claude 版本都還沒達到原始過關目標（每版真實過關率約 60%）。

## 重現

```bash
npm run build && npm run dev
# 1. 逐決策比對
PLAYWRIGHT_DIR=<dir> node src/ocr-claude-fin/check-shadow.mjs <私人>/shadow.json 3 150 iphone
SHADOW_SPAWN=v222 VERSIONS=v2.13 PLAYWRIGHT_DIR=<dir> node src/ocr-claude-fin/check-shadow.mjs <私人>/shadow-spawn.json 3 150 iphone
# 2. 桌機成對
OCR_GEOMETRY=qhd OBSERVE=1 SEED=81000 SEEDPAIR=1 REPLAY_DIR=<私人> STRATEGIES=fin,claude-103 FIN_URL=http://localhost:4173/ocr-claude-fin PLAYWRIGHT_DIR=<dir> node scripts/ocr-claude-batch.mjs http://localhost:4173/ocr-gui-design/claude/ <私人>/qhd.jsonl v2.22,v2.13 6 fin-qhd
# 3. iPhone（各版分開跑，種子才會對齊 60001～）
OCR_GEOMETRY=iphone NOBRIDGE=1 OBSERVE=1 SEED=60000 REPLAY_DIR=<私人> STRATEGY=fin FIN_URL=http://localhost:4173/ocr-claude-fin PLAYWRIGHT_DIR=<dir> node scripts/ocr-claude-batch.mjs http://localhost:4173/ocr-gui-design/claude/ <私人>/iphone.jsonl v2.22 6 fin-iphone
```

逐局原檔與重播紀錄只存私人資料夾，不上 GitHub。
