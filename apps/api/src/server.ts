import { Freunde } from "./freunde.ts";
import { HeimatOrte } from "./heimatorte.ts";
import { ZugangsAnfragen } from "./zugang.ts";
import { Fehlerberichte } from "./fehlerberichte.ts";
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
  // Push nur mit eigenem VAPID-Schlüsselpaar (DATEN.md: Betreiberbedarf); ohne bleibt die Fähigkeit aus.
  wachen: process.env.VAPID_PUBLIC_KEY ? new Wachen(db) : null,
  vapidPublic: process.env.VAPID_PUBLIC_KEY || null,
  db,
});

// Konten, Einladungen, Meldungen, Moderation und Zugangsregel (Paket 5)
const zugang = process.env.ACCESS_MODE === "offen" ? "offen" : "invite";
const konten = new Konten(db);
// Erstes Verwaltungskonto ohne Einladung (docs/betrieb/live.md); Adresse nie ins Protokoll
if (process.env.ADMIN_EMAIL) { await konten.adminSicherstellen(process.env.ADMIN_EMAIL); app.log.info("Verwaltungskonto aus ADMIN_EMAIL bereit"); }
await kontoRoutenRegistrieren(app, {
  konten, meldungen: new Meldungen(db), kontoFahrten: new KontoFahrten(db), kontoSpiel: new KontoSpiel(db), kiezBesuche: new KiezBesuche(db), freunde: new Freunde(db), heimatOrte: new HeimatOrte(db), zugangsAnfragen: new ZugangsAnfragen(db), fehlerberichte: new Fehlerberichte(db), umgebung: new Umgebung(db), mail: smtpSender(smtpOptionen(process.env), process.env.MAIL_FROM),
  zugang, appOrigin: process.env.APP_ORIGIN || null, jetzt: () => new Date(),
});
app.log.info({ zugang, mail: Boolean(smtpOptionen(process.env)) }, "Zugang");

// Angaben der eigenen Instanz (Impressum, Datenschutz, Quellcode) – auch ohne Anmeldung lesbar
const instanz = instanzAusUmgebung(process.env);
app.get("/api/instanz", async (_req, reply) => { reply.header("cache-control", "public, max-age=300"); return instanz; });

// Web-App, Kacheln und Schriften vom selben Ursprung (keine Drittanbieter, MODELL.md).
await statischRegistrieren(app, { routerBasis: pflicht("ROUTER_BASE_URL"), webDist: process.env.WEB_DIST || null });

const port = Number(process.env.API_PORT ?? 3000);
const host = process.env.API_HOST ?? "0.0.0.0";
await app.listen({ port, host });

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    void app.close().then(() => db.end()).then(() => process.exit(0));
  });
}
