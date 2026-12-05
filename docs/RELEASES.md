# 正式網站版本與 Git 來源

目前基準為 Sites **v285**，2026-12-04 16:05（Asia/Taipei）正式發布成功。整站 Sites 原始碼 commit 為 `12c96343c01dac88017d34ff57dd59b78b19a6f0`。Sites 的整站來源庫與公開 GitHub 儲存庫有各自的 commit。「v285」是網站發布版號；「v2.22」、「Grow55」、「Claude108」依序是遊戲、Grow 原生控制器及 Claude 原生控制器的版本標示。

[正式網站](https://slime.gameson.cc/) · [正式 OCR 索引](https://slime.gameson.cc/ocr) · [publish 提交紀錄](https://github.com/gg-dot1980/slime/commits/publish/) · [Sites v1～v285 版本與來源 SHA 對照](sites-versions.json)

## 近期 Sites 紀錄

| 版本 | Sites 來源 SHA（縮寫） | 來源變更 |
|---|---|---|
| v285 | `12c96343c01d` | 修正 Claude 選單、歷史與排行榜時間順序。101 個可選版本按首次公開時間排列，總控台預設 Fin。 |
| v284 | `dc8ff5115c67` | 更新 OCR 策略研究目錄資料。 |
| v283 | `9842b1f6d265` | 整合策略時間表、每系列預設、成績分類，以及 Claude 歷史控制器。 |
| v282 | `66bf45c16c8d` | OCR 索引前兩項依序為 Grow Fin、Claude Fin，保留開新分頁。 |
| v281 | `2cba27ac0e32` | 加入 Claude Fin 獨立頁面、路由與建置。 |
| v280 | `3c0b8476167c` | 更新 Claude 控制器、研究目錄與索引。 |
| v279 | `dbf3bc29e174` | 更新 Grow Fin 獨立頁。 |

完整 JSON 列出 Sites 儲存的版本與對應來源；儲存一版與成功對外部署是兩個步驟。該檔不包含部署憑證與環境設定。

## 公開 GitHub 對應來源

| 組件 | 查核用 commit |
|---|---|
| GitHub main 基礎、既有授權 | [777380d6](https://github.com/gg-dot1980/slime/commit/777380d6dcfc33e524ec1e2cde97d91e627c998d) |
| 正式遊戲版本與 Demo 頁及影片 | [test/demo 快照 db57cf91](https://github.com/gg-dot1980/slime/tree/db57cf913880a5293d38e519bd69997f24f5c45d) |
| Grow Fin 來源 | [92ce067b](https://github.com/gg-dot1980/slime/tree/92ce067b6ff5ac41b5ff56186cc8135cb39acf12/src/ocr-grow-fin) |
| Claude108 與 Claude Fin 來源 | [2c394228](https://github.com/gg-dot1980/slime/tree/2c394228b1c07c70214e22c75bb2b86bc7ef3088/src) |
| OCR 索引 | [8491195a](https://github.com/gg-dot1980/slime/commit/8491195ae9b07049a4532b1311d9381130c8db77) |
| 控制台與排行榜排序修正 | [62dc7ef2](https://github.com/gg-dot1980/slime/commit/62dc7ef2c3c1c31903ed18225e9ee8c44a7a76b1) |
| 錄製授權開發歷史 | [9221a3cd](https://github.com/gg-dot1980/slime/commit/9221a3cdd2401a9c29e1cabbca066db7c2842cce) |

各研究版另保留其[凍結路徑與雜湊](../src/ocr-gui-design/research.json)以及[首次公開 commit 與時間](../src/ocr-best-engines/release-times.json)。重現某次副本請使用該次 publish commit 的完整 SHA。

## 建置比對

`npm run build` 會先產生移除原站專屬 Google 網域驗證檔與路由的公開 Worker `dist/server/index.js`，再生成部署至 Cloudflare 的版本。可用 `sha256sum dist/server/index.js media/slime-demo-v2.mp4` 比對。

| 檔案 | v285 SHA-256 |
|---|---|
| Sites v285 整站 Worker（原站比對用） | `3e13c9a159172a621adc505cfa1923c54593ad2e4086869508b78cf53a929257` |
| 公開 Worker（可自行重建） | `3e85ad8cda52691d21b70a97633d48d8b77cfec6ab7dad307df62cd26cbb924a` |
| Demo MP4 | `fd3b6be8d86cc633d1f632e8be9efb060bba77aa7f782f67c8bcb85b6be57ceb` |

Cloudflare 版本沿用同一份遊戲、控制器與影片，將 MP4 改存靜態資產，沿用原本的分段回應。副本使用自己的品牌、Sitemap 網域和錄製營運者設定；公開發行包排除原站 Google 所有權驗證檔與路由。正式站原本在授權讀取時建立的 nonce 表，也由第 4 份 migration 在新 D1 初始化時建立。
