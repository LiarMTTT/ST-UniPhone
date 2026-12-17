/* UniPhone Runtime App Module: home (居所) · v1.2.8 · hash=84317ab653ef · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("home", { id: "home", name: "居所", version: "1.2.8", hash: "84317ab653ef", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/home.js ---- */
/* 居所（契约 APP，替代星月移植的 appJS / homeDetail）
 * 数据：变量 居所（星月结构）：{ 建筑名: { 居所类型, 所在位置, 居住状态, 安全等级, 房间: { 房间名: { 房间类型, 空间布局, 床位: { 床位名: { 对应角色名, 床位类型, 使用状态, 储物, 备注 } },
 *   人员, 整洁度, 隐私等级, 舒适度, 氛围, 门禁状态, 设施, 储物, 待办事项, 房间状态, 备注 } }, 公共设施: { 设施名: { 设施类型, 空间布局, 设施, 当前所在人员, 整洁度, 隐私等级, 开放状态, 门禁状态, 备注 } }, 入口列表, 备注 } }
 *   末日 / 怪谈的简版房间（{ 用途, 状态 }）照样显示。
 * 不再有下级页面：每处居所一张默认展开的容器卡（平板宽度自动两栏），房间、床位、公共设施全部摊开成气泡。
 * 招牌模块「居住概况」：几处居所、几间房、床位占用、公共设施。
 * 删除整处居所走 TW.vars.remove（有宿主删除桥交给宿主，否则直接改变量），面板确认，确认时聊天已切换就作废。 */
(function () {
  var SAFE = { 高: '#30a46c', 较高: '#30a46c', 中: '#ffc53d', 一般: '#ffc53d', 较低: '#f76b15', 低: '#e5484d', 危险: '#e5484d' };
  var BUSY = /使用中|已占用|^占用|在住|有人/, FREE = /未|无人|空/;
  var NOBODY = /^(无|空|空置|暂无|—|-|未知|无人)?$/;
  var st = { confirm: '', scope: '', tip: '', bad: false };

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function text(v) { return v == null ? '' : typeof v === 'object' ? (Array.isArray(v) ? v.join('、') : Object.keys(v).map(function (k) { return k + '：' + v[k]; }).join('；')) : String(v).trim(); }
  function list(v) { return text(v).split(/[、，,；;]/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function homes(S) { var h = obj(S && S.居所); return Object.keys(h).filter(function (k) { return h[k] && typeof h[k] === 'object'; }).map(function (k) { return { name: k, x: h[k] }; }); }
  function beds(room) { var b = obj(room.床位); return Object.keys(b).map(function (k) { return { name: k, x: obj(b[k]) }; }); }
  function who(v) { v = text(v); return NOBODY.test(v) ? '' : v; }
  // 用户可能先单独热更 APP，旧外壳尚未提供玩家称呼格式化。
  var displayPerson = TW.ui.personLabel || function (S, value) { return value; };
  function occupied(bed) { var u = text(bed.使用状态); return BUSY.test(u) && !FREE.test(u) || !!who(bed.对应角色名); }

  // 一个「标签 值」小气泡；值空就不出
  function kv(label, v) { v = text(v); return v ? '<span class="ho-kv' + (v.length > 3 ? ' ho-kv-wide' : '') + '"><i>' + label + '</i><b>' + esc(v) + '</b></span>' : ''; }

  function overview(rows) {
    var rooms = 0, all = 0, used = 0, fac = 0, people = {};
    rows.forEach(function (r) {
      var rs = obj(r.x.房间);
      Object.keys(rs).forEach(function (k) { rooms++; var room = obj(rs[k]); list(room.人员).forEach(function (p) { if (who(p)) people[p] = 1; }); beds(room).forEach(function (b) { all++; if (occupied(b.x)) used++; }); });
      fac += Object.keys(obj(r.x.公共设施)).length;
    });
    var pct = all ? Math.round(used / all * 100) : 0;
    return '<section class="ho-over">' +
      '<div class="ho-stat"><b>' + rows.length + '</b><span>处居所</span></div><div class="ho-stat"><b>' + rooms + '</b><span>间房</span></div>' +
      '<div class="ho-stat"><b>' + fac + '</b><span>公共设施</span></div><div class="ho-stat"><b>' + Object.keys(people).length + '</b><span>人入住</span></div>' +
      (all ? '<div class="ho-beds-bar"><span>床位 ' + used + ' / ' + all + '</span><i><em style="width:' + pct + '%"></em></i></div>' : '') + '</section>';
  }

  function bedBubble(b, S) {
    var name = displayPerson(S, who(b.x.对应角色名)), busy = occupied(b.x), meta = [text(b.x.床位类型), text(b.x.使用状态)].filter(Boolean).join(' · '), more = [text(b.x.储物) ? '储物 ' + text(b.x.储物) : '', text(b.x.备注)].filter(Boolean).join(' · ');
    return '<span class="ho-bed' + (busy ? ' ho-busy' : '') + '"><span class="ho-bed-top">' + TW.ui.glyph('bed') + '<b>' + esc(name || '空床') + '</b><em>' + esc(b.name) + '</em></span>' +
      (meta ? '<small>' + esc(meta) + '</small>' : '') + (more ? '<small class="ho-faint">' + esc(more) + '</small>' : '') + '</span>';
  }
  function room(name, x, S) {
    var bs = beds(x), state = text(x.房间状态 || x.状态), type = text(x.房间类型 || x.用途);
    var stats = [kv('整洁', x.整洁度), kv('隐私', x.隐私等级), kv('舒适', x.舒适度), kv('氛围', x.氛围), kv('门禁', x.门禁状态)].join('');
    var lines = [['人员', displayPerson(S, text(x.人员))], ['设施', x.设施], ['储物', x.储物]].filter(function (p) { return text(p[1]); });
    return '<section class="ho-room">' +
      '<div class="ho-room-head"><b>' + esc(name) + '</b>' + (type ? '<span class="ho-tag">' + esc(type) + '</span>' : '') + (state ? '<span class="ho-state' + (/损坏|漏|脏|乱|危险|封锁|异常|故障|待修|不可用/.test(state) ? ' ho-warn' : '') + '">' + esc(state) + '</span>' : '') + '</div>' +
      (text(x.空间布局) ? '<p class="ho-layout">' + esc(text(x.空间布局)) + '</p>' : '') +
      (bs.length ? '<div class="tw-flow ho-bedflow">' + bs.map(function (b) { return bedBubble(b, S); }).join('') + '</div>' : '') +
      (stats ? '<div class="ho-stats">' + stats + '</div>' : '') +
      (lines.length ? '<dl class="ho-dl">' + lines.map(function (p) { return '<dt>' + p[0] + '</dt><dd>' + esc(text(p[1])) + '</dd>'; }).join('') + '</dl>' : '') +
      (text(x.待办事项) ? '<p class="ho-todo">' + TW.ui.glyph('checks') + esc(text(x.待办事项)) + '</p>' : '') +
      (text(x.备注) ? '<p class="ho-note">' + esc(text(x.备注)) + '</p>' : '') + '</section>';
  }
  function facility(name, x, S) {
    var open = text(x.开放状态), who = displayPerson(S, text(x.当前所在人员)), detail = [text(x.设施), text(x.空间布局)].filter(Boolean).join(' · ');
    return '<span class="ho-fac' + (open && /关闭|停用|损坏/.test(open) ? ' ho-closed' : '') + '"><span class="ho-fac-top"><b>' + esc(name) + '</b>' + (text(x.设施类型) ? '<em>' + esc(text(x.设施类型)) + '</em>' : '') + (open ? '<em>' + esc(open) + '</em>' : '') + '</span>' +
      (detail ? '<small>' + esc(detail) + '</small>' : '') +
      (who && who !== '无' ? '<small>' + TW.ui.glyph('users') + esc(who) + '</small>' : '') +
      ([kv('整洁', x.整洁度), kv('隐私', x.隐私等级), kv('门禁', x.门禁状态)].join('') ? '<span class="ho-fac-kv">' + [kv('整洁', x.整洁度), kv('隐私', x.隐私等级), kv('门禁', x.门禁状态)].join('') + '</span>' : '') +
      (text(x.备注) ? '<small class="ho-faint">' + esc(text(x.备注)) + '</small>' : '') + '</span>';
  }
  function card(r, ctx) {
    var x = r.x, safe = text(x.安全等级), rs = obj(x.房间), fs = obj(x.公共设施), entries = list(x.入口列表);
    return '<article class="ho-res">' +
      '<header class="ho-res-head"><div class="ho-res-title"><b>' + esc(r.name) + '</b>' + (text(x.居所类型) ? '<span class="ho-type">' + esc(text(x.居所类型)) + '</span>' : '') + '</div>' +
        (safe ? '<span class="ho-safe" style="--c:' + (SAFE[safe] || 'var(--tw-outline)') + '">' + TW.ui.glyph('shield') + '安全 ' + esc(safe) + '</span>' : '') + '</header>' +
      ((text(x.所在位置) || text(x.居住状态)) ? '<p class="ho-where">' + TW.ui.glyph('pin') + esc([text(x.所在位置), text(x.居住状态)].filter(Boolean).join(' · ')) + '</p>' : '') +
      (entries.length ? '<div class="ho-entries">' + TW.ui.glyph('door') + entries.map(function (e) { return '<span>' + esc(e) + '</span>'; }).join('') + '</div>' : '') +
      Object.keys(rs).map(function (k) { return room(k, obj(rs[k]), ctx.S); }).join('') +
      (Object.keys(fs).length ? '<h4 class="ho-sub">公共设施</h4><div class="tw-flow">' + Object.keys(fs).map(function (k) { return facility(k, obj(fs[k]), ctx.S); }).join('') + '</div>' : '') +
      (text(x.备注) ? '<p class="ho-res-note">' + esc(text(x.备注)) + '</p>' : '') +
      '<footer class="ho-foot"><button type="button" class="ho-del" data-ph-act="' + ctx.act('askdel', r.name) + '">' + TW.ui.glyph('trash') + '删除这处居所</button></footer></article>';
  }

  TW.register({
    id: 'home',
    view: function (ctx) {
      var rows = homes(ctx.S);
      var h = TW.ui.head('居所', rows.length ? rows.length + ' 处' : '', [], ctx.back) + TW.ui.status(st.tip, st.bad);
      if (!rows.length) return h + TW.ui.empty('home', '暂无居所记录', '剧情里住进、占下或布置好的地方会记在这里。');
      return h + overview(rows) + '<div class="tw-cols ho-cols">' + rows.map(function (r) { return card(r, ctx); }).join('') + '</div>';
    },
    overlay: function (ctx) {
      if (!st.confirm) return '';
      return TW.ui.sheet('删除居所', [{ icon: 'trash', label: '删除「' + st.confirm + '」', desc: '连同里面的房间、床位、公共设施一起删除，直接写入当前楼层变量，不可恢复。', act: ctx.act('dodel'), tone: 'danger' }], ctx.act('nodel'));
    },
    actions: {
      askdel: function (ctx, name) { if (own(obj(ctx.S.居所), name)) { st.confirm = name; st.scope = chatScopeId(); st.tip = ''; } },
      nodel: function () { st.confirm = ''; },
      dodel: function () {
        var name = st.confirm; st.confirm = '';
        if (!name) return;
        if (st.scope !== chatScopeId()) { st.tip = '聊天已切换，这次删除作废'; st.bad = true; return; }
        TW.vars.remove(['居所', name]).then(function () { st.tip = '已删除「' + name + '」'; st.bad = false; render(true); }, function (e) { st.tip = e && e.message ? e.message : '删除失败'; st.bad = true; render(true); });
      },
    },
    leave: function () { st.confirm = ''; st.tip = ''; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
