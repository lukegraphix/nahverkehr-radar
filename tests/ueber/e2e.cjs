// E2E „Über / Selbst hosten“: Versionsanzeige und Projektlinks auf Desktop, iPhone und iPad.
// Aufruf: docker run --rm --network host -v <repo>:/w -w /w mcr.microsoft.com/playwright:v1.65.2-noble \
//   node tests/ueber/e2e.cjs http://127.0.0.1:4300 [erwartete-version] [bilder-ordner]
// Prüft: Roadmap-Link, -Seite und -PDF, Version sichtbar und gleich der package.json, Quellcode-Link zeigt auf Tag oder Revision dieser Version,
// „Was ist neu?“, „Selbst hosten“, Issue-Vorlagen, Quellen und Lizenzen, Rechtslinks aus /api/instanz, keine Seitenfehler.
const pw = require("playwright");
const fs = require("fs");
const path = require("path");
const [basis = "http://127.0.0.1:4300", erwartet, bilder] = process.argv.slice(2);
const version = erwartet || JSON.parse(fs.readFileSync(path.join(__dirname, "../../package.json"), "utf8")).version;
const GERAETE = [
  ["Desktop", "chromium", { viewport: { width: 1366, height: 900 } }],
  ["iPhone", "webkit", pw.devices["iPhone 15"]],
  ["iPad", "webkit", pw.devices["iPad (gen 7)"]],
];
let fehler = 0;
const pruefe = (geraet, name, ok, info = "") => { console.log(`${ok ? "✓" : "✗"} ${geraet}: ${name}${info ? ` – ${info}` : ""}`); if (!ok) fehler++; };

(async () => {
  const instanz = await (await fetch(`${basis}/api/instanz`)).json();
  for (const [name, engine, geraet] of GERAETE) {
    const b = await pw[engine].launch();
    const ctx = await b.newContext({ ...geraet, locale: "de-DE" });
    await ctx.addInitScript(() => { localStorage.setItem("radar.einfuehrung", "1"); localStorage.setItem("radar.app.spaeter", String(Date.now())); sessionStorage.setItem("radar.app.gefragt", "1"); });
    const p = await ctx.newPage();
    const seitenfehler = []; p.on("pageerror", (e) => seitenfehler.push(String(e).slice(0, 120)));
    let roadmapVorab = 0; p.on("request", (r) => { if (r.url().includes("/roadmap/")) roadmapVorab++; });
    await p.goto(basis, { waitUntil: "domcontentloaded" });
    await p.getByRole("button", { name: /Einstellungen/ }).first().click();
    // Einstellungen als Startliste mit Unterseiten: Hilfe & Feedback, Datenschutz, Über die App
    const unterseite = p.locator(".einst-unterseite");
    const oeffnen = async (t) => { if (await unterseite.count()) await unterseite.locator(".zurueck").click(); await p.locator(".einst-menue-zeile", { hasText: t }).click(); };
    const linkIn = (t) => unterseite.getByRole("link", { name: t }).getAttribute("href").catch(() => null);
    await oeffnen("Hilfe & Feedback");
    const fehlerHref = await linkIn(/Fehler auf GitHub melden/), vorschlagHref = await linkIn(/Verbesserung vorschlagen/);
    await oeffnen("Datenschutz");
    const impressumHref = await linkIn(/Impressum/);
    await oeffnen("Über die App");
    const gruppe = unterseite;
    const text = await gruppe.locator(".app-version").innerText();
    pruefe(name, "Version sichtbar", text.includes(`Version ${version}`), text);
    const revision = (/·\s*([0-9a-f]{7})/.exec(text) || [])[1] || null;
    const href = async (t) => gruppe.getByRole("link", { name: t }).getAttribute("href").catch(() => null);
    const quellcode = await href(/Quellcode/);
    const ref = revision ? new RegExp(`/tree/${revision}[0-9a-f]*$`) : new RegExp(`/tree/v${version.replace(/\./g, "\\.")}$`);
    pruefe(name, "Quellcode-Link auf diese Version", Boolean(quellcode && quellcode.startsWith(instanz.quellcode.replace(/\/$/, "")) && ref.test(quellcode)), quellcode);
    pruefe(name, "Was ist neu?", /\/blob\/[^/]+\/CHANGELOG\.md$/.test((await href(/Was ist neu/)) || ""));
    pruefe(name, "Selbst hosten", /\/blob\/[^/]+\/docs\/installation\.md$/.test((await href(/Selbst hosten/)) || ""));
    pruefe(name, "Fehler melden", (fehlerHref || "").endsWith("/issues/new?template=fehler.yml"));
    pruefe(name, "Verbesserung vorschlagen", (vorschlagHref || "").endsWith("/issues/new?template=verbesserung.yml"));
    pruefe(name, "Quellen und Lizenzen", (await href(/Quellen und Lizenzen/)) === "/quellen.html");
    pruefe(name, "Projekt unterstützen nur mit SPENDEN_URL", (await href(/Projekt unterstützen/)) === (instanz.spenden || null));
    pruefe(name, "Impressum nur mit IMPRESSUM_URL", impressumHref === (instanz.impressum || null));
    const roadmap = gruppe.getByRole("link", { name: /Roadmap & Ausblick/ });
    pruefe(name, "Roadmap-Link relativ, gleicher Tab", (await roadmap.getAttribute("href")) === "/roadmap/" && (await roadmap.getAttribute("target")) === null);
    pruefe(name, "Roadmap nicht vorab geladen", roadmapVorab === 0, String(roadmapVorab));
    const box = await gruppe.boundingBox(); const breite = await p.evaluate(() => innerWidth);
    pruefe(name, "nichts ragt seitlich heraus", Boolean(box && box.x >= 0 && box.x + box.width <= breite + 1), box ? `${Math.round(box.x)}+${Math.round(box.width)} / ${breite}` : "");
    if (bilder) { await gruppe.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(bilder, `ueber-${name}.png`) }); }
    const quellen = await ctx.request.get(`${basis}/quellen.html`);
    pruefe(name, "/quellen.html erreichbar", quellen.ok());
    const pdf = await ctx.request.get(`${basis}/roadmap/roadmap.pdf`);
    const rp = await ctx.newPage();
    const antwort = await rp.goto(`${basis}/roadmap`, { waitUntil: "load" });
    pruefe(name, "Roadmap-Seite erreichbar (auch ohne Schrägstrich)", Boolean(antwort && antwort.ok()) && new URL(rp.url()).pathname === "/roadmap/" && await rp.getByRole("heading", { level: 1 }).isVisible());
    const rb = await rp.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.querySelector(".titelbild")?.naturalWidth || 0]);
    pruefe(name, "Roadmap-Seite: Titelbild geladen, nichts ragt heraus", rb[2] > 0 && rb[0] <= rb[1] + 1, rb.join("/"));
    pruefe(name, "Roadmap-Seite: PDF-Link relativ", (await rp.getByRole("link", { name: /PDF/ }).getAttribute("href")) === "roadmap.pdf");
    if (bilder) await rp.screenshot({ path: path.join(bilder, `roadmap-${name}.png`), fullPage: true });
    await rp.getByRole("link", { name: /Zurück zum Radar/ }).click(); await rp.waitForURL(`${basis}/`);
    pruefe(name, "Roadmap-Seite: zurück zur App", new URL(rp.url()).pathname === "/");
    await rp.close();
    pruefe(name, "Roadmap-PDF als PDF ausgeliefert", pdf.ok() && /^application\/pdf/.test(pdf.headers()["content-type"] || "") && (await pdf.body()).subarray(0, 5).toString() === "%PDF-");
    pruefe(name, "keine Seitenfehler", seitenfehler.length === 0, seitenfehler.join(" | "));
    await b.close();
  }
  console.log(fehler ? `${fehler} Prüfung(en) fehlgeschlagen` : "Alle Prüfungen bestanden");
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
