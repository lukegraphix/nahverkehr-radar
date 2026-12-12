/* Startwächter (0063): bewusst altes JavaScript, läuft vor der App in jedem Browser.
 * Startet die App nicht (zu alter Browser, Fehler vor dem ersten Zeichnen, blockiertes Skript), erscheint nach 12 s
 * statt des endlosen „lädt …“ eine Hilfe mit Fehlertext, Neu laden und App zurücksetzen. Keine Daten verlassen das Gerät. */
(function () {
  var fehler = [];
  function merken(t) { if (fehler.length < 5) fehler.push(String(t).slice(0, 300)); }
  window.addEventListener("error", function (e) { merken((e && (e.message || (e.target && e.target.src && ("Datei nicht geladen: " + e.target.src)))) || "Fehler"); }, true);
  window.addEventListener("unhandledrejection", function (e) { merken("Promise: " + (e && e.reason && (e.reason.message || e.reason))); });
  var modulOk = "noModule" in document.createElement("script");
  function zeigen() {
    if (window.__radarGestartet) return;
    var root = document.getElementById("root");
    if (!root) return;
    var w = document.createElement("div");
    w.setAttribute("role", "alert");
    w.style.cssText = "font:16px system-ui,sans-serif;max-width:32rem;margin:15vh auto 0;padding:1.25rem;border-radius:16px;background:#fff;color:#0f172a;box-shadow:0 6px 24px rgba(15,23,42,.18)";
    var t = "<h1 style='font-size:1.3rem;margin:0 0 .5rem'>Nahverkehr-Radar startet nicht</h1>" +
      "<p>" + (modulOk ? "Beim Start ist ein Fehler aufgetreten." : "Dieser Browser ist zu alt für die App. Bitte aktualisieren oder einen anderen Browser verwenden.") + "</p>" +
      (fehler.length ? "<p style='font:13px ui-monospace,monospace;background:#f1f5f9;padding:.5rem;border-radius:8px;white-space:pre-wrap;word-break:break-word'></p>" : "") +
      "<p style='font-size:13px;color:#64748b'></p>" +
      "<p><button id='sw-neu' style='font:inherit;padding:.6rem 1rem;border-radius:10px;border:0;background:#2563eb;color:#fff;margin:0 .5rem .5rem 0'>Neu laden</button>" +
      "<button id='sw-reset' style='font:inherit;padding:.6rem 1rem;border-radius:10px;border:1.5px solid #cbd5e1;background:#fff'>App zurücksetzen</button></p>" +
      "<p style='font-size:13px;color:#64748b'>„App zurücksetzen“ löscht den Zwischenspeicher und die auf diesem Gerät gespeicherten App-Daten (Fahrten, Spielstand). Mit dem Konto gesicherte Daten bleiben im Konto.</p>";
    w.innerHTML = t;
    var ps = w.getElementsByTagName("p");
    if (fehler.length) ps[1].textContent = fehler.join("\n");
    ps[fehler.length ? 2 : 1].textContent = "Browser: " + navigator.userAgent;
    root.innerHTML = ""; root.appendChild(w);
    document.getElementById("sw-neu").onclick = function () { location.reload(); };
    document.getElementById("sw-reset").onclick = function () {
      if (!confirm("App-Daten auf diesem Gerät löschen und neu laden?")) return;
      try { localStorage.clear(); sessionStorage.clear(); } catch (x) {}
      var fertig = function () { location.reload(); };
      try {
        var a = navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }) : Promise.resolve();
        var b = window.caches ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : Promise.resolve();
        Promise.all([a, b]).then(fertig, fertig);
      } catch (x) { fertig(); }
    };
  }
  setTimeout(zeigen, 12000);
  window.__radarStartHilfe = zeigen;
})();
