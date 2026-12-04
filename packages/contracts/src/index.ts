/**
 * Gemeinsamer Vertrag zwischen API, Worker und Web-App (Paket 2).
 * Interne Router- und Feed-Schemata (MOTIS, GTFS, DBF) tauchen hier bewusst nicht auf (PLAN.md).
 * Alle Zeiten sind ISO 8601 in UTC.
 */

export const VERTRAGSVERSION = 1;

export type Verkehrsmittel =
  | "fernzug" | "regionalzug" | "s_bahn" | "u_bahn" | "tram" | "bus" | "faehre" | "seilbahn" | "sonstiges";

export const ALLE_VERKEHRSMITTEL: readonly Verkehrsmittel[] = [
  "fernzug", "regionalzug", "s_bahn", "u_bahn", "tram", "bus", "faehre", "seilbahn", "sonstiges",
];

/** Art eines öffentlichen Werts (MODELL.md: Soll, Prognose, gemessen, Fahrgast). */
export type Werttyp = "soll" | "prognose" | "gemessen" | "fahrgast";

export type QuellenId = "fahrplan" | "router" | "dbf" | "echtzeit";

export type Quellenzustand =
  | "ok"                 // liefert aktuelle Daten
  | "eingeschraenkt"     // teilweise Fehler, Daten können fehlen oder veraltet sein
  | "ausgefallen"        // aktuell keine Antwort; Fallback aktiv
  | "deaktiviert"        // bewusst abgeschaltet (z. B. Lizenz ungeklärt)
  | "nicht_konfiguriert";

export interface Quellenstatus {
  id: QuellenId;
  zustand: Quellenzustand;
  /** Kurze, für Nutzer verständliche Erklärung, z. B. "Echtzeit noch nicht freigegeben". */
  hinweis: string | null;
  /** Datenstand der Quelle (z. B. Fahrplanstand), falls bekannt. */
  datenstand: string | null;
  gueltigBis: string | null;
  geprueftUm: string;
}

export interface Zeitwert {
  geplant: string;
  /** Erwartete Zeit; null = keine Prognose (dann gilt der Plan, Anzeige "Fahrplan"). */
  erwartet: string | null;
  typ: Werttyp;
  quelle: QuellenId;
  /** Wann die Quelle diesen Wert gemeldet hat (bei Soll: null). */
  beobachtetUm: string | null;
  /** Bis wann der Wert als aktuell gilt; danach "letzter Stand …". */
  gueltigBis: string | null;
}

export interface Halt {
  /** ID im aktiven Datenstand. Nicht dauerhaft speichern (wechselt mit dem Feed). */
  id: string;
  /** Stabiler Schlüssel für Favoriten: Name + gerundete Koordinate (Entscheidung 0004). */
  schluessel: string;
  name: string;
  lat: number;
  lon: number;
  verkehrsmittel: Verkehrsmittel[];
  /** Luftlinie zur angefragten Kartenzelle in Metern (nur bei /api/nearby). */
  luftlinieM?: number;
}

export interface Ereignis {
  /** Fahrt-ID im aktiven Datenstand inkl. Betriebstag. */
  fahrtId: string;
  art: "abfahrt" | "ankunft";
  halt: { id: string; name: string; steig: string | null; steigGeplant: string | null };
  linie: string;
  verkehrsmittel: Verkehrsmittel;
  richtung: string;
  betreiber: string;
  zeit: Zeitwert;
  /** Gesamte Fahrt fällt aus. */
  ausfall: boolean;
  /** Nur dieser Halt entfällt (kein Gesamtausfall, DATEN.md). */
  haltEntfaellt: boolean;
  quellen: QuellenId[];
}

export interface NearbyAntwort {
  vertrag: typeof VERTRAGSVERSION;
  /** Auf ca. 100 m gerundete Anfragezelle – die exakte Position verlässt das Gerät nicht. */
  zelle: { lat: number; lon: number; radiusM: number };
  zeitfenster: { von: string; bis: string };
  datenstand: string;
  halte: Halt[];
  ereignisse: Ereignis[];
  quellen: Quellenstatus[];
}

export interface BoardAntwort {
  vertrag: typeof VERTRAGSVERSION;
  halt: Halt;
  zeitfenster: { von: string; bis: string };
  datenstand: string;
  ereignisse: Ereignis[];
  quellen: Quellenstatus[];
}

export interface FahrtHalt {
  halt: { id: string; name: string; lat: number; lon: number; steig: string | null };
  ankunft: Zeitwert | null;
  abfahrt: Zeitwert | null;
  haltEntfaellt: boolean;
}

export interface FahrtDetail {
  vertrag: typeof VERTRAGSVERSION;
  fahrtId: string;
  linie: string;
  verkehrsmittel: Verkehrsmittel;
  richtung: string;
  betreiber: string;
  ausfall: boolean;
  halte: FahrtHalt[];
  /** Encoded Polyline (Google-Format) mit angegebener Präzision. */
  verlauf: { polyline: string; praezision: number; herkunft: "geroutet" | "schematisch" };
  datenstand: string;
  quellen: Quellenstatus[];
}

export interface StatusAntwort {
  vertrag: typeof VERTRAGSVERSION;
  bereit: boolean;
  datenstand: string | null;
  quellen: Quellenstatus[];
}

export interface Fehlerantwort {
  fehler: string;
  code: "ungueltige_anfrage" | "nicht_gefunden" | "quelle_ausgefallen" | "intern";
  quellen?: Quellenstatus[];
}

export { verkehrsmittelAus, FERN_GATTUNGEN } from "./verkehrsmittel.ts";
export { haltSchluessel } from "./schluessel.ts";
