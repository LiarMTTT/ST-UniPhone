/* UniPhone Runtime App Module: rules (规则变化) · v1.2.0 · hash=26c1ad091489 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("rules", { id: "rules", name: "规则变化", version: "1.2.0", hash: "26c1ad091489", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/rules.js ---- */
/* 规则变化（契约 APP，替代星月移植的 appRULES）
 * 数据：变量 规则变化 { 世界变化: { 主题: {…} }, 局部变化: { 规则名: {…} } }。世界变化记世界运行方式的改变，局部变化记某个地方或团体内部的规矩（学校、公司、据点、家族……）。
 *   条目字段：规则内容、生效范围、影响对象、执行强度、来源、生效期限、备注；条目直接写成一句话也照显示。
 * 招牌模块：两组各几条、强制执行几条。每条一张卡（平板宽度自动两栏），强度着色、期限与范围做成标签。 */
(function () {
  var STRONG = /强制|绝对|不可违|严禁/, FADE = /临时|一次性|弱化|已失效|过期/;
  var GROUPS = ['世界变化', '局部变化'];
  var st = { group: '' };

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function text(v) { if (v == null) return ''; if (typeof v === 'object') return Array.isArray(v) ? v.map(text).join('、') : Object.keys(v).map(function (k) { return k + '：' + text(v[k]); }).join('；'); return String(v).trim(); }
  function rows(set) {
    return Object.keys(set).map(function (k) {
      var x = set[k], o = typeof x === 'object' && x !== null ? obj(x) : { 规则内容: text(x) };
      return { name: k, body: text(o.规则内容), power: text(o.执行强度), term: text(o.生效期限), scope: text(o.生效范围), who: text(o.影响对象), src: text(o.来源), note: text(o.备注) };
    });
  }
  function card(r) {
    var tags = [['范围', r.scope], ['对象', r.who], ['来源', r.src]].filter(function (p) { return p[1]; });
    return '<article class="rl-card' + (STRONG.test(r.power) ? ' rl-strong' : FADE.test(r.power + r.term) ? ' rl-fade' : '') + '">' +
      '<header class="rl-head"><b>' + esc(r.name) + '</b>' + (r.power ? '<span class="rl-power">' + esc(r.power) + '</span>' : '') + (r.term ? '<span class="rl-term">' + TW.ui.glyph('clock') + esc(r.term) + '</span>' : '') + '</header>' +
      (r.body ? '<p class="rl-body">' + esc(r.body) + '</p>' : '<p class="rl-body rl-faint">规则内容未写明</p>') +
      (tags.length ? '<div class="tw-flow rl-tags">' + tags.map(function (p) { return '<span><i>' + p[0] + '</i>' + esc(p[1]) + '</span>'; }).join('') + '</div>' : '') +
      (r.note ? '<p class="rl-extra">' + esc(r.note) + '</p>' : '') + '</article>';
  }

  TW.register({
    id: 'rules',
    view: function (ctx) {
      var rc = obj(ctx.S && ctx.S.规则变化), all = [];
      var gs = GROUPS.map(function (key) { var list = rows(obj(rc[key])); all = all.concat(list); return { key: key, list: list }; });
      var strong = all.filter(function (r) { return STRONG.test(r.power); }).length;
      var h = TW.ui.head('规则变化', all.length ? all.length + ' 条' : '', [], ctx.back);
      h += '<section class="rl-over">' + gs.map(function (g) { return '<button type="button" class="rl-stat' + (st.group === g.key ? ' rl-on' : '') + '" aria-pressed="' + (st.group === g.key) + '" data-ph-act="' + ctx.act('group', g.key) + '"><b>' + g.list.length + '</b><span>' + g.key + '</span></button>'; }).join('') +
        '<div class="rl-stat rl-static"><b>' + strong + '</b><span>强制执行</span></div></section>';
      if (!all.length) return h + TW.ui.empty('scale', '规则没有变化', '世界运行方式、或某个地方（学校、公司、据点……）的规矩被改变时，会记在这里。');
      return h + gs.filter(function (g) { return !st.group || st.group === g.key; }).map(function (g) {
        return '<h3 class="rl-group">' + g.key + '<small>' + g.list.length + '</small></h3>' + (g.list.length ? '<div class="tw-cols rl-cols">' + g.list.map(card).join('') + '</div>' : '<p class="rl-empty">无' + g.key + '</p>');
      }).join('');
    },
    actions: { group: function (ctx, k) { st.group = st.group === k ? '' : k; } },
    leave: function () { st.group = ''; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
