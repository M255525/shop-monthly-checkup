// node tools/test_engine.mjs
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../data.js');
let n = 0, bad = 0;
const near = (a, b, e = 1e-6) => a === b || Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
function eq(name, got, want){ n++; const ok = typeof want === 'number' ? near(got, want) : JSON.stringify(got) === JSON.stringify(want); if(!ok){ bad++; console.log('✗', name, '\n  得到', got, '\n  應為', want); } }
function ok(name, cond, extra){ n++; if(!cond){ bad++; console.log('✗', name, extra === undefined ? '' : extra); } }

// ── 單月指標手算 ──
const shop = {type:'food', ping:10, seats:20, invest:600000};
const R = {ym:'2026-05', rev:300000, cust:1500, days:25, cogs:105000, labor:60000, owner:30000, rent:36000, util:15000, mkt:6000, fee:9000, other:9000};
let m = M.metrics(R, shop);
eq('總成本', m.cost, 270000);
eq('淨利', m.profit, 30000);
eq('淨利率', m.margin, 10);
eq('客單價', m.ticket, 200);
eq('日均營業額', m.dailyRev, 12000);
eq('日均來客', m.dailyCust, 60);
eq('月坪效', m.perPing, 30000);
eq('翻桌率', m.turns, 3);
eq('食材比', m.cogsPct, 35);
eq('人事比含老闆', m.laborPct, 30);
eq('租金比', m.rentPct, 12);
eq('水電比', m.utilPct, 5);
eq('主要成本比', m.primePct, 65);
eq('抽成比', m.feePct, 3);
eq('固定成本', m.fixed, 156000);
eq('變動成本率', m.varRate, 0.38);
eq('損益兩平', m.be, 156000 / 0.62);
eq('安全邊際', m.safety, (300000 - 156000 / 0.62) / 300000 * 100);
eq('不含老闆薪水的淨利', m.profitNoOwner, 60000);
ok('零售沒有翻桌率', !isFinite(M.metrics(R, {type:'retail', ping:10, seats:20}).turns));
ok('坪數 0 沒有坪效', !isFinite(M.metrics(R, {type:'food', ping:0}).perPing));

// ── 燈號 ──
let ls = M.lights(m, shop);
const L = Object.fromEntries(ls.map(l => [l.k, l.lv]));
eq('燈號：剛好 35% 綠', L.cogsPct, 'good');
eq('燈號：主要成本 65% 黃', L.primePct, 'warn');
eq('燈號：淨利率 10% 綠', L.margin, 'good');
eq('健檢分數', M.score(ls), Math.round(11 / 12 * 100));
const mt2 = M.metrics({...R, cogs:125000}, shop);   // 41.67%
eq('食材 41.7% 紅', M.lights(mt2, shop).find(l => l.k === 'cogsPct').lv, 'bad');
eq('淨利率負 紅', M.lights(M.metrics({...R, rent:80000}, shop), shop).find(l => l.k === 'margin').lv, 'bad');
eq('零售進貨 60% 綠', M.lights(M.metrics({...R, cogs:180000}, {type:'retail'}), {type:'retail'}).find(l => l.k === 'cogsPct').lv, 'good');
// 自訂門檻覆寫
const over = M.normTh({food:{cogsPct:[30, 33]}});
eq('覆寫門檻', M.thresholds('food', over).cogsPct, [30, 33]);
eq('覆寫後 35% 紅', M.lights(m, shop, over).find(l => l.k === 'cogsPct').lv, 'bad');
eq('黃燈比綠燈嚴會被修正', M.normTh({food:{cogsPct:[35, 30]}}).food.cogsPct, [35, 35]);
eq('越高越好的黃燈界線', M.normTh({food:{margin:[10, 20]}}).food.margin, [10, 10]);
ok('亂填門檻被丟掉', !M.normTh({food:{cogsPct:['a', 3]}, xx:{}}).food);
ok('沒營業額時燈號 none', M.lights(M.metrics({ym:'2026-01'}, shop), shop).every(l => l.lv === 'none'));
ok('沒營業額時分數 NaN', isNaN(M.score(M.lights(M.metrics({ym:'2026-01'}, shop), shop))));

// ── 正規化 ──
eq('月份補 0', M.normYm('2026-3'), '2026-03');
eq('月份錯誤', M.normYm('2026-13'), '');
eq('下個月跨年', M.nextYm('2026-12'), '2027-01');
eq('月份差', M.ymDiff('2025-11', '2026-02'), 3);
let nr = M.normRec({rev:'', cust:-5, days:0, cogs:'abc'}, false);
eq('空白營業額 0', nr.rev, 0);
eq('負來客 0', nr.cust, 0);
eq('天數至少 1', nr.days, 1);
eq('預設天數', M.normRec({}).days, 26);
let ms = M.normMonths([{ym:'2026-05', rev:1}, {ym:'2026-03', rev:2}, {ym:'2026-05', rev:3}, {ym:'bad'}]);
eq('月份去重排序', ms.map(x => x.ym + ':' + x.rev), ['2026-03:2', '2026-05:3']);
eq('店型錯誤用餐飲', M.normShop({type:'xx'}).type, 'food');
ok('空狀態可正規化', M.normState(null).months.length === 0);

// ── 對照預估 ──
const plan = {rev:400000, cust:2000, days:25, cogs:132000, labor:70000, owner:30000, rent:36000, util:15000, mkt:6000, fee:12000, other:9000};
let pv = M.vsPlan(m, M.metrics(plan, shop));
eq('營業額達成率', pv[0].ratio, 75);
eq('營業額達成 75% 紅', pv[0].lv, 'bad');
eq('來客達成', pv[1].ratio, 75);
eq('客單價達成', pv[2].ratio, 100);
eq('食材比對照（35 vs 33）黃', pv[3].lv, 'warn');
ok('沒填預估不對照', M.vsPlan(m, M.metrics({}, shop)) === null);

// ── 跨月與回本 ──
const st = {shop, plan, months:[
  {...R, ym:'2026-01', cogs:96000, profit:0},
  {...R, ym:'2026-02', cogs:99000},
  {...R, ym:'2026-03', cogs:102000},
  {...R, ym:'2026-04', cogs:104000},
  {...R, ym:'2026-05', cust:1300, rev:286000}
]};
let ser = M.series(st);
let tr = M.trend(ser, 4);
eq('上月比較：來客', tr.mom.cust, (1300 - 1500) / 1500 * 100);
eq('上月比較：營業額', tr.mom.rev, (286000 - 300000) / 300000 * 100);
ok('客單價上升', tr.mom.ticket > 0);
eq('食材比連續上升月數', tr.cogsUp, 4);
const profits = ser.map(x => x.profit);
eq('累計淨利', tr.cum, profits.reduce((a, b) => a + b, 0));
eq('近三月平均淨利', tr.avg3.profit, (profits[2] + profits[3] + profits[4]) / 3);
let pb = M.payback(600000, tr);
eq('回本進度', pb.pct, tr.cum / 600000 * 100);
eq('還要幾個月', pb.months, Math.ceil((600000 - tr.cum) / tr.avg3.profit));
ok('沒投資金額不算回本', M.payback(0, tr) === null);
eq('已回本', M.payback(10, tr).months, 0);
// 跳月不比上月、找去年同月
const st2 = {shop, plan, months:[{...R, ym:'2025-05'}, {...R, ym:'2026-03'}, {...R, ym:'2026-05'}]};
let tr2 = M.trend(M.series(st2), 2);
ok('跳月不算上月比較', tr2.mom === null);
ok('有去年同月', tr2.yoy && tr2.yoy.rec.ym === '2025-05');
eq('連續虧損', M.trend(M.series({shop, months:[{...R, ym:'2026-01', rent:200000}, {...R, ym:'2026-02', rent:200000}, {...R, ym:'2026-03', rent:200000}]}), 2).lossRun, 3);

// ── 診斷 ──
function keys(s, i){ return M.diagnose(s, i).map(d => d.key); }
let dx = keys(st, 4);
ok('來客少了但客單價升', dx.includes('custDrop'), dx);
ok('食材比連續上升', dx.includes('cogsUp'), dx);
ok('營業額低於預估', dx.includes('plan'), dx);
ok('診斷由壞到好排序', (() => { const o = {bad:0, warn:1, info:2, good:3}; const d = M.diagnose(st, 4); return d.every((x, i) => i === 0 || o[d[i - 1].lv] <= o[x.lv]); })());
const loss = {shop, months:[{...R, ym:'2026-01', rev:200000}]};
dx = keys(loss);
ok('虧損', dx.includes('loss') && dx.includes('be'), dx);
const beD = M.diagnose(loss).find(d => d.key === 'be');
ok('損益兩平說明有每天多賣', /平均每個營業日多/.test(beD.why) && /位客人/.test(beD.why), beD.why);
ok('診斷附工具連結', M.diagnose({shop, months:[{...R, ym:'2026-01', labor:110000}]}).find(d => d.key === 'labor').tools.some(t => t.id === 'staff-shift-planner'));
const good = {shop:{type:'food'}, months:[{ym:'2026-01', rev:500000, cust:2500, days:26, cogs:150000, labor:120000, owner:0, rent:50000, util:20000, mkt:5000, fee:5000, other:5000}]};
dx = keys(good);
ok('全部綠燈', dx.includes('allok') && !M.diagnose(good).some(d => d.lv === 'bad' || d.lv === 'warn'), dx);
ok('變動成本超過營業額', keys({shop, months:[{ym:'2026-01', rev:1000, cogs:900, fee:200}]}).includes('be') && M.diagnose({shop, months:[{ym:'2026-01', rev:1000, cogs:900, fee:200}]}).find(d => d.key === 'be').title.includes('超過'));
ok('沒營業額只提醒', keys({shop, months:[{ym:'2026-01'}]}).join() === 'norev');
ok('沒資料空陣列', M.diagnose({}).length === 0);
ok('平台抽成高', keys({shop, months:[{...R, ym:'2026-01', fee:30000}]}).includes('fee'));
ok('回本達成', keys({shop:{...shop, invest:10000}, months:[{...R, ym:'2026-01'}]}).includes('payback'));
const ck = M.checkup(st, 4);
ok('checkup 結構', ck.ym === '2026-05' && ck.lights.length === 6 && ck.vs.length === 7 && ck.dx.length > 0 && ck.payback);
ok('沒資料 checkup null', M.checkup({}) === null);

// ── 匯入 ──
let pr = M.parseRows('月份\t營業額\t來客數\t食材成本\t員工薪資\t租金\n2026/1\t300,000\t1500\t105000\t60000\t36000\n115年2月\t280000\t1400\t98000\t60000\t36000\n合計\t1\t1');
eq('貼上：兩列', pr.rows.length, 2);
eq('貼上：跳過', pr.skipped, 1);
eq('貼上：斜線月份', pr.rows[0].ym, '2026-01');
eq('貼上：民國年', pr.rows[1].ym, '2026-02');
eq('貼上：千分位', pr.rows[0].rev, 300000);
eq('貼上：欄位對應', [pr.rows[0].cogs, pr.rows[0].labor, pr.rows[0].rent], [105000, 60000, 36000]);
pr = M.parseRows('2026-03,100,10,26,40,30,0,20,5,1,2,3');
eq('沒有標題照預設順序', [pr.rows[0].rev, pr.rows[0].cust, pr.rows[0].days, pr.rows[0].other], [100, 10, 26, 3]);
const csv = M.toCsv(st);
pr = M.parseRows(csv);
eq('匯出再匯入', pr.rows.map(r => r.rev), st.months.map(r => r.rev));
eq('匯出再匯入老闆薪水', pr.rows[0].owner, 30000);
eq('匯出標題', csv.split('\n')[0].split(',')[0], '月份');

// ── AI 清理 ──
let ai = M.cleanAiReport({summary:'<b>好</b>' + 'x'.repeat(600), actions:[{what:'少排一個人', how:'離峰', check:'人事比'}, {how:'沒有 what'}, 1, 2, 3, 4, 5], ask:'問'});
eq('AI 摘要截字去標籤', ai.summary.length, 400);
ok('AI 摘要沒有角括號', !/[<>]/.test(ai.summary));
eq('AI 行動只收有 what 的', ai.actions.length, 1);
ok('AI 空物件', M.cleanAiReport(null).actions.length === 0);

// ── 範例 ──
for(const [k, p] of Object.entries(M.PRESETS)){
  const s = M.normState(p.state);
  ok('範例 ' + k + ' 有月份', s.months.length >= 4);
  ok('範例 ' + k + ' 虛構', /虛構/.test(s.shop.name));
  ok('範例 ' + k + ' 有預估', s.plan.rev > 0);
  ok('範例 ' + k + ' 有診斷', M.diagnose(s).length > 0);
}
ok('早午餐：食材比連續上升', keys(M.PRESETS.brunch.state).includes('cogsUp'), keys(M.PRESETS.brunch.state));
ok('手搖飲：人事比紅', M.checkup(M.PRESETS.tea.state).lights.find(l => l.k === 'laborPct').lv === 'bad');
ok('選物：租金比紅', M.checkup(M.PRESETS.select.state).lights.find(l => l.k === 'rentPct').lv === 'bad');
ok('空白範本', M.blank().months.length === 1);

// ── 亂數 ──
for(let i = 0; i < 2000; i++){
  const rnd = () => Math.random() < 0.08 ? '' : Math.random() * 500000;
  const months = Array.from({length:1 + Math.floor(Math.random() * 8)}, (_, j) => ({ym:'2026-' + (j + 1), rev:rnd(), cust:Math.random() * 3000, days:Math.random() * 40, cogs:rnd(), labor:rnd(), owner:rnd(), rent:rnd(), util:rnd(), mkt:rnd(), fee:rnd(), other:rnd()}));
  const s = {shop:{type:['food', 'drink', 'retail', 'service'][i % 4], ping:Math.random() * 30, seats:Math.random() * 40, invest:Math.random() * 3e6}, plan:months[0], months};
  const c = M.checkup(s);
  ok('亂數 #' + i + ' 淨利有限', isFinite(c.m.profit), s);
  ok('亂數 #' + i + ' 淨利＝營業額−成本', near(c.m.profit, c.m.rec.rev - c.m.cost));
  ok('亂數 #' + i + ' 燈號合法', c.lights.every(l => ['good', 'warn', 'bad', 'none'].includes(l.lv)));
  ok('亂數 #' + i + ' 有診斷', c.dx.length > 0 && c.dx.every(d => d.title && !/NaN|undefined/.test(d.title + d.why)), c.dx);
}

console.log((bad ? '✗ ' : '✓ ') + (n - bad) + '/' + n + ' 通過');
process.exit(bad ? 1 : 0);
