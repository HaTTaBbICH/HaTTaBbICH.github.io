(function () {
  'use strict';

  const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'];
  const COIN_META = {
    BTCUSDT: { base: 'BTC', quote: 'USDT', label: 'BTC/USDT', iconSrc: '/assets/img/coins/btc.svg', fallbackPrice: 49800, fallbackChg: 0.72, fallbackHigh: 50450, fallbackLow: 48920, fallbackVol: 1420000000, curve: [491,493,492,495,494,497,499,496,498,500,499,501,498,497,499,498,498] },
    ETHUSDT: { base: 'ETH', quote: 'USDT', label: 'ETH/USDT', iconSrc: '/assets/img/coins/eth.svg', fallbackPrice: 1580, fallbackChg: 0.54, fallbackHigh: 1612, fallbackLow: 1548, fallbackVol: 610000000, curve: [155,156,155,157,156,158,159,157,158,160,159,161,159,158,159,158,158] },
    SOLUSDT: { base: 'SOL', quote: 'USDT', label: 'SOL/USDT', iconSrc: '/assets/img/coins/sol.svg', fallbackPrice: 60.4, fallbackChg: 1.15, fallbackHigh: 61.9, fallbackLow: 58.8, fallbackVol: 280000000, curve: [59.1,59.4,59.2,59.7,59.5,60.0,60.3,59.9,60.2,60.6,60.4,60.9,60.5,60.3,60.6,60.5,60.4] },
    BNBUSDT: { base: 'BNB', quote: 'USDT', label: 'BNB/USDT', iconSrc: '/assets/img/coins/bnb.svg', fallbackPrice: 468.5, fallbackChg: 0.42, fallbackHigh: 474.0, fallbackLow: 461.2, fallbackVol: 195000000, curve: [463,464,463,466,465,467,469,468,469,471,470,472,470,469,470,469,468.5] }
  };

  const BINANCE_HOSTS = [
    { name: 'Binance', rest: 'https://api.binance.com', ws: 'wss://stream.binance.com:9443' },
    { name: 'Binance.US', rest: 'https://api.binance.us', ws: 'wss://stream.binance.us:9443' }
  ];
  const CG_MAP = {
    bitcoin: 'BTCUSDT',
    ethereum: 'ETHUSDT',
    solana: 'SOLUSDT',
    binancecoin: 'BNBUSDT'
  };
  const KRAKEN_MAP = {
    XXBTZUSD: 'BTCUSDT',
    XBTUSD: 'BTCUSDT',
    XETHZUSD: 'ETHUSDT',
    ETHUSD: 'ETHUSDT',
    SOLUSD: 'SOLUSDT'
  };
  let activeFeed = { name: 'Binance', rest: BINANCE_HOSTS[0].rest, ws: BINANCE_HOSTS[0].ws, mode: 'binance' };
  let fallbackPollTimer = null;

  const GEAR_SVG = '<svg class="rw-gear" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

  const MARKET_CACHE_KEY = 'ccw_market_cache_v1';
  const marketState = {};
  SYMBOLS.forEach((s) => {
    const m = COIN_META[s];
    marketState[s] = {
      price: m.fallbackPrice,
      prevPrice: m.fallbackPrice,
      chg: m.fallbackChg,
      high: m.fallbackHigh,
      low: m.fallbackLow,
      vol: m.fallbackVol,
      klines: m.curve.slice()
    };
  });

  try {
    const cachedRaw = sessionStorage.getItem(MARKET_CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      SYMBOLS.forEach((s) => {
        const c = cached && cached[s];
        if (c && Number.isFinite(c.price)) {
          marketState[s].price = c.price;
          marketState[s].prevPrice = c.price;
          if (Number.isFinite(c.chg)) marketState[s].chg = c.chg;
          if (Number.isFinite(c.high)) marketState[s].high = c.high;
          if (Number.isFinite(c.low)) marketState[s].low = c.low;
          if (Number.isFinite(c.vol)) marketState[s].vol = c.vol;
          if (Array.isArray(c.klines) && c.klines.length > 2) marketState[s].klines = c.klines;
        }
      });
    }
  } catch (_) {}

  let lastCacheWrite = 0;
  function saveMarketCache(force) {
    const now = Date.now();
    if (!force && now - lastCacheWrite < 3000) return;
    lastCacheWrite = now;
    try {
      const snap = {};
      SYMBOLS.forEach((s) => {
        const st = marketState[s];
        snap[s] = { price: st.price, chg: st.chg, high: st.high, low: st.low, vol: st.vol, klines: st.klines };
      });
      sessionStorage.setItem(MARKET_CACHE_KEY, JSON.stringify(snap));
    } catch (_) {}
  }

  function formatUsd(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return '$--';
    const maxFrac = num >= 1000 ? 0 : num >= 10 ? 2 : 4;
    const minFrac = num >= 1000 ? 0 : 2;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: minFrac,
      maximumFractionDigits: maxFrac
    }).format(num);
  }

  function formatPlain(val, forceDec) {
    const num = Number(val);
    if (!Number.isFinite(num)) return '--';
    const maxFrac = forceDec !== undefined ? forceDec : (num >= 1000 ? 0 : num >= 10 ? 2 : 4);
    const minFrac = forceDec !== undefined ? forceDec : (num >= 1000 ? 0 : 2);
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: minFrac,
      maximumFractionDigits: maxFrac
    }).format(num);
  }

  function formatVol(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return '--';
    if (num >= 1e9) return (num / 1e9).toFixed(2) + 'B';
    if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M';
    if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K';
    return num.toFixed(0);
  }

  function formatChg(chg) {
    const n = Number(chg);
    if (!Number.isFinite(n)) return '0.00%';
    return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
  }

  function timeNowStr(withSeconds) {
    const d = new Date();
    const opts = withSeconds
      ? { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }
      : { hour: '2-digit', minute: '2-digit', hour12: false };
    return d.toLocaleTimeString([], opts);
  }

  function initMobileNav() {
    const btn = document.getElementById('mobileMenuBtn');
    const drawer = document.getElementById('mobileDrawer');
    if (!btn || !drawer) return;

    btn.addEventListener('click', () => {
      const open = drawer.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer.classList.contains('open')) {
        drawer.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function applySiteTheme(theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#f4f7fb' : '#060911');
    document.querySelectorAll('.theme-toggle').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(t === 'light'));
      btn.setAttribute('title', t === 'light' ? 'Switch to Dark theme' : 'Switch to Light theme');
    });
    try {
      localStorage.setItem('siteTheme', t);
    } catch (_) {}
  }

  function initRadio() {
    const actions = document.querySelector('.header-actions');
    if (!actions || document.getElementById('radioWrap')) return;

    const STATIONS = [
      { id: 'fip', name: 'FIP Radio', subKey: 'radio-sub-fip', subEn: 'France · Lounge, Electronic, Jazz', url: 'https://icecast.radiofrance.fr/fip-midfi.mp3' },
      { id: 'soma', name: 'Groove Salad', subKey: 'radio-sub-soma', subEn: 'SomaFM · Ambient Chill', url: 'https://ice1.somafm.com/groovesalad-128-mp3' },
      { id: 'rp', name: 'Radio Paradise', subKey: 'radio-sub-rp', subEn: 'Mellow Mix · Ad-Free', url: 'https://stream.radioparadise.com/mellow-128' }
    ];

    let savedId = 'fip';
    let savedVol = 0.55;
    try {
      const sid = localStorage.getItem('ccwRadioStation');
      if (STATIONS.some((s) => s.id === sid)) savedId = sid;
      const v = parseFloat(localStorage.getItem('ccwRadioVol'));
      if (Number.isFinite(v) && v >= 0 && v <= 1) savedVol = v;
    } catch (_) {}

    const wrap = document.createElement('div');
    wrap.className = 'radio-wrap';
    wrap.id = 'radioWrap';
    wrap.innerHTML =
      '<button type="button" class="radio-toggle" id="radioToggleBtn" aria-label="Ambient radio" aria-expanded="false" aria-controls="radioPopover" title="Ad-Free Ambient Radio">' +
        '<svg class="radio-ico-idle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>' +
        '<span class="radio-eq" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '</button>' +
      '<div class="radio-popover" id="radioPopover" role="dialog" aria-label="Radio player">' +
        '<div class="radio-pop-head">' +
          '<div>' +
            '<span class="radio-pop-title" data-i18n="radio-title">Ad-Free Radio</span>' +
            '<span class="radio-status-badge" id="radioStatusBadge" data-i18n="radio-off">Off</span>' +
          '</div>' +
          '<button type="button" class="radio-play-btn" id="radioPlayBtn" aria-label="Play or pause">' +
            '<svg class="ico-play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>' +
            '<svg class="ico-pause" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="radio-list">' +
          STATIONS.map((s) =>
            '<button type="button" class="radio-station' + (s.id === savedId ? ' selected' : '') + '" data-station-id="' + s.id + '">' +
              '<span class="radio-st-dot" aria-hidden="true"></span>' +
              '<span class="radio-st-copy"><strong>' + s.name + '</strong><small data-i18n="' + s.subKey + '">' + s.subEn + '</small></span>' +
            '</button>'
          ).join('') +
        '</div>' +
        '<div class="radio-vol-row">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>' +
          '<input type="range" id="radioVolRange" class="studio-range radio-vol" min="0" max="100" value="' + Math.round(savedVol * 100) + '" aria-label="Radio volume">' +
          '<span class="radio-vol-val" id="radioVolVal">' + Math.round(savedVol * 100) + '%</span>' +
        '</div>' +
      '</div>';

    const themeBtn = actions.querySelector('.theme-toggle');
    if (themeBtn) {
      actions.insertBefore(wrap, themeBtn);
    } else {
      actions.prepend(wrap);
    }

    const audio = new Audio();
    audio.preload = 'none';
    audio.volume = savedVol;

    const toggleBtn = document.getElementById('radioToggleBtn');
    const popover = document.getElementById('radioPopover');
    const playBtn = document.getElementById('radioPlayBtn');
    const statusBadge = document.getElementById('radioStatusBadge');
    const volRange = document.getElementById('radioVolRange');
    const volVal = document.getElementById('radioVolVal');
    const stationBtns = Array.from(wrap.querySelectorAll('.radio-station'));

    let currentId = savedId;
    let state = 'off';

    function tr(key, fallback) {
      const lang = document.documentElement.lang;
      const d = window.CCW_I18N && window.CCW_I18N[lang];
      return (d && d[key]) || fallback;
    }

    function setState(next) {
      state = next;
      const isPlaying = next === 'live';
      const isBusy = next === 'loading';
      toggleBtn.classList.toggle('is-playing', isPlaying);
      toggleBtn.classList.toggle('is-loading', isBusy);
      playBtn.classList.toggle('is-playing', isPlaying || isBusy);
      statusBadge.classList.toggle('is-live', isPlaying);
      statusBadge.classList.toggle('is-err', next === 'err');

      const map = {
        off: ['radio-off', 'Off'],
        loading: ['radio-loading', 'Connecting…'],
        live: ['radio-live', 'On Air'],
        err: ['radio-err', 'Unavailable']
      };
      const pair = map[next] || map.off;
      statusBadge.setAttribute('data-i18n', pair[0]);
      statusBadge.dataset.i18nEn = pair[1];
      statusBadge.textContent = tr(pair[0], pair[1]);
    }

    function playStation(id) {
      const st = STATIONS.find((s) => s.id === id) || STATIONS[0];
      currentId = st.id;
      try { localStorage.setItem('ccwRadioStation', st.id); } catch (_) {}
      stationBtns.forEach((b) => b.classList.toggle('selected', b.getAttribute('data-station-id') === st.id));

      setState('loading');
      audio.src = st.url;
      audio.load();
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (state !== 'off') setState('err');
        });
      }
    }

    function stopAudio() {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setState('off');
    }

    audio.addEventListener('playing', () => setState('live'));
    audio.addEventListener('waiting', () => {
      if (!audio.paused) setState('loading');
    });
    audio.addEventListener('error', () => {
      if (audio.getAttribute('src')) setState('err');
    });

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = popover.classList.toggle('open');
      toggleBtn.setAttribute('aria-expanded', String(open));
    });

    playBtn.addEventListener('click', () => {
      if (state === 'live' || state === 'loading') {
        stopAudio();
      } else {
        playStation(currentId);
      }
    });

    stationBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-station-id');
        if (sid === currentId && (state === 'live' || state === 'loading')) {
          stopAudio();
        } else {
          playStation(sid);
        }
      });
    });

    volRange.addEventListener('input', () => {
      const v = Math.max(0, Math.min(100, Number(volRange.value))) / 100;
      audio.volume = v;
      volVal.textContent = Math.round(v * 100) + '%';
      try { localStorage.setItem('ccwRadioVol', String(v)); } catch (_) {}
    });

    document.addEventListener('click', (e) => {
      if (popover.classList.contains('open') && !wrap.contains(e.target)) {
        popover.classList.remove('open');
        toggleBtn.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && popover.classList.contains('open')) {
        popover.classList.remove('open');
        toggleBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function initSiteTheme() {
    let saved = 'dark';
    try {
      saved = localStorage.getItem('siteTheme') || document.documentElement.getAttribute('data-theme') || 'dark';
    } catch (_) {}
    applySiteTheme(saved);

    document.querySelectorAll('.theme-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
        applySiteTheme(cur === 'light' ? 'dark' : 'light');
      });
    });
  }

  const RADIO_EN_DEFAULTS = {
    'radio-title': 'Ad-Free Radio',
    'radio-off': 'Off',
    'radio-loading': 'Connecting…',
    'radio-live': 'On Air',
    'radio-err': 'Unavailable',
    'radio-sub-fip': 'France · Lounge, Electronic, Jazz',
    'radio-sub-soma': 'SomaFM · Ambient Chill',
    'radio-sub-rp': 'Mellow Mix · Ad-Free'
  };

  let currentLang = 'en';
  let softNavigateFn = null;

  function detectLangFromPath(pathname) {
    const p = pathname || '/';
    if (p === '/ru' || p.startsWith('/ru/')) return 'ru';
    if (p === '/uk' || p.startsWith('/uk/')) return 'uk';
    return 'en';
  }

  function buildLangPath(pathname, targetLang) {
    const valid = ['en', 'ru', 'uk'].includes(targetLang) ? targetLang : 'en';
    let p = (pathname || '/').replace(/^\/(?:ru|uk)(?=\/|$)/, '') || '/';
    p = p.replace(/\/index\.html$/i, '/');
    if (!p.startsWith('/')) p = '/' + p;
    if (p === '/privacy.html' || p === '/404.html') return p;
    if (valid === 'en') return p;
    return '/' + valid + (p === '/' ? '/' : p);
  }

  function translateRadio(lang) {
    const wrap = document.getElementById('radioWrap');
    if (!wrap) return;
    const valid = ['en', 'ru', 'uk'].includes(lang) ? lang : 'en';
    const dict = valid !== 'en' && window.CCW_I18N && window.CCW_I18N[valid];
    wrap.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (dict && dict[key] !== undefined) {
        el.textContent = dict[key];
      } else if (RADIO_EN_DEFAULTS[key] !== undefined) {
        el.textContent = RADIO_EN_DEFAULTS[key];
      }
    });
  }

  function applyTranslations(lang, root) {
    const valid = ['en', 'ru', 'uk'].includes(lang) ? lang : 'en';
    const dict = (window.CCW_I18N && window.CCW_I18N[valid]) || null;
    const scope = root || document;

    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      if (el.closest && el.closest('#radioWrap')) return;
      if (el.dataset.i18nEn === undefined) {
        el.dataset.i18nEn = el.innerHTML;
      }
      const key = el.getAttribute('data-i18n');
      if (valid === 'en') {
        el.innerHTML = el.dataset.i18nEn;
      } else if (dict && dict[key] !== undefined) {
        el.innerHTML = dict[key];
      }
    });
    translateRadio(valid);
  }

  function syncLangUI(lang) {
    const valid = ['en', 'ru', 'uk'].includes(lang) ? lang : 'en';
    currentLang = valid;
    document.documentElement.lang = valid;
    document.querySelectorAll('.lang-btn').forEach((b) => {
      const active = b.getAttribute('data-lang') === valid;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    translateRadio(valid);
    try {
      localStorage.setItem('appLang', valid);
    } catch (_) {}
    updateFeedBadge();
  }

  function setLanguage(lang) {
    const valid = ['en', 'ru', 'uk'].includes(lang) ? lang : 'en';
    if (softNavigateFn) {
      const targetPath = buildLangPath(location.pathname, valid);
      const curNorm = (location.pathname || '/').replace(/\/index\.html$/i, '/');
      if (targetPath !== curNorm) {
        const targetUrl = new URL(targetPath + location.search + location.hash, location.origin);
        softNavigateFn(targetUrl, true);
        return;
      }
    }
    applyTranslations(valid, document);
    syncLangUI(valid);
  }

  function bindLangButtons(root) {
    (root || document).querySelectorAll('.lang-btn').forEach((btn) => {
      if (btn.dataset.langBound) return;
      btn.dataset.langBound = '1';
      btn.addEventListener('click', () => setLanguage(btn.getAttribute('data-lang')));
    });
  }

  function initLanguage() {
    const pathLang = (location.protocol === 'http:' || location.protocol === 'https:')
      ? detectLangFromPath(location.pathname)
      : (['en', 'ru', 'uk'].includes(document.documentElement.lang) ? document.documentElement.lang : 'en');

    syncLangUI(pathLang);
    bindLangButtons(document);
  }

  const studio = {
    format: 'glass',
    symbol: 'BTCUSDT',
    theme: 'dark',
    opacity: 82
  };

  function renderTickerRow(sym) {
    const st = marketState[sym];
    const priceEl = document.querySelector(`[data-ticker-price="${sym}"]`);
    const chgEl = document.querySelector(`[data-ticker-chg="${sym}"]`);
    if (priceEl) {
      priceEl.textContent = formatUsd(st.price);
      if (st.price !== st.prevPrice) {
        priceEl.classList.remove('flash-up', 'flash-down');
        priceEl.classList.add(st.price >= st.prevPrice ? 'flash-up' : 'flash-down');
        clearTimeout(priceEl._flashTimer);
        priceEl._flashTimer = setTimeout(() => {
          priceEl.classList.remove('flash-up', 'flash-down');
        }, 700);
      }
    }
    if (chgEl) {
      chgEl.textContent = formatChg(st.chg);
      chgEl.classList.toggle('up', st.chg >= 0);
      chgEl.classList.toggle('down', st.chg < 0);
    }
  }

  function buildCurveSvg(points, w, h, strokeColor, fillTop, dashedBase) {
    if (!points || points.length < 2) return '';
    const padY = 8;
    const min = Math.min(...points);
    const max = Math.max(...points);
    const span = max - min || 1;
    const coords = points.map((v, i) => [
      (i / (points.length - 1)) * w,
      h - padY - ((v - min) / span) * (h - padY * 2)
    ]);
    let d = `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const cur = coords[i];
      const cx = ((prev[0] + cur[0]) / 2).toFixed(1);
      d += ` Q${prev[0].toFixed(1)},${prev[1].toFixed(1)} ${cx},${((prev[1] + cur[1]) / 2).toFixed(1)}`;
    }
    const last = coords[coords.length - 1];
    d += ` L${last[0].toFixed(1)},${last[1].toFixed(1)}`;
    const area = `${d} L${w},${h} L0,${h} Z`;
    const gid = 'g_' + Math.random().toString(36).slice(2, 7);
    const baseLine = dashedBase
      ? `<line x1="0" y1="${h - 8}" x2="${w}" y2="${h - 8}" stroke="rgba(148,163,184,0.3)" stroke-dasharray="4 4" stroke-width="1"/>`
      : '';
    return (
      `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="${fillTop}" stop-opacity="0.42"/>` +
      `<stop offset="100%" stop-color="${fillTop}" stop-opacity="0"/>` +
      `</linearGradient></defs>` +
      baseLine +
      `<path d="${area}" fill="url(#${gid})"/>` +
      `<path d="${d}" fill="none" stroke="${strokeColor}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  }

  function updateFeedBadge() {
    const label = activeFeed.name + ' Live';
    document.querySelectorAll('[data-i18n="ticker-live"]').forEach((el) => {
      el.textContent = label;
    });
  }

  function getFeedIcon() {
    if (activeFeed.mode === 'kraken') return '/assets/img/exchanges/kraken.webp';
    if (activeFeed.mode === 'binance') return '/assets/img/exchanges/binance.webp';
    return '/assets/img/app-icon.webp';
  }

  function renderStudio() {
    const container = document.getElementById('demoWidgetCard');
    if (!container) return;

    const meta = COIN_META[studio.symbol];
    const st = marketState[studio.symbol];
    const isUp = st.chg >= 0;
    const isLight = studio.theme === 'light';
    const alpha = (studio.opacity / 100).toFixed(2);
    const lightAlpha = Math.max(0.62, studio.opacity / 100).toFixed(2);
    const trendCls = isUp ? 'up' : 'down';
    const feedIco = getFeedIcon();
    const feedName = activeFeed.name.toUpperCase();

    if (studio.format === 'glass') {
      const bg = isLight
        ? `rgba(248, 250, 252, ${lightAlpha})`
        : `rgba(10, 15, 24, ${alpha})`;
      const stroke = isUp ? (isLight ? '#059669' : '#22E58B') : (isLight ? '#DC2626' : '#FB7185');
      const svgInner = buildCurveSvg(st.klines, 220, 110, stroke, stroke, false);
      container.innerHTML =
        `<div class="rw-glass ${isUp ? '' : 'is-down'} ${isLight ? 'is-light' : ''}" style="background:${bg};">` +
          `<div class="rw-glass-left">` +
            `<div class="rw-glass-top">` +
              `<span class="rw-glass-chg ${trendCls}">${formatChg(st.chg)}</span>` +
              GEAR_SVG +
            `</div>` +
            `<div class="rw-glass-coin"><img src="${meta.iconSrc}" alt="${meta.base}" width="44" height="44"></div>` +
            `<div class="rw-glass-time">${timeNowStr(false)}</div>` +
          `</div>` +
          `<div class="rw-glass-right">` +
            `<svg class="rw-glass-spark" viewBox="0 0 220 110" preserveAspectRatio="none" aria-hidden="true">${svgInner}</svg>` +
            `<div class="rw-glass-quote">/ ${meta.quote}</div>` +
            `<div class="rw-glass-sym">${meta.base}</div>` +
            `<div class="rw-glass-price ${trendCls}">${formatPlain(st.price)}</div>` +
          `</div>` +
        `</div>`;
      return;
    }

    if (studio.format === 'long24h') {
      const bg = isLight
        ? `rgba(248, 250, 252, ${lightAlpha})`
        : `rgba(8, 11, 18, ${alpha})`;
      container.innerHTML =
        `<div class="rw-long ${isLight ? 'is-light' : ''}" style="background:${bg};">` +
          `<div class="rw-long-left">` +
            `<span class="rw-long-lbl">Last 24h</span>` +
            `<span class="rw-long-h">H: ${formatPlain(st.high)}</span>` +
            `<span class="rw-long-l">L: ${formatPlain(st.low)}</span>` +
          `</div>` +
          `<div class="rw-long-center">` +
            `<div class="rw-long-price ${trendCls}">${formatPlain(st.price)}</div>` +
            `<div class="rw-long-time">${timeNowStr(true)}</div>` +
          `</div>` +
          `<div class="rw-long-right">` +
            `<div class="rw-long-pair"><img src="${feedIco}" alt="" width="15" height="15"><span>${meta.label}</span></div>` +
            GEAR_SVG +
          `</div>` +
        `</div>`;
      return;
    }

    const bg = isLight
      ? `rgba(248, 250, 252, ${lightAlpha})`
      : `rgba(17, 23, 39, ${alpha})`;
    const lineColor = isLight ? '#0F172A' : '#E2E8F0';
    const fillColor = isLight ? '#64748B' : '#94A3B8';
    const svgInner = buildCurveSvg(st.klines, 420, 82, lineColor, fillColor, true);
    container.innerHTML =
      `<div class="rw-linepro ${isLight ? 'is-light' : ''}" style="background:${bg};">` +
        `<div class="rw-lp-head">` +
          `<span class="rw-lp-ex"><img src="${feedIco}" alt="" width="16" height="16"><span>${feedName} · 1 DAY</span></span>` +
          `<span class="rw-lp-ex"><span>${timeNowStr(false)}</span>${GEAR_SVG}</span>` +
        `</div>` +
        `<div class="rw-lp-body">` +
          `<div>` +
            `<div class="rw-lp-price ${trendCls}">${formatPlain(st.price, st.price >= 1000 ? 2 : 2)}</div>` +
            `<div class="rw-lp-sub">${meta.label} &nbsp;<span style="color:${isUp ? (isLight ? '#059669' : '#34D399') : (isLight ? '#DC2626' : '#FB7185')};">${formatChg(st.chg)}</span></div>` +
          `</div>` +
          `<div class="rw-lp-stats">` +
            `<span>Vol 24h</span><strong>$${formatVol(st.vol)}</strong>` +
            `<span>High</span><strong style="color:${isLight ? '#059669' : '#4ADE80'};">${formatPlain(st.high)}</strong>` +
            `<span>Low</span><strong style="color:${isLight ? '#DC2626' : '#FB7185'};">${formatPlain(st.low)}</strong>` +
          `</div>` +
        `</div>` +
        `<svg class="rw-lp-chart" viewBox="0 0 420 82" preserveAspectRatio="none" aria-hidden="true">${svgInner}</svg>` +
      `</div>`;
  }

  async function fetchWithTimeout(url, ms) {
    if (typeof AbortController === 'undefined') return fetch(url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms || 4500);
    try {
      return await fetch(url, { signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchKlines(sym) {
    if (activeFeed.mode !== 'binance' || !activeFeed.rest) return;
    try {
      const r = await fetchWithTimeout(`${activeFeed.rest}/api/v3/klines?symbol=${sym}&interval=1h&limit=24`, 4500);
      if (!r.ok) return;
      const rows = await r.json();
      if (Array.isArray(rows) && rows.length > 2) {
        marketState[sym].klines = rows.map((k) => parseFloat(k[4]));
        saveMarketCache();
        if (studio.symbol === sym) renderStudio();
      }
    } catch (_) {}
  }

  function initStudio() {
    const card = document.getElementById('demoWidgetCard');
    if (!card) return;
    let studioTracked = false;
    function markStudio(action) {
      if (studioTracked) return;
      studioTracked = true;
      trackEvent('studio_interact', { action: action });
    }

    document.querySelectorAll('[data-studio-format]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-studio-format') === studio.format);
      btn.addEventListener('click', () => {
        studio.format = btn.getAttribute('data-studio-format');
        document.querySelectorAll('[data-studio-format]').forEach((b) => b.classList.toggle('active', b === btn));
        renderStudio();
        markStudio('format_' + studio.format);
      });
    });

    document.querySelectorAll('[data-studio-coin]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-studio-coin') === studio.symbol);
      btn.addEventListener('click', () => {
        studio.symbol = btn.getAttribute('data-studio-coin');
        document.querySelectorAll('[data-studio-coin]').forEach((b) => b.classList.toggle('active', b === btn));
        renderStudio();
        fetchKlines(studio.symbol);
        markStudio('coin_' + studio.symbol);
      });
    });

    document.querySelectorAll('[data-studio-theme]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-studio-theme') === studio.theme);
      btn.addEventListener('click', () => {
        studio.theme = btn.getAttribute('data-studio-theme');
        document.querySelectorAll('[data-studio-theme]').forEach((b) => b.classList.toggle('active', b === btn));
        renderStudio();
        markStudio('theme_' + studio.theme);
      });
    });

    const slider = document.getElementById('studioOpacity');
    const sliderVal = document.getElementById('studioOpacityVal');
    if (slider) {
      slider.value = String(studio.opacity);
      if (sliderVal) sliderVal.textContent = studio.opacity + '%';
      slider.addEventListener('input', () => {
        studio.opacity = Number(slider.value);
        if (sliderVal) sliderVal.textContent = studio.opacity + '%';
        renderStudio();
        markStudio('opacity');
      });
    }

    renderStudio();
    if (marketFeedStarted && activeFeed.mode === 'binance') {
      fetchKlines(studio.symbol);
    }
  }

  async function tryBinanceHost(host) {
    try {
      const url = `${host.rest}/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(SYMBOLS))}`;
      const r = await fetchWithTimeout(url, 4500);
      if (!r.ok) return false;
      const list = await r.json();
      if (!Array.isArray(list) || !list.length) return false;
      list.forEach((item) => {
        const st = marketState[item.symbol];
        if (!st) return;
        st.prevPrice = st.price;
        st.price = parseFloat(item.lastPrice);
        st.chg = parseFloat(item.priceChangePercent);
        st.high = parseFloat(item.highPrice);
        st.low = parseFloat(item.lowPrice);
        st.vol = parseFloat(item.quoteVolume) || st.vol;
        renderTickerRow(item.symbol);
      });
      activeFeed = { name: host.name, rest: host.rest, ws: host.ws, mode: 'binance' };
      updateFeedBadge();
      saveMarketCache(true);
      renderStudio();
      fetchKlines(studio.symbol);
      connectBinanceStream(host.ws);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function tryCoinGecko(isPoll) {
    try {
      const url = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,solana,binancecoin&sparkline=true';
      const r = await fetchWithTimeout(url, 5500);
      if (!r.ok) return false;
      const list = await r.json();
      if (!Array.isArray(list) || !list.length) return false;
      list.forEach((item) => {
        const sym = CG_MAP[item.id];
        const st = sym && marketState[sym];
        if (!st) return;
        const p = Number(item.current_price);
        if (!Number.isFinite(p)) return;
        st.prevPrice = st.price;
        st.price = p;
        if (Number.isFinite(Number(item.price_change_percentage_24h))) st.chg = Number(item.price_change_percentage_24h);
        if (Number.isFinite(Number(item.high_24h))) st.high = Number(item.high_24h);
        if (Number.isFinite(Number(item.low_24h))) st.low = Number(item.low_24h);
        if (Number.isFinite(Number(item.total_volume))) st.vol = Number(item.total_volume);
        const spark = item.sparkline_in_7d && item.sparkline_in_7d.price;
        if (Array.isArray(spark) && spark.length > 2) st.klines = spark.slice(-24);
        renderTickerRow(sym);
      });
      if (!isPoll) {
        activeFeed = { name: 'Market', rest: null, ws: null, mode: 'coingecko' };
        updateFeedBadge();
        startFallbackPoll(() => tryCoinGecko(true), 45000);
      }
      saveMarketCache(true);
      renderStudio();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function tryKraken(isPoll) {
    try {
      const url = 'https://api.kraken.com/0/public/Ticker?pair=XBTUSD,ETHUSD,SOLUSD';
      const r = await fetchWithTimeout(url, 5000);
      if (!r.ok) return false;
      const data = await r.json();
      const res = data && data.result;
      if (!res || typeof res !== 'object') return false;
      let updated = false;
      Object.keys(res).forEach((k) => {
        const sym = KRAKEN_MAP[k];
        const st = sym && marketState[sym];
        const row = res[k];
        if (!st || !row || !row.c) return;
        const close = parseFloat(row.c[0]);
        const open = parseFloat(row.o);
        if (!Number.isFinite(close)) return;
        st.prevPrice = st.price;
        st.price = close;
        if (Number.isFinite(open) && open > 0) st.chg = ((close - open) / open) * 100;
        if (row.h && Number.isFinite(parseFloat(row.h[1]))) st.high = parseFloat(row.h[1]);
        if (row.l && Number.isFinite(parseFloat(row.l[1]))) st.low = parseFloat(row.l[1]);
        if (row.v && Number.isFinite(parseFloat(row.v[1]))) st.vol = parseFloat(row.v[1]) * close;
        renderTickerRow(sym);
        updated = true;
      });
      if (!updated) return false;
      if (!isPoll) {
        activeFeed = { name: 'Kraken', rest: null, ws: null, mode: 'kraken' };
        updateFeedBadge();
        startFallbackPoll(() => tryKraken(true), 25000);
      }
      saveMarketCache(true);
      renderStudio();
      return true;
    } catch (_) {
      return false;
    }
  }

  function startFallbackPoll(fn, intervalMs) {
    if (fallbackPollTimer) clearInterval(fallbackPollTimer);
    fallbackPollTimer = setInterval(() => {
      if (!document.hidden) fn();
    }, intervalMs);
  }

  let marketFeedStarted = false;

  async function initMarketFeed() {
    SYMBOLS.forEach(renderTickerRow);
    if (marketFeedStarted) return;
    if (!document.querySelector('[data-ticker-price]') && !document.getElementById('demoWidgetCard')) return;
    marketFeedStarted = true;
    for (let i = 0; i < BINANCE_HOSTS.length; i++) {
      if (await tryBinanceHost(BINANCE_HOSTS[i])) return;
    }
    if (await tryCoinGecko(false)) return;
    await tryKraken(false);
  }

  function connectBinanceStream(wsBase) {
    if (!wsBase || (!document.querySelector('[data-ticker-price]') && !document.getElementById('demoWidgetCard'))) return;
    let retries = 0;

    function openSocket() {
      let ws;
      try {
        const streams = SYMBOLS.map((s) => s.toLowerCase() + '@miniTicker').join('/');
        ws = new WebSocket(`${wsBase}/stream?streams=${streams}`);
      } catch (_) {
        return;
      }

      ws.onopen = () => {
        retries = 0;
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          const d = payload && payload.data;
          if (!d || !marketState[d.s]) return;
          const st = marketState[d.s];
          const close = parseFloat(d.c);
          const open = parseFloat(d.o);
          st.prevPrice = st.price;
          st.price = close;
          if (open > 0) st.chg = ((close - open) / open) * 100;
          st.high = parseFloat(d.h);
          st.low = parseFloat(d.l);
          if (d.q) st.vol = parseFloat(d.q);
          renderTickerRow(d.s);
          if (d.s === studio.symbol) renderStudio();
          saveMarketCache();
        } catch (_) {}
      };

      ws.onclose = () => {
        if (retries < 4) {
          retries++;
          setTimeout(openSocket, Math.min(15000, 2000 * retries));
        }
      };
    }

    openSocket();
  }

  function initShowcaseTabs() {
    const tabs = document.querySelectorAll('.tab-btn[data-tab]');
    if (!tabs.length) return;

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const id = tab.getAttribute('data-tab');
        tabs.forEach((t) => {
          const on = t === tab;
          t.classList.toggle('active', on);
          t.setAttribute('aria-selected', String(on));
        });
        document.querySelectorAll('.showcase-panel[data-panel]').forEach((panel) => {
          panel.classList.toggle('active', panel.getAttribute('data-panel') === id);
        });
      });
    });
  }

  function initWidgetFilter() {
    const buttons = document.querySelectorAll('[data-widget-filter]');
    const cards = document.querySelectorAll('#widgetCatalogGrid [data-widget-cat]');
    if (!buttons.length || !cards.length) return;

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.getAttribute('data-widget-filter') || 'all';
        buttons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        cards.forEach((card) => {
          const match = cat === 'all' || card.getAttribute('data-widget-cat') === cat;
          card.hidden = !match;
        });
      });
    });
  }

  function initCopyButtons() {
    document.querySelectorAll('[data-copy-text]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const text = btn.getAttribute('data-copy-text');
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          const orig = btn.textContent;
          btn.textContent = '✓ ' + (document.documentElement.lang === 'ru' ? 'Скопировано' : document.documentElement.lang === 'uk' ? 'Скопійовано' : 'Copied');
          setTimeout(() => {
            btn.textContent = orig;
          }, 1800);
        } catch (_) {}
      });
    });
  }

  function trackEvent(name, params) {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', name, params || {});
      }
    } catch (_) {}
  }

  function getPlacement(el) {
    if (!el || !el.closest) return 'page';
    if (el.closest('.mobile-drawer')) return 'mobile_menu';
    if (el.closest('.site-header')) return 'header';
    if (el.closest('.hero')) return 'hero';
    if (el.closest('.cta-banner')) return 'cta_banner';
    if (el.closest('.contact-grid')) return 'contact';
    if (el.closest('.error-hero')) return '404';
    if (el.closest('.site-footer')) return 'footer';
    return 'page';
  }

  function initAnalyticsEvents() {
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      const href = a.getAttribute('href') || '';
      const placement = getPlacement(a);
      if (href.indexOf('play.google.com/store/apps') !== -1) {
        trackEvent('play_store_click', { placement: placement, page_path: location.pathname });
      } else if (href.indexOf('t.me/') !== -1) {
        trackEvent('social_click', { network: 'telegram', placement: placement });
      } else if (href.indexOf('x.com/') !== -1) {
        trackEvent('social_click', { network: 'x', placement: placement });
      } else if (href.indexOf('youtube.com/watch') !== -1) {
        trackEvent('demo_video_click', { placement: placement });
      }
    });
  }

  let cleanupLegalToc = null;

  function initLegalToc() {
    if (cleanupLegalToc) {
      cleanupLegalToc();
      cleanupLegalToc = null;
    }

    const links = Array.from(document.querySelectorAll('.legal-toc a[href^="#"], .doc-toc a[href^="#"]'));
    if (!links.length) return;

    const items = links
      .map((link) => {
        const id = (link.getAttribute('href') || '').slice(1);
        const section = id ? document.getElementById(id) : null;
        return section ? { id, link, section } : null;
      })
      .filter(Boolean);

    if (!items.length) return;

    let currentId = '';
    let clickLockUntil = 0;
    let ticking = false;

    function setActive(id) {
      if (!id || id === currentId) return;
      currentId = id;
      items.forEach((item) => {
        const isActive = item.id === id;
        item.link.classList.toggle('active', isActive);
        if (isActive) {
          item.link.setAttribute('aria-current', 'location');
        } else {
          item.link.removeAttribute('aria-current');
        }
      });
    }

    function computeActive() {
      ticking = false;
      if (Date.now() < clickLockUntil) return;

      const docEl = document.scrollingElement || document.documentElement;
      const atBottom = window.innerHeight + window.scrollY >= docEl.scrollHeight - 24;
      if (atBottom) {
        setActive(items[items.length - 1].id);
        return;
      }

      const threshold = Math.min(260, Math.round(window.innerHeight * 0.28));
      let matched = items[0].id;
      for (let i = 0; i < items.length; i++) {
        if (items[i].section.getBoundingClientRect().top <= threshold) {
          matched = items[i].id;
        } else {
          break;
        }
      }
      setActive(matched);
    }

    function scheduleUpdate() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(computeActive);
      }
    }

    function clearLock() {
      clickLockUntil = 0;
    }

    function onHashChange() {
      const hashId = location.hash ? location.hash.slice(1) : '';
      if (items.some((it) => it.id === hashId)) {
        setActive(hashId);
      } else {
        scheduleUpdate();
      }
    }

    items.forEach((item) => {
      item.link.addEventListener('click', () => {
        clickLockUntil = Date.now() + 650;
        setActive(item.id);
      });
    });

    window.addEventListener('wheel', clearLock, { passive: true });
    window.addEventListener('touchstart', clearLock, { passive: true });
    window.addEventListener('keydown', clearLock, { passive: true });
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('hashchange', onHashChange);

    cleanupLegalToc = () => {
      window.removeEventListener('wheel', clearLock);
      window.removeEventListener('touchstart', clearLock);
      window.removeEventListener('keydown', clearLock);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('hashchange', onHashChange);
    };

    const initHash = location.hash ? location.hash.slice(1) : '';
    if (items.some((it) => it.id === initHash)) {
      setActive(initHash);
    } else {
      computeActive();
    }
  }

  function mountPage() {
    initShowcaseTabs();
    initWidgetFilter();
    initStudio();
    initCopyButtons();
    initLegalToc();
  }

  function initSoftNav() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    if (typeof window.fetch !== 'function' || typeof window.DOMParser !== 'function') return;

    const pageCache = new Map();
    const NON_HTML_RE = /\.(png|jpe?g|webp|gif|svg|ico|pdf|json|xml|txt|css|js|mp3|aac|zip|apk)$/i;
    let savedTicker = null;
    let navSeq = 0;
    let lastPath = '';
    let lastSearch = '';

    function normalizePath(p) {
      let path = (p || '/').replace(/\/index\.html$/i, '/');
      if (path === '/ru' || path === '/uk') path += '/';
      if (!path.startsWith('/')) path = '/' + path;
      return path;
    }

    lastPath = normalizePath(location.pathname);
    lastSearch = location.search;

    function closeMobileDrawer() {
      const drawer = document.getElementById('mobileDrawer');
      const btn = document.getElementById('mobileMenuBtn');
      if (drawer && drawer.classList.contains('open')) {
        drawer.classList.remove('open');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    }

    function syncActiveNav(targetPath) {
      const normTarget = normalizePath(targetPath);
      document.querySelectorAll('.nav-links a[href], .mobile-drawer a[href]').forEach((link) => {
        let linkPath = '/';
        try {
          linkPath = normalizePath(new URL(link.getAttribute('href'), location.href).pathname);
        } catch (_) {}
        const active = linkPath === normTarget;
        link.classList.toggle('active', active);
        if (active) {
          link.setAttribute('aria-current', 'page');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    }

    function syncShellAndControls(doc, targetLang) {
      const nextBrand = doc.querySelector('.site-header .brand');
      const curBrand = document.querySelector('.site-header .brand');
      if (nextBrand && curBrand) {
        curBrand.setAttribute('href', nextBrand.getAttribute('href') || '/');
      }

      const nextNav = doc.querySelector('.site-header .nav-links');
      const curNav = document.querySelector('.site-header .nav-links');
      if (nextNav && curNav) {
        curNav.innerHTML = nextNav.innerHTML;
      }

      const nextDrawer = doc.querySelector('#mobileDrawer nav');
      const curDrawer = document.querySelector('#mobileDrawer nav');
      if (nextDrawer && curDrawer) {
        curDrawer.innerHTML = nextDrawer.innerHTML;
      }

      const nextPlaySpan = doc.querySelector('.site-header .nav-cta [data-i18n]');
      const curPlaySpan = document.querySelector('.site-header .nav-cta [data-i18n]');
      if (nextPlaySpan && curPlaySpan) {
        curPlaySpan.textContent = nextPlaySpan.textContent;
      }

      const nextQrCap = doc.querySelector('.site-header .nav-qr-popover [data-i18n]');
      const curQrCap = document.querySelector('.site-header .nav-qr-popover [data-i18n]');
      if (nextQrCap && curQrCap) {
        curQrCap.textContent = nextQrCap.textContent;
      }

      const nextFooter = doc.querySelector('.site-footer');
      const curFooter = document.querySelector('.site-footer');
      if (nextFooter && curFooter) {
        curFooter.innerHTML = nextFooter.innerHTML;
      }

      const hasLangTarget = !!doc.querySelector('.header-actions .lang-switcher');
      let curLangSwitch = document.querySelector('.header-actions .lang-switcher');
      if (hasLangTarget && !curLangSwitch) {
        const imported = document.importNode(doc.querySelector('.header-actions .lang-switcher'), true);
        const actions = document.querySelector('.header-actions');
        const themeBtn = actions && actions.querySelector('.theme-toggle');
        if (actions && themeBtn) {
          themeBtn.insertAdjacentElement('afterend', imported);
          bindLangButtons(imported);
          curLangSwitch = imported;
        }
      }
      if (curLangSwitch) {
        curLangSwitch.hidden = !hasLangTarget;
      }

      const targetTicker = doc.querySelector('.ticker-strip');
      const curTicker = document.querySelector('.ticker-strip');
      const header = document.querySelector('.site-header');
      if (targetTicker && !curTicker && header) {
        const node = savedTicker || document.importNode(targetTicker, true);
        savedTicker = null;
        header.insertAdjacentElement('afterend', node);
        SYMBOLS.forEach(renderTickerRow);
        updateFeedBadge();
        initMarketFeed();
      } else if (!targetTicker && curTicker) {
        savedTicker = curTicker;
        curTicker.remove();
      }

      syncLangUI(targetLang);
    }

    async function fetchHtml(url) {
      const key = normalizePath(url.pathname) + url.search;
      if (pageCache.has(key)) return pageCache.get(key);
      const res = await fetch(url.pathname + url.search, {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'soft-nav' }
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct && !ct.includes('text/html')) throw new Error('Not HTML');
      const html = await res.text();
      pageCache.set(key, html);
      return html;
    }

    function prefetchUrl(a) {
      if (!a || !a.href) return;
      try {
        const url = new URL(a.href, location.href);
        if (url.origin !== location.origin) return;
        if (NON_HTML_RE.test(url.pathname)) return;
        const key = normalizePath(url.pathname) + url.search;
        if (key === lastPath + lastSearch || pageCache.has(key)) return;
        fetchHtml(url).catch(() => {});
      } catch (_) {}
    }

    async function navigateTo(url, pushHistory) {
      const seq = ++navSeq;
      const curMain = document.querySelector('main');
      if (!curMain) {
        location.href = url.href;
        return;
      }

      let busyTimer = setTimeout(() => {
        curMain.style.opacity = '0.78';
        curMain.style.transition = 'opacity .12s ease';
      }, 120);

      try {
        const html = await fetchHtml(url);
        if (seq !== navSeq) return;
        clearTimeout(busyTimer);

        const doc = new DOMParser().parseFromString(html, 'text/html');
        const nextMain = doc.querySelector('main');
        if (!nextMain) {
          location.href = url.href;
          return;
        }

        if (pushHistory) {
          history.pushState({ softNav: true }, '', url.pathname + url.search + url.hash);
        }

        lastPath = normalizePath(url.pathname);
        lastSearch = url.search;

        if (doc.title) document.title = doc.title;
        const nextDesc = doc.querySelector('meta[name="description"]');
        const curDesc = document.querySelector('meta[name="description"]');
        if (nextDesc && curDesc) curDesc.setAttribute('content', nextDesc.getAttribute('content') || '');
        const nextCanon = doc.querySelector('link[rel="canonical"]');
        const curCanon = document.querySelector('link[rel="canonical"]');
        if (nextCanon && curCanon) curCanon.setAttribute('href', nextCanon.getAttribute('href') || '');

        const targetLang = detectLangFromPath(url.pathname);
        syncShellAndControls(doc, targetLang);
        syncActiveNav(url.pathname);
        closeMobileDrawer();

        if (cleanupLegalToc) {
          cleanupLegalToc();
          cleanupLegalToc = null;
        }

        const importedMain = document.importNode(nextMain, true);
        curMain.replaceWith(importedMain);

        mountPage();

        const scrollInstantTop = () => {
          const root = document.documentElement;
          root.style.scrollBehavior = 'auto';
          window.scrollTo(0, 0);
          root.style.scrollBehavior = '';
        };

        if (url.hash) {
          const targetEl = document.getElementById(decodeURIComponent(url.hash.slice(1)));
          if (targetEl) {
            const root = document.documentElement;
            root.style.scrollBehavior = 'auto';
            targetEl.scrollIntoView();
            root.style.scrollBehavior = '';
          } else {
            scrollInstantTop();
          }
        } else {
          scrollInstantTop();
        }

        trackEvent('page_view', {
          page_title: document.title,
          page_location: location.href,
          page_path: location.pathname + location.search
        });
      } catch (_) {
        clearTimeout(busyTimer);
        if (seq === navSeq) location.href = url.href;
      }
    }

    softNavigateFn = navigateTo;

    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      if (a.hasAttribute('download') || a.hasAttribute('data-no-softnav')) return;
      if (a.target && a.target !== '_self') return;

      const rawHref = a.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) return;

      let url;
      try {
        url = new URL(a.href, location.href);
      } catch (_) {
        return;
      }

      if (url.origin !== location.origin) return;
      if (NON_HTML_RE.test(url.pathname)) return;

      const normTarget = normalizePath(url.pathname);
      if (normTarget === lastPath && url.search === lastSearch) {
        if (url.hash) return;
        e.preventDefault();
        closeMobileDrawer();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      e.preventDefault();
      navigateTo(url, true);
    });

    document.addEventListener('pointerenter', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('.nav-links a[href], .doc-related a[href], .site-footer a[href]') : null;
      if (a) prefetchUrl(a);
    }, true);

    window.addEventListener('popstate', () => {
      const url = new URL(location.href);
      const normPath = normalizePath(url.pathname);
      if (normPath === lastPath && url.search === lastSearch) return;
      navigateTo(url, false);
    });
  }

  function registerSW() {
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  function boot() {
    initRadio();
    initSiteTheme();
    initMobileNav();
    initLanguage();
    mountPage();
    initSoftNav();
    initAnalyticsEvents();
    document.documentElement.classList.remove('i18n-loading');
    initMarketFeed();
    registerSW();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.documentElement.classList.remove('no-transitions');
      });
    });
  }

  boot();
})();
