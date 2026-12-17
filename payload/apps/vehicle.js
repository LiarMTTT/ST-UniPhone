/* UniPhone Runtime App Module: vehicle (载具) · v1.2.8 · hash=11be0906b8b6 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("vehicle", { id: "vehicle", name: "载具", version: "1.2.8", hash: "11be0906b8b6", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/vehicle.js ---- */
/* 载具（契约 APP，替代孤岛 IslandUI 的载具页）
 * 数据：变量 载具（孤岛真卡在顶层也投影一份；没有时读 island.载具）。孤岛字段：载具类型、品牌型号、牌号、所在位置、所在空间、坐标、移动状态、
 *   燃油 / 电池 { 类型, 余量, 容量, 百分比 }、座位 { 驾驶舱, 生活舱, 分配 }、能源系统、耐久、性能 { 极速, 续航, 载物 }、驾驶者、当前乘员、
 *   外观、内饰、购入来源、能源、备注；星月另有 车牌、识别码、驾驶权限、座位详情、储物空间、维护状态、入口列表，一并显示。
 * 不再有详情页：每辆一张默认展开的卡（平板宽度自动两栏）：油量 / 电量读数条、能源互联、性能、车内人员、档案、备注。
 * 招牌模块「车队」：几辆、在跑几辆，每辆的能源余量一眼看到。
 * 删除走 TW.vars.remove（有宿主删除桥交给宿主「载具/名」，否则直接改变量），面板确认、绑定聊天；关联着移动营地的载具不能删（与孤岛原版一致）。 */
(function () {
  var st = { confirm: '', scope: '', tip: '', bad: false };
  var MOVING = /行驶中|航行中|飞行中|移动中|行进中|^(行驶|航行|飞行|行进)$/, STILL = /未|停止|停/;
  var NOBODY = /^(无|空|空置|暂无|—|-|未知|无人)?$/;
  function moving(x) { var v = text(x.移动状态); return MOVING.test(v) && !STILL.test(v); }

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  // 星月的储物空间等是对象：摊成「键：值；…」（值还是对象就再摊一层），不显示 [object Object]
  function text(v, deep) {
    if (v == null) return '';
    if (Array.isArray(v)) return v.map(function (x) { return text(x, deep); }).filter(Boolean).join('、');
    if (typeof v === 'object') return (deep || 0) > 1 ? '' : Object.keys(v).map(function (k) { var t = text(v[k], (deep || 0) + 1); return t ? k + '：' + t : k; }).join('；');
    return String(v).trim();
  }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function num(v) { return v === null || v === undefined || v === '' || !isFinite(Number(v)) ? null : Number(v); }
  function normalizeVehicle(v) {
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
    if (typeof v === 'number' || (typeof v === 'string' && /^[+-]?\d+(?:\.\d+)?$/.test(v.trim()))) {
      var n = Number(v);
      if (!isFinite(n) || n <= 0) return null;
      return { 载具类型: '已拥有载具', 移动状态: n > 1 ? '已登记 ×' + Math.round(n) : '已登记', 备注: n > 1 ? '数量：' + Math.round(n) : '' };
    }
    if (typeof v === 'string') {
      var s = v.trim();
      if (!s || /^(0|false|无|未拥有|已移除)$/i.test(s)) return null;
      return { 载具类型: '已拥有载具', 移动状态: '已登记', 备注: s };
    }
    if (v === true) return { 载具类型: '已拥有载具', 移动状态: '已登记' };
    return null;
  }
  function hasValidVehicle(map) {
    return Object.keys(map).some(function (k) { return !!normalizeVehicle(map[k]); });
  }
  function fleetSource(S) {
    var top = obj(S && S.载具);
    if (hasValidVehicle(top)) return { map: top, path: ['载具'] };
    var isl = obj(obj(S && S.island).载具);
    if (hasValidVehicle(isl)) return { map: isl, path: ['island', '载具'] };
    if (Object.keys(top).length) return { map: top, path: ['载具'] };
    if (Object.keys(isl).length) return { map: isl, path: ['island', '载具'] };
    return { map: {}, path: ['载具'] };
  }
  function fleet(S) { return fleetSource(S).map; }
  function rows(S) {
    var a = fleet(S), out = [];
    Object.keys(a).forEach(function (k) {
      var norm = normalizeVehicle(a[k]);
      if (norm) out.push({ name: k, x: norm });
    });
    return out;
  }

  function person(S, v) {
    v = text(v);
    if (NOBODY.test(v)) return '';
    if (TW.ui.personLabel) return TW.ui.personLabel(S, v);
    return /^(?:玩家|\{\{user\}\}|user)$/i.test(v) ? text(obj(obj(S && S.island).player).callname) || text(obj(S && S.user).姓名) || '你' : v;
  }
  function people(v) { return Array.isArray(v) ? v.map(text).filter(Boolean) : text(v).split(/[、，,]/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function lockedByCamp(S, name) { var c = obj(obj(S && S.island).camps); return Object.keys(c).some(function (k) { return obj(c[k]).vehicleId === 'vehicle:' + name; }); }

  // 油量 / 电量：比例 = 余量 ÷ 容量（容量 > 0），否则用百分比；没有这个系统时显示「不适用」
  function reading(g, unit) {
    g = obj(g);
    function amount(value, expected) {
      if (typeof value === 'number') return num(value);
      if (typeof value !== 'string') return null;
      var m = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(L|升|kWh|千瓦时|%|％)?$/i.exec(value.trim());
      if (!m) return null;
      var suffix = (m[2] || '').toLowerCase().replace('升', 'l').replace('千瓦时', 'kwh').replace('％', '%');
      return !suffix || suffix === expected.toLowerCase() ? num(m[1]) : null;
    }
    var left = amount(g.余量, unit), cap = amount(g.容量, unit);
    var pct = cap > 0 && left !== null ? left / cap * 100 : amount(g.百分比, '%');
    return { left: left, cap: cap, pct: pct === null ? null : Math.max(0, Math.min(100, pct)) };
  }
  function gauge(label, g, unit) {
    g = obj(g);
    var type = text(g.类型), info = reading(g, unit), left = info.left, cap = info.cap, pct = info.pct;
    var na = /^(无|无燃油|无电池|无系统|不适用)/.test(type) && !/汽油|柴油|电池组/.test(type) && !(left > 0) && !(cap > 0);
    if (na) return '<div class="vh-gauge vh-na"><span class="vh-g-top"><i>' + label + '</i><small>不适用</small></span><span class="vh-g-bar"><em style="width:0"></em></span><small>' + esc(type) + '</small></div>';

    var lvl = pct === null ? '' : pct < 20 ? ' vh-low' : pct < 45 ? ' vh-mid' : '';
    return '<div class="vh-gauge' + lvl + '"><span class="vh-g-top"><i>' + label + (type ? ' · ' + esc(type) : '') + '</i><b>' + (pct === null ? '待检查' : Math.round(pct) + '%') + '</b></span>' +
      '<span class="vh-g-bar"><em style="width:' + (pct || 0) + '%"></em></span><small>' + (left === null ? '余量待检查' : left) + ' / ' + (cap === null ? '容量待检查' : cap) + ' ' + unit + '</small></div>';
  }

  function kw(v) { v = num(v); return v === null ? '待检查' : (Math.round(v * 10) / 10) + ' kW'; }
  function energy(es) {
    if (!es || typeof es !== 'object') return '';
    var sun = obj(es.太阳能), hy = obj(es.混动), net = num(es.电池净功率), src = text(es.充电来源);
    var netTxt = net === null ? '待检查' : net > 0 ? '净充电 ' + kw(net) : net < 0 ? '净放电 ' + kw(-net) : '不充不放';
    return '<div class="vh-energy"><div class="vh-e-head">' + TW.ui.glyph('bolt') + '<b>能源互联</b>' + (text(es.蓄电策略) ? '<span>' + esc(text(es.蓄电策略)) + '</span>' : '') + '</div><div class="tw-flow">' +
      '<span class="vh-e' + (/太阳能/.test(src) && num(sun.当前功率) > 0 ? ' vh-on' : '') + '">' + TW.ui.glyph('sun') + '<span><b>太阳能 · ' + esc(text(sun.状态) || '待检查') + '</b><small>' + kw(sun.当前功率) + ' / 额定 ' + kw(sun.额定功率) + '</small></span></span>' +
      '<span class="vh-e' + (/混动/.test(src) && num(hy.发电功率) > 0 ? ' vh-on' : '') + '">' + TW.ui.glyph('fuel') + '<span><b>混动 · ' + esc(text(hy.状态) || '待检查') + '</b><small>' + esc(text(hy.模式) || '—') + ' · 发电 ' + kw(hy.发电功率) + '</small></span></span>' +
      '<span class="vh-e' + (net > 0 ? ' vh-on' : '') + '">' + TW.ui.glyph('battery') + '<span><b>' + netTxt + '</b><small>来源 ' + esc(src || '—') + '</small></span></span>' +
      '</div></div>';
  }
  function crew(S, x) {
    var seat = obj(x.座位), assign = obj(seat.分配), driver = person(S, x.驾驶者), list = [], seen = {};
    if (driver) { list.push({ who: driver, role: '驾驶', seat: text(assign[x.驾驶者] || assign[driver]) || '驾驶位' }); seen[driver] = 1; }
    people(x.当前乘员).forEach(function (p) { p = person(S, p); if (p && !seen[p]) { seen[p] = 1; list.push({ who: p, role: '乘坐', seat: text(assign[p]) }); } });
    var detail = obj(x.座位详情); // 星月：座位名 → { 座位类型, 占用者, 安全带状态, 可用状态, 备注 }
    Object.keys(detail).forEach(function (k) { var d = obj(detail[k]), p = person(S, d.占用者); if (p && !seen[p]) { seen[p] = 1; list.push({ who: p, role: '乘坐', seat: k }); } });
    var seats = [num(seat.驾驶舱) !== null ? '驾驶舱 ' + num(seat.驾驶舱) + ' 座' : '', num(seat.生活舱) !== null ? '生活舱 ' + num(seat.生活舱) + ' 座' : ''].filter(Boolean).join(' · ');
    return '<div class="vh-crew"><div class="vh-sub">' + TW.ui.glyph('seat') + '<b>车内 ' + list.length + ' 人</b>' + (seats ? '<span>' + seats + '</span>' : '') + '</div>' +
      (list.length ? '<div class="tw-flow">' + list.map(function (c) { return '<span class="vh-p' + (c.role === '驾驶' ? ' vh-driver' : '') + '"><i>' + esc(c.who.slice(0, 1)) + '</i><span><b>' + esc(c.who) + '</b><small>' + c.role + (c.seat ? ' · ' + esc(c.seat) : '') + '</small></span></span>'; }).join('') + '</div>' : '<p class="vh-empty">暂无乘员</p>') + '</div>';
  }
  function card(S, r, ctx) {
    var x = r.x, perf = obj(x.性能), look = obj(x.外观), inner = obj(x.内饰), going = moving(x);
    var fuelObj = x.燃油 && typeof x.燃油 === 'object' && !Array.isArray(x.燃油) ? x.燃油 : null;
    var batObj = x.电池 && typeof x.电池 === 'object' && !Array.isArray(x.电池) ? x.电池 : null;
    var xy = obj(x.坐标), cx = num(xy.x), cy = num(xy.y);
    var hasReading = reading(fuelObj, 'L').left !== null || reading(batObj, 'kWh').left !== null;
    var range = text(perf.续航) === '待检查，能源余量未确认' && hasReading ? '车机读数未同步' : text(perf.续航);
    var stats = [['耐久', x.耐久], ['续航', range], ['极速', perf.极速], ['载重', perf.载物], ['维护', x.维护状态]].filter(function (p) { return text(p[1]); });
    if (typeof x.性能 === 'string' && text(x.性能)) stats.push(['性能', x.性能]);
    var energyStr = [hasReading && text(x.能源) === '待检查' ? '' : text(x.能源), (!fuelObj && typeof x.燃油 === 'string') ? text(x.燃油) : '', (!batObj && typeof x.电池 === 'string') ? text(x.电池) : ''].filter(Boolean).join(' · ');
    var lookStr = typeof x.外观 === 'string' ? text(x.外观) : [text(look.颜色), text(look.涂装特征)].filter(Boolean).join(' · ');
    var innerStr = typeof x.内饰 === 'string' ? text(x.内饰) : [text(inner.风格), text(inner.配置)].filter(Boolean).join(' · ');
    var archive = [['牌号', x.牌号 || x.车牌], ['识别码', x.识别码], ['所在空间', x.所在空间], ['能源', energyStr], ['驾驶权限', x.驾驶权限], ['购入来源', x.购入来源],
      ['外观', lookStr], ['内饰', innerStr], ['储物', x.储物空间], ['入口', x.入口列表]].filter(function (p) { return text(p[1]); });
    var locked = lockedByCamp(S, r.name);
    return '<article class="vh-card' + (going ? ' vh-moving' : '') + '">' +
      '<header class="vh-head"><div><span class="vh-kind">' + esc([text(x.载具类型) || '载具', text(x.品牌型号)].filter(Boolean).join(' · ')) + '</span><b>' + esc(r.name) + '</b></div>' +
        '<span class="vh-state">' + esc(text(x.移动状态) || '状态待检查') + '</span></header>' +
      '<p class="vh-where">' + TW.ui.glyph('pin') + esc(text(x.所在位置) || text(x.所在空间) || '位置待检查') + (cx !== null && cy !== null ? '<small>x ' + cx.toFixed(3) + ' / y ' + cy.toFixed(3) + '</small>' : '') + '</p>' +
      ((fuelObj || batObj) ? '<div class="vh-gauges">' + (fuelObj ? gauge('燃油', fuelObj, 'L') : '') + (batObj ? gauge('电池', batObj, 'kWh') : '') + '</div>' : '') +
      energy(x.能源系统) +
      (stats.length ? '<div class="vh-stats">' + stats.map(function (p) { return '<span><i>' + p[0] + '</i><b>' + esc(text(p[1])) + '</b></span>'; }).join('') + '</div>' : '') +
      crew(S, x) +
      (archive.length ? '<dl class="vh-dl">' + archive.map(function (p) { return '<dt>' + p[0] + '</dt><dd>' + esc(text(p[1])) + '</dd>'; }).join('') + '</dl>' : '') +
      (text(x.备注) ? '<p class="vh-note">' + esc(text(x.备注)) + '</p>' : '') +
      '<footer class="vh-foot">' + (locked ? '<span class="vh-keep">移动营地关联中 · 保留档案</span>' : '<button type="button" class="vh-del" data-ph-act="' + ctx.act('askdel', r.name) + '">' + TW.ui.glyph('trash') + '删除档案</button>') + '</footer></article>';
  }
  function overview(S, list) {
    var goingN = list.filter(function (r) { return moving(r.x); }).length;
    return '<section class="vh-over"><div class="vh-big"><b>' + list.length + '</b><span>辆载具</span></div><div class="vh-mini">' + list.map(function (r) {
      var pf = reading(r.x.燃油, 'L').pct, pb = reading(r.x.电池, 'kWh').pct;
      var p = pf !== null && pb !== null ? Math.min(pf, pb) : pf !== null ? pf : pb;
      return '<span><i>' + esc(r.name) + '</i><span class="vh-mbar' + (p !== null && p < 20 ? ' vh-low' : '') + '"><em style="width:' + (p === null ? 0 : Math.round(p)) + '%"></em></span><b>' + (p === null ? '—' : Math.round(p) + '%') + '</b></span>';
    }).join('') + '<small>' + (goingN ? goingN + ' 辆在路上 · ' : '') + '余量取油、电里较低的那个</small></div></section>';
  }

  TW.register({
    id: 'vehicle',
    view: function (ctx) {
      var list = rows(ctx.S);
      var h = TW.ui.head('载具', list.length ? list.length + ' 辆' : '', [], ctx.back) + TW.ui.status(st.tip, st.bad);
      if (!list.length) return h + TW.ui.empty('wheel', '暂无载具档案', '抽到并交付、或在剧情里实际获得的载具会登记在这里。');
      return h + overview(ctx.S, list) + '<div class="tw-cols vh-cols">' + list.map(function (r) { return card(ctx.S, r, ctx); }).join('') + '</div>';
    },
    overlay: function (ctx) {
      if (!st.confirm) return '';
      return TW.ui.sheet('删除载具档案', [{ icon: 'trash', label: '删除「' + st.confirm + '」的档案', desc: '直接写入当前楼层变量，不可恢复；剧情里实际取得的事实不受影响。', act: ctx.act('dodel'), tone: 'danger' }], ctx.act('nodel'));
    },
    actions: {
      askdel: function (ctx, name) {
        if (!own(fleet(ctx.S), name)) return;
        if (lockedByCamp(ctx.S, name)) { st.tip = '该载具正在关联移动营地，不能单独删除档案'; st.bad = true; return; }
        st.confirm = name; st.scope = chatScopeId(); st.tip = '';
      },
      nodel: function () { st.confirm = ''; },
      dodel: function (ctx) {
        var name = st.confirm; st.confirm = '';
        if (!name) return;
        if (st.scope !== chatScopeId()) { st.tip = '聊天已切换，这次删除作废'; st.bad = true; return; }
        var src = fleetSource(ctx.S);
        TW.vars.remove(src.path.concat([name])).then(function () { st.tip = '已删除「' + name + '」的档案'; st.bad = false; render(true); }, function (e) { st.tip = e && e.message ? e.message : '删除失败'; st.bad = true; render(true); });
      },
    },
    leave: function () { st.confirm = ''; st.tip = ''; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
