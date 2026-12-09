/* UniPhone Runtime App Module: diy (DIY 工坊) · v1.2.2 · hash=9a43e2267c78 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("diy", { id: "diy", name: "DIY 工坊", version: "1.2.2", hash: "9a43e2267c78", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/diy.js ---- */
/* DIY 应用与原有内容拓展工坊（契约 APP · 第 28 APP）
 * 对齐金河县九号随身机（v3.4.json）双引擎（极速积木 DSL + 安全隔离 HTML5 沙盒），并拓展至原有原生 APP 内容拓展。
 * 全页零原生弹窗（alert/confirm/prompt），所有确认/权限/编辑均走 TW.ui.sheet。 */
(function () {
  var st = {
    tab: 'apps',         // apps | create | mods | io
    runId: '',           // 当前正在运行的微应用 id（非空即进入微应用运行态）
    runTab: '',          // DSL 微应用当前选中的内部 tab
    modFilter: 'all',    // all | music_pack | paint_pack | fm_pack | dn_pack | story_actions | worldbook_pack
    createEngine: 'dsl', // dsl | sandbox
    idea: '',
    blueprint: '',
    fixNote: '',
    busy: '',            // '' | 'blueprint' | 'build' | 'fix' | 'mod_ai' | 'dsl_ai'
    tip: '',
    bad: false,
    sbError: '',
    sheet: null,         // null | { kind: 'perms'|'edit'|'newmod'|'export'|'import'|'del'|'confirm', ... }
    confirmResolve: null,
    dslDrafts: {},       // 积木输入框临时值（避免重绘丢输入）
    ioText: '',
    ioPreview: null,
    modForm: null,       // 新建原生拓展包表单状态
  };

  function diy() { return TW && TW.diy; }
  function tip(msg, bad) { st.tip = msg || ''; st.bad = !!bad; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function escHtml(s) { return esc(s == null ? '' : String(s)); }
  function redraw() { TW.redraw('diy'); }

  function guardAgent(title, reason, estCalls, fn) {
    var g = TW && TW.agentGuard;
    if (!g || typeof g.confirm !== 'function') { fn(); return; }
    g.confirm({ title: title, reason: reason, estCalls: estCalls }).then(function (ok) {
      if (!ok) { tip('已取消该次类 Agent 调用'); redraw(); return; }
      fn();
    });
  }

  /* ---- 挂接高危操作宿主二次确认 ---- */
  function openHostConfirm(info) {
    return new Promise(function (resolve) {
      if (st.confirmResolve) {
        try { st.confirmResolve(false); } catch (e) {}
      }
      st.confirmResolve = resolve;
      st.sheet = {
        kind: 'confirm',
        title: info.title || '高危操作确认',
        detail: info.detail || '',
        risk: info.risk || 'high',
        appName: info.appName || '',
      };
      redraw();
    });
  }

  function resolveHostConfirm(yes) {
    var fn = st.confirmResolve;
    st.confirmResolve = null;
    if (st.sheet && st.sheet.kind === 'confirm') st.sheet = null;
    if (typeof fn === 'function') {
      try { fn(!!yes); } catch (e) {}
    }
    redraw();
  }

  /* ---- 辅助：新建原生拓展包默认表单 ---- */
  function makeModForm(kind) {
    kind = (diy() && diy().MOD_KINDS[kind]) ? kind : 'music_pack';
    return {
      kind: kind,
      name: '',
      desc: '',
      aiIdea: '',
      // 简单结构化行（单条快捷填写，保存时转对应 payload）
      f1: '', f2: '', f3: '', f4: '',
    };
  }

  function buildPayloadFromModForm(f) {
    var k = f.kind;
    if (k === 'music_pack') {
      return { tracks: [{ title: f.f1 || '自建扩展曲目', artist: f.f2 || 'DIY', url: f.f3 || 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA' }] };
    }
    if (k === 'paint_pack') {
      return {
        styles: f.f1 ? [{ name: f.f1, prefix: f.f2 || 'masterpiece, best quality', suffix: '', negative: f.f3 || 'lowres', desc: f.desc || '' }] : [],
        scenes: f.f4 ? [{ name: (f.f1 || '自定义') + '场景', prompt: f.f4, desc: f.desc || '' }] : [],
        chars: [],
      };
    }
    if (k === 'fm_pack') {
      return { platforms: [{ name: f.f1 || '自建频道', kind: 'general', desc: f.f2 || '自定义讨论板块' }] };
    }
    if (k === 'dn_pack') {
      return { flavors: [{ label: f.f1 || '自建风味', brief: f.f2 || '匿名地下讨论风格与常见线报主题' }] };
    }
    if (k === 'story_actions') {
      return { actions: [{ label: f.f1 || '快捷动作', text: f.f2 || '我环顾四周，准备采取下一步行动。', mode: 'replace' }] };
    }
    return {
      entries: [{
        category: f.f3 || 'rule',
        name: f.f1 || '自定义世界书条目',
        keys: String(f.f2 || '').split(/[,，\s]+/).filter(Boolean),
        constant: false,
        content: f.f4 || '自定义补充设定内容。',
      }],
    };
  }

  function modCountText(m) {
    var p = m.payload || {};
    if (m.kind === 'music_pack') return arr(p.tracks).length + ' 首音轨';
    if (m.kind === 'paint_pack') return arr(p.styles).length + ' 画风 · ' + arr(p.scenes).length + ' 场景 · ' + arr(p.chars).length + ' 角色';
    if (m.kind === 'fm_pack') return arr(p.platforms).length + ' 个频道';
    if (m.kind === 'dn_pack') return arr(p.flavors).length + ' 套风味';
    if (m.kind === 'story_actions') return arr(p.actions).length + ' 个快捷按钮';
    return arr(p.entries).length + ' 条世界书';
  }

  /* ---- 视图 1：我的应用 ---- */
  function viewApps(ctx) {
    var D = diy();
    var apps = D.listApps(false);
    var h = '';
    if (apps.length) {
      h += '<div class="diy-sec-hd"><b>我的微应用（' + apps.length + '）</b><button type="button" class="diy-link" data-ph-act="' + ctx.act('tab', 'create') + '">+ 创作新应用</button></div>';
      h += '<div class="diy-grid">';
      apps.forEach(function (a) {
        var isSb = a.engine === 'sandbox';
        h += '<article class="diy-card">';
        h += '<div class="diy-card-top">';
        h += '<span class="diy-ic" style="--diy-c:' + escHtml(a.color) + '"><i class="ti ti-' + escHtml(a.icon) + '"></i></span>';
        h += '<div class="diy-meta"><b>' + escHtml(a.name) + '</b><small>' + escHtml(a.desc) + '</small></div>';
        h += '</div>';
        h += '<div class="diy-tags">';
        h += '<span class="diy-pill ' + (isSb ? 'is-sb' : 'is-dsl') + '">' + (isSb ? 'HTML5 沙盒' : '极速积木 DSL') + '</span>';
        h += '<span class="diy-pill">v' + (a.version || 1) + '</span>';
        if (a.pinned) h += '<span class="diy-pill is-pin">已固定主屏</span>';
        h += '</div>';
        h += '<div class="diy-acts">';
        h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('run', a.id) + '">打开</button>';
        h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('pin', a.id) + '">' + (a.pinned ? '取消固定' : '固定主屏') + '</button>';
        h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('openperms', a.id) + '">权限</button>';
        h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('pubcloud', 'app', a.id) + '">发布云端</button>';
        h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('exportapp', a.id) + '">导出</button>';
        h += '<button type="button" class="diy-btn is-danger" data-ph-act="' + ctx.act('askdel', 'app', a.id) + '">删</button>';
        h += '</div></article>';
      });
      h += '</div>';
    } else {
      h += '<div class="diy-empty-hero"><b>还没有自制微应用</b><p>可以用下方免 API 模板一键体验积木/沙盒双引擎，或切到「创作工坊」用一句话让 AI 现造。</p></div>';
    }

    h += '<div class="diy-sec-hd"><b>精选模板 · 免 API 一键安装试用</b></div>';
    h += '<div class="diy-tpl-list">';
    D.APP_TEMPLATES.forEach(function (tpl) {
      var isSb = tpl.engine === 'sandbox';
      h += '<article class="diy-tpl">';
      h += '<span class="diy-ic sm" style="--diy-c:' + escHtml(tpl.color) + '"><i class="ti ti-' + escHtml(tpl.icon) + '"></i></span>';
      h += '<div class="diy-tpl-mid"><div class="diy-tpl-hd"><b>' + escHtml(tpl.name) + '</b><span class="diy-pill ' + (isSb ? 'is-sb' : 'is-dsl') + '">' + (isSb ? 'HTML 沙盒' : '积木 DSL') + '</span></div><small>' + escHtml(tpl.desc) + '</small></div>';
      h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('installtpl', tpl.tplId) + '">安装试用</button>';
      h += '</article>';
    });
    h += '</div>';
    return h;
  }

  /* ---- 视图 2：创作工坊（AI 一句话造 App + 离线手动新建） ---- */
  function viewCreate(ctx) {
    var isSb = st.createEngine === 'sandbox';
    var h = '<div class="diy-create">';
    h += '<div class="diy-seg">';
    h += '<button type="button" aria-pressed="' + (!isSb) + '" data-ph-act="' + ctx.act('engine', 'dsl') + '">极速积木（DSL · 零风险）</button>';
    h += '<button type="button" aria-pressed="' + isSb + '" data-ph-act="' + ctx.act('engine', 'sandbox') + '">自由沙盒（HTML5 隔离）</button>';
    h += '</div>';
    h += '<p class="diy-hint">' + (isSb
      ? '自由沙盒：零同源 iframe + 严格 CSP（禁外链/逃逸）+ window.UniApp 权限桥，适合小游戏、仪表盘、自定义动画工具。'
      : '极速积木：原生皮肤渲染 14 种通用积木（记事/待办/流水/抽签/进度/倒计时/角色联动/剧情草稿/钱包结算），秒开零风险。') + '</p>';

    h += '<label class="diy-lbl">1. 写一句话想法</label>';
    h += '<textarea class="diy-ta" rows="3" data-diy-field="idea" placeholder="例如：做一个好感与约会倒计时手账，带每日抽签灵感和一键填入输入框草稿…">' + escHtml(st.idea) + '</textarea>';
    h += '<div class="diy-chips">';
    [
      '做一个角色好感追踪与每日约会备忘手账',
      '做一个带抽签转盘和行动草稿的灵感工具',
      '做一个物资收支记账本与目标进度追踪器',
      '做一个带 D20 检定动画的沉浸骰盘小游戏',
    ].forEach(function (q, i) {
      h += '<button type="button" class="diy-chip" data-ph-act="' + ctx.act('pickidea', i) + '">' + escHtml(q.slice(0, 14)) + '…</button>';
    });
    h += '</div>';

    h += '<div class="diy-row-acts">';
    h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('genbp') + '"' + (st.busy ? ' disabled' : '') + '>' + (st.busy === 'blueprint' ? '规划中…' : '① 先出蓝图') + '</button>';
    h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('genapp') + '"' + (st.busy ? ' disabled' : '') + '>' + (st.busy === 'build' ? '生成中…' : '② 一键 AI 生成 App') + '</button>';
    h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('manualnew') + '"' + (st.busy ? ' disabled' : '') + '>离线手动新建</button>';
    h += '</div>';

    h += '<label class="diy-lbl">2. 设计蓝图（可由 AI 生成，也可直接手改再点生成）</label>';
    h += '<textarea class="diy-ta" rows="5" data-diy-field="blueprint" placeholder="点「先出蓝图」自动拆解页面、交互与最小权限；留空也可直接一键生成…">' + escHtml(st.blueprint) + '</textarea>';
    h += '</div>';
    return h;
  }

  /* ---- 视图 3：原生内容拓展（Modder） ---- */
  function viewMods(ctx) {
    var D = diy();
    var all = D.listMods(false);
    var shown = st.modFilter === 'all' ? all : all.filter(function (m) { return m.kind === st.modFilter; });
    var h = '';

    h += '<div class="diy-mod-bar">';
    h += '<div class="diy-chips">';
    [['all', '全部']].concat(Object.keys(D.MOD_KINDS).map(function (k) { return [k, D.MOD_KINDS[k].label]; })).forEach(function (pair) {
      h += '<button type="button" class="diy-chip" aria-pressed="' + (st.modFilter === pair[0]) + '" data-ph-act="' + ctx.act('modfilter', pair[0]) + '">' + escHtml(pair[1]) + '</button>';
    });
    h += '</div>';
    h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('opennewmod') + '">+ 新建拓展包</button>';
    h += '</div>';

    if (shown.length) {
      h += '<div class="diy-mod-list">';
      shown.forEach(function (m) {
        var km = D.MOD_KINDS[m.kind] || { label: m.kind };
        h += '<article class="diy-mod-card' + (m.enabled ? ' is-on' : '') + '">';
        h += '<div class="diy-mod-top">';
        h += '<div class="diy-mod-info"><div class="diy-tpl-hd"><b>' + escHtml(m.name) + '</b><span class="diy-pill">' + escHtml(km.label) + '</span><span class="diy-pill">v' + (m.version || 1) + '</span></div>';
        h += '<small>' + escHtml(m.desc || km.desc) + ' · ' + escHtml(modCountText(m)) + '</small></div>';
        h += '<button type="button" class="diy-sw" role="switch" aria-checked="' + (!!m.enabled) + '" data-ph-act="' + ctx.act('togglemod', m.id) + '">' + (m.enabled ? '已启用' : '已停用') + '</button>';
        h += '</div>';
        h += '<div class="diy-acts">';
        if (km.app && km.app !== 'story' && km.app !== 'wb') {
          h += '<button type="button" class="diy-btn" data-ph-act="app:' + escHtml(km.app) + '">前往 ' + escHtml((A(km.app) || {}).n || km.app) + ' 查看</button>';
        }
        h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('pubcloud', 'mod', m.id) + '">发布云端</button>';
        h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('exportmod', m.id) + '">导出</button>';
        h += '<button type="button" class="diy-btn is-danger" data-ph-act="' + ctx.act('askdel', 'mod', m.id) + '">卸载</button>';
        h += '</div></article>';
      });
      h += '</div>';
    } else {
      h += '<div class="diy-empty-hero"><b>当前分类暂无已装拓展包</b><p>拓展包采用非破坏性挂载：随时开关立即生效，停用或卸载绝不污染原卡与原 APP 数据。</p></div>';
    }

    h += '<div class="diy-sec-hd"><b>一键示范拓展包（覆盖 5 类原生能力）</b></div>';
    h += '<div class="diy-tpl-list">';
    D.MOD_TEMPLATES.forEach(function (tpl) {
      var km = D.MOD_KINDS[tpl.kind] || { label: tpl.kind };
      var installed = all.some(function (m) { return m.id === tpl.tplId; });
      h += '<article class="diy-tpl">';
      h += '<div class="diy-tpl-mid"><div class="diy-tpl-hd"><b>' + escHtml(tpl.name) + '</b><span class="diy-pill">' + escHtml(km.label) + '</span></div><small>' + escHtml(tpl.desc) + '</small></div>';
      h += '<button type="button" class="diy-btn ' + (installed ? '' : 'diy-pri') + '" data-ph-act="' + ctx.act('installmodtpl', tpl.tplId) + '">' + (installed ? '已挂载' : '一键挂载') + '</button>';
      h += '</article>';
    });
    h += '</div>';
    return h;
  }

  /* ---- 视图 4：离线备份与导入（.unidiy.json） ---- */
  function viewIo(ctx) {
    var D = diy();
    var apps = D.listApps(true), mods = D.listMods(true);
    var h = '<div class="diy-io">';
    h += '<div class="diy-card">';
    h += '<b>导出本地 .unidiy.json 离线包</b>';
    h += '<p class="diy-hint">当前共 ' + apps.length + ' 个自制微应用、' + mods.length + ' 个原生内容拓展包。导出时自动剥离任何 API Key / Token 与超限内嵌大图。</p>';
    h += '<div class="diy-row-acts">';
    h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('exportall') + '">打包导出全部 (.unidiy.json)</button>';
    h += '</div></div>';

    h += '<div class="diy-card">';
    h += '<b>导入 .unidiy.json 离线包</b>';
    h += '<p class="diy-hint">导入的应用默认强制降回最小权限，高危权限需你手动逐项确认开启。</p>';
    h += '<div class="diy-row-acts"><label class="diy-btn diy-file-btn">选择 .json 文件<input type="file" accept=".json,application/json" data-diy-file hidden></label></div>';
    h += '<textarea class="diy-ta" rows="6" data-diy-field="ioText" placeholder="或直接把 .unidiy.json 内容粘贴到这里…">' + escHtml(st.ioText) + '</textarea>';
    h += '<div class="diy-row-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('parseimport') + '">审查并解析</button></div>';
    h += '</div></div>';
    return h;
  }

  /* ---- 微应用运行器：DSL 积木渲染（14 种积木） ---- */
  function renderDslBlock(ctx, app, b, data) {
    var D = diy();
    var val = data[b.id];
    var h = '<section class="diy-blk" data-diy-blk="' + escHtml(b.id) + '">';
    h += '<div class="diy-blk-hd"><b>' + escHtml(b.title) + '</b><span class="diy-blk-type">' + escHtml((D.BLOCK_TYPES[b.type] || {}).label || b.type) + '</span></div>';

    if (b.type === 'note') {
      var curTxt = st.dslDrafts['note:' + b.id] !== undefined ? st.dslDrafts['note:' + b.id] : (typeof val === 'string' ? val : '');
      h += '<textarea class="diy-ta" rows="3" data-diy-dsl="note:' + escHtml(b.id) + '" placeholder="' + escHtml(b.hint || '记点什么…') + '">' + escHtml(curTxt) + '</textarea>';
      h += '<div class="diy-blk-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dslsave', b.id) + '">保存记事</button></div>';
    } else if (b.type === 'checklist') {
      var items = Array.isArray(val) ? val : arr(b.items);
      h += '<ul class="diy-chk-list">';
      items.forEach(function (it, idx) {
        h += '<li><button type="button" class="diy-chk-btn" aria-pressed="' + (!!it.done) + '" data-ph-act="' + ctx.act('dslchk', b.id, idx) + '"><i>' + (it.done ? '✓' : '') + '</i><span>' + escHtml(it.text) + '</span></button>';
        h += '<button type="button" class="diy-x" aria-label="删除" data-ph-act="' + ctx.act('dslchkdel', b.id, idx) + '">×</button></li>';
      });
      h += '</ul>';
      var addVal = st.dslDrafts['chk:' + b.id] || '';
      h += '<div class="diy-inline"><input class="diy-in" data-diy-dsl="chk:' + escHtml(b.id) + '" value="' + escHtml(addVal) + '" placeholder="新增待办事项…">';
      h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('dslchkadd', b.id) + '">添加</button></div>';
    } else if (b.type === 'counter') {
      var cVal = typeof val === 'number' ? val : (b.initial || 0);
      h += '<div class="diy-counter"><strong>' + escHtml(String(cVal)) + (b.unit ? '<small> ' + escHtml(b.unit) + '</small>' : '') + '</strong>';
      h += '<div class="diy-blk-acts"><button type="button" class="diy-btn" data-ph-act="' + ctx.act('dslcnt', b.id, -Math.abs(b.step || 1)) + '">-' + (b.step || 1) + '</button>';
      h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dslcnt', b.id, Math.abs(b.step || 1)) + '">+' + (b.step || 1) + '</button>';
      h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('dslcntreset', b.id) + '">重置</button></div></div>';
    } else if (b.type === 'ledger') {
      var rows = arr(val);
      var sum = rows.reduce(function (acc, r) { return acc + (Number(r.amt) || 0); }, 0);
      h += '<div class="diy-ledger-sum">累计结余：<b>' + escHtml(b.currency || '¥') + ' ' + sum.toFixed(2).replace(/\.00$/, '') + '</b>（共 ' + rows.length + ' 笔）</div>';
      h += '<div class="diy-inline"><input class="diy-in" data-diy-dsl="led_lbl:' + escHtml(b.id) + '" value="' + escHtml(st.dslDrafts['led_lbl:' + b.id] || '') + '" placeholder="项目名">';
      h += '<input class="diy-in sm" type="number" data-diy-dsl="led_amt:' + escHtml(b.id) + '" value="' + escHtml(st.dslDrafts['led_amt:' + b.id] || '') + '" placeholder="+/-金额">';
      h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dslledadd', b.id) + '">记一笔</button></div>';
      if (rows.length) {
        h += '<ul class="diy-led-list">' + rows.slice(0, 8).map(function (r, idx) {
          return '<li><span>' + escHtml(r.label) + '</span><b class="' + (r.amt >= 0 ? 'pos' : 'neg') + '">' + (r.amt >= 0 ? '+' : '') + r.amt + '</b><button type="button" class="diy-x" data-ph-act="' + ctx.act('dslleddel', b.id, idx) + '">×</button></li>';
        }).join('') + '</ul>';
      }
    } else if (b.type === 'card') {
      h += '<dl class="diy-kv">';
      arr(b.rows).forEach(function (r) {
        h += '<div><dt>' + escHtml(r.k) + '</dt><dd>' + escHtml(D.interpolateTemplate(r.v, ctx.S)) + '</dd></div>';
      });
      h += '</dl>';
    } else if (b.type === 'roll') {
      var rState = obj(val);
      h += '<div class="diy-roll-res">' + escHtml(rState.last || '点击下方抽签') + '</div>';
      h += '<div class="diy-blk-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dslroll', b.id) + '">🎲 抽一签（' + arr(b.options).length + ' 项）</button></div>';
      if (arr(rState.hist).length) {
        h += '<div class="diy-hint">最近：' + escHtml(rState.hist.slice(0, 5).join(' · ')) + '</div>';
      }
    } else if (b.type === 'progress') {
      var pVal = typeof val === 'number' ? val : (b.initial || 0);
      var pct = Math.max(0, Math.min(100, Math.round((pVal / Math.max(1, b.max || 100)) * 100)));
      h += '<div class="diy-prog-hd"><span>' + pVal + ' / ' + (b.max || 100) + ' ' + escHtml(b.unit || '') + '</span><b>' + pct + '%</b></div>';
      h += '<div class="diy-prog-bar"><i style="width:' + pct + '%"></i></div>';
      h += '<div class="diy-blk-acts"><button type="button" class="diy-btn" data-ph-act="' + ctx.act('dslprog', b.id, -Math.abs(b.step || 10)) + '">-' + (b.step || 10) + '</button>';
      h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dslprog', b.id, Math.abs(b.step || 10)) + '">+' + (b.step || 10) + '</button></div>';
    } else if (b.type === 'countdown') {
      var dVal = typeof val === 'number' ? val : (b.initial || 0);
      h += '<div class="diy-counter"><span>距「' + escHtml(b.target || '目标日') + '」还剩</span><strong>' + dVal + '<small> ' + escHtml(b.unit || '天') + '</small></strong>';
      h += '<div class="diy-blk-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dslcd', b.id, -1) + '">-1</button>';
      h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('dslcd', b.id, 1) + '">+1</button></div></div>';
    } else if (b.type === 'world') {
      var snap = D.worldSnapshot(ctx.S);
      h += '<dl class="diy-kv">';
      h += '<div><dt>时间</dt><dd>' + escHtml(snap.time) + '</dd></div>';
      h += '<div><dt>地点</dt><dd>' + escHtml(snap.location) + '</dd></div>';
      h += '<div><dt>天气</dt><dd>' + escHtml(snap.weather) + '</dd></div>';
      h += '<div><dt>角色/资金</dt><dd>' + snap.characterCount + ' 人 · ' + snap.money + '</dd></div>';
      h += '</dl>';
    } else if (b.type === 'character') {
      var snapC = D.worldSnapshot(ctx.S);
      var pickName = (typeof val === 'string' && val) ? val : (b.roleName || (snapC.characters[0] ? snapC.characters[0].name : ''));
      var role = snapC.characters.filter(function (c) { return c.name === pickName; })[0] || snapC.characters[0] || null;
      if (!role) {
        h += '<p class="diy-hint">当前角色卡未读取到角色档案变量。</p>';
      } else {
        var avSrc = typeof TW.roleMediaSrc === 'function' ? TW.roleMediaSrc(role.name, 'avatar') : '';
        h += '<div class="diy-role-row">';
        h += avSrc ? '<img class="diy-av" src="' + escHtml(avSrc) + '" alt="">' : '<span class="diy-av ph">' + escHtml(role.name.slice(0, 1)) + '</span>';
        h += '<div class="diy-meta"><b>' + escHtml(role.name) + '</b><small>' + escHtml([role.role, role.mood, role.outfit ? ('穿着：' + role.outfit.slice(0, 36)) : ''].filter(Boolean).join(' · ') || '已读取角色档案') + '</small></div></div>';
        if (snapC.characters.length > 1) {
          h += '<div class="diy-chips">' + snapC.characters.slice(0, 6).map(function (c) {
            return '<button type="button" class="diy-chip" aria-pressed="' + (c.name === role.name) + '" data-ph-act="' + ctx.act('dslrole', b.id, c.name) + '">' + escHtml(c.name) + '</button>';
          }).join('') + '</div>';
        }
        h += '<div class="diy-blk-acts">';
        h += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('gorolewardrobe', role.name) + '">衣柜换装</button>';
        h += '<button type="button" class="diy-btn" data-ph-act="app:paint">去 AI 绘坊</button></div>';
      }
    } else if (b.type === 'aifeed') {
      var feed = arr(val);
      h += '<div class="diy-blk-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dslaifeed', b.id) + '"' + (st.busy ? ' disabled' : '') + '>' + (st.busy === 'dsl_ai' ? '生成中…' : escHtml(b.btnLabel || '刷新 AI 动态')) + '</button></div>';
      if (feed.length) {
        h += '<div class="diy-feed">' + feed.slice(0, 6).map(function (it) {
          return '<div class="diy-feed-it">' + escHtml(it) + '</div>';
        }).join('') + '</div>';
      } else {
        h += '<p class="diy-hint">点击按钮调用当前模型生成 3 条专属动态卡片。</p>';
      }
    } else if (b.type === 'aichat') {
      var msgs = arr(val);
      if (msgs.length) {
        h += '<div class="diy-chat-log">' + msgs.slice(-6).map(function (m) {
          return '<div class="diy-msg ' + (m.me ? 'me' : 'ai') + '">' + escHtml(m.text) + '</div>';
        }).join('') + '</div>';
      }
      var chatIn = st.dslDrafts['chat:' + b.id] || '';
      h += '<div class="diy-inline"><input class="diy-in" data-diy-dsl="chat:' + escHtml(b.id) + '" value="' + escHtml(chatIn) + '" placeholder="向应用内助手提问…">';
      h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dslaichat', b.id) + '"' + (st.busy ? ' disabled' : '') + '>发送</button></div>';
    } else if (b.type === 'draft') {
      var dTxt = st.dslDrafts['draft:' + b.id] !== undefined ? st.dslDrafts['draft:' + b.id] : D.interpolateTemplate(b.template || '', ctx.S);
      h += '<textarea class="diy-ta" rows="2" data-diy-dsl="draft:' + escHtml(b.id) + '">' + escHtml(dTxt) + '</textarea>';
      h += '<div class="diy-blk-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dsldraft', b.id) + '">' + escHtml(b.btnLabel || '填入酒馆输入框') + '</button></div>';
    } else if (b.type === 'wallet') {
      var wAmt = st.dslDrafts['wal_amt:' + b.id] !== undefined ? st.dslDrafts['wal_amt:' + b.id] : String(b.defaultAmount || -20);
      var wLbl = st.dslDrafts['wal_lbl:' + b.id] !== undefined ? st.dslDrafts['wal_lbl:' + b.id] : '应用快捷结算';
      h += '<p class="diy-hint">高危能力：每次发起结算都会弹出宿主二次确认窗，经你确认才会写入变量。</p>';
      h += '<div class="diy-inline"><input class="diy-in" data-diy-dsl="wal_lbl:' + escHtml(b.id) + '" value="' + escHtml(wLbl) + '" placeholder="用途说明">';
      h += '<input class="diy-in sm" type="number" data-diy-dsl="wal_amt:' + escHtml(b.id) + '" value="' + escHtml(wAmt) + '" placeholder="金额">';
      h += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dslwallet', b.id) + '">发起结算</button></div>';
    }
    h += '</section>';
    return h;
  }

  /* ---- 微应用运行器主视图 ---- */
  function viewRunner(ctx, app) {
    var D = diy();
    var isSb = app.engine === 'sandbox';
    var h = '';
    h += '<header class="diy-run-hd">';
    h += '<button type="button" class="diy-icon-btn" aria-label="返回工坊" data-ph-act="' + ctx.act('closerun') + '">' + TW.ui.glyph('left') + '</button>';
    h += '<div class="diy-run-title"><b>' + escHtml(app.name) + '</b><small>' + (isSb ? 'HTML5 隔离沙盒' : '极速积木 DSL') + '</small></div>';
    h += '<div class="diy-run-tools">';
    h += '<button type="button" class="diy-btn sm" data-ph-act="' + ctx.act('pin', app.id) + '">' + (app.pinned ? '已固定' : '固定主屏') + '</button>';
    h += '<button type="button" class="diy-btn sm" data-ph-act="' + ctx.act('openperms', app.id) + '">权限</button>';
    h += '<button type="button" class="diy-btn sm" data-ph-act="' + ctx.act('openedit', app.id) + '">改版</button>';
    h += '</div></header>';

    if (st.tip) h += TW.ui.status(st.tip, st.bad);

    if (isSb) {
      var missing = D.PERM_KEYS.filter(function (k) { return app.requestedPermissions[k] && !app.permissions[k]; });
      if (missing.length) {
        h += '<div class="diy-perm-bar"><span>此应用申请了未授权能力：<b>' + escHtml(missing.map(function (k) { return D.PERMS[k].label; }).join('、')) + '</b></span>';
        h += '<button type="button" class="diy-btn sm" data-ph-act="' + ctx.act('openperms', app.id) + '">去授权</button></div>';
      }
      if (st.sbError) {
        h += '<div class="diy-err-bar"><span>沙盒报错：' + escHtml(st.sbError) + '</span>';
        h += '<button type="button" class="diy-btn sm diy-pri" data-ph-act="' + ctx.act('aifixerr', app.id) + '"' + (st.busy ? ' disabled' : '') + '>' + (st.busy === 'fix' ? '修复中…' : 'AI 自动修复') + '</button></div>';
      }
      h += '<div class="diy-sb-stage" data-diy-sb-stage="' + escHtml(app.id) + '"></div>';
      return h;
    }

    // DSL 运行视图
    var spec = app.dsl || { tabs: [], blocks: [] };
    var tabs = arr(spec.tabs);
    var curTab = tabs.length ? (tabs.indexOf(st.runTab) >= 0 ? st.runTab : tabs[0]) : '';
    var data = D.readAppData(app.id);

    h += '<div class="diy-dsl-body">';
    if (spec.subtitle) h += '<p class="diy-dsl-sub">' + escHtml(spec.subtitle) + '</p>';
    if (tabs.length) {
      h += '<div class="diy-chips">' + tabs.map(function (t) {
        return '<button type="button" class="diy-chip" aria-pressed="' + (t === curTab) + '" data-ph-act="' + ctx.act('runtab', t) + '">' + escHtml(t) + '</button>';
      }).join('') + '</div>';
    }
    var blocks = arr(spec.blocks).filter(function (b) { return !curTab || !b.tab || b.tab === curTab; });
    blocks.forEach(function (b) { h += renderDslBlock(ctx, app, b, data); });
    h += '</div>';
    return h;
  }

  /* ---- 浮层面板（权限 / 改版 / 新建拓展包 / 导出 / 导入审查 / 删除 / 高危二次确认） ---- */
  function viewOverlay(ctx) {
    var sh = st.sheet;
    if (!sh) return '';
    var D = diy();
    var closeAct = ctx.act('closesheet');

    if (sh.kind === 'confirm') {
      var bodyC = '<div class="diy-confirm-box">' +
        '<span class="diy-pill is-warn">' + (sh.risk === 'high' ? '高风险写入拦截' : '敏感操作确认') + '</span>' +
        '<p class="diy-confirm-txt">' + escHtml(sh.detail) + '</p>' +
        '<div class="diy-row-acts">' +
          '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('confirmno') + '">拒绝</button>' +
          '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('confirmyes') + '">确认执行</button>' +
        '</div></div>';
      return TW.ui.sheet(sh.title || '安全确认', [{ html: bodyC }], ctx.act('confirmno'));
    }

    if (sh.kind === 'perms') {
      var app = D.getApp(sh.id);
      if (!app) return '';
      var pHtml = '<div class="diy-perm-list">';
      D.PERM_KEYS.forEach(function (k) {
        var meta = D.PERMS[k];
        var on = !!app.permissions[k];
        var req = !!app.requestedPermissions[k];
        pHtml += '<div class="diy-perm-row"><div class="diy-perm-info"><b>' + escHtml(meta.label) +
          (req ? ' <em class="diy-req">应用申请</em>' : '') +
          (meta.risk === 'high' ? ' <em class="diy-high">高危</em>' : '') +
          '</b><small>' + escHtml(meta.desc) + '</small></div>' +
          '<button type="button" class="diy-sw" role="switch" aria-checked="' + on + '" data-ph-act="' + ctx.act('toggleperm', app.id, k) + '">' + (on ? '允许' : '拒绝') + '</button></div>';
      });
      pHtml += '</div>';
      return TW.ui.sheet('权限管理 · ' + app.name, [{ html: pHtml }], closeAct);
    }

    if (sh.kind === 'edit') {
      var eApp = D.getApp(sh.id);
      if (!eApp) return '';
      var eHtml = '<div class="diy-edit-form">';
      eHtml += '<label class="diy-lbl">应用名称</label><input class="diy-in" data-tw-f="edit_name" data-diy-edit="name" value="' + escHtml(sh.name != null ? sh.name : eApp.name) + '">';
      eHtml += '<label class="diy-lbl">对话式 AI 增量改版 / 修错</label>';
      eHtml += '<textarea class="diy-ta" rows="2" data-tw-f="edit_fix" data-diy-field="fixNote" placeholder="例如：加一个重置按钮、把标题改紧凑一点、修复刚才的报错…">' + escHtml(st.fixNote) + '</textarea>';
      eHtml += '<div class="diy-row-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('aifix', eApp.id) + '"' + (st.busy ? ' disabled' : '') + '>' + (st.busy === 'fix' ? 'AI 改版中…' : 'AI 增量改版') + '</button></div>';
      eHtml += '<label class="diy-lbl">' + (eApp.engine === 'sandbox' ? 'HTML5 沙盒源码（可手改）' : 'DSL JSON 配置（可手改）') + '</label>';
      var rawSrc = sh.src != null ? sh.src : (eApp.engine === 'sandbox' ? eApp.html : JSON.stringify(eApp.dsl, null, 2));
      eHtml += '<textarea class="diy-ta code" rows="8" data-tw-f="edit_src" data-diy-edit="src">' + escHtml(rawSrc) + '</textarea>';
      eHtml += '<div class="diy-row-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('saveedit', eApp.id) + '">保存改动（升至 v' + ((eApp.version || 1) + 1) + '）</button></div>';
      var hist = D.getHistory ? D.getHistory('app', eApp.id) : [];
      if (hist.length > 1) {
        eHtml += '<label class="diy-lbl">版本历史（共 ' + hist.length + ' 版 · 当前 v' + (eApp.version || 1) + '）</label><ul class="diy-rev-list">';
        hist.slice(0, 6).forEach(function (hv) {
          var isCur = Number(hv.ver) === Number(eApp.version || 1);
          eHtml += '<li><b>v' + hv.ver + ' · ' + escHtml(hv.note || '保存') + '</b>' + (isCur ? '<span>当前</span>' : '<button type="button" class="diy-btn sm" data-ph-act="' + ctx.act('rollbackapp', eApp.id, hv.ver) + '">回退</button>') + '</li>';
        });
        eHtml += '</ul>';
      }
      eHtml += '</div>';
      return TW.ui.sheet('编辑与改版 · ' + eApp.name, [{ html: eHtml }], closeAct);
    }

    if (sh.kind === 'newmod') {
      var f = st.modForm || (st.modForm = makeModForm('music_pack'));
      var fieldsMap = {
        music_pack:     ['曲目标题', '歌手/来源', '音频 URL（https:// 或 data:audio/）', ''],
        paint_pack:     ['画风名称', '正向画风英文词', '负面英文词', '附带场景英文词（可选）'],
        fm_pack:        ['新板块名称', '板块简介与氛围', '', ''],
        dn_pack:        ['暗网风味名称', '风味口吻、受众与话题描述', '', ''],
        story_actions:  ['快捷按钮文字（≤8字）', '点击后填入输入框的正文动作/指令', '', ''],
        worldbook_pack: ['条目名称', '触发关键词（逗号分隔）', '分类（shop_item/recipe/blueprint/skill/world_factor/rule）', '世界书设定正文'],
      };
      var fl = fieldsMap[f.kind] || fieldsMap.worldbook_pack;
      var mHtml = '<div class="diy-edit-form">';
      mHtml += '<label class="diy-lbl">拓展目标类型</label><div class="diy-chips">';
      Object.keys(D.MOD_KINDS).forEach(function (k) {
        mHtml += '<button type="button" class="diy-chip" aria-pressed="' + (f.kind === k) + '" data-ph-act="' + ctx.act('modkind', k) + '">' + escHtml(D.MOD_KINDS[k].label) + '</button>';
      });
      mHtml += '</div>';
      mHtml += '<label class="diy-lbl">拓展包名称</label><input class="diy-in" data-tw-f="mf_name" data-diy-mf="name" value="' + escHtml(f.name) + '" placeholder="如：赛博雨夜画风包">';
      mHtml += '<label class="diy-lbl">简介（可选）</label><input class="diy-in" data-tw-f="mf_desc" data-diy-mf="desc" value="' + escHtml(f.desc) + '" placeholder="一句话说明用途">';
      if (fl[0]) mHtml += '<label class="diy-lbl">' + escHtml(fl[0]) + '</label><input class="diy-in" data-tw-f="mf_f1" data-diy-mf="f1" value="' + escHtml(f.f1) + '">';
      if (fl[1]) mHtml += '<label class="diy-lbl">' + escHtml(fl[1]) + '</label><textarea class="diy-ta" rows="2" data-tw-f="mf_f2" data-diy-mf="f2">' + escHtml(f.f2) + '</textarea>';
      if (fl[2]) mHtml += '<label class="diy-lbl">' + escHtml(fl[2]) + '</label><input class="diy-in" data-tw-f="mf_f3" data-diy-mf="f3" value="' + escHtml(f.f3) + '">';
      if (fl[3]) mHtml += '<label class="diy-lbl">' + escHtml(fl[3]) + '</label><textarea class="diy-ta" rows="3" data-tw-f="mf_f4" data-diy-mf="f4">' + escHtml(f.f4) + '</textarea>';
      mHtml += '<div class="diy-row-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('savemod') + '">保存并立即挂载</button></div>';
      mHtml += '<hr class="diy-hr"><label class="diy-lbl">或一句话让 AI 批量生成拓展包</label>';
      mHtml += '<div class="diy-inline"><input class="diy-in" data-tw-f="mf_ai" data-diy-mf="aiIdea" value="' + escHtml(f.aiIdea) + '" placeholder="例如：生成 3 套古风水墨画风和庭院场景">';
      mHtml += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('aimod') + '"' + (st.busy ? ' disabled' : '') + '>' + (st.busy === 'mod_ai' ? '生成中…' : 'AI 生成') + '</button></div>';
      mHtml += '</div>';
      return TW.ui.sheet('新建原生内容拓展包', [{ html: mHtml }], closeAct);
    }

    if (sh.kind === 'export') {
      var exHtml = '<div class="diy-edit-form">';
      exHtml += '<p class="diy-hint">已执行安全脱敏：剔除疑似密钥 ' + (sh.stats.strippedSecrets || 0) + ' 处、超限内嵌大图 ' + (sh.stats.strippedImages || 0) + ' 张。</p>';
      exHtml += '<textarea class="diy-ta code" rows="9" readonly>' + escHtml(sh.json || '') + '</textarea>';
      exHtml += '<div class="diy-row-acts"><button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('dlbundle') + '">下载 .unidiy.json</button>';
      exHtml += '<button type="button" class="diy-btn" data-ph-act="' + ctx.act('copybundle') + '">复制 JSON</button></div></div>';
      return TW.ui.sheet('离线导出包', [{ html: exHtml }], closeAct);
    }

    if (sh.kind === 'import' && st.ioPreview) {
      var pv = st.ioPreview;
      var imHtml = '<div class="diy-edit-form">';
      imHtml += '<p class="diy-hint">解析结果：' + pv.apps.length + ' 个自制应用、' + pv.mods.length + ' 个原生拓展包（脱敏剔除密钥 ' + pv.stats.strippedSecrets + ' 处、超限大图 ' + pv.stats.strippedImages + ' 张）。所有导入应用的敏感权限均默认关闭。</p>';
      if (pv.apps.length) {
        imHtml += '<ul class="diy-rev-list">' + pv.apps.map(function (a) {
          return '<li><b>' + escHtml(a.name) + '</b><span>' + (a.engine === 'sandbox' ? 'HTML5 沙盒' : '积木 DSL') + '</span></li>';
        }).join('') + '</ul>';
      }
      if (pv.mods.length) {
        imHtml += '<ul class="diy-rev-list">' + pv.mods.map(function (m) {
          return '<li><b>' + escHtml(m.name) + '</b><span>' + escHtml((D.MOD_KINDS[m.kind] || {}).label || m.kind) + '</span></li>';
        }).join('') + '</ul>';
      }
      imHtml += '<div class="diy-row-acts"><button type="button" class="diy-btn" data-ph-act="' + closeAct + '">取消</button>';
      imHtml += '<button type="button" class="diy-btn diy-pri" data-ph-act="' + ctx.act('doimport') + '">确认导入</button></div></div>';
      return TW.ui.sheet('导入前安全审查', [{ html: imHtml }], closeAct);
    }

    if (sh.kind === 'del') {
      var delHtml = '<div class="diy-confirm-box"><p class="diy-confirm-txt">确定卸载「' + escHtml(sh.label) + '」？卸载后不会留下残留数据，原卡与原生 APP 数据不受影响。</p>';
      delHtml += '<div class="diy-row-acts"><button type="button" class="diy-btn" data-ph-act="' + closeAct + '">取消</button>';
      delHtml += '<button type="button" class="diy-btn is-danger" data-ph-act="' + ctx.act('dodel', sh.target, sh.id) + '">确认卸载</button></div></div>';
      return TW.ui.sheet('确认卸载', [{ html: delHtml }], closeAct);
    }
    return '';
  }

  /* ---- 主视图入口 ---- */
  function view(ctx) {
    var D = diy();
    if (!D) return TW.ui.head('DIY 工坊', '', [], ctx.back) + TW.ui.empty('close', 'DIY 核心未加载', '');

    if (D._launchAppId) {
      var launchId = D._launchAppId;
      D._launchAppId = '';
      if (D.getApp(launchId)) { st.runId = launchId; st.sbError = ''; st.sheet = null; }
    }

    if (st.runId) {
      var runApp = D.getApp(st.runId);
      if (runApp) return '<div class="diy-root is-runner">' + viewRunner(ctx, runApp) + '</div>';
      st.runId = '';
    }

    var h = '<div class="diy-root">';
    h += TW.ui.head('DIY 工坊', '自制微应用 · 原生内容拓展', [], ctx.back);
    if (st.tip) h += TW.ui.status(st.tip, st.bad);
    h += '<div class="diy-scroll">';
    if (st.tab === 'apps') h += viewApps(ctx);
    else if (st.tab === 'create') h += viewCreate(ctx);
    else if (st.tab === 'mods') h += viewMods(ctx);
    else h += viewIo(ctx);
    h += '</div>';

    h += '<nav class="diy-nav" aria-label="DIY 工坊导航">';
    [
      ['apps', '应用', 'layout-grid'],
      ['create', '创作', 'sparkles'],
      ['mods', '拓展', 'tools'],
      ['io', '导入导出', 'book'],
    ].forEach(function (it) {
      h += '<button type="button" aria-pressed="' + (st.tab === it[0]) + '" data-ph-act="' + ctx.act('tab', it[0]) + '"><i class="ti ti-' + it[2] + '"></i><span>' + it[1] + '</span></button>';
    });
    h += '</nav></div>';
    return h;
  }

  /* ---- 挂载与输入事件绑定 ---- */
  function mounted(ctx, el, lay) {
    var D = diy();
    if (!D) return;
    D.setConfirmHandler(openHostConfirm);

    // 挂载沙盒 iframe（保活，不重建）
    var stage = el.querySelector('[data-diy-sb-stage]');
    if (stage && st.runId) {
      var app = D.getApp(st.runId);
      if (app && app.engine === 'sandbox') {
        D.mountSandbox(stage, app, {
          onError: function (msg) { st.sbError = msg; redraw(); },
          onToast: function (msg) { tip(msg, false); redraw(); },
        });
      }
    }

    function bindInputs(scope) {
      if (!scope) return;
      scope.querySelectorAll('[data-diy-field]').forEach(function (inp) {
        if (inp.__diyBound) return;
        inp.__diyBound = true;
        inp.addEventListener('input', function () {
          st[inp.getAttribute('data-diy-field')] = inp.value;
        });
      });
      scope.querySelectorAll('[data-diy-dsl]').forEach(function (inp) {
        if (inp.__diyBound) return;
        inp.__diyBound = true;
        inp.addEventListener('input', function () {
          st.dslDrafts[inp.getAttribute('data-diy-dsl')] = inp.value;
        });
      });
      scope.querySelectorAll('[data-diy-edit]').forEach(function (inp) {
        if (inp.__diyBound) return;
        inp.__diyBound = true;
        inp.addEventListener('input', function () {
          if (st.sheet && st.sheet.kind === 'edit') st.sheet[inp.getAttribute('data-diy-edit')] = inp.value;
        });
      });
      scope.querySelectorAll('[data-diy-mf]').forEach(function (inp) {
        if (inp.__diyBound) return;
        inp.__diyBound = true;
        inp.addEventListener('input', function () {
          if (st.modForm) st.modForm[inp.getAttribute('data-diy-mf')] = inp.value;
        });
      });
      scope.querySelectorAll('[data-diy-file]').forEach(function (inp) {
        if (inp.__diyBound) return;
        inp.__diyBound = true;
        inp.addEventListener('change', function () {
          var file = inp.files && inp.files[0];
          if (!file) return;
          var r = new FileReader();
          r.onload = function () {
            st.ioText = String(r.result || '');
            try {
              st.ioPreview = D.inspectImportJson(st.ioText);
              st.sheet = { kind: 'import' };
              tip('');
            } catch (e) {
              tip('解析文件失败：' + (e.message || e), true);
            }
            redraw();
          };
          r.readAsText(file);
        });
      });
    }
    bindInputs(el);
    bindInputs(lay);
  }

  /* ---- 动作表 ---- */
  var QUICK_IDEAS = [
    '做一个角色好感追踪与每日约会备忘手账',
    '做一个带抽签转盘和行动草稿的灵感工具',
    '做一个物资收支记账本与目标进度追踪器',
    '做一个带 D20 检定动画的沉浸骰盘小游戏',
  ];

  var actions = {
    tab: function (ctx, t) { st.tab = t; st.runId = ''; tip(''); },
    engine: function (ctx, eng) { st.createEngine = eng === 'sandbox' ? 'sandbox' : 'dsl'; },
    pickidea: function (ctx, idx) { st.idea = QUICK_IDEAS[+idx] || QUICK_IDEAS[0]; },
    modfilter: function (ctx, f) { st.modFilter = f || 'all'; },
    run: function (ctx, id) { st.runId = id; st.runTab = ''; st.sbError = ''; st.dslDrafts = {}; tip(''); },
    closerun: function () { st.runId = ''; st.sbError = ''; diy().unmountSandbox(); tip(''); },
    runtab: function (ctx, t) { st.runTab = t; },
    closesheet: function () { st.sheet = null; },
    confirmyes: function () { resolveHostConfirm(true); return false; },
    confirmno: function () { resolveHostConfirm(false); return false; },

    pin: function (ctx, id) {
      var a = diy().togglePin(id);
      if (a) tip(a.pinned ? ('已固定「' + a.name + '」到主屏') : ('已从主屏取消固定「' + a.name + '」'));
    },
    openperms: function (ctx, id) { st.sheet = { kind: 'perms', id: id }; },
    toggleperm: function (ctx, id, k) { diy().setAppPerm(id, k, !(diy().getApp(id) || { permissions: {} }).permissions[k]); },
    pubcloud: function (ctx, kind, id) {
      if (typeof TW.openWorkshopPublishDiy === 'function') {
        TW.openWorkshopPublishDiy(kind, id);
      } else {
        tip('创意工坊模块暂未就绪，请先打开「创意工坊」', true);
      }
      return false;
    },
    openedit: function (ctx, id) {
      var a = diy().getApp(id);
      if (!a) return;
      st.fixNote = '';
      st.sheet = { kind: 'edit', id: id, name: a.name, src: a.engine === 'sandbox' ? a.html : JSON.stringify(a.dsl, null, 2) };
    },
    saveedit: function (ctx, id) {
      var D = diy(), a = D.getApp(id);
      if (!a || !st.sheet) return;
      try {
        a.name = String(st.sheet.name || a.name).trim() || a.name;
        if (a.engine === 'sandbox') {
          a.html = String(st.sheet.src || '');
        } else {
          a.dsl = JSON.parse(String(st.sheet.src || '{}'));
        }
        D.upsertApp(a, { note: '手动编辑源码/配置' });
        st.sheet = null;
        st.sbError = '';
        tip('已保存「' + a.name + '」的修改（v' + (D.getApp(id) ? D.getApp(id).version : '') + '）');
      } catch (e) {
        tip('保存失败：' + (e.message || e), true);
      }
    },
    rollbackapp: function (ctx, id, ver) {
      var res = diy().rollbackVersion('app', id, Number(ver));
      if (!res) { tip('未找到对应历史版本', true); return; }
      st.sheet = null; st.sbError = '';
      tip('已回退「' + res.name + '」至 v' + ver + '（新版本号 v' + res.version + '）');
    },

    installtpl: function (ctx, tplId) {
      var D = diy();
      var tpl = D.APP_TEMPLATES.filter(function (x) { return x.tplId === tplId; })[0];
      if (!tpl) return;
      var saved = D.upsertApp(Object.assign({}, tpl, { id: tpl.tplId }));
      st.runId = saved.id;
      st.runTab = '';
      st.sbError = '';
      tip('已安装并打开「' + saved.name + '」');
    },
    manualnew: function () {
      var D = diy();
      var isSb = st.createEngine === 'sandbox';
      var title = st.idea ? st.idea.slice(0, 12) : (isSb ? '自制沙盒工具' : '自制积木应用');
      var created = D.upsertApp(isSb ? {
        name: title,
        desc: st.idea ? st.idea.slice(0, 40) : '空白 HTML5 沙盒微应用',
        icon: 'wand',
        color: '#3e63dd',
        engine: 'sandbox',
        blueprint: st.blueprint,
        requestedPermissions: { world: true, story: true },
        html: '<!DOCTYPE html><html lang="zh-CN"><body><div class="ua-app"><div class="ua-card"><b>' + escHtml(title) + '</b><p id="out" style="color:var(--muted)">点击按钮测试安全沙盒通信</p><button class="ua-btn ua-btn-pri" id="go">测试 Toast 与存档</button></div></div><script>var n=0;UniApp.storage.get("n").then(function(v){n=+v||0;document.getElementById("out").textContent="已点击 "+n+" 次";});document.getElementById("go").onclick=function(){n++;UniApp.storage.set("n",n);document.getElementById("out").textContent="已点击 "+n+" 次";UniApp.ui.toast("第 "+n+" 次点击已保存");};<\/script></body></html>',
      } : {
        name: title,
        desc: st.idea ? st.idea.slice(0, 40) : '空白极速积木微应用',
        icon: 'sparkles',
        color: '#8e4ec6',
        engine: 'dsl',
        blueprint: st.blueprint,
        requestedPermissions: { world: true, story: true },
        dsl: {
          subtitle: '可点击右上角「改版」编辑 JSON 或让 AI 继续扩写',
          tabs: [],
          blocks: [
            { id: 'n1', type: 'note', title: '记事本', hint: '在这里写下你的内容…' },
            { id: 'c1', type: 'checklist', title: '待办清单', items: ['第一项任务'] },
            { id: 'd1', type: 'draft', title: '剧情草稿', template: '在 {地点}（{时间}）——' },
          ],
        },
      });
      st.runId = created.id;
      tip('已新建「' + created.name + '」');
    },
    genbp: function () {
      if (!st.idea.trim()) { tip('请先写一句话想法', true); return; }
      guardAgent('DIY 工坊 · AI 规划蓝图', '分析你的需求并输出应用结构与最小权限蓝图', '1 次额外模型请求', function () {
        st.busy = 'blueprint'; tip('正在规划应用蓝图…'); redraw();
        diy().aiGenerateBlueprint(st.idea.trim(), st.createEngine).then(function (bp) {
          st.blueprint = String(bp || '').trim();
          st.busy = '';
          tip('蓝图已生成，你可以直接修改后点「一键 AI 生成 App」');
          redraw();
        }, function (e) {
          st.busy = '';
          tip('规划失败：' + (e && e.message ? e.message : e), true);
          redraw();
        });
      });
      return false;
    },
    genapp: function () {
      if (!st.idea.trim() && !st.blueprint.trim()) { tip('请先写一句话想法或蓝图', true); return; }
      guardAgent('DIY 工坊 · AI 一键生成微应用', '根据你的想法/蓝图自动编写完整微应用代码或积木配置', '1 次长输出模型请求', function () {
        st.busy = 'build'; tip('正在生成微应用…'); redraw();
        diy().aiBuildApp(st.idea.trim() || st.blueprint.slice(0, 60), st.blueprint.trim(), st.createEngine).then(function (app) {
          var saved = diy().upsertApp(app, { note: 'AI 首次生成' });
          st.busy = '';
          st.runId = saved.id;
          st.sbError = '';
          tip('已生成并打开「' + saved.name + '」');
          redraw();
        }, function (e) {
          st.busy = '';
          tip('生成失败：' + (e && e.message ? e.message : e), true);
          redraw();
        });
      });
      return false;
    },
    aifix: function (ctx, id) {
      var D = diy(), a = D.getApp(id);
      if (!a || !st.fixNote.trim()) { tip('请先填写修改要求', true); return; }
      guardAgent('DIY 工坊 · AI 增量改版', '带入现有微应用源码并按你的要求进行增量修改', '1 次长上下文模型请求', function () {
        st.busy = 'fix'; tip('正在按你的要求增量改版…'); redraw();
        D.aiBuildApp(a.desc, a.blueprint, a.engine, a, st.fixNote.trim()).then(function (next) {
          var saved = D.upsertApp(next, { note: 'AI 改版：' + st.fixNote.trim().slice(0, 24) });
          st.busy = ''; st.sheet = null; st.sbError = ''; st.fixNote = '';
          tip('「' + saved.name + '」改版完成（v' + saved.version + '）');
          redraw();
        }, function (e) {
          st.busy = '';
          tip('改版失败：' + (e && e.message ? e.message : e), true);
          redraw();
        });
      });
      return false;
    },
    aifixerr: function (ctx, id) {
      var D = diy(), a = D.getApp(id);
      if (!a) return;
      guardAgent('DIY 工坊 · AI 自动修错', '带入当前沙盒报错与源码自动定位并修复', '1 次长上下文模型请求', function () {
        st.busy = 'fix'; tip('正在把报错交给 AI 自动修复…'); redraw();
        D.aiBuildApp(a.desc, a.blueprint, a.engine, a, '请修复运行报错并保持原有功能：' + st.sbError).then(function (next) {
          var saved = D.upsertApp(next, { note: 'AI 自动修错' });
          st.busy = ''; st.sbError = '';
          tip('已自动修复「' + saved.name + '」（v' + saved.version + '）');
          redraw();
        }, function (e) {
          st.busy = '';
          tip('自动修复失败：' + (e && e.message ? e.message : e), true);
          redraw();
        });
      });
      return false;
    },

    /* ---- 原生拓展包动作 ---- */
    installmodtpl: function (ctx, tplId) {
      var D = diy();
      var tpl = D.MOD_TEMPLATES.filter(function (x) { return x.tplId === tplId; })[0];
      if (!tpl) return;
      var saved = D.upsertMod(Object.assign({}, tpl, { id: tpl.tplId, enabled: true }));
      tip('已挂载拓展包「' + saved.name + '」，对应原生 APP 立即生效');
    },
    togglemod: function (ctx, id) {
      var m = diy().toggleMod(id);
      if (m) tip(m.enabled ? ('已启用「' + m.name + '」') : ('已停用「' + m.name + '」（对应原生 APP 已实时移除）'));
    },
    opennewmod: function () { st.modForm = makeModForm(st.modFilter === 'all' ? 'music_pack' : st.modFilter); st.sheet = { kind: 'newmod' }; },
    modkind: function (ctx, k) { st.modForm = makeModForm(k); },
    savemod: function () {
      var f = st.modForm;
      if (!f) return;
      var payload = buildPayloadFromModForm(f);
      var saved = diy().upsertMod({
        kind: f.kind,
        name: f.name || ((diy().MOD_KINDS[f.kind] || {}).label + ' ' + new Date().toLocaleTimeString().slice(0, 5)),
        desc: f.desc,
        enabled: true,
        payload: payload,
      });
      st.sheet = null;
      tip('已创建并挂载「' + saved.name + '」');
    },
    aimod: function () {
      var f = st.modForm;
      if (!f || !String(f.aiIdea || '').trim()) { tip('请先填写拓展需求', true); return; }
      guardAgent('DIY 工坊 · AI 批量生成拓展包', '按你的描述批量生成原生内容拓展包配置', '1 次额外模型请求', function () {
        st.busy = 'mod_ai'; tip('正在用 AI 生成拓展包…'); redraw();
        diy().aiBuildMod(f.kind, f.aiIdea.trim()).then(function (m) {
          var saved = diy().upsertMod(m, { note: 'AI 批量生成拓展包' });
          st.busy = ''; st.sheet = null;
          tip('AI 已生成并挂载「' + saved.name + '」');
          redraw();
        }, function (e) {
          st.busy = '';
          tip('生成拓展包失败：' + (e && e.message ? e.message : e), true);
          redraw();
        });
      });
      return false;
    },

    /* ---- 删除与导入导出 ---- */
    askdel: function (ctx, target, id) {
      var D = diy();
      var item = target === 'mod' ? D.getMod(id) : D.getApp(id);
      if (!item) return;
      st.sheet = { kind: 'del', target: target, id: id, label: item.name };
    },
    dodel: function (ctx, target, id) {
      var D = diy();
      if (target === 'mod') { D.deleteMod(id); tip('已卸载该拓展包（零残留）'); }
      else { D.deleteApp(id); if (st.runId === id) { st.runId = ''; D.unmountSandbox(); } tip('已删除该微应用'); }
      st.sheet = null;
    },
    exportapp: function (ctx, id) { var ex = diy().exportBundle({ appId: id }); st.sheet = { kind: 'export', json: ex.json, stats: ex.stats, filename: 'uniphone-app-' + id + '.unidiy.json' }; },
    exportmod: function (ctx, id) { var ex = diy().exportBundle({ modId: id }); st.sheet = { kind: 'export', json: ex.json, stats: ex.stats, filename: 'uniphone-mod-' + id + '.unidiy.json' }; },
    exportall: function () { var ex = diy().exportBundle({}); st.sheet = { kind: 'export', json: ex.json, stats: ex.stats, filename: 'uniphone-diy-bundle.unidiy.json' }; },
    dlbundle: function () {
      if (!st.sheet || !st.sheet.json) return;
      try {
        var blob = new Blob([st.sheet.json], { type: 'application/json;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = st.sheet.filename || 'uniphone-diy.unidiy.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        tip('已开始下载 ' + a.download);
      } catch (e) { tip('下载失败：' + e.message, true); }
    },
    copybundle: function () {
      if (!st.sheet || !st.sheet.json) return;
      try { navigator.clipboard.writeText(st.sheet.json); tip('已复制 .unidiy.json 到剪贴板'); } catch (e) { tip('请直接选中文本框内容复制'); }
    },
    parseimport: function () {
      try {
        st.ioPreview = diy().inspectImportJson(st.ioText);
        st.sheet = { kind: 'import' };
        tip('');
      } catch (e) {
        tip('解析失败：' + (e.message || e), true);
      }
    },
    doimport: function () {
      if (!st.ioPreview) return;
      var r = diy().commitImport(st.ioPreview);
      st.ioPreview = null; st.sheet = null; st.ioText = '';
      tip('导入完成：' + r.appCount + ' 个应用、' + r.modCount + ' 个拓展包');
    },

    /* ---- DSL 14 种积木交互 ---- */
    dslsave: function (ctx, bid) {
      var D = diy(), d = D.readAppData(st.runId);
      d[bid] = String(st.dslDrafts['note:' + bid] || '');
      D.writeAppData(st.runId, d);
      tip('记事已保存');
    },
    dslchk: function (ctx, bid, idx) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var d = D.readAppData(st.runId);
      var items = Array.isArray(d[bid]) ? d[bid] : arr(b && b.items).map(function (x) { return { text: x.text, done: !!x.done }; });
      if (items[+idx]) items[+idx].done = !items[+idx].done;
      d[bid] = items; D.writeAppData(st.runId, d);
    },
    dslchkadd: function (ctx, bid) {
      var txt = String(st.dslDrafts['chk:' + bid] || '').trim();
      if (!txt) return;
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var d = D.readAppData(st.runId);
      var items = Array.isArray(d[bid]) ? d[bid] : arr(b && b.items).map(function (x) { return { text: x.text, done: !!x.done }; });
      items.push({ text: txt.slice(0, 80), done: false });
      d[bid] = items; D.writeAppData(st.runId, d);
      st.dslDrafts['chk:' + bid] = '';
    },
    dslchkdel: function (ctx, bid, idx) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var d = D.readAppData(st.runId);
      var items = Array.isArray(d[bid]) ? d[bid] : arr(b && b.items).map(function (x) { return { text: x.text, done: !!x.done }; });
      items.splice(+idx, 1);
      d[bid] = items; D.writeAppData(st.runId, d);
    },
    dslcnt: function (ctx, bid, delta) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var d = D.readAppData(st.runId);
      var cur = typeof d[bid] === 'number' ? d[bid] : ((b && b.initial) || 0);
      d[bid] = Math.round((cur + Number(delta || 0)) * 100) / 100;
      D.writeAppData(st.runId, d);
    },
    dslcntreset: function (ctx, bid) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var d = D.readAppData(st.runId);
      d[bid] = (b && b.initial) || 0;
      D.writeAppData(st.runId, d);
    },
    dslledadd: function (ctx, bid) {
      var lbl = String(st.dslDrafts['led_lbl:' + bid] || '').trim() || '未命名';
      var amt = Number(st.dslDrafts['led_amt:' + bid]);
      if (!isFinite(amt) || amt === 0) { tip('请输入非 0 金额', true); return; }
      var D = diy(), d = D.readAppData(st.runId);
      var rows = arr(d[bid]);
      rows.unshift({ label: lbl.slice(0, 32), amt: amt, at: Date.now() });
      d[bid] = rows.slice(0, 50); D.writeAppData(st.runId, d);
      st.dslDrafts['led_lbl:' + bid] = ''; st.dslDrafts['led_amt:' + bid] = '';
    },
    dslleddel: function (ctx, bid, idx) {
      var D = diy(), d = D.readAppData(st.runId), rows = arr(d[bid]);
      rows.splice(+idx, 1); d[bid] = rows; D.writeAppData(st.runId, d);
    },
    dslroll: function (ctx, bid) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var opts = arr(b && b.options);
      if (!opts.length) return;
      var pick = opts[Math.floor(Math.random() * opts.length)];
      var d = D.readAppData(st.runId), cur = obj(d[bid]);
      var hist = [pick].concat(arr(cur.hist)).slice(0, 12);
      d[bid] = { last: pick, hist: hist };
      D.writeAppData(st.runId, d);
      tip('抽中：' + pick);
    },
    dslprog: function (ctx, bid, delta) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var d = D.readAppData(st.runId);
      var cur = typeof d[bid] === 'number' ? d[bid] : ((b && b.initial) || 0);
      d[bid] = Math.max(0, Math.min((b && b.max) || 100, cur + Number(delta || 0)));
      D.writeAppData(st.runId, d);
    },
    dslcd: function (ctx, bid, delta) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var d = D.readAppData(st.runId);
      var cur = typeof d[bid] === 'number' ? d[bid] : ((b && b.initial) || 0);
      d[bid] = Math.max(0, cur + Number(delta || 0));
      D.writeAppData(st.runId, d);
    },
    dslrole: function (ctx, bid, roleName) {
      var D = diy(), d = D.readAppData(st.runId);
      d[bid] = roleName; D.writeAppData(st.runId, d);
    },
    gorolewardrobe: function (ctx, roleName) {
      if (typeof TW.openWardrobe === 'function') { TW.openWardrobe(roleName); return false; }
      ctx.go('wardrobe'); return false;
    },
    dsldraft: function (ctx, bid) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var txt = st.dslDrafts['draft:' + bid] !== undefined ? st.dslDrafts['draft:' + bid] : D.interpolateTemplate((b && b.template) || '', ctx.S);
      if (D.insertIntoHostComposer(txt, 'replace')) tip('已填入酒馆输入框');
      else tip('未找到酒馆输入框 #send_textarea', true);
    },
    dslaifeed: function (ctx, bid) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      guardAgent('DIY 微应用 · 刷新 AI 动态流', '调用模型为微应用生成 3 条即时场景动态', '1 次额外模型请求', function () {
        st.busy = 'dsl_ai'; tip('正在生成 AI 动态…'); redraw();
        D.callModel('你是角色扮演微应用动态生成器。生成 3 条简短有趣的动态，每条一行（不加序号以外的多余说明）。',
          (b && b.prompt) || ('基于当前场景（' + D.worldSnapshot(ctx.S).location + '）生成 3 条即时小动态'),
          'tw.diy.feed.' + bid).then(function (txt) {
          var lines = String(txt || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).slice(0, 5);
          var d = D.readAppData(st.runId);
          d[bid] = lines.length ? lines : [String(txt || '').slice(0, 180)];
          D.writeAppData(st.runId, d);
          st.busy = ''; tip('已刷新动态'); redraw();
        }, function (e) {
          st.busy = ''; tip('生成失败：' + (e && e.message ? e.message : e), true); redraw();
        });
      });
      return false;
    },
    dslaichat: function (ctx, bid) {
      var msg = String(st.dslDrafts['chat:' + bid] || '').trim();
      if (!msg) return;
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      guardAgent('DIY 微应用 · AI 互动助手', '在微应用内向当前模型发起一次独立对话请求', '1 次额外模型请求', function () {
        var d = D.readAppData(st.runId), log = arr(d[bid]);
        log.push({ me: true, text: msg });
        d[bid] = log.slice(-16); D.writeAppData(st.runId, d);
        st.dslDrafts['chat:' + bid] = '';
        st.busy = 'dsl_ai'; tip('助手回复中…'); redraw();
        D.callModel((b && b.prompt) || '你是微应用内的简明互动助手，回答不超过 120 字。', msg, 'tw.diy.chat.' + bid).then(function (reply) {
          var d2 = D.readAppData(st.runId), log2 = arr(d2[bid]);
          log2.push({ me: false, text: String(reply || '').trim().slice(0, 400) });
          d2[bid] = log2.slice(-16); D.writeAppData(st.runId, d2);
          st.busy = ''; tip(''); redraw();
        }, function (e) {
          st.busy = ''; tip('回复失败：' + (e && e.message ? e.message : e), true); redraw();
        });
      });
      return false;
    },
    dslwallet: function (ctx, bid) {
      var D = diy(), app = D.getApp(st.runId), b = arr(app && app.dsl && app.dsl.blocks).filter(function (x) { return x.id === bid; })[0];
      var amt = Number(st.dslDrafts['wal_amt:' + bid] !== undefined ? st.dslDrafts['wal_amt:' + bid] : (b && b.defaultAmount));
      var lbl = String(st.dslDrafts['wal_lbl:' + bid] || '应用快捷结算').trim();
      if (!isFinite(amt) || amt === 0) { tip('请输入非 0 金额', true); return; }
      openHostConfirm({
        appId: st.runId,
        appName: (app && app.name) || 'DIY 应用',
        risk: 'high',
        title: '高危确认 · 钱包结算',
        detail: '「' + ((app && app.name) || 'DIY 应用') + '」请求执行【' + lbl + '】：' + (amt > 0 ? ('+' + amt) : amt) + ' ' + ((b && b.currency) || '信用点') + '。确认后将写入存档变量。',
      }).then(function (yes) {
        if (!yes) { tip('已取消钱包结算'); redraw(); return; }
        D.applyWalletDelta(amt).then(function (r) {
          tip('结算成功，当前余额：' + r.balance); redraw();
        }, function (e) {
          tip('结算失败：' + (e && e.message ? e.message : e), true); redraw();
        });
      });
      return false;
    },
  };

  TW.register({
    id: 'diy',
    view: view,
    overlay: viewOverlay,
    actions: actions,
    mounted: mounted,
    back: function (ctx) { return st.runId ? ctx.act('closerun') : ''; },
    leave: function () {
      if (st.confirmResolve) { try { st.confirmResolve(false); } catch (e) {} st.confirmResolve = null; }
      st.sheet = null;
      if (diy()) diy().unmountSandbox();
    },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
