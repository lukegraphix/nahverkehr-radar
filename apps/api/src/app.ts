import Fastify, { type FastifyInstance } from "fastify";
import type pg from "pg";
import { z } from "zod";
import {
  ALLE_VERKEHRSMITTEL, VERTRAGSVERSION,
  type BoardAntwort, type Ereignis, type FahrtDetail, type FahrzeugeAntwort, type Fehlerantwort, type NearbyAntwort,
  type OffiziellerHinweis, type OrteAntwort, type Quellenstatus, type Reise, type ReiseAntwort, type StatusAntwort, type Verkehrsmittel,
} from "@radar/contracts";
import { ereignisAus, fahrtAus, jeRichtungBegrenzen, nurEigeneStation, zusammenfuehren } from "./abbildung.ts";
import { dekodieren, meter } from "./geometrie.ts";
import { steigHinweis } from "./steigseite.ts";
import { fahrzeugeMitHalt } from "./fahrzeughalt.ts";
import { abgleichen, dbfStationsName, ersatzverkehrHinweise, type DbfClient } from "./dbf.ts";
import { ereignisseVerschieben, fahrtVerschieben, fahrzeugeVerschieben, Verspaetungen } from "./verspaetungen.ts";
import { reiseAktualisieren } from "./reiseLive.ts";
import { verkehrsmittelAus } from "@radar/contracts";
import type { AktiverStand, HalteIndex } from "./halte.ts";
import { RouterFehler, type Motis } from "./motis.ts";
import { FahrzeugKacheln } from "./fahrzeugkacheln.ts";
import { halteAufbereiten } from "./steiglage.ts";
import { erlaubt, fahrzeugAus, motisModi, ortAus, platzhalterErsetzen, reiseAus, sortieren } from "./reise.ts";
import type { Wachen } from "./wachen.ts";
import { besterAusstieg, einstiegFinden, fahrtLeg, halteDerFahrt, itinerary } from "./mitfahrt.ts";

export interface Abhaengigkeiten {
  halte: HalteIndex;
  motis: Motis;
  dbf: DbfClient;
  jetzt?: () => Date;
  logger?: boolean;
  wachen?: Wachen | null;
  /** Öffentlicher VAPID-Schlüssel; null = Push nicht eingerichtet. */
  vapidPublic?: string | null;
  /** Datenbank für Betriebszustand (Wartung); ohne bleibt „wartung“ aus. */
  db?: pg.Pool | null;
  /** Proxys, deren X-Forwarded-For gilt (Fastify trustProxy); false = keine. */
  trustProxy?: string | boolean;
  /** Nur für Tests: Ziel der Logausgabe. */
  logStream?: NodeJS.WritableStream;
}

const vmListe = z.string().transform((s, ctx) => {
  const teile = s.split(",").filter(Boolean);
  for (const t of teile) {
    if (!ALLE_VERKEHRSMITTEL.includes(t as Verkehrsmittel)) {
      ctx.addIssue({ code: "custom", message: `unbekanntes Verkehrsmittel: ${t}` });
      return z.NEVER;
    }
  }
  return teile as Verkehrsmittel[];
});

const NearbyQuery = z.object({
  lat: z.coerce.number().min(47).max(55.5),
  lon: z.coerce.number().min(5.5).max(15.5),
  radius: z.coerce.number().int().min(100).max(3000).default(1000),
  minuten: z.coerce.number().int().min(5).max(120).default(30),
  vm: vmListe.optional(),
  zeit: z.iso.datetime().optional(), // nur für Tests und Vorschau, sonst "jetzt"
});
const Wegpunkt = z.union([
  z.object({ haltId: z.string().min(1).max(64) }).strict(),
  z.object({ lat: z.number().min(47).max(55.5), lon: z.number().min(5.5).max(15.5), name: z.string().max(200).optional() }).strict(),
]);
const ReiseBody = z.object({
  von: Wegpunkt,
  nach: Wegpunkt,
  zeit: z.iso.datetime().optional(),
  ankunft: z.boolean().optional(),
  verkehrsmittel: z.array(z.enum(ALLE_VERKEHRSMITTEL as unknown as [Verkehrsmittel, ...Verkehrsmittel[]])).max(9).optional(),
  umstiegsreserveMin: z.number().int().min(0).max(15).optional(),
}).strict();
const MitFahrtBody = z.object({
  fahrtId: z.string().min(1).max(128),
  einstiegHaltId: z.string().min(1).max(64).optional(),
  ausstiegHaltId: z.string().min(1).max(64).optional(),
  nach: Wegpunkt.optional(),
  umstiegsreserveMin: z.number().int().min(0).max(15).optional(),
}).strict().refine((b) => Boolean(b.ausstiegHaltId) !== Boolean(b.nach), "entweder ausstiegHaltId oder nach angeben");

const OrteQuery = z.object({
  q: z.string().trim().min(2).max(100),
  lat: z.coerce.number().min(47).max(55.5).optional(),
  lon: z.coerce.number().min(5.5).max(15.5).optional(),
});
const FahrzeugQuery = z.object({
  bbox: z.string().transform((s, ctx) => {
    const z4 = s.split(",").map(Number);
    if (z4.length !== 4 || z4.some((x) => !Number.isFinite(x))) { ctx.addIssue({ code: "custom", message: "bbox=minLat,minLon,maxLat,maxLon" }); return z.NEVER; }
    return z4 as [number, number, number, number];
  }),
  zoom: z.coerce.number().min(10).max(20),
});

const Koordinate = z.object({ lat: z.number().min(47).max(55.5), lon: z.number().min(5.5).max(15.5) }).strict();
const GehwegBody = z.object({ von: Koordinate, nach: Koordinate, vergleich: z.array(Koordinate).max(8).optional() }).strict();
const FusswegBody = z.object({ von: Koordinate, halte: z.array(z.string().min(1).max(64)).min(1).max(40) }).strict();
const WacheBody = z.object({
  fahrtId: z.string().min(1).max(128), haltId: z.string().min(1).max(64), haltName: z.string().min(1).max(200), linie: z.string().max(40),
  abfahrtGeplant: z.iso.datetime(), abfahrtErwartet: z.iso.datetime().nullable().optional(),
  gehMin: z.number().int().min(0).max(60), zugangMin: z.number().int().min(0).max(15), reserveMin: z.number().int().min(0).max(30),
  reiseEnde: z.iso.datetime(),
  abo: z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }) }),
}).strict();
const GehzeitBody = z.object({ gehMin: z.number().int().min(0).max(60) }).strict();
const LiveBody = z.object({
  aktiv: z.boolean(),
  schritte: z.array(z.object({ zeit: z.iso.datetime(), titel: z.string().min(1).max(60), text: z.string().max(140) }).strict()).max(12).optional(),
}).strict();

const BoardQuery = z.object({
  halt: z.string().min(1).max(64).optional(),
  schluessel: z.string().min(3).max(200).optional(),
  minuten: z.coerce.number().int().min(5).max(240).default(60),
  zeit: z.iso.datetime().optional(),
}).refine((q) => q.halt || q.schluessel, "halt oder schluessel angeben");

/** ~100 m Raster: Die API sieht nie die exakte Position (Datenmodell: grobe Kartenzelle). */
export function zelle(lat: number, lon: number): { lat: number; lon: number } {
  return { lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 };
}

/**
 * Verständliche deutsche Meldung für ungültige Anfragen (statt der englischen zod-Texte).
 * Koordinaten außerhalb des Fahrplangebiets bekommen einen eigenen Hinweis.
 */
export function pruefText(e: z.ZodError): string {
  const felder = e.issues.map((i) => String(i.path.at(-1) ?? ""));
  if (felder.some((f) => f === "lat" || f === "lon")) return "Dieser Ort liegt außerhalb Deutschlands – das Radar kennt nur den deutschen Fahrplan.";
  const namen: Record<string, string> = { zeit: "Zeitangabe", radius: "Umkreis", minuten: "Zeitraum", vm: "Verkehrsmittel", halt: "Haltestelle", q: "Suchbegriff", zoom: "Kartenausschnitt" };
  const genannt = [...new Set(felder.filter(Boolean).map((f) => namen[f] ?? f))];
  return genannt.length ? `Ungültige Angabe: ${genannt.join(", ")}.` : "Ungültige Anfrage.";
}

export function buildApp(d: Abhaengigkeiten): FastifyInstance {
  const jetzt = d.jetzt ?? (() => new Date());
  const verspaetungen = new Verspaetungen();
  const app = Fastify({
    // Hinter dem eigenen HTTPS-Proxy (Coolify/Traefik, Caddy) die echte Client-IP nehmen – nur von Proxys im
    // privaten Netz; die API selbst ist nicht direkt veröffentlicht (compose: expose). TRUST_PROXY=aus schaltet ab.
    trustProxy: d.trustProxy ?? "loopback,linklocal,uniquelocal",
    // Datenschutz: keine Query-Strings (Koordinaten, Haltewahl) in Logs, nur Route und Status.
    logger: d.logger === false ? false : {
      level: "info",
      ...(d.logStream ? { stream: d.logStream } : {}),
      serializers: {
        req: (req) => ({ method: req.method, route: req.routeOptions?.url ?? "?" }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    },
  });

  app.addHook("onSend", async (req, reply) => {
    // Kontobezogene Antworten nie zwischenspeichern (Proxy, geteilte Geräte)
    if (req.url.startsWith("/api/") && !reply.hasHeader("cache-control") && (req.headers.cookie?.includes("radar_sitzung=") || req.method !== "GET")) reply.header("cache-control", "private, no-store");
    reply.header("x-content-type-options", "nosniff");
    // HTTPS erzwingen, sobald die Anfrage per HTTPS kam (hinter dem Proxy über X-Forwarded-Proto); nur dieser Host
    if (req.protocol === "https") reply.header("strict-transport-security", "max-age=15552000");
    reply.header("referrer-policy", "no-referrer");
    reply.header("permissions-policy", "geolocation=(self), camera=(), microphone=()");
    reply.header("content-security-policy",
      "default-src 'self'; img-src 'self' data: blob:; worker-src 'self' blob:; child-src blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
  });

  function fehler(code: Fehlerantwort["code"], text: string, quellen?: Quellenstatus[]): Fehlerantwort {
    return { fehler: text, code, ...(quellen ? { quellen } : {}) };
  }

  /** Wartungseintrag aus der DB, 15 s zwischengespeichert. */
  let wartungCache: { um: number; wert: { grund: string; bis: string | null } | null } = { um: 0, wert: null };
  async function wartung(): Promise<{ grund: string; bis: string | null } | null> {
    if (Date.now() - wartungCache.um < 15_000 || !d.db) return wartungCache.wert;
    try {
      const r = await d.db.query<{ wert: { grund: string; bis: string | null } }>("SELECT wert FROM betrieb WHERE schluessel = 'wartung' AND um > now() - interval '6 hours'");
      wartungCache = { um: Date.now(), wert: r.rows[0]?.wert ?? null };
    } catch { wartungCache = { um: Date.now(), wert: null }; }
    return wartungCache.wert;
  }

  async function quellen(stand: AktiverStand | null, routerOk?: boolean): Promise<Quellenstatus[]> {
    const t = jetzt();
    const iso = t.toISOString();
    const ok = routerOk ?? (await d.motis.istGesund());
    const liste: Quellenstatus[] = [];
    if (!stand) {
      liste.push({ id: "fahrplan", zustand: "ausgefallen", hinweis: "Kein Fahrplan geladen", datenstand: null, gueltigBis: null, geprueftUm: iso });
    } else {
      const restTage = (Date.parse(`${stand.gueltigBis}T23:59:59Z`) - t.getTime()) / 86_400_000;
      liste.push({
        id: "fahrplan",
        zustand: restTage < 0 ? "ausgefallen" : restTage < 3 ? "eingeschraenkt" : "ok",
        hinweis: restTage < 0 ? "Fahrplan abgelaufen" : restTage < 3 ? `Fahrplan gilt nur noch bis ${stand.gueltigBis}` : null,
        datenstand: stand.name,
        gueltigBis: stand.gueltigBis,
        geprueftUm: iso,
      });
    }
    // Geplante Wartung (automatisches Fahrplan-Update) ist ein eigener, erklärter Zustand – keine Störung
    const w = await wartung();
    liste.push(w && !ok
      ? { id: "router", zustand: "wartung", hinweis: `Der Fahrplan wird gerade aktualisiert – Verbindungen und Abfahrten ${w.bis ? `ab ca. ${new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(w.bis))} Uhr` : "in Kürze"} wieder verfügbar.`, datenstand: stand?.name ?? null, gueltigBis: null, geprueftUm: iso }
      : { id: "router", zustand: ok ? "ok" : "ausgefallen", hinweis: ok ? null : "Abfahrten und Routen derzeit nicht abrufbar", datenstand: stand?.name ?? null, gueltigBis: null, geprueftUm: iso });
    liste.push({
      id: "echtzeit", zustand: "deaktiviert", hinweis: "Kein Echtzeit-Datenstrom (GTFS-Realtime) eingebunden – Planzeiten; Verspätungen und Ausfälle nur an Bahnhöfen aus der Bahnhofstafel, falls eingerichtet",
      datenstand: null, gueltigBis: null, geprueftUm: iso,
    });
    liste.push(d.dbf.status(t));
    return liste;
  }

  /**
   * Gleise und Prognosen aus der eigenen DBF-Instanz für Zugabschnitte, die bald abfahren (≤ 3 h; DBF kennt nur die
   * nächsten Stunden). Nur eindeutige Zuordnungen (abgleichen), geteilter 60-s-Cache und Budget wie bei der Tafel.
   */
  async function gleiseErgaenzen(r: Reise): Promise<Reise> {
    if (!d.dbf.konfiguriert) return r;
    const t = jetzt().getTime();
    const abschnitte = await Promise.all(r.abschnitte.map(async (a) => {
      if (a.art !== "fahrt" || !["fernzug", "regionalzug", "s_bahn"].includes(a.verkehrsmittel)) return a;
      const ab = Date.parse(a.einstieg.zeit.erwartet ?? a.einstieg.zeit.geplant);
      if (ab < t - 5 * 60_000 || ab > t + 3 * 3_600_000) return a;
      const tafel = await d.dbf.abfahrten(dbfStationsName(a.einstieg.name));
      if (!tafel.abfahrten) return a;
      const e: Ereignis = {
        fahrtId: a.fahrtId, art: "abfahrt", halt: { id: a.einstieg.haltId, name: a.einstieg.name, steig: a.einstieg.steig, steigGeplant: a.einstieg.steig },
        linie: a.linie, verkehrsmittel: a.verkehrsmittel, richtung: a.richtung, betreiber: a.betreiber, zeit: a.einstieg.zeit,
        ausfall: a.ausfall, haltEntfaellt: false, quellen: ["fahrplan"],
      };
      const m = abgleichen([e], tafel.abfahrten, new Date(tafel.abgerufenUm)).ereignisse[0]!;
      if (!m.quellen.includes("dbf")) return a;
      verspaetungen.ausEreignissen([m]);
      return { ...a, ausfall: m.ausfall, einstieg: { ...a.einstieg, steig: m.halt.steig ?? a.einstieg.steig, zeit: m.zeit }, ...(m.hinweise ? { hinweise: m.hinweise } : {}) };
    }));
    return { ...r, abschnitte };
  }

  // Haltestellenmitte zu jedem Steig; Testattrappen ohne Lage ergänzen nichts
  const ortVon = (id: string) => (d.halte as Partial<HalteIndex>).ort?.(id) ?? null;

  /** Überwege an Fußwegen ergänzen (OSM). */
  async function ueberwegeErgaenzen(r: Reise): Promise<Reise> {
    const fuss = r.abschnitte.map((a, i) => ({ a, i })).filter((x) => x.a.art === "fuss" && x.a.verlauf.polyline);
    if (!fuss.length) return r;
    // auch ohne Überwege-Tabelle sinnvoll: Seite des Steigs
    const linien = fuss.map(({ a }) => (a.art === "fuss" ? (dekodieren(a.verlauf.polyline, a.verlauf.praezision) as [number, number][]) : []));
    const treffer = await d.halte.ueberwegeEntlang(linien);
    const abschnitte = [...r.abschnitte];
    // Überwege um jeden folgenden Einstiegs-Steig (auch abseits des Wegs, z. B. große Plätze)
    const umSteig = await Promise.all(fuss.map(({ i }) => { const n = r.abschnitte[i + 1]; return n?.art === "fahrt" && (n.verkehrsmittel === "tram" || n.verkehrsmittel === "bus") ? d.halte.ueberwegeUm(n.einstieg) : Promise.resolve([]); }));
    fuss.forEach(({ a, i }, k) => {
      if (a.art !== "fuss") return;
      const uw = treffer[k]!;
      const fuerHinweis = [...uw, ...umSteig[k]!.filter((x) => !uw.some((y) => y.lat === x.lat && y.lon === x.lon))];
      // Folgt ein Einstieg: auf welcher Straßenseite liegt der Steig, wo sicher queren
      const n = r.abschnitte[i + 1];
      // Nur Tram und Bus: Bahnsteige von Zügen/U-Bahn liegen in Stationen, „Straßenseite“ wäre irreführend
      const hinweis = n?.art === "fahrt" && (n.verkehrsmittel === "tram" || n.verkehrsmittel === "bus")
        ? steigHinweis(linien[k]!, n.einstieg, fuerHinweis, n.einstieg.steig ? `${/^\d/.test(n.einstieg.steig) && ["fernzug", "regionalzug", "s_bahn"].includes(n.verkehrsmittel) ? "Gleis" : "Steig"} ${n.einstieg.steig}` : "Die Haltestelle")
        : null;
      const emp = hinweis?.ueberweg ? fuerHinweis.find((x) => x.lat === hinweis.ueberweg!.lat && x.lon === hinweis.ueberweg!.lon) : undefined;
      const liste = emp && !uw.includes(emp) ? [...uw, emp] : uw;
      abschnitte[i] = { ...a, ...(liste.length ? { ueberwege: liste } : {}), ...(hinweis ? { steigHinweis: hinweis } : {}) };
    });
    return { ...r, abschnitte };
  }
  const ergaenzen = async (r: Reise) => ueberwegeErgaenzen(await gleiseErgaenzen(r));

  async function ereignisseFuer(stand: AktiverStand, haltIds: string[], von: Date, minuten: number): Promise<{ ereignisse: Ereignis[]; routerOk: boolean }> {
    const t = jetzt();
    const roh: Parameters<typeof ereignisAus>[0][] = [];
    let routerOk = true;
    // Höchstens 8 Abfragen gleichzeitig an den lokalen Router.
    for (let i = 0; i < haltIds.length; i += 8) {
      const teil = await Promise.allSettled(haltIds.slice(i, i + 8).map((id) => d.motis.abfahrten(id, von, minuten * 60)));
      for (const r of teil) {
        if (r.status === "fulfilled") roh.push(...r.value);
        else if (r.reason instanceof RouterFehler) routerOk = false;
        else throw r.reason;
      }
    }
    await d.halte.steigeLaden(stand, roh.map((s) => s.place.stopId ?? ""));
    const bis = von.getTime() + minuten * 60_000;
    const ereignisse = roh
      .map((s) => ereignisAus(s, "abfahrt", d.halte.steig, t))
      .filter((e): e is Ereignis => e !== null && Date.parse(e.zeit.geplant) <= bis);
    return { ereignisse: zusammenfuehren(ereignisse), routerOk };
  }

  app.get("/api/status", async (): Promise<StatusAntwort> => {
    const stand = await d.halte.aktiverStand();
    const q = await quellen(stand);
    const bereit = Boolean(stand) && q.find((x) => x.id === "router")?.zustand === "ok";
    return { vertrag: VERTRAGSVERSION, bereit, datenstand: stand?.name ?? null, quellen: q };
  });

  app.get("/api/nearby", async (req, reply) => {
    const p = NearbyQuery.safeParse(req.query);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const q = p.data;
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen", await quellen(null)));
    const c = zelle(q.lat, q.lon);
    const von = q.zeit ? new Date(q.zeit) : jetzt();
    const halte = await d.halte.imUmkreis(stand, c.lat, c.lon, q.radius, q.vm ?? null);
    const steige = await d.halte.steigeVon(stand, halte);
    for (const h of halte) { const s = steige.get(h.id); if (s?.length) h.steige = s; }
    // Live-Ansicht – ein Zug mit Plan 21:30 und +13 gehört um 21:35 noch in die Liste.
    // Prognosen: Tafel (eigene DBF) der bis zu zwei nächsten Bahnhöfe im Umkreis, sonst bekannte Verspätung der Fahrt.
    // Verspätete Züge dürfen nie herausfallen: Bahnhöfe blicken 120 min zurück (DB-Prognosen gibt es nur für Züge),
    // Bus-/Tram-Halte nicht (dort gibt es keine Prognose, vergangene Planzeiten fielen ohnehin heraus).
    const live = !q.zeit;
    const istBahnhof = (h: { verkehrsmittel: string[] }) => h.verkehrsmittel.some((v) => v === "fernzug" || v === "regionalzug" || v === "s_bahn");
    const zugHalte = live ? halte.filter(istBahnhof) : [];
    const andere = halte.filter((h) => !zugHalte.includes(h));
    const [r1, r2] = await Promise.all([
      ereignisseFuer(stand, andere.map((h) => h.id), von, q.minuten),
      zugHalte.length ? ereignisseFuer(stand, zugHalte.map((h) => h.id), new Date(von.getTime() - RUECKBLICK_BAHNHOF_MS), q.minuten + RUECKBLICK_BAHNHOF_MS / 60_000) : Promise.resolve({ ereignisse: [], routerOk: true }),
    ]);
    let ereignisse = [...r1.ereignisse, ...r2.ereignisse].sort((a, b) => a.zeit.geplant.localeCompare(b.zeit.geplant));
    const routerOk = r1.routerOk && r2.routerOk;
    if (live && d.dbf.konfiguriert) {
      const bahnhoefe = zugHalte.slice(0, 2);
      const tafeln = await Promise.all(bahnhoefe.map((h) => d.dbf.abfahrten(dbfStationsName(h.name)).then((r) => ({ h, r })).catch(() => null)));
      for (const t of tafeln) {
        if (!t?.r.abfahrten) continue;
        const idx = ereignisse.map((e, i) => (e.halt.id === t.h.id ? i : -1)).filter((i) => i >= 0);
        const neu = abgleichen(idx.map((i) => ereignisse[i]!), t.r.abfahrten, new Date(t.r.abgerufenUm)).ereignisse;
        verspaetungen.ausEreignissen(neu);
        idx.forEach((i, k) => { ereignisse[i] = neu[k]!; });
      }
    }
    ereignisse = ereignisseVerschieben(ereignisse, verspaetungen, jetzt().getTime());
    if (live) ereignisse = ereignisse.filter((e) => Date.parse(e.zeit.erwartet ?? e.zeit.geplant) >= von.getTime() - 60_000);
    const gefiltert = jeRichtungBegrenzen(q.vm ? ereignisse.filter((e) => q.vm!.includes(e.verkehrsmittel)) : ereignisse, 2).slice(0, 500);
    const antwort: NearbyAntwort = {
      vertrag: VERTRAGSVERSION,
      zelle: { ...c, radiusM: q.radius },
      zeitfenster: { von: von.toISOString(), bis: new Date(von.getTime() + q.minuten * 60_000).toISOString() },
      datenstand: stand.name,
      halte,
      ereignisse: gefiltert,
      quellen: await quellen(stand, routerOk),
    };
    reply.header("cache-control", "private, max-age=15");
    return antwort;
  });

  app.get("/api/board", async (req, reply) => {
    const p = BoardQuery.safeParse(req.query);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const q = p.data;
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen", await quellen(null)));
    const halt = q.halt ? await d.halte.perId(stand, q.halt) : await d.halte.ausSchluessel(stand, q.schluessel!);
    if (!halt) return reply.code(404).send(fehler("nicht_gefunden", "Halt im aktuellen Fahrplan nicht gefunden"));
    const von = q.zeit ? new Date(q.zeit) : jetzt();
    // DBF nur für Bahnhöfe und nur für die angefragte Station (docs/quellen-und-lizenzen.md). Live blickt ein Bahnhof 120 min zurück:
    // ein Zug mit Plan 20:30 und +45 steht um 21:00 noch auf der Tafel.
    const bahnhof = halt.verkehrsmittel.some((v) => v === "fernzug" || v === "regionalzug" || v === "s_bahn");
    const rueck = bahnhof && !q.zeit ? RUECKBLICK_BAHNHOF_MS : 0;
    let { ereignisse, routerOk } = await ereignisseFuer(stand, [halt.id], new Date(von.getTime() - rueck), q.minuten + rueck / 60_000);
    ereignisse = nurEigeneStation(halt.id, ereignisse);
    let stationsHinweise: OffiziellerHinweis[] = [];
    if (bahnhof && d.dbf.konfiguriert && !q.zeit) {
      const r = await d.dbf.abfahrten(dbfStationsName(halt.name));
      if (r.abfahrten) { ereignisse = abgleichen(ereignisse, r.abfahrten, new Date(r.abgerufenUm)).ereignisse; stationsHinweise = ersatzverkehrHinweise(r.abfahrten); verspaetungen.ausEreignissen(ereignisse); }
    }
    if (rueck) {
      ereignisse = ereignisseVerschieben(ereignisse, verspaetungen, jetzt().getTime())
        .filter((e) => Date.parse(e.zeit.erwartet ?? e.zeit.geplant) >= von.getTime() - 60_000);
    }
    const antwort: BoardAntwort = {
      vertrag: VERTRAGSVERSION,
      halt,
      zeitfenster: { von: von.toISOString(), bis: new Date(von.getTime() + q.minuten * 60_000).toISOString() },
      datenstand: stand.name,
      ereignisse,
      quellen: await quellen(stand, routerOk),
      ...(stationsHinweise.length ? { hinweise: stationsHinweise } : {}),
    };
    reply.header("cache-control", "public, max-age=15");
    return antwort;
  });

  app.get<{ Params: { id: string } }>("/api/trips/:id", async (req, reply) => {
    const id = req.params.id;
    if (id.length > 128) return reply.code(400).send(fehler("ungueltige_anfrage", "Fahrt-ID zu lang"));
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen", await quellen(null)));
    let leg;
    try {
      leg = await d.motis.fahrt(id);
    } catch (e) {
      if (e instanceof RouterFehler) return reply.code(503).send(fehler("quelle_ausgefallen", "Fahrtverlauf derzeit nicht abrufbar", await quellen(stand, false)));
      throw e;
    }
    if (!leg) return reply.code(404).send(fehler("nicht_gefunden", "Fahrt im aktuellen Fahrplan nicht gefunden"));
    const ids = [leg.from, ...(leg.intermediateStops ?? []), leg.to].map((p) => p.stopId ?? "");
    await d.halte.steigeLaden(stand, ids);
    halteAufbereiten([leg], ortVon);
    const antwort: FahrtDetail = {
      vertrag: VERTRAGSVERSION, ...fahrtVerschieben(fahrtAus(leg, d.halte.steig, jetzt()), verspaetungen, jetzt().getTime()), datenstand: stand.name, quellen: await quellen(stand, true),
    };
    reply.header("cache-control", "public, max-age=30");
    return antwort;
  });

  app.get("/api/orte", async (req, reply) => {
    const p = OrteQuery.safeParse(req.query);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const bias = p.data.lat !== undefined && p.data.lon !== undefined ? zelle(p.data.lat, p.data.lon) : null;
    try {
      const roh = await d.motis.orte(p.data.q, bias);
      const antwort: OrteAntwort = { vertrag: VERTRAGSVERSION, orte: roh.slice(0, 8).map(ortAus) };
      reply.header("cache-control", "private, max-age=60");
      return antwort;
    } catch (e) {
      if (e instanceof RouterFehler) return reply.code(503).send(fehler("quelle_ausgefallen", "Suche derzeit nicht verfügbar"));
      throw e;
    }
  });

  // Stadt eines Halts: nur grob gerundete Lage (~1 km), keine Protokollierung, 1 Tag zwischengespeichert
  const StadtQuery = z.object({ lat: z.coerce.number().min(47).max(55.5), lon: z.coerce.number().min(5.5).max(15.5) });
  const stadtCache = new Map<string, string | null>();
  app.get("/api/stadt", { logLevel: "silent" }, async (req, reply) => {
    const p = StadtQuery.safeParse(req.query);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const lat = Math.round(p.data.lat * 100) / 100, lon = Math.round(p.data.lon * 100) / 100;
    const k = `${lat},${lon}`;
    try {
      if (!stadtCache.has(k)) { if (stadtCache.size > 20_000) stadtCache.clear(); stadtCache.set(k, await d.motis.stadt(p.data.lat, p.data.lon)); }
      reply.header("cache-control", "private, max-age=86400");
      return { stadt: stadtCache.get(k) ?? null };
    } catch (e) {
      if (e instanceof RouterFehler) return reply.code(503).send(fehler("quelle_ausgefallen", "Stadt derzeit nicht bestimmbar"));
      throw e;
    }
  });

  // Start und Ziel nur im Body (docs/architektur.md), nie im Log.
  app.post("/api/reisen/suche", async (req, reply) => {
    const p = ReiseBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const b = p.data;
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen", await quellen(null)));
    const ort = (w: typeof b.von): string | null => {
      if ("haltId" in w) return w.haltId.startsWith(stand.prefix) ? w.haltId : null;
      const c = { lat: Math.round(w.lat * 1e5) / 1e5, lon: Math.round(w.lon * 1e5) / 1e5 }; // ~1 m reicht für Fußwege
      return `${c.lat},${c.lon}`;
    };
    const von = ort(b.von), nach = ort(b.nach);
    if (!von || !nach) return reply.code(400).send(fehler("ungueltige_anfrage", "Halt gehört nicht zum aktuellen Fahrplan"));
    const reserve = b.umstiegsreserveMin ?? 2;
    let roh;
    try {
      roh = await d.motis.plan({ von, nach, zeit: b.zeit ? new Date(b.zeit) : jetzt(), ankunft: Boolean(b.ankunft), modi: motisModi(b.verkehrsmittel ?? []), reserveMin: reserve });
    } catch (e) {
      if (e instanceof RouterFehler) return reply.code(503).send(fehler("quelle_ausgefallen", "Verbindungssuche derzeit nicht verfügbar", await quellen(stand, false)));
      throw e;
    }
    const alleIds = roh.itineraries.flatMap((i) => i.legs.flatMap((l) => [l.from, ...(l.intermediateStops ?? []), l.to].map((h) => h.stopId ?? "")));
    await d.halte.steigeLaden(stand, alleIds);
    for (const it of roh.itineraries) halteAufbereiten(it.legs, ortVon);
    const t = jetzt();
    const name = (w: typeof b.von) => ("name" in w && w.name ? w.name : null);
    const reisen = await Promise.all(sortieren(roh.itineraries.map((i) => reiseAus(i, d.halte.steig, t, reserve)).filter((r) => erlaubt(r, b.verkehrsmittel)))
      .map((r) => ergaenzen(platzhalterErsetzen(r, name(b.von), name(b.nach)))));
    const direkt = roh.direct?.find((x) => x.legs.every((l) => l.mode === "WALK"));
    const antwort: ReiseAntwort = {
      vertrag: VERTRAGSVERSION,
      reisen,
      fussweg: direkt ? { dauerMin: Math.round(direkt.duration / 60), distanzM: Math.round(direkt.legs.reduce((s, l) => s + (l.distance ?? 0), 0)) } : null,
      datenstand: stand.name,
      quellen: await quellen(stand, true),
    };
    reply.header("cache-control", "no-store");
    return antwort;
  });

  // Laufende Begleitung: ganze Reise mit DB-Prognosen nachführen (Einstiege, Ausstiege, Umstiege, Störungen, Ausfälle).
  // Die Reise kommt nur im Body; nichts wird gespeichert oder geloggt.
  app.post("/api/reisen/live", { bodyLimit: 128 * 1024, logLevel: "warn" }, async (req, reply) => {
    const body = req.body as { reise?: Reise; reserveMin?: number } | null;
    const reise = body?.reise;
    if (!reise || !Array.isArray(reise.abschnitte) || reise.abschnitte.length > 20 || JSON.stringify(reise).length > 120 * 1024)
      return reply.code(400).send(fehler("ungueltige_anfrage", "Reise fehlt oder zu groß"));
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen"));
    if (!d.dbf.konfiguriert) return { reise, aktualisiert: false };
    const t = jetzt().getTime();
    const tafeln = new Map<string, Promise<{ ereignisse: Ereignis[]; roh: NonNullable<Awaited<ReturnType<typeof d.dbf.abfahrten>>["abfahrten"]> } | null>>();
    const tafel = (haltId: string, name: string) => {
      if (!tafeln.has(haltId)) tafeln.set(haltId, (async () => {
        if (!haltId.startsWith(stand.prefix)) return null;
        const r = await d.dbf.abfahrten(dbfStationsName(name));
        if (!r.abfahrten) return null;
        const { ereignisse } = await ereignisseFuer(stand, [haltId], new Date(t - RUECKBLICK_BAHNHOF_MS), RUECKBLICK_BAHNHOF_MS / 60_000 + 180);
        const ab = abgleichen(ereignisse, r.abfahrten, new Date(r.abgerufenUm)).ereignisse;
        verspaetungen.ausEreignissen(ab, t);
        return { ereignisse: ab, roh: r.abfahrten };
      })().catch(() => null));
      return tafeln.get(haltId)!;
    };
    try {
      const neu = await reiseAktualisieren(reise, tafel, verspaetungen, t, Math.min(15, Math.max(0, Number(body?.reserveMin ?? 2) || 0)));
      reply.header("cache-control", "no-store");
      return { reise: neu, aktualisiert: true };
    } catch {
      return reply.code(400).send(fehler("ungueltige_anfrage", "Reise konnte nicht gelesen werden"));
    }
  });

  // „Diese Fahrt nehmen“: feste Fahrt, Ziel = Ausstiegshalt oder beliebiger Ort (bester Ausstieg wird gesucht)
  app.post("/api/reisen/mit-fahrt", async (req, reply) => {
    const p = MitFahrtBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const b = p.data;
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen", await quellen(null)));
    const t = jetzt();
    const reserve = b.umstiegsreserveMin ?? 2;
    try {
      const leg = await d.motis.fahrt(b.fahrtId);
      if (!leg) return reply.code(404).send(fehler("nicht_gefunden", "Fahrt nicht gefunden"));
      const halte = halteDerFahrt(leg);
      const i = einstiegFinden(halte, b.einstiegHaltId, t);
      if (i < 0) return reply.code(400).send(fehler("ungueltige_anfrage", "Diese Fahrt ist bereits vorbei"));
      let it;
      if (b.ausstiegHaltId) {
        const j = halte.findIndex((h, k) => k > i && ((h.parentId ?? h.stopId) === b.ausstiegHaltId || h.stopId === b.ausstiegHaltId));
        if (j < 0) return reply.code(400).send(fehler("ungueltige_anfrage", "Ausstieg liegt nicht hinter dem Einstieg"));
        it = itinerary([fahrtLeg(leg, i, j)]);
      } else {
        const w = b.nach!;
        const ziel = "haltId" in w ? (w.haltId.startsWith(stand.prefix) ? w.haltId : null) : `${Math.round(w.lat * 1e5) / 1e5},${Math.round(w.lon * 1e5) / 1e5}`;
        if (!ziel) return reply.code(400).send(fehler("ungueltige_anfrage", "Halt gehört nicht zum aktuellen Fahrplan"));
        it = await besterAusstieg(leg, i, async (von, ab) => {
          const r = await d.motis.plan({ von, nach: ziel, zeit: ab, ankunft: false, modi: [], reserveMin: reserve });
          return [...(r.direct ?? []).filter((x) => x.legs.every((l) => l.mode === "WALK")), ...r.itineraries];
        });
        if (!it) return reply.code(404).send(fehler("nicht_gefunden", "Mit dieser Fahrt ist das Ziel nicht erreichbar"));
      }
      await d.halte.steigeLaden(stand, it.legs.flatMap((l) => [l.from, ...(l.intermediateStops ?? []), l.to].map((h) => h.stopId ?? "")));
      halteAufbereiten(it.legs, ortVon);
      const zielName = b.nach && "name" in b.nach && b.nach.name ? b.nach.name : null;
      const antwort: ReiseAntwort = { vertrag: VERTRAGSVERSION, reisen: [await ergaenzen(platzhalterErsetzen(reiseAus(it, d.halte.steig, t, reserve), null, zielName))], fussweg: null, datenstand: stand.name, quellen: await quellen(stand, true) };
      reply.header("cache-control", "no-store");
      return antwort;
    } catch (e) {
      if (e instanceof RouterFehler) return reply.code(503).send(fehler("quelle_ausgefallen", "Planung derzeit nicht verfügbar", await quellen(stand, false)));
      throw e;
    }
  });

  // ---- Verspätungen für Fahrzeuge und Fahrtverlauf ----
  const RUECKBLICK_BAHNHOF_MS = 120 * 60_000;
  const tafelLaeuft = new Set<string>();
  const tafelZuletzt = new Map<string, number>();
  let hintergrund: number[] = [];
  /**
   * Für Züge im Kartenausschnitt ohne frische Beobachtung die Tafel ihres nächsten Bahnhofs im Hintergrund lesen
   * (eigene DBF-Instanz, geteilter 60-s-Cache). Höchstens 2 Bahnhöfe je Anfrage, je Bahnhof alle 90 s, insgesamt
   * 8 je Minute – so bleibt das DBF-Budget (20/min) für die Tafeln der Nutzer frei. Die Antwort wartet nicht darauf.
   */
  function zugTafelnAuffrischen(stand: AktiverStand, trips: Awaited<ReturnType<typeof d.motis.fahrzeuge>>, jetztMs: number) {
    if (!d.dbf.konfiguriert) return;
    hintergrund = hintergrund.filter((x) => jetztMs - x < 60_000);
    const ziele = new Map<string, true>();
    for (const x of trips) {
      const trip = x.trips[0];
      if (!trip || !["fernzug", "regionalzug", "s_bahn"].includes(verkehrsmittelAus(x.mode, trip.displayName ?? ""))) continue;
      if (!verspaetungen.veraltet(trip.tripId, jetztMs)) continue;
      const id = x.to.parentId ?? x.to.stopId;
      if (!id || tafelLaeuft.has(id) || jetztMs - (tafelZuletzt.get(id) ?? 0) < 90_000) continue;
      ziele.set(id, true);
      if (ziele.size >= 2 || hintergrund.length + ziele.size >= 8) break;
    }
    for (const id of ziele.keys()) {
      tafelLaeuft.add(id); tafelZuletzt.set(id, jetztMs); hintergrund.push(jetztMs);
      void (async () => {
        try {
          const halt = await d.halte.perId(stand, id);
          if (!halt) return;
          const r = await d.dbf.abfahrten(dbfStationsName(halt.name));
          if (!r.abfahrten) return;
          const { ereignisse } = await ereignisseFuer(stand, [halt.id], new Date(jetztMs - RUECKBLICK_BAHNHOF_MS), RUECKBLICK_BAHNHOF_MS / 60_000 + 45);
          verspaetungen.ausEreignissen(abgleichen(ereignisse, r.abfahrten, new Date(r.abgerufenUm)).ereignisse);
        } catch { /* nächster Abruf versucht es erneut */ } finally { tafelLaeuft.delete(id); }
      })();
    }
    if (tafelZuletzt.size > 5000) tafelZuletzt.clear();
  }

  // Fahrzeuge auf Fahrplanposition. Kartenausschnitt verrät grob den Ort: kein Logging, kleine Flächen, kurzer Cache.
  const fahrzeugCache = new Map<string, { um: number; antwort: FahrzeugeAntwort }>();
  const fahrzeugKacheln = new FahrzeugKacheln((min, max, von, bis) => d.motis.fahrzeuge(min, max, 14, von, bis));
  app.get("/api/fahrzeuge", { logLevel: "silent" }, async (req, reply) => {
    const p = FahrzeugQuery.safeParse(req.query);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const [a, b2, c, e] = p.data.bbox;
    const min: [number, number] = [Math.min(a, c), Math.min(b2, e)], max: [number, number] = [Math.max(a, c), Math.max(b2, e)];
    if (max[0] - min[0] > 0.4 || max[1] - min[1] > 0.6) return reply.code(400).send(fehler("ungueltige_anfrage", "Kartenausschnitt zu groß – bitte hineinzoomen"));
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen"));
    const r = (x: number) => Math.round(x * 50) / 50; // 0,02°-Raster für geteilten Cache
    const rmin: [number, number] = [r(min[0]) - 0.02, r(min[1]) - 0.02], rmax: [number, number] = [r(max[0]) + 0.02, r(max[1]) + 0.02];
    const zoom = Math.floor(p.data.zoom);
    const t = jetzt();
    const minute = Math.floor(t.getTime() / 60_000);
    const key = `${rmin}|${rmax}|${zoom}|${minute}|${stand.name}`;
    const alt = fahrzeugCache.get(key);
    if (alt) { reply.header("cache-control", "private, max-age=30"); return alt.antwort; }
    const von = new Date(minute * 60_000), bis = new Date((minute + 3) * 60_000);
    let roh;
    try {
      // 10 min voraus fragen, aber nur stehende Fahrzeuge zusätzlich liefern (fahrzeugeMitHalt): sonst verschwand ein Zug,
      // der länger als ~1 min am Gleis steht, bis 3 min vor seiner Weiterfahrt.
      // Bekannte Verspätungen (DBF): eigene Planzeit-Fenster je Verspätung, danach verschieben – ein Zug mit +13 fährt
      // sonst nach Plan ein, obwohl die Tafel +13 zeigt. Kacheln und schmale Fenster statt eines langen Rückblicks
      // (Router-Grenze „too many trips“, fahrzeugkacheln.ts).
      const { plan } = await fahrzeugKacheln.holen(rmin, rmax, von.getTime(), verspaetungen.minuten(t.getTime()),
        (id) => (verspaetungen.fuer(id, t.getTime())?.min ?? 0) !== 0, stand.name);
      zugTafelnAuffrischen(stand, plan, t.getTime());
      roh = fahrzeugeMitHalt(fahrzeugeVerschieben(plan, verspaetungen, von.getTime(), t.getTime()), bis.getTime());
    } catch (err) {
      if (err instanceof RouterFehler) return reply.code(503).send(fehler("quelle_ausgefallen", "Fahrzeuge derzeit nicht verfügbar"));
      throw err;
    }
    const antwort: FahrzeugeAntwort = {
      vertrag: VERTRAGSVERSION, art: "fahrplanposition", von: von.toISOString(), bis: bis.toISOString(),
      abschnitte: roh.map(fahrzeugAus).filter((x) => x !== null).slice(0, 1500), datenstand: stand.name,
    };
    fahrzeugCache.set(key, { um: Date.now(), antwort });
    for (const [k, v] of fahrzeugCache) if (Date.now() - v.um > 120_000) fahrzeugCache.delete(k);
    reply.header("cache-control", "private, max-age=30");
    return antwort;
  });

  // Echte Fußwege: genaue Position nur im Body, kurzzeitig an den eigenen Router, kein Logging (docs/architektur.md).
  app.post("/api/fusswege", { logLevel: "warn" }, async (req, reply) => {
    const p = FusswegBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen"));
    const halte = (await Promise.all(p.data.halte.map((id) => d.halte.perId(stand, id)))).filter((h) => h !== null);
    if (!halte.length) return reply.code(404).send(fehler("nicht_gefunden", "Halte nicht gefunden"));
    try {
      const dauern = await d.motis.gehzeiten(p.data.von, halte.map((h) => ({ lat: h.lat, lon: h.lon })));
      reply.header("cache-control", "no-store");
      return { vertrag: VERTRAGSVERSION, wege: halte.map((h, i) => ({ haltId: h.id, gehMin: dauern[i] === null ? null : Math.ceil(dauern[i]! / 60) })) };
    } catch (e) {
      if (e instanceof RouterFehler) return reply.code(503).send(fehler("quelle_ausgefallen", "Fußwege derzeit nicht berechenbar"));
      throw e;
    }
  });

  // Echter Fußweg zum Einstieg: Verlauf über Straßen/Wege bis zum Steig, dazu Gehzeiten zu Alternativ-Halten
  const gehwegZaehler = new Map<string, { n: number; bis: number }>();
  app.post("/api/gehweg", { logLevel: "warn" }, async (req, reply) => {
    const p = GehwegBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const { von, nach } = p.data;
    if (meter([von.lon, von.lat], [nach.lon, nach.lat]) > 3500) return reply.code(400).send(fehler("ungueltige_anfrage", "Ziel zu weit für einen Fußweg"));
    const t = Date.now(), z0 = gehwegZaehler.get(req.ip);
    if (z0 && z0.bis > t && z0.n >= 40) return reply.code(429).send(fehler("ungueltige_anfrage", "Zu viele Fußweg-Anfragen"));
    gehwegZaehler.set(req.ip, z0 && z0.bis > t ? { n: z0.n + 1, bis: z0.bis } : { n: 1, bis: t + 60_000 });
    if (gehwegZaehler.size > 5000) gehwegZaehler.clear();
    try {
      const [w, vergleich] = await Promise.all([
        d.motis.gehweg(von, nach, jetzt()),
        p.data.vergleich?.length ? d.motis.gehzeiten(von, p.data.vergleich) : Promise.resolve([] as (number | null)[]),
      ]);
      reply.header("cache-control", "no-store");
      return { vertrag: VERTRAGSVERSION, weg: w ? { gehMin: Math.max(1, Math.ceil(w.sek / 60)), distanzM: w.meter, polyline: w.polyline, praezision: w.praezision } : null,
        vergleich: vergleich.map((x) => (x === null ? null : Math.max(1, Math.ceil(x / 60)))) };
    } catch (e) {
      if (e instanceof RouterFehler) return reply.code(503).send(fehler("quelle_ausgefallen", "Fußweg derzeit nicht berechenbar"));
      throw e;
    }
  });

  app.get("/api/push/schluessel", async () => ({ vertrag: VERTRAGSVERSION, aktiv: Boolean(d.vapidPublic && d.wachen), schluessel: d.vapidPublic ?? null }));

  const token = (h: string | undefined) => (h?.startsWith("Bearer ") ? h.slice(7) : null);
  app.post("/api/wachen", { logLevel: "warn" }, async (req, reply) => {
    if (!d.wachen || !d.vapidPublic) return reply.code(503).send(fehler("quelle_ausgefallen", "Erinnerungen sind auf diesem Server nicht eingerichtet"));
    const p = WacheBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    const r = await d.wachen.anlegen(p.data, jetzt());
    if ("fehler" in r) return reply.code(400).send(fehler("ungueltige_anfrage", r.fehler));
    reply.header("cache-control", "no-store");
    return reply.code(201).send({ ...r.status, token: r.token });
  });
  app.get<{ Params: { id: string } }>("/api/wachen/:id", { logLevel: "warn" }, async (req, reply) => {
    const t = token(req.headers.authorization);
    if (!d.wachen || !t || !z.uuid().safeParse(req.params.id).success) return reply.code(404).send(fehler("nicht_gefunden", "Erinnerung nicht gefunden"));
    const s = await d.wachen.lesen(req.params.id, t, jetzt());
    return s ? s : reply.code(404).send(fehler("nicht_gefunden", "Erinnerung nicht gefunden"));
  });
  app.patch<{ Params: { id: string } }>("/api/wachen/:id", { logLevel: "warn" }, async (req, reply) => {
    const t = token(req.headers.authorization);
    const p = GehzeitBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    if (!d.wachen || !t || !z.uuid().safeParse(req.params.id).success) return reply.code(404).send(fehler("nicht_gefunden", "Erinnerung nicht gefunden"));
    const s = await d.wachen.gehzeitAendern(req.params.id, t, p.data.gehMin, jetzt());
    return s ? s : reply.code(404).send(fehler("nicht_gefunden", "Erinnerung nicht gefunden"));
  });
  // Optionale Live-Updates (Linie/Halt auf dem Sperrbildschirm) – nur mit ausdrücklichem Opt-in
  app.put<{ Params: { id: string } }>("/api/wachen/:id/live", { logLevel: "warn" }, async (req, reply) => {
    const t = token(req.headers.authorization);
    const p = LiveBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", pruefText(p.error)));
    if (!d.wachen || !t || !z.uuid().safeParse(req.params.id).success) return reply.code(404).send(fehler("nicht_gefunden", "Erinnerung nicht gefunden"));
    const n = await d.wachen.liveSetzen(req.params.id, t, p.data.aktiv ? p.data.schritte ?? [] : null, jetzt());
    return n === null ? reply.code(404).send(fehler("nicht_gefunden", "Erinnerung nicht gefunden")) : { aktiv: p.data.aktiv, geplant: n };
  });
  app.delete<{ Params: { id: string } }>("/api/wachen/:id", { logLevel: "warn" }, async (req, reply) => {
    const t = token(req.headers.authorization);
    if (!d.wachen || !t || !z.uuid().safeParse(req.params.id).success) return reply.code(404).send(fehler("nicht_gefunden", "Erinnerung nicht gefunden"));
    return (await d.wachen.abbrechen(req.params.id, t)) ? reply.code(204).send() : reply.code(404).send(fehler("nicht_gefunden", "Erinnerung nicht gefunden"));
  });

  app.setErrorHandler((err, _req, reply) => {
    const e = err as Error & { statusCode?: number; code?: string };
    // Fehler der Anfrage selbst (kaputtes JSON, zu groß, falscher Content-Type) sind 4xx, kein Serverfehler (Sicherheitsprüfung)
    if (e.statusCode && e.statusCode >= 400 && e.statusCode < 500) {
      const text = e.statusCode === 413 ? "Anfrage zu groß" : e.statusCode === 415 ? "Nur JSON erlaubt" : "Anfrage ungültig";
      return reply.code(e.statusCode).send(fehler("ungueltige_anfrage", text));
    }
    app.log.error({ err: { message: e.message, name: e.name } }, "Fehler");
    reply.code(500).send(fehler("intern", "Interner Fehler"));
  });

  return app;
}
