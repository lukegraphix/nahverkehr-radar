/**
 * Live-Lage der Begleitung: je Zug Ab-/Ankunft mit Prognose (rot), Störungstexte, Umstiege mit verbleibender
 * Zeit gegenüber dem Plan, Ausfall mit möglichen Ersatzzügen und Hinweis zu Reservierung und Zugbindung.
 */
import type { Abschnitt, Reise, Umstieg } from "@radar/contracts";
import { uhrzeit } from "./format.ts";
import { ErwZeit, LinienMarke } from "./RadarAnsicht.tsx";

type Fahrt = Extract<Abschnitt, { art: "fahrt" }>;
const ZUG = new Set(["fernzug", "regionalzug", "s_bahn"]);
const BEWERTUNG: Record<Umstieg["bewertung"], { text: string; klasse: string }> = {
  sicher: { text: "reicht", klasse: "ll-gut" },
  knapp: { text: "knapp – zügig umsteigen", klasse: "ll-knapp" },
  gefaehrdet: { text: "gefährdet", klasse: "ll-schlecht" },
  nicht_erreichbar: { text: "nicht mehr erreichbar", klasse: "ll-schlecht" },
};
const minZwischen = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 60_000);

export function LiveLage({ reise, jetzt, onAlternative }: { reise: Reise; jetzt: number; onAlternative: () => void }) {
  const fahrten = reise.abschnitte.map((a, i) => ({ a, i })).filter((x): x is { a: Fahrt; i: number } => x.a.art === "fahrt");
  const offen = fahrten.filter(({ a }) => Date.parse(a.ausstieg.zeit.erwartet ?? a.ausstieg.zeit.geplant) > jetzt - 2 * 60_000);
  const mitLive = Boolean(reise.liveStand) || fahrten.some(({ a }) => a.einstieg.zeit.erwartet || a.ausstieg.zeit.erwartet);
  if (!offen.length || !mitLive) return null;
  const ziel = fahrten.at(-1)!.a;
  const verspaetungZiel = ziel.ausstieg.zeit.erwartet ? minZwischen(ziel.ausstieg.zeit.geplant, ziel.ausstieg.zeit.erwartet) : 0;
  const fernAusfall = offen.some(({ a }) => (a.ausfall || a.ausstiegEntfaellt) && a.verkehrsmittel === "fernzug");
  return (
    <div className="live-lage" aria-label="Live-Lage der Reise">
      {offen.map(({ a, i }) => {
        const u = reise.umstiegsbewertung.find((x) => x.nachAbschnitt === i);
        const naechste = fahrten.find((f) => f.i > i)?.a;
        const geplantMin = naechste ? minZwischen(a.ausstieg.zeit.geplant, naechste.einstieg.zeit.geplant) : null;
        const problem = a.ausfall || a.ausstiegEntfaellt;
        return (
          <div key={`${a.fahrtId}-${i}`} className={`ll-fahrt${problem ? " ll-problem" : ""}`}>
            <div className="ll-zeile">
              <LinienMarke vm={a.verkehrsmittel} linie={a.linie} />
              <span>ab {a.einstieg.name} {uhrzeit(a.einstieg.zeit.geplant)}<ErwZeit z={a.einstieg.zeit} />
                {a.einstieg.steig && ZUG.has(a.verkehrsmittel) ? <span className="klein"> · Gl. {a.einstieg.steig}</span> : null}
                <br />an {a.ausstieg.name} {uhrzeit(a.ausstieg.zeit.geplant)}<ErwZeit z={a.ausstieg.zeit} /></span>
            </div>
            {problem && (
              <div className="ll-ausfall" role="alert">
                <strong>{a.ausfall ? `${a.linie} fällt aus` : `${a.linie} hält nicht in ${a.ausstieg.name}`}</strong>
                {a.ersatz?.length ? (
                  <ul className="ll-ersatz">{a.ersatz.map((e) => (
                    <li key={e.linie + e.geplant}>Möglicher Ersatz: <strong>{e.linie}</strong> ab {uhrzeit(e.geplant)}
                      {e.abfahrt !== e.geplant && <span className="erw-zeit spaet"> {uhrzeit(e.abfahrt)}</span>}{e.steig ? ` · Gl. ${e.steig}` : ""} → {e.ziel}</li>))}
                  </ul>
                ) : <span className="klein"> Kein passender Ersatzzug auf der Tafel – suche eine Alternative.</span>}
                <button className="knopf" onClick={onAlternative}>Alternative suchen</button>
              </div>
            )}
            {a.hinweise?.slice(0, 2).map((h) => <p key={h.text} className="klein ll-hinweis">ⓘ {h.text}</p>)}
            {u && naechste && (
              <p className={`ll-umstieg ${BEWERTUNG[u.bewertung].klasse}`}>
                Umstieg in {a.ausstieg.name}: <strong>{u.zeitMin} min</strong>{geplantMin !== null && geplantMin !== u.zeitMin ? ` (geplant ${geplantMin})` : ""}
                {u.fussMin ? `, davon ${u.fussMin} min Weg` : ""} – {BEWERTUNG[u.bewertung].text}
                {u.bewertung === "nicht_erreichbar" && <> <button className="knopf" onClick={onAlternative}>Alternative suchen</button></>}
              </p>
            )}
          </div>
        );
      })}
      {fernAusfall && <p className="klein ll-recht">Sitzplatzreservierungen gelten nur für den gebuchten Zug. Bei Ausfall ist die Zugbindung aufgehoben – du kannst einen anderen Zug nehmen.</p>}
      {!fernAusfall && verspaetungZiel >= 20 && <p className="klein ll-recht">Voraussichtlich +{verspaetungZiel} min am Ziel: Ab 20 min erwarteter Verspätung ist die Zugbindung aufgehoben.</p>}
      <p className="klein ll-stand">Prognosen: DB-Bahnhofstafel{reise.liveStand ? `, Stand ${uhrzeit(reise.liveStand)}` : ""}</p>
    </div>
  );
}
