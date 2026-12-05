/**
 * „Mein Radar“ (0022): eigene Figur (lebendig), Funken, Serie, Wochenziele, Stempelheft – und der Figuren-Editor.
 * Editor frei kombinierbar, keine Geschlechterpakete; Vorschläge sind nur Startpunkte.
 */
import { useEffect, useRef, useState } from "react";
import { AKZENT, ANSTECKER, BART, figurErzeugen, FRISUREN, HAARFARBE, HAUT, KOPF, STOFF, UNTEN, VORSCHLAEGE, aussehenSetzen, useAussehen, zufallsAussehen, eigeneFarbe, farbe, type Aussehen, type Farbfeld, type Sport } from "./figur.ts";
import { isoWoche, useSpiel, wochenziele } from "./spiel.ts";
import { spielSyncText } from "./spielSync.ts";
import { LinienMarke } from "./RadarAnsicht.tsx";
import { UiSymbol } from "./symbole.tsx";
import { KiezAnsicht } from "./KiezAnsicht.tsx";

/** Lebendige Figur (gleiche Animationen wie auf der Karte). */
export function LebendeFigur({ groesse = 1.8, zuhause }: { groesse?: number; zuhause?: () => readonly Sport[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const zh = useRef(zuhause);
  zh.current = zuhause;
  const mitSport = Boolean(zuhause);
  useEffect(() => {
    const f = figurErzeugen("mensch", "Deine Figur", mitSport ? { zuhause: () => zh.current?.() ?? [] } : {});
    f.el.style.transform = `scale(${groesse})`;
    f.el.style.transformOrigin = "50% 100%";
    ref.current?.appendChild(f.el);
    return () => { f.stoppen(); f.el.remove(); };
  }, [groesse, mitSport]);
  return <div className="lebende-figur" ref={ref} style={{ height: 59 * groesse + 6 }} />;
}

const NAMEN: Record<string, string> = {
  kurz: "Kurz", lang: "Lang", zopf: "Zopf", dutt: "Dutt", locken: "Locken", undercut: "Undercut", seitenscheitel: "Seitenscheitel", glatze: "Ohne",
  muetze: "Mütze", cap: "Cap", kopftuch: "Kopftuch", keins: "Nichts",
  hose: "Hose", rock: "Rock", kleid: "Kleid",
  keiner: "Ohne", stoppel: "Stoppeln", voll: "Vollbart", schnurrbart: "Schnurrbart",
  regenbogen: "Regenbogen", trans: "Trans", nichtbinaer: "Nichtbinär", bi: "Bi",
};

function Chips<T extends string>({ label, werte, wert, onWahl }: { label: string; werte: readonly T[]; wert: T; onWahl: (v: T) => void }) {
  return (
    <div className="ed-zeile"><span className="ed-label">{label}</span>
      <div className="ed-chips" role="radiogroup" aria-label={label}>
        {werte.map((v) => <button key={v} role="radio" aria-checked={wert === v} className="ed-chip" onClick={() => onWahl(v)}>{NAMEN[v] ?? v}</button>)}
      </div>
    </div>
  );
}
/** Palette + Farbrad (jede RGB-Farbe). Palette wählen setzt die eigene Farbe zurück. */
function Farben({ label, farben, wert, onWahl, feld, a }: { label: string; farben: readonly string[]; wert: number; onWahl: (i: number) => void; feld: Farbfeld; a: Aussehen }) {
  const eigen = a.eigene?.[feld];
  return (
    <div className="ed-zeile"><span className="ed-label">{label}</span>
      <div className="ed-farben" role="radiogroup" aria-label={label}>
        {farben.map((c, i) => <button key={c} role="radio" aria-checked={!eigen && wert === i} aria-label={`${label} ${i + 1}`} className="ed-farbe" style={{ background: c }} onClick={() => { if (eigen) eigeneFarbe(feld, null); onWahl(i); }} />)}
        <label className={`ed-farbe ed-rad${eigen ? " an" : ""}`} aria-label={`${label}: eigene Farbe`} style={eigen ? { background: eigen } : undefined}>
          <input type="color" value={eigen ?? farbe(a, feld)} onChange={(e) => eigeneFarbe(feld, e.target.value)} />
        </label>
      </div>
    </div>
  );
}
function Schalter({ label, an, onChange }: { label: string; an: boolean; onChange: (b: boolean) => void }) {
  return <button role="switch" aria-checked={an} className={`ed-schalter${an ? " an" : ""}`} onClick={() => onChange(!an)}>{an ? "✓ " : ""}{label}</button>;
}

function Editor({ onFertig }: { onFertig: () => void }) {
  const a = useAussehen();
  const s = (t: Partial<Aussehen>) => aussehenSetzen(t);
  return (
    <section className="editor" aria-label="Figur gestalten">
      <button className="zurueck" onClick={onFertig}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      <div className="ed-vorschau"><LebendeFigur groesse={2} /></div>
      <p className="klein">Gestalte deine Figur, wie sie zu dir passt – alles ist frei kombinierbar. Sie erscheint auf der Karte an deiner Position.</p>
      <div className="ed-chips ed-vorschlaege">
        {Object.entries(VORSCHLAEGE).map(([n, v]) => <button key={n} className="knopf" onClick={() => s(v)}>{n}</button>)}
        <button className="knopf" onClick={() => aussehenSetzen(zufallsAussehen())}>🎲 Zufall</button>
      </div>
      <Farben a={a} feld="haut" label="Hautton" farben={HAUT} wert={a.haut} onWahl={(i) => s({ haut: i })} />
      <Chips label="Frisur" werte={FRISUREN} wert={a.frisur} onWahl={(v) => s({ frisur: v })} />
      <Farben a={a} feld="haar" label="Haarfarbe" farben={HAARFARBE} wert={a.haarfarbe} onWahl={(i) => s({ haarfarbe: i })} />
      <Chips label="Kopf" werte={KOPF} wert={a.kopf} onWahl={(v) => s({ kopf: v })} />
      {a.kopf !== "keins" && <Farben a={a} feld="kopf" label="Farbe Kopf" farben={AKZENT} wert={a.kopffarbe} onWahl={(i) => s({ kopffarbe: i })} />}
      <Farben a={a} feld="oberteil" label="Oberteil" farben={STOFF} wert={a.oberteil} onWahl={(i) => s({ oberteil: i })} />
      <Chips label="Unten" werte={UNTEN} wert={a.unten} onWahl={(v) => s({ unten: v })} />
      {a.unten !== "kleid" && <Farben a={a} feld="unten" label="Farbe unten" farben={STOFF} wert={a.untenfarbe} onWahl={(i) => s({ untenfarbe: i })} />}
      <Chips label="Bart" werte={BART} wert={a.bart} onWahl={(v) => s({ bart: v })} />
      <div className="ed-zeile"><span className="ed-label">Extras</span>
        <div className="ed-chips">
          <Schalter label="Schal" an={a.schal} onChange={(b) => s({ schal: b })} />
          <Schalter label="Brille" an={a.brille} onChange={(b) => s({ brille: b })} />
          <Schalter label="Ohrringe" an={a.ohrringe} onChange={(b) => s({ ohrringe: b })} />
        </div>
      </div>
      {a.schal && <Farben a={a} feld="schal" label="Farbe Schal" farben={AKZENT} wert={a.schalfarbe} onWahl={(i) => s({ schalfarbe: i })} />}
      <Chips label="Anstecker" werte={ANSTECKER} wert={a.anstecker} onWahl={(v) => s({ anstecker: v })} />
      <button className="primaer" onClick={onFertig}>Fertig</button>
    </section>
  );
}

export function ProfilAnsicht({ onZurueck }: { onZurueck: () => void }) {
  const sp = useSpiel();
  const [editor, setEditor] = useState(false);
  const [kiez, setKiez] = useState(false);
  if (editor) return <Editor onFertig={() => setEditor(false)} />;
  if (kiez) return <KiezAnsicht onZurueck={() => setKiez(false)} />;
  const kw = isoWoche(new Date());
  const ziele = wochenziele(kw);
  const zaehler = sp.woche.kw === kw ? sp.woche.zaehler : {};
  const erledigt = sp.woche.kw === kw ? sp.woche.erledigt : [];
  const linien = Object.values(sp.linien).sort((x, y) => y.um - x.um);
  const halte = Object.entries(sp.halte).sort((x, y) => y[1].um - x[1].um);
  return (
    <section className="profil" aria-label="Mein Radar">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Einstellungen</button>
      <div className="pr-kopf">
        <LebendeFigur groesse={1.7} />
        <div className="pr-werte">
          <span className="pr-funken"><strong>{sp.funken}</strong> Funken ✦</span>
          <span className="klein">{sp.serie.tage >= 1 ? `🔥 Serie: ${sp.serie.tage} ${sp.serie.tage === 1 ? "Tag" : "Tage in Folge"} – morgen weiterfahren` : "Begleite eine Fahrt, um Funken zu sammeln"}</span>
          <span className="pr-knoepfe">
            <button className="knopf" onClick={() => setEditor(true)}><UiSymbol name="person" groesse={18} /> Figur gestalten</button>
            <button className="knopf" onClick={() => setKiez(true)}>🏠 Mein Kiez</button>
          </span>
        </div>
      </div>
      <h3 className="pr-titel">Wochenziele</h3>
      <ul className="pr-ziele">
        {ziele.map((z) => {
          const n = Math.min(z.ziel, zaehler[z.zaehler] ?? 0);
          const fertig = erledigt.includes(z.id);
          return (
            <li key={z.id} className={fertig ? "fertig" : ""}>
              <span>{fertig ? "✓ " : ""}{z.text}</span><span className="klein">{n}/{z.ziel} · +{z.funken} ✦</span>
              <span className="pr-balken" aria-hidden><span style={{ width: `${(n / z.ziel) * 100}%` }} /></span>
            </li>
          );
        })}
      </ul>
      <h3 className="pr-titel">Stempelheft</h3>
      <p className="klein">{linien.length} Linien · {halte.length} Stationen – gesammelt mit begleiteten Fahrten.</p>
      {linien.length > 0 ? <div className="pr-linien">{linien.map((l) => <span key={`${l.vm}|${l.linie}|${l.betreiber}`} title={l.betreiber}><LinienMarke vm={l.vm} linie={l.linie} /></span>)}</div>
        : <p className="leer">Noch leer – starte eine Begleitung und steig ein. Jede neue Linie bringt {15} Funken.</p>}
      {halte.length > 0 && (
        <ul className="pr-halte">{halte.slice(0, 24).map(([k, h]) => <li key={k}><span className="pr-stempel" style={{ borderColor: h.farbe ?? "var(--akzent)" }}>✦</span>{h.name}</li>)}</ul>
      )}
      {sp.verlauf.length > 0 && (
        <>
          <h3 className="pr-titel">Zuletzt verdient</h3>
          <ul className="pr-verlauf">{[...sp.verlauf].reverse().slice(0, 8).map((v, i) => <li key={i}><strong>+{v.plus}</strong> {v.grund}</li>)}</ul>
        </>
      )}
      <p className="klein einst-hinweis">Funken gibt es nur, wenn GPS bestätigt, dass du wirklich mitfährst – und „Pünktlich“ zählt genauso viel wie „Verspätet“. {spielSyncText()}</p>
    </section>
  );
}
