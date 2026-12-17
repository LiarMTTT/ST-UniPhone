/* UniPhone Runtime App Module: work (创意工坊) · v1.2.8 · hash=d6c7621c65e1 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("work", { id: "work", name: "创意工坊", version: "1.2.8", hash: "d6c7621c65e1", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/work.js ---- */
/* 创意工坊（契约 APP，彻底替代 IslandUI 的空跳转桩，直连云端 Workshop Gateway + 本聊天世界书投影）
 * 铁律对齐（workshop-backend）：
 * 1. 只写世界书、绝不写 MVU 变量：已装且启用的工坊包投影到本聊天专属世界书（extra.source='tw-workshop'），与星探（tw-scout）同书无损共存。
 * 2. 无状态鉴权与跨域：共用 localStorage['xingyue-workshop-token']，所有请求显式 credentials:'omit' + Authorization: Bearer；昵称/头像仅驻内存。
 * 3. 隐私与界面红线：玩家 UI 绝不暴露 Gateway URL、IP、GitHub 或 Cloudreve 等底层维护地址；禁止上传内嵌 data:image 大图或禁用包类型。 */
(function () {
  var CHAT_KEY = 'ph_workshop_v1';
  var TOKEN_KEY = 'xingyue-workshop-token';
  var PENDING_LOGIN_KEY = 'tw-workshop-login-pending-v1';
  var DEFAULT_GATEWAY = 'https://198-23-196-145.sslip.io';
  var WB_SRC = 'tw-workshop';
  var INSTALLED_MAX = 120;

  var TYPES = [
    ['character', '角色'],
    ['world_factor', '世界因子'],
    ['user_identity', '玩家身份'],
    ['shop_item', '商品'],
    ['blueprint', '蓝图'],
    ['recipe', '配方'],
    ['skill', '技能'],
    ['function', '功能']
  ];
  var TYPE_LABEL = {};
  TYPES.forEach(function (p) { TYPE_LABEL[p[0]] = p[1]; });
  var EXT_TYPES = { shop_item: 1, blueprint: 1, recipe: 1, skill: 1, function: 1 };
  var BLOCKED_TYPES = { opening_pack: 1, prompt_patch: 1, ui_theme: 1 };

  var SCOPES = [
    ['shared', '通用'],
    ['xingyue', '星月'],
    ['after-the-end', '末日'],
    ['haitian', '长夜'],
    ['island-survival', '孤岛']
  ];
  var SCOPE_LABEL = { shared: '通用', xingyue: '星月', 'after-the-end': '末日', haitian: '长夜', 'island-survival': '孤岛', 'xingyue-opening-v1': '开局模板' };
  var RATING_LABEL = { general: '全年龄', mature: '成人', restricted: '限制级' };
  var REVIEW_LABEL = { pending: '待审核', approved: '已上架', rejected: '未通过', withdrawn: '已撤回' };

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function trim(v) { return v == null ? '' : String(v).trim(); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function utf8Bytes(s) {
    try { if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(String(s)).byteLength; } catch (e) {}
    return unescape(encodeURIComponent(String(s))).length;
  }
  function hasEmbeddedImage(v) {
    if (typeof v === 'string') return /data:image\//i.test(v);
    if (!v || typeof v !== 'object') return false;
    if (Array.isArray(v)) return v.some(hasEmbeddedImage);
    return Object.keys(v).some(function (k) { return hasEmbeddedImage(v[k]); });
  }
  function hash36(v) {
    var h = 5381, s = String(v || '');
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  /* ---- 纯 JS SHA-256 兜底（供登录交接 challenge 计算） ---- */
  function sha256HexFallback(str) {
    var bytes;
    try { bytes = new TextEncoder().encode(String(str)); } catch (e) {
      var enc = unescape(encodeURIComponent(String(str)));
      bytes = new Uint8Array(enc.length);
      for (var bi = 0; bi < enc.length; bi++) bytes[bi] = enc.charCodeAt(bi);
    }
    var bitLen = bytes.length * 8;
    var padLen = Math.ceil((bytes.length + 9) / 64) * 64;
    var pad = new Uint8Array(padLen);
    pad.set(bytes); pad[bytes.length] = 0x80;
    var dv = new DataView(pad.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    var W = new Uint32Array(64);
    var rotr = function (w, n) { return (w >>> n) | (w << (32 - n)); };
    for (var off = 0; off < padLen; off += 64) {
      for (var i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
      for (var j = 16; j < 64; j++) {
        var s0 = rotr(W[j - 15], 7) ^ rotr(W[j - 15], 18) ^ (W[j - 15] >>> 3);
        var s1 = rotr(W[j - 2], 17) ^ rotr(W[j - 2], 19) ^ (W[j - 2] >>> 10);
        W[j] = (W[j - 16] + s0 + W[j - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var r = 0; r < 64; r++) {
        var t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[r] + W[r]) >>> 0;
        var t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(function (w) { return w.toString(16).padStart(8, '0'); }).join('');
  }

  function sha256Hex(secret) {
    try {
      if (window.crypto && window.crypto.subtle && typeof TextEncoder === 'function') {
        return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(secret))).then(function (buf) {
          return Array.from(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
        }, function () { return sha256HexFallback(secret); });
      }
    } catch (e) {}
    return Promise.resolve(sha256HexFallback(secret));
  }

  function randomHex(byteLen) {
    var b = new Uint8Array(byteLen);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(b);
    else for (var i = 0; i < byteLen; i++) b[i] = Math.floor(Math.random() * 256);
    return Array.from(b, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  }

  /* ---- 网关地址与脱敏错误处理（严禁向玩家 UI 暴露 Gateway URL） ---- */
  function gatewayBase() {
    var cfg = null;
    try { cfg = window.__twPhoneConfig && window.__twPhoneConfig.workshop; } catch (e) {}
    var u = trim((cfg && cfg.gatewayUrl) || DEFAULT_GATEWAY);
    return u.replace(/\/+$/, '');
  }

  function cleanErrorText(msg) {
    var s = trim(msg || '操作未完成');
    s = s.replace(/https?:\/\/[^\s，。；)]+/gi, '云端工坊服务');
    var map = {
      'login-required': '请先完成 Discord 登录',
      'discord guild membership required': '需要先加入工坊对应的 Discord 社区服务器后再发布',
      'package-exists': '该工坊包 ID 已存在，请换一个或复制为新包',
      'package-conflict': '云端包版本已变化，请先刷新「我的发布」后再试',
      'revision-required': '缺少版本号（revision），请先刷新「我的发布」',
      'not-package-owner': '你不是该工坊包的发布者，无法修改或撤回',
      'not-found': '目标工坊包不存在或已下架',
      'publisher-profile-required': '组件工坊发布前须先设置公开作者名片',
      'publisher-profile-conflict': '公开作者名片版本已变化，请重试保存',
      'invalid-component-id': '组件包 ID 格式无效（仅允许小写字母、数字和 . _ -，3~120 字符）',
      'invalid-component-version': '组件包版本号需符合语义化格式（如 1.0.0）',
      'component-package-too-large': '组件包总大小超过 1152 KB 上限',
      'component-files-too-large': '组件包文件总大小超过 1 MB 上限',
      'embedded-character-image-data': '角色包禁止直接内嵌 base64 图片，请填 https 图床外链',
      'embedded-identity-image-data': '身份包禁止直接内嵌 base64 图片，请填 https 图床外链',
      'embedded-extension-image-data': '扩展包禁止直接内嵌 base64 图片'
    };
    Object.keys(map).forEach(function (k) { if (s === k || s.indexOf(k) >= 0) s = map[k]; });
    if (/failed to fetch|networkerror|load failed/i.test(s)) return '当前网络暂无法连接云端工坊，你仍可使用本地导入导出与已装内容';
    return s;
  }

  /* ---- 无状态 Bearer Token（仅存 token，昵称/头像只驻内存，遵守隐私铁律） ---- */
  var tokenMem = null;
  var memIdentity = null; // { name, avatar } 仅存内存

  function hostWin() {
    try { if (window.parent && window.parent !== window && window.parent.document) return window.parent; } catch (e) {}
    return window;
  }
  function tokenStores() {
    var out = [];
    try { if (window.localStorage) out.push(window.localStorage); } catch (e) {}
    try { var hw = hostWin(); if (hw && hw.localStorage && out.indexOf(hw.localStorage) < 0) out.push(hw.localStorage); } catch (e) {}
    return out;
  }
  function getToken() {
    if (tokenMem !== null) return tokenMem;
    var stores = tokenStores();
    for (var i = 0; i < stores.length; i++) {
      try { var v = stores[i].getItem(TOKEN_KEY); if (v) return v; } catch (e) {}
    }
    return '';
  }
  function setToken(tok) {
    var v = trim(tok);
    tokenMem = v;
    tokenStores().forEach(function (s) {
      try { if (v) s.setItem(TOKEN_KEY, v); else s.removeItem(TOKEN_KEY); } catch (e) {}
    });
  }
  function authHeaders(extra) {
    var h = Object.assign({}, extra || {});
    var tok = getToken();
    if (tok) h.authorization = 'Bearer ' + tok;
    return h;
  }

  function fetchSignal(ms) {
    ms = ms || 15000;
    try { if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms); } catch (e) {}
    try { var c = new AbortController(); setTimeout(function () { try { c.abort(); } catch (e2) {} }, ms); return c.signal; } catch (e) {}
    return undefined;
  }

  function gwFetch(path, opts) {
    opts = opts || {};
    var tok = getToken();
    var headers = authHeaders(opts.headers);
    return fetch(gatewayBase() + path, Object.assign({ credentials: 'omit', signal: fetchSignal(opts.timeout || 15000) }, opts, { headers: headers })).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (res.ok) return body;
        if (res.status === 401 && tok === getToken()) {
          authState.checked = true; authState.loggedIn = false; authState.publisherId = '';
        }
        throw new Error(cleanErrorText(body.error || ('请求未通过（HTTP ' + res.status + '）')));
      });
    }, function (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw new Error('云端工坊响应超时，请稍后重试');
      throw new Error(cleanErrorText(err && err.message ? err.message : String(err)));
    });
  }

  /* ---- 包契约校验与世界书正文格式化（同构 workshop-package-contract） ---- */
  function validatePkg(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('工坊包格式无效（不是 JSON 对象）');
    if (JSON.stringify(input).length > 256 * 1024) throw new Error('工坊包体积超过 256KB 上限');
    var type = trim(input.type);
    if (BLOCKED_TYPES[type]) throw new Error('安全策略禁止该包类型：' + type);
    if (!TYPE_LABEL[type]) throw new Error('不支持的工坊包类型：' + (type || '空'));
    var id = trim(input.id);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,119}$/.test(id)) throw new Error('包 ID 需为 3~120 位字母、数字、点、下划线或连字符');
    var title = trim(input.title).slice(0, 120);
    if (!title) throw new Error('请填写工坊包标题');
    var ver = trim(input.packageVersion || input.version || '1.0.0');
    if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(ver)) ver = '1.0.0';
    var cardScope = trim(input.cardScope || 'shared');
    if (!SCOPE_LABEL[cardScope]) cardScope = 'shared';
    if (cardScope === 'xingyue-opening-v1') throw new Error('专属开局正文模板仅在星月开局向导内使用');
    var payload = obj(input.payload);
    if (!Object.keys(payload).length && type !== 'user_identity') throw new Error('工坊包缺少有效内容（payload）');
    if (hasEmbeddedImage(payload)) throw new Error('工坊包禁止直接内嵌 base64 图片，请使用 https 图床链接');

    var normPayload = {};
    if (type === 'world_factor') {
      var rawFactors = Array.isArray(payload.worldFactors) ? payload.worldFactors : (Array.isArray(payload.factors) ? payload.factors : (trim(payload.content) ? [{ title: title, content: trim(payload.content) }] : []));
      var wfs = rawFactors.map(function (it, idx) {
        if (typeof it === 'string') return { title: idx === 0 ? title : (title + ' · ' + (idx + 1)), content: trim(it).slice(0, 16000) };
        var o = obj(it);
        return { title: trim(o.title || title).slice(0, 120), content: trim(o.content).slice(0, 16000).replace(/\{\{user\}\}/g, '{{player}}') };
      }).filter(function (x) { return !!x.content; });
      if (!wfs.length) throw new Error('请填写世界因子的具体设定正文');
      normPayload = { worldFactors: wfs };
    } else if (type === 'character') {
      var cname = trim(payload.name || title).slice(0, 80);
      if (!cname) throw new Error('请填写角色姓名');
      normPayload = { name: cname };
      if (payload.profile && typeof payload.profile === 'object' && !Array.isArray(payload.profile)) {
        var prof = {};
        Object.keys(payload.profile).slice(0, 32).forEach(function (k) {
          var kk = trim(k).slice(0, 80), vv = trim(payload.profile[k]).slice(0, 4000);
          if (kk && vv) prof[kk] = vv;
        });
        if (Object.keys(prof).length) normPayload.profile = prof;
      } else if (trim(payload.role) || trim(payload.relationship)) {
        normPayload.profile = {};
        if (trim(payload.role)) normPayload.profile['身份'] = trim(payload.role).slice(0, 4000);
        if (trim(payload.relationship)) normPayload.profile['与user的关系'] = trim(payload.relationship).slice(0, 4000);
      }
      if (payload.appearance && typeof payload.appearance === 'object' && !Array.isArray(payload.appearance)) {
        var app = {};
        Object.keys(payload.appearance).slice(0, 32).forEach(function (k) {
          var kk = trim(k).slice(0, 80), vv = trim(payload.appearance[k]).slice(0, 12000);
          if (kk && vv) app[kk] = vv;
        });
        if (Object.keys(app).length) normPayload.appearance = app;
      }
      if (trim(payload.personality)) normPayload.personality = trim(payload.personality).slice(0, 12000);
      if (trim(payload.dialogueStyle)) normPayload.dialogueStyle = trim(payload.dialogueStyle).slice(0, 4000);
      if (payload.behavior && typeof payload.behavior === 'object') {
        var beh = {};
        if (trim(payload.behavior['行事风格'])) beh['行事风格'] = trim(payload.behavior['行事风格']).slice(0, 4000);
        if (trim(payload.behavior['行为应对'])) beh['行为应对'] = trim(payload.behavior['行为应对']).slice(0, 4000);
        if (Object.keys(beh).length) normPayload.behavior = beh;
      }
      if (Array.isArray(payload.relationships) && payload.relationships.length) {
        var rels = payload.relationships.slice(0, 50).map(function (r) {
          r = obj(r); var tg = trim(r.target).slice(0, 120);
          return tg ? { target: tg, type: trim(r.type).slice(0, 80), note: trim(r.note).slice(0, 2000) } : null;
        }).filter(Boolean);
        if (rels.length) normPayload.relationships = rels;
      }
      if (payload.media && typeof payload.media === 'object') {
        var med = {};
        if (/^https?:\/\/\S+/i.test(trim(payload.media.avatar))) med.avatar = trim(payload.media.avatar).slice(0, 2048);
        var pts = obj(payload.media.portraits), outPts = {};
        ['normal', 'nude', 'aftermath'].forEach(function (sl) {
          if (/^https?:\/\/\S+/i.test(trim(pts[sl]))) outPts[sl] = trim(pts[sl]).slice(0, 2048);
        });
        if (Object.keys(outPts).length) med.portraits = outPts;
        if (Object.keys(med).length) normPayload.media = med;
      }
    } else if (type === 'user_identity') {
      normPayload = {};
      ['identity', 'grade', 'callname', 'background', 'appearance', 'skills', 'talents'].forEach(function (k) {
        var lim = (k === 'identity' || k === 'grade' || k === 'callname') ? 80 : 12000;
        if (trim(payload[k])) normPayload[k] = trim(payload[k]).slice(0, lim);
      });
      var idMed = obj(payload.media), outIdMed = {};
      var idAv = trim(idMed.avatar || payload.avatar);
      var idPt = trim(idMed.portrait || payload.portrait);
      if (/^https?:\/\/\S+/i.test(idAv)) { normPayload.avatar = idAv.slice(0, 2048); outIdMed.avatar = normPayload.avatar; }
      if (/^https?:\/\/\S+/i.test(idPt)) { normPayload.portrait = idPt.slice(0, 2048); outIdMed.portrait = normPayload.portrait; }
      if (Object.keys(outIdMed).length) normPayload.media = outIdMed;
      if (payload.core_attributes && typeof payload.core_attributes === 'object') normPayload.core_attributes = clone(payload.core_attributes);
      if (payload.cardFields && typeof payload.cardFields === 'object') normPayload.cardFields = clone(payload.cardFields);
      if (!Object.keys(normPayload).length) throw new Error('请至少填写一项玩家身份设定内容');
    } else if (EXT_TYPES[type]) {
      var wb = obj(payload.worldbook);
      var extContent = trim(wb.content || (typeof payload.content === 'string' ? payload.content : ''));
      if (!extContent && Object.keys(payload).length) extContent = JSON.stringify(payload, null, 2);
      if (!extContent) throw new Error('请填写扩展包的世界书正文内容');
      if (utf8Bytes(extContent) > 16384) throw new Error('扩展包正文不能超过 16KB');
      normPayload = { schemaVersion: 1, worldbook: { title: trim(wb.title || title).slice(0, 120), content: extContent.replace(/\r\n?/g, '\n') } };
    }

    var rating = ['general', 'mature', 'restricted'].indexOf(trim(input.rating)) >= 0 ? trim(input.rating) : 'general';
    var tags = [];
    var seenT = {};
    arr(input.tags).forEach(function (t) {
      var s = trim(t).slice(0, 40);
      if (s && !seenT[s] && tags.length < 12) { seenT[s] = 1; tags.push(s); }
    });

    var out = {
      packageVersion: ver,
      id: id,
      type: type,
      cardScope: cardScope,
      title: title,
      summary: trim(input.summary).slice(0, 600),
      authorName: trim(input.authorName || 'anonymous').slice(0, 80) || 'anonymous',
      rating: rating,
      language: trim(input.language || 'zh-CN') || 'zh-CN',
      tags: tags,
      payload: normPayload
    };
    if (input.previewMedia && typeof input.previewMedia === 'object') {
      var pmIn = obj(input.previewMedia), pmOut = {};
      ['avatar', 'portraitNormal', 'portraitNude', 'portraitAftermath'].forEach(function (mk) {
        if (/^https?:\/\/\S+/i.test(trim(pmIn[mk]))) pmOut[mk] = trim(pmIn[mk]).slice(0, 2048);
      });
      if (Object.keys(pmOut).length) out.previewMedia = pmOut;
    }
    ['createdAt', 'updatedAt', 'revision', 'contentHash', 'reviewStatus', 'rejectionReason', 'withdrawnAt', 'votes', 'myVote'].forEach(function (k) {
      if (input[k] !== undefined) out[k] = clone(input[k]);
    });
    return out;
  }

  function safeHttpUrl(v) {
    var s = trim(v);
    return /^https?:\/\/\S+/i.test(s) ? s.slice(0, 2048) : '';
  }

  function initialOf(s) {
    var t = trim(s);
    return t ? Array.from(t)[0].toUpperCase() : '?';
  }

  // 统一提取任意工坊包（目录摘要 / 完整包 / 已装 / 我的发布）的头像与多槽立绘
  function pkgMedia(p) {
    var pm = obj(p && p.previewMedia), pl = obj(p && p.payload), med = obj(pl.media), pts = obj(med.portraits);
    var avatar = safeHttpUrl(pm.avatar || med.avatar || pl.avatar);
    var ptNormal = safeHttpUrl(pm.portraitNormal || pts.normal || med.portrait || pl.portrait);
    var ptNude = safeHttpUrl(pm.portraitNude || pts.nude);
    var ptAfter = safeHttpUrl(pm.portraitAftermath || pts.aftermath);
    var slots = [];
    if (ptNormal) slots.push({ key: 'normal', label: '常服', url: ptNormal });
    if (ptNude) slots.push({ key: 'nude', label: '裸体', url: ptNude });
    if (ptAfter) slots.push({ key: 'aftermath', label: '事后', url: ptAfter });
    if (avatar && !slots.some(function (s) { return s.url === avatar; })) {
      slots.push({ key: 'avatar', label: '头像', url: avatar });
    }
    return {
      avatar: avatar,
      ptNormal: ptNormal,
      ptNude: ptNude,
      ptAfter: ptAfter,
      thumb: avatar || ptNormal || ptNude || ptAfter,
      hasPortrait: !!(ptNormal || ptNude || ptAfter),
      slots: slots
    };
  }

  function renderThumb(p) {
    var m = pkgMedia(p);
    if (!m.thumb && p && p.type !== 'character') return '';
    var init = esc(initialOf(obj(p && p.payload).name || (p && p.title)));
    if (!m.thumb) return '<span class="wk-thumb" data-empty="1"><b>' + init + '</b></span>';
    return '<span class="wk-thumb">' +
      '<img src="' + esc(m.thumb) + '" alt="" loading="lazy" onerror="this.parentNode.setAttribute(\'data-empty\',\'1\');this.remove()">' +
      '<b>' + init + '</b>' +
      (m.hasPortrait ? '<i class="wk-pt-dot">立绘</i>' : '') +
    '</span>';
  }

  // 把任意工坊包整理成可读的世界书条目正文（优先自然中文结构，不做生硬裸 JSON 堆砌）
  function pkgToWorldbookBody(pkg) {
    var p = obj(pkg && pkg.payload), t = pkg && pkg.type;
    if (EXT_TYPES[t] && p.worldbook && trim(p.worldbook.content)) return trim(p.worldbook.content);
    if (t === 'world_factor' && Array.isArray(p.worldFactors) && p.worldFactors.length) {
      return p.worldFactors.map(function (w) {
        return (trim(w.title) ? '【' + trim(w.title) + '】\n' : '') + trim(w.content);
      }).join('\n\n');
    }
    if (t === 'character') {
      var lines = ['【人物设定：' + trim(p.name || pkg.title) + '】'];
      if (trim(pkg.summary)) lines.push('简介：' + trim(pkg.summary));
      var prof = obj(p.profile);
      Object.keys(prof).forEach(function (k) { if (trim(prof[k])) lines.push(k + '：' + trim(prof[k])); });
      var app = obj(p.appearance);
      if (Object.keys(app).length) {
        lines.push('\n【外貌特征】');
        Object.keys(app).forEach(function (k) { if (trim(app[k])) lines.push(k + '：' + trim(app[k])); });
      }
      if (trim(p.personality)) lines.push('\n【性格塑造】\n' + trim(p.personality));
      if (trim(p.dialogueStyle)) lines.push('\n【语言风格】\n' + trim(p.dialogueStyle));
      var beh = obj(p.behavior);
      if (trim(beh['行事风格']) || trim(beh['行为应对'])) {
        lines.push('\n【行为模式】');
        if (trim(beh['行事风格'])) lines.push('行事风格：' + trim(beh['行事风格']));
        if (trim(beh['行为应对'])) lines.push('行为应对：' + trim(beh['行为应对']));
      }
      if (Array.isArray(p.relationships) && p.relationships.length) {
        lines.push('\n【关联人物】');
        p.relationships.forEach(function (r) {
          lines.push('- ' + r.target + (r.type ? '（' + r.type + '）' : '') + (r.note ? '：' + r.note : ''));
        });
      }
      return lines.join('\n');
    }
    if (t === 'user_identity') {
      var il = ['【玩家身份设定：' + trim(pkg.title) + '】'];
      if (trim(p.identity)) il.push('身份：' + trim(p.identity));
      if (trim(p.callname)) il.push('称呼：' + trim(p.callname));
      if (trim(p.grade)) il.push('阶段/年级：' + trim(p.grade));
      if (trim(p.background)) il.push('\n【背景经历】\n' + trim(p.background));
      if (trim(p.appearance)) il.push('\n【外貌特征】\n' + trim(p.appearance));
      if (trim(p.skills)) il.push('\n【擅长与技能】\n' + trim(p.skills));
      return il.join('\n');
    }
    return '# ' + trim(pkg.title) + '\n\n' + trim(pkg.summary) + '\n\n' + JSON.stringify(p, null, 2);
  }

  /* ---- 本聊天已装存储（ph_workshop_v1）+ 本聊天世界书同步 ---- */
  function itemKey(pkg) { return String(pkg.cardScope || 'shared') + '::' + String(pkg.type || '') + '::' + String(pkg.id || ''); }

  function normInstalledItem(raw) {
    raw = obj(raw);
    if (!raw.pkg || typeof raw.pkg !== 'object') return null;
    var pkg;
    try { pkg = validatePkg(raw.pkg); } catch (e) { return null; }
    var defOn = pkg.type !== 'user_identity';
    return {
      key: itemKey(pkg),
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defOn,
      installedAt: Number(raw.installedAt) || Date.now(),
      pkg: pkg
    };
  }

  function loadStore() {
    var r = readChatValue(CHAT_KEY);
    if (!r) return null;
    var v = obj(r.value), seen = {};
    var items = arr(v.items).map(normInstalledItem).filter(function (it) {
      if (!it || seen[it.key]) return false;
      seen[it.key] = 1;
      return true;
    }).slice(0, INSTALLED_MAX);
    var drafts = arr(v.drafts).map(function (d) { try { return validatePkg(d); } catch (e) { return null; } }).filter(Boolean).slice(0, 40);
    return { version: 1, items: items, drafts: drafts };
  }

  function saveStore(s) {
    try {
      writeChatValue(CHAT_KEY, { version: 1, items: arr(s.items).slice(0, INSTALLED_MAX), drafts: arr(s.drafts).slice(0, 40) }, '工坊本局存储未就绪');
      return true;
    } catch (e) {
      setTip(e && e.message ? e.message : '保存工坊记录失败', true);
      return false;
    }
  }

  // 与星探共用酒馆助手世界书接口及本聊天专属世界书（按 extra.source 互不干扰）
  function wbApi() {
    try {
      var w = window;
      for (var i = 0; i < 4; i++) {
        var hit = [w, w.TavernHelper].filter(function (a) {
          return a && typeof a.getChatWorldbookName === 'function' && typeof a.getOrCreateChatWorldbook === 'function' && typeof a.getWorldbook === 'function' && typeof a.updateWorldbookWith === 'function';
        })[0];
        if (hit) return hit;
        if (w.parent === w) break;
        w = w.parent;
      }
    } catch (e) {}
    return null;
  }
  function bookNameFor(scope) {
    var t = String(scope).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
    return '创意工坊 · ' + (t.length > 32 ? '…' + t.slice(-32) : t) + ' · ' + hash36(scope);
  }
  function isPhoneChatBook(book) { return /^(?:星探|创意工坊|通用手机) · /.test(String(book || '')); }
  function isSameChatBook(book, scope) {
    var s = String(book || '');
    return isPhoneChatBook(s) && s.slice(-hash36(scope).length - 3) === ' · ' + hash36(scope);
  }
  function isMineEntry(e, scope, k) {
    var x = e && e.extra;
    return !!x && typeof x === 'object' && x.source === WB_SRC && x.chat === scope && (k == null || x.key === k);
  }
  function makeWbEntry(item, scope, prev, uid) {
    var pkg = item.pkg, p = obj(pkg.payload);
    var isChar = pkg.type === 'character';
    var charName = isChar ? trim(p.name || pkg.title) : '';
    var keys = isChar ? [charName, pkg.title].filter(function (v, i, a) { return v && a.indexOf(v) === i; }) : [];
    var entryName = '[创意工坊][' + (TYPE_LABEL[pkg.type] || pkg.type) + '] ' + (charName || pkg.title);
    var base = prev || {
      position: { type: pkg.type === 'world_factor' ? 'before_character_definition' : 'after_character_definition', role: 'system', depth: 4, order: 110 },
      probability: 100,
      effect: { sticky: null, cooldown: null, delay: null }
    };
    var prevStrat = obj(base.strategy);
    return Object.assign({}, base, {
      uid: uid,
      name: entryName,
      enabled: !!item.enabled,
      caseSensitive: false,
      matchWholeWords: false,
      strategy: Object.assign({ keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' }, prevStrat, {
        type: isChar ? 'selective' : 'constant',
        keys: keys
      }),
      content: pkgToWorldbookBody(pkg),
      recursion: Object.assign({ delay_until: null }, obj(base.recursion), { prevent_incoming: true, prevent_outgoing: true }),
      extra: Object.assign({}, obj(base.extra), {
        source: WB_SRC,
        kind: 'workshop_package',
        chat: scope,
        key: item.key,
        packageId: pkg.id,
        packageType: pkg.type,
        cardScope: pkg.cardScope,
        revision: String(pkg.revision || pkg.packageVersion || '1.0.0')
      })
    });
  }

  var wbQueue = Promise.resolve();
  function checkWorldbook(scope) {
    var api = wbApi();
    if (!api) { st.wbCheck = { scope: scope, err: '世界书接口未就绪', entries: [] }; return; }
    Promise.resolve().then(function () { return api.getChatWorldbookName('current'); }).then(function (book) {
      if (!book) return { book: '', list: [] };
      return Promise.resolve(api.getWorldbook(book)).then(function (list) { return { book: book, list: arr(list) }; });
    }).then(function (r) {
      if (scope !== chatScopeId()) return;
      st.wbCheck = {
        scope: scope,
        book: r.book,
        foreign: !!r.book && !isPhoneChatBook(r.book),
        entries: r.list.filter(function (e) { return isMineEntry(e, scope); }).map(function (e) {
          return { key: e.extra.key, name: e.name, on: e.enabled !== false };
        })
      };
      TW.redraw('work');
    }, function (err) {
      if (scope !== chatScopeId()) return;
      st.wbCheck = { scope: scope, err: err && err.message ? err.message : '读取世界书失败', entries: [] };
      TW.redraw('work');
    });
  }

  function syncWorldbook(note) {
    var scope = chatScopeId();
    var done = wbQueue.then(function () { return syncWorldbookNow(scope); });
    wbQueue = done.catch(function () {});
    return done.then(function (changed) {
      if (scope === chatScopeId()) {
        if (note && changed !== false) setTip(note, false);
        checkWorldbook(scope);
        TW.redraw('work');
      }
    }, function (err) {
      if (scope === chatScopeId()) {
        setTip('世界书同步未完成：' + (err && err.message ? err.message : '写入失败'), true);
        checkWorldbook(scope);
        TW.redraw('work');
      }
    });
  }

  function syncWorldbookNow(scope) {
    if (chatScopeId() !== scope) throw new Error('聊天已切换');
    var s = loadStore(); if (!s) throw new Error('本局工坊记录不可读');
    var api = wbApi(); if (!api) throw new Error('酒馆助手世界书接口未就绪');
    var activeItems = s.items.filter(function (it) { return !!it.enabled; });
    return Promise.resolve().then(function () { return api.getChatWorldbookName('current'); }).then(function (bound) {
      if (chatScopeId() !== scope) throw new Error('聊天已切换');
      if (bound && isSameChatBook(bound, scope)) return bound;
      if (bound && !isPhoneChatBook(bound)) {
        if (activeItems.length) throw new Error('本聊天已绑定其他世界书「' + bound + '」，为免改坏原书未自动写入');
        return '';
      }
      if (!bound && !activeItems.length) return '';
      var targetBook = bookNameFor(scope);
      var createOrBind = bound
        ? Promise.reject(new Error('branch-rebind'))
        : Promise.resolve().then(function () { return api.getOrCreateChatWorldbook('current', targetBook); });
      return createOrBind.catch(function () {
        if (typeof api.createWorldbook !== 'function' || typeof api.rebindChatWorldbook !== 'function') throw new Error('当前酒馆助手不支持新建聊天世界书');
        var existingNames = typeof api.getWorldbookNames === 'function' ? arr(api.getWorldbookNames()) : [];
        return Promise.resolve(existingNames.indexOf(targetBook) >= 0 ? null : api.createWorldbook(targetBook, [])).then(function () {
          return api.rebindChatWorldbook('current', targetBook);
        });
      }).then(function () { return targetBook; });
    }).then(function (book) {
      if (!book) return false;
      if (chatScopeId() !== scope) throw new Error('聊天已切换');
      return Promise.resolve(api.updateWorldbookWith(book, function (entries) {
        var list = arr(entries), maxUid = 0, prevByKey = {};
        list.forEach(function (e) {
          if (!e) return;
          if (typeof e.uid === 'number' && e.uid > maxUid) maxUid = e.uid;
          if (isMineEntry(e, scope) && e.extra && e.extra.key) prevByKey[e.extra.key] = e;
        });
        var kept = list.filter(function (e) { return !isMineEntry(e, scope); });
        activeItems.forEach(function (it) {
          var old = prevByKey[it.key];
          kept.push(makeWbEntry(it, scope, old, old ? old.uid : (++maxUid)));
        });
        return kept;
      }, { render: 'debounced' })).then(function () { return true; });
    });
  }

  // 若角色包带有合法 https 头像/立绘且宿主媒体库可用，顺手注册到媒体库
  function registerCharMedia(pkg) {
    if (!pkg || pkg.type !== 'character') return;
    try {
      var hw = hostWin();
      var lib = window.XingyueMediaLibrary || hw.XingyueMediaLibrary || window.CrossedZoneMediaLibrary || hw.CrossedZoneMediaLibrary || (window.__isphMedia && window.__isphMedia.lib) || (window.__phMedia && window.__phMedia.lib) || (hw.__isphMedia && hw.__isphMedia.lib) || (hw.__phMedia && hw.__phMedia.lib) || (typeof mediaVariableApi === 'function' ? mediaVariableApi() : null) || null;
      if (!lib || typeof lib.upsertAsset !== 'function') return;
      var name = trim(obj(pkg.payload).name || pkg.title);
      var media = obj(obj(pkg.payload).media), pts = obj(media.portraits);
      if (!name) return;
      [['avatar', 'normal', media.avatar], ['portrait', 'normal', pts.normal], ['portrait', 'nude', pts.nude], ['portrait', 'aftermath', pts.aftermath]].forEach(function (row) {
        var u = trim(row[2]);
        if (/^https?:\/\/\S+/i.test(u)) {
          try { lib.upsertAsset({ type: 'bond', name: name, slot: row[0], variant: row[1] }, { url: u, external: true, source: 'workshop-package' }); } catch (e2) {}
        }
      });
    } catch (e) {}
  }

  /* ---- 云端目录、详情、登录交接、发布与我的发布（双通道：传统世界书工坊 + DIY 组件工坊） ---- */
  var catalog = [];
  var detailCache = {};
  var myList = [];
  var compCatalog = [];
  var compDetailCache = {};
  var myCompList = [];
  var authState = { checked: false, loggedIn: false, publisherId: '', publisherProfile: null, publisherProfileRevision: 0, checking: false };
  var loginPoll = null;

  var st = {
    scope: '',
    loadingCatalog: false,
    catalogLoaded: false,
    catalogErr: '',
    loadingMine: false,
    busyText: '',
    searchOpen: false,
    focusSearch: false,
    q: '',
    typing: null,
    typeFilter: 'all',
    scopeFilter: 'all',
    ratingFilter: 'all',
    tip: '',
    bad: false,
    wbCheck: null,
    sheet: null, // { kind: 'detail'|'form'|'delinst'|'withdraw'|'jsonin'|'compdetail'|'compform'|'pubprofile'|'withdrawcomp', ... }
    zoom: null,  // { pkgId: string, slot: string }
    form: null,
    compForm: null,
    compGrants: {},
    wardrobeOwner: '玩家',
    profileDraft: '',
    afterProfileAction: '',
    formErr: '',
    needLoginHint: false,
    jsonText: '',
    loginStatus: '',
    loginUrl: ''
  };

  function setTip(msg, bad) { st.tip = trim(msg); st.bad = !!bad; }

  function ensureScope() {
    var sc = chatScopeId();
    if (sc !== st.scope) {
      st.scope = sc;
      st.sheet = null;
      st.zoom = null;
      st.form = null;
      st.compForm = null;
      st.formErr = '';
      st.wbCheck = null;
      setTip('', false);
      checkWorldbook(sc);
    } else if (!st.wbCheck) {
      checkWorldbook(sc);
    }
    return sc;
  }

  function refreshAuth(silent) {
    var tok = getToken();
    if (!tok) {
      authState = { checked: true, loggedIn: false, publisherId: '', publisherProfile: null, publisherProfileRevision: 0, checking: false };
      myList = [];
      myCompList = [];
      if (!silent) TW.redraw('work');
      return Promise.resolve(authState);
    }
    if (authState.checking) return Promise.resolve(authState);
    authState.checking = true;
    return gwFetch('/api/workshop/me').then(function (body) {
      var prof = body && body.publisherProfile && typeof body.publisherProfile === 'object' ? body.publisherProfile : null;
      authState = {
        checked: true,
        loggedIn: !!body.loggedIn,
        publisherId: trim(body.publisherId),
        publisherProfile: prof && trim(prof.displayName) ? { displayName: trim(prof.displayName), avatarUrl: safeHttpUrl(prof.avatarUrl) } : null,
        publisherProfileRevision: Number(body.publisherProfileRevision) || 0,
        checking: false
      };
      if (authState.publisherProfile && !memIdentity) {
        memIdentity = { name: authState.publisherProfile.displayName, avatar: authState.publisherProfile.avatarUrl };
      }
      if (authState.loggedIn) refreshMine(true);
      TW.redraw('work');
      return authState;
    }, function () {
      authState = { checked: true, loggedIn: false, publisherId: '', publisherProfile: null, publisherProfileRevision: 0, checking: false };
      TW.redraw('work');
      return authState;
    });
  }

  function refreshCatalog(manual) {
    if (st.loadingCatalog) return Promise.resolve();
    st.loadingCatalog = true;
    st.catalogErr = '';
    if (manual) setTip('', false);
    TW.redraw('work');
    var pMain = gwFetch('/api/workshop/packages');
    var pComp = gwFetch('/api/component-workshop/packages').catch(function () { return { packages: [] }; });
    return Promise.all([pMain, pComp]).then(function (pair) {
      var body = pair[0] || {};
      var compBody = pair[1] || {};
      var rawList = arr(body.packages);
      catalog = rawList.filter(function (p) {
        return p && p.id && TYPE_LABEL[p.type] && p.cardScope !== 'xingyue-opening-v1';
      });
      catalog.forEach(function (p) { if (p.payload && Object.keys(p.payload).length) detailCache[p.id] = p; });
      compCatalog = arr(compBody.packages).filter(function (p) { return p && p.id && p.title; });
      compCatalog.forEach(function (p) { if (Array.isArray(p.files) && p.files.length) compDetailCache[p.id] = p; });
      st.catalogLoaded = true;
      st.loadingCatalog = false;
      if (manual) setTip('已同步云端公开库：设定包 ' + catalog.length + ' 个，应用与拓展 ' + compCatalog.length + ' 个', false);
      TW.redraw('work');
    }, function (err) {
      st.loadingCatalog = false;
      st.catalogLoaded = true;
      st.catalogErr = err && err.message ? err.message : '读取云端工坊失败';
      TW.redraw('work');
    });
  }

  function ensureCompDetail(id) {
    if (compDetailCache[id] && Array.isArray(compDetailCache[id].files) && compDetailCache[id].files.length) {
      return Promise.resolve(compDetailCache[id]);
    }
    var mineHit = myCompList.find(function (p) { return p.id === id && Array.isArray(p.files) && p.files.length; });
    if (mineHit) { compDetailCache[id] = mineHit; return Promise.resolve(mineHit); }
    return gwFetch('/api/component-workshop/packages/' + encodeURIComponent(id)).then(function (body) {
      var full = (body && body.package) ? body.package : body;
      if (body && body.votes) full.votes = body.votes;
      if (body && body.myVote !== undefined) full.myVote = body.myVote;
      compDetailCache[id] = full;
      return full;
    });
  }

  function ensureDetail(id) {
    if (detailCache[id] && detailCache[id].payload && Object.keys(detailCache[id].payload).length) {
      return Promise.resolve(detailCache[id]);
    }
    var mineHit = myList.find(function (p) { return p.id === id && p.payload && Object.keys(p.payload).length; });
    if (mineHit) { detailCache[id] = mineHit; return Promise.resolve(mineHit); }
    var s = loadStore();
    var instHit = s && s.items.find(function (it) { return it.pkg.id === id; });
    if (instHit) { detailCache[id] = instHit.pkg; return Promise.resolve(instHit.pkg); }
    return gwFetch('/api/workshop/packages/' + encodeURIComponent(id)).then(function (body) {
      var full = validatePkg(body && body.package ? body.package : body);
      detailCache[id] = full;
      return full;
    });
  }

  function refreshMine(silent) {
    if (!getToken()) { myList = []; myCompList = []; return Promise.resolve([]); }
    st.loadingMine = true;
    if (!silent) TW.redraw('work');
    var p1 = gwFetch('/api/workshop/me/packages').catch(function () { return { packages: [] }; });
    var p2 = gwFetch('/api/component-workshop/me/packages').catch(function () { return { packages: [] }; });
    return Promise.all([p1, p2]).then(function (pair) {
      st.loadingMine = false;
      var body = pair[0] || {};
      var compBody = pair[1] || {};
      myList = arr(body.packages).filter(function (p) { return p && p.id && p.cardScope !== 'xingyue-opening-v1'; });
      myList.forEach(function (p) { if (p.payload && Object.keys(p.payload).length) detailCache[p.id] = p; });
      myCompList = arr(compBody.packages).filter(function (p) { return p && p.id; });
      myCompList.forEach(function (p) { if (Array.isArray(p.files) && p.files.length) compDetailCache[p.id] = p; });
      if (!silent) setTip('已刷新我的云端发布（设定包 ' + myList.length + ' · 应用拓展 ' + myCompList.length + '）', false);
      TW.redraw('work');
      return myList;
    }, function (err) {
      st.loadingMine = false;
      if (!silent) setTip(err.message || '读取我的发布失败', true);
      TW.redraw('work');
      return [];
    });
  }

  function isWardrobeComp(p) {
    if (!p || typeof p !== 'object') return false;
    if (arr(p.tags).indexOf('uniphone-wardrobe') >= 0) return true;
    return arr(p.files).some(function (f) { return f && String(f.path || '').toLowerCase() === 'wardrobe.json'; });
  }

  function slugifyWardrobeId(title) {
    var base = String(title || '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[^a-z0-9]+|[-._]+$/g, '')
      .slice(0, 48);
    var full = ('uniphone-wardrobe-' + (base ? (base + '-') : '') + Date.now().toString(36) + '-' + randomHex(2)).slice(0, 116);
    if (!/^[a-z0-9][a-z0-9._-]{2,119}$/.test(full)) {
      full = 'uniphone-wardrobe-' + Date.now().toString(36) + '-' + randomHex(3);
    }
    return full;
  }

  function newCompFormFromWardrobe(draft, existingCloud) {
    draft = obj(draft);
    var profName = (authState.publisherProfile && authState.publisherProfile.displayName) || (memIdentity && memIdentity.name) || '';
    var cloud = obj(existingCloud);
    var isEdit = Number(cloud.revision) >= 1;
    return {
      editingCloud: isEdit,
      revision: isEdit ? Number(cloud.revision) : 0,
      kind: 'wardrobe',
      itemId: 'wardrobe-draft',
      id: isEdit ? trim(cloud.id) : slugifyWardrobeId(draft.title || 'outfit'),
      version: isEdit ? (function (v) {
        var parts = String(v || '1.0.0').split('.');
        parts[2] = String((Number(parts[2]) || 0) + 1);
        return parts.slice(0, 3).join('.');
      })(cloud.version) : '1.0.0',
      title: trim(cloud.title) || trim(draft.title) || '衣柜服饰合集',
      summary: trim(cloud.summary) || trim(draft.summary) || 'UniPhone 衣柜服饰包',
      authorName: trim(cloud.authorName) || profName,
      tags: arr(cloud.tags).length ? arr(cloud.tags).join(', ') : (trim(draft.tags) || '衣柜服饰'),
      license: trim(cloud.license) || 'CC-BY-4.0',
      wardrobeDraft: {
        sourceOwner: trim(draft.sourceOwner) || '玩家',
        skippedImages: Number(draft.skippedImages) || 0,
        pack: clone(obj(draft.pack)),
        images: arr(draft.images).map(function (im) { return Object.assign({}, im); })
      }
    };
  }

  function buildWardrobeComponentPackage(cf) {
    cf = obj(cf);
    var wd = obj(cf.wardrobeDraft);
    var pack = obj(wd.pack);
    var items = arr(pack.items);
    var sets = arr(pack.sets);
    if (!items.length && !sets.length) throw new Error('服饰包里至少需要 1 件单品或 1 套套装');

    var compId = trim(cf.id).toLowerCase() || slugifyWardrobeId(cf.title);
    if (!/^[a-z0-9][a-z0-9._-]{2,119}$/.test(compId)) {
      throw new Error('组件包 ID 仅允许小写字母、数字和 . _ -，长度 3~120 且须以字母或数字开头');
    }
    var title = trim(cf.title).slice(0, 120);
    if (!title) throw new Error('请填写服饰包标题');
    var summary = trim(cf.summary).slice(0, 1200) || ('包含 ' + sets.length + ' 套套装、' + items.length + ' 件单品');
    var verRaw = trim(cf.version || '1.0.0').slice(0, 40);
    if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(verRaw)) throw new Error('版本号须为语义化格式（如 1.0.0）');
    var authorName = trim(cf.authorName).slice(0, 80);
    if (!authorName) throw new Error('请先填写公开作者署名');
    var license = trim(cf.license || 'CC-BY-4.0').slice(0, 80);
    if (!/^(?:UNLICENSED|LicenseRef-[A-Za-z0-9.-]+|[A-Za-z0-9][A-Za-z0-9.+-]{1,79})$/.test(license)) {
      throw new Error('协议标识格式无效（建议使用 CC-BY-4.0 或 MIT）');
    }

    var images = arr(wd.images).filter(function (im) { return im && im.ref && (im.dataUrl || im.url); });
    var rawTags = Array.isArray(cf.tags) ? cf.tags : String(cf.tags || '').split(/[,，、\s]+/).filter(Boolean);
    var baseTags = ['uniphone-wardrobe'];
    if (images.length) baseTags.push('wardrobe-with-images');
    if (sets.length) baseTags.push('wardrobe-sets');
    var tagSet = [];
    baseTags.concat(rawTags).forEach(function (t) {
      var ct = trim(t).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 40);
      if (ct && tagSet.indexOf(ct) < 0 && tagSet.length < 16) tagSet.push(ct);
    });

    var files = [];
    var imgIndex = [];
    images.forEach(function (im, idx) {
      if (idx >= 40) return;
      var ref = String(im.ref || ('img-' + String(idx + 1).padStart(2, '0'))).replace(/[^a-zA-Z0-9._-]/g, '');
      if (!ref) return;
      if (im.dataUrl) {
        var fPath = 'assets/' + ref + '.json';
        var fText = JSON.stringify({
          ref: ref,
          kind: trim(im.kind || 'item').slice(0, 24),
          label: trim(im.label || ref).slice(0, 60),
          mime: trim(im.mime || 'image/webp').slice(0, 40),
          width: Number(im.width) || 0,
          height: Number(im.height) || 0,
          dataUrl: String(im.dataUrl)
        });
        if (utf8Bytes(fText) > 256 * 1024) throw new Error('配图 ' + (im.label || ref) + ' 超过单文件 256 KB 上限，请移除或换更小图片');
        files.push({ path: fPath, mediaType: 'application/json', text: fText });
        imgIndex.push({ ref: ref, file: fPath, kind: trim(im.kind || 'item'), label: trim(im.label || ref) });
      } else if (safeHttpUrl(im.url)) {
        imgIndex.push({ ref: ref, url: safeHttpUrl(im.url), kind: trim(im.kind || 'item'), label: trim(im.label || ref) });
      }
    });

    var validRefs = {};
    imgIndex.forEach(function (x) { validRefs[x.ref] = true; });
    var cleanPack = {
      schema: 'uniphone/wardrobe-pack/v1',
      version: 1,
      sourceOwner: trim(wd.sourceOwner || pack.sourceOwner || '玩家').slice(0, 40),
      items: items.map(function (it) {
        return {
          key: trim(it.key),
          slot: trim(it.slot) || '配饰',
          name: trim(it.name),
          color: trim(it.color || ''),
          desc: trim(it.desc || ''),
          tags: obj(it.tags),
          imageRef: (it.imageRef && validRefs[it.imageRef]) ? it.imageRef : ''
        };
      }),
      sets: sets.map(function (s) {
        return {
          name: trim(s.name),
          note: trim(s.note || ''),
          tags: obj(s.tags),
          slots: obj(s.slots),
          text: obj(s.text),
          imageRef: (s.imageRef && validRefs[s.imageRef]) ? s.imageRef : '',
          portraitRef: (s.portraitRef && validRefs[s.portraitRef]) ? s.portraitRef : ''
        };
      }),
      images: imgIndex
    };

    var manifestObj = {
      schema: 'uniphone/wardrobe-package/v1',
      kind: 'wardrobe',
      targetApp: 'wardrobe',
      itemCount: cleanPack.items.length,
      setCount: cleanPack.sets.length,
      imageCount: imgIndex.length,
      coverRef: imgIndex[0] ? imgIndex[0].ref : '',
      uniphoneVersion: String(document.getElementById('is-phone-root')?.getAttribute('data-ph-build') || '').replace(/^UniPhone v/, '')
    };

    var readmeLines = [
      '# ' + title,
      '',
      summary,
      '',
      '- 类型：UniPhone 衣柜服饰包',
      '- 包含：' + cleanPack.sets.length + ' 套套装 · ' + cleanPack.items.length + ' 件单品 · ' + imgIndex.length + ' 张配图',
      '- 作者：' + authorName,
      '- 版本：v' + verRaw
    ];
    if (cleanPack.sets.length) {
      readmeLines.push('', '## 套装清单');
      cleanPack.sets.slice(0, 20).forEach(function (s) { readmeLines.push('- ' + s.name + (s.note ? ('：' + s.note) : '')); });
    }
    if (cleanPack.items.length) {
      readmeLines.push('', '## 单品清单');
      cleanPack.items.slice(0, 40).forEach(function (it) { readmeLines.push('- [' + it.slot + '] ' + it.name + (it.color ? ('（' + it.color + '）') : '')); });
    }

    var allFiles = [
      { path: 'manifest.json', mediaType: 'application/json', text: JSON.stringify(manifestObj, null, 2) },
      { path: 'wardrobe.json', mediaType: 'application/json', text: JSON.stringify(cleanPack, null, 2) }
    ].concat(files, [
      { path: 'README.md', mediaType: 'text/markdown', text: readmeLines.join('\n') }
    ]);

    if (allFiles.length > 48) throw new Error('组件包文件数超过 48 个上限，请减少附带配图数量');
    var totalFileBytes = 0;
    allFiles.forEach(function (f) {
      var b = utf8Bytes(f.text);
      if (b > 256 * 1024) throw new Error('文件 ' + f.path + ' 超过单文件 256 KB 上限');
      totalFileBytes += b;
    });
    if (totalFileBytes > 1024 * 1024) throw new Error('服饰包总文件体积超过 1024 KB（1 MB）上限，请移除部分配图后重试');

    var pkg = {
      format: 'rpn-component-package',
      schemaVersion: 1,
      id: compId,
      title: title,
      summary: summary,
      version: verRaw,
      authorName: authorName,
      tags: tagSet,
      license: license,
      compatibility: { libraryVersion: '1.0.0' },
      dependencies: [],
      conflicts: [],
      replaces: [],
      replacedBy: [],
      workflowStage: 'component_assembly',
      files: allFiles
    };
    var pkgBytes = utf8Bytes(JSON.stringify(pkg));
    if (pkgBytes > 1152 * 1024) throw new Error('完整提交载荷超过 1152 KB 上限，请移除部分配图');
    return {
      pkg: pkg,
      stats: {
        itemCount: cleanPack.items.length,
        setCount: cleanPack.sets.length,
        imageCount: imgIndex.length,
        fileCount: allFiles.length,
        totalFileBytes: totalFileBytes,
        pkgBytes: pkgBytes
      }
    };
  }

  function inspectWardrobeComponentPackage(compPkg) {
    compPkg = obj(compPkg);
    var files = arr(compPkg.files);
    var wFile = files.find(function (f) { return f && String(f.path || '').toLowerCase() === 'wardrobe.json'; });
    if (!wFile || typeof wFile.text !== 'string') return null;
    var pack;
    try { pack = JSON.parse(wFile.text); } catch (e) { return null; }
    pack = obj(pack);
    var fileMap = {};
    files.forEach(function (f) { if (f && f.path) fileMap[String(f.path).toLowerCase()] = f; });
    var images = [];
    arr(pack.images).forEach(function (meta) {
      meta = obj(meta);
      var ref = trim(meta.ref);
      if (!ref) return;
      var src = safeHttpUrl(meta.url || '');
      var dataUrl = '';
      var mime = '';
      if (!src && meta.file) {
        var af = fileMap[String(meta.file).toLowerCase()];
        if (af && typeof af.text === 'string') {
          try {
            var parsedImg = JSON.parse(af.text);
            if (parsedImg && typeof parsedImg.dataUrl === 'string' && /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(parsedImg.dataUrl)) {
              dataUrl = parsedImg.dataUrl;
              src = dataUrl;
              mime = trim(parsedImg.mime || '');
            }
          } catch (e) {}
        }
      }
      if (src) {
        images.push({
          ref: ref,
          kind: trim(meta.kind || 'item'),
          label: trim(meta.label || ref),
          src: src,
          dataUrl: dataUrl,
          url: dataUrl ? '' : src,
          mime: mime
        });
      }
    });
    return {
      isWardrobe: true,
      id: trim(compPkg.id),
      title: trim(compPkg.title),
      version: trim(compPkg.version || '1.0.0'),
      authorName: trim(compPkg.authorName || '匿名'),
      license: trim(compPkg.license || 'CC-BY-4.0'),
      summary: trim(compPkg.summary || ''),
      pack: pack,
      items: arr(pack.items),
      sets: arr(pack.sets),
      images: images,
      coverSrc: images[0] ? images[0].src : '',
      files: files.map(function (f) {
        return { path: String(f.path || ''), mediaType: String(f.mediaType || ''), bytes: utf8Bytes(f.text || '') };
      })
    };
  }

  async function installWardrobeComponentPackage(compPkg, targetOwner) {
    var wRep = inspectWardrobeComponentPackage(compPkg);
    if (!wRep) throw new Error('该组件包不包含有效的衣柜服饰数据（缺少 wardrobe.json）');
    if (typeof TW.wardrobeImportPack !== 'function') throw new Error('衣柜导入接口尚未就绪，请先打开一次衣柜');
    var owner = trim(targetOwner) || '玩家';
    var imgIdMap = {};
    var importedImgs = 0;
    var failedImgs = 0;
    if (wRep.images.length && typeof TW.mediaImportWardrobeImage === 'function') {
      for (var i = 0; i < wRep.images.length; i++) {
        var im = wRep.images[i];
        try {
          var newId = await TW.mediaImportWardrobeImage({
            dataUrl: im.dataUrl,
            url: im.url,
            title: im.label || wRep.title,
            author: wRep.authorName,
            description: '工坊服饰包「' + wRep.title + '」· ' + (im.label || im.ref),
            originId: 'work:' + wRep.id + ':' + im.ref
          });
          if (newId) { imgIdMap[im.ref] = newId; importedImgs++; }
        } catch (e) {
          failedImgs++;
        }
      }
    }
    var res = TW.wardrobeImportPack(wRep.pack, owner, imgIdMap);
    return Object.assign({}, res, { importedImgs: importedImgs, failedImgs: failedImgs });
  }

  function newCompFormFromDiy(kind, itemId, existingCloud) {
    var D = TW.diy;
    var apps = D ? D.listApps() : [];
    var mods = D ? D.listMods() : [];
    var useKind = kind === 'mod' ? 'mod' : (kind === 'app' ? 'app' : (apps.length ? 'app' : 'mod'));
    var item = null;
    if (useKind === 'app') item = (itemId && D && D.getApp(itemId)) || apps[0] || null;
    else item = (itemId && D && D.getMod(itemId)) || mods[0] || null;
    var profName = (authState.publisherProfile && authState.publisherProfile.displayName) || (memIdentity && memIdentity.name) || '';
    var cloud = obj(existingCloud);
    var isEdit = Number(cloud.revision) >= 1;
    var slug = isEdit ? trim(cloud.id) : (D && item ? D.slugifyComponentId(useKind === 'app' ? 'uniphone-app' : 'uniphone-mod', item.id) : ('uniphone-diy-' + randomHex(4)));
    var nextVer = isEdit
      ? (function (v) {
          var parts = String(v || '1.0.0').split('.');
          parts[2] = String((Number(parts[2]) || 0) + 1);
          return parts.slice(0, 3).join('.');
        })(cloud.version)
      : ('1.0.' + Math.max(0, (Number(item && item.version) || 1) - 1));
    return {
      editingCloud: isEdit,
      revision: isEdit ? Number(cloud.revision) : 0,
      kind: useKind,
      itemId: item ? item.id : '',
      id: slug,
      version: nextVer,
      title: trim(cloud.title) || (item ? item.name : ''),
      summary: trim(cloud.summary) || (item ? item.desc : ''),
      authorName: trim(cloud.authorName) || profName,
      tags: arr(cloud.tags).length ? arr(cloud.tags).join(', ') : (useKind === 'app' ? '微应用' : '原生拓展'),
      license: trim(cloud.license) || 'MIT'
    };
  }

  function initGrantsForComp(rep) {
    var grants = {};
    if (!rep || !Array.isArray(rep.apps)) return grants;
    rep.apps.forEach(function (a) {
      arr(a.requestedPerms).forEach(function (pr) {
        // 默认最小权限：仅低风险权限预勾，中高风险权限必须由玩家在审查表手动勾选确认
        grants[pr.key] = pr.risk === 'low';
      });
    });
    return grants;
  }

  /* ---- Discord Handoff 登录（256-bit secret + SHA-256 challenge） ---- */
  function stopLoginPoll(closeWin) {
    if (loginPoll) {
      if (loginPoll.timer) clearTimeout(loginPoll.timer);
      if (closeWin && loginPoll.popup) { try { loginPoll.popup.close(); } catch (e) {} }
      loginPoll = null;
    }
    try { hostWin().sessionStorage.removeItem(PENDING_LOGIN_KEY); } catch (e) {}
  }

  function buildLoginUrl(handoffId) {
    var ret = '';
    try {
      var orig = String(hostWin().location.origin || ''), u = new URL(orig);
      if ((u.hostname === 'localhost' || u.hostname === '127.0.0.1') && (u.protocol === 'http:' || u.protocol === 'https:')) ret = orig;
    } catch (e) {}
    var qs = new URLSearchParams();
    if (ret) qs.set('return', ret);
    if (handoffId) qs.set('handoff', handoffId);
    return gatewayBase() + '/auth/discord/login' + (qs.toString() ? '?' + qs.toString() : '');
  }

  function startDiscordLogin() {
    stopLoginPoll(true);
    var handoffId = 'xyh_' + randomHex(24);
    var secret = randomHex(32);
    var poll = { handoffId: handoffId, secret: secret, deadline: 0, timer: 0, popup: null };
    loginPoll = poll;
    st.loginStatus = '正在连接云端工坊准备 Discord 登录…';
    st.loginUrl = '';
    TW.redraw('work');

    sha256Hex(secret).then(function (challenge) {
      if (loginPoll !== poll) return;
      return gwFetch('/api/workshop/login-handoff/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ handoffId: handoffId, challenge: challenge })
      });
    }).then(function (body) {
      if (!body || loginPoll !== poll) return;
      var ttl = Math.max(60000, Math.min(600000, Number(body.expiresInMs) || 480000));
      poll.deadline = Date.now() + ttl;
      var url = buildLoginUrl(handoffId);
      st.loginUrl = url;
      try { poll.popup = hostWin().open(url, 'xy-workshop-login', 'width=520,height=720'); } catch (e) { poll.popup = null; }
      st.loginStatus = poll.popup
        ? '请在弹出的 Discord 窗口完成授权，完成后本页将自动登录'
        : '浏览器拦截了弹窗，请点下方「打开授权页」完成 Discord 登录';
      TW.redraw('work');
      var step = function () {
        if (loginPoll !== poll) return;
        if (Date.now() > poll.deadline) {
          stopLoginPoll(true);
          st.loginStatus = '登录等待已超时，请重新发起登录';
          st.loginUrl = '';
          TW.redraw('work');
          return;
        }
        fetch(gatewayBase() + '/api/workshop/login-handoff', {
          method: 'POST',
          credentials: 'omit',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ handoffId: poll.handoffId, secret: poll.secret }),
          signal: fetchSignal(12000)
        }).then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (d) { return { status: res.status, ok: res.ok, data: d }; });
        }).then(function (r) {
          if (loginPoll !== poll) return;
          if (r.ok && r.data && r.data.status === 'ready' && r.data.token) {
            var tok = trim(r.data.token);
            var idObj = obj(r.data.identity);
            var nm = trim(r.data.name || idObj.name);
            var av = safeHttpUrl(r.data.avatar || idObj.avatar);
            setToken(tok);
            memIdentity = (nm || av) ? { name: nm, avatar: av } : null;
            stopLoginPoll(true);
            st.loginStatus = '';
            st.loginUrl = '';
            st.needLoginHint = false;
            if (st.formErr && st.formErr.indexOf('Discord') >= 0) st.formErr = '';
            setTip('Discord 登录成功' + (nm ? '：' + nm : ''), false);
            refreshAuth(false);
            return;
          }
          if (r.status === 404 || r.status === 410) {
            stopLoginPoll(true);
            st.loginStatus = '登录会话已失效，请重新发起登录';
            st.loginUrl = '';
            TW.redraw('work');
            return;
          }
          poll.timer = setTimeout(step, 1600);
        }, function () {
          if (loginPoll === poll) poll.timer = setTimeout(step, 2200);
        });
      };
      poll.timer = setTimeout(step, 900);
    }, function (err) {
      if (loginPoll !== poll) return;
      stopLoginPoll(true);
      st.loginStatus = '';
      st.loginUrl = '';
      setTip(err.message || '无法发起 Discord 登录', true);
      TW.redraw('work');
    });
  }

  function onHandoffPostMessage(ev) {
    if (!loginPoll || !ev || !ev.data || ev.data.type !== 'xy-workshop-handoff-ready') return;
    try { if (new URL(gatewayBase()).origin !== ev.origin) return; } catch (e) { return; }
    if (ev.data.handoffId && ev.data.handoffId !== loginPoll.handoffId) return;
    if (loginPoll.timer) { clearTimeout(loginPoll.timer); loginPoll.timer = setTimeout(function () {}, 0); }
  }
  if (window.__twWorkHandoffListener) {
    window.removeEventListener('message', window.__twWorkHandoffListener);
  }
  window.__twWorkHandoffListener = onHandoffPostMessage;
  window.addEventListener('message', onHandoffPostMessage);
  disposers.push(function () {
    stopLoginPoll(false);
    window.removeEventListener('message', onHandoffPostMessage);
    if (window.__twWorkHandoffListener === onHandoffPostMessage) window.__twWorkHandoffListener = null;
  });

  /* ---- 辅助动作：下载 JSON、从表单组装包、从星探读取角色 ---- */
  function downloadJson(filename, data) {
    try {
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      return true;
    } catch (e) { return false; }
  }

  function scoutCharacters() {
    var r = readChatValue('ph_scout_v1');
    if (!r || !r.value) return [];
    return arr(obj(r.value).chars).filter(function (c) { return c && trim(c.name) && trim(c.content); });
  }

  function parseScoutFields(content) {
    var map = {};
    String(content || '').split('\n').forEach(function (line) {
      var m = /^(\s*)(\S[^:：]*?)(\s*[:：]\s*)(\S.*)$/.exec(line) || /^(\s*)(身份|核心定位|标志性特质|外貌|体态特征|气质类型|五官特点|日常装扮|性格)(\s+)(\S.*)$/.exec(line);
      if (m) {
        var k = trim(m[2]), v = trim(m[4]);
        if (k && v && !map[k]) map[k] = v;
      }
    });
    return map;
  }

  function applyScoutCharToForm(f, hit) {
    if (!f || !hit) return;
    var nm = trim(hit.name), kv = parseScoutFields(hit.content);
    var appKeys = ['外貌', '体态特征', '气质类型', '五官特点', '表情习惯', '标志性特征', '日常装扮', '私下装扮'];
    var appLines = appKeys.map(function (k) { return kv[k] ? ((k === '外貌' ? '' : k + '：') + kv[k]) : ''; }).filter(Boolean);
    var kwTags = arr(hit.keywords).map(trim).filter(function (k) { return k && k !== nm; });
    if (trim(hit.gender) && kwTags.indexOf(trim(hit.gender)) < 0) kwTags.unshift(trim(hit.gender));
    if (!f.editingCloud && (!f.id || /^pkg-/.test(f.id))) {
      f.id = 'char-' + Date.now().toString(36) + '-' + randomHex(3);
    }
    f.type = 'character';
    f.title = nm;
    f.charName = nm;
    f.charRole = kv['身份'] || f.charRole || '';
    f.summary = (kv['核心定位'] || kv['标志性特质'] || f.summary || ('来自星探建档的角色「' + nm + '」')).slice(0, 180);
    f.charAppearance = appLines.join('\n') || f.charAppearance || '';
    f.charPersonality = trim(hit.content);
    f.tags = kwTags.slice(0, 6).join(', ') || f.tags || '角色, 星探';
  }

  function emptyLocalMedia() {
    return { avatar: '', portraitNormal: '', portraitNude: '', portraitAftermath: '' };
  }

  function newFormFromPkg(pkg, asCopy) {
    if (!pkg) {
      return {
        editingCloud: false,
        revision: 0,
        id: 'pkg-' + Date.now().toString(36) + '-' + randomHex(3),
        type: 'world_factor',
        cardScope: 'shared',
        rating: 'general',
        title: '',
        authorName: (memIdentity && memIdentity.name) || '',
        summary: '',
        tags: '',
        charName: '',
        charRole: '',
        charAppearance: '',
        charPersonality: '',
        charAvatar: '',
        charPtNormal: '',
        charPtNude: '',
        charPtAftermath: '',
        localAssets: emptyLocalMedia(),
        localNames: emptyLocalMedia(),
        idRole: '',
        idCallname: '',
        idBg: '',
        content: ''
      };
    }
    var p = obj(pkg.payload), t = pkg.type;
    var prof = obj(p.profile), app = obj(p.appearance), m = pkgMedia(pkg);
    var bodyText = '';
    if (t === 'world_factor') {
      bodyText = arr(p.worldFactors).map(function (w) { return trim(w.content); }).filter(Boolean).join('\n\n');
    } else if (EXT_TYPES[t]) {
      bodyText = trim(obj(p.worldbook).content);
    }
    return {
      editingCloud: !asCopy && Number(pkg.revision) >= 1,
      revision: asCopy ? 0 : (Number(pkg.revision) || 0),
      id: asCopy ? (pkg.type.replace(/_/g, '-') + '-' + randomHex(6)) : pkg.id,
      type: t,
      cardScope: pkg.cardScope || 'shared',
      rating: pkg.rating || 'general',
      title: pkg.title || '',
      authorName: pkg.authorName === 'anonymous' ? ((memIdentity && memIdentity.name) || '') : (pkg.authorName || ''),
      summary: pkg.summary || '',
      tags: arr(pkg.tags).join(', '),
      charName: trim(p.name || pkg.title),
      charRole: trim(prof['身份'] || prof['职业'] || ''),
      charAppearance: Object.keys(app).map(function (k) { return (k === '整体外貌' ? '' : k + '：') + app[k]; }).join('\n'),
      charPersonality: [trim(p.personality), trim(p.dialogueStyle)].filter(Boolean).join('\n\n'),
      charAvatar: m.avatar,
      charPtNormal: m.ptNormal,
      charPtNude: m.ptNude,
      charPtAftermath: m.ptAfter,
      localAssets: emptyLocalMedia(),
      localNames: emptyLocalMedia(),
      idRole: trim(p.identity),
      idCallname: trim(p.callname),
      idBg: [trim(p.background), trim(p.appearance), trim(p.skills)].filter(Boolean).join('\n\n'),
      content: bodyText
    };
  }

  function buildPkgFromForm(f, collectUploadAssets) {
    var tags = String(f.tags || '').split(/[,，、\s]+/).map(trim).filter(Boolean).slice(0, 12);
    var seen = {};
    tags = tags.filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; });
    var t = f.type;
    var payload = {};
    var stagedAssets = {};
    if (t === 'world_factor') {
      payload = { worldFactors: [{ title: trim(f.title) || '世界因子', content: trim(f.content) }] };
    } else if (t === 'character') {
      payload = { name: trim(f.charName || f.title) };
      if (trim(f.charRole)) payload.profile = { '身份': trim(f.charRole) };
      if (trim(f.charAppearance)) payload.appearance = { '整体外貌': trim(f.charAppearance) };
      if (trim(f.charPersonality)) payload.personality = trim(f.charPersonality);
      var la = obj(f.localAssets);
      var mediaSlots = [
        ['avatar', 'charAvatar', '角色头像'],
        ['portraitNormal', 'charPtNormal', '常服立绘'],
        ['portraitNude', 'charPtNude', '裸体立绘'],
        ['portraitAftermath', 'charPtAftermath', '事后立绘']
      ];
      var med = {}, pts = {};
      mediaSlots.forEach(function (ms) {
        var slotKey = ms[0], urlKey = ms[1], label = ms[2];
        var rawUrl = trim(f[urlKey]);
        if (rawUrl && !/^https?:\/\/\S+/i.test(rawUrl)) {
          throw new Error(label + '链接需以 http:// 或 https:// 开头（本地图片请点右侧「选图」）');
        }
        if (la[slotKey]) {
          if (collectUploadAssets) stagedAssets[slotKey] = la[slotKey];
        } else if (rawUrl) {
          if (slotKey === 'avatar') med.avatar = rawUrl;
          else if (slotKey === 'portraitNormal') pts.normal = rawUrl;
          else if (slotKey === 'portraitNude') pts.nude = rawUrl;
          else if (slotKey === 'portraitAftermath') pts.aftermath = rawUrl;
        }
      });
      if (Object.keys(pts).length) med.portraits = pts;
      if (Object.keys(med).length) payload.media = med;
    } else if (t === 'user_identity') {
      payload = {};
      if (trim(f.idRole)) payload.identity = trim(f.idRole);
      if (trim(f.idCallname)) payload.callname = trim(f.idCallname);
      if (trim(f.idBg)) payload.background = trim(f.idBg);
    } else {
      payload = { schemaVersion: 1, worldbook: { title: trim(f.title), content: trim(f.content) } };
    }
    var raw = {
      packageVersion: '1.0.0',
      id: trim(f.id),
      type: t,
      cardScope: f.cardScope || 'shared',
      title: trim(f.title),
      summary: trim(f.summary),
      authorName: trim(f.authorName) || (memIdentity && memIdentity.name) || 'anonymous',
      rating: f.rating || 'general',
      language: 'zh-CN',
      tags: tags,
      payload: payload
    };
    if (f.editingCloud && f.revision >= 1) raw.revision = f.revision;
    var validated = validatePkg(raw);
    return collectUploadAssets ? { pkg: validated, assets: stagedAssets } : validated;
  }

  function registerLocalCharAssetsToHost(pkg, localAssets) {
    if (!pkg || pkg.type !== 'character' || !localAssets) return;
    try {
      var hw = hostWin();
      var lib = window.XingyueMediaLibrary || hw.XingyueMediaLibrary || window.CrossedZoneMediaLibrary || hw.CrossedZoneMediaLibrary || (window.__isphMedia && window.__isphMedia.lib) || (window.__phMedia && window.__phMedia.lib) || (hw.__isphMedia && hw.__isphMedia.lib) || (hw.__phMedia && hw.__phMedia.lib) || (typeof mediaVariableApi === 'function' ? mediaVariableApi() : null) || null;
      if (!lib || typeof lib.upsertAsset !== 'function') return;
      var name = trim(obj(pkg.payload).name || pkg.title);
      if (!name) return;
      [['avatar', 'normal', localAssets.avatar], ['portrait', 'normal', localAssets.portraitNormal], ['portrait', 'nude', localAssets.portraitNude], ['portrait', 'aftermath', localAssets.portraitAftermath]].forEach(function (r) {
        if (r[2] && /^data:image\//i.test(r[2])) {
          try { lib.upsertAsset({ type: 'bond', name: name, slot: r[0], variant: r[1] }, { dataUrl: r[2], source: 'workshop-package' }); } catch (e2) {}
        }
      });
    } catch (e) {}
  }

  function installIntoChat(pkg, enableNow) {
    pkg = validatePkg(pkg);
    var s = loadStore();
    if (!s) throw new Error('本局聊天存储不可用');
    var k = itemKey(pkg);
    var idx = s.items.findIndex(function (it) { return it.key === k; });
    var defOn = enableNow !== undefined ? !!enableNow : (pkg.type !== 'user_identity');
    var entry = { key: k, enabled: defOn, installedAt: Date.now(), pkg: pkg };
    if (idx >= 0) s.items[idx] = entry;
    else s.items.unshift(entry);
    if (!saveStore(s)) return false;
    registerCharMedia(pkg);
    syncWorldbook(defOn ? ('已安装并写入本局世界书：' + pkg.title) : ('已收入本局（默认未启用）：' + pkg.title));
    return true;
  }

  /* ---- 筛选列表 ---- */
  function filteredCatalog() {
    var q = trim(st.q).toLowerCase();
    return catalog.filter(function (p) {
      if (st.typeFilter === 'ext') { if (!EXT_TYPES[p.type]) return false; }
      else if (st.typeFilter !== 'all' && p.type !== st.typeFilter) return false;
      if (st.scopeFilter !== 'all' && p.cardScope !== st.scopeFilter) return false;
      if (st.ratingFilter === 'general' && p.rating !== 'general') return false;
      if (!q) return true;
      var hay = [p.title, p.summary, p.authorName].concat(arr(p.tags)).join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  /* ---- 全局常驻紧凑 Discord 状态条 + 三个页签渲染 ---- */
  var DC_SVG = '<svg class="wk-dc-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.3 5.3A16.5 16.5 0 0 0 15.2 4l-.5 1a15 15 0 0 0-5.4 0l-.5-1A16.5 16.5 0 0 0 4.7 5.3C2.1 9.2 1.4 13 1.7 16.7a16.8 16.8 0 0 0 5 2.5l1.1-1.8c-.6-.2-1.2-.5-1.7-.9l.4-.3a11.8 11.8 0 0 0 11 0l.4.3c-.5.4-1.1.7-1.7.9l1.1 1.8a16.8 16.8 0 0 0 5-2.5c.4-4.3-.7-8.1-3-11.4ZM9.5 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm5 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>';

  function renderDcBar(ctx, tab) {
    if (loginPoll) {
      return '<div class="wk-dcbar" data-state="waiting">' +
        '<div class="wk-dc-left"><span class="tw-spin" aria-hidden="true"></span><span><b>等待 Discord 授权确认…</b>' + (st.loginStatus ? '<small>' + esc(st.loginStatus) + '</small>' : '') + '</span></div>' +
        '<div class="wk-dc-acts">' +
          (st.loginUrl ? '<a class="wk-dc-btn wk-dc-fill wk-ext-link" href="' + esc(st.loginUrl) + '" target="_blank" rel="noopener noreferrer">打开授权页</a>' : '') +
          '<button type="button" class="wk-dc-btn" data-ph-act="' + ctx.act('cancellogin') + '">取消</button>' +
        '</div>' +
      '</div>';
    }
    if (authState.loggedIn) {
      var pubShort = authState.publisherId ? (authState.publisherId.slice(0, 12) + '…') : '已验证';
      var dispName = (memIdentity && trim(memIdentity.name)) || pubShort;
      var avUrl = memIdentity && safeHttpUrl(memIdentity.avatar);
      return '<div class="wk-dcbar" data-state="on">' +
        '<div class="wk-dc-left">' +
          (avUrl ? '<img class="wk-dc-av" src="' + esc(avUrl) + '" alt="" onerror="this.remove()">' : '<i class="wk-dc-dot"></i>') +
          '<span><b>DC 已登录 · ' + esc(dispName) + '</b></span>' +
        '</div>' +
        '<div class="wk-dc-acts">' +
          (tab !== 2 ? '<button type="button" class="wk-dc-btn" data-ph-act="tab:2">我的发布</button>' : '<button type="button" class="wk-dc-btn" data-ph-act="' + ctx.act('refreshmine') + '">刷新</button>') +
          '<button type="button" class="wk-dc-btn wk-dc-muted" data-ph-act="' + ctx.act('logout') + '">退出</button>' +
        '</div>' +
      '</div>';
    }
    return '<div class="wk-dcbar" data-state="off">' +
      '<div class="wk-dc-left">' +
        DC_SVG +
        '<span><b>Discord 未登录</b><small>浏览安装免登 · 投票/发布需验证</small></span>' +
      '</div>' +
      '<div class="wk-dc-acts">' +
        '<button type="button" class="wk-dc-btn wk-dc-fill" data-ph-act="' + ctx.act('login') + '">Discord 登录</button>' +
      '</div>' +
    '</div>';
  }

  function renderCardRow(ctx, p, installedMap) {
    var inst = installedMap[itemKey(p)];
    var votes = obj(p.votes);
    var up = Number(votes.up) || 0;
    return '<article class="wk-card" data-wk-id="' + esc(p.id) + '">' +
      '<button type="button" class="wk-card-hit" data-ph-act="' + ctx.act('detail', p.id) + '">' +
        renderThumb(p) +
        '<div class="wk-card-main">' +
          '<div class="wk-card-top">' +
            '<span class="wk-tag wk-type">' + esc(TYPE_LABEL[p.type] || p.type) + '</span>' +
            '<span class="wk-tag wk-scope">' + esc(SCOPE_LABEL[p.cardScope] || p.cardScope) + '</span>' +
            (p.rating && p.rating !== 'general' ? '<span class="wk-tag wk-r18">' + esc(RATING_LABEL[p.rating] || p.rating) + '</span>' : '') +
            '<strong>' + esc(p.title) + '</strong>' +
          '</div>' +
          (trim(p.summary) ? '<p class="wk-sum">' + esc(trim(p.summary)) + '</p>' : '') +
          '<div class="wk-meta">' +
            '<span>@' + esc(p.authorName || '匿名') + '</span>' +
            (arr(p.tags).length ? '<span>· ' + esc(arr(p.tags).slice(0, 3).join(' / ')) + '</span>' : '') +
            (up > 0 ? '<span>· 👍 ' + up + '</span>' : '') +
            (inst ? '<em class="wk-inst-flag">' + (inst.enabled ? '已启用' : '已安装') + '</em>' : '') +
          '</div>' +
        '</div>' +
      '</button>' +
      '<button type="button" class="wk-quick-btn' + (inst ? ' wk-on' : '') + '" data-ph-act="' + ctx.act(inst ? 'detail' : 'quickinstall', p.id) + '">' + (inst ? '查看' : '安装') + '</button>' +
    '</article>';
  }

  function viewPlaza(ctx, store) {
    var installedMap = {};
    if (store) store.items.forEach(function (it) { installedMap[it.key] = it; });

    var searchBar = st.searchOpen ? (
      '<div class="wk-searchbar">' +
        TW.ui.glyph('search') +
        '<input type="search" data-tw-f="wk-q" value="' + esc(st.q) + '" placeholder="搜标题 / 作者 / 标签…" aria-label="搜索工坊包">' +
        '<button type="button" class="wk-q-clear" data-ph-act="' + ctx.act('clearq') + '" aria-label="关闭搜索">' + TW.ui.glyph('close') + '</button>' +
      '</div>'
    ) : '';

    var wrCompCount = compCatalog.filter(isWardrobeComp).length;
    var diyCompCount = compCatalog.length - wrCompCount;
    var typeChips = [
      { key: 'all', label: '全部', count: catalog.length },
      { key: 'wardrobe_comp', label: '衣柜服饰', count: wrCompCount },
      { key: 'diy_comp', label: '应用与拓展', count: diyCompCount },
      { key: 'character', label: '角色', count: catalog.filter(function (x) { return x.type === 'character'; }).length },
      { key: 'world_factor', label: '世界因子', count: catalog.filter(function (x) { return x.type === 'world_factor'; }).length },
      { key: 'user_identity', label: '身份', count: catalog.filter(function (x) { return x.type === 'user_identity'; }).length },
      { key: 'ext', label: '扩展', count: catalog.filter(function (x) { return !!EXT_TYPES[x.type]; }).length }
    ];

    var isCompTab = st.typeFilter === 'diy_comp' || st.typeFilter === 'wardrobe_comp';
    var isWardrobeTab = st.typeFilter === 'wardrobe_comp';
    var scopeBar = isCompTab ? '' : '<div class="wk-subfilters">' +
      '<div class="wk-pills">' +
        [['all', '全源']].concat(SCOPES).map(function (sc) {
          return '<button type="button" class="wk-pill" aria-pressed="' + String(st.scopeFilter === sc[0]) + '" data-ph-act="' + ctx.act('scope', sc[0]) + '">' + esc(sc[1]) + '</button>';
        }).join('') +
      '</div>' +
      '<button type="button" class="wk-pill wk-age-pill" aria-pressed="' + String(st.ratingFilter === 'general') + '" data-ph-act="' + ctx.act('rating') + '">' + (st.ratingFilter === 'general' ? '仅全年龄' : '全部分级') + '</button>' +
    '</div>';

    var body = '';
    if (isCompTab) {
      var cloudMap = TW.diy && TW.diy.listInstalledCloudMap ? TW.diy.listInstalledCloudMap() : {};
      var q = trim(st.q).toLowerCase();
      var compList = compCatalog.filter(function (p) {
        var isWr = isWardrobeComp(p);
        if (isWardrobeTab ? !isWr : isWr) return false;
        if (!q) return true;
        var hay = [p.title, p.summary, p.authorName, p.id].concat(arr(p.tags)).join(' ').toLowerCase();
        return hay.indexOf(q) >= 0;
      });
      if (st.loadingCatalog && !compList.length) {
        body = TW.ui.pending(isWardrobeTab ? '正在同步云端「衣柜服饰」目录…' : '正在同步云端「应用与拓展」目录…', '');
      } else if (!compList.length) {
        body = isWardrobeTab
          ? TW.ui.empty('hanger', '云端广场暂无匹配的衣柜服饰包', '可在「衣柜」勾选单件、成套或一整批服装（含配图）上传到创意工坊，或在「已装」页导入离线服饰包 JSON。')
          : TW.ui.empty('sparkles', '云端广场暂无匹配的 DIY 应用与拓展', '可先在「DIY 工坊」自制微应用或内容拓展包，再切到「发布」一键提交至云端组件工坊。');
      } else {
        body = '<div class="wk-list">' + compList.map(function (p) {
          var isWr = isWardrobeComp(p);
          var hit = !isWr ? cloudMap[p.id] : null;
          var hasUpd = !!(hit && hit.cloudVersion && p.version && hit.cloudVersion !== p.version);
          var isMod = !isWr && arr(p.tags).some(function (t) { return /^mod-/.test(t); });
          var hasImgs = isWr && arr(p.tags).indexOf('wardrobe-with-images') >= 0;
          var kindTxt = isWr ? (hasImgs ? '衣柜服饰 · 含图' : '衣柜服饰') : (isMod ? '原生拓展' : '微应用');
          var btnTxt = isWr ? '查看装入' : (hit ? (hasUpd ? '更新 v' + p.version : '已装 · 审查') : '审查安装');
          var cachedWr = isWr && compDetailCache[p.id] ? inspectWardrobeComponentPackage(compDetailCache[p.id]) : null;
          var thumbHtml = cachedWr && cachedWr.coverSrc
            ? '<span class="wk-thumb"><img src="' + esc(cachedWr.coverSrc) + '" alt=""></span>'
            : '<span class="wk-thumb wk-comp-thumb">' + TW.ui.glyph(isWr ? 'hanger' : (isMod ? 'tools' : 'sparkles')) + '</span>';
          return '<article class="wk-card wk-comp-card">' +
            '<button type="button" class="wk-card-hit" data-ph-act="' + ctx.act('compdetail', p.id) + '">' +
              thumbHtml +
              '<div class="wk-card-main">' +
                '<div class="wk-card-top">' +
                  '<span class="wk-tag wk-comp-tag">' + kindTxt + '</span>' +
                  '<span class="wk-tag">v' + esc(p.version || '1.0.0') + '</span>' +
                  '<strong>' + esc(p.title) + '</strong>' +
                '</div>' +
                '<p class="wk-card-sum">' + esc(p.summary || (isWr ? '点击查看服饰清单与配图并装入衣柜' : '点击查看改动范围与权限审查表')) + '</p>' +
                '<div class="wk-card-meta"><span>@' + esc(p.authorName || '匿名') + '</span><span>' + esc(p.license || 'MIT') + '</span>' +
                  (arr(p.tags).filter(function (tg) { return tg !== 'uniphone-wardrobe' && tg !== 'wardrobe-with-images'; }).slice(0, 3).map(function (tg) { return '<span>#' + esc(tg) + '</span>'; }).join('')) +
                '</div>' +
              '</div>' +
            '</button>' +
            '<button type="button" class="wk-quick-btn' + (hit && !hasUpd ? ' is-done' : '') + '" data-ph-act="' + ctx.act('compdetail', p.id) + '">' + esc(btnTxt) + '</button>' +
          '</article>';
        }).join('') + '</div>';
      }
    } else if (st.loadingCatalog && !catalog.length) {
      body = TW.ui.pending('正在连接云端工坊同步公开目录…', '');
    } else if (st.catalogErr && !catalog.length) {
      body = '<div class="wk-offline">' +
        '<b>暂未连上云端公开目录</b>' +
        '<p>' + esc(st.catalogErr) + '</p>' +
        '<div class="wk-row-btns">' +
          TW.ui.btn('重试连接', ctx.act('refresh'), 'filled', 'refresh') +
          TW.ui.btn('去导入本地 JSON', 'tab:1', 'tonal', 'upload') +
        '</div>' +
      '</div>';
    } else {
      var list = filteredCatalog();
      if (!list.length) {
        body = TW.ui.empty('search', '没有匹配的工坊包', '可切换上方来源或类型筛选，或点右上角刷新同步最新列表');
      } else {
        body = '<div class="wk-list">' + list.map(function (p) { return renderCardRow(ctx, p, installedMap); }).join('') + '</div>';
      }
    }

    return searchBar +
      TW.ui.chips(typeChips, st.typeFilter, function (k) { return ctx.act('type', k); }) +
      scopeBar +
      (st.loadingCatalog && catalog.length ? TW.ui.pending('正在刷新目录…', '') : '') +
      body;
  }

  function viewInstalled(ctx, store) {
    var items = store ? store.items : [];
    var onCount = items.filter(function (it) { return it.enabled; }).length;
    var wb = st.wbCheck;
    var wbLine = !wb ? '正在核对世界书…'
      : wb.err ? ('世界书提示：' + wb.err)
      : wb.foreign ? ('当前聊天绑着「' + wb.book + '」，未覆盖原书')
      : wb.book ? ('已同步到本局世界书（' + wb.entries.length + ' 条生效）')
      : (onCount ? '待写入本局世界书' : '尚未绑定工坊条目（零上下文占用）');

    var hostBridge = null;
    try { hostBridge = (hostWin().__phWorkshop && typeof hostWin().__phWorkshop.open === 'function') ? hostWin().__phWorkshop : null; } catch (e) {}

    var headCard = '<section class="wk-panel">' +
      '<div class="wk-stat-head">' +
        '<div><b>本聊天已装 ' + items.length + ' 项 · 启用 ' + onCount + ' 项</b><small>' + esc(wbLine) + '</small></div>' +
        (items.length ? TW.ui.btn('重同步', ctx.act('resyncwb'), 'tonal', 'refresh') : '') +
      '</div>' +
      '<div class="wk-row-btns">' +
        '<label class="tw-btn tw-btn-tonal wk-file-btn">' + TW.ui.glyph('upload') + '<span>导入 JSON 文件</span><input type="file" accept=".json,application/json" data-wk-file></label>' +
        TW.ui.btn('粘贴 JSON', ctx.act('openjsonin'), 'tonal', 'plus') +
        (hostBridge ? TW.ui.btn('开局页工坊', ctx.act('openhost'), 'text', 'maximize') : '') +
      '</div>' +
    '</section>';

    if (!items.length) {
      return headCard + TW.ui.empty('package', '本局还没有安装工坊包', '可在「广场」一键安装角色、世界因子或扩展设定，或直接导入本地 JSON 包；所有条目仅写入当前聊天世界书，绝不污染 MVU 变量。');
    }

    var listHtml = '<div class="wk-list">' + items.map(function (it) {
      var p = it.pkg;
      return '<div class="wk-inst-row">' +
        '<button type="button" class="wk-card-hit" data-ph-act="' + ctx.act('detail', p.id) + '">' +
          renderThumb(p) +
          '<div class="wk-inst-main">' +
            '<div class="wk-card-top">' +
              '<span class="wk-tag wk-type">' + esc(TYPE_LABEL[p.type] || p.type) + '</span>' +
              '<strong>' + esc(p.title) + '</strong>' +
            '</div>' +
            '<small>' + esc(SCOPE_LABEL[p.cardScope] || p.cardScope) + ' · @' + esc(p.authorName || '匿名') + (p.type === 'user_identity' ? ' · 身份参考' : '') + '</small>' +
          '</div>' +
        '</button>' +
        TW.ui.toggle(it.enabled, (it.enabled ? '停用' : '启用') + p.title, ctx.act('toggleinst', it.key)) +
        '<button type="button" class="wk-icon-del" data-ph-act="' + ctx.act('askdelinst', it.key) + '" aria-label="移除' + esc(p.title) + '" title="移除">' + TW.ui.glyph('trash') + '</button>' +
      '</div>';
    }).join('') + '</div>';

    return headCard + listHtml;
  }

  function viewPublish(ctx, store) {
    var logged = authState.loggedIn;
    var pubShort = authState.publisherId ? (authState.publisherId.slice(0, 16) + '…') : '';
    var drafts = store ? store.drafts : [];

    var profName = authState.publisherProfile && authState.publisherProfile.displayName;
    var workCard = '<section class="wk-panel">' +
      '<div class="wk-stat-head">' +
        '<div>' +
          '<b>创作与发布工作台（双通道）</b>' +
          '<small>' + (logged
            ? ('云端标识 ' + esc(pubShort) + (profName ? (' · 公开名片：' + esc(profName)) : ' · 尚未设置公开作者名片（发布 DIY 应用前必填）'))
            : '未登录也可新建草稿或打包 DIY 组件 JSON；登录 Discord 后可提交云端审核上架') + '</small>' +
        '</div>' +
      '</div>' +
      '<div class="wk-row-btns">' +
        TW.ui.btn('上传衣柜服装', ctx.act('openwardrobeshare'), 'filled', 'hanger') +
        TW.ui.btn('发布 DIY 应用/拓展', ctx.act('opencompcreate'), 'tonal', 'sparkles') +
        TW.ui.btn('新建设定工坊包', ctx.act('opencreate'), 'tonal', 'plus') +
        (logged ? TW.ui.btn(profName ? '公开名片' : '设置公开名片', ctx.act('openprofile'), 'tonal', 'user') : TW.ui.btn('Discord 登录', ctx.act('login'), 'tonal', 'user')) +
        (logged ? TW.ui.btn('刷新我的发布', ctx.act('refreshmine'), 'text', 'refresh') : '') +
      '</div>' +
    '</section>';

    var draftHtml = drafts.length ? (
      '<section class="wk-sec">' +
        '<div class="wk-sec-head"><b>本机草稿箱</b><span>' + drafts.length + ' 份</span></div>' +
        '<div class="wk-list">' + drafts.map(function (d) {
          return '<div class="wk-inst-row">' +
            '<button type="button" class="wk-card-hit" data-ph-act="' + ctx.act('editdraft', d.id) + '">' +
              renderThumb(d) +
              '<div class="wk-inst-main">' +
                '<div class="wk-card-top"><span class="wk-tag wk-type">' + esc(TYPE_LABEL[d.type] || d.type) + '</span><strong>' + esc(d.title) + '</strong></div>' +
                '<small>' + esc(d.id) + ' · 点按继续编辑、导出或发布</small>' +
              '</div>' +
            '</button>' +
            '<button type="button" class="wk-quick-btn" data-ph-act="' + ctx.act('exportpkg', d.id) + '">导出</button>' +
            '<button type="button" class="wk-icon-del" data-ph-act="' + ctx.act('deldraft', d.id) + '" aria-label="删除草稿">' + TW.ui.glyph('trash') + '</button>' +
          '</div>';
        }).join('') + '</div>' +
      '</section>'
    ) : '';

    var mineHtml = '';
    if (logged) {
      mineHtml = '<section class="wk-sec">' +
        '<div class="wk-sec-head"><b>我的云端发布</b><span>' + myList.length + ' 项</span></div>' +
        (st.loadingMine ? TW.ui.pending('正在同步我的发布…', '') :
          (!myList.length ? '<p class="wk-muted-box">暂未在云端发布过工坊包。新建后提交审核，通过即进入公开广场。</p>' :
            '<div class="wk-list">' + myList.map(function (m) {
              var stCode = m.reviewStatus || 'pending';
              return '<div class="wk-mine-card">' +
                '<div class="wk-mine-row">' +
                  renderThumb(m) +
                  '<div class="wk-mine-body">' +
                    '<div class="wk-card-top">' +
                      '<span class="wk-tag wk-rev-' + esc(stCode) + '">' + esc(REVIEW_LABEL[stCode] || stCode) + '</span>' +
                      '<span class="wk-tag wk-type">' + esc(TYPE_LABEL[m.type] || m.type) + '</span>' +
                      '<strong>' + esc(m.title) + '</strong>' +
                      '<small class="wk-rev-no">r' + (Number(m.revision) || 1) + '</small>' +
                    '</div>' +
                    (trim(m.rejectionReason) ? '<p class="wk-reject">审核意见：' + esc(trim(m.rejectionReason)) + '</p>' : '') +
                    '<div class="wk-mine-acts">' +
                      '<button type="button" class="wk-mini-act" data-ph-act="' + ctx.act('editcloud', m.id) + '">编辑更新</button>' +
                      '<button type="button" class="wk-mini-act" data-ph-act="' + ctx.act('detail', m.id) + '">预览</button>' +
                      (stCode !== 'withdrawn' ? '<button type="button" class="wk-mini-act wk-danger-txt" data-ph-act="' + ctx.act('askwithdraw', m.id) + '">撤回</button>' : '') +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>';
            }).join('') + '</div>')) +
      '</section>';
    }

    var mineCompHtml = '';
    if (logged) {
      mineCompHtml = '<section class="wk-sec">' +
        '<div class="wk-sec-head"><b>我的云端应用与拓展</b><span>' + myCompList.length + ' 项</span></div>' +
        (st.loadingMine ? TW.ui.pending('正在同步我的组件发布…', '') :
          (!myCompList.length ? '<p class="wk-muted-box">暂未在组件工坊发布过微应用或拓展包。点上方「发布 DIY 应用/拓展」即可打包送审。</p>' :
            '<div class="wk-list">' + myCompList.map(function (m) {
              var stCode = m.reviewStatus || 'pending';
              var isWr = isWardrobeComp(m);
              return '<div class="wk-mine-card">' +
                '<div class="wk-mine-row">' +
                  '<span class="wk-thumb wk-comp-thumb">' + TW.ui.glyph(isWr ? 'hanger' : 'sparkles') + '</span>' +
                  '<div class="wk-mine-body">' +
                    '<div class="wk-card-top">' +
                      '<span class="wk-tag wk-rev-' + esc(stCode) + '">' + esc(REVIEW_LABEL[stCode] || stCode) + '</span>' +
                      (isWr ? '<span class="wk-tag wk-comp-tag">衣柜服饰</span>' : '') +
                      '<span class="wk-tag wk-comp-tag">v' + esc(m.version || '1.0.0') + '</span>' +
                      '<strong>' + esc(m.title) + '</strong>' +
                      '<small class="wk-rev-no">r' + (Number(m.revision) || 1) + '</small>' +
                    '</div>' +
                    (trim(m.rejectionReason) ? '<p class="wk-reject">审核意见：' + esc(trim(m.rejectionReason)) + '</p>' : '') +
                    '<div class="wk-mine-acts">' +
                      '<button type="button" class="wk-mini-act" data-ph-act="' + ctx.act('editcloudcomp', m.id) + '">更新版本</button>' +
                      '<button type="button" class="wk-mini-act" data-ph-act="' + ctx.act('compdetail', m.id) + '">预览</button>' +
                      (stCode !== 'withdrawn' ? '<button type="button" class="wk-mini-act wk-danger-txt" data-ph-act="' + ctx.act('askwithdrawcomp', m.id) + '">撤回</button>' : '') +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>';
            }).join('') + '</div>')) +
      '</section>';
    }

    return workCard + draftHtml + mineCompHtml + mineHtml;
  }

  /* ---- 手机屏幕内大图查看器（立绘 / 头像原图灯箱） ---- */
  function renderLightbox(ctx) {
    if (!st.zoom) return '';
    var pkg = detailCache[st.zoom.pkgId] || catalog.find(function (x) { return x.id === st.zoom.pkgId; });
    if (!pkg) { st.zoom = null; return ''; }
    var m = pkgMedia(pkg);
    if (!m.slots.length) { st.zoom = null; return ''; }
    var cur = m.slots.find(function (s) { return s.key === st.zoom.slot; }) || m.slots[0];
    return '<div class="wk-lightbox" role="dialog" aria-modal="true" aria-label="角色原图预览" data-tw-esc="' + esc(ctx.act('closezoom')) + '">' +
      '<div class="wk-lb-backdrop" data-ph-act="' + esc(ctx.act('closezoom')) + '"></div>' +
      '<div class="wk-lb-top">' +
        '<span><b>' + esc(pkg.title) + '</b> · ' + esc(cur.label) + '</span>' +
        TW.ui.iconBtn('close', '关闭大图', ctx.act('closezoom')) +
      '</div>' +
      '<div class="wk-lb-stage" data-ph-act="' + esc(ctx.act('closezoom')) + '">' +
        '<img class="wk-lb-img" src="' + esc(cur.url) + '" alt="' + esc(pkg.title + ' ' + cur.label) + '">' +
      '</div>' +
      (m.slots.length > 1 ? (
        '<div class="wk-lb-tabs">' +
          m.slots.map(function (s) {
            return '<button type="button" class="wk-pill" aria-pressed="' + String(s.key === cur.key) + '" data-ph-act="' + ctx.act('zoomslot', s.key) + '">' + esc(s.label) + '</button>';
          }).join('') +
        '</div>'
      ) : '') +
    '</div>';
  }

  /* ---- 底部浮层面板（详情 / 新建编辑 / 导入 JSON / 二次确认） ---- */
  function renderSheet(ctx) {
    if (!st.sheet) return '';
    var k = st.sheet.kind;

    if (k === 'delinst') {
      var s = loadStore(), hit = s && s.items.find(function (x) { return x.key === st.sheet.key; });
      if (!hit) { st.sheet = null; return ''; }
      return TW.ui.sheet('移除本局工坊包', [
        { icon: 'trash', label: '确认移除「' + hit.pkg.title + '」', desc: '同时从本聊天世界书中清理对应条目，不影响其他聊天存档', act: ctx.act('delinstok', hit.key), tone: 'danger' }
      ], ctx.act('closesheet'));
    }

    if (k === 'withdraw') {
      var m = myList.find(function (x) { return x.id === st.sheet.id; });
      if (!m) { st.sheet = null; return ''; }
      return TW.ui.sheet('撤回云端工坊包', [
        { icon: 'trash', label: '确认从公开广场撤回「' + m.title + '」', desc: '撤回后不再对其他玩家展示（r' + (Number(m.revision) || 1) + '），已下载的本地副本不受影响', act: ctx.act('withdrawok', m.id), tone: 'danger' }
      ], ctx.act('closesheet'));
    }

    if (k === 'jsonin') {
      var jHtml = '<div class="wk-form">' +
        '<label class="wk-field"><span>粘贴工坊包 JSON</span><textarea rows="6" data-tw-f="wk-json" placeholder=\'{"id":"my-factor-01","type":"world_factor","title":"示例因子",...}\'>' + esc(st.jsonText) + '</textarea></label>' +
        (st.formErr ? '<p class="wk-err" role="alert">' + esc(st.formErr) + '</p>' : '') +
        '<div class="wk-row-btns">' +
          TW.ui.btn('校验并装入本局', ctx.act('submitjson'), 'filled', 'check') +
        '</div>' +
      '</div>';
      return TW.ui.sheet('粘贴导入工坊包', [{ html: jHtml }], ctx.act('closesheet'), '通过契约校验后自动装入本聊天并同步世界书，禁止内嵌 base64 图片。');
    }

    if (k === 'detail') {
      if (st.sheet.loading) {
        return TW.ui.sheet('工坊包详情', [{ html: '<div class="wk-form">' + TW.ui.pending('正在从云端拉取完整包内容…', '') + '</div>' }], ctx.act('closesheet'));
      }
      var pkg = detailCache[st.sheet.id];
      if (!pkg) {
        return TW.ui.sheet('工坊包详情', [{ html: '<p class="wk-err">' + esc(st.formErr || '未能读取该工坊包详情') + '</p>' }], ctx.act('closesheet'));
      }
      var store = loadStore();
      var instItem = store && store.items.find(function (x) { return x.key === itemKey(pkg); });
      var votes = obj(pkg.votes);
      var myVote = trim(pkg.myVote);
      var medInfo = pkgMedia(pkg);
      var avatarUrl = medInfo.avatar || medInfo.thumb;
      var curSlotKey = st.sheet.slot || (medInfo.slots[0] && medInfo.slots[0].key) || '';
      var curSlot = medInfo.slots.find(function (sl) { return sl.key === curSlotKey; }) || medInfo.slots[0] || null;
      var previewBody = pkgToWorldbookBody(pkg);

      var galleryHtml = '';
      if (medInfo.hasPortrait && curSlot) {
        galleryHtml = '<div class="wk-gallery">' +
          '<div class="wk-gallery-head">' +
            '<div class="wk-pills">' +
              medInfo.slots.map(function (sl) {
                return '<button type="button" class="wk-pill" aria-pressed="' + String(sl.key === curSlot.key) + '" data-ph-act="' + ctx.act('detailslot', sl.key) + '">' + esc(sl.label) + '</button>';
              }).join('') +
            '</div>' +
            '<button type="button" class="wk-zoom-hint" data-ph-act="' + ctx.act('openzoom', curSlot.key) + '">放大看原图</button>' +
          '</div>' +
          '<button type="button" class="wk-gallery-stage" data-ph-act="' + ctx.act('openzoom', curSlot.key) + '" aria-label="点击放大查看立绘">' +
            '<img src="' + esc(curSlot.url) + '" alt="' + esc(pkg.title + ' ' + curSlot.label) + '" onerror="this.closest(\'.wk-gallery\').hidden=true">' +
          '</button>' +
        '</div>';
      }

      var dHtml = '<div class="wk-detail">' +
        '<div class="wk-detail-head">' +
          (avatarUrl ? (
            '<button type="button" class="wk-detail-avbtn" data-ph-act="' + ctx.act('openzoom', medInfo.avatar ? 'avatar' : (curSlot ? curSlot.key : 'normal')) + '" title="点击放大查看">' +
              '<img class="wk-detail-av" src="' + esc(avatarUrl) + '" alt="" onerror="this.parentNode.hidden=true">' +
            '</button>'
          ) : '') +
          '<div class="wk-detail-meta">' +
            '<div class="wk-card-top">' +
              '<span class="wk-tag wk-type">' + esc(TYPE_LABEL[pkg.type] || pkg.type) + '</span>' +
              '<span class="wk-tag wk-scope">' + esc(SCOPE_LABEL[pkg.cardScope] || pkg.cardScope) + '</span>' +
              '<span class="wk-tag">' + esc(RATING_LABEL[pkg.rating] || pkg.rating) + '</span>' +
            '</div>' +
            '<b>' + esc(pkg.title) + '</b>' +
            '<small>@' + esc(pkg.authorName || '匿名') + ' · v' + esc(pkg.packageVersion || '1.0.0') + ' · ID: ' + esc(pkg.id) + '</small>' +
          '</div>' +
        '</div>' +
        (arr(pkg.tags).length ? '<div class="wk-tags-line">' + arr(pkg.tags).map(function (tg) { return '<span>#' + esc(tg) + '</span>'; }).join('') + '</div>' : '') +
        galleryHtml +
        '<pre class="wk-preview-box">' + esc(previewBody) + '</pre>' +
        (st.formErr ? (
          '<div class="wk-err-row"><p class="wk-err">' + esc(st.formErr) + '</p>' +
            (!authState.loggedIn && st.needLoginHint ? '<button type="button" class="wk-dc-btn wk-dc-fill" data-ph-act="' + ctx.act('login') + '">Discord 登录</button>' : '') +
          '</div>'
        ) : '') +
        '<div class="wk-vote-bar">' +
          '<div class="wk-votes">' +
            '<button type="button" class="wk-vote-btn' + (myVote === 'up' ? ' wk-voted' : '') + '" data-ph-act="' + ctx.act('vote', pkg.id, myVote === 'up' ? 'none' : 'up') + '">👍 ' + (Number(votes.up) || 0) + '</button>' +
            '<button type="button" class="wk-vote-btn' + (myVote === 'down' ? ' wk-voted' : '') + '" data-ph-act="' + ctx.act('vote', pkg.id, myVote === 'down' ? 'none' : 'down') + '">👎 ' + (Number(votes.down) || 0) + '</button>' +
          '</div>' +
          '<div class="wk-vote-right">' +
            '<button type="button" class="wk-mini-act" data-ph-act="' + ctx.act('forkdraft', pkg.id) + '">存为草稿</button>' +
            '<button type="button" class="wk-mini-act" data-ph-act="' + ctx.act('exportpkg', pkg.id) + '">导出 JSON</button>' +
          '</div>' +
        '</div>' +
        '<div class="wk-row-btns">' +
          TW.ui.btn(instItem ? '更新本局副本' : (pkg.type === 'user_identity' ? '收入本局参考' : '安装并启用到本局'), ctx.act('installdetail', pkg.id), 'filled', 'check') +
          (instItem ? TW.ui.btn('从本局移除', ctx.act('askdelinst', instItem.key), 'danger', 'trash') : '') +
        '</div>' +
      '</div>';
      return TW.ui.sheet('工坊包详情', [{ html: dHtml }], ctx.act('closesheet'));
    }

    if (k === 'form' && st.form) {
      var f = st.form;
      var scouts = f.type === 'character' ? scoutCharacters() : [];
      var scoutRow = scouts.length ? (
        '<div class="wk-scout-pick"><span>从星探填入：</span>' +
          scouts.slice(0, 6).map(function (c) {
            return '<button type="button" class="wk-pill" data-ph-act="' + ctx.act('fillscout', c.id) + '">' + esc(c.name) + '</button>';
          }).join('') +
        '</div>'
      ) : '';

      var typeFields = '';
      if (f.type === 'character') {
        var la = obj(f.localAssets), ln = obj(f.localNames);
        var charSlotDefs = [
          ['avatar', '头像', 'wk-cav', 'charAvatar'],
          ['portraitNormal', '常服立绘', 'wk-cpt-n', 'charPtNormal'],
          ['portraitNude', '裸体立绘', 'wk-cpt-u', 'charPtNude'],
          ['portraitAftermath', '事后立绘', 'wk-cpt-a', 'charPtAftermath']
        ];
        var mediaGridHtml = '<div class="wk-media-grid">' + charSlotDefs.map(function (sd) {
          var sk = sd[0], sLabel = sd[1], df = sd[2], uf = sd[3];
          var prevSrc = la[sk] || safeHttpUrl(f[uf]);
          return '<div class="wk-media-cell">' +
            '<div class="wk-media-head">' +
              '<span>' + esc(sLabel) + '</span>' +
              '<div class="wk-media-btns">' +
                (la[sk] ? '<button type="button" class="wk-pick-clr" data-ph-act="' + ctx.act('clearcimg', sk) + '">清除</button>' : '') +
                '<label class="wk-pick-img">选图<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-wk-cimg="' + sk + '"></label>' +
              '</div>' +
            '</div>' +
            '<div class="wk-media-row">' +
              (prevSrc ? '<img class="wk-mini-pv" src="' + esc(prevSrc) + '" alt="" onerror="this.hidden=true">' : '<span class="wk-mini-pv wk-pv-empty">+</span>') +
              '<input type="url" data-tw-f="' + df + '" value="' + esc(f[uf]) + '" placeholder="' + esc(la[sk] ? ('本地：' + (ln[sk] || '已选图片')) : 'https:// 图床或点选图') + '">' +
            '</div>' +
          '</div>';
        }).join('') + '</div>';

        typeFields = scoutRow +
          '<div class="wk-2col">' +
            '<label class="wk-field"><span>角色姓名 <i>必填</i></span><input type="text" data-tw-f="wk-cname" value="' + esc(f.charName) + '" placeholder="例如：沈砚"></label>' +
            '<label class="wk-field"><span>身份定位</span><input type="text" data-tw-f="wk-crole" value="' + esc(f.charRole) + '" placeholder="例如：港口修表匠"></label>' +
          '</div>' +
          mediaGridHtml +
          '<label class="wk-field"><span>外貌特征</span><textarea rows="2" data-tw-f="wk-capp" placeholder="体型、衣着、辨识特征…">' + esc(f.charAppearance) + '</textarea></label>' +
          '<label class="wk-field"><span>性格与语言风格 <i>建议详写</i></span><textarea rows="3" data-tw-f="wk-cpers" placeholder="性格特质、口吻、行为边界…">' + esc(f.charPersonality) + '</textarea></label>';
      } else if (f.type === 'user_identity') {
        typeFields = '<div class="wk-2col">' +
            '<label class="wk-field"><span>身份头衔</span><input type="text" data-tw-f="wk-idrole" value="' + esc(f.idRole) + '" placeholder="例如：远航记录员"></label>' +
            '<label class="wk-field"><span>他人对玩家称呼</span><input type="text" data-tw-f="wk-idcall" value="' + esc(f.idCallname) + '" placeholder="例如：记录员"></label>' +
          '</div>' +
          '<label class="wk-field"><span>背景、外貌与特长设定 <i>必填</i></span><textarea rows="3" data-tw-f="wk-idbg" placeholder="身份来历、随身特长…">' + esc(f.idBg) + '</textarea></label>';
      } else {
        typeFields = '<label class="wk-field"><span>' + (f.type === 'world_factor' ? '世界因子设定正文' : '扩展世界书条目正文') + ' <i>必填，≤16KB</i></span><textarea rows="3" data-tw-f="wk-content" placeholder="写入世界书的具体规则或背景设定（可用 {{player}} 代指玩家）…">' + esc(f.content) + '</textarea></label>';
      }

      var fHtml = '<div class="wk-form">' +
        '<div class="wk-pills">' +
          TYPES.map(function (tp) {
            return '<button type="button" class="wk-pill" aria-pressed="' + String(f.type === tp[0]) + '"' + (f.editingCloud ? ' disabled' : ' data-ph-act="' + ctx.act('formtype', tp[0]) + '"') + '>' + esc(tp[1]) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="wk-2col">' +
          '<label class="wk-field"><span>适用分区</span><div class="wk-pills">' +
            SCOPES.map(function (sc) {
              return '<button type="button" class="wk-pill" aria-pressed="' + String(f.cardScope === sc[0]) + '"' + (f.editingCloud ? ' disabled' : ' data-ph-act="' + ctx.act('formscope', sc[0]) + '"') + '>' + esc(sc[1]) + '</button>';
            }).join('') +
          '</div></label>' +
          '<label class="wk-field"><span>内容分级</span><div class="wk-pills">' +
            [['general', '全年龄'], ['mature', '成人'], ['restricted', '限制']].map(function (rt) {
              return '<button type="button" class="wk-pill" aria-pressed="' + String(f.rating === rt[0]) + '" data-ph-act="' + ctx.act('formrating', rt[0]) + '">' + esc(rt[1]) + '</button>';
            }).join('') +
          '</div></label>' +
        '</div>' +
        '<div class="wk-2col">' +
          '<label class="wk-field"><span>标题 <i>必填</i></span><input type="text" data-tw-f="wk-title" value="' + esc(f.title) + '" placeholder="工坊包显示标题"></label>' +
          '<label class="wk-field"><span>署名</span><input type="text" data-tw-f="wk-author" value="' + esc(f.authorName) + '" placeholder="留空为 anonymous"></label>' +
        '</div>' +
        '<div class="wk-2col">' +
          '<label class="wk-field"><span>包唯一 ID</span><input type="text" data-tw-f="wk-id" value="' + esc(f.id) + '"' + (f.editingCloud ? ' readonly' : '') + '></label>' +
          '<label class="wk-field"><span>标签 <i>逗号分隔</i></span><input type="text" data-tw-f="wk-tags" value="' + esc(f.tags) + '" placeholder="科幻, 搭档"></label>' +
        '</div>' +
        '<label class="wk-field"><span>一句话简介</span><input type="text" data-tw-f="wk-sum" value="' + esc(f.summary) + '" placeholder="在广场列表中展示的简短说明"></label>' +
        typeFields +
        (loginPoll && st.loginStatus ? (
          '<div class="wk-err-row">' +
            '<p class="wk-dc-txt"><span class="tw-spin"></span>' + esc(st.loginStatus) + '</p>' +
            '<div class="wk-dc-acts">' +
              (st.loginUrl ? '<a class="wk-dc-btn wk-dc-fill" href="' + esc(st.loginUrl) + '" target="_blank" rel="noopener noreferrer">打开授权页</a>' : '') +
              '<button type="button" class="wk-dc-btn" data-ph-act="' + ctx.act('cancellogin') + '">取消</button>' +
            '</div>' +
          '</div>'
        ) : st.formErr ? (
          '<div class="wk-err-row"><p class="wk-err" role="alert">' + esc(st.formErr) + '</p>' +
            (!authState.loggedIn && st.needLoginHint ? '<button type="button" class="wk-dc-btn wk-dc-fill" data-ph-act="' + ctx.act('login') + '">Discord 登录</button>' : '') +
          '</div>'
        ) : '') +
        '<div class="wk-row-btns">' +
          TW.ui.btn('存草稿并装入本局', ctx.act('savedraft'), 'tonal', 'download') +
          TW.ui.btn(f.editingCloud ? ('提交云端更新 r' + f.revision) : '提交云端审核', ctx.act('publishcloud'), 'filled', 'send', { disabled: !!st.busyText }) +
        '</div>' +
      '</div>';
      return TW.ui.sheet(f.editingCloud ? '更新云端工坊包' : '新建 / 编辑工坊包', [{ html: fHtml }], ctx.act('closesheet'), '提交云端需先登录 Discord 并通过社区成员校验；本地选图发布时将自动上传至云端角色图库。');
    }

    if (k === 'withdrawcomp') {
      var mc = myCompList.find(function (x) { return x.id === st.sheet.id; });
      if (!mc) { st.sheet = null; return ''; }
      return TW.ui.sheet('撤回云端应用/拓展包', [
        { icon: 'trash', label: '确认撤回「' + mc.title + '」', desc: '从云端组件工坊下架（v' + esc(mc.version || '1.0.0') + ' · r' + (Number(mc.revision) || 1) + '），已装到本机的本地副本不受影响', act: ctx.act('withdrawcompok', mc.id), tone: 'danger' }
      ], ctx.act('closesheet'));
    }

    if (k === 'pubprofile') {
      var pHtml = '<div class="wk-form">' +
        '<p class="wk-note-box">云端组件工坊上传前需要设置一个<b>公开作者名片</b>（仅公开展示你自填的署名，绝不泄露 Discord 账号隐私）。</p>' +
        '<label class="wk-field"><span>公开作者署名 <i>2~40 字符</i></span><input type="text" data-tw-f="wk-prof-name" value="' + esc(st.profileDraft) + '" placeholder="例如：星海工匠"></label>' +
        (st.formErr ? '<p class="wk-err" role="alert">' + esc(st.formErr) + '</p>' : '') +
        '<div class="wk-row-btns">' +
          TW.ui.btn('保存公开名片', ctx.act('saveprofile'), 'filled', 'check', { disabled: !!st.busyText }) +
        '</div>' +
      '</div>';
      return TW.ui.sheet('设置公开作者名片', [{ html: pHtml }], ctx.act('closesheet'));
    }

    if (k === 'compdetail') {
      if (st.sheet.loading) {
        return TW.ui.sheet('应用与拓展 · 权限审查', [{ html: '<div class="wk-form">' + TW.ui.pending('正在拉取组件包与权限清单…', '') + '</div>' }], ctx.act('closesheet'));
      }
      var cp = compDetailCache[st.sheet.id];
      if (!cp) {
        return TW.ui.sheet('应用与拓展 · 权限审查', [{ html: '<p class="wk-err">' + esc(st.formErr || '未能读取该组件包详情') + '</p>' }], ctx.act('closesheet'));
      }
      var wrRep = inspectWardrobeComponentPackage(cp);
      if (wrRep) {
        var ownerList = typeof TW.wardrobeOwners === 'function' ? TW.wardrobeOwners() : ['玩家'];
        if (ownerList.indexOf(st.wardrobeOwner) < 0) st.wardrobeOwner = ownerList[0] || '玩家';
        var galHtml = wrRep.images.length ? (
          '<div class="wk-audit-box">' +
            '<div class="wk-audit-hd"><b>附带配图预览</b><span>' + wrRep.images.length + ' 张（安装时自动存入本机相册「衣柜」分类）</span></div>' +
            '<div class="wk-wr-gallery">' + wrRep.images.map(function (im) {
              return '<figure class="wk-wr-fig"><img src="' + esc(im.src) + '" alt="' + esc(im.label) + '"><figcaption>' + esc(im.label) + '</figcaption></figure>';
            }).join('') + '</div>' +
          '</div>'
        ) : '';
        var setLines = wrRep.sets.map(function (s) {
          var itemNames = [];
          var inSlots = obj(s.slots), inText = obj(s.text);
          ['上装', '下装', '内衣', '内裤', '袜子', '鞋子', '配饰'].forEach(function (sl) {
            var k = inSlots[sl];
            var found = k ? wrRep.items.find(function (x) { return x.key === k; }) : null;
            var v = found ? found.name : trim(inText[sl]);
            if (v) itemNames.push(sl + '：' + v);
          });
          return '<li><b>套装「' + esc(s.name) + '」</b>' + (itemNames.length ? ('：' + esc(itemNames.join(' / '))) : '') + (s.note ? ('（' + esc(s.note) + '）') : '') + '</li>';
        });
        var itemLines = wrRep.items.slice(0, 24).map(function (it) {
          return '<li>[' + esc(it.slot) + '] <b>' + esc(it.name) + '</b>' + (it.color ? (' · ' + esc(it.color)) : '') + (it.desc ? (' — ' + esc(it.desc)) : '') + '</li>';
        });
        var wrHtml = '<div class="wk-detail">' +
          '<div class="wk-detail-head">' +
            (wrRep.coverSrc
              ? '<span class="wk-thumb"><img src="' + esc(wrRep.coverSrc) + '" alt=""></span>'
              : '<span class="wk-thumb wk-comp-thumb">' + TW.ui.glyph('hanger') + '</span>') +
            '<div class="wk-detail-meta">' +
              '<div class="wk-card-top">' +
                '<span class="wk-tag wk-comp-tag">衣柜服饰</span>' +
                '<span class="wk-tag">v' + esc(wrRep.version) + '</span>' +
                '<span class="wk-tag">' + esc(wrRep.license) + '</span>' +
              '</div>' +
              '<b>' + esc(wrRep.title) + '</b>' +
              '<small>@' + esc(wrRep.authorName) + ' · ' + wrRep.sets.length + ' 套 / ' + wrRep.items.length + ' 件 / ' + wrRep.images.length + ' 图</small>' +
            '</div>' +
          '</div>' +
          (wrRep.summary ? '<p class="wk-comp-sum">' + esc(wrRep.summary) + '</p>' : '') +
          galHtml +
          '<div class="wk-audit-box">' +
            '<div class="wk-audit-hd"><b>服饰内容清单</b><span>纯衣柜数据，零脚本、零敏感权限</span></div>' +
            '<ul class="wk-audit-list">' + setLines.concat(itemLines).join('') + (wrRep.items.length > 24 ? ('<li>…以及另外 ' + (wrRep.items.length - 24) + ' 件单品</li>') : '') + '</ul>' +
          '</div>' +
          '<div class="wk-field"><span>导入到哪位人物的衣柜</span><div class="wk-pills">' +
            ownerList.map(function (ow) {
              return '<button type="button" class="wk-pill" aria-pressed="' + String(st.wardrobeOwner === ow) + '" data-ph-act="' + ctx.act('wrowner', ow) + '">' + esc(ow) + '</button>';
            }).join('') +
          '</div></div>' +
          (st.formErr ? '<p class="wk-err" role="alert">' + esc(st.formErr) + '</p>' : '') +
          '<div class="wk-row-btns">' +
            TW.ui.btn('装入「' + st.wardrobeOwner + '」衣柜' + (wrRep.images.length ? '（含图）' : ''), ctx.act('installwardrobe', cp.id), 'filled', 'check', { disabled: !!st.busyText }) +
            TW.ui.btn('导出服饰包 JSON', ctx.act('exportcomp', cp.id), 'tonal', 'download') +
          '</div>' +
        '</div>';
        return TW.ui.sheet('衣柜服饰包 · 预览与安装', [{ html: wrHtml }], ctx.act('closesheet'), '仅写入当前聊天衣柜与本机相册「衣柜」分类，绝不改动原角色卡或剧情变量。');
      }
      var rep = TW.diy && TW.diy.inspectComponentPackage ? TW.diy.inspectComponentPackage(cp) : null;
      var riskMap = { low: ['低风险', 'wk-risk-low'], med: ['中风险', 'wk-risk-med'], high: ['高风险', 'wk-risk-high'] };
      var permRows = [];
      if (rep && rep.apps.length) {
        rep.apps.forEach(function (ar) {
          ar.requestedPerms.forEach(function (pr) {
            if (!permRows.some(function (x) { return x.key === pr.key; })) permRows.push(pr);
          });
        });
      }
      var scopeLines = [];
      if (rep) {
        rep.apps.forEach(function (ar) {
          scopeLines.push('<li><b>桌面微应用：</b>' + esc(ar.name) + '（' + esc(ar.engineLabel) + (ar.existsLocally ? ' · 将覆盖更新本地 v' + ar.localVersion : ' · 全新安装') + '）</li>');
        });
        rep.mods.forEach(function (mr) {
          scopeLines.push('<li><b>原生内容拓展：</b>' + esc(mr.kindLabel) + '「' + esc(mr.name) + '」（目标：' + esc(mr.targetApp || '通用') + (mr.existsLocally ? ' · 覆盖更新' : ' · 无损挂载') + '）</li>');
        });
      }
      var cdHtml = '<div class="wk-detail">' +
        '<div class="wk-detail-head">' +
          '<span class="wk-thumb wk-comp-thumb">' + TW.ui.glyph(rep && rep.mods.length && !rep.apps.length ? 'tools' : 'sparkles') + '</span>' +
          '<div class="wk-detail-meta">' +
            '<div class="wk-card-top">' +
              '<span class="wk-tag wk-comp-tag">组件工坊</span>' +
              '<span class="wk-tag">v' + esc(cp.version || '1.0.0') + '</span>' +
              '<span class="wk-tag">' + esc(cp.license || 'MIT') + '</span>' +
            '</div>' +
            '<b>' + esc(cp.title) + '</b>' +
            '<small>@' + esc(cp.authorName || '匿名') + ' · ID: ' + esc(cp.id) + '</small>' +
          '</div>' +
        '</div>' +
        (cp.summary ? '<p class="wk-comp-sum">' + esc(cp.summary) + '</p>' : '') +
        '<div class="wk-audit-box">' +
          '<div class="wk-audit-hd"><b>改动范围审查</b><span>' + esc(rep ? rep.scopeSummary : '') + '</span></div>' +
          (scopeLines.length ? '<ul class="wk-audit-list">' + scopeLines.join('') + '</ul>' : '<p class="wk-audit-empty">非 UniPhone DIY 载荷，仅支持查看文件清单或导出 JSON。</p>') +
        '</div>' +
        '<div class="wk-audit-box">' +
          '<div class="wk-audit-hd"><b>权限清单审查</b><span>' + (permRows.length ? ('共申报 ' + permRows.length + ' 项权限' + (rep && rep.highRiskPerms.length ? '（含高风险项）' : '')) : '零敏感权限') + '</span></div>' +
          (permRows.length ? '<div class="wk-perm-list">' + permRows.map(function (pr) {
            var rm = riskMap[pr.risk] || riskMap.low;
            var on = !!st.compGrants[pr.key];
            return '<button type="button" class="wk-perm-row' + (on ? ' is-on' : '') + '" data-ph-act="' + ctx.act('togglecompperm', pr.key) + '">' +
              '<span class="wk-perm-chk">' + (on ? '☑' : '☐') + '</span>' +
              '<span class="wk-perm-body"><b>' + esc(pr.label) + ' <em class="wk-risk ' + rm[1] + '">' + rm[0] + '</em></b><small>' + esc(pr.desc) + '</small></span>' +
            '</button>';
          }).join('') + '</div>' : '<p class="wk-audit-empty">此作品无需读写存档变量、钱包扣款或 AI 调用权限，可放心安装。</p>') +
        '</div>' +
        (rep && rep.files.length ? (
          '<div class="wk-files-line"><span>包含文件：</span>' +
            rep.files.map(function (fl) { return '<code>' + esc(fl.path) + ' (' + Math.max(1, Math.round(fl.bytes / 102.4) / 10) + 'KB)</code>'; }).join('') +
          '</div>'
        ) : '') +
        (st.formErr ? '<p class="wk-err" role="alert">' + esc(st.formErr) + '</p>' : '') +
        '<div class="wk-row-btns">' +
          (rep && rep.isUniPhoneDiy ? TW.ui.btn('确认审查并安装到 DIY 工坊', ctx.act('installcomp', cp.id), 'filled', 'check') : '') +
          TW.ui.btn('导出组件 JSON', ctx.act('exportcomp', cp.id), 'tonal', 'download') +
        '</div>' +
      '</div>';
      return TW.ui.sheet('安装前权限与范围审查', [{ html: cdHtml }], ctx.act('closesheet'), '云端组件包均经独立队列审核且服务端不执行上传脚本；沙盒微应用在零同源隔离环境中运行。');
    }

    if (k === 'compform' && st.compForm) {
      var cf = st.compForm;
      var isWrForm = cf.kind === 'wardrobe';
      var D = TW.diy;
      var myApps = D ? D.listApps() : [];
      var myMods = D ? D.listMods() : [];
      var curList = cf.kind === 'mod' ? myMods : myApps;
      var previewInfo = '';
      var previewErr = '';
      if (isWrForm) {
        try {
          var wBuilt = buildWardrobeComponentPackage(Object.assign({}, cf, {
            id: cf.id || 'uniphone-wardrobe-preview',
            title: cf.title || '预览',
            summary: cf.summary || '预览简介',
            version: cf.version || '1.0.0',
            authorName: cf.authorName || 'preview',
            license: cf.license || 'CC-BY-4.0'
          }));
          previewInfo = '已通过组件工坊契约校验 · ' + wBuilt.stats.setCount + ' 套套装 / ' + wBuilt.stats.itemCount + ' 件单品 / ' + wBuilt.stats.imageCount + ' 张配图 · ' +
            (Math.round(wBuilt.stats.totalFileBytes / 102.4) / 10) + ' KB / 1024 KB' +
            (cf.wardrobeDraft && cf.wardrobeDraft.skippedImages ? ('（另有 ' + cf.wardrobeDraft.skippedImages + ' 张超限图已跳过）') : '');
        } catch (wpe) {
          previewErr = wpe && wpe.message ? wpe.message : String(wpe);
        }
      } else if (D && cf.itemId) {
        try {
          var built = D.buildComponentPackage({
            kind: cf.kind,
            itemId: cf.itemId,
            id: cf.id || 'uniphone-diy-preview',
            title: cf.title || '预览',
            summary: cf.summary || '预览简介',
            version: cf.version || '1.0.0',
            authorName: cf.authorName || 'preview',
            tags: cf.tags,
            license: cf.license || 'MIT'
          });
          previewInfo = '已自动脱敏校验 · ' + built.stats.fileCount + ' 个文件 · ' + (Math.round(built.stats.totalFileBytes / 102.4) / 10) + ' KB / 1024 KB' +
            (built.stats.strippedSecrets || built.stats.strippedImages ? ('（已剥离密钥 ' + built.stats.strippedSecrets + ' / 超限大图 ' + built.stats.strippedImages + '）') : '');
        } catch (pe) {
          previewErr = pe && pe.message ? pe.message : String(pe);
        }
      }

      var wrFormTop = '';
      if (isWrForm) {
        var wd = obj(cf.wardrobeDraft), wPack = obj(wd.pack), wImgs = arr(wd.images);
        wrFormTop = '<div class="wk-audit-box">' +
          '<div class="wk-audit-hd"><b>待上传服饰内容</b><span>' + arr(wPack.sets).length + ' 套套装 · ' + arr(wPack.items).length + ' 件单品 · ' + wImgs.length + ' 张配图</span></div>' +
          (wImgs.length ? (
            '<div class="wk-wr-gallery">' + wImgs.map(function (im, idx) {
              return '<figure class="wk-wr-fig"><img src="' + esc(im.dataUrl || im.url) + '" alt="' + esc(im.label || '') + '">' +
                '<figcaption>' + esc(im.label || ('图 ' + (idx + 1))) + '</figcaption>' +
                '<button type="button" class="wk-wr-fig-del" data-ph-act="' + ctx.act('rmwrimg', im.ref) + '" title="移除此配图">×</button></figure>';
            }).join('') + '</div>'
          ) : '<p class="wk-audit-empty">暂未附带配图，可点下方「添加本地配图」补充穿搭图或平铺图（自动压缩适配 1MB 上限）。</p>') +
          '<div class="wk-row-btns">' +
            '<label class="tw-btn tw-btn-tonal wk-file-btn">' + TW.ui.glyph('photo') + '<span>添加本地配图</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-wk-wimg></label>' +
            TW.ui.btn('回衣柜重选服饰', ctx.act('openwardrobeshare'), 'text', 'hanger') +
          '</div>' +
        '</div>';
      }

      var cfHtml = '<div class="wk-form">' +
        (isWrForm ? wrFormTop : (
          '<div class="wk-pills">' +
            '<button type="button" class="wk-pill" aria-pressed="' + String(cf.kind === 'app') + '"' + (cf.editingCloud ? ' disabled' : ' data-ph-act="' + ctx.act('compkind', 'app') + '"') + '>微应用 (' + myApps.length + ')</button>' +
            '<button type="button" class="wk-pill" aria-pressed="' + String(cf.kind === 'mod') + '"' + (cf.editingCloud ? ' disabled' : ' data-ph-act="' + ctx.act('compkind', 'mod') + '"') + '>原生拓展包 (' + myMods.length + ')</button>' +
          '</div>' +
          (curList.length ? (
            '<div class="wk-field"><span>选择本地 DIY 作品</span><div class="wk-pills">' +
              curList.slice(0, 12).map(function (it) {
                return '<button type="button" class="wk-pill" aria-pressed="' + String(cf.itemId === it.id) + '" data-ph-act="' + ctx.act('compitem', it.id) + '">' + esc(it.name) + '</button>';
              }).join('') +
            '</div></div>'
          ) : '<p class="wk-err">本地还没有可发布的' + (cf.kind === 'mod' ? '原生拓展包' : '微应用') + '，请先去「DIY 工坊」创建或安装模板。</p>')
        )) +
        '<div class="wk-2col">' +
          '<label class="wk-field"><span>作品标题 <i>必填</i></span><input type="text" data-tw-f="wk-ctitle" value="' + esc(cf.title) + '" placeholder="公开展示标题"></label>' +
          '<label class="wk-field"><span>语义版本号 <i>如 1.0.0</i></span><input type="text" data-tw-f="wk-cver" value="' + esc(cf.version) + '" placeholder="1.0.0"></label>' +
        '</div>' +
        '<div class="wk-2col">' +
          '<label class="wk-field"><span>组件包 ID <i>小写字母数字</i></span><input type="text" data-tw-f="wk-cid" value="' + esc(cf.id) + '"' + (cf.editingCloud ? ' readonly' : '') + '></label>' +
          '<label class="wk-field"><span>公开作者署名 <i>必填</i></span><input type="text" data-tw-f="wk-cauthor" value="' + esc(cf.authorName) + '" placeholder="展示在广场的署名"></label>' +
        '</div>' +
        '<div class="wk-2col">' +
          '<label class="wk-field"><span>标签 <i>逗号分隔</i></span><input type="text" data-tw-f="wk-ctags" value="' + esc(cf.tags) + '" placeholder="' + (isWrForm ? '衣柜服饰, 学院风, 套装' : '微应用, 效率') + '"></label>' +
          '<label class="wk-field"><span>开源协议</span><input type="text" data-tw-f="wk-clic" value="' + esc(cf.license) + '" placeholder="' + (isWrForm ? 'CC-BY-4.0' : 'MIT') + '"></label>' +
        '</div>' +
        '<label class="wk-field"><span>简介说明 <i>必填</i></span><textarea rows="2" data-tw-f="wk-csum" placeholder="' + (isWrForm ? '说明服装风格、适用场景或搭配建议…' : '说明此作品的用途、挂载位置与主要功能…') + '">' + esc(cf.summary) + '</textarea></label>' +
        (previewInfo ? '<div class="wk-audit-ok">' + esc(previewInfo) + '</div>' : '') +
        (!authState.publisherProfile && authState.loggedIn ? '<div class="wk-note-box">提示：你尚未设置「公开作者名片」，点提交时将自动引导填写公开署名。</div>' : '') +
        (st.formErr || previewErr ? (
          '<div class="wk-err-row"><p class="wk-err" role="alert">' + esc(st.formErr || previewErr) + '</p>' +
            (!authState.loggedIn && st.needLoginHint ? '<button type="button" class="wk-dc-btn wk-dc-fill" data-ph-act="' + ctx.act('login') + '">Discord 登录</button>' : '') +
          '</div>'
        ) : '') +
        '<div class="wk-row-btns">' +
          TW.ui.btn(isWrForm ? '导出离线服饰包 JSON' : '导出合规组件 JSON', ctx.act('exportcompform'), 'tonal', 'download', { disabled: !isWrForm && !cf.itemId }) +
          TW.ui.btn(cf.editingCloud ? ('提交更新 r' + cf.revision) : (isWrForm ? '提交云端工坊审核' : '提交组件工坊审核'), ctx.act('publishcomp'), 'filled', 'send', { disabled: (!isWrForm && !cf.itemId) || !!st.busyText }) +
        '</div>' +
      '</div>';
      return TW.ui.sheet(isWrForm ? '打包上传衣柜服饰到创意工坊' : (cf.editingCloud ? '更新云端 DIY 组件包' : '发布 DIY 应用 / 拓展到云端工坊'), [{ html: cfHtml }], ctx.act('closesheet'), isWrForm ? '将按 rpn-component-package 契约打包 wardrobe.json 与压缩配图，提交云端审核后全网玩家可一键装入衣柜。' : '将自动按 rpn-component-package 契约打包 manifest.json + unidiy.json + README.md，剥离密钥并走独立审核队列。');
    }
    return '';
  }

  /* ---- 注册契约 APP ---- */
  TW.register({
    id: 'work',
    view: function (ctx) {
      ensureScope();
      if (!st.catalogLoaded && !st.loadingCatalog) refreshCatalog(false);
      if (!authState.checked && !authState.checking) refreshAuth(true);

      var tab = Math.max(0, Math.min(2, Number(tabIdx) || 0));
      var store = loadStore();
      var headActs = tab === 0 ? [
        TW.ui.iconBtn('search', st.searchOpen ? '收起搜索' : '搜索工坊包', ctx.act('togglesearch'), (st.searchOpen || st.q) ? { tone: 'primary' } : null),
        TW.ui.iconBtn('refresh', '刷新云端目录', ctx.act('refresh'), st.loadingCatalog ? { disabled: true } : null)
      ] : tab === 1 ? [
        TW.ui.iconBtn('plus', '新建工坊包', ctx.act('opencreate'))
      ] : [
        TW.ui.iconBtn('plus', '新建工坊包', ctx.act('opencreate'))
      ];

      return '<div class="wk-app">' +
        TW.ui.tabHead(['广场', '已装' + (store && store.items.length ? ' ' + store.items.length : ''), '发布'], headActs, ctx.back) +
        renderDcBar(ctx, tab) +
        (st.busyText ? TW.ui.pending(st.busyText, '') : '') +
        TW.ui.status(st.tip, st.bad) +
        (tab === 0 ? viewPlaza(ctx, store) : tab === 1 ? viewInstalled(ctx, store) : viewPublish(ctx, store)) +
      '</div>';
    },

    overlay: function (ctx) { return renderSheet(ctx) + renderLightbox(ctx); },

    back: function (ctx) {
      if (st.zoom) return ctx.act('closezoom');
      if (st.sheet) return ctx.act('closesheet');
      return '';
    },

    actions: {
      togglesearch: function () {
        st.searchOpen = !st.searchOpen;
        if (st.searchOpen) st.focusSearch = true;
        else { st.q = ''; st.typing = null; }
      },
      clearq: function () { st.q = ''; st.typing = null; st.searchOpen = false; },
      refresh: function () { refreshCatalog(true); return false; },
      type: function (ctx, k) { st.typeFilter = k; },
      scope: function (ctx, k) { st.scopeFilter = k; },
      rating: function () { st.ratingFilter = st.ratingFilter === 'general' ? 'all' : 'general'; },

      detail: function (ctx, id) {
        st.formErr = '';
        st.needLoginHint = false;
        st.zoom = null;
        if (detailCache[id] && detailCache[id].payload && Object.keys(detailCache[id].payload).length) {
          st.sheet = { kind: 'detail', id: id, loading: false, slot: '' };
          return;
        }
        st.sheet = { kind: 'detail', id: id, loading: true, slot: '' };
        ensureDetail(id).then(function (full) {
          var cHit = catalog.find(function (x) { return x.id === id; });
          if (cHit && cHit.previewMedia && !full.previewMedia) full.previewMedia = clone(cHit.previewMedia);
          if (st.sheet && st.sheet.kind === 'detail' && st.sheet.id === id) {
            st.sheet.loading = false;
            TW.redraw('work');
          }
        }, function (err) {
          if (st.sheet && st.sheet.kind === 'detail' && st.sheet.id === id) {
            st.sheet.loading = false;
            st.formErr = err.message || '读取详情失败';
            TW.redraw('work');
          }
        });
      },

      detailslot: function (ctx, slotKey) {
        if (st.sheet && st.sheet.kind === 'detail') st.sheet.slot = slotKey;
      },

      openzoom: function (ctx, slotKey) {
        if (st.sheet && st.sheet.kind === 'detail' && st.sheet.id) {
          st.zoom = { pkgId: st.sheet.id, slot: slotKey || st.sheet.slot || 'normal' };
        }
      },
      zoomslot: function (ctx, slotKey) {
        if (st.zoom) st.zoom.slot = slotKey;
      },
      closezoom: function () { st.zoom = null; },

      quickinstall: function (ctx, id) {
        st.busyText = '正在拉取并安装工坊包…';
        TW.redraw('work');
        ensureDetail(id).then(function (pkg) {
          var cHit = catalog.find(function (x) { return x.id === id; });
          if (cHit && cHit.previewMedia && !pkg.previewMedia) pkg.previewMedia = clone(cHit.previewMedia);
          st.busyText = '';
          installIntoChat(pkg);
          TW.redraw('work');
        }, function (err) {
          st.busyText = '';
          setTip(err.message || '安装失败', true);
          TW.redraw('work');
        });
        return false;
      },

      installdetail: function (ctx, id) {
        var pkg = detailCache[id];
        if (!pkg) return;
        try {
          if (installIntoChat(pkg)) { st.sheet = null; st.zoom = null; }
        } catch (e) { st.formErr = e.message || '安装失败'; }
      },

      toggleinst: function (ctx, key) {
        var s = loadStore(); if (!s) return;
        var it = s.items.find(function (x) { return x.key === key; });
        if (!it) return;
        it.enabled = !it.enabled;
        if (saveStore(s)) syncWorldbook((it.enabled ? '已启用：' : '已停用：') + it.pkg.title);
      },

      resyncwb: function () { syncWorldbook('已重新同步本局世界书'); return false; },

      askdelinst: function (ctx, key) { st.zoom = null; st.sheet = { kind: 'delinst', key: key }; },
      delinstok: function (ctx, key) {
        var s = loadStore(); if (!s) { st.sheet = null; return; }
        var hit = s.items.find(function (x) { return x.key === key; });
        s.items = s.items.filter(function (x) { return x.key !== key; });
        st.sheet = null;
        if (saveStore(s)) syncWorldbook('已移除：' + (hit ? hit.pkg.title : '工坊包'));
      },

      openjsonin: function () { st.jsonText = ''; st.formErr = ''; st.zoom = null; st.sheet = { kind: 'jsonin' }; },
      submitjson: function () {
        var raw = trim(st.jsonText);
        if (!raw) { st.formErr = '请先粘贴 JSON 内容'; return; }
        var parsed;
        try { parsed = JSON.parse(raw); } catch (e) { st.formErr = 'JSON 语法有误：' + e.message; return; }
        try {
          var candidate = parsed.package || parsed;
          if (candidate && candidate.format === 'rpn-component-package' && Array.isArray(candidate.files) && candidate.id) {
            compDetailCache[candidate.id] = candidate;
            if (!compCatalog.some(function (x) { return x.id === candidate.id; })) compCatalog = [candidate].concat(compCatalog);
            st.formErr = '';
            st.sheet = { kind: 'compdetail', id: candidate.id, loading: false };
            setTip('已解析本地组件/服饰包「' + (candidate.title || candidate.id) + '」，请确认后安装', false);
            return;
          }
          var pkg = validatePkg(candidate);
          detailCache[pkg.id] = pkg;
          if (installIntoChat(pkg)) st.sheet = null;
        } catch (e) { st.formErr = e.message || '包校验未通过'; }
      },

      openhost: function () {
        try {
          var hw = hostWin();
          if (hw.__phWorkshop && typeof hw.__phWorkshop.open === 'function') hw.__phWorkshop.open();
        } catch (e) { setTip('宿主开局工坊未能打开', true); }
      },

      vote: function (ctx, id, voteVal) {
        if (!authState.loggedIn) {
          st.needLoginHint = true;
          st.formErr = '投票需先验证 Discord 身份：';
          return;
        }
        gwFetch('/api/workshop/packages/' + encodeURIComponent(id) + '/vote', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ vote: voteVal })
        }).then(function (res) {
          var votes = res.votes || { up: Number(res.up) || 0, down: Number(res.down) || 0 };
          var mv = res.myVote !== undefined ? res.myVote : voteVal;
          if (detailCache[id]) { detailCache[id].votes = votes; detailCache[id].myVote = mv; }
          var cHit = catalog.find(function (x) { return x.id === id; });
          if (cHit) { cHit.votes = votes; cHit.myVote = mv; }
          st.formErr = '';
          st.needLoginHint = false;
          TW.redraw('work');
        }, function (err) {
          st.formErr = err.message || '投票未成功';
          TW.redraw('work');
        });
        return false;
      },

      exportpkg: function (ctx, id) {
        var s = loadStore();
        var local = (s && s.drafts.find(function (d) { return d.id === id; })) || detailCache[id];
        if (local && local.payload) {
          if (downloadJson(local.id + '.workshop.json', local)) setTip('已导出：' + local.id + '.workshop.json', false);
          return;
        }
        ensureDetail(id).then(function (full) {
          if (downloadJson(full.id + '.workshop.json', full)) setTip('已导出：' + full.id + '.workshop.json', false);
          TW.redraw('work');
        }, function (err) { setTip(err.message || '导出失败', true); TW.redraw('work'); });
        return false;
      },

      forkdraft: function (ctx, id) {
        var pkg = detailCache[id];
        if (!pkg) return;
        st.zoom = null;
        st.form = newFormFromPkg(pkg, true);
        st.formErr = '';
        st.sheet = { kind: 'form' };
      },

      login: function () { startDiscordLogin(); return false; },
      cancellogin: function () { stopLoginPoll(true); st.loginStatus = ''; st.loginUrl = ''; setTip('已取消登录等待', false); },
      logout: function () {
        stopLoginPoll(true);
        gwFetch('/api/workshop/logout', { method: 'POST' }).catch(function () {}).then(function () {
          setToken('');
          memIdentity = null;
          authState = { checked: true, loggedIn: false, publisherId: '', checking: false };
          myList = [];
          setTip('已退出云端登录', false);
          TW.redraw('work');
        });
        return false;
      },
      refreshmine: function () { refreshMine(false); return false; },

      opencreate: function () {
        st.zoom = null;
        st.form = newFormFromPkg(null, false);
        st.formErr = '';
        st.sheet = { kind: 'form' };
      },
      editdraft: function (ctx, id) {
        var s = loadStore();
        var d = s && s.drafts.find(function (x) { return x.id === id; });
        if (!d) return;
        st.zoom = null;
        st.form = newFormFromPkg(d, false);
        st.form.editingCloud = false;
        st.form.revision = 0;
        st.formErr = '';
        st.sheet = { kind: 'form' };
      },
      deldraft: function (ctx, id) {
        var s = loadStore(); if (!s) return;
        s.drafts = s.drafts.filter(function (x) { return x.id !== id; });
        if (saveStore(s)) setTip('已删除草稿', false);
      },

      editcloud: function (ctx, id) {
        var m = myList.find(function (x) { return x.id === id; });
        if (!m) return;
        st.busyText = '正在读取云端包详情…';
        TW.redraw('work');
        ensureDetail(id).then(function (full) {
          st.busyText = '';
          full.revision = Number(m.revision) || Number(full.revision) || 1;
          if (m.previewMedia && !full.previewMedia) full.previewMedia = clone(m.previewMedia);
          st.zoom = null;
          st.form = newFormFromPkg(full, false);
          st.form.editingCloud = true;
          st.formErr = '';
          st.sheet = { kind: 'form' };
          TW.redraw('work');
        }, function (err) {
          st.busyText = '';
          setTip(err.message || '读取云端包失败', true);
          TW.redraw('work');
        });
        return false;
      },

      formtype: function (ctx, tp) { if (st.form && !st.form.editingCloud && TYPE_LABEL[tp]) { st.form.type = tp; st.formErr = ''; } },
      formscope: function (ctx, sc) { if (st.form && !st.form.editingCloud && SCOPE_LABEL[sc]) { st.form.cardScope = sc; st.formErr = ''; } },
      formrating: function (ctx, rt) { if (st.form && RATING_LABEL[rt]) { st.form.rating = rt; st.formErr = ''; } },
      clearcimg: function (ctx, sk) {
        if (st.form && st.form.localAssets) {
          st.form.localAssets[sk] = '';
          st.form.localNames[sk] = '';
          st.formErr = '';
        }
      },
      fillscout: function (ctx, cid) {
        if (!st.form) return;
        var hit = scoutCharacters().find(function (c) { return c.id === cid; });
        if (!hit) return;
        applyScoutCharToForm(st.form, hit);
        st.formErr = '';
        st.needLoginHint = false;
      },

      savedraft: function () {
        if (!st.form) return;
        var pkg, localCopy = st.form.localAssets ? clone(st.form.localAssets) : null;
        try { pkg = buildPkgFromForm(st.form, false); } catch (e) { st.formErr = e.message || '校验未通过'; return; }
        var s = loadStore(); if (!s) { st.formErr = '本局存储未就绪'; return; }
        var cleanDraft = clone(pkg);
        delete cleanDraft.revision;
        s.drafts = [cleanDraft].concat(s.drafts.filter(function (x) { return x.id !== cleanDraft.id; })).slice(0, 40);
        detailCache[cleanDraft.id] = cleanDraft;
        saveStore(s);
        registerLocalCharAssetsToHost(cleanDraft, localCopy);
        installIntoChat(cleanDraft);
        st.sheet = null;
        st.form = null;
        st.formErr = '';
      },

      publishcloud: function () {
        if (!st.form) return;
        if (!authState.loggedIn) { st.needLoginHint = true; st.formErr = '提交云端需先验证 Discord 身份：'; return; }
        var built;
        try { built = buildPkgFromForm(st.form, true); } catch (e) { st.formErr = e.message || '校验未通过'; return; }
        var pkg = built.pkg, stagedAssets = built.assets || {};
        var hasStaged = pkg.type === 'character' && Object.keys(stagedAssets).length > 0;
        var updating = !!(st.form.editingCloud && st.form.revision >= 1);
        var headers = { 'content-type': 'application/json' };
        if (updating) headers['x-package-revision'] = String(st.form.revision);
        st.busyText = hasStaged ? '正在上传角色配图到云端…' : (updating ? '正在提交云端更新…' : '正在提交云端审核…');
        TW.redraw('work');

        var uploadStep = hasStaged
          ? gwFetch('/api/workshop/uploads/character', {
              method: 'POST',
              timeout: 45000,
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ package: pkg, assets: stagedAssets })
            })
          : Promise.resolve(null);

        uploadStep.then(function (upRes) {
          st.busyText = updating ? '正在提交云端更新…' : '正在提交云端审核…';
          TW.redraw('work');
          var submitBody = (upRes && upRes.uploadId) ? Object.assign({}, pkg, { uploadId: upRes.uploadId }) : pkg;
          return gwFetch('/api/workshop/packages' + (updating ? '/' + encodeURIComponent(pkg.id) : ''), {
            method: updating ? 'PUT' : 'POST',
            headers: headers,
            body: JSON.stringify(submitBody)
          });
        }).then(function (meta) {
          st.busyText = '';
          detailCache[pkg.id] = Object.assign({}, pkg, meta || {});
          st.sheet = null;
          st.form = null;
          st.formErr = '';
          var revStatus = (meta && meta.reviewStatus) || 'pending';
          setTip((updating ? '已更新云端工坊包' : '已提交云端工坊') + '（状态：' + (REVIEW_LABEL[revStatus] || revStatus) + '）', false);
          refreshMine(true);
          TW.redraw('work');
        }, function (err) {
          st.busyText = '';
          st.formErr = err.message || '提交云端失败';
          TW.redraw('work');
        });
        return false;
      },

      askwithdraw: function (ctx, id) { st.zoom = null; st.sheet = { kind: 'withdraw', id: id }; },
      withdrawok: function (ctx, id) {
        var m = myList.find(function (x) { return x.id === id; });
        if (!m || !m.revision) { st.sheet = null; setTip('缺少有效版本号，请先刷新我的发布', true); return; }
        st.busyText = '正在撤回云端工坊包…';
        st.sheet = null;
        TW.redraw('work');
        gwFetch('/api/workshop/packages/' + encodeURIComponent(id), {
          method: 'DELETE',
          headers: { 'x-package-revision': String(m.revision) }
        }).then(function () {
          st.busyText = '';
          catalog = catalog.filter(function (x) { return x.id !== id; });
          setTip('已从公开广场撤回：' + m.title, false);
          refreshMine(true);
          TW.redraw('work');
        }, function (err) {
          st.busyText = '';
          setTip(err.message || '撤回失败', true);
          TW.redraw('work');
        });
        return false;
      },

      closesheet: function () {
        st.zoom = null;
        st.sheet = null;
        st.form = null;
        st.compForm = null;
        st.formErr = '';
        st.needLoginHint = false;
      },

      compdetail: function (ctx, id) {
        st.formErr = '';
        st.needLoginHint = false;
        st.zoom = null;
        var cached = compDetailCache[id];
        if (cached && Array.isArray(cached.files) && cached.files.length) {
          var rep0 = TW.diy && TW.diy.inspectComponentPackage ? TW.diy.inspectComponentPackage(cached) : null;
          st.compGrants = initGrantsForComp(rep0);
          st.sheet = { kind: 'compdetail', id: id, loading: false };
          return;
        }
        st.sheet = { kind: 'compdetail', id: id, loading: true };
        ensureCompDetail(id).then(function (full) {
          var rep1 = TW.diy && TW.diy.inspectComponentPackage ? TW.diy.inspectComponentPackage(full) : null;
          st.compGrants = initGrantsForComp(rep1);
          if (st.sheet && st.sheet.kind === 'compdetail' && st.sheet.id === id) {
            st.sheet.loading = false;
            TW.redraw('work');
          }
        }, function (err) {
          if (st.sheet && st.sheet.kind === 'compdetail' && st.sheet.id === id) {
            st.sheet.loading = false;
            st.formErr = err.message || '读取组件包详情失败';
            TW.redraw('work');
          }
        });
      },

      togglecompperm: function (ctx, permKey) {
        st.compGrants[permKey] = !st.compGrants[permKey];
      },

      installcomp: function (ctx, id) {
        var cp = compDetailCache[id];
        if (!cp || !TW.diy || !TW.diy.installComponentPackage) { st.formErr = 'DIY 引擎或组件包尚未就绪'; return; }
        try {
          var res = TW.diy.installComponentPackage(cp, st.compGrants);
          st.sheet = null;
          st.formErr = '';
          setTip('已安装「' + cp.title + '」（微应用 ' + res.apps + ' 个 · 拓展包 ' + res.mods + ' 个），可在「DIY 工坊」或主屏直接使用', false);
        } catch (err) {
          st.formErr = (err && err.message) || '安装组件包失败';
        }
      },

      exportcomp: function (ctx, id) {
        var cp = compDetailCache[id];
        if (!cp) return;
        downloadJson((cp.id || 'component') + '.component.json', cp);
        setTip('已导出组件包 JSON：' + cp.title, false);
      },

      opencompcreate: function () {
        st.zoom = null;
        st.formErr = '';
        st.needLoginHint = false;
        st.compForm = newCompFormFromDiy('', '', null);
        st.sheet = { kind: 'compform' };
      },

      compkind: function (ctx, kind) {
        if (!st.compForm || st.compForm.editingCloud) return;
        st.compForm = newCompFormFromDiy(kind, '', null);
        st.formErr = '';
      },

      compitem: function (ctx, itemId) {
        if (!st.compForm) return;
        var editing = st.compForm.editingCloud;
        var prevId = st.compForm.id;
        var prevRev = st.compForm.revision;
        var next = newCompFormFromDiy(st.compForm.kind, itemId, null);
        if (editing) {
          next.editingCloud = true;
          next.id = prevId;
          next.revision = prevRev;
        }
        st.compForm = next;
        st.formErr = '';
      },

      wrowner: function (ctx, ow) {
        st.wardrobeOwner = trim(ow) || '玩家';
      },

      rmwrimg: function (ctx, ref) {
        if (!st.compForm || st.compForm.kind !== 'wardrobe' || !st.compForm.wardrobeDraft) return;
        st.compForm.wardrobeDraft.images = arr(st.compForm.wardrobeDraft.images).filter(function (im) { return im.ref !== ref; });
        st.formErr = '';
      },

      openwardrobeshare: function () {
        if (typeof TW.openWardrobe === 'function') {
          TW.openWardrobe(undefined, 2);
          setTimeout(function () {
            try { runAction('app:wardrobe'); } catch (e) {}
          }, 0);
        } else {
          runAction('app:wardrobe');
        }
        setTip('请在衣柜右上角点「上传服装到创意工坊」勾选单件或套装', false);
      },

      installwardrobe: function (ctx, id) {
        var cp = compDetailCache[id];
        if (!cp) { st.formErr = '服饰包详情尚未就绪'; return; }
        st.busyText = '正在导入服饰与配图到「' + st.wardrobeOwner + '」衣柜…';
        st.formErr = '';
        TW.redraw('work');
        installWardrobeComponentPackage(cp, st.wardrobeOwner).then(function (res) {
          st.busyText = '';
          st.sheet = null;
          setTip('已装入「' + res.owner + '」衣柜：套装 ' + res.addedSets + ' 套 · 新增单品 ' + res.addedItems + ' 件' +
            (res.skippedItems ? ('（已有 ' + res.skippedItems + ' 件）') : '') +
            (res.importedImgs ? (' · 配图 ' + res.importedImgs + ' 张') : ''), false);
          TW.redraw('work');
        }, function (err) {
          st.busyText = '';
          st.formErr = (err && err.message) || '导入衣柜失败';
          TW.redraw('work');
        });
        return false;
      },

      exportcompform: function () {
        if (!st.compForm) return;
        try {
          var isWr = st.compForm.kind === 'wardrobe';
          var built = isWr ? buildWardrobeComponentPackage(st.compForm) : (TW.diy && TW.diy.buildComponentPackage(st.compForm));
          if (!built) return;
          downloadJson(built.pkg.id + (isWr ? '.wardrobe.component.json' : '.component.json'), built.pkg);
          setTip('已导出合规组件包 JSON：' + built.pkg.id, false);
        } catch (err) {
          st.formErr = (err && err.message) || '打包校验失败';
        }
      },

      openprofile: function () {
        st.formErr = '';
        st.profileDraft = (authState.publisherProfile && authState.publisherProfile.displayName) || (st.compForm && st.compForm.authorName) || (memIdentity && memIdentity.name) || '';
        st.afterProfileAction = '';
        st.sheet = { kind: 'pubprofile' };
      },

      saveprofile: function () {
        var dn = trim(st.profileDraft);
        if (dn.length < 2 || dn.length > 40) { st.formErr = '公开作者署名需为 2~40 个字符'; return; }
        if (!authState.loggedIn) { st.needLoginHint = true; st.formErr = '请先登录 Discord'; return; }
        st.busyText = '正在保存公开作者名片…';
        st.formErr = '';
        TW.redraw('work');
        gwFetch('/api/workshop/me/publisher-profile', {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            'x-publisher-profile-revision': String(authState.publisherProfileRevision || 0)
          },
          body: JSON.stringify({ displayName: dn })
        }).then(function (body) {
          st.busyText = '';
          var prof = obj(body && body.publisherProfile);
          authState.publisherProfile = { displayName: trim(prof.displayName) || dn, avatarUrl: safeHttpUrl(prof.avatarUrl) };
          authState.publisherProfileRevision = (Number(authState.publisherProfileRevision) || 0) + 1;
          if (st.compForm && !trim(st.compForm.authorName)) st.compForm.authorName = authState.publisherProfile.displayName;
          setTip('公开作者名片已保存：' + authState.publisherProfile.displayName, false);
          if (st.afterProfileAction === 'compform' && st.compForm) {
            st.afterProfileAction = '';
            st.sheet = { kind: 'compform' };
          } else {
            st.sheet = null;
          }
          TW.redraw('work');
        }, function (err) {
          st.busyText = '';
          st.formErr = (err && err.message) || '保存公开名片失败';
          TW.redraw('work');
        });
        return false;
      },

      publishcomp: function () {
        if (!st.compForm) return;
        var isWr = st.compForm.kind === 'wardrobe';
        if (!isWr && !TW.diy) return;
        if (!authState.loggedIn) { st.needLoginHint = true; st.formErr = '提交云端组件工坊需先登录 Discord：'; return; }
        if (!authState.publisherProfile) {
          st.profileDraft = trim(st.compForm.authorName) || (memIdentity && memIdentity.name) || '';
          st.afterProfileAction = 'compform';
          st.formErr = '';
          st.sheet = { kind: 'pubprofile' };
          return;
        }
        var built;
        try {
          if (!trim(st.compForm.authorName)) st.compForm.authorName = authState.publisherProfile.displayName;
          built = isWr ? buildWardrobeComponentPackage(st.compForm) : TW.diy.buildComponentPackage(st.compForm);
        } catch (err) {
          st.formErr = (err && err.message) || '组件包校验失败';
          return;
        }
        var updating = !!(st.compForm.editingCloud && st.compForm.revision >= 1);
        var headers = { 'content-type': 'application/json' };
        if (updating) headers['x-package-revision'] = String(st.compForm.revision);
        st.busyText = updating ? '正在提交组件包版本更新…' : (isWr ? '正在提交衣柜服饰包审核…' : '正在提交组件工坊审核…');
        st.formErr = '';
        TW.redraw('work');
        gwFetch('/api/component-workshop/packages' + (updating ? '/' + encodeURIComponent(built.pkg.id) : ''), {
          method: updating ? 'PUT' : 'POST',
          headers: headers,
          body: JSON.stringify(built.pkg)
        }).then(function (meta) {
          st.busyText = '';
          compDetailCache[built.pkg.id] = Object.assign({}, built.pkg, meta || {});
          st.sheet = null;
          st.compForm = null;
          var revSt = (meta && meta.reviewStatus) || 'pending';
          setTip((updating ? '已更新云端组件包' : '已提交云端组件工坊') + '（状态：' + (REVIEW_LABEL[revSt] || revSt) + '）', false);
          refreshMine(true);
          TW.redraw('work');
        }, function (err) {
          st.busyText = '';
          st.formErr = (err && err.message) || '提交组件工坊失败';
          TW.redraw('work');
        });
        return false;
      },

      editcloudcomp: function (ctx, id) {
        var m = myCompList.find(function (x) { return x.id === id; });
        if (!m) return;
        if (isWardrobeComp(m)) {
          st.busyText = '正在读取云端服饰包详情…';
          TW.redraw('work');
          ensureCompDetail(id).then(function (full) {
            st.busyText = '';
            var wRep = inspectWardrobeComponentPackage(full);
            if (!wRep) { setTip('该云端包缺少 wardrobe.json，无法作为服饰包编辑', true); TW.redraw('work'); return; }
            st.formErr = '';
            st.compForm = newCompFormFromWardrobe({
              title: wRep.title,
              summary: wRep.summary,
              sourceOwner: wRep.pack.sourceOwner || '玩家',
              pack: wRep.pack,
              images: wRep.images
            }, m);
            st.sheet = { kind: 'compform' };
            TW.redraw('work');
          }, function (err) {
            st.busyText = '';
            setTip((err && err.message) || '读取云端服饰包失败', true);
            TW.redraw('work');
          });
          return false;
        }
        var D = TW.diy;
        var cloudMap = D && D.listInstalledCloudMap ? D.listInstalledCloudMap() : {};
        var hit = cloudMap[id];
        st.formErr = '';
        st.compForm = newCompFormFromDiy(hit ? hit.kind : '', hit ? hit.id : '', m);
        st.sheet = { kind: 'compform' };
      },

      askwithdrawcomp: function (ctx, id) { st.zoom = null; st.sheet = { kind: 'withdrawcomp', id: id }; },
      withdrawcompok: function (ctx, id) {
        var m = myCompList.find(function (x) { return x.id === id; });
        if (!m || !m.revision) { st.sheet = null; setTip('缺少版本号，请先刷新我的发布', true); return; }
        st.busyText = '正在撤回云端组件包…';
        st.sheet = null;
        TW.redraw('work');
        gwFetch('/api/component-workshop/packages/' + encodeURIComponent(id), {
          method: 'DELETE',
          headers: { 'x-package-revision': String(m.revision) }
        }).then(function () {
          st.busyText = '';
          compCatalog = compCatalog.filter(function (x) { return x.id !== id; });
          setTip('已从组件工坊撤回：' + m.title, false);
          refreshMine(true);
          TW.redraw('work');
        }, function (err) {
          st.busyText = '';
          setTip((err && err.message) || '撤回失败', true);
          TW.redraw('work');
        });
        return false;
      }
    },

    mounted: function (ctx, el, layer) {
      var chips = el.querySelector('.tw-chips');
      if (chips) TW.ui.dragScroll(chips);

      var qInput = el.querySelector('[data-tw-f="wk-q"]');
      if (qInput) {
        if (st.focusSearch) {
          st.focusSearch = false;
          try { qInput.focus({ preventScroll: true }); } catch (e) {}
        } else if (st.typing && document.activeElement !== qInput) {
          try { qInput.focus({ preventScroll: true }); qInput.setSelectionRange(st.typing.a, st.typing.b); } catch (e) {}
        }
        var applyQ = function () {
          st.q = qInput.value;
          st.typing = { a: qInput.selectionStart, b: qInput.selectionEnd };
          TW.redraw('work');
        };
        qInput.addEventListener('input', function (e) { if (!e.isComposing) applyQ(); });
        qInput.addEventListener('compositionend', applyQ);
        qInput.addEventListener('focus', function () { st.typing = { a: qInput.selectionStart, b: qInput.selectionEnd }; });
        qInput.addEventListener('blur', function () { st.typing = null; });
        qInput.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); st.q = ''; st.typing = null; st.searchOpen = false; TW.redraw('work'); }
        });
      }

      var fileIn = el.querySelector('[data-wk-file]');
      if (fileIn && !fileIn.__wkBound) {
        fileIn.__wkBound = true;
        fileIn.addEventListener('change', function () {
          var file = fileIn.files && fileIn.files[0];
          fileIn.value = '';
          if (!file) return;
          if (file.size > 1400 * 1024) { setTip('JSON 文件体积超过限制（≤1.4MB）', true); TW.redraw('work'); return; }
          file.text().then(function (txt) {
            try {
              var parsed = JSON.parse(txt);
              var candidate = parsed && parsed.package ? parsed.package : parsed;
              if (candidate && candidate.format === 'rpn-component-package' && Array.isArray(candidate.files) && candidate.id) {
                compDetailCache[candidate.id] = candidate;
                if (!compCatalog.some(function (x) { return x.id === candidate.id; })) compCatalog = [candidate].concat(compCatalog);
                st.formErr = '';
                st.sheet = { kind: 'compdetail', id: candidate.id, loading: false };
                setTip('已解析本地组件/服饰包「' + (candidate.title || candidate.id) + '」，请确认后安装', false);
                TW.redraw('work');
                return;
              }
              var list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.packages) ? parsed.packages : [candidate]);
              var count = 0;
              list.forEach(function (raw) {
                var p = validatePkg(raw);
                detailCache[p.id] = p;
                if (installIntoChat(p)) count++;
              });
              setTip('已成功导入 ' + count + ' 个本地工坊包', false);
            } catch (err) {
              setTip('本地 JSON 导入失败：' + (err && err.message ? err.message : String(err)), true);
            }
            TW.redraw('work');
          });
        });
      }

      if (layer) {
        if (layer.__wkInputFn) layer.removeEventListener('input', layer.__wkInputFn);
        if (layer.__wkChangeFn) layer.removeEventListener('change', layer.__wkChangeFn);
        layer.__wkInputFn = function (e) {
          if (ca !== 'work') return;
          var fk = e.target && e.target.getAttribute && e.target.getAttribute('data-tw-f');
          if (!fk) return;
          if (fk === 'wk-json') { st.jsonText = e.target.value; st.formErr = ''; return; }
          if (fk === 'wk-prof-name') { st.profileDraft = e.target.value; st.formErr = ''; return; }
          if (st.compForm) {
            var cmap = {
              'wk-ctitle': 'title',
              'wk-cver': 'version',
              'wk-cid': 'id',
              'wk-cauthor': 'authorName',
              'wk-ctags': 'tags',
              'wk-clic': 'license',
              'wk-csum': 'summary'
            };
            if (cmap[fk]) {
              st.compForm[cmap[fk]] = e.target.value;
              if (st.formErr) st.formErr = '';
              return;
            }
          }
          if (!st.form) return;
          var map = {
            'wk-title': 'title',
            'wk-author': 'authorName',
            'wk-id': 'id',
            'wk-tags': 'tags',
            'wk-sum': 'summary',
            'wk-cname': 'charName',
            'wk-crole': 'charRole',
            'wk-capp': 'charAppearance',
            'wk-cpers': 'charPersonality',
            'wk-cav': 'charAvatar',
            'wk-cpt-n': 'charPtNormal',
            'wk-cpt-u': 'charPtNude',
            'wk-cpt-a': 'charPtAftermath',
            'wk-idrole': 'idRole',
            'wk-idcall': 'idCallname',
            'wk-idbg': 'idBg',
            'wk-content': 'content'
          };
          if (map[fk]) {
            st.form[map[fk]] = e.target.value;
            if (st.formErr) st.formErr = '';
          }
        };
        layer.addEventListener('input', layer.__wkInputFn);
        layer.__wkChangeFn = function (e) {
          if (ca !== 'work') return;
          if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-wk-wimg')) {
            if (!st.compForm || st.compForm.kind !== 'wardrobe' || !st.compForm.wardrobeDraft) return;
            var wFile = e.target.files && e.target.files[0];
            e.target.value = '';
            if (!wFile) return;
            if (wFile.size > 10 * 1024 * 1024) { st.formErr = '单张图片不能超过 10MB'; TW.redraw('work'); return; }
            var wr = new FileReader();
            wr.onload = function () {
              var dUrl = String(wr.result || '');
              if (!/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(dUrl)) {
                st.formErr = '配图仅支持 PNG、JPEG、WebP 或 GIF';
                TW.redraw('work');
                return;
              }
              var compressFn = typeof TW.mediaCompressImage === 'function'
                ? TW.mediaCompressImage(dUrl, { maxEdge: 720, maxBytes: 150000 })
                : Promise.resolve({ dataUrl: dUrl, mime: 'image/png', width: 0, height: 0, bytes: dUrl.length });
              st.busyText = '正在压缩配图…';
              TW.redraw('work');
              compressFn.then(function (comp) {
                st.busyText = '';
                var list = st.compForm.wardrobeDraft.images = arr(st.compForm.wardrobeDraft.images);
                var nextIdx = list.length + 1;
                var ref = 'img-' + String(nextIdx).padStart(2, '0') + '-' + randomHex(2);
                list.push({
                  ref: ref,
                  kind: 'gallery',
                  label: trim(wFile.name.replace(/\.[^.]+$/, '')).slice(0, 32) || ('配图 ' + nextIdx),
                  mime: comp.mime || 'image/webp',
                  width: comp.width || 0,
                  height: comp.height || 0,
                  url: comp.url || '',
                  dataUrl: comp.dataUrl || ''
                });
                st.formErr = '';
                TW.redraw('work');
              }, function (err) {
                st.busyText = '';
                st.formErr = (err && err.message) || '配图压缩失败';
                TW.redraw('work');
              });
            };
            wr.readAsDataURL(wFile);
            return;
          }
          if (!st.form) return;
          var cimgSlot = e.target && e.target.getAttribute && e.target.getAttribute('data-wk-cimg');
          if (!cimgSlot) return;
          var file = e.target.files && e.target.files[0];
          e.target.value = '';
          if (!file) return;
          if (file.size > 8 * 1024 * 1024) {
            st.formErr = '单张角色配图不能超过 8MB';
            TW.redraw('work');
            return;
          }
          var reader = new FileReader();
          reader.onload = function () {
            var dUrl = String(reader.result || '');
            if (!/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(dUrl)) {
              st.formErr = '角色配图仅支持 PNG、JPEG、WebP 或 GIF';
            } else if (st.form && st.form.localAssets) {
              st.form.localAssets[cimgSlot] = dUrl;
              st.form.localNames[cimgSlot] = file.name || cimgSlot;
              st.formErr = '';
            }
            TW.redraw('work');
          };
          reader.readAsDataURL(file);
        };
        layer.addEventListener('change', layer.__wkChangeFn);
      }
    },

    leave: function () {
      st.zoom = null;
      st.sheet = null;
      st.form = null;
      st.formErr = '';
      st.needLoginHint = false;
      st.typing = null;
      st.focusSearch = false;
      if (!trim(st.q)) st.searchOpen = false;
    }
  });

  TW.openWorkshopFromScout = function (rawChar) {
    if (!rawChar || !trim(rawChar.name) || !trim(rawChar.content)) return false;
    runAction('app:work');
    ensureScope();
    tabIdx = 2;
    st.zoom = null;
    st.form = newFormFromPkg(null, false);
    applyScoutCharToForm(st.form, rawChar);
    st.formErr = '';
    st.needLoginHint = false;
    st.sheet = { kind: 'form' };
    setTip('已带入星探角色「' + trim(rawChar.name) + '」，可补齐配图或直接提交云端工坊', false);
    render(true);
    return true;
  };
  TW.openWorkshopPublishDiy = function (kind, itemId) {
    runAction('app:work');
    ensureScope();
    tabIdx = 2;
    st.zoom = null;
    st.formErr = '';
    st.needLoginHint = false;
    st.compForm = newCompFormFromDiy(kind, itemId, null);
    st.sheet = { kind: 'compform' };
    setTip('已带入本地 DIY 作品「' + trim(st.compForm.title || itemId) + '」，可核对脱敏校验后提交组件工坊', false);
    render(true);
    return true;
  };

  TW.openWorkshopPublishWardrobe = function (draft) {
    runAction('app:work');
    ensureScope();
    tabIdx = 2;
    st.zoom = null;
    st.formErr = '';
    st.needLoginHint = false;
    st.compForm = newCompFormFromWardrobe(draft, null);
    st.sheet = { kind: 'compform' };
    var p = obj(draft && draft.pack), imgs = arr(draft && draft.images);
    setTip('已带入衣柜服饰（' + arr(p.sets).length + ' 套 / ' + arr(p.items).length + ' 件' + (imgs.length ? (' / ' + imgs.length + ' 图') : '') + '），核对后可提交云端工坊或导出离线包', false);
    render(true);
    return true;
  };

  TW.openWorkshopWardrobe = function () {
    runAction('app:work');
    ensureScope();
    tabIdx = 0;
    st.typeFilter = 'wardrobe_comp';
    st.sheet = null;
    st.zoom = null;
    render(true);
    return true;
  };

  TW.buildWardrobeComponentPackage = buildWardrobeComponentPackage;
  TW.inspectWardrobeComponentPackage = inspectWardrobeComponentPackage;
  TW.installWardrobeComponentPackage = installWardrobeComponentPackage;

  TW.openWorkshopApps = function () {
    runAction('app:work');
    ensureScope();
    tabIdx = 0;
    st.typeFilter = 'diy_comp';
    st.sheet = null;
    st.zoom = null;
    render(true);
    return true;
  };

  // 供离线自动化测试与本地预览加载示例组件包审查表（不触碰线上接口）
  TW.previewWorkshopComponent = function (compPkg) {
    if (!compPkg || !compPkg.id) return false;
    compDetailCache[compPkg.id] = compPkg;
    if (!compCatalog.some(function (x) { return x.id === compPkg.id; })) {
      compCatalog = [compPkg].concat(compCatalog);
    }
    var rep = TW.diy && TW.diy.inspectComponentPackage ? TW.diy.inspectComponentPackage(compPkg) : null;
    st.compGrants = initGrantsForComp(rep);
    st.formErr = '';
    st.sheet = { kind: 'compdetail', id: compPkg.id, loading: false };
    TW.redraw('work');
    return true;
  };
})();

    }
  });
})(window.__twUniPhoneAppRegister);
