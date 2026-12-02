# shop-monthly-checkup — 開店後月度健檢

開店後每月填營收、客數、成本，自動算客單價、坪效、食材比、人事比、租金比，用紅黃綠燈對照開店前的預估，找出哪裡出問題（2026-12-02 由 tool-scaffold 建立骨架）

- 純靜態：`index.html`（CSS）＋`data.js`（計算引擎 `window.SMC`，node 可 require）＋`app.js`（畫面）＋`watermark.js`（`TOOL_WATERMARK` 馬克老師浮水印，列印用）＋`manual.html`＋PWA。
- 本機預覽 port **8932**（`.claude/launch.json` 的 `shop-monthly-checkup`）。visitor-badge `m255525.shopmonthlycheckup`（手冊 `.manual`）。
- 尚未上線。上線後在這裡記網址與日期；改版要升 `service-worker.js` 的 `CACHE_NAME` 再 push。

## 規則
- （待補）計算規則、資料來源與查證日期、自訂門檻。改了 `data.js` 跑 `node tools/test_engine.mjs`。

## 架構
- localStorage 前綴 `smc.`：`state`、`tab`、`fold`、`fsize`、`warnSeen`、`marquee`。
- 輸入只呼叫 `refresh()`，不重繪表單（焦點才不會跑掉）；欄位 change 時**只有數值真的被修正才重繪**，否則會吃掉使用者的下一次點擊。
- 備份 JSON `app:'shop-monthly-checkup'`。測試掛鉤 `window._tool`。
- 畫風：（待設計）範本配色 `forest` 只是起點；姊妹作的畫面要明顯不同。圖示由 `tools/make_icons.py` 產生。

## AI（BYOK）
- `ai.js`：7 家 `callLLM`＋`geminiModelFix` 複製自 `政府補助認證產生器/shop-opening-checklist/ai.js`（正本改了這裡也要改）。金鑰存 `smc.ai`，只在這台瀏覽器。⚙「🤖 AI 設定」。
- 原則：AI 只做解說與文字，數字與判斷一律由 `data.js` 規則決定；每個 AI 功能都要有「📋 複製提示詞」（沒金鑰也能用）。

## 標準配備
跑馬燈（工作區公告 GAS，滑鼠移入暫停，不可關）、⚙ 常用設定（收合式：資料／顯示／關於本工具）、首訪警語＋頁面入口、`manual.html#creator` 完整版（改 `tools/manual_body.html` 後跑 `python tools/build_manual.py`，創作者區塊從賞鳥地圖範本複製）、PWA、訪客計數器、列印浮水印。

## 測試
- `node tools/test_engine.mjs`：（待補手算案例）＋亂數。
- `python tools/e2e_smc.py [截圖資料夾]`（Playwright，自己在 port 8942 起伺服器）：標準配備（警語、跑馬燈、收合設定、關於本工具、大字、備份還原、SW、manifest、手冊創作者、列印浮水印、390px）＋主功能。
