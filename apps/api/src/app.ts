import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";
import {
  ALLE_VERKEHRSMITTEL, VERTRAGSVERSION,
  type BoardAntwort, type Ereignis, type FahrtDetail, type Fehlerantwort, type NearbyAntwort, type Quellenstatus,
  type StatusAntwort, type Verkehrsmittel,
} from "@radar/contracts";
import { ereignisAus, fahrtAus, jeRichtungBegrenzen, zusammenfuehren } from "./abbildung.ts";
import { abgleichen, type DbfClient } from "./dbf.ts";
import type { AktiverStand, HalteIndex } from "./halte.ts";
import { RouterFehler, type Motis } from "./motis.ts";

export interface Abhaengigkeiten {
  halte: HalteIndex;
  motis: Motis;
  dbf: DbfClient;
  jetzt?: () => Date;
  logger?: boolean;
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
const BoardQuery = z.object({
  halt: z.string().min(1).max(64).optional(),
  schluessel: z.string().min(3).max(200).optional(),
  minuten: z.coerce.number().int().min(5).max(240).default(60),
  zeit: z.iso.datetime().optional(),
}).refine((q) => q.halt || q.schluessel, "halt oder schluessel angeben");

/** ~100 m Raster: Die API sieht nie die exakte Position (MODELL.md: grobe Kartenzelle). */
export function zelle(lat: number, lon: number): { lat: number; lon: number } {
  return { lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 };
}

export function buildApp(d: Abhaengigkeiten): FastifyInstance {
  const jetzt = d.jetzt ?? (() => new Date());
  const app = Fastify({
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

  app.addHook("onSend", async (_req, reply) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    reply.header("permissions-policy", "geolocation=(self), camera=(), microphone=()");
    reply.header("content-security-policy",
      "default-src 'self'; img-src 'self' data: blob:; worker-src 'self' blob:; child-src blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
  });

  function fehler(code: Fehlerantwort["code"], text: string, quellen?: Quellenstatus[]): Fehlerantwort {
    return { fehler: text, code, ...(quellen ? { quellen } : {}) };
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
    liste.push({
      id: "router", zustand: ok ? "ok" : "ausgefallen", hinweis: ok ? null : "Abfahrten und Routen derzeit nicht abrufbar",
      datenstand: stand?.name ?? null, gueltigBis: null, geprueftUm: iso,
    });
    liste.push({
      id: "echtzeit", zustand: "deaktiviert", hinweis: "Echtzeit noch nicht freigegeben – angezeigt werden Planzeiten (0004)",
      datenstand: null, gueltigBis: null, geprueftUm: iso,
    });
    liste.push(d.dbf.status(t));
    return liste;
  }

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
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", z.prettifyError(p.error)));
    const q = p.data;
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen", await quellen(null)));
    const c = zelle(q.lat, q.lon);
    const von = q.zeit ? new Date(q.zeit) : jetzt();
    const halte = await d.halte.imUmkreis(stand, c.lat, c.lon, q.radius, q.vm ?? null);
    const { ereignisse, routerOk } = await ereignisseFuer(stand, halte.map((h) => h.id), von, q.minuten);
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
    if (!p.success) return reply.code(400).send(fehler("ungueltige_anfrage", z.prettifyError(p.error)));
    const q = p.data;
    const stand = await d.halte.aktiverStand();
    if (!stand) return reply.code(503).send(fehler("quelle_ausgefallen", "Kein Fahrplan geladen", await quellen(null)));
    const halt = q.halt ? await d.halte.perId(stand, q.halt) : await d.halte.ausSchluessel(stand, q.schluessel!);
    if (!halt) return reply.code(404).send(fehler("nicht_gefunden", "Halt im aktuellen Fahrplan nicht gefunden"));
    const von = q.zeit ? new Date(q.zeit) : jetzt();
    let { ereignisse, routerOk } = await ereignisseFuer(stand, [halt.id], von, q.minuten);
    // DBF nur für Bahnhöfe und nur für die angefragte Station (DATEN.md).
    const bahnhof = halt.verkehrsmittel.some((v) => v === "fernzug" || v === "regionalzug" || v === "s_bahn");
    if (bahnhof && d.dbf.konfiguriert && !q.zeit) {
      const r = await d.dbf.abfahrten(halt.name);
      if (r.abfahrten) ereignisse = abgleichen(ereignisse, r.abfahrten, new Date(r.abgerufenUm)).ereignisse;
    }
    const antwort: BoardAntwort = {
      vertrag: VERTRAGSVERSION,
      halt,
      zeitfenster: { von: von.toISOString(), bis: new Date(von.getTime() + q.minuten * 60_000).toISOString() },
      datenstand: stand.name,
      ereignisse,
      quellen: await quellen(stand, routerOk),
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
    const antwort: FahrtDetail = {
      vertrag: VERTRAGSVERSION, ...fahrtAus(leg, d.halte.steig, jetzt()), datenstand: stand.name, quellen: await quellen(stand, true),
    };
    reply.header("cache-control", "public, max-age=30");
    return antwort;
  });

  app.setErrorHandler((err, _req, reply) => {
    const e = err as Error;
    app.log.error({ err: { message: e.message, name: e.name } }, "Fehler");
    reply.code(500).send(fehler("intern", "Interner Fehler"));
  });

  return app;
}
