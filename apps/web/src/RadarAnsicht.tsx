import { useEffect, useRef } from "react";
import { ALLE_VERKEHRSMITTEL, type BoardAntwort, type Ereignis, type FahrtDetail, type NearbyAntwort, type Verkehrsmittel } from "@radar/contracts";
import { ereignisText, herkunft, minutenBis, uhrzeit, verspaetungMin, VM_NAME } from "./format.ts";
import { UiSymbol, VmSymbol } from "./symbole.tsx";

export function LinienMarke({ vm, linie }: { vm: Verkehrsmittel; linie: string }) {
  return (
    <span className={`linie vm-${vm}`} title={VM_NAME[vm]}>
      <VmSymbol vm={vm} groesse={16} />
      <span>{linie || VM_NAME[vm]}</span>
    </span>
  );
}

function Zeit({ e, jetzt }: { e: Ereignis; jetzt: number }) {
  const v = verspaetungMin(e.zeit);
  const min = minutenBis(e.zeit, jetzt);
  return (
    <div className="zeit">
      <span className={e.ausfall ? "geplant gestrichen" : "geplant"}>{uhrzeit(e.zeit.geplant)}</span>
      {v !== null && !e.ausfall && <span className={v > 0 ? "abw spaet" : "abw puenktlich"}>{v > 0 ? `+${v}` : v === 0 ? "±0" : v}</span>}
      {!e.ausfall && <span className="bis">{min <= 0 ? "jetzt" : `${min} min`}</span>}
    </div>
  );
}

export function EreignisZeile({ e, jetzt, onWahl }: { e: Ereignis; jetzt: number; onWahl: () => void }) {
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
        </span>
        <Zeit e={e} jetzt={jetzt} />
      </button>
    </li>
  );
}

export function FahrtAnsicht({ f, onZurueck, jetzt }: { f: FahrtDetail; onZurueck: () => void; jetzt: number }) {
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
      <ol ref={listeRef} className={`verlauf vm-rand-${f.verkehrsmittel}`}>
        {f.halte.map((h, i) => (
          <li key={`${h.halt.id}-${i}`} className={`${i < naechster ? "vorbei" : ""}${i === naechster ? " naechster" : ""}${h.haltEntfaellt ? " entfaellt" : ""}`}
>
            <span className="punkt" aria-hidden />
            <span className="hname">{h.halt.name}{h.halt.steig && <span className="klein"> · Steig {h.halt.steig}</span>}
              {h.haltEntfaellt && <strong className="warn"> · Halt entfällt</strong>}</span>
            <span className="hzeit">{h.ankunft && <>an {uhrzeit(h.ankunft.geplant)}<br /></>}{h.abfahrt && <>ab {uhrzeit(h.abfahrt.geplant)}</>}</span>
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
  onStandort: () => void;
  onHaltZurueck: () => void;
  onFahrt: (id: string) => void;
}

export function RadarAnsicht(p: RadarProps) {
  const ereignisse = p.haltAuswahl ? p.tafel?.ereignisse ?? [] : p.daten?.ereignisse ?? [];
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
      {p.gpsHinweis && <p className="hinweis info" role="status">{p.gpsHinweis}</p>}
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
      {!p.punkt ? null : (
        <section aria-label="Abfahrtsliste">
          <div className="kopf">
            {haltName
              ? <><button className="zurueck" onClick={p.onHaltZurueck}><UiSymbol name="links" groesse={18} /> Alle Halte</button><h2>{haltName}</h2></>
              : null}
            {p.laedt && <span className="klein" aria-live="polite">lädt …</span>}
          </div>
          {ereignisse.length === 0 && !p.laedt && <p className="leer">Keine Abfahrten im gewählten Zeitraum.</p>}
          <ul className="liste">
            {ereignisse.map((e) => <EreignisZeile key={`${e.fahrtId}|${e.halt.id}`} e={e} jetzt={p.jetzt} onWahl={() => p.onFahrt(e.fahrtId)} />)}
          </ul>
        </section>
      )}
    </>
  );
}
