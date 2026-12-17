/* UniPhone Runtime App Module: paint (AI 绘坊) · v1.2.8 · hash=d32cb3faff42 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("paint", { id: "paint", name: "AI 绘坊", version: "1.2.8", hash: "d32cb3faff42", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/paint.js ---- */
/* AI 绘坊 v2（契约 APP，id = paint，对齐 Plana-App 低门槛 4 签层级）
 * 底部 4 页签：
 *   0 创作：极简单行顶栏 + PromptCard(2行点开编辑 + 折叠负面词) + CharacterCard(0人折叠成1行，1~4人横卡含5×5站位与衣柜联动) + 折叠场景行 + 吸底操作栏(尺寸抽屉/浮空步数条/高级抽屉 + 主生成键)
 *   1 图库：全幅成图画布 + 右侧悬浮操作轨（设为头像/立绘、存衣柜配图、复用参数重画、下载、删除）+ 底部横向胶片条
 *   2 灵感库：角色 / 画风 / 场景 三段胶囊 + 双列视觉卡片（一键加入创作、AI 提取外观 Tag、CRUD）
 *   3 渠道：下钻式 4 行清单（生图渠道与密钥 / 默认生成参数 / 无密钥备份导入导出 / 一键渠道测试）
 */
(function () {
  var SIZE_PRESETS = [
    { key: 'portrait', label: '竖图立绘', w: 832, h: 1216 },
    { key: 'square', label: '方图头像', w: 1024, h: 1024 },
    { key: 'wide', label: '横图场景', w: 1216, h: 832 }
  ];
  var ROLE_SLOTS = [
    ['avatar', 'normal', '设为头像'],
    ['portrait', 'normal', '常服立绘'],
    ['portrait', 'nude', '裸体立绘'],
    ['portrait', 'aftermath', '事后立绘']
  ];
  var RANDOM_IDEAS = [
    '海边黄昏逆光，海风轻轻吹起发丝，温柔回眸，电影感景深',
    '雨夜窗边的温暖台灯光，玻璃上的雨滴反光，静谧日常氛围',
    '林间营地篝火旁，火光映在脸侧，星空夜色，轻松惬意',
    '午后咖啡馆靠窗座位，阳光穿过百叶窗，手捧热茶微笑',
    '天台夕阳与晚霞，微风拂过衣摆，广角仰拍构图'
  ];

  var st = {
    compose: {
      presetId: '',
      sceneId: 'none',
      chars: [], // [{ name, pos, outfitSync, outfitText, setName }]
      desc: '',
      neg: '',
      width: 832,
      height: 1216,
      steps: 28,
      scale: 5.5,
      seed: '',
      useAi: null, // null = follow settings.useAiTranslate
      title: ''
    },
    charExpanded: false,
    stepOpen: false,
    codexSub: 'char', // 'char' | 'style' | 'scene' | 'codex'
    galId: '',
    lastItemId: '',
    sheet: '', // '' | 'editor' | 'neg' | 'size' | 'advanced' | 'style' | 'scene' | 'channel' | 'pos:<name>' | 'wardrobe:<name>' | 'swap:<name>' | 'addchar' | 'charEdit:<name>' | 'presetEdit:<id>' | 'sceneEdit:<id>' | 'apply:<id>' | 'bindWr:<id>' | 'cfgChannel' | 'cfgParams' | 'cfgBackup' | 'onboard' | 'codexImport' | 'codexCfg' | 'codexEntry:<idx>'
    draft: null,
    tip: '',
    bad: false
  };
  var previewSrc = {}, previewBusy = {}, lastEpoch = null, lastScope = null;

  /* ---- Plana 法典站直连（https://novelai.quicktagcloud.com） ---- */
  var CODEX_SITE = 'https://novelai.quicktagcloud.com';
  var CODEX_CFG_KEY = 'tw_paint_codex_v1';
  var CODEX_MEDIA_FALLBACK = { baseUrl: 'https://assets.quicktagcloud.com', imagePrefix: 'images', originalPrefix: 'originals' };
  function loadCodexCfg() {
    var def = { mode: 'embed', proxyBase: '', showR18: false, selId: '', favs: [] };
    try {
      var r = JSON.parse(window.localStorage.getItem(CODEX_CFG_KEY) || 'null');
      if (r && typeof r === 'object') {
        if (r.mode === 'embed' || r.mode === 'api') def.mode = r.mode;
        if (typeof r.proxyBase === 'string') def.proxyBase = r.proxyBase.trim();
        if (typeof r.showR18 === 'boolean') def.showR18 = r.showR18;
        if (typeof r.selId === 'string') def.selId = r.selId;
        if (Array.isArray(r.favs)) def.favs = r.favs.slice(0, 120);
      }
    } catch (e) {}
    return def;
  }
  function saveCodexCfg(patch) {
    var cur = loadCodexCfg();
    Object.assign(cur, patch || {});
    try { window.localStorage.setItem(CODEX_CFG_KEY, JSON.stringify(cur)); } catch (e) {}
    return cur;
  }
  var cx = {
    cfg: loadCodexCfg(),
    index: null,
    media: CODEX_MEDIA_FALLBACK,
    loadingIndex: false,
    errIndex: '',
    dataById: Object.create(null),
    loadingId: '',
    errData: '',
    q: '',
    cat: '',
    limit: 24,
    frameSeq: 1,
    filteredCache: []
  };

  function cxJoinUrl(relOrAbs) {
    var raw = /^https?:\/\//i.test(relOrAbs) ? relOrAbs : (CODEX_SITE + '/' + String(relOrAbs || '').replace(/^\/+/, ''));
    var px = String(cx.cfg.proxyBase || '').trim();
    if (!px) return raw;
    if (px.indexOf('{url}') >= 0) return px.replace('{url}', encodeURIComponent(raw));
    return px.replace(/\/+$/, '') + '/' + raw;
  }
  function cxImgUrl(meta, entry) {
    if (!meta || !entry) return '';
    var file = entry.image || (entry.images && entry.images[0] && entry.images[0].path) || '';
    if (!file) return '';
    var url = '';
    if (/^https?:\/\//i.test(file) || file.indexOf('data:') === 0) url = file;
    else if (meta.assetPathMode === 'relative') {
      var rel = file.split('/').map(encodeURIComponent).join('/');
      var ab = String(meta.assetBaseUrl || '').replace(/\/+$/, '');
      url = ab ? (ab + '/' + rel) : rel;
    } else {
      var cid = entry.assetCodexId || meta.id;
      var encPart = function (s) { return encodeURIComponent(String(s || '')).replace(/%2F/gi, '/'); };
      var base = String((cx.media && cx.media.baseUrl) || CODEX_MEDIA_FALLBACK.baseUrl).replace(/\/+$/, '');
      var pref = (cx.media && cx.media.imagePrefix) || 'images';
      url = base + '/' + [pref, cid, file].map(encPart).join('/');
    }
    if (entry.assetRev) url += (url.indexOf('?') >= 0 ? '&' : '?') + 'v=' + encodeURIComponent(entry.assetRev);
    return url;
  }
  function cxFetchIndex(force) {
    if (cx.loadingIndex) return;
    if (cx.index && !force) return;
    cx.loadingIndex = true; cx.errIndex = '';
    Promise.all([
      fetch(cxJoinUrl('data/codexes.json')).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
      fetch(cxJoinUrl('data/media.json')).then(function (r) { return r.ok ? r.json() : CODEX_MEDIA_FALLBACK; }).catch(function () { return CODEX_MEDIA_FALLBACK; })
    ]).then(function (pair) {
      cx.loadingIndex = false;
      var list = Array.isArray(pair[0]) ? pair[0].filter(function (x) { return x && x.id; }) : [];
      if (!list.length) throw new Error('法典目录为空');
      cx.index = list;
      cx.media = pair[1] && pair[1].baseUrl ? pair[1] : CODEX_MEDIA_FALLBACK;
      var vis = cxVisibleIndex();
      var chosen = vis.find(function (m) { return m.id === cx.cfg.selId; }) || vis[0];
      if (chosen) {
        cx.cfg = saveCodexCfg({ selId: chosen.id });
        cxFetchData(chosen, false);
      }
      TW.redraw('paint');
    }, function (e) {
      cx.loadingIndex = false;
      cx.errIndex = /failed to fetch|cors|network/i.test(String(e && e.message || e))
        ? '浏览器跨域拦截了直拉 JSON（法典站未开 CORS 头）。点下方「切回原站直览」免配置立即可用，或在酒馆开启 enableCorsProxy 后填入 /proxy/。'
        : ('拉取法典目录失败：' + giError(e));
      TW.redraw('paint');
    });
  }
  function cxVisibleIndex() {
    var list = Array.isArray(cx.index) ? cx.index : [];
    return cx.cfg.showR18 ? list : list.filter(function (m) { return !m.nsfw; });
  }
  function cxSelectedMeta() {
    var vis = cxVisibleIndex();
    if (!vis.length) return null;
    return vis.find(function (m) { return m.id === cx.cfg.selId; }) || vis[0];
  }
  function cxFetchData(meta, force) {
    if (!meta || !meta.id) return;
    if (cx.dataById[meta.id] && !force) return;
    if (cx.loadingId === meta.id) return;
    cx.loadingId = meta.id; cx.errData = '';
    var primary = meta.dataUrl || ('data/' + meta.id + '.json');
    fetch(cxJoinUrl(primary)).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch(function (err) {
      if (!meta.fallbackDataUrl) throw err;
      return fetch(cxJoinUrl(meta.fallbackDataUrl)).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    }).then(function (j) {
      cx.loadingId = '';
      var entries = Array.isArray(j && j.entries) ? j.entries : [];
      var cats = [];
      if (Array.isArray(j && j.tree) && j.tree.length) {
        j.tree.forEach(function (n) { if (n && n.name && cats.indexOf(n.name) < 0) cats.push(n.name); });
      } else {
        entries.forEach(function (e) { var c = Array.isArray(e && e.path) && e.path[0]; if (c && cats.indexOf(c) < 0) cats.push(c); });
      }
      cx.dataById[meta.id] = { meta: meta, entries: entries, cats: cats };
      cx.cat = ''; cx.limit = 24;
      TW.redraw('paint');
    }, function (e) {
      cx.loadingId = '';
      cx.errData = '加载该法典失败：' + giError(e);
      TW.redraw('paint');
    });
  }
  function parseCodexText(raw) {
    var text = String(raw || '').replace(/\r\n/g, '\n').trim();
    if (!text) return { base: '', chars: [] };
    var lines = text.split('\n'), baseLines = [], chars = [], curChar = null;
    lines.forEach(function (ln) {
      var m = /^(?:char\s*(\d+(?:\s*-\s*\d+)?)|角色\s*(\d+(?:\s*-\s*\d+)?))\s*[:：]?\s*(.*)$/i.exec(ln.trim());
      if (m) {
        curChar = { label: '角色 ' + (m[1] || m[2] || (chars.length + 1)), prompt: String(m[3] || '').trim() };
        chars.push(curChar);
      } else if (curChar) {
        curChar.prompt = (curChar.prompt ? (curChar.prompt + ', ') : '') + ln.trim();
      } else if (ln.trim()) {
        baseLines.push(ln.trim());
      }
    });
    return { base: baseLines.join(', ').replace(/,\s*,+/g, ', ').trim(), chars: chars.filter(function (c) { return !!c.prompt; }) };
  }
  function applyCodexToStudio(target, title, rawTags, rawChars) {
    var parsed = Array.isArray(rawChars) && rawChars.length ? { base: String(rawTags || '').trim(), chars: rawChars.map(function (c, idx) { return { label: (c && c.label) || ('角色 ' + (idx + 1)), prompt: String((c && c.prompt) || '').trim() }; }).filter(function (c) { return !!c.prompt; }) } : parseCodexText(rawTags);
    var full = [parsed.base].concat(parsed.chars.map(function (c) { return c.prompt; })).filter(Boolean).join(', ');
    if (!full) { setMsg('内容为空，请先复制或粘贴法典词条', true); return false; }
    if (target === 'style') {
      var stName = String(title || '').trim() || ('法典画风 ' + new Date().toTimeString().slice(0, 5));
      var saved = giSavePreset({ name: stName, artistTags: full, negativeTags: GI_BUILTIN_PRESETS[0].negativeTags });
      st.compose.presetId = saved.activePresetId;
      tabIdx = 0;
      setMsg('已保存并套用法典画风「' + stName + '」', false);
      return true;
    }
    if (target === 'scene') {
      var scName = String(title || '').trim() || ('法典场景 ' + new Date().toTimeString().slice(0, 5));
      var savedS = giSaveScene({ name: scName, tags: full });
      var newest = savedS.scenes[savedS.scenes.length - 1];
      if (newest) st.compose.sceneId = newest.id;
      tabIdx = 0;
      setMsg('已保存并选用法典场景「' + scName + '」', false);
      return true;
    }
    // target === 'prompt'
    var addText = parsed.base || full;
    st.compose.desc = st.compose.desc ? (st.compose.desc.replace(/[,，\s]+$/, '') + ', ' + addText) : addText;
    // 若导入的是纯英文 Danbooru / NAI 权重词条，自动切为直出模式保留权重语法
    if (!/[\u4e00-\u9fa5]/.test(addText)) st.compose.useAi = false;
    var charNote = '';
    if (parsed.chars.length) {
      if (st.compose.chars.length) {
        // 已选画布角色时，把第 1 段角色动作/场景并入提示词备注，不覆盖原角色外貌
        st.compose.desc = st.compose.desc + ', ' + parsed.chars.map(function (c) { return c.prompt; }).join(', ');
        charNote = '（含 ' + parsed.chars.length + ' 段角色词）';
      } else {
        st.compose.desc = (parsed.base ? (parsed.base + ', ') : '') + parsed.chars.map(function (c) { return c.prompt; }).join(', ');
        charNote = '（已并入 ' + parsed.chars.length + ' 段角色词）';
      }
    }
    tabIdx = 0;
    setMsg('已导入法典词条到创作提示词' + charNote, false);
    return true;
  }

  function syncScope() {
    giEnsure();
    if (giEpoch !== lastEpoch) { lastEpoch = giEpoch; previewSrc = {}; previewBusy = {}; }
    if (giScope !== lastScope) {
      lastScope = giScope;
      st.galId = '';
      st.lastItemId = '';
      st.sheet = '';
      st.draft = null;
      st.stepOpen = false;
      st.tip = '';
      st.bad = false;
    }
    var sets = giSettings();
    if (!st.compose.width) st.compose.width = sets.width || 832;
    if (!st.compose.height) st.compose.height = sets.height || 1216;
    if (!st.compose.steps) st.compose.steps = sets.steps || 28;
    if (!st.compose.scale) st.compose.scale = sets.scale || 5.5;
  }

  function setMsg(text, bad) { st.tip = text || ''; st.bad = !!bad; }
  function pendingCount() { return Object.keys(giPending || {}).length; }
  function isReady(sets) {
    var pInfo = giProviderInfo(sets.provider);
    return !!(sets.enabled && (!pInfo.needKey || giHasSecret(sets.provider)));
  }
  function modelShort(sets) {
    var p = sets.provider;
    if (p === 'novel') return String(sets.novelModel || 'NAI V4.5').replace(/^nai-diffusion-/i, 'NAI ') + ' · 直连';
    if (p === 'st-novel') return '酒馆原生 NAI';
    if (p === 'silicon') return '硅基 · ' + String(sets.siliconModel || '').split('/').pop().slice(0, 14);
    if (p === 'openai') return 'OpenAI · ' + String(sets.openaiModel || 'gpt-image-1').slice(0, 14);
    if (p === 'sdwebui') return 'SD WebUI';
    if (p === 'comfy') return 'ComfyUI';
    return '智绘姬插件桥';
  }
  function posLabel(pos) {
    pos = String(pos || 'auto');
    if (pos === 'auto') return '自动';
    if (pos === 'left') return '左';
    if (pos === 'middle') return '中';
    if (pos === 'right') return '右';
    return pos;
  }
  function tokenApprox(s) {
    s = String(s || '').trim();
    if (!s) return 0;
    return s.split(/[\s,，、;；]+/).filter(Boolean).length;
  }
  function galleryItems() {
    var list = (giStore && Array.isArray(giStore.entries)) ? giStore.entries : [];
    return list.filter(function (x) { return x && (x.source === 'album' || x.source === 'wardrobe' || x.source === 'portrait' || x.source === 'avatar'); });
  }
  function ensureImgSrc(item) {
    if (!item || !item.id) return '';
    if (previewSrc[item.id]) return previewSrc[item.id];
    if (!previewBusy[item.id]) {
      previewBusy[item.id] = true;
      giLoad(item).then(function (url) {
        delete previewBusy[item.id];
        if (url) { previewSrc[item.id] = url; TW.redraw('paint'); }
      }, function () { delete previewBusy[item.id]; });
    }
    return '';
  }
  function roleAvatarSrc(name) {
    if (!name || typeof TW === 'undefined' || typeof TW.roleMediaSrc !== 'function') return '';
    return TW.roleMediaSrc(name, 'portrait', 'normal') || TW.roleMediaSrc(name, 'avatar', 'normal') || '';
  }

  /* ---- 主渲染：0 创作 / 1 图库 / 2 灵感库 / 3 渠道 ---- */
  function createTopBar(ctx, sets, studio) {
    var preset = giGetPreset(st.compose.presetId, studio);
    var ready = isReady(sets), busy = giOp || pendingCount() > 0;
    var statCls = busy ? ' pt-busy' : (ready ? '' : ' pt-warn');
    var statTxt = busy ? '生成中' : (ready ? '就绪' : '未配渠道');
    var backBtn = ctx.back ? '<button type="button" class="pt-ic" aria-label="返回" data-ph-act="' + esc(ctx.back) + '">' + TW.ui.glyph('left') + '</button>' : '';
    return '<header class="pt-topbar">' + backBtn +
      '<button type="button" class="pt-top-pill" data-ph-act="' + ctx.act('sheet', 'style') + '" title="切换画风预设">' + TW.ui.glyph('palette') + '<span>' + esc(preset.name) + '</span>' + TW.ui.glyph('down') + '</button>' +
      '<button type="button" class="pt-top-pill pt-top-model" data-ph-act="' + ctx.act('sheet', 'channel') + '" title="切换生图渠道与模型"><span>' + esc(modelShort(sets)) + '</span>' + TW.ui.glyph('down') + '</button>' +
      '<button type="button" class="pt-top-stat' + statCls + '" data-ph-act="' + ctx.act('sheet', ready ? 'cfgChannel' : 'onboard') + '"><i></i><span>' + statTxt + '</span></button>' +
      '</header>';
  }

  function renderCreate(ctx, S, sets, studio) {
    var scene = giGetScene(st.compose.sceneId, studio);
    var preset = giGetPreset(st.compose.presetId, studio);
    var merged = giMergedCharacters(S);
    var byName = {}; merged.forEach(function (c) { byName[c.name] = c; });
    var chars = st.compose.chars;
    var tok = tokenApprox(st.compose.desc);
    var pct = Math.min(100, Math.round((tok / 120) * 100));
    var negText = st.compose.neg || preset.negativeTags || '';
    var negCount = tokenApprox(negText);
    var useAi = st.compose.useAi !== null ? st.compose.useAi : sets.useAiTranslate;

    // 1. PromptCard
    var h = '<section class="pt-card" data-pt-card="prompt">' +
      '<div class="pt-card-hd">' + TW.ui.glyph('spark') + '<span class="pt-card-title">提示词</span>' +
        '<span class="pt-badge">' + tok + ' 词</span><span class="pt-sp"></span>' +
        (st.compose.desc ? '<button type="button" class="pt-ic" title="清空提示词" data-ph-act="' + ctx.act('clearPrompt') + '">' + TW.ui.glyph('trash') + '</button>' : '') +
        '<button type="button" class="pt-xsbtn pt-on" title="打开法典词条站" data-ph-act="' + ctx.act('goTab', '2', 'codex') + '">法典</button>' +
        '<button type="button" class="pt-ic pt-ac" title="从灵感库挑选" data-ph-act="' + ctx.act('goTab', '2', 'style') + '">' + TW.ui.glyph('grid') + '</button>' +
      '</div>' +
      '<div class="pt-bar-thin"><i style="width:' + Math.max(tok ? 8 : 0, pct) + '%"></i></div>' +
      '<button type="button" class="pt-prompt-box" data-ph-act="' + ctx.act('sheet', 'editor') + '">' +
        (st.compose.desc ? '<span class="pt-prompt-txt">' + esc(st.compose.desc) + '</span>' : '<span class="pt-prompt-ph">点击编写画面描述或英文 Tag…（可留空，仅靠角色与场景出图）</span>') +
        '<span class="pt-meta-pills">' +
          '<span class="pt-pill-xs">' + (useAi ? '中文智能润色' : '纯英文直出') + '</span>' +
          (scene && scene.id !== 'none' ? '<span class="pt-pill-xs">场景：' + esc(scene.name) + '</span>' : '') +
        '</span>' +
      '</button>' +
      '<button type="button" class="pt-neg-row" data-ph-act="' + ctx.act('sheet', 'neg') + '"><span>负面提示词：' + esc(negText || '使用画风默认负面词') + '</span><span class="pt-badge">' + negCount + '</span></button>' +
    '</section>';

    // 2. CharacterCard（0 人默认折叠为 1 行，添加后展开）
    var showChars = chars.length > 0 && st.charExpanded;
    h += '<section class="pt-card" data-pt-card="chars">' +
      '<div class="pt-card-hd pt-click" data-ph-act="' + ctx.act('toggleChars') + '">' +
        TW.ui.glyph('users') + '<span class="pt-card-title">角色</span>' +
        '<span class="pt-badge">' + chars.length + ' / 4</span><span class="pt-sp"></span>' +
        '<button type="button" class="pt-xsbtn" title="角色词库" data-ph-act="' + ctx.act('goTab', '2', 'char') + '">角色词库' + (studio.cardCharacterCount ? ' · ' + studio.cardCharacterCount : '') + '</button>' +
        (chars.length < 4 ? '<button type="button" class="pt-ic pt-ac" title="添加出场角色" data-ph-act="' + ctx.act('sheet', 'addchar') + '">' + TW.ui.glyph('plus') + '</button>' : '') +
        '<span class="pt-ic" aria-hidden="true">' + TW.ui.glyph(showChars ? 'down' : 'right') + '</span>' +
      '</div>';
    if (showChars) {
      h += '<div class="pt-char-list">' + chars.map(function (c) {
        var ref = byName[c.name] || {};
        var av = roleAvatarSrc(c.name);
        var wearTxt = c.outfitText || (c.outfitSync !== false ? (ref.cloth || giCharacterWardrobeText(S, c.name)) : '');
        var wearLabel = c.setName ? ('套装「' + c.setName + '」' + (wearTxt ? ' · ' + wearTxt : '')) : (wearTxt ? '当前穿搭：' + wearTxt : (c.outfitSync !== false ? '衣柜同步已开（当前穿着为空）' : '未同步衣柜'));
        return '<article class="pt-char-tile">' +
          '<button type="button" class="pt-char-av" data-ph-act="' + ctx.act('sheet', 'swap:' + c.name) + '" title="点击换人">' +
            (av ? '<img src="' + esc(av) + '" alt="' + esc(c.name) + '">' : esc(c.name.slice(0, 1))) +
            '<small>换人</small></button>' +
          '<div class="pt-char-body">' +
            '<div class="pt-char-top"><span class="pt-char-name">' + esc(c.name) + '</span><span class="pt-sp"></span>' +
              '<button type="button" class="pt-xsbtn' + (c.pos && c.pos !== 'auto' ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('sheet', 'pos:' + c.name) + '">' + TW.ui.glyph('pin') + esc(posLabel(c.pos)) + '</button>' +
              '<button type="button" class="pt-xsbtn' + (c.outfitSync !== false || c.outfitText ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('sheet', 'wardrobe:' + c.name) + '">' + TW.ui.glyph('shirt') + (c.setName ? esc(c.setName.slice(0, 4)) : '衣柜') + '</button>' +
              '<button type="button" class="pt-ic" style="width:22px;height:22px" title="移出" data-ph-act="' + ctx.act('rmChar', c.name) + '">' + TW.ui.glyph('close') + '</button>' +
            '</div>' +
            '<button type="button" class="pt-char-tags" data-ph-act="' + ctx.act('sheet', 'charEdit:' + c.name) + '">' + esc(ref.tags || ref.sourceLook || '点击编辑角色英文外观词条…') + '</button>' +
            '<div class="pt-char-wear">' + esc(wearLabel) + '</div>' +
          '</div></article>';
      }).join('') + '</div>';
    }
    h += '</section>';

    // 3. 折叠场景行（1 行安静入口）
    h += '<section class="pt-card"><div class="pt-card-hd pt-click" data-ph-act="' + ctx.act('sheet', 'scene') + '">' +
      TW.ui.glyph('photo') + '<span class="pt-card-title">场景模板</span>' +
      '<span class="pt-badge">' + esc(scene && scene.id !== 'none' ? scene.name : '未指定') + '</span><span class="pt-sp"></span>' +
      '<span class="pt-ic" aria-hidden="true">' + TW.ui.glyph('right') + '</span>' +
    '</div></section>';

    // 4. 刚出图快捷结果条（仅本次出图后展示，一键设为立绘/头像/存衣柜）
    var lastItem = st.lastItemId ? giFind(st.lastItemId) : null;
    if (lastItem) {
      var lsrc = ensureImgSrc(lastItem);
      var targetRole = (chars[0] && chars[0].name) || (lastItem.chars && lastItem.chars[0] && (lastItem.chars[0].name || lastItem.chars[0])) || '';
      h += '<section class="pt-card" data-pt-card="latest"><div class="pt-res-strip">' +
        '<button type="button" class="pt-res-thumb" data-ph-act="' + ctx.act('openGal', lastItem.id) + '">' +
          (lsrc ? '<img src="' + esc(lsrc) + '" alt="成图">' : TW.ui.glyph('photo')) + '</button>' +
        '<div class="pt-res-body">' +
          '<div class="pt-res-top"><b>' + esc(lastItem.title || '最新成图') + '</b>' +
            '<button type="button" class="pt-xsbtn" data-ph-act="' + ctx.act('openGal', lastItem.id) + '">看大图</button></div>' +
          '<div class="pt-res-acts">' +
            (targetRole ? (
              '<button type="button" class="pt-mini pt-pri" data-ph-act="' + ctx.act('quickRole', lastItem.id, targetRole, 'portrait', 'normal') + '">常服立绘</button>' +
              '<button type="button" class="pt-mini" data-ph-act="' + ctx.act('quickRole', lastItem.id, targetRole, 'avatar', 'normal') + '">头像</button>' +
              '<button type="button" class="pt-mini" data-ph-act="' + ctx.act('quickRole', lastItem.id, targetRole, 'portrait', 'nude') + '">裸体</button>' +
              '<button type="button" class="pt-mini" data-ph-act="' + ctx.act('quickRole', lastItem.id, targetRole, 'portrait', 'aftermath') + '">事后</button>'
            ) : '<button type="button" class="pt-mini pt-pri" data-ph-act="' + ctx.act('sheet', 'apply:' + lastItem.id) + '">设为角色立绘 / 头像</button>') +
            '<button type="button" class="pt-mini" data-ph-act="' + ctx.act('sheet', 'bindWr:' + lastItem.id) + '">存衣柜</button>' +
          '</div>' +
        '</div></div></section>';
    }
    return h;
  }

  function renderGallery(ctx) {
    var list = galleryItems();
    var h = '<div class="pt-gal-head"><b>成图图库（' + list.length + '）</b>' +
      '<button type="button" class="pt-xsbtn" data-ph-act="app:ga">' + TW.ui.glyph('photo') + '全部相册</button></div>';
    if (!list.length) {
      return h + TW.ui.empty('photo', '还没有生图作品', '在「创作」页点一次立即生成，作品就会出现在这里。') +
        '<div style="display:flex;justify-content:center">' + TW.ui.btn('去创作', ctx.act('goTab', '0'), 'filled', 'spark') + '</div>';
    }
    var cur = list.find(function (x) { return x.id === st.galId; }) || list[0];
    st.galId = cur.id;
    var src = ensureImgSrc(cur);
    var m = cur.meta || {};
    var specLine = [m.model ? String(m.model).replace(/^nai-diffusion-/i, 'NAI ') : '', m.width && m.height ? (m.width + '×' + m.height) : '', m.steps ? ('Steps ' + m.steps) : '', m.seed ? ('Seed ' + m.seed) : ''].filter(Boolean).join(' · ') || '已存入本机相册';

    h += '<div class="pt-gal-hero">' +
      (src ? '<img src="' + esc(src) + '" alt="' + esc(cur.title || '作品') + '">' : '<span style="color:var(--tw-on-surface-variant)">正在读取图片…</span>') +
      '<div class="pt-gal-cap"><b>' + esc(cur.title || cur.description || '未命名作品') + '</b><small>' + esc(specLine) + '</small></div>' +
      '<div class="pt-gal-rail">' +
        '<button type="button" title="设为角色头像/立绘" data-ph-act="' + ctx.act('sheet', 'apply:' + cur.id) + '">' + TW.ui.glyph('user') + '</button>' +
        '<button type="button" title="存入衣柜套装配图/立绘" data-ph-act="' + ctx.act('sheet', 'bindWr:' + cur.id) + '">' + TW.ui.glyph('hanger') + '</button>' +
        '<button type="button" title="复用参数回创作页" data-ph-act="' + ctx.act('reuse', cur.id) + '">' + TW.ui.glyph('redo') + '</button>' +
        '<button type="button" title="保存到本地" data-ph-act="' + ctx.act('dl', cur.id) + '">' + TW.ui.glyph('download') + '</button>' +
        '<button type="button" title="删除" data-ph-act="' + ctx.act('delImg', cur.id) + '">' + TW.ui.glyph('trash') + '</button>' +
      '</div></div>';

    h += '<div class="pt-strip">' + list.slice(0, 30).map(function (it) {
      var ts = ensureImgSrc(it);
      return '<button type="button" class="pt-strip-it' + (it.id === cur.id ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('pickGal', it.id) + '">' +
        (ts ? '<img src="' + esc(ts) + '" alt="">' : '') + '</button>';
    }).join('') + '</div>';
    return h;
  }

  function renderCodexSite(ctx) {
    var mode = cx.cfg.mode || 'embed';
    var h = '<div class="pt-cx-bar">' +
      '<div class="pt-cx-mode">' +
        '<button type="button" aria-pressed="' + (mode === 'embed') + '" data-ph-act="' + ctx.act('codexMode', 'embed') + '">原站直览</button>' +
        '<button type="button" aria-pressed="' + (mode === 'api') + '" data-ph-act="' + ctx.act('codexMode', 'api') + '">结构化目录</button>' +
      '</div>' +
      '<div class="pt-cx-tools">' +
        '<button type="button" class="pt-xsbtn" title="新窗口打开法典原站" data-ph-act="' + ctx.act('codexOpenExt') + '">原站 ↗</button>' +
        '<button type="button" class="pt-ic" title="刷新" data-ph-act="' + ctx.act('codexReload') + '">' + TW.ui.glyph('redo') + '</button>' +
        '<button type="button" class="pt-ic" title="法典来源与代理设置" data-ph-act="' + ctx.act('sheet', 'codexCfg') + '">' + TW.ui.glyph('settings') + '</button>' +
      '</div></div>';

    // 快捷粘贴回填栏（无论在原站复制还是手动粘贴，2 秒回填画布/画风）
    h += '<div class="pt-cx-quick">' +
      '<span class="pt-cx-qhint">在下方复制词条后一键回填：</span>' +
      '<button type="button" class="pt-xsbtn pt-on" data-ph-act="' + ctx.act('codexPaste', 'prompt') + '">粘贴进提示词</button>' +
      '<button type="button" class="pt-xsbtn" data-ph-act="' + ctx.act('codexPaste', 'style') + '">粘贴存画风</button>' +
      '<button type="button" class="pt-xsbtn" data-ph-act="' + ctx.act('sheet', 'codexImport') + '">手动粘贴</button>' +
    '</div>';

    if (mode === 'embed') {
      var src = CODEX_SITE + '/?_tw=' + cx.frameSeq;
      h += '<div class="pt-cx-frame-wrap">' +
        '<iframe class="pt-cx-frame" src="' + esc(src) + '" title="NovelAI 法典站 (quicktagcloud)" referrerpolicy="no-referrer" allow="clipboard-read; clipboard-write"></iframe>' +
      '</div>';
      return h;
    }

    // 结构化目录直拉模式（对齐 Plana CodexService，支持代理或 CORS 镜像）
    if (!cx.index && !cx.loadingIndex && !cx.errIndex) cxFetchIndex(false);
    if (cx.loadingIndex) return h + TW.ui.empty('spark', '正在拉取法典目录…', '来源：' + CODEX_SITE + '/data/codexes.json');
    if (cx.errIndex) {
      return h + '<div class="pt-card" style="padding:14px;display:flex;flex-direction:column;gap:10px">' +
        '<b style="font-size:13.5px">无法直拉法典 JSON</b>' +
        '<p style="margin:0;font-size:12px;line-height:1.6;color:var(--tw-on-surface-variant)">' + esc(cx.errIndex) + '</p>' +
        '<div class="pt-res-acts">' +
          TW.ui.btn('切回原站直览（免跨域）', ctx.act('codexMode', 'embed'), 'filled', 'spark') +
          TW.ui.btn('配置代理地址', ctx.act('sheet', 'codexCfg'), 'tonal', 'settings') +
          TW.ui.btn('重试', ctx.act('codexReload'), 'text', 'redo') +
        '</div></div>';
    }
    var vis = cxVisibleIndex(), meta = cxSelectedMeta();
    if (!meta) return h + TW.ui.empty('grid', '没有可显示的法典', '可在右上角设置中切换显示选项或刷新目录。');
    var book = cx.dataById[meta.id];
    if (!book && cx.loadingId !== meta.id && !cx.errData) cxFetchData(meta, false);

    h += '<div class="pt-cx-pick">' +
      '<select data-pt-cx-book="1">' + vis.map(function (m) {
        return '<option value="' + esc(m.id) + '"' + (m.id === meta.id ? ' selected' : '') + '>' + esc((m.selectorTitle || m.title) + (m.entryCount ? ' (' + m.entryCount + ')' : '') + (m.nsfw ? ' [R18]' : '')) + '</option>';
      }).join('') + '</select>' +
      '<button type="button" class="pt-xsbtn" data-ph-act="' + ctx.act('codexRandom') + '">随机</button>' +
    '</div>';

    if (cx.loadingId === meta.id) return h + TW.ui.empty('spark', '正在载入「' + (meta.selectorTitle || meta.title) + '」…', '词条数 ' + (meta.entryCount || '…') + '，首次加载约需数秒');
    if (cx.errData) return h + TW.ui.empty('close', '载入失败', cx.errData) + '<div style="display:flex;justify-content:center">' + TW.ui.btn('重试', ctx.act('codexReload'), 'tonal', 'redo') + '</div>';
    if (!book) return h;

    var q = String(cx.q || '').trim().toLowerCase();
    var filtered = book.entries.filter(function (e) {
      if (cx.cat && (!Array.isArray(e.path) || e.path[0] !== cx.cat)) return false;
      if (!q) return true;
      return String(e.title || '').toLowerCase().indexOf(q) >= 0 || String(e.tags || '').toLowerCase().indexOf(q) >= 0;
    });
    cx.filteredCache = filtered;

    h += '<div class="pt-cx-search"><input type="search" data-pt-cx-q="1" value="' + esc(cx.q) + '" placeholder="搜法典标题或英文 Tag（共 ' + filtered.length + ' 条）"></div>';
    if (book.cats.length) {
      h += '<div class="pt-cx-cats">' +
        '<button type="button" class="pt-xsbtn' + (!cx.cat ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('codexPickCat', '') + '">全部</button>' +
        book.cats.slice(0, 24).map(function (c) {
          return '<button type="button" class="pt-xsbtn' + (cx.cat === c ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('codexPickCat', c) + '">' + esc(c) + '</button>';
        }).join('') + '</div>';
    }
    if (!filtered.length) return h + TW.ui.empty('search', '没有匹配的法典词条', '换个关键词或切回「全部」分类试试。');

    var slice = filtered.slice(0, cx.limit);
    h += '<div class="pt-grid">' + slice.map(function (e, idx) {
      var img = cxImgUrl(meta, e);
      return '<article class="pt-codex-card">' +
        '<div class="pt-codex-art">' + (img ? '<img src="' + esc(img) + '" alt="' + esc(e.title || '') + '" loading="lazy">' : '<span class="pt-codex-init">' + esc(String(e.title || '典').slice(0, 1)) + '</span>') +
          (Array.isArray(e.path) && e.path[0] ? '<span class="pt-codex-badge">' + esc(e.path[0]) + '</span>' : '') +
        '</div>' +
        '<div class="pt-codex-body"><b>' + esc(e.title || '未命名词条') + '</b><small>' + esc(e.tags || (Array.isArray(e.characterPrompts) && e.characterPrompts[0] && e.characterPrompts[0].prompt) || '') + '</small>' +
          '<div class="pt-codex-acts">' +
            '<button type="button" class="pt-pri" data-ph-act="' + ctx.act('codexUseEntry', String(idx), 'prompt') + '">+ 套用</button>' +
            '<button type="button" data-ph-act="' + ctx.act('sheet', 'codexEntry:' + idx) + '">详情</button>' +
          '</div></div></article>';
    }).join('') + '</div>';
    if (filtered.length > cx.limit) {
      h += '<div style="display:flex;justify-content:center;padding:6px 0">' + TW.ui.btn('加载更多（余 ' + (filtered.length - cx.limit) + ' 条）', ctx.act('codexMore'), 'tonal') + '</div>';
    }
    return h;
  }

  function renderCodex(ctx, S, studio) {
    var sub = st.codexSub;
    var addAct = sub === 'char' ? ctx.act('sheet', 'charEdit:__new__') : (sub === 'style' ? ctx.act('sheet', 'presetEdit:__new__') : (sub === 'scene' ? ctx.act('sheet', 'sceneEdit:__new__') : ctx.act('sheet', 'codexImport')));
    var addTitle = sub === 'codex' ? '粘贴导入法典词条' : '新建';
    var h = '<div class="pt-seg-bar"><div class="pt-seg pt-seg-4" role="tablist">' +
      [['char', '角色'], ['style', '画风'], ['scene', '场景'], ['codex', '法典']].map(function (x) {
        return '<button type="button" aria-pressed="' + (sub === x[0]) + '" data-ph-act="' + ctx.act('codexSub', x[0]) + '">' + x[1] + '</button>';
      }).join('') +
      '</div><button type="button" class="pt-ic pt-ac" title="' + addTitle + '" data-ph-act="' + addAct + '">' + TW.ui.glyph('plus') + '</button></div>';

    if (sub === 'codex') return h + renderCodexSite(ctx);

    if (sub === 'char') {
      var chars = giMergedCharacters(S);
      var inUse = {}; st.compose.chars.forEach(function (c) { inUse[c.name] = 1; });
      if (!chars.length) return h + TW.ui.empty('users', '还没有角色词条', '点击右上角 + 新建角色外观，或等待角色入档后自动同步。');
      h += '<div class="pt-grid">' + chars.map(function (c) {
        var av = roleAvatarSrc(c.name), on = !!inUse[c.name];
        return '<article class="pt-codex-card' + (on ? ' pt-on' : '') + '">' +
          '<div class="pt-codex-art">' + (av ? '<img src="' + esc(av) + '" alt="' + esc(c.name) + '">' : '<span class="pt-codex-init">' + esc(c.name.slice(0, 1)) + '</span>') +
            '<span class="pt-codex-badge">' + (c.fromPreset ? '卡内预设' : (c.fromCard ? '档案同步' : '自建')) + '</span>' +
            (on ? '<span class="pt-codex-badge" style="background:var(--tw-primary);color:var(--tw-on-primary)">已上场</span>' : '') +
          '</div>' +
          '<div class="pt-codex-body"><b>' + esc(c.name) + '</b><small>' + esc(c.tags || c.sourceLook || '待提炼英文外观词条') + '</small>' +
            '<div class="pt-codex-acts">' +
              '<button type="button" class="pt-pri" data-ph-act="' + ctx.act(on ? 'rmChar' : 'addCharGo', c.name) + '">' + (on ? '已加入' : '+ 加入创作') + '</button>' +
              '<button type="button" data-ph-act="' + ctx.act('sheet', 'charEdit:' + c.name) + '">编辑</button>' +
            '</div></div></article>';
      }).join('') + '</div>';
      return h;
    }

    if (sub === 'style') {
      var activeId = st.compose.presetId || studio.activePresetId;
      h += '<div class="pt-grid">' + studio.presets.map(function (p) {
        var on = p.id === activeId;
        return '<article class="pt-codex-card' + (on ? ' pt-on' : '') + '">' +
          '<div class="pt-codex-art"><span class="pt-codex-init">' + esc(p.name.slice(0, 1)) + '</span>' +
            '<span class="pt-codex-badge">' + (p.builtin ? '内置' : '自定义') + '</span>' +
            (on ? '<span class="pt-codex-badge" style="background:var(--tw-primary);color:var(--tw-on-primary)">使用中</span>' : '') +
          '</div>' +
          '<div class="pt-codex-body"><b>' + esc(p.name) + '</b><small>' + esc(p.artistTags || '无附加画师词') + '</small>' +
            '<div class="pt-codex-acts">' +
              '<button type="button" class="pt-pri" data-ph-act="' + ctx.act('pickPreset', p.id, '1') + '">' + (on ? '当前画风' : '套用') + '</button>' +
              '<button type="button" data-ph-act="' + ctx.act('sheet', 'presetEdit:' + p.id) + '">编辑</button>' +
            '</div></div></article>';
      }).join('') + '</div>';
      return h;
    }

    // scene
    var curSc = st.compose.sceneId || 'none';
    h += '<div class="pt-grid">' + studio.scenes.map(function (sc) {
      var on = sc.id === curSc;
      return '<article class="pt-codex-card' + (on ? ' pt-on' : '') + '">' +
        '<div class="pt-codex-art"><span class="pt-codex-init">' + esc(sc.name.slice(0, 1)) + '</span>' +
          '<span class="pt-codex-badge">' + (sc.dynamicEnv ? '实时环境' : (sc.builtin ? '内置' : '自定义')) + '</span>' +
        '</div>' +
        '<div class="pt-codex-body"><b>' + esc(sc.name) + '</b><small>' + esc(sc.dynamicEnv ? '自动读取当前故事地点/天气/时段' : (sc.tags || '不附加场景词')) + '</small>' +
          '<div class="pt-codex-acts">' +
            '<button type="button" class="pt-pri" data-ph-act="' + ctx.act('pickScene', sc.id, '1') + '">' + (on ? '已选中' : '选用') + '</button>' +
            (sc.id !== 'none' ? '<button type="button" data-ph-act="' + ctx.act('sheet', 'sceneEdit:' + sc.id) + '">编辑</button>' : '') +
          '</div></div></article>';
    }).join('') + '</div>';
    return h;
  }

  function renderProfile(ctx, sets, studio) {
    var pInfo = giProviderInfo(sets.provider), ready = isReady(sets);
    var busy = giOp || pendingCount() > 0;
    return '<div class="pt-prof-hero">' +
        '<div class="pt-prof-ic">' + TW.ui.glyph('palette') + '</div>' +
        '<div class="pt-prof-meta"><b>' + esc(pInfo.label) + ' · ' + (ready ? '已就绪' : '待配置') + '</b>' +
          '<small>' + esc(modelShort(sets)) + ' · ' + sets.width + '×' + sets.height + ' · ' + sets.steps + ' 步</small></div>' +
      '</div>' +
      '<div class="pt-list">' +
        '<button type="button" class="pt-list-row" data-ph-act="' + ctx.act('sheet', 'cfgChannel') + '">' + TW.ui.glyph('key') +
          '<span><b>生图渠道与密钥</b><small>' + esc(pInfo.label) + (pInfo.needKey ? (giHasSecret(sets.provider) ? '（本机密钥已保存）' : '（点击填写 API Key）') : '（免填独立 Key）') + '</small></span>' + TW.ui.glyph('right') + '</button>' +
        '<button type="button" class="pt-list-row" data-ph-act="' + ctx.act('sheet', 'cfgParams') + '">' + TW.ui.glyph('sliders') +
          '<span><b>默认生成参数</b><small>' + sets.steps + ' 步 · CFG ' + sets.scale + ' · ' + (sets.useAiTranslate ? '中文智能润色' : '纯英文直出') + '</small></span>' + TW.ui.glyph('right') + '</button>' +
        '<button type="button" class="pt-list-row" data-ph-act="' + ctx.act('sheet', 'cfgBackup') + '">' + TW.ui.glyph('package') +
          '<span><b>画风与词库备份</b><small>' + studio.presets.length + ' 画风 · ' + Object.keys(studio.characters).length + ' 角色词 · ' + studio.scenes.length + ' 场景（.studio.json 自动剥离密钥）</small></span>' + TW.ui.glyph('right') + '</button>' +
        '<button type="button" class="pt-list-row" data-ph-act="' + ctx.act('testGen') + '"' + (busy ? ' disabled' : '') + '>' + TW.ui.glyph('wand') +
          '<span><b>一键渠道测试</b><small>发送一张极速测试图校验当前渠道、密钥与网络连通</small></span>' + TW.ui.glyph('right') + '</button>' +
      '</div>';
  }

  function renderFooter(ctx, sets, tab) {
    var busy = giOp || pendingCount() > 0;
    var actionHtml = '';
    if (tab === 0) {
      actionHtml = '<div class="pt-dock-action">' +
        (st.stepOpen ? '<div class="pt-step-pill"><span>步数</span><input type="range" min="8" max="50" value="' + st.compose.steps + '" data-pt-step-range><b data-pt-step-val>' + st.compose.steps + '</b></div>' : '') +
        '<div class="pt-param-row">' +
          '<button type="button" class="pt-pchip" data-ph-act="' + ctx.act('sheet', 'size') + '">' + TW.ui.glyph('frame') + '<b>' + st.compose.width + '×' + st.compose.height + '</b></button>' +
          '<button type="button" class="pt-pchip' + (st.stepOpen ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('toggleStep') + '">' + TW.ui.glyph('sliders') + '步数 <b data-pt-step-chip>' + st.compose.steps + '</b></button>' +
          '<button type="button" class="pt-pchip" data-ph-act="' + ctx.act('sheet', 'advanced') + '">' + TW.ui.glyph('settings') + '<b>高级</b></button>' +
        '</div>' +
        '<div class="pt-cta-row">' +
          '<button type="button" class="pt-sq" title="随机灵感" data-ph-act="' + ctx.act('randomIdea') + '">' + TW.ui.glyph('dice') + '</button>' +
          '<button type="button" class="pt-sq" title="查看图库" data-ph-act="' + ctx.act('goTab', '1') + '">' + TW.ui.glyph('photo') + '</button>' +
          '<div class="pt-gen-wrap">' +
            '<button type="button" class="pt-gen-btn" data-ph-act="' + ctx.act(busy ? 'noop' : 'generate') + '"' + (busy ? ' disabled' : '') + '>' +
              (busy ? '<span class="tw-spin" aria-hidden="true"></span><span>生成中…</span>' : (TW.ui.glyph('sparkles') + '<span>立即生成</span>')) +
            '</button>' +
            (busy ? '<button type="button" class="pt-gen-cancel" data-ph-act="' + ctx.act('cancelGen') + '">' + TW.ui.glyph('stop') + '取消</button>' : '') +
          '</div>' +
        '</div></div>';
    }
    var navItems = [
      [0, 'spark', '创作'],
      [1, 'photo', '图库'],
      [2, 'grid', '灵感库'],
      [3, 'settings', '渠道']
    ];
    return '<footer class="pt-footer">' + actionHtml +
      '<nav class="pt-bnav" role="tablist" aria-label="AI 绘坊导航">' + navItems.map(function (it) {
        return '<button type="button" role="tab" aria-selected="' + (tab === it[0]) + '" data-ph-act="' + ctx.act('goTab', String(it[0])) + '">' + TW.ui.glyph(it[1]) + '<span>' + it[2] + '</span></button>';
      }).join('') + '</nav></footer>';
  }

  /* ---- 浮层弹框（全部走 TW.overlay，原生支持小窗底部/全屏居中/Esc/光标保持） ---- */
  function sheetWrap(title, body, foot, ctx) {
    return '<div class="tw-scrim" data-ph-act="' + ctx.act('closeSheet') + '" aria-hidden="true"></div>' +
      '<section class="tw-sheet pt-sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" data-tw-esc="' + ctx.act('closeSheet') + '">' +
      '<div class="tw-sheet-grip"></div><div class="tw-sheet-head"><h2>' + esc(title) + '</h2>' + TW.ui.iconBtn('close', '关闭', ctx.act('closeSheet')) + '</div>' +
      body + (foot ? '<div class="pt-sheet-foot">' + foot + '</div>' : '') + '</section>';
  }

  function renderOverlay(ctx) {
    if (!st.sheet) return '';
    syncScope();
    var S = ctx.S, sets = giSettings(), studio = giStudio(), k = st.sheet, arg = k.slice(k.indexOf(':') + 1);

    if (k === 'editor') {
      var d = st.draft || { desc: st.compose.desc, useAi: st.compose.useAi !== null ? st.compose.useAi : sets.useAiTranslate };
      return sheetWrap('编辑提示词',
        '<label class="pt-field"><span>画面描述 / 英文 Tag</span><textarea data-tw-focus data-tw-f="desc" rows="5" placeholder="输入自然中文画面描述，或英文 Danbooru Tag（如 sunset beach, warm lighting, looking at viewer）">' + esc(d.desc) + '</textarea></label>' +
        '<div class="pt-toggle-row"><span><b>中文自动润色</b><small>关闭后按纯英文 Tag 直接出图，不调用文字模型</small></span>' +
          '<button type="button" class="pt-xsbtn' + (d.useAi ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('draftToggle', 'useAi') + '">' + (d.useAi ? '已开启' : '纯英文直出') + '</button></div>',
        TW.ui.btn('保存', ctx.act('commitEditor'), 'filled', 'check') + TW.ui.btn('取消', ctx.act('closeSheet'), 'text'), ctx);
    }
    if (k === 'neg') {
      var nd = st.draft || { neg: st.compose.neg };
      return sheetWrap('负面提示词',
        '<label class="pt-field"><span>留空则使用当前画风预设的默认负面词</span><textarea data-tw-focus data-tw-f="neg" rows="4" placeholder="lowres, bad anatomy, extra fingers, blurry...">' + esc(nd.neg) + '</textarea></label>',
        TW.ui.btn('保存', ctx.act('commitNeg'), 'filled', 'check') + TW.ui.btn('恢复预设默认', ctx.act('clearNeg'), 'tonal'), ctx);
    }
    if (k === 'size') {
      var sd = st.draft || { width: st.compose.width, height: st.compose.height };
      return sheetWrap('选择画布尺寸',
        '<div class="pt-size-grid">' + SIZE_PRESETS.map(function (p) {
          var on = Number(sd.width) === p.w && Number(sd.height) === p.h;
          return '<button type="button" class="pt-size-opt' + (on ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('pickSize', String(p.w), String(p.h)) + '"><b>' + p.label + '</b><small>' + p.w + '×' + p.h + '</small></button>';
        }).join('') + '</div>' +
        '<div class="pt-row2"><label class="pt-field"><span>自定义宽 (64 倍数)</span><input type="number" data-tw-f="width" min="64" max="2048" step="64" value="' + esc(sd.width) + '"></label>' +
        '<label class="pt-field"><span>自定义高 (64 倍数)</span><input type="number" data-tw-f="height" min="64" max="2048" step="64" value="' + esc(sd.height) + '"></label></div>',
        TW.ui.btn('应用尺寸', ctx.act('commitSize'), 'filled', 'check'), ctx);
    }
    if (k === 'advanced') {
      var ad = st.draft || { scale: st.compose.scale, seed: st.compose.seed, useAi: st.compose.useAi !== null ? st.compose.useAi : sets.useAiTranslate, sampler: sets.sampler, varietyPlus: sets.varietyPlus };
      return sheetWrap('高级生成设置',
        '<div class="pt-row2"><label class="pt-field"><span>引导系数 (CFG)</span><input type="number" data-tw-f="scale" min="0" max="20" step="0.5" value="' + esc(ad.scale) + '"></label>' +
        '<label class="pt-field"><span>随机种子（留空随机）</span><input type="number" data-tw-f="seed" placeholder="留空每次随机" value="' + esc(ad.seed) + '"></label></div>' +
        '<label class="pt-field"><span>采样器</span><select data-tw-f="sampler">' + GI_NAI_SAMPLERS.map(function (s) { return '<option value="' + esc(s[0]) + '"' + (ad.sampler === s[0] ? ' selected' : '') + '>' + esc(s[1]) + '</option>'; }).join('') + '</select></label>' +
        '<div class="pt-toggle-row"><span><b>中文智能润色</b><small>关闭则免文字模型纯英文直出</small></span><button type="button" class="pt-xsbtn' + (ad.useAi ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('draftToggle', 'useAi') + '">' + (ad.useAi ? '开启' : '关闭') + '</button></div>' +
        '<div class="pt-toggle-row"><span><b>Variety+ 多样性增强</b><small>NAI V4/V4.5 推荐开启</small></span><button type="button" class="pt-xsbtn' + (ad.varietyPlus ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('draftToggle', 'varietyPlus') + '">' + (ad.varietyPlus ? '开启' : '关闭') + '</button></div>',
        TW.ui.btn('保存并应用', ctx.act('commitAdvanced'), 'filled', 'check'), ctx);
    }
    if (k === 'style') {
      var curP = st.compose.presetId || studio.activePresetId;
      return TW.ui.sheet('选择画风预设', studio.presets.map(function (p) {
        return { icon: p.id === curP ? 'check' : 'palette', label: p.name, desc: (p.artistTags || '').slice(0, 64), act: ctx.act('pickPreset', p.id, '0') };
      }).concat([{ icon: 'grid', label: '在灵感库管理画风…', desc: '新建或编辑画师词条', act: ctx.act('goTab', '2', 'style') }]), ctx.act('closeSheet'));
    }
    if (k === 'scene') {
      var curS = st.compose.sceneId || 'none';
      return TW.ui.sheet('选择场景模板', studio.scenes.map(function (sc) {
        return { icon: sc.id === curS ? 'check' : 'photo', label: sc.name, desc: sc.dynamicEnv ? '实时同步当前故事地点/天气/时段' : (sc.tags || '不附加场景词').slice(0, 64), act: ctx.act('pickScene', sc.id, '0') };
      }), ctx.act('closeSheet'));
    }
    if (k === 'channel') {
      return TW.ui.sheet('切换生图渠道', GI_PROVIDERS.map(function (p) {
        var hasK = !p.needKey || giHasSecret(p.id);
        return { icon: sets.provider === p.id ? 'check' : 'key', label: p.label, desc: hasK ? '可直接生图' : '需要填写 API Key（点渠道页配置）', act: ctx.act('quickProvider', p.id) };
      }).concat([{ icon: 'settings', label: '完整渠道与密钥设置…', desc: '配置 API 地址、模型与 Key', act: ctx.act('sheet', 'cfgChannel') }]), ctx.act('closeSheet'));
    }
    if (k === 'onboard') {
      var od = st.draft || { provider: sets.provider === 'plugin' ? 'novel' : sets.provider, key: '' };
      return sheetWrap('2 步开启 AI 绘坊',
        '<p class="tw-sheet-note" style="padding:0">选一个生图渠道，填入密钥或直接复用酒馆自带 NovelAI 即可立刻出图。密钥仅保存在本机浏览器，不进聊天变量。</p>' +
        '<label class="pt-field"><span>第 1 步 · 选择渠道</span><select data-tw-f="provider">' + GI_PROVIDERS.map(function (p) { return '<option value="' + esc(p.id) + '"' + (od.provider === p.id ? ' selected' : '') + '>' + esc(p.label) + '</option>'; }).join('') + '</select></label>' +
        (giProviderInfo(od.provider).needKey ? '<label class="pt-field"><span>第 2 步 · 填入本机 API Key</span><input type="password" data-tw-focus data-tw-f="key" placeholder="如 NovelAI 的 pst-..." value="' + esc(od.key) + '"></label>' : '<p class="tw-sheet-note" style="padding:0">该渠道无需额外密钥，点下方按钮即可立刻启用。</p>'),
        TW.ui.btn('保存并开始生图', ctx.act('commitOnboard'), 'filled', 'check') + TW.ui.btn('去完整渠道页', ctx.act('goTab', '3'), 'tonal'), ctx);
    }
    if (k === 'addchar' || k.indexOf('swap:') === 0) {
      var swapOld = k.indexOf('swap:') === 0 ? arg : '';
      var all = giMergedCharacters(S), used = {};
      st.compose.chars.forEach(function (c) { used[c.name] = 1; });
      var list = all.filter(function (c) { return !used[c.name] || c.name === swapOld; });
      return TW.ui.sheet(swapOld ? ('替换角色「' + swapOld + '」') : '添加出场角色（最多 4 人）',
        list.map(function (c) {
          return { icon: 'user', label: c.name, desc: (c.tags || c.sourceLook || '暂无外观词条').slice(0, 60), act: ctx.act(swapOld ? 'swapChar' : 'addChar', swapOld || c.name, c.name) };
        }).concat([{ icon: 'plus', label: '新建自定义角色…', desc: '手动填写外观英文 Tag', act: ctx.act('sheet', 'charEdit:__new__') }]), ctx.act('closeSheet'));
    }
    if (k.indexOf('pos:') === 0) {
      var pc = st.compose.chars.find(function (c) { return c.name === arg; });
      var curPos = pc ? (pc.pos || 'auto') : 'auto';
      var cells = '';
      var cols = ['A', 'B', 'C', 'D', 'E'];
      for (var r = 1; r <= 5; r++) for (var ci = 0; ci < 5; ci++) {
        var code = cols[ci] + r;
        cells += '<button type="button" class="pt-pos-cell' + (curPos === code ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('setPos', arg, code) + '">' + code + '</button>';
      }
      return sheetWrap('角色站位 · ' + arg,
        '<div class="pt-toggle-row"><span><b>交给模型自动排位 (AUTO)</b><small>关闭后按下方 5×5 画面格子精确定位（NAI V4/V4.5 支持）</small></span>' +
          '<button type="button" class="pt-xsbtn' + (curPos === 'auto' ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('setPos', arg, 'auto') + '">' + (curPos === 'auto' ? 'AUTO' : '切回 AUTO') + '</button></div>' +
        '<div class="pt-pos-grid">' + cells + '</div>',
        TW.ui.btn('完成', ctx.act('closeSheet'), 'filled', 'check'), ctx);
    }
    if (k.indexOf('wardrobe:') === 0) {
      var wc = st.compose.chars.find(function (c) { return c.name === arg; });
      var curWear = giCharacterWardrobeText(S, arg);
      var wrSets = typeof TW.wardrobeSetsOf === 'function' ? TW.wardrobeSetsOf(arg) : [];
      var items = [
        { icon: wc && wc.outfitSync !== false && !wc.setName ? 'check' : 'shirt', label: '自动同步当前穿着', desc: curWear || '当前穿着为空，换装后自动带入', act: ctx.act('pickCharWear', arg, '__current__') },
        { icon: wc && wc.outfitSync === false && !wc.setName ? 'check' : 'close', label: '不同步衣柜穿着', desc: '只使用角色基础外观词条', act: ctx.act('pickCharWear', arg, '__off__') }
      ].concat(wrSets.map(function (ws) {
        return { icon: wc && wc.setName === ws.name ? 'check' : 'hanger', label: '套装 · ' + ws.name, desc: ws.text || ws.note || '已存衣柜套装', act: ctx.act('pickCharWear', arg, ws.name) };
      })).concat([{ icon: 'hanger', label: '打开「' + arg + '」的衣柜换装…', desc: '直接去衣柜配搭或设计新穿搭', act: ctx.act('jumpWardrobe', arg) }]);
      return TW.ui.sheet('衣柜穿搭同步 · ' + arg, items, ctx.act('closeSheet'));
    }
    if (k.indexOf('charEdit:') === 0) {
      var cd = st.draft || { isNew: arg === '__new__', name: arg === '__new__' ? '' : arg, gender: 'female', tags: '', uc: '', pos: 'auto', outfitSync: true, sourceLook: '' };
      return sheetWrap(cd.isNew ? '新建角色词条' : ('编辑角色 · ' + cd.name),
        (cd.isNew ? '<label class="pt-field"><span>角色名</span><input type="text" data-tw-focus data-tw-f="name" value="' + esc(cd.name) + '" placeholder="如：千早爱音"></label>' : '') +
        '<label class="pt-field"><span>性别</span><select data-tw-f="gender"><option value="female"' + (cd.gender !== 'male' ? ' selected' : '') + '>女性 (1girl)</option><option value="male"' + (cd.gender === 'male' ? ' selected' : '') + '>男性 (1boy)</option></select></label>' +
        '<label class="pt-field"><span>英文外观 Tag（逗号分隔）</span><textarea data-tw-f="tags" rows="7" placeholder="1girl, long black hair, amber eyes...">' + esc(cd.tags) + '</textarea></label>' +
        '<label class="pt-field"><span>角色防串色负面词（选填）</span><input type="text" data-tw-f="uc" value="' + esc(cd.uc) + '" placeholder="如：blonde hair, blue eyes"></label>' +
        (cd.sourceLook ? '<p class="tw-sheet-note" style="padding:0">档案外貌参考：' + esc(cd.sourceLook.slice(0, 120)) + '</p>' : ''),
        TW.ui.btn('保存', ctx.act('saveCharEdit'), 'filled', 'check') +
        (!cd.isNew && cd.sourceLook ? TW.ui.btn('AI 提炼 Tag', ctx.act('extractTags', cd.name), 'tonal', 'wand') : '') +
        (!cd.isNew ? TW.ui.btn('看档案', ctx.act('jumpCh', cd.name), 'tonal', 'user') : '') +
        (!cd.isNew ? TW.ui.btn('衣柜', ctx.act('jumpWardrobe', cd.name), 'tonal', 'hanger') : ''), ctx);
    }
    if (k.indexOf('presetEdit:') === 0) {
      var pd = st.draft || { id: '', name: '', artistTags: '', negativeTags: '', builtin: false };
      return sheetWrap(pd.id ? ('编辑画风 · ' + pd.name) : '新建画风预设',
        '<label class="pt-field"><span>画风名称</span><input type="text" data-tw-focus data-tw-f="name" value="' + esc(pd.name) + '" placeholder="如：清透日系厚涂"></label>' +
        '<label class="pt-field"><span>正向画师/画质词</span><textarea data-tw-f="artistTags" rows="3">' + esc(pd.artistTags) + '</textarea></label>' +
        '<label class="pt-field"><span>默认负面词</span><textarea data-tw-f="negativeTags" rows="2">' + esc(pd.negativeTags) + '</textarea></label>',
        TW.ui.btn('保存画风', ctx.act('savePresetEdit'), 'filled', 'check') + (!pd.builtin && pd.id ? TW.ui.btn('删除', ctx.act('delPreset', pd.id), 'danger', 'trash') : ''), ctx);
    }
    if (k.indexOf('sceneEdit:') === 0) {
      var scd = st.draft || { id: '', name: '', tags: '', builtin: false };
      return sheetWrap(scd.id ? ('编辑场景 · ' + scd.name) : '新建场景模板',
        '<label class="pt-field"><span>场景名称</span><input type="text" data-tw-focus data-tw-f="name" value="' + esc(scd.name) + '" placeholder="如：夜晚篝火"></label>' +
        '<label class="pt-field"><span>场景英文 Tag</span><textarea data-tw-f="tags" rows="3">' + esc(scd.tags) + '</textarea></label>',
        TW.ui.btn('保存场景', ctx.act('saveSceneEdit'), 'filled', 'check') + (!scd.builtin && scd.id ? TW.ui.btn('删除', ctx.act('delScene', scd.id), 'danger', 'trash') : ''), ctx);
    }
    if (k.indexOf('apply:') === 0) {
      var roles = giMergedCharacters(S);
      var appD = st.draft || { role: (st.compose.chars[0] && st.compose.chars[0].name) || (roles[0] && roles[0].name) || '' };
      return sheetWrap('设为角色头像 / 立绘',
        '<label class="pt-field"><span>选择目标角色</span><select data-tw-f="role">' + roles.map(function (r) { return '<option value="' + esc(r.name) + '"' + (appD.role === r.name ? ' selected' : '') + '>' + esc(r.name) + '</option>'; }).join('') + '</select></label>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' + ROLE_SLOTS.map(function (rs) {
          return TW.ui.btn(rs[2], ctx.act('applyRoleSlot', arg, rs[0], rs[1]), rs[0] === 'portrait' && rs[1] === 'normal' ? 'filled' : 'tonal', 'user');
        }).join('') + '</div>',
        TW.ui.btn('关闭', ctx.act('closeSheet'), 'text'), ctx);
    }
    if (k.indexOf('bindWr:') === 0) {
      var bRoles = ['玩家'].concat(giMergedCharacters(S).map(function (r) { return r.name; }).filter(function (n, i, a) { return n !== '玩家' && a.indexOf(n) === i; }));
      var bd = st.draft || { owner: (st.compose.chars[0] && st.compose.chars[0].name) || '玩家', setName: '' };
      var wrList = typeof TW.wardrobeSetsOf === 'function' ? TW.wardrobeSetsOf(bd.owner) : [];
      if (!bd.setName && wrList[0]) bd.setName = wrList[0].name;
      return sheetWrap('存入衣柜套装配图 / 立绘',
        '<label class="pt-field"><span>归属人物</span><select data-tw-f="owner" data-pt-owner-reload="1">' + bRoles.map(function (r) { return '<option value="' + esc(r) + '"' + (bd.owner === r ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></label>' +
        (wrList.length ? '<label class="pt-field"><span>目标套装</span><select data-tw-f="setName">' + wrList.map(function (ws) { return '<option value="' + esc(ws.name) + '"' + (bd.setName === ws.name ? ' selected' : '') + '>' + esc(ws.name) + '</option>'; }).join('') + '</select></label>' : '<p class="tw-sheet-note" style="padding:0">该人物衣柜还没有已存套装，可先去衣柜存一套穿搭。</p>'),
        (wrList.length ? TW.ui.btn('绑为换装立绘', ctx.act('commitBindWr', arg, '1'), 'filled', 'user') + TW.ui.btn('存为套装配图', ctx.act('commitBindWr', arg, '0'), 'tonal', 'hanger') : TW.ui.btn('去衣柜看看', ctx.act('jumpWardrobe', bd.owner), 'filled', 'hanger')), ctx);
    }
    if (k === 'cfgChannel') {
      var cd2 = st.draft || Object.assign({}, sets, { keyInput: '' });
      var pInf = giProviderInfo(cd2.provider), hasS = giHasSecret(cd2.provider);
      var urlKey = cd2.provider === 'novel' ? 'novelUrl' : (cd2.provider === 'silicon' ? 'siliconUrl' : (cd2.provider === 'openai' ? 'openaiUrl' : (cd2.provider === 'sdwebui' ? 'sdUrl' : (cd2.provider === 'comfy' ? 'comfyUrl' : ''))));
      var modKey = cd2.provider === 'novel' || cd2.provider === 'st-novel' ? 'novelModel' : (cd2.provider === 'silicon' ? 'siliconModel' : (cd2.provider === 'openai' ? 'openaiModel' : (cd2.provider === 'comfy' ? 'comfyWorkflow' : '')));
      return sheetWrap('生图渠道与密钥',
        '<div class="pt-toggle-row"><span><b>启用 AI 生图</b><small>关闭后所有生图入口均暂停</small></span><button type="button" class="pt-xsbtn' + (cd2.enabled ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('draftToggle', 'enabled') + '">' + (cd2.enabled ? '已开启' : '已关闭') + '</button></div>' +
        '<label class="pt-field"><span>渠道选择</span><select data-tw-f="provider" data-pt-prov-reload="1">' + GI_PROVIDERS.map(function (p) { return '<option value="' + esc(p.id) + '"' + (cd2.provider === p.id ? ' selected' : '') + '>' + esc(p.label) + '</option>'; }).join('') + '</select></label>' +
        (urlKey ? '<label class="pt-field"><span>接口地址 (URL)</span><input type="text" data-tw-f="' + urlKey + '" value="' + esc(cd2[urlKey] || '') + '"></label>' : '') +
        (modKey ? '<label class="pt-field"><span>模型 / 工作流</span>' + (modKey === 'novelModel' ? '<select data-tw-f="novelModel">' + GI_NAI_MODELS.map(function (m) { return '<option value="' + esc(m[0]) + '"' + (cd2.novelModel === m[0] ? ' selected' : '') + '>' + esc(m[1]) + '</option>'; }).join('') + '</select>' : '<input type="text" data-tw-f="' + modKey + '" value="' + esc(cd2[modKey] || '') + '">') + '</label>' : '') +
        (pInf.needKey ? '<label class="pt-field"><span>本机 API Key' + (hasS ? '（已存本机，留空保持不变）' : '（必填）') + '</span><input type="password" data-tw-f="keyInput" value="' + esc(cd2.keyInput || '') + '" placeholder="' + (hasS ? '••••••（输入新 Key 可覆盖）' : '粘贴 API Key') + '"></label>' : ''),
        TW.ui.btn('保存渠道', ctx.act('saveCfgChannel'), 'filled', 'check') + (pInf.needKey && hasS ? TW.ui.btn('清除密钥', ctx.act('clearKey', cd2.provider), 'danger', 'trash') : ''), ctx);
    }
    if (k === 'cfgParams') {
      var pr = st.draft || Object.assign({}, sets);
      return sheetWrap('默认生成参数',
        '<div class="pt-row2"><label class="pt-field"><span>默认宽</span><input type="number" data-tw-f="width" step="64" value="' + esc(pr.width) + '"></label>' +
        '<label class="pt-field"><span>默认高</span><input type="number" data-tw-f="height" step="64" value="' + esc(pr.height) + '"></label></div>' +
        '<div class="pt-row2"><label class="pt-field"><span>默认步数</span><input type="number" data-tw-f="steps" min="1" max="60" value="' + esc(pr.steps) + '"></label>' +
        '<label class="pt-field"><span>默认 CFG</span><input type="number" data-tw-f="scale" min="0" max="30" step="0.5" value="' + esc(pr.scale) + '"></label></div>' +
        '<label class="pt-field"><span>全局画风补充后缀（选填）</span><input type="text" data-tw-f="stylePrompt" value="' + esc(pr.stylePrompt || '') + '" placeholder="附加在每张图提示词末尾"></label>' +
        '<div class="pt-toggle-row"><span><b>默认启用中文智能润色</b><small>由小手机文字模型将中文转为英文标签</small></span><button type="button" class="pt-xsbtn' + (pr.useAiTranslate ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('draftToggle', 'useAiTranslate') + '">' + (pr.useAiTranslate ? '开启' : '关闭') + '</button></div>',
        TW.ui.btn('保存默认参数', ctx.act('saveCfgParams'), 'filled', 'check'), ctx);
    }
    if (k === 'cfgBackup') {
      return sheetWrap('画风与词库备份 (.studio.json)',
        '<p class="tw-sheet-note" style="padding:0">导出包含全部画风预设、角色外观词条与场景模板；<b>自动剥离所有本机 API Key</b>，可直接分享给好友或跨卡复用。</p>',
        TW.ui.btn('导出 .studio.json', ctx.act('exportStudio'), 'filled', 'download') + TW.ui.btn('导入合并', ctx.act('importStudio'), 'tonal', 'upload'), ctx);
    }
    if (k === 'codexImport') {
      var ci = st.draft || { title: '', text: '' };
      return sheetWrap('导入法典词条',
        '<label class="pt-field"><span>名称（存为画风或场景时使用，可留空）</span><input type="text" data-tw-f="title" value="' + esc(ci.title || '') + '" placeholder="如：所长清透画风 / 霓虹雨夜"></label>' +
        '<label class="pt-field"><span>粘贴法典词条（支持 NovelAI 权重与 char1: 角色段）</span><textarea data-tw-focus data-tw-f="text" rows="5" placeholder="从法典站复制后直接 Ctrl+V 粘贴到这里…">' + esc(ci.text || '') + '</textarea></label>',
        TW.ui.btn('填入创作提示词', ctx.act('codexCommitImport', 'prompt'), 'filled', 'spark') +
        TW.ui.btn('存为画风预设', ctx.act('codexCommitImport', 'style'), 'tonal', 'palette') +
        TW.ui.btn('存为场景模板', ctx.act('codexCommitImport', 'scene'), 'tonal', 'frame'), ctx);
    }
    if (k === 'codexCfg') {
      var cc = st.draft || Object.assign({}, cx.cfg);
      return sheetWrap('法典站来源与代理设置',
        '<p class="tw-sheet-note" style="padding:0">法典数据源：<b>' + esc(CODEX_SITE) + '</b>（与 Plana-App 同源）。「原站直览」免跨域开箱即用；如需在「结构化目录」直接拉取 JSON，请先在酒馆 config.yaml 开启 <code>enableCorsProxy: true</code> 并填写代理前缀 <code>/proxy/</code>，或填写支持跨域的镜像前缀。</p>' +
        '<label class="pt-field"><span>JSON 代理 / 镜像前缀（留空为直连）</span><input type="text" data-tw-f="proxyBase" value="' + esc(cc.proxyBase || '') + '" placeholder="例如：/proxy/ 或留空"></label>' +
        '<div class="pt-toggle-row"><span><b>结构化目录显示 R18 法典</b><small>默认隐藏成人向法典，开启后才会列出</small></span><button type="button" class="pt-xsbtn' + (cc.showR18 ? ' pt-on' : '') + '" data-ph-act="' + ctx.act('draftToggle', 'showR18') + '">' + (cc.showR18 ? '已开启' : '已隐藏') + '</button></div>',
        TW.ui.btn('保存设置', ctx.act('codexSaveCfg'), 'filled', 'check') + TW.ui.btn('打开原站 ↗', ctx.act('codexOpenExt'), 'tonal'), ctx);
    }
    if (k.indexOf('codexEntry:') === 0) {
      var idx = parseInt(arg, 10);
      var entry = cx.filteredCache[idx], meta = cxSelectedMeta();
      if (!entry || !meta) return '';
      var img = cxImgUrl(meta, entry);
      var full = [entry.tags || ''].concat((Array.isArray(entry.characterPrompts) ? entry.characterPrompts : []).map(function (c) { return (c.label ? (c.label + ': ') : '') + (c.prompt || ''); })).filter(Boolean).join('\n\n');
      return sheetWrap(entry.title || '法典词条详情',
        (img ? '<div class="pt-cx-preview"><img src="' + esc(img) + '" alt="' + esc(entry.title || '') + '"></div>' : '') +
        (Array.isArray(entry.path) && entry.path.length ? '<div class="pt-meta-pills">' + entry.path.map(function (p) { return '<span class="pt-pill-xs">' + esc(p) + '</span>'; }).join('') + '</div>' : '') +
        '<label class="pt-field"><span>词条内容</span><textarea rows="5" readonly>' + esc(full) + '</textarea></label>',
        TW.ui.btn('填入创作提示词', ctx.act('codexUseEntry', String(idx), 'prompt'), 'filled', 'spark') +
        TW.ui.btn('存为画风', ctx.act('codexUseEntry', String(idx), 'style'), 'tonal', 'palette') +
        TW.ui.btn('存为场景', ctx.act('codexUseEntry', String(idx), 'scene'), 'tonal', 'frame'), ctx);
    }
    return '';
  }

  function openSheet(k, S) {
    var sets = giSettings(), studio = giStudio(), arg = k.slice(k.indexOf(':') + 1);
    st.stepOpen = false;
    st.sheet = k;
    if (k === 'editor') st.draft = { desc: st.compose.desc, useAi: st.compose.useAi !== null ? st.compose.useAi : sets.useAiTranslate };
    else if (k === 'neg') st.draft = { neg: st.compose.neg };
    else if (k === 'size') st.draft = { width: st.compose.width, height: st.compose.height };
    else if (k === 'advanced') st.draft = { scale: st.compose.scale, seed: st.compose.seed, useAi: st.compose.useAi !== null ? st.compose.useAi : sets.useAiTranslate, sampler: sets.sampler, varietyPlus: sets.varietyPlus };
    else if (k === 'onboard') st.draft = { provider: sets.provider === 'plugin' ? 'novel' : sets.provider, key: '' };
    else if (k === 'cfgChannel') st.draft = Object.assign({}, sets, { keyInput: '' });
    else if (k === 'cfgParams') st.draft = Object.assign({}, sets);
    else if (k === 'codexImport') st.draft = { title: '', text: '' };
    else if (k === 'codexCfg') st.draft = Object.assign({}, cx.cfg);
    else if (k.indexOf('charEdit:') === 0) {
      var merged = giMergedCharacters(S);
      var hit = arg !== '__new__' ? merged.find(function (c) { return c.name === arg; }) : null;
      st.draft = hit ? { isNew: false, name: hit.name, gender: hit.gender, tags: hit.tags, uc: hit.uc, pos: hit.pos, outfitSync: hit.outfitSync, sourceLook: hit.sourceLook } : { isNew: true, name: '', gender: 'female', tags: '', uc: '', pos: 'auto', outfitSync: true, sourceLook: '' };
    } else if (k.indexOf('presetEdit:') === 0) {
      var ph = arg !== '__new__' ? studio.presets.find(function (p) { return p.id === arg; }) : null;
      st.draft = ph ? Object.assign({}, ph) : { id: '', name: '', artistTags: '', negativeTags: GI_BUILTIN_PRESETS[0].negativeTags, builtin: false };
    } else if (k.indexOf('sceneEdit:') === 0) {
      var sh = arg !== '__new__' ? studio.scenes.find(function (s) { return s.id === arg; }) : null;
      st.draft = sh ? Object.assign({}, sh) : { id: '', name: '', tags: '', builtin: false };
    } else if (k.indexOf('apply:') === 0) {
      var roles = giMergedCharacters(S);
      st.draft = { role: (st.compose.chars[0] && st.compose.chars[0].name) || (roles[0] && roles[0].name) || '' };
    } else if (k.indexOf('bindWr:') === 0) {
      var ow = (st.compose.chars[0] && st.compose.chars[0].name) || '玩家';
      var ws = typeof TW.wardrobeSetsOf === 'function' ? TW.wardrobeSetsOf(ow) : [];
      st.draft = { owner: ow, setName: (ws[0] && ws[0].name) || '' };
    } else st.draft = null;
  }

  function addOrUpdateChar(name, opts) {
    opts = opts || {};
    var idx = st.compose.chars.findIndex(function (c) { return c.name === name; });
    if (idx >= 0) {
      st.compose.chars[idx] = Object.assign({}, st.compose.chars[idx], opts);
    } else if (st.compose.chars.length < 4) {
      var studio = giStudio(), saved = studio.characters[name] || {};
      st.compose.chars.push(Object.assign({
        name: name,
        pos: saved.pos || 'auto',
        outfitSync: saved.outfitSync !== false,
        outfitText: '',
        setName: ''
      }, opts));
    }
    st.charExpanded = true;
  }

  function doGenerate() {
    var sets = giSettings();
    if (!isReady(sets)) {
      openSheet('onboard', getStat() || {});
      return;
    }
    var studio = giStudio();
    var presetId = st.compose.presetId || studio.activePresetId;
    var sceneId = st.compose.sceneId || 'none';
    var useAi = st.compose.useAi !== null ? st.compose.useAi : sets.useAiTranslate;
    var details = {
      title: st.compose.title || (st.compose.chars.length ? st.compose.chars.map(function (c) { return c.name; }).join('、') : (st.compose.desc || '绘坊作品').slice(0, 20)),
      description: st.compose.desc,
      negativePrompt: st.compose.neg || '',
      presetId: presetId,
      sceneId: sceneId,
      chars: st.compose.chars.map(function (c) { return { name: c.name, pos: c.pos || 'auto', outfitSync: c.outfitSync !== false, outfitText: c.outfitText || '' }; }),
      width: st.compose.width,
      height: st.compose.height,
      steps: st.compose.steps,
      scale: st.compose.scale,
      seed: st.compose.seed ? Number(st.compose.seed) : 0,
      useAi: useAi
    };
    setMsg('正在提交生图任务…', false);
    var origin = 'paint:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    giRequest('album', origin, { detached: true, details: details }).then(function (item) {
      if (item && item.id) {
        st.lastItemId = item.id;
        st.galId = item.id;
        setMsg('出图完成，可一键设为立绘/头像或进图库查看', false);
      }
      TW.redraw('paint');
    }, function (e) {
      setMsg(giError(e), true);
      TW.redraw('paint');
    });
  }

  TW.openPaint = function (opts) {
    opts = opts || {};
    syncScope();
    var S = getStat() || {};
    var targetTab = opts.tab !== undefined ? Number(opts.tab) : 0;
    st.sheet = ''; st.draft = null;
    if (opts.codexSub) st.codexSub = opts.codexSub;
    if (opts.char) {
      if (targetTab === 0) {
        st.compose.chars = [];
        addOrUpdateChar(opts.char, {
          outfitSync: opts.importWardrobe !== false,
          outfitText: opts.outfitText || '',
          setName: opts.setName || ''
        });
        if (opts.mode === 'avatar') { st.compose.width = 1024; st.compose.height = 1024; }
        else if (opts.mode === 'wide') { st.compose.width = 1216; st.compose.height = 832; }
        else { st.compose.width = 832; st.compose.height = 1216; }
        if (opts.desc !== undefined) st.compose.desc = opts.desc;
        if (opts.title) st.compose.title = opts.title;
        st.sheet = '';
      } else {
        st.codexSub = 'char';
        openSheet('charEdit:' + opts.char, S);
      }
    }
    if (root && typeof root.__isphGoto === 'function') {
      root.__isphGoto('app', 'paint', targetTab);
    } else {
      tabIdx = targetTab;
      runAction('app:paint');
    }
  };

  TW.register({
    id: 'paint',
    view: function (ctx) {
      syncScope();
      var S = ctx.S, sets = giSettings(), studio = giStudio();
      var tab = [0, 1, 2, 3].indexOf(tabIdx) >= 0 ? tabIdx : 0;
      var tipMsg = st.tip || giTip;
      var tipBad = st.tip ? st.bad : giBad;
      var top = tab === 0 ? createTopBar(ctx, sets, studio) : TW.ui.head(['AI 绘坊', '图库', '灵感库', '渠道与设置'][tab], '', [], ctx.back);
      var body = '';
      if (tab === 0) body = renderCreate(ctx, S, sets, studio);
      else if (tab === 1) body = renderGallery(ctx);
      else if (tab === 2) body = renderCodex(ctx, S, studio);
      else body = renderProfile(ctx, sets, studio);
      return top + '<div class="pt-main">' + TW.ui.status(tipMsg, tipBad) + body + '</div>' + renderFooter(ctx, sets, tab);
    },
    overlay: renderOverlay,
    actions: {
      noop: function () { return false; },
      goTab: function (ctx, t, sub) {
        st.sheet = ''; st.draft = null; st.stepOpen = false;
        tabIdx = Math.max(0, Math.min(3, parseInt(t, 10) || 0));
        if (sub) st.codexSub = sub;
      },
      codexSub: function (ctx, sub) { st.codexSub = sub; },
      sheet: function (ctx, k) { openSheet(k, ctx.S); },
      closeSheet: function () { st.sheet = ''; st.draft = null; },
      toggleChars: function () {
        if (!st.compose.chars.length) openSheet('addchar', getStat() || {});
        else st.charExpanded = !st.charExpanded;
      },
      toggleStep: function () { st.stepOpen = !st.stepOpen; },
      clearPrompt: function () { st.compose.desc = ''; setMsg('', false); },
      randomIdea: function () {
        var cur = st.compose.desc;
        var pool = RANDOM_IDEAS.filter(function (x) { return x !== cur; });
        st.compose.desc = pool[Math.floor(Math.random() * pool.length)] || RANDOM_IDEAS[0];
        setMsg('已填入一条随手灵感，点击提示词可微调', false);
      },
      draftToggle: function (ctx, key) { if (st.draft) st.draft[key] = !st.draft[key]; },
      commitEditor: function () {
        if (!st.draft) return;
        st.compose.desc = String(st.draft.desc || '').trim();
        st.compose.useAi = !!st.draft.useAi;
        st.sheet = ''; st.draft = null;
      },
      commitNeg: function () {
        if (!st.draft) return;
        st.compose.neg = String(st.draft.neg || '').trim();
        st.sheet = ''; st.draft = null;
      },
      clearNeg: function () { st.compose.neg = ''; st.sheet = ''; st.draft = null; },
      pickSize: function (ctx, w, h) {
        st.compose.width = giRound64(w, 832);
        st.compose.height = giRound64(h, 1216);
        st.sheet = ''; st.draft = null;
      },
      commitSize: function () {
        if (!st.draft) return;
        st.compose.width = giRound64(st.draft.width, 832);
        st.compose.height = giRound64(st.draft.height, 1216);
        st.sheet = ''; st.draft = null;
      },
      commitAdvanced: function () {
        if (!st.draft) return;
        var sc = Number(st.draft.scale);
        if (isFinite(sc) && sc >= 0 && sc <= 30) st.compose.scale = Math.round(sc * 10) / 10;
        st.compose.seed = String(st.draft.seed || '').replace(/[^\d]/g, '').slice(0, 10);
        st.compose.useAi = !!st.draft.useAi;
        giSaveSettings({ sampler: st.draft.sampler, varietyPlus: !!st.draft.varietyPlus });
        st.sheet = ''; st.draft = null;
      },
      pickPreset: function (ctx, id, goCreate) {
        st.compose.presetId = id;
        giSaveStudio(function (s) { s.activePresetId = id; });
        st.sheet = ''; st.draft = null;
        if (goCreate === '1') tabIdx = 0;
        setMsg('已切换画风预设', false);
      },
      pickScene: function (ctx, id, goCreate) {
        st.compose.sceneId = id;
        st.sheet = ''; st.draft = null;
        if (goCreate === '1') tabIdx = 0;
      },
      quickProvider: function (ctx, id) {
        giSaveSettings({ provider: id, enabled: true });
        st.sheet = ''; st.draft = null;
        var p = giProviderInfo(id);
        if (p.needKey && !giHasSecret(id)) openSheet('onboard', ctx.S);
        else setMsg('已切换到「' + p.label + '」', false);
      },
      commitOnboard: function () {
        if (!st.draft) return;
        var p = st.draft.provider || 'novel';
        giSaveSettings({ provider: p, enabled: true });
        if (giProviderInfo(p).needKey) {
          var k = String(st.draft.key || '').trim();
          if (!k && !giHasSecret(p)) { setMsg('请先填写本机 API Key', true); return; }
          if (k) giSaveSecret(p, k);
        }
        st.sheet = ''; st.draft = null;
        setMsg('生图渠道已就绪，点「立即生成」即可出图', false);
      },
      addChar: function (ctx, nm) { addOrUpdateChar(nm); st.sheet = ''; st.draft = null; },
      addCharGo: function (ctx, nm) { addOrUpdateChar(nm); tabIdx = 0; setMsg('已将「' + nm + '」加入创作画布', false); },
      swapChar: function (ctx, oldNm, newNm) {
        var idx = st.compose.chars.findIndex(function (c) { return c.name === oldNm; });
        if (idx >= 0) {
          var saved = giStudio().characters[newNm] || {};
          st.compose.chars[idx] = { name: newNm, pos: st.compose.chars[idx].pos || saved.pos || 'auto', outfitSync: saved.outfitSync !== false, outfitText: '', setName: '' };
        }
        st.sheet = ''; st.draft = null;
      },
      rmChar: function (ctx, nm) {
        st.compose.chars = st.compose.chars.filter(function (c) { return c.name !== nm; });
        if (!st.compose.chars.length) st.charExpanded = false;
      },
      setPos: function (ctx, nm, pos) {
        var hit = st.compose.chars.find(function (c) { return c.name === nm; });
        if (hit) hit.pos = pos;
      },
      pickCharWear: function (ctx, nm, mode) {
        var hit = st.compose.chars.find(function (c) { return c.name === nm; });
        if (!hit) return;
        if (mode === '__current__') { hit.outfitSync = true; hit.outfitText = ''; hit.setName = ''; }
        else if (mode === '__off__') { hit.outfitSync = false; hit.outfitText = ''; hit.setName = ''; }
        else {
          var sets = typeof TW.wardrobeSetsOf === 'function' ? TW.wardrobeSetsOf(nm) : [];
          var found = sets.find(function (ws) { return ws.name === mode; });
          hit.outfitSync = true;
          hit.setName = mode;
          hit.outfitText = (found && (found.text || found.note)) || mode;
        }
        st.sheet = ''; st.draft = null;
      },
      jumpWardrobe: function (ctx, nm) {
        st.sheet = ''; st.draft = null;
        if (typeof TW.openWardrobe === 'function') TW.openWardrobe(nm || '玩家');
        else runAction('app:wardrobe');
      },
      jumpCh: function (ctx, nm) {
        st.sheet = ''; st.draft = null;
        if (root && typeof root.__isphGoto === 'function') root.__isphGoto('app', 'ch', 0, nm);
      },
      saveCharEdit: function () {
        var d = st.draft; if (!d) return;
        try {
          giSaveCharTag({ name: d.name, gender: d.gender, tags: d.tags, uc: d.uc, pos: d.pos, outfitSync: d.outfitSync });
          st.sheet = ''; st.draft = null;
          setMsg('角色词条已保存', false);
        } catch (e) { setMsg(giError(e), true); }
      },
      extractTags: function (ctx, nm) {
        st.sheet = ''; st.draft = null;
        giExtractCharTags(nm).then(function () { setMsg('已提炼「' + nm + '」的英文外观词条', false); TW.redraw('paint'); }, function (e) { setMsg(giError(e), true); TW.redraw('paint'); });
      },
      savePresetEdit: function () {
        var d = st.draft; if (!d) return;
        try {
          giSavePreset({ id: d.id, name: d.name, artistTags: d.artistTags, negativeTags: d.negativeTags });
          st.sheet = ''; st.draft = null;
          setMsg('画风预设已保存', false);
        } catch (e) { setMsg(giError(e), true); }
      },
      delPreset: function (ctx, id) { giDeletePreset(id); st.sheet = ''; st.draft = null; setMsg('画风已删除', false); },
      saveSceneEdit: function () {
        var d = st.draft; if (!d) return;
        try {
          giSaveScene({ id: d.id, name: d.name, tags: d.tags });
          st.sheet = ''; st.draft = null;
          setMsg('场景模板已保存', false);
        } catch (e) { setMsg(giError(e), true); }
      },
      delScene: function (ctx, id) { giDeleteScene(id); st.sheet = ''; st.draft = null; setMsg('场景已删除', false); },
      generate: function () { doGenerate(); },
      cancelGen: function () { giCancel(); setMsg('已取消生成', false); },
      openGal: function (ctx, id) { st.galId = id; tabIdx = 1; },
      pickGal: function (ctx, id) { st.galId = id; },
      quickRole: function (ctx, id, nm, slot, variant) {
        giSetItemAsRole(id, nm, slot, variant).then(function () { setMsg('已设为「' + nm + '」的' + (slot === 'avatar' ? '头像' : (mediaVariantLabel(variant) + '立绘')), false); TW.redraw('paint'); }, function (e) { setMsg(giError(e), true); TW.redraw('paint'); });
      },
      applyRoleSlot: function (ctx, id, slot, variant) {
        var nm = st.draft && st.draft.role;
        if (!nm) { setMsg('请先选择目标角色', true); return; }
        st.sheet = ''; st.draft = null;
        giSetItemAsRole(id, nm, slot, variant).then(function () { setMsg('已设为「' + nm + '」的' + (slot === 'avatar' ? '头像' : (mediaVariantLabel(variant) + '立绘')), false); TW.redraw('paint'); }, function (e) { setMsg(giError(e), true); TW.redraw('paint'); });
      },
      commitBindWr: function (ctx, itemId, asPortrait) {
        var d = st.draft;
        if (!d || !d.owner || !d.setName) { setMsg('请先选择目标套装', true); return; }
        var ok = typeof TW.wardrobeBindImage === 'function' && TW.wardrobeBindImage(d.owner, d.setName, itemId, asPortrait === '1');
        st.sheet = ''; st.draft = null;
        setMsg(ok ? ('已' + (asPortrait === '1' ? '绑定为套装换装立绘' : '存为衣柜套装配图') + '：' + d.setName) : '衣柜写入失败', !ok);
      },
      reuse: function (ctx, id) {
        var it = giFind(id); if (!it) return;
        var m = it.meta || {};
        st.compose.desc = it.description || '';
        if (it.presetId) st.compose.presetId = it.presetId;
        if (it.sceneId) st.compose.sceneId = it.sceneId;
        if (Array.isArray(it.chars) && it.chars.length) {
          st.compose.chars = it.chars.map(function (c) { return typeof c === 'string' ? { name: c, pos: 'auto', outfitSync: true, outfitText: '', setName: '' } : Object.assign({ pos: 'auto', outfitSync: true, outfitText: '', setName: '' }, c); });
          st.charExpanded = true;
        }
        if (m.width) st.compose.width = m.width;
        if (m.height) st.compose.height = m.height;
        if (m.steps) st.compose.steps = m.steps;
        if (m.scale) st.compose.scale = m.scale;
        if (m.negativePrompt !== undefined) st.compose.neg = m.negativePrompt;
        tabIdx = 0;
        setMsg('已载入该图参数，可直接调整后重新生成', false);
      },
      dl: function (ctx, id) { giDownloadItem(id); },
      delImg: function (ctx, id) {
        giDeleteItem(id).then(function () { if (st.lastItemId === id) st.lastItemId = ''; if (st.galId === id) st.galId = ''; setMsg('已删除图片', false); TW.redraw('paint'); }, function (e) { setMsg(giError(e), true); TW.redraw('paint'); });
      },
      saveCfgChannel: function () {
        var d = st.draft; if (!d) return;
        var patch = { enabled: !!d.enabled, provider: d.provider, novelUrl: d.novelUrl, novelModel: d.novelModel, siliconUrl: d.siliconUrl, siliconModel: d.siliconModel, openaiUrl: d.openaiUrl, openaiModel: d.openaiModel, sdUrl: d.sdUrl, comfyUrl: d.comfyUrl, comfyWorkflow: d.comfyWorkflow };
        giSaveSettings(patch);
        var keyVal = String(d.keyInput || '').trim();
        if (keyVal && giProviderInfo(d.provider).needKey) giSaveSecret(d.provider, keyVal);
        st.sheet = ''; st.draft = null;
        setMsg('渠道与密钥设置已保存', false);
      },
      clearKey: function (ctx, prov) { giClearSecret(prov); if (st.draft) st.draft.keyInput = ''; setMsg('已清除本机保存的密钥', false); },
      saveCfgParams: function () {
        var d = st.draft; if (!d) return;
        giSaveSettings({ width: d.width, height: d.height, steps: d.steps, scale: d.scale, stylePrompt: d.stylePrompt, useAiTranslate: !!d.useAiTranslate });
        st.compose.width = giRound64(d.width, 832);
        st.compose.height = giRound64(d.height, 1216);
        st.compose.steps = Math.max(1, Math.min(60, parseInt(d.steps, 10) || 28));
        st.compose.scale = Number(d.scale) || 5.5;
        st.sheet = ''; st.draft = null;
        setMsg('默认生成参数已保存', false);
      },
      exportStudio: function () {
        try { giExportStudioJson(); setMsg('已导出 .studio.json（密钥已自动剥离）', false); }
        catch (e) { setMsg(giError(e), true); }
      },
      importStudio: function () {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.json,application/json';
        inp.onchange = function () {
          var f = inp.files && inp.files[0]; if (!f) return;
          giImportStudioJson(f).then(function (r) { setMsg('导入完成：画风 ' + r.presets + ' · 角色 ' + r.characters + ' · 场景 ' + r.scenes, false); st.sheet = ''; TW.redraw('paint'); }, function (e) { setMsg(giError(e), true); TW.redraw('paint'); });
        };
        inp.click();
      },
      testGen: function () {
        giTestGenerate().then(function () { setMsg('渠道测试成功！测试图已存入图库', false); TW.redraw('paint'); }, function (e) { setMsg(giError(e), true); TW.redraw('paint'); });
      },
      codexMode: function (ctx, m) {
        cx.cfg = saveCodexCfg({ mode: m === 'api' ? 'api' : 'embed' });
        if (cx.cfg.mode === 'api') cxFetchIndex(false);
      },
      codexOpenExt: function () {
        try { window.open(CODEX_SITE + '/', '_blank', 'noopener,noreferrer'); } catch (e) {}
      },
      codexReload: function () {
        if (cx.cfg.mode === 'embed') { cx.frameSeq++; }
        else {
          cx.errIndex = ''; cx.errData = '';
          if (!cx.index) cxFetchIndex(true);
          else { var m = cxSelectedMeta(); if (m) { delete cx.dataById[m.id]; cxFetchData(m, true); } }
        }
      },
      codexPaste: function (ctx, target) {
        var openManual = function (msg) {
          st.sheet = 'codexImport'; st.draft = { title: '', text: '' };
          if (msg) setMsg(msg, false);
          TW.redraw('paint');
        };
        if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
          navigator.clipboard.readText().then(function (txt) {
            if (!String(txt || '').trim()) { openManual('剪贴板为空，可手动粘贴法典词条'); return; }
            applyCodexToStudio(target || 'prompt', '', txt);
            TW.redraw('paint');
          }, function () { openManual('浏览器拦截了自动读剪贴板，请直接 Ctrl+V 粘贴'); });
        } else {
          openManual('请粘贴刚从法典站复制的词条');
        }
      },
      codexCommitImport: function (ctx, target) {
        if (!st.draft) return;
        if (applyCodexToStudio(target || 'prompt', st.draft.title, st.draft.text)) {
          st.sheet = ''; st.draft = null;
        }
      },
      codexSaveCfg: function () {
        if (!st.draft) return;
        cx.cfg = saveCodexCfg({ proxyBase: String(st.draft.proxyBase || '').trim(), showR18: !!st.draft.showR18 });
        cx.index = null; cx.dataById = Object.create(null); cx.errIndex = ''; cx.errData = '';
        st.sheet = ''; st.draft = null;
        setMsg('法典设置已保存', false);
        if (cx.cfg.mode === 'api') cxFetchIndex(true);
      },
      codexPickCat: function (ctx, cat) { cx.cat = cat || ''; cx.limit = 24; },
      codexMore: function () { cx.limit += 24; },
      codexRandom: function () {
        if (!cx.filteredCache.length) { setMsg('当前筛选下没有词条可抽', true); return; }
        var idx = Math.floor(Math.random() * cx.filteredCache.length);
        st.sheet = 'codexEntry:' + idx;
      },
      codexUseEntry: function (ctx, idxStr, target) {
        var idx = parseInt(idxStr, 10), e = cx.filteredCache[idx];
        if (!e) return;
        if (applyCodexToStudio(target || 'prompt', e.title, e.tags, e.characterPrompts)) {
          st.sheet = ''; st.draft = null;
        }
      }
    },
    mounted: function (ctx, el, layer) {
      var rng = el.querySelector('[data-pt-step-range]');
      if (rng && !rng.__ptBound) {
        rng.__ptBound = true;
        rng.addEventListener('input', function () {
          var v = Math.max(8, Math.min(50, parseInt(rng.value, 10) || 28));
          st.compose.steps = v;
          var lv = el.querySelector('[data-pt-step-val]'), lc = el.querySelector('[data-pt-step-chip]');
          if (lv) lv.textContent = String(v);
          if (lc) lc.textContent = String(v);
        });
      }
      var cxBook = el.querySelector('[data-pt-cx-book]');
      if (cxBook && !cxBook.__ptBound) {
        cxBook.__ptBound = true;
        cxBook.addEventListener('change', function () {
          cx.cfg = saveCodexCfg({ selId: cxBook.value });
          cx.cat = ''; cx.q = ''; cx.limit = 24; cx.errData = '';
          var m = cxSelectedMeta();
          if (m) cxFetchData(m, false);
          ctx.render();
        });
      }
      var cxQ = el.querySelector('[data-pt-cx-q]');
      if (cxQ && !cxQ.__ptBound) {
        cxQ.__ptBound = true;
        var cxTimer = 0;
        cxQ.addEventListener('input', function () {
          cx.q = cxQ.value; cx.limit = 24;
          clearTimeout(cxTimer);
          cxTimer = setTimeout(function () { ctx.render(); }, 220);
        });
      }
      if (layer && !layer.__ptBound) {
        layer.__ptBound = true;
        layer.addEventListener('input', function (e) {
          var k = e.target && e.target.getAttribute && e.target.getAttribute('data-tw-f');
          if (!k || !st.draft) return;
          st.draft[k] = e.target.value;
        });
        layer.addEventListener('change', function (e) {
          var t = e.target; if (!t || !t.getAttribute || !st.draft) return;
          var k = t.getAttribute('data-tw-f');
          if (k) st.draft[k] = t.value;
          if (t.getAttribute('data-pt-prov-reload') || t.getAttribute('data-pt-owner-reload')) {
            if (t.getAttribute('data-pt-owner-reload')) {
              var ws = typeof TW.wardrobeSetsOf === 'function' ? TW.wardrobeSetsOf(st.draft.owner) : [];
              st.draft.setName = (ws[0] && ws[0].name) || '';
            }
            ctx.render();
          }
        });
      }
    },
    leave: function () { st.sheet = ''; st.draft = null; st.stepOpen = false; }
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
