const CACHE = "crypto-v26";
const PRECACHE = [
  "./",
  "./index.html",
  "./features.html",
  "./setup.html",
  "./faq.html",
  "./contact.html",
  "./privacy.html",
  "./manifest.json",
  "./assets/styles.css?v=22",
  "./assets/app.js?v=18",
  "./assets/i18n.js?v=14",
  "./assets/img/app-icon.webp?v=11",
  "./assets/img/coins/btc.svg",
  "./assets/img/coins/eth.svg",
  "./assets/img/coins/sol.svg",
  "./assets/img/coins/bnb.svg",
  "./assets/img/exchanges/binance.webp",
  "./assets/img/exchanges/bybit.webp",
  "./assets/img/exchanges/okx.webp",
  "./assets/img/exchanges/kucoin.webp",
  "./assets/img/exchanges/mexc.webp",
  "./assets/img/exchanges/gateio.webp",
  "./assets/img/exchanges/kraken.webp",
  "./assets/img/exchanges/coinbase.webp",
  "./qr_code.png",
  "./icon-32.png?v=11",
  "./icon-192.png?v=11",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(self.location.origin)) {
    return;
  }

  const url = new URL(req.url);
  const isDocOrCode =
    req.mode === "navigate" ||
    (req.headers.get("accept") || "").includes("text/html") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js");

  if (isDocOrCode) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || (req.mode === "navigate" ? caches.match("./index.html") : undefined)))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
