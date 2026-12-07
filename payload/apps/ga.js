/* UniPhone Runtime App Module: ga (相册) · v1.2.1 · hash=7bc8591d3b17 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("ga", { id: "ga", name: "相册", version: "1.2.1", hash: "7bc8591d3b17", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/ga.js ---- */
/* 相册（契约 APP，id 沿用 ga）
 * 专注看图、分类筛选、缩放翻图、单图重绘、备份导入导出与旧图恢复；
 * 全部生图创作、角色词库、画风场景与渠道参数已独立拆分至「AI 绘坊（paint）」，顶栏与更多菜单均提供一键直达入口。 */
(function () {
  var PAGE = 60;
  var COLS = [2, 3, 4, 5, 6];
  var COLS_KEY = 'tw_album_cols';

  var st = {
    filter: 'all',
    page: 0,
    open: '',
    sheet: '', // '' | 'menu' | 'import' | 'recovery' | 'del'
    sheetErr: '',
    delId: '',
    returnOpen: '',
    impBatch: null,
    recLoading: false,
    recRows: [],
    toTop: false,
    chipScroll: 0,
    cols: readCols()
  };
  var loaded = {}, inflight = {};
  var epoch = null, scope = null;

  function readCols() {
    try { var n = Number(localStorage.getItem(COLS_KEY)); return COLS.indexOf(n) >= 0 ? n : 3; } catch (e) { return 3; }
  }
  function setCols(n) {
    n = Math.max(COLS[0], Math.min(COLS[COLS.length - 1], Math.round(n)));
    if (n === st.cols) return false;
    st.cols = n;
    try { localStorage.setItem(COLS_KEY, String(n)); } catch (e) {}
    return true;
  }

  function all() {
    giEnsure();
    giProbeRoles();
    if (giEpoch !== epoch) { epoch = giEpoch; loaded = {}; inflight = {}; }
    if (giScope !== scope) {
      scope = giScope;
      st.filter = 'all';
      st.page = 0;
      st.open = '';
      st.sheet = '';
      st.sheetErr = '';
      st.impBatch = null;
      st.recRows = [];
      st.chipScroll = 0;
    }
    return ((giStore && giStore.entries) || []).filter(function (x) { return x.status !== 'deleted'; }).concat(giRoleEntries());
  }
  function listOf(rows) { return st.filter === 'all' ? rows : rows.filter(function (x) { return x.source === st.filter; }); }
  function label(x) { return x.title || x.description || GI_LABELS[x.source] || '图片'; }
  function when(ts) { var d = new Date(Number(ts) || 0); return isNaN(d) || !ts ? '' : (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function pendingCount() { return Object.keys(giPending || {}).length; }

  function img(x) {
    var src = loaded[x.id];
    return '<img data-ga-id="' + esc(x.id) + '" alt="' + esc(x.description || label(x)) + '" draggable="false"' + (src ? ' src="' + esc(src) + '" class="ga-ready"' : ' loading="lazy"') + '>';
  }
  function tile(x, ctx) {
    return '<button class="ga-tile" type="button" data-ph-act="' + ctx.act('open', x.id) + '" aria-label="' + esc(label(x)) + '">' +
      '<span class="ga-ph">' + img(x) + '</span>' +
      '<span class="ga-cap">' + esc(label(x)) + '</span></button>';
  }

  function viewer(x, list, ctx) {
    var i = list.findIndex(function (y) { return y.id === x.id; });
    var role = x.source === 'avatar' || x.source === 'portrait';
    var canRepaint = x.source !== 'live';
    var busy = !!giOp || pendingCount() > 0;
    var charInfo = Array.isArray(x.chars) && x.chars.length
      ? x.chars.map(function (c) { return c.name + (c.pos && c.pos !== 'auto' ? '(' + ({ left: '左', middle: '中', right: '右' }[c.pos] || '') + ')' : ''); }).join(' · ')
      : (x.author && x.author !== '__player__' ? x.author : '');
    var meta = [GI_LABELS[x.source], charInfo, when(x.createdAt)].filter(Boolean).join(' · ');
    return '<section class="ga-viewer" role="dialog" aria-modal="true" aria-label="' + esc(label(x)) + '" data-tw-esc="' + ctx.act('close') + '">' +
      '<div class="ga-viewer-top">' + TW.ui.iconBtn('close', '关闭', ctx.act('close')) +
        '<span>' + (i >= 0 ? (i + 1) + ' / ' + list.length : '') + '</span>' +
        '<span class="ga-viewer-nav">' +
          TW.ui.iconBtn('left', '上一张', ctx.act('step', -1), { disabled: i <= 0 }) +
          TW.ui.iconBtn('right', '下一张', ctx.act('step', 1), { disabled: i < 0 || i >= list.length - 1 }) +
        '</span></div>' +
      '<div class="ga-viewer-img" data-ga-zoom>' + img(x) + '</div>' +
      '<div class="ga-viewer-info"><b>' + esc(label(x)) + '</b>' +
        (x.description && x.description !== x.title ? '<p>' + esc(x.description) + '</p>' : '') +
        (meta ? '<small>' + esc(meta) + '</small>' : '') +
      '</div>' +
      '<div class="ga-viewer-actions">' +
        TW.ui.btn('下载', ctx.act('download', x.id), 'tonal', 'download') +
        (canRepaint ? TW.ui.btn('重新生成', ctx.act('repaint', x.id), 'tonal', 'redo', { disabled: busy }) : '') +
        (role && x.roleMeta ? TW.ui.btn(x.active ? '正在使用' : ('设为' + GI_LABELS[x.source]), ctx.act('applyrole', x.id), 'tonal', 'user', { disabled: !!x.active || busy }) : '') +
        TW.ui.btn('删除', ctx.act('askdel', x.id), 'danger', 'trash', { disabled: busy }) +
      '</div></section>';
  }

  function renderSheet(ctx) {
    var k = st.sheet;
    if (!k) return '';
    var closeAct = ctx.act('closesheet');
    var busy = !!giOp;

    if (k === 'menu') {
      var catName = st.filter === 'all' ? '全部' : (GI_LABELS[st.filter] || st.filter);
      return TW.ui.sheet('相册操作', [
        { html: TW.ui.seg('缩略图', [[2, '大'], [3, '中'], [4, '小'], [6, '更小']], st.cols, function (n) { return ctx.act('cols', n); }) },
        { icon: 'palette', label: '打开 AI 绘坊', desc: '画布创作、角色词库、画风场景与免智绘姬渠道参数', act: ctx.act('openpaint', 0) },
        { icon: 'download', label: '备份导出（' + catName + '）', desc: '导出为 .gallery.json 备份包，换设备可还原', act: ctx.act('export'), disabled: busy },
        { icon: 'upload', label: '导入备份', desc: '从本地备份文件合并还原相册图片', act: ctx.act('openimport'), disabled: busy },
        { icon: 'history', label: '旧图恢复', desc: '扫描本机数据库找回旧版角色头像与立绘', act: ctx.act('openrec') }
      ], closeAct, '图片仅保存在当前浏览器本地，清理缓存前请先导出备份。');
    }

    if (k === 'import') {
      var b = st.impBatch;
      var iBody = '<div class="ga-form">' +
        '<label class="ga-file-pick">' + TW.ui.glyph('upload') + '<span>' + esc(b ? ('重选文件（当前：' + b.fileName + '）') : '选择 .gallery.json / .json 备份文件') + '</span><input type="file" accept=".json,application/json" data-ga-import></label>' +
        (b ? (
          '<div class="ga-imp-summary">' +
            '<b>已解析 ' + b.total + ' 张图片</b>' +
            '<small>' + (b.extOnly ? ('含本机文件 ' + (b.total - b.extOnly) + ' 张，仅外链 ' + b.extOnly + ' 张。') : '全部包含完整图片数据。') + '合并进当前聊天相册，不会覆盖删除现有图片。</small>' +
          '</div>'
        ) : '<p class="ga-note">支持导入由相册导出的全量或分类备份文件（≤64MB）。</p>') +
        (st.sheetErr ? TW.ui.status(st.sheetErr, true) : '') +
        '<div class="tw-sheet-acts">' +
          TW.ui.btn('取消', closeAct, 'tonal') +
          TW.ui.btn(b ? ('确认导入 ' + b.total + ' 张') : '确认导入', ctx.act('doimport'), 'filled', 'check', { disabled: !b || busy }) +
        '</div></div>';
      return TW.ui.sheet('导入相册备份', [{ html: iBody }], closeAct);
    }

    if (k === 'recovery') {
      var rBody = '<div class="ga-form">' +
        (st.recLoading ? TW.ui.pending('正在扫描本机旧版媒体缓存…', '') :
          !st.recRows.length ? '<p class="ga-note">未发现当前卡角色名对应的旧版缓存图片；若有旧备份包，可通过「导入备份」还原。</p>' :
          '<div class="ga-rec-grid">' + st.recRows.map(function (row, idx) {
            return '<div class="ga-rec-card">' +
              (row.preview ? '<img src="' + esc(row.preview) + '" alt="">' : '<span class="ga-rec-empty">旧图</span>') +
              '<div class="ga-rec-meta"><b>' + esc(row.meta.name) + '</b><small>' + esc(GI_LABELS[row.meta.slot] + ' · ' + mediaVariantLabel(row.meta.variant)) + '</small></div>' +
              TW.ui.btn('认领', ctx.act('recoverone', idx), 'tonal', 'check', { disabled: busy }) +
            '</div>';
          }).join('') + '</div>') +
        (st.sheetErr ? TW.ui.status(st.sheetErr, true) : '') +
      '</div>';
      return TW.ui.sheet('旧图恢复', [{ html: rBody }], closeAct);
    }

    if (k === 'del') {
      var target = giFind(st.delId);
      if (!target) { st.sheet = ''; return ''; }
      var cancelDel = ctx.act('canceldel');
      var dBody = '<div class="tw-sheet-body">' +
        '<p class="tw-sheet-note">确认从本机删除「' + esc(label(target)) + '」？正在使用它的人物头像/立绘槽位会清空，聊天与动态里的原文字记录保留。</p>' +
        (st.sheetErr ? TW.ui.status(st.sheetErr, true) : '') +
        '<div class="tw-sheet-acts">' +
          TW.ui.btn('取消', cancelDel, 'tonal') +
          TW.ui.btn('确认删除', ctx.act('delok', target.id), 'danger', 'trash', { disabled: busy }) +
        '</div></div>';
      return TW.ui.sheet('删除图片', [{ html: dBody }], cancelDel);
    }

    return '';
  }

  function load(im) {
    var id = im.getAttribute('data-ga-id'), item = giFind(id);
    if (!item) return;
    var task = inflight[id] || (inflight[id] = giLoad(item));
    task.then(function (src) {
      delete inflight[id];
      if (!src) return;
      loaded[id] = src;
      if (im.isConnected) { im.addEventListener('load', function () { im.classList.add('ga-ready'); }, { once: true }); im.src = src; }
    }, function (e) {
      delete inflight[id];
      if (im.isConnected) { im.alt = giError(e); var box = im.closest('.ga-ph, .ga-viewer-img'); if (box) box.classList.add('ga-broken'); }
    });
  }

  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function bindGrid(grid) {
    var pts = {}, base = 0, ratio = 1, pinching = false, wheelAcc = 0;
    function list() { return Object.keys(pts).map(function (k) { return pts[k]; }); }
    grid.addEventListener('pointerdown', function (e) {
      e.stopPropagation();
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var p = list();
      if (p.length === 2) {
        pinching = true; base = dist(p[0], p[1]) || 1; ratio = 1;
        Object.keys(pts).forEach(function (k) { try { grid.setPointerCapture(Number(k)); } catch (x) {} });
        var r = grid.getBoundingClientRect();
        grid.style.transformOrigin = ((p[0].x + p[1].x) / 2 - r.left) + 'px ' + ((p[0].y + p[1].y) / 2 - r.top) + 'px';
      }
    });
    grid.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (!pinching) return;
      var p = list();
      if (p.length < 2) return;
      ratio = Math.max(0.5, Math.min(2, dist(p[0], p[1]) / base));
      grid.style.transform = 'scale(' + ratio + ')';
    });
    function up(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId];
      if (pinching && list().length < 2) {
        pinching = false;
        grid.style.transform = '';
        TW.ui.swallowClick(grid);
        if (setCols(st.cols / ratio)) render(true);
      }
    }
    grid.addEventListener('pointerup', up);
    grid.addEventListener('pointercancel', up);
    grid.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      wheelAcc += e.deltaY;
      if (Math.abs(wheelAcc) < 40) return;
      var changed = setCols(st.cols + (wheelAcc > 0 ? 1 : -1));
      wheelAcc = 0;
      if (changed) render(true);
    }, { passive: false });
  }

  function bindViewer(box, ctx) {
    var im = box.querySelector('img');
    if (!im) return;
    var s = 1, tx = 0, ty = 0, pts = {}, g = null, lastTap = 0;
    function list() { return Object.keys(pts).map(function (k) { return pts[k]; }); }
    function apply(anim) { im.style.transition = anim ? 'transform .2s ease, opacity .25s ease' : 'opacity .25s ease'; im.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')'; }
    function clampPan() {
      var r = box.getBoundingClientRect(), mx = Math.max(0, (im.offsetWidth * s - r.width) / 2), my = Math.max(0, (im.offsetHeight * s - r.height) / 2);
      tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty));
    }
    function zoomAt(ns, cx, cy, anim) {
      var r = box.getBoundingClientRect(), px = cx - (r.left + r.width / 2), py = cy - (r.top + r.height / 2);
      ns = Math.max(1, Math.min(5, ns));
      var k = ns / s; tx = px - (px - tx) * k; ty = py - (py - ty) * k; s = ns;
      if (s <= 1.001) { s = 1; tx = 0; ty = 0; }
      clampPan(); apply(anim);
    }
    box.addEventListener('pointerdown', function (e) {
      e.stopPropagation();
      try { box.setPointerCapture(e.pointerId); } catch (x) {}
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var p = list();
      if (p.length === 2) g = { kind: 'pinch', d: dist(p[0], p[1]) || 1, s: s };
      else if (p.length === 1) g = { kind: 'pan', x: e.clientX, y: e.clientY, tx: tx, ty: ty, moved: false };
    });
    box.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId] || !g) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var p = list();
      if (g.kind === 'pinch' && p.length === 2) {
        zoomAt(g.s * dist(p[0], p[1]) / g.d, (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
      } else if (g.kind === 'pan') {
        var dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) g.moved = true;
        if (s > 1) { tx = g.tx + dx; ty = g.ty + dy; clampPan(); apply(); }
        else { tx = dx * 0.35; apply(); }
      }
    });
    function up(e) {
      if (!pts[e.pointerId]) return;
      var last = pts[e.pointerId];
      delete pts[e.pointerId];
      if (!g) return;
      if (g.kind === 'pinch') { if (list().length < 2) { g = null; TW.ui.swallowClick(box); } return; }
      var dx = last.x - g.x, dy = last.y - g.y, moved = g.moved;
      g = null;
      if (s === 1) {
        tx = 0; apply(true);
        if (moved && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { runAction(ctx.act('step', dx < 0 ? 1 : -1)); return; }
      }
      if (moved) return;
      var now = Date.now();
      if (now - lastTap < 300) { zoomAt(s > 1 ? 1 : 2.5, last.x, last.y, true); lastTap = 0; } else lastTap = now;
    }
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', function (e) { delete pts[e.pointerId]; g = null; });
    box.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); }, { passive: false });
  }

  TW.register({
    id: 'ga',
    view: function (ctx) {
      var rows = all(), list = listOf(rows), pages = Math.max(1, Math.ceil(list.length / PAGE)), count = { all: rows.length };
      rows.forEach(function (x) { count[x.source] = (count[x.source] || 0) + 1; });
      st.page = Math.min(st.page, pages - 1);
      var pCnt = pendingCount();
      var h = TW.ui.head('相册', rows.length ? rows.length + ' 张' : '', [
        TW.ui.iconBtn('plus', '去 AI 绘坊新建生图', ctx.act('openpaint', 0)),
        TW.ui.iconBtn('palette', '打开 AI 绘坊', ctx.act('openpaint', 0)),
        TW.ui.iconBtn('more', '更多操作', ctx.act('menu'))
      ], ctx.back);
      h += TW.ui.chips([{ key: 'all', label: '全部', count: count.all }].concat(Object.keys(GI_LABELS).map(function (k) {
        return { key: k, label: GI_LABELS[k], count: count[k] || 0 };
      })), st.filter, function (k) { return ctx.act('filter', k); });
      if (pCnt > 0 || giOp) h += TW.ui.pending(giTip || ('正在处理图片（' + pCnt + '）…'), pCnt > 0 ? ctx.act('cancelgen') : '');
      else h += TW.ui.status(giTip, giBad);
      if (!list.length) h += TW.ui.empty('photo', st.filter === 'all' ? '还没有图片' : '这一分类还没有图片', '点右上角「+」或调色盘图标前往「AI 绘坊」画图，成图会自动收进相册。');
      else h += '<div class="ga-grid" style="--ga-cols:' + st.cols + '" data-cols="' + st.cols + '">' + list.slice(st.page * PAGE, (st.page + 1) * PAGE).map(function (x) { return tile(x, ctx); }).join('') + '</div>';
      if (pages > 1) h += '<div class="ga-pager">' + TW.ui.iconBtn('left', '上一页', ctx.act('page', -1), { disabled: st.page === 0 }) + '<span>' + (st.page + 1) + ' / ' + pages + '</span>' + TW.ui.iconBtn('right', '下一页', ctx.act('page', 1), { disabled: st.page >= pages - 1 }) + '</div>';
      return h;
    },

    overlay: function (ctx) {
      if (st.sheet) return renderSheet(ctx);
      if (st.open) {
        var list = listOf(all()), x = list.find(function (y) { return y.id === st.open; }) || giFind(st.open);
        if (x) return viewer(x, list, ctx);
        st.open = '';
      }
      return '';
    },

    actions: {
      filter: function (ctx, k) { st.filter = k; st.page = 0; st.toTop = true; },
      page: function (ctx, d) { st.page = Math.max(0, st.page + Number(d)); st.toTop = true; },
      cols: function (ctx, n) { setCols(Number(n)); },
      open: function (ctx, id) { st.open = id; st.sheet = ''; st.sheetErr = ''; },
      close: function () { st.open = ''; },
      step: function (ctx, d) {
        var list = listOf(all()), i = list.findIndex(function (y) { return y.id === st.open; }), next = list[i + Number(d)];
        if (next) { st.open = next.id; st.page = Math.floor((i + Number(d)) / PAGE); }
      },
      menu: function () { st.sheet = st.sheet === 'menu' ? '' : 'menu'; st.sheetErr = ''; },
      closesheet: function () { st.sheet = ''; st.sheetErr = ''; st.impBatch = null; },
      cancelgen: function () { giCancel(); giTip = '已取消当前生图任务'; giBad = false; },

      openpaint: function (ctx, tab) {
        st.sheet = '';
        st.open = '';
        if (typeof TW !== 'undefined' && typeof TW.openPaint === 'function') {
          TW.openPaint({ tab: Number(tab) || 0 });
        } else {
          runAction('app:paint');
        }
        return false;
      },

      export: function () {
        st.sheet = '';
        st.sheetErr = '';
        giExportBackup(st.filter).catch(function () {});
      },
      openimport: function () {
        st.open = '';
        st.impBatch = null;
        st.sheetErr = '';
        st.sheet = 'import';
      },
      doimport: function () {
        var b = st.impBatch;
        if (!b) { st.sheetErr = '请先选择备份文件'; return; }
        st.sheet = '';
        st.impBatch = null;
        st.sheetErr = '';
        giCommitImport(b).catch(function () {});
      },
      openrec: function () {
        st.open = '';
        st.recLoading = true;
        st.recRows = [];
        st.sheetErr = '';
        st.sheet = 'recovery';
        giScanRecovery().then(function (rows) {
          st.recLoading = false;
          st.recRows = rows;
          TW.redraw('ga');
        }, function (e) {
          st.recLoading = false;
          st.sheetErr = giError(e);
          TW.redraw('ga');
        });
      },
      recoverone: function (ctx, idx) {
        var row = st.recRows[Number(idx)];
        if (!row) return;
        giRecoverRow(row).then(function () {
          st.recRows.splice(Number(idx), 1);
          if (!st.recRows.length) st.sheet = '';
          TW.redraw('ga');
        }, function (e) {
          st.sheetErr = giError(e);
          TW.redraw('ga');
        });
        return false;
      },

      download: function (ctx, id) {
        giDownloadItem(id).then(function () {
          giTip = '图片下载已开始';
          giBad = false;
          TW.redraw('ga');
        }, function (e) {
          giTip = giError(e);
          giBad = true;
          TW.redraw('ga');
        });
        return false;
      },

      repaint: function (ctx, id) {
        delete loaded[id];
        giRepaint(id, function (newItem) {
          if (newItem && newItem.id && st.open === id) st.open = newItem.id;
        }).then(function () {
          TW.redraw('ga');
        }, function () {});
        return false;
      },

      applyrole: function (ctx, id) {
        giApplyRoleItem(id).then(function () {
          delete loaded[id];
          TW.redraw('ga');
        }, function (e) {
          giTip = giError(e);
          giBad = true;
          TW.redraw('ga');
        });
        return false;
      },

      askdel: function (ctx, id) {
        st.delId = id;
        st.returnOpen = st.open;
        st.open = '';
        st.sheetErr = '';
        st.sheet = 'del';
      },
      canceldel: function () {
        st.sheet = '';
        st.sheetErr = '';
        if (st.returnOpen && giFind(st.returnOpen)) st.open = st.returnOpen;
        st.returnOpen = '';
      },
      delok: function (ctx, id) {
        delete loaded[id];
        st.sheet = '';
        st.sheetErr = '';
        st.open = '';
        st.returnOpen = '';
        giDeleteItem(id).catch(function (e) {
          giTip = '删除未完成：' + giError(e);
          giBad = true;
          TW.redraw('ga');
        });
      }
    },

    leave: function () {
      st.open = '';
      st.sheet = '';
      st.sheetErr = '';
      st.impBatch = null;
      st.returnOpen = '';
    },

    mounted: function (ctx, el, lay) {
      if (st.toTop) { st.toTop = false; try { body.scrollTop = 0; } catch (e) {} }
      var chips = el.querySelector('.tw-chips');
      if (chips) {
        TW.ui.dragScroll(chips);
        chips.scrollLeft = st.chipScroll;
        var a = chips.querySelector('[aria-pressed="true"]');
        if (a && (a.offsetLeft < chips.scrollLeft || a.offsetLeft + a.offsetWidth > chips.scrollLeft + chips.clientWidth)) TW.ui.revealActive(chips);
        chips.addEventListener('scroll', function () { st.chipScroll = chips.scrollLeft; }, { passive: true });
      }
      var grid = el.querySelector('.ga-grid');
      if (grid) bindGrid(grid);
      var zoom = lay && lay.querySelector('[data-ga-zoom]');
      if (zoom && !zoom.__gaBound) { zoom.__gaBound = true; bindViewer(zoom, ctx); }

      if (lay && !lay.__gaLayerBound) {
        lay.__gaLayerBound = true;
        lay.addEventListener('change', function (e) {
          if (ca !== 'ga') return;
          if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-ga-import')) {
            var file = e.target.files && e.target.files[0];
            e.target.value = '';
            if (!file) return;
            giPrepareImportFile(file).then(function (batch) {
              st.impBatch = batch;
              st.sheetErr = '';
              TW.redraw('ga');
            }, function (err) {
              st.impBatch = null;
              st.sheetErr = giError(err);
              TW.redraw('ga');
            });
          }
        });
      }

      [el, lay].forEach(function (box) {
        if (!box) return;
        box.querySelectorAll('img[data-ga-id]').forEach(function (im) {
          if (!im.__gaErr) {
            im.__gaErr = true;
            im.addEventListener('error', function () {
              var id = im.getAttribute('data-ga-id');
              if (loaded[id] && im.getAttribute('src') === loaded[id]) {
                delete loaded[id];
                im.removeAttribute('src');
                im.classList.remove('ga-ready');
                load(im);
              }
            });
          }
          if (!im.getAttribute('src')) load(im);
        });
      });
    }
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
