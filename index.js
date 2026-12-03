/**
 * UniPhone 通用套件与注入器（SillyTavern UI Extension · 兼容 ST v1.14.0+）
 * 遵循 TavernWeave D5（纯 getContext + v1.14.0 幂等启动）与 E5（ScriptTree[] 卡片级脚本注入、pagehide 确定性清理）。
 * 功能：
 *  1. 完整套件注入：手机本体 + 媒体图库 + 可选暗骰套件 / 变量更新栏万金油 / MVU 近期事件记忆模块；
 *  2. 老卡（文字状态栏）/ MVU 卡自动体检、非破坏性关闭旧状态栏（可一键还原）与自动数据投影适配（含可选类 Agent 深度识别）；
 *  3. 4 页签管理面板：注入与适配 / 已装卡一览与一键升级 / DIY 内容版本管理与回退 / 类 Agent 额度提醒开关与快捷工具；
 *  4. 宿主实时可写变量桥（__isphVars / __isphRemove）与「金手指 ↔ 楼层变量更新栏」双向联动入口 openCheatAt。
 */
(function () {
  'use strict';

  const EXT_ID = 'tw-uniphone-suite';
  // 动态识别当前扩展真实目录（兼容 GitHub 任意仓库名安装，彻底避免 404）
  const EXT_BASE = (() => {
    try {
      if (document.currentScript && document.currentScript.src) {
        return new URL('.', document.currentScript.src).pathname.replace(/\/+$/, '');
      }
      const nodes = Array.from(document.querySelectorAll('script[src*="/index.js"], link[href*="/style.css"]'));
      const hit = nodes.find((el) => /uniphone/i.test(el.src || el.href || ''));
      if (hit) return new URL('.', hit.src || hit.href).pathname.replace(/\/+$/, '');
    } catch (_) {}
    return `/scripts/extensions/third-party/${EXT_ID}`;
  })();
  const EXT_FOLDER = EXT_BASE.split('/').filter(Boolean).pop() || EXT_ID;
  const AI_CFG_KEY = 'tw_uniphone_ai_cfg_v1';
  const AI_SEC_KEY = 'tw_uniphone_ai_sec_v1';
  const AGENT_NOTICE_KEY = 'tw_agent_notice_v1';
  const TEXT_STATE_PREFIX = 'tw_textcard_state_v1.';
  const DIY_APPS_KEY = 'tw_diy_apps_v1';
  const DIY_MODS_KEY = 'tw_diy_mods_v1';
  const DIY_HIST_KEY = 'tw_diy_history_v1';

  const HIDE_LEGACY_REGEX_ID = 'tw-uniphone-hide-legacy-status';
  const MODULE_KEYS = ['bubble', 'options', 'dice', 'varbar', 'memory'];

  const DEFAULT_SETTINGS = Object.freeze({
    duplicateFirst: true,
    lastTargetAvatar: '',
    modBubble: true,
    modOptions: true,
    modDice: true,
    modVarbar: true,
    modMemory: true,
    disableLegacy: true,
    legacyMode: 'disable-and-adapt',
    worldbookMode: 'embedded',
  });

  let initialized = false;
  let payloadMeta = null;
  let suiteBundleCache = null;
  let suiteModulesCache = null;
  const payloadTextCache = { phoneHtml: '', phoneSha: '', orbJs: '', orbSha: '', mediaJs: '', mediaSha: '' };
  let mountSeq = 0;
  let mountInFlight = false;
  let fallbackTimer = 0;
  let pendingAgentAction = null;
  let pendingDiffPlan = null;
  let overlayRev = 0;
  let textStatusMemo = { key: '', value: null };
  let phoneDirtyWhileClosed = false;
  const appliedFallbackPatchKeys = new Set();

  let runtime = {
    mounted: false,
    helperWindow: null,
    cardAvatar: '',
    tickTimer: 0,
    promptSync: null,
    cleanupFns: [],
    prevBridges: {},
  };

  function getCtx() {
    return window.SillyTavern && typeof window.SillyTavern.getContext === 'function'
      ? window.SillyTavern.getContext()
      : null;
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function cloneJson(v) {
    try { return JSON.parse(JSON.stringify(v)); } catch (_) { return v; }
  }

  function isPlainObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function getSettings() {
    const ctx = getCtx();
    if (!ctx || !ctx.extensionSettings) return Object.assign({}, DEFAULT_SETTINGS);
    if (!ctx.extensionSettings[EXT_ID]) {
      ctx.extensionSettings[EXT_ID] = Object.assign({}, DEFAULT_SETTINGS);
    }
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
      if (!Object.prototype.hasOwnProperty.call(ctx.extensionSettings[EXT_ID], k)) {
        ctx.extensionSettings[EXT_ID][k] = DEFAULT_SETTINGS[k];
      }
    }
    return ctx.extensionSettings[EXT_ID];
  }

  function saveSettings() {
    try {
      const ctx = getCtx();
      if (ctx && typeof ctx.saveSettingsDebounced === 'function') ctx.saveSettingsDebounced();
    } catch (_) {}
  }

  /* ---- 类 Agent 额度消耗提醒偏好（与 UniPhone 共享 localStorage['tw_agent_notice_v1']） ---- */
  function isAgentNoticeMuted() {
    try {
      const raw = JSON.parse(localStorage.getItem(AGENT_NOTICE_KEY) || '{}');
      return !!(raw && raw.muted === true);
    } catch (_) {
      return false;
    }
  }

  function setAgentNoticeMuted(muted) {
    const next = { muted: !!muted, updatedAt: Date.now() };
    try { localStorage.setItem(AGENT_NOTICE_KEY, JSON.stringify(next)); } catch (_) {}
    try { window.dispatchEvent(new CustomEvent('tw-agent-notice-changed', { detail: next })); } catch (_) {}
    syncAgentNoticeSwitch();
    return next;
  }

  function syncAgentNoticeSwitch() {
    const sw = document.getElementById('tw_up_agent_notice_sw');
    if (sw) sw.checked = !isAgentNoticeMuted();
  }

  function appendLog(text) {
    const el = document.getElementById('tw_up_log');
    if (!el) return;
    el.classList.remove('is-empty');
    el.textContent = String(text || '');
  }

  function notify(msg, kind) {
    try {
      if (window.toastr && typeof window.toastr[kind || 'info'] === 'function') {
        window.toastr[kind || 'info'](msg, 'UniPhone');
      }
    } catch (_) {}
  }

  async function stPostJson(url, body) {
    const ctx = getCtx();
    const headers = Object.assign(
      { 'Content-Type': 'application/json' },
      ctx && typeof ctx.getRequestHeaders === 'function' ? ctx.getRequestHeaders() : {}
    );
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body || {}),
    });
    if (!res.ok) {
      let detail = '';
      try { detail = await res.text(); } catch (_) {}
      throw new Error(`HTTP ${res.status} ${url}${detail ? ': ' + detail.slice(0, 160) : ''}`);
    }
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) return res.json();
    return res.text();
  }

  async function loadPayloadMeta(force) {
    if (payloadMeta && !force) return payloadMeta;
    const res = await fetch(`${EXT_BASE}/payload/meta.json?_=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`读取插件载荷 meta.json 失败（HTTP ${res.status}）`);
    payloadMeta = await res.json();
    return payloadMeta;
  }

  async function loadThScriptsTemplate() {
    const res = await fetch(`${EXT_BASE}/payload/th-scripts.json?_=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`读取脚本包 th-scripts.json 失败（HTTP ${res.status}）`);
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) throw new Error('脚本包 th-scripts.json 格式无效');
    return data;
  }

  async function loadSuiteBundle(force) {
    if (suiteBundleCache && !force) return suiteBundleCache;
    const meta = await loadPayloadMeta(force).catch(() => null);
    const vTag = (meta && meta.modulesSha256) ? meta.modulesSha256.slice(0, 12) : Date.now();
    const res = await fetch(`${EXT_BASE}/payload/suite-modules.json?v=${vTag}`);
    if (!res.ok) throw new Error(`读取套件模块 suite-modules.json 失败（HTTP ${res.status}）`);
    suiteBundleCache = await res.json();
    suiteModulesCache = (suiteBundleCache && suiteBundleCache.modules) ? suiteBundleCache.modules : {};
    return suiteBundleCache;
  }

  async function loadSuiteModules(force) {
    if (suiteModulesCache && !force) return suiteModulesCache;
    await loadSuiteBundle(force);
    return suiteModulesCache || {};
  }

  async function loadCachedPayload(kind, relPath, shaField) {
    const meta = await loadPayloadMeta(false).catch(() => null);
    const sha = (meta && meta[shaField]) || '';
    if (payloadTextCache[kind] && (!sha || payloadTextCache[shaField] === sha)) {
      return payloadTextCache[kind];
    }
    const q = sha ? `v=${sha.slice(0, 12)}` : `_=${Date.now()}`;
    const res = await fetch(`${EXT_BASE}/${relPath}?${q}`);
    if (!res.ok) throw new Error(`加载载荷 ${relPath} 失败（HTTP ${res.status}）`);
    const txt = await res.text();
    payloadTextCache[kind] = txt;
    payloadTextCache[shaField] = sha;
    return txt;
  }

  /* ---- 卡片结构识别：自动区分文字状态栏卡 / MVU 卡 / 普通卡，识别旧状态栏正则与脚本 ---- */
  function extractThScripts(card) {
    const th = card && card.data && card.data.extensions && card.data.extensions.tavern_helper;
    if (Array.isArray(th)) return th.slice();
    if (th && typeof th === 'object' && Array.isArray(th.scripts)) return th.scripts.slice();
    return [];
  }

  function extractRegexScripts(card) {
    const list = card && card.data && card.data.extensions && card.data.extensions.regex_scripts;
    return Array.isArray(list) ? list.slice() : [];
  }

  function extractBookEntries(card) {
    const list = card && card.data && card.data.character_book && card.data.character_book.entries;
    return Array.isArray(list) ? list.slice() : [];
  }

  function isUniPhoneScript(entry) {
    return !!(entry && typeof entry === 'object' && String(entry.id || '').startsWith('tw-uniphone-'));
  }

  function isUniPhoneRegex(entry) {
    return !!(entry && typeof entry === 'object' && String(entry.id || '').startsWith('tw-uniphone-'));
  }

  function isUniPhoneBookEntry(entry) {
    if (!entry || typeof entry !== 'object') return false;
    if (entry.tw_uniphone_module) return true;
    const c = String(entry.comment || entry.name || '');
    return c.startsWith('[UniPhone·');
  }

  function cardHasUniPhone(charObj) {
    const ext = charObj && charObj.data && charObj.data.extensions;
    if (!ext) return false;
    if (ext.tw_uniphone_suite && ext.tw_uniphone_suite.installed) return true;
    return extractThScripts(charObj).some(isUniPhoneScript);
  }

  function extractDetailSummaries(rawText) {
    const out = [];
    const s = String(rawText || '');
    const re = /<details\b[^>]*>[\s\S]*?<summary\b[^>]*>([\s\S]*?)<\/summary>/gi;
    let m;
    while ((m = re.exec(s)) !== null) {
      const title = String(m[1] || '').replace(/<[^>]+>/g, '').trim();
      if (title && out.indexOf(title) < 0) out.push(title);
      if (out.length >= 16) break;
    }
    return out;
  }

  function isLegacyStatusRegex(r) {
    if (!r || typeof r !== 'object' || isUniPhoneRegex(r)) return false;
    const name = String(r.scriptName || '');
    const find = String(r.findRegex || '');
    const combined = `${name} ${find}`;
    if (/状态栏|状态面板|属性栏|信息栏|status[\s_-]?bar|stat[\s_-]?panel|hud/i.test(name)) return true;
    if (/<details|<status|<stat_bar|状态栏/i.test(combined) && !/UpdateVariable|JSONPatch|omni|think/i.test(combined)) return true;
    return false;
  }

  function isLegacyPhoneOrStatusScript(sc) {
    if (!sc || typeof sc !== 'object' || isUniPhoneScript(sc)) return false;
    const id = String(sc.id || '');
    const name = String(sc.name || '');
    const combined = `${id} ${name}`;
    // 绝不误关 MVU / Zod / 变量更新器 / 核心逻辑脚本
    if (/mvu|zod|var[-_]?toolbox|万金油|schema|initvar|变量更新/i.test(combined)) return false;
    return /状态栏|旧手机|小手机|statusbar|status[-_]?bar|phone[-_]?ui|hud/i.test(combined);
  }

  function bookEntryId(e) {
    if (!e || typeof e !== 'object') return '';
    if (e.id != null && e.id !== '') return `id:${e.id}`;
    if (e.uid != null && e.uid !== '') return `uid:${e.uid}`;
    return `comment:${String(e.comment || e.name || '').trim()}`;
  }

  function isBookEntryDisabled(e) {
    if (!e || typeof e !== 'object') return false;
    return e.enabled === false || e.disable === true;
  }

  function isLegacyStatusBookEntry(e) {
    if (!e || typeof e !== 'object' || isUniPhoneBookEntry(e)) return false;
    const name = String(e.comment || e.name || '').trim();
    const body = String(e.content || '').slice(0, 800);
    // 绝不误伤通用跑团/掷骰/计算/叙事规则与普通世界观设定
    if (/计算规则|掷骰|骰子|内容输出规则|跑团|行文规范/i.test(name)) return false;
    if (/状态栏|状态面板|属性栏|信息栏|status[\s_-]?bar|stat[\s_-]?panel|\[mvu_context\]|状态输出格式|旧状态栏/i.test(name)) return true;
    if (/<StatusBlock\b/i.test(body)) return true;
    if (/每次回复.{0,24}(?:状态栏|StatusBlock)|生成状态栏信息|严格按照.{0,12}输出状态栏/i.test(body)) return true;
    return false;
  }

  function inspectCardObject(card) {
    const scripts = extractThScripts(card);
    const regexes = extractRegexScripts(card);
    const books = extractBookEntries(card);
    const firstMes = String((card && card.data && card.data.first_mes) || (card && card.first_mes) || '');
    const summaries = extractDetailSummaries(firstMes);
    const suiteMeta = (card && card.data && card.data.extensions && card.data.extensions.tw_uniphone_suite) || null;

    // 排除 UniPhone 自身注入的模块，只根据原卡自身特征识别 MVU vs 老卡文字状态栏
    const origScripts = scripts.filter((s) => !isUniPhoneScript(s));
    const origRegexes = regexes.filter((r) => !isUniPhoneRegex(r));
    const origBooks = books.filter((b) => !isUniPhoneBookEntry(b));

    // 检测原卡 MVU 特征
    const hasMvuScript = origScripts.some((s) => /mvu|zod|var[-_]?toolbox|island-var|变量/i.test(`${s.id || ''} ${s.name || ''}`));
    const hasMvuBook = origBooks.some((b) => /\[mvu_|\[initvar\]|UpdateVariable|JSONPatch|stat_data/i.test(`${b.comment || ''} ${String(b.content || '').slice(0, 600)}`));
    const hasMvuRegex = origRegexes.some((r) => /UpdateVariable|JSONPatch|omni/i.test(`${r.scriptName || ''} ${r.findRegex || ''}`));
    const isMvu = hasMvuScript || hasMvuBook || hasMvuRegex;

    // 检测旧文字状态栏特征（正则 / 世界书状态栏条目 / 旧手机脚本）
    const legacyBooks = origBooks.filter(isLegacyStatusBookEntry);
    const legacyRegexes = origRegexes.filter(isLegacyStatusRegex);
    const legacyScripts = origScripts.filter(isLegacyPhoneOrStatusScript);
    const hasTextStatus = summaries.length > 0 || legacyBooks.length > 0 || legacyRegexes.length > 0 || /状态栏|个人状态|世界状态|<status\b|<StatusBlock\b/i.test(firstMes);

    let cardType = 'plain';
    let cardTypeLabel = '普通叙事卡';
    if (isMvu) {
      cardType = 'mvu-zod';
      cardTypeLabel = 'MVU / 变量卡';
    } else if (hasTextStatus) {
      cardType = 'text-status';
      cardTypeLabel = '老卡（文字状态栏）';
    }

    // 尝试探测 MVU 根命名空间（例如 island）
    let detectedMvuRoot = '';
    if (isMvu) {
      const initEntry = origBooks.find((b) => /initvar|初始变量/i.test(String(b.comment || '')));
      if (initEntry && /"island"\s*:|^\s*island\s*:/m.test(String(initEntry.content || ''))) {
        detectedMvuRoot = 'island';
      }
    }

    return {
      cardName: (card && card.data && card.data.name) || (card && card.name) || '',
      cardType,
      cardTypeLabel,
      summaries,
      totalScripts: scripts.length,
      totalRegexes: regexes.length,
      totalBookEntries: books.length,
      legacyBooks: legacyBooks.map((b) => ({ id: bookEntryId(b), name: String(b.comment || b.name || bookEntryId(b)), disabled: isBookEntryDisabled(b) })),
      legacyRegexes: legacyRegexes.map((r) => ({ id: r.id || r.scriptName, name: r.scriptName || r.id, disabled: !!r.disabled })),
      legacyScripts: legacyScripts.map((s) => ({ id: s.id || s.name, name: s.name || s.id, enabled: s.enabled !== false })),
      detectedMvuRoot,
      installed: !!(suiteMeta && suiteMeta.installed) || scripts.some(isUniPhoneScript),
      suiteMeta,
    };
  }

  function escapeRegexLiteral(s) {
    return String(s || '').replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  }

  function makeHideLegacyStatusRegex(detectedSummaries) {
    const baseTokens = ['状态', '环境', '世界', '个人', '角色', '人物', '属性', '衣着', '档案', '好感'];
    const extras = (Array.isArray(detectedSummaries) ? detectedSummaries : [])
      .map((s) => String(s || '').trim())
      .filter((s) => s.length >= 2 && s.length <= 24)
      .slice(0, 12)
      .map(escapeRegexLiteral);
    const alts = baseTokens.concat(extras).join('|');
    return {
      id: HIDE_LEGACY_REGEX_ID,
      scriptName: '[UniPhone·适配]收起已接管的旧文字状态栏',
      findRegex: `/(?:<StatusBlock\\b[^>]*>[\\s\\S]*?<\\/StatusBlock>|<details\\b[^>]*>\\s*<summary\\b[^>]*>[\\s\\S]{0,60}?(?:${alts})[\\s\\S]{0,40}?<\\/summary>[\\s\\S]*?<\\/details>)/gi`,
      replaceString: '',
      trimStrings: [],
      placement: [2],
      disabled: false,
      markdownOnly: true,
      promptOnly: false,
      runOnEdit: true,
      substituteRegex: 0,
      minDepth: 0,
      maxDepth: null,
    };
  }

  function normalizeLegacyMode(opts) {
    if (opts && ['disable-only', 'disable-and-adapt', 'keep'].includes(opts.legacyMode)) {
      return opts.legacyMode;
    }
    if (opts && opts.disableLegacy === false) return 'keep';
    if (opts && opts.autoAdapt === false) return 'disable-only';
    return 'disable-and-adapt';
  }

  function legacyModeLabel(mode) {
    if (mode === 'disable-only') return '只关闭原版状态栏条目与正则，不做适配（纯用通用小手机）';
    if (mode === 'keep') return '保留原版状态栏（不关闭、不做适配）';
    return '关闭原版状态栏条目与正则，并自动适配到小手机';
  }

  function buildModuleOptionsFromUi() {
    const getChk = (id, fb) => {
      const el = document.getElementById(id);
      return el ? !!el.checked : fb;
    };
    const radio = document.querySelector('#tw_uniphone_manager_modal input[name="tw_up_legacy_mode"]:checked');
    const legacyMode = (radio && radio.value) || 'disable-and-adapt';
    const wbRadio = document.querySelector('#tw_uniphone_manager_modal input[name="tw_up_wb_mode"]:checked');
    const worldbookMode = (wbRadio && wbRadio.value === 'linked') ? 'linked' : 'embedded';
    return {
      duplicateFirst: getChk('tw_up_dup_first', true),
      modules: {
        bubble: getChk('tw_up_mod_bubble', true),
        options: getChk('tw_up_mod_options', true),
        dice: getChk('tw_up_mod_dice', true),
        varbar: getChk('tw_up_mod_varbar', true),
        memory: getChk('tw_up_mod_memory', true),
      },
      legacyMode,
      worldbookMode,
      disableLegacy: legacyMode !== 'keep',
      autoAdapt: legacyMode === 'disable-and-adapt',
    };
  }

  async function dryRunInject(avatarUrl, opts) {
    opts = opts || buildModuleOptionsFromUi();
    const [card, tpl, modMap, meta] = await Promise.all([
      stPostJson('/api/characters/get', { avatar_url: avatarUrl }),
      loadThScriptsTemplate(),
      loadSuiteModules(),
      loadPayloadMeta(),
    ]);
    const diag = inspectCardObject(card);
    const selMods = Object.assign({ bubble: true, options: true, dice: true, varbar: true, memory: true }, opts.modules || {});
    const addScripts = tpl.slice();
    const addRegexes = [];
    const addBooks = [];

    MODULE_KEYS.forEach((k) => {
      if (!selMods[k] || !modMap[k]) return;
      if (Array.isArray(modMap[k].scripts)) addScripts.push(...modMap[k].scripts);
      if (Array.isArray(modMap[k].regex)) addRegexes.push(...modMap[k].regex);
      if (Array.isArray(modMap[k].worldbook)) addBooks.push(...modMap[k].worldbook);
    });
    const legacyMode = normalizeLegacyMode(opts);
    const disableLegacy = legacyMode !== 'keep';
    const autoAdapt = legacyMode === 'disable-and-adapt';
    if (disableLegacy && diag.cardType === 'text-status') {
      addRegexes.push(makeHideLegacyStatusRegex(diag.summaries));
    }

    const existingScripts = extractThScripts(card);
    const keptScripts = existingScripts.filter((s) => !isUniPhoneScript(s));
    const existingBooks = extractBookEntries(card);
    const keptBooks = existingBooks.filter((b) => !isUniPhoneBookEntry(b));
    const existingRegexes = extractRegexScripts(card);
    const keptRegexes = existingRegexes.filter((r) => !isUniPhoneRegex(r));

    return {
      cardName: diag.cardName || avatarUrl,
      avatarUrl,
      cardType: diag.cardType,
      cardTypeLabel: diag.cardTypeLabel,
      summaries: diag.summaries,
      duplicateFirst: !!opts.duplicateFirst,
      payloadVersion: meta.buildLabel || meta.version,
      phoneSha256: meta.phoneSha256,
      modules: selMods,
      legacyMode,
      legacyModeLabel: legacyModeLabel(legacyMode),
      disableLegacy,
      autoAdapt,
      willDisableBooks: disableLegacy ? diag.legacyBooks.filter((b) => !b.disabled) : [],
      willDisableRegexes: disableLegacy ? diag.legacyRegexes.filter((r) => !r.disabled) : [],
      willDisableScripts: disableLegacy ? diag.legacyScripts.filter((s) => s.enabled) : [],
      keptScripts: keptScripts.length,
      injectingScripts: addScripts.map((s) => `${s.id} (${s.name})`),
      keptRegexes: keptRegexes.length,
      injectingRegexes: addRegexes.map((r) => `${r.id} (${r.scriptName})`),
      keptBookEntries: keptBooks.length,
      injectingBookEntries: addBooks.map((b) => b.comment),
    };
  }

  async function injectIntoCharacter(avatarUrl, opts) {
    opts = opts || buildModuleOptionsFromUi();
    const [tpl, modMap, meta] = await Promise.all([
      loadThScriptsTemplate(),
      loadSuiteModules(),
      loadPayloadMeta(),
    ]);

    let targetAvatar = avatarUrl;
    let duplicatedFrom = '';
    if (opts.duplicateFirst) {
      const dupRes = await stPostJson('/api/characters/duplicate', { avatar_url: avatarUrl });
      if (!dupRes || !dupRes.path) throw new Error('复制角色卡副本失败（ST 未返回新路径）');
      targetAvatar = dupRes.path;
      duplicatedFrom = avatarUrl;
    }

    const card = await stPostJson('/api/characters/get', { avatar_url: targetAvatar });
    const diag = inspectCardObject(card);
    const prevMeta = (card.data && card.data.extensions && card.data.extensions.tw_uniphone_suite) || {};
    const origName = (card.data && card.data.name) || card.name || targetAvatar.replace(/\.png$/i, '');
    const nextName = duplicatedFrom && !origName.includes('UniPhone')
      ? `${origName} · UniPhone测试`
      : origName;

    const selMods = Object.assign({ bubble: true, options: true, dice: true, varbar: true, memory: true }, opts.modules || {});
    const legacyMode = normalizeLegacyMode(opts);
    const disableLegacy = legacyMode !== 'keep';
    const autoAdapt = legacyMode === 'disable-and-adapt';
    const worldbookMode = opts.worldbookMode === 'linked' ? 'linked' : 'embedded';
    const selDiff = opts.selectedDiff || null;

    // 1. 组装脚本（保留全部原卡脚本，仅非破坏性停用旧状态栏脚本；差异升级时未勾选的旧 UniPhone 脚本保持卡内现版本）
    const allCardScripts = extractThScripts(card);
    const curUniScriptsById = new Map(allCardScripts.filter(isUniPhoneScript).map((s) => [String(s.id || ''), s]));
    const existingScripts = allCardScripts.filter((s) => !isUniPhoneScript(s));
    const disabledScriptIds = new Set(Array.isArray(prevMeta.disabledLegacy && prevMeta.disabledLegacy.scriptIds) ? prevMeta.disabledLegacy.scriptIds : []);
    const nextExistingScripts = existingScripts.map((s) => {
      const copy = cloneJson(s);
      if (disableLegacy && isLegacyPhoneOrStatusScript(copy) && copy.enabled !== false) {
        copy.enabled = false;
        disabledScriptIds.add(copy.id || copy.name);
      } else if (!disableLegacy && (disabledScriptIds.has(copy.id) || disabledScriptIds.has(copy.name))) {
        copy.enabled = true;
      }
      return copy;
    });
    if (!disableLegacy) disabledScriptIds.clear();
    const rawAddedScripts = cloneJson(tpl);
    MODULE_KEYS.forEach((mk) => {
      if (selMods[mk] && modMap[mk] && Array.isArray(modMap[mk].scripts)) {
        rawAddedScripts.push(...cloneJson(modMap[mk].scripts));
      }
    });
    const addedScripts = [];
    rawAddedScripts.forEach((sc) => {
      const id = String(sc.id || '');
      if (selDiff && selDiff.scripts && !selDiff.scripts.has(id)) {
        if (curUniScriptsById.has(id)) addedScripts.push(cloneJson(curUniScriptsById.get(id)));
        return;
      }
      addedScripts.push(sc);
    });
    const nextScripts = nextExistingScripts.concat(addedScripts);

    // 2. 组装正则（保留全部原卡正则，仅非破坏性禁用旧状态栏正则；差异升级尊重逐项勾选）
    const allCardRegexes = extractRegexScripts(card);
    const curUniRegexById = new Map(allCardRegexes.filter(isUniPhoneRegex).map((r) => [String(r.id || ''), r]));
    const existingRegexes = allCardRegexes.filter((r) => !isUniPhoneRegex(r));
    const disabledRegexIds = new Set(Array.isArray(prevMeta.disabledLegacy && prevMeta.disabledLegacy.regexIds) ? prevMeta.disabledLegacy.regexIds : []);
    const nextExistingRegexes = existingRegexes.map((r) => {
      const copy = cloneJson(r);
      if (disableLegacy && isLegacyStatusRegex(copy) && !copy.disabled) {
        copy.disabled = true;
        disabledRegexIds.add(copy.id || copy.scriptName);
      } else if (!disableLegacy && (disabledRegexIds.has(copy.id) || disabledRegexIds.has(copy.scriptName))) {
        copy.disabled = false;
      }
      return copy;
    });
    if (!disableLegacy) disabledRegexIds.clear();
    const rawAddedRegexes = [];
    MODULE_KEYS.forEach((mk) => {
      if (selMods[mk] && modMap[mk] && Array.isArray(modMap[mk].regex)) {
        rawAddedRegexes.push(...cloneJson(modMap[mk].regex));
      }
    });
    if (disableLegacy && diag.cardType === 'text-status') {
      rawAddedRegexes.push(makeHideLegacyStatusRegex(diag.summaries));
    }
    const addedRegexes = [];
    rawAddedRegexes.forEach((rg) => {
      const id = String(rg.id || '');
      if (selDiff && selDiff.regex && !selDiff.regex.has(id)) {
        if (curUniRegexById.has(id)) addedRegexes.push(cloneJson(curUniRegexById.get(id)));
        return;
      }
      addedRegexes.push(rg);
    });
    const nextRegexes = nextExistingRegexes.concat(addedRegexes);

    // 3. 组装世界书（支持「角色卡内嵌书」或「独立世界书」二选一，尊重 2~4 档默认关闭状态）
    const origBook = (card.data && card.data.character_book && isPlainObj(card.data.character_book))
      ? cloneJson(card.data.character_book)
      : { name: `${nextName} · 绑定世界书`, entries: [] };
    const allCardBooks = Array.isArray(origBook.entries) ? origBook.entries : [];
    const curUniBookByComment = new Map(allCardBooks.filter(isUniPhoneBookEntry).map((b) => [String(b.comment || b.name || ''), b]));
    const disabledBookIds = new Set(Array.isArray(prevMeta.disabledLegacy && prevMeta.disabledLegacy.bookIds) ? prevMeta.disabledLegacy.bookIds : []);
    const keptBookEntries = allCardBooks
      .filter((b) => !isUniPhoneBookEntry(b))
      .map((b) => {
        const copy = cloneJson(b);
        const bid = bookEntryId(copy);
        if (disableLegacy && isLegacyStatusBookEntry(copy) && !isBookEntryDisabled(copy)) {
          copy.enabled = false;
          copy.disable = true;
          disabledBookIds.add(bid);
        } else if (!disableLegacy && disabledBookIds.has(bid)) {
          copy.enabled = true;
          copy.disable = false;
        }
        return copy;
      });
    if (!disableLegacy) disabledBookIds.clear();
    let maxUid = keptBookEntries.reduce((acc, e) => Math.max(acc, Number(e && (e.uid ?? e.id)) || 0), 9000);
    const addedBooks = [];
    MODULE_KEYS.forEach((mk) => {
      if (!selMods[mk] || !modMap[mk] || !Array.isArray(modMap[mk].worldbook)) return;
      modMap[mk].worldbook.forEach((raw) => {
        const cmt = String(raw.comment || raw.name || '');
        if (selDiff && selDiff.worldbook && !selDiff.worldbook.has(cmt)) {
          if (curUniBookByComment.has(cmt)) {
            const keepOld = cloneJson(curUniBookByComment.get(cmt));
            keepOld.uid = ++maxUid;
            keepOld.id = keepOld.uid;
            keepOld.displayIndex = keepOld.uid;
            addedBooks.push(keepOld);
          }
          return;
        }
        const entry = cloneJson(raw);
        const defOn = !(raw.disable === true || raw.enabled === false);
        entry.uid = ++maxUid;
        entry.id = entry.uid;
        entry.enabled = defOn;
        entry.disable = !defOn;
        entry.displayIndex = entry.uid;
        addedBooks.push(entry);
      });
    });

    let linkedWorldbook = '';
    const existingLinkedWorld = String((card.data && card.data.extensions && card.data.extensions.world) || '');
    const previousLinkedWorld = prevMeta.previousLinkedWorld != null
      ? prevMeta.previousLinkedWorld
      : (existingLinkedWorld && !existingLinkedWorld.includes('UniPhone套件') ? existingLinkedWorld : '');

    if (worldbookMode === 'linked') {
      origBook.entries = keptBookEntries;
      linkedWorldbook = prevMeta.linkedWorldbook || `${nextName.replace(/[\\/:*?"<>|]/g, '_')} · UniPhone套件`;
      let baseLinkedEntries = [];
      try {
        const curW = await stPostJson('/api/worldinfo/get', { name: linkedWorldbook });
        if (curW && isPlainObj(curW.entries)) {
          baseLinkedEntries = Object.values(curW.entries).filter((e) => e && !isUniPhoneBookEntry(e));
        }
      } catch (_) {}
      const outMap = {};
      let lUid = 0;
      baseLinkedEntries.concat(addedBooks).forEach((rawE) => {
        const cp = cloneJson(rawE);
        cp.uid = lUid;
        cp.displayIndex = lUid;
        outMap[String(lUid)] = cp;
        lUid++;
      });
      await stPostJson('/api/worldinfo/edit', {
        name: linkedWorldbook,
        data: { entries: outMap },
      });
    } else {
      origBook.entries = keptBookEntries.concat(addedBooks);
      // 若之前曾用「独立世界书」落点、现切回「内嵌世界书」，主动清理旧独立书里的 UniPhone 条目并还原原绑定的世界书
      if (prevMeta.linkedWorldbook) {
        try {
          const oldW = await stPostJson('/api/worldinfo/get', { name: prevMeta.linkedWorldbook });
          if (oldW && isPlainObj(oldW.entries)) {
            const remain = Object.values(oldW.entries).filter((e) => e && !isUniPhoneBookEntry(e));
            const cleanMap = {};
            remain.forEach((e, idx) => { const cp = cloneJson(e); cp.uid = idx; cp.displayIndex = idx; cleanMap[String(idx)] = cp; });
            await stPostJson('/api/worldinfo/edit', { name: prevMeta.linkedWorldbook, data: { entries: cleanMap } });
          }
        } catch (_) {}
      }
    }

    const oldTh = (card.data && card.data.extensions && card.data.extensions.tavern_helper && !Array.isArray(card.data.extensions.tavern_helper))
      ? card.data.extensions.tavern_helper
      : {};

    const adapterMap = isPlainObj(opts.adapterMap)
      ? opts.adapterMap
      : (isPlainObj(prevMeta.adapterMap) ? prevMeta.adapterMap : {
          mode: diag.cardType,
          mvuRoot: diag.detectedMvuRoot || '',
          summaries: diag.summaries,
        });

    const suiteMeta = {
      installed: true,
      extensionId: EXT_ID,
      version: meta.version,
      buildLabel: meta.buildLabel || `UniPhone v${meta.version}`,
      phoneSha256: meta.phoneSha256,
      modulesSha256: meta.modulesSha256 || '',
      duplicatedFrom: duplicatedFrom || prevMeta.duplicatedFrom || null,
      injectedAt: new Date().toISOString(),
      cardType: diag.cardType,
      modules: selMods,
      legacyMode,
      worldbookMode,
      linkedWorldbook: linkedWorldbook || null,
      previousLinkedWorld: previousLinkedWorld || '',
      disableLegacy,
      autoAdapt,
      disabledLegacy: {
        bookIds: Array.from(disabledBookIds),
        regexIds: Array.from(disabledRegexIds),
        scriptIds: Array.from(disabledScriptIds),
      },
      adapterMap,
      scriptIds: addedScripts.map((s) => s.id),
      regexIds: addedRegexes.map((r) => r.id),
      bookComments: addedBooks.map((b) => b.comment),
    };

    const nextExtensions = {
      tavern_helper: Object.assign({}, oldTh, { scripts: nextScripts }),
      regex_scripts: nextRegexes,
      tw_uniphone_suite: suiteMeta,
    };
    if (worldbookMode === 'linked' && linkedWorldbook) {
      nextExtensions.world = linkedWorldbook;
    } else if (prevMeta.linkedWorldbook) {
      nextExtensions.world = previousLinkedWorld || '';
    }

    const patch = {
      avatar: targetAvatar,
      name: nextName,
      data: {
        name: nextName,
        character_book: origBook,
        extensions: nextExtensions,
      },
    };

    await stPostJson('/api/characters/merge-attributes', patch);

    // 回读校验
    const verifyCard = await stPostJson('/api/characters/get', { avatar_url: targetAvatar });
    const verifyScripts = extractThScripts(verifyCard).filter(isUniPhoneScript).map((s) => s.id);
    const verifyRegexes = extractRegexScripts(verifyCard).filter(isUniPhoneRegex).map((r) => r.id);
    const verifyBookTotal = extractBookEntries(verifyCard).length;
    const verifyBookKept = extractBookEntries(verifyCard).filter((b) => !isUniPhoneBookEntry(b)).length;

    if (verifyScripts.length !== addedScripts.length) {
      throw new Error(`回读校验不一致：期望 ${addedScripts.length} 条 UniPhone 脚本，实际 ${verifyScripts.length} 条`);
    }

    const ctx = getCtx();
    if (ctx && typeof ctx.getCharacters === 'function') {
      try { await ctx.getCharacters(); } catch (_) {}
    }

    // 如果当前正打开此卡，立即重新挂载手机、动态轮盘悬浮球与配套楼层模块
    const curCh = ctx && ctx.characters && ctx.characters[ctx.characterId];
    if (curCh && curCh.avatar === targetAvatar) {
      mountUniPhone({ cardAvatar: targetAvatar, reason: 'post-inject', autoOpen: false }).catch((err) => {
        console.warn('[UniPhone] post-inject remount warn:', err);
      });
    }

    return {
      ok: true,
      targetAvatar,
      targetName: nextName,
      duplicatedFrom,
      cardType: diag.cardType,
      cardTypeLabel: diag.cardTypeLabel,
      legacyMode,
      legacyModeLabel: legacyModeLabel(legacyMode),
      worldbookMode,
      linkedWorldbook: linkedWorldbook || null,
      verifiedScripts: verifyScripts,
      verifiedRegexes: verifyRegexes,
      addedBookCount: addedBooks.length,
      preservedBookEntries: verifyBookKept,
      totalBookEntries: verifyBookTotal,
      disabledLegacy: suiteMeta.disabledLegacy,
      phoneSha256: meta.phoneSha256,
    };
  }

  async function upgradeCharacter(avatarUrl, selectedDiff) {
    const card = await stPostJson('/api/characters/get', { avatar_url: avatarUrl });
    const prevMeta = (card.data && card.data.extensions && card.data.extensions.tw_uniphone_suite) || {};
    const prevMods = isPlainObj(prevMeta.modules) ? prevMeta.modules : {};
    const mods = {
      bubble: prevMods.bubble !== false,
      options: prevMods.options !== false,
      dice: prevMods.dice !== false,
      varbar: prevMods.varbar !== false,
      memory: prevMods.memory !== false,
    };
    const legacyMode = normalizeLegacyMode(prevMeta);
    return injectIntoCharacter(avatarUrl, {
      duplicateFirst: false,
      modules: mods,
      legacyMode,
      worldbookMode: prevMeta.worldbookMode === 'linked' ? 'linked' : 'embedded',
      disableLegacy: legacyMode !== 'keep',
      autoAdapt: legacyMode === 'disable-and-adapt',
      adapterMap: isPlainObj(prevMeta.adapterMap) ? prevMeta.adapterMap : null,
      selectedDiff: selectedDiff || null,
    });
  }

  async function computeUpgradeDiff(avatarUrl) {
    const [card, tpl, modMap] = await Promise.all([
      stPostJson('/api/characters/get', { avatar_url: avatarUrl }),
      loadThScriptsTemplate(),
      loadSuiteModules(),
    ]);
    const prevMeta = (card.data && card.data.extensions && card.data.extensions.tw_uniphone_suite) || {};
    const prevMods = isPlainObj(prevMeta.modules) ? prevMeta.modules : {};
    const mods = {
      bubble: prevMods.bubble !== false,
      options: prevMods.options !== false,
      dice: prevMods.dice !== false,
      varbar: prevMods.varbar !== false,
      memory: prevMods.memory !== false,
    };

    const curScripts = new Map(extractThScripts(card).filter(isUniPhoneScript).map((s) => [String(s.id || ''), s]));
    const curRegex = new Map(extractRegexScripts(card).filter(isUniPhoneRegex).map((r) => [String(r.id || ''), r]));
    let curBookList = extractBookEntries(card);
    if (prevMeta.worldbookMode === 'linked' && prevMeta.linkedWorldbook) {
      try {
        const lw = await stPostJson('/api/worldinfo/get', { name: prevMeta.linkedWorldbook });
        if (lw && isPlainObj(lw.entries)) curBookList = Object.values(lw.entries);
      } catch (_) {}
    }
    const curBooks = new Map(curBookList.filter(isUniPhoneBookEntry).map((b) => [String(b.comment || b.name || ''), b]));

    const items = [];
    const targetScripts = cloneJson(tpl);
    const targetRegex = [];
    const targetBooks = [];
    MODULE_KEYS.forEach((mk) => {
      if (!mods[mk] || !modMap[mk]) return;
      if (Array.isArray(modMap[mk].scripts)) targetScripts.push(...cloneJson(modMap[mk].scripts));
      if (Array.isArray(modMap[mk].regex)) targetRegex.push(...cloneJson(modMap[mk].regex));
      if (Array.isArray(modMap[mk].worldbook)) targetBooks.push(...cloneJson(modMap[mk].worldbook));
    });

    targetScripts.forEach((s) => {
      const id = String(s.id || '');
      const old = curScripts.get(id);
      const status = !old ? 'new' : (String(old.content || '') === String(s.content || '') ? 'same' : 'changed');
      items.push({ kind: 'script', key: id, label: s.name || id, status });
    });
    targetRegex.forEach((r) => {
      const id = String(r.id || '');
      const old = curRegex.get(id);
      const status = !old ? 'new' : ((String(old.findRegex || '') === String(r.findRegex || '') && String(old.replaceString || '') === String(r.replaceString || '')) ? 'same' : 'changed');
      items.push({ kind: 'regex', key: id, label: r.scriptName || id, status });
    });
    targetBooks.forEach((b) => {
      const cmt = String(b.comment || b.name || '');
      const old = curBooks.get(cmt);
      const status = !old ? 'new' : (String(old.content || '') === String(b.content || '') ? 'same' : 'changed');
      items.push({ kind: 'worldbook', key: cmt, label: cmt, status });
    });

    return {
      avatarUrl,
      cardName: (card.data && card.data.name) || card.name || avatarUrl,
      worldbookMode: prevMeta.worldbookMode === 'linked' ? 'linked' : 'embedded',
      items,
    };
  }

  async function backupCharacter(avatarUrl) {
    const card = await stPostJson('/api/characters/get', { avatar_url: avatarUrl });
    const name = String((card.data && card.data.name) || card.name || avatarUrl).replace(/[\\/:*?"<>|]/g, '_');
    const backup = {
      schema: 'tavernweave/uniphone-card-backup/v1',
      exportedAt: new Date().toISOString(),
      avatar: avatarUrl,
      cardName: (card.data && card.data.name) || card.name || avatarUrl,
      data: {
        name: (card.data && card.data.name) || card.name || '',
        character_book: (card.data && card.data.character_book) || null,
        extensions: {
          tavern_helper: (card.data && card.data.extensions && card.data.extensions.tavern_helper) || null,
          regex_scripts: (card.data && card.data.extensions && card.data.extensions.regex_scripts) || [],
          tw_uniphone_suite: (card.data && card.data.extensions && card.data.extensions.tw_uniphone_suite) || null,
          world: (card.data && card.data.extensions && card.data.extensions.world) || '',
        },
      },
    };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(backup, `${name}-backup-${stamp}.unibackup.json`);
    return backup;
  }

  async function restoreCharacterFromBackup(rawObj) {
    if (!isPlainObj(rawObj) || !rawObj.avatar || !isPlainObj(rawObj.data) || !isPlainObj(rawObj.data.extensions)) {
      throw new Error('备份文件格式无效（缺少 avatar 或 data.extensions）');
    }
    const patchData = {
      extensions: {
        tavern_helper: rawObj.data.extensions.tavern_helper || { scripts: [] },
        regex_scripts: Array.isArray(rawObj.data.extensions.regex_scripts) ? rawObj.data.extensions.regex_scripts : [],
        tw_uniphone_suite: rawObj.data.extensions.tw_uniphone_suite || { installed: false },
      },
    };
    if (rawObj.data.character_book) patchData.character_book = rawObj.data.character_book;
    if (typeof rawObj.data.extensions.world === 'string') patchData.extensions.world = rawObj.data.extensions.world;

    await stPostJson('/api/characters/merge-attributes', {
      avatar: rawObj.avatar,
      data: patchData,
    });
    const ctx = getCtx();
    if (ctx && typeof ctx.getCharacters === 'function') {
      try { await ctx.getCharacters(); } catch (_) {}
    }
    const curCh = ctx && ctx.characters && ctx.characters[ctx.characterId];
    if (curCh && curCh.avatar === rawObj.avatar) {
      if (cardHasUniPhone(curCh)) {
        mountUniPhone({ cardAvatar: rawObj.avatar, reason: 'post-restore', autoOpen: false }).catch(() => {});
      } else {
        unmountUniPhone();
      }
    }
    return { ok: true, avatar: rawObj.avatar, cardName: rawObj.cardName || rawObj.avatar, exportedAt: rawObj.exportedAt || '' };
  }

  async function restoreLegacyStatusBar(avatarUrl) {
    const card = await stPostJson('/api/characters/get', { avatar_url: avatarUrl });
    const prevMeta = (card.data && card.data.extensions && card.data.extensions.tw_uniphone_suite) || {};
    const legacy = prevMeta.disabledLegacy || { bookIds: [], regexIds: [], scriptIds: [] };
    const bSet = new Set(Array.isArray(legacy.bookIds) ? legacy.bookIds : []);
    const rSet = new Set(Array.isArray(legacy.regexIds) ? legacy.regexIds : []);
    const sSet = new Set(Array.isArray(legacy.scriptIds) ? legacy.scriptIds : []);

    let restoredBooks = 0;
    const origBook = (card.data && card.data.character_book && isPlainObj(card.data.character_book))
      ? cloneJson(card.data.character_book)
      : null;
    if (origBook && Array.isArray(origBook.entries)) {
      origBook.entries = origBook.entries.map((b) => {
        const copy = cloneJson(b);
        if (bSet.has(bookEntryId(copy))) {
          copy.enabled = true;
          copy.disable = false;
          restoredBooks++;
        }
        return copy;
      });
    }

    let restoredRegex = 0;
    const nextRegexes = extractRegexScripts(card)
      .filter((r) => r.id !== HIDE_LEGACY_REGEX_ID)
      .map((r) => {
        const copy = cloneJson(r);
        if (rSet.has(copy.id) || rSet.has(copy.scriptName)) {
          copy.disabled = false;
          restoredRegex++;
        }
        return copy;
      });

    let restoredScripts = 0;
    const nextScripts = extractThScripts(card).map((s) => {
      const copy = cloneJson(s);
      if (sSet.has(copy.id) || sSet.has(copy.name)) {
        copy.enabled = true;
        restoredScripts++;
      }
      return copy;
    });

    const oldTh = (card.data && card.data.extensions && card.data.extensions.tavern_helper && !Array.isArray(card.data.extensions.tavern_helper))
      ? card.data.extensions.tavern_helper
      : {};

    const nextMeta = Object.assign({}, prevMeta, {
      legacyMode: 'keep',
      disableLegacy: false,
      autoAdapt: false,
      disabledLegacy: { bookIds: [], regexIds: [], scriptIds: [] },
      legacyRestoredAt: new Date().toISOString(),
    });

    const patchData = {
      extensions: {
        tavern_helper: Object.assign({}, oldTh, { scripts: nextScripts }),
        regex_scripts: nextRegexes,
        tw_uniphone_suite: nextMeta,
      },
    };
    if (origBook) patchData.character_book = origBook;

    await stPostJson('/api/characters/merge-attributes', {
      avatar: avatarUrl,
      data: patchData,
    });

    const ctx = getCtx();
    if (ctx && typeof ctx.getCharacters === 'function') {
      try { await ctx.getCharacters(); } catch (_) {}
    }
    refreshMountedPhone();
    return { ok: true, avatarUrl, restoredBooks, restoredRegex, restoredScripts };
  }

  async function uninstallFromCharacter(avatarUrl) {
    const card = await stPostJson('/api/characters/get', { avatar_url: avatarUrl });
    const prevMeta = (card.data && card.data.extensions && card.data.extensions.tw_uniphone_suite) || {};
    const legacy = prevMeta.disabledLegacy || { bookIds: [], regexIds: [], scriptIds: [] };
    const bSet = new Set(Array.isArray(legacy.bookIds) ? legacy.bookIds : []);
    const rSet = new Set(Array.isArray(legacy.regexIds) ? legacy.regexIds : []);
    const sSet = new Set(Array.isArray(legacy.scriptIds) ? legacy.scriptIds : []);

    const existingScripts = extractThScripts(card);
    const keptScripts = existingScripts
      .filter((s) => !isUniPhoneScript(s))
      .map((s) => {
        const copy = cloneJson(s);
        if (sSet.has(copy.id) || sSet.has(copy.name)) copy.enabled = true;
        return copy;
      });
    const removedScripts = existingScripts.length - keptScripts.length;

    const existingRegexes = extractRegexScripts(card);
    const keptRegexes = existingRegexes
      .filter((r) => !isUniPhoneRegex(r))
      .map((r) => {
        const copy = cloneJson(r);
        if (rSet.has(copy.id) || rSet.has(copy.scriptName)) copy.disabled = false;
        return copy;
      });
    const removedRegexes = existingRegexes.length - keptRegexes.length;

    const origBook = (card.data && card.data.character_book && isPlainObj(card.data.character_book))
      ? cloneJson(card.data.character_book)
      : null;
    let removedBooks = 0;
    if (origBook && Array.isArray(origBook.entries)) {
      const before = origBook.entries.length;
      origBook.entries = origBook.entries
        .filter((b) => !isUniPhoneBookEntry(b))
        .map((b) => {
          const copy = cloneJson(b);
          if (bSet.has(bookEntryId(copy))) {
            copy.enabled = true;
            copy.disable = false;
          }
          return copy;
        });
      removedBooks = before - origBook.entries.length;
    }

    const oldTh = (card.data && card.data.extensions && card.data.extensions.tavern_helper && !Array.isArray(card.data.extensions.tavern_helper))
      ? card.data.extensions.tavern_helper
      : {};

    const patchData = {
      extensions: {
        tavern_helper: Object.assign({}, oldTh, { scripts: keptScripts }),
        regex_scripts: keptRegexes,
        tw_uniphone_suite: { installed: false, removedAt: new Date().toISOString() },
      },
    };
    if (origBook) patchData.character_book = origBook;
    if (prevMeta.linkedWorldbook) {
      patchData.extensions.world = typeof prevMeta.previousLinkedWorld === 'string' ? prevMeta.previousLinkedWorld : '';
      try {
        const curW = await stPostJson('/api/worldinfo/get', { name: prevMeta.linkedWorldbook });
        if (curW && isPlainObj(curW.entries)) {
          const remain = Object.values(curW.entries).filter((e) => e && !isUniPhoneBookEntry(e));
          const cleanMap = {};
          remain.forEach((e, idx) => { const cp = cloneJson(e); cp.uid = idx; cp.displayIndex = idx; cleanMap[String(idx)] = cp; });
          await stPostJson('/api/worldinfo/edit', { name: prevMeta.linkedWorldbook, data: { entries: cleanMap } });
        }
      } catch (_) {}
    }

    await stPostJson('/api/characters/merge-attributes', {
      avatar: avatarUrl,
      data: patchData,
    });

    const ctx = getCtx();
    if (ctx && typeof ctx.getCharacters === 'function') {
      try { await ctx.getCharacters(); } catch (_) {}
    }
    return {
      ok: true,
      avatarUrl,
      removedScripts,
      removedRegexes,
      removedBooks,
      remainingScripts: keptScripts.length,
    };
  }

  /* ---- 零额度文字状态栏实时解析器 + 可写叠加层（让老卡也能填满自身/角色档案/世界/衣柜/金手指） ---- */
  function currentChatScopeKey() {
    try {
      const ctx = getCtx();
      if (!ctx) return 'default';
      const cid = ctx.chatId || (ctx.getCurrentChatId && ctx.getCurrentChatId()) || '';
      const ch = ctx.characters && ctx.characters[ctx.characterId];
      return `${(ch && ch.avatar) || 'card'}::${cid || 'chat'}`;
    } catch (_) {
      return 'default';
    }
  }

  function readTextOverlay() {
    try {
      const raw = JSON.parse(localStorage.getItem(TEXT_STATE_PREFIX + currentChatScopeKey()) || '{}');
      return isPlainObj(raw) ? raw : {};
    } catch (_) {
      return {};
    }
  }

  function writeTextOverlay(obj) {
    overlayRev++;
    textStatusMemo = { key: '', value: null };
    try {
      localStorage.setItem(TEXT_STATE_PREFIX + currentChatScopeKey(), JSON.stringify(isPlainObj(obj) ? obj : {}));
    } catch (_) {}
  }

  function stripHtmlToLines(html) {
    const text = String(html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|tr|h[1-6]|dt|dd)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"');
    return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  }

  function parseKvLines(lines) {
    const out = {};
    const extras = [];
    lines.forEach((raw) => {
      const line = raw.replace(/^[-*•▪▸◆◇□■\d.)\s]+/, '').trim();
      if (!line) return;
      const m = /^([^：:]{1,20})[：:]\s*(.+)$/.exec(line);
      if (m) {
        const k = m[1].trim().replace(/^\*+|\*+$/g, '');
        const vStr = m[2].trim();
        if (k && vStr) {
          out[k] = /^-?\d+(?:\.\d+)?$/.test(vStr) ? Number(vStr) : vStr;
          return;
        }
      }
      extras.push(line);
    });
    if (extras.length) out.详情 = extras.join('；');
    return out;
  }

  function deepMerge(target, patch) {
    const res = isPlainObj(target) ? cloneJson(target) : {};
    if (!isPlainObj(patch)) return res;
    Object.keys(patch).forEach((k) => {
      if (patch[k] === '__TW_DELETED__') {
        delete res[k];
      } else if (isPlainObj(patch[k]) && isPlainObj(res[k])) {
        res[k] = deepMerge(res[k], patch[k]);
      } else {
        res[k] = cloneJson(patch[k]);
      }
    });
    return res;
  }

  function parseTextCardStatus(ctx, adapterMap) {
    const chat = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
    const lastMes = chat.length ? String((chat[chat.length - 1] && chat[chat.length - 1].mes) || '') : '';
    const memoKey = `${currentChatScopeKey()}|${chat.length}|${lastMes.length}|${overlayRev}|${(adapterMap && adapterMap.aiAdaptedAt) || ''}`;
    if (textStatusMemo.key === memoKey && textStatusMemo.value) {
      return textStatusMemo.value;
    }

    const playerName = (ctx && ctx.name1) || '玩家';
    const base = {
      __twSource: 'text-status-parser',
      环境: {},
      user: { 姓名: playerName },
      角色档案: {},
      近期事件: {},
    };

    let bestMes = '';
    for (let i = chat.length - 1; i >= 0; i--) {
      const m = chat[i];
      if (!m || !m.mes) continue;
      if (/<details\b/i.test(m.mes)) { bestMes = String(m.mes); break; }
    }
    if (!bestMes && ctx && ctx.characters && ctx.characters[ctx.characterId]) {
      const ch = ctx.characters[ctx.characterId];
      bestMes = String((ch.data && ch.data.first_mes) || ch.first_mes || '');
    }

    const envHints = (adapterMap && Array.isArray(adapterMap.envSummaryHints)) ? adapterMap.envSummaryHints : [];
    const playerHints = (adapterMap && Array.isArray(adapterMap.playerSummaryHints)) ? adapterMap.playerSummaryHints : [];
    const charHints = (adapterMap && Array.isArray(adapterMap.charSummaryHints)) ? adapterMap.charSummaryHints : [];

    const re = /<details\b[^>]*>[\s\S]*?<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi;
    let m;
    while ((m = re.exec(bestMes)) !== null) {
      const title = String(m[1] || '').replace(/<[^>]+>/g, '').trim();
      const kv = parseKvLines(stripHtmlToLines(m[2] || ''));
      if (!title) continue;

      const isEnv = envHints.includes(title) || /世界|环境|场景|时间|局势|天气|全局/.test(title);
      const isPlayer = playerHints.includes(title) || /个人|玩家|主角|自身|背包|资产|状态栏/.test(title);
      const isChar = charHints.includes(title) || (!isEnv && !isPlayer);

      if (isEnv) {
        Object.assign(base.环境, kv);
        if (!base.环境.当前时间 && (kv.时间 || kv.日期)) base.环境.当前时间 = String(kv.时间 || kv.日期);
        if (!base.环境.当前位置 && (kv.地点 || kv.位置 || kv.场景)) base.环境.当前位置 = String(kv.地点 || kv.位置 || kv.场景);
        if (!base.环境.天气 && kv.天气) base.环境.天气 = String(kv.天气);
      } else if (isPlayer) {
        Object.assign(base.user, kv);
        if (!base.user.姓名) base.user.姓名 = playerName;
        if (kv.位置 || kv.地点) base.环境.当前位置 = base.环境.当前位置 || String(kv.位置 || kv.地点);
      } else if (isChar) {
        const roleObj = Object.assign({ 姓名: title }, kv);
        if (!roleObj.当前服装 && (kv.衣着 || kv.穿着 || kv.服装 || kv.服饰)) {
          roleObj.当前服装 = String(kv.衣着 || kv.穿着 || kv.服装 || kv.服饰);
        }
        if (!roleObj.当前状态 && (kv.状态 || kv.神态 || kv.情绪 || kv.心情)) {
          roleObj.当前状态 = String(kv.状态 || kv.神态 || kv.情绪 || kv.心情);
        }
        if (!roleObj.位置 && (kv.地点 || kv.所在)) roleObj.位置 = String(kv.地点 || kv.所在);
        base.角色档案[title] = roleObj;
      }
    }

    const overlay = readTextOverlay();
    const merged = deepMerge(base, overlay);
    merged.__twSource = 'text-status-parser';
    textStatusMemo = { key: memoKey, value: merged };
    return merged;
  }

  /* ---- 宿主 AI 桥 ---- */
  function buildHostAiBridge() {
    const pending = Object.create(null);
    function loadCfg() {
      const def = { mode: 'host', enabled: true, apiurl: '', model: '', maxTokens: 4096 };
      try {
        const r = JSON.parse(localStorage.getItem(AI_CFG_KEY) || 'null');
        if (r && typeof r === 'object') Object.assign(def, r);
      } catch (_) {}
      return def;
    }
    function loadKey() {
      try { return String(localStorage.getItem(AI_SEC_KEY) || ''); } catch (_) { return ''; }
    }
    return {
      getState() {
        const c = loadCfg();
        return Object.assign({}, c, { hasKey: !!loadKey(), storage: 'local' });
      },
      async fetchModels(opt) {
        const base = String((opt && opt.apiurl) || '').trim().replace(/\/+$/, '');
        if (!base) throw new Error('请先填写 API URL');
        const key = String((opt && opt.key) || loadKey() || '').trim();
        const res = await fetch(`${base}/models`, {
          headers: key ? { Authorization: `Bearer ${key}` } : {},
        });
        if (!res.ok) throw new Error(`拉取模型失败（HTTP ${res.status}）`);
        const j = await res.json();
        return (Array.isArray(j && j.data) ? j.data : []).map((x) => x.id).filter(Boolean);
      },
      async save(next) {
        next = next || {};
        const cur = loadCfg();
        if (next.mode === 'direct') {
          if (!next.apiurl || !next.model) throw new Error('独立模型需填写 API URL 与模型名称');
          cur.mode = 'direct';
          cur.apiurl = String(next.apiurl).trim();
          cur.model = String(next.model).trim();
          cur.maxTokens = Number(next.maxTokens) || 4096;
          if (next.key) localStorage.setItem(AI_SEC_KEY, String(next.key).trim());
        } else {
          cur.mode = 'host';
        }
        cur.enabled = true;
        localStorage.setItem(AI_CFG_KEY, JSON.stringify(cur));
        return this.getState();
      },
      async clearKey() {
        try { localStorage.removeItem(AI_SEC_KEY); } catch (_) {}
        return this.getState();
      },
      cancel(id) {
        const ctrl = pending[id];
        if (ctrl) {
          try { ctrl.abort(); } catch (_) {}
          delete pending[id];
        }
      },
      async generate(req) {
        req = req || {};
        const cfg = loadCfg();
        const id = String(req.generationId || ('tw_' + Date.now()));
        if (cfg.mode === 'direct' && cfg.apiurl && cfg.model) {
          const ac = new AbortController();
          pending[id] = ac;
          try {
            const key = loadKey();
            const msgs = [];
            if (req.system) msgs.push({ role: 'system', content: String(req.system) });
            (Array.isArray(req.messages) ? req.messages : []).forEach((m) => {
              if (m && m.content) msgs.push({ role: m.role || 'user', content: String(m.content) });
            });
            const res = await fetch(`${cfg.apiurl.replace(/\/+$/, '')}/chat/completions`, {
              method: 'POST',
              signal: ac.signal,
              headers: Object.assign({ 'Content-Type': 'application/json' }, key ? { Authorization: `Bearer ${key}` } : {}),
              body: JSON.stringify({ model: cfg.model, messages: msgs, max_tokens: Number(req.maxTokens) || cfg.maxTokens || 2048 }),
            });
            if (!res.ok) throw new Error(`模型接口报错 HTTP ${res.status}`);
            const j = await res.json();
            const text = (j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
            return { text: String(text) };
          } finally {
            delete pending[id];
          }
        }
        const ctx = getCtx();
        if (!ctx || typeof ctx.generateRaw !== 'function') {
          throw new Error('酒馆当前生成接口不可用，请在小手机「设置 → 通用」配置独立模型');
        }
        const prompt = (Array.isArray(req.messages) ? req.messages : []).map((m) => String((m && m.content) || '')).join('\n\n');
        const text = await ctx.generateRaw({
          prompt,
          systemPrompt: String(req.system || ''),
        });
        return { text: String(text || '') };
      },
    };
  }

  /* ---- 可选类 Agent 深度状态栏识别适配 ---- */
  async function runAgentCardAdapt(avatarUrl) {
    const card = await stPostJson('/api/characters/get', { avatar_url: avatarUrl });
    const diag = inspectCardObject(card);
    const firstMes = String((card.data && card.data.first_mes) || card.first_mes || '').slice(0, 2600);
    const booksSample = extractBookEntries(card)
      .filter((b) => /状态|变量|mvu|initvar|status|面板/i.test(String(b.comment || '')))
      .slice(0, 3)
      .map((b) => `【${b.comment}】\n${String(b.content || '').slice(0, 700)}`)
      .join('\n\n');

    const bridge = buildHostAiBridge();
    const res = await bridge.generate({
      generationId: 'tw_agent_adapt_' + Date.now(),
      system: '你是角色卡状态栏适配器。根据给定开局正文与世界书片段，输出严格 JSON：{"mode":"text-status"|"mvu-zod"|"plain","mvuRoot":"若MVU包在子根下填子根名否则空串","envSummaryHints":["世界/环境折叠块标题"],"playerSummaryHints":["玩家/个人折叠块标题"],"charSummaryHints":["角色折叠块标题"],"note":"一句话说明"}。只输出 JSON。',
      messages: [{ role: 'user', content: `角色卡：${diag.cardName}\n检测到折叠块：${diag.summaries.join('、') || '无'}\n\n开局片段：\n${firstMes}\n\n世界书片段：\n${booksSample}` }],
      maxTokens: 600,
    });
    const m = /\{[\s\S]*\}/.exec(String((res && res.text) || ''));
    if (!m) throw new Error('模型未返回有效 JSON 适配映射');
    const parsed = JSON.parse(m[0]);
    const adapterMap = {
      mode: parsed.mode || diag.cardType,
      mvuRoot: String(parsed.mvuRoot || diag.detectedMvuRoot || ''),
      envSummaryHints: Array.isArray(parsed.envSummaryHints) ? parsed.envSummaryHints : [],
      playerSummaryHints: Array.isArray(parsed.playerSummaryHints) ? parsed.playerSummaryHints : [],
      charSummaryHints: Array.isArray(parsed.charSummaryHints) ? parsed.charSummaryHints : [],
      note: String(parsed.note || '已完成 AI 深度适配'),
      aiAdaptedAt: new Date().toISOString(),
    };

    const prevMeta = (card.data && card.data.extensions && card.data.extensions.tw_uniphone_suite) || {};
    await stPostJson('/api/characters/merge-attributes', {
      avatar: avatarUrl,
      data: {
        extensions: {
          tw_uniphone_suite: Object.assign({}, prevMeta, { adapterMap }),
        },
      },
    });
    const ctx = getCtx();
    if (ctx && typeof ctx.getCharacters === 'function') {
      try { await ctx.getCharacters(); } catch (_) {}
    }
    refreshMountedPhone();
    return adapterMap;
  }

  function refreshMountedPhone(force) {
    const r = document.getElementById('is-phone-root');
    if (!r || typeof r.__isphRender !== 'function') return;
    // 性能优化：小手机处于收起态时仅标记脏位，避免每楼后台无效全量重建 DOM，展开瞬间再补渲
    if (!force && r.__isphSheet && typeof r.__isphSheet.isOpen === 'function' && !r.__isphSheet.isOpen()) {
      phoneDirtyWhileClosed = true;
      return;
    }
    phoneDirtyWhileClosed = false;
    try { r.__isphRender(); } catch (_) {}
  }

  /* ---- 无 MVU 老卡的 <UpdateVariable><JSONPatch> 兜底落盘器（配合动态 APP 变量提示词组） ---- */
  function decodeJsonPointerSeg(seg) {
    return String(seg || '').replace(/~1/g, '/').replace(/~0/g, '~');
  }

  async function applyFallbackJsonPatchFromLatestMessage() {
    if (!runtime.mounted) return;
    const ctx = getCtx();
    if (!ctx || !Array.isArray(ctx.chat) || !ctx.chat.length) return;
    // 若当前卡已由原生 MVU 管护，则不介入，避免重复写
    try {
      const mvu = (runtime.helperWindow && runtime.helperWindow.Mvu) || window.Mvu;
      if (mvu && typeof mvu.getMvuData === 'function') {
        const d = mvu.getMvuData({ type: 'message', message_id: 'latest' });
        if (d && isPlainObj(d.stat_data) && Object.keys(d.stat_data).length) return;
      }
    } catch (_) {}

    const lastIdx = ctx.chat.length - 1;
    const msg = ctx.chat[lastIdx];
    if (!msg || msg.is_user || !msg.mes) return;
    const m = /<UpdateVariable(?:variable)?>[\s\S]*?<JSONPatch>([\s\S]*?)<\/JSONPatch>[\s\S]*?<\/UpdateVariable(?:variable)?>/i.exec(String(msg.mes));
    if (!m || !m[1]) return;

    const rawPatch = String(m[1]).trim();
    const dedupKey = `${currentChatScopeKey()}#${lastIdx}:${rawPatch.length}:${rawPatch.slice(0, 64)}`;
    if (appliedFallbackPatchKeys.has(dedupKey)) return;

    let ops;
    try { ops = JSON.parse(rawPatch); } catch (_) { return; }
    if (!Array.isArray(ops) || !ops.length) {
      appliedFallbackPatchKeys.add(dedupKey);
      return;
    }

    const suiteMeta = currentCardSuiteMeta();
    const mvuRoot = (suiteMeta && suiteMeta.adapterMap && suiteMeta.adapterMap.mvuRoot) || '';
    const curState = typeof window.__isphStatBridge === 'function' ? cloneJson(window.__isphStatBridge() || {}) : {};
    let applied = 0;

    for (const opObj of ops) {
      if (!opObj || typeof opObj !== 'object' || typeof opObj.path !== 'string') continue;
      let segs = opObj.path.split('/').slice(1).map(decodeJsonPointerSeg).filter(Boolean);
      if (mvuRoot && segs[0] === mvuRoot) segs = segs.slice(1);
      if (!segs.length) continue;
      const op = String(opObj.op || '').toLowerCase();

      if (op === 'remove') {
        if (typeof window.__isphRemove === 'function') {
          await window.__isphRemove(segs.join('/'));
          applied++;
        }
      } else if (op === 'add' || op === 'replace') {
        if (segs[segs.length - 1] === '-') {
          const arrPath = segs.slice(0, -1);
          let curNode = curState;
          for (const s of arrPath) curNode = isPlainObj(curNode) ? curNode[s] : undefined;
          const nextArr = Array.isArray(curNode) ? curNode.slice() : [];
          nextArr.push(opObj.value);
          if (window.__isphVars && typeof window.__isphVars.set === 'function') {
            await window.__isphVars.set(arrPath, nextArr);
            applied++;
          }
        } else if (window.__isphVars && typeof window.__isphVars.set === 'function') {
          await window.__isphVars.set(segs, opObj.value);
          applied++;
        }
      }
    }

    appliedFallbackPatchKeys.add(dedupKey);
    if (appliedFallbackPatchKeys.size > 60) {
      const first = appliedFallbackPatchKeys.values().next().value;
      appliedFallbackPatchKeys.delete(first);
    }
    if (applied > 0) {
      refreshMountedPhone();
    }
  }

  function currentCardSuiteMeta() {
    try {
      const ctx = getCtx();
      const ch = ctx && ctx.characters && ctx.characters[ctx.characterId];
      return (ch && ch.data && ch.data.extensions && ch.data.extensions.tw_uniphone_suite) || null;
    } catch (_) {
      return null;
    }
  }

  /* ---- 宿主运行桥（支持 MVU 原生变量 + 老卡状态栏自动投影 + 双向可写 __isphVars） ---- */
  function installHostBridges(helperWindow) {
    const hw = helperWindow || null;
    const saved = {};
    function setGlobal(key, val) {
      saved[key] = Object.prototype.hasOwnProperty.call(window, key) ? { had: true, val: window[key] } : { had: false };
      window[key] = val;
    }

    function getMvuApi() {
      return (hw && hw.Mvu) || window.Mvu || null;
    }

    function readRawMvuData() {
      try {
        const mvu = getMvuApi();
        if (mvu && typeof mvu.getMvuData === 'function') {
          const d = mvu.getMvuData({ type: 'message', message_id: 'latest' }) || mvu.getMvuData();
          if (d && isPlainObj(d.stat_data)) return { mvu, data: d };
        }
      } catch (_) {}
      return null;
    }

    // 1. 聊天级变量读写
    setGlobal('__isphChat', {
      getVariables() {
        try {
          if (hw && typeof hw.getVariables === 'function') {
            const v = hw.getVariables({ type: 'chat' });
            if (v && typeof v === 'object') return v;
          }
        } catch (_) {}
        const ctx = getCtx();
        if (ctx && ctx.chatMetadata) {
          if (!ctx.chatMetadata.tw_uniphone_chat_vars || typeof ctx.chatMetadata.tw_uniphone_chat_vars !== 'object') {
            ctx.chatMetadata.tw_uniphone_chat_vars = {};
          }
          return ctx.chatMetadata.tw_uniphone_chat_vars;
        }
        return {};
      },
      replaceVariables(nextVal) {
        try {
          if (hw && typeof hw.replaceVariables === 'function') {
            hw.replaceVariables(nextVal || {}, { type: 'chat' });
            return true;
          }
        } catch (_) {}
        const ctx = getCtx();
        if (ctx && ctx.chatMetadata) {
          ctx.chatMetadata.tw_uniphone_chat_vars = nextVal || {};
          if (typeof ctx.saveMetadata === 'function') ctx.saveMetadata();
          return true;
        }
        return false;
      },
    });

    // 2. 状态变量桥（当 autoAdapt=false 时纯用通用小手机独立状态，绝不解析/投影旧状态栏）
    setGlobal('__isphStatBridge', function () {
      const suiteMeta = currentCardSuiteMeta();
      const autoAdapt = !(suiteMeta && suiteMeta.autoAdapt === false);
      const adapterMap = suiteMeta && suiteMeta.adapterMap;
      const ctx = getCtx();
      const playerName = (ctx && ctx.name1) || '玩家';

      if (!autoAdapt) {
        const base = {
          __twSource: 'uniphone-standalone',
          环境: {},
          user: { 姓名: playerName },
          角色档案: {},
          近期事件: {},
        };
        const merged = deepMerge(base, readTextOverlay());
        merged.__twSource = 'uniphone-standalone';
        return merged;
      }

      const mvuHit = readRawMvuData();
      if (mvuHit && mvuHit.data && isPlainObj(mvuHit.data.stat_data)) {
        const sd = mvuHit.data.stat_data;
        const rootName = adapterMap && adapterMap.mvuRoot;
        if (rootName && isPlainObj(sd[rootName])) {
          return Object.assign({ __twSource: 'mvu-adapted' }, sd[rootName]);
        }
        if (isPlainObj(sd.island) && !sd.环境 && !sd.角色档案) {
          return Object.assign({ __twSource: 'mvu-adapted' }, sd.island);
        }
        return sd;
      }
      try {
        if (hw && typeof hw.getVariables === 'function') {
          const mv = hw.getVariables({ type: 'message', message_id: -1 });
          if (mv && isPlainObj(mv.stat_data)) return mv.stat_data;
        }
      } catch (_) {}
      return parseTextCardStatus(ctx, adapterMap);
    });

    // 3. 可写变量桥（供 金手指 / 近期事件 / DIY 等契约 APP 读写最新楼层 MVU 或文字卡投影叠加层）
    setGlobal('__isphVars', {
      async set(pathArr, nextVal) {
        if (!Array.isArray(pathArr) || !pathArr.length) throw new Error('变量路径不能为空');
        const suiteMeta = currentCardSuiteMeta();
        const adapterMap = suiteMeta && suiteMeta.adapterMap;
        const mvuHit = readRawMvuData();

        if (mvuHit && mvuHit.mvu && typeof mvuHit.mvu.replaceMvuData === 'function') {
          const data = cloneJson(mvuHit.data);
          let target = data.stat_data;
          const rootName = (adapterMap && adapterMap.mvuRoot) || (isPlainObj(target.island) && !target.环境 && !target.角色档案 ? 'island' : '');
          if (rootName && isPlainObj(target[rootName])) target = target[rootName];
          let node = target;
          for (let i = 0; i < pathArr.length - 1; i++) {
            const k = pathArr[i];
            if (!isPlainObj(node[k])) node[k] = {};
            node = node[k];
          }
          node[pathArr[pathArr.length - 1]] = cloneJson(nextVal);
          await mvuHit.mvu.replaceMvuData(data, { type: 'message', message_id: 'latest' });
          window.dispatchEvent(new CustomEvent('tw-var-tree-sync', { detail: { source: 'host-vars', path: pathArr.join('/'), ts: Date.now() } }));
          refreshMountedPhone();
          return true;
        }

        // 文字卡状态栏可写叠加层
        const overlay = readTextOverlay();
        let node = overlay;
        for (let i = 0; i < pathArr.length - 1; i++) {
          const k = pathArr[i];
          if (!isPlainObj(node[k])) node[k] = {};
          node = node[k];
        }
        node[pathArr[pathArr.length - 1]] = cloneJson(nextVal);
        writeTextOverlay(overlay);
        window.dispatchEvent(new CustomEvent('tw-var-tree-sync', { detail: { source: 'host-vars', path: pathArr.join('/'), ts: Date.now() } }));
        refreshMountedPhone();
        return true;
      },
    });

    setGlobal('__isphRemove', async function (pathStr) {
      const segs = String(pathStr || '').split('/').filter(Boolean);
      if (!segs.length) return false;
      const suiteMeta = currentCardSuiteMeta();
      const adapterMap = suiteMeta && suiteMeta.adapterMap;
      const mvuHit = readRawMvuData();

      if (mvuHit && mvuHit.mvu && typeof mvuHit.mvu.replaceMvuData === 'function') {
        const data = cloneJson(mvuHit.data);
        let target = data.stat_data;
        const rootName = (adapterMap && adapterMap.mvuRoot) || (isPlainObj(target.island) && !target.环境 && !target.角色档案 ? 'island' : '');
        if (rootName && isPlainObj(target[rootName])) target = target[rootName];
        let node = target;
        for (let i = 0; i < segs.length - 1; i++) {
          if (!isPlainObj(node[segs[i]])) return false;
          node = node[segs[i]];
        }
        delete node[segs[segs.length - 1]];
        await mvuHit.mvu.replaceMvuData(data, { type: 'message', message_id: 'latest' });
        refreshMountedPhone();
        return true;
      }

      const overlay = readTextOverlay();
      let node = overlay;
      for (let i = 0; i < segs.length - 1; i++) {
        if (!isPlainObj(node[segs[i]])) node[segs[i]] = {};
        node = node[segs[i]];
      }
      node[segs[segs.length - 1]] = '__TW_DELETED__';
      writeTextOverlay(overlay);
      refreshMountedPhone();
      return true;
    });

    // 4. AI 桥、发信桥、输入同步桥
    setGlobal('__isphAi', buildHostAiBridge());
    setGlobal('__isphCanSend', function () {
      const stopBtn = document.getElementById('mes_stop');
      const busy = !!(stopBtn && getComputedStyle(stopBtn).display !== 'none');
      return { ok: !busy };
    });
    setGlobal('__isphInput', function (text) {
      const ta = document.getElementById('send_textarea');
      if (ta) {
        ta.value = String(text || '');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.focus();
      }
      return String(text || '');
    });

    // 5. 动态 APP 变量提示词组实时同步桥（直走 ST 原生 ctx.setExtensionPrompt，切卡自动清空）
    setGlobal('__isphPromptSync', function (payload) {
      payload = payload || {};
      const key = String(payload.id || 'tw_uniphone_app_var_rules');
      const text = payload.enabled ? String(payload.promptText || '') : '';
      runtime.promptSync = {
        id: key,
        enabled: !!payload.enabled,
        activeIds: Array.isArray(payload.activeIds) ? payload.activeIds.slice() : [],
        charCount: text.length,
        updatedAt: Date.now(),
      };
      try {
        const ctx = getCtx();
        if (ctx && typeof ctx.setExtensionPrompt === 'function') {
          // position = 1 (IN_CHAT), depth = 2, scan = false, role = 0 (SYSTEM)
          ctx.setExtensionPrompt(key, text, 1, 2, false, 0);
          return true;
        }
      } catch (err) {
        console.warn('[UniPhone] setExtensionPrompt warn:', err);
      }
      return false;
    });

    // 6. 酒馆助手 iframe API 安全转发
    if (hw && hw !== window) {
      const forwardKeys = [
        'TavernHelper', 'Mvu', 'getVariables', 'replaceVariables',
        'getChatMessages', 'setChatMessages', 'getCurrentMessageId', 'getLastMessageId',
        'eventOn', 'eventEmit', 'eventRemoveListener', 'tavern_events',
        'injectPrompts', 'uninjectPrompts', 'triggerSlash',
        'getChatWorldbookName', 'getOrCreateChatWorldbook', 'getWorldbook',
        'updateWorldbookWith', 'getWorldbookNames', 'createWorldbook', 'rebindChatWorldbook',
      ];
      for (const k of forwardKeys) {
        if (typeof window[k] === 'undefined' && typeof hw[k] !== 'undefined') {
          setGlobal(k, hw[k]);
        }
      }
    }
    runtime.prevBridges = saved;
  }

  function restoreHostBridges() {
    const saved = runtime.prevBridges || {};
    for (const k of Object.keys(saved)) {
      if (saved[k].had) window[k] = saved[k].val;
      else {
        try { delete window[k]; } catch (_) { window[k] = undefined; }
      }
    }
    runtime.prevBridges = {};
  }

  function drivePhoneSpring() {
    if (runtime.tickTimer) clearInterval(runtime.tickTimer);
    let ticks = 0;
    runtime.tickTimer = setInterval(() => {
      ticks++;
      const root = document.getElementById('is-phone-root');
      let keep = false;
      try { keep = !!(root && root.__isphTick && root.__isphTick()); } catch (_) {}
      if (!keep || ticks >= 120) {
        clearInterval(runtime.tickTimer);
        runtime.tickTimer = 0;
      }
    }, 33);
  }

  function togglePhone(forceOpen) {
    const root = document.getElementById('is-phone-root');
    if (!root || !root.__isphSheet) return false;
    const sheet = root.__isphSheet;
    if (sheet.setSuspended) sheet.setSuspended(false);
    const next = forceOpen === undefined ? !sheet.isOpen() : !!forceOpen;
    if (next && phoneDirtyWhileClosed) {
      phoneDirtyWhileClosed = false;
      try { if (typeof root.__isphRender === 'function') root.__isphRender(); } catch (_) {}
    }
    if (sheet.settle) sheet.settle(next);
    drivePhoneSpring();
    return next;
  }

  function toggleFullscreen() {
    const root = document.getElementById('is-phone-root');
    if (!root) return false;
    if (root.__isphSheet && !root.__isphSheet.isOpen()) togglePhone(true);
    const btn = root.querySelector('[data-ph-act="fullscreen"]');
    if (btn) btn.click();
    return true;
  }

  function isCurrentCardInstalled() {
    try {
      const ctx = getCtx();
      const ch = ctx && ctx.characters && ctx.characters[ctx.characterId];
      return !!(ch && cardHasUniPhone(ch));
    } catch (_) {
      return false;
    }
  }

  function openApp(appId) {
    const root = document.getElementById('is-phone-root');
    if (!root) {
      notify('当前角色卡尚未挂载 UniPhone，请先打开已注入 UniPhone 的卡', 'warning');
      return false;
    }
    togglePhone(true);
    if (typeof root.__isphOpenApp === 'function') {
      root.__isphOpenApp(String(appId || 'home'));
      return true;
    }
    return false;
  }

  function openCheatAt(pathStr) {
    const root = document.getElementById('is-phone-root');
    if (!root) {
      notify('当前角色卡尚未挂载 UniPhone，请先打开已注入 UniPhone 的卡', 'warning');
      return false;
    }
    togglePhone(true);
    if (root.__tw && typeof root.__tw.openCheatAt === 'function') {
      root.__tw.openCheatAt(String(pathStr || ''));
      return true;
    }
    if (typeof root.__isphOpenApp === 'function') {
      root.__isphOpenApp('cheat');
      return true;
    }
    return false;
  }

  function execHostScript(scriptId, code) {
    if (!code) return null;
    const prev = document.getElementById(scriptId);
    if (prev) prev.remove();
    const sc = document.createElement('script');
    sc.id = scriptId;
    sc.setAttribute('data-tw-uniphone-runtime', '1');
    sc.textContent = code;
    (document.head || document.documentElement).appendChild(sc);
    runtime.cleanupFns.push(() => { try { sc.remove(); } catch (_) {} });
    return sc;
  }

  async function mountDynamicOrb(seq) {
    // 若酒馆助手已原生拉起动态轮盘悬浮球，直接复用不重复执行
    if (window.__phOrbRuntime && !window.__phOrbRuntime.destroyed) return true;
    const code = await loadCachedPayload('orbJs', 'payload/orb.js', 'orbSha256');
    if (seq !== mountSeq) return false;
    if (window.__phOrbRuntime && !window.__phOrbRuntime.destroyed) return true;
    execHostScript('tw-uniphone-orb-script', code);
    return true;
  }

  function ensureSharedFloorCss(cssText) {
    if (!cssText || document.getElementById('ph-omni-flat-style')) return;
    const st = document.createElement('style');
    st.id = 'ph-omni-flat-style';
    st.textContent = cssText;
    (document.head || document.documentElement).appendChild(st);
    runtime.cleanupFns.push(() => { try { st.remove(); } catch (_) {} });
  }

  async function mountCompanionModules(seq, forceBubble) {
    const meta = currentCardSuiteMeta();
    const mods = (meta && isPlainObj(meta.modules))
      ? meta.modules
      : { bubble: true, options: true, dice: true, varbar: true };
    const bundle = await loadSuiteBundle(false);
    const modMap = (bundle && bundle.modules) ? bundle.modules : {};
    if (seq !== mountSeq) return;

    const runList = (modKey, skipCheck) => {
      if (!forceBubble && mods[modKey] === false) return;
      if (forceBubble && modKey !== 'bubble') return;
      const mod = modMap && modMap[modKey];
      if (!mod || !Array.isArray(mod.scripts)) return;
      mod.scripts.forEach((sc) => {
        if (!sc || !sc.content) return;
        if (typeof skipCheck === 'function' && skipCheck(sc.id)) return;
        try {
          execHostScript(`tw-up-rt-${sc.id}`, sc.content);
        } catch (err) {
          console.error(`[UniPhone] 运行套件脚本 ${sc.id} 失败:`, err);
        }
      });
    };

    runList('bubble', (id) => {
      if (id === 'tw-uniphone-media-library') return !!window.__phMedia;
      if (id === 'tw-uniphone-avatar-bubble') return !!(window.__phAvatarBubbleRuntime && !window.__phAvatarBubbleRuntime.destroyed);
      return false;
    });
    if (forceBubble) return;

    // 任一楼层面板模块启用时，统一单次注入去重后的公共楼层暗色玻璃样式
    if (mods.options !== false || mods.dice !== false || mods.varbar !== false) {
      ensureSharedFloorCss(bundle && bundle.sharedFloorCss);
    }
    runList('options', () => !!(window.__xyOptionsBridgeRuntime && !window.__xyOptionsBridgeRuntime.destroyed));
    runList('dice', () => !!(window.__xyOptionsBridgeRuntime && !window.__xyOptionsBridgeRuntime.destroyed) || !!(window.__twDiceHydratorRuntime && !window.__twDiceHydratorRuntime.destroyed));
    runList('varbar', () => !!(window.__phVarToolboxRuntime && !window.__phVarToolboxRuntime.destroyed));
  }

  async function openBubbleManager() {
    if (window.__phBubble && typeof window.__phBubble.openManager === 'function') {
      window.__phBubble.openManager();
      return true;
    }
    const meta = currentCardSuiteMeta();
    if (meta && isPlainObj(meta.modules) && meta.modules.bubble === false) {
      throw new Error('当前卡未开启「对话头像气泡」模块，可在套件管理中勾选启用');
    }
    await mountCompanionModules(mountSeq, true);
    if (window.__phBubble && typeof window.__phBubble.openManager === 'function') {
      window.__phBubble.openManager();
      return true;
    }
    throw new Error('头像气泡管理器暂未就绪，请重新打开卡片后再试');
  }

  function destroyCompanionRuntimes() {
    const keys = [
      '__phOrbRuntime',
      '__phAvatarBubbleRuntime',
      '__xyOptionsBridgeRuntime',
      '__twDiceHydratorRuntime',
      '__phVarToolboxRuntime',
      '__twVarToolboxCheatBridge',
    ];
    keys.forEach((k) => {
      try {
        if (window[k] && typeof window[k].destroy === 'function') {
          window[k].destroy('uniphone-unmount');
        }
      } catch (_) {}
    });
    try {
      if (window.__phMedia && window.__phMedia.music && typeof window.__phMedia.music.destroy === 'function') {
        window.__phMedia.music.destroy();
      }
      if (Object.prototype.hasOwnProperty.call(window, '__phMedia')) delete window.__phMedia;
    } catch (_) {}
    ['#ph-orb-layer', '#ph-orb-style', '#ph-bubble-mgr', '#ph-bubble-mgr-style', '#ph-omni-flat-style'].forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => { try { el.remove(); } catch (_) {} });
    });
  }

  function purgeAllPhoneRoots() {
    document.querySelectorAll('#is-phone-root').forEach((node) => {
      try { if (typeof node.__isphDestroy === 'function') node.__isphDestroy(); } catch (_) {}
      try { node.remove(); } catch (_) {}
    });
  }

  function clearQrFsFlags() {
    try {
      const bar = document.getElementById('qr--bar');
      if (!bar) return;
      bar.removeAttribute('data-tw-fs-qr-empty');
      bar.querySelectorAll('[data-tw-fs-dup]').forEach((el) => el.removeAttribute('data-tw-fs-dup'));
    } catch (_) {}
  }

  async function mountUniPhone(opts) {
    opts = opts || {};
    if (opts.reason === 'ext-fallback' && (runtime.mounted || mountInFlight)) {
      return { mounted: runtime.mounted, skipped: true };
    }
    const seq = ++mountSeq;
    mountInFlight = true;
    // 若由酒馆助手启动器触发或同卡刷新，保留酒馆助手已原生拉起的伴随脚本，绝不先杀再重跑；换卡时才彻底清理旧卡伴随运行时
    const keepCompanions = opts.reason === 'th-script' || (runtime.cardAvatar && opts.cardAvatar && runtime.cardAvatar === opts.cardAvatar && opts.reason !== 'post-inject');
    unmountUniPhone({ keepSeq: true, keepCompanions });

    try {
      installHostBridges(opts.helperWindow || null);

      if (!window.__kdnMedia) {
        try {
          const msCode = await loadCachedPayload('mediaJs', 'payload/media-service.js', 'mediaSha256');
          if (seq !== mountSeq) return { mounted: false, superseded: true };
          execHostScript('tw-uniphone-media-script', msCode);
        } catch (msErr) {
          console.warn('[UniPhone] media-service load warn:', msErr);
        }
      }

      const phHtml = await loadCachedPayload('phoneHtml', 'payload/phone.html', 'phoneSha256');
      if (seq !== mountSeq) return { mounted: false, superseded: true };

      const tpl = document.createElement('template');
      tpl.innerHTML = phHtml.trim();
      const rootEl = tpl.content.querySelector('#is-phone-root');
      if (!rootEl) throw new Error('phone.html 缺少 #is-phone-root');

      purgeAllPhoneRoots();

      const scripts = Array.from(rootEl.querySelectorAll('script'));
      const scriptTexts = scripts.map((s) => { const txt = s.textContent; s.remove(); return txt; });
      document.body.appendChild(rootEl);

      for (const code of scriptTexts) {
        const sc = document.createElement('script');
        sc.setAttribute('data-tw-uniphone-boot', '1');
        sc.textContent = code;
        rootEl.appendChild(sc);
      }

      const charm = rootEl.querySelector('[data-ph="charm"]');
      if (charm && !charm.__twBound) {
        charm.__twBound = true;
        charm.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          togglePhone();
        });
      }

      runtime.mounted = true;
      runtime.helperWindow = opts.helperWindow || null;
      runtime.cardAvatar = opts.cardAvatar || '';

      // 挂载沙盒同款动态粒子轮盘悬浮球 + 本卡已启用的楼层配套套件（气泡/选项/骰子/变量更新栏）
      try { await mountDynamicOrb(seq); } catch (err) { console.error('[UniPhone] orb mount error:', err); }
      try { await mountCompanionModules(seq, false); } catch (err) { console.error('[UniPhone] companion modules mount error:', err); }

      if (opts.autoOpen === true) {
        setTimeout(() => {
          if (seq === mountSeq && runtime.mounted) togglePhone(true);
        }, 180);
      }
      return { mounted: true, root: rootEl };
    } finally {
      if (seq === mountSeq) mountInFlight = false;
    }
  }

  function unmountUniPhone(opts) {
    if (!opts || !opts.keepSeq) {
      mountSeq++;
      mountInFlight = false;
    }
    if (runtime.tickTimer) {
      clearInterval(runtime.tickTimer);
      runtime.tickTimer = 0;
    }
    if (!opts || !opts.keepCompanions) {
      destroyCompanionRuntimes();
    }
    purgeAllPhoneRoots();
    const stageStyle = document.getElementById('ph-fs-host-stage');
    if (stageStyle) stageStyle.remove();
    document.body.classList.remove('ph-fs-story-stage', 'ph-fs-story-dock', 'ph-fs-phone-cover');
    clearQrFsFlags();

    while (runtime.cleanupFns.length) {
      try { runtime.cleanupFns.pop()(); } catch (_) {}
    }
    try {
      const ctx = getCtx();
      if (ctx && typeof ctx.setExtensionPrompt === 'function') {
        ctx.setExtensionPrompt('tw_uniphone_app_var_rules', '', 1, 2, false, 0);
      }
    } catch (_) {}
    runtime.promptSync = null;
    phoneDirtyWhileClosed = false;
    textStatusMemo = { key: '', value: null };
    restoreHostBridges();
    runtime.mounted = false;
    runtime.helperWindow = null;
    runtime.cardAvatar = '';
  }

  /* ---- 独立管理窗口（魔棒菜单呼出 · 浮窗 / 全屏切换 · 标题栏拖拽 · Esc 关闭） ---- */
  let managerFullscreen = false;
  let modalDragOffset = { x: 0, y: 0 };

  function setManagerFullscreen(on) {
    managerFullscreen = !!on;
    const backdrop = document.getElementById('tw_uniphone_manager_backdrop');
    const modal = document.getElementById('tw_uniphone_manager_modal');
    const fsBtn = document.getElementById('tw_up_modal_fs');
    if (backdrop) backdrop.classList.toggle('is-fullscreen', managerFullscreen);
    if (modal) {
      modalDragOffset = { x: 0, y: 0 };
      modal.style.transform = '';
    }
    if (fsBtn) {
      fsBtn.innerHTML = managerFullscreen
        ? '<i class="fa-solid fa-compress"></i><span>浮窗</span>'
        : '<i class="fa-solid fa-expand"></i><span>全屏</span>';
      fsBtn.title = managerFullscreen ? '切换回居中浮窗' : '切换为全屏管理模式';
    }
  }

  function closeManagerModal() {
    const backdrop = document.getElementById('tw_uniphone_manager_backdrop');
    if (!backdrop) return;
    backdrop.hidden = true;
    backdrop.setAttribute('aria-hidden', 'true');
  }

  function openManagerModal(opts) {
    opts = opts || {};
    const backdrop = document.getElementById('tw_uniphone_manager_backdrop');
    if (!backdrop) return false;
    if (backdrop.parentElement !== document.body) {
      document.body.appendChild(backdrop);
    }
    // 顺手收起魔棒菜单
    const wandMenu = document.getElementById('extensionsMenu');
    if (wandMenu) wandMenu.style.display = 'none';

    if (typeof opts.fullscreen === 'boolean') {
      setManagerFullscreen(opts.fullscreen);
    }
    backdrop.hidden = false;
    backdrop.setAttribute('aria-hidden', 'false');

    if (opts.tab) switchPanelTab(opts.tab);
    populateCharacterSelect();
    renderInstalledCardsList();
    renderDiyVersionList();
    syncAgentNoticeSwitch();
    return true;
  }

  function bindManagerModalChrome() {
    const backdrop = document.getElementById('tw_uniphone_manager_backdrop');
    const modal = document.getElementById('tw_uniphone_manager_modal');
    const dragBar = document.getElementById('tw_up_modal_drag');
    const fsBtn = document.getElementById('tw_up_modal_fs');
    const closeBtn = document.getElementById('tw_up_modal_close');
    if (!backdrop || !modal) return;
    if (backdrop.parentElement !== document.body) {
      document.body.appendChild(backdrop);
    }
    if (backdrop.__twChromeBound) return;
    backdrop.__twChromeBound = true;

    if (fsBtn) fsBtn.addEventListener('click', () => setManagerFullscreen(!managerFullscreen));
    if (closeBtn) closeBtn.addEventListener('click', closeManagerModal);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closeManagerModal();
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !backdrop.hidden) {
        ev.preventDefault();
        closeManagerModal();
      }
    });

    if (dragBar) {
      let drag = null;
      dragBar.addEventListener('pointerdown', (ev) => {
        if (managerFullscreen || window.innerWidth <= 760) return;
        if (ev.button !== 0) return;
        if (ev.target && ev.target.closest && ev.target.closest('button, input, select, a')) return;
        drag = { sx: ev.clientX, sy: ev.clientY, ox: modalDragOffset.x, oy: modalDragOffset.y };
        try { dragBar.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      dragBar.addEventListener('pointermove', (ev) => {
        if (!drag) return;
        const maxX = Math.max(0, Math.round((window.innerWidth - modal.offsetWidth) / 2) + 120);
        const maxY = Math.max(0, Math.round((window.innerHeight - modal.offsetHeight) / 2) + 80);
        const nx = Math.max(-maxX, Math.min(maxX, drag.ox + (ev.clientX - drag.sx)));
        const ny = Math.max(-maxY, Math.min(maxY, drag.oy + (ev.clientY - drag.sy)));
        modalDragOffset = { x: nx, y: ny };
        modal.style.transform = `translate(${nx}px, ${ny}px)`;
      });
      const endDrag = () => { drag = null; };
      dragBar.addEventListener('pointerup', endDrag);
      dragBar.addEventListener('pointercancel', endDrag);
    }
  }

  function mountWandMenuEntry(attempt) {
    if (document.getElementById('tw_uniphone_wand_container')) return true;
    const menu = document.getElementById('extensionsMenu');
    if (!menu) {
      if ((attempt || 0) < 24) {
        setTimeout(() => mountWandMenuEntry((attempt || 0) + 1), 250);
      }
      return false;
    }
    const wrap = document.createElement('div');
    wrap.id = 'tw_uniphone_wand_container';
    wrap.className = 'extension_container';
    wrap.innerHTML =
      '<div id="tw_uniphone_wand_item" class="list-group-item flex-container flexGap5 interactable" tabindex="0" title="打开 UniPhone 通用套件管理窗口（浮窗 / 全屏）">' +
        '<i class="fa-solid fa-mobile-screen-button"></i>' +
        '<span>UniPhone 套件管理</span>' +
      '</div>';
    menu.appendChild(wrap);

    const item = wrap.querySelector('#tw_uniphone_wand_item');
    const trigger = (ev) => {
      if (ev) { ev.preventDefault(); ev.stopPropagation(); }
      openManagerModal();
    };
    if (item) {
      item.addEventListener('click', trigger);
      item.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') trigger(ev);
      });
    }
    const wandBtn = document.getElementById('extensionsMenuButton');
    if (wandBtn && wandBtn.style.display === 'none') wandBtn.style.display = '';
    return true;
  }

  /* ---- 面板 UI：Tab 切换 / 体检卡片 / 已装卡管理 / DIY 版本管理 / 内联 Agent 提醒 ---- */
  function switchPanelTab(tabKey) {
    document.querySelectorAll('#tw_uniphone_manager_modal .tw-up-tab').forEach((btn) => {
      const on = btn.getAttribute('data-tw-up-tab') === tabKey;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('#tw_uniphone_manager_modal .tw-up-pane').forEach((pane) => {
      pane.classList.toggle('is-active', pane.getAttribute('data-tw-up-pane') === tabKey);
    });
    if (tabKey === 'cards') renderInstalledCardsList();
    if (tabKey === 'diy') renderDiyVersionList();
    if (tabKey === 'tools') syncAgentNoticeSwitch();
  }

  function populateCharacterSelect() {
    const sel = document.getElementById('tw_up_char_sel');
    if (!sel) return;
    const ctx = getCtx();
    const chars = (ctx && Array.isArray(ctx.characters)) ? ctx.characters : [];
    const settings = getSettings();
    const prev = sel.value || settings.lastTargetAvatar || '';
    sel.innerHTML = '';

    if (!chars.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '（暂未读取到角色卡，请点击右侧刷新）';
      sel.appendChild(opt);
      updateInstalledCountBadge();
      return;
    }

    chars.forEach((c) => {
      if (!c || !c.avatar) return;
      const opt = document.createElement('option');
      opt.value = c.avatar;
      const mark = cardHasUniPhone(c) ? ' [已装 UniPhone]' : '';
      opt.textContent = `${c.name || c.avatar}${mark}`;
      sel.appendChild(opt);
    });

    if (prev && Array.from(sel.options).some((o) => o.value === prev)) {
      sel.value = prev;
    } else {
      const active = ctx && ctx.characters && ctx.characters[ctx.characterId];
      if (active && active.avatar) sel.value = active.avatar;
    }
    updateInstalledCountBadge();
    refreshSelectedCardDiag();
  }

  function updateInstalledCountBadge() {
    const ctx = getCtx();
    const chars = (ctx && Array.isArray(ctx.characters)) ? ctx.characters : [];
    const cnt = chars.filter((c) => c && cardHasUniPhone(c)).length;
    const badge = document.getElementById('tw_up_cards_cnt');
    if (badge) badge.textContent = String(cnt);
  }

  async function refreshSelectedCardDiag() {
    const sel = document.getElementById('tw_up_char_sel');
    const box = document.getElementById('tw_up_diag');
    if (!sel || !box) return;
    const avatar = sel.value;
    if (!avatar) {
      box.textContent = '请选择一张角色卡以查看自动识别结果。';
      return;
    }
    box.textContent = '正在扫描角色卡结构与旧状态栏…';
    try {
      const card = await stPostJson('/api/characters/get', { avatar_url: avatar });
      const d = inspectCardObject(card);
      const tone = d.cardType === 'mvu-zod' ? 'is-info' : (d.cardType === 'text-status' ? 'is-warn' : 'is-ok');
      const legacyInfo = [];
      if (d.summaries.length) legacyInfo.push(`识别到 ${d.summaries.length} 个折叠状态块（${d.summaries.slice(0, 4).join(' / ')}）`);
      if (d.legacyBooks.length) legacyInfo.push(`旧状态栏世界书条目 ${d.legacyBooks.length} 条（${d.legacyBooks.map((b) => b.name + (b.disabled ? '[已停用]' : '[启用中]')).join('、')}）`);
      if (d.legacyRegexes.length) legacyInfo.push(`旧状态栏正则 ${d.legacyRegexes.length} 条（${d.legacyRegexes.map((r) => r.name + (r.disabled ? '[已停用]' : '[启用中]')).join('、')}）`);
      if (d.legacyScripts.length) legacyInfo.push(`旧手机/状态栏脚本 ${d.legacyScripts.length} 条`);
      if (d.detectedMvuRoot) legacyInfo.push(`MVU 子根：${d.detectedMvuRoot}`);
      if (!legacyInfo.length) legacyInfo.push('未发现冲突的旧状态栏条目/正则/脚本，可直接接入通用套件');

      box.innerHTML =
        `<div class="tw-up-diag-hd"><b>${escHtml(d.cardName)}</b><span class="tw-up-badge ${tone}">${escHtml(d.cardTypeLabel)}</span></div>` +
        `<div>世界书 ${d.totalBookEntries} 条 · 正则 ${d.totalRegexes} 条 · 脚本 ${d.totalScripts} 条 · ${d.installed ? '<b style="color:#6ce0aa">已装 UniPhone</b>' : '未装 UniPhone'}</div>` +
        `<div style="opacity:.86">${escHtml(legacyInfo.join('；'))}</div>`;
    } catch (e) {
      box.textContent = `体检失败：${e.message}`;
    }
  }

  function listInstalledCharacters() {
    const ctx = getCtx();
    const chars = (ctx && Array.isArray(ctx.characters)) ? ctx.characters : [];
    return chars.filter((c) => c && c.avatar && cardHasUniPhone(c));
  }

  async function renderInstalledCardsList() {
    const listEl = document.getElementById('tw_up_cards_list');
    if (!listEl) return;
    const meta = await loadPayloadMeta().catch(() => null);
    const installed = listInstalledCharacters();
    updateInstalledCountBadge();

    if (!installed.length) {
      listEl.innerHTML = '<div class="tw-up-empty">当前还没有角色卡安装 UniPhone，可在「注入与适配」页签一键接入。</div>';
      return;
    }

    listEl.innerHTML = installed.map((c) => {
      const m = (c.data && c.data.extensions && c.data.extensions.tw_uniphone_suite) || {};
      const upToDate = !!(meta && m.phoneSha256 === meta.phoneSha256 && (!meta.modulesSha256 || m.modulesSha256 === meta.modulesSha256));
      const mods = isPlainObj(m.modules) ? m.modules : {};
      const modChips = [
        '手机+轮盘球',
        mods.bubble ? '气泡头像' : '',
        mods.options ? '行动选项' : '',
        mods.dice ? '骰子' : '',
        mods.varbar ? '万金油' : '',
        mods.memory ? 'MVU记忆' : '',
      ].filter(Boolean);
      const disBooks = (m.disabledLegacy && m.disabledLegacy.bookIds && m.disabledLegacy.bookIds.length) || 0;
      const disRegex = (m.disabledLegacy && m.disabledLegacy.regexIds && m.disabledLegacy.regexIds.length) || 0;
      const disScripts = (m.disabledLegacy && m.disabledLegacy.scriptIds && m.disabledLegacy.scriptIds.length) || 0;
      const disCount = disBooks + disRegex + disScripts;
      const hasLegacyHidden = disCount > 0 || m.disableLegacy === true;
      const modeBadge = hasLegacyHidden
        ? (m.autoAdapt === false ? '纯小手机（已关旧状态栏）' : '已关旧状态栏并适配')
        : '保留原版状态栏';

      return `<div class="tw-up-item" data-tw-card-avatar="${escHtml(c.avatar)}">
        <div class="tw-up-item-top">
          <b>${escHtml(c.name || c.avatar)}</b>
          <span class="tw-up-badge ${upToDate ? 'is-ok' : 'is-warn'}">${upToDate ? '最新' : '可升级'}</span>
        </div>
        <div class="tw-up-item-meta">
          <span>版本 ${escHtml(m.buildLabel || m.version || '旧版')}</span>
          <span>· 模块：${escHtml(modChips.join(' / '))}</span>
          ${m.worldbookMode === 'linked' ? `<span class="tw-up-badge is-info">独立世界书：${escHtml(m.linkedWorldbook || '')}</span>` : ''}
          <span class="tw-up-badge ${hasLegacyHidden ? 'is-info' : ''}">${escHtml(modeBadge)}${disCount ? `（条目${disBooks}/正则${disRegex}）` : ''}</span>
        </div>
        <div class="tw-up-item-acts">
          <button type="button" class="menu_button" data-tw-card-act="upgrade" data-avatar="${escHtml(c.avatar)}">
            <i class="fa-solid fa-arrow-up"></i><span>${upToDate ? '重新同步' : '一键升级'}</span>
          </button>
          <button type="button" class="menu_button" data-tw-card-act="diff" data-avatar="${escHtml(c.avatar)}">
            <i class="fa-solid fa-code-compare"></i><span>差异升级</span>
          </button>
          <button type="button" class="menu_button" data-tw-card-act="backup" data-avatar="${escHtml(c.avatar)}">
            <i class="fa-solid fa-floppy-disk"></i><span>备份</span>
          </button>
          ${hasLegacyHidden ? `<button type="button" class="menu_button" data-tw-card-act="restore" data-avatar="${escHtml(c.avatar)}"><i class="fa-solid fa-rotate-left"></i><span>还原旧状态栏</span></button>` : ''}
          <button type="button" class="menu_button" data-tw-card-act="uninstall" data-avatar="${escHtml(c.avatar)}">
            <i class="fa-solid fa-trash-can"></i><span>卸载</span>
          </button>
        </div>
      </div>`;
    }).join('');
  }

  /* ---- DIY 版本管理（直连 localStorage['tw_diy_apps_v1' / 'tw_diy_mods_v1' / 'tw_diy_history_v1']） ---- */
  function readDiyStorage() {
    let apps = [], mods = [], hist = { apps: {}, mods: {} };
    try { apps = JSON.parse(localStorage.getItem(DIY_APPS_KEY) || '[]'); } catch (_) {}
    try { mods = JSON.parse(localStorage.getItem(DIY_MODS_KEY) || '[]'); } catch (_) {}
    try { hist = JSON.parse(localStorage.getItem(DIY_HIST_KEY) || '{}'); } catch (_) {}
    return {
      apps: Array.isArray(apps) ? apps : [],
      mods: Array.isArray(mods) ? mods : [],
      hist: { apps: isPlainObj(hist && hist.apps) ? hist.apps : {}, mods: isPlainObj(hist && hist.mods) ? hist.mods : {} },
    };
  }

  function rollbackDiyItem(kind, id, targetVer) {
    const root = document.getElementById('is-phone-root');
    if (root && root.__tw && root.__tw.diy && typeof root.__tw.diy.rollbackVersion === 'function') {
      const res = root.__tw.diy.rollbackVersion(kind, id, Number(targetVer));
      if (res) {
        refreshMountedPhone();
        return res;
      }
    }
    // 离线直改 localStorage（小手机未挂载时同样可用）
    const store = readDiyStorage();
    const bucket = kind === 'mod' ? 'mods' : 'apps';
    const key = kind === 'mod' ? DIY_MODS_KEY : DIY_APPS_KEY;
    const hList = Array.isArray(store.hist[bucket][id]) ? store.hist[bucket][id] : [];
    const hit = hList.find((x) => Number(x.ver) === Number(targetVer));
    if (!hit || !hit.data) throw new Error('未找到该历史版本快照');
    const items = store[bucket].slice();
    const idx = items.findIndex((x) => x.id === id);
    const curVer = idx >= 0 ? (Number(items[idx].version) || 1) : 1;
    const restored = cloneJson(hit.data);
    restored.version = curVer + 1;
    restored.updatedAt = Date.now();
    if (idx >= 0) items[idx] = restored;
    else items.unshift(restored);
    localStorage.setItem(key, JSON.stringify(items));
    hList.unshift({ ver: restored.version, ts: restored.updatedAt, note: `插件面板回退至 v${targetVer}`, name: restored.name, data: cloneJson(restored) });
    store.hist[bucket][id] = hList.slice(0, 10);
    localStorage.setItem(DIY_HIST_KEY, JSON.stringify(store.hist));
    refreshMountedPhone();
    return restored;
  }

  function downloadJsonFile(obj, filename) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderDiyVersionList() {
    const listEl = document.getElementById('tw_up_diy_list');
    const cntEl = document.getElementById('tw_up_diy_cnt');
    const store = readDiyStorage();
    const total = store.apps.length + store.mods.length;
    if (cntEl) cntEl.textContent = String(total);
    if (!listEl) return;

    if (!total) {
      listEl.innerHTML = '<div class="tw-up-empty">暂无 DIY 微应用或拓展包。在小手机打开「DIY 工坊」创建或安装模板后，这里会自动记录每次改版版本。</div>';
      return;
    }

    const rows = [];
    store.apps.forEach((a) => {
      const hList = Array.isArray(store.hist.apps[a.id]) ? store.hist.apps[a.id] : [];
      const curVer = Number(a.version) || 1;
      const optsHtml = hList.length
        ? hList.map((hv) => `<option value="${hv.ver}">v${hv.ver} · ${escHtml(hv.note || '保存')} (${new Date(hv.ts || Date.now()).toLocaleTimeString().slice(0, 5)})</option>`).join('')
        : `<option value="${curVer}">v${curVer} · 当前版</option>`;
      rows.push(`<div class="tw-up-item" data-diy-kind="app" data-diy-id="${escHtml(a.id)}">
        <div class="tw-up-item-top">
          <b>${escHtml(a.name || a.id)}</b>
          <span class="tw-up-badge is-info">${a.engine === 'sandbox' ? 'HTML5 沙盒' : '积木 DSL'} · v${curVer}</span>
        </div>
        <div class="tw-up-item-meta">
          <span>作用域：${a.scope === 'chat' ? '仅本聊天' : '全局'}</span>
          <span>· 历史快照：${hList.length || 1} 版</span>
        </div>
        <div class="tw-up-item-acts">
          <select class="text_pole" data-diy-ver-sel>${optsHtml}</select>
          <button type="button" class="menu_button" data-diy-act="rollback"${hList.length < 2 ? ' disabled' : ''}>回退此版</button>
          <button type="button" class="menu_button" data-diy-act="export">导出</button>
        </div>
      </div>`);
    });

    store.mods.forEach((m) => {
      const hList = Array.isArray(store.hist.mods[m.id]) ? store.hist.mods[m.id] : [];
      const curVer = Number(m.version) || 1;
      const optsHtml = hList.length
        ? hList.map((hv) => `<option value="${hv.ver}">v${hv.ver} · ${escHtml(hv.note || '保存')}</option>`).join('')
        : `<option value="${curVer}">v${curVer} · 当前版</option>`;
      rows.push(`<div class="tw-up-item" data-diy-kind="mod" data-diy-id="${escHtml(m.id)}">
        <div class="tw-up-item-top">
          <b>${escHtml(m.name || m.id)}</b>
          <span class="tw-up-badge ${m.enabled !== false ? 'is-ok' : 'is-warn'}">拓展包 · v${curVer} · ${m.enabled !== false ? '启用' : '停用'}</span>
        </div>
        <div class="tw-up-item-meta">
          <span>类型：${escHtml(m.kind || 'mod')}</span>
          <span>· 历史快照：${hList.length || 1} 版</span>
        </div>
        <div class="tw-up-item-acts">
          <select class="text_pole" data-diy-ver-sel>${optsHtml}</select>
          <button type="button" class="menu_button" data-diy-act="rollback"${hList.length < 2 ? ' disabled' : ''}>回退此版</button>
          <button type="button" class="menu_button" data-diy-act="export">导出</button>
        </div>
      </div>`);
    });

    listEl.innerHTML = rows.join('');
  }

  function showInlineAgentConfirm(message, onConfirm) {
    if (isAgentNoticeMuted()) {
      onConfirm();
      return;
    }
    const box = document.getElementById('tw_up_agent_box');
    const txt = document.getElementById('tw_up_agent_msg');
    const chk = document.getElementById('tw_up_agent_dontask');
    if (!box || !txt) { onConfirm(); return; }
    pendingAgentAction = onConfirm;
    txt.textContent = message;
    if (chk) chk.checked = false;
    box.hidden = false;
  }

  function updateInjectButtonLabel() {
    const chk = document.getElementById('tw_up_dup_first');
    const btn = document.getElementById('tw_up_inject');
    if (!chk || !btn) return;
    const span = btn.querySelector('span');
    if (span) span.textContent = chk.checked ? '复制并注入套件' : '直接注入当前选卡';
  }

  function onChatChanged() {
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = 0;
    }
    textStatusMemo = { key: '', value: null };
    const ctx = getCtx();
    const ch = ctx && ctx.characters && ctx.characters[ctx.characterId];
    if (!ch || !cardHasUniPhone(ch)) {
      if (runtime.mounted || mountInFlight) unmountUniPhone();
      return;
    }
    const expectedAvatar = ch.avatar || '';
    // 修复：从已装卡 A 直切另一张已装卡 B 时，必须重挂 B 的伴随模块与动态提示词，不能继续滞留卡 A 状态
    if (runtime.mounted && runtime.cardAvatar && runtime.cardAvatar !== expectedAvatar) {
      mountUniPhone({ cardAvatar: expectedAvatar, reason: 'card-switch', autoOpen: false }).catch((err) => {
        console.error('[UniPhone] card-switch remount failed:', err);
      });
      return;
    }
    // 同一张卡切换不同聊天存档时，重新同步动态 APP 变量提示词并按需刷新小手机
    if (runtime.mounted && runtime.cardAvatar === expectedAvatar) {
      const r = document.getElementById('is-phone-root');
      try { if (r && r.__tw && r.__tw.varRules) r.__tw.varRules.sync({ force: true }); } catch (_) {}
      refreshMountedPhone();
      return;
    }
    fallbackTimer = setTimeout(() => {
      fallbackTimer = 0;
      const nowCtx = getCtx();
      const nowCh = nowCtx && nowCtx.characters && nowCtx.characters[nowCtx.characterId];
      if (!nowCh || nowCh.avatar !== expectedAvatar) return;
      if ((!runtime.mounted || runtime.cardAvatar !== expectedAvatar) && !mountInFlight && cardHasUniPhone(nowCh)) {
        mountUniPhone({ cardAvatar: expectedAvatar, reason: 'ext-fallback', autoOpen: false }).catch((err) => {
          console.error('[UniPhone] fallback mount failed:', err);
        });
      }
    }, 900);
  }

  async function init() {
    const ctx = getCtx();
    if (!ctx) return;

    if (!document.getElementById('tw_uniphone_suite_settings')) {
      let html = '';
      if (typeof ctx.renderExtensionTemplateAsync === 'function') {
        try {
          html = await ctx.renderExtensionTemplateAsync(`third-party/${EXT_FOLDER}`, 'settings');
        } catch (_) {}
      }
      if (!html) {
        const res = await fetch(`${EXT_BASE}/settings.html`);
        html = await res.text();
      }
      const container = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
      if (container) jQuery(container).append(html);
    }

    const settings = getSettings();

    // 将独立浮窗/全屏管理窗口移挂到 body 顶层，并挂载魔棒菜单入口
    bindManagerModalChrome();
    mountWandMenuEntry(0);

    // 绑定 4 页签切换
    document.querySelectorAll('#tw_uniphone_manager_modal .tw-up-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchPanelTab(btn.getAttribute('data-tw-up-tab')));
    });

    // 扩展抽屉轻量入口按钮
    const stubOpen = document.getElementById('tw_up_stub_open');
    if (stubOpen) stubOpen.addEventListener('click', () => openManagerModal({ fullscreen: false }));
    const stubOpenFs = document.getElementById('tw_up_stub_open_fs');
    if (stubOpenFs) stubOpenFs.addEventListener('click', () => openManagerModal({ fullscreen: true }));

    // 绑定模块复选框与复制副本开关
    const bindChk = (id, key, onChg) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.checked = settings[key] !== false;
      el.addEventListener('change', () => {
        settings[key] = !!el.checked;
        saveSettings();
        if (onChg) onChg(el.checked);
      });
    };
    bindChk('tw_up_dup_first', 'duplicateFirst', updateInjectButtonLabel);
    bindChk('tw_up_mod_bubble', 'modBubble');
    bindChk('tw_up_mod_options', 'modOptions');
    bindChk('tw_up_mod_dice', 'modDice');
    bindChk('tw_up_mod_varbar', 'modVarbar');
    bindChk('tw_up_mod_memory', 'modMemory');
    const savedMode = normalizeLegacyMode(settings);
    document.querySelectorAll('#tw_uniphone_manager_modal input[name="tw_up_legacy_mode"]').forEach((rad) => {
      rad.checked = rad.value === savedMode;
      rad.addEventListener('change', () => {
        if (!rad.checked) return;
        settings.legacyMode = rad.value;
        settings.disableLegacy = rad.value !== 'keep';
        saveSettings();
      });
    });
    const savedWbMode = settings.worldbookMode === 'linked' ? 'linked' : 'embedded';
    document.querySelectorAll('#tw_uniphone_manager_modal input[name="tw_up_wb_mode"]').forEach((rad) => {
      rad.checked = rad.value === savedWbMode;
      rad.addEventListener('change', () => {
        if (!rad.checked) return;
        settings.worldbookMode = rad.value === 'linked' ? 'linked' : 'embedded';
        saveSettings();
      });
    });
    updateInjectButtonLabel();

    // 类 Agent 额度消耗提醒全局开关
    const agSw = document.getElementById('tw_up_agent_notice_sw');
    if (agSw) {
      syncAgentNoticeSwitch();
      agSw.addEventListener('change', () => {
        setAgentNoticeMuted(!agSw.checked);
        notify(agSw.checked ? '已开启类 Agent 额度消耗提醒' : '已关闭类 Agent 额度消耗提醒', 'info');
      });
    }
    window.addEventListener('tw-agent-notice-changed', syncAgentNoticeSwitch);

    const hasTh = !!(document.querySelector('link[href*="JS-Slash-Runner"]') || window.TavernHelper);
    document.querySelectorAll('[data-tw-up-th]').forEach((el) => {
      el.textContent = hasTh ? '酒馆助手就绪' : '插件宿主直接挂载模式';
      el.className = 'tw-up-badge ' + (hasTh ? 'is-ok' : 'is-warn');
    });

    loadPayloadMeta().then((m) => {
      const verText = m.buildLabel || m.version || 'UniPhone v1.0.0';
      const hashText = `载荷 ${String(m.phoneSha256 || '').slice(0, 12)} · ${m.appCount || 29} APP`;
      document.querySelectorAll('[data-tw-up-ver]').forEach((el) => { el.textContent = verText; });
      document.querySelectorAll('[data-tw-up-hash]').forEach((el) => { el.textContent = hashText; });
    }).catch((e) => appendLog(`读取载荷信息失败：${e.message}`));

    populateCharacterSelect();
    renderDiyVersionList();

    const sel = document.getElementById('tw_up_char_sel');
    if (sel) {
      sel.addEventListener('change', () => {
        settings.lastTargetAvatar = sel.value;
        saveSettings();
        refreshSelectedCardDiag();
      });
    }

    const bindBtn = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    bindBtn('tw_up_refresh', async () => {
      if (typeof ctx.getCharacters === 'function') {
        try { await ctx.getCharacters(); } catch (_) {}
      }
      populateCharacterSelect();
      notify('已刷新角色卡列表', 'info');
    });

    bindBtn('tw_up_dryrun', async () => {
      const avatar = sel && sel.value;
      if (!avatar) { notify('请先选择一张角色卡', 'warning'); return; }
      try {
        const rep = await dryRunInject(avatar, buildModuleOptionsFromUi());
        appendLog([
          '=== Dry-Run 套件注入预览（未写入任何文件） ===',
          `目标卡：${rep.cardName} (${rep.avatarUrl}) · 识别类型：${rep.cardTypeLabel}`,
          `状态栏策略：${rep.legacyModeLabel}`,
          `操作模式：${rep.duplicateFirst ? '先复制独立副本再注入（原卡零改动）' : '直接写入所选卡'}`,
          `载荷版本：${rep.payloadVersion} (${rep.phoneSha256.slice(0, 16)}…)`,
          `保留原卡世界书：${rep.keptBookEntries} 条（将停用旧状态栏条目 ${rep.willDisableBooks.length} 条${rep.willDisableBooks.length ? '：' + rep.willDisableBooks.map((b) => b.name).join('、') : ''}，新增套件规则 ${rep.injectingBookEntries.length} 条）`,
          `保留原卡正则：${rep.keptRegexes} 条（将停用旧状态栏正则 ${rep.willDisableRegexes.length} 条，新增套件正则 ${rep.injectingRegexes.length} 条）`,
          `保留原卡脚本：${rep.keptScripts} 条（将停用旧状态栏脚本 ${rep.willDisableScripts.length} 条，写入脚本 ${rep.injectingScripts.length} 条）`,
          rep.injectingBookEntries.length ? `新增世界书：${rep.injectingBookEntries.join('、')}` : '',
        ].filter(Boolean).join('\n'));
      } catch (e) {
        appendLog(`Dry-Run 失败：${e.message}`);
        notify(e.message, 'error');
      }
    });

    bindBtn('tw_up_inject', async () => {
      const avatar = sel && sel.value;
      if (!avatar) { notify('请先选择一张角色卡', 'warning'); return; }
      try {
        appendLog('正在执行套件注入、旧状态栏安全停用与回读校验…');
        const res = await injectIntoCharacter(avatar, buildModuleOptionsFromUi());
        populateCharacterSelect();
        if (sel) sel.value = res.targetAvatar;
        refreshSelectedCardDiag();
        renderInstalledCardsList();
        appendLog([
          '=== 注入成功（已回读核验） ===',
          res.duplicatedFrom ? `已从原卡「${res.duplicatedFrom}」复制独立副本：${res.targetAvatar}` : `已更新：${res.targetAvatar}`,
          `显示名：${res.targetName} · 识别类型：${res.cardTypeLabel}`,
          `状态栏策略：${res.legacyModeLabel}`,
          `已校验脚本 (${res.verifiedScripts.length})：${res.verifiedScripts.join(', ')}`,
          `已校验正则 (${res.verifiedRegexes.length})：${res.verifiedRegexes.join(', ') || '无'}`,
          `原卡世界书完整保留 ${res.preservedBookEntries} 条 + 新增套件规则 ${res.addedBookCount} 条`,
          `已非破坏性停用旧状态栏：世界书条目 ${(res.disabledLegacy.bookIds || []).length} 条 / 正则 ${(res.disabledLegacy.regexIds || []).length} 条 / 脚本 ${(res.disabledLegacy.scriptIds || []).length} 条（可随时一键还原）`,
        ].join('\n'));
        notify(`已注入「${res.targetName}」并回读通过`, 'success');
      } catch (e) {
        appendLog(`注入失败：${e.message}`);
        notify(e.message, 'error');
      }
    });

    bindBtn('tw_up_agent_adapt', () => {
      const avatar = sel && sel.value;
      if (!avatar) { notify('请先选择一张角色卡', 'warning'); return; }
      showInlineAgentConfirm(
        '「AI 深度识别适配」属于类 Agent 分析能力，将携带当前卡开局与世界书片段发起 1 次额外模型请求，比正常游玩 RP 更消耗 API 额度。仅当常规零额度规则解析未能完整匹配非标准状态栏时需要使用。确认继续？',
        async () => {
          try {
            appendLog('正在调用模型深度分析角色卡状态栏结构…');
            const map = await runAgentCardAdapt(avatar);
            appendLog(`=== AI 深度识别适配完成 ===\n${JSON.stringify(map, null, 2)}`);
            notify('AI 深度识别适配规则已写入该卡', 'success');
          } catch (e) {
            appendLog(`AI 深度识别失败：${e.message}`);
            notify(e.message, 'error');
          }
        }
      );
    });

    bindBtn('tw_up_agent_cancel', () => {
      const box = document.getElementById('tw_up_agent_box');
      if (box) box.hidden = true;
      pendingAgentAction = null;
    });

    bindBtn('tw_up_agent_ok', () => {
      const box = document.getElementById('tw_up_agent_box');
      const chk = document.getElementById('tw_up_agent_dontask');
      if (chk && chk.checked) setAgentNoticeMuted(true);
      if (box) box.hidden = true;
      const fn = pendingAgentAction;
      pendingAgentAction = null;
      if (typeof fn === 'function') fn();
    });

    // Tab 2 已装卡操作委托
    const cardsListEl = document.getElementById('tw_up_cards_list');
    if (cardsListEl) {
      cardsListEl.addEventListener('click', async (ev) => {
        const btn = ev.target && ev.target.closest && ev.target.closest('[data-tw-card-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-tw-card-act');
        const avatar = btn.getAttribute('data-avatar');
        if (!avatar) return;
        btn.disabled = true;
        try {
          if (act === 'upgrade') {
            appendLog(`正在升级 ${avatar} …`);
            const res = await upgradeCharacter(avatar);
            appendLog(`升级成功：${res.targetName}（脚本 ${res.verifiedScripts.length} · 正则 ${res.verifiedRegexes.length} · 原世界书保留 ${res.preservedBookEntries} 条）`);
            notify(`已升级「${res.targetName}」`, 'success');
          } else if (act === 'diff') {
            const diff = await computeUpgradeDiff(avatar);
            pendingDiffPlan = diff;
            const box = document.getElementById('tw_up_diff_box');
            const titleEl = document.getElementById('tw_up_diff_title');
            const listBox = document.getElementById('tw_up_diff_list');
            if (titleEl) titleEl.textContent = `差异升级审查 · ${diff.cardName}`;
            if (listBox) {
              const kindName = { script: '脚本', regex: '正则', worldbook: '世界书' };
              const stTag = { new: ['新增', 'is-ok'], changed: ['有更新', 'is-warn'], same: ['一致', ''] };
              listBox.innerHTML = diff.items.map((it, idx) => {
                const st = stTag[it.status] || stTag.same;
                const checked = it.status !== 'same' ? ' checked' : '';
                return `<label class="tw-up-diff-row">
                  <input type="checkbox" data-diff-idx="${idx}"${checked} />
                  <span class="tw-up-badge ${st[1]}" style="flex:none">${st[0]}</span>
                  <span class="tw-up-badge is-info" style="flex:none">${kindName[it.kind] || it.kind}</span>
                  <span title="${escHtml(it.label)}">${escHtml(it.label)}</span>
                </label>`;
              }).join('');
            }
            if (box) box.hidden = false;
            appendLog(`已生成「${diff.cardName}」升级差异清单（共 ${diff.items.length} 项：新增 ${diff.items.filter((x) => x.status === 'new').length} · 变更 ${diff.items.filter((x) => x.status === 'changed').length} · 一致 ${diff.items.filter((x) => x.status === 'same').length}）。`);
          } else if (act === 'backup') {
            const bk = await backupCharacter(avatar);
            appendLog(`已导出整卡备份：${bk.cardName} (${bk.avatar})，包含世界书、正则与脚本完整快照。`);
            notify(`已导出「${bk.cardName}」整卡备份`, 'success');
          } else if (act === 'restore') {
            const res = await restoreLegacyStatusBar(avatar);
            appendLog(`已还原 ${avatar} 的旧状态栏（恢复世界书条目 ${res.restoredBooks} 条、正则 ${res.restoredRegex} 条、脚本 ${res.restoredScripts} 条）。`);
            notify('已还原旧状态栏', 'info');
          } else if (act === 'uninstall') {
            const res = await uninstallFromCharacter(avatar);
            const active = ctx.characters && ctx.characters[ctx.characterId];
            if (active && active.avatar === avatar) unmountUniPhone();
            appendLog(`已卸载 ${res.avatarUrl}（移除脚本 ${res.removedScripts} · 正则 ${res.removedRegexes} · 世界书 ${res.removedBooks}，原卡已还原）。`);
            notify('卸载完成并已还原原卡', 'info');
          }
          populateCharacterSelect();
          await renderInstalledCardsList();
        } catch (e) {
          appendLog(`操作失败：${e.message}`);
          notify(e.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
    }

    bindBtn('tw_up_diff_cancel', () => {
      const box = document.getElementById('tw_up_diff_box');
      if (box) box.hidden = true;
      pendingDiffPlan = null;
    });

    bindBtn('tw_up_diff_apply', async () => {
      if (!pendingDiffPlan) return;
      const box = document.getElementById('tw_up_diff_box');
      const selectedDiff = { scripts: new Set(), regex: new Set(), worldbook: new Set() };
      document.querySelectorAll('#tw_up_diff_list input[data-diff-idx]:checked').forEach((chk) => {
        const it = pendingDiffPlan.items[Number(chk.getAttribute('data-diff-idx'))];
        if (!it) return;
        if (it.kind === 'script') selectedDiff.scripts.add(it.key);
        else if (it.kind === 'regex') selectedDiff.regex.add(it.key);
        else if (it.kind === 'worldbook') selectedDiff.worldbook.add(it.key);
      });
      const avatar = pendingDiffPlan.avatarUrl;
      try {
        appendLog(`正在按勾选执行差异升级：${pendingDiffPlan.cardName} …`);
        const res = await upgradeCharacter(avatar, selectedDiff);
        if (box) box.hidden = true;
        pendingDiffPlan = null;
        populateCharacterSelect();
        await renderInstalledCardsList();
        appendLog(`差异升级完成：${res.targetName}（写入脚本 ${selectedDiff.scripts.size} / 正则 ${selectedDiff.regex.size} / 世界书 ${selectedDiff.worldbook.size}，未勾选项已保留原卡版本）。`);
        notify(`已完成「${res.targetName}」差异升级`, 'success');
      } catch (e) {
        appendLog(`差异升级失败：${e.message}`);
        notify(e.message, 'error');
      }
    });

    const restoreFileIn = document.getElementById('tw_up_restore_file');
    if (restoreFileIn) {
      restoreFileIn.addEventListener('change', async () => {
        const file = restoreFileIn.files && restoreFileIn.files[0];
        restoreFileIn.value = '';
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          const res = await restoreCharacterFromBackup(parsed);
          populateCharacterSelect();
          await renderInstalledCardsList();
          appendLog(`已从备份还原角色卡：${res.cardName} (${res.avatar})，备份时间 ${res.exportedAt || '未知'}。`);
          notify(`已还原「${res.cardName}」`, 'success');
        } catch (e) {
          appendLog(`备份还原失败：${e.message}`);
          notify(e.message, 'error');
        }
      });
    }

    bindBtn('tw_up_cards_refresh', async () => {
      if (typeof ctx.getCharacters === 'function') {
        try { await ctx.getCharacters(); } catch (_) {}
      }
      await renderInstalledCardsList();
    });

    bindBtn('tw_up_upgrade_all', async () => {
      const list = listInstalledCharacters();
      if (!list.length) { notify('暂无已装 UniPhone 的角色卡', 'info'); return; }
      let ok = 0;
      for (const c of list) {
        try { await upgradeCharacter(c.avatar); ok++; } catch (e) { appendLog(`升级 ${c.name} 失败：${e.message}`); }
      }
      await renderInstalledCardsList();
      appendLog(`批量升级完成：成功 ${ok} / ${list.length} 张卡。`);
      notify(`已完成 ${ok}/${list.length} 张卡升级`, 'success');
    });

    // Tab 3 DIY 版本管理操作委托
    const diyListEl = document.getElementById('tw_up_diy_list');
    if (diyListEl) {
      diyListEl.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest && ev.target.closest('[data-diy-act]');
        if (!btn) return;
        const itemEl = btn.closest('[data-diy-id]');
        if (!itemEl) return;
        const kind = itemEl.getAttribute('data-diy-kind');
        const id = itemEl.getAttribute('data-diy-id');
        const act = btn.getAttribute('data-diy-act');
        try {
          if (act === 'rollback') {
            const verSel = itemEl.querySelector('[data-diy-ver-sel]');
            const ver = Number(verSel && verSel.value);
            const res = rollbackDiyItem(kind, id, ver);
            renderDiyVersionList();
            appendLog(`DIY 回退成功：「${res.name}」已回退至 v${ver}（新版本 v${res.version}）。`);
            notify(`已回退「${res.name}」至 v${ver}`, 'success');
          } else if (act === 'export') {
            const store = readDiyStorage();
            const hit = (kind === 'mod' ? store.mods : store.apps).find((x) => x.id === id);
            if (!hit) return;
            downloadJsonFile({
              schema: 'uniphone/diy-bundle/v1',
              exportedAt: new Date().toISOString(),
              apps: kind === 'app' ? [hit] : [],
              mods: kind === 'mod' ? [hit] : [],
            }, `uniphone-${kind}-${id}-v${hit.version || 1}.unidiy.json`);
            notify(`已导出「${hit.name}」v${hit.version || 1}`, 'info');
          }
        } catch (e) {
          appendLog(`DIY 操作失败：${e.message}`);
          notify(e.message, 'error');
        }
      });
    }

    bindBtn('tw_up_diy_refresh', () => { renderDiyVersionList(); notify('已刷新 DIY 版本列表', 'info'); });
    bindBtn('tw_up_diy_export_all', () => {
      const store = readDiyStorage();
      downloadJsonFile({
        schema: 'uniphone/diy-bundle/v1',
        exportedAt: new Date().toISOString(),
        apps: store.apps,
        mods: store.mods,
      }, 'uniphone-diy-all.unidiy.json');
      notify(`已导出 ${store.apps.length} 应用 + ${store.mods.length} 拓展包`, 'info');
    });

    // Tab 4 工具按钮（执行后自动关闭管理窗，方便立即看小手机）
    bindBtn('tw_up_toggle_phone', () => {
      if (!document.getElementById('is-phone-root')) {
        notify('当前角色卡尚未挂载 UniPhone，请先打开已注入的卡', 'warning');
        return;
      }
      closeManagerModal();
      togglePhone();
    });
    bindBtn('tw_up_toggle_fs', () => {
      if (!document.getElementById('is-phone-root')) {
        notify('当前角色卡尚未挂载 UniPhone，请先打开已注入的卡', 'warning');
        return;
      }
      closeManagerModal();
      toggleFullscreen();
    });
    bindBtn('tw_up_open_cheat', () => {
      closeManagerModal();
      openCheatAt('');
    });

    // 暴露给卡内酒馆助手脚本、动态轮盘悬浮球、楼层万金油工具与调试调用的稳定宿主入口
    window.__twUniPhoneExt = {
      id: EXT_ID,
      version: '1.0.0',
      mount: mountUniPhone,
      unmount: unmountUniPhone,
      isCurrentCardInstalled,
      togglePhone,
      toggleFullscreen,
      openApp,
      openCheatAt,
      openBubbleManager,
      openManager: openManagerModal,
      closeManager: closeManagerModal,
      setManagerFullscreen,
      inspectCardObject,
      dryRunInject,
      injectIntoCharacter,
      upgradeCharacter,
      computeUpgradeDiff,
      backupCharacter,
      restoreCharacterFromBackup,
      restoreLegacyStatusBar,
      uninstallFromCharacter,
      runAgentCardAdapt,
      listInstalledCharacters,
      isAgentNoticeMuted,
      setAgentNoticeMuted,
      refreshCharacters: populateCharacterSelect,
      refreshDiy: renderDiyVersionList,
      getStatus() {
        const root = document.getElementById('is-phone-root');
        return {
          mounted: runtime.mounted,
          hasRoot: !!root,
          cardAvatar: runtime.cardAvatar,
          extBase: EXT_BASE,
          extFolder: EXT_FOLDER,
          fullscreen: !!(root && root.getAttribute('data-ph-fullscreen') === '1'),
          story: root && root.__isphStory ? root.__isphStory.getState() : null,
          agentNoticeMuted: isAgentNoticeMuted(),
          promptSync: runtime.promptSync,
        };
      },
    };

    const ev = ctx.eventTypes || ctx.event_types || {};
    if (ctx.eventSource) {
      if (ev.CHAT_CHANGED) ctx.eventSource.on(ev.CHAT_CHANGED, onChatChanged);
      if (ev.CHARACTER_PAGE_LOADED) ctx.eventSource.on(ev.CHARACTER_PAGE_LOADED, populateCharacterSelect);
      if (ev.MESSAGE_RECEIVED) {
        ctx.eventSource.on(ev.MESSAGE_RECEIVED, () => {
          applyFallbackJsonPatchFromLatestMessage().catch(() => {});
          refreshMountedPhone();
        });
      }
      [ev.MESSAGE_EDITED, ev.MESSAGE_SWIPED].forEach((evName) => {
        if (evName) ctx.eventSource.on(evName, () => refreshMountedPhone());
      });
    }

    onChatChanged();
  }

  async function initOnce() {
    if (initialized) return;
    initialized = true;
    try {
      await init();
    } catch (e) {
      initialized = false;
      console.error(`[${EXT_ID}] init failed:`, e);
    }
  }

  // ST v1.14.0 兼容幂等启动（按 TW D5 第 3.1 节）
  jQuery(initOnce);
  try {
    const ctx = getCtx();
    const ev = ctx && (ctx.eventTypes || ctx.event_types);
    if (ctx && ctx.eventSource && ev && ev.APP_READY) {
      ctx.eventSource.once(ev.APP_READY, initOnce);
    }
  } catch (_) {}
})();
