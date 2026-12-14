// E2E der Installationsseite /installieren/. Läuft gegen eine gebaute Instanz (Fastify) oder den Vite-Server.
// Aufruf: docker run --rm --network host -v <repo>:/w -w /w mcr.microsoft.com/playwright:v1.65.2-noble \
//   node tests/installieren/e2e.cjs http://127.0.0.1:4300 [bilder-ordner]
// Prüft je Gerät: Plattform-Vorauswahl, Bilder/Schriften, Videos stumm, QR-Ziel (nur Rechner), Rechtslinks aus /api/instanz,
// Tastatur, Installation angenommen/abgebrochen/ohne Systemdialog, keine Berechtigungsabfrage, Weiterleitung, Karte unter /.
const pw = require('playwright');
const path = require('path');
const fs = require('fs');
const B = process.argv[2] || 'http://127.0.0.1:4300';
const BILDER = process.argv[3] || null;
if (BILDER) fs.mkdirSync(BILDER, { recursive: true });
const qrcode = require(path.resolve('node_modules/qrcode-generator'));
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
let fehler = 0;
const pruefe = (ok, text) => { console.log(`${ok ? '✓' : '✗'} ${text}`); if (!ok) fehler++; };

// Berechtigungen zählen: die Seite darf nie von sich aus Standort, Mitteilungen, Kamera o. Ä. anfragen
const WAECHTER = () => {
  window.__abfragen = [];
  const merke = (n) => () => { window.__abfragen.push(n); return Promise.reject(new Error('blockiert')); };
  if (navigator.geolocation) { navigator.geolocation.getCurrentPosition = () => window.__abfragen.push('geo'); navigator.geolocation.watchPosition = () => { window.__abfragen.push('geo'); return 0; }; }
  if (window.Notification) Notification.requestPermission = merke('mitteilung');
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = merke('kamera');
};
// Simulierter Installationsdialog (beforeinstallprompt) mit vorgegebener Antwort
const DIALOG = (antwort) => {
  window.__prompt = 0;
  addEventListener('load', () => setTimeout(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.__prompt++; return Promise.resolve(); };
    e.userChoice = Promise.resolve({ outcome: antwort, platform: 'web' });
    dispatchEvent(e);
  }, 50));
};

const GERAETE = [
  ['iPhone', 'webkit', pw.devices['iPhone 15'], 'ios'],
  ['iPad', 'webkit', pw.devices['iPad Pro 11'], 'ios'],
  ['Android', 'chromium', pw.devices['Pixel 7'], 'android'],
  ['Rechner Chromium', 'chromium', { viewport: { width: 1440, height: 900 } }, 'desktop'],
  ['Rechner Firefox', 'firefox', { viewport: { width: 1280, height: 800 } }, 'desktop'],
  ['Schmal 320', 'chromium', { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, userAgent: pw.devices['Pixel 7'].userAgent }, 'android'],
];

async function seite(browser, opt, init = []) {
  const ctx = await browser.newContext({ ...opt, locale: 'de-DE' });
  await ctx.addInitScript(WAECHTER);
  for (const [f, a] of init) await ctx.addInitScript(f, a);
  const p = await ctx.newPage(); p.__fehler = [];
  p.on('pageerror', (e) => p.__fehler.push(String(e).slice(0, 140)));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_ABORTED|Failed to load resource/.test(m.text())) p.__fehler.push(m.text().slice(0, 140)); });
  await p.route('**/api/instanz', (r) => r.fulfill({ json: { impressum: 'https://example.org/impressum', datenschutz: 'https://example.org/datenschutz', quellcode: 'https://example.org/code', spenden: 'javascript:alert(1)' } }));
  return { ctx, p };
}

(async () => {
  // 1) Wege: Weiterleitung ohne Schrägstrich, Karte unter /
  const r1 = await fetch(`${B}/installieren`, { redirect: 'manual' });
  pruefe([301, 302, 308].includes(r1.status) && r1.headers.get('location')?.endsWith('/installieren/'), `/installieren leitet auf /installieren/ weiter (${r1.status})`);
  const karte = await (await fetch(`${B}/`)).text();
  pruefe(/<title>Nahverkehr-Radar<\/title>/.test(karte) && !karte.includes('kostenlos auf dein Handy'), '/ liefert weiterhin die Karte');
  const mani = await (await fetch(`${B}/manifest.webmanifest`)).json();
  pruefe(mani.start_url === '/', `Manifest-Startadresse bleibt / (${mani.start_url})`);

  // 2) Geräte
  for (const [name, engine, opt, os] of GERAETE) {
    const browser = await pw[engine].launch();
    const { ctx, p } = await seite(browser, opt);
    await p.goto(`${B}/installieren/`, { waitUntil: 'load' }); await warte(1200);
    const lage = await p.evaluate(() => ({
      gewaehlt: document.querySelector('[data-os][aria-pressed="true"]')?.dataset.os,
      sichtbar: [...document.querySelectorAll('#ios,#android,#desktop')].filter((a) => !a.hidden).map((a) => a.id),
      bilderKaputt: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.loading !== 'lazy').map((i) => i.src),
      ueberlauf: document.documentElement.scrollWidth - innerWidth,
      qr: !document.querySelector('.qr').hidden,
      video: (() => { const v = document.querySelector('video'); return { stumm: v.muted, auto: v.autoplay, inline: v.hasAttribute('playsinline') }; })(),
      links: Object.fromEntries(['impressum', 'datenschutz', 'quellcode', 'spenden'].map((k) => { const a = document.getElementById(k); return [k, a.hidden ? null : a.href]; })),
    }));
    pruefe(lage.gewaehlt === os && lage.sichtbar.join() === os, `${name}: Vorauswahl ${lage.gewaehlt}, sichtbar ${lage.sichtbar}`);
    pruefe(lage.bilderKaputt.length === 0, `${name}: alle geladenen Bilder vorhanden ${lage.bilderKaputt.join(' ')}`);
    pruefe(lage.ueberlauf <= 1, `${name}: kein waagerechter Überlauf (${lage.ueberlauf} px)`);
    pruefe(lage.qr === (os === 'desktop'), `${name}: QR-Code ${lage.qr ? 'sichtbar' : 'verborgen'}`);
    pruefe(lage.video.stumm && !lage.video.auto && lage.video.inline, `${name}: Video stumm, kein Autoplay, inline`);
    pruefe(lage.links.impressum === 'https://example.org/impressum' && lage.links.datenschutz === 'https://example.org/datenschutz' && lage.links.quellcode === 'https://example.org/code' && lage.links.spenden === null,
      `${name}: Rechtslinks aus /api/instanz, unsicherer Link verworfen`);
    const schriften = await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')); });
    pruefe(schriften.some((f) => /Manrope/i.test(f)) && schriften.some((f) => /^DM( Sans)?$/i.test(f)), `${name}: Schriften lokal geladen (${[...new Set(schriften)].join(', ')})`);
    if (BILDER) await p.screenshot({ path: `${BILDER}/${name.replace(/\W+/g, '-')}.png`, fullPage: true });

    // Videos: jede Aufnahme wählbar, bleibt stumm
    for (const clip of ['route', 'begleiten', 'melden', 'naehe']) {
      await p.click(`[data-clip="${clip}"]`); await warte(400);
      const v = await p.evaluate(() => { const v = document.querySelector('video'); return { src: v.currentSrc || v.src, stumm: v.muted, cap: document.getElementById('caption').textContent }; });
      pruefe(v.src.includes(`/anleitung/${clip}.`) && v.stumm, `${name}: Video ${clip} (${v.src.split('/').pop()}, stumm)`);
    }
    // Plattform umschalten
    for (const anderes of ['android', 'desktop', 'ios']) {
      await p.click(`[data-os="${anderes}"]`);
      const s = await p.evaluate(() => [...document.querySelectorAll('#ios,#android,#desktop')].filter((a) => !a.hidden).map((a) => a.id).join());
      if (s !== anderes) pruefe(false, `${name}: Umschalten auf ${anderes} zeigt ${s}`);
    }
    // QR-Ziel: Module im Canvas = QR der aktuellen Instanz
    if (os === 'desktop') {
      await p.click(`[data-os="desktop"]`);
      const ziel = new URL('/installieren/', B).href;
      const qr = qrcode(0, 'M'); qr.addData(ziel); qr.make();
      const n = qr.getModuleCount();
      const soll = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) soll.push(qr.isDark(y, x) ? 1 : 0);
      const ist = await p.evaluate((n) => { const c = document.querySelector('.qr canvas'); const g = c.getContext('2d'); const m = c.width / (n + 8); const a = [];
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = g.getImageData(Math.floor((x + 4.5) * m), Math.floor((y + 4.5) * m), 1, 1).data; a.push(d[0] < 128 ? 1 : 0); } return a; }, n);
      pruefe(ist.join('') === soll.join(''), `${name}: QR-Code führt auf ${ziel}`);
    }
    pruefe(p.__fehler.length === 0, `${name}: keine Seitenfehler ${p.__fehler.join(' | ')}`);
    const abfragen = await p.evaluate(() => window.__abfragen);
    pruefe(abfragen.length === 0, `${name}: keine Berechtigungsabfrage (${abfragen.join() || '–'})`);
    await ctx.close(); await browser.close();
  }

  // 3) Tastatur (Rechner): alle Bedienelemente erreichbar, Fokus sichtbar, Video- und OS-Knöpfe per Tastatur
  {
    const browser = await pw.chromium.launch();
    const { ctx, p } = await seite(browser, { viewport: { width: 1280, height: 860 } });
    await p.goto(`${B}/installieren/`); await warte(800);
    const besucht = new Set(); let ohneFokusRahmen = [];
    for (let i = 0; i < 40; i++) {
      await p.keyboard.press('Tab');
      const f = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body || e === document.documentElement) return null; const s = getComputedStyle(e);
        const r = e.tagName === 'VIDEO' ? getComputedStyle(e.closest('.phone') || e) : s; return { k: e.dataset.clip || e.dataset.os || e.id || e.className || e.tagName, rahmen: r.outlineStyle !== 'none' && parseFloat(r.outlineWidth) > 0 }; });
      if (!f) continue; besucht.add(f.k); if (!f.rahmen) ohneFokusRahmen.push(f.k);
    }
    pruefe(['route', 'android', 'desktop', 'naehe'].every((k) => besucht.has(k)), `Tastatur: Video- und Plattformknöpfe erreichbar (${besucht.size} Ziele)`);
    pruefe(ohneFokusRahmen.length === 0, `Tastatur: Fokus überall sichtbar ${ohneFokusRahmen.join(', ')}`);
    await p.focus('[data-os="android"]'); await p.keyboard.press('Enter');
    pruefe(await p.evaluate(() => !document.getElementById('android').hidden), 'Tastatur: Enter wählt Android');
    await p.focus('[data-clip="melden"]'); await p.keyboard.press(' ');
    pruefe(await p.evaluate(() => document.querySelector('video').src.includes('melden')), 'Tastatur: Leertaste wählt Video');
    await ctx.close(); await browser.close();
  }

  // 4) Installation: angenommen, abgebrochen, kein Systemdialog (Android Chrome)
  for (const [fall, antwort] of [['angenommen', 'accepted'], ['abgebrochen', 'dismissed'], ['ohne Systemdialog', null]]) {
    const browser = await pw.chromium.launch();
    const { ctx, p } = await seite(browser, pw.devices['Pixel 7'], antwort ? [[DIALOG, antwort]] : []);
    await p.goto(`${B}/installieren/`); await warte(800);
    const knopf = await p.evaluate(() => ({ text: document.querySelector('.install span').textContent, nativ: !document.getElementById('native').hidden }));
    if (antwort) {
      pruefe(knopf.text === 'Jetzt installieren' && knopf.nativ, `Installation ${fall}: Knopf „${knopf.text}“, eigener Installieren-Knopf sichtbar`);
      await p.click('.install'); await warte(500);
      const st = await p.evaluate(() => ({ text: document.getElementById('state').textContent, prompt: window.__prompt, fokus: document.activeElement?.id }));
      pruefe(st.prompt === 1, `Installation ${fall}: Systemdialog genau einmal nach Tippen`);
      pruefe(antwort === 'accepted' ? /Bestätigt/.test(st.text) : /später/.test(st.text), `Installation ${fall}: Meldung „${st.text}“`);
      pruefe(st.fokus === 'installation', `Installation ${fall}: Fokus springt zur Anleitung`);
    } else {
      pruefe(knopf.text === 'Kostenlos installieren' && !knopf.nativ, `Installation ${fall}: Knopf „${knopf.text}“, kein eigener Dialog`);
      await p.click('.install'); await warte(500);
      pruefe(await p.evaluate(() => location.hash === '#installation' && !document.getElementById('android').hidden), `Installation ${fall}: führt zur Menü-Anleitung`);
    }
    const prompt0 = await p.evaluate(() => window.__prompt ?? 0);
    if (antwort) pruefe(prompt0 === 1, `Installation ${fall}: kein Systemdialog ohne Tippen`);
    await ctx.close(); await browser.close();
  }

  // 5) Als App gestartet: Knopf führt zur Karte
  {
    const browser = await pw.chromium.launch();
    const { ctx, p } = await seite(browser, pw.devices['Pixel 7'], [[() => { const m = matchMedia; window.matchMedia = (q) => (q.includes('standalone') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : m(q)); }, null]]);
    await p.goto(`${B}/installieren/`); await warte(600);
    const k = await p.evaluate(() => ({ text: document.querySelector('.install span').textContent, href: document.querySelector('.install').getAttribute('href'), st: document.getElementById('state').textContent }));
    pruefe(k.text === 'Zur Karte' && k.href === '/' && /bereits als App/.test(k.st), `Als App: „${k.text}“ → ${k.href}`);
    await ctx.close(); await browser.close();
  }

  // 6) Karte unter / startet weiterhin
  {
    const browser = await pw.chromium.launch();
    const { ctx, p } = await seite(browser, { viewport: { width: 1280, height: 800 } }, [[() => localStorage.setItem('radar.einfuehrung', '1'), null]]);
    await p.unroute('**/api/instanz');
    await p.goto(`${B}/`);
    const ok = await p.waitForFunction(() => window.__radarKarte || document.querySelector('.maplibregl-canvas'), null, { timeout: 30000 }).then(() => true).catch(() => false);
    pruefe(ok, 'Karte unter / startet');
    await ctx.close(); await browser.close();
  }

  console.log(fehler ? `\n${fehler} Prüfungen fehlgeschlagen` : '\nAlle Prüfungen bestanden');
  process.exit(fehler ? 1 : 0);
})();
