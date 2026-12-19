import { positionHolen } from "./standort.ts";
import { FavoritVm, useFavoriten } from "./Favoriten.tsx";
import { useEinstellungen } from "./einstellungen.ts";
import { aktion } from "./kollektionenSpiel.ts";
import { useEffect, useRef, useState } from "react";
import type { Ort, Reise, ReiseAntwort, Wegpunkt } from "@radar/contracts";
import { ApiFehler, orte, reisen, type MeldungKurz } from "./api.ts";
import { HinweisBox, HinweisMarken, useMeldungen } from "./Hinweise.tsx";
import { kartenBereich, kartenZeigen } from "./kartenfokus.ts";
import { dekodiere } from "./polyline.ts";
import { merken as fahrtMerken, type FahrtSuche } from "./fahrten.ts";
import { einstellungen } from "./einstellungen.ts";
import { herkunft, uhrzeit, VM_NAME } from "./format.ts";
import { LinienMarke } from "./RadarAnsicht.tsx";
import { Aktionsleiste } from "./Aktionen.tsx";
import { UiSymbol, VmSymbol } from "./symbole.tsx";
import { heimatListe, useHeimat } from "./heimat.ts";

export type Ziel = { art: "standort"; lat: number; lon: number } | { art: "ort"; ort: Ort };

export function zielName(z: Ziel | null): string {
  if (!z) return "";
  return z.art === "standort" ? "Mein Standort" : `${z.ort.name}${z.ort.zusatz ? `, ${z.ort.zusatz}` : ""}`;
}
export function wegpunkt(z: Ziel): Wegpunkt {
  if (z.art === "standort") return { lat: z.lat, lon: z.lon, name: "Mein Standort" };
  return z.ort.haltId ? { haltId: z.ort.haltId } : { lat: z.ort.lat, lon: z.ort.lon, name: zielName(z) };
}

/** Eigene Position einmalig holen (nur auf Knopfdruck); während einer Begleitung sofort deren frische Position. */
const gpsHolen = () => positionHolen().then((p) => ({ lat: p.lat, lon: p.lon }));

export function OrtFeld({ label, wert, onWahl, bias, standort, autoFokus = false, gps = false }: {
  label: string; wert: Ziel | null; onWahl: (z: Ziel | null) => void;
  bias: { lat: number; lon: number } | null; standort: { lat: number; lon: number } | null; autoFokus?: boolean;
  /** GPS-Knopf im Feld: „Mein Standort“ jederzeit wählbar, auch ohne vorherige Ortung. */
  gps?: boolean;
}) {
  const [ortet, setOrtet] = useState(false);
  const [gpsFehler, setGpsFehler] = useState<string | null>(null);
  async function meinStandort() {
    setGpsFehler(null); setOrtet(true);
    try { const p = standort ?? await gpsHolen(); onWahl({ art: "standort", ...p }); setOffen(false); }
    catch (e) { setGpsFehler((e as Error).message); }
    finally { setOrtet(false); }
  }
  const [text, setText] = useState(zielName(wert));
  const [vorschlaege, setVorschlaege] = useState<Ort[]>([]);
  const [offen, setOffen] = useState(false);
  const id = useRef(`feld-${Math.random().toString(36).slice(2, 8)}`);
  const heimat = heimatListe(useHeimat());
  // Favoriten als Vorschläge (abschaltbar): leer = die neuesten, beim Tippen passende Namen
  const alleFav = useFavoriten();
  const favAn = useEinstellungen().favoritenVorschlagen;
  const such = text.trim().toLowerCase();
  const favs = !favAn ? [] : (such.length < 2 ? alleFav : alleFav.filter((f) => f.name.toLowerCase().includes(such) && f.name !== zielName(wert))).slice(0, 5);
  useEffect(() => { setText(zielName(wert)); }, [wert]);
  useEffect(() => {
    if (!offen || text.trim().length < 2 || text === zielName(wert)) { setVorschlaege([]); return; }
    const ac = new AbortController();
    const t = setTimeout(() => { orte(text.trim(), bias, ac.signal).then((d) => setVorschlaege(d.orte)).catch(() => {}); }, 250);
    return () => { clearTimeout(t); ac.abort(); };
  }, [text, offen]);
  return (
    <div className={`ortfeld${gps ? " mit-gps" : ""}`}>
      <label htmlFor={id.current}>{label}</label>
      <span className="ortfeld-eingabe">
      <input id={id.current} value={text} autoComplete="off" placeholder={gps ? "Ort eingeben oder ◎ antippen" : "Haltestelle, Adresse oder Ort"} autoFocus={autoFokus}
        role="combobox" aria-expanded={vorschlaege.length > 0} aria-controls={`${id.current}-liste`}
        onChange={(e) => { setText(e.target.value); setOffen(true); if (!e.target.value) onWahl(null); }}
        onFocus={() => setOffen(true)} onBlur={() => setTimeout(() => setOffen(false), 150)} />
      {gps && (
        <button type="button" className={`gps-knopf${wert?.art === "standort" ? " aktiv" : ""}`} aria-label="Meinen Standort als Start verwenden" disabled={ortet}
          onMouseDown={(e) => e.preventDefault()} onClick={() => void meinStandort()}>
          <UiSymbol name="standort" groesse={22} />
        </button>
      )}
      </span>
      {(ortet || gpsFehler) && <p className={`ortfeld-hinweis klein${gpsFehler ? " warn" : ""}`} role="status">{ortet ? "Standort wird bestimmt …" : gpsFehler}</p>}
      {offen && ((standort || gps) || heimat.length > 0 || favs.length > 0 || vorschlaege.length > 0) && (text.length < 2 || vorschlaege.length > 0 || favs.length > 0) && (
        <ul className="vorschlaege" id={`${id.current}-liste`} role="listbox">
          {(standort || gps) && text.length < 2 && (
            <li><button role="option" onMouseDown={(e) => e.preventDefault()} onClick={() => void meinStandort()}>
              <UiSymbol name="standort" groesse={18} /> Mein Standort</button></li>
          )}
          {text.length < 2 && heimat.map(({ platz, halt }) => (
            <li key={platz}><button role="option" onMouseDown={(e) => e.preventDefault()} onClick={() => {
              onWahl({ art: "ort", ort: { typ: "halt", haltId: null, name: halt.name, zusatz: halt.zusatz, lat: halt.lat, lon: halt.lon, verkehrsmittel: [] } as Ort }); setOffen(false);
            }}>
              <span className="vs-heimat" aria-hidden>{platz === "temp" ? "🧳" : "🏠"}</span>
              <span>{halt.name}{halt.zusatz && <span className="klein"> · {halt.zusatz}</span>}</span>
            </button></li>
          ))}
          {favs.map((f) => (
            <li key={`fav-${f.schluessel}`}><button role="option" onMouseDown={(e) => e.preventDefault()} onClick={() => {
              onWahl({ art: "ort", ort: { typ: "halt", haltId: null, name: f.name, zusatz: null, lat: f.lat, lon: f.lon, verkehrsmittel: [] } as unknown as Ort }); setOffen(false);
            }}>
              <span className="vs-heimat" aria-hidden>★</span><span>{f.name}<FavoritVm vm={f.vm} /><span className="klein"> · Favorit</span></span>
            </button></li>
          ))}
          {vorschlaege.map((o, i) => (
            <li key={`${o.name}-${i}`}><button role="option" onMouseDown={(e) => e.preventDefault()} onClick={() => { onWahl({ art: "ort", ort: o }); setOffen(false); }}>
              <span className="vs-symbole">{o.typ === "halt" ? o.verkehrsmittel.slice(0, 3).map((v) => <VmSymbol key={v} vm={v} groesse={16} titel={VM_NAME[v]} />) : <UiSymbol name={o.typ === "adresse" ? "route" : "suche"} groesse={16} />}</span>
              <span>{o.name}{o.zusatz && <span className="klein"> · {o.zusatz}</span>}</span>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Straßenseite des Steigs und empfohlener Überweg; Tipp zeigt den Überweg auf der Karte. */
export function SteigHinweisBox({ h }: { h: NonNullable<Extract<Reise["abschnitte"][number], { art: "fuss" }>["steigHinweis"]> }) {
  return (
    <div className="steig-hinweis" role="note">
      <span className={`sh-pfeil ${h.seite}`} aria-hidden>{h.seite === "links" ? "⬅" : "➡"}</span>
      <span>{h.text}{h.ueberweg && <> <button className="link" onClick={() => kartenZeigen(h.ueberweg!.lat, h.ueberweg!.lon, h.ueberweg!.art === "ampel" ? "Ampel – hier überqueren" : "Überweg – hier überqueren")}>Auf der Karte</button></>}</span>
    </div>
  );
}

/** „Auf dem Weg: 2 Ampeln (1 mit Ton), 1 Zebrastreifen“ – hilft beim Finden der richtigen Straßenseite. */
export function ueberwegText(u: { art: string; ton: boolean }[]): string {
  const n = (art: string) => u.filter((x) => x.art === art).length;
  const ton = u.filter((x) => x.art === "ampel" && x.ton).length;
  const teile = [
    n("ampel") && `${n("ampel")} ${n("ampel") === 1 ? "Ampel" : "Ampeln"}${ton ? ` (${ton} mit Ton)` : ""}`,
    n("zebra") && `${n("zebra")} ${n("zebra") === 1 ? "Zebrastreifen" : "Zebrastreifen"}`,
    n("markiert") && `${n("markiert")} markierte ${n("markiert") === 1 ? "Querung" : "Querungen"}`,
    n("bahn") && `${n("bahn")} Gleisübergang${n("bahn") === 1 ? "" : "e"}`,
  ].filter(Boolean);
  return teile.length ? `Überwege am Weg: ${teile.join(", ")} – auf der Karte markiert.` : "Am Weg nur ungeregelte Querungen – bitte die Straße aufmerksam überqueren.";
}

/** Ortsname als Knopf: zeigt den Ort auf der Karte (Ring + Name). */
export function OrtKnopf({ name, lat, lon }: { name: string; lat: number; lon: number }) {
  return (
    <button className="orts-knopf" onClick={() => kartenZeigen(lat, lon, name)} aria-label={`${name} auf der Karte zeigen`}>
      <span>{name}</span><UiSymbol name="karte" groesse={15} />
    </button>
  );
}

const BEWERTUNG: Record<Reise["bewertung"], { text: string; klasse: string }> = {
  sicher: { text: "Umstiege entspannt", klasse: "ok" },
  knapp: { text: "Umstieg knapp", klasse: "knapp" },
  gefaehrdet: { text: "Anschluss gefährdet", klasse: "gefahr" },
  nicht_erreichbar: { text: "Anschluss nicht erreichbar", klasse: "gefahr" },
};

/** Weg bis zum ersten Einstieg (Minuten) – für „weniger laufen“. */
const zugangsweg = (r: Reise) => (r.abschnitte[0]?.art === "fuss" ? r.abschnitte[0].dauerMin : 0);
const ersterHalt = (r: Reise) => r.abschnitte.find((a) => a.art === "fahrt");

function ReiseKarte({ r, aktiv, onWahl, meldungen, wenigerLaufen }: { r: Reise; aktiv: boolean; onWahl: () => void; meldungen: Record<string, MeldungKurz>; wenigerLaufen?: string | null }) {
  const fahrten = r.abschnitte.filter((a) => a.art === "fahrt");
  const offiziell = fahrten.flatMap((a) => a.hinweise ?? []);
  const fahrgast = fahrten.map((a) => meldungen[a.fahrtId]).find(Boolean);
  const b = BEWERTUNG[r.bewertung];
  return (
    <li>
      <button className={`reise-karte${aktiv ? " aktiv" : ""}`} onClick={onWahl}
        aria-label={`Ab ${uhrzeit(r.start)}, an ${uhrzeit(r.ende)}, ${r.dauerMin} Minuten, ${r.umstiege} Umstiege, ${b.text}`}>
        <span className="reise-zeit"><strong>{uhrzeit(r.start)} – {uhrzeit(r.ende)}</strong><span className="klein">{r.dauerMin} min · {r.umstiege} Umst. · {r.fussMin} min zu Fuß</span></span>
        {(() => { const f = ersterHalt(r); return f && f.art === "fahrt" ? <span className="klein reise-zugang">🚶 {zugangsweg(r)} min bis {f.einstieg.name}</span> : null; })()}
        {wenigerLaufen && <span className="reise-weniger">{wenigerLaufen}</span>}
        <span className="zeitleiste" aria-hidden>
          {r.abschnitte.map((a, i) => {
            const dauer = a.art === "fuss" ? a.dauerMin : Math.max(1, (Date.parse(a.ausstieg.zeit.geplant) - Date.parse(a.einstieg.zeit.geplant)) / 60_000);
            return <span key={i} className={a.art === "fuss" ? "zl-fuss" : `zl-fahrt vm-zl-${a.verkehrsmittel}`} style={{ flexGrow: dauer }} />;
          })}
        </span>
        <span className="reise-kette">
          {r.abschnitte.map((a, i) => a.art === "fuss"
            ? <span key={i} className="kette-fuss" title={`${a.dauerMin} min zu Fuß`}><VmSymbol vm="fuss" groesse={16} />{a.dauerMin}</span>
            : <LinienMarke key={i} vm={a.verkehrsmittel} linie={a.linie} />)}
        </span>
        {fahrten.length > 1 && <span className={`bewertung ${b.klasse}`}>{b.text}</span>}
        <HinweisMarken offiziell={offiziell} fahrgast={fahrgast} />
      </button>
    </li>
  );
}

export function ReiseDetail({ r, jetzt, onFahrt, onAlternativen, onBegleiten, onMerken }: { r: Reise; jetzt: number; onFahrt: (id: string) => void; onAlternativen: (abschnitt: number) => void; onBegleiten: () => void; onMerken?: () => void }) {
  const [gemerkt, setGemerkt] = useState(false);
  const meldungen = useMeldungen(r.abschnitte.flatMap((a) => (a.art === "fahrt" ? [a.fahrtId] : [])));
  return (
    <>
    <Aktionsleiste>
      <div className="al-info"><strong>{uhrzeit(r.start)} – {uhrzeit(r.ende)}</strong><span className="klein">{r.dauerMin} min · {r.umstiege} Umst.</span></div>
      {onMerken && <button className="knopf merken" disabled={gemerkt} onClick={() => { onMerken(); setGemerkt(true); }} aria-label={gemerkt ? "Gemerkt" : "Fahrt merken"}><UiSymbol name="liste" groesse={18} /> {gemerkt ? "Gemerkt" : "Merken"}</button>}
      <button className="primaer begleiten" onClick={onBegleiten}><UiSymbol name="standort" groesse={20} /> Begleiten</button>
    </Aktionsleiste>
    <ol className="reise-detail">
      {r.abschnitte.map((a, i) => {
        const umstieg = r.umstiegsbewertung.find((u) => u.nachAbschnitt === i);
        if (a.art === "fuss") {
          return (
            <li key={i} className="abschnitt fuss">
              {a.steigHinweis && <SteigHinweisBox h={a.steigHinweis} />}
              <details>
                <summary><VmSymbol vm="fuss" groesse={20} /><span><strong>{a.dauerMin} min zu Fuß</strong>{a.distanzM ? ` · ${a.distanzM} m` : ""} → {a.nach.name}</span></summary>
                {a.ueberwege && a.ueberwege.length > 0 && <p className="klein ueberweg-info">{ueberwegText(a.ueberwege)}</p>}
                <button className="knopf fussweg-karte" onClick={() => kartenBereich(a.verlauf.polyline ? dekodiere(a.verlauf.polyline, a.verlauf.praezision) : [[a.von.lon, a.von.lat], [a.nach.lon, a.nach.lat]], `Fußweg zu ${a.nach.name}`)}>
                  <UiSymbol name="karte" groesse={18} /> Weg auf der Karte zeigen</button>
                <ol className="anweisungen">
                  {a.anweisungen.map((w, k) => <li key={k}><span>{w.text}</span>{w.distanzM > 0 && <span className="klein">{w.distanzM} m</span>}</li>)}
                </ol>
              </details>
            </li>
          );
        }
        return (
          <li key={i} className={`abschnitt fahrt vm-rand-${a.verkehrsmittel}`}>
            <div className="ab-kopf"><LinienMarke vm={a.verkehrsmittel} linie={a.linie} /> <span>Richtung {a.richtung}</span>
              <button className="link" onClick={() => onFahrt(a.fahrtId)}>Verlauf</button></div>
            <div className="ab-zeile"><strong>{uhrzeit(a.einstieg.zeit.geplant)}</strong> <OrtKnopf name={a.einstieg.name} lat={a.einstieg.lat} lon={a.einstieg.lon} />{a.einstieg.steig && <span className="steig"> · Gl./Steig {a.einstieg.steig}</span>}</div>
            <div className="klein">{a.zwischenhalte.length ? `${a.zwischenhalte.length} Zwischenhalte · ` : ""}{herkunft(a.einstieg.zeit, jetzt)}{a.ausfall && <strong className="warn"> · fällt aus</strong>}</div>
            <HinweisBox offiziell={a.hinweise} fahrgast={meldungen[a.fahrtId]} titel={a.linie} />
            <div className="ab-zeile"><strong>{uhrzeit(a.ausstieg.zeit.geplant)}</strong> <OrtKnopf name={a.ausstieg.name} lat={a.ausstieg.lat} lon={a.ausstieg.lon} />{a.ausstieg.steig && <span className="steig"> · Gl./Steig {a.ausstieg.steig}</span>}</div>
            {umstieg && (
              <div className={`umstieg ${BEWERTUNG[umstieg.bewertung].klasse}`}>
                Umstieg: {umstieg.zeitMin} min, davon {umstieg.fussMin} min Weg → {umstieg.pufferMin >= 0 ? `${umstieg.pufferMin} min Puffer` : `${-umstieg.pufferMin} min zu wenig`}
                {(umstieg.bewertung === "gefaehrdet" || umstieg.bewertung === "nicht_erreichbar") && (
                  <button className="link" onClick={() => onAlternativen(i)}>Alternativen ab {a.ausstieg.name}</button>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
    </>
  );
}

function zielAusWegpunkt(w: FahrtSuche["von"], name: string): Ziel {
  if ("haltId" in w) return { art: "ort", ort: { typ: "halt", haltId: w.haltId, name, zusatz: null, lat: 0, lon: 0, verkehrsmittel: [] } };
  return { art: "ort", ort: { typ: "adresse", haltId: null, name, zusatz: null, lat: w.lat, lon: w.lon, verkehrsmittel: [] } };
}

export function RouteAnsicht({ standort, bias, jetzt, onReise, onFahrt, onBegleiten, autoFokus = false, vorlage = null }: {
  autoFokus?: boolean;
  vorlage?: FahrtSuche | null;
  standort: { lat: number; lon: number } | null;
  bias: { lat: number; lon: number } | null;
  jetzt: number;
  onReise: (r: Reise | null) => void;
  onFahrt: (id: string) => void;
  onBegleiten: (r: Reise) => void;
}) {
  const [von, setVon] = useState<Ziel | null>(vorlage ? zielAusWegpunkt(vorlage.von, vorlage.vonName) : standort ? { art: "standort", ...standort } : null);
  const [nach, setNach] = useState<Ziel | null>(vorlage ? zielAusWegpunkt(vorlage.nach, vorlage.nachName) : null);
  const [modus, setModus] = useState<"jetzt" | "ab" | "an">(vorlage?.modus ?? "jetzt");
  const [zeit, setZeit] = useState(() => { const d = new Date(Date.now() + 15 * 60_000); d.setSeconds(0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); });
  const [reserve, setReserve] = useState(vorlage?.reserve ?? einstellungen().umstiegsreserveMin);
  useEffect(() => { if (vorlage?.zeit && vorlage.modus !== "jetzt") { const d = new Date(vorlage.zeit); setZeit(new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)); } }, []);
  const suche = (): FahrtSuche | null => von && nach ? { von: wegpunkt(von), vonName: zielName(von), nach: wegpunkt(nach), nachName: zielName(nach), modus, zeit: modus === "jetzt" ? null : new Date(zeit).toISOString(), reserve } : null;
  const [antwort, setAntwort] = useState<ReiseAntwort | null>(null);
  const meldungen = useMeldungen(antwort?.reisen.flatMap((r) => r.abschnitte.flatMap((a) => (a.art === "fahrt" ? [a.fahrtId] : []))) ?? []);
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => { if (!von && standort) setVon({ art: "standort", ...standort }); }, [standort]);

  async function suchen() {
    if (!von || !nach) return;
    setLaedt(true); setFehler(null); setGewaehlt(null); setGemerkt(null); onReise(null);
    try {
      const d = await reisen({
        von: wegpunkt(von), nach: wegpunkt(nach), umstiegsreserveMin: reserve,
        ...(modus !== "jetzt" ? { zeit: new Date(zeit).toISOString(), ankunft: modus === "an" } : {}),
      });
      setAntwort(d);
      if (d.reisen[0]) { setGewaehlt(d.reisen[0].id); onReise(d.reisen[0]); aktion.plan(d.reisen); }
    } catch (e) {
      setFehler(e instanceof ApiFehler ? e.message : "Suche fehlgeschlagen");
    } finally {
      setLaedt(false);
    }
  }

  const [gemerkt, setGemerkt] = useState<Reise | null>(null);

  /** Bei gefährdetem Anschluss neue Optionen ab dem Umstiegshalt, ursprüngliche Auswahl bis zur Entscheidung behalten. */
  async function alternativen(r: Reise, abschnitt: number) {
    const a = r.abschnitte[abschnitt];
    if (!a || a.art !== "fahrt" || !nach) return;
    setGemerkt(r);
    setLaedt(true); setFehler(null);
    try {
      const d = await reisen({
        von: { haltId: a.ausstieg.haltId }, nach: wegpunkt(nach), umstiegsreserveMin: reserve,
        zeit: a.ausstieg.zeit.erwartet ?? a.ausstieg.zeit.geplant,
      });
      setAntwort(d);
      setGewaehlt(d.reisen[0]?.id ?? null);
      onReise(d.reisen[0] ?? null);
    } catch (e) {
      setFehler(e instanceof ApiFehler ? e.message : "Suche fehlgeschlagen");
    } finally {
      setLaedt(false);
    }
  }

  const reise = antwort?.reisen.find((r) => r.id === gewaehlt) ?? null;
  return (
    <section aria-label="Verbindung suchen">
      <div className="route-felder">
        <OrtFeld label="Von" wert={von} onWahl={setVon} bias={bias} standort={standort} gps />
        <button className="tauschen" aria-label="Start und Ziel tauschen" onClick={() => { setVon(nach); setNach(von); }}><UiSymbol name="tauschen" groesse={20} /></button>
        <OrtFeld label="Nach" wert={nach} onWahl={setNach} bias={bias} standort={standort} autoFokus={autoFokus} />
      </div>
      <div className="filter">
        <div className="segment" role="radiogroup" aria-label="Zeit">
          {(["jetzt", "ab", "an"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={modus === m} onClick={() => setModus(m)}>{m === "jetzt" ? "Jetzt" : m === "ab" ? "Abfahrt" : "Ankunft"}</button>
          ))}
        </div>
        {modus !== "jetzt" && <input type="datetime-local" value={zeit} onChange={(e) => setZeit(e.target.value)} aria-label="Datum und Uhrzeit" />}
        <label>Umstiegsreserve
          <select value={reserve} onChange={(e) => setReserve(Number(e.target.value))}>{[0, 2, 5, 10].map((r) => <option key={r} value={r}>{r} min</option>)}</select>
        </label>
      </div>
      <button className="primaer" disabled={!von || !nach || laedt} onClick={() => void suchen()}><UiSymbol name="suche" groesse={20} /> {laedt ? "Suche …" : "Verbindungen suchen"}</button>
      {fehler && <p className="hinweis fehler" role="alert">{fehler}</p>}
      {antwort && (
        <>
          {antwort.fussweg && <p className="hinweis info"><VmSymbol vm="fuss" groesse={18} /> Zu Fuß: {antwort.fussweg.dauerMin} min ({(antwort.fussweg.distanzM / 1000).toFixed(1)} km)</p>}
          {antwort.reisen.length === 0 && <p className="leer">Keine Verbindung gefunden.</p>}
          <ul className="reisen">
            {(() => {
              // Weniger laufen: Verbindung mit deutlich kürzerem Weg zur Haltestelle, die kaum später ankommt
              const l = antwort.reisen;
              const erste = l[0];
              const frueh = Math.min(...l.map((x) => Date.parse(x.ende)));
              const kandidat = l.length > 1 ? [...l].sort((a, b) => zugangsweg(a) - zugangsweg(b) || Date.parse(a.ende) - Date.parse(b.ende))[0] : null;
              const hinweis = kandidat && erste && kandidat.id !== erste.id && zugangsweg(kandidat) <= zugangsweg(erste) - 4 && Date.parse(kandidat.ende) - frueh <= 10 * 60_000
                ? `Weniger laufen: ${zugangsweg(kandidat)} statt ${zugangsweg(erste)} min bis zur Haltestelle${Date.parse(kandidat.ende) > frueh ? `, ${Math.round((Date.parse(kandidat.ende) - frueh) / 60_000)} min später da` : ""}` : null;
              return l.map((r) => <ReiseKarte key={r.id} r={r} aktiv={r.id === gewaehlt} meldungen={meldungen} wenigerLaufen={r.id === kandidat?.id ? hinweis : null} onWahl={() => { setGewaehlt(r.id); onReise(r); aktion.details(r); }} />);
            })()}
          </ul>
          {gemerkt && (
            <div className="hinweis warnung">
              Alternativen ab Umstiegshalt. Deine ursprüngliche Verbindung ({uhrzeit(gemerkt.start)}–{uhrzeit(gemerkt.ende)}) bleibt gemerkt.
              <button className="link" onClick={() => { setAntwort((alt) => alt ? { ...alt, reisen: [gemerkt, ...alt.reisen.filter((x) => x.id !== gemerkt.id)] } : alt); setGewaehlt(gemerkt.id); onReise(gemerkt); setGemerkt(null); }}>
                Ursprüngliche behalten</button>
            </div>
          )}
          {reise && <ReiseDetail r={reise} jetzt={jetzt} onFahrt={onFahrt} onAlternativen={(i) => void alternativen(reise, i)}
            onBegleiten={() => { fahrtMerken(reise, suche(), true); onBegleiten(reise); }} onMerken={() => fahrtMerken(reise, suche())} />}
          <p className="klein">Planzeiten aus Fahrplan {antwort.datenstand}. Gleisangaben, wo der Fahrplan sie enthält.</p>
        </>
      )}
    </section>
  );
}
