/* Service worker FinTrack: aplikasi tetap bisa dibuka tanpa internet.
   Naikkan VERSION setiap kali ada file yang diubah agar HP mengambil versi baru. */
const VERSION = "ft-v2.10.3";
const ASSETS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/style.css",
  "css/fonts.css",
  "js/storage.js",
  "js/modules.js",
  "js/app.js",
  "js/chart.min.js",
  "js/jspdf.umd.min.js",
  "fonts/manrope-latin-wght-normal.woff2",
  "fonts/outfit-latin-wght-normal.woff2",
  "fontawesome/css/all.min.css",
  "fontawesome/webfonts/fa-solid-900.woff2",
  "fontawesome/webfonts/fa-regular-400.woff2",
  "img/logo.png",
  "img/logo-dark.png",
  "img/avatar.svg",
  "img/favicon-32.png",
  "img/icon-192.png",
  "img/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Google login dll. selalu lewat jaringan

  // halaman: coba jaringan dulu (agar update cepat), jatuh ke cache saat offline
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put("index.html", copy));
          return res;
        })
        .catch(() => caches.match("index.html")),
    );
    return;
  }

  // aset statis: cache dulu (cepat), lalu perbarui di latar belakang
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
