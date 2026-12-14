/**
 * Laufende Begleitung: Die ganze Reise mit den offiziellen DB-Prognosen (eigene DBF-Instanz) nachführen –
 * Einstiege, Ausstiege, Umstiegszeiten, Störungstexte, Ausfälle mit möglichen Ersatzzügen und die Ankunft am Ziel.
 *
 * Je Zugabschnitt wird höchstens eine Tafel gelesen:
 * - noch nicht abgefahren (≤ 3 h): Tafel des Einstiegs (Abfahrtsprognose, Gleis, Ausfall, Hinweise),
 * - unterwegs: Tafel des nächsten Halts vor dem Zug (dort fährt er wieder ab → aktuelle Verspätung, neue Störungen).
 * Ausstiegszeiten folgen der zuletzt beobachteten Verspätung der Fahrt (Verspaetungen). Bus/Tram bleiben bei Plan.
 */
import type { Abschnitt, ErsatzZug, Ereignis, OffiziellerHinweis, Reise, Zeitwert } from "@radar/contracts";
import { berlinHHMM, dbfLinie, eigeneLinie, irisZeit, type DbfAbfahrt } from "./dbf.ts";
import { umstiegeBewerten } from "./reise.ts";
import type { Verspaetungen } from "./verspaetungen.ts";

export interface TafelLage { ereignisse: Ereignis[]; roh: DbfAbfahrt[] }
export type TafelQuelle = (haltId: string, name: string) => Promise<TafelLage | null>;
type Fahrt = Extract<Abschnitt, { art: "fahrt" }>;

const ZUG = new Set(["fernzug", "regionalzug", "s_bahn"]);
const zeitVon = (z: Zeitwert) => Date.parse(z.erwartet ?? z.geplant);
const plus = (iso: string, min: number) => new Date(Date.parse(iso) + min * 60_000).toISOString();
const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)|hbf|hauptbahnhof|[^a-zäöüß]/g, "");

/** Rohen DBF-Eintrag zu unserem Zug finden: gleiche Gattung/Linie, gleiche Planabfahrt (HH:MM, Berlin). */
export function rohFinden(roh: DbfAbfahrt[], linie: string, geplant: string): DbfAbfahrt | null {
  const eig = eigeneLinie(linie), hhmm = berlinHHMM(geplant);
  const t = roh.filter((a) => { const d = dbfLinie(a); const z = irisZeit(a.scheduledDeparture);
    return d.gattung === eig.gattung && (eig.linie === null || d.linie === eig.linie) && z !== null && berlinHHMM(z) === hhmm; });
  return t.length === 1 ? t[0]! : null;
}

/** Mögliche Ersatzzüge bei Ausfall: gleiche Gattung, nicht ausgefallen, hält am Ausstieg, Abfahrt −30 … +120 min. */
export function ersatzSuchen(roh: DbfAbfahrt[], a: Fahrt): ErsatzZug[] {
  const gattung = eigeneLinie(a.linie).gattung, ziel = norm(a.ausstieg.name), plan = Date.parse(a.einstieg.zeit.geplant);
  return roh
    .filter((x) => !x.isCancelled && dbfLinie(x).gattung === gattung && (x.route ?? []).some((r) => !r.isCancelled && norm(r.name) === ziel))
    .map((x) => { const g = irisZeit(x.scheduledDeparture); return g ? { x, g } : null; })
    .filter((v): v is { x: DbfAbfahrt; g: string } => v !== null && Date.parse(v.g) >= plan - 30 * 60_000 && Date.parse(v.g) <= plan + 120 * 60_000
      && !(berlinHHMM(v.g) === berlinHHMM(a.einstieg.zeit.geplant) && v.x.train.replace(/\s+/g, "") === a.linie.replace(/\s+/g, "")))
    .slice(0, 3)
    .map(({ x, g }) => ({ linie: x.train, geplant: g, abfahrt: plus(g, x.delayDeparture ?? 0), steig: x.platform, ziel: x.destination }));
}

function mitPrognose(z: Zeitwert, min: number, um: number): Zeitwert {
  return { geplant: z.geplant, erwartet: plus(z.geplant, min), typ: "prognose", quelle: "dbf", beobachtetUm: new Date(um).toISOString(), gueltigBis: null };
}

/** Nächster Halt vor dem Zug (Planzeit + aktuelle Verspätung noch nicht erreicht), sonst der Ausstieg. */
function naechsterHalt(a: Fahrt, verspaetungMin: number, jetzt: number): { haltId: string; name: string } {
  for (const z of a.zwischenhalte) {
    const t = z.abfahrt ?? z.zeit;
    if (z.haltId && t && Date.parse(t) + verspaetungMin * 60_000 > jetzt) return { haltId: z.haltId, name: z.name };
  }
  return { haltId: a.ausstieg.haltId, name: a.ausstieg.name };
}

export async function reiseAktualisieren(reise: Reise, tafel: TafelQuelle, v: Verspaetungen, jetzt: number, reserveMin = 2): Promise<Reise> {
  const abschnitte: Abschnitt[] = [];
  for (const a0 of reise.abschnitte) {
    if (a0.art !== "fahrt" || !ZUG.has(a0.verkehrsmittel) || zeitVon(a0.ausstieg.zeit) < jetzt - 2 * 60_000) { abschnitte.push(a0); continue; }
    let a: Fahrt = { ...a0, einstieg: { ...a0.einstieg }, ausstieg: { ...a0.ausstieg } };
    const abgefahren = zeitVon(a.einstieg.zeit) < jetzt - 60_000;
    let hinweise: OffiziellerHinweis[] | undefined;
    if (!abgefahren) {
      if (Date.parse(a.einstieg.zeit.geplant) <= jetzt + 3 * 3_600_000) {
        const t = await tafel(a.einstieg.haltId, a.einstieg.name);
        const e = t?.ereignisse.find((x) => x.fahrtId === a.fahrtId);
        if (t && e) {
          if (e.zeit.erwartet) a.einstieg.zeit = e.zeit;
          if (e.halt.steig) a.einstieg.steig = e.halt.steig;
          a.ausfall = e.ausfall;
          hinweise = e.hinweise;
          const r = rohFinden(t.roh, a.linie, a.einstieg.zeit.geplant);
          a.ausstiegEntfaellt = Boolean(r?.route?.some((x) => x.isCancelled && norm(x.name) === norm(a.ausstieg.name)));
          a.ersatz = a.ausfall || a.ausstiegEntfaellt ? ersatzSuchen(t.roh, a) : undefined;
        }
      }
    } else {
      const bisher = v.fuer(a.fahrtId, jetzt)?.min ?? 0;
      const n = naechsterHalt(a, bisher, jetzt);
      const t = await tafel(n.haltId, n.name);
      const e = t?.ereignisse.find((x) => x.fahrtId === a.fahrtId);
      if (e) { hinweise = e.hinweise; if (e.ausfall) a.ausstiegEntfaellt = true; }
    }
    if (hinweise?.length) a.hinweise = hinweise;
    // Ausstieg (und unterwegs der Einstieg zur Anzeige) nach der zuletzt beobachteten Verspätung
    const b = v.fuer(a.fahrtId, jetzt);
    if (b) {
      a.ausstieg.zeit = b.min === 0 ? { ...a.ausstieg.zeit, erwartet: a.ausstieg.zeit.geplant, typ: "prognose", quelle: "dbf", beobachtetUm: new Date(b.um).toISOString() } : mitPrognose(a.ausstieg.zeit, b.min, b.um);
      if (!a.einstieg.zeit.erwartet && !abgefahren) a.einstieg.zeit = mitPrognose(a.einstieg.zeit, b.min, b.um);
    }
    a = { ...a };
    abschnitte.push(a);
  }
  // Fußwege nach einem Zug (Umstiegsweg, Weg zum Ziel) beginnen erst mit dessen (verspäteter) Ankunft
  for (let i = 1; i < abschnitte.length; i++) {
    const f = abschnitte[i]!, vor = abschnitte[i - 1]!;
    if (f.art === "fuss" && vor.art === "fahrt" && vor.ausstieg.zeit.erwartet) {
      const start = vor.ausstieg.zeit.erwartet;
      if (start !== f.start) abschnitte[i] = { ...f, start, ende: plus(start, f.dauerMin) };
    }
  }
  const { umstiege, bewertung } = umstiegeBewerten(abschnitte, reserveMin);
  const letzte = abschnitte.at(-1);
  const ende = !letzte ? reise.ende : letzte.art === "fuss" ? letzte.ende : (letzte.ausstieg.zeit.erwartet ?? letzte.ausstieg.zeit.geplant);
  const fahrten = abschnitte.filter((a): a is Fahrt => a.art === "fahrt");
  return {
    ...reise, abschnitte, umstiegsbewertung: umstiege, ende,
    bewertung: fahrten.some((f) => f.ausfall || f.ausstiegEntfaellt) ? "nicht_erreichbar" : bewertung,
    liveStand: new Date(jetzt).toISOString(),
  };
}
