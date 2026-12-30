# shop-monthly-checkup — 開店後月度健檢

開店後每月填營收、客數、成本，自動算客單價、坪效、食材比、人事比、租金比，用紅黃綠燈對照開店前的預估，找出哪裡出問題（2026-12-02 由 tool-scaffold 建立骨架）

- 純靜態：`index.html`（CSS）＋`data.js`（計算引擎 `window.SMC`，node 可 require）＋`app.js`（畫面）＋`watermark.js`（`TOOL_WATERMARK` 馬克老師浮水印，列印用）＋`manual.html`＋PWA。
- 本機預覽 port **8932**（`.claude/launch.json` 的 `shop-monthly-checkup`）。visitor-badge `m255525.shopmonthlycheckup`（手冊 `.manual`）。
- **2026-12-02 已上線** <https://m255525.github.io/shop-monthly-checkup/>（`publish.mjs`：建 repo＋push → 開 Pages → 補 master 部署規則 → workflow_dispatch）。程式牆 `REPO_META`、github-dashboard、AI 工具導航已登記。改版後升 `service-worker.js` 的 `CACHE_NAME` 再 push。

## 規則（`data.js`，改了跑 `node tools/test_engine.mjs`）
- 每月一筆 `{ym, rev, cust, days, cogs, labor, owner, rent, util, mkt, fee, other, note}`；開店前預估 `plan` 用同格式（沒 ym）。同月份去重、排序、最多 60 個月。
- 指標：客單價、日均、月坪效（÷坪數）、翻桌率（只有餐飲：來客 ÷（座位×天數））、各項 ÷ 營業額；**人事比含老闆薪水**；主要成本比＝食材／進貨＋人事。
- 淨利＝營業額 − 8 項成本。變動成本＝cogs＋fee，其他是固定成本；損益兩平＝固定 ÷（1 − 變動率），變動率 ≥1 → `Infinity`（到不了）。
- 燈號門檻 `TH`（4 店型 × 6 指標，**自訂一般經驗值，不是法規或官方統計**），⚙「🚦 燈號門檻」可覆寫目前店型 → `S.th`，黃燈界線比綠燈還嚴時 `normTh` 會改成跟綠燈一樣。健檢分數＝綠 2、黃 1、紅 0 換成 0～100。
- 對照預估：營業額／來客／客單價看達成率（≥100 綠、≥85 黃）；比率看多幾個百分點（+1 內綠、+4 內黃）。
- 跨月：上月只比「連續月份」、去年同月往前找 12 個月；近 3 月平均；食材比連續上升月數；連續虧損月數；回本＝累計淨利 ÷ 開辦投資，剩餘 ÷ 近 3 月平均淨利（≤0 → Infinity）。
- `diagnose()` 規則（`RULE`：抽成 8%、行銷 8%、來客跌 10%）依 bad→warn→info→good 排序，每條附 `why`／`todo`／同作者工具連結（`TOOLS`）。
- 匯入 `parseRows`：tab 或逗號、標題列依 `ALIAS` 對欄（每欄只對第一個，**含 比/率/%/兩平/客單 的計算欄不收**，否則匯出檔再匯入「損益兩平營業額」會蓋掉營業額）；月份支援 2026/3、115年3月。`toCsv` 匯出可再匯入。
- 3 個虛構範例：巷口早午餐（食材比連續上升）、青禾手搖飲（人事比紅）、白鷺選物（租金比紅、連續虧損）。

## 架構
- localStorage 前綴 `smc.`：`state`、`cur`（目前月份 index）、`tab`、`fold`、`fsize`、`warnSeen`、`marquee`、`ai`。
- state＝`{shop, plan, months, th, aiNote}`，一律經 `normState`（備份還原也走它）。欄位 `data-s`（店）、`data-p`（預估）、`data-m`（目前月份）、`data-ym`、`data-th`。
- 輸入只呼叫 `refresh()`（重繪黑板、小結、月份列、健檢與趨勢分頁，這些沒有輸入框）；只有換店型、新增／刪除／改月份、匯入才 `redrawBook()`。change 時**只有數值真的被修正才動**。
- 分頁：📒 每月記帳／🩺 本月健檢（**列印只印這頁**，🖨 會先切過去）／📈 趨勢（SVG 營業額 vs 損益兩平 vs 預估、淨利＋累計、成本結構堆疊、每月燈號表，點月份跳健檢）／說明。手機上 SVG 最小 34rem 可橫捲。
- 備份 JSON `app:'shop-monthly-checkup'`。測試掛鉤 `window._tool`。
- 畫風：店門口黑板（木框墨綠黑板＝頂部摘要，粉筆字）＋收銀小票（鋸齒下緣 mask）＋牛皮紙櫃檯底；墨綠 `--main:#26443A`、橘粉筆 `--accent:#D2691E`。圖示 `tools/make_icons.py` 程式自繪（黑板＋三色燈＋折線＋小票）。

## AI（BYOK）
- `ai.js`：7 家 `callLLM`＋`geminiModelFix` 複製自 `政府補助認證產生器/shop-opening-checklist/ai.js`（正本改了這裡也要改）。金鑰存 `smc.ai`，只在這台瀏覽器。⚙「🤖 AI 設定」。
- AI 月報：`aiPrompt` 只放 `factsText`（規則算好的數字與診斷），要 JSON `{summary, actions[≤3]{what,how,check}, ask}`，`cleanAiReport` 去標籤截字；結果存 `S.aiNote`（綁月份，換月份不顯示）。可貼回（`aiPaste`）。
- 原則：AI 只做解說與文字，數字與判斷一律由 `data.js` 規則決定；每個 AI 功能都要有「📋 複製提示詞」（沒金鑰也能用）。

## 標準配備
跑馬燈（工作區公告 GAS，滑鼠移入暫停，不可關）、⚙ 常用設定（收合式：資料／顯示／關於本工具）、首訪警語＋頁面入口、`manual.html#creator` 完整版（改 `tools/manual_body.html` 後跑 `python tools/build_manual.py`，創作者區塊從賞鳥地圖範本複製）、PWA、訪客計數器、列印浮水印。

## 測試
- `node tools/test_engine.mjs`：單月指標手算、燈號與門檻覆寫、正規化、對照預估、跨月／回本、診斷、匯入匯出、AI 清理、範例、2000 組亂數（共 8110 項）。
- `python tools/e2e_smc.py [截圖資料夾]`（Playwright，自己在 port 8942 起伺服器）：標準配備（警語、跑馬燈、收合設定、關於本工具、大字、備份還原、SW、manifest、手冊創作者、列印浮水印、390px）＋主功能（記帳、新增／刪除／重複月份、換店型、貼上匯入、CSV、健檢燈號與診斷、AI 貼回、Markdown、列印只印健檢、趨勢、門檻覆寫、空白開始；共 68 項）。

## AI 備援
**AI 備援共用檔 `ai-backup.js`**（2026-12-30 加，正本在 `小工具/tool-scaffold/template/`，改正本後跑 `node ai-backup-sync.mjs --write`，不要直接改這份）：攔截送往 6 家 AI 官方網址的請求——停用的舊模型名稱自動換新、額度用完／忙碌／下架時換同一家其他模型（Gemini 都有免費額度的全試，其他家只往更便宜的換）、失敗時丟出中文原因與處理方法；要在其他程式之前載入。
