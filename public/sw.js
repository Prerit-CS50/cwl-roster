// Lets the site install to the home screen and open without a connection.
// Pages and code are always fetched fresh when online; pictures are kept on the phone.
// The roster (/api) and the admin page are never stored here.
// If you replace a picture but keep its name, raise the number below.
const CACHE = "cwl-roster-v1";
const SHELL = ["/", "/style.css", "/common.js", "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const keep = (req, r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; };
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) =>
      /^image\//.test(r.headers.get("content-type") || "") ? keep(e.request, r) : r)));
  } else if (SHELL.includes(url.pathname)) {
    e.respondWith(fetch(e.request).then((r) => keep(url.pathname, r)).catch(() => caches.match(url.pathname)));
  }
});
