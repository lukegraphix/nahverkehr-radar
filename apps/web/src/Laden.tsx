/**
 * Laden (0068): ein Einstieg für alles, was man bekommen kann.
 * Reiter: Neu (14 Tage, Hinweis-Punkt) · Figur (Funken) · Kiez (Bauen im Kiez) · Friseur (Stadtfrisuren, Kauf vor Ort) ·
 * Dankeschön (Ko-fi-Pakete abholen). Kein Echtgeld im Laden – Ko-fi-Stücke werden nicht gekauft, sondern abgeholt.
 */
import { useEffect, useState } from "react";
import { AUSSTATTUNG, MEILENSTEINE, SELTENHEIT, type AusstattungsArt, type Hut } from "./hute.ts";
import { aussehenSetzen, SPEZIAL_FRISUREN, useAussehen } from "./figur.ts";
import { spielKaufen, useSpiel } from "./spiel.ts";
import { useExtras } from "./extras.ts";
import { testmodusAktiv } from "./testmodus.ts";
import { saisonsAm, SAISONS } from "./wirtschaft.ts";
import { KIEZ, imLaden } from "./kiez.ts";
import { kiezSicht, aktiverKiez } from "./kieze.ts";
import { heimatStand } from "./heimat.ts";
import { KOFI_STUFE_NAME, type KofiStufe } from "./kofi-extras.ts";
import { alsGesehen, EXTRA_NAME, istNeu, KOFI_PAKETE, NEU_SEIT, useGesehen } from "./katalog.ts";
import { HutBild, NUR_IN } from "./ProfilAnsicht.tsx";
import { MehrListe } from "./MehrAnzeigen.tsx";
import { UiSymbol } from "./symbole.tsx";
import { useInstanz } from "./instanz.tsx";

type Reiter = "neu" | "figur" | "kiez" | "friseur" | "dank";
const ARTEN: { id: AusstattungsArt; name: string }[] = [{ id: "hut", name: "🎩 Hüte" }, { id: "kleidung", name: "🧥 Kleidung" }, { id: "umhang", name: "🦸 Umhänge" }, { id: "begleiter", name: "🐾 Begleiter" }];
const artVon = (id: string): AusstattungsArt | null => ARTEN.find((a) => AUSSTATTUNG[a.id].some((h) => h.id === id))?.id ?? null;
const stueckVon = (id: string): Hut | undefined => ARTEN.flatMap((a) => AUSSTATTUNG[a.id]).find((h) => h.id === id);

export function LadenAnsicht({ onZurueck, onKiez, onEditor }: { onZurueck: () => void; onKiez: () => void; onEditor: () => void }) {
  const sp = useSpiel();
  const a = useAussehen();
  const extras = useExtras();
  const gesehen = useGesehen();
  const instanz = useInstanz();
  const [reiter, setReiter] = useState<Reiter>("neu");
  const [art, setArt] = useState<AusstattungsArt>("hut");
  const [meldung, setMeldung] = useState<string | null>(null);
  const test = testmodusAktiv();
  const saisons = saisonsAm(new Date());
  const besitzt = (h: Hut) => Boolean(sp.gekauft[h.id] || (h.meilenstein && sp.auszeichnungen[h.meilenstein]) || extras.has(h.id));
  const neuIds = Object.keys(NEU_SEIT).filter((id) => istNeu(id));
  const abholen = [...extras].filter((id) => !gesehen.has(`extra:${id}`));
  // „Neu“ gilt als angesehen, sobald der Reiter offen war
  useEffect(() => { if (reiter === "neu") alsGesehen(neuIds.map((id) => `neu:${id}`)); }, [reiter]);

  /** Karte für ein Figur-Stück: Bild, Seltenheit, Zustand (tragen, kaufen, Auszeichnung, Saison, Ko-fi). */
  const karte = (h: Hut) => {
    const x = artVon(h.id)!;
    const hat = besitzt(h), auf = a[x] === h.id;
    const m = h.meilenstein ? MEILENSTEINE.find((y) => y.id === h.meilenstein) : undefined;
    const saisonZu = h.saison && !saisons.includes(h.saison);
    const fehlt = (h.preis ?? 0) - sp.funken;
    return (
      <li key={h.id} className={`hut-karte${auf ? " auf" : ""}${hat ? "" : " zu"}`} style={{ borderColor: SELTENHEIT[h.seltenheit].farbe }}>
        {istNeu(h.id) && <span className="laden-neu">Neu</span>}
        <HutBild hut={h} art={x} />
        <strong>{h.name}</strong>
        <span className="klein" style={{ color: SELTENHEIT[h.seltenheit].farbe }}>{SELTENHEIT[h.seltenheit].name}{h.saison ? ` · ${SAISONS[h.saison].name}` : ""}</span>
        {hat ? <button className="knopf" aria-pressed={auf} onClick={() => aussehenSetzen({ [x]: auf ? null : h.id })}>{auf ? (x === "begleiter" ? "Nach Hause" : "Abnehmen") : x === "hut" ? "Aufsetzen" : x === "begleiter" ? "Mitnehmen" : "Anziehen"}</button>
          : h.kofi ? <span className="klein hut-ziel">💛 Ko-fi-Dankeschön<br />ab „{KOFI_STUFE_NAME[h.kofi]}“</span>
          : m ? <span className="klein hut-ziel">🏅 {m.text}</span>
          : saisonZu ? <span className="klein hut-ziel">{NUR_IN[h.saison!]}</span>
          : <button className="knopf kl-kaufen" disabled={fehlt > 0} onClick={() => { const f = spielKaufen(h.id, h.preis!); setMeldung(f ?? `${h.name} gehört jetzt dir.`); if (!f) aussehenSetzen({ [x]: h.id }); }}>{fehlt > 0 ? `noch ${fehlt} ✦` : `${h.preis} ✦`}</button>}
      </li>
    );
  };
  const frisurBesitz = (id: string) => Boolean(sp.gekauft[id] || sp.andenken[id] || extras.has(id));

  const neuInhalt = () => {
    const figur = neuIds.map(stueckVon).filter((h): h is Hut => Boolean(h));
    const sonst = neuIds.filter((id) => !stueckVon(id));
    if (!neuIds.length) return <p className="leer">Gerade nichts Neues – schau bald wieder vorbei.</p>;
    return <>
      {figur.length > 0 && <MehrListe className="hut-liste" eintraege={figur} grenze={6}>{karte}</MehrListe>}
      {sonst.map((id) => (
        <div key={id} className="einst-karte laden-zeile"><span className="laden-neu">Neu</span><strong>{EXTRA_NAME[id] ?? SPEZIAL_FRISUREN[id as keyof typeof SPEZIAL_FRISUREN]?.name ?? id}</strong>
          <span className="klein">{extras.has(id) || frisurBesitz(id) ? "✓ gehört dir" : "💛 Ko-fi-Dankeschön ab „Kiezatelier“"}</span></div>
      ))}
    </>;
  };

  const figurInhalt = () => {
    const liste = AUSSTATTUNG[art].filter((h) => test || besitzt(h) || (h.preis !== null && !h.kofi && (!h.saison || saisons.includes(h.saison))))
      .sort((x, y) => Number(besitzt(x)) - Number(besitzt(y)) || (x.preis ?? 1e9) - (y.preis ?? 1e9));
    return <>
      <div className="ed-chips" role="tablist" aria-label="Art">
        {ARTEN.map((x) => <button key={x.id} role="tab" aria-selected={art === x.id} aria-checked={art === x.id} className="ed-chip" onClick={() => setArt(x.id)}>{x.name}</button>)}
      </div>
      <MehrListe key={art} className="hut-liste" eintraege={liste} grenze={6}>{karte}</MehrListe>
      <p className="klein">Auszeichnungen und Ko-fi-Dankeschöns findest du in der Garderobe (Figur gestalten).</p>
    </>;
  };

  const kiezInhalt = () => {
    const k = aktiverKiez(sp, heimatStand());
    const g = k ? kiezSicht(sp, k.id).gekauft : sp.gekauft;
    const waren = KIEZ.filter((w) => imLaden(w, g, test ? (Object.keys(SAISONS) as (keyof typeof SAISONS)[]) : saisons));
    return <>
      <p className="klein">Gebaut wird im Kiez selbst – dort wählst du auch den Platz.{k ? ` Gezeigt: Kiez ${k.name}.` : ""}</p>
      <MehrListe className="laden-liste" eintraege={waren} grenze={8}>
        {(w) => (
          <li key={w.id} className="einst-karte laden-zeile">
            {istNeu(w.id) && <span className="laden-neu">Neu</span>}
            <strong>{w.name}</strong><span className="klein">{w.text}</span>
            <span className="laden-preis">{g[w.id] ? "✓ gebaut" : `${w.preis} ✦`}</span>
          </li>
        )}
      </MehrListe>
      <button className="primaer" onClick={onKiez}>🏠 Zum Kiez</button>
    </>;
  };

  const friseurInhalt = () => (
    <>
      <p className="klein">Stadtfrisuren gibt es nur beim Friseur vor Ort – im eigenen Kiez oder in Kiezen, an denen du vorbeifährst.</p>
      <ul className="laden-liste">
        {Object.entries(SPEZIAL_FRISUREN).map(([id, f]) => {
          const hat = frisurBesitz(id);
          return (
            <li key={id} className="einst-karte laden-zeile">
              {istNeu(id) && <span className="laden-neu">Neu</span>}
              <strong>✂️ {f.name}</strong>
              <span className="klein">{hat ? "✓ gehört dir – im Editor wählbar" : id === "frisur-kupferstraehne" ? "💛 Ko-fi-Dankeschön ab „Kiezatelier“" : f.stadt === "überall" ? "Bei jedem Friseur" : `Beim Friseur: ${f.stadt}`}</span>
              {hat && <button className="knopf" onClick={onEditor}>Zum Editor</button>}
            </li>
          );
        })}
      </ul>
    </>
  );

  const dankInhalt = () => (
    <>
      {abholen.length > 0 && (
        <div className="einst-karte laden-abholen" role="status">
          <strong>💛 Für dich eingetroffen</strong>
          <span className="klein">{abholen.map((id) => EXTRA_NAME[id] ?? id).join(", ")}</span>
          <button className="primaer" onClick={() => alsGesehen(abholen.map((id) => `extra:${id}`))}>Abholen</button>
        </div>
      )}
      {(Object.keys(KOFI_PAKETE) as KofiStufe[]).map((st) => (
        <div key={st} className="einst-karte laden-stufe">
          <strong>{KOFI_STUFE_NAME[st]}</strong>
          <ul className="laden-teile">{KOFI_PAKETE[st].map((id) => <li key={id}>{extras.has(id) ? "✓" : "○"} {EXTRA_NAME[id] ?? id}</li>)}</ul>
        </div>
      ))}
      <p className="klein">Ko-fi-Mitglieder bekommen je Stufe einmalig diese Stücke – rein optisch, ohne Spielvorteil. Sie erscheinen automatisch über die E-Mail-Adresse deines Kontos; „Abholen“ bestätigt nur. Im Laden selbst gibt es kein Echtgeld.</p>
      {instanz.spenden && <a className="knopf" href={instanz.spenden} target="_blank" rel="noopener">☕ Zu Ko-fi</a>}
    </>
  );

  const REITER: { id: Reiter; name: string; punkt?: boolean }[] = [
    { id: "neu", name: "Neu", punkt: neuIds.some((id) => !gesehen.has(`neu:${id}`)) }, { id: "figur", name: "Figur" }, { id: "kiez", name: "Kiez" },
    { id: "friseur", name: "Friseur" }, { id: "dank", name: "Dankeschön", punkt: abholen.length > 0 },
  ];
  return (
    <section className="laden" aria-label="Laden">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      <div className="kiez-kopf"><strong>🛍️ Laden</strong><span className="pr-funken"><strong>{sp.funken}</strong> ✦</span></div>
      <div className="ed-chips" role="tablist" aria-label="Laden">
        {REITER.map((r) => <button key={r.id} role="tab" aria-selected={reiter === r.id} aria-checked={reiter === r.id} className="ed-chip" onClick={() => { setReiter(r.id); setMeldung(null); }}>{r.name}{r.punkt && <span className="laden-punkt" aria-label="neu" />}</button>)}
      </div>
      {meldung && <p className="klein" role="status">{meldung}</p>}
      {reiter === "neu" ? neuInhalt() : reiter === "figur" ? figurInhalt() : reiter === "kiez" ? kiezInhalt() : reiter === "friseur" ? friseurInhalt() : dankInhalt()}
    </section>
  );
}
