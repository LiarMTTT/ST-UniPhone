/* UniPhone Runtime App Module: cheat (金手指) · v1.2.5 · hash=0b53d7be2f34 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("cheat", { id: "cheat", name: "金手指", version: "1.2.5", hash: "0b53d7be2f34", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/cheat.js ---- */
/* 金手指 / 世界调试（契约 APP · 第 29 APP）
 * 1. 可视化变量编辑树：支持路径搜索、展开/收起、行内编辑（自动类型/字符串/数字/布尔/JSON）、新增子键、高危删除确认；
 * 2. 快捷世界/角色/资金调试：自动发现当前存档中的环境、钱包、角色数值字段，一键微调；
 * 3. 本地快照备份与一键回滚（localStorage['tw_cheat_snaps_v1']，最多保留 12 份，高危回滚二次确认）；
 * 4. 与楼层变量更新栏（万金油工具 var-toolbox）双向实时联动：
 *    - 写入/删除/回滚时广播 CustomEvent('tw-var-tree-sync')；
 *    - 监听外部 tw-var-tree-sync 自动刷新；
 *    - 提供 TW.openCheatAt(path) 供楼层变量面板一键直达对应变量节点。 */
(function () {
  var SNAP_KEY = 'tw_cheat_snaps_v1';
  var MAX_SNAPS = 12;
  var TABS = ['变量树', '快捷调试', '快照回滚'];

  var st = {
    query: '',
    qTyping: null,
    expanded: {},        // pathKey -> true
    focusPath: '',       // 外部跳转高亮路径（"a/b/c"）
    rolePick: '',
    snapNote: '',
    tip: '',
    bad: false,
    sheet: null,         // null | { kind: 'edit'|'add'|'del'|'rollback'|'viewjson', ... }
  };

  function tip(msg, bad) { st.tip = msg || ''; st.bad = !!bad; }
  function escH(s) { return esc(s == null ? '' : String(s)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) { try { return JSON.parse(JSON.stringify(v)); } catch (e) { return v; } }
  function scopeKey() { try { return typeof chatScopeId === 'function' ? String(chatScopeId() || 'default') : 'default'; } catch (e) { return 'default'; } }
  function encodePath(arr) { return arr.map(function (s) { return encodeURIComponent(String(s)); }).join('/'); }
  function decodePath(key) { return !key ? [] : String(key).split('/').filter(Boolean).map(decodeURIComponent); }
  function displayPath(arr) { return arr.length ? arr.join(' / ') : '（根对象）'; }
  function notifySync(pathArr, action) {
    try {
      window.dispatchEvent(new CustomEvent('tw-var-tree-sync', {
        detail: { source: 'cheat', action: action || 'set', path: pathArr.join('/'), pathArr: pathArr, ts: Date.now() },
      }));
    } catch (e) {}
  }

  function dataSourceMeta(S) {
    try {
      if (S && S.__twSource === 'uniphone-standalone') return { label: '纯通用小手机模式（未做旧卡适配）', tone: 'ok' };
      if (S && S.__twSource === 'keep-and-bridge') return { label: '保留原卡前端 · 双向搭桥' + (S.__twBridgeLabel ? ('（' + S.__twBridgeLabel + '）') : ''), tone: 'ok' };
      if (S && S.__twSource === 'text-status-parser') return { label: '文字卡状态栏投影（可写）', tone: 'ok' };
      if (S && S.__twSource === 'mvu-adapted') return { label: 'MVU 路径自动适配' + (S.__twBridgeLabel ? ('（' + S.__twBridgeLabel + '）') : ''), tone: 'ok' };
      var w = window;
      for (var i = 0; i < 4; i++) {
        if (w.__isphVars && typeof w.__isphVars.set === 'function') return { label: '宿主变量桥（实时可写）', tone: 'ok' };
        if (w.Mvu && typeof w.Mvu.getMvuData === 'function') return { label: 'MVU 楼层变量', tone: 'ok' };
        if (w.parent === w) break;
        w = w.parent;
      }
    } catch (e) {}
    return { label: '预览内存视图', tone: 'muted' };
  }

  function readBase(ctxS) {
    try {
      var v = TW.vars.get([]);
      if (v && typeof v === 'object') return v;
    } catch (e) {}
    return (ctxS && typeof ctxS === 'object') ? ctxS : {};
  }

  function parseTypedValue(raw, kind) {
    var s = String(raw == null ? '' : raw);
    if (kind === 'string') return s;
    if (kind === 'number') {
      var n = Number(s.trim());
      if (!isFinite(n)) throw new Error('请输入有效数字');
      return n;
    }
    if (kind === 'boolean') {
      var low = s.trim().toLowerCase();
      if (low === 'true' || low === '1' || low === '是') return true;
      if (low === 'false' || low === '0' || low === '否') return false;
      throw new Error('布尔值请填 true 或 false');
    }
    if (kind === 'json') {
      return JSON.parse(s);
    }
    // auto
    var tr = s.trim();
    if (tr === 'true') return true;
    if (tr === 'false') return false;
    if (tr === 'null') return null;
    if (tr !== '' && /^-?\d+(?:\.\d+)?$/.test(tr)) return Number(tr);
    if ((tr.charAt(0) === '{' && tr.charAt(tr.length - 1) === '}') || (tr.charAt(0) === '[' && tr.charAt(tr.length - 1) === ']')) {
      try { return JSON.parse(tr); } catch (e) {}
    }
    return s;
  }

  function typeTag(v) {
    if (v === null) return ['null', 'null'];
    if (Array.isArray(v)) return ['arr', '数组(' + v.length + ')'];
    var t = typeof v;
    if (t === 'object') return ['obj', '对象(' + Object.keys(v).length + ')'];
    if (t === 'number') return ['num', '数字'];
    if (t === 'boolean') return ['bool', '布尔'];
    return ['str', '文本'];
  }

  function previewVal(v) {
    if (v === null) return 'null';
    if (v === undefined) return 'undefined';
    if (typeof v === 'boolean' || typeof v === 'number') return String(v);
    if (typeof v === 'string') return v.length > 52 ? (v.slice(0, 52) + '…') : v;
    if (Array.isArray(v)) return '[' + v.length + ' 项]';
    if (typeof v === 'object') return '{' + Object.keys(v).length + ' 个键}';
    return String(v);
  }

  /* ---- 快照存储 ---- */
  function readSnaps() {
    try {
      var all = JSON.parse(window.localStorage.getItem(SNAP_KEY) || '{}');
      var list = all && Array.isArray(all[scopeKey()]) ? all[scopeKey()] : [];
      return list;
    } catch (e) { return []; }
  }
  function writeSnaps(list) {
    try {
      var all = JSON.parse(window.localStorage.getItem(SNAP_KEY) || '{}');
      if (!isObj(all)) all = {};
      all[scopeKey()] = list.slice(0, MAX_SNAPS);
      window.localStorage.setItem(SNAP_KEY, JSON.stringify(all));
    } catch (e) {}
  }
  function captureSnap(S, note) {
    var base = clone(readBase(S));
    var list = readSnaps();
    var snap = {
      id: 'snap_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
      ts: Date.now(),
      note: String(note || '').trim() || ('手动快照 · ' + new Date().toLocaleTimeString().slice(0, 8)),
      keyCount: isObj(base) ? Object.keys(base).length : 0,
      data: base,
    };
    list.unshift(snap);
    writeSnaps(list);
    return snap;
  }

  function writeTreeValue(pathArr, nextVal) {
    return TW.vars.set(pathArr, nextVal).then(function () {
      notifySync(pathArr, 'set');
    });
  }

  function restoreFullObject(targetData) {
    if (!isObj(targetData)) return Promise.reject(new Error('快照数据不是有效对象'));
    var keys = Object.keys(targetData);
    var cur = readBase({});
    var removeKeys = Object.keys(cur).filter(function (k) {
      return k.indexOf('__tw') !== 0 && !Object.prototype.hasOwnProperty.call(targetData, k);
    });
    var p = Promise.resolve();
    keys.forEach(function (k) {
      if (k.indexOf('__tw') === 0) return;
      p = p.then(function () { return TW.vars.set([k], clone(targetData[k])); });
    });
    removeKeys.forEach(function (k) {
      p = p.then(function () { return TW.vars.remove([k]).catch(function () {}); });
    });
    return p.then(function () { notifySync([], 'rollback'); });
  }

  /* ---- 视图 0：可视化变量树 ---- */
  function nodeMatches(pathArr, key, val, q) {
    if (!q) return true;
    var pathStr = pathArr.join('/').toLowerCase();
    if (pathStr.indexOf(q) >= 0 || String(key).toLowerCase().indexOf(q) >= 0) return true;
    if (val != null && typeof val !== 'object') return String(val).toLowerCase().indexOf(q) >= 0;
    if (Array.isArray(val)) {
      return val.some(function (it, idx) { return nodeMatches(pathArr.concat(String(idx)), String(idx), it, q); });
    }
    if (isObj(val)) {
      return Object.keys(val).some(function (ck) { return nodeMatches(pathArr.concat(ck), ck, val[ck], q); });
    }
    return false;
  }

  function renderNode(ctx, pathArr, key, val, depth, q) {
    if (depth > 8) return '';
    if (String(key).indexOf('__tw') === 0) return '';
    if (!nodeMatches(pathArr, key, val, q)) return '';
    var pk = encodePath(pathArr);
    var plainPath = pathArr.join('/');
    var isBranch = isObj(val) || Array.isArray(val);
    var isFocus = !!st.focusPath && st.focusPath === plainPath;
    var isOpen = isBranch && (!!q || st.expanded[pk] === true || (st.expanded[pk] === undefined && depth === 0));
    var tag = typeTag(val);
    var h = '<div class="ch-node' + (isFocus ? ' is-focus' : '') + '" data-ch-path="' + escH(plainPath) + '" style="--d:' + depth + '">';
    h += '<div class="ch-row">';
    if (isBranch) {
      h += '<button type="button" class="ch-twisty" aria-expanded="' + isOpen + '" data-ph-act="' + ctx.act('toggle', pk) + '">' + (isOpen ? '▾' : '▸') + '</button>';
    } else {
      h += '<span class="ch-twisty is-leaf">·</span>';
    }
    h += '<div class="ch-main"><span class="ch-k">' + escH(key) + '</span><span class="ch-type is-' + tag[0] + '">' + escH(tag[1]) + '</span>';
    if (!isBranch) h += '<span class="ch-v">' + escH(previewVal(val)) + '</span>';
    h += '</div>';
    h += '<div class="ch-ops">';
    if (isObj(val)) {
      h += '<button type="button" class="ch-op" title="新增子键" data-ph-act="' + ctx.act('openadd', pk) + '">+键</button>';
    }
    h += '<button type="button" class="ch-op is-edit" title="编辑值" data-ph-act="' + ctx.act('openedit', pk) + '">改</button>';
    if (pathArr.length > 0) {
      h += '<button type="button" class="ch-op is-del" title="删除此节点" data-ph-act="' + ctx.act('askdel', pk) + '">删</button>';
    }
    h += '</div></div>';
    if (isBranch && isOpen) {
      h += '<div class="ch-children">';
      if (Array.isArray(val)) {
        if (!val.length) h += '<div class="ch-empty-branch">（空数组）</div>';
        else val.forEach(function (it, idx) { h += renderNode(ctx, pathArr.concat(String(idx)), '[' + idx + ']', it, depth + 1, q); });
      } else {
        var cks = Object.keys(val).filter(function (k) { return k.indexOf('__tw') !== 0; });
        if (!cks.length) h += '<div class="ch-empty-branch">（空对象）</div>';
        else cks.forEach(function (ck) { h += renderNode(ctx, pathArr.concat(ck), ck, val[ck], depth + 1, q); });
      }
      h += '</div>';
    }
    h += '</div>';
    return h;
  }

  function viewTree(ctx, base) {
    var src = dataSourceMeta(base);
    var keys = isObj(base) ? Object.keys(base).filter(function (k) { return k.indexOf('__tw') !== 0; }) : [];
    var q = st.query.trim().toLowerCase();
    var h = '<div class="ch-banner">' +
      '<div><b>数据源：' + escH(src.label) + '</b><small>顶层 ' + keys.length + ' 项 · 与楼层万金油变量更新栏实时双向联动</small></div>' +
      '<div class="ch-banner-acts">' +
        '<button type="button" class="ch-btn" data-ph-act="' + ctx.act('openadd', '') + '">+ 根键</button>' +
        '<button type="button" class="ch-btn" data-ph-act="' + ctx.act('quicksnap') + '">存快照</button>' +
      '</div></div>';

    h += '<div class="ch-search">' +
      TW.ui.glyph('search') +
      '<input type="search" data-tw-f="ch-q" data-ch-q placeholder="按路径、键名或数值搜索变量…" value="' + escH(st.query) + '">' +
      (st.query ? '<button type="button" class="ch-qclr" data-ph-act="' + ctx.act('clrq') + '">×</button>' : '') +
    '</div>';

    if (st.focusPath) {
      h += '<div class="ch-focus-bar"><span>已定位路径：<code>' + escH(st.focusPath) + '</code></span>' +
        '<button type="button" class="ch-link" data-ph-act="' + ctx.act('clrfocus') + '">清除高亮</button></div>';
    }

    if (!keys.length) {
      h += TW.ui.empty('wand', '当前未检测到可编辑变量', '可以点上方「+ 根键」手动新建字段，或在 ST 插件面板开启「自动识别并适配状态栏」。');
      return h;
    }

    var treeHtml = '';
    keys.forEach(function (k) { treeHtml += renderNode(ctx, [k], k, base[k], 0, q); });
    if (!treeHtml) {
      h += TW.ui.empty('search', '没有匹配的变量节点', '换个关键词或清空搜索试试。');
    } else {
      h += '<div class="ch-tree">' + treeHtml + '</div>';
    }
    return h;
  }

  /* ---- 视图 1：快捷调试 ---- */
  function findWalletPath(base) {
    var candidates = [
      ['玩家', '资产', '余额'],
      ['玩家', '资金'],
      ['玩家', '金钱'],
      ['玩家', '点数'],
      ['资产', '余额'],
      ['资产', '资金'],
      ['资产', '信用点'],
      ['资金'],
      ['点数'],
    ];
    for (var i = 0; i < candidates.length; i++) {
      var cur = candidates[i].reduce(function (o, k) { return o && typeof o === 'object' ? o[k] : undefined; }, base);
      if (typeof cur === 'number' || (typeof cur === 'string' && /^-?\d+(?:\.\d+)?$/.test(cur.trim()))) {
        return { path: candidates[i], val: Number(cur) };
      }
    }
    return null;
  }

  function viewQuick(ctx, base) {
    var h = '<div class="ch-quick">';
    var env = isObj(base.环境) ? base.环境 : (isObj(base.世界状态) ? base.世界状态 : null);
    var envKey = isObj(base.环境) ? '环境' : (isObj(base.世界状态) ? '世界状态' : '');
    if (env && envKey) {
      var envKeys = Object.keys(env).filter(function (k) { return typeof env[k] !== 'object'; }).slice(0, 8);
      h += '<section class="ch-card"><div class="ch-card-hd"><b>世界环境速调（' + escH(envKey) + '）</b><button type="button" class="ch-link" data-ph-act="' + ctx.act('jump', envKey) + '">在树中展开</button></div><div class="ch-kv-list">';
      envKeys.forEach(function (k) {
        var pk = encodePath([envKey, k]);
        h += '<div class="ch-kv-row"><span>' + escH(k) + '</span><b>' + escH(previewVal(env[k])) + '</b><button type="button" class="ch-op is-edit" data-ph-act="' + ctx.act('openedit', pk) + '">改</button></div>';
      });
      h += '</div></section>';
    }

    var wal = findWalletPath(base);
    if (wal) {
      var wpk = encodePath(wal.path);
      h += '<section class="ch-card"><div class="ch-card-hd"><b>资金 / 点数速调</b><span>' + escH(wal.path.join(' / ')) + '</span></div>' +
        '<div class="ch-wal-val">' + escH(String(wal.val)) + '</div>' +
        '<div class="ch-btn-row">' +
          '<button type="button" class="ch-btn" data-ph-act="' + ctx.act('delta', wpk, -100) + '">-100</button>' +
          '<button type="button" class="ch-btn" data-ph-act="' + ctx.act('delta', wpk, 100) + '">+100</button>' +
          '<button type="button" class="ch-btn is-pri" data-ph-act="' + ctx.act('delta', wpk, 1000) + '">+1000</button>' +
          '<button type="button" class="ch-btn" data-ph-act="' + ctx.act('openedit', wpk) + '">自定义</button>' +
        '</div></section>';
    }

    var roles = isObj(base.角色档案) ? base.角色档案 : null;
    if (roles && Object.keys(roles).length) {
      var rNames = Object.keys(roles).filter(function (k) { return isObj(roles[k]); });
      var pick = (st.rolePick && roles[st.rolePick]) ? st.rolePick : (rNames[0] || '');
      if (pick) {
        var roleObj = roles[pick];
        var rKeys = Object.keys(roleObj).filter(function (k) { return typeof roleObj[k] !== 'object'; }).slice(0, 10);
        h += '<section class="ch-card"><div class="ch-card-hd"><b>角色档案速调</b><button type="button" class="ch-link" data-ph-act="' + ctx.act('jump', '角色档案/' + pick) + '">在树中展开</button></div>';
        if (rNames.length > 1) {
          h += '<div class="ch-chips">' + rNames.slice(0, 8).map(function (rn) {
            return '<button type="button" class="ch-chip" aria-pressed="' + (rn === pick) + '" data-ph-act="' + ctx.act('pickrole', rn) + '">' + escH(rn) + '</button>';
          }).join('') + '</div>';
        }
        h += '<div class="ch-kv-list">';
        rKeys.forEach(function (k) {
          var v = roleObj[k], pk = encodePath(['角色档案', pick, k]);
          h += '<div class="ch-kv-row"><span>' + escH(k) + '</span><b>' + escH(previewVal(v)) + '</b><div class="ch-ops">';
          if (typeof v === 'number') {
            h += '<button type="button" class="ch-op" data-ph-act="' + ctx.act('delta', pk, -10) + '">-10</button>';
            h += '<button type="button" class="ch-op" data-ph-act="' + ctx.act('delta', pk, 10) + '">+10</button>';
          }
          h += '<button type="button" class="ch-op is-edit" data-ph-act="' + ctx.act('openedit', pk) + '">改</button></div></div>';
        });
        h += '</div></section>';
      }
    }

    h += '<section class="ch-card"><div class="ch-card-hd"><b>调试工具</b></div>' +
      '<p class="ch-note">建议在做大幅修改前先拍一份快照；改乱了可以随时切到「快照回滚」一键恢复。</p>' +
      '<div class="ch-btn-row">' +
        '<button type="button" class="ch-btn is-pri" data-ph-act="' + ctx.act('quicksnap') + '">立即拍摄变量快照</button>' +
        '<button type="button" class="ch-btn" data-ph-act="' + ctx.act('viewraw') + '">查看完整 JSON</button>' +
      '</div></section>';
    h += '</div>';
    return h;
  }

  /* ---- 视图 2：快照回滚 ---- */
  function viewSnaps(ctx) {
    var list = readSnaps();
    var h = '<div class="ch-snaps">';
    h += '<section class="ch-card"><div class="ch-card-hd"><b>拍摄变量快照</b><small>本聊天最多保留 ' + MAX_SNAPS + ' 份</small></div>' +
      '<div class="ch-inline"><input class="ch-in" data-tw-f="ch-snap-note" data-ch-snap-note placeholder="备注（如：进入二楼前备份）" value="' + escH(st.snapNote) + '">' +
      '<button type="button" class="ch-btn is-pri" data-ph-act="' + ctx.act('takesnap') + '">保存快照</button></div></section>';

    if (!list.length) {
      h += TW.ui.empty('archive', '还没有变量快照', '点上方「保存快照」即可留存当前存档变量，支持一键回滚。');
    } else {
      h += '<div class="ch-snap-list">';
      list.forEach(function (s) {
        var t = new Date(s.ts).toLocaleString();
        h += '<article class="ch-card"><div class="ch-card-hd"><b>' + escH(s.note) + '</b><small>' + s.keyCount + ' 个根键</small></div>' +
          '<p class="ch-note">拍摄于 ' + escH(t) + '</p>' +
          '<div class="ch-btn-row">' +
            '<button type="button" class="ch-btn is-pri" data-ph-act="' + ctx.act('askrollback', s.id) + '">回滚到此快照</button>' +
            '<button type="button" class="ch-btn" data-ph-act="' + ctx.act('viewsnap', s.id) + '">查看 JSON</button>' +
            '<button type="button" class="ch-btn is-danger" data-ph-act="' + ctx.act('delsnap', s.id) + '">删除</button>' +
          '</div></article>';
      });
      h += '</div>';
    }
    h += '</div>';
    return h;
  }

  /* ---- 浮层面板（编辑 / 新增键 / 删除确认 / 快照回滚确认 / JSON 查看） ---- */
  function viewOverlay(ctx) {
    var sh = st.sheet;
    if (!sh) return '';
    var closeAct = ctx.act('closesheet');

    if (sh.kind === 'edit') {
      var bodyE = '<div class="ch-form">' +
        '<div class="ch-path-pill">' + escH(displayPath(sh.path)) + '</div>' +
        '<label class="ch-lbl">值类型</label>' +
        '<div class="ch-chips">' +
          [['auto', '自动识别'], ['string', '文本'], ['number', '数字'], ['boolean', '布尔'], ['json', 'JSON']].map(function (p) {
            return '<button type="button" class="ch-chip" aria-pressed="' + (sh.valType === p[0]) + '" data-ph-act="' + ctx.act('edittype', p[0]) + '">' + p[1] + '</button>';
          }).join('') +
        '</div>' +
        '<label class="ch-lbl">新值</label>' +
        '<textarea class="ch-ta" rows="' + (sh.valType === 'json' ? '8' : '3') + '" data-tw-f="ch-edit-val" data-ch-sh="val">' + escH(sh.val) + '</textarea>' +
        '<div class="ch-btn-row">' +
          '<button type="button" class="ch-btn" data-ph-act="' + closeAct + '">取消</button>' +
          '<button type="button" class="ch-btn is-pri" data-ph-act="' + ctx.act('saveedit') + '">写入变量</button>' +
        '</div></div>';
      return TW.ui.sheet('编辑变量节点', [{ html: bodyE }], closeAct);
    }

    if (sh.kind === 'add') {
      var bodyA = '<div class="ch-form">' +
        '<div class="ch-path-pill">父路径：' + escH(displayPath(sh.parentPath)) + '</div>' +
        '<label class="ch-lbl">新键名</label>' +
        '<input class="ch-in" data-tw-f="ch-add-key" data-ch-sh="key" placeholder="例如：好感度 / 临时标记" value="' + escH(sh.key || '') + '">' +
        '<label class="ch-lbl">初始值（支持文本、数字、true/false 或 JSON）</label>' +
        '<textarea class="ch-ta" rows="3" data-tw-f="ch-add-val" data-ch-sh="val" placeholder="例如：100 或 {&quot;等级&quot;:1}">' + escH(sh.val || '') + '</textarea>' +
        '<div class="ch-btn-row">' +
          '<button type="button" class="ch-btn" data-ph-act="' + closeAct + '">取消</button>' +
          '<button type="button" class="ch-btn is-pri" data-ph-act="' + ctx.act('saveadd') + '">确认新增</button>' +
        '</div></div>';
      return TW.ui.sheet('新增子键', [{ html: bodyA }], closeAct);
    }

    if (sh.kind === 'del') {
      var bodyD = '<div class="ch-form">' +
        '<p class="ch-warn">高危操作：确定删除变量节点 <code>' + escH(displayPath(sh.path)) + '</code>？删除后最新楼层变量会立即移除该字段。</p>' +
        '<div class="ch-btn-row">' +
          '<button type="button" class="ch-btn" data-ph-act="' + closeAct + '">取消</button>' +
          '<button type="button" class="ch-btn is-danger" data-ph-act="' + ctx.act('dodel') + '">确认删除</button>' +
        '</div></div>';
      return TW.ui.sheet('确认删除变量', [{ html: bodyD }], closeAct);
    }

    if (sh.kind === 'rollback') {
      var bodyR = '<div class="ch-form">' +
        '<p class="ch-warn">高危操作：确定把当前存档变量回滚至快照「' + escH(sh.note) + '」？当前未备份的变量改动将被覆盖（系统会先自动为当前状态留存一份回滚前备份）。</p>' +
        '<div class="ch-btn-row">' +
          '<button type="button" class="ch-btn" data-ph-act="' + closeAct + '">取消</button>' +
          '<button type="button" class="ch-btn is-danger" data-ph-act="' + ctx.act('dorollback', sh.id) + '">确认回滚</button>' +
        '</div></div>';
      return TW.ui.sheet('高危确认 · 变量回滚', [{ html: bodyR }], closeAct);
    }

    if (sh.kind === 'viewjson') {
      var bodyJ = '<div class="ch-form">' +
        '<textarea class="ch-ta code" rows="12" readonly>' + escH(sh.json || '') + '</textarea>' +
        '<div class="ch-btn-row">' +
          '<button type="button" class="ch-btn is-pri" data-ph-act="' + ctx.act('copyjson') + '">复制 JSON</button>' +
          '<button type="button" class="ch-btn" data-ph-act="' + closeAct + '">关闭</button>' +
        '</div></div>';
      return TW.ui.sheet(sh.title || '变量 JSON', [{ html: bodyJ }], closeAct);
    }
    return '';
  }

  /* ---- 外部双向联动入口（供楼层万金油工具调用） ---- */
  function focusPathInTree(rawPath) {
    var clean = String(rawPath || '').replace(/^\/+|\/+$/g, '').trim();
    if (!clean) return;
    var segs = clean.split('/').filter(Boolean);
    for (var i = 1; i <= segs.length; i++) {
      st.expanded[encodePath(segs.slice(0, i))] = true;
    }
    st.focusPath = segs.join('/');
    st.query = '';
    tabIdx = 0;
  }

  TW.openCheatAt = function (pathStr) {
    focusPathInTree(pathStr);
    try {
      if (root && typeof root.__isphOpenApp === 'function') root.__isphOpenApp('cheat');
      else runAction('app:cheat');
    } catch (e) {}
  };

  function onExternalVarSync(ev) {
    var det = ev && ev.detail;
    if (det && det.source === 'cheat') return;
    if (det && det.path) focusPathInTree(det.path);
    TW.redraw('cheat');
  }
  if (window.__twCheatVarSyncListener) {
    window.removeEventListener('tw-var-tree-sync', window.__twCheatVarSyncListener);
  }
  window.__twCheatVarSyncListener = onExternalVarSync;
  window.addEventListener('tw-var-tree-sync', onExternalVarSync);
  if (typeof disposers !== 'undefined' && Array.isArray(disposers)) {
    disposers.push(function () {
      window.removeEventListener('tw-var-tree-sync', onExternalVarSync);
      if (window.__twCheatVarSyncListener === onExternalVarSync) window.__twCheatVarSyncListener = null;
    });
  }

  TW.register({
    id: 'cheat',
    view: function (ctx) {
      if (tabIdx < 0 || tabIdx > 2) tabIdx = 0;
      var base = readBase(ctx.S);
      var h = TW.ui.tabHead(TABS, [], ctx.back);
      if (st.tip) h += TW.ui.status(st.tip, st.bad);
      if (tabIdx === 1) h += viewQuick(ctx, base);
      else if (tabIdx === 2) h += viewSnaps(ctx);
      else h += viewTree(ctx, base);
      return h;
    },
    overlay: viewOverlay,
    actions: {
      toggle: function (ctx, pk) {
        var cur = st.expanded[pk];
        st.expanded[pk] = cur === undefined ? false : !cur;
      },
      clrq: function () { st.query = ''; st.qTyping = null; },
      clrfocus: function () { st.focusPath = ''; },
      closesheet: function () { st.sheet = null; },
      pickrole: function (ctx, rn) { st.rolePick = rn; },
      jump: function (ctx, rawPath) { focusPathInTree(rawPath); },
      openedit: function (ctx, pk) {
        var path = decodePath(pk);
        var cur = path.reduce(function (o, k) { return o && typeof o === 'object' ? o[k] : undefined; }, readBase(ctx.S));
        var isComplex = cur != null && typeof cur === 'object';
        st.sheet = {
          kind: 'edit',
          path: path,
          valType: isComplex ? 'json' : (typeof cur === 'number' ? 'number' : (typeof cur === 'boolean' ? 'boolean' : 'auto')),
          val: isComplex ? JSON.stringify(cur, null, 2) : (cur == null ? '' : String(cur)),
        };
      },
      edittype: function (ctx, t) { if (st.sheet && st.sheet.kind === 'edit') st.sheet.valType = t; },
      saveedit: function () {
        if (!st.sheet || st.sheet.kind !== 'edit') return;
        var sh = st.sheet;
        var next;
        try { next = parseTypedValue(sh.val, sh.valType); }
        catch (e) { tip('格式错误：' + (e.message || e), true); return; }
        writeTreeValue(sh.path, next).then(function () {
          st.sheet = null;
          st.focusPath = sh.path.join('/');
          tip('已写入：' + displayPath(sh.path));
          TW.redraw('cheat');
        }, function (e) {
          tip('写入失败：' + (e && e.message ? e.message : e), true);
          TW.redraw('cheat');
        });
        return false;
      },
      openadd: function (ctx, pk) {
        st.sheet = { kind: 'add', parentPath: decodePath(pk), key: '', val: '' };
      },
      saveadd: function () {
        if (!st.sheet || st.sheet.kind !== 'add') return;
        var sh = st.sheet;
        var k = String(sh.key || '').trim();
        if (!k) { tip('请先填写新键名', true); return; }
        var next;
        try { next = parseTypedValue(sh.val, 'auto'); }
        catch (e) { tip('值格式错误：' + (e.message || e), true); return; }
        var full = sh.parentPath.concat(k);
        writeTreeValue(full, next).then(function () {
          st.sheet = null;
          focusPathInTree(full.join('/'));
          tip('已新增键：' + displayPath(full));
          TW.redraw('cheat');
        }, function (e) {
          tip('新增失败：' + (e && e.message ? e.message : e), true);
          TW.redraw('cheat');
        });
        return false;
      },
      askdel: function (ctx, pk) {
        st.sheet = { kind: 'del', path: decodePath(pk) };
      },
      dodel: function () {
        if (!st.sheet || st.sheet.kind !== 'del') return;
        var path = st.sheet.path;
        TW.vars.remove(path).then(function () {
          st.sheet = null;
          notifySync(path, 'remove');
          tip('已删除：' + displayPath(path));
          TW.redraw('cheat');
        }, function (e) {
          tip('删除失败：' + (e && e.message ? e.message : e), true);
          TW.redraw('cheat');
        });
        return false;
      },
      delta: function (ctx, pk, d) {
        var path = decodePath(pk), delta = Number(d || 0);
        var cur = path.reduce(function (o, k) { return o && typeof o === 'object' ? o[k] : undefined; }, readBase(ctx.S));
        var next = Math.round(((Number(cur) || 0) + delta) * 100) / 100;
        writeTreeValue(path, next).then(function () {
          tip(displayPath(path) + ' → ' + next);
          TW.redraw('cheat');
        }, function (e) {
          tip('调整失败：' + (e && e.message ? e.message : e), true);
          TW.redraw('cheat');
        });
        return false;
      },
      quicksnap: function (ctx) {
        var s = captureSnap(ctx.S, '');
        tip('已保存快照：' + s.note);
      },
      takesnap: function (ctx) {
        var s = captureSnap(ctx.S, st.snapNote);
        st.snapNote = '';
        tip('已保存快照：' + s.note);
      },
      delsnap: function (ctx, id) {
        writeSnaps(readSnaps().filter(function (x) { return x.id !== id; }));
        tip('已删除快照');
      },
      viewsnap: function (ctx, id) {
        var hit = readSnaps().filter(function (x) { return x.id === id; })[0];
        if (!hit) return;
        st.sheet = { kind: 'viewjson', title: '快照 · ' + hit.note, json: JSON.stringify(hit.data, null, 2) };
      },
      viewraw: function (ctx) {
        st.sheet = { kind: 'viewjson', title: '当前完整变量 JSON', json: JSON.stringify(readBase(ctx.S), null, 2) };
      },
      copyjson: function () {
        if (!st.sheet || !st.sheet.json) return;
        try { navigator.clipboard.writeText(st.sheet.json); tip('已复制 JSON 到剪贴板'); }
        catch (e) { tip('请直接选中文本框复制'); }
      },
      askrollback: function (ctx, id) {
        var hit = readSnaps().filter(function (x) { return x.id === id; })[0];
        if (!hit) return;
        st.sheet = { kind: 'rollback', id: hit.id, note: hit.note };
      },
      dorollback: function (ctx, id) {
        var hit = readSnaps().filter(function (x) { return x.id === id; })[0];
        if (!hit) return;
        captureSnap(ctx.S, '回滚前自动备份');
        restoreFullObject(hit.data).then(function () {
          st.sheet = null;
          tip('已回滚至快照「' + hit.note + '」（并保留回滚前备份）');
          TW.redraw('cheat');
        }, function (e) {
          tip('回滚失败：' + (e && e.message ? e.message : e), true);
          TW.redraw('cheat');
        });
        return false;
      },
    },
    mounted: function (ctx, el, lay) {
      var qInp = el.querySelector('[data-ch-q]');
      if (qInp) {
        if (st.qTyping && document.activeElement !== qInp) {
          try { qInp.focus({ preventScroll: true }); qInp.setSelectionRange(st.qTyping.a, st.qTyping.b); } catch (e) {}
        }
        var onQ = function () { st.query = qInp.value; st.qTyping = { a: qInp.selectionStart, b: qInp.selectionEnd }; render(true); };
        qInp.addEventListener('input', function (e) { if (!e.isComposing) onQ(); });
        qInp.addEventListener('compositionend', onQ);
        qInp.addEventListener('blur', function () { st.qTyping = null; });
      }
      var snInp = el.querySelector('[data-ch-snap-note]');
      if (snInp) {
        snInp.addEventListener('input', function () { st.snapNote = snInp.value; });
      }
      if (lay) {
        lay.querySelectorAll('[data-ch-sh]').forEach(function (inp) {
          if (inp.__chBound) return;
          inp.__chBound = true;
          inp.addEventListener('input', function () {
            if (st.sheet) st.sheet[inp.getAttribute('data-ch-sh')] = inp.value;
          });
        });
      }
    },
    leave: function () { st.sheet = null; st.qTyping = null; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
