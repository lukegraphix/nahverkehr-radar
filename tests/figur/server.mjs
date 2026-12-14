/** Lokale Browser-Fixture. Die Outfit-Routen, Anmeldung und SQL-Speicherung sind die Radar-Implementierung. */
import { readFile } from "node:fs/promises";
import Fastify from "fastify";
import pg from "pg";
import { Konten } from "../../apps/api/src/konten.ts";
import { KontoOutfits } from "../../apps/api/src/kontooutfits.ts";
import { Meldungen } from "../../apps/api/src/meldungen.ts";
import { kontoRoutenRegistrieren } from "../../apps/api/src/konto-routen.ts";

if (!process.env.RADAR_FIGUR_TEST_DATABASE_URL) throw new Error("Leere lokale Testdatenbank angeben");
const db = new pg.Pool({ connectionString: process.env.RADAR_FIGUR_TEST_DATABASE_URL });
for (const datei of ["005_konten_meldungen.sql", "006_anmeldecode.sql", "008_betreiberantwort.sql", "023_konto_outfits.sql"]) {
  await db.query(await readFile(new URL(`../../db/migrations/${datei}`, import.meta.url), "utf8"));
}
const konten = new Konten(db);
for (const [email, rolle] of [["a@example.org", "nutzer"], ["b@example.org", "nutzer"], ["admin@example.org", "admin"]]) {
  const { randomUUID } = await import("node:crypto");
  await db.query("INSERT INTO konto (id, email, rolle) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING", [randomUUID(), email, rolle]);
}
const post = new Map();
const app = Fastify();
await kontoRoutenRegistrieren(app, {
  konten, kontoOutfits: new KontoOutfits(db), meldungen: new Meldungen(db), zugang: "offen",
  appOrigin: "http://127.0.0.1:4300", jetzt: () => new Date(),
  mail: async (email, _betreff, text) => post.set(email, /anmelden=([A-Za-z0-9_-]+)/.exec(text)[1]),
});
app.get("/__test/mail/:email", async (req) => ({ token: post.get(req.params.email) }));
app.get("/api/instanz", async () => ({ impressum: null, datenschutz: null, quellcode: "https://github.com/lukegraphix/nahverkehr-radar", spenden: null }));
app.get("/api/status", async () => ({ status: "ok", faehigkeiten: {}, quellen: [] }));
app.get("/api/push/schluessel", async () => ({ aktiv: false, schluessel: null }));
app.get("/api/freunde", async () => ({ profil: null, freunde: [], fahrten: [] })); // Format wie GET /api/freunde der API
app.get("/api/fahrzeuge", async () => ({ fahrzeuge: [], faehig: false }));
app.get("/tiles/*", async (_req, reply) => reply.type("application/vnd.mapbox-vector-tile").send(Buffer.alloc(0)));
await app.listen({ port: 4310, host: "127.0.0.1" });
process.once("SIGTERM", async () => { await app.close(); await db.end(); });
