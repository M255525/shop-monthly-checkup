/* 開店後月度健檢：計算引擎（瀏覽器 window.SMC，node 可 require）
   純函式、不碰 DOM。改了這支檔案跑 node tools/test_engine.mjs
   燈號門檻是自訂的一般經驗值（不是法規、不是官方統計），使用者可在 ⚙ 覆寫。 */
(function(root){
'use strict';

function num(v, d){ if(v === '' || v == null) return d; v = Number(v); return isFinite(v) ? v : d; }
function clamp(v, lo, hi, d){ v = num(v, d); return Math.min(hi, Math.max(lo, v)); }
function r1(v){ return Math.round(v * 10) / 10; }

/* ---------- 欄位 ---------- */
// 一個月的紀錄（開店前預估也用同一個格式）
var REC = [
  ['rev', '營業額', '元', '這個月實際收進來的營業額（含稅與否前後一致即可）'],
  ['cust', '來客數', '人', '結帳筆數或客人數'],
  ['days', '營業天數', '天', ''],
  ['cogs', '食材／進貨成本', '元', '這個月用掉的食材、進貨、耗材'],
  ['labor', '員工薪資', '元', '含勞健保、勞退等雇主負擔'],
  ['owner', '老闆自己的薪水', '元', '自己沒領也建議填一個合理數字，才看得出真實獲利'],
  ['rent', '租金', '元', ''],
  ['util', '水電瓦斯', '元', ''],
  ['mkt', '行銷廣告', '元', ''],
  ['fee', '平台抽成／刷卡手續費', '元', '外送平台、電子支付、刷卡'],
  ['other', '其他費用', '元', '網路、清潔、維修、記帳、雜支']
];
var REC_KEYS = REC.map(function(f){ return f[0]; });
var COST_KEYS = ['cogs', 'labor', 'owner', 'rent', 'util', 'mkt', 'fee', 'other'];
var VAR_KEYS = ['cogs', 'fee'];            // 跟著營業額變動的成本
var FIX_KEYS = ['labor', 'owner', 'rent', 'util', 'mkt', 'other'];

var TYPES = {
  food:{label:'餐飲（正餐、早午餐、小吃）', cogsName:'食材', seats:true},
  drink:{label:'飲料、甜點、咖啡外帶', cogsName:'原物料', seats:false},
  retail:{label:'零售（選物、服飾、雜貨）', cogsName:'進貨', seats:false},
  service:{label:'服務（美髮、美甲、按摩）', cogsName:'耗材', seats:false}
};

/* ---------- 燈號門檻（自訂經驗值） ----------
   low:true＝越低越好（≤g 綠、≤y 黃、其餘紅）；low:false＝越高越好（≥g 綠、≥y 黃） */
var METRICS = [
  {k:'cogsPct', name:'食材／進貨比', low:true},
  {k:'laborPct', name:'人事比', low:true, note:'含老闆薪水'},
  {k:'rentPct', name:'租金比', low:true},
  {k:'primePct', name:'主要成本比', low:true, note:'食材＋人事'},
  {k:'utilPct', name:'水電比', low:true},
  {k:'margin', name:'淨利率', low:false}
];
var TH = {
  food:   {cogsPct:[35, 40], laborPct:[30, 35], rentPct:[12, 18], primePct:[60, 65], utilPct:[6, 9], margin:[10, 0]},
  drink:  {cogsPct:[30, 35], laborPct:[25, 30], rentPct:[12, 18], primePct:[55, 62], utilPct:[5, 8], margin:[12, 0]},
  retail: {cogsPct:[60, 68], laborPct:[15, 20], rentPct:[10, 15], primePct:[75, 82], utilPct:[3, 5], margin:[8, 0]},
  service:{cogsPct:[15, 20], laborPct:[40, 48], rentPct:[15, 20], primePct:[55, 63], utilPct:[4, 7], margin:[12, 0]}
};
// 其他提醒門檻（自訂經驗值）
var RULE = {feePct:8, mktPct:8, planGood:100, planWarn:85, dropPct:10};

var BASE_SHOP = {name:'', type:'food', ping:15, seats:20, invest:0};

/* ---------- 正規化 ---------- */
function normYm(s){
  var m = /^(\d{4})-(\d{1,2})$/.exec(String(s || '').trim());
  if(!m) return '';
  var y = +m[1], mo = +m[2];
  if(y < 2000 || y > 2100 || mo < 1 || mo > 12) return '';
  return y + '-' + ('0' + mo).slice(-2);
}
function nextYm(ym){
  ym = normYm(ym); if(!ym) return '';
  var y = +ym.slice(0, 4), m = +ym.slice(5) + 1;
  if(m > 12){ m = 1; y++; }
  return y + '-' + ('0' + m).slice(-2);
}
function ymDiff(a, b){ // b − a（月）
  a = normYm(a); b = normYm(b); if(!a || !b) return NaN;
  return (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5) - +a.slice(5));
}
function normRec(x, keepYm){
  x = x || {};
  var o = {};
  if(keepYm) o.ym = normYm(x.ym);
  REC_KEYS.forEach(function(k){ o[k] = k === 'days' ? clamp(x[k], 1, 31, 26) : clamp(x[k], 0, 1e10, 0); });
  if(keepYm && x.note != null) o.note = String(x.note).slice(0, 200);
  return o;
}
function normShop(x){
  x = x || {};
  return {
    name:String(x.name == null ? '' : x.name).slice(0, 40),
    type:TYPES[x.type] ? x.type : 'food',
    ping:clamp(x.ping, 0, 10000, BASE_SHOP.ping),
    seats:clamp(x.seats, 0, 10000, BASE_SHOP.seats),
    invest:clamp(x.invest, 0, 1e11, 0)
  };
}
function normTh(x){
  var o = {};
  x = x || {};
  Object.keys(TH).forEach(function(t){
    if(!x[t]) return;
    METRICS.forEach(function(m){
      var v = x[t][m.k];
      if(!Array.isArray(v) || v.length !== 2) return;
      var g = clamp(v[0], -100, 100, NaN), y = clamp(v[1], -100, 100, NaN);
      if(!isFinite(g) || !isFinite(y)) return;
      if(m.low ? y < g : y > g) y = g;           // 黃燈界線不能比綠燈更嚴
      (o[t] = o[t] || {})[m.k] = [g, y];
    });
  });
  return o;
}
// 月份去重（同月份留後面那筆）、排序
function normMonths(arr){
  var map = {};
  (Array.isArray(arr) ? arr : []).forEach(function(r){ var n = normRec(r, true); if(n.ym) map[n.ym] = n; });
  return Object.keys(map).sort().slice(-60).map(function(k){ return map[k]; });
}
function normState(s){
  s = s || {};
  return {shop:normShop(s.shop), plan:normRec(s.plan, false), months:normMonths(s.months), th:normTh(s.th), aiNote:String(s.aiNote || '').slice(0, 4000)};
}
function thresholds(type, over){
  var b = TH[TYPES[type] ? type : 'food'], o = (over && over[type]) || {}, r = {};
  METRICS.forEach(function(m){ r[m.k] = (o[m.k] || b[m.k]).slice(); });
  return r;
}

/* ---------- 單月指標 ---------- */
function pct(a, b){ return b > 0 ? a / b * 100 : NaN; }
function metrics(rec, shop){
  var r = normRec(rec, true), s = normShop(shop);
  var cost = 0, fixed = 0, vari = 0;
  COST_KEYS.forEach(function(k){ cost += r[k]; });
  FIX_KEYS.forEach(function(k){ fixed += r[k]; });
  VAR_KEYS.forEach(function(k){ vari += r[k]; });
  var profit = r.rev - cost;
  var varRate = r.rev > 0 ? vari / r.rev : NaN;
  var be = r.rev > 0 && varRate < 1 ? fixed / (1 - varRate) : (r.rev > 0 ? Infinity : NaN);
  var o = {
    rec:r,
    ticket:r.cust > 0 ? r.rev / r.cust : NaN,
    dailyRev:r.rev / r.days,
    dailyCust:r.cust / r.days,
    perPing:s.ping > 0 ? r.rev / s.ping : NaN,
    turns:s.seats > 0 && TYPES[s.type].seats ? r.cust / (s.seats * r.days) : NaN,
    cogsPct:pct(r.cogs, r.rev),
    laborPct:pct(r.labor + r.owner, r.rev),
    rentPct:pct(r.rent, r.rev),
    utilPct:pct(r.util, r.rev),
    mktPct:pct(r.mkt, r.rev),
    feePct:pct(r.fee, r.rev),
    otherPct:pct(r.other, r.rev),
    cost:cost, fixed:fixed, vari:vari, varRate:varRate,
    profit:profit, margin:pct(profit, r.rev),
    be:be,
    safety:isFinite(be) && r.rev > 0 ? (r.rev - be) / r.rev * 100 : NaN,
    profitNoOwner:profit + r.owner
  };
  o.primePct = r.rev > 0 ? o.cogsPct + o.laborPct : NaN;
  return o;
}
function light(m, v, th){
  if(!isFinite(v)) return 'none';
  var t = th[m.k];
  if(m.low) return v <= t[0] ? 'good' : v <= t[1] ? 'warn' : 'bad';
  return v >= t[0] ? 'good' : v >= t[1] ? 'warn' : 'bad';
}
function lights(mt, shop, over){
  var th = thresholds(normShop(shop).type, over);
  return METRICS.map(function(m){ return {k:m.k, name:m.name, note:m.note || '', v:mt[m.k], lv:light(m, mt[m.k], th), th:th[m.k], low:m.low}; });
}
function score(ls){ // 綠 2、黃 1、紅 0 → 0～100
  var n = 0, s = 0;
  ls.forEach(function(l){ if(l.lv === 'none') return; n++; s += l.lv === 'good' ? 2 : l.lv === 'warn' ? 1 : 0; });
  return n ? Math.round(s / (n * 2) * 100) : NaN;
}

/* ---------- 對照預估 ---------- */
function vsPlan(mt, pm){
  if(!(pm.rec.rev > 0)) return null;
  function row(k, name, a, p, kind){
    var o = {k:k, name:name, a:a, p:p, kind:kind, diff:a - p};
    if(kind === 'achv'){ o.ratio = p > 0 ? a / p * 100 : NaN; o.lv = !isFinite(o.ratio) ? 'none' : o.ratio >= RULE.planGood ? 'good' : o.ratio >= RULE.planWarn ? 'warn' : 'bad'; }
    else if(kind === 'pctLow'){ o.lv = !isFinite(a) || !isFinite(p) ? 'none' : a <= p + 1 ? 'good' : a <= p + 4 ? 'warn' : 'bad'; }
    else { o.lv = !isFinite(a) || !isFinite(p) ? 'none' : a >= p ? 'good' : a >= p - Math.max(Math.abs(p), 1) * 0.5 ? 'warn' : 'bad'; }
    return o;
  }
  return [
    row('rev', '營業額', mt.rec.rev, pm.rec.rev, 'achv'),
    row('cust', '來客數', mt.rec.cust, pm.rec.cust, 'achv'),
    row('ticket', '客單價', mt.ticket, pm.ticket, 'achv'),
    row('cogsPct', '食材／進貨比', mt.cogsPct, pm.cogsPct, 'pctLow'),
    row('laborPct', '人事比', mt.laborPct, pm.laborPct, 'pctLow'),
    row('rentPct', '租金比', mt.rentPct, pm.rentPct, 'pctLow'),
    row('profit', '淨利', mt.profit, pm.profit, 'money')
  ];
}

/* ---------- 跨月 ---------- */
function series(state){
  var s = normState(state);
  return s.months.map(function(r){ return metrics(r, s.shop); });
}
function chg(a, b){ return isFinite(a) && isFinite(b) && b !== 0 ? (a - b) / Math.abs(b) * 100 : NaN; }
function trend(ser, i){
  var cur = ser[i], prev = i > 0 && ymDiff(ser[i - 1].rec.ym, cur.rec.ym) === 1 ? ser[i - 1] : null;
  var yoy = null;
  for(var j = i - 1; j >= 0; j--) if(ymDiff(ser[j].rec.ym, cur.rec.ym) === 12){ yoy = ser[j]; break; }
  var last3 = ser.slice(Math.max(0, i - 2), i + 1);
  var avg3 = {rev:0, profit:0, cust:0};
  last3.forEach(function(m){ avg3.rev += m.rec.rev; avg3.profit += m.profit; avg3.cust += m.rec.cust; });
  Object.keys(avg3).forEach(function(k){ avg3[k] /= last3.length; });
  // 連續上升／虧損
  var cogsUp = 0; for(j = i; j > 0 && ser[j].cogsPct > ser[j - 1].cogsPct + 0.05; j--) cogsUp++;
  var lossRun = 0; for(j = i; j >= 0 && ser[j].profit < 0; j--) lossRun++;
  var cum = 0; for(j = 0; j <= i; j++) cum += ser[j].profit;
  return {
    prev:prev, yoy:yoy, avg3:avg3, n3:last3.length, cogsUp:cogsUp, lossRun:lossRun, cum:cum,
    mom:prev ? {rev:chg(cur.rec.rev, prev.rec.rev), cust:chg(cur.rec.cust, prev.rec.cust), ticket:chg(cur.ticket, prev.ticket), profit:cur.profit - prev.profit} : null,
    yoyChg:yoy ? {rev:chg(cur.rec.rev, yoy.rec.rev), cust:chg(cur.rec.cust, yoy.rec.cust)} : null
  };
}
// 回本進度：累計淨利 ÷ 開辦投資；用近 3 個月平均淨利推估還要幾個月
function payback(invest, tr){
  if(!(invest > 0)) return null;
  var left = invest - tr.cum, pctDone = tr.cum / invest * 100;
  var months = left <= 0 ? 0 : tr.avg3.profit > 0 ? Math.ceil(left / tr.avg3.profit) : Infinity;
  return {invest:invest, cum:tr.cum, left:Math.max(0, left), pct:pctDone, months:months};
}

/* ---------- 規則式診斷 ---------- */
var TOOL_URL = 'https://m255525.github.io/';
var TOOLS = {
  menu:['restaurant-menu-mix-calculator', '餐飲菜單組合收支平衡計算機'],
  shift:['staff-shift-planner', '員工排班表'],
  payroll:['employer-payroll-cost-calculator', '雇主人事成本試算'],
  points:['member-points-designer', '會員點數制度設計'],
  social:['coffee-ig-planner', '社群內容規劃報告產生器'],
  site:['shop-site-selector', '開店選址評估'],
  feas:['restaurant-feasibility-calculator', '餐飲店經營評估試算'],
  rfm:['private-domain-rfm-studio', '私域流量試算＋RFM 分群']
};
function fmtMoney(v){ return isFinite(v) ? Math.round(v).toLocaleString('en-US') + ' 元' : '—'; }
function fmtP(v){ return isFinite(v) ? r1(v) + '%' : '—'; }
function diagnose(state, i){
  var s = normState(state), ser = series(s);
  if(!ser.length) return [];
  if(i == null || i < 0 || i >= ser.length) i = ser.length - 1;
  var mt = ser[i], r = mt.rec, tr = trend(ser, i), pm = metrics(s.plan, s.shop), ls = lights(mt, s.shop, s.th);
  var food = s.shop.type === 'food' || s.shop.type === 'drink', cn = TYPES[s.shop.type].cogsName;
  var out = [];
  function add(lv, key, title, why, todo, tools){ out.push({lv:lv, key:key, title:title, why:why, todo:todo || '', tools:(tools || []).map(function(t){ return {id:TOOLS[t][0], name:TOOLS[t][1], url:TOOL_URL + TOOLS[t][0] + '/'}; })}); }
  var L = {}; ls.forEach(function(l){ L[l.k] = l; });

  if(!(r.rev > 0)){ add('info', 'norev', '這個月還沒有填營業額', '填了營業額才算得出各項比率。', ''); return out; }
  if(mt.profit < 0) add('bad', 'loss', '這個月虧損 ' + fmtMoney(-mt.profit), '營業額 ' + fmtMoney(r.rev) + '，總成本 ' + fmtMoney(mt.cost) + (r.owner > 0 ? '（含老闆薪水 ' + fmtMoney(r.owner) + '）' : '') + '。', '先看下面紅燈的項目，從占比最大的成本下手。');
  if(isFinite(mt.be) && r.rev < mt.be){
    var gap = mt.be - r.rev, perDay = gap / r.days;
    add('bad', 'be', '營業額低於損益兩平點', '照這個月的成本結構，每月要做到 ' + fmtMoney(mt.be) + ' 才不虧，還差 ' + fmtMoney(gap) + '，平均每個營業日多 ' + fmtMoney(perDay) + (isFinite(mt.ticket) && mt.ticket > 0 ? '（約 ' + Math.ceil(perDay / mt.ticket) + ' 位客人）' : '') + '。', '提高來客或客單價，或降低固定成本（人事、租金）。', food ? ['menu', 'feas'] : ['feas']);
  } else if(mt.be === Infinity) add('bad', 'be', '變動成本已經超過營業額', cn + '加上抽成手續費就占了 ' + fmtP(mt.varRate * 100) + '，賣越多虧越多。', '先檢查售價與' + cn + '成本，必要時漲價或換供應商。', food ? ['menu'] : []);
  else if(isFinite(mt.safety) && mt.safety < 10) add('warn', 'safety', '離損益兩平點很近', '安全邊際只有 ' + fmtP(mt.safety) + '，營業額掉 ' + fmtP(mt.safety) + ' 就會開始虧。', '多存一點週轉金，並找出穩定的客源。');

  if(L.cogsPct.lv === 'bad' || L.cogsPct.lv === 'warn') add(L.cogsPct.lv, 'cogs', cn + '比偏高（' + fmtP(mt.cogsPct) + '）', '這類店一般抓 ' + L.cogsPct.th[0] + '% 以內，超過 ' + L.cogsPct.th[1] + '% 要注意。', food ? '盤點損耗與報廢、檢查份量是否一致、比較進價、把高毛利品項放在菜單顯眼處。' : '檢查進價與折扣、清掉滯銷庫存、提高毛利高的品項比重。', food ? ['menu'] : []);
  if(tr.cogsUp >= 3) add('warn', 'cogsUp', cn + '比連續 ' + tr.cogsUp + ' 個月上升', '從 ' + fmtP(ser[i - tr.cogsUp].cogsPct) + ' 升到 ' + fmtP(mt.cogsPct) + '，通常是進價上漲、損耗變多或促銷太多。', '對照進貨單找出漲價最多的品項，考慮調整售價或配方。', food ? ['menu'] : []);
  if(L.laborPct.lv === 'bad' || L.laborPct.lv === 'warn') add(L.laborPct.lv, 'labor', '人事比偏高（' + fmtP(mt.laborPct) + '）', '一般抓 ' + L.laborPct.th[0] + '% 以內' + (r.owner > 0 ? '；這裡已經含老闆自己的薪水 ' + fmtMoney(r.owner) : '') + '。', '看離峰時段是不是排太多人、能不能用兼職補尖峰；營業額撐不起來前先別加人。', ['shift', 'payroll']);
  if(L.rentPct.lv === 'bad' || L.rentPct.lv === 'warn') add(L.rentPct.lv, 'rent', '租金比偏高（' + fmtP(mt.rentPct) + '）', '一般抓 ' + L.rentPct.th[0] + '% 以內。租金是固定的，代表營業額還撐不起這個店面。', '先想辦法拉高營業額（外帶、外送、延長營業）；租約到期前可評估議價或換點。', ['site']);
  if(L.primePct.lv === 'bad' && L.cogsPct.lv !== 'bad' && L.laborPct.lv !== 'bad') add('warn', 'prime', '主要成本（' + cn + '＋人事）偏高（' + fmtP(mt.primePct) + '）', '兩項單看都還可以，但加起來超過 ' + L.primePct.th[1] + '%，剩下的錢不夠付租金和其他費用。', '兩邊各省一點，效果比只砍一項好。');
  if(L.utilPct.lv === 'bad') add('warn', 'util', '水電瓦斯比偏高（' + fmtP(mt.utilPct) + '）', '一般抓 ' + L.utilPct.th[0] + '% 以內。', '檢查冷藏冷凍設備、冷氣溫度與營業前後的開關習慣。');
  if(mt.feePct > RULE.feePct) add('warn', 'fee', '平台抽成／手續費占 ' + fmtP(mt.feePct), '超過營業額 ' + RULE.feePct + '%，外送或平台訂單的利潤被吃掉很多。', '外送品項可另外定價、引導熟客改自取或用自己的點餐管道。', ['rfm']);
  if(mt.mktPct > RULE.mktPct && (!tr.mom || tr.mom.cust <= 0)) add('warn', 'mkt', '行銷費用占 ' + fmtP(mt.mktPct) + '，來客卻沒有增加', '花了錢但效果不明顯。', '把廣告換成能追蹤的活動（優惠碼、會員），一次只改一個變數看效果。', ['social', 'points']);

  if(tr.mom){
    var dc = tr.mom.cust, dt = tr.mom.ticket;
    if(dc <= -RULE.dropPct && dt > 0) add('warn', 'custDrop', '來客少了 ' + fmtP(-dc) + '，但客單價提高 ' + fmtP(dt), '留下來的客人花得比較多，可能是漲價或促銷結束，流失了價格敏感的客人。', '看看是哪些時段少了人，用會員或回訪優惠把老客人找回來。', ['points']);
    else if(dc <= -RULE.dropPct) add('bad', 'custDrop', '來客比上個月少了 ' + fmtP(-dc), (dt <= 0 ? '客單價也沒有提高，' : '') + '營業額跟著掉 ' + fmtP(-tr.mom.rev) + '。', '先排除季節與天數因素（本月 ' + r.days + ' 天、上月 ' + tr.prev.rec.days + ' 天），再檢查附近競爭、評價與出餐速度。', ['points', 'social']);
    else if(dc >= RULE.dropPct && dt <= -RULE.dropPct) add('info', 'ticketDrop', '來客變多，但客單價下降 ' + fmtP(-dt), '可能是促銷帶來的客人只買便宜品項。', '設計加購或套餐，把客單價拉回來。', food ? ['menu'] : []);
  }
  var pv = vsPlan(mt, pm);
  if(pv){
    var a = pv[0].ratio;
    if(a < RULE.planWarn) add('bad', 'plan', '營業額只有開店前預估的 ' + fmtP(a), '預估 ' + fmtMoney(pm.rec.rev) + '，實際 ' + fmtMoney(r.rev) + '；來客達成 ' + fmtP(pv[1].ratio) + '、客單價達成 ' + fmtP(pv[2].ratio) + '。', pv[1].ratio < pv[2].ratio ? '主要是客人不夠多：先把曝光與回訪做起來。' : '主要是客單價不夠：檢查品項組合與加購。', pv[1].ratio < pv[2].ratio ? ['social', 'points'] : (food ? ['menu'] : []));
    else if(a < RULE.planGood) add('warn', 'plan', '營業額是預估的 ' + fmtP(a) + '，還差一點', '預估 ' + fmtMoney(pm.rec.rev) + '，實際 ' + fmtMoney(r.rev) + '。', '');
  }
  if(tr.lossRun >= 3) add('bad', 'lossRun', '已經連續 ' + tr.lossRun + ' 個月虧損', '累計淨利 ' + fmtMoney(tr.cum) + '。', '算一下手上的週轉金還能撐幾個月，訂一個停損點（例如再 3 個月沒改善就調整營運或止血）。');
  var pb = payback(s.shop.invest, tr);
  if(pb && pb.left <= 0) add('good', 'payback', '開辦投資已經回本', '累計淨利 ' + fmtMoney(pb.cum) + '，超過開辦投資 ' + fmtMoney(pb.invest) + '。', '');
  if(!out.some(function(o){ return o.lv === 'bad' || o.lv === 'warn'; })) add('good', 'allok', '這個月各項比率都在綠燈範圍', '淨利率 ' + fmtP(mt.margin) + '。保持記帳，下個月再對照一次。', '');
  var order = {bad:0, warn:1, info:2, good:3};
  out.sort(function(x, y){ return order[x.lv] - order[y.lv]; });
  return out;
}

/* ---------- 一個月的完整健檢 ---------- */
function checkup(state, i){
  var s = normState(state), ser = series(s);
  if(!ser.length) return null;
  if(i == null || i < 0 || i >= ser.length) i = ser.length - 1;
  var mt = ser[i], ls = lights(mt, s.shop, s.th), tr = trend(ser, i), pm = metrics(s.plan, s.shop);
  return {i:i, ym:mt.rec.ym, m:mt, lights:ls, score:score(ls), plan:pm, vs:vsPlan(mt, pm), trend:tr, payback:payback(s.shop.invest, tr), dx:diagnose(s, i)};
}

/* ---------- 匯入（從試算表貼上） ---------- */
var CSV_HEAD = ['月份'].concat(REC.map(function(f){ return f[1]; }));
var ALIAS = {ym:['月份', '月', 'ym', '年月'], rev:['營業額', '營收', '營業收入'], cust:['來客數', '來客', '客數', '客人數'], days:['營業天數', '天數'], cogs:['食材', '進貨', '成本', '原物料', '耗材'], labor:['員工薪資', '薪資', '人事', '員工'], owner:['老闆'], rent:['租金', '房租'], util:['水電', '瓦斯'], mkt:['行銷', '廣告'], fee:['抽成', '手續費', '平台'], other:['其他', '雜支']};
function splitLine(l){ return l.indexOf('\t') >= 0 ? l.split('\t') : l.split(','); }
function cleanNum(v){ v = String(v == null ? '' : v).replace(/[\s,，元$NT＄]/g, ''); return v === '' ? '' : Number(v); }
function cleanYm(v){
  v = String(v || '').trim().replace(/[年./]/g, '-').replace(/月/g, '').replace(/-+$/, '');
  var m = /^(\d{2,4})-(\d{1,2})/.exec(v); if(!m) return '';
  var y = +m[1]; if(y < 200) y += 1911;           // 民國年
  return normYm(y + '-' + m[2]);
}
function parseRows(text){
  var lines = String(text || '').split(/\r?\n/).filter(function(l){ return l.trim(); });
  if(!lines.length) return {rows:[], skipped:0, cols:[]};
  var cols = null, first = splitLine(lines[0]).map(function(c){ return c.trim(); });
  if(!cleanYm(first[0])){   // 第一列是標題
    var used = {};
    cols = first.map(function(h){
      if(!h || /[比率%]|兩平|客單/.test(h)) return null;   // 匯出檔後面的計算欄位不收
      var hit = null;
      ['ym', 'owner', 'fee', 'util', 'mkt', 'days', 'cust', 'rev', 'labor', 'rent', 'cogs', 'other'].some(function(k){ if(!used[k] && ALIAS[k].some(function(a){ return h.indexOf(a) >= 0; })){ hit = k; return true; } return false; });
      if(hit) used[hit] = 1;
      return hit;
    });
    lines = lines.slice(1);
  } else cols = ['ym'].concat(REC_KEYS);
  var rows = [], skipped = 0;
  lines.forEach(function(l){
    var c = splitLine(l), o = {};
    cols.forEach(function(k, j){ if(!k) return; o[k] = k === 'ym' ? cleanYm(c[j]) : cleanNum(c[j]); });
    if(!o.ym){ skipped++; return; }
    rows.push(normRec(o, true));
  });
  return {rows:rows, skipped:skipped, cols:cols.filter(Boolean)};
}
function toCsv(state){
  var s = normState(state), ser = series(s);
  var head = CSV_HEAD.concat(['客單價', '食材／進貨比%', '人事比%', '租金比%', '淨利', '淨利率%', '損益兩平營業額']);
  var lines = [head.join(',')];
  ser.forEach(function(m){
    lines.push([m.rec.ym].concat(REC_KEYS.map(function(k){ return m.rec[k]; })).concat([
      isFinite(m.ticket) ? Math.round(m.ticket) : '', isFinite(m.cogsPct) ? r1(m.cogsPct) : '', isFinite(m.laborPct) ? r1(m.laborPct) : '', isFinite(m.rentPct) ? r1(m.rentPct) : '',
      Math.round(m.profit), isFinite(m.margin) ? r1(m.margin) : '', isFinite(m.be) ? Math.round(m.be) : ''
    ]).join(','));
  });
  return lines.join('\n');
}

/* ---------- AI 清理（只收白名單文字） ---------- */
function cleanAiReport(o){
  o = o || {};
  function t(v, n){ return String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/[<>]/g, '').trim().slice(0, n); }
  var acts = Array.isArray(o.actions) ? o.actions : [];
  return {
    summary:t(o.summary, 400),
    actions:acts.slice(0, 5).map(function(a){ return {what:t(a && a.what, 80), how:t(a && a.how, 160), check:t(a && a.check, 80)}; }).filter(function(a){ return a.what; }),
    ask:t(o.ask, 200)
  };
}

/* ---------- 範例（全部虛構） ---------- */
function mk(ym, rev, cust, cogs, labor, owner, rent, util, mkt, fee, other, days){ return {ym:ym, rev:rev, cust:cust, days:days || 26, cogs:cogs, labor:labor, owner:owner, rent:rent, util:util, mkt:mkt, fee:fee, other:other}; }
var PRESETS = {
  brunch:{label:'🍳 巷口早午餐（食材越來越貴）', state:{
    shop:{name:'巷口早午餐（虛構）', type:'food', ping:18, seats:28, invest:1800000},
    plan:mk('', 450000, 2500, 153000, 95000, 40000, 55000, 22000, 9000, 18000, 12000, 26),
    months:[
      mk('2026-03', 382000, 2190, 133700, 104000, 40000, 55000, 21000, 15000, 15300, 13000, 26),
      mk('2026-04', 418000, 2360, 148400, 106000, 40000, 55000, 21500, 12000, 16700, 12000, 26),
      mk('2026-05', 441000, 2420, 159000, 108000, 40000, 55000, 23000, 9000, 17600, 12500, 27),
      mk('2026-06', 436000, 2380, 163500, 108000, 40000, 55000, 25500, 9000, 17400, 12000, 26),
      mk('2026-07', 429000, 2290, 167300, 110000, 40000, 55000, 27000, 9000, 17200, 12000, 27),
      mk('2026-08', 402000, 2060, 165800, 110000, 40000, 55000, 27500, 9000, 16100, 12000, 26)
    ]}},
  tea:{label:'🧋 青禾手搖飲（人排太多）', state:{
    shop:{name:'青禾手搖飲（虛構）', type:'drink', ping:8, seats:0, invest:1200000},
    plan:mk('', 520000, 9500, 156000, 120000, 35000, 45000, 18000, 8000, 26000, 10000, 30),
    months:[
      mk('2026-04', 463000, 8800, 138900, 168000, 35000, 45000, 16500, 12000, 37000, 9000, 30),
      mk('2026-05', 512000, 9600, 153600, 172000, 35000, 45000, 19000, 8000, 41000, 9000, 31),
      mk('2026-06', 588000, 10900, 176400, 176000, 35000, 45000, 23000, 8000, 47000, 9500, 30),
      mk('2026-07', 615000, 11300, 184500, 180000, 35000, 45000, 25000, 8000, 49200, 9500, 31)
    ]}},
  select:{label:'👜 白鷺選物（租金壓力大）', state:{
    shop:{name:'白鷺選物（虛構）', type:'retail', ping:12, seats:0, invest:1500000},
    plan:mk('', 380000, 950, 228000, 45000, 35000, 50000, 6000, 10000, 7600, 8000, 26),
    months:[
      mk('2026-02', 236000, 640, 146300, 42000, 35000, 50000, 5200, 18000, 4700, 8000, 24),
      mk('2026-03', 268000, 700, 165000, 42000, 35000, 50000, 5400, 15000, 5400, 8000, 26),
      mk('2026-04', 251000, 655, 156000, 42000, 35000, 50000, 5300, 22000, 5000, 8000, 26),
      mk('2026-05', 274000, 690, 168500, 42000, 35000, 50000, 5600, 12000, 5500, 8000, 26),
      mk('2026-06', 262000, 650, 160000, 42000, 35000, 50000, 6800, 12000, 5200, 8000, 26)
    ]}}
};
function blank(){
  var d = new Date(), ym = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  return normState({shop:{name:'', type:'food', ping:15, seats:20, invest:0}, plan:mk('', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 26), months:[mk(ym, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 26)]});
}

function money(v){ return isFinite(v) ? 'NT$ ' + Math.round(v).toLocaleString('en-US') : '—'; }
function wan(v){ if(!isFinite(v)) return '—'; var a = Math.abs(v); return (v < 0 ? '−' : '') + (a >= 10000 ? r1(a / 10000) + ' 萬' : Math.round(a).toLocaleString('en-US')); }

var API = {REC:REC, REC_KEYS:REC_KEYS, COST_KEYS:COST_KEYS, TYPES:TYPES, METRICS:METRICS, TH:TH, RULE:RULE, TOOLS:TOOLS, PRESETS:PRESETS, CSV_HEAD:CSV_HEAD,
  normYm:normYm, nextYm:nextYm, ymDiff:ymDiff, normRec:normRec, normShop:normShop, normTh:normTh, normMonths:normMonths, normState:normState, thresholds:thresholds,
  metrics:metrics, light:light, lights:lights, score:score, vsPlan:vsPlan, series:series, trend:trend, payback:payback, diagnose:diagnose, checkup:checkup,
  parseRows:parseRows, cleanYm:cleanYm, toCsv:toCsv, cleanAiReport:cleanAiReport, blank:blank, money:money, wan:wan, r1:r1};
if(typeof module !== 'undefined' && module.exports) module.exports = API; else root.SMC = API;
})(this);
