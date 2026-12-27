const CACHE = "crypto-v6";
const PRECACHE = [
  "./",
  "./index.html",
  "./features.html",
  "./setup.html",
  "./faq.html",
  "./contact.html",
  "./privacy.html",
  "./manifest.json",
  "./assets/styles.css",
  "./assets/app.js",
  "./assets/i18n.js",
  "./assets/img/app-icon.webp",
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
  "./icon-32.png",
  "./icon-192.png",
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

  if (req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("./index.html")))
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
