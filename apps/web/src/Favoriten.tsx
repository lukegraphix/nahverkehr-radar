import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { aktion } from "./kollektionenSpiel.ts";
import type { Verkehrsmittel } from "@radar/contracts";
import { VM_NAME } from "./format.ts";
import { VmSymbol } from "./symbole.tsx";
import { favoritEntfernen, favoriten, favoritenAbonnieren, favoritSetzen, istFavorit, type Favorit } from "./favoriten.ts";

const stand = () => favoriten().map((f) => f.schluessel).join("\n");
export function useFavoriten(): Favorit[] {
  const s = useSyncExternalStore(favoritenAbonnieren, stand);
  return useMemo(() => favoriten(), [s]);
}

export interface HaltFuerStern { schluessel: string; name: string; lat: number; lon: number }

/** Stern neben dem Haltnamen (44 px Trefferfläche). Entfernen bietet kurz „Rückgängig“ an. */
export function FavoritStern({ halt }: { halt: HaltFuerStern }) {
  useFavoriten();
  const an = istFavorit(halt.schluessel);
  const [meldung, setMeldung] = useState<{ text: string; rueck?: boolean } | null>(null);
  useEffect(() => { if (!meldung) return; const t = setTimeout(() => setMeldung(null), 5000); return () => clearTimeout(t); }, [meldung]);
  const setzen = () => {
    const r = favoritSetzen(halt);
    if (!r.ok) { setMeldung({ text: "Favorit konnte nicht gespeichert werden (Speicher voll)" }); return; }
    if (r.neu) aktion.stern();
    setMeldung({ text: `${halt.name} gespeichert` });
  };
  return (
    <span className="favorit-stern">
      <button className="stern-knopf" aria-pressed={an}
        aria-label={an ? `${halt.name} aus Favoriten entfernen` : `${halt.name} als Favorit speichern`}
        title={an ? "Aus Favoriten entfernen" : "Als Favorit speichern"}
        onClick={() => {
          if (an) { favoritEntfernen(halt.schluessel); setMeldung({ text: "Aus Favoriten entfernt", rueck: true }); }
          else setzen();
        }}>{an ? "★" : "☆"}</button>
      <span className="klein stern-meldung" role="status">
        {meldung?.text}{meldung?.rueck && <> <button className="link-knopf" onClick={() => { favoritSetzen(halt); setMeldung(null); }}>Rückgängig</button></>}
      </span>
    </span>
  );
}

/** Verkehrsmittel als kleine Symbole – unterscheidet gleichnamige Stationen (z. B. „Leipzig Hbf“ und den S-Bahn-Tunnel). */
export function FavoritVm({ vm }: { vm?: string[] }) {
  if (!vm?.length) return null;
  return <span className="favorit-vm" aria-label={vm.map((v) => VM_NAME[v as Verkehrsmittel] ?? v).join(", ")}>{vm.slice(0, 4).map((v) => <VmSymbol key={v} vm={v as Verkehrsmittel} groesse={14} />)}</span>;
}

const entfernung = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  const m = Math.sqrt(x * x + y * y) * 6_371_000;
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0).replace(".", ",")} km`;
};

/** Aufklappbare Favoritenliste unter „In der Nähe“. Kein Abruf von Abfahrten im Hintergrund. */
export function FavoritenListe({ punkt, onWahl }: { punkt: { lat: number; lon: number } | null; onWahl: (f: Favorit) => void }) {
  const liste = useFavoriten();
  return (
    <details className="favoriten-klappe">
      <summary>★ Favoriten{liste.length ? ` (${liste.length})` : ""}</summary>
      {liste.length === 0
        ? <p className="klein">Tippe bei einer Haltestelle auf ☆, um sie hier zu speichern.</p>
        : <ul className="favoriten-liste">{liste.map((f) => (
          <li key={f.schluessel}>
            <button className="favorit-eintrag" onClick={() => { aktion.stern(); onWahl(f); }}>
              <span className="favorit-name">{f.name}<FavoritVm vm={f.vm} /></span>{punkt && <span className="klein">{entfernung(punkt, f)}</span>}
            </button>
          </li>))}</ul>}
    </details>
  );
}
