/* UniPhone Runtime App Module: summon (抽卡与召唤) · v1.2.2 · hash=689b06c554ef · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("summon", { id: "summon", name: "抽卡与召唤", version: "1.2.2", hash: "689b06c554ef", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/summon.js ---- */
/* 抽卡与召唤（独立契约 APP · 桥接 IslandUI 抽卡终端，保留 legacyChrome） */
(function () {
  function fallbackView() {
    var a = (typeof A === 'function' ? A('summon') : null) || { n: '抽卡与召唤' };
    return hd(a.n) + '<section class="ph-gl" style="padding:16px;margin-bottom:12px"><b>' + esc(a.n) + '</b><p style="font-size:12px;color:var(--t2);line-height:1.7;margin-top:8px">抽卡终端暂时未就绪。</p></section>';
  }

  TW.register({
    id: 'summon',
    legacyChrome: true,
    view: function (ctx) {
      try {
        return window.__IslandUI.view('summon', ctx.S);
      } catch (e) {
        return fallbackView();
      }
    },
  }, { replace: true });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
