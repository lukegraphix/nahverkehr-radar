// Nahverkehr-Radar Service Worker: nur App-Shell offline (PLAN.md). Keine personenbezogenen
// oder ortsbezogenen Antworten (/api, /tiles) im Cache.
const CACHE = "radar-shell-v6";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/icon.svg", "/apple-touch-icon.png", "/icon-192.png", "/quellen.html"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/tiles/")) return; // nie cachen
  const istAsset = url.pathname.startsWith("/assets/") || url.pathname.startsWith("/glyphs/");
  if (istAsset) {
    // Versionierte Bundles und Schriften: Cache zuerst
    e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request)) ?? fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match("/index.html")));
  }
});

// Losgeh-Erinnerung: neutraler Text (keine Linie, kein Ziel auf dem Sperrbildschirm)
self.addEventListener("push", (e) => {
  let d = { titel: "Nahverkehr-Radar", text: "Zeit zum Losgehen.", url: "/?begleitung=1", tag: "wache" };
  try { d = { ...d, ...e.data.json() }; } catch { /* Standardtext */ }
  e.waitUntil(self.registration.showNotification(d.titel, { body: d.text, tag: d.tag, data: { url: d.url }, icon: "/icon-192.png", badge: "/icon-192.png", requireInteraction: !d.leise, silent: Boolean(d.leise), renotify: !d.leise }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const ziel = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    const offen = cs.find((c) => new URL(c.url).origin === location.origin);
    return offen ? offen.focus().then((c) => c.navigate(ziel)) : self.clients.openWindow(ziel);
  }));
});
