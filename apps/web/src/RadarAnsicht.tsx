import { useEffect, useRef, useState } from "react";
import { FavoritenListe, FavoritStern } from "./Favoriten.tsx";
import type { Favorit } from "./favoriten.ts";
import { ALLE_VERKEHRSMITTEL, type BoardAntwort, type Ereignis, type FahrtDetail, type NearbyAntwort, type Reise, type ReiseAntwort, type Verkehrsmittel, type Zeitwert } from "@radar/contracts";
import { ApiFehler, mitFahrt, type MeldungKurz } from "./api.ts";
import { HinweisBox, HinweisMarken, useMeldungen } from "./Hinweise.tsx";
import { OrtFeld, ReiseDetail, wegpunkt, type Ziel } from "./RouteAnsicht.tsx";
import { Aktionsleiste } from "./Aktionen.tsx";
import { ereignisText, herkunft, minutenBis, uhrzeit, verspaetungMin, VM_NAME } from "./format.ts";
import { MeldenBereich } from "./Meldungen.tsx";
import { kartenZeigen } from "./kartenfokus.ts";
import { UiSymbol, VmSymbol } from "./symbole.tsx";

export function LinienMarke({ vm, linie }: { vm: Verkehrsmittel; linie: string }) {
  return (
    <span className={`linie vm-${vm}`} title={VM_NAME[vm]}>
      <VmSymbol vm={vm} groesse={16} />
      <span>{linie || VM_NAME[vm]}</span>
    </span>
  );
}

/** erwartete Zeit hinter der Planzeit – rot bei Verspätung, grün bei früher; nichts, wenn pünktlich oder unbekannt. */
export function ErwZeit({ z }: { z: Zeitwert }) {
  const v = verspaetungMin(z);
  if (!v || !z.erwartet) return null;
  return <span className={v > 0 ? "erw-zeit spaet" : "erw-zeit frueh"} title={`${v > 0 ? "+" : ""}${v} min`}> {uhrzeit(z.erwartet)}</span>;
}

function Zeit({ e, jetzt }: { e: Ereignis; jetzt: number }) {
  const v = verspaetungMin(e.zeit);
  const min = minutenBis(e.zeit, jetzt);
  return (
    <div className="zeit">
      <span className={e.ausfall ? "geplant gestrichen" : "geplant"}>{uhrzeit(e.zeit.geplant)}</span>
      {/* wie bei der Bahn – darunter die erwartete Zeit (rot bei Verspätung) mit der Abweichung in Minuten */}
      {v !== null && !e.ausfall && <span className={v > 0 ? "abw spaet" : "abw puenktlich"}>{v !== 0 && e.zeit.erwartet && <span className="erw">{uhrzeit(e.zeit.erwartet)} </span>}{v > 0 ? `+${v}` : v === 0 ? "±0" : v}</span>}
      {!e.ausfall && <span className="bis">{min <= 0 ? "jetzt" : `${min} min`}</span>}
    </div>
  );
}

export function EreignisZeile({ e, jetzt, onWahl, fahrgast }: { e: Ereignis; jetzt: number; onWahl: () => void; fahrgast?: MeldungKurz }) {
  return (
    <li>
      <button className={`zeile${e.ausfall ? " ausfall" : ""}`} onClick={onWahl} aria-label={ereignisText(e, jetzt)}>
        <LinienMarke vm={e.verkehrsmittel} linie={e.linie} />
        <span className="mitte">
          <span className="richtung">{e.richtung}</span>
          <span className="ort">
            {e.halt.name}
            {e.halt.steig && <> · <span className="steig">{/^\d/.test(e.halt.steig) && ["fernzug", "regionalzug", "s_bahn"].includes(e.verkehrsmittel) ? "Gl." : "Steig"} {e.halt.steig}</span>
              {e.halt.steigGeplant && e.halt.steigGeplant !== e.halt.steig && <strong className="warn"> (statt {e.halt.steigGeplant})</strong>}</>}
          </span>
          <span className="quelle">
            {e.ausfall && <strong className="warn">Fällt aus · </strong>}
            {e.haltEntfaellt && <strong className="warn">Halt entfällt · </strong>}
            {herkunft(e.zeit, jetzt)}
          </span>
          <HinweisMarken offiziell={e.hinweise} fahrgast={fahrgast} />
        </span>
        <Zeit e={e} jetzt={jetzt} />
      </button>
    </li>
  );
}

export function FahrtAnsicht({ f, onZurueck, jetzt, einstiegHaltId, standort, onReise, onBegleiten }: {
  f: FahrtDetail; onZurueck: () => void; jetzt: number;
  /** Halt, an dem die Fahrt gewählt wurde (Abfahrtsliste); sonst nächster noch nicht abgefahrener Halt. */
  einstiegHaltId?: string | null;
  standort?: { lat: number; lon: number } | null;
  onReise?: (r: Reise | null) => void;
  onBegleiten?: (r: Reise) => void;
}) {
  const [nehmen, setNehmen] = useState(false);
  const [meldenOffen, setMeldenOffen] = useState(false);
  const [ziel, setZiel] = useState<Ziel | null>(null);
  const [plan, setPlan] = useState<ReiseAntwort | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  async function planen(b: { ausstiegHaltId?: string; nach?: Ziel }) {
    setLaedt(true); setFehler(null); setPlan(null);
    try {
      const d = await mitFahrt({ fahrtId: f.fahrtId, einstiegHaltId: einstiegHaltId ?? undefined, ausstiegHaltId: b.ausstiegHaltId, nach: b.nach ? wegpunkt(b.nach) : undefined });
      setPlan(d); onReise?.(d.reisen[0] ?? null);
    } catch (e) { setFehler(e instanceof ApiFehler ? e.message : "Planung fehlgeschlagen"); }
    finally { setLaedt(false); }
  }
  const einstiegIndex = Math.max(0, einstiegHaltId ? f.halte.findIndex((h) => h.halt.id === einstiegHaltId) : -1);
  const naechster = f.halte.findIndex((h) => { const z = h.abfahrt ?? h.ankunft; return z ? Date.parse(z.erwartet ?? z.geplant) >= jetzt : false; });
  // Nur einmal beim Öffnen einer Fahrt zum aktuellen Halt springen – danach scrollt nur der Nutzer
  const listeRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = listeRef.current?.querySelector<HTMLElement>("li.naechster");
    el?.scrollIntoView({ block: "center" });
  }, [f.fahrtId]);
  return (
    <section aria-label={`Fahrtverlauf ${f.linie}`}>
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Zurück</button>
      <h2 className="fahrt-titel"><LinienMarke vm={f.verkehrsmittel} linie={f.linie} /> <span>nach {f.richtung}</span></h2>
      <p className="klein">{VM_NAME[f.verkehrsmittel]} · {f.betreiber}{f.ausfall && <strong className="warn"> · Fahrt fällt aus</strong>}
        {f.verlauf.herkunft === "schematisch" && " · Verlauf schematisch (gestrichelt)"}</p>
      {onBegleiten && !plan && (
        nehmen ? (
          <div className="nehmen-karte">
            <strong>Wohin mit {f.linie}?</strong>
            <p className="klein">Tippe unten bei einem Halt auf „Hier aussteigen“ – oder gib ein beliebiges Ziel ein, dann suchen wir den besten Ausstieg samt Fußweg und Umstieg.</p>
            <OrtFeld label="Ziel" wert={ziel} onWahl={(z) => { setZiel(z); if (z) void planen({ nach: z }); }} bias={standort ?? null} standort={null} autoFokus />
            {laedt && <p className="klein">Plane …</p>}
            {fehler && <p className="hinweis fehler">{fehler}</p>}
            <button className="link" onClick={() => setNehmen(false)}>Abbrechen</button>
          </div>
        ) : (
          <Aktionsleiste>
            <div className="al-info"><LinienMarke vm={f.verkehrsmittel} linie={f.linie} /><span className="klein">nach {f.richtung}</span></div>
            <button className="primaer nehmen" onClick={() => setNehmen(true)}><VmSymbol vm={f.verkehrsmittel} groesse={20} /> Diese Fahrt nehmen</button>
          </Aktionsleiste>
        )
      )}
      {plan?.reisen[0] && (
        <div className="nehmen-plan">
          <ReiseDetail r={plan.reisen[0]} jetzt={jetzt} onFahrt={() => {}} onAlternativen={() => {}} onBegleiten={() => onBegleiten?.(plan.reisen[0]!)} />
          <button className="link" onClick={() => { setPlan(null); onReise?.(null); }}>Anderes Ziel wählen</button>
        </div>
      )}
      {!nehmen && !plan && (
        <MeldenBereich offen={meldenOffen} setOffen={setMeldenOffen} k={{
          fahrtId: f.fahrtId, linie: f.linie, richtung: f.richtung, halte: f.halte.map((h) => ({ id: h.halt.id, name: h.halt.name })),
          haltIndex: einstiegHaltId ? einstiegIndex : Math.max(0, naechster === -1 ? f.halte.length - 1 : naechster),
        }} />
      )}
      <ol ref={listeRef} className={`verlauf vm-rand-${f.verkehrsmittel}`}>
        {f.halte.map((h, i) => (
          <li key={`${h.halt.id}-${i}`} className={`${i < naechster ? "vorbei" : ""}${i === naechster ? " naechster" : ""}${h.haltEntfaellt ? " entfaellt" : ""}`}
>
            <span className="punkt" aria-hidden />
            <button className="hname orts-knopf" onClick={() => kartenZeigen(h.halt.lat, h.halt.lon, h.halt.name)} aria-label={`${h.halt.name} auf der Karte zeigen`}>
              <span>{h.halt.name}{h.halt.steig && <span className="klein"> · Steig {h.halt.steig}</span>}
              {h.haltEntfaellt && <strong className="warn"> · Halt entfällt</strong>}</span><UiSymbol name="karte" groesse={16} /></button>
            <span className="hzeit">{h.ankunft && <>an {uhrzeit(h.ankunft.geplant)}<ErwZeit z={h.ankunft} /><br /></>}{h.abfahrt && <>ab {uhrzeit(h.abfahrt.geplant)}<ErwZeit z={h.abfahrt} /></>}
              {nehmen && !plan && i > Math.max(einstiegIndex, naechster - 1) && <button className="aussteigen" onClick={() => void planen({ ausstiegHaltId: h.halt.id })}>Hier aussteigen</button>}</span>
          </li>
        ))}
      </ol>
      <p className="klein">Zeiten: {f.halte[0]?.abfahrt ? herkunft(f.halte[0].abfahrt, jetzt) : "Fahrplan"} · Datenstand {f.datenstand}</p>
    </section>
  );
}

const RADIEN = [500, 1000, 2000];
const FENSTER = [15, 30, 60];

export interface RadarProps {
  punkt: { lat: number; lon: number } | null;
  radius: number; setRadius: (r: number) => void;
  minuten: number; setMinuten: (m: number) => void;
  vm: Verkehrsmittel[]; setVm: (v: Verkehrsmittel[]) => void;
  daten: NearbyAntwort | null;
  tafel: BoardAntwort | null;
  haltAuswahl: string | null;
  laedt: boolean;
  alterSek: number | null;
  jetzt: number;
  gpsHinweis: string | null;
  /** Hilfe zur Standortfreigabe und App-Installation öffnen */
  onGpsHilfe?: () => void;
  onStandort: () => void;
  onHaltZurueck: () => void;
  /** Bahnhofsansicht für den gewählten Halt öffnen */
  onBahnhof?: (haltId: string) => void;
  onFahrt: (id: string, einstiegHaltId?: string) => void;
  /** Favorit öffnen: Abfahrtstafel über den stabilen Halt-Schlüssel, auch ohne Standort */
  onFavorit?: (f: Favorit) => void;
}

export function RadarAnsicht(p: RadarProps) {
  const ereignisse = p.haltAuswahl ? p.tafel?.ereignisse ?? [] : p.daten?.ereignisse ?? [];
  const meldungen = useMeldungen(ereignisse.map((e) => e.fahrtId));
  const haltName = p.haltAuswahl ? (p.tafel?.halt.name ?? p.daten?.halte.find((h) => h.id === p.haltAuswahl)?.name) : null;
  return (
    <>
      {!p.punkt && (
        <>
          <div className="aktionen">
            <button className="primaer" onClick={p.onStandort}><UiSymbol name="standort" groesse={20} /> Mein Standort</button>
          </div>
          <p className="klein erkl">Standort wird nur auf ca. 100 m gerundet übertragen. Alternativ einen Punkt auf der Karte antippen.</p>
        </>
      )}
      {p.gpsHinweis && <p className="hinweis info" role="status">{p.gpsHinweis}{p.onGpsHilfe && <> <button className="link-knopf" onClick={p.onGpsHilfe}>So klappt’s</button></>}</p>}
      {p.punkt && !p.haltAuswahl && (
        <details className="filter-klappe">
          <summary>
            <UiSymbol name="ebenen" groesse={18} /> Filter
            <span className="filter-zusammenfassung">{p.radius >= 1000 ? `${p.radius / 1000} km` : `${p.radius} m`} · {p.minuten} min · {p.vm.length ? p.vm.map((v) => VM_NAME[v]).join(", ") : "alle Verkehrsmittel"}</span>
          </summary>
        <div className="filter" role="group" aria-label="Filter">
          <label>Umkreis
            <select value={p.radius} onChange={(e) => p.setRadius(Number(e.target.value))}>{RADIEN.map((r) => <option key={r} value={r}>{r >= 1000 ? `${r / 1000} km` : `${r} m`}</option>)}</select>
          </label>
          <label>Zeitraum
            <select value={p.minuten} onChange={(e) => p.setMinuten(Number(e.target.value))}>{FENSTER.map((m) => <option key={m} value={m}>{m} min</option>)}</select>
          </label>
          <div className="chips" role="group" aria-label="Verkehrsmittel">
            {ALLE_VERKEHRSMITTEL.filter((v) => v !== "sonstiges" && v !== "seilbahn").map((v) => (
              <button key={v} aria-pressed={p.vm.includes(v)} className={`chip vm-${v}`} title={VM_NAME[v]}
                onClick={() => p.setVm(p.vm.includes(v) ? p.vm.filter((x) => x !== v) : [...p.vm, v])}>
                <VmSymbol vm={v} groesse={18} /><span>{VM_NAME[v]}</span>
              </button>
            ))}
          </div>
        </div>
        </details>
      )}
      {!p.haltAuswahl && p.onFavorit && <FavoritenListe punkt={p.punkt} onWahl={p.onFavorit} />}
      {!p.punkt ? null : (
        <section aria-label="Abfahrtsliste">
          <div className="kopf">
            {haltName
              ? <><button className="zurueck" onClick={p.onHaltZurueck}><UiSymbol name="links" groesse={18} /> Alle Halte</button><h2>{haltName}</h2>
                {p.tafel?.halt.schluessel && <FavoritStern halt={p.tafel.halt} />}
                {p.onBahnhof && p.haltAuswahl && <button className="knopf bf-oeffnen" onClick={() => p.onBahnhof!(p.tafel?.halt.id ?? p.haltAuswahl!)}>🚉 Bahnhofsansicht</button>}</>
              : null}
            {p.laedt && <span className="klein" aria-live="polite">lädt …</span>}
          </div>
          {p.haltAuswahl && p.tafel?.hinweise && <div className="stations-hinweise"><HinweisBox offiziell={p.tafel.hinweise} titel="Bahnhof" /></div>}
          {ereignisse.length === 0 && !p.laedt && <p className="leer">Keine Abfahrten im gewählten Zeitraum.</p>}
          <ul className="liste">
            {ereignisse.map((e) => <EreignisZeile key={`${e.fahrtId}|${e.halt.id}`} e={e} jetzt={p.jetzt} fahrgast={meldungen[e.fahrtId]} onWahl={() => p.onFahrt(e.fahrtId, e.halt.id)} />)}
          </ul>
        </section>
      )}
    </>
  );
}
