/**
 * Laden : hier kauft man alles – Figur, Kiez, Funkturm, Saisonware – und verschenkt es an Freunde.
 * Regel: Der Laden zeigt nur, was man noch nicht hat („Du hast schon alles“). Auszeichnungen und Ko-fi-Dankeschöns
 * sind unverkäuflich und stehen unter „Erfolge“. Bei mehreren Kiezen wählt man, für welchen Kiez man kauft.
 * Reiter: Neu · Figur · Kiez · Funkturm · Saison (z. B. Weihnachten, festlich geschmückt) · Friseur · Geschenke.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { kofiAbholen } from "./KofiDank.tsx";
import { springe } from "./sprung.ts";
import { InfoKnopf } from "./InfoKnopf.tsx";
import { SELTENHEIT, type AusstattungsArt } from "./hute.ts";
import { aussehenSetzen, SPEZIAL_FRISUREN } from "./figur.ts";
import { geschenkBezahlen, geschenkTeilUebernehmen, spielEreignis, spielKaufen, useSpiel } from "./spiel.ts";
import { useAbholbar, useExtras } from "./extras.ts";
import { TESTPARTNER, testmodusAktiv, useTestpartner } from "./testmodus.ts";
import { saisonsAm, SAISONS, type SaisonId } from "./wirtschaft.ts";
import { aktiverKiez, kiezListe, kiezSicht, teilSchluessel, type KiezId } from "./kieze.ts";
import { useHeimat } from "./heimat.ts";
import { KOFI_STUFE_NAME, type KofiStufe } from "./kofi-extras.ts";
import { alsGesehen, EXTRA_NAME, istNeu, KOFI_PAKETE, NEU_SEIT, useGesehen } from "./katalog.ts";
import { HutBild } from "./ProfilAnsicht.tsx";
import { MehrListe } from "./MehrAnzeigen.tsx";
import { UiSymbol } from "./symbole.tsx";
import { useInstanz } from "./instanz.tsx";
import { KofiLink } from "./KofiLink.tsx";
import { KollektionenAnsicht } from "./KollektionenAnsicht.tsx";
import { KOLLEKTION_TEILE } from "@radar/contracts";
const EXTRAS_KOFI = new Set(Object.values(KOFI_PAKETE).flat());
import { angebot, figurArtVon, istKiezTeil, saisonReiter, stueckVon, teilName, WARE, type Abteilung, type Angebot } from "./ladenAngebot.ts";
import { WareBild } from "./WareBild.tsx";
import { useFreunde } from "./freunde.ts";
import { useKonto } from "./konto.ts";
import { geschenkEinloesen, teilSchenken, type Geschenk } from "./api.ts";
import { geschenkePruefen, teilGeschenkeSetzen, useTeilGeschenke } from "./sozial.ts";

export type Reiter = "neu" | "kollektionen" | Abteilung | "friseur" | "geschenke";
const ARTEN: { id: AusstattungsArt; name: string }[] = [{ id: "hut", name: "🎩 Hüte" }, { id: "kleidung", name: "🧥 Kleidung" }, { id: "umhang", name: "🦸 Umhänge" }, { id: "begleiter", name: "🐾 Begleiter" }];
const FEST_SYMBOL: Partial<Record<SaisonId, string>> = { weihnachten: "🎄", halloween: "🎃", ostern: "🐣" };
const FEST_NAME: Partial<Record<SaisonId, string>> = { weihnachten: "Weihnachten" };

/**
 * Höhe der Girlande „M0 8 Q45 26 90 10 T180 10 T270 10 T360 8“ an Stelle x. Jedes Teilstück ist eine quadratische
 * Kurve mit dem Kontrollpunkt mittig in x – damit läuft x linear in t und y lässt sich direkt ausrechnen.
 */
const GIRLANDE: [number, number, number][] = [[8, 26, 10], [10, -6, 10], [10, 26, 10], [10, -6, 8]];
export function girlandeY(x: number): number {
  const i = Math.max(0, Math.min(3, Math.floor(x / 90))), t = (x - i * 90) / 90;
  const [y0, k, y1] = GIRLANDE[i]!;
  return (1 - t) ** 2 * y0 + 2 * (1 - t) * t * k + t ** 2 * y1;
}

/** Festlicher Schmuck über dem Laden: Tannengirlande mit roten und silbernen Kugeln, Sternen und Nüssen (Weihnachten). */
function FestSchmuck({ saison }: { saison: SaisonId }) {
  if (saison === "weihnachten") {
    const kugeln = [[30, "#dc2626"], [78, "#cbd5e1"], [126, "#dc2626"], [174, "#facc15"], [222, "#cbd5e1"], [270, "#dc2626"], [318, "#cbd5e1"]] as const;
    return (
      <svg className="laden-schmuck" viewBox="0 0 360 46" aria-hidden preserveAspectRatio="none">
        <path d="M0 8 Q45 26 90 10 T180 10 T270 10 T360 8" fill="none" stroke="#166534" strokeWidth="9" strokeLinecap="round" />
        <path d="M0 8 Q45 26 90 10 T180 10 T270 10 T360 8" fill="none" stroke="#22c55e" strokeWidth="3" strokeDasharray="2 5" strokeLinecap="round" />
        {kugeln.map(([x, f], i) => {
          // Faden beginnt genau auf der Girlande (Höhe der Kurve an dieser Stelle), Länge wechselt kurz/lang
          const oben = girlandeY(x), unten = oben + 7 + (i % 2) * 8;
          return <g key={x}><line x1={x} y1={oben} x2={x} y2={unten} stroke="#94a3b8" strokeWidth="1" /><circle cx={x} cy={unten + 5} r="5.5" fill={f} stroke="#1f2937" strokeWidth="1" /><circle cx={x - 1.8} cy={unten + 3} r="1.4" fill="#fff" opacity=".7" /></g>;
        })}
        {/* Sterne und Nüsse sitzen direkt im Grün */}
        {[54, 150, 246, 342].map((x) => <text key={x} x={x} y={girlandeY(x) + 4} fontSize="10" textAnchor="middle">⭐</text>)}
        {[102, 198, 294].map((x) => { const y = girlandeY(x) + 1; return <g key={x}><ellipse cx={x} cy={y} rx="4" ry="3.4" fill="#92400e" stroke="#1f2937" strokeWidth=".8" /><path d={`M${x - 3} ${y - 1} q3 -2 6 0`} stroke="#fde68a" strokeWidth=".7" fill="none" /></g>; })}
      </svg>
    );
  }
  return <div className="laden-schmuck laden-schmuck-text" aria-hidden>{saison === "halloween" ? "🦇 🎃 🕸️ 🎃 🦇" : "🌷 🥚 🐣 🥚 🌷"}</div>;
}

/** Freund wählen und das Teil verschenken (Schenker zahlt, Preis prüft der Server). */
function SchenkenDialog({ a, onZu, onMeldung }: { a: Angebot; onZu: () => void; onMeldung: (t: string) => void }) {
  const { freunde: echte } = useFreunde();
  const partner = useTestpartner();
  // Im Testmodus mit Testpartner lässt sich Schenken ohne echten Freund testen (nur Test-Spielstand, nichts wird gesendet)
  const freunde = partner ? [...echte, { id: TESTPARTNER.id, spitzname: TESTPARTNER.spitzname, beziehung: "partner" as const }] : echte;
  const sp = useSpiel();
  const [wahl, setWahl] = useState<string | null>(null);
  const [sendet, setSendet] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const fehlt = a.preis - sp.funken;
  return createPortal(
    <div className="ef-hintergrund" onClick={(e) => { if (e.target === e.currentTarget) onZu(); }}>
      <div className="ef-fenster schenken" role="dialog" aria-modal="true" aria-labelledby="sch-titel" data-nicht-neuladen>
        <div className="ef-kopf"><span className="ef-zaehler">🎁 Verschenken</span><button className="ef-zu" onClick={onZu} aria-label="Schließen"><UiSymbol name="schliessen" groesse={20} /></button></div>
        <h2 id="sch-titel">{teilName(a.id)} verschenken · {a.preis} ✦</h2>
        <p className="klein">Hat dein Freund es schon, bekommt er die Funken.</p>
        {freunde.length === 0 ? <p className="leer">Noch keine Freunde. <button className="knopf" onClick={() => { onZu(); springe({ ziel: "freunde" }); }}>👥 Freunde</button></p> : (
          <div className="ed-chips" role="radiogroup" aria-label="Freund wählen">
            {freunde.map((f) => <button key={f.id} role="radio" aria-checked={wahl === f.id} className="ed-chip" onClick={() => setWahl(f.id)}>{f.beziehung === "partner" ? "💞" : "👤"} {f.spitzname}</button>)}
          </div>
        )}
        {fehler && <p className="klein warn" role="alert">{fehler}</p>}
        <div className="ai-knoepfe">
          <button className="knopf" onClick={onZu}>Abbrechen</button>
          <button className="primaer" disabled={!wahl || sendet || fehlt > 0} onClick={async () => {
            setSendet(true); setFehler(null);
            try {
              if (wahl === TESTPARTNER.id) {
                geschenkBezahlen(`test-${crypto.randomUUID()}`, a.preis);
                onMeldung(`🎁 ${teilName(a.id)} an Testpartner verschenkt (Test – nichts gesendet).`);
                onZu();
                return;
              }
              const r = await teilSchenken(wahl!, a.id);
              geschenkBezahlen(r.id, r.preis);
              onMeldung(`🎁 ${teilName(a.id)} ist unterwegs zu ${freunde.find((f) => f.id === wahl)?.spitzname ?? "deinem Freund"}.`);
              onZu();
            } catch (e) { setFehler((e as Error).message); } finally { setSendet(false); }
          }}>{fehlt > 0 ? `Dir fehlen ${fehlt} ✦` : sendet ? "Sendet …" : `Schenken · ${a.preis} ✦`}</button>
        </div>
      </div>
    </div>, document.body);
}

/** Eingetroffene Geschenke von Freunden: abholen (Kiez wählen) oder – wenn schon vorhanden – als Funken. */
function GeschenkAbholen({ g, kieze }: { g: Geschenk; kieze: { id: KiezId; name: string }[] }) {
  const sp = useSpiel();
  const extras = useExtras();
  const [kiez, setKiez] = useState<KiezId>(kieze[0]?.id ?? "k1");
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const teil = g.teil!;
  const kiezTeil = istKiezTeil(teil);
  const schluessel = teilSchluessel(kiez, teil);
  const h = stueckVon(teil);
  const hat = Boolean(sp.gekauft[schluessel] || extras.has(teil) || (h?.meilenstein && sp.auszeichnungen[h.meilenstein]));
  const w = WARE.get(teil);
  async function abholen() {
    setLaeuft(true); setFehler(null);
    try {
      const r = await geschenkEinloesen(g.id, hat);
      if (r.alsFunken) spielEreignis({ art: "geschenk", id: g.id, anzahl: r.anzahl, grund: `Geschenk von ${g.von ?? "einem Freund"}: ${teilName(teil)} (schon vorhanden)` });
      else geschenkTeilUebernehmen(schluessel);
      void geschenkePruefen();
    } catch (e) { setFehler((e as Error).message); teilGeschenkeSetzen([]); void geschenkePruefen(); } finally { setLaeuft(false); }
  }
  return (
    <li className="laden-karte geschenk-karte">
      {h ? <HutBild hut={h} art={figurArtVon(teil) ?? "hut"} /> : w ? <WareBild ware={w} klasse="laden-bild" /> : null}
      <strong>🎁 {teilName(teil)}</strong>
      <span className="klein">von {g.von ?? "einem Freund"}</span>
      {kiezTeil && kieze.length > 1 && (
        <div className="ed-chips" role="radiogroup" aria-label="Für welchen Kiez">
          {kieze.map((k) => <button key={k.id} role="radio" aria-checked={kiez === k.id} className="ed-chip" onClick={() => setKiez(k.id)}>{k.name}</button>)}
        </div>
      )}
      {fehler && <span className="klein warn">{fehler}</span>}
      <button className="primaer" disabled={laeuft} onClick={() => void abholen()}>{hat ? `Hast du schon – ${g.anzahl} ✦ nehmen` : "Abholen"}</button>
    </li>
  );
}

/** start: gewünschter Reiter (z. B. „funkturm“ aus dem Kiez); sonst Geschenke → Saison → Figur. */
export function LadenAnsicht({ onZurueck, onKiez, onEditor, start }: { onZurueck: () => void; onKiez: () => void; onEditor: () => void; start?: Reiter }) {
  const sp = useSpiel();
  const extras = useExtras();
  const gesehen = useGesehen();
  const instanz = useInstanz();
  const heimat = useHeimat();
  const { stand: konto } = useKonto();
  const { freunde } = useFreunde();
  const geschenke = useTeilGeschenke();
  const test = testmodusAktiv();
  const saisons = test ? (Object.keys(SAISONS) as SaisonId[]) : saisonsAm(new Date());
  const fest = saisonReiter(saisonsAm(new Date())) ?? (test ? "weihnachten" : null);
  const [reiter, setReiter] = useState<Reiter>(start ?? (geschenke.length ? "geschenke" : fest ? "saison" : "figur"));
  const [art, setArt] = useState<AusstattungsArt>("hut");
  const [meldung, setMeldung] = useState<string | null>(null);
  const [schenken, setSchenken] = useState<Angebot | null>(null);
  const [alles, setAlles] = useState(false);
  const kieze = kiezListe(sp, heimat);
  const [kiezWahl, setKiezWahl] = useState<KiezId>(aktiverKiez(sp, heimat)?.id ?? "k1");
  const kiezName = kieze.find((k) => k.id === kiezWahl)?.name;
  // 🎁 immer zeigen, wenn angemeldet – ohne Freunde erklärt das Fenster, wie es geht (Testmodus: Testpartner)
  const darfSchenken = Boolean(konto?.angemeldet);
  const figurHat = (h: { id: string; meilenstein?: string }) => Boolean(sp.gekauft[h.id] || (h.meilenstein && sp.auszeichnungen[h.meilenstein]) || extras.has(h.id));
  const lage = { figurHat, kiezBesitz: kiezSicht(sp, kiezWahl).besitz, saisons, alles };
  const neuIds = Object.keys(NEU_SEIT).filter((id) => istNeu(id));
  const abholen = useAbholbar();
  useEffect(() => { if (reiter === "neu") alsGesehen(neuIds.map((id) => `neu:${id}`)); }, [reiter]);
  useEffect(() => { void geschenkePruefen(); }, []);

  function kaufen(x: Angebot) {
    if (x.art === "figur") {
      const f = spielKaufen(x.id, x.preis);
      setMeldung(f ?? `${x.stueck.name} gehört jetzt dir – angezogen. Wechseln unter Figur gestalten → Garderobe.`);
      if (!f) aussehenSetzen({ [x.figurArt]: x.id });
      return;
    }
    const f = spielKaufen(teilSchluessel(kiezWahl, x.id), x.preis);
    setMeldung(f ?? `${x.ware.name} steht jetzt in ${kiezName ? `Kiez ${kiezName}` : "deinem Kiez"}.`);
  }

  /** Karte eines Angebots: Bild, Name, Preis, Kaufen und Schenken. */
  const karte = (x: Angebot) => {
    const hat = x.art === "figur" ? figurHat(x.stueck) : Boolean(lage.kiezBesitz[x.id]);
    const fehlt = x.preis - sp.funken;
    const farbe = x.art === "figur" ? SELTENHEIT[x.stueck.seltenheit].farbe : undefined;
    return (
      <li key={x.id} className={`laden-karte${hat ? " hat" : ""}`} style={farbe ? { borderColor: farbe } : undefined}>
        {istNeu(x.id) && <span className="laden-neu">Neu</span>}
        {x.art === "figur" ? <HutBild hut={x.stueck} art={x.figurArt} /> : <WareBild ware={x.ware} klasse="laden-bild" />}
        <strong>{x.art === "figur" ? x.stueck.name : x.ware.name}</strong>
        <span className="klein laden-text" style={farbe ? { color: farbe } : undefined}>{x.art === "figur" ? SELTENHEIT[x.stueck.seltenheit].name : x.ware.text}</span>
        {x.art === "ware" && (() => {
          // Was das Teil der Kasse bringt – Wohlfühlen wirkt als Bonus auf alle Kiez-Einnahmen
          const wohl = (x.ware.effekte ?? []).reduce((a, e) => a + (e.art === "wohlfuehl" ? e.prozent : 0), 0);
          const proTag = (x.ware.effekte ?? []).reduce((a, e) => a + (e.art === "einkommen" || e.art === "wartende" || e.art === "stand" ? e.proTag : 0), 0);
          return wohl || proTag ? <span className="laden-effekt">{proTag ? `💰 ${proTag} ✦/Tag` : ""}{proTag && wohl ? " · " : ""}{wohl ? `🌷 +${wohl} % Einnahmen` : ""}</span> : null;
        })()}
        <span className="laden-knoepfe">
          {hat ? <span className="kl-fertig">✓ Hast du</span>
            : <button className="knopf kl-kaufen" disabled={fehlt > 0} aria-label={`${teilName(x.id)} für ${x.preis} Funken kaufen`} onClick={() => kaufen(x)}>{fehlt > 0 ? `noch ${fehlt} ✦` : `Kaufen · ${x.preis} ✦`}</button>}
          {darfSchenken && <button className="knopf laden-schenken" aria-label={`${teilName(x.id)} verschenken`} title="Verschenken" onClick={() => setSchenken(x)}>🎁</button>}
        </span>
      </li>
    );
  };
  const liste = (l: Angebot[], leer: string) => l.length === 0
    ? <p className="laden-alles" role="status">✓ {leer}</p>
    : <MehrListe className="laden-raster" eintraege={l} grenze={8}>{karte}</MehrListe>;
  const kiezWahlChips = kieze.length > 1 && (
    <div className="laden-fuer"><span className="klein">Kaufen für:</span>
      <div className="ed-chips" role="radiogroup" aria-label="Für welchen Kiez">
        {kieze.map((k) => <button key={k.id} role="radio" aria-checked={kiezWahl === k.id} className="ed-chip" onClick={() => setKiezWahl(k.id)}>{k.urlaub ? "🧳" : "🏠"} {k.name}</button>)}
      </div>
    </div>
  );
  const schenkSchalter = darfSchenken && (
    <label className="laden-alles-schalter klein"><input type="checkbox" checked={alles} onChange={(e) => setAlles(e.target.checked)} /> 🎁 Zum Verschenken auch Eigenes zeigen</label>
  );

  const inhalt = () => {
    if (reiter === "kollektionen") return <KollektionenAnsicht />;
    if (reiter === "neu") {
      const l = neuIds.map((id) => angebot("figur", lage).concat(angebot("saison", lage), angebot("kiez", lage)).find((x) => x.id === id)).filter((x): x is Angebot => Boolean(x));
      return liste(l, "Gerade nichts Neues für dich – schau bald wieder vorbei.");
    }
    if (reiter === "figur") return <>
      <div className="ed-chips" role="tablist" aria-label="Art">
        {ARTEN.map((x) => <button key={x.id} role="tab" aria-selected={art === x.id} aria-checked={art === x.id} className="ed-chip" onClick={() => setArt(x.id)}>{x.name}</button>)}
      </div>
      {liste(angebot("figur", lage, art), art === "kleidung" ? "Kleidung gibt es nur als Auszeichnung (Erfolge)." : "Du hast schon alles aus dieser Abteilung.")}
      {schenkSchalter}
    </>;
    if (reiter === "kiez") return <>
      {kieze.length === 0 && <p className="klein laden-hinweis">Zuerst Heimathalt wählen. <button className="knopf" onClick={onKiez}>🏠 Zum Kiez</button></p>}
      {kiezWahlChips}
      {liste(angebot("kiez", lage), `Du hast schon alles für ${kiezName ? `Kiez ${kiezName}` : "deinen Kiez"}.`)}
      {schenkSchalter}
      <button className="knopf" onClick={onKiez}>🏠 Zum Kiez</button>
    </>;
    if (reiter === "funkturm") return <>
      <div className="laden-werbung">
        <WareBild ware={WARE.get("kiez.funkturm")!} klasse="laden-werbung-bild" />
        <div><strong>📡 Funkturm & 🎒 Rucksack mit Antenne</strong>
          <span className="klein">Mehr Umkreis und mehr ✦ je Fund.</span></div>
      </div>
      {kiezWahlChips}
      {liste(angebot("funkturm", lage), "Dein Funkturm ist voll ausgebaut.")}
    </>;
    if (reiter === "saison") return <>
      {kiezWahlChips}
      {liste(angebot("saison", lage), `Du hast schon alles aus der ${fest ? SAISONS[fest].name : "Saison"}.`)}
      {schenkSchalter}
    </>;
    if (reiter === "friseur") return <>
      <p className="klein">✂️ Nur beim Friseur vor Ort.</p>
      {(() => {
        const offen = Object.entries(SPEZIAL_FRISUREN).filter(([id]) => !(sp.gekauft[id] || sp.andenken[id] || extras.has(id)) && id !== "frisur-kupferstraehne");
        return offen.length === 0 ? <p className="laden-alles">✓ Du hast schon alle Stadtfrisuren.</p> : (
          <ul className="laden-liste">{offen.map(([id, f]) => (
            <li key={id} className="einst-karte laden-zeile">{istNeu(id) && <span className="laden-neu">Neu</span>}<strong>✂️ {f.name}</strong>
              <span className="klein">{f.stadt === "überall" ? "Bei jedem Friseur" : `Beim Friseur: ${f.stadt}`}</span></li>
          ))}</ul>
        );
      })()}
      <button className="knopf" onClick={onEditor}>Frisur wählen (Editor)</button>
    </>;
    // Geschenke: von Freunden, Ko-fi-Dankeschön abholen, Ko-fi-Stufen
    return <>
      {geschenke.length > 0 && <><h3 className="pr-titel">Für dich eingetroffen</h3>
        <ul className="laden-raster">{geschenke.map((g) => <GeschenkAbholen key={g.id} g={g} kieze={kieze} />)}</ul></>}
      {abholen.length > 0 && (
        <div className="einst-karte laden-abholen" role="status">
          <strong>{abholen.every((id) => KOLLEKTION_TEILE.includes(id) && !EXTRAS_KOFI.has(id)) ? "🧭 Aus deinen Kollektionen" : "🎁 Neu freigeschaltet"}</strong>
          <span className="klein">{abholen.map((id) => EXTRA_NAME[id] ?? id).join(", ")}</span>
          <button className="primaer" onClick={() => kofiAbholen(abholen)}>Abholen & anziehen</button>
        </div>
      )}
      {geschenke.length === 0 && abholen.length === 0 && <p className="leer">Nichts eingetroffen. Verschenken: 🎁 beim Angebot.</p>}
      {instanz.kofiTiers ? <>
      <h3 className="pr-titel">💛 Ko-fi-Dankeschön<KofiLink /><InfoKnopf titel="Ko-fi-Dankeschön"><ul><li>Ko-fi-Mitglieder bekommen je Stufe einmalig diese Stücke.</li><li>Rein optisch, unverkäuflich, nicht verschenkbar.</li><li>Zuordnung über die E-Mail-Adresse deines Kontos.</li><li>Im Laden selbst gibt es kein Echtgeld.</li></ul></InfoKnopf></h3>
      {(Object.keys(KOFI_PAKETE) as KofiStufe[]).map((st) => (
        <div key={st} className="einst-karte laden-stufe">
          <strong>{KOFI_STUFE_NAME[st]}</strong>
          <ul className="laden-teile">{KOFI_PAKETE[st].map((id) => <li key={id}>{extras.has(id) ? "✓" : "○"} {EXTRA_NAME[id] ?? id}</li>)}</ul>
        </div>
      ))}</> : instanz.spenden ? <>
      <h3 className="pr-titel">💛 Unterstützen<KofiLink /></h3>
      <p className="klein">Freiwillig für die Serverkosten. Eine Zahlung bringt keine Spielvorteile – alle Kollektionen sind kostenlos erspielbar.</p></> : null}
    </>;
  };

  const REITER: { id: Reiter; name: string; punkt?: boolean }[] = [
    ...(instanz.kollektionen ? [{ id: "kollektionen" as const, name: "🧭 Kollektionen" }] : []),
    ...(neuIds.length ? [{ id: "neu" as const, name: "Neu", punkt: neuIds.some((id) => !gesehen.has(`neu:${id}`)) }] : []),
    ...(fest ? [{ id: "saison" as const, name: `${FEST_SYMBOL[fest] ?? "✨"} ${FEST_NAME[fest] ?? SAISONS[fest].name}` }] : []),
    { id: "figur", name: "Figur" }, { id: "kiez", name: "Kiez" }, { id: "funkturm", name: "📡 Funkturm" },
    { id: "friseur", name: "Friseur" }, { id: "geschenke", name: "🎁 Geschenke", punkt: geschenke.length + abholen.length > 0 },
  ];
  return (
    <section className={`laden${fest && reiter === "saison" ? ` laden-fest laden-${fest}` : ""}`} aria-label="Laden">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      {fest && reiter === "saison" && <FestSchmuck saison={fest} />}
      <div className="kiez-kopf"><strong>🛍️ Laden</strong><span className="pr-funken"><strong>{sp.funken}</strong> ✦</span></div>
      <div className="ed-chips laden-reiter" role="tablist" aria-label="Laden">
        {REITER.map((r) => <button key={r.id} role="tab" aria-selected={reiter === r.id} aria-checked={reiter === r.id} className="ed-chip" onClick={() => { setReiter(r.id); setMeldung(null); }}>{r.name}{r.punkt && <span className="laden-punkt" aria-label="neu" />}</button>)}
      </div>
      {meldung && <p className="hinweis info" role="status">{meldung}</p>}
      {inhalt()}
      {schenken && <SchenkenDialog a={schenken} onZu={() => setSchenken(null)} onMeldung={setMeldung} />}
    </section>
  );
}
