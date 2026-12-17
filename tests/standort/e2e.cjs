// E2E „Mein Standort“: Erfolg, Ablehnung, keine Rückmeldung und späte Antwort nach manueller Auswahl.
// Die Ortung wird im Browser ersetzt (kein echtes GPS), damit jeder Fall gezielt ausgelöst werden kann.
// Aufruf: docker run --rm --network host -v <repo>:/w -w /w mcr.microsoft.com/playwright:v1.65.2-noble \
//   node tests/standort/e2e.cjs http://127.0.0.1:4300
// Prüft je Gerät (Desktop Chromium/Firefox, iPhone WebKit, Android Chromium):
// – Erfolg setzt den Standort; Ablehnung beendet die Ladeanzeige sofort mit „Standort nicht freigegeben“, danach
//   Kartenpunkt und Suche ohne Neuladen und ohne erneute Standortabfrage;
// – ohne Rückmeldung nach 5 s nur der neutrale Hinweis (keine Ablehnung), Hilfe erreichbar, kein zweiter Aufruf;
// – eine späte Antwort überschreibt weder Kartenpunkt noch Suche.
const pw = require("playwright");
const [basis = "http://127.0.0.1:4300"] = process.argv.slice(2);
const GERAETE = [
  ["Desktop Chrome", "chromium", { viewport: { width: 1366, height: 900 } }],
  ["Desktop Firefox", "firefox", { viewport: { width: 1366, height: 900 } }],
  ["iPhone", "webkit", pw.devices["iPhone 15"]],
  ["Android", "chromium", pw.devices["Pixel 7"]],
];
const WARTET = "Der Browser hat noch keinen Standort geliefert. Du kannst eine Haltestelle suchen oder einen Punkt auf der Karte wählen.";
let fehler = 0;
const pruefe = (geraet, name, ok, info = "") => { console.log(`${ok ? "✓" : "✗"} ${geraet}: ${name}${info ? ` – ${info}` : ""}`); if (!ok) fehler++; };

function geoErsetzen() {
  localStorage.setItem("radar.einfuehrung", "1"); localStorage.setItem("radar.app.spaeter", String(Date.now())); sessionStorage.setItem("radar.app.gefragt", "1");
  const geo = { aufrufe: 0, offen: [] };
  window.__geo = geo;
  const fake = { getCurrentPosition(ok, err) { geo.aufrufe++; geo.offen.push({ ok, err }); }, watchPosition() { return 1; }, clearWatch() {} };
  Object.defineProperty(Navigator.prototype, "geolocation", { get: () => fake, configurable: true });
  window.__geoAntwort = (lat, lon) => geo.offen.shift().ok({ coords: { latitude: lat, longitude: lon, accuracy: 20, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() });
  window.__geoAblehnen = () => geo.offen.shift().err({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: "User denied" });
}

async function neueSeite(b, geraet, pfad = "") {
  const ctx = await b.newContext({ ...geraet, locale: "de-DE" });
  await ctx.addInitScript(geoErsetzen);
  const p = await ctx.newPage();
  p.seitenfehler = []; p.on("pageerror", (e) => p.seitenfehler.push(String(e).slice(0, 120)));
  await p.goto(basis + pfad, { waitUntil: "domcontentloaded" });
  await p.locator(".standort-fab").waitFor();
  // Ohne WebGL (z. B. Firefox headless) gibt es keine Karte – dann entfallen nur die Kartentipp-Prüfungen
  p.karte = await p.locator(".maplibregl-canvas").waitFor({ timeout: 10000 }).then(() => true, () => false);
  return { ctx, p };
}
const hinweis = (p) => p.locator("p.hinweis.info[role=status]").first().innerText({ timeout: 1000 }).catch(() => "");
const aufrufe = (p) => p.evaluate(() => window.__geo.aufrufe);
const hatPunkt = (p) => p.locator('section[aria-label="Abfahrtsliste"]').isVisible();
const gpsAktiv = (p) => p.locator(".standort-fab.aktiv").count().then((n) => n > 0);
// Kartenpunkt antippen: freie Stelle auf der Karte (nicht von Panel oder Knöpfen verdeckt)
async function karteTippen(p) {
  const ziel = await p.evaluate(() => {
    for (const fy of [0.3, 0.4, 0.25, 0.5, 0.2]) for (const fx of [0.75, 0.6, 0.5, 0.4]) {
      const x = Math.round(innerWidth * fx), y = Math.round(innerHeight * fy);
      if (document.elementFromPoint(x, y)?.classList.contains("maplibregl-canvas")) return { x, y };
    }
    return null;
  });
  if (!ziel) return false;
  await p.mouse.click(ziel.x, ziel.y);
  return true;
}
async function dialogZu(p) { await p.waitForTimeout(600); const zu = p.locator(".ai-fenster .ef-zu"); if (await zu.isVisible().catch(() => false)) await zu.click(); }

(async () => {
  for (const [name, engine, geraet] of GERAETE) {
    const b = await pw[engine].launch();
    const opts = geraet;

    // 1) Erfolg (frisch geöffnet, Panel zu: Standort muss nach dem Laden der Abfahrten im freien Kartenfeld liegen)
    { const { ctx, p } = await neueSeite(b, opts, "/?debug");
      await p.locator(".standort-fab").click();
      pruefe(name, "Erfolg: Ladeanzeige während der Ortung", (await hinweis(p)).includes("Standort wird bestimmt"));
      await p.evaluate(() => window.__geoAntwort(52.5208, 13.4094));
      await p.waitForTimeout(300);
      pruefe(name, "Erfolg: Standort gesetzt, Hinweis weg", await gpsAktiv(p) && await hatPunkt(p) && !(await hinweis(p)).includes("Standort wird bestimmt"));
      if (p.karte) {
        await p.locator('section[aria-label="Abfahrtsliste"] li, section[aria-label="Abfahrtsliste"] .leer').first().waitFor({ timeout: 15000 }).catch(() => {});
        await p.waitForTimeout(2000);
        const lage = await p.evaluate(() => {
          const m = window.__radarKarte; const xy = m.project([13.4094, 52.5208]);
          const k = m.getContainer().getBoundingClientRect(); const y = k.top + xy.y, x = k.left + xy.x;
          const panel = document.querySelector(".panel").getBoundingClientRect(); const oben = document.querySelector(".oben").getBoundingClientRect();
          const schmal = innerWidth < 768;
          const frei = schmal ? y > oben.bottom && y < panel.top - 8 : x > panel.right + 8 && y > oben.bottom;
          return { frei, txt: `${Math.round(x)},${Math.round(y)} Panel ${Math.round(panel.top)}–${Math.round(panel.bottom)} rechts ${Math.round(panel.right)}` };
        });
        pruefe(name, "Erfolg: Standort sichtbar im freien Kartenfeld (nicht unter dem Panel)", lage.frei, lage.txt);
      }
      await p.waitForTimeout(5200);
      pruefe(name, "Erfolg: kein Warte-Hinweis danach", !(await hinweis(p)).includes(WARTET));
      pruefe(name, "Erfolg: keine Seitenfehler", p.seitenfehler.length === 0, p.seitenfehler.join("; "));
      await ctx.close(); }

    // 2) Ablehnung (Safari-Dialog „Nicht erlauben“)
    { const { ctx, p } = await neueSeite(b, opts);
      await p.locator(".standort-fab").click();
      await p.evaluate(() => window.__geoAblehnen());
      await p.waitForTimeout(200);
      const h = await hinweis(p);
      pruefe(name, "Ablehnung: sofort „Standort nicht freigegeben“, Ladeanzeige weg", h.includes("Standort nicht freigegeben") && !h.includes("wird bestimmt"), h);
      await dialogZu(p);
      if (p.karte) pruefe(name, "Ablehnung: Kartenpunkt wählbar ohne Neuladen", await karteTippen(p) && await p.locator('section[aria-label="Abfahrtsliste"]').waitFor({ timeout: 3000 }).then(() => true, () => false));
      else console.log(`– ${name}: Kartentipp übersprungen (keine Karte ohne WebGL)`);
      await p.getByRole("button", { name: /Wohin\?/ }).click();
      const suche = p.locator('input[type="search"], input[placeholder*="Ziel"], input').first();
      pruefe(name, "Ablehnung: Suche erreichbar", await suche.isVisible().catch(() => false));
      await p.waitForTimeout(6000);
      pruefe(name, "Ablehnung: keine erneute Standortabfrage", (await aufrufe(p)) === 1, String(await aufrufe(p)));
      await ctx.close(); }

    // 3) Keine Rückmeldung
    { const { ctx, p } = await neueSeite(b, opts);
      await p.locator(".standort-fab").click();
      await p.waitForTimeout(1000);
      pruefe(name, "Keine Rückmeldung: Karte bleibt bedienbar (Suche sichtbar)", await p.getByRole("button", { name: /Wohin\?/ }).isVisible());
      await p.waitForTimeout(4500);
      const h = await hinweis(p);
      pruefe(name, "Keine Rückmeldung: nach 5 s neutraler Hinweis", h.includes(WARTET), h);
      pruefe(name, "Keine Rückmeldung: keine Ablehnungsmeldung", !(await p.locator("body").innerText()).includes("nicht freigegeben"));
      await p.locator(".standort-fab").click();
      await p.waitForTimeout(300);
      pruefe(name, "Keine Rückmeldung: erneutes Tippen startet keine zweite Anfrage", (await aufrufe(p)) === 1, String(await aufrufe(p)));
      const hilfe = p.getByRole("button", { name: /So klappt/ });
      pruefe(name, "Keine Rückmeldung: GPS-Hilfe erreichbar", await hilfe.isVisible());
      await hilfe.click();
      const titel = await p.locator("#ai-titel").innerText().catch(() => "");
      pruefe(name, "Keine Rückmeldung: Hilfe nennt keine Ablehnung", titel === "Noch kein Standort", titel);
      pruefe(name, "Keine Rückmeldung: Hilfe bietet „Neu laden“", await p.getByRole("button", { name: "Neu laden" }).isVisible());
      await dialogZu(p);
      // Antwort kommt doch noch, ohne manuelle Auswahl: wird übernommen
      await p.evaluate(() => window.__geoAntwort(52.5208, 13.4094));
      await p.waitForTimeout(300);
      pruefe(name, "Keine Rückmeldung: späte Antwort ohne Auswahl wird übernommen", await gpsAktiv(p) && !(await hinweis(p)).includes(WARTET));
      await ctx.close(); }

    // 4) Späte Antwort nach manueller Auswahl (Kartenpunkt)
    { const { ctx, p } = await neueSeite(b, opts);
      if (!p.karte) { console.log(`– ${name}: späte Antwort nach Kartenpunkt übersprungen (keine Karte ohne WebGL)`); await ctx.close(); } else {
      await p.locator(".standort-fab").click();
      await p.waitForTimeout(5500);
      await dialogZu(p);
      const getippt = await karteTippen(p);
      await p.waitForTimeout(300);
      pruefe(name, "Spät/Karte: Kartenpunkt gesetzt", getippt && await hatPunkt(p) && !(await gpsAktiv(p)));
      await p.evaluate(() => window.__geoAntwort(48.1372, 11.5756));
      await p.waitForTimeout(500);
      pruefe(name, "Spät/Karte: späte Antwort überschreibt Kartenpunkt nicht", !(await gpsAktiv(p)) && await hatPunkt(p));
      pruefe(name, "Spät/Karte: kein Warte-Hinweis mehr", !(await hinweis(p)).includes(WARTET));
      await ctx.close(); } }

    // 5) Späte Antwort nach Suche
    { const { ctx, p } = await neueSeite(b, opts);
      await p.locator(".standort-fab").click();
      await p.waitForTimeout(1000);
      await p.getByRole("button", { name: /Wohin\?/ }).click();
      await p.waitForTimeout(300);
      const vorher = await p.locator(".app").getAttribute("class");
      await p.evaluate(() => window.__geoAntwort(48.1372, 11.5756));
      await p.waitForTimeout(500);
      const nachher = await p.locator(".app").getAttribute("class");
      pruefe(name, "Spät/Suche: Suche bleibt offen, kein Wechsel zum Radar", vorher.includes("modus-planen") && nachher.includes("modus-planen") && !(await gpsAktiv(p)), nachher);
      pruefe(name, "Spät/Suche: keine Seitenfehler", p.seitenfehler.length === 0, p.seitenfehler.join("; "));
      await ctx.close(); }

    await b.close();
  }
  console.log(fehler ? `${fehler} Prüfung(en) fehlgeschlagen` : "Alle Prüfungen bestanden");
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
