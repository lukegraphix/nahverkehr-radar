/** Abbildung MOTIS-Verbindungen -> Vertrag "Reise" inkl. Umstiegsbewertung. Ohne I/O. */
import { createHash } from "node:crypto";
import {
  anzeigeName, verkehrsmittelAus, type Abschnitt, type FahrzeugAbschnitt, type Ort, type Reise, type Umstieg, type Verkehrsmittel,
} from "@radar/contracts";
import { ohneStichwege, zeitwert, type SteigLookup } from "./abbildung.ts";
import { verlaufBereinigen } from "./geometrie.ts";
import type { MotisPlace } from "./motis.ts";

export interface MotisPlanLeg {
  mode: string;
  from: MotisPlace;
  to: MotisPlace;
  startTime: string;
  endTime: string;
  scheduledStartTime: string;
  scheduledEndTime: string;
  realTime: boolean;
  duration: number;
  distance?: number;
  intermediateStops?: MotisPlace[];
  legGeometry: { points: string; precision: number; length: number };
  steps?: MotisStep[];
  tripId?: string;
  routeShortName?: string;
  displayName?: string;
  headsign?: string;
  agencyName?: string;
  cancelled?: boolean;
}

export interface MotisStep { relativeDirection?: string; distance?: number; streetName?: string; fromLevel?: number; toLevel?: number; area?: boolean }

const RICHTUNG: Record<string, string> = {
  DEPART: "Losgehen", CONTINUE: "Geradeaus", LEFT: "Links", RIGHT: "Rechts", SLIGHTLY_LEFT: "Leicht links", SLIGHTLY_RIGHT: "Leicht rechts",
  HARD_LEFT: "Scharf links", HARD_RIGHT: "Scharf rechts", UTURN_LEFT: "Wenden", UTURN_RIGHT: "Wenden", CIRCLE_CLOCKWISE: "Im Kreisverkehr",
  CIRCLE_COUNTERCLOCKWISE: "Im Kreisverkehr", ELEVATOR: "Aufzug nehmen", STAIRS: "Treppe nehmen",
};

/**
 * Fußweg-Schritte -> kurze deutsche Anweisungen. Geradeaus-Abschnitte werden zu „Weiter auf …“ zusammengefasst,
 * Mini-Schritte unter 15 m gehen im nächsten Schritt auf; Ebenenwechsel bleiben immer sichtbar.
 */
export function anweisungen(steps: MotisStep[] | undefined, ziel: string): { text: string; distanzM: number }[] {
  type A = { art: "weiter" | "abbiegen" | "ebene"; richtung: string; strasse: string; m: number; text?: string };
  const roh: A[] = [];
  for (const st of steps ?? []) {
    const m = Math.round(st.distance ?? 0);
    const strasse = (st.streetName ?? "").trim();
    const rd = st.relativeDirection ?? "CONTINUE";
    if (st.fromLevel !== undefined && st.toLevel !== undefined && st.fromLevel !== st.toLevel) {
      roh.push({ art: "ebene", richtung: "", strasse, m, text: `Ebene wechseln (${st.toLevel > st.fromLevel ? "hoch" : "runter"}, Treppe/Aufzug)` });
    } else if (rd === "CONTINUE" || rd === "DEPART" || !(rd in RICHTUNG)) {
      roh.push({ art: "weiter", richtung: rd, strasse, m });
    } else {
      roh.push({ art: "abbiegen", richtung: RICHTUNG[rd]!, strasse, m });
    }
  }
  // zusammenfassen
  const z: A[] = [];
  for (const x of roh) {
    const l = z.at(-1);
    // Geradeaus zusammenfassen, solange die Straße gleich bleibt (oder unbenannt ist); Straßenwechsel = neuer Schritt
    if (l && x.art === "weiter" && l.art !== "ebene" && (!x.strasse || !l.strasse || x.strasse === l.strasse)) { l.m += x.m; if (x.strasse) l.strasse = l.strasse || x.strasse; continue; }
    if (l && l.art === "abbiegen" && l.m < 15 && x.art !== "ebene") { l.m += x.m; l.strasse = x.strasse || l.strasse; continue; }
    z.push({ ...x });
  }
  const text = (x: A, erster: boolean) => x.text ?? (x.art === "weiter"
    ? (erster ? (x.strasse ? `Losgehen auf ${x.strasse}` : "Losgehen") : (x.strasse ? `Weiter auf ${x.strasse}` : "Geradeaus weiter"))
    : x.strasse ? `${x.richtung} in ${x.strasse}` : `${x.richtung} abbiegen`);
  const liste = z.filter((x) => x.m >= 5 || x.art === "ebene").map((x, i) => ({ text: text(x, i === 0), distanzM: x.m }));
  liste.push({ text: `Ziel: ${ziel}`, distanzM: 0 });
  return liste;
}

/** MOTIS nennt Koordinaten-Start/-Ziel „START“/„END“; durch die Namen des Nutzers ersetzen. */
export function platzhalterErsetzen<T>(r: T, start: string | null, ziel: string | null): T {
  const j = JSON.stringify(r)
    .replaceAll('"name":"START"', `"name":${JSON.stringify(start ?? "Start")}`)
    .replaceAll('"name":"END"', `"name":${JSON.stringify(ziel ?? "Ziel")}`)
    .replaceAll("Ziel: START", `Ziel: ${start ?? "Start"}`).replaceAll("Ziel: END", `Ziel: ${ziel ?? "Ziel"}`);
  return JSON.parse(j) as T;
}

export interface MotisItinerary { startTime: string; endTime: string; duration: number; transfers: number; legs: MotisPlanLeg[] }

const min = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 60_000;

/**
 * Bewertet einen Umstieg nach Puffer (Umstiegszeit minus Fußweg) und persönlicher Reserve.
 * Startwerte, im Feldtest zu justieren: sicher ≥ Reserve+3, knapp ≥ Reserve, gefährdet ≥ 0.
 */
export function umstiegBewerten(pufferMin: number, reserveMin = 2): Umstieg["bewertung"] {
  if (pufferMin < 0) return "nicht_erreichbar";
  if (pufferMin < reserveMin) return "gefaehrdet";
  if (pufferMin < reserveMin + 3) return "knapp";
  return "sicher";
}

const RANG: Record<Umstieg["bewertung"], number> = { sicher: 0, knapp: 1, gefaehrdet: 2, nicht_erreichbar: 3 };

/**
 * Umstiege zwischen zwei Fahrtabschnitten bewerten (Fußwege dazwischen zählen als Umstiegsweg). Nutzt Prognosen, wo
 * vorhanden – so auch für die laufende Begleitung.
 */
export function umstiegeBewerten(abschnitte: Abschnitt[], reserveMin = 2): { umstiege: Umstieg[]; bewertung: Umstieg["bewertung"] } {
  const umstiege: Umstieg[] = [];
  let letzteFahrt = -1;
  let fuss = 0;
  abschnitte.forEach((a, i) => {
    if (a.art === "fuss") { if (letzteFahrt >= 0) fuss += a.dauerMin; return; }
    if (letzteFahrt >= 0) {
      const an = abschnitte[letzteFahrt] as Extract<Abschnitt, { art: "fahrt" }>;
      const ankunft = an.ausstieg.zeit.erwartet ?? an.ausstieg.zeit.geplant;
      const abfahrt = a.einstieg.zeit.erwartet ?? a.einstieg.zeit.geplant;
      const zeitMin = Math.round(min(ankunft, abfahrt));
      const puffer = zeitMin - fuss;
      umstiege.push({ nachAbschnitt: letzteFahrt, zeitMin, fussMin: fuss, pufferMin: puffer, bewertung: umstiegBewerten(puffer, reserveMin) });
    }
    letzteFahrt = i;
    fuss = 0;
  });
  return { umstiege, bewertung: umstiege.reduce<Umstieg["bewertung"]>((b, u) => (RANG[u.bewertung] > RANG[b] ? u.bewertung : b), "sicher") };
}

export function reiseAus(it: MotisItinerary, steig: SteigLookup, jetzt: Date, reserveMin = 2): Reise {
  const abschnitte: Abschnitt[] = it.legs.map((l): Abschnitt => {
    if (l.mode === "WALK" || !l.tripId) {
      return {
        art: "fuss",
        von: { name: anzeigeName(l.from.name), lat: l.from.lat, lon: l.from.lon },
        nach: { name: anzeigeName(l.to.name), lat: l.to.lat, lon: l.to.lon },
        start: l.startTime, ende: l.endTime,
        dauerMin: Math.max(1, Math.round(l.duration / 60)),
        distanzM: Math.round(l.distance ?? 0),
        verlauf: { polyline: l.legGeometry.points, praezision: l.legGeometry.precision },
        anweisungen: anweisungen(l.steps, anzeigeName(l.to.name)),
      };
    }
    const linie = l.routeShortName || l.displayName || "";
    const halte = (l.intermediateStops?.length ?? 0) + 2;
    const echt = l.realTime;
    const vm = verkehrsmittelAus(l.mode, linie);
    const geroutet = l.legGeometry.length > halte * 2;
    const bereinigt = verlaufBereinigen(l.legGeometry.points, l.legGeometry.precision, geroutet && ohneStichwege(vm),
      [l.from, ...(l.intermediateStops ?? []), l.to].map((h) => [h.lon, h.lat] as [number, number]));
    return {
      art: "fahrt",
      fahrtId: l.tripId,
      linie,
      verkehrsmittel: vm,
      richtung: anzeigeName(l.headsign ?? l.to.name),
      betreiber: l.agencyName ?? "",
      einstieg: {
        haltId: l.from.parentId ?? l.from.stopId ?? "", name: anzeigeName(l.from.name), lat: l.from.lat, lon: l.from.lon, ...(l.from.mitte ? { mitte: l.from.mitte } : {}),
        steig: l.from.track ?? steig(l.from.stopId ?? ""), zeit: zeitwert(l.scheduledStartTime, l.startTime, echt, jetzt),
      },
      ausstieg: {
        haltId: l.to.parentId ?? l.to.stopId ?? "", name: anzeigeName(l.to.name), lat: l.to.lat, lon: l.to.lon, ...(l.to.mitte ? { mitte: l.to.mitte } : {}),
        steig: l.to.track ?? steig(l.to.stopId ?? ""), zeit: zeitwert(l.scheduledEndTime, l.endTime, echt, jetzt),
      },
      zwischenhalte: (l.intermediateStops ?? []).map((p) => ({ name: anzeigeName(p.name), lat: p.lat, lon: p.lon, ...(p.mitte ? { mitte: p.mitte } : {}), zeit: p.scheduledArrival ?? p.scheduledDeparture ?? null,
        haltId: p.parentId ?? p.stopId ?? "", abfahrt: p.departure ?? p.scheduledDeparture ?? p.arrival ?? p.scheduledArrival ?? null })),
      ausfall: Boolean(l.cancelled),
      verlauf: { polyline: bereinigt.polyline, praezision: l.legGeometry.precision, herkunft: geroutet ? "geroutet" : "schematisch" },
    };
  });

  const { umstiege, bewertung } = umstiegeBewerten(abschnitte, reserveMin);
  const fahrten = abschnitte.filter((a) => a.art === "fahrt") as Extract<Abschnitt, { art: "fahrt" }>[];
  const id = createHash("sha1").update(fahrten.map((f) => `${f.fahrtId}@${f.einstieg.haltId}>${f.ausstieg.haltId}`).join("|") || it.startTime).digest("hex").slice(0, 16);
  return {
    id,
    start: it.startTime,
    ende: it.endTime,
    dauerMin: Math.round(it.duration / 60),
    umstiege: it.transfers,
    fussMin: abschnitte.reduce((s, a) => s + (a.art === "fuss" ? a.dauerMin : 0), 0),
    abschnitte,
    umstiegsbewertung: umstiege,
    bewertung: fahrten.some((f) => f.ausfall) ? "nicht_erreichbar" : bewertung,
  };
}

/** Unser Verkehrsmittel -> MOTIS transitModes (Bahnarten unterscheidet der Feed nicht, Filter danach). */
export function motisModi(vm: Verkehrsmittel[]): string[] {
  const m = new Set<string>();
  for (const v of vm) {
    if (v === "fernzug" || v === "regionalzug" || v === "s_bahn") m.add("RAIL");
    if (v === "u_bahn") m.add("SUBWAY");
    if (v === "tram") m.add("TRAM");
    if (v === "bus") { m.add("BUS"); m.add("COACH"); }
    if (v === "faehre") m.add("FERRY");
    if (v === "seilbahn") { m.add("AERIAL_LIFT"); m.add("FUNICULAR"); }
  }
  return [...m];
}

export function erlaubt(r: Reise, vm: Verkehrsmittel[] | undefined): boolean {
  if (!vm?.length) return true;
  return r.abschnitte.every((a) => a.art === "fuss" || vm.includes(a.verkehrsmittel));
}

/** Sortierung: früheste Ankunft, dann weniger Umstiege, dann weniger Fußweg; Duplikate raus. */
export function sortieren(reisen: Reise[]): Reise[] {
  const gesehen = new Set<string>();
  return reisen
    .filter((r) => (gesehen.has(r.id) ? false : (gesehen.add(r.id), true)))
    .sort((a, b) => a.ende.localeCompare(b.ende) || a.umstiege - b.umstiege || a.fussMin - b.fussMin);
}

interface MotisGeo { type: string; id?: string; name: string; lat: number; lon: number; modes?: string[]; houseNumber?: string; street?: string; areas?: { name: string; adminLevel: number; default?: boolean }[] }

export function ortAus(g: MotisGeo): Ort {
  const typ = g.type === "STOP" ? "halt" : g.type === "ADDRESS" ? "adresse" : "ort";
  const stadt = g.areas?.find((a) => a.default)?.name ?? g.areas?.filter((a) => a.adminLevel >= 6 && a.adminLevel <= 8).at(-1)?.name ?? null;
  const name = typ === "adresse" && g.street ? `${g.street}${g.houseNumber ? ` ${g.houseNumber}` : ""}` : anzeigeName(g.name);
  return {
    typ, haltId: typ === "halt" ? g.id ?? null : null, name, zusatz: stadt && !name.includes(stadt) ? stadt : null,
    lat: g.lat, lon: g.lon,
    verkehrsmittel: [...new Set((g.modes ?? []).map((m) => verkehrsmittelAus(m, "")))],
  };
}

interface MotisMapTrip {
  trips: { tripId: string; displayName?: string }[];
  mode: string;
  from: MotisPlace; to: MotisPlace;
  departure: string; arrival: string;
  realTime: boolean;
  polyline: string;
}

export function fahrzeugAus(t: MotisMapTrip): FahrzeugAbschnitt | null {
  const trip = t.trips[0];
  if (!trip) return null;
  const linie = trip.displayName ?? "";
  const vm = verkehrsmittelAus(t.mode, linie);
  return {
    fahrtId: trip.tripId, linie, verkehrsmittel: vm,
    von: { name: anzeigeName(t.from.name), lat: t.from.lat, lon: t.from.lon }, nach: { name: anzeigeName(t.to.name), lat: t.to.lat, lon: t.to.lon },
    abfahrt: t.departure, ankunft: t.arrival, typ: t.realTime ? "prognose" : "soll", polyline: verlaufBereinigen(t.polyline, 5, ohneStichwege(vm), [[t.from.lon, t.from.lat], [t.to.lon, t.to.lat]]).polyline, praezision: 5,
  };
}
export type { MotisGeo, MotisMapTrip };
