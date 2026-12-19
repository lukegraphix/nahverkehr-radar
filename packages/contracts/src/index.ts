/**
 * Gemeinsamer Vertrag zwischen API, Worker und Web-App.
 * Interne Router- und Feed-Schemata (MOTIS, GTFS, DBF) tauchen hier bewusst nicht auf.
 * Alle Zeiten sind ISO 8601 in UTC.
 */

export const VERTRAGSVERSION = 2;

export type Verkehrsmittel =
  | "fernzug" | "regionalzug" | "s_bahn" | "u_bahn" | "tram" | "bus" | "faehre" | "seilbahn" | "sonstiges";

export const ALLE_VERKEHRSMITTEL: readonly Verkehrsmittel[] = [
  "fernzug", "regionalzug", "s_bahn", "u_bahn", "tram", "bus", "faehre", "seilbahn", "sonstiges",
];

/** Art eines öffentlichen Werts (Datenmodell: Soll, Prognose, gemessen, Fahrgast). */
export type Werttyp = "soll" | "prognose" | "gemessen" | "fahrgast";

export type QuellenId = "fahrplan" | "router" | "dbf" | "echtzeit";

export type Quellenzustand =
  | "ok"                 // liefert aktuelle Daten
  | "eingeschraenkt"     // teilweise Fehler, Daten können fehlen oder veraltet sein
  | "ausgefallen"        // aktuell keine Antwort; Fallback aktiv
  | "deaktiviert"        // bewusst abgeschaltet (z. B. Lizenz ungeklärt)
  | "wartung"            // geplante Arbeit (z. B. Fahrplan-Update), mit Ende im Hinweis
  | "nicht_konfiguriert";

export interface Quellenstatus {
  id: QuellenId;
  zustand: Quellenzustand;
  /** Kurze, für Nutzer verständliche Erklärung, z. B. "Fahrplan gilt nur noch bis …". */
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
  /** Stabiler Schlüssel für Favoriten: Name + gerundete Koordinate. */
  schluessel: string;
  name: string;
  lat: number;
  lon: number;
  verkehrsmittel: Verkehrsmittel[];
  /** Luftlinie zur angefragten Kartenzelle in Metern (nur bei /api/nearby). */
  luftlinieM?: number;
  /** Steige/Gleise mit eigener Position (nur bei /api/nearby, für die Karte). */
  steige?: Steig[];
}

export interface Steig {
  id: string;
  /** Gleis- bzw. Steigbezeichnung aus dem Fahrplan, z. B. "1", "A", "3a". */
  bezeichnung: string;
  lat: number;
  lon: number;
}

/**
 * Offizieller Hinweis eines Verkehrsunternehmens (derzeit: DB IRIS über die eigene DBF-Instanz).
 * Getrennt von Fahrgastmeldungen (Grundsatz: offizielle Störung und Fahrgastmeldung sind getrennte Entscheidungen).
 */
export interface OffiziellerHinweis {
  text: string;
  art: "grund" | "qualitaet" | "ersatzverkehr";
  quelle: "dbf";
  /** Zeitpunkt der Meldung laut Quelle (ISO), falls bekannt. */
  um: string | null;
}

export interface Ereignis {
  /** Fahrt-ID im aktiven Datenstand inkl. Betriebstag. */
  fahrtId: string;
  art: "abfahrt" | "ankunft";
  halt: { id: string; name: string; steig: string | null; steigGeplant: string | null };
  linie: string;
  verkehrsmittel: Verkehrsmittel;
  richtung: string;
  /** Lage des Ziels der Fahrt (für die Ausfahrtrichtung in der Bahnhofsansicht). */
  zielPunkt?: { lat: number; lon: number };
  betreiber: string;
  zeit: Zeitwert;
  /** Gesamte Fahrt fällt aus. */
  ausfall: boolean;
  /** Nur dieser Halt entfällt (kein Gesamtausfall). */
  haltEntfaellt: boolean;
  quellen: QuellenId[];
  /** Offizielle Hinweise zu dieser Fahrt (z. B. „Bauarbeiten“), nur bei sicherer Zuordnung. */
  hinweise?: OffiziellerHinweis[];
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
  /** Bahnhofsweite offizielle Hinweise, z. B. Ersatzverkehr mit Bus. */
  hinweise?: OffiziellerHinweis[];
}

export interface FahrtHalt {
  halt: { id: string; name: string; lat: number; lon: number; mitte?: LatLon; steig: string | null };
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

/**
 * Fahrzeug auf seiner Fahrplanposition: zwischen zwei Halten nach Plan- bzw. Prognosezeit
 * interpoliert. Ausdrücklich KEIN gemessener Standort (Grundsatz: Prognosezeiten liefern keine GPS-Position).
 */
export interface FahrzeugAbschnitt {
  fahrtId: string;
  linie: string;
  verkehrsmittel: Verkehrsmittel;
  von: { name: string; lat: number; lon: number };
  nach: { name: string; lat: number; lon: number };
  abfahrt: string;
  ankunft: string;
  /** Prognose statt Plan (dann typ "prognose"); Position bleibt dennoch berechnet. */
  typ: "soll" | "prognose";
  polyline: string;
  praezision: number;
}

export interface FahrzeugeAntwort {
  vertrag: typeof VERTRAGSVERSION;
  /** Immer "fahrplanposition": berechnet, nicht gemessen. */
  art: "fahrplanposition";
  von: string;
  bis: string;
  abschnitte: FahrzeugAbschnitt[];
  datenstand: string;
}

export interface Ort {
  typ: "halt" | "adresse" | "ort";
  /** Bei Halten die Halt-ID im aktiven Stand, sonst null. */
  haltId: string | null;
  name: string;
  /** Ergänzung wie Stadt/Stadtteil für die Anzeige. */
  zusatz: string | null;
  lat: number;
  lon: number;
  verkehrsmittel: Verkehrsmittel[];
}

export interface OrteAntwort { vertrag: typeof VERTRAGSVERSION; orte: Ort[] }

/** Start/Ziel einer Reise: Halt-ID oder Koordinate (nur im Request-Body, docs/architektur.md). */
export type Wegpunkt = { haltId: string } | { lat: number; lon: number; name?: string };

export interface ReiseSuche {
  von: Wegpunkt;
  nach: Wegpunkt;
  /** Abfahrts- bzw. Ankunftszeit (ISO); fehlt = jetzt. */
  zeit?: string;
  ankunft?: boolean;
  verkehrsmittel?: Verkehrsmittel[];
  /** Mindestumstiegszeit in Minuten zusätzlich zum Fußweg (persönliche Reserve). */
  umstiegsreserveMin?: number;
}

export interface Fussabschnitt {
  art: "fuss";
  von: { name: string; lat: number; lon: number };
  nach: { name: string; lat: number; lon: number };
  start: string;
  ende: string;
  dauerMin: number;
  distanzM: number;
  verlauf: { polyline: string; praezision: number };
  /** Abbiegehinweise aus dem Fußwegrouting (OSM), z. B. „Links in die Goethestraße“. */
  anweisungen: { text: string; distanzM: number }[];
  /** Überwege (OSM) höchstens 12 m neben dem Weg – zeigt, wo man sicher die Straße quert. */
  ueberwege?: { lat: number; lon: number; art: "ampel" | "zebra" | "markiert" | "ungeregelt" | "bahn"; ton: boolean }[];
  /** Straßenseite des folgenden Einstiegs-Steigs + nächster sicherer Überweg, nur wenn der Steig neben dem Weg liegt. */
  steigHinweis?: {
    seite: "links" | "rechts";
    abstandM: number;
    ueberweg: { art: "ampel" | "zebra" | "markiert" | "ungeregelt" | "bahn"; abstandM: number; lat: number; lon: number } | null;
    text: string;
  };
}

/** Haltestellenmitte. */
export interface LatLon { lat: number; lon: number }

export interface Fahrtabschnitt {
  art: "fahrt";
  fahrtId: string;
  linie: string;
  verkehrsmittel: Verkehrsmittel;
  richtung: string;
  betreiber: string;
  /** lat/lon = Steig (Ziel des Fußwegs); mitte = Haltestellenmitte wie im Radar, nur wenn sie mehr als 8 m abweicht. */
  einstieg: { haltId: string; name: string; lat: number; lon: number; mitte?: LatLon; steig: string | null; zeit: Zeitwert };
  ausstieg: { haltId: string; name: string; lat: number; lon: number; mitte?: LatLon; steig: string | null; zeit: Zeitwert };
  /** haltId/abfahrt (für „früher/später zusteigen“); ältere gespeicherte Reisen haben sie nicht. */
  zwischenhalte: { name: string; lat: number; lon: number; mitte?: LatLon; zeit: string | null; haltId?: string; abfahrt?: string | null }[];
  ausfall: boolean;
  verlauf: { polyline: string; praezision: number; herkunft: "geroutet" | "schematisch" };
  /** Offizielle Hinweise zum Zug am Einstieg (DBF, ≤ 3 h vor Abfahrt). */
  hinweise?: OffiziellerHinweis[];
  /** Bei Ausfall mögliche Ersatzzüge aus der Tafel des Einstiegs (gleiche Gattung, hält am Ausstieg). */
  ersatz?: ErsatzZug[];
  /** Ausstieg wird von diesem Zug laut Tafel nicht bedient. */
  ausstiegEntfaellt?: boolean;
}

export interface ErsatzZug { linie: string; abfahrt: string; geplant: string; steig: string | null; ziel: string }

export type Abschnitt = Fussabschnitt | Fahrtabschnitt;

export interface Umstieg {
  /** Index des ankommenden Fahrtabschnitts in "abschnitte". */
  nachAbschnitt: number;
  /** Zeit zwischen Ankunft und Abfahrt (inkl. Fußweg) in Minuten. */
  zeitMin: number;
  fussMin: number;
  /** Puffer = zeitMin − fussMin. */
  pufferMin: number;
  bewertung: "sicher" | "knapp" | "gefaehrdet" | "nicht_erreichbar";
}

export interface Reise {
  id: string;
  start: string;
  ende: string;
  dauerMin: number;
  umstiege: number;
  fussMin: number;
  abschnitte: Abschnitt[];
  umstiegsbewertung: Umstieg[];
  /** Schlechteste Umstiegsbewertung der Reise. */
  bewertung: Umstieg["bewertung"];
  /** Zeitpunkt der letzten Live-Aktualisierung in der Begleitung (Prognosen, Ausfälle). */
  liveStand?: string;
}

export interface ReiseAntwort {
  vertrag: typeof VERTRAGSVERSION;
  reisen: Reise[];
  /** Reiner Fußweg, falls sinnvoll (kurze Strecken). */
  fussweg: { dauerMin: number; distanzM: number } | null;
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
  code: "ungueltige_anfrage" | "nicht_gefunden" | "quelle_ausgefallen" | "intern" | "anmeldung_noetig";
  quellen?: Quellenstatus[];
}

export { verkehrsmittelAus, FERN_GATTUNGEN } from "./verkehrsmittel.ts";
export { haltSchluessel } from "./schluessel.ts";
export { anzeigeName } from "./anzeigename.ts";
export * from "./begleitung.ts";
export { textPruefen, filterNormal } from "./filter.ts";
export * from "./geschenke.ts";
export * from "./kollektionen.ts";
