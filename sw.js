/* ==========================================================================
   JADE_DoNa LEARNING MASTERY 360° — Service Worker (Offline PWA)
   Tất cả đường dẫn tương đối ./ để chạy chuẩn trên GitHub Pages & localhost
   ========================================================================== */
const CACHE_NAME = "lm360-v3.0.0";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./data.js",
  "./qr.js",
  "./app.js",
  "./huong-dan.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    // Font bên ngoài: mạng trước, fallback yên lặng nếu offline
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
    return;
  }

  // Tài nguyên nội bộ: Cache-first kèm cập nhật nền (Stale-While-Revalidate)
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
