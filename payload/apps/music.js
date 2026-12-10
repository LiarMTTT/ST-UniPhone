/* UniPhone Runtime App Module: music (电台) · v1.2.4 · hash=3a88fcc2701c · minShellApi=1 */
(function (reg) {
  if (typeof reg !== 'function') return;
  reg("music", { id: "music", name: "电台", version: "1.2.4", hash: "3a88fcc2701c", minShellApi: 1 }, function (__twEnv) {
    with (__twEnv) {
/* ---- apps/music.js ---- */
/* 电台（契约 APP，彻底脱离外部 IslandUI 打包件，内置于通用手机 dist/phone.html）
 * 1. 曲库：内置 34 首环境/轻音曲目与 13 张封面；支持卡作者通过 window.__twPhoneConfig.music 覆盖或追加；支持玩家在页内面板增删改自建外链曲目。
 * 2. 常驻播放：单例 <audio> 挂在 #is-phone-root 下（不在 .ph-body 重绘区内），切换其他 APP 或收起手机到悬浮球均保持后台播放；销毁手机时自动停播清理。
 * 3. 存储：本机 localStorage['tw.phone.radio.v1']（模式、音量、静音、收藏、当前曲目、自建曲目），首次自动兼容迁移旧键 island-survival.radio.v1，模型不可见。
 * 4. 小组件：导出 TW.musicSnapshot()，并在播放进度/状态变化时原位直刷电台页与主屏电台小组件 DOM，不触发整机重绘。 */
(function () {
  var STORE_KEY = 'tw.phone.radio.v1';
  var LEGACY_KEY = 'island-survival.radio.v1';
  var CUSTOM_MAX = 100;

  var COVERS = {
    'EX-MUSIC-PACK': 'https://image.198-23-196-145.sslip.io/images/2021/06/05/2c03a59408be1a03fe3749424de2423a.jpg',
    'USR-007': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/c716a9a6ea5f20471d6226122b588850.jpg',
    'USR-001': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/2429977801f7e9255062cfd94d722721.png',
    'USR-002': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/ef0a2a0ac335c719b7917a6c7e2f3d97.jpg',
    'USR-003': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/19632ddf2e4084b1b0390b72e8368edd.jpg',
    'USR-004': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/c5d430714761d95861512d3d74f5b8ab.jpg',
    'USR-005': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/f618b3f97df72ed21ccd545cc86f6dbb.jpg',
    'USR-008': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/640f8c6440b816784a949e11783b847e.jpg',
    'USR-009': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/f2c612825df9624def1df4404b4b35a1.png',
    'USR-012': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/42d1aef1347305a58bd2ecd2acff262a.jpg',
    'USR-013': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/2740c7e955f9f22862c88be099fa8b5e.jpg',
    'USR-014': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/520820da44e47c6312201d6d6fc3eb3e.jpg',
    'USR-015': 'https://image.198-23-196-145.sslip.io/images/2026/09/26/8c0e6ba340d2f30748321edf9463372e.jpg'
  };
  COVERS['USR-015'] = 'https://image.198-23-196-145.sslip.io/images/2026/09/26/8c0e6ba340d2f30748321edf9a63372e.jpg';

  var BASE_URL = 'https://198-23-196-145.sslip.io/media/backrooms-dreamcore/music/v1/';
  var BUILT_IN = [
    ['USR-007', 'Hi', 'TEMPOREX', 'Hi.mp3', 'USR-007'],
    ['USR-001', '花日马林巴（治愈纯音乐）', '写在风中的信', '%E8%8A%B1%E6%97%A5%E9%A9%AC%E6%9E%97%E5%B7%B4%EF%BC%88%E6%B2%BB%E6%84%88%E7%BA%AF%E9%9F%B3%E4%B9%90%EF%BC%89.mp3', 'USR-001'],
    ['USR-002', 'Are You Lost', 'Park Bird', 'Are%20You%20Lost.mp3', 'USR-002'],
    ['USR-003', 'Ylang Ylang', 'FKJ,((( O )))', 'Ylang%20Ylang.mp3', 'USR-003'],
    ['USR-004', '遗憾轮回（古早感bgm）', 'M3mo', '%E9%81%97%E6%86%BE%E8%BD%AE%E5%9B%9E%EF%BC%88%E5%8F%A4%E6%97%A9%E6%84%9Fbgm%EF%BC%89.mp3', 'USR-004'],
    ['USR-005', 'Fallen Down', 'Toby Fox', 'Fallen%20Down.mp3', 'USR-005'],
    ['USR-008', 'nop', '陈越龙', 'nop.mp3', 'USR-008'],
    ['USR-009', '失语梦', 'M3mo', '%E5%A4%B1%E8%AF%AD%E6%A2%A6.mp3', 'USR-009'],
    ['USR-012', '忆 梦 症', 'M3mo,Zy', '%E5%BF%86%20%E6%A2%A6%20%E7%97%87.mp3', 'USR-012'],
    ['USR-013', '氤氲之森', 'CMJ', '%E6%B0%A4%E6%B0%B2%E4%B9%8B%E6%A3%AE.mp3', 'USR-013'],
    ['USR-014', 'New Look (Wii U Mii Maker Lofi Mix)', 'Secret Potion', 'New%20Look%20%28Wii%20U%20Mii%20Maker%20Lofi%20Mix%29.mp3', 'USR-014'],
    ['USR-015', 'green to blue', 'Daniel.mp3', 'green%20to%20blue.mp3', 'USR-015'],
    ['MUS-001', 'Dream Ambience', 'TokyoGeisha', 'Dream%20Ambience.mp3', ''],
    ['MUS-002', 'Dream 2 Ambience', 'TokyoGeisha', 'Dream%202%20Ambience.mp3', ''],
    ['MUS-003', 'Heavenly Loop', 'isaiah658', 'Heavenly%20Loop.mp3', ''],
    ['MUS-004', 'Underwater Ambient Pad', 'isaiah658', 'Underwater%20Ambient%20Pad.mp3', ''],
    ['MUS-005', 'Calm Piano 1 (Vaporware)', 'cynicmusic', 'Calm%20Piano%201%20%28Vaporware%29.mp3', ''],
    ['MUS-006', 'EmptyCity: Background Music', 'yd', 'EmptyCity%EF%BC%9A%20Background%20Music.mp3', ''],
    ['MUS-008', 'Meadow Thoughts', 'Écrivain', 'Meadow%20Thoughts.mp3', ''],
    ['MUS-009', 'Snow Theme / Through the Snow', 'CleytonKauffman', 'Snow%20Theme%20%EF%BC%8F%20Through%20the%20Snow.mp3', ''],
    ['MUS-010', 'Forest Ambience', 'TinyWorlds', 'Forest%20Ambience.mp3', ''],
    ['MUS-011', 'Cave explorer', 'mutantleg', 'Cave%20explorer.mp3', ''],
    ['MUS-012', 'Ambient - The Beach Where Dreams Die', 'Chloe Wolfe', 'Ambient%20-%20The%20Beach%20Where%20Dreams%20Die.mp3', ''],
    ['MUS-015', 'Horror Atmosphere', 'SubspaceAudio', 'Horror%20Atmosphere.mp3', ''],
    ['MUS-016', 'Safe Space', 'Tsorthan Grove', 'Safe%20Space.mp3', ''],
    ['MUS-020', 'Dark Place (loop)', 'SkyleTheFrench', 'Dark%20Place%20%28loop%29.mp3', ''],
    ['MUS-022', 'Up in the Sky', 'Memoraphile', 'Up%20in%20the%20Sky.mp3', ''],
    ['EX-001', 'Endless Moons', 'tricksntraps', 'Endless%20Moons.mp3', 'EX-MUSIC-PACK'],
    ['EX-002', 'Dreaming of Leaves', 'tricksntraps', 'Dreaming%20of%20Leaves.mp3', 'EX-MUSIC-PACK'],
    ['EX-003', 'Mystical Fungi Cave', 'tricksntraps', 'Mystical%20Fungi%20Cave.mp3', 'EX-MUSIC-PACK'],
    ['EX-004', 'Frozen Ocean Trip', 'tricksntraps', 'Frozen%20Ocean%20Trip.mp3', 'EX-MUSIC-PACK'],
    ['EX-006', 'Strange Reality Warp', 'tricksntraps', 'Strange%20Reality%20Warp.mp3', 'EX-MUSIC-PACK'],
    ['EX-007', 'Ambient Relaxing Loop', 'isaiah658', 'Ambient%20Relaxing%20Loop.mp3', ''],
    ['EX-009', 'Somnium', 'Adiutorium', 'Somnium.mp3', ''],
    ['BGM-003', 'Dreams Become Real', 'Kevin MacLeod', 'Dreams%20Become%20Real.mp3', '']
  ].map(function (r) {
    return { id: r[0], title: r[1], artist: r[2], url: BASE_URL + r[3], cover: COVERS[r[4]] || '', custom: false };
  });

  var MODES = ['list', 'single', 'shuffle', 'favorites'];
  var MODE_LABEL = { list: '顺序播放', single: '单曲循环', shuffle: '随机播放', favorites: '收藏播放' };
  var MODE_SHORT = { list: '顺序', single: '单曲', shuffle: '随机', favorites: '收藏' };

  var SVG = {
    play: '<path d="m8 5.2 11 6.8-11 6.8z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="7" y="5" width="3.4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.6" y="5" width="3.4" height="14" rx="1" fill="currentColor" stroke="none"/>',
    prev: '<path d="M6 5.5v13"/><path d="M17.5 5.8 8.5 12l9 6.2z"/>',
    next: '<path d="M18 5.5v13"/><path d="M6.5 5.8 15.5 12l-9 6.2z"/>',
    list: '<path d="M4 9V7a3 3 0 0 1 3-3h12"/><path d="m16 1 3 3-3 3"/><path d="M20 15v2a3 3 0 0 1-3 3H5"/><path d="m8 23-3-3 3-3"/>',
    single: '<path d="M4 9V7a3 3 0 0 1 3-3h12"/><path d="m16 1 3 3-3 3"/><path d="M20 15v2a3 3 0 0 1-3 3H5"/><path d="m8 23-3-3 3-3"/><path d="M12 9.5v5"/><path d="M10.8 10.6 12 9.5"/>',
    shuffle: '<path d="M4 6h3.2l9.6 12H20"/><path d="m17.5 15.5 2.5 2.5-2.5 2.5"/><path d="M4 18h3.2l2.8-3.5"/><path d="M14 9.5 16.8 6H20"/><path d="m17.5 3.5 2.5 2.5-2.5 2.5"/>',
    favorites: '<path d="M19.5 12.6 12 20l-7.5-7.4a5 5 0 1 1 7.5-6.6 5 5 0 1 1 7.5 6.6z"/>',
    vol: '<path d="M11 5 6.5 9H3.5v6h3L11 19z"/><path d="M15 9.2a4.2 4.2 0 0 1 0 5.6"/><path d="M17.8 6.8a7.5 7.5 0 0 1 0 10.4"/>',
    mute: '<path d="M11 5 6.5 9H3.5v6h3L11 19z"/><path d="m15.5 9.5 5 5"/><path d="m20.5 9.5-5 5"/>',
    disc: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.3"/><path d="M12 6.4a5.6 5.6 0 0 1 5.6 5.6"/>',
    heartOn: '<path d="M19.5 12.6 12 20l-7.5-7.4a5 5 0 1 1 7.5-6.6 5 5 0 1 1 7.5 6.6z" fill="currentColor"/>',
    heartOff: '<path d="M19.5 12.6 12 20l-7.5-7.4a5 5 0 1 1 7.5-6.6 5 5 0 1 1 7.5 6.6z"/>'
  };
  function ic(k) { return '<svg class="mu-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (SVG[k] || '') + '</svg>'; }

  function trim(v) { return v == null ? '' : String(v).trim(); }
  function clamp01(v, fb) { var x = Number(v); return isFinite(x) ? Math.max(0, Math.min(1, x)) : fb; }
  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function isAudioUrl(u) { return /^(https?:\/\/\S+|data:audio\/\S+)/i.test(trim(u)); }
  function isCoverUrl(u) { return /^(https?:\/\/\S+|data:image\/\S+)/i.test(trim(u)); }
  function nameFromUrl(u) {
    try {
      var clean = decodeURIComponent(String(u || '').split(/[?#]/)[0]);
      var seg = clean.slice(clean.lastIndexOf('/') + 1).replace(/\.[a-z0-9]{2,5}$/i, '').trim();
      return seg ? seg.slice(0, 60) : '自建电台曲目';
    } catch (e) { return '自建电台曲目'; }
  }

  function normCustom(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    var url = trim(raw.url);
    if (!isAudioUrl(url)) return null;
    var id = trim(raw.id) || ('CUS-' + (idx + 1));
    var title = trim(raw.title).slice(0, 64) || nameFromUrl(url);
    var artist = trim(raw.artist).slice(0, 48) || '自建电台';
    var cover = isCoverUrl(raw.cover) ? trim(raw.cover) : '';
    return { id: id, title: title, artist: artist, url: url, cover: cover, custom: true, createdAt: Number(raw.createdAt) || 0 };
  }

  function cardTracks() {
    var cfg = null;
    try { cfg = window.__twPhoneConfig && window.__twPhoneConfig.music; } catch (e) {}
    var extra = [];
    if (cfg && Array.isArray(cfg.tracks)) {
      cfg.tracks.forEach(function (t, i) {
        if (!t || typeof t !== 'object' || !isAudioUrl(t.url)) return;
        var coverRaw = trim(t.cover);
        var cover = COVERS[coverRaw] || (isCoverUrl(coverRaw) ? coverRaw : '');
        extra.push({
          id: trim(t.id) || ('CARD-' + (i + 1)),
          title: trim(t.title).slice(0, 64) || nameFromUrl(t.url),
          artist: trim(t.artist).slice(0, 48) || '卡内曲库',
          url: trim(t.url),
          cover: cover,
          custom: false
        });
      });
    }
    if (cfg && cfg.replaceBuiltIn === true && extra.length) return extra;
    if (!extra.length) return BUILT_IN;
    var seen = {};
    return extra.concat(BUILT_IN).filter(function (t) { if (seen[t.id]) return false; seen[t.id] = 1; return true; });
  }

  function loadSettings() {
    var raw = null, leg = null;
    try { raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) {}
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      try { leg = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null'); } catch (e) {}
      raw = leg && typeof leg === 'object' && !Array.isArray(leg) ? leg : {};
    }
    var custom = (Array.isArray(raw.customTracks) ? raw.customTracks : []).slice(0, CUSTOM_MAX).map(normCustom).filter(Boolean);
    var seenC = {};
    custom = custom.filter(function (c) { if (seenC[c.id]) return false; seenC[c.id] = 1; return true; });
    var mode = MODES.indexOf(raw.mode) >= 0 ? raw.mode : 'list';
    var vol = clamp01(raw.volume, 0.45);
    var muted = !!raw.muted;
    var favArr = Array.isArray(raw.favorites) ? raw.favorites.map(String).filter(Boolean) : [];
    return {
      mode: mode,
      volume: vol,
      prevVol: vol > 0.02 ? vol : 0.45,
      muted: muted,
      followScene: !!raw.followScene,
      activeId: trim(raw.activeId),
      favorites: favArr,
      customTracks: custom
    };
  }

  var cfg = loadSettings();
  var st = {
    filter: 'all',
    searchOpen: false,
    focusSearch: false,
    q: '',
    typing: null,
    status: '',
    bad: false,
    history: [],
    sceneKey: '',
    collapsed: false,
    sheet: null,
    form: null,
    formErr: ''
  };
  var badCovers = {};

  function allTracks() {
    var base = cardTracks(), diyTracks = (TW && TW.diy && typeof TW.diy.getMusicTracks === 'function') ? TW.diy.getMusicTracks() : [], seen = {};
    return diyTracks.concat(cfg.customTracks, base).filter(function (t) {
      if (!t || seen[t.id]) return false;
      seen[t.id] = 1;
      return true;
    });
  }

  function hasFav(id) { return cfg.favorites.indexOf(id) >= 0; }
  function favTracks() { return allTracks().filter(function (t) { return hasFav(t.id); }); }
  function findTrack(id) {
    var list = allTracks();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function activePool() { return cfg.mode === 'favorites' ? favTracks() : allTracks(); }

  function persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        version: 1,
        mode: cfg.mode,
        volume: cfg.volume,
        muted: cfg.muted,
        followScene: cfg.followScene,
        activeId: cfg.activeId,
        favorites: cfg.favorites.slice(0, 300),
        customTracks: cfg.customTracks.slice(0, CUSTOM_MAX)
      }));
    } catch (e) {}
  }

  // 确保 activeId 落在合法曲目上
  function ensureActive() {
    var pool = activePool(), all = allTracks();
    if (cfg.mode === 'favorites') {
      if (!pool.length) { cfg.activeId = ''; return null; }
      var fHit = pool.find(function (t) { return t.id === cfg.activeId; }) || pool[0];
      cfg.activeId = fHit.id;
      return fHit;
    }
    if (!all.length) { cfg.activeId = ''; return null; }
    var hit = findTrack(cfg.activeId) || all[0];
    cfg.activeId = hit.id;
    return hit;
  }
  ensureActive();

  /* ---- 后台常驻 <audio> 引擎 ---- */
  var audio = new Audio();
  var playToken = 0;
  var scroller = null, scrollRaf = 0;
  audio.loop = false;
  audio.preload = 'metadata';
  audio.controls = false;
  audio.hidden = true;
  audio.volume = cfg.muted ? 0 : cfg.volume;
  audio.setAttribute('data-tw-radio', '1');
  try { root.appendChild(audio); } catch (e) {}

  function ensureAudioConnected() {
    try { if (root && audio.parentNode !== root) { audio.hidden = true; root.appendChild(audio); } } catch (e) {}
  }

  function isPlaying() { return !!audio.getAttribute('src') && !audio.paused && !audio.ended; }
  function curDuration() { return isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0; }
  function curElapsed() { return Math.max(0, isFinite(audio.currentTime) ? audio.currentTime : 0); }

  function stopSource() {
    ++playToken;
    try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (e) {}
  }

  function pauseOtherAudio() {
    try { if (window.__phMedia && window.__phMedia.music && window.__phMedia.music.pause) window.__phMedia.music.pause(); } catch (e) {}
    try {
      [].forEach.call(root.querySelectorAll('audio:not([data-tw-radio])'), function (el) {
        try { if (!el.paused) el.pause(); } catch (e) {}
      });
    } catch (e) {}
  }

  function loadTrackSource(track) {
    if (!track) return false;
    ensureAudioConnected();
    if (audio.getAttribute('src') !== track.url) {
      ++playToken;
      try { audio.pause(); } catch (e) {}
      audio.src = track.url;
      st.status = '正在载入曲目…';
      st.bad = false;
    }
    return true;
  }

  function playCurrent() {
    var track = ensureActive();
    if (!track) {
      stopSource();
      st.status = cfg.mode === 'favorites' ? '收藏为空，点曲目旁爱心即可加入' : '曲库暂无可播曲目';
      st.bad = false;
      updateLiveDOM();
      return Promise.resolve(false);
    }
    loadTrackSource(track);
    pauseOtherAudio();
    audio.volume = cfg.muted ? 0 : cfg.volume;
    var token = ++playToken;
    var p;
    try { p = audio.play(); } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(function () {
      if (token === playToken) { st.status = ''; st.bad = false; updateLiveDOM(); }
      return true;
    }, function (err) {
      if (token === playToken) {
        var cancelled = err && err.name === 'AbortError';
        if (!cancelled) {
          st.status = '音频未能开始播放，请检查链接或重试';
          st.bad = true;
        }
        updateLiveDOM();
      }
      return false;
    });
  }

  function selectTrack(track, opts) {
    opts = opts || {};
    if (!track) return Promise.resolve(false);
    if (opts.manual && cfg.mode === 'favorites' && !hasFav(track.id)) {
      cfg.mode = 'list';
      st.status = '已切回顺序播放';
      st.bad = false;
    }
    if (opts.manual) cfg.followScene = false;
    if (cfg.activeId && cfg.activeId !== track.id) {
      st.history.push(cfg.activeId);
      if (st.history.length > 80) st.history.shift();
    }
    cfg.activeId = track.id;
    persist();
    loadTrackSource(track);
    updateLiveDOM();
    if (opts.play) return playCurrent();
    return Promise.resolve(true);
  }

  function stepTrack(dir, forcePlay) {
    var pool = activePool();
    if (!pool.length) {
      stopSource();
      cfg.activeId = '';
      st.status = cfg.mode === 'favorites' ? '收藏为空，点曲目旁爱心即可加入' : '暂无曲目';
      st.bad = false;
      updateLiveDOM();
      return;
    }
    if (dir < 0 && curElapsed() > 3) {
      try { audio.currentTime = 0; } catch (e) {}
      updateLiveDOM();
      return;
    }
    var wasPlaying = !!forcePlay || isPlaying();
    var idx = pool.findIndex(function (t) { return t.id === cfg.activeId; });
    var next = null;
    if (dir < 0 && cfg.mode === 'shuffle' && st.history.length) {
      while (st.history.length && !next) {
        var prevId = st.history.pop();
        next = pool.find(function (t) { return t.id === prevId; }) || null;
      }
    }
    if (!next && cfg.mode === 'shuffle' && pool.length > 1) {
      var r = idx;
      while (r === idx) r = Math.floor(Math.random() * pool.length);
      next = pool[r];
    }
    if (!next) {
      var pos = idx < 0 ? (dir < 0 ? pool.length - 1 : 0) : (idx + dir + pool.length) % pool.length;
      next = pool[pos];
    }
    selectTrack(next, { play: wasPlaying });
  }

  /* ---- 可选场景配乐跟随 ---- */
  function sceneMusicInfo(S) {
    S = S || (typeof getStat === 'function' ? getStat() : {}) || {};
    var env = S.环境 || {};
    var direct = trim(env.配乐 || env.BGM || env.bgm || env.music || '');
    if (direct) return { available: true, key: 'env|' + direct, url: direct };
    try {
      var d = S.island, world = window.__IslandUI && window.__IslandUI.bridge && window.__IslandUI.bridge.world ? window.__IslandUI.bridge.world() : null;
      if (d && world && Array.isArray(world.spaces)) {
        var sp = world.spaces.find(function (x) { return x && x.id === (d.position && d.position.spaceId); });
        var u = trim((sp && sp.music) || (d.environment && d.environment.music) || '');
        return { available: true, key: String(d.runId || '') + '|' + String((d.position && d.position.spaceId) || 'island') + '|' + u, url: u };
      }
    } catch (e) {}
    return { available: false, key: '', url: '' };
  }

  function syncSceneMusic(S) {
    if (!cfg.followScene || cfg.mode === 'favorites') return;
    var info = sceneMusicInfo(S);
    if (!info.available || info.key === st.sceneKey) return;
    st.sceneKey = info.key;
    if (!info.url) return;
    var hit = allTracks().find(function (t) { return t.url === info.url; });
    if (hit && hit.id !== cfg.activeId) selectTrack(hit, { play: isPlaying() });
  }

  /* ---- 封面渲染与坏图自动降级 ---- */
  function coverHtml(track, size) {
    var url = track && track.cover && !badCovers[track.cover] ? track.cover : '';
    var ready = !!url;
    return '<span class="mu-art" data-mu-art data-mu-size="' + size + '" data-mu-cover-id="' + esc((track && track.id) || '') + '" data-cover-state="' + (ready ? 'loading' : 'fallback') + '">' +
      (ready ? '<img data-mu-img src="' + esc(url) + '" alt="" decoding="async">' : '') +
      '<span class="mu-art-fb" aria-hidden="true">' + ic('disc') + '</span></span>';
  }

  function checkArtImg(img) {
    var box = img && img.closest ? img.closest('[data-mu-art]') : null;
    if (!box || !img.complete) return;
    if (img.naturalWidth > 0) {
      box.setAttribute('data-cover-state', 'ready');
    } else {
      var badSrc = img.getAttribute('src');
      if (badSrc) badCovers[badSrc] = 1;
      img.removeAttribute('src');
      box.setAttribute('data-cover-state', 'fallback');
    }
  }

  function onRootImgEvent(e) {
    var el = e.target;
    if (!el || !el.hasAttribute || !el.hasAttribute('data-mu-img')) return;
    if (e.type === 'error') {
      var badSrc = el.getAttribute('src');
      if (badSrc) badCovers[badSrc] = 1;
      el.removeAttribute('src');
      var box = el.closest('[data-mu-art]');
      if (box) box.setAttribute('data-cover-state', 'fallback');
      return;
    }
    checkArtImg(el);
  }
  root.addEventListener('load', onRootImgEvent, true);
  root.addEventListener('error', onRootImgEvent, true);

  /* ---- 桌面电台小组件快照与局部 DOM 直刷 ---- */
  function snapshot() {
    var all = allTracks();
    var track = findTrack(cfg.activeId) || (cfg.mode === 'favorites' ? favTracks()[0] : all[0]) || null;
    var dur = curDuration(), cur = curElapsed();
    var cover = track && track.cover && !badCovers[track.cover] ? track.cover : '';
    return {
      id: track ? track.id : '',
      title: track ? track.title : '暂无曲目',
      artist: track ? track.artist : '',
      cover: cover,
      elapsedSeconds: cur,
      durationSeconds: dur,
      playing: isPlaying(),
      mode: cfg.mode,
      modeLabel: MODE_LABEL[cfg.mode] || '顺序播放',
      favorites: favTracks().length,
      total: all.length,
      elapsed: fmtTime(cur),
      duration: dur ? fmtTime(dur) : '--:--'
    };
  }
  TW.musicSnapshot = snapshot;

  function statusLine(snap) {
    if (st.status) return st.status;
    if (cfg.mode === 'favorites' && !snap.favorites) return '收藏为空，点曲目旁爱心即可加入';
    if (snap.playing) return '正在播放 · ' + snap.modeLabel;
    return trackExists() ? ('已就绪 · ' + snap.modeLabel) : '曲库为空，点右上角 + 添加曲目';
  }
  function trackExists() { return !!(cfg.activeId && findTrack(cfg.activeId)); }

  function updateWidgetDOM(snap) {
    [].forEach.call(root.querySelectorAll('.ph-widget[data-ph-widget-type="music"]'), function (card) {
      var map = {
        title: snap.title,
        artist: snap.artist || '未选择曲目',
        state: snap.playing ? '正在播放' : '已暂停',
        mode: snap.modeLabel,
        favorites: snap.favorites + ' / ' + snap.total + ' 首',
        progress: snap.elapsed + ' / ' + snap.duration
      };
      Object.keys(map).forEach(function (k) {
        var n = card.querySelector('[data-ph-music-' + k + ']');
        if (n) n.textContent = map[k];
      });
      var leadSub = card.querySelector('.ph-widget-lead small');
      if (leadSub) leadSub.textContent = snap.artist || '未选择曲目';
      var cov = card.querySelector('.ph-widget-cover');
      if (cov) {
        var img = cov.querySelector('img');
        if (snap.cover) {
          if (!img) {
            img = document.createElement('img');
            img.alt = '曲目封面';
            img.loading = 'lazy';
            img.addEventListener('error', function () { img.removeAttribute('src'); img.hidden = true; });
            cov.prepend(img);
          }
          if (img.getAttribute('src') !== snap.cover) { img.hidden = false; img.src = snap.cover; }
        } else if (img) {
          img.removeAttribute('src');
          img.hidden = true;
        }
      }
    });
  }

  function updateLiveDOM() {
    var snap = snapshot();
    updateWidgetDOM(snap);
    var host = root.querySelector('.mu-app');
    if (!host) return;
    host.setAttribute('data-mu-playing', snap.playing ? '1' : '0');
    var track = findTrack(cfg.activeId);
    var pct = snap.durationSeconds > 0 ? Math.min(100, (snap.elapsedSeconds / snap.durationSeconds) * 100).toFixed(2) + '%' : '0%';

    var tEl = host.querySelector('[data-mu-title]'), aEl = host.querySelector('[data-mu-artist]');
    if (tEl) tEl.textContent = snap.title;
    if (aEl) aEl.textContent = snap.artist || '未知来源';
    var mtEl = host.querySelector('[data-mu-mini-title]'), maEl = host.querySelector('[data-mu-mini-artist]');
    if (mtEl) mtEl.textContent = snap.title;
    if (maEl) maEl.textContent = snap.artist || '';

    var cBadge = host.querySelector('[data-mu-cur-custom]');
    if (cBadge) cBadge.hidden = !(track && track.custom);
    var editCur = host.querySelector('[data-mu-edit-cur]');
    if (editCur) {
      editCur.hidden = !(track && track.custom);
      if (track && track.custom) editCur.setAttribute('data-ph-act', 'tw:music:openedit:' + encodeURIComponent(track.id));
    }

    var seek = host.querySelector('[data-mu-seek]');
    if (seek) {
      seek.max = String(snap.durationSeconds || 0);
      if (document.activeElement !== seek) seek.value = String(Math.min(snap.elapsedSeconds, snap.durationSeconds || 0));
      seek.disabled = !snap.durationSeconds;
      seek.style.setProperty('--mu-prog', pct);
    }
    var mini = host.querySelector('.mu-mini');
    if (mini) mini.style.setProperty('--mu-prog', pct);

    var elap = host.querySelector('[data-mu-elapsed]'), dur = host.querySelector('[data-mu-duration]');
    if (elap) elap.textContent = snap.elapsed;
    if (dur) dur.textContent = snap.duration;

    [].forEach.call(host.querySelectorAll('[data-mu-play]'), function (btn) {
      btn.innerHTML = ic(snap.playing ? 'pause' : 'play');
      btn.setAttribute('aria-label', snap.playing ? '暂停' : '播放');
      btn.title = snap.playing ? '暂停' : '播放';
    });

    var modeBtn = host.querySelector('[data-mu-mode]');
    if (modeBtn) {
      modeBtn.innerHTML = ic(cfg.mode) + '<span>' + esc(MODE_SHORT[cfg.mode] || '顺序') + '</span>';
      modeBtn.setAttribute('aria-label', '播放模式：' + snap.modeLabel);
      modeBtn.title = '切换模式（当前：' + snap.modeLabel + '）';
      modeBtn.setAttribute('data-mode', cfg.mode);
    }

    var muteBtn = host.querySelector('[data-mu-mute]');
    var effMuted = cfg.muted || cfg.volume <= 0.005;
    if (muteBtn) {
      muteBtn.innerHTML = ic(effMuted ? 'mute' : 'vol');
      muteBtn.setAttribute('aria-label', effMuted ? '取消静音' : '静音');
      muteBtn.title = effMuted ? '取消静音' : ('音量 ' + Math.round(cfg.volume * 100) + '%');
    }
    var volEl = host.querySelector('[data-mu-vol]');
    if (volEl) {
      var vNow = effMuted ? 0 : cfg.volume;
      if (document.activeElement !== volEl) volEl.value = String(Math.round(vNow * 100));
      volEl.style.setProperty('--mu-vol', Math.round(vNow * 100) + '%');
    }

    var favCur = host.querySelector('[data-mu-favcur]');
    if (favCur) {
      var fOn = !!(track && hasFav(track.id));
      favCur.innerHTML = ic(fOn ? 'heartOn' : 'heartOff');
      favCur.disabled = !track;
      favCur.setAttribute('aria-pressed', String(fOn));
      favCur.setAttribute('aria-label', fOn ? '取消收藏当前曲目' : '收藏当前曲目');
    }

    var stEl = host.querySelector('[data-mu-status]');
    if (stEl) {
      stEl.textContent = statusLine(snap);
      stEl.setAttribute('data-bad', st.bad ? '1' : '0');
    }

    [['[data-mu-cover-main]', 'main'], ['[data-mu-cover-mini]', 'mini']].forEach(function (pair) {
      var wrap = host.querySelector(pair[0]);
      if (!wrap) return;
      var curArt = wrap.querySelector('[data-mu-art]');
      var wantId = (track && track.id) || '';
      if (!curArt || curArt.getAttribute('data-mu-cover-id') !== wantId) {
        wrap.innerHTML = coverHtml(track, pair[1]);
        [].forEach.call(wrap.querySelectorAll('img[data-mu-img]'), checkArtImg);
      }
    });

    [].forEach.call(host.querySelectorAll('.mu-row'), function (row) {
      var id = row.getAttribute('data-mu-id');
      var on = id === cfg.activeId;
      row.setAttribute('data-active', on ? '1' : '0');
      var tag = row.querySelector('[data-mu-row-state]');
      if (tag) tag.textContent = on ? (snap.playing ? '播放中' : '当前') : '';
    });
  }

  /* ---- 绑定音频事件与滑块交互 ---- */
  audio.addEventListener('loadstart', function () {
    if (audio.getAttribute('src')) { st.status = '正在载入曲目…'; st.bad = false; updateLiveDOM(); }
  });
  audio.addEventListener('loadedmetadata', function () { st.status = ''; st.bad = false; updateLiveDOM(); });
  audio.addEventListener('durationchange', updateLiveDOM);
  audio.addEventListener('timeupdate', updateLiveDOM);
  audio.addEventListener('waiting', function () { st.status = '正在缓冲…'; st.bad = false; updateLiveDOM(); });
  audio.addEventListener('playing', function () { st.status = ''; st.bad = false; updateLiveDOM(); });
  audio.addEventListener('play', updateLiveDOM);
  audio.addEventListener('pause', updateLiveDOM);
  audio.addEventListener('ended', function () {
    if (cfg.mode === 'single') {
      try { audio.currentTime = 0; } catch (e) {}
      playCurrent();
      return;
    }
    stepTrack(1, true);
  });
  audio.addEventListener('error', function () {
    if (!audio.getAttribute('src')) return;
    st.status = '音频载入失败，可切下一首或检查外链';
    st.bad = true;
    updateLiveDOM();
  });

  function onSliderInput(e) {
    var t = e.target;
    if (!t || !t.hasAttribute) return;
    if (t.hasAttribute('data-mu-seek')) {
      var dur = curDuration();
      if (dur > 0) {
        try { audio.currentTime = Math.min(dur, Math.max(0, Number(t.value) || 0)); } catch (err) {}
      }
      updateLiveDOM();
      return;
    }
    if (t.hasAttribute('data-mu-vol')) {
      var v = clamp01((Number(t.value) || 0) / 100, 0.45);
      cfg.volume = v;
      if (v > 0.01) { cfg.muted = false; cfg.prevVol = v; } else { cfg.muted = true; }
      audio.volume = cfg.muted ? 0 : cfg.volume;
      persist();
      updateLiveDOM();
    }
  }
  root.addEventListener('input', onSliderInput);

  function syncCollapse() {
    var host = root.querySelector('.mu-app');
    if (!host) return;
    var sc = scroller || host.closest('.ph-body');
    var top = Math.max(0, (sc && sc.scrollTop) || 0);
    var on = top > 116;
    if (st.collapsed !== on || host.getAttribute('data-collapsed') !== (on ? '1' : '0')) {
      st.collapsed = on;
      host.setAttribute('data-collapsed', on ? '1' : '0');
      var mini = host.querySelector('.mu-mini');
      if (mini) {
        mini.setAttribute('aria-hidden', String(!on));
        [].forEach.call(mini.querySelectorAll('button'), function (b) { b.tabIndex = on ? 0 : -1; });
      }
    }
  }
  function onBodyScroll() {
    if (ca !== 'music' || scrollRaf) return;
    scrollRaf = requestAnimationFrame(function () { scrollRaf = 0; syncCollapse(); });
  }

  disposers.push(function () {
    ++playToken;
    root.removeEventListener('load', onRootImgEvent, true);
    root.removeEventListener('error', onRootImgEvent, true);
    root.removeEventListener('input', onSliderInput);
    if (scroller) scroller.removeEventListener('scroll', onBodyScroll);
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    try { audio.pause(); audio.removeAttribute('src'); audio.load(); audio.remove(); } catch (e) {}
  });

  /* ---- 过滤歌单与底部面板 ---- */
  function visibleTracks() {
    var all = allTracks();
    var base = st.filter === 'fav' ? all.filter(function (t) { return hasFav(t.id); })
      : st.filter === 'custom' ? all.filter(function (t) { return !!t.custom; })
      : all;
    var q = trim(st.q).toLowerCase();
    if (!q) return base;
    return base.filter(function (t) {
      return t.title.toLowerCase().indexOf(q) >= 0 || t.artist.toLowerCase().indexOf(q) >= 0;
    });
  }

  function renderSheet(ctx) {
    if (!st.sheet) return '';
    if (st.sheet.kind === 'del') {
      var target = findTrack(st.sheet.id);
      if (!target || !target.custom) { st.sheet = null; return ''; }
      return TW.ui.sheet('删除自建曲目', [
        { icon: 'trash', label: '确认删除「' + target.title + '」', desc: '仅从本机电台移除此条外链，其他曲目不受影响', act: ctx.act('delok', target.id), tone: 'danger' }
      ], ctx.act('closesheet'));
    }
    var f = st.form || { id: '', url: '', title: '', artist: '', cover: '' };
    var editing = !!f.id;
    var html = '<div class="mu-form">' +
      '<label class="mu-field"><span>音频直链 URL <i>必填</i></span><input type="url" data-tw-f="mu-url" value="' + esc(f.url) + '" placeholder="https://example.com/song.mp3"></label>' +
      '<div class="mu-form-2col">' +
        '<label class="mu-field"><span>曲目名称</span><input type="text" data-tw-f="mu-title" maxlength="64" value="' + esc(f.title) + '" placeholder="留空自动取文件名"></label>' +
        '<label class="mu-field"><span>歌手 / 来源</span><input type="text" data-tw-f="mu-artist" maxlength="48" value="' + esc(f.artist) + '" placeholder="自建电台"></label>' +
      '</div>' +
      '<label class="mu-field"><span>封面图片 URL <i>选填</i></span><input type="url" data-tw-f="mu-cover" value="' + esc(f.cover) + '" placeholder="https://example.com/cover.jpg"></label>' +
      (st.formErr ? '<p class="mu-form-err" role="alert">' + esc(st.formErr) + '</p>' : '') +
      '<div class="mu-form-acts">' +
        TW.ui.btn(editing ? '保存修改' : '保存并载入', ctx.act('savecustom'), 'filled', 'check') +
        (editing ? TW.ui.btn('删除此曲', ctx.act('askdel', f.id), 'danger', 'trash') : '') +
      '</div>' +
    '</div>';
    return TW.ui.sheet(editing ? '编辑自建曲目' : '添加外链曲目', [{ html: html }], ctx.act('closesheet'), '支持浏览器可直接解码的 mp3 / ogg / m4a / wav 音频直链；保存在本机浏览器，不占角色卡上下文。');
  }

  /* ---- 注册契约 APP ---- */
  TW.register({
    id: 'music',
    view: function (ctx) {
      syncSceneMusic(ctx.S);
      ensureActive();
      var all = allTracks(), favs = favTracks(), customs = all.filter(function (t) { return !!t.custom; });
      var shown = visibleTracks();
      var snap = snapshot();
      var track = findTrack(cfg.activeId);
      var fOn = !!(track && hasFav(track.id));
      var effMuted = cfg.muted || cfg.volume <= 0.005;
      var vPct = Math.round((effMuted ? 0 : cfg.volume) * 100);
      var pct = snap.durationSeconds > 0 ? Math.min(100, (snap.elapsedSeconds / snap.durationSeconds) * 100).toFixed(2) + '%' : '0%';
      var sceneInfo = sceneMusicInfo(ctx.S);

      var headActs = [
        TW.ui.iconBtn('search', st.searchOpen ? '收起搜索' : '搜索曲目', ctx.act('togglesearch'), (st.searchOpen || st.q) ? { tone: 'primary' } : null),
        TW.ui.iconBtn('plus', '添加外链曲目', ctx.act('openadd'))
      ];

      var sticky = '<div class="mu-sticky"><div class="mu-mini" aria-hidden="' + String(!st.collapsed) + '" style="--mu-prog:' + pct + '">' +
        '<span class="mu-mini-cov" data-mu-cover-mini>' + coverHtml(track, 'mini') + '</span>' +
        '<span class="mu-mini-txt"><b data-mu-mini-title>' + esc(snap.title) + '</b><small data-mu-mini-artist>' + esc(snap.artist) + '</small></span>' +
        '<button type="button" class="mu-ctl mu-mini-btn" data-mu-play data-ph-act="' + ctx.act('toggle') + '" aria-label="' + (snap.playing ? '暂停' : '播放') + '" tabindex="' + (st.collapsed ? '0' : '-1') + '">' + ic(snap.playing ? 'pause' : 'play') + '</button>' +
        '<button type="button" class="mu-ctl mu-mini-btn" data-ph-act="' + ctx.act('next') + '" aria-label="下一首" tabindex="' + (st.collapsed ? '0' : '-1') + '">' + ic('next') + '</button>' +
      '</div></div>';

      var searchBar = st.searchOpen ? (
        '<div class="mu-searchbar">' +
          TW.ui.glyph('search') +
          '<input type="search" data-tw-f="mu-q" value="' + esc(st.q) + '" placeholder="搜曲名或歌手…" aria-label="搜索曲目">' +
          '<button type="button" class="mu-q-clear" data-ph-act="' + ctx.act('clearq') + '" aria-label="关闭搜索">' + TW.ui.glyph('close') + '</button>' +
        '</div>'
      ) : '';

      var player = '<section class="mu-player" aria-label="当前播放">' +
        '<div class="mu-hero">' +
          '<div class="mu-cover-slot" data-mu-cover-main>' + coverHtml(track, 'main') + '</div>' +
          '<div class="mu-meta">' +
            '<div class="mu-title-line"><strong data-mu-title>' + esc(snap.title) + '</strong><span class="mu-badge" data-mu-cur-custom' + (track && track.custom ? '' : ' hidden') + '>自建</span></div>' +
            '<span class="mu-artist" data-mu-artist>' + esc(snap.artist || '未知来源') + '</span>' +
            '<p class="mu-status" data-mu-status data-bad="' + (st.bad ? '1' : '0') + '" role="status" aria-live="polite">' + esc(statusLine(snap)) + '</p>' +
          '</div>' +
          '<div class="mu-hero-acts">' +
            '<button type="button" class="mu-icon-act" data-mu-edit-cur' + (track && track.custom ? ' data-ph-act="' + ctx.act('openedit', track.id) + '"' : ' hidden') + ' aria-label="编辑当前自建曲目" title="编辑曲目">' + TW.ui.glyph('pencil') + '</button>' +
            '<button type="button" class="mu-icon-act mu-fav-btn" data-mu-favcur data-ph-act="' + ctx.act('favcur') + '" aria-pressed="' + String(fOn) + '" aria-label="' + (fOn ? '取消收藏当前曲目' : '收藏当前曲目') + '"' + (!track ? ' disabled' : '') + '>' + ic(fOn ? 'heartOn' : 'heartOff') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="mu-time-row">' +
          '<span data-mu-elapsed>' + esc(snap.elapsed) + '</span>' +
          '<input type="range" class="mu-range mu-seek" min="0" max="' + (snap.durationSeconds || 0) + '" value="' + Math.min(snap.elapsedSeconds, snap.durationSeconds || 0) + '" step="0.1"' + (!snap.durationSeconds ? ' disabled' : '') + ' style="--mu-prog:' + pct + '" data-mu-seek aria-label="播放进度">' +
          '<span data-mu-duration>' + esc(snap.duration) + '</span>' +
        '</div>' +
        '<div class="mu-ctrl-row">' +
          '<button type="button" class="mu-mode-pill" data-mu-mode data-mode="' + cfg.mode + '" data-ph-act="' + ctx.act('mode') + '" aria-label="播放模式：' + esc(snap.modeLabel) + '" title="切换模式（当前：' + esc(snap.modeLabel) + '）">' + ic(cfg.mode) + '<span>' + esc(MODE_SHORT[cfg.mode]) + '</span></button>' +
          '<div class="mu-transport">' +
            '<button type="button" class="mu-ctl" data-ph-act="' + ctx.act('prev') + '" aria-label="上一首" title="上一首">' + ic('prev') + '</button>' +
            '<button type="button" class="mu-ctl mu-play-main" data-mu-play data-ph-act="' + ctx.act('toggle') + '" aria-label="' + (snap.playing ? '暂停' : '播放') + '" title="' + (snap.playing ? '暂停' : '播放') + '">' + ic(snap.playing ? 'pause' : 'play') + '</button>' +
            '<button type="button" class="mu-ctl" data-ph-act="' + ctx.act('next') + '" aria-label="下一首" title="下一首">' + ic('next') + '</button>' +
          '</div>' +
          '<div class="mu-vol-box">' +
            '<button type="button" class="mu-ctl mu-vol-btn" data-mu-mute data-ph-act="' + ctx.act('mute') + '" aria-label="' + (effMuted ? '取消静音' : '静音') + '" title="' + (effMuted ? '取消静音' : ('音量 ' + vPct + '%')) + '">' + ic(effMuted ? 'mute' : 'vol') + '</button>' +
            '<input type="range" class="mu-range mu-vol" min="0" max="100" value="' + vPct + '" step="1" style="--mu-vol:' + vPct + '%" data-mu-vol aria-label="音量">' +
          '</div>' +
        '</div>' +
      '</section>';

      var chips = [
        { key: 'all', label: '全部', count: all.length },
        { key: 'fav', label: '收藏', count: favs.length },
        { key: 'custom', label: '自建', count: customs.length }
      ];
      var bar = '<div class="mu-bar">' +
        TW.ui.chips(chips, st.filter, function (k) { return ctx.act('chip', k); }) +
        ((sceneInfo.available || cfg.followScene)
          ? '<button type="button" class="mu-scene-chip" aria-pressed="' + String(cfg.followScene && cfg.mode !== 'favorites') + '"' + (cfg.mode === 'favorites' ? ' disabled' : '') + ' data-ph-act="' + ctx.act('follow') + '">随场景' + (cfg.followScene && cfg.mode !== 'favorites' ? '·开' : '') + '</button>'
          : '') +
      '</div>';

      var listHtml;
      if (!shown.length) {
        var emptyDesc = trim(st.q) ? '换个关键词试试，或点右上角 + 添加外链曲目'
          : st.filter === 'fav' ? '在任意曲目右侧点一下爱心即可收入收藏'
          : st.filter === 'custom' ? '点右上角 + 填入 mp3/ogg 直链即可加入自建曲目'
          : '点右上角 + 添加第一首曲目';
        listHtml = TW.ui.empty('plus', trim(st.q) ? '没有匹配的曲目' : (st.filter === 'fav' ? '暂无收藏曲目' : '暂无自建曲目'), emptyDesc);
      } else {
        listHtml = '<div class="mu-list" role="list">' + shown.map(function (m, idx) {
          var on = m.id === cfg.activeId;
          var fav = hasFav(m.id);
          return '<div class="mu-row" role="listitem" data-mu-id="' + esc(m.id) + '" data-active="' + (on ? '1' : '0') + '">' +
            '<button type="button" class="mu-row-hit" data-ph-act="' + ctx.act('sel', m.id) + '" aria-current="' + (on ? 'true' : 'false') + '">' +
              '<span class="mu-idx">' + String(idx + 1).padStart(2, '0') + '</span>' +
              coverHtml(m, 'thumb') +
              '<span class="mu-row-txt"><b>' + esc(m.title) + '</b><small>' + esc(m.artist) + '</small></span>' +
              (m.custom ? '<span class="mu-badge">自建</span>' : '') +
              '<span class="mu-row-state" data-mu-row-state>' + (on ? (snap.playing ? '播放中' : '当前') : '') + '</span>' +
            '</button>' +
            (m.custom ? '<button type="button" class="mu-row-act" data-ph-act="' + ctx.act('openedit', m.id) + '" aria-label="编辑' + esc(m.title) + '" title="编辑">' + TW.ui.glyph('pencil') + '</button>' : '') +
            '<button type="button" class="mu-row-act mu-row-fav" data-ph-act="' + ctx.act('fav', m.id) + '" aria-pressed="' + String(fav) + '" aria-label="' + (fav ? '取消收藏' : '收藏') + esc(m.title) + '">' + ic(fav ? 'heartOn' : 'heartOff') + '</button>' +
          '</div>';
        }).join('') + '</div>';
      }

      return '<div class="mu-app" data-collapsed="' + (st.collapsed ? '1' : '0') + '" data-mu-playing="' + (snap.playing ? '1' : '0') + '">' +
        TW.ui.head('电台', all.length + ' 首 · 收藏 ' + favs.length, headActs, ctx.back) +
        sticky +
        searchBar +
        player +
        bar +
        listHtml +
      '</div>';
    },

    overlay: function (ctx) { return renderSheet(ctx); },

    actions: {
      togglesearch: function () {
        st.searchOpen = !st.searchOpen;
        if (st.searchOpen) st.focusSearch = true;
        else { st.q = ''; st.typing = null; }
      },
      clearq: function () {
        st.q = '';
        st.typing = null;
        st.searchOpen = false;
      },
      chip: function (ctx, key) {
        if (['all', 'fav', 'custom'].indexOf(key) >= 0) st.filter = key;
      },
      follow: function (ctx) {
        if (cfg.mode === 'favorites') return;
        cfg.followScene = !cfg.followScene;
        st.sceneKey = '';
        st.status = cfg.followScene ? '已开启随场景自动切曲' : '已关闭随场景切曲';
        st.bad = false;
        persist();
        if (cfg.followScene) syncSceneMusic(ctx.S);
      },
      toggle: function () {
        ensureAudioConnected();
        if (isPlaying()) {
          audio.pause();
          st.status = '';
          st.bad = false;
          updateLiveDOM();
        } else {
          playCurrent();
        }
        return false;
      },
      prev: function () { stepTrack(-1, false); return false; },
      next: function () { stepTrack(1, false); return false; },
      mode: function () {
        var wasPlaying = isPlaying();
        var nextMode = MODES[(MODES.indexOf(cfg.mode) + 1) % MODES.length];
        cfg.mode = nextMode;
        st.bad = false;
        if (nextMode === 'favorites') {
          cfg.followScene = false;
          var list = favTracks();
          if (!list.length) {
            stopSource();
            cfg.activeId = '';
            st.status = '收藏为空，点曲目旁爱心即可加入';
          } else {
            st.status = '播放模式：收藏播放';
            if (!hasFav(cfg.activeId)) selectTrack(list[0], { play: wasPlaying });
          }
        } else {
          st.status = '播放模式：' + MODE_LABEL[nextMode];
          ensureActive();
        }
        persist();
        updateLiveDOM();
      },
      mute: function () {
        if (cfg.muted || cfg.volume <= 0.005) {
          cfg.muted = false;
          if (cfg.volume <= 0.005) cfg.volume = cfg.prevVol || 0.45;
        } else {
          cfg.prevVol = cfg.volume;
          cfg.muted = true;
        }
        audio.volume = cfg.muted ? 0 : cfg.volume;
        persist();
        updateLiveDOM();
        return false;
      },
      sel: function (ctx, id) {
        var t = findTrack(id);
        if (!t) return false;
        if (t.id === cfg.activeId && audio.getAttribute('src') === t.url) {
          if (isPlaying()) audio.pause();
          else playCurrent();
          updateLiveDOM();
          return false;
        }
        selectTrack(t, { play: true, manual: true });
        return false;
      },
      favcur: function () {
        if (!cfg.activeId) return;
        toggleFav(cfg.activeId);
      },
      fav: function (ctx, id) { toggleFav(id); },
      openadd: function () {
        st.form = { id: '', url: '', title: '', artist: '', cover: '' };
        st.formErr = '';
        st.sheet = { kind: 'form' };
      },
      openedit: function (ctx, id) {
        var t = findTrack(id);
        if (!t || !t.custom) return;
        st.form = { id: t.id, url: t.url, title: t.title, artist: t.artist === '自建电台' ? '' : t.artist, cover: t.cover || '' };
        st.formErr = '';
        st.sheet = { kind: 'form' };
      },
      savecustom: function () {
        if (!st.form) return;
        var url = trim(st.form.url);
        if (!url) { st.formErr = '请填写音频直链 URL'; return; }
        if (!isAudioUrl(url)) { st.formErr = '音频链接需以 http://、https:// 或 data:audio/ 开头'; return; }
        var cover = trim(st.form.cover);
        if (cover && !isCoverUrl(cover)) { st.formErr = '封面链接需以 http://、https:// 或 data:image/ 开头'; return; }
        var title = trim(st.form.title).slice(0, 64) || nameFromUrl(url);
        var artist = trim(st.form.artist).slice(0, 48) || '自建电台';
        var editId = st.form.id;
        if (editId) {
          var idx = cfg.customTracks.findIndex(function (c) { return c.id === editId; });
          if (idx >= 0) {
            cfg.customTracks[idx] = { id: editId, title: title, artist: artist, url: url, cover: cover, custom: true, createdAt: cfg.customTracks[idx].createdAt || Date.now() };
            if (cfg.activeId === editId) loadTrackSource(cfg.customTracks[idx]);
          }
          st.status = '已更新曲目：' + title;
        } else {
          if (cfg.customTracks.length >= CUSTOM_MAX) { st.formErr = '自建曲目已达上限（' + CUSTOM_MAX + ' 首）'; return; }
          var nid = 'CUS-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
          var item = { id: nid, title: title, artist: artist, url: url, cover: cover, custom: true, createdAt: Date.now() };
          cfg.customTracks.unshift(item);
          if (cfg.mode === 'favorites') cfg.mode = 'list';
          cfg.activeId = nid;
          loadTrackSource(item);
          st.status = '已添加并载入：' + title;
        }
        st.bad = false;
        st.sheet = null;
        st.form = null;
        st.formErr = '';
        persist();
      },
      askdel: function (ctx, id) {
        var t = findTrack(id);
        if (!t || !t.custom) return;
        st.sheet = { kind: 'del', id: t.id };
      },
      delok: function (ctx, id) {
        var idx = cfg.customTracks.findIndex(function (c) { return c.id === id; });
        if (idx < 0) { st.sheet = null; return; }
        var removed = cfg.customTracks.splice(idx, 1)[0];
        cfg.favorites = cfg.favorites.filter(function (f) { return f !== id; });
        var wasActive = cfg.activeId === id;
        var wasPlaying = isPlaying();
        if (wasActive) {
          stopSource();
          cfg.activeId = '';
          var next = ensureActive();
          if (next) {
            loadTrackSource(next);
            if (wasPlaying) playCurrent();
          }
        }
        st.sheet = null;
        st.form = null;
        st.formErr = '';
        st.status = '已删除：' + removed.title;
        st.bad = false;
        persist();
      },
      closesheet: function () {
        st.sheet = null;
        st.form = null;
        st.formErr = '';
      }
    },

    mounted: function (ctx, el, layer) {
      ensureAudioConnected();
      var active = ensureActive();
      if (active && !audio.getAttribute('src')) loadTrackSource(active);

      var sc = el.closest('.ph-body');
      if (sc && sc !== scroller) {
        if (scroller) scroller.removeEventListener('scroll', onBodyScroll);
        sc.addEventListener('scroll', onBodyScroll, { passive: true });
        scroller = sc;
      }
      syncCollapse();
      [].forEach.call(el.querySelectorAll('img[data-mu-img]'), checkArtImg);
      updateLiveDOM();

      var chips = el.querySelector('.tw-chips');
      if (chips) TW.ui.dragScroll(chips);

      var qInput = el.querySelector('[data-tw-f="mu-q"]');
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
          TW.redraw('music');
        };
        qInput.addEventListener('input', function (e) { if (!e.isComposing) applyQ(); });
        qInput.addEventListener('compositionend', applyQ);
        qInput.addEventListener('focus', function () { st.typing = { a: qInput.selectionStart, b: qInput.selectionEnd }; });
        qInput.addEventListener('blur', function () { st.typing = null; });
        qInput.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); st.q = ''; st.typing = null; st.searchOpen = false; render(true); }
        });
      }

      if (layer && !layer.__muBound) {
        layer.__muBound = true;
        layer.addEventListener('input', function (e) {
          if (ca !== 'music' || !st.form) return;
          var k = e.target && e.target.getAttribute && e.target.getAttribute('data-tw-f');
          if (!k) return;
          var map = { 'mu-url': 'url', 'mu-title': 'title', 'mu-artist': 'artist', 'mu-cover': 'cover' };
          if (map[k]) {
            st.form[map[k]] = e.target.value;
            if (st.formErr) st.formErr = '';
          }
        });
      }
    },

    leave: function () {
      st.sheet = null;
      st.form = null;
      st.formErr = '';
      st.typing = null;
      st.focusSearch = false;
      if (!trim(st.q)) st.searchOpen = false;
    }
  });

  function toggleFav(id) {
    var t = findTrack(id);
    if (!t) return;
    var wasPlaying = isPlaying();
    var pos = cfg.favorites.indexOf(id);
    if (pos >= 0) cfg.favorites.splice(pos, 1);
    else cfg.favorites.push(id);

    if (cfg.mode === 'favorites') {
      var list = favTracks();
      if (!list.length) {
        stopSource();
        cfg.activeId = '';
        st.status = '收藏为空，点曲目旁爱心即可加入';
        st.bad = false;
      } else if (pos >= 0 && id === cfg.activeId) {
        selectTrack(list[0], { play: wasPlaying });
      } else if (!cfg.activeId) {
        cfg.activeId = list[0].id;
        loadTrackSource(list[0]);
      }
    }
    persist();
    updateLiveDOM();
  }
})();

    }
  });
})(window.__twUniPhoneAppRegister);
