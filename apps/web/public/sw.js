// Nahverkehr-Radar Service Worker: nur App-Shell offline. Keine personenbezogenen
// oder ortsbezogenen Antworten (/api, /tiles) im Cache.
// Online greift der Service Worker nicht ein – der Browser lädt alles selbst. So kann ein blockierter oder fehlerhafter
// Abruf aus dem Service Worker (Datenschutz-Erweiterungen, Browser-Eigenheiten) die App nie mehr festhalten.
// Offline liefert er die zuletzt gespeicherte Shell. Die Seite selbst füllt den Speicher nach dem Laden (main.tsx).
const CACHE = "radar-shell-v27";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/icon.svg", "/apple-touch-icon.png", "/icon-192.png", "/quellen.html", "/startwaechter.js"];

self.addEventListener("install", (e) => {
  // Einzeln und fehlertolerant: eine fehlgeschlagene Datei darf die Installation nicht verhindern
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => {
  // Seite meldet die aktuellen Shell-Dateien (Bundles mit Hash) – nur gleiche Herkunft, nur /assets und Shell
  if (!e.data || e.data.art !== "shell" || !Array.isArray(e.data.dateien)) return;
  const erlaubt = e.data.dateien.filter((u) => typeof u === "string" && (u.startsWith("/assets/") || SHELL.includes(u))).slice(0, 50);
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(erlaubt.map((u) => c.match(u).then((r) => r || c.add(u))))));
});
self.addEventListener("fetch", (e) => {
  if (navigator.onLine !== false) return; // online: nicht eingreifen
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/tiles/")) return; // nie aus dem Speicher
  if (url.pathname.startsWith("/roadmap/")) return; // offline: Browser-Fehlerseite statt App-Start (Roadmap-Seite wird nie gespeichert)
  if (e.request.mode === "navigate") { e.respondWith(caches.match("/index.html").then((r) => r || fetch(e.request))); return; }
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/glyphs/") || SHELL.includes(url.pathname)) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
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
