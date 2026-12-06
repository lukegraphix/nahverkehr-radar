/**
 * „Mein Kiez“ (G2, 0023): Heimathalte wählen, Kiez mit Funken ausbauen, Figur macht zu Hause Sport.
 * Bedienung nur über Knöpfe (kein Ziehen). Funken gibt es nur fürs Mitfahren, nie für Geld.
 */
import { useFreunde } from "./freunde.ts";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Ort } from "@radar/contracts";
import { nearby, orte, umgebungLesen } from "./api.ts";
import { testmodusAktiv } from "./testmodus.ts";
import { npcBesucherHeute, oeffentlichesSortiment, ortsMerkmale, PRODUKT_NACH_ID } from "./kiezBesuch.ts";
import { ANTENNEN, fundStufe, imLaden, KIEZ, kiezSzene, ORTSCHAFTEN, type Ortschaft, platzWahl, postenVon, sportArten, standStufe, WAHL_PLAETZE, WARE_NACH_ID, type Ware } from "./kiez.ts";
import { aktiv, heimatAendern, heimatAendernMitKonto, heimatStand, aktiverHeimat, heimatAktivSetzen, heimatListe, heimatUmgebungSetzen, heimatVerkehrSetzen, istAenderung, naechsteAenderung, PLAETZE, PLATZ_NAME, TEMP_MAX_TAGE, useHeimat, type HeimatHalt, type Platz } from "./heimat.ts";
import { aktiveStaerkungen, tagKey, ortWaehlen, platzieren, spielEreignis, spielKaufen, spielstand, useSpiel } from "./spiel.ts";
import { ANTENNE, funkenJeFund, funkenJe20Halte, MAX_FUNDSTUFE, GENIESSEN, KIEZ_PLAETZE, friseurFrisur, einkommenDetails, fundRadius, kasse, saisonsAm, SAISONS, sortiment, WOHLFUEHL_MAX, type KiezKontext } from "./wirtschaft.ts";
import { bekanntSeit } from "./kiezBekannt.ts";
import { KiezBuehne, type BuehnenBesucher } from "./KiezBuehne.tsx";
import { kiezAbholen, kiezIch } from "./api.ts";
import { useKiezOffen } from "./kiezBesuch.ts";
import { useKonto } from "./konto.ts";
import { KiezBesucheBereich } from "./KiezBesuchAnsicht.tsx";
import { kartenZeigen } from "./kartenfokus.ts";
import { UiSymbol } from "./symbole.tsx";

/** Vorschau eines Teils: Ausschnitt auf das Teil selbst zuschneiden. */
function Vorschau({ svg }: { svg: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    try { const b = (el.firstElementChild as SVGGElement).getBBox(); const p = 4; el.setAttribute("viewBox", `${b.x - p} ${b.y - p} ${b.width + 2 * p} ${b.height + 2 * p}`); } catch { /* jsdom */ }
  }, [svg]);
  return <svg ref={ref} viewBox="0 0 360 200" className="kl-vorschau" aria-hidden dangerouslySetInnerHTML={{ __html: `<g>${svg}</g>` }} />;
}

const tagIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function HaltWahl({ platz, onFertig }: { platz: Platz; onFertig: () => void }) {
  const [text, setText] = useState("");
  const [liste, setListe] = useState<Ort[]>([]);
  const [bis, setBis] = useState(() => tagIso(new Date(Date.now() + 7 * 86_400_000)));
  const [fehler, setFehler] = useState<string | null>(null);
  const [gewaehlt, setGewaehlt] = useState<Ort | null>(null);
  const [speichert, setSpeichert] = useState(false);
  const { stand: konto } = useKonto();
  useEffect(() => {
    if (text.trim().length < 2) { setListe([]); return; }
    const ac = new AbortController();
    const t = setTimeout(() => { orte(text.trim(), null, ac.signal).then((d) => setListe(d.orte.filter((o) => o.typ === "halt").slice(0, 6))).catch(() => {}); }, 250);
    return () => { clearTimeout(t); ac.abort(); };
  }, [text]);
  return (
    <div className="hw-wahl">
      <label className="klein" htmlFor={`hw-${platz}`}>Haltestelle suchen (keine Adresse – aus Datenschutzgründen)</label>
      <input id={`hw-${platz}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Hauptbahnhof" autoComplete="off" autoFocus />
      {platz === "temp" && (
        <label className="hw-bis klein">Gilt bis
          <input type="date" value={bis} min={tagIso(new Date())} max={tagIso(new Date(Date.now() + TEMP_MAX_TAGE * 86_400_000))} onChange={(e) => setBis(e.target.value)} />
        </label>
      )}
      {fehler && <p className="klein warn" role="alert">{fehler}</p>}
      <ul className="hw-liste">
        {liste.map((o, i) => (
          <li key={`${o.name}-${i}`}><button className="knopf" aria-pressed={gewaehlt === o} onClick={() => { setGewaehlt(o); setFehler(null); }}>{o.name}{o.zusatz && <span className="klein"> · {o.zusatz}</span>}</button></li>
        ))}
      </ul>
      {gewaehlt && (
        <div className="hw-bestaetigen" role="alertdialog" aria-label="Heimathalt festlegen">
          <strong>{gewaehlt.name} als {PLATZ_NAME[platz]} festlegen?</strong>
          <span className="klein">{istAenderung(heimatStand(), platz)
            ? "Das ist eine Änderung: Danach kannst du deine Heimathalte erst in 30 Tagen wieder ändern."
            : "Wähle mit Bedacht: Das erste Festlegen ist frei – danach lassen sich Heimathalte nur einmal im Monat ändern (auch Entfernen und neu Wählen zählt)."}</span>
          <span className="fr-knoepfe">
            <button className="knopf kl-kaufen" disabled={speichert} onClick={async () => {
              setSpeichert(true);
              const f = await heimatAendernMitKonto(platz, { name: gewaehlt.name, zusatz: gewaehlt.zusatz, lat: gewaehlt.lat, lon: gewaehlt.lon, ...(platz === "temp" ? { bis } : {}) }, Boolean(konto?.angemeldet));
              setSpeichert(false);
              if (f) setFehler(f); else onFertig();
            }}>{speichert ? "Speichert …" : "Ja, festlegen"}</button>
            <button className="knopf" onClick={() => setGewaehlt(null)}>Andere wählen</button>
          </span>
        </div>
      )}
      <button className="link" onClick={onFertig}>Abbrechen</button>
    </div>
  );
}

function Heimathalte() {
  const h = useHeimat();
  const { stand: kontoH } = useKonto();
  const [hwFehler, setHwFehler] = useState<string | null>(null);
  const jetzt = new Date();
  const a = aktiv(h, jetzt);
  const ab = naechsteAenderung(h, jetzt);
  const [wahl, setWahl] = useState<Platz | null>(null);
  const [frage, setFrage] = useState<Platz | null>(null);
  return (
    <>
      <h3 className="pr-titel">Heimathalte</h3>
      <p className="klein">Bis zu 2 feste und 1 für unterwegs (z. B. Urlaub). Sie erscheinen als Schnellwahl bei Start und Ziel. Ändern geht einmal im Monat{ab ? ` – wieder ab ${ab.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })}` : ""}. Mit Konto kennt der Server den Ort auf etwa 5 km genau (für die Monatsregel). Name und genaue Lage gehen nur ins Konto, wenn „Mein Radar mit Konto sichern“ an ist – dann bekommt sie auch dein nächstes Gerät.</p>
      {hwFehler && <p className="klein warn" role="alert">{hwFehler}</p>}
      <ul className="hw-plaetze">
        {PLAETZE.map((p) => {
          const halt = a[p];
          const gesperrt = istAenderung(h, p) && Boolean(ab);
          return (
            <li key={p} className="hw-platz">
              <span className="hw-symbol" aria-hidden>{p === "temp" ? "🧳" : "🏠"}</span>
              <div className="hw-text">
                <span className="klein">{PLATZ_NAME[p]}</span>
                {halt ? <button className="link hw-name" onClick={() => kartenZeigen(halt.lat, halt.lon, halt.name)}>{halt.name}{halt.bis ? <span className="klein"> · bis {new Date(`${halt.bis}T12:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}</span> : null}</button>
                  : <span className="leise">frei</span>}
              </div>
              <div className="hw-knoepfe">
                <button className="knopf" disabled={gesperrt} onClick={() => setWahl(p)} title={gesperrt ? "In den letzten 30 Tagen schon geändert" : undefined}>{halt ? "Ändern" : "Wählen"}</button>
                {halt && <button className="knopf" aria-label={`${PLATZ_NAME[p]} entfernen`} onClick={() => setFrage(p)}>✕</button>}
              </div>
              {frage === p && (
                <p className="fk-frage hw-frage">Entfernen? Ein neuer Halt an diesem Platz zählt dann als Änderung – möglich nur einmal im Monat{ab ? ` (frühestens ab ${ab.toLocaleDateString("de-DE", { day: "numeric", month: "long" })})` : ""}.
                  <button className="knopf warn" onClick={async () => { const f = await heimatAendernMitKonto(p, null, Boolean(kontoH?.angemeldet)); setFrage(null); if (f) setHwFehler(f); }}>Entfernen</button>
                  <button className="knopf" onClick={() => setFrage(null)}>Behalten</button></p>
              )}
              {wahl === p && <HaltWahl platz={p} onFertig={() => setWahl(null)} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

const heimatPlatz = (h: ReturnType<typeof useHeimat>) => aktiverHeimat(h);

const KATZE = `<svg viewBox="0 0 40 24" class="kz-katze" aria-hidden="true"><path d="M6 18 Q8 9 20 10 Q30 9 31 15 L31 20 H8 Z" fill="#1f2937"/><circle cx="32" cy="12" r="5" fill="#1f2937"/><path d="M29 8 l1 -4 l2 3 Z M34 8 l1.5 -3.5 l1 4 Z" fill="#1f2937"/><path d="M6 15 Q0 12 2 5" stroke="#1f2937" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="33.5" cy="11.5" r=".9" fill="#fde047"/><path d="M11 20 v3 M16 20 v3 M24 20 v3 M29 20 v3" stroke="#1f2937" stroke-width="2"/></svg>`;
/** Antippen im Kiez: 1–2 kleine Zufallseffekte je Teil (0028). */
function kiezAntippen(e: React.MouseEvent<HTMLDivElement>) {
  const teil = (e.target as Element).closest<SVGGElement>(".kz-teil");
  const buehne = e.currentTarget;
  const zufall = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]!;
  if (teil) {
    const id = teil.dataset.id ?? "";
    const effekt = id === "kiez.ball" ? "e-hupf" : id === "kiez.laterne" ? "e-flackern" : id === "kiez.cafe" || id === "kiez.kiosk" ? zufall(["e-gucken", "e-licht", "e-gucken"])
      : id === "kiez.depot" ? "e-licht" : "e-wackeln";
    teil.classList.remove(effekt); void teil.getBoundingClientRect(); teil.classList.add(effekt);
    setTimeout(() => teil.classList.remove(effekt), effekt === "e-gucken" ? 2600 : 1900);
  }
  if (Math.random() < 0.25 && !buehne.querySelector(".kz-katze")) {
    buehne.insertAdjacentHTML("beforeend", KATZE);
    setTimeout(() => buehne.querySelector(".kz-katze")?.remove(), 2800);
  }
}

const MERKMAL: Record<string, string> = { kino: "🎬 Kino", stadion: "🏟️ Stadion", hochschule: "🎓 Hochschule", theater: "🎭 Theater", markt: "🧺 Markt", badestelle: "🏖️ Badestelle", zoo: "🦁 Zoo", freizeitpark: "🎢 Freizeitpark", sehenswuerdigkeit: "🏛️ Sehenswürdigkeit" };

/** Umgebung des Heimathalts (OSM) einmal pro Woche laden. */
function useUmgebung(hp: { platz: Platz; halt: HeimatHalt } | null) {
  useEffect(() => {
    if (!hp || (hp.halt.umgebung && Date.now() - hp.halt.umgebung.um < 7 * 86_400_000)) return;
    const ac = new AbortController();
    umgebungLesen(hp.halt.lat, hp.halt.lon, ac.signal).then((d) => heimatUmgebungSetzen(hp.platz, d.merkmale)).catch(() => {});
    return () => ac.abort();
  }, [hp?.platz, hp?.halt.name]);
}

/** Verkehr am Heimathalt einmal am Tag messen (Abfahrten der nächsten Stunde im Umkreis 200 m). */
function useVerkehr(hp: { platz: Platz; halt: HeimatHalt } | null) {
  useEffect(() => {
    if (!hp || (hp.halt.verkehr && Date.now() - hp.halt.verkehr.um < 86_400_000)) return;
    const ac = new AbortController();
    nearby(hp.halt.lat, hp.halt.lon, 200, 60, [], ac.signal).then((d) => heimatVerkehrSetzen(hp.platz, d.ereignisse.length)).catch(() => {});
    return () => ac.abort();
  }, [hp?.platz, hp?.halt.name]);
}

function LadenListe({ waren, gekauft, funken, onMeldung }: { waren: Ware[]; gekauft: Record<string, unknown>; funken: number; onMeldung: (t: string | null) => void }) {
  return (
    <ul className="kiez-laden">
      {waren.map((w) => {
        const hat = Boolean(gekauft[w.id]);
        const fehlt = (w.preis ?? 0) - funken;
        return (
          <li key={w.id} className={hat ? "gebaut" : ""}>
            {w.art === "ausruestung" ? <span className="kl-vorschau kl-symbol" aria-hidden>📡</span> : <Vorschau svg={(w.svg({ nacht: false, saisons: [], produktSymbol: "🍋", produktSymbole: ["🍋"] }) || WARE_NACH_ID.get("kiez.stand")!.svg({ nacht: false, saisons: [], produktSymbol: "🍋", produktSymbole: w.id.endsWith(".3") ? ["🍋", "🥨", "🍿"] : ["🍋", "🥨"] }))} />}
            <div className="kl-text"><strong>{w.name}{w.angebot && <span className="kl-saison"> · {SAISONS[w.angebot].name}</span>}</strong><span className="klein">{w.text}</span></div>
            {hat ? <span className="kl-fertig">✓ {w.art === "ausruestung" ? "Aktiv" : "Gebaut"}</span>
              : <button className="knopf kl-kaufen" disabled={fehlt > 0} aria-label={`${w.name} für ${w.preis} Funken ${w.art === "ausruestung" ? "kaufen" : "bauen"}`}
                  onClick={() => onMeldung(spielKaufen(w.id, w.preis!))}>
                  {fehlt > 0 ? `noch ${fehlt} ✦` : `${w.art === "ausruestung" ? "Kaufen" : "Bauen"} · ${w.preis} ✦`}</button>}
          </li>
        );
      })}
    </ul>
  );
}

export function KiezAnsicht({ onZurueck }: { onZurueck: () => void }) {
  const sp = useSpiel();
  const freundeLokal = useFreunde();
  const h = useHeimat();
  const hp = heimatPlatz(h);
  const heim = hp?.halt;
  useVerkehr(hp);
  useUmgebung(hp);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setJetzt(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const d = new Date(jetzt);
  const stunde = d.getHours();
  const nacht = stunde >= 18 || stunde < 7;
  const kontext: KiezKontext = { saisons: saisonsAm(d), ortsMerkmale: ortsMerkmale(heim), abfahrtenProStunde: heim?.verkehr?.abf ?? null, heimat: heim ?? null,
    staerkungProzent: aktiveStaerkungen(sp, jetzt).length * GENIESSEN.prozent };
  const merkmale = heim?.umgebung?.merkmale ?? [];
  const platziert = sp.platziert ?? {};
  // Auf dem Stand: was wirklich angeboten wird (Sortiment inkl. Umgebung + gewählte Handelsware), ohne Frisuren
  const standSymbole = oeffentlichesSortiment(sp, heim ?? null).map((e) => PRODUKT_NACH_ID.get(e.id)).filter((p) => p && p.art !== "frisur").map((p) => p!.symbol);
  const ortDef = ORTSCHAFTEN.find((o) => o.id === sp.ort);
  const ort: Ortschaft = ortDef && (!ortDef.meilenstein || sp.auszeichnungen[ortDef.meilenstein] || testmodusAktiv()) ? ortDef.id : "stadt";
  const ein = einkommenDetails(postenVon(sp.gekauft, kontext.saisons, platziert), kontext);
  const proTag = ein.proTag;
  const k = kasse(sp.kasse.seit, sp.letzteFahrt, proTag, jetzt);
  const stStufe = standStufe(sp.gekauft);
  const sorti = sortiment(stStufe, kontext);
  const summe = (art: string) => ein.teile.filter((t) => t.art === art).reduce((a, t) => a + t.wert, 0);
  const zahl = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 });
  const ladenSaisons = testmodusAktiv() ? (Object.keys(SAISONS) as (keyof typeof SAISONS)[]) : kontext.saisons;
  const laden = KIEZ.filter((w) => imLaden(w, sp.gekauft, ladenSaisons) || (sp.gekauft[w.id] && w.preis));
  const saisonal = laden.filter((w) => w.angebot);
  const dauerhaft = laden.filter((w) => !w.angebot);
  const antennen = ANTENNEN.filter((w) => imLaden(w, sp.gekauft, kontext.saisons) || sp.gekauft[w.id]);
  const turmFehlt = !sp.gekauft["kiez.funkturm"];
  const stufe = fundStufe(sp.gekauft);
  const gebaut = KIEZ.filter((w) => sp.gekauft[w.id] || w.preis === 0).length;
  // Besucher-Plätze in der vorderen Reihe: Grundplatz + Wohlfühlen + größerer Stand (höchstens 4)
  const besucherPlaetze = Math.min(4, 1 + Math.floor(ein.wohlfuehl / 6) + (stStufe >= 2 ? 1 : 0));
  const [serverBesucher, setServerBesucher] = useState<BuehnenBesucher[]>([]);
  // Verkäufe an Besucher (Server) – werden mit der Kasse zusammen eingesammelt (0038: nur noch ein Knopf)
  const [verkauf, setVerkauf] = useState<{ summe: number; anzahl: number } | null>(null);
  const einsammeln = async () => {
    if (k.betrag > 0) spielEreignis({ art: "einkommen", betrag: k.betrag, neuSeit: k.neuSeit });
    if (verkauf?.summe) {
      try { const r = await kiezAbholen(); spielEreignis({ art: "verkaeufe", summe: r.summe, anzahl: r.anzahl, verkauft: r.verkauft }); setVerkauf({ summe: 0, anzahl: 0 }); }
      catch { setMeldung("Verkäufe an Besucher konnten gerade nicht abgeholt werden – später nochmal."); }
    }
  };
  const { offen } = useKiezOffen();
  const { stand: konto } = useKonto();
  useEffect(() => {
    if (!offen || !konto?.angemeldet) return;
    kiezIch().then((r) => { setServerBesucher(r.besucher.map((b) => ({ name: b.name, figur: b.figur, produkt: b.produkt }))); setVerkauf(r.einnahmen); }).catch(() => {});
  }, [offen, konto?.angemeldet]);
  return (
    <section className="kiez" aria-label="Mein Kiez">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      <div className="kiez-kopf">
        <span><strong>{heim ? `Kiez am ${heim.name}` : "Mein Kiez"}</strong><span className="klein"> · {gebaut} Teile</span></span>
        <span className="pr-funken"><strong>{sp.funken}</strong> ✦</span>
      </div>
      {heimatListe(h).length > 1 && (
        <div className="ed-chips" role="radiogroup" aria-label="Heimathalt wählen">
          {heimatListe(h).map(({ platz, halt }) => (
            <button key={platz} role="radio" aria-checked={hp?.platz === platz} className="ed-chip" onClick={() => heimatAktivSetzen(platz)}>{platz === "temp" ? "🧳" : "🏠"} {halt.name}</button>
          ))}
        </div>
      )}
      <div className="ed-chips kiez-orte" role="radiogroup" aria-label="Ortschaft">
        {ORTSCHAFTEN.map((o) => {
          const frei = !o.meilenstein || Boolean(sp.auszeichnungen[o.meilenstein]) || testmodusAktiv();
          return <button key={o.id} role="radio" aria-checked={ort === o.id} className="ed-chip" disabled={!frei} title={o.text} onClick={() => ortWaehlen(o.id)}>{frei ? "" : "🔒 "}{o.name}</button>;
        })}
      </div>
      <KiezBuehne szene={kiezSzene(sp.gekauft, kontext, nacht, { platziert, ort, schicht: "hinten" })} vorne={kiezSzene(sp.gekauft, kontext, nacht, { platziert, ort, schicht: "vorne", symbole: standSymbole })} onAntippen={kiezAntippen} gekauft={sp.gekauft}
        sport={() => sportArten(spielstand().gekauft)} plaetze={besucherPlaetze}
        besucher={(() => {
          const echte = [...(sp.npcBesuche ?? []).map((b) => ({ name: b.name, figur: b.figur, produkt: b.produkt })), ...serverBesucher];
          // Kleine Runde: ist niemand da, schauen täglich wechselnde Nachbarn (NPC) vorbei – nur Optik
          const npc = sp.gekauft["kiez.stand"] && echte.length < 2 ? npcBesucherHeute(heim?.name ?? "kiez", tagKey(new Date()), 2 - echte.length)
            .map((n) => ({ ...n, produkt: sorti[0]?.id ?? "" })) : [];
          const alle = [...echte, ...npc];
          const seit = bekanntSeit(alle.map((x) => x.name ?? "").filter(Boolean));
          // Echte Freunde (0039): Partner gelten als lange vertraut (Kuss/Herz), Freunde mindestens als Umarmungs-Bekannte
          const TAG = 86_400_000, jetztMs = Date.now();
          const freund = new Map(freundeLokal.freunde.map((f) => [f.spitzname, f.beziehung]));
          return alle.map((x) => {
            const b = x.name ? freund.get(x.name) : undefined;
            const s0 = x.name ? seit[x.name] : undefined;
            const s1 = b === "partner" ? Math.min(s0 ?? jetztMs, jetztMs - 31 * TAG) : b === "freunde" ? Math.min(s0 ?? jetztMs, jetztMs - 8 * TAG) : s0;
            return { ...x, bekanntSeit: s1 };
          });
        })()} />
      <div className="kiez-kasse" role="group" aria-label="Kasse">
        <div className="kk-text">
          <strong>Kasse: {k.betrag + (verkauf?.summe ?? 0)} ✦</strong>
          <span className="klein">{proTag > 0
            ? `${zahl(proTag)} Funken am Tag${k.ruht ? " · ruht – fahr wieder mit Begleitung, dann läuft der Kiez weiter" : k.voll ? " · voll – leeren!" : ""}`
            : "Kiosk, Café, Depot, Wartehäuschen oder ein Verkaufsstand bringen Einnahmen."}</span>
          {proTag > 0 && <span className="kk-teile klein">
            {summe("gebaeude") > 0 && <span>🏠 Gebäude {zahl(summe("gebaeude"))}</span>}
            {summe("wartende") > 0 && <span>🧍 Wartende {zahl(summe("wartende"))}</span>}
            {summe("stand") > 0 && <span>🛒 Stand {zahl(summe("stand"))}</span>}
            {ein.wohlfuehl > 0 && <span>🌷 Wohlfühlen +{ein.wohlfuehl} %{ein.wohlfuehl >= WOHLFUEHL_MAX ? " (max)" : ""}</span>}
            {(kontext.staerkungProzent ?? 0) > 0 && <span>😋 Gestärkt +{kontext.staerkungProzent} %</span>}
          </span>}
          {offen && verkauf && <span className="klein">🛍️ Verkäufe an Besucher: {verkauf.anzahl ? `${verkauf.anzahl} · ${verkauf.summe} ✦` : "keine neuen"} (höchstens 40 ✦ am Tag)</span>}
          {sorti.length > 0 && <span className="klein">Im Sortiment: {sorti.map((p) => `${p.symbol} ${p.name}`).join(" · ")}</span>}
          {heim && <span className="klein">{merkmale.length ? `In der Nähe: ${merkmale.slice(0, 4).map((m) => `${MERKMAL[m.art] ?? m.art}${m.name ? ` (${m.name})` : ""}`).join(" · ")}${stStufe < 3 ? " – die Markthalle verkauft passende Ware" : ""}` : "In der Nähe: keine Kinos, Stadien, Unis o. ä. bekannt"}</span>}
        </div>
        <button className="knopf kl-kaufen" disabled={k.betrag <= 0 && !verkauf?.summe} onClick={() => void einsammeln()}>Einsammeln</button>
      </div>
      {meldung && <p className="klein warn" role="status">{meldung}</p>}
      {saisonal.length > 0 && <>
        <h3 className="pr-titel">Nur jetzt: {kontext.saisons.filter((x) => SAISONS[x].fest).map((x) => SAISONS[x].name).join(" · ")}</h3>
        <LadenListe waren={saisonal} gekauft={sp.gekauft} funken={sp.funken} onMeldung={setMeldung} />
      </>}
      {WAHL_PLAETZE.filter((pl) => KIEZ.filter((w) => w.platz === pl && sp.gekauft[w.id]).length > 1).map((pl) => (
        <div key={pl} className="kiez-platzwahl">
          <span className="klein">Auf dem Platz „{KIEZ_PLAETZE.find((x) => x.id === pl)?.name ?? pl}“ steht:</span>
          <div className="ed-chips" role="radiogroup">
            {KIEZ.filter((w) => w.platz === pl && sp.gekauft[w.id]).map((w) => (
              <button key={w.id} role="radio" aria-checked={platzWahl(pl, sp.gekauft, platziert) === w.id} className="ed-chip" onClick={() => platzieren(pl, w.id)}>{w.name}</button>
            ))}
          </div>
          <span className="klein">Die anderen Gebäude bleiben in deinem Kiez-Inventar und können jederzeit zurück.</span>
        </div>
      ))}
      {platzWahl("eck", sp.gekauft, platziert) === "kiez.friseur" && (() => {
        const fr = friseurFrisur(heim);
        const hat = Boolean(sp.gekauft[fr.id] || sp.andenken[fr.id]);
        return (
          <div className="kiez-kasse">
            <div className="kk-text"><strong>✂️ Dein Friseur</strong><span className="klein">Schneidet hier die {fr.name.replace("Frisur ", "")}. Besucher können sie bei dir kaufen; andere Städte haben andere Frisuren.</span></div>
            {hat ? <span className="kl-fertig">✓ Hast du</span>
              : <button className="knopf kl-kaufen" disabled={sp.funken < fr.preis} onClick={() => setMeldung(spielKaufen(fr.id, fr.preis))}>Schneiden · {fr.preis} ✦</button>}
          </div>
        );
      })()}
      <h3 className="pr-titel">Bauen</h3>
      <LadenListe waren={dauerhaft} gekauft={sp.gekauft} funken={sp.funken} onMeldung={setMeldung} />
      <h3 className="pr-titel">Funkturm</h3>
      <p className="klein">Unterwegs liegen an etwa jedem dritten Halt Funken, bis 700 m neben der Strecke. Gefunden werden sie nur in begleiteten Fahrten, höchstens {ANTENNE.maxFundeJeTag} am Tag.
        {" "}Ohne Turm sucht nur dein Handy im Nahbereich. Der <strong>Funkturm</strong> verdoppelt das und gibt deiner Figur den <strong>Rucksack mit Antenne</strong>; jeder Ausbau vergrößert den Umkreis und macht Funde wertvoller – erst sanft, später deutlich.
        {" "}Krumme Werte wie 2,5 ✦ heißen: jeder zweite Fund bringt 3 statt 2.</p>
      <div className="funkturm-stufen" role="list" aria-label="Funkturm-Stufen">
        {Array.from({ length: MAX_FUNDSTUFE + 1 }, (_, st) => {
          const wert = funkenJe20Halte(st), max = funkenJe20Halte(MAX_FUNDSTUFE);
          const name = st === 0 ? "ohne Turm" : st === 1 ? "Funkturm" : `Ausbau ${st - 1}`;
          const zustand = st === stufe ? "aktuell" : st < stufe ? "erreicht" : "offen";
          const preis = st === 1 ? 80 : st > 1 ? ANTENNE.preis[st - 1] : 0;
          return (
            <div key={st} role="listitem" className={`ft-stufe ${zustand}`} aria-current={st === stufe ? "step" : undefined}>
              <span className="ft-name">{name}{st === stufe ? " · du" : ""}</span>
              <span className="ft-balken" aria-hidden><span style={{ width: `${Math.max(6, (wert / max) * 100)}%` }} /></span>
              <span className="ft-werte klein">{fundRadius(st)} m · {String(funkenJeFund(st)).replace(".", ",")} ✦/Fund · <strong>≈ {Math.round(wert)} ✦</strong> je 20 Halte{zustand === "offen" && preis ? ` · ${preis} ✦` : ""}</span>
            </div>
          );
        })}
      </div>
      {turmFehlt && <p className="klein">Den Funkturm baust du oben unter „Bauen“, danach erscheinen hier die Ausbaustufen.</p>}
      <LadenListe waren={antennen} gekauft={sp.gekauft} funken={sp.funken} onMeldung={setMeldung} />
      <KiezBesucheBereich />
      <Heimathalte />
      <p className="klein einst-hinweis">Funken verdienst du mit begleiteten Fahrten und ehrlichen Antworten – man kann sie nicht kaufen. Der Kiez verdient nur dazu, solange du in den letzten 7 Tagen mitgefahren bist. Besondere Stücke gibt es nur als Auszeichnung.</p>
    </section>
  );
}
