(function () {
  'use strict';

  const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'];
  const COIN_META = {
    BTCUSDT: { base: 'BTC', quote: 'USDT', label: 'BTC/USDT', iconSrc: 'assets/img/coins/btc.svg', fallbackPrice: 87420, fallbackChg: 2.14, fallbackHigh: 88650, fallbackLow: 85190, fallbackVol: 2140000000, curve: [856,859,857,862,860,865,869,867,871,874,872,877,875,879,881,876,874] },
    ETHUSDT: { base: 'ETH', quote: 'USDT', label: 'ETH/USDT', iconSrc: 'assets/img/coins/eth.svg', fallbackPrice: 3120.5, fallbackChg: 1.48, fallbackHigh: 3190, fallbackLow: 3040, fallbackVol: 890000000, curve: [305,307,306,309,308,311,310,313,315,314,312,316,318,315,314,313,312] },
    SOLUSDT: { base: 'SOL', quote: 'USDT', label: 'SOL/USDT', iconSrc: 'assets/img/coins/sol.svg', fallbackPrice: 184.6, fallbackChg: 3.85, fallbackHigh: 189.2, fallbackLow: 176.4, fallbackVol: 540000000, curve: [177,178,176,179,181,180,183,182,185,184,186,188,187,185,186,184,185] },
    BNBUSDT: { base: 'BNB', quote: 'USDT', label: 'BNB/USDT', iconSrc: 'assets/img/coins/bnb.svg', fallbackPrice: 642.3, fallbackChg: 0.92, fallbackHigh: 651.0, fallbackLow: 633.5, fallbackVol: 320000000, curve: [635,636,638,637,640,639,641,643,642,644,646,645,643,644,643,641,642] }
  };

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

  function setLanguage(lang) {
    const valid = ['en', 'ru', 'uk'].includes(lang) ? lang : 'en';
    const dict = (window.CCW_I18N && window.CCW_I18N[valid]) || null;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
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

    document.documentElement.lang = valid;
    document.querySelectorAll('.lang-btn').forEach((b) => {
      const active = b.getAttribute('data-lang') === valid;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });

    try {
      localStorage.setItem('appLang', valid);
    } catch (_) {}
  }

  function initLanguage() {
    let saved = 'en';
    try {
      saved = localStorage.getItem('appLang') || 'en';
    } catch (_) {}

    if (saved !== 'en') {
      setLanguage(saved);
    } else {
      document.querySelectorAll('.lang-btn').forEach((b) => {
        const active = b.getAttribute('data-lang') === 'en';
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    }

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => setLanguage(btn.getAttribute('data-lang')));
    });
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
            `<div class="rw-long-pair"><img src="assets/img/exchanges/binance.webp" alt="" width="15" height="15"><span>${meta.label}</span></div>` +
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
          `<span class="rw-lp-ex"><img src="assets/img/exchanges/binance.webp" alt="" width="16" height="16"><span>BINANCE · 1 DAY</span></span>` +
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

  async function fetchKlines(sym) {
    try {
      const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=1h&limit=24`);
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

    document.querySelectorAll('[data-studio-format]').forEach((btn) => {
      btn.addEventListener('click', () => {
        studio.format = btn.getAttribute('data-studio-format');
        document.querySelectorAll('[data-studio-format]').forEach((b) => b.classList.toggle('active', b === btn));
        renderStudio();
      });
    });

    document.querySelectorAll('[data-studio-coin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        studio.symbol = btn.getAttribute('data-studio-coin');
        document.querySelectorAll('[data-studio-coin]').forEach((b) => b.classList.toggle('active', b === btn));
        renderStudio();
        fetchKlines(studio.symbol);
      });
    });

    document.querySelectorAll('[data-studio-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        studio.theme = btn.getAttribute('data-studio-theme');
        document.querySelectorAll('[data-studio-theme]').forEach((b) => b.classList.toggle('active', b === btn));
        renderStudio();
      });
    });

    const slider = document.getElementById('studioOpacity');
    const sliderVal = document.getElementById('studioOpacityVal');
    if (slider) {
      slider.addEventListener('input', () => {
        studio.opacity = Number(slider.value);
        if (sliderVal) sliderVal.textContent = studio.opacity + '%';
        renderStudio();
      });
    }

    renderStudio();
    fetchKlines(studio.symbol);
  }

  async function loadInitialMarket() {
    SYMBOLS.forEach(renderTickerRow);
    try {
      const url = `https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(SYMBOLS))}`;
      const r = await fetch(url);
      if (!r.ok) return;
      const list = await r.json();
      if (!Array.isArray(list)) return;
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
      saveMarketCache(true);
      renderStudio();
    } catch (_) {}
  }

  function connectBinanceStream() {
    if (!document.querySelector('[data-ticker-price]') && !document.getElementById('demoWidgetCard')) return;
    let retries = 0;

    function openSocket() {
      let ws;
      try {
        const streams = SYMBOLS.map((s) => s.toLowerCase() + '@miniTicker').join('/');
        ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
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

  function registerSW() {
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function boot() {
    initSiteTheme();
    initMobileNav();
    initLanguage();
    initShowcaseTabs();
    initStudio();
    initCopyButtons();
    document.documentElement.classList.remove('i18n-loading');
    loadInitialMarket();
    connectBinanceStream();
    registerSW();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.documentElement.classList.remove('no-transitions');
      });
    });
  }

  boot();
})();
