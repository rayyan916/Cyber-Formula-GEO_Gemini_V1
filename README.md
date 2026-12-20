# 高智能方程式 Geo（Formula Geo · 8 車 × 3 賽道完整版）

整合 **8 部傳奇賽車** 與 **3 條港日實景 3D 賽道** 的跨平台響應式賽車遊戲，支援手機橫向觸控搖桿與桌面鍵盤操作，可直接部署至 GitHub Pages。

## 收錄賽車（共 8 部）

| # | 賽車名稱 | 車隊 / 車號 | 類型 | 專屬系統 |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Super Asurada 01** | SUGO / NO. 30 | 全能型 | 升壓渦、三段駕駛模式 |
| 2 | **Superion GTR** | AOI / NO. 05 | 極速型 | 升壓渦、三段駕駛模式 |
| 3 | **Stealth Jaguar Z-7** | AOI ZIP / NO. 09 | 靈活型 | 升壓渦、三段駕駛模式 |
| 4 | **新阿斯拉達 AKF-0** (`Nu_Asurada_AKF_0.glb`) | SUGO ASURADA / NO. 01 | 螺旋升壓型 | 升壓渦 + **二段螺旋升壓**、可動前翼 |
| 5 | **凰呀 AN-21** (`Ogre_AN_21.glb`) | AOI ZIP / NO. 00 | 極限螺旋型 | 升壓渦 + **二段螺旋升壓**、四管推進器 |
| 6 | **伊修薩克 007** (`Issuxark_007.glb`) | UNION SAVIOR / NO. 07 | 德系精準型 | 升壓渦、雙六角推進器、AeroWing 氣動變形 |
| 7 | **Zenith Asurada AKF-0/G** (`Zenith_Asurada_AKF_S0G.glb`) | SUGO ASURADA / NO. 01 | 巔峰螺旋型 | 升壓渦 + **二段螺旋升壓**、可動前翼 |
| 8 | **鳳・凰呀 AA-1** (`Hou_Ogre_AA1.glb`) | AOI ZIP FORMULA / NO. AA-1 | 鳳翼螺旋型 | 升壓渦 + **二段螺旋升壓**、六輪轉向、四管推進器 |

## 收錄賽道（共 3 條）

1. **香港島北街道賽道**（7.25 km · 環狀賽 · 日間維多利亞港海濱街道）
2. **日本東京首都高速公路賽**（14.01 km · 環狀賽 · 20:00 雨後夜景，含彩虹大橋、東京鐵塔、東京港海底隧道等 12 大地標）
3. **日本箱根山路賽**（12.39 km · 單程爬坡賽 · 清晨微霧，國道 1 號由箱根湯本 96m 攀升至最高點 874m 再下抵蘆之湖 723m，遠眺富士山）

## 部署至 GitHub Pages

1. 解壓此檔案包，將所有檔案（包括 `index.html`、`.nojekyll` 及 5 個 `.glb` 模型檔）上傳至 GitHub Repository 根目錄。
2. 於 Repository 的 **Settings → Pages** 選擇 `Deploy from a branch`（`main` / `root`）。
3. 開啟 GitHub Pages 網址即可於手機或電腦瀏覽器暢玩（GLB 賽車模型需透過 HTTP/HTTPS 伺服器載入，本機測試可執行 `python3 -m http.server 8080`）。

## 重新建置與測試

```bash
npm install
npm run build
npm test
```
