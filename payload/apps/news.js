/* UniPhone Runtime App Module: news (新闻) · v1.2.8 · hash=d851f4de3832 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("news", { id: "news", name: "新闻", version: "1.2.8", hash: "d851f4de3832", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/news.js ---- */
/* 新闻（契约 APP，替代外壳的 appNW）
 * 数据：变量 舆论新闻（末日 / 怪谈结构）：民意值、新闻流 { N…: { 标题, 层级, 倾向, 热度, 内容, 时间, 状态 } }、民间传闻名（{ 名称: { 指代, 流行度 } }，旧档是一句话）；
 *   星月把公开新闻放在 环境.新闻 { 标题, 来源, 时间, 地点, 内容, 影响范围, 可信度, 热度, 状态 }，一并显示。没有这些根的卡随 APP 带 news.vars.json。
 * 页签：新闻流（招牌模块「舆论风向」：民意值的正负量表 + 传闻气泡；新闻卡按时间新的在上，可按状态筛）/ 世界搜索 / 事件生成（公共组件 TW.content，与近期事件共用）。 */
(function () {
  var LEVEL = { 官方通稿: '#3e63dd', 都市媒体: '#00a2c7', 热搜: '#e5484d', 传闻帖: '#ab4aba', 短视频: '#d6409f', 世界新闻: '#30a46c' };
  var SPARE = ['#12a594', '#f76b15', '#5b5bd6', '#29a383'];
  var st = { status: '', open: {} };

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function text(v) { if (v == null) return ''; if (typeof v === 'object') return Array.isArray(v) ? v.map(text).join('、') : Object.keys(v).map(function (k) { return k + '：' + text(v[k]); }).join('；'); return String(v).trim(); }
  function num(v) { var n = Number(v); return v === null || v === '' || !isFinite(n) ? null : n; }
  function clamp(v, lo, hi) { return v === null ? null : Math.max(lo, Math.min(hi, v)); }
  function color(k) { if (LEVEL[k]) return LEVEL[k]; var h = 0; for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0; return SPARE[h % SPARE.length]; }
  // 同时支持公历与剧情天数，未知时间仍以原条目序兜底。


  function stamp(t) {
    if (TW.ui.storyTime) return TW.ui.storyTime(t).order;
    var m = /第\s*(\d+)\s*天(?:[^\d]*(\d{1,2}):(\d{2}))?/.exec(t || '');
    return m ? Number(m[1]) * 1440 + (m[2] ? Number(m[2]) * 60 + Number(m[3]) : 0) : -1;
  }

  function items(S) {
    var out = [], flow = obj(obj(S && S.舆论新闻).新闻流), env = obj(obj(S && S.环境).新闻);
    Object.keys(flow).forEach(function (k, i) { var x = obj(flow[k]); out.push({ id: k, i: i, title: text(x.标题) || k, level: text(x.层级) || '新闻', tone: text(x.倾向), heat: clamp(num(x.热度), 0, 100), body: text(x.内容), time: text(x.时间), status: text(x.状态), extra: [] }); });
    Object.keys(env).forEach(function (k, i) { var x = obj(env[k]); out.push({ id: 'env:' + k, i: 1000 + i, title: text(x.标题) || k, level: text(x.来源) || '新闻', tone: '', heat: clamp(num(x.热度), 0, 100), body: text(x.内容), time: text(x.时间), status: text(x.状态), extra: [['地点', text(x.地点)], ['范围', text(x.影响范围)], ['可信度', text(x.可信度)]].filter(function (p) { return p[1]; }) }); });
    out.forEach(function (x) { x.t = stamp(x.time); });
    return out.sort(function (a, b) { return b.t - a.t || b.i - a.i; });
  }

  // 招牌模块：民意值量表（-100 ~ 100，中线为 0）+ 传闻
  function mood(S) {
    var n = obj(S && S.舆论新闻), v = clamp(num(n.民意值), -100, 100), rumors = n.民间传闻名 != null ? n.民间传闻名 : n.民间怪谈名;
    if (v === null && !rumors) return '';
    var h = '<section class="nw-mood">';
    if (v !== null) {
      var word = v > 15 ? '偏正面' : v < -15 ? '偏负面' : '平静', w = Math.abs(v) / 2;
      h += '<div class="nw-mood-top"><span class="nw-kicker">舆论风向</span><b class="' + (v > 15 ? 'nw-pos' : v < -15 ? 'nw-neg' : '') + '">' + word + ' <em>' + (v > 0 ? '+' : '') + v + '</em></b></div>' +
        '<div class="nw-scale"><i class="nw-zero"></i><em class="' + (v < 0 ? 'nw-neg' : 'nw-pos') + '" style="' + (v < 0 ? 'right:50%' : 'left:50%') + ';width:' + w + '%"></em></div><div class="nw-scale-lbl"><span>-100</span><span>0</span><span>+100</span></div>';
    }
    if (rumors && typeof rumors === 'object') {
      var keys = Object.keys(rumors);
      if (keys.length) h += '<div class="nw-sub">民间传闻</div><div class="tw-flow">' + keys.map(function (k) {
        var r = obj(rumors[k]), pop = clamp(num(r.流行度), 0, 100);
        return '<span class="nw-rumor"><b>' + esc(k) + '</b>' + (text(r.指代) ? '<small>' + esc(text(r.指代)) + '</small>' : '') + (pop !== null ? '<span class="nw-pop"><i style="width:' + pop + '%"></i><em>' + pop + '</em></span>' : '') + '</span>';
      }).join('') + '</div>';
    } else if (text(rumors)) h += '<div class="nw-sub">民间传闻</div><p class="nw-rumor-line">' + esc(text(rumors)) + '</p>';
    return h + '</section>';
  }

  function card(x, ctx) {
    var open = !!st.open[x.id], c = color(x.level), tone = x.tone === '正' ? 'pos' : x.tone === '负' ? 'neg' : 'mid';
    return '<article class="nw-card' + (/发酵/.test(x.status) ? ' nw-hot' : /平息|压制/.test(x.status) ? ' nw-cold' : '') + '" style="--c:' + c + '">' +
      '<button type="button" class="nw-card-main" aria-expanded="' + open + '" data-ph-act="' + ctx.act('open', x.id) + '">' +
        '<span class="nw-top"><span class="nw-level">' + esc(x.level) + '</span>' + (x.status ? '<span class="nw-status">' + esc(x.status) + '</span>' : '') + (x.time ? '<time>' + esc(x.time) + '</time>' : '') + '</span>' +
        '<b class="nw-title">' + esc(x.title) + '</b>' + (x.body ? '<p class="nw-body">' + esc(x.body) + '</p>' : '') +
        '<span class="nw-foot">' + (x.tone ? '<span class="nw-tone nw-' + tone + '">' + esc(x.tone) + '向</span>' : '') +
          (x.heat !== null ? '<span class="nw-heat"><i>热度</i><span><em style="width:' + x.heat + '%"></em></span><b>' + x.heat + '</b></span>' : '') +
          x.extra.map(function (p) { return '<span class="nw-chip">' + p[0] + ' ' + esc(p[1]) + '</span>'; }).join('') + '</span>' +
      '</button></article>';
  }
  function feed(S, ctx) {
    var all = items(S), count = Object.create(null);
    all.forEach(function (x) { if (x.status) count[x.status] = (count[x.status] || 0) + 1; });
    if (st.status && (!count[st.status] || Object.keys(count).length < 2)) st.status = '';
    var list = all.filter(function (x) { return !st.status || x.status === st.status; });
    var h = mood(S);
    if (!all.length) return h + TW.ui.empty('newspaper', '世界还很安静', '剧情里有传播价值的社会事件时，会以新闻的形式出现在这里。');
    if (Object.keys(count).length > 1) h += TW.ui.chips([{ key: '', label: '全部', count: all.length }].concat(Object.keys(count).map(function (k) { return { key: k, label: k, count: count[k] }; })), st.status, function (k) { return ctx.act('status', k); });
    return h + '<div class="tw-cols nw-cols">' + list.map(function (x) { return card(x, ctx); }).join('') + '</div>';
  }

  TW.register({
    id: 'news',
    view: function (ctx) {
      contentEnsureScope();
      var h = TW.ui.tabHead(['新闻流', '世界搜索', '事件生成'], [], ctx.back);
      if (tabIdx === 1) return h + TW.content.composer('search') + TW.content.searches();
      if (tabIdx === 2) return h + TW.content.composer('news') + TW.content.drafts();
      return h + feed(ctx.S, ctx);
    },
    actions: {
      status: function (ctx, k) { st.status = k; },
      open: function (ctx, id) { st.open[id] = !st.open[id]; },
    },
    leave: function () { st.open = {}; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
