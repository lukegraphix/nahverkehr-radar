/**
 * Routen für Anmeldung, Konto, Meldungen und Moderation sowie die Zugangsregel (ACCESS_MODE).
 * - invite (Standard): alle /api-Datenrouten nur mit Sitzung (Einladungstest auch auf den APIs, docs/architektur.md)
 * - offen: Lesen ohne Konto (offene Instanz); Schreiben (Meldungen, Stimmen) immer nur mit Konto
 * Schreibende Routen prüfen den Origin (CSRF) und sind begrenzt.
 */
import { randomUUID } from "node:crypto";
import cookie from "@fastify/cookie";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { FREUNDES_GESCHENK_JE_TAG, kollektion, textPruefen } from "@radar/contracts";
import { Begrenzer, LINK_MIN, SITZUNG_TAGE, type Konten, type Konto } from "./konten.ts";
import { anfrageAbgelehntText, anfrageAdminText, anfrageAngenommenText, anmeldeText, fehlerberichtText, geschenkText, kollektionText, type MailSender } from "./mail.ts";
import { GESCHENK_GRENZEN, type Geschenke } from "./geschenke.ts";
import { ALLE_EXTRAS, STUFEN, stufeAus, tokenGleich, type Extras, type Stufe } from "./extras.ts";
import { ZWECK_TEXT, ZWECKE, type ZugangsAnfragen } from "./zugang.ts";
import { FEHLER_GRENZEN, type Fehlerberichte } from "./fehlerberichte.ts";
import { grundPruefen, KATEGORIEN, type Meldungen } from "./meldungen.ts";
import { MAX_BYTES, type KontoFahrten } from "./kontofahrten.ts";
import { EINSTELLUNGEN_SYNC, FAVORITEN_SYNC, KOLLEKTIONEN_SYNC, funkenPlausibel, HEIMAT_SYNC, SPIEL_MAX_BYTES, type KontoSpiel } from "./kontospiel.ts";
import { OUTFIT_LIMIT, outfitAnfrage, type KontoOutfits } from "./kontooutfits.ts";
import { KIEZ_GRENZEN, type KiezBesuche } from "./kiezbesuch.ts";
import type { Umgebung } from "./umgebung.ts";
import type { Freunde } from "./freunde.ts";
import { HEIMAT_REGELN, type HeimatOrte } from "./heimatorte.ts";
import { SCHWELLEN, type Betrieb } from "./betrieb.ts";
import { pushEndpointErlaubt } from "./wachen.ts";

export interface KontoDeps {
  konten: Konten;
  meldungen: Meldungen;
  kontoFahrten?: KontoFahrten;
  kontoSpiel?: KontoSpiel;
  kontoOutfits?: KontoOutfits;
  kiezBesuche?: KiezBesuche;
  freunde?: Freunde;
  geschenke?: Geschenke;
  extras?: Extras;
  /** Ko-fi Verification Token (KOFI_VERIFICATION_TOKEN); leer = Webhook aus */
  kofiToken?: string | null;
  /** Ko-fi-Mitgliedsstufen zuordnen (KOFI_TIERS_AKTIV). Aus: keine neue Zuordnung, vorhandene Extras bleiben. */
  kofiTiers?: boolean;
  /** Kiezkollektionen: neue Etappen vergeben (KOLLEKTIONEN_AKTIV). Aus: keine neuen Vergaben, Bestand bleibt. */
  kollektionen?: boolean;
  heimatOrte?: HeimatOrte;
  zugangsAnfragen?: ZugangsAnfragen;
  fehlerberichte?: Fehlerberichte;
  umgebung?: Umgebung;
  mail: MailSender | null;
  /** Standard aus ACCESS_MODE; mit betrieb schaltet die Verwaltung zur Laufzeit um. */
  zugang: "invite" | "offen";
  betrieb?: Betrieb;
  appOrigin: string | null;
  jetzt: () => Date;
}

const COOKIE = "radar_sitzung";
const OFFEN = ["/api/status", "/api/instanz", "/api/auth/", "/api/push/schluessel", "/api/zugang/anfrage", "/api/fehler/melden", "/api/fehler/sperre", "/api/kofi/webhook"];

declare module "fastify" { interface FastifyRequest { konto: Konto | null } }

export async function kontoRoutenRegistrieren(app: FastifyInstance, d: KontoDeps): Promise<void> {
  await app.register(cookie);
  const sicher = (d.appOrigin ?? "").startsWith("https://");
  const linkBegrenzer = new Begrenzer(3, 15 * 60_000);
  const ipBegrenzer = new Begrenzer(10, 60 * 60_000);
  const meldeBegrenzer = new Begrenzer(10, 60 * 60_000);
  const fehler = (code: string, text: string) => ({ fehler: text, code });
  const zugang = () => d.betrieb?.zugang() ?? { nurMitAnmeldung: d.zugang === "invite", registrierungFrei: false, geaendertUm: null };

  app.decorateRequest("konto", null);
  app.addHook("onRequest", async (req, reply) => {
    req.konto = await d.konten.ausSitzung(req.cookies[COOKIE]);
    const pfad = req.url.split("?")[0]!;
    if (!pfad.startsWith("/api/")) return;
    // CSRF: schreibende Anfragen nur vom eigenen Ursprung
    if (req.method !== "GET" && req.method !== "HEAD") {
      const o = req.headers.origin;
      const erlaubt = !o || o === d.appOrigin || o === `${sicher ? "https" : "http"}://${req.headers.host}` || o === `https://${req.headers.host}` || o === `http://${req.headers.host}`;
      if (!erlaubt) return reply.code(403).send(fehler("ungueltige_anfrage", "Ursprung nicht erlaubt"));
    }
    if (zugang().nurMitAnmeldung && !req.konto && !OFFEN.some((p) => pfad === p || pfad.startsWith(p))) {
      return reply.code(401).send(fehler("anmeldung_noetig", "Bitte anmelden (Einladung erforderlich)"));
    }
  });

  const brauchtKonto = (req: FastifyRequest, reply: FastifyReply): Konto | null => {
    if (!req.konto) { void reply.code(401).send(fehler("anmeldung_noetig", "Bitte anmelden")); return null; }
    return req.konto;
  };

  // ---- Anmeldung ----
  app.get("/api/auth/ich", async (req) => ({
    angemeldet: Boolean(req.konto), zugang: zugang().nurMitAnmeldung ? "invite" : "offen", registrierungFrei: zugang().registrierungFrei, mailBereit: Boolean(d.mail),
    konto: req.konto ? { email: req.konto.email, rolle: req.konto.rolle, betreiberName: req.konto.betreiberName ?? null } : null,
  }));

  // Gleiche Antwort, egal ob die Adresse bekannt ist (docs/architektur.md); Begrenzung je Adresse und je IP
  app.post("/api/auth/link", { logLevel: "warn" }, async (req, reply) => {
    const p = z.object({ email: z.string().max(254), einladung: z.string().max(64).optional() }).strict().safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "E-Mail-Adresse fehlt"));
    if (!d.mail) return reply.code(503).send(fehler("quelle_ausgefallen", "E-Mail-Versand ist auf diesem Server noch nicht eingerichtet"));
    const ok = { ok: true, hinweis: "Wenn die Adresse berechtigt ist, ist eine E-Mail mit Code und Link unterwegs. Beides gilt 15 Minuten." };
    const email = p.data.email.trim().toLowerCase();
    // Zuerst die IP: eine gesperrte IP legt keine weiteren Adress-Einträge an
    if (!ipBegrenzer.erlaubt(req.ip) || !linkBegrenzer.erlaubt(email)) return reply.code(202).send(ok);
    const r = await d.konten.linkAnfordern(email, p.data.einladung ?? null, zugang().registrierungFrei);
    if (r && d.appOrigin) {
      const m = anmeldeText(`${d.appOrigin}/?anmelden=${r.token}`, r.code, LINK_MIN);
      d.mail(r.email, m.betreff, m.text).catch((e: unknown) => app.log.error({ err: { message: (e as Error).message } }, "Mailversand fehlgeschlagen"));
    }
    return reply.code(202).send(ok);
  });

  app.post("/api/auth/einloesen", { logLevel: "warn" }, async (req, reply) => {
    const p = z.object({ token: z.string().min(20).max(100) }).strict().safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Link ungültig"));
    const r = await d.konten.einloesen(p.data.token, zugang().registrierungFrei);
    if (!r) return reply.code(400).send(fehler("ungueltige_anfrage", "Der Link ist abgelaufen oder wurde schon benutzt. Bitte neu anfordern."));
    reply.setCookie(COOKIE, r.sitzung, { httpOnly: true, secure: sicher, sameSite: "lax", path: "/", maxAge: SITZUNG_TAGE * 86_400 });
    return { angemeldet: true, konto: { email: r.konto.email, rolle: r.konto.rolle } };
  });

  // Code aus der Mail (Home-Bildschirm-App): je Adresse und IP begrenzt, zusätzlich 5 Versuche je Code
  const codeBegrenzer = new Begrenzer(10, 15 * 60_000);
  const codeIpBegrenzer = new Begrenzer(10, 15 * 60_000);
  app.post("/api/auth/code", { logLevel: "warn" }, async (req, reply) => {
    const p = z.object({ email: z.string().max(254), code: z.string().max(12) }).strict().safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "E-Mail und Code angeben"));
    const email = p.data.email.trim().toLowerCase();
    if (!codeIpBegrenzer.erlaubt(req.ip) || !codeBegrenzer.erlaubt(email)) return reply.code(429).send(fehler("ungueltige_anfrage", "Zu viele Versuche – bitte in 15 Minuten neu anfordern"));
    const r = await d.konten.einloesenCode(email, p.data.code.replace(/\s/g, ""), zugang().registrierungFrei);
    if (!r) return reply.code(400).send(fehler("ungueltige_anfrage", "Code falsch oder abgelaufen. Bitte prüfen oder neu anfordern."));
    reply.setCookie(COOKIE, r.sitzung, { httpOnly: true, secure: sicher, sameSite: "lax", path: "/", maxAge: SITZUNG_TAGE * 86_400 });
    return { angemeldet: true, konto: { email: r.konto.email, rolle: r.konto.rolle } };
  });

  app.post("/api/auth/abmelden", async (req, reply) => {
    const s = req.cookies[COOKIE];
    if (s) await d.konten.abmelden(s);
    reply.clearCookie(COOKIE, { path: "/" });
    return { angemeldet: false };
  });

  app.delete("/api/konto", async (req, reply) => {
    const k = brauchtKonto(req, reply); if (!k) return reply;
    await d.konten.loeschen(k.id);
    reply.clearCookie(COOKIE, { path: "/" });
    return { geloescht: true };
  });

  // ---- Meine Fahrten mit dem Konto sichern (Opt-in) ----
  if (d.kontoFahrten) {
    const kf = d.kontoFahrten;
    const FahrtId = z.string().min(1).max(200);
    app.get("/api/konto/fahrten", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      reply.header("cache-control", "private, no-store");
      return { fahrten: await kf.liste(k.id) };
    });
    app.put<{ Params: { id: string } }>("/api/konto/fahrten/:id", { bodyLimit: MAX_BYTES + 10_000, logLevel: "warn" }, async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ daten: z.record(z.string(), z.unknown()), ende: z.iso.datetime(), geaendert: z.number().int().positive() }).strict().safeParse(req.body);
      if (!p.success || !FahrtId.safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "Fahrt ungültig"));
      if (JSON.stringify(p.data.daten).length > MAX_BYTES) return reply.code(400).send(fehler("ungueltige_anfrage", "Fahrt zu groß"));
      const r = await kf.speichern(k.id, req.params.id, p.data.daten, p.data.ende, p.data.geaendert);
      if (r === "voll") return reply.code(409).send(fehler("ungueltige_anfrage", "Höchstens 100 Fahrten im Konto"));
      return { ok: true, uebernommen: r === "ok" };
    });
    app.delete<{ Params: { id: string }; Querystring: { ende?: string; geaendert?: string } }>("/api/konto/fahrten/:id", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ ende: z.iso.datetime(), geaendert: z.coerce.number().int().positive() }).safeParse(req.query);
      if (!p.success || !FahrtId.safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "ende und geaendert angeben"));
      await kf.entfernen(k.id, req.params.id, p.data.ende, p.data.geaendert);
      return { ok: true };
    });
    app.delete("/api/konto/fahrten", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      return { entfernt: await kf.alleEntfernen(k.id) };
    });
  }

  // ---- Spielstand + Figur mit dem Konto sichern (G2, Opt-in) ----
  if (d.kontoSpiel) {
    const ks = d.kontoSpiel;
    app.get("/api/konto/spiel", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      reply.header("cache-control", "private, no-store");
      return ks.lesen(k.id);
    });
    app.put("/api/konto/spiel", { bodyLimit: SPIEL_MAX_BYTES + 10_000, logLevel: "warn" }, async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({
        daten: z.object({ spiel: z.record(z.string(), z.unknown()), figur: z.object({ aussehen: z.record(z.string(), z.unknown()), um: z.number().int().min(0) }).strict(), heimat: HEIMAT_SYNC.optional(), einstellungen: EINSTELLUNGEN_SYNC.optional(), favoriten: FAVORITEN_SYNC.optional(), kollektionen: KOLLEKTIONEN_SYNC.optional() }).strict(),
        geaendert: z.number().int().positive(),
      }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Spielstand ungültig"));
      if (JSON.stringify(p.data.daten).length > SPIEL_MAX_BYTES) return reply.code(400).send(fehler("ungueltige_anfrage", "Spielstand zu groß"));
      const vorher = await ks.funkenStand(k.id);
      const geschenkt = d.geschenke && vorher.funken !== null ? await d.geschenke.eingeloestSeit(k.id, new Date(vorher.um)) : 0;
      const plausibel = funkenPlausibel(vorher.funken, p.data.daten.spiel.funken, d.jetzt().getTime() - vorher.um, geschenkt);
      if (plausibel) { app.log.warn({ konto: k.id.slice(0, 8) }, "Spielstand abgelehnt (unplausibel)"); return reply.code(409).send(fehler("ungueltige_anfrage", plausibel)); }
      // Heimathalte: nur Plätze, die zur serverseitigen Monatsregel passen – die Sicherung ist kein Weg daran vorbei
      const daten = p.data.daten.heimat && d.heimatOrte
        ? { ...p.data.daten, heimat: { ...p.data.daten.heimat, plaetze: await d.heimatOrte.passende(k.id, p.data.daten.heimat.plaetze) } }
        : p.data.daten;
      await ks.speichern(k.id, daten, p.data.geaendert);
      return { ok: true };
    });
    app.delete("/api/konto/spiel", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      return { entfernt: await ks.entfernen(k.id) };
    });
  }

  // ---- Private, benannte Figurenvorlagen ----
  if (d.kontoOutfits) {
    const outfits = d.kontoOutfits;
    app.get("/api/konto/outfits", async (req, reply) => {
      reply.header("cache-control", "private, no-store");
      const k = brauchtKonto(req, reply); if (!k) return reply;
      return { outfits: await outfits.liste(k.id), limit: OUTFIT_LIMIT };
    });
    app.post("/api/konto/outfits", { bodyLimit: 4096, logLevel: "warn" }, async (req, reply) => {
      reply.header("cache-control", "private, no-store");
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = outfitAnfrage.safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Outfit oder Name ist ungültig"));
      const outfit = await outfits.anlegen(k.id, p.data);
      if (!outfit) return reply.code(409).send(fehler("ungueltige_anfrage", `Höchstens ${OUTFIT_LIMIT} Outfits im Konto`));
      return reply.code(201).send(outfit);
    });
    app.delete<{ Params: { id: string } }>("/api/konto/outfits/:id", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (!z.uuid().safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "Outfit-ID ist ungültig"));
      await outfits.entfernen(k.id, req.params.id);
      return { ok: true };
    });
  }

  // ---- Umgebung des Heimathalts: Position auf ~100 m gerundet ----
  if (d.umgebung) {
    const um = d.umgebung;
    app.get("/api/umgebung", async (req, reply) => {
      const p = z.object({ lat: z.coerce.number().min(47).max(55.2), lon: z.coerce.number().min(5.5).max(15.2) }).safeParse(req.query);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "lat und lon in Deutschland angeben"));
      reply.header("cache-control", "private, max-age=86400");
      return { merkmale: await um.um(Math.round(p.data.lat * 1000) / 1000, Math.round(p.data.lon * 1000) / 1000) };
    });
  }

  // ---- Kiez-Besuche (Opt-in) ----
  if (d.kiezBesuche) {
    const kb = d.kiezBesuche;
    const SPITZNAME = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,19}$/u;
    const Koordinate = { lat: z.number().min(47).max(55.2), lon: z.number().min(5.5).max(15.2) };
    const KiezBody = z.object({
      haltName: z.string().min(2).max(120), ...Koordinate,
      spitzname: z.string().trim().regex(SPITZNAME),
      figur: z.record(z.string(), z.unknown()),
      teile: z.array(z.string().regex(/^kiez\.[a-z0-9.]{1,30}$/)).max(KIEZ_GRENZEN.maxTeile),
      sortiment: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]{1,30}$/), preis: z.number().int().min(1).max(10), handel: z.boolean().optional(), bestand: z.number().int().min(0).max(20).optional() }).strict()).max(KIEZ_GRENZEN.maxProdukte),
    }).strict();
    app.get("/api/kiez/ich", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      reply.header("cache-control", "private, no-store");
      return { kiez: await kb.eigener(k.id), einnahmen: await kb.offen(k.id), besucher: await kb.letzteBesucher(k.id) };
    });
    app.put("/api/kiez", { bodyLimit: 20_000 }, async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = KiezBody.safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Kiez ungültig – Spitzname 2–20 Zeichen (Buchstaben, Ziffern, . - _)"));
      const g = grundPruefen(p.data.spitzname);
      if (g) return reply.code(400).send(fehler("ungueltige_anfrage", g));
      if (JSON.stringify(p.data.figur).length > 4000) return reply.code(400).send(fehler("ungueltige_anfrage", "Figur zu groß"));
      // Öffentlicher Name = reservierter Spitzname des Kontos (eindeutig), sobald es einen gibt
      const profil = d.freunde ? await d.freunde.profil(k.id) : null;
      return { id: await kb.veroeffentlichen(k.id, profil ? { ...p.data, spitzname: profil.spitzname } : p.data) };
    });
    app.delete("/api/kiez", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      return { geschlossen: await kb.schliessen(k.id) };
    });
    app.post("/api/kiez/am-halt", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ halte: z.array(z.object(Koordinate).strict()).min(1).max(80) }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Halte ungültig"));
      reply.header("cache-control", "private, no-store");
      return { kieze: await kb.amHalt(k.id, p.data.halte) };
    });
    app.post("/api/kiez/kauf", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ kiez: z.uuid(), produkt: z.string().regex(/^[a-z0-9-]{1,30}$/), menge: z.union([z.literal(1), z.literal(5)]).optional(),
        besucher: z.object({ spitzname: z.string().trim().regex(SPITZNAME), figur: z.record(z.string(), z.unknown()) }).strict().optional() }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Kauf ungültig"));
      const b = p.data.besucher && !grundPruefen(p.data.besucher.spitzname) && JSON.stringify(p.data.besucher.figur).length <= 4000 ? p.data.besucher : null;
      const r = await kb.kaufen(k.id, p.data.kiez, p.data.produkt, p.data.menge ?? 1, b);
      if (!r.ok) return reply.code(409).send(fehler("ungueltige_anfrage", r.grund));
      return r;
    });
    app.post<{ Params: { id: string } }>("/api/kiez/:id/melden", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (!z.uuid().safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "Kiez ungültig"));
      return { ok: await kb.melden(k.id, req.params.id) };
    });
    app.get("/api/moderation/kieze", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (k.rolle !== "moderator" && k.rolle !== "admin") return reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Moderation"));
      reply.header("cache-control", "private, no-store");
      return { kieze: await kb.moderationsListe() };
    });
    app.post<{ Params: { id: string } }>("/api/moderation/kieze/:id", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (k.rolle !== "moderator" && k.rolle !== "admin") return reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Moderation"));
      const p = z.object({ aktion: z.enum(["sperren", "freigeben"]) }).strict().safeParse(req.body);
      if (!p.success || !z.uuid().safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "aktion: sperren oder freigeben"));
      return { ok: await kb.moderieren(req.params.id, p.data.aktion) };
    });
    app.post("/api/kiez/abholen", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      return kb.abholen(k.id);
    });
  }

  // Einladungen erstellen (Admin/Moderator)
  app.post("/api/einladungen", async (req, reply) => {
    const k = brauchtKonto(req, reply); if (!k) return reply;
    if (k.rolle !== "moderator" && k.rolle !== "admin") return reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Moderation"));
    const p = z.object({ email: z.string().max(254).optional(), tage: z.number().int().min(1).max(60).optional(), maxNutzungen: z.number().int().min(1).max(50).optional() }).strict().safeParse(req.body ?? {});
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", z.prettifyError(p.error)));
    const code = await d.konten.einladungErstellen({ ...p.data, rolle: "nutzer", von: k.id });
    return { code, link: d.appOrigin ? `${d.appOrigin}/?einladung=${code}` : null };
  });

  // ---- Meldungen ----
  const MeldungBody = z.object({
    idempotenz: z.string().min(8).max(64), fahrtId: z.string().min(1).max(128), haltId: z.string().min(1).max(64), haltName: z.string().min(1).max(200),
    linie: z.string().max(40), richtung: z.string().max(200).nullable().optional(), kategorie: z.enum(KATEGORIEN),
    minuten: z.number().int().min(-30).max(180).nullable().optional(), grund: z.string().max(140).nullable().optional(),
    beobachtetUm: z.iso.datetime().nullable().optional(),
  }).strict();
  app.post("/api/meldungen", { logLevel: "warn" }, async (req, reply) => {
    const k = brauchtKonto(req, reply); if (!k) return reply;
    const p = MeldungBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", z.prettifyError(p.error)));
    const grundFehler = grundPruefen(p.data.grund);
    if (grundFehler) return reply.code(400).send(fehler("ungueltige_anfrage", grundFehler));
    if (!meldeBegrenzer.erlaubt(k.id)) return reply.code(429).send(fehler("ungueltige_anfrage", "Zu viele Meldungen – bitte später erneut"));
    const r = await d.meldungen.melden(k.id, p.data, d.jetzt());
    return reply.code(r.neu ? 201 : 200).send(r);
  });
  app.get("/api/meldungen", async (req, reply) => {
    const p = z.object({ fahrtId: z.string().max(128).optional(), haltId: z.string().max(64).optional() }).refine((q) => q.fahrtId || q.haltId).safeParse(req.query);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "fahrtId oder haltId angeben"));
    reply.header("cache-control", "private, no-store");
    const freundIds = req.konto && d.freunde ? await d.freunde.freundIds(req.konto.id) : [];
    return { gruppen: await d.meldungen.zusammenfassung(p.data, req.konto?.id ?? null, d.jetzt(), freundIds), hinweis: "Fahrgastmeldungen, nicht amtlich" };
  });
  // Kurzübersicht für Abfahrtslisten und Verbindungen (POST wegen vieler IDs; liest nur)
  app.post("/api/meldungen/uebersicht", async (req, reply) => {
    const p = z.object({ fahrtIds: z.array(z.string().min(1).max(128)).max(100) }).strict().safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "fahrtIds (höchstens 100)"));
    reply.header("cache-control", "private, no-store");
    return { fahrten: await d.meldungen.uebersicht([...new Set(p.data.fahrtIds)], d.jetzt()) };
  });

  app.post<{ Params: { id: string } }>("/api/meldungen/:id/stimme", async (req, reply) => {
    const k = brauchtKonto(req, reply); if (!k) return reply;
    const p = z.object({ wert: z.union([z.literal(1), z.literal(-1)]) }).strict().safeParse(req.body);
    if (!p.success || !z.uuid().safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "wert 1 oder -1"));
    const r = await d.meldungen.abstimmen(k.id, req.params.id, p.data.wert);
    if (r === "nicht_gefunden") return reply.code(404).send(fehler("nicht_gefunden", "Meldung nicht gefunden"));
    if (r === "eigene") return reply.code(400).send(fehler("ungueltige_anfrage", "Eigene Meldungen können nicht bewertet werden"));
    return { ok: true };
  });

  // ---- Antwort des Verkehrsunternehmens ----
  const antwortBegrenzer = new Begrenzer(30, 60 * 60_000);
  app.post<{ Params: { id: string } }>("/api/meldungen/:id/antwort", async (req, reply) => {
    const k = brauchtKonto(req, reply); if (!k) return reply;
    if (k.rolle !== "betreiber" && k.rolle !== "admin") return reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Verkehrsunternehmen"));
    const p = z.object({ text: z.string().trim().min(2).max(280) }).strict().safeParse(req.body);
    if (!p.success || !z.uuid().safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "Antwort 2–280 Zeichen"));
    if (!antwortBegrenzer.erlaubt(k.id)) return reply.code(429).send(fehler("ungueltige_anfrage", "Zu viele Antworten – bitte später erneut"));
    const wort = textPruefen(p.data.text); if (wort) return reply.code(400).send(fehler("ungueltige_anfrage", wort));
    const absender = k.rolle === "betreiber" ? (k.betreiberName || "Verkehrsunternehmen") : "Nahverkehr-Radar (Verwaltung)";
    return (await d.meldungen.antworten(k.id, absender, req.params.id, p.data.text)) ? reply.code(201).send({ ok: true }) : reply.code(404).send(fehler("nicht_gefunden", "Meldung nicht gefunden"));
  });

  // ---- Moderation ----
  app.get("/api/moderation/meldungen", async (req, reply) => {
    const k = brauchtKonto(req, reply); if (!k) return reply;
    if (k.rolle === "nutzer") return reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Moderation"));
    return { meldungen: await d.meldungen.moderationListe() };
  });
  app.post<{ Params: { id: string } }>("/api/moderation/meldungen/:id", async (req, reply) => {
    const k = brauchtKonto(req, reply); if (!k) return reply;
    if (k.rolle !== "moderator" && k.rolle !== "admin") return reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Moderation"));
    const p = z.object({ aktion: z.enum(["ausblenden", "einblenden"]), grund: z.string().max(200).nullable().optional() }).strict().safeParse(req.body);
    if (!p.success || !z.uuid().safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "aktion ausblenden/einblenden"));
    return (await d.meldungen.moderieren(k.id, req.params.id, p.data.aktion, p.data.grund ?? null)) ? { ok: true } : reply.code(404).send(fehler("nicht_gefunden", "Meldung nicht gefunden"));
  });

  // ---- Freunde, Beziehung, Standort teilen, gemeinsam fahren ----
  if (d.freunde) {
    const fr = d.freunde;
    const SPITZNAME_F = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,19}$/u;
    const codeBegrenzerF = new Begrenzer(10, 60 * 60_000);
    const einloeseBegrenzer = new Begrenzer(10, 15 * 60_000);
    const standortBegrenzer = new Begrenzer(12, 60_000);
    const teilBegrenzer = new Begrenzer(20, 60 * 60_000);
    const uuid = (x: string) => z.uuid().safeParse(x).success;

    // Gemeinsam gefahren: Fahrt mit per GPS erkanntem Einstieg melden; Antwort = Freunde auf derselben Fahrt.
    // Ohne fahrtId nur nachsehen (spätere Meldung eines Freundes). Belohnung und Grenzen rechnet die App.
    const gemeinsamBegrenzer = new Begrenzer(30, 60 * 60_000);
    app.post("/api/freunde/gemeinsam", { logLevel: "warn" }, async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ fahrtId: z.string().min(1).max(200).nullable() }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Fahrt ungültig"));
      if (!gemeinsamBegrenzer.erlaubt(k.id)) return reply.code(429).send(fehler("ungueltige_anfrage", "Zu viele Anfragen"));
      reply.header("cache-control", "private, no-store");
      return { freunde: await fr.gemeinsamMelden(k.id, p.data.fahrtId) };
    });

    app.get("/api/freunde", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const jetzt = d.jetzt();
      return { profil: await fr.profil(k.id), freunde: await fr.liste(k.id, jetzt), fahrten: await fr.geteilteFahrten(k.id, jetzt) };
    });
    app.put("/api/freunde/profil", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ spitzname: z.string().trim().regex(SPITZNAME_F), figur: z.record(z.string(), z.unknown()).nullable() }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Spitzname: 2–20 Zeichen, Buchstaben, Ziffern, Leerzeichen, . _ -"));
      const g = grundPruefen(p.data.spitzname); if (g) return reply.code(400).send(fehler("ungueltige_anfrage", g));
      if (p.data.figur && JSON.stringify(p.data.figur).length > 4000) return reply.code(400).send(fehler("ungueltige_anfrage", "Figur zu groß"));
      const r = await fr.profilSetzen(k.id, p.data.spitzname, p.data.figur);
      if (r === "vergeben") return reply.code(409).send(fehler("ungueltige_anfrage", "Diesen Spitznamen gibt es schon – bitte einen anderen wählen"));
      return { ok: true, profil: await fr.profil(k.id) };
    });
    // Spitzname: eindeutig, drei Änderungen frei, danach eine je 30 Tage
    app.get("/api/spitzname", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      reply.header("cache-control", "private, no-store");
      return fr.spitznameStand(k.id, d.jetzt());
    });
    app.get<{ Querystring: { name?: string } }>("/api/spitzname/frei", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const name = String(req.query.name ?? "").trim();
      if (!SPITZNAME_F.test(name)) return { frei: false, grund: "2–20 Zeichen: Buchstaben, Ziffern, Leerzeichen, . - _" };
      const g = grundPruefen(name); if (g) return { frei: false, grund: g };
      return { frei: await fr.spitznameFrei(name, k.id) };
    });
    app.put("/api/spitzname", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ spitzname: z.string().trim().regex(SPITZNAME_F) }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Spitzname: 2–20 Zeichen, Buchstaben, Ziffern, Leerzeichen, . _ -"));
      const g = grundPruefen(p.data.spitzname); if (g) return reply.code(400).send(fehler("ungueltige_anfrage", g));
      const r = await fr.spitznameSetzen(k.id, p.data.spitzname, d.jetzt());
      if (r === "vergeben") return reply.code(409).send(fehler("ungueltige_anfrage", "Diesen Spitznamen gibt es schon – bitte einen anderen wählen"));
      if (typeof r === "object") return reply.code(429).send(fehler("ungueltige_anfrage", `Nächste Änderung ab ${new Date(r.gesperrtBis).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })} möglich`));
      return fr.spitznameStand(k.id, d.jetzt());
    });
    app.post("/api/freunde/code", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (!codeBegrenzerF.erlaubt(k.id)) return reply.code(429).send(fehler("ungueltige_anfrage", "Zu viele Codes – bitte später"));
      const r = await fr.codeErzeugen(k.id, d.jetzt());
      if (r === "kein_profil") return reply.code(409).send(fehler("ungueltige_anfrage", "Lege zuerst deinen Spitznamen fest."));
      if (r === "zu_viele") return reply.code(409).send(fehler("ungueltige_anfrage", "Es gibt schon 5 offene Codes – warte, bis einer benutzt oder abgelaufen ist."));
      return r;
    });
    app.post("/api/freunde/einloesen", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ code: z.string().trim().min(6).max(16) }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Code fehlt"));
      if (!einloeseBegrenzer.erlaubt(k.id) || !einloeseBegrenzer.erlaubt(`ip:${req.ip}`)) return reply.code(429).send(fehler("ungueltige_anfrage", "Zu viele Versuche – bitte in 15 Minuten"));
      const r = await fr.codeEinloesen(k.id, p.data.code, d.jetzt());
      return r.ok ? r : reply.code(400).send(fehler("ungueltige_anfrage", r.grund));
    });
    app.post<{ Params: { id: string } }>("/api/freunde/:id/partner", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (!uuid(req.params.id)) return reply.code(400).send(fehler("ungueltige_anfrage", "Freund unbekannt"));
      const r = await fr.partner(k.id, req.params.id);
      if (r === "nicht_befreundet") return reply.code(404).send(fehler("nicht_gefunden", "Freund unbekannt"));
      if (r === "schon_vergeben") return reply.code(409).send(fehler("ungueltige_anfrage", "Einer von euch hat schon einen Partner eingetragen."));
      return { zustand: r };
    });
    app.delete<{ Params: { id: string } }>("/api/freunde/:id/partner", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (!uuid(req.params.id)) return reply.code(400).send(fehler("ungueltige_anfrage", "Freund unbekannt"));
      return (await fr.partnerBeenden(k.id, req.params.id)) ? { ok: true } : reply.code(404).send(fehler("nicht_gefunden", "Freund unbekannt"));
    });
    app.get<{ Params: { id: string } }>("/api/freunde/:id/kiez", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (!uuid(req.params.id)) return reply.code(400).send(fehler("ungueltige_anfrage", "Freund unbekannt"));
      reply.header("cache-control", "private, no-store");
      const r = await fr.kiezVonFreund(k.id, req.params.id);
      if (r === "nicht_befreundet") return reply.code(404).send(fehler("nicht_gefunden", "Freund unbekannt"));
      if (r === "kein_kiez") return reply.code(404).send(fehler("nicht_gefunden", "Dein Freund hat seinen Kiez noch nicht geöffnet."));
      return r;
    });
    app.delete<{ Params: { id: string } }>("/api/freunde/:id", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (!uuid(req.params.id)) return reply.code(400).send(fehler("ungueltige_anfrage", "Freund unbekannt"));
      return (await fr.entfernen(k.id, req.params.id, d.jetzt())) ? { ok: true } : reply.code(404).send(fehler("nicht_gefunden", "Freund unbekannt"));
    });
    app.put<{ Params: { id: string } }>("/api/freunde/:id/standort", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ dauer: z.enum(["aus", "1h", "3h", "heute", "dauerhaft", "bis"]), bis: z.iso.datetime().optional() }).strict().safeParse(req.body);
      if (!p.success || !uuid(req.params.id)) return reply.code(400).send(fehler("ungueltige_anfrage", "dauer: aus, 1h, 3h, heute, dauerhaft oder bis"));
      const jetzt = d.jetzt();
      const abend = new Date(jetzt); abend.setHours(23, 59, 0, 0);
      const bisWert = p.data.dauer === "bis" && p.data.bis ? new Date(Math.min(Date.parse(p.data.bis), jetzt.getTime() + 24 * 3_600_000)) : null;
      const bis = p.data.dauer === "aus" ? null : p.data.dauer === "dauerhaft" ? "dauerhaft" as const
        : p.data.dauer === "1h" ? new Date(jetzt.getTime() + 3_600_000) : p.data.dauer === "3h" ? new Date(jetzt.getTime() + 3 * 3_600_000)
        : p.data.dauer === "heute" ? abend : bisWert;
      if (p.data.dauer === "bis" && (!bisWert || bisWert.getTime() <= jetzt.getTime())) return reply.code(400).send(fehler("ungueltige_anfrage", "Ende liegt in der Vergangenheit"));
      return (await fr.standortFreigabe(k.id, req.params.id, bis, jetzt)) ? { ok: true } : reply.code(404).send(fehler("nicht_gefunden", "Freund unbekannt"));
    });
    app.post("/api/freunde/standort", { logLevel: "warn" }, async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ lat: z.number().min(47).max(55.2), lon: z.number().min(5.5).max(15.5), genauigkeitM: z.number().min(0).max(5000) }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Position ungültig"));
      if (!standortBegrenzer.erlaubt(k.id)) return reply.code(429).send(fehler("ungueltige_anfrage", "Zu häufig"));
      return { geteilt: await fr.standortMelden(k.id, p.data, d.jetzt()) };
    });
    app.delete("/api/freunde/standort", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      await fr.standortLoeschen(k.id);
      return { ok: true };
    });
    app.post<{ Params: { id: string } }>("/api/freunde/:id/fahrt", { bodyLimit: 128 * 1024 }, async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ reise: z.record(z.string(), z.unknown()), ende: z.iso.datetime() }).strict().safeParse(req.body);
      if (!p.success || !uuid(req.params.id) || JSON.stringify(p.data.reise).length > 96 * 1024) return reply.code(400).send(fehler("ungueltige_anfrage", "Verbindung ungültig"));
      if (!teilBegrenzer.erlaubt(k.id)) return reply.code(429).send(fehler("ungueltige_anfrage", "Zu viele geteilte Fahrten – bitte später"));
      const jetzt = d.jetzt();
      const ende = new Date(p.data.ende);
      if (ende.getTime() < jetzt.getTime() || ende.getTime() > jetzt.getTime() + 7 * 86_400_000) return reply.code(400).send(fehler("ungueltige_anfrage", "Die Fahrt ist schon vorbei oder zu weit in der Zukunft"));
      const r = await fr.fahrtTeilen(k.id, req.params.id, p.data.reise, ende, jetzt);
      if (r === "nicht_befreundet") return reply.code(404).send(fehler("nicht_gefunden", "Freund unbekannt"));
      if (r === "zu_viele") return reply.code(409).send(fehler("ungueltige_anfrage", "Zu viele offene geteilte Fahrten"));
      return reply.code(201).send({ id: r });
    });
    // Mitteilungen für Einladungen (eigene Einwilligung je Gerät); das Push-Ziel wird nie zurückgegeben
    const pushAbo = z.object({ endpoint: z.string().url().startsWith("https://").max(1000), keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }).strict() }).strict();
    app.put("/api/konto/push", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = pushAbo.safeParse(req.body);
      if (!p.success || !pushEndpointErlaubt(p.data.endpoint)) return reply.code(400).send(fehler("ungueltige_anfrage", "Push-Abo ungültig"));
      await fr.pushSetzen(k.id, p.data);
      return { ok: true };
    });
    app.delete("/api/konto/push", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ endpoint: z.string().max(1000) }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "endpoint fehlt"));
      await fr.pushLoeschen(k.id, p.data.endpoint);
      return { ok: true };
    });
    app.post<{ Params: { id: string } }>("/api/freunde/fahrten/:id/aktiv", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ aktiv: z.boolean() }).strict().safeParse(req.body);
      if (!p.success || !uuid(req.params.id)) return reply.code(400).send(fehler("ungueltige_anfrage", "aktiv: true/false"));
      return (await fr.fahrtAktiv(k.id, req.params.id, p.data.aktiv)) ? { ok: true } : reply.code(404).send(fehler("nicht_gefunden", "Fahrt unbekannt"));
    });
    app.post<{ Params: { id: string } }>("/api/freunde/fahrten/:id", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ annehmen: z.boolean() }).strict().safeParse(req.body);
      if (!p.success || !uuid(req.params.id)) return reply.code(400).send(fehler("ungueltige_anfrage", "annehmen: true/false"));
      return (await fr.fahrtAntwort(k.id, req.params.id, p.data.annehmen)) ? { ok: true } : reply.code(404).send(fehler("nicht_gefunden", "Fahrt unbekannt"));
    });
  }

  // ---- Heimatorte auf dem Server: Änderungsregel und Entfernungsregel ----
  if (d.heimatOrte) {
    const ho = d.heimatOrte;
    const PLAETZE_H = ["fest1", "fest2", "temp"] as const;
    app.get("/api/konto/heimat", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const ab = await ho.naechsteAenderung(k.id, d.jetzt());
      return { plaetze: await ho.liste(k.id), naechsteAenderung: ab ? ab.toISOString() : null, regeln: HEIMAT_REGELN };
    });
    app.put<{ Params: { platz: string } }>("/api/konto/heimat/:platz", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const platz = PLAETZE_H.find((x) => x === req.params.platz);
      const p = z.object({ lat: z.number().min(47).max(55.2), lon: z.number().min(5.5).max(15.5), bis: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional() }).strict().safeParse(req.body);
      if (!platz || !p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Platz oder Ort ungültig"));
      const r = await ho.setzen(k.id, platz, p.data, d.jetzt());
      if (!r.ok) return reply.code(409).send({ ...fehler("ungueltige_anfrage", `Heimathalte lassen sich nur einmal im Monat ändern – wieder ab ${r.ab.toLocaleDateString("de-DE", { day: "numeric", month: "long", timeZone: "Europe/Berlin" })}.`), ab: r.ab.toISOString() });
      return { ok: true };
    });
    app.delete<{ Params: { platz: string } }>("/api/konto/heimat/:platz", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const platz = PLAETZE_H.find((x) => x === req.params.platz);
      if (!platz) return reply.code(400).send(fehler("ungueltige_anfrage", "Platz ungültig"));
      await ho.setzen(k.id, platz, null, d.jetzt());
      return { ok: true };
    });
    // Entfernungsregel: nur Erkundungs-Anfragen mit Ort; Begleitung (Fußwege, Tafel) zählt nie
    const punktAus = (req: FastifyRequest): { lat: number; lon: number } | null => {
      const pfad = req.url.split("?")[0]!;
      const q = (req.query ?? {}) as Record<string, string>;
      const b = (req.body ?? {}) as Record<string, unknown>;
      const zahl = (x: unknown) => (typeof x === "number" ? x : typeof x === "string" ? Number(x) : NaN);
      const ort = (o: unknown) => { const x = o as { lat?: unknown; lon?: unknown } | undefined; const lat = zahl(x?.lat), lon = zahl(x?.lon); return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null; };
      if (pfad === "/api/nearby") return ort(q);
      if (pfad === "/api/fahrzeuge" && typeof q.bbox === "string") { const v = q.bbox.split(",").map(Number); return v.length === 4 && v.every(Number.isFinite) ? { lat: (v[0]! + v[2]!) / 2, lon: (v[1]! + v[3]!) / 2 } : null; }
      if (pfad === "/api/reisen/suche") return ort(b.von) ?? ort(b.nach);
      if (pfad === "/api/kiez/am-halt" && Array.isArray(b.halte)) return ort(b.halte[0]);
      return null;
    };
    app.addHook("preHandler", async (req, reply) => {
      if (!req.konto) return;
      const pkt = punktAus(req);
      if (!pkt) return;
      const pause = await ho.anfrage(req.konto.id, req.konto.rolle, pkt, d.jetzt());
      if (pause !== null) {
        reply.header("retry-after", String(pause));
        return reply.code(429).send(fehler("ungueltige_anfrage", `Kurze Pause: viele Anfragen weit weg (über ${HEIMAT_REGELN.fernKm} km) von deinen Heimathalten. In ${Math.ceil(pause / 60)} min geht es weiter. Tipp: Für Reisen einen Halt „unterwegs“ anlegen.`));
      }
    });
  }

  // ---- Zugang anfragen ----
  if (d.zugangsAnfragen) {
    const za = d.zugangsAnfragen;
    const anfrageIp = new Begrenzer(3, 60 * 60_000);
    const anfrageMail = new Begrenzer(2, 24 * 60 * 60_000);
    const gleich = { ok: true, hinweis: "Danke! Deine Anfrage ist angekommen. Wenn sie angenommen wird, bekommst du eine E-Mail mit Einladung." };
    app.post("/api/zugang/anfrage", { logLevel: "warn" }, async (req, reply) => {
      const p = z.object({
        email: z.string().trim().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/),
        name: z.string().trim().max(40).optional(), zweck: z.enum(ZWECKE), text: z.string().trim().max(300).optional(),
        einverstanden: z.literal(true), webseite: z.string().max(0).optional(), // Honigtopf: Menschen sehen das Feld nicht
      }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Bitte E-Mail, Zweck und Einverständnis angeben."));
      const wort = textPruefen(p.data.name) ?? textPruefen(p.data.text);
      if (wort) return reply.code(400).send(fehler("ungueltige_anfrage", wort));
      const email = p.data.email.toLowerCase();
      if (!anfrageIp.erlaubt(req.ip) || !anfrageMail.erlaubt(email)) return reply.code(202).send(gleich);
      const r = await za.anfragen({ email, name: p.data.name || null, zweck: p.data.zweck, text: p.data.text || null });
      if (r === "neu" && d.mail && d.appOrigin) {
        const m = anfrageAdminText(d.appOrigin, ZWECK_TEXT[p.data.zweck], await za.offen());
        for (const a of await za.adminAdressen()) d.mail(a, m.betreff, m.text).catch((e: unknown) => app.log.error({ err: { message: (e as Error).message } }, "Mail an Verwaltung fehlgeschlagen"));
      }
      return reply.code(202).send(gleich);
    });
    const verwaltung = (req: FastifyRequest, reply: FastifyReply) => {
      const k = brauchtKonto(req, reply); if (!k) return null;
      if (k.rolle !== "admin" && k.rolle !== "moderator") { void reply.code(403).send(fehler("ungueltige_anfrage", "Nur für die Verwaltung")); return null; }
      return k;
    };
    app.get("/api/zugang/anfragen", async (req, reply) => {
      if (!verwaltung(req, reply)) return reply;
      reply.header("cache-control", "private, no-store");
      return { anfragen: await za.liste(), zwecke: ZWECK_TEXT };
    });
    app.post<{ Params: { id: string } }>("/api/zugang/anfragen/:id", async (req, reply) => {
      const k = verwaltung(req, reply); if (!k) return reply;
      const p = z.object({ annehmen: z.boolean(), grund: z.string().trim().max(300).nullable().optional() }).strict().safeParse(req.body);
      if (!p.success || !z.uuid().safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "annehmen: true/false, Grund höchstens 300 Zeichen"));
      const grund = p.data.grund || null;
      const wort = textPruefen(grund); if (wort) return reply.code(400).send(fehler("ungueltige_anfrage", wort));
      const a = await za.entscheiden(req.params.id, k.id, p.data.annehmen, grund);
      if (!a) return reply.code(404).send(fehler("nicht_gefunden", "Anfrage nicht gefunden oder schon entschieden"));
      let gesendet = false;
      if (p.data.annehmen) {
        const code = await d.konten.einladungErstellen({ email: a.email, rolle: "nutzer", von: k.id, tage: 14 });
        if (d.mail && d.appOrigin) { const m = anfrageAngenommenText(`${d.appOrigin}/?einladung=${code}`, code); await d.mail(a.email, m.betreff, m.text).then(() => { gesendet = true; }).catch(() => {}); }
      } else if (d.mail) { const m = anfrageAbgelehntText(grund); await d.mail(a.email, m.betreff, m.text).then(() => { gesendet = true; }).catch(() => {}); }
      return { ok: true, mailGesendet: gesendet };
    });
  }

  // ---- Fehler melden ----
  if (d.fehlerberichte) {
    const fb = d.fehlerberichte;
    app.post("/api/fehler/melden", { logLevel: "warn" }, async (req, reply) => {
      const p = z.object({
        text: z.string().trim().min(10).max(2000),
        kontext: z.object({ seite: z.string().max(60).optional(), geraet: z.string().max(200).optional(), version: z.string().max(40).optional(), fenster: z.string().max(20).optional() }).strict().optional(),
        dauerMs: z.number().int().min(0), webseite: z.string().max(0).optional(),
      }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Bitte mindestens 10 Zeichen beschreiben (höchstens 2000)."));
      if (p.data.dauerMs < FEHLER_GRENZEN.minSekunden * 1000) return reply.code(400).send(fehler("ungueltige_anfrage", "Das ging zu schnell – bitte kurz beschreiben, was passiert ist."));
      const wort = textPruefen(p.data.text); if (wort) return reply.code(400).send(fehler("ungueltige_anfrage", wort));
      const ipHash = await fb.ipHash(req.ip);
      const r = await fb.melden(req.konto?.id ?? null, ipHash, p.data.text, p.data.kontext ?? null);
      if (r.art === "zu_oft") return reply.code(429).send(fehler("ungueltige_anfrage", "Danke! Du hast in der letzten Stunde schon einen Fehler gemeldet – bitte später wieder."));
      if (r.art === "voll") return reply.code(429).send(fehler("ungueltige_anfrage", "Gerade kommen sehr viele Meldungen an – bitte später noch einmal."));
      if (r.art === "ok" && d.mail && d.appOrigin) {
        const k = p.data.kontext ?? {};
        const m = fehlerberichtText({
          text: p.data.text, kontext: [k.seite && `Seite ${k.seite}`, k.fenster && `Fenster ${k.fenster}`, k.version && `Version ${k.version}`, k.geraet].filter(Boolean).join(" · ") || "–",
          konto: req.konto ? req.konto.email : "nicht angemeldet", app: d.appOrigin,
          sperreKonto: req.konto ? `${d.appOrigin}/api/fehler/sperre?t=${await fb.token(r.id, "konto")}` : null,
          sperreIp: `${d.appOrigin}/api/fehler/sperre?t=${await fb.token(r.id, "ip")}`,
        });
        const za = d.zugangsAnfragen;
        const admins = za ? await za.adminAdressen() : [];
        for (const a of admins) d.mail(a, m.betreff, m.text).catch((e: unknown) => app.log.error({ err: { message: (e as Error).message } }, "Mail Fehlerbericht fehlgeschlagen"));
      }
      return reply.code(201).send({ ok: true, hinweis: "Danke! Dein Bericht ist angekommen." }); // auch bei Sperre gleich (nichts verraten)
    });
    // Sperr-Link aus der Mail: GET zeigt nur eine Bestätigung (Mail-Programme rufen Links teils automatisch ab), POST sperrt
    const seite = (titel: string, inhalt: string) => `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titel}</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;color:#e5e7eb;background:#111827}button{font:inherit;padding:.6rem 1.2rem;border-radius:10px;border:0;background:#dc2626;color:#fff}</style></head><body>${inhalt}</body></html>`;
    const tokenAus = (x: unknown) => (typeof x === "string" && /^[0-9a-f-]{36}\.(konto|ip)\.\d+\.[A-Za-z0-9_-]+$/.test(x) ? x : null);
    app.get("/api/fehler/sperre", async (req, reply) => {
      const t = tokenAus((req.query as Record<string, unknown>).t);
      const g = t ? await fb.tokenPruefen(t) : null;
      reply.type("text/html; charset=utf-8").header("cache-control", "no-store");
      if (!g) return reply.code(400).send(seite("Link ungültig", "<p>Der Link ist ungültig oder abgelaufen.</p>"));
      return seite("Sperren bestätigen", `<h1>${g.art === "konto" ? "Konto" : "IP-Adresse"} sperren?</h1><p>Weitere Fehlerberichte von ${g.art === "konto" ? "diesem Konto" : "dieser IP-Adresse"} werden 30 Tage lang verworfen (die Person merkt davon nichts).</p><form method="post" action="/api/fehler/sperre"><input type="hidden" name="t" value="${t}"><button>Ja, 30 Tage sperren</button></form>`);
    });
    app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string", bodyLimit: 16_384 }, (_req, body, done) => { done(null, Object.fromEntries(new URLSearchParams(String(body)))); });
    app.post("/api/fehler/sperre", async (req, reply) => {
      const t = tokenAus((req.body as Record<string, unknown> | null)?.t);
      const g = t ? await fb.tokenPruefen(t) : null;
      reply.type("text/html; charset=utf-8").header("cache-control", "no-store");
      if (!g || !(await fb.sperren(g.berichtId, g.art))) return reply.code(400).send(seite("Nicht möglich", "<p>Der Link ist ungültig oder abgelaufen.</p>"));
      return seite("Gesperrt", `<h1>Gesperrt</h1><p>${g.art === "konto" ? "Das Konto" : "Die IP-Adresse"} ist für 30 Tage für Fehlerberichte gesperrt. Aufheben kannst du das in der App unter Einstellungen → Moderation.</p>`);
    });
    const verwaltungF = (req: FastifyRequest, reply: FastifyReply) => {
      const k = brauchtKonto(req, reply); if (!k) return null;
      if (k.rolle !== "admin" && k.rolle !== "moderator") { void reply.code(403).send(fehler("ungueltige_anfrage", "Nur für die Verwaltung")); return null; }
      return k;
    };
    app.get("/api/fehler", async (req, reply) => {
      if (!verwaltungF(req, reply)) return reply;
      reply.header("cache-control", "private, no-store");
      return { berichte: await fb.liste() };
    });
    app.post<{ Params: { id: string } }>("/api/fehler/:id", async (req, reply) => {
      if (!verwaltungF(req, reply)) return reply;
      const p = z.object({ aktion: z.enum(["erledigt", "konto_sperren", "ip_sperren", "konto_frei", "ip_frei"]) }).strict().safeParse(req.body);
      if (!p.success || !z.uuid().safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "Aktion ungültig"));
      const a = p.data.aktion;
      const ok = a === "erledigt" ? await fb.erledigt(req.params.id) : await fb.sperren(req.params.id, a.startsWith("konto") ? "konto" : "ip", a.endsWith("frei"));
      return ok ? { ok: true } : reply.code(404).send(fehler("nicht_gefunden", "Bericht nicht gefunden (oder ohne Konto)"));
    });
  }

  // ---- Funken-Geschenke: Admins schenken, die App des Empfängers löst ein ----
  if (d.geschenke) {
    const gs = d.geschenke;
    app.get("/api/geschenke", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      reply.header("cache-control", "private, no-store");
      return { geschenke: await gs.offene(k.id) };
    });
    app.post<{ Params: { id: string } }>("/api/geschenke/:id/einloesen", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (!z.uuid().safeParse(req.params.id).success) return reply.code(400).send(fehler("ungueltige_anfrage", "Geschenk ungültig"));
      const alsFunken = z.object({ alsFunken: z.boolean().optional() }).strict().safeParse(req.body ?? {});
      if (!alsFunken.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Anfrage ungültig"));
      const r = await gs.einloesen(k.id, req.params.id, alsFunken.data.alsFunken === true);
      if (!r) return reply.code(409).send(fehler("ungueltige_anfrage", "Geschenk schon eingelöst"));
      return r;
    });
    // Freunde schenken Laden-Teile; der Schenker bucht den Preis danach als Ausgabe im eigenen Spielstand
    app.post("/api/geschenke/teil", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ freund: z.uuid(), teil: z.string().min(3).max(60) }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Freund und Teil angeben"));
      const an = await gs.empfaenger(k.id, { freund: p.data.freund });
      if (!an || an.id === k.id) return reply.code(404).send(fehler("ungueltige_anfrage", "Nur an Freunde"));
      const r = await gs.teilSchenken(k.id, an.id, p.data.teil);
      if (r === "unbekannt") return reply.code(400).send(fehler("ungueltige_anfrage", "Dieses Teil kann man nicht verschenken"));
      if (r === "tagesgrenze") return reply.code(429).send(fehler("ungueltige_anfrage", `Höchstens ${FREUNDES_GESCHENK_JE_TAG} ✦ Warenwert je Tag verschenken`));
      return r;
    });
    const nurAdmin = (req: FastifyRequest, reply: FastifyReply) => {
      const k = brauchtKonto(req, reply); if (!k) return null;
      if (k.rolle !== "admin") { void reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Admins")); return null; }
      reply.header("cache-control", "private, no-store");
      return k;
    };
    app.get("/api/admin/geschenke", async (req, reply) => {
      const k = nurAdmin(req, reply); if (!k) return reply;
      return { geschenke: await gs.liste(k.id), grenzen: GESCHENK_GRENZEN };
    });
    app.post("/api/admin/geschenk", async (req, reply) => {
      const k = nurAdmin(req, reply); if (!k) return reply;
      const p = z.object({
        freund: z.uuid().optional(), email: z.string().trim().email().max(200).optional(),
        anzahl: z.number().int().min(1).max(GESCHENK_GRENZEN.maxJeGeschenk), grund: z.string().trim().max(120).optional(), mail: z.boolean().optional(),
      }).strict().refine((x) => Boolean(x.freund) !== Boolean(x.email), "freund oder email").safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Freund oder E-Mail-Adresse und 1–500 Funken angeben"));
      const grund = p.data.grund || null;
      if (grund && grundPruefen(grund)) return reply.code(400).send(fehler("ungueltige_anfrage", "Anlass enthält unerlaubte Wörter"));
      const an = await gs.empfaenger(k.id, p.data);
      // Gleiche Antwort für „kein Konto“ und „kein Freund“ – die Adresse eines Fremden wird nicht bestätigt
      if (!an || an.id === k.id) return reply.code(404).send(fehler("ungueltige_anfrage", "Kein passendes Konto gefunden"));
      const id = await gs.schenken(k.id, an.id, p.data.anzahl, grund);
      if (id === "tagesgrenze") return reply.code(429).send(fehler("ungueltige_anfrage", `Höchstens ${GESCHENK_GRENZEN.maxJeTag} ✦ je Tag verschenken`));
      let gesendet = false;
      if (p.data.mail !== false && d.mail && d.appOrigin) {
        const m = geschenkText(p.data.anzahl, grund, d.appOrigin);
        await d.mail(an.email, m.betreff, m.text).then(() => { gesendet = true; }).catch((e: unknown) => app.log.error({ err: { message: (e as Error).message } }, "Mail Geschenk fehlgeschlagen"));
      }
      return { id, gesendet };
    });
  }

  // ---- Extras: Ko-fi-Willkommenspakete und Vergabe durch die Verwaltung – reine Optik ----
  if (d.extras) {
    const ex = d.extras;
    app.get("/api/extras", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      reply.header("cache-control", "private, no-store");
      return { gegenstaende: await ex.liste(k.id, k.email, d.kofiTiers === true) };
    });
    // Kiezkollektionen: vergebene Etappen lesen und eine erfüllte Etappe vergeben (Zeitregeln prüft der Server)
    app.get("/api/konto/benachrichtigungen", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      reply.header("cache-control", "private, no-store");
      return { mailKollektion: await ex.mailKollektion(k.id), mailMoeglich: Boolean(d.mail) };
    });
    app.put("/api/konto/benachrichtigungen", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      const p = z.object({ mailKollektion: z.boolean() }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Einstellung ungültig"));
      await ex.mailKollektionSetzen(k.id, p.data.mailKollektion);
      return { mailKollektion: p.data.mailKollektion };
    });
    app.get("/api/kollektionen", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      reply.header("cache-control", "private, no-store");
      return { aktiv: d.kollektionen !== false, etappen: await ex.etappen(k.id) };
    });
    app.post("/api/kollektionen/etappe", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (d.kollektionen === false) return reply.code(409).send(fehler("ungueltige_anfrage", "Kollektionen sind ausgeschaltet"));
      const datum = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
      const p = z.object({ kollektion: z.string().min(1).max(40), etappe: z.number().int().min(0).max(2), start: datum, tag: datum }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Kollektion, Etappe, Start und Tag angeben"));
      const r = await ex.etappeVergeben(k.id, p.data.kollektion, p.data.etappe, p.data.start, p.data.tag, d.jetzt());
      if ("fehler" in r) return reply.code(409).send(fehler("ungueltige_anfrage", r.fehler));
      // Nur bei der ersten Vergabe und nur auf Wunsch: E-Mail an das eigene Konto (ohne Ort, ohne Aktionen)
      if (r.ergebnis === "neu" && d.mail && d.appOrigin && await ex.mailKollektion(k.id)) {
        const kol = kollektion(p.data.kollektion)!;
        const m = kollektionText(kol.name, p.data.etappe, kol.etappen[p.data.etappe]!.belohnung, d.appOrigin);
        void d.mail(k.email, m.betreff, m.text).catch((e: unknown) => app.log.error({ err: { message: (e as Error).message } }, "Mail Kollektion fehlgeschlagen"));
      }
      return r;
    });
    // Ko-fi ruft das ohne Sitzung auf (Formular mit Feld „data“ = JSON). Nur mit passendem Verification Token.
    app.post("/api/kofi/webhook", { logLevel: "warn" }, async (req, reply) => {
      if (!d.kofiToken) return reply.code(503).send(fehler("quelle_ausgefallen", "Ko-fi ist nicht eingerichtet"));
      let x: Record<string, unknown> | null = null;
      try { const roh = (req.body as Record<string, unknown> | null)?.data; x = typeof roh === "string" ? JSON.parse(roh) as Record<string, unknown> : null; } catch { x = null; }
      const r = await kofiNachricht(x);
      if (r === "token") return reply.code(401).send(fehler("ungueltige_anfrage", "Token ungültig"));
      return { ok: true };
    });
    /** Ein Weg für echte und simulierte Ko-fi-Nachrichten: Token prüfen, nur Mitgliedschaften mit bekannter Stufe zählen. */
    const kofiNachricht = async (x: Record<string, unknown> | null) => {
      if (!x || typeof x.verification_token !== "string" || !tokenGleich(x.verification_token, d.kofiToken ?? "")) return "token" as const;
      // Stufen aus: Nachricht annehmen (Ko-fi wiederholt sonst), aber nichts speichern und nichts zuordnen – auch keine Adresse
      if (d.kofiTiers !== true) return "aus" as const;
      const stufe = stufeAus(x.tier_name);
      if (x.type === "Subscription" && stufe && typeof x.email === "string" && typeof x.message_id === "string" && x.message_id.length <= 100) {
        const r = await ex.kofiEingang(x.message_id, x.email, stufe);
        app.log.info({ kofi: r, stufe, simuliert: x.message_id.startsWith("sim-") }, "Ko-fi-Mitgliedschaft"); // keine Adresse im Protokoll
        return r;
      }
      return "ignoriert" as const;
    };
    // Testweg ohne Geld: schickt eine Ko-fi-Mitgliedschaft mit gewählter Stufe und Adresse durch denselben Server-Weg
    app.post("/api/admin/kofi/simulieren", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (k.rolle !== "admin") return reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Admins"));
      if (!d.kofiToken) return reply.code(503).send(fehler("quelle_ausgefallen", "Ko-fi ist nicht eingerichtet (KOFI_VERIFICATION_TOKEN fehlt)"));
      if (d.kofiTiers !== true) return reply.code(409).send(fehler("ungueltige_anfrage", "Ko-fi-Stufen sind ausgeschaltet (KOFI_TIERS_AKTIV)"));
      const p = z.object({ email: z.string().trim().email().max(200), stufe: z.enum(Object.keys(STUFEN) as [Stufe, ...Stufe[]]) }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "E-Mail-Adresse und Stufe angeben"));
      const name = { fruehschicht: "Frühschicht", liniencrew: "Liniencrew", kiezatelier: "Kiezatelier" }[p.data.stufe];
      const ergebnis = await kofiNachricht({ verification_token: d.kofiToken, type: "Subscription", tier_name: name, email: p.data.email, message_id: `sim-${randomUUID()}` });
      return { ergebnis, stufe: p.data.stufe };
    });
    // Admin entfernt die eigenen Ko-fi-Stücke wieder (zum erneuten Testen des Abholens) – nur das eigene Konto
    app.delete("/api/admin/extras/ich", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (k.rolle !== "admin") return reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Admins"));
      return { entfernt: await ex.entfernen(k.id, k.email) };
    });
    app.post("/api/admin/extras", async (req, reply) => {
      const k = brauchtKonto(req, reply); if (!k) return reply;
      if (k.rolle !== "admin") return reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Admins"));
      const p = z.object({
        freund: z.uuid().optional(), email: z.string().trim().email().max(200).optional(),
        stufe: z.enum(Object.keys(STUFEN) as [Stufe, ...Stufe[]]).optional(),
        gegenstaende: z.array(z.string().refine((g) => ALLE_EXTRAS.includes(g))).max(ALLE_EXTRAS.length).optional(),
      }).strict().refine((v) => Boolean(v.freund) !== Boolean(v.email) && Boolean(v.stufe || v.gegenstaende?.length), "Empfänger und Stufe/Teile").safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "Freund oder E-Mail-Adresse und eine Stufe oder Teile angeben"));
      if (p.data.stufe && d.kofiTiers !== true) return reply.code(409).send(fehler("ungueltige_anfrage", "Ko-fi-Stufen sind ausgeschaltet – einzelne Teile auswählen"));
      const an = d.geschenke ? await d.geschenke.empfaenger(k.id, p.data) : null;
      if (!an) return reply.code(404).send(fehler("ungueltige_anfrage", "Kein passendes Konto gefunden"));
      const teile = [...new Set([...(p.data.stufe ? STUFEN[p.data.stufe] : []), ...(p.data.gegenstaende ?? [])])];
      return { neu: await ex.vergeben(an.id, teile, "verwaltung"), teile };
    });
  }

  // ---- Betrieb: Zugangsschalter, Statistik, Leistung (nur admin) ----
  if (d.betrieb) {
    const b = d.betrieb;
    const admin = (req: FastifyRequest, reply: FastifyReply) => {
      const k = brauchtKonto(req, reply); if (!k) return null;
      if (k.rolle !== "admin") { void reply.code(403).send(fehler("ungueltige_anfrage", "Nur für Admins")); return null; }
      reply.header("cache-control", "private, no-store");
      return k;
    };
    app.get("/api/admin/betrieb", async (req, reply) => {
      if (!admin(req, reply)) return reply;
      const q = z.object({ stunden: z.coerce.number().int().min(1).max(24 * 30).default(24) }).safeParse(req.query);
      const stunden = q.success ? q.data.stunden : 24;
      const [statistik, jetzt, verlauf, an] = await Promise.all([b.statistik(), b.messen(false), b.verlauf(stunden), b.empfaenger()]);
      return { zugang: b.zugang(), statistik, jetzt, verlauf, schwellen: SCHWELLEN, alarme: b.alarme(jetzt, statistik.konten.neu24h), bericht: { empfaenger: an.length, mail: Boolean(d.mail) } };
    });
    app.put("/api/admin/zugang", async (req, reply) => {
      const k = admin(req, reply); if (!k) return reply;
      const p = z.object({ nurMitAnmeldung: z.boolean(), registrierungFrei: z.boolean() }).strict().safeParse(req.body);
      if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", "nurMitAnmeldung und registrierungFrei angeben"));
      return { zugang: await b.zugangSetzen(p.data, k.id) };
    });
    const berichtBegrenzer = new Begrenzer(3, 60 * 60_000);
    app.post("/api/admin/bericht", async (req, reply) => {
      const k = admin(req, reply); if (!k) return reply;
      if (!d.mail) return reply.code(503).send(fehler("quelle_ausgefallen", "E-Mail-Versand ist nicht eingerichtet"));
      if (!berichtBegrenzer.erlaubt(k.id)) return reply.code(429).send(fehler("ungueltige_anfrage", "Höchstens 3 Berichte je Stunde"));
      const jetzt = await b.messen(false);
      const st = await b.statistik();
      return { gesendet: await b.berichtSenden(b.alarme(jetzt, st.konten.neu24h), jetzt) };
    });
  }
}
