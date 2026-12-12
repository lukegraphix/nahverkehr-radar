/**
 * „Mein Radar“ (0022): eigene Figur (lebendig), Funken, Serie, Wochenziele, Stempelheft – und der Figuren-Editor.
 * Editor frei kombinierbar, keine Geschlechterpakete; Vorschläge sind nur Startpunkte.
 */
import { kiezSzene, ORTSCHAFTEN, type Ortschaft } from "./kiez.ts";
import { textPruefen } from "@radar/contracts";
import { FreundeAnsicht } from "./FreundeAnsicht.tsx";
import { useRadarHinweise } from "./hinweise.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { AKZENT, ANSTECKER, BART, figurErzeugen, figurSvg, FRISUREN, HAARFARBE, HAUT, KOPF, STOFF, UNTEN, VORSCHLAEGE, aussehenSetzen, useAussehen, zufallsAussehen, eigeneFarbe, farbe, SPEZIAL_FRISUREN, SPITZNAME, type SpezialFrisur, type Blick, type Aussehen, type Farbfeld, type Sport } from "./figur.ts";
import { isoWoche, meilensteinWert, spielKaufen, TAGESBONUS, tagesziele, tagKey, useSpiel, wochenziele } from "./spiel.ts";
import { AUSSTATTUNG, HUETE, MEILENSTEINE, SELTENHEIT, type AusstattungsArt, type Hut } from "./hute.ts";
import { testmodusAktiv } from "./testmodus.ts";
import { PRODUKTE, SAISONS, SAMMELBUCH_BONUS, saisonsAm, sammelbar } from "./wirtschaft.ts";
import { spielSyncText } from "./spielSync.ts";
import { NEUE_FRISUREN } from "./figur-haare.ts";
import { useKonto } from "./konto.ts";
import { OutfitsDialog } from "./OutfitsDialog.tsx";
import { LinienMarke } from "./RadarAnsicht.tsx";
import { UiSymbol } from "./symbole.tsx";
import { KiezAnsicht } from "./KiezAnsicht.tsx";
import { MehrListe } from "./MehrAnzeigen.tsx";
import { useExtras } from "./extras.ts";
import { KOFI_STUFE_NAME, WEICHENJACKE } from "./kofi-extras.ts";
import { geschlossenerUmhang } from "./figur-umhang.ts";
import { LadenAnsicht } from "./Laden.tsx";
import { ungesehen, useGesehen } from "./katalog.ts";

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
  ...Object.fromEntries(Object.entries(NEUE_FRISUREN).map(([id, frisur]) => [id, frisur.name])),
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
function Schalter({ label, an, onChange }: { label: string; an: boolean; onChange: (b: boolean) => void }) {
  return <button role="switch" aria-checked={an} className={`ed-schalter${an ? " an" : ""}`} onClick={() => onChange(!an)}>{an ? "✓ " : ""}{label}</button>;
}

export const NUR_IN: Record<string, string> = { weihnachten: "Nur in der Weihnachtszeit", halloween: "Nur zu Halloween", ostern: "Nur zu Ostern", sommer: "Nur im Sommer", winter: "Nur im Winter", fruehling: "Nur im Frühling", herbst: "Nur im Herbst" };
/** Hut-Vorschau: Kopf mit Hut (Kiez-Stil). */
const BEGLEITER_AUSSCHNITT: Record<string, string> = {
  "begleiter.spatz": "34.5 46 16 16", "begleiter.katze": "35.5 42.5 15 18.5", "begleiter.hund": "35.5 43 15 18.5",
  "begleiter.dackel": "28.5 31.5 28 30.5", "begleiter.herzballon": "32.5 26 18 34",
};
/** Vorschau einer Ortschaft (Hintergrund der Kiez-Szene) als Kreis – für Auszeichnungen ohne Hut/Begleiter (0048). */
export function OrtschaftBild({ ort }: { ort: Ortschaft }) {
  const svg = kiezSzene({}, { saisons: [], ortsMerkmale: [], heimat: null }, false, { ort, schicht: "hinten" })
    .replace(/^<svg([^>]*)>/, (_m, a: string) => `<svg${a.replace(/\s(width|height|preserveAspectRatio)="[^"]*"/g, "")} preserveAspectRatio="xMidYMid slice" aria-hidden="true">`)
    .replace(/id="([^"]+)"/g, `id="$1-${ort}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${ort})`).replace(/href="#([^"]+)"/g, `href="#$1-${ort}"`);
  return <span className="ort-bild" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function HutBild({ hut, art = "hut" }: { hut: Hut; art?: AusstattungsArt }) {
  const kopf = `<circle cx="24" cy="18" r="11" fill="#fde2c8" stroke="#1f2937" stroke-width="1.3"/>`;
  const rumpf = `<rect x="15" y="29" width="18" height="21" rx="8" fill="#e5e7eb" stroke="#1f2937" stroke-width="1.2"/>`;
  // V5 (0071): Inventar und Editor zeigen dieselbe geschlossene Zeichnung wie die Figur
  const zu = art === "umhang" ? geschlossenerUmhang(hut.id, "vorne") : "";
  const inhalt = art === "hut" ? `${kopf}${hut.svg}`
    : art === "umhang" ? (zu ? `${rumpf}${zu}${kopf}` : `${hut.svg}${rumpf}${kopf}`)
    : art === "kleidung" ? `${rumpf}${hut.svg}${WEICHENJACKE.aermel}<g transform="translate(48) scale(-1 1)">${WEICHENJACKE.aermel}</g>${kopf}`
    : hut.svg;
  // Begleiter: Ausschnitt nach gemessenem Umriss beider Posen (0048) – sonst fehlt dem Dackel die Schnauze bzw. der Kopf
  const box = art === "hut" ? "4 -15 40 46" : art === "umhang" ? "2 6 44 51" : art === "kleidung" ? "4 12 40 40" : BEGLEITER_AUSSCHNITT[hut.id] ?? "31 42 20 23";
  return <svg viewBox={box} className="hut-bild" aria-hidden dangerouslySetInnerHTML={{ __html: inhalt }} />;
}

/** Inventar: Hüte (Laden, Saison, Auszeichnungen). Später Umhänge und Haustiere in eigenen Reitern. */
function Inventar() {
  const a = useAussehen();
  const sp = useSpiel();
  const [reiter, setReiter] = useState<AusstattungsArt>("hut");
  const [meldung, setMeldung] = useState<string | null>(null);
  const saisons = saisonsAm(new Date());
  const extras = useExtras();
  const besitzt = (h: Hut) => Boolean(sp.gekauft[h.id] || (h.meilenstein && sp.auszeichnungen[h.meilenstein]) || extras.has(h.id));
  const test = testmodusAktiv();
  // Normale Nutzer sehen nur, was es gerade gibt (Saison) oder was sie besitzen; im Testmodus alles
  const sortiert = [...AUSSTATTUNG[reiter]].filter((h) => test || besitzt(h) || !h.saison || saisons.includes(h.saison)).sort((x, y) => Number(besitzt(y)) - Number(besitzt(x)));
  const feld = reiter;
  return (
    <div className="ed-zeile inventar">
      <span className="ed-label">Garderobe</span>
      <div className="ed-chips" role="tablist">
        <button role="tab" aria-selected={reiter === "hut"} className="ed-chip" aria-checked={reiter === "hut"} onClick={() => setReiter("hut")}>🎩 Hüte</button>
        <button role="tab" aria-selected={reiter === "kleidung"} className="ed-chip" aria-checked={reiter === "kleidung"} onClick={() => setReiter("kleidung")}>🧥 Kleidung</button>
        <button role="tab" aria-selected={reiter === "umhang"} className="ed-chip" aria-checked={reiter === "umhang"} onClick={() => setReiter("umhang")}>🦸 Umhänge</button>
        <button role="tab" aria-selected={reiter === "begleiter"} className="ed-chip" aria-checked={reiter === "begleiter"} onClick={() => setReiter("begleiter")}>🐾 Begleiter</button>
      </div>
      <>
        {meldung && <p className="klein warn" role="status">{meldung}</p>}
        <MehrListe key={reiter} className="hut-liste" eintraege={sortiert} grenze={6}>
          {(h) => {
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
                {hat ? <button className="knopf" aria-pressed={auf} onClick={() => aussehenSetzen({ [feld]: auf ? null : h.id })}>{auf ? (reiter === "begleiter" ? "Nach Hause" : "Abnehmen") : (reiter === "hut" ? "Aufsetzen" : reiter === "umhang" || reiter === "kleidung" ? "Anziehen" : "Mitnehmen")}</button>
                  : h.kofi ? <span className="klein hut-ziel">💛 Ko-fi-Dankeschön<br />ab „{KOFI_STUFE_NAME[h.kofi]}“</span>
                  : m ? <span className="klein hut-ziel">🏅 {m.text}<br />{Math.min(m.ziel, meilensteinWert(sp, m.id))}/{m.ziel}</span>
                  : saisonZu ? <span className="klein hut-ziel">{NUR_IN[h.saison!]}</span>
                  : <button className="knopf kl-kaufen" disabled={fehlt > 0} onClick={() => { const f = spielKaufen(h.id, h.preis!); setMeldung(f); if (!f) aussehenSetzen({ [feld]: h.id }); }}>{fehlt > 0 ? `noch ${fehlt} ✦` : `${h.preis} ✦`}</button>}
              </li>
            );
          }}
        </MehrListe>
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
      <MehrListe className="sammelbuch" eintraege={[...alle.filter((p) => sp.sammelbuch[p.id]), ...alle.filter((p) => !sp.sammelbuch[p.id])]} grenze={12}>
        {(p) => {
          const e = sp.sammelbuch[p.id];
          const wo = p.region ? REGION[p.region] ?? p.region : p.ort ? WO[p.ort] ?? "" : p.spezial ? "Haltestellen-Spezialität" : "";
          return <li key={p.id} className={e ? "da" : ""} title={e ? `${p.name} – aus ${e.halt}` : `${p.name} – ${wo}`}>
            <span aria-hidden>{e ? p.symbol : "?"}</span><span className="klein">{e ? p.name : wo}</span></li>;
        }}
      </MehrListe>
    </>
  );
}

/** Lieblingsfarben (0061): auf dem Gerät, höchstens 8, neueste zuerst. */
const FAV_KEY = "radar.farbfavoriten";
const HEX6 = /^#[0-9a-f]{6}$/i;
function favLesen(): string[] { try { const x = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]"); return Array.isArray(x) ? x.filter((c): c is string => typeof c === "string" && HEX6.test(c)).slice(0, 8) : []; } catch { return []; } }
function favSchreiben(l: string[]) { try { localStorage.setItem(FAV_KEY, JSON.stringify(l.slice(0, 8))); } catch { /* ohne Speicher nur für diese Sitzung */ } }

interface Farbteil { id: string; label: string; palette: readonly string[]; aktuell: string; istGewaehlt: (c: string, i: number) => boolean; eigen: boolean; waehle: (i: number) => void; setzeEigen: (hex: string) => void; keine?: { an: boolean; setzen: () => void } }

/** Ein Farbbereich für mehrere Teile: Teil wählen, dann genau eine Farbzeile (Standardfarben + 🎨).
 * 🎨 öffnet darunter Farbwähler und Lieblingsfarben – so bleibt es bei einer Zeile, solange man keine eigene Farbe sucht. */
function FarbBereich({ teile }: { teile: Farbteil[] }) {
  const [wahl, setWahl] = useState(teile[0]?.id ?? "");
  const [favs, setFavs] = useState<string[]>(favLesen);
  const [eigenOffen, setEigenOffen] = useState(false);
  const [bearbeiten, setBearbeiten] = useState(false);
  const t = teile.find((x) => x.id === wahl) ?? teile[0];
  if (!t) return null;
  const merken = (hex: string) => { if (!HEX6.test(hex)) return; const l = [hex.toLowerCase(), ...favs.filter((c) => c !== hex.toLowerCase())].slice(0, 8); setFavs(l); favSchreiben(l); };
  const entfernen = (hex: string) => { const l = favs.filter((c) => c !== hex); setFavs(l); favSchreiben(l); if (!l.length) setBearbeiten(false); };
  const aktuell = t.aktuell.toLowerCase();
  return (
    <div className="ed-zeile ed-farbbereich">
      <span className="ed-label">Farbe</span>
      <div className="ed-chips" role="tablist" aria-label="Welches Teil färben">
        {teile.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === t.id} className="ed-chip ed-teil" onClick={() => { setWahl(x.id); setBearbeiten(false); }}>
            <span className="ed-punkt" style={{ background: x.keine?.an ? "transparent" : x.aktuell }} aria-hidden />{x.label}
          </button>
        ))}
      </div>
      <div className="ed-farbzeile" role="radiogroup" aria-label={`${t.label}: Farbe`}>
        {t.keine && <button role="radio" aria-checked={t.keine.an} className="ed-farbe ed-keine" aria-label={`${t.label}: keine`} onClick={t.keine.setzen}>✕</button>}
        {t.palette.map((c, i) => <button key={c} role="radio" aria-checked={!t.keine?.an && t.istGewaehlt(c, i)} aria-label={`${t.label} ${i + 1}`} className="ed-farbe" style={{ background: c }} onClick={() => t.waehle(i)} />)}
        <button className={`ed-farbe ed-rad${t.eigen ? " an" : ""}`} aria-expanded={eigenOffen} aria-label={`${t.label}: eigene Farbe und Lieblingsfarben`}
          style={t.eigen ? { background: t.aktuell } : undefined} onClick={() => { setEigenOffen(!eigenOffen); setBearbeiten(false); }}>{t.eigen ? "" : "🎨"}</button>
      </div>
      {eigenOffen && (
        <div className="ed-eigen">
          <label className="knopf ed-waehler">
            <span className="ed-punkt" style={{ background: t.aktuell }} aria-hidden />Farbe wählen
            <input type="color" value={HEX6.test(t.aktuell) ? t.aktuell : "#888888"} onChange={(e) => t.setzeEigen(e.target.value)} onBlur={(e) => { if (t.eigen) merken(e.target.value); }} />
          </label>
          {t.eigen && !favs.includes(aktuell) && <button className="knopf" onClick={() => merken(t.aktuell)}>☆ Merken</button>}
          {favs.length > 0 && (
            <div className="ed-favs" role="radiogroup" aria-label="Lieblingsfarben">
              <span className="klein">Lieblingsfarben</span>
              <div className="ed-favzeile">
                {favs.map((c) => bearbeiten
                  ? <button key={c} className="ed-farbe ed-fav-weg" style={{ background: c }} aria-label={`Lieblingsfarbe ${c} entfernen`} onClick={() => entfernen(c)}>✕</button>
                  : <button key={c} role="radio" aria-checked={t.eigen && aktuell === c} className="ed-farbe" style={{ background: c }} aria-label={`Lieblingsfarbe ${c}`} onClick={() => t.setzeEigen(c)} />)}
                <button className="knopf ed-fav-bearbeiten" aria-pressed={bearbeiten} onClick={() => setBearbeiten(!bearbeiten)}>{bearbeiten ? "Fertig" : "Bearbeiten"}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type EditorReiter = "aussehen" | "kleidung" | "inventar";
type EditorVariante = "reiter" | "alles";
const VARIANTE_KEY = "radar.editor.variante";
function varianteLesen(): EditorVariante { try { return localStorage.getItem(VARIANTE_KEY) === "alles" ? "alles" : "reiter"; } catch { return "reiter"; } }

const BLICKE: readonly Blick[] = ["vorne", "rechts", "hinten", "links"];
const BLICK_NAME = { vorne: "Vorderansicht", rechts: "Profil rechts", hinten: "Rückenansicht", links: "Profil links" };

/** Rückfrage vor einem Vorschlag (0067): aktuelles Aussehen zuerst als Outfit sichern? */
function WechselFrage({ name, onSpeichern, onOhne, onAbbrechen }: { name: string; onSpeichern: () => void; onOhne: () => void; onAbbrechen: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} className="outfits-dialog" aria-labelledby="wechsel-titel" onCancel={(e) => { e.preventDefault(); onAbbrechen(); }}>
      <h2 id="wechsel-titel">Aktuelles Aussehen speichern?</h2>
      <p>„{name}“ ersetzt dein jetziges Aussehen. Wir empfehlen, es vorher als Outfit zu speichern – dann kannst du jederzeit zurück.</p>
      <div className="outfits-aktionen">
        <button type="button" className="knopf" onClick={onAbbrechen}>Abbrechen</button>
        <button type="button" className="knopf" onClick={onOhne}>Ohne Speichern</button>
        <button type="button" className="primaer" autoFocus onClick={onSpeichern}>Ja, speichern</button>
      </div>
    </dialog>
  );
}

function Editor({ onFertig }: { onFertig: () => void }) {
  const a = useAussehen();
  const sp = useSpiel();
  const s = (t: Partial<Aussehen>) => aussehenSetzen(t);
  const [blickIndex, setBlickIndex] = useState(0);
  const blick = BLICKE[blickIndex]!;
  const [laufVorschau, setLaufVorschau] = useState(false);
  const [outfits, setOutfits] = useState(false);
  // 0067: Vor einem Vorschlag/Zufall fragen, ob das aktuelle Aussehen als Outfit gespeichert werden soll
  const [wechsel, setWechsel] = useState<{ name: string; anwenden: () => void } | null>(null);
  const [speichernDann, setSpeichernDann] = useState<(() => void) | null>(null);
  const [kompakt, setKompakt] = useState(false);
  const vorschauRef = useRef<HTMLDivElement>(null);
  const { stand } = useKonto();
  const outfitKnopf = useRef<HTMLButtonElement>(null);
  const konto = stand?.konto?.email ?? "";
  useEffect(() => { setOutfits(false); }, [konto]);
  const ansicht = blick === "vorne" || blick === "hinten" ? blick : "seite";
  const mitKonto = Boolean(konto) && !testmodusAktiv();
  const wechseln = (name: string, anwenden: () => void) => { if (mitKonto) setWechsel({ name, anwenden }); else anwenden(); };
  // Beim Scrollen die Vorschau verkleinern (Figur bleibt sichtbar, darunter ist mehr Platz)
  useEffect(() => {
    const el = vorschauRef.current;
    let p: HTMLElement | null = el?.parentElement ?? null;
    while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
    const ziel: HTMLElement | Window = p ?? window;
    // Hysterese gegen Flackern (0067): Das Verkleinern verkürzt die Seite um die Höhendifferenz der Vorschau. Mit einer
    // einzigen Schwelle fiel die Scrollposition danach wieder darunter -> groß -> klein … (schnelles Springen, Schwindel).
    // Klein erst ab 140 px und nur bei genug Scrollweg, wieder groß erst ganz oben.
    const pruefen = () => {
      const e = ziel === window ? document.documentElement : ziel as HTMLElement;
      const oben = e.scrollTop;
      const weg = e.scrollHeight - e.clientHeight;
      setKompakt((k) => (k ? oben > 16 : oben > 140 && weg > 320));
    };
    ziel.addEventListener("scroll", pruefen, { passive: true });
    return () => ziel.removeEventListener("scroll", pruefen);
  }, []);
  const vorschau = useMemo(() => ({ __html: figurSvg(a, 96, ansicht) }), [a, ansicht]);
  const [reiter, setReiter] = useState<EditorReiter>("aussehen");
  const [variante, setVariante] = useState<EditorVariante>(varianteLesen);
  const varianteSetzen = (v: EditorVariante) => { setVariante(v); try { localStorage.setItem(VARIANTE_KEY, v); } catch { /* egal */ } };
  const teil = (feld: Farbfeld, label: string, palette: readonly string[], index: number, key: keyof Aussehen): Farbteil => ({
    id: feld, label, palette, aktuell: farbe(a, feld), eigen: Boolean(a.eigene?.[feld]),
    istGewaehlt: (_c, i) => !a.eigene?.[feld] && index === i,
    waehle: (i) => { if (a.eigene?.[feld]) eigeneFarbe(feld, null); s({ [key]: i } as Partial<Aussehen>); },
    setzeEigen: (hex) => eigeneFarbe(feld, hex),
  });
  const spezial = Object.hasOwn(SPEZIAL_FRISUREN, a.frisur);
  const teileAussehen: Farbteil[] = [
    teil("haut", "Haut", HAUT, a.haut, "haut"),
    teil("haar", "Haare", HAARFARBE, a.haarfarbe, "haarfarbe"),
    ...(spezial ? [{
      id: "spitzen", label: "Spitzen", palette: HAARFARBE, aktuell: a.spitzen ?? "#e2b25a", eigen: Boolean(a.spitzen && !(HAARFARBE as readonly string[]).includes(a.spitzen)),
      istGewaehlt: (c: string) => a.spitzen === c, waehle: (i: number) => s({ spitzen: HAARFARBE[i]! }), setzeEigen: (hex: string) => s({ spitzen: hex }),
      keine: { an: !a.spitzen, setzen: () => s({ spitzen: null }) },
    }] : []),
  ];
  const teileKleidung: Farbteil[] = [
    ...(a.kopf !== "keins" ? [teil("kopf", "Kopf", AKZENT, a.kopffarbe, "kopffarbe")] : []),
    teil("oberteil", "Oberteil", STOFF, a.oberteil, "oberteil"),
    ...(a.unten !== "kleid" ? [teil("unten", "Unten", STOFF, a.untenfarbe, "untenfarbe")] : []),
    ...(a.schal ? [teil("schal", "Schal", AKZENT, a.schalfarbe, "schalfarbe")] : []),
  ];
  const extras = useExtras();
  const eigeneFrisuren = (Object.keys(SPEZIAL_FRISUREN) as SpezialFrisur[]).filter((id) => sp.gekauft[id] || sp.andenken[id] || extras.has(id));
  const aussehen = (
    <>
      <Chips label="Frisur" werte={FRISUREN} wert={a.frisur as (typeof FRISUREN)[number]} onWahl={(v) => s({ frisur: v })} />
      <div className="ed-zeile"><span className="ed-label">Friseur-Frisuren ✂️</span>
        {eigeneFrisuren.length ? <div className="ed-chips" role="radiogroup" aria-label="Friseur-Frisuren">
          {eigeneFrisuren.map((id) => <button key={id} role="radio" aria-checked={a.frisur === id} className="ed-chip" onClick={() => s({ frisur: id })}>{SPEZIAL_FRISUREN[id].name} <span className="klein">· {SPEZIAL_FRISUREN[id].stadt}</span></button>)}
        </div> : <span className="klein">Gibt es beim Friseur – jede Stadt hat ihre eigene. Baue einen Friseur in deinem Kiez oder besuche Kieze mit Friseur.</span>}
      </div>
      <Chips label="Bart" werte={BART} wert={a.bart} onWahl={(v) => s({ bart: v })} />
      <FarbBereich key={`a-${teileAussehen.length}`} teile={teileAussehen} />
    </>
  );
  const kleidung = (
    <>
      <Chips label="Kopf" werte={KOPF} wert={a.kopf} onWahl={(v) => s({ kopf: v })} />
      <Chips label="Unten" werte={UNTEN} wert={a.unten} onWahl={(v) => s({ unten: v })} />
      <div className="ed-zeile"><span className="ed-label">Extras</span>
        <div className="ed-chips">
          <Schalter label="Schal" an={a.schal} onChange={(b) => s({ schal: b })} />
          <Schalter label="Brille" an={a.brille} onChange={(b) => s({ brille: b })} />
          <Schalter label="Ohrringe" an={a.ohrringe} onChange={(b) => s({ ohrringe: b })} />
          {sp.andenken.schal && <Schalter label="Fanschal" an={a.schal && a.schalMuster === "fan"} onChange={(b) => s(b ? { schal: true, schalMuster: "fan" } : { schalMuster: "uni" })} />}
        </div>
      </div>
      <Chips label="Anstecker" werte={ANSTECKER} wert={a.anstecker} onWahl={(v) => s({ anstecker: v })} />
      <FarbBereich key={`k-${teileKleidung.length}`} teile={teileKleidung} />
    </>
  );
  return (
    <section className="editor" aria-label="Figur gestalten">
      <button className="zurueck" onClick={onFertig}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      <div className={`ed-vorschau${kompakt ? " kompakt" : ""}`} ref={vorschauRef}>
        <div className="ed-vorschau-knoepfe">
          <button type="button" className="knopf ed-klein ed-laufprobe" aria-pressed={laufVorschau} onClick={() => setLaufVorschau((v) => !v)}>Laufprobe</button>
          {!testmodusAktiv() && <button type="button" className="knopf ed-klein" ref={outfitKnopf} aria-haspopup="dialog" onClick={() => setOutfits(true)}>Outfits</button>}
        </div>
        <div className="ed-buehne">
          <button type="button" className="ed-dreh" aria-label="Figur nach links drehen" onClick={() => setBlickIndex((i) => (i + BLICKE.length - 1) % BLICKE.length)}>
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M19 15 A7 7 0 0 0 5 15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/><path d="M1.8 11.6 L5 16 L8.4 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <div className={`figur ed-figur${blick === "links" ? " f-blick-links" : ""}${laufVorschau ? " fz-laufen" : ""}`}
            role="img" aria-label={`Deine Figur · ${BLICK_NAME[blick]}`} dangerouslySetInnerHTML={vorschau} />
          <button type="button" className="ed-dreh" aria-label="Figur nach rechts drehen" onClick={() => setBlickIndex((i) => (i + 1) % BLICKE.length)}>
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M5 15 A7 7 0 0 1 19 15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/><path d="M22.2 11.6 L19 16 L15.6 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
        </div>
        <span className="klein ed-blick" aria-live="polite">360° · {BLICK_NAME[blick]}</span>
        {a.spitzname && !kompakt && <span className="ed-name">{a.spitzname}</span>}
      </div>
      {outfits && <OutfitsDialog key={konto} konto={Boolean(konto)} schliessen={() => { setOutfits(false); requestAnimationFrame(() => outfitKnopf.current?.focus()); }} />}
      {speichernDann && <OutfitsDialog key={`neu-${konto}`} konto={Boolean(konto)} start="neu" nachSpeichern={speichernDann} schliessen={() => setSpeichernDann(null)} />}
      {wechsel && <WechselFrage name={wechsel.name} onSpeichern={() => { const w = wechsel; setWechsel(null); setSpeichernDann(() => w.anwenden); }}
        onOhne={() => { wechsel.anwenden(); setWechsel(null); }} onAbbrechen={() => setWechsel(null)} />}
      <Spitzname />
      <div className="ed-chips ed-vorschlaege">
        {Object.entries(VORSCHLAEGE).map(([n, v]) => <button key={n} className="knopf" onClick={() => wechseln(n, () => s({ ...v, hut: null, eigene: { haut: a.eigene?.haut, haar: a.eigene?.haar } }))}>{n}</button>)}
        <button className="knopf" onClick={() => wechseln("Zufall", () => aussehenSetzen(zufallsAussehen()))}>🎲 Zufall</button>
      </div>
      <div className="ed-ansicht">
        <span className="klein">Ansicht</span>
        <div className="ed-chips" role="radiogroup" aria-label="Ansicht des Editors">
          <button role="radio" aria-checked={variante === "reiter"} className="ed-chip" onClick={() => varianteSetzen("reiter")}>Reiter</button>
          <button role="radio" aria-checked={variante === "alles"} className="ed-chip" onClick={() => varianteSetzen("alles")}>Alles auf einer Seite</button>
        </div>
      </div>
      {variante === "reiter" ? (
        <>
          <div className="ed-reiter" role="tablist" aria-label="Bereich">
            {([["aussehen", "🙂 Aussehen"], ["kleidung", "👕 Kleidung"], ["inventar", "🎩 Garderobe"]] as const).map(([id, n]) =>
              <button key={id} role="tab" aria-selected={reiter === id} className="ed-reiter-knopf" onClick={() => setReiter(id)}>{n}</button>)}
          </div>
          {reiter === "aussehen" ? aussehen : reiter === "kleidung" ? kleidung : <Inventar />}
        </>
      ) : (
        <>
          <h3 className="pr-titel">Aussehen</h3>{aussehen}
          <h3 className="pr-titel">Kleidung</h3>{kleidung}
          <h3 className="pr-titel">Garderobe</h3><Inventar />
        </>
      )}
      <p className="klein">Alles ist frei kombinierbar. Die Figur erscheint auf der Karte an deiner Position.</p>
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
  const [laden, setLaden] = useState(false);
  const hinweise = useRadarHinweise();
  const extrasMein = useExtras();
  const ladenPunkt = ungesehen(extrasMein, useGesehen()) > 0;
  if (editor) return <Editor onFertig={() => setEditor(false)} />;
  if (laden) return <LadenAnsicht onZurueck={() => setLaden(false)} onKiez={() => { setLaden(false); setKiez(true); }} onEditor={() => { setLaden(false); setEditor(true); }} />;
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
            <button className="knopf" onClick={() => setLaden(true)}>🛍️ Laden{ladenPunkt && <span className="laden-punkt" aria-label="Neues im Laden" />}</button>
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
      <MehrListe className="pr-auszeichnungen" grenze={5} eintraege={[...MEILENSTEINE].sort((x, y) =>
        Number(Boolean(sp.auszeichnungen[y.id])) - Number(Boolean(sp.auszeichnungen[x.id])) || meilensteinWert(sp, y.id) / y.ziel - meilensteinWert(sp, x.id) / x.ziel)}>
        {(m) => {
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
        }}
      </MehrListe>
      <Sammelbuch />
      <h3 className="pr-titel">Stempelheft</h3>
      <p className="klein">{linien.length} Linien · {halte.length} Stationen – gesammelt mit begleiteten Fahrten.</p>
      {linien.length > 0 ? <MehrListe als="div" className="pr-linien" eintraege={linien} grenze={20}>{(l) => <span key={`${l.vm}|${l.linie}|${l.betreiber}`} title={l.betreiber}><LinienMarke vm={l.vm} linie={l.linie} /></span>}</MehrListe>
        : <p className="leer">Noch leer – starte eine Begleitung und steig ein. Jede neue Linie bringt {15} Funken.</p>}
      {halte.length > 0 && (
        <MehrListe className="pr-halte" eintraege={halte} grenze={10}>{([k, h]) => <li key={k}><span className="pr-stempel" style={{ borderColor: h.farbe ?? "var(--akzent)" }}>✦</span>{h.name}</li>}</MehrListe>
      )}
      {sp.verlauf.length > 0 && (
        <>
          <h3 className="pr-titel">Zuletzt verdient</h3>
          <MehrListe className="pr-verlauf" eintraege={[...sp.verlauf].reverse().slice(0, 30)} grenze={5}>{(v, i) => <li key={i}>{v.plus ? <strong>+{v.plus}</strong> : null} {v.grund}</li>}</MehrListe>
        </>
      )}
      <p className="klein einst-hinweis">Funken gibt es nur, wenn GPS bestätigt, dass du wirklich mitfährst – und „Pünktlich“ zählt genauso viel wie „Verspätet“. {spielSyncText()}</p>
    </section>
  );
}
