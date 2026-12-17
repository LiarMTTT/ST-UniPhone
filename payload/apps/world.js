/* UniPhone Runtime App Module: world (世界) · v1.2.8 · hash=0ab285e5f491 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("world", { id: "world", name: "世界", version: "1.2.8", hash: "0ab285e5f491", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/world.js ---- */
/* 世界（契约 APP，替代外壳的 appWD）
 * 数据：变量 世界演化（末日 / 怪谈结构）：体系信任、道德风气、秩序稳定（-100 ~ 100）、社会认知度（档位）、
 *   恶势力 { 势力名: { 性质, 规模, 状态, 备注 } }、时代事件 { 事件名: { 内容, 影响, 时间 } }（夹具旧形态 { 名称, 描述 } 也认）。没有这个根的卡随 APP 带 world.vars.json。
 * 招牌模块「世界三轴」：正负量表（中线为 0，±40 / ±70 是时代事件的触发线），再加社会认知度的档位条。
 * 下面是势力卡与时代事件时间线（平板宽度自动两栏）。 */
(function () {
  var AXES = ['体系信任', '道德风气', '秩序稳定'];
  var LADDERS = [['日常', '私下议论', '公开讨论', '广为人知'], ['无痕', '窃议', '发酵', '半公开']];
  var DOWN = /覆灭|瓦解|衰退|消亡|蛰伏/, UP = /扩张|活跃|崛起|壮大/;

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function text(v) { if (v == null) return ''; if (typeof v === 'object') return Array.isArray(v) ? v.map(text).join('、') : Object.keys(v).map(function (k) { return k + '：' + text(v[k]); }).join('；'); return String(v).trim(); }
  function num(v) { var n = Number(v); return v === null || v === undefined || v === '' || !isFinite(n) ? null : n; }


  function stamp(t) {
    if (TW.ui.storyTime) return TW.ui.storyTime(t).order;
    var m = /第\s*(\d+)\s*天/.exec(t || '');
    return m ? Number(m[1]) : -1;
  }

  function axis(name, v) {
    if (v === null) return '<div class="wd-axis wd-none"><span class="wd-ax-top"><b>' + name + '</b><em>无记录</em></span><div class="wd-track"><i class="wd-zero"></i></div></div>';
    v = Math.max(-100, Math.min(100, v));
    var tier = Math.abs(v) >= 70 ? '剧变' : Math.abs(v) >= 40 ? '显著' : '';
    return '<div class="wd-axis"><span class="wd-ax-top"><b>' + name + '</b>' + (tier ? '<small>' + tier + '</small>' : '') + '<em class="' + (v > 0 ? 'wd-pos' : v < 0 ? 'wd-neg' : '') + '">' + (v > 0 ? '+' : '') + v + '</em></span>' +
      '<div class="wd-track">' + [-70, -40, 40, 70].map(function (m) { return '<i class="wd-mark" style="left:' + (50 + m / 2) + '%"></i>'; }).join('') + '<i class="wd-zero"></i>' +
        '<em class="' + (v < 0 ? 'wd-neg' : 'wd-pos') + '" style="' + (v < 0 ? 'right:50%' : 'left:50%') + ';width:' + Math.abs(v) / 2 + '%"></em></div></div>';
  }
  function ladder(v) {
    v = text(v);
    if (!v) return '';
    var lad = LADDERS.find(function (l) { return l.indexOf(v) >= 0; });
    if (!lad) return '<div class="wd-aware"><span class="wd-sub">社会认知度</span><b class="wd-aware-one">' + esc(v) + '</b></div>';
    var at = lad.indexOf(v);
    return '<div class="wd-aware"><span class="wd-sub">社会认知度</span><div class="wd-steps">' + lad.map(function (s, i) { return '<span class="' + (i < at ? 'wd-past' : i === at ? 'wd-now' : '') + '">' + esc(s) + '</span>'; }).join('') + '</div></div>';
  }
  function forces(fs) {
    var keys = Object.keys(fs);
    if (!keys.length) return '';
    return '<section class="wd-sec"><h3 class="wd-h">' + TW.ui.glyph('flag') + '势力动向<small>' + keys.length + '</small></h3><div class="tw-flow">' + keys.map(function (k) {
      var x = obj(fs[k]), name = text(x.名称) || k, state = text(x.状态);
      return '<span class="wd-force' + (DOWN.test(state) ? ' wd-down' : UP.test(state) ? ' wd-up' : '') + '"><span class="wd-f-top"><b>' + esc(name) + '</b>' + (state ? '<em>' + esc(state) + '</em>' : '') + '</span>' +
        ([text(x.性质), text(x.规模)].filter(Boolean).length ? '<small>' + esc([text(x.性质), text(x.规模) ? '规模 ' + text(x.规模) : ''].filter(Boolean).join(' · ')) + '</small>' : '') +
        (text(x.备注 || x.描述) ? '<p>' + esc(text(x.备注 || x.描述)) + '</p>' : '') + '</span>';
    }).join('') + '</div></section>';
  }
  function era(es) {
    var keys = Object.keys(es);
    if (!keys.length) return '';
    var list = keys.map(function (k, i) { var x = obj(es[k]); return { name: text(x.名称) || k, body: text(x.内容 || x.描述), effect: text(x.影响), time: text(x.时间), i: i, t: stamp(text(x.时间)) }; });
    list.sort(function (a, b) { return b.t - a.t || b.i - a.i; });
    return '<section class="wd-sec"><h3 class="wd-h">' + TW.ui.glyph('clock') + '时代事件<small>' + keys.length + '</small></h3><ol class="wd-era">' + list.map(function (e) {
      return '<li><i></i><div><span class="wd-era-top"><b>' + esc(e.name) + '</b>' + (e.time ? '<time>' + esc(e.time) + '</time>' : '') + '</span>' + (e.body ? '<p>' + esc(e.body) + '</p>' : '') + (e.effect ? '<p class="wd-effect">影响：' + esc(e.effect) + '</p>' : '') + '</div></li>';
    }).join('') + '</ol></section>';
  }

  TW.register({
    id: 'world',
    view: function (ctx) {
      var w = ctx.S && ctx.S.世界演化;
      var h = TW.ui.head('世界', '', [], ctx.back);
      if (!w || typeof w !== 'object') return h + TW.ui.empty('globe', '这张卡没有世界演化记录', '带上世界演化变量后，社会的信任、风气、秩序与时代大事会在这里展开。');
      return h + '<section class="wd-hero"><span class="wd-kicker">世界三轴</span>' + AXES.map(function (a) { return axis(a, num(w[a])); }).join('') + ladder(w.社会认知度) + '</section>' +
        '<div class="tw-cols wd-cols">' + forces(obj(w.恶势力)) + era(obj(w.时代事件)) + '</div>';
    },
    actions: {},
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
