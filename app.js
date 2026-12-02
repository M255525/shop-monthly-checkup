/* 開店後月度健檢：畫面
   範本產生的骨架（跑馬燈、⚙ 常用設定、首訪警語、手冊／創作者／加入主畫面／訪客數、備份還原、大字、列印浮水印）＋主功能。
   數字與燈號一律由 data.js（window.SMC）的規則算；AI 只寫月報文字。 */
(function(){
'use strict';
var D = window.SMC, PFX = 'smc.';
function lsGet(k){ try{ return localStorage.getItem(PFX + k); }catch(e){ return null; } }
function lsSet(k, v){ try{ localStorage.setItem(PFX + k, v); }catch(e){} }
function lsDel(k){ try{ localStorage.removeItem(PFX + k); }catch(e){} }
function lsJson(k, d){ try{ var v = JSON.parse(lsGet(k)); return v == null ? d : v; }catch(e){ return d; } }
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]; }); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function P(v){ return isFinite(v) ? D.r1(v) + '%' : '—'; }
function N(v){ return isFinite(v) ? Math.round(v).toLocaleString('en-US') : '—'; }
function signed(v, unit){ if(!isFinite(v)) return '—'; return (v > 0 ? '+' : v < 0 ? '−' : '±') + (unit === '%' ? D.r1(Math.abs(v)) + '%' : Math.round(Math.abs(v)).toLocaleString('en-US')); }
function ymLabel(ym){ return ym ? +ym.slice(0, 4) + ' 年 ' + +ym.slice(5) + ' 月' : '（未填月份）'; }

var COUNTER = 'https://visitor-badge.laobi.icu/badge?page_id=m255525.shopmonthlycheckup';
var standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
var TABS = [['book', '📒 每月記帳'], ['check', '🩺 本月健檢'], ['trend', '📈 趨勢'], ['about', '說明']];
var LV = {good:'綠燈', warn:'黃燈', bad:'紅燈', none:'—', info:'提醒'};
var V = {tab:lsGet('tab') || 'book', cur:+(lsGet('cur') || -1), ai:''};
if(!TABS.some(function(t){ return t[0] === V.tab; })) V.tab = 'book';

/* ---------- 資料 ---------- */
function defaults(){ return D.normState(D.PRESETS.brunch.state); }
function load(){ var s = lsJson('state', null); return s && s.shop ? D.normState(s) : defaults(); }
var S = load();
function fixCur(){ if(!(V.cur >= 0 && V.cur < S.months.length)) V.cur = S.months.length - 1; }
fixCur();
function save(){ lsSet('state', JSON.stringify(S)); lsSet('cur', String(V.cur)); }
function curRec(){ return S.months[V.cur]; }
function aiSaved(){ try{ var j = JSON.parse(S.aiNote || 'null'); return j && j.ym === (curRec() || {}).ym ? j.r : null; }catch(e){ return null; } }

/* ---------- 畫面骨架 ---------- */
function render(){
  fixCur();
  var h = '<div class="print-head"><h1>開店後月度健檢</h1><div class="small">' + esc(S.shop.name || '我的店') + '・列印日期 ' + today() + '</div></div>' +
    '<div class="bar"><h1><span class="seal">健</span>開店後月度健檢<small>每月填營收、來客和成本，用紅黃綠燈對照開店前的預估，找出哪裡出問題</small></h1>' +
    '<a class="ibtn noprint" href="manual.html">📖 操作手冊</a><button class="ibtn" data-act="print">🖨 列印</button><button class="ibtn" data-act="settings" aria-label="常用設定">⚙</button></div>' +
    '<p class="warn-line">燈號門檻是一般經驗值，不同店型差異大，請依自己的狀況調整；本工具不是會計或稅務建議，實際數字以帳務為準<button data-act="warn">⚠ 使用警語</button></p>' +
    '<div class="board" id="board"></div>' +
    '<nav class="tabs" role="tablist">' + TABS.map(function(t){ return '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (V.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</nav>' +
    TABS.map(function(t){ return '<section class="panel" data-p="' + t[0] + '" id="panel-' + t[0] + '"' + (V.tab === t[0] ? '' : ' hidden') + '></section>'; }).join('') +
    '<footer class="foot">👤 創作者 Mark Tsai（蔡豐全）・<a href="manual.html">📖 操作手冊</a>・<a href="#" data-act="warn">⚠ 使用警語</a>' + (standalone ? '' : '・<a href="#" data-act="install">📲 加入主畫面</a>') +
    '<br><img src="' + COUNTER + '" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle;margin-top:.4rem"></footer>';
  $('app').innerHTML = h;
  $('panel-book').innerHTML = bookHTML();
  $('panel-about').innerHTML = aboutHTML();
  refresh();
}
// 輸入時只更新結果、不重繪表單，焦點才不會跑掉
function refresh(){
  var ck = D.checkup(S, V.cur);
  $('board').innerHTML = boardHTML(ck);
  var ms = $('mSum'); if(ms) ms.innerHTML = monthSumHTML(ck);
  var ps = $('planSum'); if(ps) ps.innerHTML = planSumHTML();
  var st = $('mstrip'); if(st) st.innerHTML = stripHTML();
  $('panel-check').innerHTML = checkHTML(ck);
  $('panel-trend').innerHTML = trendHTML();
  document.querySelectorAll('.mstrip .mchip.on').forEach(function(e){ var p = e.parentNode; if(p.scrollWidth > p.clientWidth) p.scrollLeft = e.offsetLeft - p.offsetLeft - 8; });
}

/* ---------- 店門口黑板（每個分頁都看得到的摘要） ---------- */
function boardHTML(ck){
  if(!ck) return '<div class="chalk"><b>還沒有任何月份</b><span>到「📒 每月記帳」新增一個月</span></div>';
  var m = ck.m, lvS = !isFinite(ck.score) ? 'none' : ck.score >= 75 ? 'good' : ck.score >= 45 ? 'warn' : 'bad';
  var bad = ck.lights.filter(function(l){ return l.lv === 'bad'; }).length, warn = ck.lights.filter(function(l){ return l.lv === 'warn'; }).length;
  return '<div class="chalk"><small>' + esc(S.shop.name || '我的店') + '</small><b>' + ymLabel(ck.ym) + '</b></div>' +
    '<div class="chalk"><small>營業額</small><b>' + D.wan(m.rec.rev) + '</b></div>' +
    '<div class="chalk"><small>淨利</small><b class="' + (m.profit < 0 ? 'neg' : 'pos') + '">' + D.wan(m.profit) + '</b><span>淨利率 ' + P(m.margin) + '</span></div>' +
    '<div class="chalk"><small>損益兩平</small><b>' + (m.be === Infinity ? '到不了' : D.wan(m.be)) + '</b></div>' +
    '<div class="chalk lamp lv-' + lvS + '"><small>健檢分數</small><b>' + (isFinite(ck.score) ? ck.score : '—') + '</b><span>' + (bad ? '🔴 ' + bad + ' ' : '') + (warn ? '🟡 ' + warn : '') + (!bad && !warn && isFinite(ck.score) ? '全部綠燈' : '') + '</span></div>';
}

/* ---------- 📒 每月記帳 ---------- */
function bookHTML(){
  var sh = S.shop, food = D.TYPES[sh.type].seats;
  var h = '<div class="card"><h3>範例與開始</h3><div class="presets">' +
    Object.keys(D.PRESETS).map(function(k){ return '<button class="chip" data-preset="' + k + '">' + esc(D.PRESETS[k].label) + '</button>'; }).join('') +
    '<button class="chip ghost" data-act="blank">＋ 空白開始（我的店）</button><p class="small">範例的店名與數字都是虛構的。套用範例或空白開始會蓋掉目前的資料，建議先在 ⚙ 下載備份。</p></div></div>';
  h += '<div class="card"><h3>🏪 店的基本資料</h3><div class="row">' +
    '<label class="fld">店名<input type="text" data-s="name" value="' + esc(sh.name) + '" maxlength="40" placeholder="例如：巷口早午餐"></label>' +
    '<label class="fld">店型<select data-s="type">' + Object.keys(D.TYPES).map(function(k){ return '<option value="' + k + '"' + (k === sh.type ? ' selected' : '') + '>' + D.TYPES[k].label + '</option>'; }).join('') + '</select><small>燈號門檻依店型不同</small></label>' +
    sfld('ping', '店面坪數', '坪', '算坪效用') +
    (food ? sfld('seats', '座位數', '位', '算翻桌率用') : '') +
    sfld('invest', '開辦總投資', '元', '裝潢、設備、押金、加盟金等，算回本進度') + '</div></div>';
  h += '<div class="card plan"><h3>🎯 開店前的預估（平均一個月）</h3><p class="small">填當初營運計畫或貸款申請書裡的每月預估，健檢時逐項對照。不知道就先空著。</p><div class="row">' +
    D.REC.map(function(f){ return rfld('p', f); }).join('') + '</div><div class="msum" id="planSum"></div></div>';
  h += '<div class="card receipt-edit"><h3>🧾 每月紀錄</h3><div class="mstrip" id="mstrip"></div>' +
    '<div class="btns"><button class="btn" data-act="addMonth">＋ 新增下個月</button><button class="btn alt" data-act="delMonth">🗑 刪除這個月</button></div>' +
    (curRec() ? '<div class="row" style="margin-top:.6rem"><label class="fld">月份<input type="month" data-ym="1" value="' + esc(curRec().ym) + '"></label>' +
      D.REC.map(function(f){ return rfld('m', f); }).join('') +
      '<label class="fld wide">這個月的備註<input type="text" data-m="note" value="' + esc(curRec().note || '') + '" maxlength="200" placeholder="例如：颱風休 2 天、開始上外送平台"></label></div><div class="msum" id="mSum"></div>' : '<p class="small">還沒有月份，按「＋ 新增下個月」。</p>') +
    '</div>';
  h += '<div class="card"><h3>📋 從試算表貼上</h3><p class="small">從 Excel 或 Google 試算表複製整塊（第一列是標題：月份、營業額、來客數、食材成本、員工薪資、租金…），貼到下面。月份可寫 2026/3、2026-03 或 115年3月；同月份會覆蓋。</p>' +
    '<label class="fld">貼上資料<textarea id="pasteRows" rows="4" placeholder="月份&#9;營業額&#9;來客數&#9;食材成本&#9;員工薪資&#9;租金"></textarea></label>' +
    '<div class="btns"><button class="btn" data-act="importRows">匯入</button><button class="btn alt" data-act="exportCsv">⬇ 下載全部月份 CSV</button></div><p class="small" id="importMsg"></p></div>';
  return h;
}
function sfld(k, label, unit, hint){ return '<label class="fld">' + label + '<span class="unit">' + unit + '</span><input type="number" inputmode="decimal" min="0" data-s="' + k + '" value="' + esc(S.shop[k]) + '">' + (hint ? '<small>' + hint + '</small>' : '') + '</label>'; }
function rfld(src, f){
  var rec = src === 'p' ? S.plan : curRec(), name = f[1];
  if(f[0] === 'cogs') name = D.TYPES[S.shop.type].cogsName + '成本';
  return '<label class="fld">' + name + '<span class="unit">' + f[2] + '</span><input type="number" inputmode="decimal" min="0" data-' + src + '="' + f[0] + '" value="' + esc(rec[f[0]]) + '">' + (f[3] && src === 'm' ? '<small>' + f[3] + '</small>' : '') + '</label>';
}
function stripHTML(){
  var ser = D.series(S);
  return ser.map(function(m, i){
    var sc = D.score(D.lights(m, S.shop, S.th)), lv = !isFinite(sc) ? 'none' : sc >= 75 ? 'good' : sc >= 45 ? 'warn' : 'bad';
    return '<button class="mchip' + (i === V.cur ? ' on' : '') + '" data-sel="' + i + '"><i class="dot lv-' + lv + '"></i>' + (+m.rec.ym.slice(5)) + ' 月<small>' + m.rec.ym.slice(0, 4) + '</small></button>';
  }).join('');
}
function chips(m){
  var ls = D.lights(m, S.shop, S.th);
  return '<div class="lchips">' + ls.map(function(l){ return '<span class="lchip lv-' + l.lv + '">' + l.name + ' <b>' + P(l.v) + '</b></span>'; }).join('') + '</div>';
}
function monthSumHTML(ck){
  if(!ck) return '';
  var m = ck.m;
  return '<div class="kv"><span>客單價 <b>' + N(m.ticket) + '</b> 元</span><span>日均營業額 <b>' + N(m.dailyRev) + '</b> 元</span><span>總成本 <b>' + N(m.cost) + '</b> 元</span><span>淨利 <b class="' + (m.profit < 0 ? 'neg' : 'pos') + '">' + N(m.profit) + '</b> 元</span></div>' + chips(m);
}
function planSumHTML(){
  var m = D.metrics(S.plan, S.shop);
  if(!(m.rec.rev > 0)) return '<span class="small">填了預估營業額才會對照。</span>';
  return '<div class="kv"><span>預估客單價 <b>' + N(m.ticket) + '</b> 元</span><span>預估淨利 <b class="' + (m.profit < 0 ? 'neg' : 'pos') + '">' + N(m.profit) + '</b> 元（' + P(m.margin) + '）</span><span>預估損益兩平 <b>' + N(m.be) + '</b> 元</span></div>' + chips(m);
}

/* ---------- 🩺 本月健檢（列印只印這頁） ---------- */
function gauge(l){
  // 刻度：越低越好的指標 0～max；越高越好（淨利率）−20～30
  var lo = l.low ? 0 : -20, hi = l.low ? Math.max(l.th[1] * 1.5, 10) : 30;
  function x(v){ return Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)); }
  var g = x(l.th[0]), y = x(l.th[1]);
  var zones = l.low ? '<i class="z good" style="left:0;width:' + g + '%"></i><i class="z warn" style="left:' + g + '%;width:' + (y - g) + '%"></i><i class="z bad" style="left:' + y + '%;right:0"></i>'
    : '<i class="z bad" style="left:0;width:' + y + '%"></i><i class="z warn" style="left:' + y + '%;width:' + (g - y) + '%"></i><i class="z good" style="left:' + g + '%;right:0"></i>';
  return '<div class="gauge lv-' + l.lv + '"><div class="gh"><span>' + l.name + (l.note ? '<small>' + l.note + '</small>' : '') + '</span><b>' + P(l.v) + '</b><em>' + LV[l.lv] + '</em></div>' +
    '<div class="gbar">' + zones + (isFinite(l.v) ? '<i class="mk" style="left:' + x(l.v) + '%"></i>' : '') + '</div>' +
    '<div class="small">' + (l.low ? '綠 ≤' + l.th[0] + '%・黃 ≤' + l.th[1] + '%' : '綠 ≥' + l.th[0] + '%・黃 ≥' + l.th[1] + '%') + '</div></div>';
}
function checkHTML(ck){
  if(!ck) return '<div class="card"><p>還沒有任何月份。到「📒 每月記帳」新增一個月。</p></div>';
  var m = ck.m, r = m.rec, tr = ck.trend, food = D.TYPES[S.shop.type].seats;
  var h = '<div class="card noprint"><div class="mstrip">' + stripHTML() + '</div></div>';
  h += '<div class="receipt"><div class="rh"><b>' + esc(S.shop.name || '我的店') + '</b><span>' + ymLabel(ck.ym) + ' 月度健檢</span><span class="small">' + D.TYPES[S.shop.type].label + (r.note ? '・' + esc(r.note) : '') + '</span></div>' +
    '<div class="kpis">' +
      kpi('營業額', N(r.rev), '元', tr.mom ? '比上月 ' + signed(tr.mom.rev, '%') : '') +
      kpi('來客數', N(r.cust), '人', tr.mom ? '比上月 ' + signed(tr.mom.cust, '%') : '') +
      kpi('客單價', N(m.ticket), '元', tr.mom ? '比上月 ' + signed(tr.mom.ticket, '%') : '') +
      kpi('淨利', N(m.profit), '元', '淨利率 ' + P(m.margin), m.profit < 0 ? 'neg' : 'pos') +
      kpi('日均營業額', N(m.dailyRev), '元', r.days + ' 個營業日・日均 ' + N(m.dailyCust) + ' 位客人') +
      kpi('月坪效', N(m.perPing), '元／坪', S.shop.ping ? S.shop.ping + ' 坪' : '沒填坪數') +
      (food ? kpi('翻桌率', isFinite(m.turns) ? D.r1(m.turns) : '—', '次／天', S.shop.seats ? S.shop.seats + ' 個座位' : '沒填座位數') : '') +
      (r.owner > 0 ? kpi('不算老闆薪水', N(m.profitNoOwner), '元', '老闆實際可拿') : '') +
    '</div></div>';
  h += '<div class="card"><h3>🚦 六項比率燈號</h3><div class="gauges">' + ck.lights.map(gauge).join('') + '</div><p class="small">門檻是依店型的一般經驗值（不是法規或官方統計），可在 ⚙「燈號門檻」改成你自己的標準。</p></div>';
  // 損益兩平
  var beTxt;
  if(m.be === Infinity) beTxt = '<p class="neg"><b>變動成本已經超過營業額，賣越多虧越多。</b></p>';
  else if(isFinite(m.be)){
    var max = Math.max(r.rev, m.be) * 1.15, bx = m.be / max * 100, rx = r.rev / max * 100;
    beTxt = '<div class="bebar"><i class="fill ' + (r.rev >= m.be ? 'ok' : 'short') + '" style="width:' + rx + '%"></i><i class="beline" style="left:' + bx + '%"><span>損益兩平 ' + D.wan(m.be) + '</span></i></div>' +
      '<p>' + (r.rev >= m.be ? '超過損益兩平點 <b>' + N(r.rev - m.be) + '</b> 元，安全邊際 <b>' + P(m.safety) + '</b>（營業額掉超過這個比例就會虧）。' : '還差 <b class="neg">' + N(m.be - r.rev) + '</b> 元才會打平。') + '</p>';
  } else beTxt = '<p class="small">填了營業額才算得出來。</p>';
  h += '<div class="card"><h3>⚖️ 損益兩平</h3>' + beTxt + '<p class="small">算法：固定成本（人事、老闆薪水、租金、水電、行銷、其他）÷（1 − 變動成本率）；變動成本＝' + D.TYPES[S.shop.type].cogsName + '＋抽成手續費，這個月占營業額 ' + P(m.varRate * 100) + '。</p></div>';
  // 錢去哪了
  h += '<div class="card"><h3>💸 每 100 元營業額去了哪裡</h3>' + flowHTML(m) + '</div>';
  // 對照預估
  if(ck.vs){
    h += '<div class="card"><h3>🎯 對照開店前的預估</h3><div class="tscroll"><table class="cmp"><thead><tr><th>項目</th><th>預估</th><th>實際</th><th>差距</th><th>燈號</th></tr></thead><tbody>' +
      ck.vs.map(function(v){
        var isP = /Pct$/.test(v.k);
        return '<tr><th>' + v.name + '</th><td>' + (isP ? P(v.p) : N(v.p)) + '</td><td>' + (isP ? P(v.a) : N(v.a)) + '</td><td>' + (isP ? signed(v.diff, '%') + ' 點' : signed(v.diff) + (v.kind === 'achv' ? '（' + P(v.ratio) + '）' : '')) + '</td><td><span class="pill lv-' + v.lv + '">' + LV[v.lv] + '</span></td></tr>';
      }).join('') + '</tbody></table></div></div>';
  } else h += '<div class="card"><h3>🎯 對照開店前的預估</h3><p class="small">還沒填「開店前的預估」，到每月記帳分頁補上就會逐項對照。</p></div>';
  // 跟過去比
  var rows = [];
  if(tr.prev) rows.push(['上個月（' + tr.prev.rec.ym + '）', tr.prev]);
  if(tr.yoy) rows.push(['去年同月（' + tr.yoy.rec.ym + '）', tr.yoy]);
  h += '<div class="card"><h3>📅 跟過去比</h3>' + (rows.length ? '<div class="tscroll"><table class="cmp"><thead><tr><th></th><th>營業額</th><th>來客</th><th>客單價</th><th>食材／進貨比</th><th>人事比</th><th>淨利</th></tr></thead><tbody>' +
    '<tr class="tot"><th>這個月</th><td>' + N(r.rev) + '</td><td>' + N(r.cust) + '</td><td>' + N(m.ticket) + '</td><td>' + P(m.cogsPct) + '</td><td>' + P(m.laborPct) + '</td><td>' + N(m.profit) + '</td></tr>' +
    rows.map(function(x){ var o = x[1]; return '<tr><th>' + x[0] + '</th><td>' + N(o.rec.rev) + '</td><td>' + N(o.rec.cust) + '</td><td>' + N(o.ticket) + '</td><td>' + P(o.cogsPct) + '</td><td>' + P(o.laborPct) + '</td><td>' + N(o.profit) + '</td></tr>'; }).join('') +
    '<tr><th>近 ' + tr.n3 + ' 個月平均</th><td>' + N(tr.avg3.rev) + '</td><td>' + N(tr.avg3.cust) + '</td><td>—</td><td>—</td><td>—</td><td>' + N(tr.avg3.profit) + '</td></tr>' +
    '</tbody></table></div>' : '<p class="small">還沒有上個月或去年同月的紀錄（月份要連續才比上月）。</p>') + '</div>';
  // 回本
  var pb = ck.payback;
  h += '<div class="card"><h3>💰 回本進度</h3>' + (pb ? '<div class="pbbar"><i style="width:' + Math.max(0, Math.min(100, pb.pct)) + '%"></i><span>' + P(pb.pct) + '</span></div>' +
    '<p>開辦投資 <b>' + N(pb.invest) + '</b> 元，到這個月累計淨利 <b class="' + (pb.cum < 0 ? 'neg' : 'pos') + '">' + N(pb.cum) + '</b> 元。' +
    (pb.months === 0 ? '<b>已經回本。</b>' : pb.months === Infinity ? '近 ' + tr.n3 + ' 個月平均沒有賺錢，<b>照現在的狀況推估不出回本時間</b>。' : '照近 ' + tr.n3 + ' 個月平均淨利 ' + N(tr.avg3.profit) + ' 元，大約還要 <b>' + pb.months + ' 個月</b>。') + '</p>'
    : '<p class="small">在「店的基本資料」填開辦總投資，就會算回本進度。</p>') + '</div>';
  // 診斷
  h += '<div class="card"><h3>🩺 診斷與建議</h3><ul class="dx">' + ck.dx.map(function(d){
    return '<li class="lv-' + d.lv + '"><span class="pill lv-' + d.lv + '">' + LV[d.lv] + '</span><b>' + esc(d.title) + '</b><p>' + esc(d.why) + '</p>' + (d.todo ? '<p class="todo">👉 ' + esc(d.todo) + '</p>' : '') +
      (d.tools.length ? '<p class="tools noprint">可以用：' + d.tools.map(function(t){ return '<a href="' + t.url + '" target="_blank" rel="noopener">' + esc(t.name) + ' ↗</a>'; }).join('、') + '</p>' : '') + '</li>';
  }).join('') + '</ul><p class="small">診斷是依上面的規則自動產生，提醒方向用，實際原因要回頭看帳和現場。</p></div>';
  // AI 月報
  var ai = aiSaved();
  h += '<div class="card ai"><h3>🤖 AI 月報與下個月行動</h3><p class="small noprint">AI 只把上面規則算好的數字寫成白話月報和行動清單，不改任何數字。沒有金鑰也可以複製提示詞貼到任何 AI，再把回覆貼回來。</p>' +
    '<div class="btns"><button class="btn" data-act="aiReport">✨ 請 AI 寫月報</button><button class="btn alt" data-act="aiCopy">📋 複製提示詞</button><button class="btn alt" data-act="aiPaste">📥 貼回 AI 回覆</button><button class="btn alt" data-act="copyMd">📄 複製健檢（Markdown）</button><button class="btn alt" data-act="print">🖨 列印／存 PDF</button></div>' +
    '<div id="aiOut" class="small" style="white-space:pre-wrap;margin-top:.5rem">' + esc(V.ai) + '</div>' + (ai ? aiHTML(ai) : '') + '</div>';
  return h;
}
function kpi(name, v, unit, sub, cls){ return '<div class="kpi"><small>' + name + '</small><b class="' + (cls || '') + '">' + v + '</b><span class="u">' + unit + '</span>' + (sub ? '<em>' + sub + '</em>' : '') + '</div>'; }
var FLOW = [['cogs', 'c1'], ['labor', 'c2'], ['owner', 'c3'], ['rent', 'c4'], ['util', 'c5'], ['mkt', 'c6'], ['fee', 'c7'], ['other', 'c8']];
function flowHTML(m){
  var r = m.rec;
  if(!(r.rev > 0)) return '<p class="small">填了營業額才畫得出來。</p>';
  var base = Math.max(r.rev, m.cost), name = {};
  D.REC.forEach(function(f){ name[f[0]] = f[0] === 'cogs' ? D.TYPES[S.shop.type].cogsName : f[1].replace(/／.*/, ''); });
  var parts = FLOW.filter(function(f){ return r[f[0]] > 0; }).map(function(f){ return {n:name[f[0]], v:r[f[0]], c:f[1]}; });
  if(m.profit > 0) parts.push({n:'淨利', v:m.profit, c:'cp'});
  var bar = '<div class="flow">' + parts.map(function(p){ return '<i class="' + p.c + '" style="width:' + (p.v / base * 100) + '%" title="' + esc(p.n) + '"></i>'; }).join('') + '</div>';
  var key = '<div class="flowkey">' + parts.map(function(p){ return '<span><i class="' + p.c + '"></i>' + esc(p.n) + ' <b>' + D.r1(p.v / r.rev * 100) + '</b> 元</span>'; }).join('') + '</div>';
  return bar + key + (m.profit < 0 ? '<p class="neg small">成本比營業額多 ' + N(-m.profit) + ' 元，所以長條超出營業額（每 100 元營業額要花 ' + D.r1(m.cost / r.rev * 100) + ' 元）。</p>' : '');
}
function aiHTML(a){
  return '<div class="aiout"><p class="ais">' + esc(a.summary) + '</p>' + (a.actions.length ? '<ol>' + a.actions.map(function(x){ return '<li><b>' + esc(x.what) + '</b>' + (x.how ? '：' + esc(x.how) : '') + (x.check ? '<br><small>怎麼看有沒有效：' + esc(x.check) + '</small>' : '') + '</li>'; }).join('') + '</ol>' : '') +
    (a.ask ? '<p class="small">💬 建議問會計師／顧問：' + esc(a.ask) + '</p>' : '') + '<p class="small">↑ AI 產生的文字，請自行判斷；數字以上方規則計算為準。</p></div>';
}

/* ---------- 📈 趨勢 ---------- */
function trendHTML(){
  var ser = D.series(S);
  if(!ser.length) return '<div class="card"><p>還沒有任何月份。</p></div>';
  var pm = D.metrics(S.plan, S.shop);
  var h = '<div class="card"><h3>營業額、損益兩平與預估</h3>' + revChart(ser, pm) + '<p class="small">長條＝營業額（綠＝超過損益兩平、紅＝沒超過）；橘色折線＝每月損益兩平點；虛線＝開店前預估。</p></div>';
  h += '<div class="card"><h3>淨利與累計</h3>' + profitChart(ser) + '</div>';
  h += '<div class="card"><h3>成本結構（占營業額）</h3>' + stackChart(ser) + '</div>';
  h += '<div class="card"><h3>每月比率燈號</h3><div class="tscroll"><table class="cmp heat"><thead><tr><th>月份</th><th>營業額</th><th>來客</th><th>客單價</th>' + D.METRICS.map(function(m){ return '<th>' + m.name + '</th>'; }).join('') + '<th>淨利</th></tr></thead><tbody>' +
    ser.map(function(m, i){ var ls = D.lights(m, S.shop, S.th); return '<tr' + (i === V.cur ? ' class="on"' : '') + '><th><button class="linkbtn" data-sel="' + i + '" data-go="check">' + m.rec.ym + '</button></th><td>' + N(m.rec.rev) + '</td><td>' + N(m.rec.cust) + '</td><td>' + N(m.ticket) + '</td>' + ls.map(function(l){ return '<td class="lv-' + l.lv + '">' + P(l.v) + '</td>'; }).join('') + '<td class="' + (m.profit < 0 ? 'neg' : '') + '">' + N(m.profit) + '</td></tr>'; }).join('') +
    '</tbody></table></div><p class="small">點月份可以看那個月的健檢。</p></div>';
  return h;
}
function nice(v){ if(v <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
function revChart(ser, pm){
  var W = 720, H = 250, L = 56, R = 12, T = 14, B = 34, n = ser.length;
  var vals = []; ser.forEach(function(m){ vals.push(m.rec.rev); if(isFinite(m.be)) vals.push(m.be); }); if(pm.rec.rev > 0) vals.push(pm.rec.rev);
  var stp = nice(Math.max.apply(null, vals.concat([1])) * 1.05 / 4), top = Math.ceil(Math.max.apply(null, vals.concat([1])) * 1.05 / stp) * stp, cw = (W - L - R) / n, bw = Math.min(46, cw * .6);
  function y(v){ return T + (H - T - B) * (1 - Math.min(v, top) / top); }
  var g = '';
  for(var v = 0; v <= top + 1e-6; v += stp){ g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grid"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" class="ax" text-anchor="end">' + D.wan(v) + '</text>'; }
  var bars = ser.map(function(m, i){ var cx = L + cw * (i + .5), ok = !isFinite(m.be) || m.rec.rev >= m.be; return '<rect x="' + (cx - bw / 2) + '" y="' + y(m.rec.rev) + '" width="' + bw + '" height="' + (H - B - y(m.rec.rev)) + '" class="' + (ok ? 'bok' : 'bbad') + (i === V.cur ? ' cur' : '') + '"><title>' + m.rec.ym + ' 營業額 ' + N(m.rec.rev) + '</title></rect><text x="' + cx + '" y="' + (H - B + 16) + '" class="ax" text-anchor="middle">' + +m.rec.ym.slice(5) + '月</text>'; }).join('');
  var pts = ser.map(function(m, i){ return isFinite(m.be) ? (L + cw * (i + .5)) + ',' + y(m.be) : null; }).filter(Boolean);
  var be = pts.length ? '<polyline points="' + pts.join(' ') + '" class="beline"/>' + pts.map(function(p){ var a = p.split(','); return '<circle cx="' + a[0] + '" cy="' + a[1] + '" r="3.5" class="bedot"/>'; }).join('') : '';
  var plan = pm.rec.rev > 0 ? '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(pm.rec.rev) + '" y2="' + y(pm.rec.rev) + '" class="planline"/><text x="' + (L + 4) + '" y="' + (y(pm.rec.rev) - 5) + '" class="ax pl">預估 ' + D.wan(pm.rec.rev) + '</text>' : '';
  return '<div class="tscroll"><svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="每月營業額與損益兩平">' + g + bars + plan + be + '</svg></div>';
}
function profitChart(ser){
  var W = 720, H = 220, L = 56, R = 12, T = 14, B = 30, n = ser.length, cum = 0, cums = ser.map(function(m){ cum += m.profit; return cum; });
  var inv = S.shop.invest;
  var all = ser.map(function(m){ return m.profit; }).concat(cums).concat([0]);
  if(inv > 0 && Math.max.apply(null, cums) > inv * .5) all.push(inv);
  var mx = Math.max.apply(null, all), mn = Math.min.apply(null, all), stp = nice(((mx - mn) || 1) / 4);
  var hi = Math.max(stp, Math.ceil(mx / stp) * stp), lo = Math.min(0, Math.floor(mn / stp) * stp);
  function y(v){ return T + (H - T - B) * (hi - v) / (hi - lo); }
  var cw = (W - L - R) / n, bw = Math.min(40, cw * .55), g = '';
  for(var v = lo; v <= hi + 1e-6; v += stp){ g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grid"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" class="ax" text-anchor="end">' + D.wan(v) + '</text>'; }
  g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '" class="zero"/>';
  var bars = ser.map(function(m, i){ var cx = L + cw * (i + .5), a = y(Math.max(0, m.profit)), b = y(Math.min(0, m.profit)); return '<rect x="' + (cx - bw / 2) + '" y="' + a + '" width="' + bw + '" height="' + Math.max(1, b - a) + '" class="' + (m.profit < 0 ? 'bbad' : 'bok') + '"><title>' + m.rec.ym + ' 淨利 ' + N(m.profit) + '</title></rect><text x="' + cx + '" y="' + (H - B + 16) + '" class="ax" text-anchor="middle">' + +m.rec.ym.slice(5) + '月</text>'; }).join('');
  var line = '<polyline points="' + cums.map(function(c, i){ return (L + cw * (i + .5)) + ',' + y(c); }).join(' ') + '" class="cumline"/>';
  var invL = inv > 0 && inv <= hi ? '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(inv) + '" y2="' + y(inv) + '" class="planline"/><text x="' + (W - R) + '" y="' + (y(inv) - 5) + '" class="ax pl" text-anchor="end">開辦投資 ' + D.wan(inv) + '</text>' : '';
  return '<div class="tscroll"><svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="每月淨利與累計淨利">' + g + bars + line + invL + '</svg></div><p class="small">長條＝每月淨利；深色折線＝累計淨利' + (inv > 0 ? '（到虛線＝回本）' : '') + '。</p>';
}
function stackChart(ser){
  return '<div class="stacks">' + ser.map(function(m, i){
    var r = m.rec, base = Math.max(r.rev, m.cost) || 1;
    var seg = FLOW.map(function(f){ return r[f[0]] > 0 ? '<i class="' + f[1] + '" style="height:' + (r[f[0]] / base * 100) + '%"></i>' : ''; }).join('') + (m.profit > 0 ? '<i class="cp" style="height:' + (m.profit / base * 100) + '%"></i>' : '');
    return '<div class="stk' + (i === V.cur ? ' on' : '') + '"><div class="col">' + seg + '</div><small>' + +r.ym.slice(5) + '月</small><em class="' + (m.profit < 0 ? 'neg' : '') + '">' + P(m.margin) + '</em></div>';
  }).join('') + '</div><div class="flowkey">' + FLOW.map(function(f){ var nm = D.REC.filter(function(x){ return x[0] === f[0]; })[0][1].replace(/／.*/, ''); if(f[0] === 'cogs') nm = D.TYPES[S.shop.type].cogsName; return '<span><i class="' + f[1] + '"></i>' + nm + '</span>'; }).join('') + '<span><i class="cp"></i>淨利</span></div><p class="small">每根柱子由下往上是各項成本；最上面綠色是淨利，下面的 % 是淨利率。</p>';
}

/* ---------- AI ---------- */
function factsText(ck){
  var m = ck.m, r = m.rec, L = [];
  L.push('店型：' + D.TYPES[S.shop.type].label + '；月份：' + ck.ym + '；營業天數 ' + r.days);
  L.push('營業額 ' + N(r.rev) + ' 元、來客 ' + N(r.cust) + ' 人、客單價 ' + N(m.ticket) + ' 元、淨利 ' + N(m.profit) + ' 元（淨利率 ' + P(m.margin) + '）' + (r.owner > 0 ? '，已扣老闆薪水 ' + N(r.owner) + ' 元' : ''));
  L.push('損益兩平營業額 ' + (m.be === Infinity ? '無法達到（變動成本超過營業額）' : N(m.be) + ' 元'));
  L.push('燈號：' + ck.lights.map(function(l){ return l.name + ' ' + P(l.v) + '（' + LV[l.lv] + '）'; }).join('、'));
  if(ck.vs) L.push('對照預估：' + ck.vs.slice(0, 3).map(function(v){ return v.name + '達成 ' + P(v.ratio); }).join('、'));
  if(ck.trend.mom) L.push('比上月：營業額 ' + signed(ck.trend.mom.rev, '%') + '、來客 ' + signed(ck.trend.mom.cust, '%') + '、客單價 ' + signed(ck.trend.mom.ticket, '%'));
  if(ck.payback) L.push('回本進度 ' + P(ck.payback.pct));
  L.push('規則診斷：' + ck.dx.map(function(d){ return '［' + LV[d.lv] + '］' + d.title; }).join('；'));
  if(r.note) L.push('店家備註：' + r.note);
  return L.map(function(x){ return '- ' + x; }).join('\n');
}
function aiPrompt(){
  var ck = D.checkup(S, V.cur);
  if(!ck) return '';
  return '你是陪小店老闆看帳的經營顧問。下面是規則計算好的一個月健檢結果，請用親切、白話的繁體中文（台灣用語）寫月報。\n' +
    '規則：\n1. 不要更改或重新計算任何數字，只能引用下面出現過的數字。\n2. 不要提到任何真實的品牌、連鎖店或名人，不要模仿任何人的口吻。\n3. 不確定的地方標示【請查證】；不提供稅務或法律意見。\n' +
    '4. 只回傳 JSON：{"summary":"150 字內的月報摘要","actions":[{"what":"下個月要做的事（20 字內）","how":"怎麼做（60 字內）","check":"下個月看哪個數字判斷有沒有效"}],"ask":"建議問會計師或顧問的一個問題"}，actions 最多 3 項，依重要性排序。\n\n' +
    '健檢結果：\n' + factsText(ck);
}
function applyAi(txt){
  var c = D.cleanAiReport(TOOL_AI.parseJson(txt));
  if(!c.summary && !c.actions.length) throw new Error('讀不到月報內容');
  S.aiNote = JSON.stringify({ym:curRec().ym, r:c}); V.ai = ''; save(); refresh();
}
function mdReport(){
  var ck = D.checkup(S, V.cur); if(!ck) return '';
  var a = aiSaved();
  return '# ' + (S.shop.name || '我的店') + '　' + ymLabel(ck.ym) + ' 月度健檢\n\n' + factsText(ck) + '\n\n## 診斷與建議\n' +
    ck.dx.map(function(d){ return '- **［' + LV[d.lv] + '］' + d.title + '**：' + d.why + (d.todo ? ' 👉 ' + d.todo : ''); }).join('\n') +
    (a ? '\n\n## AI 月報（AI 產生，請自行判斷）\n' + a.summary + '\n' + a.actions.map(function(x, i){ return (i + 1) + '. ' + x.what + '：' + x.how; }).join('\n') : '') +
    '\n\n> 燈號門檻是一般經驗值；本健檢不是會計或稅務建議。\n';
}

function copyText(text, msg){
  function fb(){ var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); toast(msg); }catch(e){ toast('複製失敗，請手動選取'); } ta.remove(); }
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function(){ toast(msg); }, fb); else fb();
}
function aboutHTML(){
  return '<div class="card"><h3>這是什麼</h3><p>開店之後，每個月把營業額、來客數和各項成本填進來，工具會算出客單價、坪效、食材／進貨比、人事比、租金比、主要成本比、水電比、淨利率和損益兩平點，用紅黃綠燈標出哪裡超標，並對照你開店前的預估與上個月、去年同月。</p>' +
    '<h3 style="margin-top:.8rem">怎麼用</h3><ol><li>先看三個範例，或按「空白開始」。</li><li>填店的基本資料和開店前的預估（當初營運計畫書的每月數字）。</li><li>每個月月底按「＋ 新增下個月」填這個月的帳；也可以從試算表一次貼上好幾個月。</li><li>到「🩺 本月健檢」看燈號與診斷，列印或存 PDF 留底。</li></ol>' +
    '<h3 style="margin-top:.8rem">燈號門檻（一般經驗值）</h3><div class="tscroll"><table class="cmp sm"><thead><tr><th>店型</th>' + D.METRICS.map(function(m){ return '<th>' + m.name + '</th>'; }).join('') + '</tr></thead><tbody>' +
    Object.keys(D.TYPES).map(function(t){ var th = D.thresholds(t, S.th); return '<tr><th>' + D.TYPES[t].label + '</th>' + D.METRICS.map(function(m){ return '<td>' + (m.low ? '≤' : '≥') + th[m.k][0] + '／' + (m.low ? '≤' : '≥') + th[m.k][1] + '%</td>'; }).join('') + '</tr>'; }).join('') +
    '</tbody></table></div><p class="small">斜線前是綠燈、後是黃燈界線，超過就是紅燈。這是自訂的一般經驗值，不是法規或官方統計；地點、品項、經營方式不同差很多，請到 ⚙ 改成你自己的標準。</p>' +
    '<p class="small">資料只存在這台裝置的瀏覽器。詳細步驟請看 <a href="manual.html">📖 操作手冊</a>。</p></div>';
}

/* ---------- 彈窗、警語、設定 ---------- */
function openModal(h){ $('modalBox').innerHTML = h; $('modal').classList.add('show'); $('modalBox').scrollTop = 0; var f = $('modalBox').querySelector('button,a,input'); if(f) f.focus(); }
function closeModal(){ $('modal').classList.remove('show'); }
var toastT;
function toast(m){ var o = document.querySelector('.toast'); if(o) o.remove(); var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m; document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(function(){ t.remove(); }, 3000); }
var WARN_HTML = '<h2>⚠ 使用警語</h2><ul>' +
  '<li>燈號門檻（食材比、人事比、租金比等）是依店型整理的<b>一般經驗值</b>，不是法規或官方統計；地點、品項、經營方式不同差異很大，請依自己的狀況在 ⚙ 調整。</li>' +
  '<li>本工具不是會計、稅務或投資建議，算出來的淨利、損益兩平、回本時間都是依你填的數字推估，實際以帳務與會計師意見為準。</li>' +
  '<li>診斷與建議由規則自動產生，只是提醒方向；AI 月報是 AI 產生的文字，可能有錯，請自行判斷。</li>' +
  '<li>範例的店名與數字都是虛構的。連到的其他工具是同一位作者的免費工具。</li>' +
  '<li>資料只存在這台裝置的瀏覽器，不會上傳；換裝置前請先在 ⚙ 下載備份檔。使用 AI 時，健檢數字會直接傳給你選的 AI 服務。</li>' +
  '<li>本工具為非官方工具，與文中提到的 Microsoft Excel、Google 試算表及各家 AI 服務（Google Gemini、OpenAI、Anthropic Claude、OpenRouter、xAI Grok、DeepSeek 等）無隸屬或合作關係；這些名稱為其所有者的商標。</li></ul>';
function showWarn(){ openModal(WARN_HTML + '<div class="vstack"><button class="btn" data-act="close">我知道了</button></div>'); }
function sec(id, title, val, body){ return '<details class="set-sec" data-sec="' + id + '"><summary><span class="sst">' + title + '</span><span class="ssv">' + esc(val) + '</span></summary><div class="set-body">' + body + '</div></details>'; }
function thHTML(){
  var t = S.shop.type, th = D.thresholds(t, S.th), custom = !!(S.th[t]);
  return '<p class="small">目前店型：<b>' + D.TYPES[t].label + '</b>。改了會馬上反映在燈號上（只改這個店型）。</p><div class="threg">' +
    D.METRICS.map(function(m){ return '<div class="thr"><span>' + m.name + '<small>' + (m.low ? '越低越好' : '越高越好') + '</small></span><label>綠燈' + (m.low ? ' ≤' : ' ≥') + '<input type="number" step="0.5" data-th="' + m.k + '.0" value="' + th[m.k][0] + '"></label><label>黃燈' + (m.low ? ' ≤' : ' ≥') + '<input type="number" step="0.5" data-th="' + m.k + '.1" value="' + th[m.k][1] + '"></label></div>'; }).join('') +
    '</div><div class="vstack"><button class="btn alt" data-act="thReset"' + (custom ? '' : ' disabled') + '>恢復這個店型的預設門檻</button></div>';
}
function openSettings(){
  var xl = lsGet('fsize') === 'xl';
  openModal('<div class="bar"><h2 style="flex:1 1 0">⚙ 常用設定</h2><button class="ibtn" data-act="foldall">全部展開／收合</button></div>' +
    sec('th', '🚦 燈號門檻', S.th[S.shop.type] ? '已自訂' : '預設經驗值', thHTML()) +
    sec('data', '資料', '只存在這台裝置', '<p class="small">換電腦或手機前先下載備份檔，再到新裝置還原。</p><div class="vstack"><button class="btn" data-act="backup">下載備份檔</button><button class="btn alt" data-act="restore">從備份檔還原</button><button class="btn red" data-act="wipe">清除全部資料</button></div><input type="file" id="restoreFile" accept=".json,application/json" hidden>') +
    sec('ai', '🤖 AI 設定', window.TOOL_AI ? TOOL_AI.status() : '', window.TOOL_AI ? TOOL_AI.settingsHTML() : '') +
    sec('view', '顯示', xl ? '大字' : '標準字', '<div class="vstack"><button class="btn' + (xl ? ' alt' : '') + '" data-fontsize="m">標準字</button><button class="btn' + (xl ? '' : ' alt') + '" data-fontsize="xl">大字</button></div>') +
    sec('about', '關於本工具', '', '<p>👤 創作者 Mark Tsai（蔡豐全）<br><a href="manual.html#creator">創作者資料與聯絡方式</a></p><div class="vstack"><a class="btn alt" href="manual.html">📖 操作手冊</a><button class="btn alt" data-act="warn">⚠ 使用警語</button>' +
      (standalone ? '' : '<button class="btn alt" data-act="install">📲 加入主畫面</button>') + '</div><p class="small" style="margin-top:.5rem">訪客數 <img src="' + COUNTER + '" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle"></p>') +
    '<div class="vstack"><button class="btn" data-act="close">關閉</button></div>');
  var open = lsJson('fold', []);
  document.querySelectorAll('.set-sec').forEach(function(d){ d.open = open.indexOf(d.dataset.sec) >= 0; d.addEventListener('toggle', saveFold); });
  $('restoreFile').addEventListener('change', restoreFile);
  if(window.TOOL_AI) TOOL_AI.bind(function(){ openSettings(); var d = document.querySelector('.set-sec[data-sec="ai"]'); if(d) d.open = true; });
}
function saveFold(){ var o = []; document.querySelectorAll('.set-sec').forEach(function(d){ if(d.open) o.push(d.dataset.sec); }); lsSet('fold', JSON.stringify(o)); }
function applyView(){ document.documentElement.dataset.fsize = lsGet('fsize') === 'xl' ? 'xl' : 'm'; }

/* ---------- 檔案 ---------- */
function download(name, text, type){ var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:type})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function restoreFile(ev){
  var f = ev.target.files[0]; if(!f) return;
  var rd = new FileReader();
  rd.onload = function(){
    try{ var j = JSON.parse(rd.result); if(j.app !== 'shop-monthly-checkup' || !j.state || !j.state.shop) throw 0; S = D.normState(j.state); V.cur = -1; fixCur(); save(); closeModal(); render(); toast('已還原備份'); }
    catch(e){ toast('這不是開店後月度健檢的備份檔'); }
  };
  rd.readAsText(f);
}

/* ---------- 事件 ---------- */
function goTab(t){ V.tab = t; lsSet('tab', t); document.querySelectorAll('.tabs button').forEach(function(b){ b.setAttribute('aria-selected', b.dataset.tab === t); }); document.querySelectorAll('.panel').forEach(function(s){ s.hidden = s.dataset.p !== t; }); }
function redrawBook(){ $('panel-book').innerHTML = bookHTML(); refresh(); }
var ACT = {
  settings:openSettings, close:closeModal, warn:showWarn, print:function(){ goTab('check'); setTimeout(function(){ window.print(); }, 50); },
  foldall:function(){ var d = document.querySelectorAll('.set-sec'), any = Array.prototype.some.call(d, function(x){ return !x.open; }); d.forEach(function(x){ x.open = any; }); saveFold(); },
  blank:function(){ S = D.blank(); V.cur = 0; V.ai = ''; save(); render(); toast('已建立空白的店，先填基本資料'); },
  addMonth:function(){
    var last = S.months[S.months.length - 1], ym, rec;
    if(last){
      ym = D.nextYm(last.ym);
      rec = D.normRec({ym:ym, days:26, labor:last.labor, owner:last.owner, rent:last.rent, util:last.util, other:last.other}, true);
    } else { ym = D.blank().months[0].ym; rec = D.normRec({ym:ym}, true); }
    S.months.push(rec); V.cur = S.months.length - 1; save(); redrawBook(); toast('已新增 ' + ymLabel(ym) + '（租金、薪資等固定費用先帶上個月的數字）');
  },
  delMonth:function(){ if(!curRec()) return; openModal('<h2>刪除 ' + ymLabel(curRec().ym) + '？</h2><p>這個月的紀錄會刪掉。</p><div class="vstack"><button class="btn red" data-act="delYes">確定刪除</button><button class="btn alt" data-act="close">取消</button></div>'); },
  delYes:function(){ S.months.splice(V.cur, 1); V.cur = Math.min(V.cur, S.months.length - 1); save(); closeModal(); redrawBook(); toast('已刪除'); },
  importRows:function(){
    var r = D.parseRows($('pasteRows').value), msg = $('importMsg');
    if(!r.rows.length){ msg.textContent = '❌ 讀不到任何月份，第一欄要是月份（例如 2026/3）。'; return; }
    S.months = D.normMonths(S.months.concat(r.rows)); V.cur = S.months.length - 1; save(); redrawBook();
    $('importMsg').textContent = '✅ 匯入 ' + r.rows.length + ' 個月' + (r.skipped ? '，略過 ' + r.skipped + ' 列看不懂月份的' : '') + '。對到的欄位：' + r.cols.length + ' 欄。';
  },
  exportCsv:function(){ download((S.shop.name || '我的店') + '-每月紀錄-' + today() + '.csv', '﻿' + D.toCsv(S), 'text/csv'); },
  copyMd:function(){ copyText(mdReport(), '已複製健檢（Markdown）'); },
  aiCopy:function(){ copyText(aiPrompt(), '已複製提示詞，可以貼到任何 AI'); },
  aiReport:function(){
    var out = $('aiOut');
    if(!window.TOOL_AI || !TOOL_AI.ready()){ out.textContent = '還沒有設定 AI 金鑰：到 ⚙ 常用設定 →「🤖 AI 設定」填入，或按「📋 複製提示詞」貼到任何 AI，再按「📥 貼回 AI 回覆」。'; return; }
    V.ai = 'AI 思考中…'; out.textContent = V.ai;
    TOOL_AI.callLLM(aiPrompt(), null, true, function(m){ V.ai = m; out.textContent = m; }).then(function(t){ try{ applyAi(t); }catch(e){ V.ai = '❌ ' + e.message; $('aiOut').textContent = V.ai; } }, function(e){ V.ai = '❌ ' + e.message; $('aiOut').textContent = V.ai; });
  },
  aiPaste:function(){ openModal('<h2>貼回 AI 回覆</h2><p class="small">把 AI 回的 JSON 整段貼進來（前後有其他文字也沒關係）。</p><label class="fld">AI 回覆<textarea id="aiPasteBox" rows="8"></textarea></label><div class="vstack"><button class="btn" data-act="aiPasteApply">套用</button><button class="btn alt" data-act="close">取消</button></div><p class="small" id="aiPasteMsg"></p>'); },
  aiPasteApply:function(){ try{ applyAi($('aiPasteBox').value); closeModal(); toast('已放上 AI 月報'); }catch(e){ $('aiPasteMsg').textContent = '❌ ' + e.message; } },
  thReset:function(){ delete S.th[S.shop.type]; save(); refresh(); openSettings(); toast('已恢復預設門檻'); },
  backup:function(){ download('開店後月度健檢備份-' + today() + '.json', JSON.stringify({app:'shop-monthly-checkup', v:1, saved:new Date().toISOString(), state:S}, null, 1), 'application/json'); },
  restore:function(){ $('restoreFile').click(); },
  wipe:function(){ openModal('<h2>清除全部資料？</h2><p>這台裝置上的資料都會刪掉，無法復原。建議先下載備份檔。</p><div class="vstack"><button class="btn red" data-act="wipeYes">確定清除</button><button class="btn alt" data-act="close">取消</button></div>'); },
  wipeYes:function(){ lsDel('state'); lsDel('cur'); S = defaults(); V.cur = -1; fixCur(); V.ai = ''; closeModal(); render(); toast('已清除'); },
  install:function(){
    var m = ios ? '請按 Safari 下方的「分享」圖示，選「加入主畫面」。' : '請按瀏覽器網址列右側的安裝圖示，或右上角選單的「安裝應用程式／加到主畫面」。';
    if(window._dp){ window._dp.prompt(); window._dp.userChoice.then(function(){ window._dp = null; }); }
    else openModal('<h2>📲 加入主畫面</h2><p>' + m + '</p><div class="vstack"><button class="btn" data-act="close">知道了</button></div>');
  }
};
document.addEventListener('click', function(ev){
  var el = ev.target.closest('[data-act],[data-tab],[data-fontsize],[data-preset],[data-sel]');
  if(!el){ if(ev.target.id === 'modal') closeModal(); return; }
  var ds = el.dataset;
  if(ds.act){ if(el.tagName === 'A') ev.preventDefault(); if(ACT[ds.act]) ACT[ds.act](); return; }
  if(ds.tab){ goTab(ds.tab); return; }
  if(ds.fontsize){ lsSet('fsize', ds.fontsize); applyView(); openSettings(); return; }
  if(ds.preset){ S = D.normState(D.PRESETS[ds.preset].state); V.cur = S.months.length - 1; V.ai = ''; save(); render(); toast('已套用範例：' + D.PRESETS[ds.preset].label.replace(/（.*/, '')); return; }
  if(ds.sel != null){ V.cur = +ds.sel; V.ai = ''; save(); if(ds.go) goTab(ds.go); if(V.tab === 'book') redrawBook(); else refresh(); return; }
});
document.addEventListener('input', function(ev){
  var t = ev.target, ds = t.dataset, v = t.type === 'number' ? (t.value === '' ? '' : Number(t.value)) : t.value;
  if(ds.s){ S.shop[ds.s] = v; if(ds.s === 'type'){ S.shop = D.normShop(S.shop); save(); redrawBook(); return; } }
  else if(ds.p){ S.plan[ds.p] = v; }
  else if(ds.m && curRec()){ curRec()[ds.m] = v; }
  else if(ds.th){
    var a = ds.th.split('.'), t0 = S.shop.type, cur = D.thresholds(t0, S.th);
    if(t.value === '') return;
    cur[a[0]][+a[1]] = Number(t.value);
    var o = JSON.parse(JSON.stringify(S.th)); o[t0] = cur; S.th = D.normTh(o); save(); refresh(); var rb = document.querySelector('[data-act=thReset]'); if(rb) rb.disabled = false; return;
  } else return;
  save(); refresh();
});
// 離開欄位時把空白或超出範圍的數字整理回合法值（只有真的被修正才動，避免吃掉使用者的下一次點擊）
document.addEventListener('change', function(ev){
  var t = ev.target, ds = t.dataset, n;
  if(ds.ym){
    var ym = D.normYm(t.value), rec = curRec();
    if(!ym){ t.value = rec.ym; return; }
    if(ym !== rec.ym && S.months.some(function(m){ return m.ym === ym; })){ toast(ymLabel(ym) + ' 已經有紀錄了'); t.value = rec.ym; return; }
    rec.ym = ym; S.months = D.normMonths(S.months); V.cur = S.months.indexOf(S.months.filter(function(m){ return m.ym === ym; })[0]); save(); redrawBook(); return;
  }
  if(t.type !== 'number') return;
  if(ds.s){ n = D.normShop(S.shop); if(S.shop[ds.s] !== n[ds.s]){ S.shop[ds.s] = n[ds.s]; t.value = n[ds.s]; save(); refresh(); } }
  else if(ds.p){ n = D.normRec(S.plan); if(S.plan[ds.p] !== n[ds.p]){ S.plan[ds.p] = n[ds.p]; t.value = n[ds.p]; save(); refresh(); } }
  else if(ds.m && curRec()){ n = D.normRec(curRec(), true); if(curRec()[ds.m] !== n[ds.m]){ curRec()[ds.m] = n[ds.m]; t.value = n[ds.m]; save(); refresh(); } }
  else if(ds.th){ var a = ds.th.split('.'), th = D.thresholds(S.shop.type, S.th); if(String(th[a[0]][+a[1]]) !== t.value){ t.value = th[a[0]][+a[1]]; } }
});
document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && $('modal').classList.contains('show')) closeModal(); });

/* ---------- 跑馬燈（工作區共用公告，不可關） ---------- */
function initMarquee(){
  var URL_ = "https://script.google.com/macros/s/AKfycbwKX0DNNbY8y4nf90BFTHtxgfqJcHHcZasRrgycl4QAe52_hkjMWSkYk4xOsqU-JPCROw/exec";
  var REFRESH = 20 * 60 * 1000, bar = $('marqueeBar'), track = $('marqueeTrack'), lastKey = null;
  function appendText(c, text){ var re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, li = 0, m; while((m = re.exec(text))){ if(m.index > li) c.appendChild(document.createTextNode(text.slice(li, m.index))); var a = document.createElement('a'); a.href = m[2]; a.textContent = m[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.color = 'inherit'; a.style.textDecoration = 'underline'; c.appendChild(a); li = re.lastIndex; } if(li < text.length) c.appendChild(document.createTextNode(text.slice(li))); }
  function renderM(items){
    if(!items || !items.length) return;
    var k = JSON.stringify(items); if(k === lastKey) return; lastKey = k; track.innerHTML = '';
    var fr = document.createDocumentFragment();
    function pass(){ items.forEach(function(it, i){ if(i > 0) fr.appendChild(document.createTextNode('　★　')); appendText(fr, String(it)); }); }
    pass(); fr.appendChild(document.createTextNode('　★　')); pass(); track.appendChild(fr);
    bar.classList.add('show'); document.body.classList.add('has-marquee');
    track.style.animationDuration = Math.max(track.scrollWidth / 2 / 60, 12) + 's';
  }
  function fetchM(){ fetch(URL_, {method:'POST', body:JSON.stringify({serial:''})}).then(function(r){ return r.json(); }).then(function(d){ if(d && Array.isArray(d.marquee) && d.marquee.length){ lsSet('marquee', JSON.stringify(d.marquee)); renderM(d.marquee); } }).catch(function(){}); }
  renderM(lsJson('marquee', [])); fetchM(); setInterval(fetchM, REFRESH);
}

/* ---------- 啟動 ---------- */
window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); window._dp = e; });
if('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('service-worker.js').catch(function(){});
(function(){ if(!window.TOOL_WATERMARK) return; var w = document.createElement('div'); w.id = 'pdfWatermark'; w.setAttribute('aria-hidden', 'true'); w.innerHTML = '<img alt="" src="' + window.TOOL_WATERMARK + '">'; document.body.appendChild(w); })();
applyView(); render(); initMarquee();
if(!lsGet('warnSeen')){ lsSet('warnSeen', '1'); showWarn(); }
// 測試掛鉤
window._tool = {render:render, get S(){ return S; }, get V(){ return V; }};
})();
