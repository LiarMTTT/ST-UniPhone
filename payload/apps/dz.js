/* UniPhone Runtime App Module: dz (锻造) · v1.2.7 · hash=81b3b2970326 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("dz", { id: "dz", name: "锻造", version: "1.2.7", hash: "81b3b2970326", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/dz.js ---- */
/* 制造 / 锻造（契约 APP，替代外壳里孤岛的 appDZ；驾驶员 10-26：去掉内置配方，以星月为基线）
 * 数据：只读变量 配方（星月 / 孤岛同构）：{ 配方名: { 名称?, 类型, 描述?, 解锁状态, 输入: { 材料, 工具, 条件? }, 输出: { 产物, 副产物?, 随机产物?, 失败副产物? }, 结算: { 成功率, 失败消耗 }, 限制 } }
 *   材料 / 工具 / 产物可以是 { 键: { 数量 } } 或 [{ 物品ID, 数量 }]；键是资产库的物品 ID 或物品名都认。
 * 材料够不够：对照 资产库.物品 的数量（全部物品都算，不按容器过滤；工具只看有没有，不乘次数）。
 * 成功率 0~1 或百分数都认；失败消耗是比例或材料清单。
 * 制造不在前端结算：按星月规则由正文模型读资产库与配方结算（材料不足不结算），这里把带清单的制造指令写进聊天输入框（外壳 deliver）。
 * 每条配方一张默认展开的卡（平板宽度自动两栏）：材料 + 工具 → 产物，次数可调。 */
(function () {
  var st = { type: '', ready: false, count: {}, tip: '', bad: false };

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function text(v) { return v == null ? '' : String(v).trim(); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  // 数量：取开头的数字（「2块」→ 2），没有数字按 1
  function qtyOf(v) { var m = /-?\d+(\.\d+)?/.exec(String(v == null ? '' : v)); return m ? Number(m[0]) : 1; }
  // 「名×数」「名*数」「名 数」或只有名字
  function line(t) { t = text(t); if (!t) return null; var m = /^(.+?)\s*[×xX*＊]\s*(\d+(?:\.\d+)?)\D*$/.exec(t) || /^(.+?)\s+(\d+(?:\.\d+)?)\D*$/.exec(t); return m ? { key: m[1].trim(), qty: Number(m[2]) } : { key: t, qty: 1 }; }
  // { 键: { 数量 } } / { 键: 数量 } / [{ 物品ID|名称, 数量 }] / ["名×数", …] / "名×数、名×数" → [{ key, qty }]
  function entries(v) {
    if (v == null || v === '') return [];
    if (typeof v === 'string') return v.split(/[、，,；;\n]/).map(line).filter(Boolean);
    if (Array.isArray(v)) return v.map(function (x) { if (typeof x !== 'object' || !x) return line(x); var k = text(x.物品ID || x.名称 || x.id || x.name); return k ? { key: k, qty: x.数量 == null ? 1 : qtyOf(x.数量) } : null; }).filter(Boolean);
    if (typeof v === 'object') return Object.keys(v).map(function (k) { var x = v[k]; return { key: k, qty: x && typeof x === 'object' ? (x.数量 == null ? 1 : qtyOf(x.数量)) : (x == null || x === '' ? 1 : qtyOf(x)) }; });
    return [];
  }
  function filled(v) { return v != null && v !== '' && (typeof v !== 'object' || Object.keys(v).length > 0); }
  // 百分数：带 % / ％ 的、或大于 1 的按百分数；解析不出数字返回 NaN（显示原文，不写进指令）
  function pctOf(v) { if (v == null || v === '') return null; var t = String(v).trim(), pc = /[%％]$/.test(t), n = Number(t.replace(/[%％]$/, '')); if (!isFinite(n)) return NaN; return pc || n > 1 ? n / 100 : n; }
  // 物品键 → 名称与现有数量：先当物品 ID 查，查不到再按名称把同名物品的数量加起来
  function stock(S, key) {
    var items = obj(obj(S && S.资产库).物品);
    if (own(items, key)) return { name: assetName(key, items), have: num(assetEntry(key, items).数量) };
    var have = 0, hit = false;
    Object.keys(items).forEach(function (id) { if (assetName(id, items) === key) { hit = true; have += num(assetEntry(id, items).数量); } });
    return { name: key, have: have, unknown: !hit };
  }
  function rate(r) { var c = pctOf(obj(r.结算).成功率); return c === null ? 1 : isNaN(c) ? NaN : Math.max(0, Math.min(1, c)); }
  function failText(r) {
    var f = obj(r.结算).失败消耗;
    if (f == null || f === '') return '';
    if (typeof f === 'object') return '失败时消耗 ' + entries(f).map(function (x) { return x.key + ' ×' + x.qty; }).join('、');
    var c = pctOf(f);
    return isNaN(c) || c === null ? text(f) : '失败时损耗 ' + Math.round(Math.max(0, Math.min(1, c)) * 100) + '% 材料';
  }
  function locked(r) { return /未解锁|已失效|已锁定|^锁定$/.test(text(r.解锁状态)); }
  function conds(r) {
    var raw = obj(r.输入).条件, c = obj(raw), l = obj(r.限制), out = [];
    if (typeof raw === 'string' && raw.trim()) out.push(raw.trim());
    if (Array.isArray(raw)) raw.forEach(function (v) { if (typeof v === 'string' && v.trim()) out.push(v.trim()); });
    Object.keys(c).forEach(function (k) { if (text(c[k])) out.push(k + ' ' + text(c[k])); });
    // 「可重复」默认为真，只在不可重复时提示
    Object.keys(l).forEach(function (k) { var v = l[k]; if (k === '可重复') { if (v === false || v === '否') out.push('不可重复'); return; } if (v === true) out.push(k); else if (v !== false && text(v)) out.push(k + ' ' + text(v)); });
    return out;
  }
  function recipes(S) {
    var all = obj(S && S.配方);
    return Object.keys(all).filter(function (k) { return all[k] && typeof all[k] === 'object'; }).map(function (k) {
      var r = all[k], n = Math.max(1, Math.floor(st.count[k] || 1)), rawIn = r.输入, inp = obj(rawIn);
      // 整个「输入」写成数组或一段文字时当作材料清单
      var rawMats = Array.isArray(rawIn) || typeof rawIn === 'string' ? rawIn : inp.材料, unparsed = filled(rawMats) && !entries(rawMats).length ? text(typeof rawMats === 'object' ? JSON.stringify(rawMats) : rawMats) : '';
      var mats = entries(rawMats).map(function (m) { var s = stock(S, m.key); return { key: m.key, name: s.name, need: m.qty * n, have: s.have, ok: s.have >= m.qty * n }; });
      var tools = entries(inp.工具).map(function (m) { var s = stock(S, m.key); return { key: m.key, name: s.name, need: m.qty || 1, have: s.have, ok: s.have >= (m.qty || 1) }; });
      var out = obj(r.输出), prods = entries(out.产物).map(function (p) { return { name: stock(S, p.key).name, qty: p.qty * n }; });
      var extras = [['副产物', out.副产物], ['随机产物', out.随机产物], ['失败副产物', out.失败副产物]].map(function (e) { return [e[0], entries(e[1]).map(function (p) { return stock(S, p.key).name + ' ×' + p.qty; }).join('、')]; }).filter(function (e) { return e[1]; });
      var lock = locked(r), ready = !lock && !unparsed && mats.every(function (m) { return m.ok; }) && tools.every(function (m) { return m.ok; });
      return { id: k, r: r, name: text(r.名称) || k, type: text(r.类型) || '其他', n: n, mats: mats, tools: tools, prods: prods, extras: extras, chance: rate(r), rawRate: text(obj(r.结算).成功率), fail: failText(r), conds: conds(r), lock: lock, ready: ready, unparsed: unparsed };
    });
  }

  function overview(rows) {
    var ready = rows.filter(function (x) { return x.ready; }).length, lock = rows.filter(function (x) { return x.lock; }).length;
    return '<section class="dz-over"><div class="dz-big"><b>' + ready + '</b><span>现在能做</span></div>' +
      '<div class="dz-mini"><span><i style="--c:var(--tw-primary)"></i>配方 ' + rows.length + '</span><span><i style="--c:#e5484d"></i>缺料 ' + (rows.length - ready - lock) + '</span><span><i style="--c:var(--tw-outline)"></i>未解锁 ' + lock + '</span></div></section>';
  }
  function bubble(cls, name, right, sub) { return '<span class="dz-b ' + cls + '"><span class="dz-b-top"><b>' + esc(name) + '</b><em>' + esc(right) + '</em></span>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>'; }
  function card(x, ctx) {
    var pct = isNaN(x.chance) ? null : Math.round(x.chance * 100);
    return '<article class="dz-card' + (x.lock ? ' dz-locked' : x.ready ? ' dz-ready' : '') + '">' +
      '<header class="dz-head"><b>' + esc(x.name) + '</b><span class="dz-type">' + esc(x.type) + '</span>' + (x.lock ? '<span class="dz-lock">' + TW.ui.glyph('lock') + esc(text(x.r.解锁状态)) + '</span>' : x.ready ? '<span class="dz-ok">能做</span>' : '<span class="dz-short">缺料</span>') + '</header>' +
      (text(x.r.描述 || x.r.效果) ? '<p class="dz-desc">' + esc(x.r.描述 || x.r.效果) + '</p>' : '') +
      '<div class="dz-formula"><div class="tw-flow dz-ins">' +
        (x.unparsed ? '<span class="dz-b dz-miss"><span class="dz-b-top"><b>材料格式不明</b></span><small>' + esc(x.unparsed) + '</small></span>' : '') +
        (x.mats.length ? x.mats.map(function (m) { return bubble(m.ok ? 'dz-mat' : 'dz-mat dz-miss', m.name, m.have + ' / ' + m.need, m.ok ? '' : '还差 ' + (m.need - m.have)); }).join('') : x.unparsed ? '' : '<span class="dz-none">不消耗材料</span>') +
        x.tools.map(function (t) { return bubble(t.ok ? 'dz-tool' : 'dz-tool dz-miss', t.name, t.ok ? '有' : '没有', '工具 · 不消耗'); }).join('') +
      '</div><div class="dz-arrow">' + TW.ui.glyph('right') + '</div><div class="tw-flow dz-outs">' +
        (x.prods.length ? x.prods.map(function (p) { return bubble('dz-prod', p.name, '×' + p.qty, ''); }).join('') : '<span class="dz-none">产物未写明</span>') +
      '</div></div>' +
      (x.extras.length ? '<p class="dz-extra">' + x.extras.map(function (e) { return '<span>' + e[0] + '：' + esc(e[1]) + '</span>'; }).join('') + '</p>' : '') +
      '<div class="dz-meta">' + (pct === null ? '<span class="dz-cond">成功率：' + esc(x.rawRate) + '</span>' : '<span class="dz-rate"><i>成功率</i><span class="dz-bar"><em style="width:' + pct + '%"></em></span><b>' + pct + '%</b></span>') +
        (x.fail ? '<span class="dz-fail">' + esc(x.fail) + '</span>' : '') + x.conds.map(function (c) { return '<span class="dz-cond">' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<footer class="dz-foot"><span class="dz-step"><button type="button" aria-label="减一次" data-ph-act="' + ctx.act('cnt', x.id, -1) + '">−</button><b>' + x.n + '</b><button type="button" aria-label="加一次" data-ph-act="' + ctx.act('cnt', x.id, 1) + '">+</button></span>' +
        TW.ui.btn(x.lock ? '未解锁' : '制造 ' + x.n + ' 次', ctx.act('craft', x.id), x.ready ? 'filled' : 'tonal', 'tool', { disabled: x.lock }) + '</footer></article>';
  }

  // 写进输入框的制造指令：带配方、次数、材料现有 / 所需、工具、产物、成功率，交给正文模型按规则结算
  function order(x) {
    return '【制造】按配方「' + x.name + '」制造 ' + x.n + ' 次。\n' +
      '材料：' + (x.unparsed ? '（格式不明，原文：' + x.unparsed + '）' : x.mats.length ? x.mats.map(function (m) { return m.name + ' 需 ' + m.need + '（现有 ' + m.have + '）'; }).join('；') : '无') + '\n' +
      (x.tools.length ? '工具：' + x.tools.map(function (t) { return t.name + (t.ok ? '（有）' : '（没有）'); }).join('；') + '\n' : '') +
      '预期产物：' + (x.prods.map(function (p) { return p.name + ' ×' + p.qty; }).join('；') || '按配方') + '\n' +
      (isNaN(x.chance) ? '成功率按配方原文：' + x.rawRate : '成功率 ' + Math.round(x.chance * 100) + '%') + (x.fail ? '；' + x.fail : '') + '。\n' +
      '请按配方与资产库结算：材料不足就不结算；成功则扣除材料、写入产物、同步容器并追加流转记录。';
  }

  TW.register({
    id: 'dz',
    view: function (ctx) {
      var all = recipes(ctx.S), types = {}, meta = A('dz') || {};
      all.forEach(function (x) { types[x.type] = (types[x.type] || 0) + 1; });
      var rows = all.filter(function (x) { return (!st.type || x.type === st.type) && (!st.ready || x.ready); });
      var h = TW.ui.head(meta.n || '制造', all.length ? all.length + ' 条配方' : '', [], ctx.back);
      if (!all.length) return h + TW.ui.empty('tool', '还没有配方', '剧情里学到、设计出或发现的配方会出现在这里；制造时按资产库核对材料。');
      h += overview(all) + TW.ui.status(st.tip, st.bad);
      h += '<div class="dz-filters">' + TW.ui.chips([{ key: '', label: '全部', count: all.length }].concat(Object.keys(types).map(function (t) { return { key: t, label: t, count: types[t] }; })), st.type, function (k) { return ctx.act('filter', k); }) +
        '<button type="button" class="dz-readybtn" aria-pressed="' + st.ready + '" data-ph-act="' + ctx.act('ready') + '">只看能做的</button></div>';
      if (!rows.length) return h + TW.ui.empty('filter', '没有符合的配方', st.ready ? '现在材料都不够，去攒攒材料吧。' : '换个类型看看。');
      return h + '<div class="tw-cols dz-cols">' + rows.map(function (x) { return card(x, ctx); }).join('') + '</div>';
    },
    actions: {
      filter: function (ctx, k) { st.type = k; },
      ready: function () { st.ready = !st.ready; },
      cnt: function (ctx, id, d) { st.count[id] = Math.max(1, Math.min(99, Math.floor(st.count[id] || 1) + Number(d))); },
      craft: function (ctx, id) {
        var x = recipes(ctx.S).find(function (r) { return r.id === id; });
        if (!x) return;
        if (x.lock) { st.tip = '「' + x.name + '」还没解锁'; st.bad = true; return; }
        var t = order(x);
        if (hasContentControlTags(t)) { st.tip = '配方里带有变量控制标记，已拒绝写入'; st.bad = true; return; }
        st.tip = x.ready ? '' : '材料不够，指令照样写进了输入框，结算时会按「材料不足不结算」处理'; st.bad = false;
        deliver(t, false).then(function (msg) { st.tip = (x.ready ? '' : '材料不够；') + (msg || '已写入输入框'); st.bad = false; render(true); }, function (e) { st.tip = e && e.message ? e.message : '写入输入框失败'; st.bad = true; render(true); });
      },
    },
    leave: function () { st.tip = ''; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
