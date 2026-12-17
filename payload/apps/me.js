/* UniPhone Runtime App Module: me (自身) · v1.2.8 · hash=6680e2a8b9ab · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("me", { id: "me", name: "自身", version: "1.2.8", hash: "6680e2a8b9ab", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/me.js ---- */
/* 自身（独立契约 APP · 由外壳迁出，保留 legacyChrome 顶栏与成长六维雷达） */
(function () {
  function phHasGrowthTabs(S) {
    if (typeof HaitianGrowth !== 'undefined' && HaitianGrowth && typeof HaitianGrowth.normalize === 'function') return true;
    var u = (S && S.user) || {};
    if (u.核心属性 && typeof u.核心属性 === 'object' && keys(u.核心属性).length) return true;
    if (S && S.天赋与技能 && typeof S.天赋与技能 === 'object' && (keys(S.天赋与技能.技能 || {}).length || keys(S.天赋与技能.天赋 || {}).length)) return true;
    return false;
  }

  function htoAttributeValues(attrs) {
    var d = htoGrowthCurrent();
    return HaitianGrowth.attrs.map(function (k) {
      return Math.max(0, Math.min(99, n(attrs[k]) + (d && d.kind === 'attrs' ? n(d.deltas[k]) : 0)));
    });
  }

  function htoAttributeRadar(attrs) {
    var values = htoAttributeValues(attrs),
      scale = Math.max(20, Math.ceil(Math.max.apply(null, values) / 10) * 10),
      cx = 140,
      cy = 114,
      r = 78;
    function point(i, ratio) {
      var a = -Math.PI / 2 + i * Math.PI / 3;
      return [cx + Math.cos(a) * r * ratio, cy + Math.sin(a) * r * ratio];
    }
    function polygon(ratio) {
      return values.map(function (v, i) { return point(i, ratio).join(','); }).join(' ');
    }
    var h = '<svg class="ph-attr-radar" viewBox="0 0 280 230" role="img" aria-label="六维属性：' + esc(HaitianGrowth.attrs.map(function (k, i) { return k + ' ' + values[i]; }).join('，')) + '">';
    [0.25, 0.5, 0.75, 1].forEach(function (ratio) {
      h += '<polygon points="' + polygon(ratio) + '" class="ph-radar-ring"/>';
    });
    values.forEach(function (v, i) {
      var p = point(i, 1), label = point(i, 1.24);
      h += '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0] + '" y2="' + p[1] + '" class="ph-radar-ring"/><text x="' + label[0] + '" y="' + label[1] + '" text-anchor="middle" dominant-baseline="middle">' + esc(HaitianGrowth.attrs[i]) + ' ' + v + '</text>';
    });
    h += '<polygon class="ph-radar-value" points="' + values.map(function (v, i) { return point(i, v / scale).join(','); }).join(' ') + '"/>';
    values.forEach(function (v, i) {
      var p = point(i, v / scale);
      h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2" fill="var(--g)"/>';
    });
    return h + '</svg><div class="ph-growth-note">六维图外圈 ' + scale + ' · 随属性范围缩放</div>';
  }

  function htoAttributeBar(k, attrs) {
    var index = HaitianGrowth.attrs.indexOf(k), v = htoAttributeValues(attrs)[index];
    return '<div class="ph-attr-meter" role="progressbar" aria-label="' + esc(k) + '属性点" aria-valuemin="0" aria-valuemax="99" aria-valuenow="' + v + '"><i style="width:' + (v / 99 * 100) + '%"></i></div>';
  }

  function appMEState(S) {
    var d = S.island || {}, u = S.user || {}, physical = Array.isArray(S.physiologyView) ? S.physiologyView : [], isIsland = !!d.runId || d.health != null;
    var h = hd('自身') + (phHasGrowthTabs(S) ? tabs(['状态', '属性', '天赋技能']) : '');
    function statusItem(label, shown, value, level, status, bar) {
      level = ['normal', 'notice', 'urgent'].indexOf(level) >= 0 ? level : 'normal';
      var ratio = Number(value), width = Number.isFinite(ratio) ? Math.max(0, Math.min(100, ratio)) : 0;
      return '<div class="ph-survival-item" data-ph-level="' + level + '"><div class="ph-survival-line"><span>' + esc(label) + '</span><b>' + esc(shown) + '</b></div>' +
        (status ? '<span class="ph-survival-status">' + esc(status) + '</span>' : '') +
        (bar ? '<div class="ph-survival-meter"><i style="width:' + width + '%"></i></div>' : '') + '</div>';
    }
    var headTitle = isIsland ? '生存状态' : (u.姓名 ? esc(u.姓名) + ' · 状态' : '主角状态');
    var headBadge = '';
    if (isIsland && S.terminalSummary) {
      headBadge = '<span class="ph-survival-points">终端点数 <b>' + n(S.terminalSummary.balance) + '</b></span>';
    } else {
      var moneyBits = [];
      if (u.现金 != null) moneyBits.push('现金 <b>' + esc(u.现金) + '</b>');
      if (u.存款 != null && Number(u.存款) !== 0) moneyBits.push('存款 <b>' + esc(u.存款) + '</b>');
      if (S.系统 && S.系统.积分 != null && Number(S.系统.积分) !== 0) moneyBits.push('积分 <b>' + esc(S.系统.积分) + '</b>');
      if (!moneyBits.length && u.状态) moneyBits.push('<b>' + esc(u.状态) + '</b>');
      headBadge = moneyBits.length ? '<span class="ph-survival-points">' + '<span>' + moneyBits.join('</span><span>') + '</span>' + '</span>' : '';
    }
    h += '<section class="ph-gl ph-survival" aria-label="主角状态"><div class="ph-survival-head"><strong>' + headTitle + '</strong>' + headBadge + '</div><div class="ph-survival-grid">';
    if (isIsland) {
      var life = Math.max(0, Math.min(100, n(d.health)));
      h += statusItem('生命', life + ' / 100', life, life <= 30 ? 'urgent' : life <= 60 ? 'notice' : 'normal', '', true);
    }
    [['体力', u.体力], ['饱腹', u.饱腹值], ['水分', u.水分值], ['洁净', u.洁净值]].forEach(function (row) {
      var hasVal = row[1] !== undefined && row[1] !== null && row[1] !== '';
      var value = hasVal ? Math.max(0, Math.min(100, n(row[1]))) : 100;
      var lv = value <= 25 ? 'urgent' : value <= 50 ? 'notice' : 'normal';
      h += statusItem(row[0], hasVal ? (value + ' / 100') : '—', hasVal ? value : 0, hasVal ? lv : 'normal', '', true);
    });
    physical.filter(function (row) { return row && ['体温', '尿意', '疲劳', '疼痛'].indexOf(row.key) >= 0; }).forEach(function (row) {
      var value = Number(row.value), shown = row.display || ((Number.isFinite(value) ? value : '—') + (row.unit || ''));
      h += statusItem(row.label || row.key, shown, value, row.level, row.status || '', row.key !== '体温');
    });
    h += '</div></section>';
    var meWr = isAppVisible('wardrobe') ? '<div class="tw-flow chd-tools" style="margin:0 0 10px"><button type="button" data-ph-act="chwardrobe:%E7%8E%A9%E5%AE%B6">' + TW.ui.glyph('hanger') + '<span>打开我的衣柜</span></button>' + (isAppVisible('paint') ? '<button type="button" data-ph-act="chpaint:portrait:%E7%8E%A9%E5%AE%B6">' + TW.ui.glyph('palette') + '<span>AI 绘坊</span></button>' : '') + '</div>' : '';
    return h + meWr + htoGrowthSummary(S) + htoUserDetails(S);
  }

  function appME(S) {
    var hasGrowth = phHasGrowthTabs(S);
    if (tabIdx === 0 || !hasGrowth) return appMEState(S);
    if (typeof HaitianGrowth === 'undefined' || !HaitianGrowth || typeof HaitianGrowth.normalize !== 'function') {
      var h0 = hd('自身') + tabs(['状态', '属性', '天赋技能']);
      if (tabIdx === 1) {
        var uAttrs = (S.user && S.user.核心属性) || {};
        return h0 + (keys(uAttrs).length ? htoVariablePanel('核心属性', uAttrs, '/user/核心属性', true) : '<div class="ph-gl">当前角色卡未配置核心属性。</div>');
      }
      var rawTs = S.天赋与技能 || {};
      return h0 + (keys(rawTs).length ? htoVariablePanel('天赋与技能', rawTs, '/天赋与技能', true) : '<div class="ph-gl">当前角色卡未配置天赋与技能。</div>');
    }
    var h = hd('自身') + tabs(['状态', '属性', '天赋技能']) + htoGrowthSummary(S), d = htoGrowthCurrent(), view = S;
    try { view = d && d.preview.needsMigration ? d.preview.stat : HaitianGrowth.normalize(S); } catch (error) { return h + '<div class="ph-gl">' + esc(error.message) + '</div>' + htoGrowthControls('skills', S); }
    if (d && d.preview.needsMigration) view = d.preview.stat;
    var kind = tabIdx === 1 ? 'attrs' : 'skills';
    h += htoGrowthControls(kind, view);
    if (tabIdx === 1) {
      var attrs = view.user.核心属性 || {}, total = 0;
      h += '<div class="ph-gl ph-growth">' + htoAttributeRadar(attrs);
      HaitianGrowth.attrs.forEach(function (k) {
        var v = n(attrs[k]), mod = Math.floor((v - 10) / 2);
        total += v;
        h += '<div class="ph-growth-attribute"><div><b>' + esc(k) + '</b><span>' + v + ' · 调整 ' + (mod > 0 ? '+' : '') + mod + '</span></div>' + htoGrowthAdjust('attrs', k) + '</div>' + htoAttributeBar(k, attrs);
      });
      return h + '<div class="ph-growth-note">合计 ' + total + ' · 开局六维共60点；升级点数另行结算。调整值 = floor((属性−10)/2)</div></div>';
    }
    var ts = view.天赋与技能 || {}, talents = ts.天赋 || {}, skills = ts.技能 || {};
    h += '<div class="ph-growth-label">技能与熟练经验</div>';
    keys(skills).forEach(function (k) {
      var s = skills[k], lv = HaitianGrowth.level(s.技能等级), b = HaitianGrowth.bonus(lv), xp = s.熟练经验 || 0;
      h += '<div class="ph-gl ph-growth"><div class="ph-growth-line"><b>' + esc(s.技能名称 || k) + '</b><span>' + esc(s.技能等级) + ' · ' + b.阶段 + '</span></div>';
      h += '<div class="ph-growth-line ph-growth-note"><span>熟练经验 ' + xp + (lv === 15 ? ' · 已满级' : ' / ' + HaitianGrowth.skillCost(lv)) + '</span><span>通用检定 ' + (b.通用 >= 0 ? '+' : '') + b.通用 + '</span></div><div class="ph-bar"><i style="width:' + (lv === 15 ? 100 : Math.min(100, 100 * xp / HaitianGrowth.skillCost(lv))) + '%;background:var(--g)"></i></div>';
      h += '<div>' + esc(s.技能效果 || '') + '</div>';
      if (s.技能熟练度 && s.技能熟练度 !== b.阶段) h += '<div class="ph-growth-note">熟练描述：' + esc(s.技能熟练度) + '</div>';
      h += htoGrowthAdjust('skills', k) + '<button type="button" class="ph-ui-chip" data-ph-act="gr:skilldel:' + esc(encodeURIComponent(k)) + '"' + (d ? ' disabled' : '') + '>删除技能</button></div>';
    });
    if (!keys(skills).length) h += '<div class="ph-gl">暂无技能；首次实际尝试会建立技能并获得经验。</div>';
    h += '<div class="ph-growth-label">天赋</div>';
    keys(talents).forEach(function (k) { h += htoTalentCard(k, talents[k]); });
    if (!keys(talents).length) h += '<div class="ph-gl">暂无天赋</div>';
    return h;
  }

  TW.register({
    id: 'me',
    legacyChrome: true,
    view: function (ctx) { return appME(ctx.S); },
  }, { replace: true });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
