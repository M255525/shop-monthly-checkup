# 端對端測試：python tools/e2e_smc.py [截圖資料夾]
# 自己在 port 8942 起靜態伺服器（不佔用正式預覽的 8932）
# 範本產生的部分只驗標準配備；這個工具自己的功能測試加在「主功能」那段。
import sys, io, os, json, subprocess, time, urllib.request
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools', '_shots')
os.makedirs(SHOTS, exist_ok=True)
PORT = 8942
BASE = 'http://127.0.0.1:%d/' % PORT
fails = []
def ok(name, cond, extra=''):
    print(('✓ ' if cond else '✗ ') + name + (('  ' + str(extra)) if extra and not cond else ''))
    if not cond: fails.append(name)

srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(40):
    try: urllib.request.urlopen(BASE, timeout=1); break
    except Exception: time.sleep(.25)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1280, 'height': 900})
        # 擋掉訪客計數器，測試不灌「工具使用分析」的數字
        ctx.route('**/visitor-badge.laobi.icu/**', lambda r: r.abort())
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE); pg.wait_for_timeout(700)

        # ---------- 標準配備 ----------
        ok('首次造訪跳出警語', pg.locator('#modal.show').count() == 1 and '使用警語' in pg.inner_text('#modalBox'))
        pg.click('#modalBox [data-act=close]')
        ok('重新整理不再跳警語', (pg.reload(), pg.wait_for_timeout(500), pg.locator('#modal.show').count() == 0)[2])
        ok('沒有 JS 錯誤', not errs, errs)
        ok('頁面上看得到警語入口', pg.locator('.warn-line [data-act=warn]').count() == 1)
        ok('頁尾有創作者、手冊、計數器', '創作者' in pg.inner_text('.foot') and pg.locator('.foot a[href="manual.html"]').count() == 1 and pg.locator('.foot img[src*="page_id=m255525.shopmonthlycheckup"]').count() == 1)
        ok('跑馬燈存在且沒有關閉鈕', pg.locator('#marqueeBar #marqueeTrack').count() == 1 and pg.locator('#marqueeBar button').count() == 0)
        css = pg.evaluate("Array.from(document.styleSheets).map(s=>{try{return Array.from(s.cssRules).map(r=>r.cssText).join('\\n')}catch(e){return ''}}).join('\\n')")
        ok('跑馬燈滑鼠移入暫停', 'paused' in css and '#marqueeBar:hover' in css)
        ok('[hidden] 有 !important', '[hidden] { display: none !important; }' in css)

        pg.click('[data-act=settings]')
        ok('⚙ 常用設定是收合式', pg.locator('#modalBox details.set-sec').count() >= 3 and pg.locator('#modalBox details.set-sec[open]').count() == 0)
        ok('設定裡沒有跑馬燈開關', '跑馬燈' not in pg.inner_text('#modalBox'))
        pg.click('#modalBox details[data-sec=about] > summary')
        about = pg.inner_text('#modalBox details[data-sec=about]')
        ok('關於本工具集中五項入口', all(k in about for k in ('創作者', '操作手冊', '使用警語', '加入主畫面', '訪客數')), about)
        pg.click('[data-act=close]'); pg.click('[data-act=settings]')
        ok('記住展開狀態', pg.locator('#modalBox details[data-sec=about][open]').count() == 1)
        pg.click('#modalBox details[data-sec=view] > summary'); pg.click('[data-fontsize=xl]')
        ok('大字', pg.evaluate("document.documentElement.dataset.fsize") == 'xl')
        pg.click('[data-fontsize=m]'); pg.click('[data-act=close]')

        # ---------- 主功能：每月記帳 ----------
        ok('預設在記帳分頁', pg.locator('#panel-book:not([hidden])').count() == 1)
        ok('黑板摘要 5 格', pg.locator('#board .chalk').count() == 5)
        ok('預設範例 6 個月', pg.locator('#mstrip .mchip').count() == 6)
        ok('預設看最後一個月', '2026 年 8 月' in pg.inner_text('#board'))
        q = pg.locator('[data-m=rev]'); q.fill(''); q.type('500000')
        ok('輸入時焦點還在', pg.evaluate("document.activeElement.dataset.m") == 'rev')
        ok('改營業額即時更新黑板', '50 萬' in pg.inner_text('#board'), pg.inner_text('#board'))
        ok('本月小結即時更新', pg.evaluate("SMC.checkup(_tool.S,_tool.V.cur).m.profit.toLocaleString('en-US')") in pg.inner_text('#mSum'))
        pg.fill('[data-m=cust]', ''); pg.press('[data-m=cust]', 'Tab')
        ok('空白欄位整理回 0', pg.input_value('[data-m=cust]') == '0')
        pg.fill('[data-m=cust]', '2100')
        pg.fill('[data-m=note]', '颱風休一天')
        ok('備註', pg.evaluate("_tool.S.months[5].note") == '颱風休一天')
        pg.click('[data-act=addMonth]')
        ok('新增下個月', pg.locator('#mstrip .mchip').count() == 7 and pg.input_value('[data-ym="1"]') == '2026-09')
        ok('新月份帶上個月固定費用', pg.input_value('[data-m=rent]') == '55000' and pg.input_value('[data-m=rev]') == '0')
        pg.fill('[data-ym="1"]', '2026-08'); pg.dispatch_event('[data-ym="1"]', 'change')
        ok('重複月份擋下', pg.evaluate("_tool.S.months[6].ym") == '2026-09')
        pg.click('[data-act=delMonth]'); pg.click('[data-act=delYes]')
        ok('刪除月份', pg.locator('#mstrip .mchip').count() == 6)
        pg.click('#mstrip [data-sel="2"]')
        ok('切換月份', pg.input_value('[data-ym="1"]') == '2026-05' and '5 月' in pg.inner_text('#board'))
        pg.select_option('[data-s=type]', 'retail'); pg.wait_for_timeout(150)
        ok('換店型座位數欄消失、進貨成本改名', pg.locator('[data-s=seats]').count() == 0 and '進貨成本' in pg.inner_text('#panel-book'))
        pg.select_option('[data-s=type]', 'food'); pg.wait_for_timeout(150)
        pg.fill('[data-p=rev]', '460000')
        ok('改預估', pg.evaluate("_tool.S.plan.rev") == 460000 and '預估客單價' in pg.inner_text('#planSum'))
        # 貼上匯入
        pg.fill('#pasteRows', '月份\t營業額\t來客數\t食材成本\t員工薪資\t租金\n2026/9\t380000\t2000\t140000\t100000\t55000\n115年10月\t390000\t2050\t143000\t100000\t55000')
        pg.click('[data-act=importRows]')
        ok('貼上匯入 2 個月', pg.locator('#mstrip .mchip').count() == 8 and '匯入 2 個月' in pg.inner_text('#importMsg'), pg.inner_text('#importMsg'))
        ok('民國年月份', pg.evaluate("_tool.S.months[7].ym") == '2026-10')
        with pg.expect_download() as dl: pg.click('[data-act=exportCsv]')
        cp = os.path.join(SHOTS, 'out.csv'); dl.value.save_as(cp)
        ok('CSV', '2026-10' in open(cp, encoding='utf-8-sig').read() and '損益兩平營業額' in open(cp, encoding='utf-8-sig').read())
        pg.click('[data-preset=tea]'); pg.wait_for_timeout(200)
        ok('套用範例', '青禾手搖飲' in pg.inner_text('#board') and pg.locator('#mstrip .mchip').count() == 4)
        pg.reload(); pg.wait_for_timeout(400)
        ok('重新整理後資料還在', '青禾手搖飲' in pg.inner_text('#board'))

        # ---------- 本月健檢 ----------
        pg.click('[data-preset=brunch]'); pg.wait_for_timeout(150)
        pg.click('[data-tab=check]')
        ok('六個燈號', pg.locator('#panel-check .gauge').count() == 6)
        ok('食材比紅燈', pg.locator('#panel-check .gauge.lv-bad').filter(has_text='食材／進貨比').count() == 1)
        ok('對照預估表 7 列', pg.locator('#panel-check table.cmp').first.locator('tbody tr').count() == 7)
        ok('損益兩平條', pg.locator('.bebar .beline').count() == 1 and '還差' in pg.inner_text('#panel-check'))
        ok('回本推估不出來', '推估不出回本時間' in pg.inner_text('#panel-check'))
        ok('診斷有連續上升與工具連結', '連續 5 個月上升' in pg.inner_text('.dx') and pg.locator('.dx a[href*="staff-shift-planner"]').count() == 1)
        ok('錢去哪了', pg.locator('#panel-check .flow i').count() >= 7)
        pg.click('#panel-check [data-sel="0"]')
        ok('健檢切月份', '2026 年 3 月' in pg.inner_text('.receipt'))
        pg.click('#panel-check [data-sel="5"]')
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
        pg.click('[data-act=aiReport]')
        ok('沒金鑰時提示去設定', '還沒有設定 AI 金鑰' in pg.inner_text('#aiOut'))
        pg.click('[data-act=aiCopy]'); pg.wait_for_timeout(200)
        clip = pg.evaluate('navigator.clipboard.readText()')
        ok('提示詞含數字與禁止事項', '不要更改' in clip and '402,000' in clip and '模仿' in clip and '食材比連續' in clip, clip[:200])
        pg.click('[data-act=aiPaste]')
        pg.fill('#aiPasteBox', '好的：\n```json\n{"summary":"<b>本月</b>食材比偏高","actions":[{"what":"盤點損耗","how":"每天記報廢","check":"食材比"},{"how":"沒標題"}],"ask":"進貨能不能開發票？"}\n```')
        pg.click('[data-act=aiPasteApply]'); pg.wait_for_timeout(200)
        ok('貼回 AI 月報', '本月食材比偏高' in pg.inner_text('.aiout') and pg.locator('.aiout ol li').count() == 1 and pg.locator('.aiout b').filter(has_text='本月').count() == 0)
        pg.click('[data-act=copyMd]'); pg.wait_for_timeout(200)
        md = pg.evaluate('navigator.clipboard.readText()')
        ok('複製 Markdown 含 AI 月報', md.startswith('# 巷口早午餐') and 'AI 月報' in md)
        pg.emulate_media(media='print')
        ok('列印只印健檢頁', pg.evaluate("getComputedStyle(document.getElementById('panel-check')).display") == 'block' and pg.evaluate("getComputedStyle(document.getElementById('panel-book')).display") == 'none')
        pg.emulate_media(media='screen')

        # ---------- 趨勢 ----------
        pg.click('[data-tab=trend]')
        ok('三張圖', pg.locator('#panel-trend svg.chart').count() == 2 and pg.locator('.stacks .stk').count() == 6)
        ok('燈號表 6 列', pg.locator('#panel-trend table.heat tbody tr').count() == 6)
        pg.click('#panel-trend [data-sel="1"]')
        ok('點月份跳到健檢', pg.locator('#panel-check:not([hidden])').count() == 1 and '2026 年 4 月' in pg.inner_text('.receipt'))

        # ---------- 燈號門檻 ----------
        pg.click('[data-act=settings]')
        if pg.locator('#modalBox details[data-sec=th][open]').count() == 0: pg.click('#modalBox details[data-sec=th] > summary')
        pg.fill('[data-th="cogsPct.0"]', '38')
        ok('改門檻即時改燈號', pg.evaluate("SMC.thresholds('food',_tool.S.th).cogsPct[0]") == 38 and pg.locator('#panel-check .gauge.lv-good').filter(has_text='食材／進貨比').count() == 1)
        pg.click('[data-act=thReset]')
        ok('恢復預設門檻', pg.evaluate("_tool.S.th.food") is None)
        pg.click('#modalBox [data-act=close]')

        # 備份還原
        pg.click('[data-act=settings]')
        if pg.locator('#modalBox details[data-sec=data][open]').count() == 0: pg.click('#modalBox details[data-sec=data] > summary')
        with pg.expect_download() as dl: pg.click('[data-act=backup]')
        path = os.path.join(SHOTS, 'backup.json'); dl.value.save_as(path)
        j = json.load(open(path, encoding='utf-8'))
        ok('備份檔格式', j.get('app') == 'shop-monthly-checkup' and len(j['state']['months']) == 6 and j['state']['shop']['name'].startswith('巷口'))
        pg.click('[data-act=wipe]'); pg.click('[data-act=wipeYes]')
        pg.click('[data-tab=book]'); pg.click('[data-preset=select]'); pg.wait_for_timeout(150)
        ok('換成別的範例', '白鷺選物' in pg.inner_text('#board'))
        pg.click('[data-act=settings]')
        if pg.locator('#modalBox details[data-sec=data][open]').count() == 0: pg.click('#modalBox details[data-sec=data] > summary')
        pg.set_input_files('#restoreFile', path); pg.wait_for_timeout(300)
        ok('從備份還原', '巷口早午餐' in pg.inner_text('#board'))
        pg.click('[data-tab=book]'); pg.click('[data-act=blank]'); pg.wait_for_timeout(150)
        ok('空白開始', pg.evaluate("_tool.S.months.length") == 1 and '還沒有填營業額' in (pg.click('[data-tab=check]'), pg.inner_text('.dx'))[1])
        pg.click('[data-tab=book]'); pg.click('[data-preset=brunch]'); pg.click('[data-tab=check]')

        # ---------- AI 設定 ----------
        pg.click('[data-act=settings]')
        if pg.locator('#modalBox details[data-sec=ai][open]').count() == 0: pg.click('#modalBox details[data-sec=ai] > summary')
        ok('AI 設定有 7 家', pg.locator('#aiProv option').count() == 7)
        pg.fill('#aiKey', 'sample-value-123')
        ok('金鑰只存本機', 'sample-value-123' in (pg.evaluate("localStorage.getItem('smc.ai')") or ''))
        pg.select_option('#aiProv', 'custom'); pg.wait_for_timeout(200)
        ok('切到自訂端點會出現網址欄', pg.locator('#aiBase').count() == 1)
        pg.click('[data-ai-clear]'); pg.click('#modalBox [data-act=close]')
        ok('Gemini 舊模型自動換新', pg.evaluate("TOOL_AI.geminiModelFix('gemini-2.0-flash')") != 'gemini-2.0-flash')

        # ---------- PWA、手冊、列印 ----------
        pg.wait_for_timeout(800)
        ok('service worker 已註冊', pg.evaluate("navigator.serviceWorker.getRegistration().then(r=>!!r)"))
        mf = json.loads(urllib.request.urlopen(BASE + 'manifest.json').read().decode('utf-8'))
        ok('manifest 圖示', len(mf.get('icons', [])) == 3 and all(os.path.exists(os.path.join(ROOT, i['src'])) for i in mf['icons']))
        sw = open(os.path.join(ROOT, 'service-worker.js'), encoding='utf-8').read()
        ok('SW 只刪自己前綴的快取', "k.indexOf(CACHE_NAME.replace(" in sw)
        pg.emulate_media(media='print')
        ok('列印有浮水印', pg.evaluate("getComputedStyle(document.getElementById('pdfWatermark')).display") == 'flex')
        pg.emulate_media(media='screen')
        mp = ctx.new_page(); mp.goto(BASE + 'manual.html')
        ok('手冊有完整版創作者資料', mp.locator('#creator .mk-creator').count() == 1 and len(mp.inner_text('#creator')) > 400)
        ok('手冊有手冊計數器', mp.locator('img[src*="m255525.shopmonthlycheckup.manual"]').count() == 1)
        mp.close()

        # ---------- 手機寬度 ----------
        pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(200)
        ok('390px 不橫向捲動', pg.evaluate("document.documentElement.scrollWidth <= 391"))
        pg.screenshot(path=os.path.join(SHOTS, 'mobile.png'), full_page=True)
        pg.set_viewport_size({'width': 1280, 'height': 900}); pg.screenshot(path=os.path.join(SHOTS, 'desktop.png'), full_page=True)
        ok('全程沒有 JS 錯誤', not errs, errs)
        b.close()
finally:
    srv.terminate()

print('\n' + ('全部通過' if not fails else '失敗 %d 項：%s' % (len(fails), '、'.join(fails))))
sys.exit(1 if fails else 0)
