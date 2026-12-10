/* UniPhone Runtime App Module: st (设置) · v1.2.5 · hash=62936e4a8716 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("st", { id: "st", name: "设置", version: "1.2.5", hash: "62936e4a8716", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/st.js ---- */
/* 设置（契约 APP，替代外壳旧 appST / settingsPanel / 沙盒临时注入的 mountPanel）
 * 4 页签：通用（AI 模型接口、AI 绘坊入口、界面显示开关、条件测试台、关于）/ 外观（主题色板、图标与挂饰、尺寸字号、壁纸）/ 应用（原生 27 APP 显隐管理）/ 性能（动效省电、酒馆楼层与流式兼容）。
 * 底层复用外壳共用状态（uiDraft / uiSaved / applyUi / persistUi / aiDraft / aiBridge / streamCompat / floorLimitApply / isAppVisible / setAppVisible / resetHiddenApps）。 */
(function () {
  var THEMES = [
    ['dream-night', '午后黑夜', '#181b32', '#b7a2c9'],
    ['dream-day', '午后云朵', '#3f4c66', '#e2d8f0'],
    ['night-pool', '夜泳池', '#072b40', '#7dcbd5'],
    ['classic', '经典暗色', '#141720', '#d3ad63'],
    ['terminal', '切角终端', '#041722', '#4be4ff'],
    ['clear', '透明概念机', '#1c2834', '#c7eaf4'],
  ];
  var CHARMS = [
    ['moon', '月牙'],
    ['cloud', '云朵'],
    ['poolkey', '泳池钥'],
    ['notebook', '笔记牌'],
    ['seal', '封印符'],
    ['crystal', '晶核'],
    ['keycard', '终端钥'],
    ['prism', '棱镜'],
  ];
  var UI_COMPARE = ['shellTheme', 'iconStyle', 'charmStyle', 'ropeColor', 'ropeGlow', 'width', 'height', 'fullscreen', 'fontScale', 'floatRange', 'background', 'appNav', 'showFrozenCharacters', 'showEmpty', 'motionMode', 'effectMode', 'perfMode'];

  var st = {
    appQuery: '',
    qTyping: null,
    previewRules: false,
    varTip: '',
    bubbleBusy: false,
    bubbleTip: '',
    bubbleBad: false,
  };

  function hostUniPhoneExt() {
    try {
      var mw = window;
      for (var mi = 0; mi < 4; mi++) {
        if (mw.__twUniPhoneExt && typeof mw.__twUniPhoneExt === 'object') return mw.__twUniPhoneExt;
        if (mw.parent === mw) break;
        mw = mw.parent;
      }
    } catch (e) {}
    return null;
  }

  function uiDirty() {
    for (var i = 0; i < UI_COMPARE.length; i++) {
      var k = UI_COMPARE[i];
      if (uiDraft[k] !== uiSaved[k]) return true;
    }
    return false;
  }

  function charCardName() {
    try {
      var c = window.SillyTavern && window.SillyTavern.getContext && window.SillyTavern.getContext();
      var ch = c && c.characters && c.characters[c.characterId];
      return (ch && ch.name) || '通用预览环境';
    } catch (e) { return '通用预览环境'; }
  }

  function segRow(label, options, curVal, actFn) {
    return '<div class="st-row"><span class="st-lbl">' + esc(label) + '</span><div class="st-seg" role="group" aria-label="' + esc(label) + '">' +
      options.map(function (o) {
        var on = String(o[0]) === String(curVal);
        return '<button type="button" class="' + (on ? 'st-on' : '') + '" aria-pressed="' + on + '" data-ph-act="' + esc(actFn(o[0])) + '">' + esc(o[1]) + '</button>';
      }).join('') + '</div></div>';
  }

  function switchRow(title, desc, on, act) {
    return '<div class="st-sw-row"><div class="st-sw-txt"><b>' + esc(title) + '</b>' + (desc ? '<small>' + esc(desc) + '</small>' : '') + '</div>' +
      TW.ui.toggle(!!on, title, act) + '</div>';
  }

  function sliderRow(label, key, min, max, unit) {
    var val = Math.round(n(uiDraft[key]));
    return '<div class="st-slider"><div class="st-slider-top"><span>' + esc(label) + '</span><b data-ph-ui-value="' + esc(key) + '">' + val + esc(unit) + '</b></div>' +
      '<input class="ph-ui-range" data-ph-ui-setting="' + esc(key) + '" type="range" min="' + min + '" max="' + max + '" value="' + val + '"></div>';
  }

  function saveBar(alwaysShow) {
    var dirty = uiDirty();
    if (!dirty && !alwaysShow && !uiTipText) return '';
    return '<div class="st-savebar' + (dirty ? ' st-dirty' : '') + '">' +
      '<span data-ph="uitip" aria-live="polite">' + esc(dirty ? '设置已修改，点保存后跨刷新维持' : (uiTipText || '当前与本机已保存设置一致')) + '</span>' +
      '<div class="st-save-acts">' +
        TW.ui.btn('恢复', 'uirevert', 'tonal', '', { disabled: !dirty }) +
        TW.ui.btn('保存', 'uisave', 'filled', 'check') +
      '</div></div>';
  }

  // ---------- 页签 0：通用 ----------
  function generalTab(ctx, S) {
    aiSync();
    var models = aiDraft.models.slice();
    if (aiDraft.model && models.indexOf(aiDraft.model) < 0) models.unshift(aiDraft.model);
    var opts = models.map(function (m) { return '<option value="' + esc(m) + '">'; }).join('');
    var keyHint = aiDraft.key ? '已在本页暂存，点保存写入' : (aiDraft.hasKey ? '浏览器已保存；留空继续使用' : '按服务商要求填写，可留空');
    var roleMap = (S && typeof S === 'object' && S.角色档案) || {};
    var frozenCnt = Object.keys(roleMap).filter(function (nm) { var c = roleMap[nm] || {}; return c.变量冻结 === true && c.羁绊标签 !== true; }).length;
    var enabledCnt = APPS.filter(function (a) { return isAppVisible(a.id); }).length;

    var h = '<section class="st-card"><div class="st-card-h"><b>AI 生成接口</b><em class="st-badge' + (aiDraft.enabled ? ' st-ok' : '') + '">' + (aiDraft.enabled ? '已就绪' : '待配置') + '</em></div>';
    h += '<div class="st-seg st-seg-full" role="group" aria-label="模型来源">' +
      '<button type="button" class="' + (aiDraft.mode === 'host' ? 'st-on' : '') + '" aria-pressed="' + (aiDraft.mode === 'host') + '" data-ph-act="aimode:host">酒馆当前模型</button>' +
      '<button type="button" class="' + (aiDraft.mode === 'direct' ? 'st-on' : '') + '" aria-pressed="' + (aiDraft.mode === 'direct') + '" data-ph-act="aimode:direct">独立模型 API</button></div>';
    if (aiDraft.mode === 'host') {
      h += '<p class="st-note">幽讯、论坛、暗网、网购、直播、星探、衣柜默认共用当前酒馆模型，无需单独填写地址或 Key。</p>';
    } else {
      h += '<div class="st-fields">' +
        '<label class="st-field"><span>API URL</span><input class="st-in" data-ph-ai="apiurl" inputmode="url" autocomplete="off" placeholder="https://api.example.com/v1" value="' + esc(aiDraft.apiurl) + '"></label>' +
        '<label class="st-field"><span>API Key' + (aiDraft.hasKey ? ' <button type="button" class="st-inline-link" data-ph-act="aiclearkey"' + (aiBusy ? ' disabled' : '') + '>清除已存 Key</button>' : '') + '</span>' +
          '<input class="st-in" data-ph-ai="key" type="password" autocomplete="new-password" placeholder="' + esc(keyHint) + '" value="' + esc(aiDraft.key || '') + '"></label>' +
        '<div class="st-field"><span>模型名称</span><div class="st-in-row"><input class="st-in" data-ph-ai="model" list="ph-api-model-list" autocomplete="off" placeholder="拉取或手填模型 ID" value="' + esc(aiDraft.model) + '">' +
          '<datalist id="ph-api-model-list">' + opts + '</datalist>' +
          TW.ui.btn('拉取', 'aimodels', 'tonal', 'refresh', { disabled: aiBusy }) + '</div></div>' +
        '<div class="st-field"><span>最大输出 tokens</span><div class="st-in-row"><input class="st-in" data-ph-ai="maxTokens" type="number" min="1" value="' + esc(String(aiDraft.maxTokens)) + '">' +
          TW.ui.btn('推荐 63500', 'airecommended', 'tonal') + '</div></div>' +
      '</div>';
    }
    h += '<div class="st-ai-foot">' + TW.ui.btn(aiBusy ? '正在处理…' : '保存模型设置', 'aisave', 'filled', 'check', { disabled: aiBusy }) + '</div>';
    if (aiTipText) h += '<p class="st-tip' + (aiTipBad ? ' st-tip-bad' : '') + '" data-ph="aitip" aria-live="polite">' + esc(aiTipText) + '</p>';
    h += '</section>';

    if (typeof TW !== 'undefined' && typeof TW.mediaSummary === 'function') {
      var ms = TW.mediaSummary(S);
      h += '<section class="st-card"><div class="st-card-h"><b>AI 绘坊与生图渠道</b><em class="st-badge' + (ms.ready ? ' st-ok' : '') + '">' + esc(ms.badge) + '</em></div>' +
        '<div class="st-kv"><span>当前生图渠道</span><b>' + esc(ms.providerLabel) + (ms.model ? ' · ' + esc(ms.model) : '') + '</b></div>' +
        '<div class="st-kv"><span>预设与词库</span><b>画风 ' + ms.presetCount + ' · 角色 ' + ms.charCount + ' · 场景 ' + ms.sceneCount + '</b></div>' +
        '<p class="st-note">独立「AI 绘坊」应用已支持免智绘姬直连 NovelAI（含 V4/V4.5 多人分栏与站位）、酒馆原生 NAI、硅基流动、OpenAI、SD WebUI 或 ComfyUI；API Key 仅保存在本机浏览器。</p>' +
        '<div class="st-chips-wrap">' +
          TW.ui.btn('打开 AI 绘坊', ctx.act('openpaint', 0), 'filled', 'palette') +
          TW.ui.btn('角色词库', ctx.act('openpaint', 1), 'tonal', 'users') +
          TW.ui.btn('渠道参数', ctx.act('openpaint', 3), 'tonal', 'sliders') +
          TW.ui.btn('一键测图', ctx.act('testimg'), 'tonal', 'wand', { disabled: ms.busy }) +
        '</div>' +
        (ms.tip ? '<p class="st-tip' + (ms.tipBad ? ' st-tip-bad' : '') + '">' + esc(ms.tip) + '</p>' : '') +
      '</section>';
    }

    var hostExt = hostUniPhoneExt();
    if (hostExt && typeof hostExt.getCardAvatarBubbleStatus === 'function') {
      var bs = null;
      try { bs = hostExt.getCardAvatarBubbleStatus(); } catch (e) {}
      if (bs) {
        var fCnt = (bs.floorScan && bs.floorScan.affectedFloors) || 0;
        h += '<section class="st-card" data-tw-bubble-settings><div class="st-card-h"><b>对话头像气泡与楼层格式</b><em class="st-badge' + (bs.enabled ? ' st-ok' : '') + '">' + (bs.enabled ? '已开启' : '已关闭') + '</em></div>' +
          switchRow('启用正文对话头像气泡', '联动开关气泡渲染脚本、两条气泡正则与世界书「对话气泡格式」条目（免刷新即时生效）', bs.enabled, ctx.act('bubbletoggle')) +
          '<p class="st-note">' + (fCnt > 0
            ? ('检测到当前聊天有 ' + fCnt + ' 个楼层包含 <ph-cot-dialog> / <ph-dialog> 气泡标签；关闭气泡后建议顺手清理，将标签无损解包为正常正文对白并防止 AI 惯性模仿。')
            : '当前聊天楼层无残留对话气泡格式标签；清理功能不会触碰变量更新块与回执代码块。') + '</p>' +
          '<div class="st-chips-wrap">' +
            (bs.enabled
              ? (TW.ui.btn('气泡皮肤与头像', ctx.act('openbubblemgr'), 'tonal', 'users', { disabled: st.bubbleBusy }) +
                 TW.ui.btn('关闭并清理楼层' + (fCnt > 0 ? ' (' + fCnt + '层)' : ''), ctx.act('bubbledisableclean'), 'filled', 'trash', { disabled: st.bubbleBusy }) +
                 TW.ui.btn('仅清理楼层格式', ctx.act('bubbleclean'), 'tonal', 'refresh', { disabled: st.bubbleBusy }))
              : (TW.ui.btn('重新开启头像气泡', ctx.act('bubbletoggle'), 'filled', 'check', { disabled: st.bubbleBusy }) +
                 TW.ui.btn('清理残留楼层格式' + (fCnt > 0 ? ' (' + fCnt + '层)' : ''), ctx.act('bubbleclean'), 'tonal', 'trash', { disabled: st.bubbleBusy }))) +
          '</div>' +
          (st.bubbleTip ? '<p class="st-tip' + (st.bubbleBad ? ' st-tip-bad' : '') + '" data-ph="bubbletip" aria-live="polite">' + esc(st.bubbleTip) + '</p>' : '') +
        '</section>';
      }
    }

    h += '<section class="st-card"><div class="st-card-h"><b>界面与内容显示</b></div>' +
      switchRow('类 Agent 能力额度消耗提醒', 'DIY 工坊 AI 造应用/改版、老卡状态栏深度识别、记忆 AI 压缩前提醒额度消耗（与 ST 插件面板同步）', !(TW.agentGuard && TW.agentGuard.isMuted()), ctx.act('toggleagentnotice')) +
      switchRow('打开 APP 时显示底部导航栏', '底部显示「返回 / 应用名 / 主屏」胶囊，同时隐藏顶栏返回键', uiDraft.appNav, ctx.act('bool', 'appNav')) +
      switchRow('显示冻结与离场角色', '在角色档案与幽讯列表中保留变量冻结角色' + (frozenCnt ? '（当前 ' + frozenCnt + ' 人）' : ''), uiDraft.showFrozenCharacters, ctx.act('bool', 'showFrozenCharacters')) +
      switchRow('显示空值与未知字段', '角色与物品详情中不自动折叠空字段或「未知」项', uiDraft.showEmpty, ctx.act('bool', 'showEmpty')) +
    '</section>';

    if (typeof window.__isphTestMode === 'function') {
      var testing = !!window.__isphTestMode();
      h += '<section class="st-card" data-test-console><div class="st-card-h"><b>宿主测试台</b><em class="st-badge' + (testing ? ' st-ok' : '') + '">' + (testing ? '已开启' : '已关闭') + '</em></div>' +
        '<p class="st-note">宿主提供的存档调试入口，操作会直接写入当前存档。</p>' +
        (testing ? '<div class="st-chips-wrap">' +
          TW.ui.btn('关闭测试', 'testmode:off', 'tonal') +
          TW.ui.btn('完成工程', 'testcmd:complete-all', 'tonal') +
          TW.ui.btn('+1 小时', 'testcmd:hour', 'tonal') +
          TW.ui.btn('+1 天', 'testcmd:day', 'tonal') +
          TW.ui.btn('点数 +10000', 'testcmd:points', 'tonal') + '</div>' :
          '<div class="st-in-row"><input class="st-in" type="password" data-test-password autocomplete="off" placeholder="输入开启密码">' + TW.ui.btn('开启', 'testmode:on', 'tonal') + '</div>') +
        '<p class="st-tip" data-test-tip aria-live="polite"></p></section>';
    }

    var hasHostMgr = false;
    try {
      var mw = window;
      for (var mi = 0; mi < 4; mi++) {
        if (mw.__twUniPhoneExt && typeof mw.__twUniPhoneExt.openManager === 'function') { hasHostMgr = true; break; }
        if (mw.parent === mw) break;
        mw = mw.parent;
      }
    } catch (e) {}
    h += '<section class="st-card st-about"><div class="st-card-h"><b>关于</b></div>' +
      '<div class="st-kv"><span>小手机版本</span><b>' + esc((typeof PHONE_BUILD === 'string' && PHONE_BUILD) || 'UniPhone v1.2.1') + '</b></div>' +
      '<div class="st-kv"><span>当前角色卡</span><b>' + esc(charCardName()) + '</b></div>' +
      '<div class="st-kv"><span>桌面应用</span><b>已启用 ' + enabledCnt + ' / ' + APPS.length + '</b></div>' +
      (hasHostMgr ? '<div class="st-chips-wrap" style="margin-top:8px">' +
        TW.ui.btn('打开 UniPhone 套件管理窗', ctx.act('openmanager'), 'tonal', 'sliders') +
        TW.ui.btn('打开 Agent 助手', ctx.act('openagent'), 'tonal', 'sparkles') +
      '</div>' : '') +
    '</section>';

    return h + saveBar(false);
  }

  // ---------- 页签 1：外观 ----------
  function appearanceTab(ctx) {
    var bgValue = /^data:image\//i.test(uiDraft.background) ? '' : uiDraft.background;
    var h = '<section class="st-card"><div class="st-card-h"><b>手机壳主题</b></div><div class="st-themes">' +
      THEMES.map(function (t) {
        var on = uiDraft.shellTheme === t[0];
        return '<button type="button" class="st-theme' + (on ? ' st-on' : '') + '" aria-pressed="' + on + '" data-ph-act="' + ctx.act('theme', t[0]) + '">' +
          '<span class="st-swatch" style="background:' + t[2] + ';border-color:' + t[3] + '"><i style="background:' + t[3] + '"></i></span>' +
          '<b>' + esc(t[1]) + '</b></button>';
      }).join('') + '</div></section>';

    h += '<section class="st-card"><div class="st-card-h"><b>图标与拉手挂饰</b></div>' +
      segRow('图标风格', [['glass', '暗底'], ['poster', '大图形'], ['legacy', '旧图标']], uiDraft.iconStyle, function (v) { return ctx.act('set', 'iconStyle', v); }) +
      '<div class="st-sub-lbl">拉手挂饰</div><div class="st-chips-wrap">' +
        CHARMS.map(function (c) {
          var on = uiDraft.charmStyle === c[0];
          return '<button type="button" class="st-chip' + (on ? ' st-on' : '') + '" aria-pressed="' + on + '" data-ph-act="' + ctx.act('set', 'charmStyle', c[0]) + '">' + esc(c[1]) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="st-row"><span class="st-lbl">挂绳颜色</span><label class="st-color-pick"><input class="ph-ui-color" data-ph-ui-setting="ropeColor" type="color" value="' + esc(uiDraft.ropeColor) + '"><code data-ph-ui-value="ropeColor">' + esc(uiDraft.ropeColor) + '</code></label></div>' +
      sliderRow('挂绳辉光', 'ropeGlow', 0, 100, '%') +
    '</section>';

    h += '<section class="st-card"><div class="st-card-h"><b>尺寸与字号</b><small>' + (uiDraft.fullscreen ? '全屏沉浸舞台 · ' : Math.round(uiDraft.width) + '×' + Math.round(uiDraft.height) + ' · ') + Math.round(uiDraft.fontScale) + '%</small></div>' +
      '<div class="st-chips-wrap">' +
        '<button type="button" class="st-chip' + (!uiDraft.fullscreen && Math.round(uiDraft.width) === 330 && Math.round(uiDraft.height) === 560 ? ' st-on' : '') + '" data-ph-act="preset:phone">手机 330×560</button>' +
        '<button type="button" class="st-chip' + (!uiDraft.fullscreen && Math.round(uiDraft.width) === 390 && Math.round(uiDraft.height) === 640 ? ' st-on' : '') + '" data-ph-act="preset:wide">宽屏 390×640</button>' +
        '<button type="button" class="st-chip' + (!uiDraft.fullscreen && Math.round(uiDraft.width) === 700 && Math.round(uiDraft.height) === 820 ? ' st-on' : '') + '" data-ph-act="preset:tablet">平板 700×820</button>' +
        '<button type="button" class="st-chip' + (uiDraft.fullscreen ? ' st-on' : '') + '" aria-pressed="' + (!!uiDraft.fullscreen) + '" data-ph-act="fullscreen">全屏展开</button>' +
      '</div>' +
      sliderRow('外壳宽度', 'width', 280, 720, 'px') +
      sliderRow('外壳高度', 'height', 420, 900, 'px') +
      sliderRow('纵向悬浮范围', 'floatRange', 0, 100, '%') +
      '<div class="st-chips-wrap" style="margin-top:4px">' +
        '<button type="button" class="st-chip' + (Math.round(uiDraft.fontScale) === 100 ? ' st-on' : '') + '" data-ph-act="fontpreset:100">标准 100%</button>' +
        '<button type="button" class="st-chip' + (Math.round(uiDraft.fontScale) === 115 ? ' st-on' : '') + '" data-ph-act="fontpreset:115">大字 115%</button>' +
        '<button type="button" class="st-chip' + (Math.round(uiDraft.fontScale) === 130 ? ' st-on' : '') + '" data-ph-act="fontpreset:130">特大 130%</button>' +
      '</div>' +
      sliderRow('界面字号', 'fontScale', 90, 130, '%') +
    '</section>';

    h += '<section class="st-card"><div class="st-card-h"><b>自定义壁纸</b><em class="st-badge' + (uiDraft.background ? ' st-ok' : '') + '">' + (uiDraft.background ? '已载入' : '默认') + '</em></div>' +
      '<input class="st-in" data-ph-ui-bg placeholder="输入 https:// 壁纸图片地址" value="' + esc(bgValue) + '">' +
      '<div class="st-wall-acts"><label class="tw-btn tw-btn-tonal st-file-btn">' + TW.ui.glyph('upload') + '<span>本地图片</span><input data-ph-ui-file type="file" accept="image/*"></label>' +
        TW.ui.btn('清除壁纸', 'uibgclear', 'tonal', 'trash', { disabled: !uiDraft.background }) + '</div>' +
    '</section>';

    return h + saveBar(true);
  }

  // ---------- 页签 2：应用（原生应用管理 + 动态变量提示词组联动） ----------
  function appsTab(ctx) {
    var q = st.appQuery.trim().toLowerCase();
    var enabledCnt = APPS.filter(function (a) { return isAppVisible(a.id); }).length;
    var allOn = enabledCnt === APPS.length;
    var lay = activeLayout(uiDraft).appLayout || {};
    var vr = (typeof TW !== 'undefined' && TW.varRules) ? TW.varRules : null;
    var compiled = vr ? vr.compile() : { enabled: false, activeApps: [], disabledRuleApps: [], savedChars: 0, charCount: 0, promptText: '' };
    var syncOn = vr ? vr.isSyncEnabled() : false;

    var filtered = APPS.filter(function (a) {
      return !q || (a.n + ' ' + a.id).toLowerCase().indexOf(q) >= 0;
    });

    var brCnt = (compiled.bridgedApps && compiled.bridgedApps.length) || 0;
    var mgCnt = (compiled.mergedApps && compiled.mergedApps.length) || 0;
    var bridgeTag = (brCnt || mgCnt) ? (' · 搭桥' + brCnt + '/合并' + mgCnt) : '';
    var subLine = syncOn
      ? ('已启用 ' + enabledCnt + '/' + APPS.length + bridgeTag + ' · 变量提示词约 ' + compiled.charCount + ' 字' + (compiled.savedChars ? ('（共省 ' + compiled.savedChars + ' 字）') : ''))
      : ('已启用 ' + enabledCnt + '/' + APPS.length + ' · 已暂停变量提示词注入（仅隐藏图标）');

    var h = '<section class="st-card st-apps-hero" data-tw-app-manager>' +
      '<div class="st-card-h"><div><b>应用与变量提示词联动</b><small class="st-block-sub">' + esc(subLine) + '</small></div>' +
      TW.ui.btn('全部显示', ctx.act('appsreset'), 'tonal', 'refresh', { disabled: allOn && syncOn }) + '</div>' +
      (vr ? (
        '<div class="st-varsync-bar">' +
          '<div class="st-varsync-row">' +
            '<span><b>开关 APP 动态调整变量提示词</b><small>关闭不用的 APP 立刻撤掉其更新规则，省上下文且防模型乱改变量</small></span>' +
            TW.ui.toggle(syncOn, '动态同步变量提示词', ctx.act('varsynctoggle')) +
          '</div>' +
          '<div class="st-varsync-acts">' +
            TW.ui.btn('日常精简(省额度)', ctx.act('varpreset', 'lite'), 'tonal', 'bolt') +
            TW.ui.btn('预览当前提示词', ctx.act('varpreview'), 'tonal', 'eye') +
            TW.ui.btn('补齐初始键', ctx.act('seedinit'), 'text', 'plus') +
          '</div>' +
          (st.varTip ? '<p class="st-tip">' + esc(st.varTip) + '</p>' : '') +
        '</div>'
      ) : '') +
      '<div class="st-app-search">' + TW.ui.glyph('search') + '<input type="search" data-tw-f="st-app-q" maxlength="24" placeholder="筛选应用名称…" value="' + esc(st.appQuery) + '">' +
        (st.appQuery ? '<button type="button" class="st-qclr" aria-label="清除筛选" data-ph-act="' + ctx.act('appqclr') + '">' + TW.ui.glyph('close') + '</button>' : '') + '</div>' +
    '</section>';
    if (!filtered.length) return h + TW.ui.empty('search', '没有匹配的应用', '换个关键词试试。');
    h += '<div class="st-apps-grid">' + filtered.map(function (a) {
      var on = isAppVisible(a.id), pos = lay[a.id];
      var where = !pos ? '' : pos.zone === 'dock' ? '底栏' : ('第 ' + pageNumber(pos.page) + ' 页');
      var spec = vr ? vr.getRuleSpec(a.id) : { hasRule: false, chars: 0 };
      var br = (vr && typeof vr.getBridgeStatusForApp === 'function') ? vr.getBridgeStatusForApp(a.id) : null;
      var ruleBadge = !spec.hasRule
        ? '<em class="st-rule-chip is-zero">纯本机·0字</em>'
        : (on && syncOn && br && br.strategy === 'bridge')
          ? ('<em class="st-rule-chip is-bridge">原卡搭桥·省' + spec.chars + '字</em>')
          : (on && syncOn && br && br.strategy === 'merge')
            ? '<em class="st-rule-chip is-merge">字段合并·增量</em>'
            : ('<em class="st-rule-chip' + (on && syncOn ? ' is-on' : '') + '">' + (on && syncOn ? ('提示词 ~' + spec.chars + '字') : '已省 ' + spec.chars + '字') + '</em>');
      return '<div class="st-app-cell' + (on ? '' : ' st-app-off') + '">' +
        ic(a, 24, 7) +
        '<div class="st-app-meta"><b>' + esc(a.n) + '</b><small>' + esc(where) + ' ' + ruleBadge + '</small></div>' +
        (a.id === 'st' ? '<span class="st-lock">常驻</span>' : TW.ui.toggle(on, (on ? '隐藏 ' : '显示 ') + a.n, ctx.act('apptoggle', a.id))) +
      '</div>';
    }).join('') + '</div>';
    return h;
  }

  function renderVarPreviewOverlay(ctx) {
    if (!st.previewRules || typeof TW === 'undefined' || !TW.varRules) return '';
    var c = TW.varRules.compile();
    var body = '<div class="st-varprev">' +
      '<div class="st-varprev-meta">' +
        '<span>同步状态：<b>' + (c.enabled ? '已开启（随开关与搭桥策略实时推送至酒馆提示词）' : '已关闭（当前 0 字注入）') + '</b></span>' +
        '<span>生效模块：' + c.activeApps.length + ' 个' + (c.bridgedApps && c.bridgedApps.length ? (' · 原卡搭桥 ' + c.bridgedApps.length + ' 项') : '') + (c.mergedApps && c.mergedApps.length ? (' · 字段合并 ' + c.mergedApps.length + ' 项') : '') + ' · 共 ' + c.charCount + ' 字' + (c.savedChars ? (' · 已省 ' + c.savedChars + ' 字') : '') + '</span>' +
      '</div>' +
      (c.bridgedApps && c.bridgedApps.length ? '<p class="st-note">沿用原卡规则并搭桥（免重复提示词）：' + esc(c.bridgedApps.map(function (x) { return x.name + (x.cardPath ? ('→' + x.cardPath) : ''); }).join('、')) + '</p>' : '') +
      (c.disabledRuleApps.length ? '<p class="st-note">已排除模块（0 提示词）：' + esc(c.disabledRuleApps.map(function (x) { return x.name; }).join('、')) + '</p>' : '') +
      '<pre class="st-varprev-code">' + esc(c.promptText || '（当前未启用变量提示词注入，发送给模型时不会附加任何 UniPhone 变量规则）') + '</pre>' +
      '<div class="st-varsync-acts">' +
        TW.ui.btn('立即补齐缺失初始变量', ctx.act('seedinit'), 'tonal', 'plus') +
        TW.ui.btn(c.enabled ? '暂停变量注入' : '重新开启注入', ctx.act('varsynctoggle'), 'filled', 'check') +
      '</div>' +
    '</div>';
    return TW.ui.sheet('当前生效的 APP 变量提示词组', [{ html: body }], ctx.act('closevarpreview'), '通过酒馆原生扩展提示词注入（不改角色卡 PNG、切卡自动清空）。');
  }

  // ---------- 页签 3：性能 ----------
  function perfTab(ctx) {
    var curFloor = floorCurrent();
    var h = '<section class="st-card"><div class="st-card-h"><b>动效与省资源</b></div>' +
      segRow('物理挂绳', [['full', '完整'], ['balanced', '省电'], ['off', '关闭']], uiDraft.motionMode, function (v) { return ctx.act('set', 'motionMode', v); }) +
      segRow('视觉特效', [['full', '完整'], ['reduced', '减弱']], uiDraft.effectMode, function (v) { return ctx.act('set', 'effectMode', v); }) +
      segRow('全局省资源', [['full', '完整'], ['eco', '省电'], ['lite', '极简']], uiDraft.perfMode, function (v) { return ctx.act('set', 'perfMode', v); }) +
      '<p class="st-note">移动端卡顿或闪退建议切「省电」（悬浮球降帧、远楼面板改实底）或「极简」（悬浮球静止、全实底）。切换即时生效，点保存跨刷新维持。</p>' +
    '</section>';

    h += '<section class="st-card"><div class="st-card-h"><b>酒馆原生兼容</b><small>账号级设置</small></div>' +
      '<div class="st-field"><span>楼层渲染上限（chat_truncation · 当前 ' + (curFloor == null ? '未连接' : curFloor + ' 楼') + '）</span>' +
        '<div class="st-in-row"><input class="st-in" id="ph-floor-truncation" type="number" min="1" max="500" step="1" inputmode="numeric" placeholder="1~500" value="' + (curFloor == null ? '' : String(curFloor)) + '">' +
        TW.ui.btn('应用并重载', 'floorlimit:apply', 'tonal') + '</div></div>' +
      '<p class="st-note">超出上限的旧楼层不进 DOM；回顶部点「Show more messages」按批展开。</p>' +
      (floorTipText ? '<p class="st-tip">' + esc(floorTipText) + '</p>' : '') +
      '<div class="st-divider"></div>' +
      '<div class="st-field"><span>流式低频兼容（' + esc(streamStatus()) + '）</span>' +
        '<div class="st-chips-wrap">' +
          TW.ui.btn('应用 5FPS 兼容', 'streamcompat:apply', 'tonal', 'bolt') +
          TW.ui.btn('恢复原设置', 'streamcompat:restore', 'tonal', 'redo') +
        '</div></div>' +
      '<p class="st-note">将流式刷新压至 5FPS 并关平滑与淡入，缓解长回复流式闪退；随时可一键恢复。</p>' +
      (streamTipText ? '<p class="st-tip">' + esc(streamTipText) + '</p>' : '') +
    '</section>';

    return h + saveBar(false);
  }

  TW.register({
    id: 'st',
    view: function (ctx) {
      if (tabIdx < 0 || tabIdx > 3) tabIdx = 0;
      var dirty = uiDirty();
      var rightBtns = dirty ? [TW.ui.iconBtn('check', '保存当前设置', 'uisave', { tone: 'primary' })] : [];
      var h = TW.ui.tabHead(['通用', '外观', '应用', '性能'], rightBtns, ctx.back);
      if (tabIdx === 1) return h + appearanceTab(ctx);
      if (tabIdx === 2) return h + appsTab(ctx);
      if (tabIdx === 3) return h + perfTab(ctx);
      return h + generalTab(ctx, ctx.S);
    },
    overlay: function (ctx) { return renderVarPreviewOverlay(ctx); },
    back: function (ctx) { return st.previewRules ? ctx.act('closevarpreview') : ''; },
    actions: {
      toggleagentnotice: function () {
        if (TW.agentGuard && typeof TW.agentGuard.setMuted === 'function') {
          TW.agentGuard.setMuted(!TW.agentGuard.isMuted());
        }
      },
      bool: function (ctx, key) {
        if (!UI_BOOLEAN_SETTINGS[key]) return;
        uiDraft[key] = !uiDraft[key];
        applyUi(uiDraft);
      },
      set: function (ctx, key, val) {
        if (!UI_STRING_SETTINGS[key]) return;
        uiDraft[key] = String(val || '');
        applyUi(uiDraft);
      },
      theme: function (ctx, key) {
        uiDraft.shellTheme = String(key || 'dream-night');
        var linked = THEME_LINKS[uiDraft.shellTheme] || THEME_LINKS['dream-night'];
        uiDraft.charmStyle = linked.charmStyle;
        uiDraft.ropeColor = linked.ropeColor;
        uiDraft.ropeGlow = linked.ropeGlow;
        applyUi(uiDraft);
      },
      apptoggle: function (ctx, id) {
        if (!id || id === 'st') return;
        setAppVisible(id, !isAppVisible(id));
        st.varTip = '';
      },
      appsreset: function () {
        if (TW.varRules) TW.varRules.applyPreset('all');
        else resetHiddenApps();
        st.varTip = '已恢复全部应用并重新同步变量提示词组';
      },
      varsynctoggle: function () {
        if (!TW.varRules) return;
        var next = !TW.varRules.isSyncEnabled();
        var rep = TW.varRules.setSyncEnabled(next);
        st.varTip = next ? ('已开启变量提示词动态同步（当前约 ' + rep.charCount + ' 字）') : '已暂停变量提示词注入（0 上下文开销）';
      },
      varpreset: function (ctx, mode) {
        if (!TW.varRules) return;
        var rep = TW.varRules.applyPreset(mode);
        st.varTip = mode === 'lite'
          ? ('已切至「日常精简」：提示词已降至约 ' + rep.charCount + ' 字（省 ' + rep.savedChars + ' 字）')
          : ('已应用预设，当前提示词约 ' + rep.charCount + ' 字');
      },
      varpreview: function () { st.previewRules = true; },
      closevarpreview: function () { st.previewRules = false; },
      seedinit: function () {
        if (!TW.varRules) return;
        TW.varRules.seedMissingInit().then(function (r) {
          var list = (r && r.seeded) || [];
          st.varTip = list.length ? ('已非破坏性补齐缺失变量根：' + list.join('、')) : '当前所有已启用 APP 的初始变量根均已存在，无需补齐';
          render(true);
        });
        return false;
      },
      appqclr: function () {
        st.appQuery = ''; st.qTyping = null;
      },
      openpaint: function (ctx, tab) {
        if (typeof TW !== 'undefined' && typeof TW.openPaint === 'function') TW.openPaint({ tab: Number(tab) || 0 });
        else runAction('app:paint');
        return false;
      },
      openstudio: function (ctx, tab) {
        if (typeof TW !== 'undefined' && typeof TW.openImageStudio === 'function') TW.openImageStudio(Number(tab) || 0);
        return false;
      },
      testimg: function () {
        if (typeof TW !== 'undefined' && typeof TW.mediaTestGenerate === 'function') TW.mediaTestGenerate();
        return false;
      },
      openmanager: function () {
        try {
          var mw = window;
          for (var mi = 0; mi < 4; mi++) {
            if (mw.__twUniPhoneExt && typeof mw.__twUniPhoneExt.openManager === 'function') {
              mw.__twUniPhoneExt.openManager();
              break;
            }
            if (mw.parent === mw) break;
            mw = mw.parent;
          }
        } catch (e) {}
        return false;
      },
      openagent: function () {
        var ext = hostUniPhoneExt();
        if (ext && typeof ext.openManager === 'function') ext.openManager({ tab: 'agent' });
        return false;
      },
      openbubblemgr: function () {
        var ext = hostUniPhoneExt();
        if (ext && typeof ext.openBubbleManager === 'function') {
          Promise.resolve(ext.openBubbleManager()).catch(function (err) {
            st.bubbleTip = (err && err.message) || String(err);
            st.bubbleBad = true;
            render(true);
          });
        }
        return false;
      },
      bubbletoggle: function () {
        var ext = hostUniPhoneExt();
        if (!ext || typeof ext.setCardAvatarBubbleEnabled !== 'function' || st.bubbleBusy) return false;
        var cur = ext.getCardAvatarBubbleStatus ? ext.getCardAvatarBubbleStatus() : { enabled: true };
        var nextOn = !cur.enabled;
        st.bubbleBusy = true;
        st.bubbleTip = nextOn ? '正在开启头像气泡并恢复正则与世界书…' : '正在关闭头像气泡并停用正则与世界书…';
        st.bubbleBad = false;
        render(true);
        Promise.resolve(ext.setCardAvatarBubbleEnabled(nextOn, { cleanFloors: false })).then(function (res) {
          st.bubbleBusy = false;
          st.bubbleBad = false;
          st.bubbleTip = nextOn
            ? ('已开启头像气泡（恢复正则 ' + res.toggledRegexCount + ' 项 · 世界书 ' + res.toggledBookCount + ' 项）')
            : ('已关闭头像气泡（停用正则 ' + res.toggledRegexCount + ' 项 · 世界书 ' + res.toggledBookCount + ' 项）');
          render(true);
        }, function (err) {
          st.bubbleBusy = false;
          st.bubbleBad = true;
          st.bubbleTip = (err && err.message) || String(err);
          render(true);
        });
        return false;
      },
      bubbledisableclean: function () {
        var ext = hostUniPhoneExt();
        if (!ext || typeof ext.setCardAvatarBubbleEnabled !== 'function' || st.bubbleBusy) return false;
        st.bubbleBusy = true;
        st.bubbleTip = '正在关闭头像气泡并解包清理当前聊天楼层…';
        st.bubbleBad = false;
        render(true);
        Promise.resolve(ext.setCardAvatarBubbleEnabled(false, { cleanFloors: true })).then(function (res) {
          var fc = (res && res.floorCleanResult) || { cleanedFloors: 0, cleanedBlocks: 0 };
          st.bubbleBusy = false;
          st.bubbleBad = false;
          st.bubbleTip = fc.cleanedFloors > 0
            ? ('已关闭头像气泡，并清理 ' + fc.cleanedFloors + ' 个楼层（解包 ' + fc.cleanedBlocks + ' 处对白）')
            : '已关闭头像气泡（当前聊天楼层无残留气泡标签）';
          render(true);
        }, function (err) {
          st.bubbleBusy = false;
          st.bubbleBad = true;
          st.bubbleTip = (err && err.message) || String(err);
          render(true);
        });
        return false;
      },
      bubbleclean: function () {
        var ext = hostUniPhoneExt();
        if (!ext || typeof ext.cleanChatBubbleMarkup !== 'function' || st.bubbleBusy) return false;
        st.bubbleBusy = true;
        st.bubbleTip = '正在扫描并解包清理当前聊天楼层气泡标签…';
        st.bubbleBad = false;
        render(true);
        Promise.resolve(ext.cleanChatBubbleMarkup()).then(function (fc) {
          st.bubbleBusy = false;
          st.bubbleBad = false;
          st.bubbleTip = fc && fc.cleanedFloors > 0
            ? ('已将 ' + fc.cleanedFloors + ' 个楼层的气泡标签无损还原为正常对白（共 ' + fc.cleanedBlocks + ' 处）')
            : '当前聊天楼层无残留对话气泡格式标签';
          render(true);
        }, function (err) {
          st.bubbleBusy = false;
          st.bubbleBad = true;
          st.bubbleTip = (err && err.message) || String(err);
          render(true);
        });
        return false;
      },
    },
    mounted: function (ctx, el) {
      var qInp = el.querySelector('[data-tw-f="st-app-q"]');
      if (qInp) {
        if (st.qTyping && document.activeElement !== qInp) { try { qInp.focus({ preventScroll: true }); qInp.setSelectionRange(st.qTyping.a, st.qTyping.b); } catch (e) {} }
        var qNote = function () { st.appQuery = qInp.value; st.qTyping = { a: qInp.selectionStart, b: qInp.selectionEnd }; render(true); };
        qInp.addEventListener('input', function (e) { if (!e.isComposing) qNote(); });
        qInp.addEventListener('compositionend', qNote);
        qInp.addEventListener('focus', function () { st.qTyping = { a: qInp.selectionStart, b: qInp.selectionEnd }; });
        qInp.addEventListener('blur', function () { st.qTyping = null; });
      }
    },
    leave: function () {
      st.appQuery = ''; st.qTyping = null; st.previewRules = false; st.varTip = ''; st.bubbleTip = ''; st.bubbleBad = false;
    },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
