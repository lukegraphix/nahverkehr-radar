// E2E Begleitung wie auf dem iPhone: Display gesperrt, App während der Fahrt neu geöffnet, Position springt.
// Aufruf: docker run --rm --network host -v <repo>:/w -w /w mcr.microsoft.com/playwright:v1.65.2-noble \
//   node tests/begleitung/e2e.cjs http://127.0.0.1:4300 [bilder-ordner]
const { webkit, chromium, devices } = require("playwright");
const [basis = "http://127.0.0.1:4300", bilder] = process.argv.slice(2);
let fehler = 0;
const pruefe = (n, ok, mehr = "") => { console.log(`${ok ? "✓" : "✗"} ${n}${ok ? "" : ` ${mehr}`}`); if (!ok) fehler++; };
// Polyline (Präzision 6) für eine gerade Strecke
function poly(pkt) { let a = 0, o = 0, s = ""; const e = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } s += String.fromCharCode(v + 63); };
  for (const [lon, lat] of pkt) { const la = Math.round(lat * 1e6), lo = Math.round(lon * 1e6); e(la - a); e(lo - o); a = la; o = lo; } return s; }
const A = [12.0, 51.2], B = [12.2, 51.28], C = [12.26, 51.3];
const zwischen = (f) => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
(async () => {
  for (const [name, motor] of [["iPhone (WebKit)", webkit], ["Chromium", chromium]]) {
    const b = await motor.launch(); const { defaultBrowserType, ...geraet } = devices["iPhone 13"];
    const ctx = await b.newContext({ ...geraet, locale: "de-DE", timezoneId: "Europe/Berlin", serviceWorkers: "block" });
    const t0 = Date.now(); const iso = (min) => new Date(t0 + min * 60_000).toISOString(); const z = (min) => ({ geplant: iso(min), erwartet: null, typ: "soll", quelle: "fahrplan", beobachtetUm: null, gueltigBis: null });
    const halt = (n, p, min) => ({ haltId: `h-${n}`, name: n, lon: p[0], lat: p[1], steig: null, zeit: z(min) });
    const fahrt = (linie, vm, x, y, p, q) => ({ art: "fahrt", fahrtId: `f-${linie}`, linie, verkehrsmittel: vm, richtung: y.name, betreiber: "Test", einstieg: x, ausstieg: y, zwischenhalte: [], ausfall: false, verlauf: { polyline: poly([p, q]), praezision: 6, herkunft: "geroutet" } });
    const reise = { id: "e2e", start: iso(-16), ende: iso(20), dauerMin: 36, umstiege: 1, fussMin: 0, bewertung: "sicher", umstiegsbewertung: [],
      abschnitte: [fahrt("S6", "s_bahn", halt("Altstadt", A, -16), halt("Neustadt", B, 5), A, B), fahrt("65", "bus", halt("Neustadt Bus", B, 14), halt("Ziel", C, 20), B, C)] };
    await ctx.route("**/api/reisen/live", (r) => r.fulfill({ json: { reise, aktualisiert: false } }));
    await ctx.addInitScript(({ reise, basis }) => {
      if (!localStorage.getItem("e2e")) {
        localStorage.setItem("e2e", "1"); localStorage.setItem("radar.einfuehrung", "1"); localStorage.setItem("radar.app.spaeter", String(Date.now()));
        localStorage.setItem("radar.begleitung", JSON.stringify(reise));
        localStorage.setItem("radar.fahrten", JSON.stringify([{ id: reise.id, reise, suche: null, angelegt: Date.now(), begleitet: true, wache: null, liveAn: false }]));
        // Stand nach dem Einstieg, mit der alten Sperre aus v0.4.1
        localStorage.setItem("radar.abschluesse", JSON.stringify({ e2e: { reiseId: "e2e", ziel: { orte: [], ankunftFahrtMs: Date.now() + 20 * 60000 }, halt: { name: "Ziel", lat: 0, lon: 0 }, farbe: "#000", bestaetigt: [], ausgestempelt: [], verdacht: true, status: "offen", gefeiert: false, startBeleg: Date.now() - 16 * 60000 } }));
      }
      sessionStorage.setItem("radar.app.gefragt", "1");
      const hoerer = new Map(); let n = 0;
      const pos = (p) => ({ coords: { longitude: p.lon, latitude: p.lat, accuracy: p.acc, altitude: null, heading: null, speed: null, altitudeAccuracy: null }, timestamp: Date.now() - (p.alt || 0) });
      window.__gps = (p) => { window.__letzte = p; for (const f of hoerer.values()) f(pos(p)); };
      Object.defineProperty(navigator, "geolocation", { configurable: true, value: { watchPosition: (f) => { hoerer.set(++n, f); return n; }, clearWatch: (i) => hoerer.delete(i), getCurrentPosition: (f) => { if (window.__letzte) f(pos(window.__letzte)); } } });
      let sicht = "visible"; Object.defineProperty(document, "visibilityState", { configurable: true, get: () => sicht });
      window.__sicht = (s) => { sicht = s; document.dispatchEvent(new Event("visibilitychange")); };
    }, { reise, basis });
    const p = await ctx.newPage(); const seiten = []; // WebKit meldet beim Neuladen abgebrochene Abfragen als „access control checks“ – kein Fehler der App
    p.on("pageerror", (e) => { if (!/due to access control checks/.test(e.message)) seiten.push(e.message); });
    await p.goto(basis, { waitUntil: "domcontentloaded" });
    await p.locator(".nav-begleitung").waitFor({ timeout: 20_000 });
    const gps = (f, acc, alt = 0) => { const [lon, lat] = zwischen(f); return p.evaluate((x) => window.__gps(x), { lon, lat, acc, alt }); };
    // Öffnen: alte Position am Start, grobe Funkzelle, dann echte Position 12 km weiter
    await gps(0, 30, 15 * 60_000); await gps(0.1, 1800); await gps(0.75, 40);
    await p.locator(".checkin-karte").waitFor({ timeout: 15_000 });
    pruefe(`${name}: „Alles gut?“ erscheint direkt nach dem Öffnen`, true);
    pruefe(`${name}: keine Fälschungs-Meldung`, !/unmöglich weit|Fälschung/.test(await p.locator("body").innerText()));
    const st = () => p.evaluate(() => JSON.parse(localStorage.getItem("radar.spiel") || "{}"));
    pruefe(`${name}: Einstieg gewertet trotz alter Sperre`, (await st()).belohnt?.includes("e2e|0"), JSON.stringify((await st()).belohnt));
    const karte = await p.locator(".checkin-karte").boundingBox(), leiste = await p.locator(".navigation").boundingBox(), breite = p.viewportSize().width;
    pruefe(`${name}: Karte vollständig sichtbar über der Tab-Leiste`, karte.x >= 0 && karte.x + karte.width <= breite && karte.y >= 0 && karte.y + karte.height <= leiste.y + 1, JSON.stringify({ karte, leiste }));
    const tabs = await p.locator(".nav-tab").evaluateAll((l) => l.map((e) => { const t = e.querySelector(".nav-text"), r = document.createRange(); r.selectNodeContents(t); const b = r.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; }));
    pruefe(`${name}: alle Tab-Namen im Bild und ohne Überlappung`, tabs.every(([l, r], i) => l >= 0 && r <= breite && (i === 0 || l >= tabs[i - 1][1])), JSON.stringify(tabs));
    const minuten = Number(await p.locator(".live-zeit strong").innerText().catch(() => "NaN"));
    pruefe(`${name}: Restzeit zählt bis zur Ankunft`, minuten === 5 || minuten === 4, String(minuten));
    if (bilder) await p.screenshot({ path: `${bilder}/begleitung-${motor.name()}.png` });
    // Frage überlebt Sperren und kompletten Neustart
    await p.evaluate(() => { window.__sicht("hidden"); window.__sicht("visible"); });
    pruefe(`${name}: Frage bleibt nach Sperren stehen`, await p.locator(".checkin-karte").isVisible());
    await p.reload({ waitUntil: "domcontentloaded" }); await p.locator(".nav-begleitung").waitFor(); await gps(0.78, 40);
    await p.locator(".checkin-karte").waitFor({ timeout: 15_000 });
    pruefe(`${name}: Frage kommt nach Neustart der App wieder`, true);
    await p.getByRole("button", { name: /Verspätet/ }).click(); await p.getByRole("button", { name: "etwa 5 min" }).click();
    pruefe(`${name}: Antwort „Verspätet, 5 min“ schließt die Frage und bringt Funken`, !(await p.locator(".checkin-karte").count()) && Object.values((await st()).checkins || {}).includes(1));
    await p.reload({ waitUntil: "domcontentloaded" }); await p.locator(".nav-begleitung").waitFor(); await gps(0.8, 40); await p.waitForTimeout(6500);
    pruefe(`${name}: nach der Antwort keine sofortige Wiederholung`, !(await p.locator(".checkin-karte").count()));
    pruefe(`${name}: keine Seitenfehler`, !seiten.length, seiten.join(" | "));
    await b.close();
  }
  console.log(fehler ? `${fehler} Prüfungen fehlgeschlagen` : "Alle Prüfungen bestanden"); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error("FEHLER", e.message.slice(0, 600)); process.exit(1); });
