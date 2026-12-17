/* UniPhone Runtime App Module: mk (网购) · v1.2.8 · hash=994eb2267055 · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("mk", { id: "mk", name: "网购", version: "1.2.8", hash: "994eb2267055", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/mk.js ---- */
/* 网购（契约 APP，接上外壳里一直没注册的旧黑市页 appMK）
 * 基线：神豪 1.4.6 外卖 / 网购（按需生成货单、下单即结算、订单块写进楼层、网购物品先登记在途）；末日 长夜都 的物资兑换 / 黑市留作设置里的一键预设。
 * 数据：外壳的 market 数据层——聊天存储 ph_commerce_v1（设置、两类货单、订单；主线看不到）。搜索框与生成走外壳动作 marketrefresh / marketcancel / marketretry。
 * 结算（设置里可关）：下单是一次整表写入——从现金变量扣款、物品登记进 资产库.物品（状态 在途、不放进任何容器），要么都成、要么都不成；之后订单块追加到最后一楼（带去重标记）。
 *   现金变量用外壳的 marketCash（与直播共用：默认认 MARKET_CASH 里第一个存在的，不是数字就报出来；设置里可以指定路径）。送达前可取消（退款、撤回仍在途的物品）；送达后「收进随身」（主线已经收好的不重复放）。
 *   关掉结算只记订单：不扣钱、不写楼层，由正文自行处理。
 * 手机写进最新楼的改动会被重 roll、继续生成、重新处理变量、回档冲掉（架构问题，待驾驶员定）：登记过物品的单在变量里找不到就标出来、不给退款。
 * 进度按剧情时间算（外卖分钟、网购小时），分四段；打开期间每 20 秒看一眼剧情时间，变了就重绘（宿主没通知重绘时进度也跟得上）。
 * 招牌模块「钱包 + 配送进度」：余额，加上最急的一单的四段进度与预计送达。 */
(function () {
  var STAGES = { food: ['商家备餐', '骑手配送', '即将送达', '已送达'], shopping: ['商家备货', '运输中', '派送中', '已送达'] };
  // 一键预设：都市即默认；末日 = 长夜都南港的物资兑换 / 黑市（旧黑市提示词里的世界前提搬到这里）
  var PRESETS = {
    city: { label: '都市', food: '外卖', shop: '网购', currency: '¥', theme: '' },
    doom: { label: '末日', food: '物资兑换', shop: '黑市', currency: '点', theme: '末日城市长夜都，爆发后第三个月，电没崩但没粮没药没法律，墙内以点数计价、墙外以子弹计价。物资兑换是南港安全区兑换窗口当天可领或可换的物资（口粮、净水、燃料电池、药品、耗材等），送达时间就是排队领取的时间；黑市是夜里在南港围墙根自发聚集的网络，没有首领，流转的是不方便走明账、来路不清或要销赃的东西（武器零件、药品、外骨骼与载具零件、图纸、情报等），卖家只报中间人代号，不写真实姓名。' },
  };
  var RANK = { arrived: 0, pending: 1, lost: 1, moving: 2 };
  var st = { ask: null, form: null, busy: false, timer: 0, minute: null };

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function own(o, k) { return !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k); }
  function text(v) { return v == null ? '' : String(v).trim(); }
  function tip(t, bad) { marketTipText = t || ''; marketTipBad = !!bad; }
  function find(list, id) { return arr(list).filter(function (o) { return o && o.id === id; })[0] || null; }
  // 订单与设置都在外壳的 marketStore 里，改完整份存回聊天存储（存完 marketStore 换成新对象，之后要重新取）
  function save() { try { marketStore = persistMarketSnapshot(marketStore); return true; } catch (e) { tip(e && e.message ? e.message : '网购记录保存失败', true); return false; } }
  function itemOf(store, k, rev, id) { var c = store && store.catalogs[k]; return c && c.revision === rev ? find(c.items, id) : null; }
  function hasLib(S) { var lib = S && S.资产库; return !!lib && typeof lib === 'object' && !Array.isArray(lib); }

  // ---------- 剧情时间与订单状态 ----------
  function hhmm(m) { m = ((m % 1440) + 1440) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  // 预计送达的剧情时间，照下单时的写法写成绝对时间：第 N 天 / 年月日 / 月日；只有钟点的写当日 / 次日 / N 天后（相对下单那天）
  function etaText(o) {
    if (o.etaRpMinute === null || o.placedRpMinute === null) return marketLeadText(marketLeadMinutes(o.item, o.kind)) + '后';
    var e = o.etaRpMinute, kind = o.rpKind || (/第\s*([0-9]+|[零一二两三四五六七八九十]+)\s*天/.test(o.placedRpLabel) ? 'day' : 'time');
    if (kind === 'day') return '第 ' + (Math.floor(e / 1440) + 1) + ' 天 ' + hhmm(e);
    if (kind === 'date' || kind === 'md') { var d = new Date(e * 60000); return (kind === 'date' ? d.getUTCFullYear() + '年' : '') + (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日 ' + hhmm(e); }
    var shift = Math.floor(e / 1440) - Math.floor(o.placedRpMinute / 1440);
    return (shift <= 0 ? '当日 ' : shift === 1 ? '次日 ' : shift + ' 天后 ') + hhmm(e);
  }
  // 这单登记的物品还在不在：按编号找、名称也要对得上（编号被别的东西占了不算）
  function mine(o, S) { var a = o.settle && o.settle.asset, items = obj(obj(S && S.资产库).物品); return !!a && own(items, a) && text(obj(items[a]).名称) === o.item.title; }
  // 送达进度。剧情时间读不到 → untimed 'none'；下单后剧情时间换了写法（第 N 天 / 年月日 / 月日 / 只有钟点之间）序号比不了 → 'drift'；
  // 只有钟点：跨午夜的单算不出，钟点比下单时还早（分不清是过了一天还是重 roll 把时间往回拨）也算不出 → 'day'，都交给玩家判断
  function due(o, clock) {
    if (o.placedRpMinute === null || o.etaRpMinute === null || clock.minute === null) return { untimed: 'none' };
    if (o.rpKind && o.rpKind !== clock.kind) return { untimed: 'drift' };
    if (clock.kind === 'time' && (o.etaRpMinute >= 1440 || clock.minute < o.placedRpMinute)) return { untimed: 'day' };
    if (clock.minute >= o.etaRpMinute) return { arrived: true };
    var p = Math.max(0, clock.minute - o.placedRpMinute) / Math.max(1, o.etaRpMinute - o.placedRpMinute);
    return { stage: p < 0.25 ? 0 : p < 0.8 ? 1 : 2, remaining: o.etaRpMinute - clock.minute };
  }
  // 订单现在的样子。key：pending 扣款结果没确认 / lost 变量里找不到 / moving 配送中 / arrived 已送达待收货 / done 已结束（取消、收货、送达）
  // 收货看物品在哪：收进过随身、或登记的物品已经在任何容器里（主线收好了）就算已收货，剧情时间回退也不变回配送中；物品还没进容器时按剧情时间分配送中 / 待收货。
  // 登记过物品、送达前却在变量里找不到它：手机写进最新楼的改动会被重 roll、继续生成、重新处理变量、回档冲掉（扣款多半一起没了），也可能被正文删了——标成 lost，只给删除、不给退款
  function stateOf(o, clock, S) {
    var stages = STAGES[o.kind], base = { stages: stages, stage: 3, remaining: null };
    if (o.cancelled) return Object.assign(base, { key: 'done', label: o.cancelled.pending ? '取消结果没确认' : '已取消', stage: -1 });
    if (o.pending) return Object.assign(base, { key: 'pending', label: '扣款结果没确认', stage: -1 });
    var a = o.settle && o.settle.asset, x = mine(o, S);
    if (o.received) return Object.assign(base, { key: 'done', label: a ? '已收货' : '已送达' });
    if (x && assetLocation(S, a).kind !== '未归位') return Object.assign(base, { key: 'done', label: '已收货' });
    // 变量还没读到（开机、切聊天时变量表是空的，或登记过物品却整个资产库都不在）：看不出物品在不在、几点了，先不下结论、不给操作
    if (!Object.keys(S || {}).length || (a && !hasLib(S))) return Object.assign(base, { key: 'moving', label: '等变量读到', stage: 0, untimed: 'load' });
    var w = due(o, clock);
    if (a && !x && !w.arrived) return Object.assign(base, { key: 'lost', label: '变量里找不到这单', stage: -1 });
    if (w.untimed) return Object.assign(base, { key: 'moving', label: '等剧情时间推进', stage: 0, untimed: w.untimed, waiting: x });
    if (!w.arrived) return Object.assign(base, { key: 'moving', label: stages[w.stage], stage: w.stage, remaining: w.remaining });
    return Object.assign(base, x ? { key: 'arrived', label: '已送达，待收货' } : { key: 'done', label: '已送达' });
  }
  function rowsOf(store, S) { var clock = marketRpClock(S); return arr(store && store.orders).map(function (o) { return { o: o, s: stateOf(o, clock, S) }; }); }
  // 进行中的按急迫排：待收货 → 要核对的（结果没确认、变量里找不到）→ 配送中（剩余时间短的在前）
  function live(rows) {
    function left(r) { return r.s.remaining == null ? 1e9 : r.s.remaining; }
    return rows.filter(function (r) { return r.s.key !== 'done'; }).sort(function (a, b) { return RANK[a.s.key] - RANK[b.s.key] || left(a) - left(b); });
  }
  // 打开着的时候每 20 秒看一眼剧情时间：变了（主线写了新楼、宿主没通知重绘）就重绘；输入、拖动、手机收起或页面藏起来时不动
  function tick() {
    if (!alive || mode !== 'app' || ca !== 'mk') { clearInterval(st.timer); st.timer = 0; return; }
    if (document.hidden || editableInputFocused() || gestureBusy() || (sheet && sheet.getExposure && sheet.getExposure() <= 0.01)) return;
    if (marketRpClock(getStat()).minute !== st.minute) TW.redraw('mk');
  }
  function etaLine(o, s) {
    if (s.key === 'arrived') return '预计 ' + etaText(o) + ' 送达，已经到了';
    if (s.untimed === 'load') return '变量还没读到，稍等';
    if (s.untimed === 'drift') return '下单后剧情时间换了写法（下单时是「' + o.placedRpLabel + '」），算不出送达，送没送到由你判断';
    if (s.untimed === 'day') return '剧情时间里没有日期，跨天（或时间往回拨了）就算不出送达（预计 ' + etaText(o) + '），送没送到由你判断';
    if (s.untimed) return '剧情时间读不到，送没送到由你判断';
    return marketLeadText(s.remaining) + '后送达 · 预计 ' + etaText(o);
  }
  // 订单最多存 40 条：满了先删最早的已结束订单（取消块没写上、结果没确认的留着）；都没结束就不让下单，免得外壳按先后挤掉进行中的
  function settled(o) { var c = o.cancelled; return !(c && (c.pending || (o.settle && !c.receipt))); }
  function roomFor(S) {
    var clock = marketRpClock(S);
    while (marketStore.orders.length >= 40) {
      var i = -1;
      marketStore.orders.some(function (o, k) { if (stateOf(o, clock, S).key === 'done' && settled(o)) { i = k; return true; } return false; });
      if (i < 0) return false;
      marketStore.orders.splice(i, 1);
    }
    return true;
  }

  // ---------- 写变量 ----------
  // 物品登记进 资产库.物品：状态 在途、不放进任何容器（资产 APP 里在「未归位」），送达后收进随身；卡里没有 资产库 就不登记
  function register(all, o, name, eta) {
    var lib = all.资产库, it = o.item;
    if (!lib || typeof lib !== 'object' || Array.isArray(lib)) return '';
    if (lib.物品 == null || lib.物品 === '') lib.物品 = {};
    if (typeof lib.物品 !== 'object' || Array.isArray(lib.物品)) throw new Error('变量 资产库.物品 的结构不对（不是对象），没有下单');
    // 编号不回收：跳过本聊天订单记过的物品号（物品被吃掉删了、被重 roll 冲掉了，新单也不会登记成同一个号、让旧单认错物品）
    var taken = {};
    Object.keys(lib.物品).forEach(function (k) { taken[k] = 1; });
    arr(marketStore.orders).forEach(function (x) { if (x.settle && x.settle.asset) taken[x.settle.asset] = 1; });
    var id = nextRecordId(taken, 'I');
    lib.物品[id] = { 名称: it.title, 类型: it.type || name, 数量: o.quantity, 品质: '普通', 状态: '在途', 归属: '玩家', 当前位置: '配送中', 标签: [name, '在途'], 描述: '【在途·预计 ' + eta + ' 送达】' + [it.merchant, it.description].filter(Boolean).join('：') };
    return id;
  }
  function mark(id, cancel) { return '<!-- tw-market:' + id + (cancel ? ':cancel' : '') + ' -->'; }
  // 订单块 / 取消块：只有结算过的订单才写（没结算的只记在手机里，由正文自行处理）
  function slip(o) {
    var s = marketSettings(), it = o.item, pay = o.settle;
    return '```phorder\n【' + marketKindName(o.kind) + ' · 订单】' + it.title + ' ×' + o.quantity + '\n' + (it.merchant ? '商家：' + it.merchant + '\n' : '') +
      '下单：' + (o.placedRpLabel || '剧情时间未记录') + ' · 预计送达：' + etaText(o) + '\n' +
      '付款：' + marketPrice(pay.amount, s) + '，已从 ' + pay.path + ' 扣除' + (pay.balance != null ? '，余额 ' + marketPrice(pay.balance, s) : '') + '（正文不要再扣）\n' +
      (pay.asset ? '物品：已登记为 资产库.物品.' + pay.asset + '（状态 在途）。送达时把它的 状态 改成 完好、当前位置 改成 随身，去掉 标签 里的「在途」和 描述 开头的【在途·…】，并把 ' + pay.asset + ' 放进 资产库.容器.随身\n' : '物品：这张卡没有资产库，送达时由正文交付\n') +
      '剧情：预计送达前写备货、配送的过程，不要提前写已经到手\n```';
  }
  function cancelSlip(o) {
    var s = marketSettings(), c = o.cancelled || {};
    return '```phorder\n【' + marketKindName(o.kind) + ' · 取消订单】' + o.item.title + ' ×' + o.quantity + '\n取消：' + (c.label || '剧情时间未记录') + '\n' +
      '退款：' + marketPrice(c.refund, s) + ' 已退回 ' + o.settle.path + (c.balance != null ? '，余额 ' + marketPrice(c.balance, s) : '') + '（正文不要再退）\n' +
      (c.withdrew ? '物品：在途物品 ' + c.withdrew + ' 已从资产库撤回\n' : '') + '剧情：这单不会再送达\n```';
  }
  // 订单块 / 取消块追加到最后一楼；结果记回本聊天的订单（切了聊天就不记）
  function receipt(o, scope, cancel) {
    if (!o || !o.settle) return;
    TW.floor.append(cancel ? cancelSlip(o) : slip(o), mark(o.id, cancel)).then(function () { flag(o.id, cancel, true, scope); }, function (e) {
      flag(o.id, cancel, false, scope);
      if (scope === chatScopeId()) { tip((cancel ? '已取消' : '已下单') + '，但没写进楼层：' + (e && e.message ? e.message : '写入失败') + '。可在「订单」里补写', true); TW.redraw('mk'); }
    });
  }
  function flag(id, cancel, ok, scope) {
    if (scope !== chatScopeId()) return;
    var o = find(marketEnsureScope() && marketStore.orders, id); if (!o) return;
    if (cancel) { if (o.cancelled) o.cancelled.receipt = ok; } else o.receipt = ok;
    save(); TW.redraw('mk');
  }

  // 下单：只认确认面板打开时那一件（货单版本 + 商品）、在打开它的那个聊天里。结算时先把订单记成「结果没确认」存进聊天存储，再整表写变量：
  // 扣现金、登记在途物品，要么都成、要么都不成；写完补全订单，订单块追加到最后一楼。写入失败就撤掉这条订单；写完前切走了聊天，原聊天留着「结果没确认」的订单
  function buy(a) {
    if (st.busy) return;
    if (TW.busy()) { tip('主线正在生成回复，等它写完再下单', true); return; }
    if (a.scope !== chatScopeId()) { st.ask = null; tip('聊天已切换，这次下单作废', true); return; }
    var store = marketEnsureScope(), it = itemOf(store, a.k, a.rev, a.id);
    if (!store) { st.ask = null; return; }
    if (!it) { st.ask = null; tip('货单已经刷新，请重新选择', true); return; }
    var s = store.settings, scope = a.scope, qty = a.qty, amount = marketMoney(it.price * qty), S = getStat(), clock = marketRpClock(S);
    if (!roomFor(S)) { tip('订单记录满了（40 条都没结束）：先收货、取消，或删掉一些再下单', true); return; }
    var o = { id: 'order.' + Date.now().toString(36) + '.' + Math.floor(Math.random() * 1296).toString(36), kind: a.k, catalogRevision: a.rev, productId: it.id, item: it, quantity: qty,
      placedRpMinute: clock.minute, placedRpLabel: clock.label, rpKind: clock.kind, etaRpMinute: clock.minute === null ? null : clock.minute + marketLeadMinutes(it, a.k), settle: null, pending: false, receipt: false };
    if (!s.settle) {
      store.orders.push(o);
      if (!save()) { store.orders.pop(); return; }
      st.ask = null; tip('已下单「' + it.title + '」×' + qty + '（没有结算：只记在手机里，扣款与交付由正文自行处理）', false);
      return;
    }
    var pre = marketCash(TW.vars.get([]), s.cash);
    if (!marketCashOk(pre)) { tip(marketCashText(pre, s.cash) + '：去网购设置里指定路径，或关掉结算', true); return; }
    if (pre.value < amount) { tip('余额不足（还差 ' + marketPrice(amount - pre.value, s) + '）', true); return; }
    o.pending = true; o.settle = { amount: amount, path: pre.path, asset: '', balance: null };
    store.orders.push(o);
    if (!save()) { store.orders.pop(); return; }
    st.busy = true; st.ask = null; tip('正在下单…');
    var name = marketKindName(a.k), eta = etaText(o), path = '', asset = '', left = 0;
    TW.vars.set([], function (all) {
      if (!all || typeof all !== 'object' || Array.isArray(all)) throw new Error('变量表读不到，没有下单');
      var c = marketCash(all, s.cash);
      if (!marketCashOk(c)) throw new Error(marketCashText(c, s.cash) + '，没有下单');
      if (c.value < amount) throw new Error('余额不足（还差 ' + marketPrice(amount - c.value, s) + '）');
      left = marketMoney(c.value - amount); c.parent[c.key] = c.str ? String(left) : left; path = c.path;
      asset = register(all, o, name, eta);
      return all;
    }).then(function () {
      st.busy = false;
      if (scope !== chatScopeId()) return;
      o.pending = false; o.settle = { amount: amount, path: path, asset: asset, balance: left };
      var x = find(marketEnsureScope() && marketStore.orders, o.id);
      if (x) { x.pending = false; x.settle = o.settle; save(); }
      tip('已下单「' + it.title + '」×' + qty + '，扣了 ' + marketPrice(amount, s) + (asset ? '，物品 ' + asset + ' 在途' : ''), false);
      receipt(o, scope);
      TW.redraw('mk');
    }, function (e) {
      st.busy = false;
      if (scope === chatScopeId() && marketEnsureScope()) { marketStore.orders = marketStore.orders.filter(function (x) { return x.id !== o.id; }); save(); }
      tip(e && e.message ? e.message : '下单失败', true); TW.redraw('mk');
    });
  }
  // 取消：只在送达前。结算过的先把订单记成「取消结果没确认」，再整表写变量：退款、撤回在途物品。
  // 登记过物品的单，物品得还在变量里（编号、名称都对得上）且没进任何容器才退款——找不到多半是扣款已被重 roll / 回档冲掉，照退就是白给钱
  function cancelOrder(a) {
    st.ask = null;
    if (st.busy) return;
    if (TW.busy()) { tip('主线正在生成回复，等它写完再取消', true); return; }
    if (a.scope !== chatScopeId()) { tip('聊天已切换，这次取消作废', true); return; }
    var S = getStat(), clock = marketRpClock(S), o = find(marketEnsureScope() && marketStore.orders, a.id);
    if (!o) { tip('这条订单已经不在了', true); return; }
    if (stateOf(o, clock, S).key !== 'moving') { tip('这单已经送达或结束，不能取消', true); return; }
    var pay = o.settle, scope = a.scope, id = o.id, left = 0, withdrew = '';
    o.cancelled = { label: clock.label, refund: pay ? pay.amount : 0, withdrew: '', balance: null, receipt: false, pending: !!pay };
    if (!save()) { o.cancelled = null; return; }
    if (!pay) { tip('已取消「' + o.item.title + '」', false); return; }
    st.busy = true; tip('正在取消…');
    TW.vars.set([], function (all) {
      if (!all || typeof all !== 'object' || Array.isArray(all)) throw new Error('变量表读不到，没有退款');
      var c = marketCash(all, pay.path);
      if (!marketCashOk(c)) throw new Error(marketCashText(c, pay.path) + '，没有退款');
      if (pay.asset) {
        if (!mine(o, all)) throw new Error('变量里找不到这单的在途物品 ' + pay.asset + '（多半连扣款一起被重 roll、继续生成或回档冲掉了），没有退款');
        if (assetLocation(all, pay.asset).kind !== '未归位') throw new Error('物品 ' + pay.asset + ' 已经到手，不能取消');
        delete all.资产库.物品[pay.asset]; withdrew = pay.asset;
      }
      left = marketMoney(c.value + pay.amount); c.parent[c.key] = c.str ? String(left) : left;
      return all;
    }).then(function () {
      st.busy = false;
      if (scope !== chatScopeId()) return;
      var y = find(marketEnsureScope() && marketStore.orders, id);
      if (y && y.cancelled) { y.cancelled.pending = false; y.cancelled.withdrew = withdrew; y.cancelled.balance = left; save(); receipt(y, scope, true); }
      tip('已取消，退回 ' + marketPrice(pay.amount) + (withdrew ? '，撤回在途物品 ' + withdrew : ''), false); TW.redraw('mk');
    }, function (e) {
      st.busy = false;
      if (scope === chatScopeId()) { var y = find(marketEnsureScope() && marketStore.orders, id); if (y) { y.cancelled = null; save(); } }
      tip(e && e.message ? e.message : '取消失败', true); TW.redraw('mk');
    });
  }
  // 收进随身：物品放进 资产库.容器.随身（已经在任何容器里就不再放），状态 在途 → 完好，去掉在途标签与描述前缀
  function receive(id) {
    if (st.busy) return;
    if (TW.busy()) { tip('主线正在生成回复，等它写完再收货', true); return; }
    var o = find(marketEnsureScope() && marketStore.orders, id), asset = o && o.settle && o.settle.asset;
    if (!asset) { tip('这单没有登记物品', true); return; }
    var scope = chatScopeId(), label = marketRpClock(getStat()).label;
    st.busy = true;
    TW.vars.set(['资产库'], function (lib) {
      if (!lib || typeof lib !== 'object' || Array.isArray(lib)) throw new Error('变量 资产库 读不到，没有收货');
      if (!mine(o, { 资产库: lib })) throw new Error('资产库里已经没有这单的物品 ' + asset);
      var x = lib.物品[asset];
      if (assetLocation({ 资产库: lib }, asset).kind === '未归位') {
        if (lib.容器 == null || lib.容器 === '') lib.容器 = {};
        if (typeof lib.容器 !== 'object' || Array.isArray(lib.容器)) throw new Error('变量 资产库.容器 的结构不对（不是对象），没有收货');
        if (lib.容器.随身 == null || lib.容器.随身 === '') lib.容器.随身 = [];
        if (!Array.isArray(lib.容器.随身)) throw new Error('变量 资产库.容器.随身 的结构不对（不是列表），没有收货');
        lib.容器.随身.push(asset); x.当前位置 = '随身';
      }
      if (text(x.状态) === '在途') x.状态 = '完好';
      if (Array.isArray(x.标签)) x.标签 = x.标签.filter(function (t) { return t !== '在途'; });
      if (typeof x.描述 === 'string') x.描述 = x.描述.replace(/^【在途·[^】]*】/, '');
      return lib;
    }).then(function () {
      st.busy = false;
      if (scope !== chatScopeId()) return;
      var y = find(marketEnsureScope() && marketStore.orders, id);
      if (y) { y.received = label; save(); }
      tip('「' + o.item.title + '」已收进随身', false); TW.redraw('mk');
    }, function (e) { st.busy = false; tip(e && e.message ? e.message : '收货失败', true); TW.redraw('mk'); });
  }

  // ---------- 界面 ----------
  function steps(s) {
    return '<ol class="mk-steps" aria-label="配送进度">' + s.stages.map(function (t, i) { return '<li' + (i < s.stage ? ' data-done' : i === s.stage ? ' data-now' : '') + '>' + esc(t) + '</li>'; }).join('') + '</ol>';
  }
  function hero(rows, s, S) {
    var raw = s.settle ? marketCash(S, s.cash) : null, c = marketCashOk(raw), next = live(rows)[0], loading = !S || !Object.keys(S).length;
    var h = '<section class="mk-hero"><div class="mk-wallet"><span>' + (s.settle ? '余额' : '结算') + '</span><b>' + (s.settle ? (c ? esc(marketPrice(c.value, s)) : '—') : '已关') + '</b><small>' + esc(s.settle ? (c ? (c.path === 'user.现金' ? '随身现金' : c.path) : loading ? '变量还没读到' : marketCashText(raw, s.cash)) : '只记订单') + '</small></div>';
    if (!next) return h + '<div class="mk-track mk-idle"><b>没有进行中的订单</b><small>下单后这里显示配送进度，随剧情时间推进。</small></div></section>';
    return h + '<div class="mk-track"><p class="mk-track-top"><b>' + esc(next.o.item.title) + '</b><span>' + esc(next.s.label) + '</span></p>' + (next.s.stage >= 0 ? steps(next.s) : '') +
      '<small>' + esc(next.s.stage >= 0 ? etaLine(next.o, next.s) : '去「订单」里核对') + '</small></div></section>';
  }
  function composer(k, name) {
    var b = aiBridge(), g = {};
    try { g = b && b.getState ? b.getState() : {}; } catch (e) {}
    var ready = !!(b && typeof b.generate === 'function' && g.enabled), storeReady = !!marketScope, busy = !!marketPending;
    var h = ready ? '' : '<button type="button" class="tc-setup" data-ph-act="app:st">' + TW.ui.glyph('settings') + '<span>先在「设置 → API」里配好生成接口</span></button>';
    h += '<div class="tc-compose"><input type="search" inputmode="search" enterkeyhint="search" maxlength="200" data-ph-market-input data-ph-market-kind="' + k + '" data-ph-market-scope="' + esc(encodeURIComponent(marketScope || '')) + '" value="' + esc(marketDrafts[k] || '') + '" placeholder="在' + esc(name) + '里找点什么" aria-label="搜索' + esc(name) + '"' + (busy || !storeReady ? ' disabled' : '') + '>' +
      (storeReady ? TW.ui.btn('搜索', 'marketrefresh:' + k, 'filled', 'search', { disabled: busy || !ready }) : TW.ui.btn('重试读取', 'marketretry', 'tonal', 'refresh')) + '</div>';
    if (busy) h += TW.ui.pending(marketPending.kind === k ? '正在生成' + name + '货单…' : '另一页的货单正在生成…', 'marketcancel');
    return h;
  }
  // 价格就是下单键；结算开着、余额不够时变灰（仍能点开看差多少）
  function itemCard(ctx, k, cat, it, s, cash) {
    var lead = marketLeadText(marketLeadMinutes(it, k)), meta = [it.merchant, it.rating ? '★ ' + it.rating : '', it.sales ? '已售 ' + it.sales : ''].filter(Boolean).join(' · ');
    return '<article class="mk-item"><header class="mk-item-head"><b class="mk-name">' + esc(it.title) + '</b>' +
      '<button type="button" class="mk-buy"' + (cash && it.price > cash.value ? ' data-lack="1"' : '') + ' aria-label="下单 ' + esc(it.title) + '，' + esc(marketPrice(it.price, s)) + '" data-ph-act="' + ctx.act('ask', 'buy', k, cat.revision, it.id) + '">' + esc(marketPrice(it.price, s)) + '</button></header>' +
      (meta ? '<p class="mk-meta">' + esc(meta) + '</p>' : '') + (it.description ? '<p class="mk-desc">' + esc(it.description) + '</p>' : '') +
      (k === 'shopping' && it.deliveryText !== lead + '送达' ? '<p class="mk-ship">' + esc(it.deliveryText) + '</p>' : '') +
      '<div class="mk-tags"><span class="mk-lead">' + TW.ui.glyph('clock') + esc(lead) + '</span>' + it.tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div></article>';
  }
  function catalogView(ctx, k, store, s, S) {
    var name = k === 'food' ? s.food : s.shop, cat = store ? store.catalogs[k] : emptyMarketCatalog(), cash = s.settle ? marketCashOk(marketCash(S, s.cash)) : null;
    var h = composer(k, name);
    if (!cat.items.length) return h + TW.ui.empty('search', '还没有' + name + '货单', '写下想要的东西，按当前的世界环境生成 6 到 8 件商品。');
    // 「格式已自动修复」跟着这份货单存，只显示在它自己那一页
    return h + phFormatNotice(cat.notes) + '<p class="mk-note">「' + esc(cat.query) + '」· ' + cat.items.length + ' 件 · ' + esc(contentTime(cat.generatedAt)) + '</p><div class="tw-cols mk-cols">' + cat.items.map(function (it) { return itemCard(ctx, k, cat, it, s, cash); }).join('') + '</div>';
  }
  function stateLine(o, s, set) {
    if (o.pending) return '下单时切走了聊天，扣款结果没确认：请核对余额与资产库，核对完删掉这条';
    if (s.key === 'lost') return '当前楼层的变量里找不到它的在途物品 ' + o.settle.asset + '：可能被重 roll、继续生成、重新处理变量或回档冲掉了（扣款多半也一起没了），也可能被正文删了。请核对余额，核对完删掉这条';
    if (o.cancelled) return o.cancelled.pending ? '取消时切走了聊天，退款结果没确认：请核对余额' : ['已取消 · ' + (o.cancelled.label || ''), o.cancelled.refund ? '退回 ' + marketPrice(o.cancelled.refund, set) : '', o.cancelled.withdrew ? '撤回 ' + o.cancelled.withdrew : ''].filter(Boolean).join(' · ');
    return [s.label, o.received, o.settle && o.settle.asset ? '物品 ' + o.settle.asset : ''].filter(Boolean).join(' · ');
  }
  function redo(ctx, id, cancel, label) { return '<button type="button" class="mk-redo" data-ph-act="' + ctx.act('resend', id, cancel ? '1' : '') + '">' + TW.ui.glyph('redo') + esc(label) + '</button>'; }
  function orderCard(ctx, r, set) {
    var o = r.o, s = r.s, it = o.item, total = o.settle ? o.settle.amount : marketMoney(it.price * o.quantity), acts = [];
    var h = '<article class="mk-order" data-k="' + s.key + '"><header class="mk-order-head"><b>' + esc(it.title) + '</b><span>×' + o.quantity + '</span><em>' + esc(marketPrice(total, set)) + '</em></header>' +
      '<p class="mk-meta">' + esc([marketKindName(o.kind), it.merchant, '下单 ' + (o.placedRpLabel || '剧情时间未记录')].filter(Boolean).join(' · ')) + '</p>' +
      (s.key === 'moving' || s.key === 'arrived' ? steps(s) + '<p class="mk-eta">' + esc(etaLine(o, s)) + '</p>' : '<p class="mk-state">' + esc(stateLine(o, s, set)) + '</p>');
    // 送没送到由玩家判断的单（读不到时间、写法变了、跨天算不出）：登记过物品的直接收进随身，没登记的可以手动记成已送达
    var judge = s.untimed && s.untimed !== 'load';
    if (s.key === 'arrived' || (judge && s.waiting)) acts.push(TW.ui.btn('收进随身', ctx.act('receive', o.id), 'filled', 'backpack', { disabled: st.busy }));
    if (judge && !s.waiting) acts.push(TW.ui.btn('确认送达', ctx.act('arrive', o.id), 'tonal', 'check', { disabled: st.busy }));
    if (s.key === 'moving' && s.untimed !== 'load') acts.push(TW.ui.btn('取消订单', ctx.act('ask', 'cancel', o.id), 'text', 'close', { disabled: st.busy }));
    // 订单块只在送达前补写（它写的是「在途、别提前写到手」，送达后再补会误导正文）
    if (o.settle && !o.receipt && (s.key === 'moving' || s.key === 'arrived') && s.untimed !== 'load') acts.push(redo(ctx, o.id, false, '订单块没写进楼层，补写'));
    if (o.settle && o.cancelled && !o.cancelled.pending && !o.cancelled.receipt) acts.push(redo(ctx, o.id, true, '取消块没写进楼层，补写'));
    if (s.key === 'done' || s.key === 'pending' || s.key === 'lost') acts.push(TW.ui.iconBtn('trash', '删除这条订单记录', ctx.act('drop', o.id), { disabled: st.busy }));
    return h + (acts.length ? '<div class="mk-acts">' + acts.join('') + '</div>' : '') + '</article>';
  }
  function ordersView(ctx, rows, s) {
    if (!rows.length) return TW.ui.empty('package', '还没有订单', '在「' + s.food + '」「' + s.shop + '」里下单后，订单和配送进度会在这里。');
    var going = live(rows), done = rows.filter(function (r) { return r.s.key === 'done'; }).reverse(), h = '';
    function list(rs) { return '<div class="tw-cols mk-cols">' + rs.map(function (r) { return orderCard(ctx, r, s); }).join('') + '</div>'; }
    if (going.length) h += '<h3 class="mk-sub">进行中<small>' + going.length + '</small></h3>' + list(going);
    if (done.length) h += '<h3 class="mk-sub">已结束<small>' + done.length + '</small>' + TW.ui.btn('清空', ctx.act('clear'), 'text') + '</h3>' + list(done);
    return h;
  }

  TW.register({
    id: 'mk',
    view: function (ctx) {
      var S = ctx.S, store = marketEnsureScope(), s = marketSettings(), tab = tabIdx >= 0 && tabIdx <= 2 ? tabIdx : 0;
      st.minute = marketRpClock(S).minute;
      if (store && marketAdoptRpClock(store, S)) scheduleMarketStore();
      var rows = rowsOf(store, S), going = live(rows).length;
      var out = TW.ui.tabHead([s.food, s.shop, '订单' + (going ? ' ' + going : '')], [TW.ui.iconBtn('sliders', '网购设置', ctx.act('ask', 'set'))], ctx.back);
      out += hero(rows, s, S) + TW.ui.status(marketTipText, marketTipBad);
      if (tab === 2) return out + ordersView(ctx, rows, s);
      return out + catalogView(ctx, tab === 1 ? 'shopping' : 'food', store, s, S);
    },
    overlay: function (ctx) {
      var a = st.ask; if (!a) return '';
      // 面板只认打开它的那个聊天：切了聊天就收起
      if (a.scope !== chatScopeId()) { st.ask = null; st.form = null; return ''; }
      var s = marketSettings(), close = ctx.act('close');
      if (a.kind === 'buy') {
        var it = itemOf(marketScope ? marketStore : null, a.k, a.rev, a.id);
        if (!it) return TW.ui.sheet('下单', [{ icon: 'close', label: '货单已经刷新，请关掉重新选', act: close }], close);
        var total = marketMoney(it.price * a.qty), raw = s.settle ? marketCash(ctx.S, s.cash) : null, cash = marketCashOk(raw), lack = s.settle && (!cash || cash.value < total);
        return TW.ui.sheet('下单确认', [
          { html: '<div class="mk-confirm"><p><b>' + esc(it.title) + '</b><span>' + esc(marketPrice(it.price, s)) + '</span></p><small>' + esc([it.merchant, marketLeadText(marketLeadMinutes(it, a.k)) + '送达'].filter(Boolean).join(' · ')) + '</small>' +
            '<div class="mk-qty"><span>数量</span>' + TW.ui.iconBtn('minus', '少一件', ctx.act('qty', -1), { disabled: a.qty <= 1 }) + '<b>' + a.qty + '</b>' + TW.ui.iconBtn('plus', '多一件', ctx.act('qty', 1), { disabled: a.qty >= 20 }) + '</div>' +
            '<p class="mk-sum">' + (!s.settle ? '不结算：只记在手机里，不扣钱、不写楼层' : !cash ? esc(marketCashText(raw, s.cash)) : esc(cash.path) + '　' + esc(marketPrice(cash.value, s)) + (cash.value >= total ? ' → <b>' + esc(marketPrice(cash.value - total, s)) + '</b>' : '（不够）')) + '</p></div>' },
          { icon: 'check', label: !lack ? '确认下单 ' + marketPrice(total, s) : cash ? '余额不足（还差 ' + marketPrice(total - cash.value, s) + '）' : marketCashText(raw, s.cash) + '：去网购设置里指定，或关掉结算',
            desc: s.settle ? (hasLib(ctx.S) ? '扣款后物品登记为在途，送达后收进随身；' : '扣款后') + '订单块写进最后一楼。' : '扣款与交付由正文自行处理。', act: ctx.act('buy'), disabled: lack || st.busy },
        ], close);
      }
      if (a.kind === 'cancel') {
        var o = find(marketScope ? marketStore.orders : null, a.id);
        if (!o) return TW.ui.sheet('取消订单', [{ icon: 'close', label: '这条订单已经不在了', act: close }], close);
        var pay = o.settle;
        return TW.ui.sheet('取消订单', [
          { html: '<div class="mk-confirm"><p><b>' + esc(o.item.title) + '</b><span>×' + o.quantity + '</span></p><small>' + esc(pay ? '退回 ' + marketPrice(pay.amount, s) + ' 到 ' + pay.path + (pay.asset ? '，撤回在途物品 ' + pay.asset : '') : '这单没有结算，只记成已取消') + '</small></div>' },
          { icon: 'close', label: '确认取消', desc: !pay ? '只在手机里记成已取消。' : pay.asset ? '取消块写进最后一楼，告诉正文这单不会再送达。' : '这单没登记物品，手机核对不了扣款还在不在（重 roll、继续生成、回档会把它冲掉）：先确认余额里扣过这笔再取消。', act: ctx.act('cancel', o.id), tone: 'danger', disabled: st.busy },
        ], close);
      }
      if (a.kind === 'set') {
        var f = st.form || {}, auto = marketCash(ctx.S, '');
        return TW.ui.sheet('网购设置', [
          { html: '<div class="mk-presets"><span>一键预设</span>' + Object.keys(PRESETS).map(function (key) { return TW.ui.btn(PRESETS[key].label, ctx.act('preset', key), 'tonal'); }).join('') + '</div>' },
          { html: '<div class="mk-form"><label>即时送达<input data-tw-f="food" maxlength="8" value="' + esc(f.food) + '"></label><label>物流配送<input data-tw-f="shop" maxlength="8" value="' + esc(f.shop) + '"></label><label>货币<input data-tw-f="currency" maxlength="4" value="' + esc(f.currency) + '"></label>' +
            '<label class="mk-wide">世界设定<textarea data-tw-f="theme" rows="3" maxlength="600" placeholder="不写就按当前的世界环境生成">' + esc(f.theme) + '</textarea></label></div>' },
          { html: '<div class="tw-sheet-row"><span>下单时结算（扣钱、登记物品、订单块写进楼层；关掉就只记订单）</span>' + TW.ui.toggle(f.settle, '下单时结算', ctx.act('settle')) + '</div>' },
          { html: '<div class="mk-form"><label class="mk-wide">现金变量路径<input data-tw-f="cash" maxlength="60" placeholder="' + esc('不填就自动找' + (auto ? '（现在是 ' + auto.path + (auto.bad ? '，但它不是数字' : '') + '）' : '：' + MARKET_CASH.slice(0, 3).join(' / '))) + '" value="' + esc(f.cash) + '"></label></div>' },
          { icon: 'check', label: '保存', desc: '只对当前聊天有效；页名、货币、世界设定从下次生成货单起生效。', act: ctx.act('saveset') },
        ], close);
      }
      return '';
    },
    actions: {
      // 打开下单确认时记下货单版本与商品（rev、id）和当前聊天（scope），确认时按这几样核对
      ask: function (ctx, kind, a1, a2, a3) {
        var a = { kind: kind, scope: chatScopeId() };
        if (kind === 'buy') { a.k = marketKind(a1); a.rev = a2; a.id = a3; a.qty = 1; if (!itemOf(marketEnsureScope(), a.k, a.rev, a.id)) { tip('货单已经刷新，请重新选择', true); return; } }
        if (kind === 'cancel') a.id = a1;
        if (kind === 'set') { var s = marketSettings(); st.form = { food: s.food, shop: s.shop, currency: s.currency, theme: s.theme, settle: s.settle, cash: s.cash }; }
        st.ask = a;
      },
      close: function () { st.ask = null; st.form = null; },
      qty: function (ctx, d) { var a = st.ask; if (a && a.kind === 'buy') a.qty = Math.max(1, Math.min(20, a.qty + (Number(d) || 0))); },
      buy: function () { var a = st.ask; if (a && a.kind === 'buy') buy(a); },
      cancel: function (ctx, id) { var a = st.ask; if (a && a.kind === 'cancel' && a.id === id) cancelOrder(a); },
      receive: function (ctx, id) { receive(id); },
      // 只删已结束、结果没确认、变量里找不到的记录；配送中的要先取消、待收货的要先收货。写入在途时不删（回调要回来找这条订单补全）
      drop: function (ctx, id) {
        if (st.busy) { tip('上一个操作还在处理，稍等再删', true); return; }
        var o = find(marketEnsureScope() && marketStore.orders, id); if (!o) return;
        var key = stateOf(o, marketRpClock(ctx.S), ctx.S).key;
        if (key !== 'done' && key !== 'pending' && key !== 'lost') { tip('这单还没结束，不能删', true); return; }
        marketStore.orders = marketStore.orders.filter(function (x) { return x !== o; });
        if (save()) tip('已删除这条订单记录', false);
      },
      // 清空已结束的；取消块没写进楼层、取消结果没确认的留着（还要补写或核对），要删就单独删
      clear: function (ctx) {
        if (st.busy) { tip('上一个操作还在处理，稍等再清空', true); return; }
        if (!marketEnsureScope()) return;
        var clock = marketRpClock(ctx.S), before = marketStore.orders.length, kept = 0;
        marketStore.orders = marketStore.orders.filter(function (o) { if (stateOf(o, clock, ctx.S).key !== 'done') return true; if (!settled(o)) { kept++; return true; } return false; });
        if (save()) tip('清掉了 ' + (before - marketStore.orders.length) + ' 条已结束的订单' + (kept ? '（' + kept + ' 条取消块没写上或结果没确认的留着，核对完单独删）' : ''), false);
      },
      // 送没送到由玩家判断、又没登记物品的单（读不到时间、写法变了、跨天算不出），手动记成已送达
      arrive: function (ctx, id) {
        if (st.busy) return;
        var o = find(marketEnsureScope() && marketStore.orders, id); if (!o || (o.settle && o.settle.asset)) return;
        var s = stateOf(o, marketRpClock(ctx.S), ctx.S);
        if (!s.untimed || s.untimed === 'load') { tip('这单的送达时间算得出来，到点会自己变成已送达', true); return; }
        o.received = '手动确认';
        if (save()) tip('「' + o.item.title + '」记成已送达', false);
      },
      resend: function (ctx, id, cancel) { var o = find(marketEnsureScope() && marketStore.orders, id); if (!o) { tip('这条订单已经不在了', true); return; } tip('正在补写…'); receipt(o, chatScopeId(), cancel === '1'); },
      preset: function (ctx, key) { var p = PRESETS[key]; if (p && st.form) ['food', 'shop', 'currency', 'theme'].forEach(function (k) { st.form[k] = p[k]; }); },
      settle: function () { if (st.form) st.form.settle = !st.form.settle; },
      saveset: function () {
        var f = st.form; if (!f || !marketEnsureScope()) return;
        marketStore.settings = normalizeMarketSettings(f);
        if (save()) { st.ask = null; st.form = null; tip('网购设置已保存', false); }
      },
    },
    mounted: function (ctx, el, layer) {
      if (!st.timer) st.timer = setInterval(tick, 20000);
      // 设置面板的输入随手记进表单（浮层是各 APP 共用的，监听只挂一次）
      if (layer && !layer.__mkInput) {
        layer.__mkInput = true;
        layer.addEventListener('input', function (e) { var k = e.target && e.target.getAttribute && e.target.getAttribute('data-tw-f'); if (st.form && k && k !== 'settle' && own(st.form, k)) st.form[k] = e.target.value; });
      }
    },
    leave: function () { st.ask = null; st.form = null; tip(''); clearInterval(st.timer); st.timer = 0; },
  });
})();

    }
  });
})(window.__twUniPhoneAppRegister);
