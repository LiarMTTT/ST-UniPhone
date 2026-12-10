/* UniPhone Runtime App Module: ch (角色档案) · v1.2.5 · hash=96d9695d72e3 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("ch", { id: "ch", name: "角色档案", version: "1.2.5", hash: "96d9695d72e3", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/ch.js ---- */
/* 角色档案（独立契约 APP · 由外壳迁出，保留 legacyChrome 顶栏、立绘大图与重命名/删除浮层） */
(function () {
  var CHD_FAV = [[0, '陌生'], [200, '熟稔'], [400, '亲近'], [600, '深交'], [800, '伴侣']];
  var CHD_METERS = [['体力值', '体力'], ['饱腹值', '饱腹'], ['水分值', '水分'], ['洁净值', '洁净']];
  var CHD_GO = { 同行: 'ok', 驻守据点: 'accent', 失联: 'danger' };
  var CHD_USED = { 姓名: 1, 身份: 1, 年龄: 1, 与user的关系: 1, 好感度: 1, 羁绊标签: 1, 同行状态: 1, 位置: 1, 最后已知位置: 1, 所在空间: 1, 坐标: 1, 已知: 1, 在线: 1, 角色类型: 1, 心声: 1, 自我认知: 1, 意识路线: 1, 状态: 1, 外貌描写: 1, 身高: 1, 颜值评分: 1, 衣着: 1, 最后互动摘要: 1, 变量冻结: 1, 冻结原因: 1, 冻结时间: 1, 备注: 1 };

  function chdKnown(v) { return shouldRenderValue(v) && (!!uiDraft.showEmpty || typeof v !== 'string' || !/^(未知|不详)$/.test(v.trim())); }
  function chdText(v) { return String(displayValue(v)); }
  function chdChip(label, tone) { return '<span class="chd-chip"' + (tone ? ' data-tone="' + tone + '"' : '') + '>' + esc(label) + '</span>'; }
  function chdKv(label, v) { return '<span class="chd-kv"><i>' + esc(label) + '</i><b>' + esc(chdText(v)) + '</b></span>'; }
  function chdDl(o) {
    var rows = keys(o).filter(function (k) { return chdKnown(o[k]); }).map(function (k) { return '<dt>' + esc(k) + '</dt><dd>' + esc(chdText(o[k])) + '</dd>'; }).join('');
    return rows ? '<dl class="chd-dl">' + rows + '</dl>' : '';
  }
  function chdSec(title, bodyHtml, cls) { return bodyHtml ? '<section class="chd-sec' + (cls ? ' ' + cls : '') + '" data-chd-sec="' + esc(title) + '">' + (cls ? '' : '<h3>' + esc(title) + '</h3>') + bodyHtml + '</section>' : ''; }
  function chdLadder(fav) {
    fav = Math.max(0, Math.min(1000, fav));
    var lv = chFavLv(fav);
    var rungs = CHD_FAV.map(function (r, i) {
      var hi = i + 1 < CHD_FAV.length ? CHD_FAV[i + 1][0] : 1000;
      var fill = Math.max(0, Math.min(1, (fav - r[0]) / (hi - r[0])));
      return '<span class="chd-rung' + (lv === r[1] ? ' chd-on' : '') + '"><i><em style="width:' + Math.round(fill * 100) + '%"></em></i><b>' + r[1] + '</b></span>';
    }).join('');
    return '<div class="chd-fav" role="meter" aria-label="好感度 ' + fav + '，' + lv + '" aria-valuemin="0" aria-valuemax="1000" aria-valuenow="' + fav + '"><div class="chd-fav-top"><span>好感</span><b>' + lv + '</b><em>' + fav + '</em></div><div class="chd-ladder">' + rungs + '</div></div>';
  }
  function chdHero(nm, c) {
    var token = encodeURIComponent(nm), bond = c.羁绊标签 === true, busy = charBondBusyName === nm, age = String(c.年龄 == null ? '' : c.年龄).trim(), go = String(c.同行状态 || '').trim(), chips = '';
    var who = [chdKnown(c.身份) ? chdText(c.身份) : '', chdKnown(c.年龄) ? (/^\d+$/.test(age) ? age + ' 岁' : age) : ''].filter(Boolean).join(' · ');
    if (htoRosterCharacter(c)) chips += chdChip(c.变量冻结 === true ? '已冻结' : '已知', '');
    else if (chdKnown(go)) chips += chdChip(go === '同行' ? '同行中' : go, CHD_GO[go] || '');
    if (chdKnown(c.与user的关系)) chips += chdChip(chdText(c.与user的关系), '');
    if (chdKnown(c.角色类型)) chips += chdChip(chdText(c.角色类型), 'faint');
    var where = chdKnown(c.位置) ? chdText(c.位置) : chdKnown(c.最后已知位置) ? '最后见于 ' + chdText(c.最后已知位置) : '';
    return '<section class="chd-hero" data-big="' + phPortraitLarge(nm) + '"><button type="button" class="chd-portrait" aria-label="切换立绘状态" data-ph-portrait="' + token + '">' + characterPortrait(nm) + '</button>'
      + '<div class="chd-id"><div class="chd-name"><b>' + esc(chdKnown(c.姓名) ? chdText(c.姓名) : nm) + '</b>' + (c.在线 === true ? '<i class="chd-online" role="img" aria-label="在线"></i>' : '')
      + '<button type="button" class="chd-bond" data-ph-bond="' + token + '" data-active="' + (bond ? '1' : '0') + '" aria-pressed="' + bond + '" title="' + (bond ? '解除羁绊' : '加入羁绊') + '"' + (busy ? ' disabled' : '') + '>' + TW.ui.glyph('heart') + '<span>' + (busy ? '正在保存…' : bond ? '羁绊' : '加入羁绊') + '</span></button></div>'
      + (who ? '<p class="chd-who">' + esc(who) + '</p>' : '') + (chips ? '<div class="chd-chips">' + chips + '</div>' : '')
      + (where ? '<p class="chd-where">' + TW.ui.glyph('pin') + '<span>' + esc(where) + '</span></p>' : '') + chdLadder(n(c.好感度)) + '</div></section>';
  }
  function chdActions(nm, c) {
    var token = encodeURIComponent(nm), go = String(c.同行状态 || ''), big = phPortraitLarge(nm);
    function to(verb, label, icon, state, now) {
      var curSt = go === state;
      return '<button type="button" class="chd-go" data-ph-act="chdream:' + verb + ':' + token + '"' + (curSt ? ' disabled aria-current="true"' : '') + '>' + TW.ui.glyph(curSt ? 'check' : icon) + '<span>' + (curSt ? now : label) + '</span></button>';
    }
    function tool(attr, icon, label) { return '<button type="button" ' + attr + '>' + TW.ui.glyph(icon) + '<span>' + label + '</span></button>'; }
    return (htoRosterCharacter(c) ? '' : '<div class="chd-gos">' + to('follow', '邀请同行', 'users', '同行', '同行中') + to('stay', '留驻此处', 'pin', '留驻', '留驻中') + to('home', '带回据点', 'home', '驻守据点', '驻守中') + '</div>')
      + (charTipName === nm && charTipText ? TW.ui.status(charTipText, charTipBad) : '')
      + '<div class="tw-flow chd-tools">' + tool('data-ph-act="chpaint:portrait:' + token + '"', 'palette', '生成立绘') + (isAppVisible('wardrobe') ? tool('data-ph-act="chwardrobe:' + token + '"', 'hanger', '衣柜换装') : '') + tool('data-ph-act="chpaint:tags:' + token + '"', 'tag', '绘图词条') + tool('data-ph-act="chfill:' + token + '"', 'wand', '补全档案') + tool('data-ph-media-settings="' + token + '" aria-expanded="false"', 'photo', '媒体设置')
      + tool('data-ph-profile-image="' + token + '" aria-pressed="' + big + '"', big ? 'minimize' : 'maximize', big ? '立绘缩小' : '立绘大图') + tool('data-ph-profile-package="' + token + '"', 'package', '转为工坊角色')
      + tool('data-ph-character-rename="' + token + '"', 'pencil', '重命名') + '</div>';
  }
  function chdVoice(c) {
    var voice = chdKnown(c.心声) ? chdText(c.心声) : '', self = chdKnown(c.自我认知) ? chdText(c.自我认知) : '';
    return chdSec('心声', (voice ? '<blockquote>' + esc(voice) + '</blockquote><small>心声</small>' : '') + (self ? '<p><i>自我认知</i>' + esc(self) + '</p>' : ''), 'chd-voice');
  }
  function chdNow(c) {
    var raw = c.状态, st = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, rest = {}, meters = '';
    var doing = chdKnown(st.姿态与交互) ? chdText(st.姿态与交互) : '', mood = chdKnown(st.当前状态) ? chdText(st.当前状态) : st !== raw && chdKnown(raw) ? chdText(raw) : '', recent = chdKnown(c.最后互动摘要) ? chdText(c.最后互动摘要) : '';
    CHD_METERS.forEach(function (m) {
      var v = st[m[0]];
      if (!chdKnown(v)) return;
      var num = typeof v === 'number' ? v : parseFloat(v), ok = isFinite(num), pct = ok ? Math.max(0, Math.min(100, num)) : 0;
      meters += '<div class="chd-meter"' + (ok ? ' data-tone="' + (pct >= 60 ? 'ok' : pct >= 30 ? 'warn' : 'danger') + '"' : '') + '><span>' + m[1] + '</span><i><em style="width:' + pct + '%"></em></i><b>' + esc(chdText(v)) + '</b></div>';
    });
    keys(st).forEach(function (k) { if (k !== '姿态与交互' && k !== '当前状态' && !CHD_METERS.some(function (m) { return m[0] === k; })) rest[k] = st[k]; });
    return chdSec('此刻', (doing || mood ? '<p class="chd-doing">' + esc(doing) + (mood ? chdChip(mood, 'accent') : '') + '</p>' : '') + (meters ? '<div class="chd-meters">' + meters + '</div>' : '') + chdDl(rest) + (recent ? '<p class="chd-recent"><i>最近</i>' + esc(recent) + '</p>' : ''));
  }
  function chdLook(c) {
    var kv = [['身高', c.身高], ['颜值', c.颜值评分]].filter(function (p) { return chdKnown(p[1]); }).map(function (p) { return chdKv(p[0], p[1]); }).join('');
    return chdSec('外貌', (chdKnown(c.外貌描写) ? '<p class="chd-desc">' + esc(chdText(c.外貌描写)) + '</p>' : '') + (kv ? '<div class="tw-flow chd-kvs">' + kv + '</div>' : ''));
  }
  function chdWear(nm, c) {
    var o = c.衣着 || c.当前穿着 || c.服装;
    var token = encodeURIComponent(nm);
    var wrAct = isAppVisible('wardrobe') ? '<div style="margin-top:8px"><button type="button" class="ph-ui-chip" data-ph-act="chwardrobe:' + token + '">' + TW.ui.glyph('hanger') + ' 去衣柜换装 / 拍立绘</button></div>' : '';
    if (!o || typeof o !== 'object' || Array.isArray(o)) return chdSec('衣着', (chdKnown(o) ? '<p class="chd-desc">' + esc(chdText(o)) + '</p>' : '') + wrAct);
    var kv = keys(o).filter(function (k) { return chdKnown(o[k]); }).map(function (k) { return chdKv(k, o[k]); }).join('');
    return chdSec('衣着', (kv ? '<div class="tw-flow chd-kvs">' + kv + '</div>' : '') + wrAct);
  }
  function chdRest(c) {
    var plain = {}, out = '';
    keys(c).forEach(function (k) {
      if (CHD_USED[k]) return;
      var v = c[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) out += chdSec(k, chdDl(v));
      else plain[k] = v;
    });
    return chdSec('资料', chdDl(plain)) + out;
  }
  function chDetail(nm, c) {
    var secs = chdVoice(c) + chdNow(c) + chdLook(c) + chdWear(nm, c) + chdRest(c) + chdSec('归档状态', chdDl({ 变量冻结: c.变量冻结, 冻结原因: c.冻结原因, 冻结时间: c.冻结时间 })) + chdSec('备注', chdKnown(c.备注) ? '<p class="chd-note">' + esc(chdText(c.备注)) + '</p>' : '');
    return dhead(nm, 'chback', '') + '<div class="chd">' + chdHero(nm, c) + chdActions(nm, c) + (secs ? '<div class="tw-cols chd-cols">' + secs + '</div>' : '')
      + '<footer class="chd-foot">' + characterPendingPanel() + '<button type="button" class="chd-del" data-ph-character-delete="' + esc(encodeURIComponent(nm)) + '"' + (phCharacterBusy ? ' disabled' : '') + '>' + TW.ui.glyph('trash') + '<span>删除角色</span></button></footer></div>';
  }

  function charCard(nm, c) {
    function known(v) { return chdKnown(v) ? chdText(v) : ''; }
    var token = encodeURIComponent(nm), fav = Math.max(0, Math.min(1000, n(c.好感度))), bond = c.羁绊标签 === true, st = String(c.同行状态 || '').trim(), age = known(c.年龄), src = mediaSrc(nm, 'avatar', 'normal'), open = ' data-ph-act="chsel:' + token + '"';
    var status = st === '同行' ? ['同行中', 'ok'] : st === '驻守据点' ? ['驻守据点', 'accent'] : st === '失联' ? ['失联', 'danger'] : [known(st) || '未同行', 'blue'];
    var where = known(c.位置) || (known(c.最后已知位置) ? '最后见于 ' + known(c.最后已知位置) : ''), note = known(c.心声) ? '「' + known(c.心声) + '」' : known(c.与user的关系);
    function btn(label, verb, icon, state, now) {
      var curSt = st === state;
      return '<button type="button" class="ph-ui-chip dc-btn" data-ph-act="chdream:' + verb + ':' + token + '"' + (curSt ? ' disabled aria-current="true"' : '') + '>' + TW.ui.glyph(curSt ? 'check' : icon) + (curSt ? now : label) + '</button>';
    }
    return '<article class="dc-card dc-person"><span class="dc-avatar dc-avatar-lg"' + open + '>' + (src ? '<img src="' + esc(src) + '" alt="' + esc(nm) + '头像">' : '<b>' + mediaInitial(nm) + '</b>') + '</span><div class="dc-person-main"' + open + '><div class="dc-person-head"><strong>' + esc(nm) + '</strong>' + (age ? '<small>' + esc(/^\d+$/.test(age) ? age + ' 岁' : age) + '</small>' : '') + (bond ? '<i class="ti ti-heart-filled" style="color:#c25a82"></i>' : '') + '<span class="dc-tag" data-dc-tone="' + status[1] + '">' + esc(status[0]) + '</span></div>'
      + '<p class="dc-person-line">' + esc(known(c.身份) || '身份未记录') + (where ? '<span class="chl-where">' + TW.ui.glyph('pin') + esc(where) + '</span>' : '') + '</p><div class="dc-affinity"><span>好感 · ' + chFavLv(fav) + '</span><span class="dc-meter" data-dc-tone="accent"><i style="width:' + (fav / 10) + '%"></i></span><b>' + fav + '</b></div>' + (note ? '<p class="dc-person-note">' + esc(note) + '</p>' : '') + '</div>'
      + '<div class="dc-row-actions">' + btn('邀请同行', 'follow', 'users', '同行', '同行中') + btn('留驻此处', 'stay', 'pin', '留驻', '留驻中') + btn('带回据点', 'home', 'home', '驻守据点', '驻守中') + '</div></article>';
  }

  function rosterRow(nm, c) {
    function known(v) { return chdKnown(v) ? chdText(v) : ''; }
    var fav = Math.max(0, Math.min(1000, n(c.好感度))), src = mediaSrc(nm, 'avatar', 'normal'), age = known(c.年龄);
    var tag = c.羁绊标签 === true ? ['羁绊', 'accent'] : c.变量冻结 === true ? ['已冻结', ''] : /^已知/.test(String(c.角色类型 || '')) ? ['已知', 'blue'] : ['当前互动', 'ok'];
    var line = [known(c.身份), age ? (/^\d+$/.test(age) ? age + ' 岁' : age) : '', known(c.与user的关系)].filter(Boolean).join(' · ');
    return '<button type="button" class="chl-row" data-ph-act="chsel:' + encodeURIComponent(nm) + '"><span class="dc-avatar">' + (src ? '<img src="' + esc(src) + '" alt="">' : '<b>' + mediaInitial(nm) + '</b>') + '</span><span class="chl-row-main"><span class="chl-row-head"><b>' + esc(nm) + '</b><span class="dc-tag"' + (tag[1] ? ' data-dc-tone="' + tag[1] + '"' : '') + '>' + tag[0] + '</span></span>' + (line ? '<small>' + esc(line) + '</small>' : '') + '</span><span class="chl-row-fav"><b>' + fav + '</b><small>' + chFavLv(fav) + '</small></span></button>';
  }

  function appCH(S) {
    var cs = S.角色档案 || {};
    if (chSel && cs[chSel]) return chDetail(chSel, cs[chSel]);
    var all = keys(cs);
    var pick = [function (c) { return !htoRosterCharacter(c); }, function (c) { return c.羁绊标签 === true; }, function () { return true; }];
    var tab = pick[tabIdx] ? tabIdx : 0;
    var count = pick.map(function (f) { return all.filter(function (name) { return f(cs[name]); }).length; });
    var h = hd('角色档案') + tabs(['角色档案 ' + count[0], '羁绊 ' + count[1], '花名册 ' + count[2]]) + characterPendingPanel();
    var names = all.filter(function (name) { return pick[tab](cs[name]); });
    if (!names.length) return h + emptyView(['暂无角色', '还没有羁绊角色', '还没有角色'][tab], 'users');
    if (tab === 2) return h + '<div class="tw-cols chl-cols">' + names.map(function (name) { return rosterRow(name, cs[name]); }).join('') + '</div><p class="dc-caption">花名册是角色档案的只读映射，出场与否都列在这里。点一行查看完整档案。</p>';
    return h + '<div class="tw-cols chl-cols">' + names.map(function (name) { return charCard(name, cs[name]); }).join('') + '</div><p class="dc-caption">邀请会写入聊天草稿，关系与决定在故事中发展。点头像或名字查看完整档案。只听说过或已离场冻结的角色在花名册里。</p>';
  }

  TW.register({
    id: 'ch',
    legacyChrome: true,
    view: function (ctx) { return appCH(ctx.S); },
  }, { replace: true });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
