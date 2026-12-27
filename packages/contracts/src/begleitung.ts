import type { Reise, Verkehrsmittel } from "./index.ts";

/**
 * Reisebegleitung: Losgehzeit, Alarmregel, Richtungsprüfung und Phasen.
 * Reine Funktionen ohne I/O – laufen auf dem Gerät (Position verlässt es nicht) und im Worker.
 * Schwellwerte sind die Startwerte; im Feldtest zu justieren.
 */

export type LonLat = [number, number];

export interface LosgehEingabe {
  /** Erwartete Einstiegsabfahrt (Prognose, sonst Plan), ISO. */
  abfahrt: string;
  /** Geroutete Gehzeit bis zum Halt in Minuten. */
  gehMin: number;
  /** Zugangspuffer (z. B. unbekannter Bahnsteig), Minuten. */
  zugangMin: number;
  /** Persönliche Reserve, Minuten. */
  reserveMin: number;
}

/** Losgehzeit = erwartete Einstiegsabfahrt − Gehzeit − Zugangspuffer − Reserve, auf volle Minute abgerundet. */
export function losgehzeit(e: LosgehEingabe): Date {
  const ms = Date.parse(e.abfahrt) - (e.gehMin + e.zugangMin + e.reserveMin) * 60_000;
  return new Date(Math.floor(ms / 60_000) * 60_000);
}

/**
 * Alarm neu festlegen. Offizielle neuere Prognosen dürfen ihn in beide Richtungen verschieben;
 * eine unbestätigte Meldung (Fahrgast, mehrdeutige Quelle) darf ihn nie nach hinten verschieben.
 */
export function alarmAnpassen(bisher: Date, neu: Date, offiziell: boolean): Date {
  if (!offiziell && neu.getTime() > bisher.getTime()) return bisher;
  return neu;
}

// ---------- Geometrie ----------
export function meterZwischen(a: LonLat, b: LonLat): number {
  const dx = (b[0] - a[0]) * 111_320 * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  const dy = (b[1] - a[1]) * 110_540;
  return Math.hypot(dx, dy);
}

/** Projektion eines Punkts auf einen Linienzug: Abstand (m) und Fortschritt entlang der Linie (m). */
export function projektion(linie: LonLat[], p: LonLat): { abstandM: number; fortschrittM: number } {
  let best = { abstandM: Infinity, fortschrittM: 0 };
  let kum = 0;
  for (let i = 0; i < linie.length - 1; i++) {
    const a = linie[i]!, b = linie[i + 1]!;
    const k = Math.cos(a[1] * (Math.PI / 180));
    const ax = 0, ay = 0, bx = (b[0] - a[0]) * 111_320 * k, by = (b[1] - a[1]) * 110_540;
    const px = (p[0] - a[0]) * 111_320 * k, py = (p[1] - a[1]) * 110_540;
    const l2 = bx * bx + by * by;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * bx + (py - ay) * by) / l2)) : 0;
    const d = Math.hypot(px - t * bx, py - t * by);
    const seg = Math.sqrt(l2);
    if (d < best.abstandM) best = { abstandM: d, fortschrittM: kum + t * seg };
    kum += seg;
  }
  return best;
}

// ---------- Richtungsprüfung ----------
export interface Messung { lon: number; lat: number; genauigkeitM: number; zeit: number }

export type Kurs = "sammelt" | "auf_kurs" | "unsicher" | "abweichung";

export interface KursErgebnis {
  kurs: Kurs;
  abstandM: number | null;
  fortschrittM: number | null;
  korridorM: number;
  verwertbar: number;
  grund: string | null;
}

export const RICHTUNG = {
  minMessungen: 3,       // drei verwertbare Messungen …
  minSpanneMs: 60_000,   // … über mindestens 60 s
  maxGenauigkeitM: 50,   // Genauigkeit besser als 50 m
  minKorridorM: 100,     // Korridor mindestens 100 m oder doppelte Messungenauigkeit
  rueckschrittM: 80,     // anhaltend rückläufiger Fortschritt
  zurueckFaktor: 0.8,    // Hysterese: zurück "auf Kurs" erst deutlich im Korridor
} as const;

/**
 * Bewertet die letzten Messungen gegen den gewählten Teilweg. Abweichung nur bei anhaltender Entfernung
 * (alle letzten drei verwertbaren Messungen außerhalb) oder rückläufigem Fortschritt; Stillstand ist kein Fehler.
 */
export function kursPruefen(linie: LonLat[], messungen: Messung[], vorher: Kurs = "sammelt"): KursErgebnis {
  const ok = messungen.filter((m) => m.genauigkeitM <= RICHTUNG.maxGenauigkeitM).sort((a, b) => a.zeit - b.zeit);
  const letzte = messungen.at(-1);
  const korridor = Math.max(RICHTUNG.minKorridorM, 2 * (letzte?.genauigkeitM ?? 0));
  const leer: KursErgebnis = { kurs: "sammelt", abstandM: null, fortschrittM: null, korridorM: korridor, verwertbar: ok.length, grund: null };
  if (linie.length < 2 || !letzte) return leer;
  if (letzte.genauigkeitM > RICHTUNG.maxGenauigkeitM) {
    return { ...leer, kurs: vorher === "abweichung" ? "abweichung" : "unsicher", grund: `Position ungenau (±${Math.round(letzte.genauigkeitM)} m)` };
  }
  if (ok.length < RICHTUNG.minMessungen || ok.at(-1)!.zeit - ok[0]!.zeit < RICHTUNG.minSpanneMs) {
    const p = projektion(linie, [letzte.lon, letzte.lat]);
    return { ...leer, abstandM: p.abstandM, fortschrittM: p.fortschrittM };
  }
  const proj = ok.map((m) => ({ m, ...projektion(linie, [m.lon, m.lat]), korridor: Math.max(RICHTUNG.minKorridorM, 2 * m.genauigkeitM) }));
  const jetzt = proj.at(-1)!;
  const drei = proj.slice(-RICHTUNG.minMessungen);
  const alleDraussen = drei.every((x) => x.abstandM > x.korridor);
  const spanne = proj.filter((x) => jetzt.m.zeit - x.m.zeit >= RICHTUNG.minSpanneMs).at(-1);
  const rueckwaerts = spanne !== undefined && spanne.fortschrittM - jetzt.fortschrittM > RICHTUNG.rueckschrittM
    && drei.every((x, i) => i === 0 || x.fortschrittM <= drei[i - 1]!.fortschrittM + 5);
  const basis = { abstandM: jetzt.abstandM, fortschrittM: jetzt.fortschrittM, korridorM: jetzt.korridor, verwertbar: ok.length };
  if (alleDraussen) return { ...basis, kurs: "abweichung", grund: `seit mehreren Messungen ${Math.round(jetzt.abstandM)} m neben dem Weg` };
  if (rueckwaerts) return { ...basis, kurs: "abweichung", grund: "Fortschritt rückläufig – falsche Richtung?" };
  // Hysterese: aus "abweichung" erst zurück, wenn deutlich im Korridor
  if (vorher === "abweichung" && jetzt.abstandM > jetzt.korridor * RICHTUNG.zurueckFaktor) return { ...basis, kurs: "abweichung", grund: "noch nicht sicher zurück auf dem Weg" };
  return { ...basis, kurs: "auf_kurs", grund: null };
}

/**
 * Web-App ohne Hintergrund-GPS: Nach dem Öffnen gibt es oft nur wenige, ungenaue Messungen. Mitfahrt gilt als belegt,
 * wenn die letzte Messung auf der Strecke und klar hinter dem Einstieg liegt und entweder der Einstieg schon belegt ist
 * (`vorbelegt`: am Einstiegshalt gewesen oder vorige Fahrt bestätigt) oder zwei Messungen Fahrtempo in Fahrtrichtung zeigen.
 */
export const UNTERWEGS = { maxGenauigkeitM: 200, minKorridorM: 150, wegM: 500, wegAnteil: 0.3, tempoMs: 4, minBewegungM: 80 } as const;
export function unterwegsPruefen(linie: LonLat[], einstieg: LonLat, messungen: Messung[], vorbelegt: boolean): boolean {
  if (linie.length < 2) return false;
  const ok = messungen.filter((m) => m.genauigkeitM <= UNTERWEGS.maxGenauigkeitM).sort((a, b) => a.zeit - b.zeit)
    .map((m) => ({ m, ...projektion(linie, [m.lon, m.lat]) }))
    .filter((x) => x.abstandM <= Math.max(UNTERWEGS.minKorridorM, x.m.genauigkeitM));
  const b = ok.at(-1);
  if (!b || b.m.zeit !== Math.max(...messungen.map((m) => m.zeit))) return false;
  let laenge = 0;
  for (let i = 1; i < linie.length; i++) laenge += meterZwischen(linie[i - 1]!, linie[i]!);
  if (b.fortschrittM - projektion(linie, einstieg).fortschrittM < Math.min(UNTERWEGS.wegM, laenge * UNTERWEGS.wegAnteil)) return false;
  if (vorbelegt) return true;
  return ok.some((a) => {
    const s = (b.m.zeit - a.m.zeit) / 1000, weg = b.fortschrittM - a.fortschrittM;
    return s >= 3 && weg >= Math.max(UNTERWEGS.minBewegungM, (a.m.genauigkeitM + b.m.genauigkeitM) / 2) && weg / s >= UNTERWEGS.tempoMs;
  });
}

// ---------- Phasen ----------
export type Phase = "fussweg" | "warten" | "fahrt" | "umstieg" | "beendet";

export interface PhasenAbschnitt { art: "fuss" | "fahrt"; start: number; ende: number }

/** Phase aus der Uhrzeit: vor der ersten Fahrt Fußweg bzw. Warten am Halt, zwischen Fahrten Umstieg. */
export function phase(abschnitte: PhasenAbschnitt[], jetzt: number, amEinstiegshalt = false): { phase: Phase; index: number } {
  const fahrten = abschnitte.map((a, i) => ({ ...a, i })).filter((a) => a.art === "fahrt");
  if (!fahrten.length) return { phase: jetzt >= (abschnitte.at(-1)?.ende ?? 0) ? "beendet" : "fussweg", index: 0 };
  if (jetzt >= abschnitte.at(-1)!.ende) return { phase: "beendet", index: abschnitte.length - 1 };
  const erste = fahrten[0]!;
  if (jetzt < erste.start) return { phase: amEinstiegshalt ? "warten" : "fussweg", index: erste.i };
  const laufend = fahrten.find((f) => jetzt >= f.start && jetzt < f.ende);
  if (laufend) return { phase: "fahrt", index: laufend.i };
  const naechste = fahrten.find((f) => f.start > jetzt);
  return naechste ? { phase: "umstieg", index: naechste.i } : { phase: "fussweg", index: abschnitte.length - 1 };
}

// ---------- Live-Schritte (Live-Leiste in der App, optionale Sperrbildschirm-Updates) ----------

export interface LiveSchritt {
  /** Zeitpunkt der Meldung (Push); Ein-/Ausstieg kommen 2 min vorher. */
  zeit: string;
  /** Tatsächlicher Zeitpunkt (Ab-/Ankunft) für die Restzeit in der App; fehlt = zeit. */
  bis?: string;
  art: "losgehen" | "einsteigen" | "aussteigen" | "umstieg" | "ankunft";
  titel: string;
  text: string;
  linie: string | null;
  verkehrsmittel: Verkehrsmittel | null;
}

const UHR = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
const hhmm = (iso: string) => UHR.format(new Date(iso));
const gleis = (s: string | null, vm: Verkehrsmittel) => (s ? ` · ${/^\d/.test(s) && (vm === "fernzug" || vm === "regionalzug" || vm === "s_bahn") ? "Gl." : "Steig"} ${s}` : "");

/** Schritte einer Reise in zeitlicher Reihenfolge; vergangene werden mitgeliefert (Filter beim Aufrufer). */
export function liveSchritte(reise: Reise, losgehen: Date | null): LiveSchritt[] {
  type F = Extract<Reise["abschnitte"][number], { art: "fahrt" }>;
  const fahrten = reise.abschnitte.filter((a): a is F => a.art === "fahrt");
  const z = (w: { geplant: string; erwartet: string | null }) => w.erwartet ?? w.geplant;
  const minus = (iso: string, min: number) => new Date(Date.parse(iso) - min * 60_000).toISOString();
  const s: LiveSchritt[] = [];
  const erste = fahrten[0];
  if (erste && losgehen) {
    s.push({ zeit: losgehen.toISOString(), art: "losgehen", titel: "Losgehen", text: `Zu ${erste.einstieg.name}: ${erste.linie} ab ${hhmm(z(erste.einstieg.zeit))}${gleis(erste.einstieg.steig, erste.verkehrsmittel)}`, linie: erste.linie, verkehrsmittel: erste.verkehrsmittel });
  }
  fahrten.forEach((f, i) => {
    const ab = z(f.einstieg.zeit), an = z(f.ausstieg.zeit);
    if (i === 0) {
      s.push({ zeit: minus(ab, 2), bis: ab, art: "einsteigen", titel: `${f.linie} kommt gleich`, text: `Richtung ${f.richtung}, ab ${hhmm(ab)}${gleis(f.einstieg.steig, f.verkehrsmittel)}`, linie: f.linie, verkehrsmittel: f.verkehrsmittel });
    } else {
      const vorher = fahrten[i - 1]!;
      const puffer = Math.round((Date.parse(ab) - Date.parse(z(vorher.ausstieg.zeit))) / 60_000);
      s.push({ zeit: z(vorher.ausstieg.zeit), art: "umstieg", titel: `Umstieg in ${f.linie}`, text: `Ab ${f.einstieg.name} um ${hhmm(ab)}${gleis(f.einstieg.steig, f.verkehrsmittel)} · ${puffer} min Zeit`, linie: f.linie, verkehrsmittel: f.verkehrsmittel });
    }
    s.push({ zeit: minus(an, 2), bis: an, art: "aussteigen", titel: i === fahrten.length - 1 ? "Gleich aussteigen" : "Gleich umsteigen", text: `${f.ausstieg.name} um ${hhmm(an)}`, linie: f.linie, verkehrsmittel: f.verkehrsmittel });
  });
  s.push({ zeit: reise.ende, art: "ankunft", titel: "Angekommen", text: "Gute Weiterreise!", linie: null, verkehrsmittel: null });
  return s.sort((a, b) => a.zeit.localeCompare(b.zeit));
}

// ---------- Einstiegserkennung (auf dem Gerät) ----------
export type EinstiegStatus = "warten" | "erkannt" | "noch_am_halt" | "unsicher";
export interface EinstiegErgebnis {
  status: EinstiegStatus;
  /** Gemessener Zeitpunkt des Losfahrens (erste Messung, die sich mit Fahrzeugtempo entlang der Strecke entfernt). */
  losgefahrenUm: number | null;
  /** Abweichung zur geplanten bzw. erwarteten Abfahrt in Minuten (gerundet), null wenn unbekannt. */
  abweichungMin: number | null;
  /**
   * Woher die Abweichung stammt: "abfahrt" = Messung am Halt und kurz danach (genau);
   * "position" = aus Ort und Zeit in der fahrenden Bahn gegen den Fahrplan der Zwischenhalte geschätzt
   * (z. B. Bildschirm war beim Losfahren gesperrt); null = unbekannt.
   */
  quelle?: "abfahrt" | "position" | null;
}

/** Planzeit an einem Fortschritt entlang der Strecke (Meter), linear zwischen Halten mit Planzeit. */
export function planzeitBei(fahrplan: { fortschrittM: number; zeit: number }[], fortschrittM: number): number | null {
  const f = [...fahrplan].sort((a, b) => a.fortschrittM - b.fortschrittM);
  if (f.length < 2 || fortschrittM < f[0]!.fortschrittM || fortschrittM > f.at(-1)!.fortschrittM) return null;
  for (let i = 1; i < f.length; i++) {
    const a = f[i - 1]!, b = f[i]!;
    if (fortschrittM <= b.fortschrittM) {
      const t = b.fortschrittM > a.fortschrittM ? (fortschrittM - a.fortschrittM) / (b.fortschrittM - a.fortschrittM) : 0;
      return a.zeit + t * (b.zeit - a.zeit);
    }
  }
  return null;
}

/** Höchstens so lange darf die Lücke zwischen „noch am Halt“ und „unterwegs“ sein, damit die Abfahrtszeit als gemessen gilt. */
const MAX_LUECKE_MS = 2 * 60_000;

export const EINSTIEG = {
  vorlaufMs: 2 * 60_000,       // ab 2 min vor Abfahrt prüfen
  nachlaufMs: 10 * 60_000,     // bis 10 min nach Abfahrt
  wegM: 150,                   // so weit entlang der Strecke vom Halt entfernt
  tempoMs: 4,                  // m/s: schneller als zu Fuß
  amHaltM: 100,                // noch am Halt
  nachfragenNachMs: 3 * 60_000, // 3 min nach Abfahrt noch am Halt -> nachfragen
} as const;

/**
 * Erkennt, ob man in die gewählte Fahrt eingestiegen ist: Das Gerät entfernt sich nach der Abfahrtszeit mit
 * Fahrzeugtempo entlang der Strecke vom Einstiegshalt. Pünktlichkeit ergibt sich aus dem Zeitpunkt des Losfahrens.
 */
export function einstiegPruefen(strecke: LonLat[], halt: LonLat, abfahrtMs: number, messungen: Messung[], jetzt: number,
  /** Planzeiten entlang der Strecke (Einstieg, Zwischenhalte, Ausstieg), für die Schätzung aus der Position. */
  fahrplan?: { fortschrittM: number; zeit: number }[]): EinstiegErgebnis {
  const ok = messungen.filter((m) => m.genauigkeitM <= RICHTUNG.maxGenauigkeitM && m.zeit >= abfahrtMs - EINSTIEG.vorlaufMs).sort((a, b) => a.zeit - b.zeit);
  const leer: EinstiegErgebnis = { status: "warten", losgefahrenUm: null, abweichungMin: null };
  if (jetzt < abfahrtMs - EINSTIEG.vorlaufMs) return leer;
  const startFortschritt = strecke.length > 1 ? projektion(strecke, halt).fortschrittM : 0;
  for (let i = 1; i < ok.length; i++) {
    const a = ok[i - 1]!, b = ok[i]!;
    const dt = (b.zeit - a.zeit) / 1000;
    if (dt <= 0) continue;
    const tempo = meterZwischen([a.lon, a.lat], [b.lon, b.lat]) / dt;
    const p = projektion(strecke, [b.lon, b.lat]);
    const korridor = Math.max(60, 2 * b.genauigkeitM);
    if (p.abstandM <= korridor && p.fortschrittM - startFortschritt >= EINSTIEG.wegM && tempo >= EINSTIEG.tempoMs) {
      // Gemessen: letzte Messung noch am Halt und die nächste höchstens 2 min später -> Losfahren dazwischen
      const amHalt = ok.slice(0, i).filter((m) => meterZwischen([m.lon, m.lat], halt) <= EINSTIEG.amHaltM).at(-1);
      const danach = amHalt ? ok[ok.indexOf(amHalt) + 1]! : null;
      if (amHalt && danach && danach.zeit - amHalt.zeit <= MAX_LUECKE_MS) {
        const los = Math.round((amHalt.zeit + danach.zeit) / 2);
        return { status: "erkannt", losgefahrenUm: los, abweichungMin: Math.round((los - abfahrtMs) / 60_000), quelle: "abfahrt" };
      }
      // Sonst (z. B. Bildschirm beim Losfahren gesperrt): Verspätung aus Ort/Zeit in der Bahn gegen den Fahrplan schätzen.
      // Der Zeitpunkt der ersten Messung danach wäre falsch – er misst das Entsperren, nicht das Losfahren.
      const plan = fahrplan ? planzeitBei(fahrplan, p.fortschrittM) : null;
      if (plan !== null) {
        const verspaetung = b.zeit - plan;
        return { status: "erkannt", losgefahrenUm: Math.round(abfahrtMs + verspaetung), abweichungMin: Math.round(verspaetung / 60_000), quelle: "position" };
      }
      return { status: "erkannt", losgefahrenUm: null, abweichungMin: null, quelle: null };
    }
  }
  const letzte = ok.at(-1);
  if (!letzte || jetzt - letzte.zeit > 60_000) return { ...leer, status: jetzt > abfahrtMs + EINSTIEG.nachfragenNachMs ? "unsicher" : "warten" };
  const amHalt = meterZwischen([letzte.lon, letzte.lat], halt) <= EINSTIEG.amHaltM;
  if (amHalt && jetzt > abfahrtMs + EINSTIEG.nachfragenNachMs) return { ...leer, status: "noch_am_halt" };
  if (jetzt > abfahrtMs + EINSTIEG.nachlaufMs) return { ...leer, status: "unsicher" };
  return leer;
}

// ---------- Reiseabschluss (Ankunft per Zeit oder GPS-Zielnähe) ----------

export const ABSCHLUSS = {
  /** Zielradius um Ausstieg der letzten Fahrt bzw. Endziel. */
  radiusM: 300,
  /** Messungen mit schlechterer Genauigkeit zählen nicht. */
  maxGenauigkeitM: 200,
  /** Ungenauigkeit wird bis zu diesem Wert zum Radius addiert. */
  genauigkeitZuschlagM: 100,
  /** Frühestens so lange vor der (erwarteten) Ankunft der letzten Fahrt gilt Zielnähe als Ankunft. */
  vorlaufMs: 3 * 60_000,
  /** Offene Abschlüsse werden so lange nach der Ankunft lokal vorgehalten. */
  haltenMs: 24 * 60 * 60_000,
} as const;

export interface AbschlussZiel {
  /** Ausstieg der letzten Fahrt und Endziel (nach dem letzten Fußweg). */
  orte: LonLat[];
  /** Erwartete Ankunft der letzten Fahrt am Ausstieg (inkl. Verspätung). */
  ankunftFahrtMs: number;
}

export type AbschlussPruefung = "angekommen" | "nicht_am_ziel" | "zu_frueh" | "ungenau" | "abgelaufen";

/**
 * Plausible Zielnähe: Messung nah genug an Ausstieg oder Endziel, nicht vor der Ankunft der letzten Fahrt,
 * höchstens 24 h danach. Ob überhaupt mitgefahren wurde, entscheidet der Aufrufer (bestätigte Abschnitte).
 */
export function abschlussPruefen(z: AbschlussZiel, m: Messung, jetzt: number): AbschlussPruefung {
  if (jetzt > z.ankunftFahrtMs + ABSCHLUSS.haltenMs) return "abgelaufen";
  if (m.zeit < z.ankunftFahrtMs - ABSCHLUSS.vorlaufMs) return "zu_frueh";
  if (m.genauigkeitM > ABSCHLUSS.maxGenauigkeitM) return "ungenau";
  const radius = ABSCHLUSS.radiusM + Math.min(m.genauigkeitM, ABSCHLUSS.genauigkeitZuschlagM);
  return z.orte.some((o) => meterZwischen(o, [m.lon, m.lat]) <= radius) ? "angekommen" : "nicht_am_ziel";
}

/**
 * Zeiten für die Phasen: Fahrten mit Prognose, folgende Fußwege um die Verspätung der vorigen Fahrt verschoben,
 * damit eine verspätete letzte Fahrt nicht schon zur geplanten Zeit als „angekommen“ gilt.
 */
export function abschnittZeiten(reise: Reise): PhasenAbschnitt[] {
  let verschiebung = 0;
  return reise.abschnitte.map((a) => {
    if (a.art === "fuss") return { art: "fuss", start: Date.parse(a.start) + verschiebung, ende: Date.parse(a.ende) + verschiebung };
    const geplant = Date.parse(a.ausstieg.zeit.geplant);
    const ende = Date.parse(a.ausstieg.zeit.erwartet ?? a.ausstieg.zeit.geplant);
    verschiebung = Math.max(0, ende - geplant);
    return { art: "fahrt", start: Date.parse(a.einstieg.zeit.erwartet ?? a.einstieg.zeit.geplant), ende };
  });
}

/** Ziel einer Reise für den Abschluss (null ohne Fahrt). */
export function abschlussZiel(reise: Reise): AbschlussZiel | null {
  const fahrten = reise.abschnitte.filter((a) => a.art === "fahrt");
  const letzte = fahrten.at(-1);
  if (!letzte || letzte.art !== "fahrt") return null;
  const schluss = reise.abschnitte.at(-1)!;
  const orte: LonLat[] = [[letzte.ausstieg.lon, letzte.ausstieg.lat]];
  if (schluss.art === "fuss") orte.push([schluss.nach.lon, schluss.nach.lat]);
  return { orte, ankunftFahrtMs: Date.parse(letzte.ausstieg.zeit.erwartet ?? letzte.ausstieg.zeit.geplant) };
}
