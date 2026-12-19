/**
 * „Mein Kiez“ (G2): Heimathalte wählen, Kiez mit Funken ausbauen, Figur macht zu Hause Sport.
 * Bedienung nur über Knöpfe (kein Ziehen). Funken gibt es nur fürs Mitfahren, nie für Geld.
 */
import { useFreunde } from "./freunde.ts";
import { aktion } from "./kollektionenSpiel.ts";
import { useEffect, useRef, useState } from "react";
import type { Ort } from "@radar/contracts";
import { nearby, orte, stadtVon, umgebungLesen } from "./api.ts";
import { aktiverKiez, fundPunkte, kiezFortschritt, kiezListe, kiezSicht, naechsterKiez, stadtFrei, teilSchluessel, type KiezEintrag, type KiezId } from "./kieze.ts";
import { testmodusAktiv } from "./testmodus.ts";
import { npcBesucherHeute, oeffentlichesSortiment, ortsMerkmale, PRODUKT_NACH_ID } from "./kiezBesuch.ts";
import { ANTENNEN, ausblendbar, fundStufe, imLaden, KIEZ, kiezSzene, ORTSCHAFTEN, ortFrei, type Ortschaft, platzWahl, postenVon, sportArten, standStufe, WAHL_PLAETZE, WARE_NACH_ID, type Ware } from "./kiez.ts";
import { hatExtra, useExtras } from "./extras.ts";
import { aktiv, heimatAendern, heimatAendernMitKonto, heimatStand, aktiverHeimat, heimatAktivSetzen, heimatListe, heimatUmgebungSetzen, heimatVerkehrSetzen, istAenderung, naechsteAenderung, PLAETZE, PLATZ_NAME, TEMP_MAX_TAGE, useHeimat, type HeimatHalt, type Platz } from "./heimat.ts";
import { ausblendenSetzen, aktiveStaerkungen, tagKey, ortWaehlen, platzieren, spielEreignis, spielKaufen, spielstand, useSpiel, kiezAktivSetzen, kiezInfoSetzen } from "./spiel.ts";
import { ANTENNE, funkenJeFund, GENIESSEN, KIEZ_PLAETZE, friseurFrisur, einkommenDetails, fundRadius, kasse, saisonsAm, SAISONS, sortiment, WOHLFUEHL_MAX, type KiezKontext, type SaisonId } from "./wirtschaft.ts";
import { bekanntSeit } from "./kiezBekannt.ts";
import { KiezBuehne, type BuehnenBesucher } from "./KiezBuehne.tsx";
import { kiezAbholen, kiezIch } from "./api.ts";
import { useKiezOffen } from "./kiezBesuch.ts";
import { InfoKnopf } from "./InfoKnopf.tsx";
import type { Reiter } from "./Laden.tsx";
import { useKonto } from "./konto.ts";
import { KiezBesucheBereich } from "./KiezBesuchAnsicht.tsx";
import { kartenZeigen } from "./kartenfokus.ts";
import { UiSymbol } from "./symbole.tsx";
import { MehrListe } from "./MehrAnzeigen.tsx";
import { WareBild } from "./WareBild.tsx";
import { RucksackKnopf } from "./Rucksack.tsx";
import { useJetzt } from "./uhr.ts";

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
            ? "Danach erst in 30 Tagen wieder änderbar."
            : "Danach nur einmal im Monat änderbar."}</span>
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
      <h3 className="pr-titel">Heimathalte<InfoKnopf titel="Heimathalte">
        <ul>
          <li>Bis zu 2 feste Heimathalte und 1 Urlaubshalt – als Schnellwahl bei Start und Ziel.</li>
          <li>Dein erster Heimathalt bestimmt, wo dein Kiez steht.</li>
          <li>Ändern: einmal im Monat.</li>
          <li>Voll ausgebauter Kiez → zweiter Kiez am zweiten Heimathalt, später bis zu drei Urlaubskieze.</li>
          <li>Mit Konto kennt der Server den Ort nur auf etwa 5 km genau. Name und Lage gehen nur ins Konto, wenn „Mit Konto sichern“ an ist.</li>
        </ul>
      </InfoKnopf></h3>
      {ab && <p className="klein">🔒 Nächste Änderung ab {ab.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })}</p>}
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
                <p className="fk-frage hw-frage">Entfernen? Neu wählen geht erst {ab ? `ab ${ab.toLocaleDateString("de-DE", { day: "numeric", month: "long" })}` : "in einem Monat"}.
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


const KATZE = `<svg viewBox="0 0 40 24" class="kz-katze" aria-hidden="true"><path d="M6 18 Q8 9 20 10 Q30 9 31 15 L31 20 H8 Z" fill="#1f2937"/><circle cx="32" cy="12" r="5" fill="#1f2937"/><path d="M29 8 l1 -4 l2 3 Z M34 8 l1.5 -3.5 l1 4 Z" fill="#1f2937"/><path d="M6 15 Q0 12 2 5" stroke="#1f2937" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="33.5" cy="11.5" r=".9" fill="#fde047"/><path d="M11 20 v3 M16 20 v3 M24 20 v3 M29 20 v3" stroke="#1f2937" stroke-width="2"/></svg>`;
/** Antippen im Kiez: 1–2 kleine Zufallseffekte je Teil. */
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

/** Umgebung des Kiez-Halts (OSM) einmal pro Woche laden – am Heimathalt bzw. beim Urlaubskiez im Spielstand. */
function useUmgebung(hp: KiezEintrag | null) {
  useEffect(() => {
    if (!hp || (hp.halt.umgebung && Date.now() - hp.halt.umgebung.um < 7 * 86_400_000)) return;
    const ac = new AbortController();
    umgebungLesen(hp.halt.lat, hp.halt.lon, ac.signal).then((d) => {
      if (hp.platz) heimatUmgebungSetzen(hp.platz, d.merkmale); else kiezInfoSetzen(hp.id, { umgebung: { merkmale: d.merkmale, um: Date.now() } });
    }).catch(() => {});
    return () => ac.abort();
  }, [hp?.id, hp?.halt.name]);
}

/** Verkehr am Kiez-Halt einmal am Tag messen (Abfahrten der nächsten Stunde im Umkreis 200 m). */
function useVerkehr(hp: KiezEintrag | null) {
  useEffect(() => {
    if (!hp || (hp.halt.verkehr && Date.now() - hp.halt.verkehr.um < 86_400_000)) return;
    const ac = new AbortController();
    nearby(hp.halt.lat, hp.halt.lon, 200, 60, [], ac.signal).then((d) => {
      if (hp.platz) heimatVerkehrSetzen(hp.platz, d.ereignisse.length); else kiezInfoSetzen(hp.id, { verkehr: { abf: d.ereignisse.length, um: Date.now() } });
    }).catch(() => {});
    return () => ac.abort();
  }, [hp?.id, hp?.halt.name]);
}

/** Stadt eines Kiez-Halts einmal bestimmen und merken (Name des Kiezes, Regel „nicht in derselben Stadt“). */
function useKiezStadt(k: KiezEintrag | null) {
  useEffect(() => {
    if (!k || k.stadt) return;
    const ac = new AbortController();
    stadtVon(k.halt.lat, k.halt.lon, ac.signal).then((r) => { if (r.stadt) kiezInfoSetzen(k.id, { stadt: r.stadt }); }).catch(() => {});
    return () => ac.abort();
  }, [k?.id, k?.halt.name, k?.stadt]);
}

const KIEZ_ART: Record<KiezId, string> = { k1: "Kiez", k2: "Zweiter Kiez", u1: "Urlaubskiez", u2: "Urlaubskiez", u3: "Urlaubskiez" };

/** Nächsten Kiez freischalten: Fortschritt, fehlender Halt oder Gründen in einer neuen Stadt. */
function NaechsterKiezKarte({ eintraege }: { eintraege: KiezEintrag[] }) {
  const sp = useSpiel();
  const h = useHeimat();
  const n = naechsterKiez(sp, h);
  const [stadt, setStadt] = useState<{ fuer: string; stadt: string | null } | null>(null);
  const schluessel = n.art === "gruenden" ? `${n.id}@${n.halt.lat},${n.halt.lon}` : "";
  useEffect(() => {
    if (n.art !== "gruenden") return;
    const ac = new AbortController();
    stadtVon(n.halt.lat, n.halt.lon, ac.signal).then((r) => setStadt({ fuer: schluessel, stadt: r.stadt })).catch(() => setStadt({ fuer: schluessel, stadt: null }));
    return () => ac.abort();
  }, [schluessel]);
  if (n.art === "keiner") return null;
  const erster = eintraege[0];
  if (n.art === "noch-nicht-voll") {
    return <p className="klein kiez-naechster">🏗️ {n.gebaut}/{n.alle} gebaut · danach {n.fuer === "k2" ? "zweiter Kiez" : "Urlaubskiez"}</p>;
  }
  if (n.art === "halt-fehlt") return <div className="kiez-kasse kiez-naechster"><div className="kk-text"><strong>🎉 Kiez voll!</strong><span className="klein">{n.text}</span></div></div>;
  const s = stadt?.fuer === schluessel ? stadt.stadt : undefined;
  const frei = s ? stadtFrei(s, sp, erster?.stadt ?? null) : false;
  return (
    <div className="kiez-kasse kiez-naechster">
      <div className="kk-text">
        <strong>🎉 Kiez voll – {KIEZ_ART[n.id]} freigeschaltet</strong>
        <span className="klein">{s === undefined ? "Stadt wird bestimmt …" : !s ? "Stadt unbekannt – später nochmal." : frei
          ? `${s} · ${n.halt.name}`
          : `In ${s} hast du schon einen Kiez – wähle ${n.platz === "temp" ? "einen Urlaubshalt" : "eine zweite Heimat"} in einer anderen Stadt.`}</span>
      </div>
      {s && frei && <button className="knopf kl-kaufen" onClick={() => {
        kiezInfoSetzen(n.id, { stadt: s, angelegt: Date.now(), ...(n.platz === "temp" ? { halt: { name: n.halt.name, lat: n.halt.lat, lon: n.halt.lon } } : {}) });
        kiezAktivSetzen(n.id);
      }}>Kiez {s} gründen</button>}
    </div>
  );
}

/** Was in diesem Kiez steht – Gebäude fest, Kleines aus- und einblendbar. Kaufen geht im Laden. */
function KiezInventar({ besitz, kiez, saisons, onLaden }: { besitz: Record<string, unknown>; kiez: KiezId; saisons: SaisonId[]; onLaden?: (reiter?: Reiter) => void }) {
  const sp = useSpiel();
  const teile = KIEZ.filter((w) => besitz[w.id] && w.preis && !w.id.startsWith("kiez.stand.") && w.id !== "kiez.funkturm");
  return (
    <>
      <h3 className="pr-titel">Dein Kiez{teile.length ? ` · ${teile.length} ${teile.length === 1 ? "Teil" : "Teile"}` : ""}<InfoKnopf titel="Dein Kiez">
        <ul>
          <li>Gekauftes gehört dir für immer.</li>
          <li>Gebäude, Stand, Brunnen und Funkturm stehen fest.</li>
          <li>Deko, Sport, Tiere und Saisonsachen kannst du aus- und wieder einblenden. Ausgeblendet zählen sie nicht fürs Wohlfühlen.</li>
          <li>Funken gibt es nur fürs Mitfahren – nicht zu kaufen. Der Kiez verdient, solange du in den letzten 7 Tagen mitgefahren bist.</li>
        </ul>
      </InfoKnopf></h3>
      {teile.length === 0 ? <p className="klein">Noch leer – alles gibt es im Laden.</p> : (
        <MehrListe className="kiez-inventar" eintraege={teile} grenze={8}>
          {(w) => {
            const key = teilSchluessel(kiez, w.id);
            const aus = Boolean(sp.ausgeblendet?.[key]?.aus);
            const saisonZu = w.nurInSaison && !saisons.includes(w.nurInSaison);
            return (
              <li key={w.id} className={aus ? "aus" : ""}>
                <WareBild ware={w} klasse="ki-bild" />
                <strong>{w.name}</strong>
                {saisonZu ? <span className="klein">zeigt sich {NUR_IN_KURZ[w.nurInSaison!] ?? "in der Saison"}</span> : null}
                {ausblendbar(w)
                  ? <button className="knopf" aria-pressed={!aus} onClick={() => ausblendenSetzen(key, !aus)}>{aus ? "Aufstellen" : "Ausblenden"}</button>
                  : <span className="klein ki-fest">🏠 steht fest</span>}
              </li>
            );
          }}
        </MehrListe>
      )}
      {onLaden && <button className="knopf" onClick={() => onLaden("kiez")}>🛍️ Mehr im Laden</button>}
    </>
  );
}
const NUR_IN_KURZ: Partial<Record<SaisonId, string>> = { weihnachten: "zur Weihnachtszeit", halloween: "zu Halloween", ostern: "zu Ostern", sommer: "im Sommer", winter: "im Winter" };

export function KiezAnsicht({ onZurueck, onLaden }: { onZurueck: () => void; onLaden?: (reiter?: Reiter) => void }) {
  // Kiezkollektionen: bewusst geöffneter Kiez zählt als Kiezaktion (einmal je Tag)
  useEffect(() => { aktion.kiez(); }, []);
  useExtras(); // Ko-fi-Kulisse erscheint, sobald das Konto sie meldet
  const sp = useSpiel();
  const freundeLokal = useFreunde();
  const h = useHeimat();
  const eintraege = kiezListe(sp, h);
  const hp = aktiverKiez(sp, h);
  const kid: KiezId = hp?.id ?? "k1";
  const sicht = kiezSicht(sp, kid);
  const g = sicht.gekauft;
  const heim = hp?.halt;
  useVerkehr(hp);
  useUmgebung(hp);
  useKiezStadt(hp);
  const [meldung, setMeldung] = useState<string | null>(null);
  const jetzt = useJetzt(30_000);
  const d = new Date(jetzt);
  const stunde = d.getHours();
  const nacht = stunde >= 18 || stunde < 7;
  const kontext: KiezKontext = { saisons: saisonsAm(d), ortsMerkmale: ortsMerkmale(heim), abfahrtenProStunde: heim?.verkehr?.abf ?? null, heimat: heim ?? null,
    staerkungProzent: aktiveStaerkungen(sp, jetzt).length * GENIESSEN.prozent };
  const merkmale = heim?.umgebung?.merkmale ?? [];
  const platziert = sicht.platziert;
  // Auf dem Stand: was wirklich angeboten wird (Sortiment inkl. Umgebung + gewählte Handelsware), ohne Frisuren
  const standSymbole = oeffentlichesSortiment({ ...sp, gekauft: g, platziert }, heim ?? null).map((e) => PRODUKT_NACH_ID.get(e.id)).filter((p) => p && p.art !== "frisur").map((p) => p!.symbol);
  const ortDef = ORTSCHAFTEN.find((o) => o.id === sicht.ort);
  const ort: Ortschaft = ortDef && ortFrei(ortDef, sp.auszeichnungen, hatExtra, testmodusAktiv()) ? ortDef.id : "stadt";
  const ein = einkommenDetails(postenVon(g, kontext.saisons, platziert), kontext);
  const proTag = ein.proTag;
  const k = kasse(sicht.kasseSeit, sp.letzteFahrt, proTag, jetzt);
  const stStufe = standStufe(g);
  const sorti = sortiment(stStufe, kontext);
  const summe = (art: string) => ein.teile.filter((t) => t.art === art).reduce((a, t) => a + t.wert, 0);
  // Wohlfühlen und Stärkung wirken als ein Bonus auf alle Kiez-Einnahmen – sichtbar als Prozent und als Funken
  const grund = ein.teile.reduce((a, t) => a + t.wert, 0);
  const bonusProzent = ein.wohlfuehl + Math.min(10, kontext.staerkungProzent ?? 0);
  const bonusFunken = Math.max(0, proTag - grund);
  const zahl = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 });
  const antennen = ANTENNEN.filter((w) => imLaden(w, g, kontext.saisons) || g[w.id]);
  const turmFehlt = !g["kiez.funkturm"];
  const stufe = fundStufe(sicht.besitz);
  const punkte = fundPunkte(sp.gekauft);
  const fortschritt = kiezFortschritt(sp.gekauft, kid);
  // Besucher-Plätze in der vorderen Reihe: Grundplatz + Wohlfühlen + größerer Stand (höchstens 4)
  const besucherPlaetze = Math.min(4, 1 + Math.floor(ein.wohlfuehl / 6) + (stStufe >= 2 ? 1 : 0));
  const [serverBesucher, setServerBesucher] = useState<BuehnenBesucher[]>([]);
  // Verkäufe an Besucher (Server) – werden mit der Kasse zusammen eingesammelt (ein Knopf)
  const [verkauf, setVerkauf] = useState<{ summe: number; anzahl: number } | null>(null);
  const einsammeln = async () => {
    if (k.betrag > 0) spielEreignis({ art: "einkommen", betrag: k.betrag, neuSeit: k.neuSeit, kiez: kid });
    if (verkauf?.summe) {
      try { const r = await kiezAbholen(); spielEreignis({ art: "verkaeufe", summe: r.summe, anzahl: r.anzahl, verkauft: r.verkauft }); setVerkauf({ summe: 0, anzahl: 0 }); }
      catch { setMeldung("Verkäufe an Besucher konnten gerade nicht abgeholt werden – später nochmal."); }
    }
  };
  const { offen } = useKiezOffen();
  const { stand: konto } = useKonto();
  const [standInfo, setStandInfo] = useState(false);
  // Stärkungs-Schild nur kurz zeigen – beim Öffnen des Kiezes und nach jedem Antippen der Bühne (sonst verdeckt es die Szene)
  const [eckeZeigen, setEckeZeigen] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setEckeZeigen(0), ECKE_MS);
    return () => clearTimeout(t);
  }, [eckeZeigen]);
  useEffect(() => { setEckeZeigen(Date.now()); }, []);
  useEffect(() => {
    if (!offen || !konto?.angemeldet) return;
    kiezIch().then((r) => { setServerBesucher(r.besucher.map((b) => ({ name: b.name, figur: b.figur, produkt: b.produkt }))); setVerkauf(r.einnahmen); }).catch(() => {});
  }, [offen, konto?.angemeldet]);
  return (
    <section className="kiez" aria-label="Mein Kiez">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      <div className="kiez-kopf">
        <span><strong>{hp ? `${hp.urlaub ? "🧳 " : ""}Kiez ${hp.name}` : "Mein Kiez"}</strong><span className="klein"> · {fortschritt.gebaut}/{fortschritt.alle} gebaut{heim && hp && !heim.name.startsWith(hp.name) ? ` · ${heim.name}` : ""}</span></span>
        <span className="pr-funken"><strong>{sp.funken}</strong> ✦</span>
      </div>
      <div className="kiez-aktionen">
        {onLaden && <button className="knopf kl-kaufen" onClick={() => onLaden("kiez")}>🛍️ Im Laden einkaufen</button>}
        <RucksackKnopf />
      </div>
      {!hp && (
        <div className="einst-karte kiez-start" role="note">
          <strong>🌱 Dein Kiez startet</strong>
          <ol className="ai-schritte">
            <li>Heimathalt wählen (unten)</li>
            <li>Mitfahren → Funken ✦</li>
            <li>Im Laden einkaufen</li>
          </ol>
        </div>
      )}
      {eintraege.length > 1 && (
        <div className="ed-chips" role="radiogroup" aria-label="Kiez wählen">
          {eintraege.map((e) => (
            <button key={e.id} role="radio" aria-checked={hp?.id === e.id} className="ed-chip" onClick={() => { kiezAktivSetzen(e.id); if (e.platz) heimatAktivSetzen(e.platz); }}>{e.urlaub ? "🧳" : "🏠"} {e.name}</button>
          ))}
        </div>
      )}
      {ORTSCHAFTEN.filter((o) => ortFrei(o, sp.auszeichnungen, hatExtra, testmodusAktiv())).length > 1 && <div className="ed-chips kiez-orte" role="radiogroup" aria-label="Ortschaft">
        {ORTSCHAFTEN.map((o) => {
          const frei = ortFrei(o, sp.auszeichnungen, hatExtra, testmodusAktiv());
          if (o.extra && !frei) return null; // Ko-fi-Kulisse nur zeigen, wenn sie im Konto ist
          if (!frei) return null; // gesperrte Ortschaften stehen unter Erfolge
          return <button key={o.id} role="radio" aria-checked={ort === o.id} className="ed-chip" title={o.text} onClick={() => ortWaehlen(o.id, kid)}>{o.name}</button>;
        })}
      </div>}
      <KiezBuehne ecke={eckeZeigen && aktiveStaerkungen(sp, jetzt).length ? <span key={eckeZeigen} className="ecke-takt">{staerkungEcke(aktiveStaerkungen(sp, jetzt), jetzt)}</span> : undefined} szene={kiezSzene(g, kontext, nacht, { platziert, ort, schicht: "hinten" })} vorne={kiezSzene(g, kontext, nacht, { platziert, ort, schicht: "vorne", symbole: standSymbole, ...(g["kiez.stand"] ? { offen } : {}) })} onAntippen={(e) => {
          // Stand oder Schild antippen öffnet ein Fenster mit Status und Vorteilen (statt Wackeln)
          setEckeZeigen(Date.now());
          if ((e.target as Element).closest('.kz-teil[data-id="kiez.stand"], .kz-schild-offen')) setStandInfo(true);
          else kiezAntippen(e);
        }} gekauft={g}
        sport={() => sportArten(kiezSicht(spielstand(), kid).gekauft)} plaetze={besucherPlaetze}
        besucher={(() => {
          const echte = [...(sp.npcBesuche ?? []).map((b) => ({ name: b.name, figur: b.figur, produkt: b.produkt })), ...serverBesucher];
          // Kleine Runde: ist niemand da, schauen täglich wechselnde Nachbarn (NPC) vorbei – nur Optik
          const npc = g["kiez.stand"] && echte.length < 2 ? npcBesucherHeute(heim?.name ?? "kiez", tagKey(new Date()), 2 - echte.length)
            .map((n) => ({ ...n, produkt: sorti[0]?.id ?? "" })) : [];
          const alle = [...echte, ...npc];
          const seit = bekanntSeit(alle.map((x) => x.name ?? "").filter(Boolean));
          // Echte Freunde: Partner gelten als lange vertraut (Kuss/Herz), Freunde mindestens als Umarmungs-Bekannte
          const TAG = 86_400_000, jetztMs = Date.now();
          const freund = new Map(freundeLokal.freunde.map((f) => [f.spitzname, f.beziehung]));
          return alle.map((x) => {
            const b = x.name ? freund.get(x.name) : undefined;
            const s0 = x.name ? seit[x.name] : undefined;
            const s1 = b === "partner" ? Math.min(s0 ?? jetztMs, jetztMs - 31 * TAG) : b === "freunde" ? Math.min(s0 ?? jetztMs, jetztMs - 8 * TAG) : s0;
            return { ...x, bekanntSeit: s1 };
          });
        })()} />
      {(proTag > 0 || k.betrag > 0 || (verkauf?.summe ?? 0) > 0) && <div className="kiez-kasse" role="group" aria-label="Kasse">
        <div className="kk-text">
          <strong>Kasse: {k.betrag + (verkauf?.summe ?? 0)} ✦</strong>
          <span className="klein">{proTag > 0
            ? `${zahl(proTag)} Funken am Tag${k.ruht ? " · ruht – fahr mit Begleitung" : k.voll ? " · voll – leeren!" : ""}`
            : "Noch keine Einnahmen."}</span>
          {proTag > 0 && <span className="kk-teile klein">
            {summe("gebaeude") > 0 && <span>🏠 Gebäude {zahl(summe("gebaeude"))}</span>}
            {summe("wartende") > 0 && <span>🧍 Wartende {zahl(summe("wartende"))}</span>}
            {summe("stand") > 0 && <span>🛒 Stand {zahl(summe("stand"))}</span>}
            {bonusProzent > 0 && <span>✨ Bonus +{bonusProzent} %{ein.wohlfuehl > 0 ? ` · 🌷 ${ein.wohlfuehl}` : ""}{(kontext.staerkungProzent ?? 0) > 0 ? ` · 😋 ${kontext.staerkungProzent}` : ""} = +{zahl(bonusFunken)}</span>}
          </span>}
          {offen && verkauf && <span className="klein">🛍️ Besucher: {verkauf.anzahl ? `${verkauf.anzahl} · ${verkauf.summe} ✦` : "–"}</span>}
          {sorti.length > 0 && <span className="klein">Im Sortiment: {sorti.map((p) => `${p.symbol} ${p.name}`).join(" · ")}</span>}
          {heim && <span className="klein">{merkmale.length ? `In der Nähe: ${merkmale.slice(0, 4).map((m) => MERKMAL[m.art] ?? m.art).join(" · ")}` : ""}</span>}
        </div>
        <button className="knopf kl-kaufen" disabled={k.betrag <= 0 && !verkauf?.summe} onClick={() => void einsammeln()}>Einsammeln</button>
      </div>}
      {hp && proTag <= 0 && k.betrag <= 0 && <p className="klein kiez-leise">💰 Noch keine Einnahmen – Stand oder Kiosk im Laden.</p>}
      {standInfo && g["kiez.stand"] && <StandFenster schliessen={() => setStandInfo(false)} stufe={stStufe} offen={offen} ruht={k.ruht}
        standProTag={summe("stand")} proTag={proTag} bonusFunken={bonusFunken} wohlfuehl={ein.wohlfuehl} staerkungen={aktiveStaerkungen(sp, jetzt)} jetzt={jetzt}
        abfahrten={kontext.abfahrtenProStunde ?? null} sortiment={sorti.map((p) => `${p.symbol} ${p.name}`)} verkauf={verkauf} />}
      <KiezBesucheBereich eigenerStand={Boolean(g["kiez.stand"])} />
      {meldung && <p className="klein warn" role="status">{meldung}</p>}
      {hp && <KiezInventar besitz={sicht.besitz} kiez={kid} saisons={kontext.saisons} onLaden={onLaden} />}
      <NaechsterKiezKarte eintraege={eintraege} />
      {WAHL_PLAETZE.filter((pl) => KIEZ.filter((w) => w.platz === pl && g[w.id]).length > 1).map((pl) => (
        <div key={pl} className="kiez-platzwahl">
          <span className="klein">Auf dem Platz „{KIEZ_PLAETZE.find((x) => x.id === pl)?.name ?? pl}“ steht:</span>
          <div className="ed-chips" role="radiogroup">
            {KIEZ.filter((w) => w.platz === pl && g[w.id]).map((w) => (
              <button key={w.id} role="radio" aria-checked={platzWahl(pl, g, platziert) === w.id} className="ed-chip" onClick={() => platzieren(pl, w.id, kid)}>{w.name}</button>
            ))}
          </div>
        </div>
      ))}
      {platzWahl("eck", g, platziert) === "kiez.friseur" && (() => {
        const fr = friseurFrisur(heim);
        const hat = Boolean(sp.gekauft[fr.id] || sp.andenken[fr.id]);
        return (
          <div className="kiez-kasse">
            <div className="kk-text"><strong>✂️ Dein Friseur</strong><span className="klein">{fr.name.replace("Frisur ", "")}</span></div>
            {hat ? <span className="kl-fertig">✓ Hast du</span>
              : <button className="knopf kl-kaufen" disabled={sp.funken < fr.preis} onClick={() => setMeldung(spielKaufen(fr.id, fr.preis))}>Schneiden · {fr.preis} ✦</button>}
          </div>
        );
      })()}
      <h3 className="pr-titel">📡 Funkturm{hp ? ` ${hp.name}` : ""}<InfoKnopf titel="Funkensuche">
        <ul>
          <li>An etwa jedem dritten Halt liegen Funken, bis 700 m neben der Strecke.</li>
          <li>Nur in begleiteten Fahrten, höchstens {ANTENNE.maxFundeJeTag} Funde am Tag.</li>
          <li>Jeder Kiez hat einen eigenen Turm. Der erste Turm verdoppelt den Umkreis und schenkt dir den Rucksack mit Antenne.</li>
          <li>Ausbauen kannst du im Laden.</li>
          <li>2,5 ✦ je Fund heißt: jeder zweite Fund bringt 3 statt 2.</li>
        </ul>
      </InfoKnopf></h3>
      <div className="kiez-werte">
        <span className="wert-chip">{turmFehlt ? "Kein Turm" : stufe === 1 ? "Turm" : `Ausbau ${stufe - 1}`}</span>
        <span className="wert-chip">📍 {fundRadius(punkte)} m</span>
        <span className="wert-chip">✦ {String(funkenJeFund(punkte)).replace(".", ",")} je Fund</span>
      </div>
      {(antennen.some((w) => !g[w.id]) || turmFehlt) && onLaden && <button className="knopf" onClick={() => onLaden("funkturm")}>🛍️ {turmFehlt ? "Funkturm kaufen" : "Ausbauen"}</button>}
      <Heimathalte />
    </section>
  );
}

/** So lange bleibt das Stärkungs-Schild nach dem Öffnen bzw. Antippen sichtbar. */
const ECKE_MS = 5000;

/** Restzeit einer Stärkung, z. B. „noch 4 h 12 min“. */
function restzeit(bis: number, jetzt: number): string {
  const min = Math.max(1, Math.ceil((bis - jetzt) / 60_000));
  return min >= 60 ? `noch ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : `noch ${min} min`;
}

/** Aktive Stärkungen (Genießen) als Schild in der Bühnenecke – Bonus und Restzeit je Stärkung. */
function staerkungEcke(aktiv: number[], jetzt: number) {
  if (!aktiv.length) return undefined;
  return <span className="staerkung-schild" role="status" aria-label={`Gestärkt: plus ${aktiv.length * GENIESSEN.prozent} Prozent Funken`}>
    <strong>😋 +{aktiv.length * GENIESSEN.prozent} % ✦</strong>
    {[...aktiv].sort((a, b) => a - b).map((bis) => <span key={bis}>+{GENIESSEN.prozent} % · {restzeit(bis, jetzt)}</span>)}
  </span>;
}

const STAND_NAME = { 1: "Holzstand", 2: "Theke", 3: "Markthalle" } as const;

/** Fenster zum Verkaufsstand – Status (offen/zu, Einnahmen) und aktive Vorteile. */
function StandFenster({ schliessen, stufe, offen, ruht, standProTag, proTag, bonusFunken, wohlfuehl, staerkungen, jetzt, abfahrten, sortiment, verkauf }: {
  schliessen: () => void; stufe: number; offen: boolean; ruht: boolean; standProTag: number; proTag: number; bonusFunken: number; wohlfuehl: number; staerkungen: number[]; jetzt: number;
  abfahrten: number | null; sortiment: string[]; verkauf: { summe: number; anzahl: number } | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = ref.current; el?.showModal(); return () => el?.close(); }, []);
  const zahl = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 });
  const staerkung = Math.min(10, staerkungen.length * GENIESSEN.prozent);
  const bonus = wohlfuehl + staerkung;
  return (
    <dialog ref={ref} className="outfits-dialog stand-fenster" aria-labelledby="stand-titel" onCancel={(e) => { e.preventDefault(); schliessen(); }}
      onClick={(e) => { if (e.target === e.currentTarget) schliessen(); }}>
      <header className="outfits-kopf">
        <h2 id="stand-titel">🛒 {STAND_NAME[Math.min(3, Math.max(1, stufe)) as 1 | 2 | 3]}</h2>
        <button type="button" className="knopf outfits-x" aria-label="Fenster schließen" onClick={schliessen}>×</button>
      </header>
      <h3>Status</h3>
      <ul className="stand-liste">
        <li>{offen ? "🟢 Geöffnet" : "🔴 Geschlossen"}</li>
        <li>🛒 Stand: {zahl(standProTag)} ✦ am Tag{ruht ? " · ruht – fahr mit Begleitung" : ""}</li>
        <li>💰 Kiez gesamt: {zahl(proTag)} ✦ am Tag</li>
        {offen && verkauf && <li>🛍️ Besucher: {verkauf.anzahl ? `${verkauf.anzahl} · ${verkauf.summe} ✦` : "–"}</li>}
        {sortiment.length > 0 && <li>{sortiment.join(" · ")}</li>}
      </ul>
      <h3>Vorteile</h3>
      <ul className="stand-liste">
        <li><strong>✨ Bonus +{bonus} % = +{zahl(bonusFunken)} ✦ am Tag</strong><span className="klein"> · auf alle Kiez-Einnahmen</span></li>
        <li>🌷 Wohlfühlen (Deko): {wohlfuehl > 0 ? `+${wohlfuehl} %${wohlfuehl >= WOHLFUEHL_MAX ? " (max)" : ""}` : "–"}</li>
        <li>😋 Gestärkt: {staerkung > 0 ? `+${staerkung} %` : "– (im Rucksack genießen)"}{[...staerkungen].sort((a, b) => a - b).map((bis) => <span key={bis} className="klein"> · {restzeit(bis, jetzt)}</span>)}</li>
        {abfahrten !== null && <li>🚏 {zahl(abfahrten)} Abfahrten/h – mehr Verkehr, mehr Kundschaft</li>}
      </ul>
      <div className="outfits-aktionen"><button type="button" className="primaer" autoFocus onClick={schliessen}>Schließen</button></div>
    </dialog>
  );
}
