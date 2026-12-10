/**
 * UniPhone UP 管理面板 · 类 Agent 对话操作窗口（agent-console.js · 第 24B 轮）
 * 功能：
 *  1. 多会话对话记录持久化（本机 IndexedDB `tw_uniphone_agent_db_v1` + localStorage 索引/兜底，绝不污染 stat_data 或主剧情）；
 *  2. 透明可控上下文管理（5 项可勾选上下文挂件、实时预计字数预览、历史保留轮数、手动钉选长期规则、0 额度本地压缩与 AI 精炼压缩）；
 *  3. 安全提案执行闭环（只读自动诊断，写入一律输出可视化「操作提案卡」展示前后差异，经用户点击确认才执行，执行前自动留存快照支持一键撤销）；
 *  4. 零原生弹窗（alert/confirm/prompt 均为 0），全程复用 tw_agent_notice_v1 额度提醒开关。
 */
(function () {
  'use strict';

  const DB_NAME = 'tw_uniphone_agent_db_v1';
  const DB_STORE = 'sessions';
  const INDEX_KEY = 'tw_uniphone_agent_index_v1';
  const FALLBACK_DATA_KEY = 'tw_uniphone_agent_sessions_v1';
  const ACTIVE_SESSION_KEY = 'tw_uniphone_agent_active_v1';
  const MAX_SESSIONS = 40;
  const MAX_MESSAGES_PER_SESSION = 80;

  const DEFAULT_CTX_PREFS = Object.freeze({
    cardDiag: true,
    bridgeCfg: true,
    varRules: true,
    diyAndLogs: false,
    recentChat: false,
    maxHistoryTurns: 8,
  });

  const STARTER_PROMPTS = [
    { label: '分析原卡保留与搭桥方案', kind: 'local-diag' },
    { label: '规划重叠变量取舍与省 Token', text: '请结合当前角色卡体检结果与动态提示词字数，告诉我哪些变量域适合「沿用原卡并搭桥」、哪些适合「字段级合并」，并给出可直接确认执行的操作提案。' },
    { label: '构思一个实用 DIY 积木应用', text: '请针对当前角色卡的题材，帮我设计一个轻量实用的 DIY 积木（DSL）微应用，并输出可确认执行的 upsert_diy_item 提案卡。' },
    { label: '排查小手机变量与提示词开销', text: '请检查当前启用的 APP 与变量树情况，指出哪些 APP 占用了较多提示词字数、是否需要隐藏重复 APP 或调整变量，并给清晰建议。' },
  ];

  const RISK_META = {
    apply_bridge_config: { label: '写卡搭桥', tone: 'is-warn' },
    patch_variables: { label: '修改变量', tone: 'is-warn' },
    set_app_visibility: { label: '调整 APP', tone: 'is-info' },
    upsert_diy_item: { label: '写 DIY', tone: 'is-info' },
    pin_context_rule: { label: '钉选规则', tone: 'is-ok' },
  };

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function clampStr(v, max) {
    const s = String(v == null ? '' : v).trim();
    return s.length > max ? s.slice(0, max) : s;
  }

  function fmtTime(ts) {
    try {
      const d = new Date(Number(ts) || Date.now());
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      return `${mm}-${dd} ${hh}:${mi}`;
    } catch (_) {
      return '';
    }
  }

  /* ---- IndexedDB + localStorage 双层持久化（绝不写角色卡与聊天存档） ---- */
  function openAgentDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('no-idb'));
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(DB_STORE)) {
            db.createObjectStore(DB_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('idb-open-failed'));
      } catch (e) {
        reject(e);
      }
    });
  }

  async function idbGetAll() {
    const db = await openAgentDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error || new Error('idb-read-failed'));
    });
  }

  async function idbPut(session) {
    const db = await openAgentDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(session);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('idb-put-failed'));
    });
  }

  async function idbDelete(id) {
    const db = await openAgentDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('idb-del-failed'));
    });
  }

  function readFallbackSessions() {
    try {
      const arr = JSON.parse(localStorage.getItem(FALLBACK_DATA_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writeFallbackSessions(list) {
    try {
      localStorage.setItem(FALLBACK_DATA_KEY, JSON.stringify((list || []).slice(0, MAX_SESSIONS)));
    } catch (_) {}
  }

  function syncSessionIndex(sessions) {
    const slim = (sessions || []).map((s) => ({
      id: s.id,
      title: s.title,
      cardAvatar: s.cardAvatar || '',
      cardName: s.cardName || '',
      count: Array.isArray(s.messages) ? s.messages.length : 0,
      updatedAt: s.updatedAt || Date.now(),
    }));
    try { localStorage.setItem(INDEX_KEY, JSON.stringify(slim)); } catch (_) {}
    const badge = document.getElementById('tw_up_agent_cnt');
    if (badge) badge.textContent = String(slim.length);
  }

  function normalizeSession(raw) {
    const s = (raw && typeof raw === 'object') ? raw : {};
    const cp = (s.contextPrefs && typeof s.contextPrefs === 'object') ? s.contextPrefs : {};
    return {
      id: String(s.id || uid('ag')),
      title: clampStr(s.title || '新对话', 48),
      cardAvatar: String(s.cardAvatar || ''),
      cardName: String(s.cardName || ''),
      createdAt: Number(s.createdAt) || Date.now(),
      updatedAt: Number(s.updatedAt) || Date.now(),
      contextPrefs: {
        cardDiag: cp.cardDiag !== false,
        bridgeCfg: cp.bridgeCfg !== false,
        varRules: cp.varRules !== false,
        diyAndLogs: !!cp.diyAndLogs,
        recentChat: !!cp.recentChat,
        maxHistoryTurns: [4, 8, 16].includes(Number(cp.maxHistoryTurns)) ? Number(cp.maxHistoryTurns) : DEFAULT_CTX_PREFS.maxHistoryTurns,
      },
      pinnedRules: Array.isArray(s.pinnedRules) ? s.pinnedRules.map((x) => clampStr(x, 160)).filter(Boolean).slice(0, 12) : [],
      summaryText: clampStr(s.summaryText || '', 1600),
      messages: Array.isArray(s.messages) ? s.messages.slice(-MAX_MESSAGES_PER_SESSION) : [],
    };
  }

  /* ---- 解析 Agent 回复中的 <AgentAction> / JSON 操作提案卡 ---- */
  function extractJsonCandidates(raw) {
    const out = [];
    const s = String(raw || '');
    const tagRe = /<AgentAction>([\s\S]*?)<\/AgentAction>/gi;
    let m;
    while ((m = tagRe.exec(s)) !== null) {
      out.push(m[1].trim());
    }
    if (!out.length) {
      const fenceRe = /```(?:json|agentaction)?\s*([\s\S]*?)```/gi;
      while ((m = fenceRe.exec(s)) !== null) {
        const body = m[1].trim();
        if (/"(?:actions|kind|proposals)"/.test(body) && /(?:apply_bridge_config|patch_variables|set_app_visibility|upsert_diy_item|pin_context_rule)/.test(body)) {
          out.push(body);
        }
      }
    }
    return out;
  }

  function stripActionTags(raw) {
    return String(raw || '')
      .replace(/<AgentAction>[\s\S]*?<\/AgentAction>/gi, '')
      .replace(/```(?:agentaction)\s*[\s\S]*?```/gi, '')
      .trim();
  }

  function buildProposalDiffText(prop) {
    const p = prop.payload || {};
    if (prop.kind === 'apply_bridge_config') {
      const lines = [];
      if (p.legacyMode) lines.push(`状态栏策略 → ${p.legacyMode}`);
      const doms = Array.isArray(p.domains) ? p.domains : (p.bridgeConfig && Array.isArray(p.bridgeConfig.domains) ? p.bridgeConfig.domains : []);
      doms.forEach((d) => {
        if (!d || !d.id) return;
        const stMap = { bridge: '沿用原卡搭桥', merge: '字段级合并', suite: '采用小手机套件', separate: '各自独立' };
        lines.push(`• ${d.label || d.id}：${stMap[d.strategy] || d.strategy}${d.cardPath ? `（原卡路径：${d.cardPath}）` : ''}${d.strategy === 'merge' && d.mergeFields ? ` [增量：${d.mergeFields}]` : ''}${d.strategy === 'separate' && d.hideDuplicateApp ? ' [隐藏重复APP]' : ''}`);
      });
      return lines.join('\n') || '更新搭桥配置';
    }
    if (prop.kind === 'patch_variables') {
      const ops = Array.isArray(p.ops) ? p.ops : [];
      return ops.map((op) => {
        const pathStr = Array.isArray(op.path) ? op.path.join('/') : String(op.path || '');
        if (op.op === 'remove') return `- 删除 ${pathStr}`;
        return `~ 设置 ${pathStr} = ${JSON.stringify(op.value)}`;
      }).join('\n') || '无变量变更';
    }
    if (prop.kind === 'set_app_visibility') {
      const ch = Array.isArray(p.changes) ? p.changes : [];
      return ch.map((c) => `${c.visible === false ? '隐藏' : '显示'} APP「${c.id}」`).join('\n') || '无 APP 变更';
    }
    if (prop.kind === 'upsert_diy_item') {
      const kindLbl = p.itemKind === 'mod' ? '原生内容拓展包' : 'DIY 微应用';
      const item = p.item || {};
      return `${kindLbl}：${item.name || '(未命名)'} (${item.engine || item.kind || 'dsl'})\n${item.summary || item.desc || ''}`.trim();
    }
    if (prop.kind === 'pin_context_rule') {
      return `钉选长期规则：${p.rule || ''}`;
    }
    return JSON.stringify(p, null, 2).slice(0, 600);
  }

  function parseProposalsFromReply(raw) {
    const validKinds = new Set(Object.keys(RISK_META));
    const list = [];
    for (const chunk of extractJsonCandidates(raw)) {
      try {
        const parsed = JSON.parse(chunk);
        const items = Array.isArray(parsed)
          ? parsed
          : (Array.isArray(parsed.actions) ? parsed.actions : (Array.isArray(parsed.proposals) ? parsed.proposals : [parsed]));
        items.forEach((rawAct) => {
          if (!rawAct || typeof rawAct !== 'object') return;
          const kind = String(rawAct.kind || rawAct.action || '').trim();
          if (!validKinds.has(kind)) return;
          const payload = (rawAct.payload && typeof rawAct.payload === 'object') ? rawAct.payload : rawAct;
          const prop = {
            id: uid('prop'),
            kind,
            title: clampStr(rawAct.title || (RISK_META[kind] && RISK_META[kind].label) || kind, 60),
            summary: clampStr(rawAct.summary || '', 220),
            payload,
            status: 'pending',
            resultText: '',
            undoData: null,
          };
          prop.diffText = buildProposalDiffText(prop);
          list.push(prop);
        });
      } catch (_) {}
    }
    return list.slice(0, 6);
  }

  function downloadText(content, filename, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function mount(rootEl, host) {
    const esc = host.escHtml;
    function renderSafeAgentText(raw) {
      let html = esc(String(raw == null ? '' : raw));
      html = html.replace(/`([^`\n]{1,120})`/g, '<code class="tw-up-ag-code">$1</code>');
      html = html.replace(/\*\*([^*\n]{1,120})\*\*/g, '<strong>$1</strong>');
      return html;
    }
    const state = {
      sessions: [],
      activeId: '',
      scope: 'all',          // 'card' | 'all'
      search: '',
      sideOpen: false,
      ctxDrawerOpen: false,
      ctxPreviewOpen: false,
      busy: false,
      abortGenId: '',
      pendingQuotaText: '',  // 非空时在输入框上方展示内联额度确认
      pendingSendText: '',
      pendingSendMode: '',   // 'chat' | 'ai-compress'
      renamingId: '',
      deletingId: '',
      cardDiagCache: new Map(), // avatar -> { ts, card, diag }
      statusMsg: '',
      statusBad: false,
    };

    async function loadSessions() {
      let list = [];
      try {
        list = await idbGetAll();
      } catch (_) {
        list = readFallbackSessions();
      }
      if (!list.length) {
        const fb = readFallbackSessions();
        if (fb.length) list = fb;
      }
      state.sessions = list.map(normalizeSession).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      syncSessionIndex(state.sessions);
      const savedActive = localStorage.getItem(ACTIVE_SESSION_KEY) || '';
      if (savedActive && state.sessions.some((s) => s.id === savedActive)) {
        state.activeId = savedActive;
      } else if (state.sessions.length) {
        state.activeId = state.sessions[0].id;
      } else {
        await createSession(host.getSelectedAvatar(), false);
      }
    }

    async function persistSession(s) {
      if (!s) return;
      s.updatedAt = Date.now();
      s.messages = (s.messages || []).slice(-MAX_MESSAGES_PER_SESSION);
      const idx = state.sessions.findIndex((x) => x.id === s.id);
      if (idx >= 0) state.sessions[idx] = s;
      else state.sessions.unshift(s);
      state.sessions.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      if (state.sessions.length > MAX_SESSIONS) {
        const dropped = state.sessions.splice(MAX_SESSIONS);
        dropped.forEach((d) => idbDelete(d.id).catch(() => {}));
      }
      try {
        await idbPut(s);
      } catch (_) {
        writeFallbackSessions(state.sessions);
      }
      writeFallbackSessions(state.sessions);
      syncSessionIndex(state.sessions);
      try { localStorage.setItem(ACTIVE_SESSION_KEY, state.activeId); } catch (_) {}
    }

    async function removeSession(id) {
      state.sessions = state.sessions.filter((x) => x.id !== id);
      try { await idbDelete(id); } catch (_) {}
      writeFallbackSessions(state.sessions);
      syncSessionIndex(state.sessions);
      if (state.activeId === id) {
        state.activeId = state.sessions[0] ? state.sessions[0].id : '';
        if (!state.activeId) await createSession(host.getSelectedAvatar(), false);
      }
      state.deletingId = '';
      render();
    }

    function activeSession() {
      let s = state.sessions.find((x) => x.id === state.activeId);
      if (!s && state.sessions.length) {
        s = state.sessions[0];
        state.activeId = s.id;
      }
      return s || null;
    }

    function cardNameByAvatar(avatar) {
      if (!avatar) return '';
      const chars = host.listAllCharacters();
      const hit = chars.find((c) => c.avatar === avatar);
      return hit ? hit.name : avatar.replace(/\.png$/i, '');
    }

    async function createSession(avatar, shouldRender = true) {
      const av = String(avatar || host.getSelectedAvatar() || '');
      const name = cardNameByAvatar(av);
      const s = normalizeSession({
        id: uid('ag'),
        title: name ? `适配对话 · ${name.slice(0, 14)}` : `新对话 ${state.sessions.length + 1}`,
        cardAvatar: av,
        cardName: name,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        contextPrefs: Object.assign({}, DEFAULT_CTX_PREFS),
        pinnedRules: [],
        summaryText: '',
        messages: [],
      });
      state.activeId = s.id;
      await persistSession(s);
      if (av) refreshCardDiagCache(av, false).catch(() => {});
      if (shouldRender) render();
      return s;
    }

    async function refreshCardDiagCache(avatar, force = false) {
      if (!avatar) return null;
      const old = state.cardDiagCache.get(avatar);
      if (!force && old && (Date.now() - old.ts) < 15000) return old;
      try {
        const card = await host.stPostJson('/api/characters/get', { avatar_url: avatar });
        const diag = typeof host.inspectCardObjectAsync === 'function'
          ? await host.inspectCardObjectAsync(card)
          : host.inspectCardObject(card);
        const rec = { ts: Date.now(), card, diag };
        state.cardDiagCache.set(avatar, rec);
        return rec;
      } catch (_) {
        return old || null;
      }
    }

    /* ---- 构造透明可控上下文包 ---- */
    function buildContextPacket(session) {
      if (!session) return { text: '', parts: [], totalChars: 0, historyChars: 0, droppedCount: 0 };
      const cp = session.contextPrefs || DEFAULT_CTX_PREFS;
      const parts = [];
      const rec = session.cardAvatar ? state.cardDiagCache.get(session.cardAvatar) : null;
      const diag = rec && rec.diag;

      if (cp.cardDiag) {
        if (diag) {
          const overlaps = (diag.varScan && diag.varScan.domains || []).filter((d) => d.detected)
            .map((d) => `${d.id}(${d.label}): 原卡路径=${d.cardPath}${d.sampleKeys.length ? `[${d.sampleKeys.slice(0, 5).join(',')}]` : ''}`);
          const statSnap = host.getCurrentStatSnapshot();
          let liveKeys = '';
          if (statSnap && typeof statSnap === 'object') {
            const ks = Object.keys(statSnap).filter((k) => !k.startsWith('__')).slice(0, 18);
            liveKeys = ks.join('、');
          }
          parts.push(
            `【目标卡体检】\n` +
            `- 卡名：${diag.cardName} (${session.cardAvatar}) · 类型：${diag.cardTypeLabel} · 已装UniPhone：${diag.installed ? '是' : '否'}\n` +
            `- 折叠状态块：${diag.summaries.join(' / ') || '无'}；旧状态栏世界书 ${diag.legacyBooks.length} 条 / 正则 ${diag.legacyRegexes.length} 条 / 脚本 ${diag.legacyScripts.length} 条\n` +
            `- 检出重叠变量域(${overlaps.length})：${overlaps.join('；') || '无'}\n` +
            `- 候选路径样本：${((diag.varScan && diag.varScan.samplePaths) || []).slice(0, 18).join('、') || '无'}` +
            (liveKeys ? `\n- 当前实时变量顶层键：${liveKeys}` : '')
          );
        } else {
          parts.push(`【目标卡体检】目标卡：${session.cardName || session.cardAvatar || '未选定'}（尚未拉取详情）`);
        }
      }

      if (cp.bridgeCfg && diag) {
        const sm = diag.suiteMeta || {};
        const mode = host.normalizeLegacyMode(sm);
        const bc = host.buildBridgeConfigForCard(diag, mode, sm.bridgeConfig);
        const rows = bc.domains
          .filter((d) => d.detected || d.strategy !== 'suite')
          .map((d) => `- ${d.id}(${d.label}): strategy=${d.strategy}, phonePath=${d.phonePath}, cardPath=${d.cardPath}${d.mergeFields ? `, mergeFields=${d.mergeFields}` : ''}${d.hideDuplicateApp ? ', hideDuplicateApp=true' : ''}`);
        parts.push(`【当前搭桥与变量合并配置】\n- 状态栏策略：${mode} (${host.legacyModeLabel(mode)})\n${rows.join('\n') || '- 暂无重叠域配置'}`);
      }

      if (cp.varRules) {
        const compiled = host.getCompiledVarRules();
        if (compiled) {
          parts.push(
            `【小手机动态变量提示词状态】\n` +
            `- 同步开启：${compiled.enabled ? '是' : '否'} · 当前提示词约 ${compiled.charCount} 字（已省 ${compiled.savedChars || 0} 字）\n` +
            `- 启用规则 APP：${(compiled.activeApps || []).map((a) => `${a.name}(${a.id}:${a.chars}字)`).join('、') || '无'}\n` +
            `- 已搭桥免重复：${(compiled.bridgedApps || []).map((a) => `${a.name}→${a.cardPath}`).join('、') || '无'}\n` +
            `- 已隐藏 APP：${(compiled.disabledRuleApps || []).map((a) => a.name).join('、') || '无'}`
          );
        }
      }

      if (cp.diyAndLogs) {
        const store = host.readDiyStorage();
        const appsStr = store.apps.slice(0, 8).map((a) => `${a.name}(${a.id}, ${a.engine}, v${a.version || 1})`).join('、') || '无';
        const modsStr = store.mods.slice(0, 8).map((m) => `${m.name}(${m.kind}, ${m.enabled === false ? '停用' : '启用'})`).join('、') || '无';
        parts.push(`【DIY 微应用与拓展清单】\n- 自制微应用(${store.apps.length})：${appsStr}\n- 原生拓展包(${store.mods.length})：${modsStr}`);
      }

      if (cp.recentChat) {
        try {
          const ctx = host.getCtx();
          const chat = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
          const tail = chat.slice(-3).map((m, idx) => `#${chat.length - Math.min(3, chat.length) + idx} [${m.is_user ? '玩家' : (m.name || '角色')}] ${String(m.mes || '').replace(/\s+/g, ' ').slice(0, 260)}`);
          if (tail.length) parts.push(`【当前聊天最近 ${tail.length} 楼样本（玩家已手动勾选）】\n${tail.join('\n')}`);
        } catch (_) {}
      }

      if (session.pinnedRules && session.pinnedRules.length) {
        parts.push(`【玩家钉选长期规则（务必遵守）】\n${session.pinnedRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}`);
      }
      if (session.summaryText) {
        parts.push(`【早先对话压缩摘要】\n${session.summaryText}`);
      }

      const maxMsgs = (cp.maxHistoryTurns || 8) * 2;
      const msgs = session.messages || [];
      const keptMsgs = msgs.slice(-maxMsgs);
      const droppedCount = Math.max(0, msgs.length - keptMsgs.length);
      const historyChars = keptMsgs.reduce((acc, m) => acc + String(m.text || '').length, 0);
      const text = parts.join('\n\n');
      return {
        text,
        parts,
        keptMsgs,
        droppedCount,
        contextChars: text.length,
        historyChars,
        totalChars: text.length + historyChars,
      };
    }

    function buildAgentSystemPrompt(ctxPacket) {
      return [
        '你是 UniPhone 通用套件管理面板内的「Agent 助手」，负责协助玩家配置角色卡状态栏保留与双向搭桥、处理重叠变量的取舍或合并、微调存档变量、开关 APP 省提示词以及设计 DIY 微应用/原生拓展包。',
        '交流原则：全程用简明大白话中文回答，先讲结论和影响，再给依据；绝不编造未在上下文中出现的角色卡字段。',
        '安全与操作提案规范：你不能直接静默修改任何数据。只要涉及写入动作，必须在回复末尾输出严格合法的 `<AgentAction>JSON</AgentAction>` 块，界面会将其渲染为「操作提案卡」由玩家审查后点击确认才执行。',
        '支持的操作类型（kind 仅限以下 5 种）：',
        '1. apply_bridge_config：调整目标卡的状态栏策略与变量搭桥/合并。格式：{"kind":"apply_bridge_config","title":"...","summary":"...","payload":{"legacyMode":"keep-and-bridge|disable-and-adapt|disable-only|keep","domains":[{"id":"env|player|characters|inventory|wardrobe|quests|shop|memory|residence|vehicle|crafting","strategy":"bridge|merge|suite|separate","cardPath":"原卡路径","mergeFields":"merge时的增量字段","hideDuplicateApp":false}]}}',
        '2. patch_variables：修改当前聊天的变量路径。格式：{"kind":"patch_variables","title":"...","summary":"...","payload":{"ops":[{"op":"set|remove","path":"user/现金","value":500}]}}',
        '3. set_app_visibility：批量显示或隐藏小手机 APP（立改动态提示词）。格式：{"kind":"set_app_visibility","title":"...","summary":"...","payload":{"changes":[{"id":"dn","visible":false}]}}',
        '4. upsert_diy_item：创建或更新 DIY 积木应用（DSL）或原生拓展包。格式：{"kind":"upsert_diy_item","title":"...","summary":"...","payload":{"itemKind":"app|mod","item":{...}}}',
        '5. pin_context_rule：将重要约定钉选到当前会话长期规则。格式：{"kind":"pin_context_rule","title":"...","summary":"...","payload":{"rule":"..."}}',
        '如果玩家只是咨询问题不需要写操作，则不要输出 `<AgentAction>`。',
        '',
        '=== 当前已授权透明上下文 ===',
        ctxPacket.text || '（玩家未勾选额外上下文）',
      ].join('\n');
    }

    /* ---- 0 额度本地快速诊断（无需模型即刻产出可执行的搭桥提案卡） ---- */
    async function runLocalQuickDiagnose() {
      const s = activeSession();
      if (!s) return;
      const avatar = s.cardAvatar || host.getSelectedAvatar();
      if (!avatar) {
        host.notify('请先在顶部选择一张目标角色卡', 'warning');
        return;
      }
      s.cardAvatar = avatar;
      s.cardName = cardNameByAvatar(avatar);
      const rec = await refreshCardDiagCache(avatar, true);
      if (!rec || !rec.diag) {
        host.notify('未能读取目标角色卡数据', 'error');
        return;
      }
      const d = rec.diag;
      const overlaps = (d.varScan && d.varScan.domains || []).filter((x) => x.detected);
      const recommendedDomains = overlaps.map((x) => ({
        id: x.id,
        label: x.label,
        strategy: 'bridge',
        cardPath: x.cardPath,
        mergeFields: '',
        hideDuplicateApp: false,
      }));
      const lines = [
        `已完成「${d.cardName}」本地零额度结构诊断（类型：**${d.cardTypeLabel}**）：`,
        `- 原卡状态栏线索：折叠块 ${d.summaries.length} 个、状态栏世界书 ${d.legacyBooks.length} 条、正则 ${d.legacyRegexes.length} 条、脚本 ${d.legacyScripts.length} 条。`,
      ];
      if (overlaps.length) {
        lines.push(`- 检出 **${overlaps.length} 个与小手机重合的变量域**：${overlaps.map((x) => `${x.label}（原卡路径 \`${x.cardPath}\`）`).join('、')}。`);
        lines.push('- 建议采用 **「保留原卡状态栏前端与变量条目 + 双向搭桥」**：原卡界面和既有更新规则全部保留不动，上述重合域自动映射读/写原卡路径并屏蔽小手机重复提示词，防止双头更新打架。你可以直接点击下方提案卡「确认执行」，也可以继续打字让我把其中某些域改成「字段级合并」或「隐藏重复 APP」。');
      } else {
        lines.push('- 暂未自动扫出同名变量域（属于普通叙事卡或自定义命名结构）。你仍可切到「保留原卡前端并搭桥」或发消息让我用模型深度分析原卡开局与世界书。');
      }

      const proposals = [];
      if (overlaps.length || d.cardType !== 'plain') {
        const prop = {
          id: uid('prop'),
          kind: 'apply_bridge_config',
          title: `为「${d.cardName}」启用保留原卡 + 双向搭桥`,
          summary: overlaps.length
            ? `保留原卡前端与变量条目，将 ${overlaps.length} 个重合变量域设为「沿用原卡并搭桥」（免重复提示词）。`
            : '切换为保留原卡前端与变量条目策略（零关闭原卡状态栏）。',
          payload: {
            avatarUrl: avatar,
            legacyMode: 'keep-and-bridge',
            domains: recommendedDomains,
          },
          status: 'pending',
          resultText: '',
          undoData: null,
        };
        prop.diffText = buildProposalDiffText(prop);
        proposals.push(prop);
      }

      s.messages.push({
        id: uid('msg'),
        role: 'assistant',
        text: lines.join('\n'),
        ts: Date.now(),
        meta: '本地零额度诊断 · 0 Token',
        proposals,
      });
      await persistSession(s);
      render(true);
    }

    /* ---- 压缩早先对话（本地 0 额度 / AI 精炼） ---- */
    async function compressEarlierTurns(mode) {
      const s = activeSession();
      if (!s) return;
      const keepCount = (s.contextPrefs.maxHistoryTurns || 8) * 2;
      if (s.messages.length <= 2) {
        host.notify('当前会话轮数很少，暂不需要压缩', 'info');
        return;
      }
      const splitAt = s.messages.length > keepCount ? (s.messages.length - keepCount) : Math.max(2, s.messages.length - 4);
      const older = s.messages.slice(0, splitAt);
      const newer = s.messages.slice(splitAt);

      if (mode === 'local') {
        const bullets = [];
        if (s.summaryText) bullets.push(s.summaryText);
        older.forEach((m) => {
          if (m.role === 'user') {
            bullets.push(`- 玩家诉求：${clampStr(m.text.replace(/\s+/g, ' '), 90)}`);
          } else if (Array.isArray(m.proposals) && m.proposals.length) {
            m.proposals.forEach((p) => {
              if (p.status === 'done') bullets.push(`- 已执行提案：${p.title}（${p.resultText || '成功'}）`);
              else if (p.status === 'undone') bullets.push(`- 已撤销提案：${p.title}`);
            });
          }
        });
        s.summaryText = clampStr(bullets.join('\n'), 1400);
        s.messages = newer;
        await persistSession(s);
        host.notify(`已用本地规则压缩早先 ${older.length} 条消息为摘要（0 额度消耗）`, 'success');
        render(true);
        return;
      }

      // AI 精炼压缩（走额度守卫）
      if (!host.isAgentNoticeMuted() && state.pendingSendMode !== 'ai-compress-confirmed') {
        state.pendingSendMode = 'ai-compress';
        state.pendingQuotaText = `将把早先 ${older.length} 条对话发给模型压缩成精简工作摘要（预计 1 次模型请求，比正常 RP 更耗额度）。也可点右侧「0 额度本地压缩」免消耗完成。`;
        render();
        return;
      }
      state.pendingSendMode = '';
      state.pendingQuotaText = '';
      state.busy = true;
      render();
      try {
        const transcript = older.map((m) => `[${m.role === 'user' ? '玩家' : '助手'}] ${clampStr(m.text, 300)}`).join('\n');
        const bridge = host.buildHostAiBridge();
        const res = await bridge.generate({
          generationId: 'tw_agent_sum_' + Date.now(),
          system: '请把下面的 UniPhone 适配与操作对话浓缩成 350 字以内的中文要点摘要，必须保留已确认的变量映射路径、合并决策、已创建/修改的 DIY 名与未解决事项。只输出摘要正文。',
          messages: [{ role: 'user', content: (s.summaryText ? `已有摘要：\n${s.summaryText}\n\n新增早先对话：\n` : '') + transcript }],
          maxTokens: 600,
        });
        s.summaryText = clampStr((res && res.text) || '', 1500);
        s.messages = newer;
        await persistSession(s);
        host.notify(`AI 摘要压缩完成，已收拢 ${older.length} 条早先记录`, 'success');
      } catch (e) {
        host.notify(`AI 压缩失败：${e.message}`, 'error');
      } finally {
        state.busy = false;
        render(true);
      }
    }

    /* ---- 发送多轮对话给模型 ---- */
    async function sendUserMessage(rawText, skipQuotaCheck) {
      const s = activeSession();
      const text = String(rawText || '').trim();
      if (!s || !text || state.busy) return;

      if (!skipQuotaCheck && !host.isAgentNoticeMuted()) {
        state.pendingSendText = text;
        state.pendingSendMode = 'chat';
        const pkt = buildContextPacket(s);
        state.pendingQuotaText = `「Agent 助手」将携带当前勾选上下文与近期对话（共约 ${pkt.totalChars + text.length} 字）发起 1 次模型请求，比正常 RP 更消耗 API 额度。确认发送？`;
        render();
        return;
      }

      state.pendingQuotaText = '';
      state.pendingSendText = '';
      state.pendingSendMode = '';
      if (s.cardAvatar) await refreshCardDiagCache(s.cardAvatar, false);

      const userMsg = { id: uid('msg'), role: 'user', text, ts: Date.now() };
      s.messages.push(userMsg);
      if (s.messages.length === 1 && /^新对话|^适配对话/.test(s.title)) {
        s.title = clampStr(text.replace(/\s+/g, ' '), 24);
      }
      await persistSession(s);

      state.busy = true;
      state.abortGenId = 'tw_agent_chat_' + Date.now();
      render(true);

      try {
        const pkt = buildContextPacket(s);
        const sysPrompt = buildAgentSystemPrompt(pkt);
        const historyMsgs = pkt.keptMsgs.map((m) => {
          let content = String(m.text || '');
          if (m.role === 'assistant' && Array.isArray(m.proposals) && m.proposals.length) {
            const stLines = m.proposals.map((p) => `[提案「${p.title}」状态:${p.status}${p.resultText ? ' · ' + p.resultText : ''}]`);
            content += '\n' + stLines.join('\n');
          }
          return { role: m.role === 'user' ? 'user' : 'assistant', content };
        });
        const bridge = host.buildHostAiBridge();
        const res = await bridge.generate({
          generationId: state.abortGenId,
          system: sysPrompt,
          messages: historyMsgs,
          maxTokens: 2048,
        });
        const rawReply = String((res && res.text) || '').trim();
        const proposals = parseProposalsFromReply(rawReply);
        const cleanBody = stripActionTags(rawReply) || (proposals.length ? '已整理好操作提案，请核对下方差异后点击「确认执行」。' : '（模型未返回正文）');
        s.messages.push({
          id: uid('msg'),
          role: 'assistant',
          text: cleanBody,
          ts: Date.now(),
          meta: `上下文 ~${pkt.totalChars} 字 · ${proposals.length ? `附 ${proposals.length} 条提案` : '只读回答'}`,
          proposals,
        });
        await persistSession(s);
      } catch (e) {
        s.messages.push({
          id: uid('msg'),
          role: 'assistant',
          text: `本次请求未完成：${e && e.message ? e.message : String(e)}`,
          ts: Date.now(),
          meta: '执行中断',
          proposals: [],
        });
        await persistSession(s);
      } finally {
        state.busy = false;
        state.abortGenId = '';
        render(true);
      }
    }

    /* ---- 执行与撤销操作提案卡（写入必确认，自动留存可回滚快照） ---- */
    async function executeProposal(msgId, propId) {
      const s = activeSession();
      if (!s) return;
      const msg = (s.messages || []).find((m) => m.id === msgId);
      const prop = msg && (msg.proposals || []).find((p) => p.id === propId);
      if (!prop || prop.status !== 'pending') return;

      const p = prop.payload || {};
      try {
        if (prop.kind === 'apply_bridge_config') {
          const targetAvatar = String(p.avatarUrl || s.cardAvatar || host.getSelectedAvatar() || '');
          if (!targetAvatar) throw new Error('未指定目标角色卡');
          const rec = await refreshCardDiagCache(targetAvatar, true);
          const diag = rec && rec.diag;
          const nextMode = host.normalizeLegacyMode({ legacyMode: p.legacyMode || 'keep-and-bridge' });
          const rawBc = p.bridgeConfig && typeof p.bridgeConfig === 'object'
            ? p.bridgeConfig
            : { domains: Array.isArray(p.domains) ? p.domains : [] };
          const normalizedBc = host.normalizeBridgeConfig(rawBc, diag, nextMode);
          if (diag && diag.installed) {
            const res = await host.saveCardBridgeConfig(targetAvatar, { legacyMode: nextMode, bridgeConfig: normalizedBc });
            prop.undoData = { kind: 'saved-card', avatarUrl: targetAvatar, prevSnapshot: res.prevSnapshot };
            prop.resultText = `已写入「${res.cardName}」并实时生效`;
            host.applyBridgeDraftToTab1(targetAvatar, nextMode, res.bridgeConfig);
            host.refreshAllUi();
          } else {
            prop.undoData = { kind: 'draft-only', avatarUrl: targetAvatar };
            host.applyBridgeDraftToTab1(targetAvatar, nextMode, normalizedBc);
            prop.resultText = '该卡尚未注入，已填入「注入与适配」页签草稿，切回 Tab 1 点击注入即生效';
          }
        } else if (prop.kind === 'patch_variables') {
          const res = await host.patchVariables(p.ops || []);
          prop.undoData = { undoOps: res.undoOps };
          prop.resultText = `已更新 ${res.count} 项变量路径`;
        } else if (prop.kind === 'set_app_visibility') {
          const targetAvatar = String(p.avatarUrl || s.cardAvatar || host.getSelectedAvatar() || '');
          const res = host.setAppVisibilityBatch(targetAvatar, p.changes || []);
          prop.undoData = { key: res.key, prevHidden: res.prevHidden };
          prop.resultText = `已同步 ${(p.changes || []).length} 个 APP 显隐并重算提示词`;
        } else if (prop.kind === 'upsert_diy_item') {
          const itemKind = p.itemKind === 'mod' ? 'mod' : 'app';
          const res = host.upsertDiyItem(itemKind, p.item || {}, `Agent 提案：${prop.title}`);
          prop.undoData = { storageKey: res.storageKey, prevList: res.prevList };
          prop.resultText = `已写入${itemKind === 'mod' ? '拓展包' : '微应用'}「${res.item.name}」v${res.item.version}`;
        } else if (prop.kind === 'pin_context_rule') {
          const rule = clampStr(p.rule || prop.summary || '', 160);
          if (!rule) throw new Error('规则内容为空');
          if (s.pinnedRules.indexOf(rule) < 0) s.pinnedRules.push(rule);
          prop.undoData = { rule };
          prop.resultText = '已钉选至本会话长期规则';
        }
        prop.status = 'done';
        host.appendLog(`[Agent 助手] 已确认执行：${prop.title} → ${prop.resultText}`);
        host.notify(`已执行：${prop.title}`, 'success');
      } catch (e) {
        prop.resultText = `执行失败：${e && e.message ? e.message : String(e)}`;
        host.notify(prop.resultText, 'error');
      }
      await persistSession(s);
      render();
    }

    async function undoProposal(msgId, propId) {
      const s = activeSession();
      if (!s) return;
      const msg = (s.messages || []).find((m) => m.id === msgId);
      const prop = msg && (msg.proposals || []).find((p) => p.id === propId);
      if (!prop || prop.status !== 'done' || !prop.undoData) return;

      try {
        if (prop.kind === 'apply_bridge_config' && prop.undoData.kind === 'saved-card') {
          const prev = prop.undoData.prevSnapshot;
          await host.saveCardBridgeConfig(prop.undoData.avatarUrl, {
            legacyMode: prev.legacyMode,
            bridgeConfig: prev.bridgeConfig,
          });
          host.refreshAllUi();
        } else if (prop.kind === 'patch_variables') {
          await host.undoPatchVariables(prop.undoData.undoOps);
        } else if (prop.kind === 'set_app_visibility') {
          host.restoreAppVisibility(prop.undoData.key, prop.undoData.prevHidden);
        } else if (prop.kind === 'upsert_diy_item') {
          host.restoreDiyList(prop.undoData.storageKey, prop.undoData.prevList);
        } else if (prop.kind === 'pin_context_rule') {
          s.pinnedRules = s.pinnedRules.filter((r) => r !== prop.undoData.rule);
        }
        prop.status = 'undone';
        prop.resultText = '已一键撤销并恢复执行前快照';
        host.appendLog(`[Agent 助手] 已撤销：${prop.title}`);
        host.notify(`已撤销：${prop.title}`, 'info');
      } catch (e) {
        host.notify(`撤销失败：${e && e.message ? e.message : String(e)}`, 'error');
      }
      await persistSession(s);
      render();
    }

    async function cancelProposal(msgId, propId) {
      const s = activeSession();
      if (!s) return;
      const msg = (s.messages || []).find((m) => m.id === msgId);
      const prop = msg && (msg.proposals || []).find((p) => p.id === propId);
      if (!prop || prop.status !== 'pending') return;
      prop.status = 'cancelled';
      prop.resultText = '已取消（未写入任何改动）';
      await persistSession(s);
      render();
    }

    function exportSession(id, format) {
      const s = state.sessions.find((x) => x.id === id);
      if (!s) return;
      const safeTitle = (s.title || s.id).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 32);
      if (format === 'json') {
        downloadText(JSON.stringify({ schema: 'uniphone/agent-session/v1', exportedAt: new Date().toISOString(), session: s }, null, 2), `uniphone-agent-${safeTitle}.json`, 'application/json;charset=utf-8');
        host.notify('已导出 JSON 会话记录', 'info');
        return;
      }
      const md = [
        `# UniPhone Agent 对话记录：${s.title}`,
        `- 绑定角色卡：${s.cardName || s.cardAvatar || '通用'}`,
        `- 更新时间：${new Date(s.updatedAt).toLocaleString()}`,
        s.pinnedRules.length ? `\n## 钉选长期规则\n${s.pinnedRules.map((r) => `- ${r}`).join('\n')}` : '',
        s.summaryText ? `\n## 早先对话摘要\n${s.summaryText}` : '',
        '\n## 对话记录\n',
        ...s.messages.map((m) => {
          const head = `### ${m.role === 'user' ? '玩家' : 'Agent 助手'} (${fmtTime(m.ts)})`;
          const props = (m.proposals || []).map((p) => `> 提案【${p.title}】(${p.status})：${p.resultText || p.summary}\n\`\`\`\n${p.diffText}\n\`\`\``).join('\n');
          return [head, m.text, props].filter(Boolean).join('\n\n');
        }),
      ].filter(Boolean).join('\n');
      downloadText(md, `uniphone-agent-${safeTitle}.md`, 'text/markdown;charset=utf-8');
      host.notify('已导出 Markdown 对话记录', 'info');
    }

    /* ---- 渲染整个 Tab 5 UI ---- */
    function render(scrollToBottom) {
      const s = activeSession();
      const chars = host.listAllCharacters();
      const curAvatar = (s && s.cardAvatar) || host.getSelectedAvatar() || '';
      const pkt = buildContextPacket(s);

      const q = state.search.trim().toLowerCase();
      const filteredSessions = state.sessions.filter((item) => {
        if (state.scope === 'card' && curAvatar && item.cardAvatar !== curAvatar) return false;
        if (!q) return true;
        if (String(item.title || '').toLowerCase().includes(q)) return true;
        if (String(item.cardName || '').toLowerCase().includes(q)) return true;
        return (item.messages || []).some((m) => String(m.text || '').toLowerCase().includes(q));
      });

      const sideListHtml = filteredSessions.length
        ? filteredSessions.map((item) => {
            const on = s && item.id === s.id;
            const renaming = state.renamingId === item.id;
            const deleting = state.deletingId === item.id;
            return `<div class="tw-up-ag-sitem${on ? ' is-active' : ''}" data-ag-sel="${esc(item.id)}">
              ${renaming
                ? `<div class="tw-up-ag-pinrow" data-ag-stop><input type="text" data-ag-rename-in="${esc(item.id)}" value="${esc(item.title)}" maxlength="48" /><button type="button" class="menu_button tw-up-mini-btn" data-ag-rename-ok="${esc(item.id)}">存</button></div>`
                : `<div class="tw-up-ag-sitem-top"><b title="${esc(item.title)}">${esc(item.title)}</b><span style="font-size:10px;opacity:.68">${(item.messages || []).length}条</span></div>`}
              <div class="tw-up-ag-sitem-meta">
                <span>${esc((item.cardName || '通用').slice(0, 10))}</span>
                <span>${esc(fmtTime(item.updatedAt))}</span>
              </div>
              ${deleting
                ? `<div class="tw-up-ag-sitem-acts" data-ag-stop><span style="font-size:10.5px;color:#f5a3a3">确认删除？</span><button type="button" data-ag-del-ok="${esc(item.id)}">确认</button><button type="button" data-ag-del-no>取消</button></div>`
                : `<div class="tw-up-ag-sitem-acts" data-ag-stop>
                    <button type="button" data-ag-rename="${esc(item.id)}" title="重命名">改名</button>
                    <button type="button" data-ag-exp-md="${esc(item.id)}" title="导出 Markdown">MD</button>
                    <button type="button" data-ag-exp-json="${esc(item.id)}" title="导出 JSON">JSON</button>
                    <button type="button" data-ag-del="${esc(item.id)}" title="删除会话">删</button>
                  </div>`}
            </div>`;
          }).join('')
        : '<div class="tw-up-empty" style="padding:14px 8px">没有匹配的会话记录</div>';

      const charOpts = `<option value="">（通用会话 · 不限卡）</option>` + chars.map((c) =>
        `<option value="${esc(c.avatar)}"${c.avatar === curAvatar ? ' selected' : ''}>${esc(c.name)}${c.installed ? ' [已装]' : ''}</option>`
      ).join('');

      const cp = (s && s.contextPrefs) || DEFAULT_CTX_PREFS;
      const ctxDrawerHtml = `<div class="tw-up-ag-ctxdrawer" id="tw_up_ag_ctxdrawer"${state.ctxDrawerOpen ? '' : ' hidden'}>
        <div class="tw-up-mods-hd">
          <b>上下文注入槽位（勾选即发送，完全透明可控）</b>
          <div class="tw-up-bridge-hd-acts">
            <span style="font-size:11px;opacity:.76">历史留存轮数：</span>
            ${[4, 8, 16].map((n) => `<button type="button" class="menu_button tw-up-mini-btn${cp.maxHistoryTurns === n ? ' tw-up-pri-btn' : ''}" data-ag-turns="${n}">${n}轮</button>`).join('')}
          </div>
        </div>
        <div class="tw-up-ag-ctxgrid">
          <label class="tw-up-mini-chk"><input type="checkbox" data-ag-ctx="cardDiag"${cp.cardDiag ? ' checked' : ''} /><span>目标卡体检与变量树样本</span></label>
          <label class="tw-up-mini-chk"><input type="checkbox" data-ag-ctx="bridgeCfg"${cp.bridgeCfg ? ' checked' : ''} /><span>当前搭桥与变量合并配置</span></label>
          <label class="tw-up-mini-chk"><input type="checkbox" data-ag-ctx="varRules"${cp.varRules ? ' checked' : ''} /><span>启用 APP 与动态提示词摘要</span></label>
          <label class="tw-up-mini-chk"><input type="checkbox" data-ag-ctx="diyAndLogs"${cp.diyAndLogs ? ' checked' : ''} /><span>DIY 微应用与拓展包清单</span></label>
          <label class="tw-up-mini-chk"><input type="checkbox" data-ag-ctx="recentChat"${cp.recentChat ? ' checked' : ''} /><span>当前聊天最近 3 楼样本</span></label>
        </div>
        <div>
          <div style="font-size:11.5px;opacity:.82;margin-bottom:4px">钉选长期规则（跨压缩保留，每轮必带）：</div>
          <div class="tw-up-ag-pins">
            ${(s && s.pinnedRules.length)
              ? s.pinnedRules.map((r, i) => `<span class="tw-up-ag-pin"><span>${esc(r)}</span><button type="button" data-ag-unpin="${i}" title="移除">✕</button></span>`).join('')
              : '<span style="font-size:11px;opacity:.6">暂无钉选规则</span>'}
          </div>
          <div class="tw-up-ag-pinrow" style="margin-top:5px">
            <input type="text" id="tw_up_ag_pin_in" maxlength="160" placeholder="输入长期约束，如：保留原卡状态栏不隐藏，现金映射主角.信用点" />
            <button type="button" class="menu_button tw-up-mini-btn" id="tw_up_ag_pin_add">钉选</button>
          </div>
        </div>
        ${(s && s.summaryText) ? `<div>
          <div class="tw-up-mods-hd"><span style="font-size:11.5px;opacity:.82">早先对话压缩摘要：</span><button type="button" class="menu_button tw-up-mini-btn" id="tw_up_ag_clear_sum">清除摘要</button></div>
          <pre class="tw-up-ag-ctxprev">${esc(s.summaryText)}</pre>
        </div>` : ''}
        <div class="tw-up-bridge-hd-acts">
          <button type="button" class="menu_button tw-up-mini-btn" id="tw_up_ag_comp_local" title="0 额度：用本地规则把早先轮次提炼为摘要">0额度本地压缩早先对话</button>
          <button type="button" class="menu_button tw-up-mini-btn" id="tw_up_ag_comp_ai" title="额外消耗 1 次模型请求精炼早先对话">AI 精炼压缩</button>
          <button type="button" class="menu_button tw-up-mini-btn" id="tw_up_ag_toggle_prev">${state.ctxPreviewOpen ? '收起发送预览' : '预览完整发送上下文'}</button>
        </div>
        ${state.ctxPreviewOpen ? `<pre class="tw-up-ag-ctxprev">${esc(pkt.text || '（当前上下文为空）')}</pre>` : ''}
      </div>`;

      const msgs = (s && s.messages) || [];
      const streamHtml = msgs.length
        ? msgs.map((m) => {
            const propsHtml = (m.proposals || []).map((p) => {
              const rm = RISK_META[p.kind] || { label: p.kind, tone: 'is-info' };
              const stLbl = p.status === 'done' ? '已执行' : (p.status === 'undone' ? '已撤销' : (p.status === 'cancelled' ? '已取消' : '待确认'));
              const stCls = p.status === 'done' ? 'is-ok' : (p.status === 'pending' ? 'is-warn' : '');
              return `<div class="tw-up-ag-prop is-${esc(p.status)}" data-ag-msg="${esc(m.id)}" data-ag-prop="${esc(p.id)}">
                <div class="tw-up-ag-prop-hd">
                  <div><b>${esc(p.title)}</b> <span class="tw-up-badge ${rm.tone}">${esc(rm.label)}</span></div>
                  <span class="tw-up-badge ${stCls}">${esc(stLbl)}</span>
                </div>
                ${p.summary ? `<div style="font-size:11.5px;opacity:.88">${esc(p.summary)}</div>` : ''}
                <pre class="tw-up-ag-prop-diff">${esc(p.diffText || '')}</pre>
                ${p.resultText ? `<div style="font-size:11.5px;color:${p.status === 'done' ? '#7ee2a8' : '#f2c179'}">${esc(p.resultText)}</div>` : ''}
                <div class="tw-up-ag-prop-acts">
                  ${p.status === 'pending' ? `<button type="button" class="menu_button tw-up-mini-btn tw-up-pri-btn" data-ag-prop-act="exec">确认执行</button><button type="button" class="menu_button tw-up-mini-btn" data-ag-prop-act="cancel">取消</button>` : ''}
                  ${p.status === 'done' && p.undoData ? `<button type="button" class="menu_button tw-up-mini-btn" data-ag-prop-act="undo">一键撤销</button>` : ''}
                </div>
              </div>`;
            }).join('');
            return `<div class="tw-up-ag-msg ${m.role === 'user' ? 'is-user' : 'is-assistant'}">
              <div class="tw-up-ag-msg-hd">
                <b>${m.role === 'user' ? '你' : 'Agent 助手'}</b>
                <span>${esc(m.meta ? `${m.meta} · ` : '')}${esc(fmtTime(m.ts))}</span>
              </div>
              <div class="tw-up-ag-msg-body">${renderSafeAgentText(m.text)}</div>
              ${propsHtml}
            </div>`;
          }).join('')
        : `<div class="tw-up-ag-welcome">
            <b>欢迎使用 UniPhone Agent 对话操作台</b>
            <div style="font-size:12px;opacity:.84;line-height:1.5">
              这里可以多轮沟通<b>保留原卡状态栏并搭桥</b>、<b>重叠变量取舍或字段级合并</b>、<b>微调存档变量</b>、<b>精简动态提示词</b>和<b>生成 DIY 微应用</b>。所有对话自动留存在本机浏览器，绝不污染主剧情；任何写操作均会先出「提案卡」等你确认且支持一键撤销。
            </div>
            <div class="tw-up-ag-starters">
              ${STARTER_PROMPTS.map((sp, i) => `<button type="button" class="tw-up-ag-starter" data-ag-starter="${i}">${esc(sp.label)}</button>`).join('')}
            </div>
          </div>`;

      const quotaHtml = state.pendingQuotaText
        ? `<div class="tw-up-agent-box" style="margin:0">
            <div class="tw-up-agent-hd"><span class="tw-up-badge is-warn">类 Agent 额度消耗提醒</span></div>
            <p class="tw-up-agent-txt">${esc(state.pendingQuotaText)}</p>
            <label class="tw-up-mini-chk"><input type="checkbox" id="tw_up_ag_quota_mute" /><span>以后不再提醒</span></label>
            <div class="tw-up-bridge-hd-acts">
              <button type="button" class="menu_button tw-up-mini-btn" id="tw_up_ag_quota_no">取消</button>
              <button type="button" class="menu_button tw-up-mini-btn tw-up-pri-btn" id="tw_up_ag_quota_yes">知晓额度消耗，继续</button>
            </div>
          </div>`
        : '';

      const prevDraft = (rootEl.querySelector('#tw_up_ag_input') && rootEl.querySelector('#tw_up_ag_input').value) || '';

      rootEl.className = `tw-up-ag-shell${state.sideOpen ? ' is-side-open' : ''}`;
      rootEl.innerHTML = `
        <aside class="tw-up-ag-side">
          <div class="tw-up-ag-side-hd">
            <b style="font-size:12.5px">对话记录 (${state.sessions.length})</b>
            <button type="button" class="menu_button tw-up-mini-btn tw-up-pri-btn" id="tw_up_ag_new">+ 新会话</button>
          </div>
          <div class="tw-up-ag-scope">
            <button type="button" class="${state.scope === 'all' ? 'is-on' : ''}" data-ag-scope="all">全部会话</button>
            <button type="button" class="${state.scope === 'card' ? 'is-on' : ''}" data-ag-scope="card">当前卡</button>
          </div>
          <input type="search" class="tw-up-ag-search" id="tw_up_ag_search" placeholder="搜索历史会话或内容…" value="${esc(state.search)}" />
          <div class="tw-up-ag-slist">${sideListHtml}</div>
        </aside>
        <div class="tw-up-ag-main">
          <div class="tw-up-ag-ctxbar">
            <div class="tw-up-ag-ctxbar-left">
              <button type="button" class="menu_button tw-up-mini-btn tw-up-ag-sidetoggle" id="tw_up_ag_sidetoggle">会话(${state.sessions.length})</button>
              <select id="tw_up_ag_card_sel" aria-label="Agent 目标角色卡">${charOpts}</select>
              <span class="tw-up-badge is-info" title="发送上下文 + 保留轮数原话合计">上下文 ~${pkt.totalChars} 字${pkt.droppedCount ? ` · 窗口外${pkt.droppedCount}条` : ''}</span>
            </div>
            <div class="tw-up-ag-ctxbar-acts">
              <button type="button" class="menu_button tw-up-mini-btn" id="tw_up_ag_quick_diag" title="不消耗模型额度，直接扫描当前卡并生成搭桥建议提案">0额度快诊</button>
              <button type="button" class="menu_button tw-up-mini-btn" id="tw_up_ag_ctx_btn">${state.ctxDrawerOpen ? '收起上下文' : '上下文设置'}</button>
            </div>
          </div>
          ${ctxDrawerHtml}
          <div class="tw-up-ag-stream" id="tw_up_ag_stream">${streamHtml}</div>
          ${quotaHtml}
          <div class="tw-up-ag-compose">
            <textarea id="tw_up_ag_input" placeholder="输入操作指令或问题（例如：把主角.信用点搭桥到现金、保留原状态栏并把重复任务域合并；Ctrl/⌘+Enter 发送）"${state.busy ? ' disabled' : ''}></textarea>
            <div class="tw-up-ag-compose-foot">
              <span class="tw-up-ag-compose-hint">${state.busy ? 'Agent 正在分析回复中…' : '本机留存 · 写入均需提案卡确认且可撤销'}</span>
              <div class="tw-up-bridge-hd-acts">
                ${state.busy
                  ? `<button type="button" class="menu_button tw-up-mini-btn" id="tw_up_ag_stop">停止</button>`
                  : `<button type="button" class="menu_button tw-up-mini-btn tw-up-pri-btn" id="tw_up_ag_send">发送</button>`}
              </div>
            </div>
          </div>
        </div>
      `;

      const ta = rootEl.querySelector('#tw_up_ag_input');
      if (ta && prevDraft && !state.busy) ta.value = prevDraft;
      if (scrollToBottom) {
        const stream = rootEl.querySelector('#tw_up_ag_stream');
        if (stream) stream.scrollTop = stream.scrollHeight;
      }
      bindEvents();
    }

    function bindEvents() {
      const on = (sel, ev, fn) => {
        const el = rootEl.querySelector(sel);
        if (el) el.addEventListener(ev, fn);
      };

      on('#tw_up_ag_new', 'click', () => createSession(host.getSelectedAvatar(), true));
      on('#tw_up_ag_sidetoggle', 'click', () => { state.sideOpen = !state.sideOpen; render(); });
      on('#tw_up_ag_ctx_btn', 'click', () => { state.ctxDrawerOpen = !state.ctxDrawerOpen; render(); });
      on('#tw_up_ag_quick_diag', 'click', () => runLocalQuickDiagnose());
      on('#tw_up_ag_comp_local', 'click', () => compressEarlierTurns('local'));
      on('#tw_up_ag_comp_ai', 'click', () => compressEarlierTurns('ai'));
      on('#tw_up_ag_toggle_prev', 'click', () => { state.ctxPreviewOpen = !state.ctxPreviewOpen; render(); });
      on('#tw_up_ag_clear_sum', 'click', async () => {
        const s = activeSession();
        if (!s) return;
        s.summaryText = '';
        await persistSession(s);
        render();
      });

      on('#tw_up_ag_search', 'input', (ev) => {
        state.search = String(ev.target.value || '');
        render();
        const inp = rootEl.querySelector('#tw_up_ag_search');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      });

      on('#tw_up_ag_card_sel', 'change', async (ev) => {
        const s = activeSession();
        if (!s) return;
        s.cardAvatar = String(ev.target.value || '');
        s.cardName = cardNameByAvatar(s.cardAvatar);
        await persistSession(s);
        if (s.cardAvatar) await refreshCardDiagCache(s.cardAvatar, true);
        render();
      });

      rootEl.querySelectorAll('[data-ag-scope]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.scope = btn.getAttribute('data-ag-scope') || 'all';
          render();
        });
      });

      rootEl.querySelectorAll('[data-ag-sel]').forEach((row) => {
        row.addEventListener('click', (ev) => {
          if (ev.target && ev.target.closest && ev.target.closest('[data-ag-stop]')) return;
          const id = row.getAttribute('data-ag-sel');
          if (!id || id === state.activeId) return;
          state.activeId = id;
          state.sideOpen = false;
          try { localStorage.setItem(ACTIVE_SESSION_KEY, id); } catch (_) {}
          const s = activeSession();
          if (s && s.cardAvatar) refreshCardDiagCache(s.cardAvatar, false).then(() => render(true));
          else render(true);
        });
      });

      rootEl.querySelectorAll('[data-ag-rename]').forEach((b) => {
        b.addEventListener('click', () => { state.renamingId = b.getAttribute('data-ag-rename'); render(); });
      });
      rootEl.querySelectorAll('[data-ag-rename-ok]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.getAttribute('data-ag-rename-ok');
          const inp = rootEl.querySelector(`[data-ag-rename-in="${CSS.escape(id)}"]`);
          const s = state.sessions.find((x) => x.id === id);
          if (s && inp) {
            s.title = clampStr(inp.value || s.title, 48) || s.title;
            await persistSession(s);
          }
          state.renamingId = '';
          render();
        });
      });
      rootEl.querySelectorAll('[data-ag-del]').forEach((b) => {
        b.addEventListener('click', () => { state.deletingId = b.getAttribute('data-ag-del'); render(); });
      });
      rootEl.querySelectorAll('[data-ag-del-ok]').forEach((b) => {
        b.addEventListener('click', () => removeSession(b.getAttribute('data-ag-del-ok')));
      });
      rootEl.querySelectorAll('[data-ag-del-no]').forEach((b) => {
        b.addEventListener('click', () => { state.deletingId = ''; render(); });
      });
      rootEl.querySelectorAll('[data-ag-exp-md]').forEach((b) => {
        b.addEventListener('click', () => exportSession(b.getAttribute('data-ag-exp-md'), 'md'));
      });
      rootEl.querySelectorAll('[data-ag-exp-json]').forEach((b) => {
        b.addEventListener('click', () => exportSession(b.getAttribute('data-ag-exp-json'), 'json'));
      });

      rootEl.querySelectorAll('[data-ag-ctx]').forEach((chk) => {
        chk.addEventListener('change', async () => {
          const s = activeSession();
          if (!s) return;
          s.contextPrefs[chk.getAttribute('data-ag-ctx')] = !!chk.checked;
          await persistSession(s);
          render();
        });
      });
      rootEl.querySelectorAll('[data-ag-turns]').forEach((b) => {
        b.addEventListener('click', async () => {
          const s = activeSession();
          if (!s) return;
          s.contextPrefs.maxHistoryTurns = Number(b.getAttribute('data-ag-turns')) || 8;
          await persistSession(s);
          render();
        });
      });
      on('#tw_up_ag_pin_add', 'click', async () => {
        const s = activeSession();
        const inp = rootEl.querySelector('#tw_up_ag_pin_in');
        const val = clampStr(inp && inp.value, 160);
        if (!s || !val) return;
        if (s.pinnedRules.indexOf(val) < 0) s.pinnedRules.push(val);
        await persistSession(s);
        render();
      });
      rootEl.querySelectorAll('[data-ag-unpin]').forEach((b) => {
        b.addEventListener('click', async () => {
          const s = activeSession();
          if (!s) return;
          s.pinnedRules.splice(Number(b.getAttribute('data-ag-unpin')), 1);
          await persistSession(s);
          render();
        });
      });

      rootEl.querySelectorAll('[data-ag-starter]').forEach((b) => {
        b.addEventListener('click', () => {
          const item = STARTER_PROMPTS[Number(b.getAttribute('data-ag-starter'))];
          if (!item) return;
          if (item.kind === 'local-diag') {
            runLocalQuickDiagnose();
          } else {
            const ta = rootEl.querySelector('#tw_up_ag_input');
            if (ta) { ta.value = item.text; ta.focus(); }
          }
        });
      });

      rootEl.querySelectorAll('[data-ag-prop-act]').forEach((b) => {
        b.addEventListener('click', () => {
          const box = b.closest('[data-ag-prop]');
          if (!box) return;
          const mId = box.getAttribute('data-ag-msg');
          const pId = box.getAttribute('data-ag-prop');
          const act = b.getAttribute('data-ag-prop-act');
          if (act === 'exec') executeProposal(mId, pId);
          else if (act === 'undo') undoProposal(mId, pId);
          else if (act === 'cancel') cancelProposal(mId, pId);
        });
      });

      on('#tw_up_ag_quota_no', 'click', () => {
        state.pendingQuotaText = '';
        state.pendingSendText = '';
        state.pendingSendMode = '';
        render();
      });
      on('#tw_up_ag_quota_yes', 'click', () => {
        const mute = rootEl.querySelector('#tw_up_ag_quota_mute');
        if (mute && mute.checked) host.setAgentNoticeMuted(true);
        const mode = state.pendingSendMode;
        const txt = state.pendingSendText;
        state.pendingQuotaText = '';
        state.pendingSendText = '';
        state.pendingSendMode = mode === 'ai-compress' ? 'ai-compress-confirmed' : '';
        if (mode === 'ai-compress') compressEarlierTurns('ai');
        else if (txt) sendUserMessage(txt, true);
      });

      const doSend = () => {
        const ta = rootEl.querySelector('#tw_up_ag_input');
        const txt = ta ? ta.value.trim() : '';
        if (!txt) return;
        ta.value = '';
        sendUserMessage(txt, false);
      };
      on('#tw_up_ag_send', 'click', doSend);
      on('#tw_up_ag_input', 'keydown', (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter' && ev.keyCode !== 229) {
          ev.preventDefault();
          doSend();
        }
      });
      on('#tw_up_ag_stop', 'click', () => {
        try {
          const br = host.buildHostAiBridge();
          if (state.abortGenId && br && typeof br.cancel === 'function') br.cancel(state.abortGenId);
        } catch (_) {}
        state.busy = false;
        state.abortGenId = '';
        render();
      });
    }

    const ready = loadSessions().then(async () => {
      const s = activeSession();
      if (s && s.cardAvatar) await refreshCardDiagCache(s.cardAvatar, false);
      render(true);
    });

    return {
      ready,
      async onOpen(opts) {
        opts = opts || {};
        await ready;
        const targetAv = String(opts.cardAvatar || host.getSelectedAvatar() || '');
        const s = activeSession();
        if (targetAv && s && !s.cardAvatar && !s.messages.length) {
          s.cardAvatar = targetAv;
          s.cardName = cardNameByAvatar(targetAv);
          await persistSession(s);
        } else if (targetAv && s && s.cardAvatar !== targetAv && opts.autoQuickDiagnose) {
          await createSession(targetAv, false);
        }
        const cur = activeSession();
        if (cur && cur.cardAvatar) await refreshCardDiagCache(cur.cardAvatar, true);
        render(true);
        if (opts.autoQuickDiagnose) {
          await runLocalQuickDiagnose();
        }
      },
      runLocalQuickDiagnose,
      getState() {
        const s = activeSession();
        return {
          sessionCount: state.sessions.length,
          activeId: state.activeId,
          activeTitle: s ? s.title : '',
          messageCount: s ? s.messages.length : 0,
          contextPacket: buildContextPacket(s),
        };
      },
    };
  }

  window.__twUniPhoneAgentConsole = Object.freeze({ mount });
})();
