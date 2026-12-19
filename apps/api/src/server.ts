import { Freunde } from "./freunde.ts";
import { Geschenke } from "./geschenke.ts";
import { Extras } from "./extras.ts";
import { HeimatOrte } from "./heimatorte.ts";
import { ZugangsAnfragen } from "./zugang.ts";
import { Fehlerberichte } from "./fehlerberichte.ts";
import { Betrieb } from "./betrieb.ts";
import pg from "pg";
import { buildApp } from "./app.ts";
import { DbfClient } from "./dbf.ts";
import { HalteIndex } from "./halte.ts";
import { Motis } from "./motis.ts";
import { statischRegistrieren } from "./statisch.ts";
import { Wachen } from "./wachen.ts";
import { Konten } from "./konten.ts";
import { instanzAusUmgebung } from "./instanz.ts";
import { Meldungen } from "./meldungen.ts";
import { KontoFahrten } from "./kontofahrten.ts";
import { KontoOutfits } from "./kontooutfits.ts";
import { KontoSpiel } from "./kontospiel.ts";
import { KiezBesuche } from "./kiezbesuch.ts";
import { Umgebung } from "./umgebung.ts";
import { smtpOptionen, smtpSender } from "./mail.ts";
import { kontoRoutenRegistrieren } from "./konto-routen.ts";

function pflicht(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} ist nicht gesetzt`);
  return v;
}

const db = new pg.Pool({ connectionString: pflicht("DATABASE_URL"), max: 10 });
const app = buildApp({
  halte: new HalteIndex(db),
  motis: new Motis(pflicht("ROUTER_BASE_URL")),
  // Eigene DBF-Instanz; ohne Angabe bleibt die Fähigkeit aus (keine Anfragen an fremde Installationen).
  dbf: new DbfClient(process.env.DBF_BASE_URL || null),
  // Push nur mit eigenem VAPID-Schlüsselpaar (docs/konfiguration.md); ohne bleibt die Fähigkeit aus.
  wachen: process.env.VAPID_PUBLIC_KEY ? new Wachen(db) : null,
  vapidPublic: process.env.VAPID_PUBLIC_KEY || null,
  db,
  trustProxy: process.env.TRUST_PROXY === "aus" ? false : process.env.TRUST_PROXY || undefined,
});

// Konten, Einladungen, Meldungen, Moderation und Zugangsregel
const zugang = process.env.ACCESS_MODE === "offen" ? "offen" : "invite";
const konten = new Konten(db);
const mail = smtpSender(smtpOptionen(process.env), process.env.MAIL_FROM);
// Betrieb: Zugangsschalter aus der Verwaltung, Nutzungszahlen, Leistungsmessung alle 5 min; Bericht an BERICHT_EMAIL (sonst Admins)
const betrieb = new Betrieb(db, {
  zugangStandard: zugang, mail, appOrigin: process.env.APP_ORIGIN || null, routerBasis: pflicht("ROUTER_BASE_URL"),
  berichtAn: (process.env.BERICHT_EMAIL ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  log: { info: (o, m) => app.log.info(o, m), error: (o, m) => app.log.error(o, m) },
});
await betrieb.laden();
betrieb.registrieren(app);
betrieb.starten();
// Erstes Verwaltungskonto ohne Einladung (docs/installation.md); Adresse nie ins Protokoll
if (process.env.ADMIN_EMAIL) { await konten.adminSicherstellen(process.env.ADMIN_EMAIL); app.log.info("Verwaltungskonto aus ADMIN_EMAIL bereit"); }
const instanz = instanzAusUmgebung(process.env);
await kontoRoutenRegistrieren(app, {
  konten, meldungen: new Meldungen(db), kontoFahrten: new KontoFahrten(db), kontoSpiel: new KontoSpiel(db), kontoOutfits: new KontoOutfits(db), kiezBesuche: new KiezBesuche(db), freunde: new Freunde(db), geschenke: new Geschenke(db), extras: new Extras(db), kofiToken: process.env.KOFI_VERIFICATION_TOKEN || null, kofiTiers: instanz.kofiTiers, kollektionen: instanz.kollektionen, heimatOrte: new HeimatOrte(db), zugangsAnfragen: new ZugangsAnfragen(db), fehlerberichte: new Fehlerberichte(db), umgebung: new Umgebung(db), mail,
  zugang, betrieb, appOrigin: process.env.APP_ORIGIN || null, jetzt: () => new Date(),
});
app.log.info({ zugang: betrieb.zugang(), mail: Boolean(smtpOptionen(process.env)), bericht: Boolean(process.env.BERICHT_EMAIL) }, "Zugang");

// Angaben der eigenen Instanz (Impressum, Datenschutz, Quellcode, Schalter) – auch ohne Anmeldung lesbar
app.get("/api/instanz", async (_req, reply) => { reply.header("cache-control", "public, max-age=300"); return instanz; });

// Web-App, Kacheln und Schriften vom selben Ursprung (keine Drittanbieter, docs/architektur.md).
await statischRegistrieren(app, { routerBasis: pflicht("ROUTER_BASE_URL"), webDist: process.env.WEB_DIST || null });

const port = Number(process.env.API_PORT ?? 3000);
const host = process.env.API_HOST ?? "0.0.0.0";
await app.listen({ port, host });

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    betrieb.stoppen();
    void app.close().then(() => db.end()).then(() => process.exit(0));
  });
}
