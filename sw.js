/* BK Snooker Club POS V4 — Service Worker (v7)
   - HTML / Navigation: Network-first with offline index.html fallback
   - Static icons, manifest, Google Fonts & Firebase/Supabase SDKs: Stale-while-revalidate
   - Live database & webhook traffic: Direct network bypass */
const CACHE_NAME = "bk-pos-v7";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./favicon-32.png"
];

const BYPASS_HOSTS = [
  "firebasedatabase.app",
  "firebaseio.com",
  "supabase.co",
  "script.google.com",
  "script.googleusercontent.com",
  "wa.me"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  let url;
  try {
    url = new URL(e.request.url);
  } catch {
    return;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Never intercept live RTDB, Supabase REST/Realtime, or Apps Script webhooks
  if (BYPASS_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith("." + h))) {
    return;
  }

  // Navigation / HTML: Network-first, fallback to cached shell when offline
  const isHtmlNav =
    e.request.mode === "navigate" ||
    (url.origin === self.location.origin &&
      (url.pathname === "/" || url.pathname.endsWith("/index.html")));

  if (isHtmlNav) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(e.request).then((hit) => hit || caches.match("./index.html"))
        )
    );
    return;
  }

  // Static assets, icons, Google Fonts, and SDK bundles: Stale-while-revalidate
  e.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(e.request).then((cached) => {
        const networkFetch = fetch(e.request)
          .then((res) => {
            if (res && (res.status === 200 || res.type === "opaque")) {
              cache.put(e.request, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    )
  );
});
