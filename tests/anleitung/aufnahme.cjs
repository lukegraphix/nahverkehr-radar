const { chromium, devices } = require('playwright');
const fs = require('fs');
const B = 'http://127.0.0.1:4300', ORIGIN = 'http://127.0.0.1:4300';
const ORT = { latitude: 51.3397, longitude: 12.3810, accuracy: 8 };
// Großes iPhone im App-Modus (ohne Browserleisten): mehr Karte sichtbar
const GERAET = { viewport: { width: 430, height: 932 }, screen: { width: 430, height: 932 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
const EINL = (m) => fs.readFileSync(`/s/video/einl-${m}.txt`, 'utf8').trim();
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function mailCode() {
  for (let i = 0; i < 30; i++) { const l = await (await fetch('http://127.0.0.1:8026/api/v1/messages')).json();
    if (l.messages?.length) { const m = await (await fetch(`http://127.0.0.1:8026/api/v1/message/${l.messages[0].ID}`)).json(); await fetch('http://127.0.0.1:8026/api/v1/messages', { method: 'DELETE' }); return m.Text.match(/^\s+(\d{6})$/m)[1]; }
    await warte(300); }
  throw new Error('keine Mail');
}
async function anmelden(ctx, email) {
  const r = ctx.request;
  await r.post(`${B}/api/auth/link`, { headers: { origin: ORIGIN }, data: { email, einladung: EINL(email) } });
  const code = await mailCode();
  const a = await r.post(`${B}/api/auth/code`, { headers: { origin: ORIGIN }, data: { email, code } });
  if (!a.ok()) throw new Error('Anmeldung ' + email + ' ' + a.status());
}
const TIPP = () => {
  try { localStorage.setItem('radar.einfuehrung', '1'); localStorage.setItem('radar.einstellungen', JSON.stringify({ thema: 'hell', fahrzeuge: true })); } catch {}
  addEventListener('pointerdown', (e) => {
    const d = document.createElement('div');
    d.style.cssText = `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(245,158,11,.45);border:3px solid rgba(245,158,11,.95);z-index:99999;pointer-events:none;transition:transform .5s ease-out,opacity .5s ease-out`;
    document.body.appendChild(d); requestAnimationFrame(() => { d.style.transform = 'scale(1.6)'; d.style.opacity = '0'; }); setTimeout(() => d.remove(), 600);
  }, true);
};
async function szene(b, name, opts, ablauf) {
  const vor = await b.newContext({ ...GERAET, colorScheme: 'light', locale: 'de-DE', timezoneId: 'Europe/Berlin', geolocation: ORT, permissions: ['geolocation'] });
  if (opts.vorbereiten) await opts.vorbereiten(b);
  if (opts.konto) await anmelden(vor, opts.konto);
  const zustand = await vor.storageState(); await vor.close();
  const ctx = await b.newContext({ ...GERAET, colorScheme: 'light', locale: 'de-DE', timezoneId: 'Europe/Berlin', geolocation: ORT, permissions: ['geolocation'], storageState: zustand,
    recordVideo: { dir: `/s/video/roh-${name}`, size: { width: 430, height: 932 } } });
  await ctx.addInitScript(TIPP);
  const p = await ctx.newPage(); const f = []; p.on('pageerror', (e) => f.push(String(e)));
  const t0 = Date.now();
  await p.goto(B + '/?debug'); await p.waitForTimeout(1800);
  await ablauf(p, ctx);
  await p.waitForTimeout(1500);
  await ctx.close();
  const datei = fs.readdirSync(`/s/video/roh-${name}`).find((x) => x.endsWith('.webm'));
  fs.renameSync(`/s/video/roh-${name}/${datei}`, `/s/video/${name}.webm`);
  console.log(name, `${Math.round((Date.now() - t0) / 1000)} s`, f.length ? f : 'ok');
}
const langsam = (p) => p.waitForTimeout(900);
const tippe = async (p, loc) => { await loc.waitFor({ timeout: 30000 }); await loc.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await loc.click(); await langsam(p); };

(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const nur = process.argv[2];
  const alle = {
    naehe: [{}, async (p) => {
      await tippe(p, p.getByRole('button', { name: /Mein Standort/ }).first());
      await p.waitForTimeout(2200);
      await tippe(p, p.getByRole('button', { name: 'Karte anzeigen' })); await p.waitForTimeout(2200);
      await tippe(p, p.getByRole('button', { name: 'Liste anzeigen' }));
      await tippe(p, p.locator('ul.liste button.zeile').first());
      await p.waitForTimeout(1800);
      await tippe(p, p.locator('button.hname.orts-knopf').nth(2));
      await p.waitForTimeout(1200);
      await tippe(p, p.getByRole('button', { name: 'Karte anzeigen' })); await p.waitForTimeout(2200);
    }],
    route: [{}, async (p) => {
      await tippe(p, p.getByRole('button', { name: /Wohin/ }));
      await tippe(p, p.getByRole('button', { name: 'Meinen Standort als Start verwenden' }));
      await p.getByLabel('Nach').pressSequentially('Connewitz Kreuz', { delay: 90 });
      await p.waitForTimeout(900);
      await tippe(p, p.locator('.vorschlaege button').first());
      await tippe(p, p.getByRole('button', { name: /Verbindungen suchen/ }));
      await p.waitForTimeout(2200);
      await tippe(p, p.locator('ul.reisen .reise-karte').nth(1));
      await p.waitForTimeout(1200);
      await tippe(p, p.getByRole('button', { name: 'Karte anzeigen' })); await p.waitForTimeout(2200);
      await tippe(p, p.getByRole('button', { name: 'Liste anzeigen' }));
      await tippe(p, p.getByRole('button', { name: /Fahrt merken|Merken/ }));
      await p.waitForTimeout(1200);
      await tippe(p, p.getByRole('button', { name: 'Fahrten' }).first());
      await p.waitForTimeout(1800);
    }],
    nehmen: [{}, async (p) => {
      await tippe(p, p.getByRole('button', { name: /Mein Standort/ }).first());
      await p.waitForTimeout(2200);
      await tippe(p, p.locator('ul.liste button.zeile').first());
      await p.waitForTimeout(1200);
      await tippe(p, p.getByRole('button', { name: /Diese Fahrt nehmen/ }));
      await p.getByLabel('Ziel').pressSequentially('Leipzig Hbf', { delay: 90 });
      await p.waitForTimeout(900);
      await tippe(p, p.locator('.vorschlaege button').first());
      await p.waitForTimeout(2000);
      await tippe(p, p.getByRole('button', { name: 'Karte anzeigen' })); await p.waitForTimeout(2200);
    }],
    begleiten: [{}, async (p) => {
      await tippe(p, p.getByRole('button', { name: /Wohin/ }));
      await tippe(p, p.getByRole('button', { name: 'Meinen Standort als Start verwenden' }));
      await p.getByLabel('Nach').pressSequentially('Connewitz Kreuz', { delay: 70 });
      await p.waitForTimeout(800);
      await tippe(p, p.locator('.vorschlaege button').first());
      await tippe(p, p.getByRole('button', { name: /Verbindungen suchen/ }));
      await p.waitForTimeout(2000);
      await tippe(p, p.getByRole('button', { name: 'Begleiten' }));
      await p.waitForTimeout(1500);
      await tippe(p, p.getByRole('button', { name: 'Karte anzeigen' })); await p.waitForTimeout(2200);
      await tippe(p, p.getByRole('button', { name: 'Gesamte Strecke zeigen' }));
      await p.waitForTimeout(1600);
      await tippe(p, p.getByRole('button', { name: 'Meine Position zeigen und folgen' }));
      await p.waitForTimeout(1600);
      await tippe(p, p.getByRole('button', { name: 'Liste anzeigen' }));
      const ort = p.locator('.phase-karte .orts-knopf').first();
      if (await ort.count()) { await tippe(p, ort); await p.waitForTimeout(1000); await tippe(p, p.getByRole('button', { name: 'Karte anzeigen' })); await p.waitForTimeout(2200); }
    }],
    melden: [{ konto: 'demo.anna@beispiel.de' }, async (p) => {
      await tippe(p, p.getByRole('button', { name: /Mein Standort/ }).first());
      await p.waitForTimeout(2200);
      await tippe(p, p.locator('ul.liste button.zeile').first());
      await p.waitForTimeout(1000);
      await tippe(p, p.getByRole('button', { name: 'Beobachtung melden' }));
      await tippe(p, p.getByRole('radio', { name: /Verspätet/ }));
      await tippe(p, p.getByRole('button', { name: 'Mehr' }));
      await tippe(p, p.getByRole('button', { name: 'Mehr' }));
      await tippe(p, p.getByRole('button', { name: 'Meldung senden' }));
      await p.waitForTimeout(1200);
      await p.locator('.meldung-karte').first().scrollIntoViewIfNeeded();
      await p.waitForTimeout(2200);
    }],
    bewerten: [{ konto: 'demo.ben@beispiel.de', vorbereitenAlt: async (b) => {
      // Anna meldet die ersten Abfahrten am Ort (gleiche Anfrage wie die App), damit Ben sicher eine Meldung sieht
      const c = await b.newContext(); await anmelden(c, 'demo.anna@beispiel.de');
      const n = await (await c.request.get(`${B}/api/nearby?lat=51.34&lon=12.381&radius=1000&minuten=30`)).json();
      const ids = [...new Set(n.ereignisse.map((e) => e.fahrtId))].slice(0, 8);
      for (const [i, id] of ids.entries()) {
        const e = n.ereignisse.find((x) => x.fahrtId === id);
        await c.request.post(`${B}/api/meldungen`, { headers: { origin: ORIGIN }, data: { idempotenz: `demo-bewerten-${i}-${Date.now()}`, fahrtId: id, haltId: e.halt.id, haltName: e.halt.name, linie: e.linie, kategorie: 'wartezeit', minuten: 7 } });
      }
      await c.close();
    } }, async (p) => {
      await tippe(p, p.getByRole('button', { name: /Mein Standort/ }).first());
      await p.waitForTimeout(2200);
      await tippe(p, p.locator('ul.liste button.zeile').first());
      await p.waitForTimeout(1500);
      const karte = p.locator('.meldung-karte').first();
      await karte.waitFor({ timeout: 15000 }); await karte.scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);
      await tippe(p, karte.getByRole('button', { name: 'Stimmt', exact: true }));
      await p.waitForTimeout(2200);
    }],
    anmelden: [{}, async (p) => {
      await tippe(p, p.getByRole('button', { name: 'Einstellungen' }).first());
      const feld = p.getByLabel('E-Mail-Adresse');
      await feld.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
      await feld.click(); await feld.pressSequentially('demo.anna@beispiel.de', { delay: 70 });
      await tippe(p, p.getByRole('button', { name: /Code senden/ }));
      const code = await mailCode();
      await p.waitForTimeout(800);
      await p.getByLabel('Anmeldecode').pressSequentially(code, { delay: 220 });
      await p.waitForTimeout(2000);
      await p.getByText('Fahrten mit Konto sichern').scrollIntoViewIfNeeded().catch(() => {});
      await p.waitForTimeout(1800);
    }],
  };
  for (const [name, [opts, ablauf]] of Object.entries(alle)) {
    if (nur && nur !== name) continue;
    try { await szene(b, name, opts, ablauf); } catch (e) { console.log(name, 'FEHLER', e.message.split('\n')[0]); }
  }
  await b.close();
})();
