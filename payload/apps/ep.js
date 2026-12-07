/* UniPhone Runtime App Module: ep (ero power) · v1.2.1 · hash=f3e8e21bf983 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("ep", { id: "ep", name: "ero power", version: "1.2.1", hash: "f3e8e21bf983", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/ep.js ---- */
/* ero power（契约 APP，新写）
 * 一组「法则」开关，全部在变量树 ero_power 下：每条法则 { 开启: true/false, 效果: 文本 }。
 * 正文模型直接从变量读到；剧情里明确开关某条法则时，模型按变量更新规则改「开启」；手机上的开关改的是同一个变量。
 * 法则目录就是变量树里的条目（默认 11 条见 ep.vars.json，第 2 阶段随卡注入；卡作者可增删改），这里只多一张图标表。
 * 界面是「法则盘」：顶部招牌模块是生效计数与亮起的法则图标、一键全关；下面每条法则一块（开着的发亮），右上角直接开关，点块看完整效果。 */
(function () {
  var ROOT = 'ero_power';
  var GLYPHS = {
    "brain": "<path d=\"M15.5 13a3.5 3.5 0 0 0 -3.5 3.5v1a3.5 3.5 0 0 0 7 0v-1.8\" /> <path d=\"M8.5 13a3.5 3.5 0 0 1 3.5 3.5v1a3.5 3.5 0 0 1 -7 0v-1.8\" /> <path d=\"M17.5 16a3.5 3.5 0 0 0 0 -7h-.5\" /> <path d=\"M19 9.3v-2.8a3.5 3.5 0 0 0 -7 0\" /> <path d=\"M6.5 16a3.5 3.5 0 0 1 0 -7h.5\" /> <path d=\"M5 9.3v-2.8a3.5 3.5 0 0 1 7 0v10\" />",
    "volume-off": "<path d=\"M15 8a5 5 0 0 1 1.912 4.934m-1.377 2.602a5 5 0 0 1 -.535 .464\" /> <path d=\"M17.7 5a9 9 0 0 1 2.362 11.086m-1.676 2.299a9 9 0 0 1 -.686 .615\" /> <path d=\"M9.069 5.054l.431 -.554a.8 .8 0 0 1 1.5 .5v2m0 4v8a.8 .8 0 0 1 -1.5 .5l-3.5 -4.5h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l1.294 -1.664\" /> <path d=\"M3 3l18 18\" />",
    "briefcase": "<path d=\"M3 7m0 2a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z\" /> <path d=\"M8 7v-2a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v2\" /> <path d=\"M12 12l0 .01\" /> <path d=\"M3 13a20 20 0 0 0 18 0\" />",
    "stethoscope": "<path d=\"M6 4h-1a2 2 0 0 0 -2 2v3.5h0a5.5 5.5 0 0 0 11 0v-3.5a2 2 0 0 0 -2 -2h-1\" /> <path d=\"M8 15a6 6 0 1 0 12 0v-3\" /> <path d=\"M11 3v2\" /> <path d=\"M6 3v2\" /> <path d=\"M20 10m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />",
    "camera-off": "<path d=\"M8.297 4.289a.997 .997 0 0 1 .703 -.289h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v8m-1.187 2.828c-.249 .11 -.524 .172 -.813 .172h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2h1c.298 0 .58 -.065 .834 -.181\" /> <path d=\"M10.422 10.448a3 3 0 1 0 4.15 4.098\" /> <path d=\"M3 3l18 18\" />",
    "hand-finger": "<path d=\"M8 13v-8.5a1.5 1.5 0 0 1 3 0v7.5\" /> <path d=\"M11 11.5v-2a1.5 1.5 0 1 1 3 0v2.5\" /> <path d=\"M14 10.5a1.5 1.5 0 0 1 3 0v1.5\" /> <path d=\"M17 11.5a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47\" />",
    "wave-sine": "<path d=\"M21 12h-2c-.894 0 -1.662 -.857 -1.761 -2c-.296 -3.45 -.749 -6 -2.749 -6s-2.5 3.582 -2.5 8s-.5 8 -2.5 8s-2.452 -2.547 -2.749 -6c-.1 -1.147 -.867 -2 -1.763 -2h-2\" />",
    "clock-pause": "<path d=\"M20.942 13.018a9 9 0 1 0 -7.909 7.922\" /> <path d=\"M12 7v5l2 2\" /> <path d=\"M17 17v5\" /> <path d=\"M21 17v5\" />",
    "ghost": "<path d=\"M5 11a7 7 0 0 1 14 0v7a1.78 1.78 0 0 1 -3.1 1.4a1.65 1.65 0 0 0 -2.6 0a1.65 1.65 0 0 1 -2.6 0a1.65 1.65 0 0 0 -2.6 0a1.78 1.78 0 0 1 -3.1 -1.4v-7\" /> <path d=\"M10 10l.01 0\" /> <path d=\"M14 10l.01 0\" /> <path d=\"M10 14a3.5 3.5 0 0 0 4 0\" />",
    "moon": "<path d=\"M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1 -8.313 -12.454z\" />",
    "license": "<path d=\"M15 21h-9a3 3 0 0 1 -3 -3v-1h10v2a2 2 0 0 0 4 0v-14a2 2 0 1 1 2 2h-2m2 -4h-11a3 3 0 0 0 -3 3v11\" /> <path d=\"M9 7l4 0\" /> <path d=\"M9 11l4 0\" />",
  }; // Tabler Icons 3.31.0 outline（MIT）
  // 默认法则的图标；卡作者新增的法则没有对应图标时用 APP 图标
  var ICON = {
    '常识合理化力场': 'brain', '周围声学屏障': 'volume-off', '求职必过与职权支配': 'briefcase', '谨遵医嘱绝对服从': 'stethoscope',
    '摄像头绝对光学隐形': 'camera-off', '跨屏触摸与气味传导': 'hand-finger', '催眠波段：常识置换': 'wave-sine', '时间停止力场就绪': 'clock-pause',
    '心理学隐身与存在抹除': 'ghost', '深眠锁定与感官映射': 'moon', '特权许可证：无条件顺从': 'license',
  };
  var st = { show: '', tip: '', bad: false };

  // 变量树里的法则；没有 ero_power 时返回 null
  function rules(S) {
    var t = S && S[ROOT];
    if (!t || typeof t !== 'object' || Array.isArray(t)) return null;
    return Object.keys(t).filter(function (k) { return t[k] && typeof t[k] === 'object'; })
      .map(function (k) { return { name: k, on: t[k]['开启'] === true, effect: String(t[k]['效果'] || '') }; });
  }
  function glyph(name) {
    var g = GLYPHS[ICON[name]];
    return g ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + g + '</svg>' : TW.ui.glyph('flame');
  }
  function write(ctx, path, value) {
    st.tip = ''; st.bad = false;
    TW.vars.set(path, value).then(null, function (e) {
      st.tip = e && e.message ? e.message : '写入变量失败'; st.bad = true; ctx.render();
    });
    return false;
  }

  // 招牌模块：生效几条 + 亮起的法则图标 + 一键全关
  function hero(list, n, ctx) {
    var lit = list.filter(function (r) { return r.on; });
    return '<section class="ep-hero"' + (n ? ' data-on' : '') + '><div class="ep-count"><b>' + n + '</b><span>/ ' + list.length + ' 生效</span></div>' +
      '<div class="ep-hero-main">' + (n ? '<div class="ep-lit" aria-label="生效中的法则">' + lit.map(function (r) { return '<span class="ep-ic" title="' + esc(r.name) + '">' + glyph(r.name) + '</span>'; }).join('') + '</div>' : '<p>没有法则在生效。点下面的开关打开，可以多选。</p>') +
        TW.ui.btn('一键全关', ctx.act('alloff'), 'tonal', 'close', { disabled: !n }) + '</div></section>';
  }
  // 一条法则一块：右上角开关按目标状态写（连点不会来回翻）；点块看完整效果
  function tile(r, ctx) {
    return '<article class="ep-tile"' + (r.on ? ' data-on' : '') + '>' +
      '<button type="button" class="ep-tile-main" aria-label="' + esc(r.name) + '：看完整效果" data-ph-act="' + ctx.act('show', r.name) + '">' +
        '<span class="ep-ic">' + glyph(r.name) + '</span><b>' + esc(r.name) + '</b>' + (r.effect ? '<p>' + esc(r.effect) + '</p>' : '') + '</button>' +
      TW.ui.toggle(r.on, r.name, ctx.act('set', r.name, r.on ? '0' : '1')) + '</article>';
  }

  TW.register({
    id: 'ep',
    view: function (ctx) {
      var list = rules(ctx.S);
      if (!list) return TW.ui.head('ero power', '', [], ctx.back) + TW.ui.empty('flame', '变量树里没有 ero_power', '这张卡还没带上 ero power 的变量，带上后（默认 11 条法则）就能在这里开关。');
      var n = list.filter(function (r) { return r.on; }).length;
      if (!list.length) return TW.ui.head('ero power', '', [], ctx.back) + TW.ui.empty('flame', '还没有法则', '卡作者可以在变量 ero_power 下加法则：每条 { 开启, 效果 }。');
      return TW.ui.head('ero power', n ? n + ' 条生效' : '全部关闭', [], ctx.back) + hero(list, n, ctx) + TW.ui.status(st.tip, st.bad) +
        '<div class="ep-board">' + list.map(function (r) { return tile(r, ctx); }).join('') + '</div>';
    },
    // 点块弹出的完整效果：法则可能被正文改掉或删掉，按最新变量画
    overlay: function (ctx) {
      if (!st.show) return '';
      var r = (rules(ctx.S) || []).filter(function (x) { return x.name === st.show; })[0], close = ctx.act('close');
      if (!r) return TW.ui.sheet('法则', [{ icon: 'close', label: '这条法则已经不在变量里了', act: close }], close);
      return TW.ui.sheet(r.name, [
        { html: '<div class="ep-detail"' + (r.on ? ' data-on' : '') + '><span class="ep-ic">' + glyph(r.name) + '</span><div><b>' + (r.on ? '生效中' : '未开启') + '</b><p>' + esc(r.effect || '（这条法则没写效果）') + '</p></div></div>' },
        { icon: r.on ? 'close' : 'check', label: r.on ? '关闭这条法则' : '开启这条法则', desc: '改的是变量 ero_power.' + r.name + '.开启，正文模型下一轮就按它写。', act: ctx.act('set', r.name, r.on ? '0' : '1'), tone: r.on ? 'danger' : '' },
      ], close);
    },
    actions: {
      set: function (ctx, name, want) {
        if (!(rules(ctx.S) || []).some(function (x) { return x.name === name; })) return;
        return write(ctx, [ROOT, name, '开启'], want === '1');
      },
      alloff: function (ctx) {
        if (!rules(ctx.S)) return;
        return write(ctx, [ROOT], function (t) {
          t = t && typeof t === 'object' ? t : {};
          Object.keys(t).forEach(function (k) { if (t[k] && typeof t[k] === 'object') t[k]['开启'] = false; });
          return t;
        });
      },
      show: function (ctx, name) { st.show = name; },
      close: function () { st.show = ''; },
    },
    leave: function () { st.show = ''; st.tip = ''; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
