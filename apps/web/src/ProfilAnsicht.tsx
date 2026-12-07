/**
 * „Mein Radar“ (0022): eigene Figur (lebendig), Funken, Serie, Wochenziele, Stempelheft – und der Figuren-Editor.
 * Editor frei kombinierbar, keine Geschlechterpakete; Vorschläge sind nur Startpunkte.
 */
import { kiezSzene, ORTSCHAFTEN, type Ortschaft } from "./kiez.ts";
import { textPruefen } from "@radar/contracts";
import { FreundeAnsicht } from "./FreundeAnsicht.tsx";
import { useRadarHinweise } from "./hinweise.ts";
import { useEffect, useRef, useState } from "react";
import { AKZENT, ANSTECKER, BART, figurErzeugen, figurSvg, FRISUREN, HAARFARBE, HAUT, KOPF, STOFF, UNTEN, VORSCHLAEGE, aussehenSetzen, useAussehen, zufallsAussehen, eigeneFarbe, farbe, SPEZIAL_FRISUREN, SPITZNAME, type SpezialFrisur, type Aussehen, type Farbfeld, type Sport } from "./figur.ts";
import { isoWoche, meilensteinWert, spielKaufen, TAGESBONUS, tagesziele, tagKey, useSpiel, wochenziele } from "./spiel.ts";
import { AUSSTATTUNG, HUETE, MEILENSTEINE, SELTENHEIT, type AusstattungsArt, type Hut } from "./hute.ts";
import { testmodusAktiv } from "./testmodus.ts";
import { PRODUKTE, SAISONS, SAMMELBUCH_BONUS, saisonsAm, sammelbar } from "./wirtschaft.ts";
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

const NUR_IN: Record<string, string> = { weihnachten: "Nur in der Weihnachtszeit", halloween: "Nur zu Halloween", ostern: "Nur zu Ostern", sommer: "Nur im Sommer", winter: "Nur im Winter", fruehling: "Nur im Frühling", herbst: "Nur im Herbst" };
/** Hut-Vorschau: Kopf mit Hut (Kiez-Stil). */
const BEGLEITER_AUSSCHNITT: Record<string, string> = {
  "begleiter.spatz": "34.5 46 16 16", "begleiter.katze": "35.5 42.5 15 18.5", "begleiter.hund": "35.5 43 15 18.5",
  "begleiter.dackel": "28.5 31.5 28 30.5",
};
/** Vorschau einer Ortschaft (Hintergrund der Kiez-Szene) als Kreis – für Auszeichnungen ohne Hut/Begleiter (0048). */
function OrtschaftBild({ ort }: { ort: Ortschaft }) {
  const svg = kiezSzene({}, { saisons: [], ortsMerkmale: [], heimat: null }, false, { ort, schicht: "hinten" })
    .replace(/^<svg([^>]*)>/, (_m, a: string) => `<svg${a.replace(/\s(width|height|preserveAspectRatio)="[^"]*"/g, "")} preserveAspectRatio="xMidYMid slice" aria-hidden="true">`)
    .replace(/id="([^"]+)"/g, `id="$1-${ort}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${ort})`).replace(/href="#([^"]+)"/g, `href="#$1-${ort}"`);
  return <span className="ort-bild" dangerouslySetInnerHTML={{ __html: svg }} />;
}

function HutBild({ hut, art = "hut" }: { hut: Hut; art?: AusstattungsArt }) {
  const kopf = `<circle cx="24" cy="18" r="11" fill="#fde2c8" stroke="#1f2937" stroke-width="1.3"/>`;
  const inhalt = art === "hut" ? `${kopf}${hut.svg}` : art === "umhang" ? `${hut.svg}<rect x="15" y="29" width="18" height="21" rx="8" fill="#e5e7eb" stroke="#1f2937" stroke-width="1.2"/>${kopf}` : hut.svg;
  // Begleiter: Ausschnitt nach gemessenem Umriss beider Posen (0048) – sonst fehlt dem Dackel die Schnauze bzw. der Kopf
  const box = art === "hut" ? "4 -15 40 46" : art === "umhang" ? "2 6 44 51" : BEGLEITER_AUSSCHNITT[hut.id] ?? "31 42 20 23";
  return <svg viewBox={box} className="hut-bild" aria-hidden dangerouslySetInnerHTML={{ __html: inhalt }} />;
}

/** Inventar: Hüte (Laden, Saison, Auszeichnungen). Später Umhänge und Haustiere in eigenen Reitern. */
function Inventar() {
  const a = useAussehen();
  const sp = useSpiel();
  const [reiter, setReiter] = useState<AusstattungsArt>("hut");
  const [meldung, setMeldung] = useState<string | null>(null);
  const saisons = saisonsAm(new Date());
  const besitzt = (h: Hut) => Boolean(sp.gekauft[h.id] || (h.meilenstein && sp.auszeichnungen[h.meilenstein]));
  const test = testmodusAktiv();
  // Normale Nutzer sehen nur, was es gerade gibt (Saison) oder was sie besitzen; im Testmodus alles
  const sortiert = [...AUSSTATTUNG[reiter]].filter((h) => test || besitzt(h) || !h.saison || saisons.includes(h.saison)).sort((x, y) => Number(besitzt(y)) - Number(besitzt(x)));
  const feld = reiter;
  return (
    <div className="ed-zeile inventar">
      <span className="ed-label">Inventar</span>
      <div className="ed-chips" role="tablist">
        <button role="tab" aria-selected={reiter === "hut"} className="ed-chip" aria-checked={reiter === "hut"} onClick={() => setReiter("hut")}>🎩 Hüte</button>
        <button role="tab" aria-selected={reiter === "umhang"} className="ed-chip" aria-checked={reiter === "umhang"} onClick={() => setReiter("umhang")}>🦸 Umhänge</button>
        <button role="tab" aria-selected={reiter === "begleiter"} className="ed-chip" aria-checked={reiter === "begleiter"} onClick={() => setReiter("begleiter")}>🐾 Begleiter</button>
      </div>
      <>
        {meldung && <p className="klein warn" role="status">{meldung}</p>}
        <ul className="hut-liste">
          {sortiert.map((h) => {
            const hat = besitzt(h);
            const auf = a[feld] === h.id;
            const m = h.meilenstein ? MEILENSTEINE.find((x) => x.id === h.meilenstein) : undefined;
            const saisonZu = h.saison && !saisons.includes(h.saison);
            const fehlt = (h.preis ?? 0) - sp.funken;
            return (
              <li key={h.id} className={`hut-karte${auf ? " auf" : ""}${hat ? "" : " zu"}`} style={{ borderColor: SELTENHEIT[h.seltenheit].farbe }}>
                <HutBild hut={h} art={reiter} />
                <strong>{h.name}</strong>
                <span className="klein" style={{ color: SELTENHEIT[h.seltenheit].farbe }}>{SELTENHEIT[h.seltenheit].name}{h.saison ? ` · ${SAISONS[h.saison].name}` : ""}</span>
                {hat ? <button className="knopf" aria-pressed={auf} onClick={() => aussehenSetzen({ [feld]: auf ? null : h.id })}>{auf ? (reiter === "begleiter" ? "Nach Hause" : "Abnehmen") : (reiter === "hut" ? "Aufsetzen" : reiter === "umhang" ? "Anziehen" : "Mitnehmen")}</button>
                  : m ? <span className="klein hut-ziel">🏅 {m.text}<br />{Math.min(m.ziel, meilensteinWert(sp, m.id))}/{m.ziel}</span>
                  : saisonZu ? <span className="klein hut-ziel">{NUR_IN[h.saison!]}</span>
                  : <button className="knopf kl-kaufen" disabled={fehlt > 0} onClick={() => { const f = spielKaufen(h.id, h.preis!); setMeldung(f); if (!f) aussehenSetzen({ [feld]: h.id }); }}>{fehlt > 0 ? `noch ${fehlt} ✦` : `${h.preis} ✦`}</button>}
              </li>
            );
          })}
        </ul>
        <p className="klein">Alles reine Optik. Rucksack und Antenne zeigen, wie weit dein Funkturm ausgebaut ist. Besondere Stücke gibt es nur als Auszeichnung – nie im Laden.</p>
      </>
    </div>
  );
}

function Spitzname() {
  const a = useAussehen();
  const [text, setText] = useState(a.spitzname ?? "");
  const wort = textPruefen(text);
  const ok = !text.trim() || (SPITZNAME.test(text.trim()) && !wort);
  return (
    <div className="ed-zeile">
      <label className="ed-label" htmlFor="ed-spitzname">Spitzname</label>
      <input id="ed-spitzname" className="ed-text" value={text} maxLength={20} autoComplete="nickname" placeholder="z. B. Tram-Fan"
        onChange={(e) => { setText(e.target.value); if (SPITZNAME.test(e.target.value.trim()) && !textPruefen(e.target.value)) aussehenSetzen({ spitzname: e.target.value.trim() }); else if (!e.target.value.trim()) aussehenSetzen({ spitzname: "" }); }} />
      <span className={`klein${ok ? "" : " warn"}`}>{ok ? "Sichtbar für Freunde und Kiez-Besucher. Bitte nicht deinen echten Namen." : wort ?? "2–20 Zeichen: Buchstaben, Ziffern, Leerzeichen, . - _"}</span>
    </div>
  );
}

const WO: Record<string, string> = { kino: "am Kino", stadion: "am Stadion", hochschule: "an Hochschulen", theater: "am Theater", markt: "am Markt", badestelle: "an Badestellen", zoo: "am Zoo", freizeitpark: "am Freizeitpark", sehenswuerdigkeit: "an Sehens­würdig­keiten" };
const REGION: Record<string, string> = { leipzig: "aus Leipzig", dresden: "aus Dresden", berlin: "aus Berlin", hamburg: "aus Hamburg", kueste: "von der Küste", bayern: "aus Bayern", schwaben: "aus Schwaben", rheinland: "aus dem Rheinland", thueringen: "aus Thüringen", frankfurt: "aus Frankfurt" };
/** Sammelbuch (0027): Spezialitäten und Andenken aus ganz Deutschland – beim ersten Mal +10 ✦. */
function Sammelbuch() {
  const sp = useSpiel();
  const alle = PRODUKTE.filter(sammelbar);
  const n = alle.filter((p) => sp.sammelbuch[p.id]).length;
  return (
    <>
      <h3 className="pr-titel">Sammelbuch · {n}/{alle.length}</h3>
      <p className="klein">Spezialitäten und Andenken aus Kiezen in ganz Deutschland. Jedes neue Stück bringt einmalig {SAMMELBUCH_BONUS} ✦.</p>
      <ul className="sammelbuch">
        {alle.map((p) => {
          const e = sp.sammelbuch[p.id];
          const wo = p.region ? REGION[p.region] ?? p.region : p.ort ? WO[p.ort] ?? "" : p.spezial ? "Haltestellen-Spezialität" : "";
          return <li key={p.id} className={e ? "da" : ""} title={e ? `${p.name} – aus ${e.halt}` : `${p.name} – ${wo}`}>
            <span aria-hidden>{e ? p.symbol : "?"}</span><span className="klein">{e ? p.name : wo}</span></li>;
        })}
      </ul>
    </>
  );
}

function Editor({ onFertig }: { onFertig: () => void }) {
  const a = useAussehen();
  const sp = useSpiel();
  const s = (t: Partial<Aussehen>) => aussehenSetzen(t);
  return (
    <section className="editor" aria-label="Figur gestalten">
      <button className="zurueck" onClick={onFertig}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      <div className="ed-vorschau"><LebendeFigur groesse={2} />{a.spitzname && <span className="ed-name">{a.spitzname}</span>}</div>
      <Spitzname />
      <Inventar />
      <p className="klein">Gestalte deine Figur, wie sie zu dir passt – alles ist frei kombinierbar. Sie erscheint auf der Karte an deiner Position.</p>
      <div className="ed-chips ed-vorschlaege">
        {Object.entries(VORSCHLAEGE).map(([n, v]) => <button key={n} className="knopf" onClick={() => s(v)}>{n}</button>)}
        <button className="knopf" onClick={() => aussehenSetzen(zufallsAussehen())}>🎲 Zufall</button>
      </div>
      <Farben a={a} feld="haut" label="Hautton" farben={HAUT} wert={a.haut} onWahl={(i) => s({ haut: i })} />
      <Chips label="Frisur" werte={FRISUREN} wert={a.frisur as (typeof FRISUREN)[number]} onWahl={(v) => s({ frisur: v })} />
      {(() => {
        const eigene = (Object.keys(SPEZIAL_FRISUREN) as SpezialFrisur[]).filter((id) => sp.gekauft[id] || sp.andenken[id]);
        return (
          <div className="ed-zeile"><span className="ed-label">Friseur-Frisuren ✂️</span>
            {eigene.length ? <div className="ed-chips" role="radiogroup" aria-label="Friseur-Frisuren">
              {eigene.map((id) => <button key={id} role="radio" aria-checked={a.frisur === id} className="ed-chip" onClick={() => s({ frisur: id })}>{SPEZIAL_FRISUREN[id].name} <span className="klein">· {SPEZIAL_FRISUREN[id].stadt}</span></button>)}
            </div> : <span className="klein">Gibt es beim Friseur – jede Stadt hat ihre eigene. Baue einen Friseur in deinem Kiez oder besuche Kieze mit Friseur.</span>}
          </div>
        );
      })()}
      {a.frisur in SPEZIAL_FRISUREN && (
        <div className="ed-zeile"><span className="ed-label">Spitzenfarbe (optional)</span>
          <div className="ed-farben" role="radiogroup" aria-label="Spitzenfarbe">
            <button role="radio" aria-checked={!a.spitzen} className="ed-farbe ed-keine" aria-label="Keine Spitzenfarbe" onClick={() => s({ spitzen: null })}>✕</button>
            {HAARFARBE.map((c) => <button key={c} role="radio" aria-checked={a.spitzen === c} aria-label={`Spitzen ${c}`} className="ed-farbe" style={{ background: c }} onClick={() => s({ spitzen: c })} />)}
            <label className={`ed-farbe ed-rad${a.spitzen && !(HAARFARBE as readonly string[]).includes(a.spitzen) ? " an" : ""}`} aria-label="Spitzen: eigene Farbe"><input type="color" value={a.spitzen ?? "#e2b25a"} onChange={(e) => s({ spitzen: e.target.value })} /></label>
          </div>
        </div>
      )}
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
          {sp.andenken.schal && <Schalter label="Fanschal" an={a.schal && a.schalMuster === "fan"} onChange={(b) => s(b ? { schal: true, schalMuster: "fan" } : { schalMuster: "uni" })} />}
        </div>
      </div>
      {a.schal && <Farben a={a} feld="schal" label="Farbe Schal" farben={AKZENT} wert={a.schalfarbe} onWahl={(i) => s({ schalfarbe: i })} />}
      <Chips label="Anstecker" werte={ANSTECKER} wert={a.anstecker} onWahl={(v) => s({ anstecker: v })} />
      <button className="primaer" onClick={onFertig}>Fertig</button>
    </section>
  );
}

/** Kopf der eigenen Figur als Symbol (Menüpunkt „Mein Radar“). */
export function KopfBild({ groesse = 26 }: { groesse?: number }) {
  const a = useAussehen();
  const svg = figurSvg({ ...a, begleiter: null, umhang: null }, groesse, "vorne", 0).replace(/^<svg[^>]*>/, `<svg viewBox="7 -3 34 34" width="${groesse}" height="${groesse}" aria-hidden="true" class="kopf-bild">`)
    .replace(/id="([^"]+)"/g, 'id="$1-kb"').replace(/url\(#([^)]+)\)/g, "url(#$1-kb)");
  return <span className="kopf-bild-rahmen" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function ProfilAnsicht({ kiezAuf = false, freundeAuf = false }: { kiezAuf?: boolean; freundeAuf?: boolean }) {
  const sp = useSpiel();
  const [editor, setEditor] = useState(false);
  const [kiez, setKiez] = useState(kiezAuf);
  const [freunde, setFreunde] = useState(freundeAuf);
  const hinweise = useRadarHinweise();
  if (editor) return <Editor onFertig={() => setEditor(false)} />;
  if (kiez) return <KiezAnsicht onZurueck={() => setKiez(false)} />;
  if (freunde) return <FreundeAnsicht onZurueck={() => setFreunde(false)} onFigur={() => { setFreunde(false); setEditor(true); }} />;
  const kw = isoWoche(new Date());
  const heute = tagKey(new Date());
  const tagZaehler = sp.tag?.datum === heute ? sp.tag.zaehler : {};
  const tagErledigt = sp.tag?.datum === heute ? sp.tag.erledigt : [];
  const ziele = wochenziele(kw);
  const zaehler = sp.woche.kw === kw ? sp.woche.zaehler : {};
  const erledigt = sp.woche.kw === kw ? sp.woche.erledigt : [];
  const linien = Object.values(sp.linien).sort((x, y) => y.um - x.um);
  const halte = Object.entries(sp.halte).sort((x, y) => y[1].um - x[1].um);
  return (
    <section className="profil" aria-label="Mein Radar">
      <div className="pr-kopf">
        <LebendeFigur groesse={1.7} />
        <div className="pr-werte">
          <span className="pr-funken"><strong>{sp.funken}</strong> Funken ✦</span>
          <span className="klein">{sp.serie.tage >= 1 ? `🔥 Serie: ${sp.serie.tage} ${sp.serie.tage === 1 ? "Tag" : "Tage in Folge"} – morgen weiterfahren` : "Begleite eine Fahrt, um Funken zu sammeln"}</span>
          <span className="pr-knoepfe">
            <button className="knopf" onClick={() => setEditor(true)}><UiSymbol name="person" groesse={18} /> Figur gestalten</button>
            <button className="knopf" onClick={() => setKiez(true)}>🏠 Mein Kiez</button>
            <button className="knopf" onClick={() => setFreunde(true)}>👥 Freunde</button>
          </span>
        </div>
      </div>
      {hinweise.length > 0 && (
        <ul className="pr-hinweise" aria-label="Neuigkeiten">
          {hinweise.map((x) => <li key={x.id}><span aria-hidden>{x.symbol}</span><span>{x.text}</span>{x.ziel === "kiez" && <button className="knopf" onClick={() => setKiez(true)}>Zum Kiez</button>}</li>)}
        </ul>
      )}
      <h3 className="pr-titel">Heute{tagErledigt.length >= 3 ? " ✓" : ""}</h3>
      <ul className="pr-ziele">
        {tagesziele(heute).map((z) => {
          const n = Math.min(z.ziel, tagZaehler[z.zaehler] ?? 0);
          const fertig = tagErledigt.includes(z.id);
          return (
            <li key={z.id} className={fertig ? "fertig" : ""}>
              <span>{fertig ? "✓ " : ""}{z.text}</span><span className="klein">{n}/{z.ziel} · +{z.funken} ✦</span>
              <span className="pr-balken" aria-hidden><span style={{ width: `${(n / z.ziel) * 100}%` }} /></span>
            </li>
          );
        })}
      </ul>
      <p className="klein">Alle drei geschafft: +{TAGESBONUS} ✦ extra. Morgen gibt es neue.</p>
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
      <h3 className="pr-titel">Auszeichnungen</h3>
      <ul className="pr-auszeichnungen">
        {MEILENSTEINE.map((m) => {
          const da = Boolean(sp.auszeichnungen[m.id]);
          const art = (["hut", "umhang", "begleiter"] as const).find((x) => AUSSTATTUNG[x].some((h) => h.meilenstein === m.id)) ?? "hut";
          const hut = AUSSTATTUNG[art].find((h) => h.meilenstein === m.id);
          return (
            <li key={m.id} className={da ? "da" : ""}>
              {hut ? <HutBild hut={hut} art={art} /> : (() => { const o = ORTSCHAFTEN.find((x) => x.meilenstein === m.id); return o ? <OrtschaftBild ort={o.id} /> : <span className="ort-bild" aria-hidden>🏅</span>; })()}
              <span><strong>{da ? "🏅 " : ""}{m.name}</strong><span className="klein">{m.text}{hut ? ` · schaltet „${hut.name}“ frei` : ""}</span></span>
              <span className="klein">{Math.min(m.ziel, meilensteinWert(sp, m.id))}/{m.ziel}</span>
            </li>
          );
        })}
      </ul>
      <Sammelbuch />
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
          <ul className="pr-verlauf">{[...sp.verlauf].reverse().slice(0, 8).map((v, i) => <li key={i}>{v.plus ? <strong>+{v.plus}</strong> : null} {v.grund}</li>)}</ul>
        </>
      )}
      <p className="klein einst-hinweis">Funken gibt es nur, wenn GPS bestätigt, dass du wirklich mitfährst – und „Pünktlich“ zählt genauso viel wie „Verspätet“. {spielSyncText()}</p>
    </section>
  );
}
