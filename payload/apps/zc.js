/* UniPhone Runtime App Module: zc (资产) · v1.2.8 · hash=17777c0680ca · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("zc", { id: "zc", name: "资产", version: "1.2.8", hash: "17777c0680ca", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/zc.js ---- */
/* 资产（契约 APP，替代外壳原生的 appZC / assetDetail）
 * 数据：变量 资产库（物品 / 容器：随身、仓储、放置），钱包读 user.现金、user.存款。
 * 招牌模块「钱包与构成」：现金、存款，加上按类型的物品构成条（点图例只看那类）。
 * 页头一行：返回 + 页签（物品 / 存放）+ 多选。物品与存放都是流式气泡：宽度随内容、高度不等，
 *   气泡本身按存放位置着色（随身橙、仓储黄、放置绿、未归位灰），点进详情（外壳的 subSel 子页面，系统返回先回列表）。
 * 写操作沿用外壳的 ast: 动作与状态（assetState / assetCommit，经宿主 __isphGrowth 改变量、追加流水）；
 *   迁移目标是底部面板，删除是面板确认（不弹浏览器确认框）。 */
(function () {
  var TYPE_COLORS = { 消耗品: '#12a594', 工具: '#0090ff', 食物: '#f76b15', 材料: '#8e4ec6', 情报: '#5b5bd6', 武器: '#e5484d', 装备: '#3e63dd', 药品: '#30a46c', 饮品: '#00a2c7', 衣物: '#e54666', 其他: '#8b8d98' };
  var SPARE = ['#d6409f', '#29a383', '#ffc53d', '#ab4aba', '#86ead4', '#bdee63'];
  var QUALITY = { 普通: '#8b8d98', 良好: '#30a46c', 优良: '#30a46c', 精良: '#0090ff', 稀有: '#8e4ec6', 史诗: '#f76b15', 传说: '#ffc53d' };
  var PLAIN = { 普通: 1, 完好: 1, '': 1 }; // 品质 / 状态是这些值时气泡里不写小字
  var LOCS = ['随身', '仓储', '放置', '未归位', '归属冲突'];
  var st = { type: '', loc: '', confirm: null };

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function text(v) { return v == null ? '' : String(v).trim(); }
  function color(map, k) {
    if (map[k]) return map[k];
    var h = 0; for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
    return SPARE[h % SPARE.length];
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(v) { return num(v).toLocaleString('zh-CN'); }
  function lib(S) { return obj(S && S.资产库); }
  function list(S) {
    var items = obj(lib(S).物品);
    return Object.keys(items).map(function (id) { var x = assetEntry(id, items), loc = assetLocation(S, id); return { id: id, x: x, name: assetName(id, items), type: text(x.类型) || '其他', qty: num(x.数量), loc: loc }; });
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  // 当前筛选（类型、位置）下看得见的物品
  function visible(rows) { return rows.filter(function (r) { return (!st.type || r.type === st.type) && (!st.loc || r.loc.kind === st.loc); }); }
  // 多选只作用在看得见的物品上：换筛选时把看不见的从已选里去掉
  function trimSelection(S) { var d = assetState(), ids = visible(list(S)).map(function (r) { return r.id; }); d.selected = d.selected.filter(function (id) { return ids.indexOf(id) >= 0; }); }
  function locColor(kind) { return kind === '随身' ? '#f0a65a' : kind === '仓储' ? '#eedb55' : kind === '放置' ? '#62f27d' : 'var(--tw-outline)'; }

  // 气泡：名称 ×数量；品质、状态不是「普通 / 完好」时多一行小字（所以高度不等）
  function bubble(r, act, picked) {
    var q = text(r.x.品质), s = text(r.x.状态), meta = [PLAIN[q] ? '' : '<span style="color:' + color(QUALITY, q) + '">' + esc(q) + '</span>', PLAIN[s] ? '' : esc(s)].filter(Boolean).join(' · ');
    return '<button type="button" class="zc-bub' + (picked ? ' zc-picked' : '') + '" style="--c:' + locColor(r.loc.kind) + '" data-ph-act="' + esc(act) + '">' +
      (picked != null ? '<i class="zc-tick">' + TW.ui.glyph(picked ? 'square-check' : 'square') + '</i>' : '') +
      '<span class="zc-bub-main"><b>' + esc(r.name) + '</b><em>×' + r.qty + '</em></span>' + (meta ? '<small>' + meta + '</small>' : '') + '</button>';
  }

  // ---------- 钱包与构成 ----------
  function hero(S, rows, ctx) {
    var u = obj(S && S.user), hasMoney = '现金' in u || '存款' in u, count = {};
    rows.forEach(function (r) { count[r.type] = (count[r.type] || 0) + 1; });
    var types = Object.keys(count).sort(function (a, b) { return count[b] - count[a]; });
    var h = '<section class="zc-hero">';
    if (hasMoney) h += '<div class="zc-wallet"><div><span class="zc-kicker">现金</span><b>' + money(u.现金) + '</b></div><div class="zc-dep"><span class="zc-kicker">存款</span><b>' + money(u.存款) + '</b></div></div>';
    if (rows.length) {
      h += '<div class="zc-comp-head"><span class="zc-kicker">物品构成</span><small>' + rows.length + ' 条 · 共 ' + rows.reduce(function (a, r) { return a + r.qty; }, 0) + ' 件</small></div>' +
        '<div class="zc-comp">' + types.map(function (t) { return '<i style="flex:' + count[t] + ';--c:' + color(TYPE_COLORS, t) + '"' + (st.type && st.type !== t ? ' class="zc-dim"' : '') + '></i>'; }).join('') + '</div>' +
        '<div class="zc-legend">' + types.map(function (t) {
          return '<button type="button" class="zc-leg' + (st.type === t ? ' zc-on' : '') + '" aria-pressed="' + (st.type === t) + '" data-ph-act="' + ctx.act('type', t) + '"><i style="--c:' + color(TYPE_COLORS, t) + '"></i>' + esc(t) + '<small>' + count[t] + '</small></button>';
        }).join('') + '</div>';
    }
    return h + '</section>';
  }

  // ---------- 物品 ----------
  function itemsTab(S, rows, ctx) {
    var d = assetState(), sel = d.selected, byType = rows.filter(function (r) { return !st.type || r.type === st.type; });
    var shown = visible(rows), count = {}, allOn = shown.length > 0 && shown.every(function (r) { return sel.indexOf(r.id) >= 0; });
    byType.forEach(function (r) { count[r.loc.kind] = (count[r.loc.kind] || 0) + 1; });
    var h = '<div class="zc-locs">' + LOCS.filter(function (k) { return count[k] || st.loc === k; }).map(function (k) {
      return '<button type="button" class="zc-locf' + (st.loc === k ? ' zc-on' : '') + '" style="--c:' + locColor(k) + '" aria-pressed="' + (st.loc === k) + '" data-ph-act="' + ctx.act('loc', k) + '"><i></i>' + k + '<small>' + (count[k] || 0) + '</small></button>';
    }).join('') + (st.type ? '<button type="button" class="zc-link" data-ph-act="' + ctx.act('type', '') + '">' + esc(st.type) + ' ×</button>' : '') + '</div>';
    if (d.tip) h += TW.ui.status(d.tip, !/^已/.test(d.tip) && d.tip !== '正在保存…');
    if (!rows.length) return h + TW.ui.empty('package', '身无长物', '剧情里拿到的东西会出现在这里。');
    if (!shown.length) return h + TW.ui.empty('filter', '没有符合的物品', '换个类型或位置看看。');
    h += '<div class="zc-flow tw-flow">' + shown.map(function (r) {
      return bubble(r, d.multi ? 'ast:select:' + encodeURIComponent(r.id) : 'subsel:' + r.id, d.multi ? sel.indexOf(r.id) >= 0 : null);
    }).join('') + '</div>';
    if (d.multi) h += '<div class="zc-multi"><span>已选 <b>' + sel.length + '</b></span>' +
      '<button type="button" class="zc-link" data-ph-act="' + (allOn ? 'ast:none' : ctx.act('selall')) + '">' + (allOn ? '取消全选' : '全选') + '</button>' +
      TW.ui.btn('存入／取出', 'ast:move:', 'tonal', 'exchange', { disabled: d.busy || !sel.length }) + TW.ui.btn('删除', ctx.act('askdel', ''), 'danger', 'trash', { disabled: d.busy || !sel.length }) + '</div>';
    return h;
  }

  // ---------- 存放 ----------
  function storeTab(S) {
    var box = obj(lib(S).容器), rows = list(S), byId = Object.create(null);
    rows.forEach(function (r) { byId[r.id] = r; });
    function card(kind, key, refs, glyph) {
      var ids = (Array.isArray(refs) ? refs : []).map(assetRefId).filter(function (id) { return has(byId, id); });
      return '<article class="zc-box" style="--c:' + locColor(kind) + '"><div class="zc-box-head">' + TW.ui.glyph(glyph) + '<b>' + esc(kind === '随身' ? '随身' : assetStorageLabel(key)) + '</b><small>' + ids.length + ' 条</small></div>' +
        (ids.length ? '<div class="zc-flow tw-flow">' + ids.map(function (id) { return bubble(byId[id], 'subsel:' + id, null); }).join('') + '</div>' : '<p class="zc-empty">空</p>') + '</article>';
    }
    var h = card('随身', '', box.随身, 'backpack');
    [['仓储', 'warehouse'], ['放置', 'pin']].forEach(function (g) {
      var group = obj(box[g[0]]), ks = Object.keys(group);
      if (ks.length) h += '<h3 class="zc-group">' + g[0] + '</h3>' + ks.map(function (k) { return card(g[0], k, group[k], g[1]); }).join('');
    });
    var stray = rows.filter(function (r) { return r.loc.kind === '未归位' || r.loc.kind === '归属冲突'; });
    if (stray.length) h += '<h3 class="zc-group">未归位</h3><article class="zc-box" style="--c:var(--tw-outline)"><p class="zc-empty">不在任何容器里（在途的网购物品、在别人身上的东西），或者同时登记在几处：</p><div class="zc-flow tw-flow">' + stray.map(function (r) { return bubble(r, 'subsel:' + r.id, null); }).join('') + '</div></article>';
    return h;
  }

  // ---------- 详情（子页面） ----------
  function detail(S, id, ctx) {
    var items = obj(lib(S).物品), x = assetEntry(id, items), d = assetState(), type = text(x.类型) || '其他', q = text(x.品质), tags = Array.isArray(x.标签) ? x.标签 : [], loc = assetLocation(S, id);
    var h = TW.ui.head(assetName(id, items), '', [], uiDraft.appNav ? '' : 'subback') +
      '<section class="zc-detail" style="--c:' + color(TYPE_COLORS, type) + '"><span class="zc-tile" style="--c:' + color(TYPE_COLORS, type) + '">' + esc(type.slice(0, 1)) + '</span>' +
      '<div><span class="zc-qty">×' + num(x.数量) + '</span><div class="zc-chips">' + [type, q, text(x.状态)].filter(Boolean).map(function (v, i) { return '<span class="zc-tag"' + (i === 1 ? ' style="--c:' + color(QUALITY, q) + '"' : '') + '>' + esc(v) + '</span>'; }).join('') + '</div>' +
      '<span class="zc-loc" style="--c:' + locColor(loc.kind) + '"><b>' + esc(loc.kind) + '</b>' + (loc.place && loc.place !== loc.kind ? esc(loc.place) : '') + '</span></div></section>';
    var rows = [['归属', TW.ui.personLabel ? TW.ui.personLabel(S, text(x.归属)) : text(x.归属)], ['当前位置', text(x.当前位置)], ['标签', tags.join(' · ')]].filter(function (p) { return p[1]; });
    if (rows.length) h += '<dl class="zc-dl">' + rows.map(function (p) { return '<dt>' + p[0] + '</dt><dd>' + esc(p[1]) + '</dd>'; }).join('') + '</dl>';
    if (text(x.描述)) h += '<p class="zc-desc">' + esc(x.描述) + '</p>';
    if (d.tip) h += TW.ui.status(d.tip, !/^已/.test(d.tip) && d.tip !== '正在保存…');
    return h + '<div class="zc-acts">' + TW.ui.btn('存入／取出', 'ast:move:' + encodeURIComponent(id), 'filled', 'exchange', { disabled: d.busy }) + TW.ui.btn('删除', ctx.act('askdel', id), 'danger', 'trash', { disabled: d.busy }) + '</div>';
  }

  TW.register({
    id: 'zc',
    view: function (ctx) {
      var S = ctx.S, rows = list(S), items = obj(lib(S).物品), d = assetState();
      if (subSel && has(items, subSel)) return detail(S, subSel, ctx);
      if (tabIdx > 1) tabIdx = 0;
      var multi = tabIdx === 0 && rows.length ? ['<button type="button" class="zc-mode' + (d.multi ? ' zc-on' : '') + '" data-ph-act="ast:mode"' + (d.busy ? ' disabled' : '') + '>' + TW.ui.glyph('checks') + (d.multi ? '完成' : '多选') + '</button>'] : [];
      return TW.ui.tabHead(['物品', '存放'], multi, ctx.back) + hero(S, rows, ctx) + (tabIdx === 1 ? storeTab(S) : itemsTab(S, rows, ctx));
    },
    overlay: function (ctx) {
      var d = assetState(), items = obj(lib(ctx.S).物品);
      if (st.confirm) {
        var ids = st.confirm.ids, names = ids.map(function (id) { return assetName(id, items); });
        return TW.ui.sheet('删除物品', [{ icon: 'trash', label: '删除 ' + ids.length + ' 条物品及其全部数量', desc: names.slice(0, 6).join('、') + (names.length > 6 ? ' 等' : '') + '。历史流水会保留。', act: ctx.act('dodelete'), tone: 'danger' }], ctx.act('nodelete'));
      }
      if (d.moving) {
        var targets = [], err = '';
        try { targets = typeof assetListTargets === 'function' ? assetListTargets(ctx.S) : []; } catch (e) { err = e && e.message || String(e); }
        if (!Array.isArray(targets) || !targets.length) { err = err || '暂无可用的存放位置'; targets = []; }
        return TW.ui.sheet('存入／取出到…', targets.map(function (t) {
          return { icon: t.group === '随身' ? 'backpack' : t.group === '仓储' ? 'warehouse' : 'pin', label: t.label, desc: t.group === '随身' ? '带在身上' : '', act: 'ast:target:' + encodeURIComponent(t.id), disabled: d.busy };
        }), 'ast:cancel', err || (d.moving.length + ' 条物品，整条连同全部数量一起搬。' + (d.tip && d.tip !== '正在保存…' ? d.tip : '')));
      }
      return '';
    },
    actions: {
      type: function (ctx, t) { st.type = st.type === t ? '' : t; if (tabIdx !== 0) tabIdx = 0; trimSelection(ctx.S); },
      loc: function (ctx, k) { st.loc = st.loc === k ? '' : k; trimSelection(ctx.S); },
      selall: function (ctx) { assetState().selected = visible(list(ctx.S)).map(function (r) { return r.id; }); },
      // 删除确认记下当时的对话 / 楼层（assetState 的 scope），确认时已切换就作废，不删到别处的同名物品
      askdel: function (ctx, id) { var d = assetState(), ids = id ? [id] : d.selected.slice(); if (!ids.length) { d.tip = '请先选择物品'; return; } st.confirm = { ids: ids, scope: d.scope }; },
      nodelete: function () { st.confirm = null; },
      dodelete: function () { var c = st.confirm, d = assetState(); st.confirm = null; if (!c) return; if (c.scope !== d.scope) { d.tip = '对话或楼层已切换，请重新选择'; return; } assetCommit('delete', c.ids, undefined, true); },
    },
    back: function (ctx) { return subSel && has(obj(lib(ctx.S).物品), subSel) ? 'subback' : ''; },
    leave: function () { var d = assetState(); d.multi = false; d.selected = []; d.moving = null; d.tip = ''; st.type = ''; st.loc = ''; st.confirm = null; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
