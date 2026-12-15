/* UniPhone Runtime App Module: memory (近期事件) · v1.2.6 · hash=3460b8af98e1 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("memory", { id: "memory", name: "近期事件", version: "1.2.6", hash: "3460b8af98e1", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/memory.js ---- */
/* 近期事件 · MVU 记忆系统（星月 2.5.0 近期事件 10 字段 + 阶段归档压缩 + 记忆体检 + 世界搜索/事件生成）
 * 10 字段规范：事件id、时间、地点、类型、参与者、摘要、影响、后续钩子、重要度、更新时间。
 * 压缩规则（星月 2.5.0 事件压缩check）：
 *   超 20 条建议压缩至 <=10 条；保留最近 4 条 + 重要度最高 2 条 + 关键角色/关系相关 2 条 + 有后续钩子 1 条（不足 9 条按新近补足），
 *   其余旧事件合并为 1 条「阶段归档」（复用已有阶段归档条目不重复新增），并移除已归档旧事件。
 *   支持零额度本地规则归档，以及受 TW.agentGuard 额度明文提醒保护的 AI 摘要归档。 */
(function () {
  var TABS = ['事件流', '世界搜索', '事件生成'];
  var TYPE_CHOICES = ['发现', '关系', '相遇', '交易', '冲突', '危机', '日常', '开局'];
  var TYPE_COLORS = { 发现: '#ffc53d', 关系: '#e93d82', 相遇: '#0090ff', 交易: '#30a46c', 日常: '#8b8d98', 冲突: '#e5484d', 危机: '#e5484d', 开局: '#8e4ec6', 阶段归档: '#6e56cf' };
  var SPARE = ['#12a594', '#f76b15', '#5b5bd6', '#d6409f', '#00a2c7', '#bdee63'];
  var REQ_FIELDS = ['事件id', '时间', '地点', '类型', '参与者', '摘要', '影响', '后续钩子', '重要度', '更新时间'];
  var COMPRESS_THRESHOLD = 20;

  var st = {
    day: null,
    type: '',
    open: {},
    tip: '',
    bad: false,
    busy: false,
    sheet: null, // null | { kind: 'form'|'del'|'compress'|'check', ... }
  };

  function tip(msg, bad) { st.tip = msg || ''; st.bad = !!bad; }
  function typeColor(t) {
    if (TYPE_COLORS[t]) return TYPE_COLORS[t];
    var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
    return SPARE[h % SPARE.length];
  }
  function text(v) { return v == null ? '' : String(v).trim(); }
  function dayOf(e) { var m = /第\s*(\d+)\s*天/.exec(e.时间 || '') || /第\s*(\d+)\s*天/.exec(e.更新时间 || ''); return m ? Number(m[1]) : null; }
  function newest(a, b) { return b.when.order - a.when.order || b.i - a.i; }
  function envTime(S) {
    var env = S && (S.环境 || S.世界状态);
    if (!env || typeof env !== 'object') return '第 1 天';
    return text(env.当前时间 || env.时间 || env.日期) || '第 1 天';
  }
  function formTime(S) {
    var env = S && (S.环境 || S.世界状态), clock = envTime(S);
    var date = env && text(env.日期);
    if (date && /^\d{1,2}[:：]\d{2}/.test(clock)) return date.indexOf(clock) < 0 ? date + ' ' + clock : date;
    return clock;
  }
  function envLoc(S) {
    var env = S && (S.环境 || S.世界状态);
    return env && typeof env === 'object' ? (text(env.当前位置 || env.地点 || env.场景) || '') : '';
  }

  function displayTime(e) {
    var raw = text(e.时间) || text(e.更新时间), day = dayOf(e);
    // 单独热更新到旧外壳时，保留原始日期及原有剧情天筛选。
    if (!TW.ui.storyTime) return {
      day: day, group: day == null ? (raw || '未标日期') : '第 ' + day + ' 天',
      clock: day == null ? '' : raw.replace(/第\s*\d+\s*天/, '').trim(), order: day == null ? -1 : day
    };
    var when = TW.ui.storyTime(raw);
    if (when.group === '未标日期' && when.clock && day != null) return TW.ui.storyTime('第 ' + day + ' 天 ' + when.clock);
    return when;
  }

  function events(S) {
    var src = S && S.近期事件;
    if (!src || typeof src !== 'object') return [];
    return Object.keys(src).map(function (k, i) {
      var e = src[k] && typeof src[k] === 'object' ? src[k] : {};
      var title = text(e.标题) || text(e.摘要) || k;
      var body = text(e.内容) || (text(e.标题) ? text(e.摘要) : '');
      var evtNumMatch = /(\d+)$/.exec(k);
      var when = displayTime(e);
      return {
        key: k,
        i: i,
        numOrder: evtNumMatch ? Number(evtNumMatch[1]) : i,
        e: e,
        type: text(e.类型) || '事件',
        title: title,
        body: body === title ? '' : body,
        day: dayOf(e),
        when: when,
        imp: Number(e.重要度),
        archive: text(e.类型) === '阶段归档',
      };
    });
  }

  function nextEvtId(list) {
    var maxNum = 0;
    list.forEach(function (x) {
      var m = /^EVT(\d+)$/i.exec(x.key);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    });
    var next = String(maxNum + 1);
    while (next.length < 3) next = '0' + next;
    return 'EVT' + next;
  }

  /* ---- 星月 2.5.0 事件压缩算法（保留最多 9 条 + 1 条阶段归档 = 总数 <= 10） ---- */
  function buildCompressionPlan(S) {
    var all = events(S);
    var existingArchive = all.filter(function (x) { return x.archive; })[0] || null;
    var normal = all.filter(function (x) { return !x.archive; });
    normal.sort(function (a, b) {
      return (b.day == null ? -1 : b.day) - (a.day == null ? -1 : a.day) || b.numOrder - a.numOrder || b.i - a.i;
    });
    var keepCap = Math.min(9, Math.max(1, normal.length > 9 ? 9 : Math.floor(normal.length / 2)));
    var keepMap = {};
    var keepList = [];
    function take(item) {
      if (!item || keepMap[item.key] || keepList.length >= keepCap) return false;
      keepMap[item.key] = true;
      keepList.push(item);
      return true;
    }
    // 1) 最近 4 条
    normal.slice(0, 4).forEach(take);
    // 2) 重要度最高 2 条
    normal.slice().sort(function (a, b) { return (isFinite(b.imp) ? b.imp : 0) - (isFinite(a.imp) ? a.imp : 0); }).forEach(function (x) {
      if (keepList.length < Math.min(keepCap, 6)) take(x);
    });
    // 3) 涉及角色/关系/任务 2 条
    var roleNames = S && S.角色档案 && typeof S.角色档案 === 'object' ? Object.keys(S.角色档案) : [];
    var relPicked = 0;
    normal.forEach(function (x) {
      if (relPicked >= 2) return;
      var part = text(x.e.参与者);
      var hit = x.type === '关系' || roleNames.some(function (rn) { return rn && part.indexOf(rn) >= 0; });
      if (hit && take(x)) relPicked++;
    });
    // 4) 仍有后续钩子 1 条
    var hookPicked = 0;
    normal.forEach(function (x) {
      if (hookPicked >= 1) return;
      if (text(x.e.后续钩子) && take(x)) hookPicked++;
    });
    // 5) 不足 keepCap 按新近补足
    normal.forEach(take);

    var toArchive = normal.filter(function (x) { return !keepMap[x.key]; });
    // 按时间正序拼装归档摘要
    toArchive.reverse();
    var firstId = toArchive.length ? toArchive[0].key : 'EVT001';
    var lastId = toArchive.length ? toArchive[toArchive.length - 1].key : firstId;
    var archiveId = existingArchive ? existingArchive.key : ('阶段归档-' + firstId + '-' + lastId);

    var peopleSet = {};
    var summaries = [];
    var impacts = [];
    var hooks = [];
    if (existingArchive) {
      text(existingArchive.e.参与者).split(/[、,，\s]+/).filter(Boolean).forEach(function (p) { peopleSet[p] = 1; });
      if (text(existingArchive.e.摘要)) summaries.push(text(existingArchive.e.摘要));
      if (text(existingArchive.e.影响)) impacts.push(text(existingArchive.e.影响));
      if (text(existingArchive.e.后续钩子)) hooks.push(text(existingArchive.e.后续钩子));
    }
    toArchive.forEach(function (x) {
      text(x.e.参与者).split(/[、,，\s]+/).filter(Boolean).forEach(function (p) { peopleSet[p] = 1; });
      summaries.push('[' + (text(x.e.时间) || x.key) + '] ' + (text(x.e.摘要) || x.title));
      if (text(x.e.影响)) impacts.push(text(x.e.影响));
      if (text(x.e.后续钩子)) hooks.push(text(x.e.后续钩子));
    });

    var archiveObj = {
      事件id: archiveId,
      时间: toArchive.length ? ((text(toArchive[0].e.时间) || firstId) + ' ～ ' + (text(toArchive[toArchive.length - 1].e.时间) || lastId)) : envTime(S),
      地点: toArchive.map(function (x) { return text(x.e.地点); }).filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 4).join('、') || envLoc(S) || '多地',
      类型: '阶段归档',
      参与者: Object.keys(peopleSet).slice(0, 10).join('、') || '主角',
      摘要: summaries.join('；').slice(0, 500),
      影响: impacts.filter(function (v, i, a) { return a.indexOf(v) === i; }).join('；').slice(0, 320) || '已保留阶段关键后果',
      后续钩子: hooks.filter(function (v, i, a) { return a.indexOf(v) === i; }).join('；').slice(0, 260) || '无未结清钩子',
      重要度: 85,
      更新时间: envTime(S),
    };

    return {
      total: all.length,
      keepList: keepList,
      toArchive: toArchive,
      existingArchive: existingArchive,
      archiveId: archiveId,
      archiveObj: archiveObj,
    };
  }

  function detectMemoryRuleStatus() {
    try {
      var stCtx = window.SillyTavern && window.SillyTavern.getContext && window.SillyTavern.getContext();
      var ch = stCtx && stCtx.characters && stCtx.characters[stCtx.characterId];
      var meta = ch && ch.data && ch.data.extensions && ch.data.extensions.tw_uniphone_suite;
      if (meta && meta.modules && meta.modules.memory) return { ok: true, label: '已通过 UniPhone 套件注入近期事件记忆规则' };
      var entries = ch && ch.data && ch.data.character_book && ch.data.character_book.entries;
      if (Array.isArray(entries)) {
        var hit = entries.some(function (e) {
          var t = String((e && (e.comment || e.name)) || '') + ' ' + String((e && e.content) || '');
          return t.indexOf('近期事件') >= 0 && (t.indexOf('事件压缩check') >= 0 || t.indexOf('事件字段check') >= 0);
        });
        if (hit) return { ok: true, label: '已在当前角色世界书中检测到「近期事件」更新规则' };
      }
    } catch (e) {}
    return { ok: false, label: '未检测到世界书更新规则（可在 ST 插件面板勾选「MVU 记忆模块」一键补装）' };
  }

  function notifySync(pathArr) {
    try {
      window.dispatchEvent(new CustomEvent('tw-var-tree-sync', { detail: { source: 'memory', path: pathArr.join('/'), ts: Date.now() } }));
    } catch (e) {}
  }

  function commitArchive(plan, customSummary) {
    var obj = Object.assign({}, plan.archiveObj);
    if (customSummary) {
      if (customSummary.摘要) obj.摘要 = String(customSummary.摘要).slice(0, 600);
      if (customSummary.影响) obj.影响 = String(customSummary.影响).slice(0, 360);
      if (customSummary.后续钩子) obj.后续钩子 = String(customSummary.后续钩子).slice(0, 300);
    }
    var p = TW.vars.set(['近期事件', plan.archiveId], obj);
    plan.toArchive.forEach(function (x) {
      if (x.key !== plan.archiveId) {
        p = p.then(function () { return TW.vars.remove(['近期事件', x.key]).catch(function () {}); });
      }
    });
    return p.then(function () {
      notifySync(['近期事件']);
    });
  }

  // ---- 事件流 ----
  function toolbar(all, ctx) {
    var over = all.length > COMPRESS_THRESHOLD;
    var h = '<div class="mem-bar">';
    h += '<div class="mem-bar-info"><b>MVU 近期事件（' + all.length + ' 条）</b>' +
      (over ? '<span class="mem-warn-pill">超 20 条建议压缩</span>' : '<small>剧情时间线</small>') +
    '</div>';
    h += '<div class="mem-bar-acts">';
    h += '<button type="button" class="mem-btn is-pri" data-ph-act="' + ctx.act('openadd') + '">+ 记一笔</button>';
    if (all.length >= 2) {
      h += '<button type="button" class="mem-btn' + (over ? ' is-warn' : '') + '" data-ph-act="' + ctx.act('opencompress') + '">阶段压缩</button>';
    }
    h += '<button type="button" class="mem-btn" data-ph-act="' + ctx.act('opencheck') + '">体检</button>';
    h += '</div></div>';
    return h;
  }

  function strip(list, ctx) {
    var days = list.map(function (x) { return x.when.day; }).filter(function (d) { return d != null; });
    if (!days.length) return '';
    var lo = Math.min.apply(null, days), hi = Math.max.apply(null, days), cols = '';
    if (hi - lo > 13) lo = hi - 13;
    for (var d = lo; d <= hi; d++) {
      var on = list.filter(function (x) { return x.when.day === d; }), dots = on.slice(0, 4).map(function (x) { return '<i style="--c:' + typeColor(x.type) + '"></i>'; }).join('') + (on.length > 4 ? '<em>+' + (on.length - 4) + '</em>' : '');
      cols += '<button type="button" class="mem-day' + (st.day === d ? ' mem-sel' : '') + (on.length ? '' : ' mem-quiet') + '" aria-pressed="' + (st.day === d) + '"' + (on.length ? ' data-ph-act="' + ctx.act('day', d) + '"' : ' disabled') + '><span class="mem-dots">' + dots + '</span><b>' + d + '</b></button>';
    }
    return '<section class="mem-strip"><div class="mem-strip-head"><span>活动带</span>' + (st.day != null || st.type ? '<button type="button" class="mem-clear" data-ph-act="' + ctx.act('clear') + '">清除筛选</button>' : '<small>第 ' + lo + '–' + hi + ' 天 · 点一天只看那天</small>') + '</div><div class="mem-days">' + cols + '</div></section>';
  }

  function typeChips(list, ctx) {
    var count = {};
    list.forEach(function (x) { count[x.type] = (count[x.type] || 0) + 1; });
    var types = Object.keys(count);
    if (types.length < 2) return '';
    return TW.ui.chips([{ key: '', label: '全部', count: list.length }].concat(types.map(function (t) { return { key: t, label: '<i class="mem-dot" style="--c:' + typeColor(t) + '"></i>' + esc(t), count: count[t], html: true }; })), st.type, function (k) { return ctx.act('type', k); });
  }

  function eventRow(x, ctx) {
    var e = x.e, open = !!st.open[x.key], c = typeColor(x.type), imp = isFinite(x.imp) ? Math.max(0, Math.min(100, x.imp)) : null;
    if (x.archive) {
      return '<div class="mem-archive" style="--c:' + c + '"><div class="mem-arch-hd"><b>阶段归档 · ' + esc(x.key.replace(/^阶段归档-/, '')) + '</b><div class="mem-ev-ops">' +
        '<button type="button" class="mem-op" data-ph-act="' + ctx.act('openedit', x.key) + '">编辑</button>' +
        '<button type="button" class="mem-op is-del" data-ph-act="' + ctx.act('askdel', x.key) + '">删</button>' +
      '</div></div><p>' + esc(x.body || x.title) + '</p>' +
      (text(e.影响) ? '<p class="mem-arch-sub"><b>影响：</b>' + esc(e.影响) + '</p>' : '') +
      (text(e.后续钩子) ? '<p class="mem-arch-sub"><b>未结钩子：</b>' + esc(e.后续钩子) + '</p>' : '') +
      '</div>';
    }
    var meta = [text(e.地点) ? '<span>' + TW.ui.glyph('pin') + esc(e.地点) + '</span>' : '', text(e.参与者) ? '<span>' + TW.ui.glyph('users') + esc(TW.ui.personLabel ? TW.ui.personLabel(ctx.S, e.参与者) : e.参与者) + '</span>' : ''].join('');
    var more = [['事件id', e.事件id || x.key], ['影响', e.影响], ['后续钩子', e.后续钩子], ['状态', e.状态], ['更新于', e.更新时间]].filter(function (p) { return text(p[1]); });
    return '<article class="mem-ev' + (imp != null && imp >= 70 ? ' mem-key' : '') + '" style="--c:' + c + '">' +
      '<div class="mem-rail" aria-hidden="true"><i></i></div>' +
      '<div class="mem-card-wrap">' +
        '<button type="button" class="mem-card" aria-expanded="' + open + '" data-ph-act="' + ctx.act('open', x.key) + '">' +
          '<div class="mem-top"><span class="mem-type">' + esc(x.type) + '</span>' + (x.when.clock ? '<time>' + esc(x.when.clock) + '</time>' : '') + (imp != null ? '<span class="mem-imp" title="重要度 ' + imp + '"><i style="width:' + imp + '%"></i></span>' : '') + '</div>' +
          '<b class="mem-title">' + esc(x.title) + '</b>' + (x.body ? '<p class="mem-body">' + esc(x.body) + '</p>' : '') +
          (meta ? '<div class="mem-meta">' + meta + '</div>' : '') +
          (open && more.length ? '<dl class="mem-more">' + more.map(function (p) { return '<dt>' + p[0] + '</dt><dd>' + esc(p[1]) + '</dd>'; }).join('') + '</dl>' : '') +
        '</button>' +
        (open ? '<div class="mem-ev-foot">' +
          '<button type="button" class="mem-op" data-ph-act="' + ctx.act('openedit', x.key) + '">编辑 10 字段</button>' +
          '<button type="button" class="mem-op is-del" data-ph-act="' + ctx.act('askdel', x.key) + '">删除</button>' +
        '</div>' : '') +
      '</div></article>';
  }

  function feed(S, ctx) {
    var all = events(S);
    var h = toolbar(all, ctx);
    if (st.tip) h += TW.ui.status(st.tip, st.bad);
    if (!all.length) return h + TW.ui.empty('clock', '最近风平浪静', '点上方「+ 记一笔」手动记录，或在 ST 插件面板启用「MVU 记忆模块」让剧情自动同步。');
    if (st.type && !all.some(function (x) { return x.type === st.type; })) st.type = '';
    if (st.day != null && !all.some(function (x) { return x.when.day === st.day; })) st.day = null;
    var list = all.filter(function (x) { return (st.day == null || x.when.day === st.day) && (!st.type || x.type === st.type); });
    list.sort(newest);
    h += strip(all, ctx) + typeChips(all, ctx);
    if (!list.length) return h + TW.ui.empty('filter', '没有符合的事件', '换一天或换个类型看看。');
    h += '<div class="mem-line">';
    var last;
    list.forEach(function (x) {
      var g = x.when.group;
      if (g !== last) { h += '<h3 class="mem-group">' + esc(g) + '</h3>'; last = g; }
      h += eventRow(x, ctx);
    });
    return h + '</div>';
  }

  /* ---- 浮层面板（新增/编辑 10 字段、删除确认、阶段归档压缩、记忆体检） ---- */
  function viewOverlay(ctx) {
    var sh = st.sheet;
    if (!sh) return '';
    var closeAct = ctx.act('closesheet');

    if (sh.kind === 'form') {
      var f = sh.form;
      var bodyF = '<div class="mem-form">' +
        '<div class="mem-grid2">' +
          '<label class="mem-f"><span>事件id</span><input class="mem-in" data-tw-f="mf-id" data-mem-f="事件id" value="' + esc(f.事件id) + '"' + (sh.isEdit ? ' readonly' : '') + '></label>' +
          '<label class="mem-f"><span>重要度（0~100）</span><input class="mem-in" type="number" min="0" max="100" data-tw-f="mf-imp" data-mem-f="重要度" value="' + esc(String(f.重要度)) + '"></label>' +
        '</div>' +
        '<div class="mem-grid2">' +
          '<label class="mem-f"><span>时间</span><input class="mem-in" data-tw-f="mf-time" data-mem-f="时间" placeholder="如：7月18日 16:30 或第 1 天" value="' + esc(f.时间) + '"></label>' +
          '<label class="mem-f"><span>地点</span><input class="mem-in" data-tw-f="mf-loc" data-mem-f="地点" placeholder="事件发生地点" value="' + esc(f.地点) + '"></label>' +
        '</div>' +
        '<label class="mem-f"><span>类型</span><div class="mem-type-picks">' +
          TYPE_CHOICES.concat(f.类型 === '阶段归档' ? ['阶段归档'] : []).map(function (t) {
            return '<button type="button" class="mem-tp" aria-pressed="' + (f.类型 === t) + '" data-ph-act="' + ctx.act('picktype', t) + '">' + esc(t) + '</button>';
          }).join('') +
        '</div></label>' +
        '<label class="mem-f"><span>参与者</span><input class="mem-in" data-tw-f="mf-who" data-mem-f="参与者" placeholder="主要角色名，顿号分隔" value="' + esc(f.参与者) + '"></label>' +
        '<label class="mem-f"><span>摘要（发生了什么）</span><textarea class="mem-ta" rows="2" data-tw-f="mf-sum" data-mem-f="摘要" placeholder="简要概括发生的事">' + esc(f.摘要) + '</textarea></label>' +
        '<label class="mem-f"><span>影响（变量化后果）</span><textarea class="mem-ta" rows="2" data-tw-f="mf-impct" data-mem-f="影响" placeholder="关系、任务、资源或状态变化">' + esc(f.影响) + '</textarea></label>' +
        '<label class="mem-f"><span>后续钩子（未解决风险/伏笔）</span><input class="mem-in" data-tw-f="mf-hook" data-mem-f="后续钩子" placeholder="下一步触发点或待办线索" value="' + esc(f.后续钩子) + '"></label>' +
        '<div class="mem-form-acts">' +
          '<button type="button" class="mem-btn" data-ph-act="' + closeAct + '">取消</button>' +
          '<button type="button" class="mem-btn is-pri" data-ph-act="' + ctx.act('saveform') + '">保存至变量</button>' +
        '</div></div>';
      return TW.ui.sheet(sh.isEdit ? ('编辑事件 · ' + f.事件id) : '新增近期事件（10 字段）', [{ html: bodyF }], closeAct);
    }

    if (sh.kind === 'del') {
      var bodyD = '<div class="mem-form">' +
        '<p class="mem-note">确定删除事件「' + esc(sh.key) + '」？将从最新楼层 <code>近期事件</code> 中移除。</p>' +
        '<div class="mem-form-acts">' +
          '<button type="button" class="mem-btn" data-ph-act="' + closeAct + '">取消</button>' +
          '<button type="button" class="mem-btn is-del-fill" data-ph-act="' + ctx.act('dodel', sh.key) + '">确认删除</button>' +
        '</div></div>';
      return TW.ui.sheet('确认删除事件', [{ html: bodyD }], closeAct);
    }

    if (sh.kind === 'compress') {
      var plan = buildCompressionPlan(ctx.S);
      var afterCount = plan.total - plan.toArchive.length + (plan.toArchive.length && !plan.existingArchive ? 1 : 0);
      function previewEvent(x) {
        var title = Array.from(text(x.title)), time = text(x.e.时间) || text(x.e.更新时间) || '未标日期';
        return '<small>' + esc(x.key + ' · ' + time) + '<br>' + esc(title.slice(0, 24).join('') + (title.length > 24 ? '…' : '')) + '</small>';
      }
      var bodyC = '<div class="mem-form">' +
        '<p class="mem-note">当前 <b>' + plan.total + '</b> 条，归档后预计 <b>' + afterCount + '</b> 条。</p>' +
        (plan.toArchive.length ? (
          '<p class="mem-note mem-archive-notice">' + (afterCount >= plan.total ? '<strong>这次归档不会减少条数。</strong>' : '') + '合并后会移除对应原记录。归档顺序可能与时间线不同，请核对下方清单。</p>' +
          '<div class="mem-preview-box"><b>将合并到摘要（' + plan.toArchive.length + ' 条）</b>' + plan.toArchive.map(previewEvent).join('') + '</div>' +
          '<div class="mem-preview-box"><b>保留原记录（' + plan.keepList.length + ' 条）</b>' + plan.keepList.map(previewEvent).join('') + '</div>' +
          '<div class="mem-preview-box"><b>' + (plan.existingArchive ? '更新归档' : '新建归档') + ' · ' + esc(plan.archiveId) + '</b><small>本地摘要预览</small><small>' + esc(plan.archiveObj.摘要.slice(0, 180)) + (plan.archiveObj.摘要.length > 180 ? '…' : '') + '</small></div>' +
          '<div class="mem-form-acts">' +
            '<button type="button" class="mem-btn is-pri" data-ph-act="' + ctx.act('docompress', 'local') + '"' + (st.busy ? ' disabled' : '') + '>本地规则归档（0 额度）</button>' +
            '<button type="button" class="mem-btn" data-ph-act="' + ctx.act('docompress', 'ai') + '"' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? 'AI 压缩中…' : 'AI 深度摘要归档') + '</button>' +
          '</div>'
        ) : '<p class="mem-note">当前事件条数较少，暂无需要合并归档的旧条目。</p><div class="mem-form-acts"><button type="button" class="mem-btn" data-ph-act="' + closeAct + '">知道了</button></div>') +
      '</div>';
      return TW.ui.sheet('MVU 阶段归档压缩', [{ html: bodyC }], closeAct);
    }

    if (sh.kind === 'check') {
      var all = events(ctx.S);
      var rule = detectMemoryRuleStatus();
      var missingFields = 0;
      all.forEach(function (x) {
        REQ_FIELDS.forEach(function (fk) { if (x.e[fk] === undefined) missingFields++; });
      });
      var bodyK = '<div class="mem-form">' +
        '<dl class="mem-check-kv">' +
          '<div><dt>当前事件数</dt><dd>' + all.length + ' 条（建议阈值 ≤ ' + COMPRESS_THRESHOLD + ' 条）</dd></div>' +
          '<div><dt>10 字段体检</dt><dd>' + (missingFields === 0 ? '全部事件字段完整' : ('共发现 ' + missingFields + ' 处缺省字段（编辑保存时自动补全）')) + '</dd></div>' +
          '<div><dt>世界书规则</dt><dd class="' + (rule.ok ? 'is-ok' : 'is-warn') + '">' + esc(rule.label) + '</dd></div>' +
        '</dl>' +
        '<div class="mem-form-acts"><button type="button" class="mem-btn is-pri" data-ph-act="' + closeAct + '">完成</button></div>' +
      '</div>';
      return TW.ui.sheet('MVU 记忆系统体检', [{ html: bodyK }], closeAct);
    }
    return '';
  }

  TW.register({
    id: 'memory',
    view: function (ctx) {
      contentEnsureScope();
      var h = TW.ui.tabHead(TABS, [], ctx.back);
      if (tabIdx === 1) h += TW.content.composer('search') + TW.content.searches();
      else if (tabIdx === 2) h += TW.content.composer('news') + TW.content.drafts();
      else h += feed(ctx.S, ctx);
      return h;
    },
    overlay: viewOverlay,
    actions: {
      day: function (ctx, d) { d = Number(d); st.day = st.day === d ? null : d; },
      type: function (ctx, t) { st.type = t; },
      open: function (ctx, k) { st.open[k] = !st.open[k]; },
      clear: function () { st.day = null; st.type = ''; },
      closesheet: function () { st.sheet = null; },
      opencheck: function () { st.sheet = { kind: 'check' }; },
      opencompress: function () { st.sheet = { kind: 'compress' }; },
      openadd: function (ctx) {
        var id = nextEvtId(events(ctx.S));
        var nowT = formTime(ctx.S);
        st.sheet = {
          kind: 'form',
          isEdit: false,
          form: {
            事件id: id,
            时间: nowT,
            地点: envLoc(ctx.S),
            类型: '发现',
            参与者: '',
            摘要: '',
            影响: '',
            后续钩子: '',
            重要度: 60,
            更新时间: nowT,
          },
        };
      },
      openedit: function (ctx, key) {
        var src = ctx.S && ctx.S.近期事件 && ctx.S.近期事件[key];
        if (!src || typeof src !== 'object') return;
        st.sheet = {
          kind: 'form',
          isEdit: true,
          form: {
            事件id: text(src.事件id) || key,
            时间: text(src.时间),
            地点: text(src.地点),
            类型: text(src.类型) || '发现',
            参与者: text(src.参与者),
            摘要: text(src.摘要 || src.标题),
            影响: text(src.影响),
            后续钩子: text(src.后续钩子),
            重要度: isFinite(Number(src.重要度)) ? Number(src.重要度) : 50,
            更新时间: text(src.更新时间) || envTime(ctx.S),
          },
        };
      },
      picktype: function (ctx, t) {
        if (st.sheet && st.sheet.kind === 'form') st.sheet.form.类型 = t;
      },
      saveform: function (ctx) {
        if (!st.sheet || st.sheet.kind !== 'form') return;
        var f = st.sheet.form;
        var id = text(f.事件id);
        if (!id) { tip('请填写事件id', true); return; }
        if (!text(f.摘要)) { tip('请填写事件摘要', true); return; }
        var rec = {
          事件id: id,
          时间: text(f.时间) || envTime(ctx.S),
          地点: text(f.地点) || '未知',
          类型: text(f.类型) || '日常',
          参与者: text(f.参与者) || '主角',
          摘要: text(f.摘要),
          影响: text(f.影响) || '待观察',
          后续钩子: text(f.后续钩子) || '',
          重要度: Math.max(0, Math.min(100, Number(f.重要度) || 50)),
          更新时间: envTime(ctx.S),
        };
        TW.vars.set(['近期事件', id], rec).then(function () {
          st.sheet = null;
          notifySync(['近期事件', id]);
          tip('已保存事件 ' + id);
          TW.redraw('memory');
        }, function (e) {
          tip('保存失败：' + (e && e.message ? e.message : e), true);
          TW.redraw('memory');
        });
        return false;
      },
      askdel: function (ctx, key) { st.sheet = { kind: 'del', key: key }; },
      dodel: function (ctx, key) {
        TW.vars.remove(['近期事件', key]).then(function () {
          st.sheet = null;
          notifySync(['近期事件', key]);
          tip('已删除事件 ' + key);
          TW.redraw('memory');
        }, function (e) {
          tip('删除失败：' + (e && e.message ? e.message : e), true);
          TW.redraw('memory');
        });
        return false;
      },
      docompress: function (ctx, modeKind) {
        var plan = buildCompressionPlan(ctx.S);
        if (!plan.toArchive.length) { st.sheet = null; tip('当前没有需要压缩的旧事件'); return; }
        if (modeKind !== 'ai') {
          st.busy = true;
          commitArchive(plan, null).then(function () {
            st.busy = false; st.sheet = null;
            tip('已完成本地规则归档：合并 ' + plan.toArchive.length + ' 条旧事件 → ' + plan.archiveId);
            TW.redraw('memory');
          }, function (e) {
            st.busy = false;
            tip('归档失败：' + (e && e.message ? e.message : e), true);
            TW.redraw('memory');
          });
          return false;
        }
        var runAi = function () {
          if (!TW.diy || typeof TW.diy.callModel !== 'function') {
            tip('当前环境模型接口未就绪，可改用本地规则归档', true);
            TW.redraw('memory');
            return;
          }
          st.busy = true; tip('正在调用模型压缩阶段摘要…'); TW.redraw('memory');
          var lines = plan.toArchive.map(function (x) {
            return x.key + ' [' + text(x.e.时间) + ' ' + text(x.e.地点) + ' ' + text(x.e.参与者) + '] ' + text(x.e.摘要) + ' | 影响：' + text(x.e.影响) + ' | 钩子：' + text(x.e.后续钩子);
          }).join('\n');
          TW.diy.callModel(
            '你是角色扮演 MVU 记忆压缩器。请把给定的旧事件压缩成 JSON 对象 {"摘要":"...","影响":"...","后续钩子":"..."}，不得丢弃关键角色名、关系变化、任务结果、物品得失与未结清伏笔。只输出 JSON。',
            lines,
            'tw.memory.compress'
          ).then(function (raw) {
            var parsed = null;
            var m = /\{[\s\S]*\}/.exec(String(raw || ''));
            if (m) { try { parsed = JSON.parse(m[0]); } catch (e) {} }
            return commitArchive(plan, parsed);
          }).then(function () {
            st.busy = false; st.sheet = null;
            tip('已完成 AI 深度摘要归档：合并 ' + plan.toArchive.length + ' 条旧事件 → ' + plan.archiveId);
            TW.redraw('memory');
          }, function (e) {
            st.busy = false;
            tip('AI 归档失败：' + (e && e.message ? e.message : e), true);
            TW.redraw('memory');
          });
        };
        if (TW.agentGuard && typeof TW.agentGuard.confirm === 'function') {
          TW.agentGuard.confirm({
            title: 'MVU 记忆 · AI 深度摘要归档',
            reason: '将 ' + plan.toArchive.length + ' 条旧事件交由模型提炼为紧凑阶段归档（保留关键角色/后果/伏笔）',
            estCalls: '1 次额外模型请求',
          }).then(function (ok) {
            if (!ok) { tip('已取消 AI 归档（可改选 0 额度本地规则归档）'); TW.redraw('memory'); return; }
            runAi();
          });
        } else {
          runAi();
        }
        return false;
      },
    },
    mounted: function (ctx, el, lay) {
      var days = el.querySelector('.mem-days'), chips = el.querySelector('.tw-chips');
      if (days) { TW.ui.dragScroll(days); var sel = days.querySelector('.mem-sel'); if (sel) TW.ui.revealActive(days); else days.scrollLeft = days.scrollWidth; }
      if (chips) { TW.ui.dragScroll(chips); TW.ui.revealActive(chips); }
      if (lay) {
        lay.querySelectorAll('[data-mem-f]').forEach(function (inp) {
          if (inp.__memBound) return;
          inp.__memBound = true;
          inp.addEventListener('input', function () {
            if (st.sheet && st.sheet.kind === 'form') st.sheet.form[inp.getAttribute('data-mem-f')] = inp.value;
          });
        });
      }
    },
    leave: function () { st.day = null; st.type = ''; st.open = {}; st.sheet = null; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
