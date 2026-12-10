/* UniPhone Runtime App Module: bd (编队) · v1.2.5 · hash=52b728692e25 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("bd", { id: "bd", name: "编队", version: "1.2.5", hash: "52b728692e25", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/bd.js ---- */
/* 编队（契约 APP，替代孤岛的 appBD）
 * 数据：变量 编队 { 队友名: { 位置, 分工, 加入时间 } }（队友名与 角色档案 的键一致）。只记谁跟着 user 走、各自在哪——文字定位，不用坐标。
 *   位置先读 角色档案.<名>.位置（卡本来就在维护），卡里没有这个字段时读编队自己的 位置。
 *   主线读得到这个变量，不再往提示词里另注入编队备忘；剧情里有人入队、离队，按变量更新规则由主线同轮写，这里点「加入」「移出」也直接写变量。
 * 招牌模块「位置分布」：队友按所在位置聚成气泡，一眼看出谁和谁在一处。下面每个队友一张卡（平板宽度自动两栏），最下面是可加入的角色。 */
(function () {
  var st = { tip: '', bad: false };

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function text(v) { if (v == null) return ''; if (typeof v === 'object') return (Array.isArray(v) ? v : Object.keys(v).map(function (k) { return v[k]; })).map(text).filter(Boolean).join(' · '); return String(v).trim(); }
  function known(v) { v = text(v); return /^(未知|不详|无|—|-)$/.test(v) ? '' : v; }
  function face(name) { var src = mediaSrc(name, 'avatar', 'normal'); return '<span class="bd-face" aria-hidden="true">' + (src ? '<img src="' + esc(src) + '" alt="">' : mediaInitial(name)) + '</span>'; }
  function members(S) {
    var sq = obj(S && S.编队), cs = obj(S && S.角色档案);
    return Object.keys(sq).map(function (name) {
      var m = obj(sq[name]), c = obj(cs[name]);
      return { name: name, where: known(c.位置) || known(m.位置), role: known(m.分工), since: known(m.加入时间), who: known(c.身份), doing: known(obj(c.状态).姿态与交互) };
    });
  }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  // 增删都整体改写 编队，按写入那一刻的最新值算（不走宿主删除桥：现有宿主未必认这个根）；结构不对时不写、报错
  function squad(cur) { if (cur == null || cur === '') return {}; if (typeof cur !== 'object' || Array.isArray(cur)) throw new Error('变量 编队 的结构不对（不是对象），没有写入'); return cur; }
  function save(p, ok) {
    st.tip = '正在保存…'; st.bad = false;
    p.then(function () { st.tip = ok; st.bad = false; render(true); }, function (e) { st.tip = e && e.message ? e.message : '编队保存失败'; st.bad = true; render(true); });
  }

  function spread(list) {
    var at = {}, order = [];
    list.forEach(function (m) { var k = m.where || ''; if (!at[k]) { at[k] = []; order.push(k); } at[k].push(m); });
    order.sort(function (a, b) { return !a - !b || at[b].length - at[a].length; });
    return '<section class="bd-spread"><h3>位置分布<small>' + order.filter(Boolean).length + ' 处</small></h3><div class="tw-flow">' + order.map(function (k) {
      return '<div class="bd-spot' + (k ? '' : ' bd-lost') + '"><p>' + TW.ui.glyph('pin') + '<b>' + esc(k || '位置未知') + '</b></p><div class="bd-mates">' +
        at[k].map(function (m) { return '<span>' + face(m.name) + esc(m.name) + '</span>'; }).join('') + '</div></div>';
    }).join('') + '</div></section>';
  }
  function card(m, ctx) {
    return '<article class="bd-card"><header>' + face(m.name) + '<div class="bd-id"><b>' + esc(m.name) + '</b>' + (m.who ? '<small>' + esc(m.who) + '</small>' : '') + '</div>' +
      '<button type="button" class="bd-out" title="移出编队" aria-label="把' + esc(m.name) + '移出编队" data-ph-act="' + ctx.act('out', m.name) + '">' + TW.ui.glyph('close') + '</button></header>' +
      '<p class="bd-where' + (m.where ? '' : ' bd-faint') + '">' + TW.ui.glyph('pin') + '<span>' + esc(m.where || '位置未知') + '</span></p>' +
      (m.doing ? '<p class="bd-doing">' + esc(m.doing) + '</p>' : '') +
      (m.role || m.since ? '<div class="bd-tags">' + (m.role ? '<span>' + esc(m.role) + '</span>' : '') + (m.since ? '<span class="bd-faint">' + esc(m.since) + ' 入队</span>' : '') + '</div>' : '') + '</article>';
  }

  TW.register({
    id: 'bd',
    view: function (ctx) {
      var list = members(ctx.S), cs = obj(ctx.S.角色档案), inSquad = {};
      list.forEach(function (m) { inSquad[m.name] = 1; });
      var pool = Object.keys(cs).filter(function (name) { return !inSquad[name] && visibleCharacter(cs[name]); });
      var h = TW.ui.head('编队', list.length ? '队友 ' + list.length + ' 人' : '', [], ctx.back) + TW.ui.status(st.tip, st.bad);
      h += list.length ? spread(list) + '<div class="tw-cols bd-cols">' + list.map(function (m) { return card(m, ctx); }).join('') + '</div>'
        : TW.ui.empty('users', '还没有队友', '从下面的角色档案里挑人加入；剧情里有人跟你走时，主线也会记进编队。');
      h += '<h3 class="bd-sub">可加入<small>角色档案</small></h3>';
      if (!pool.length) return h + '<p class="bd-none">' + (Object.keys(cs).length ? '档案里的人都已在队里' : '角色档案还是空的，认识人以后再来') + '</p>';
      return h + '<div class="tw-flow bd-pool">' + pool.map(function (name) {
        var where = known(obj(cs[name]).位置);
        return '<button type="button" class="bd-cand" data-ph-act="' + ctx.act('in', name) + '">' + face(name) + '<span class="bd-cand-t"><b>' + esc(name) + '</b>' + (where ? '<small>' + esc(where) + '</small>' : '') + '</span>' + TW.ui.glyph('plus') + '</button>';
      }).join('') + '</div>';
    },
    actions: {
      in: function (ctx, name) {
        if (!own(obj(ctx.S.角色档案), name) || own(obj(ctx.S.编队), name)) return;
        var since = known(obj(ctx.S.环境).日期);
        save(TW.vars.set(['编队'], function (cur) { cur = squad(cur); if (!own(cur, name)) cur[name] = { 位置: '', 分工: '', 加入时间: since }; return cur; }), name + ' 加入编队');
      },
      out: function (ctx, name) { save(TW.vars.set(['编队'], function (cur) { cur = squad(cur); delete cur[name]; return cur; }), name + ' 已移出编队'); },
    },
    leave: function () { st.tip = ''; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
