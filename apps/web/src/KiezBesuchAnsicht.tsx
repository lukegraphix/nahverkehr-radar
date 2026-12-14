/**
 * Kiez-Besuche: fremden Kiez ansehen und am Stand kaufen; eigener Bereich „Besuche“ im Kiez
 * (öffnen/schließen, Einnahmen abholen, Rucksack, Handelsware für die Markthalle).
 */
import { useEffect, useState } from "react";
import { InfoKnopf } from "./InfoKnopf.tsx";
import { MehrListe } from "./MehrAnzeigen.tsx";
import { springe } from "./sprung.ts";
import { createPortal } from "react-dom";
import { ApiFehler, kiezIch, kiezKaufen, kiezMelden, type OeffentlicherKiez } from "./api.ts";
import { aussehen as aussehenJetzt, bereinigen, figurSvg } from "./figur.ts";
import { kiezSzene, KIEZ, ORTSCHAFTEN, standStufe } from "./kiez.ts";
import { aktiveStaerkungen, frischerRucksack, haltbarkeit, handelSetzen, npcKaufZaehlen, spielEreignis, useSpiel } from "./spiel.ts";
import { EIGENER_UMKREIS_KM, HANDEL, istNpcKiez, NPC_GRENZEN, istTestKiez, testKiezeErzeugen, TEST_ORTE, vorbeigefahren, handelErlaubt, handelsPreis, kiezHeimat, aktiverKiezStand, kiezOeffnen, kiezZumachen, PRODUKT_NACH_ID, useBesuchbar, useKiezOffen } from "./kiezBesuch.ts";
import { abstandM, dauerhaft, GENIESSEN, KISTE, SAMMELBUCH_BONUS, saisonsAm, sammelbar, type Warenart } from "./wirtschaft.ts";
import { heimatListe, heimatStand } from "./heimat.ts";

export const WARENART: Record<Warenart, string> = { getraenk: "Getränk · 3 Tage frisch", essen: "Essen · 7 Tage frisch", suess: "Süßes · 21 Tage frisch", blumen: "Blumen · 4 Tage frisch", andenken: "Andenken · für immer", frisur: "Frisur · für immer, nur beim Friseur" };
import { useKonto } from "./konto.ts";
import { useAussehen } from "./figur.ts";
import { testmodusAktiv } from "./testmodus.ts";
import { Schalter } from "./EinstellungenAnsicht.tsx";

export function KiezBesuchDialog({ kiez, onZu }: { kiez: OeffentlicherKiez; onZu: () => void }) {
  const sp = useSpiel();
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean; editor?: boolean } | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [meldeFrage, setMeldeFrage] = useState(false);
  const teile = Object.fromEntries(kiez.teile.filter((t) => KIEZ.some((w) => w.id === t)).map((t) => [t, 1]));
  // veröffentlichte Teile sind bereits die aufgestellten – Platzwahl daraus ableiten
  const platziertBesuch = Object.fromEntries(kiez.teile.flatMap((t) => { const w = KIEZ.find((x) => x.id === t); return w?.platz ? [[w.platz, t]] : []; }));
  const produkte = kiez.sortiment.filter((e) => PRODUKT_NACH_ID.has(e.id));
  const std = new Date().getHours();
  const szene = kiezSzene(teile, { saisons: saisonsAm(new Date()), ortsMerkmale: [], heimat: { name: kiez.haltName, lat: kiez.lat, lon: kiez.lon } }, std >= 18 || std < 7,
    { symbole: produkte.filter((p) => !p.handel && !dauerhaft(PRODUKT_NACH_ID.get(p.id)!)).map((p) => PRODUKT_NACH_ID.get(p.id)!.symbol), platziert: platziertBesuch,
      ort: (ORTSCHAFTEN.find((o) => kiez.teile.includes(`kiez.ort.${o.id}`))?.id ?? "stadt") });
  const markthalle = standStufe(aktiverKiezStand(sp).gekauft) >= 3;
  async function kaufen(id: string, preis: number, menge: 1 | 5 = 1) {
    setLaeuft(true); setMeldung(null);
    try {
      const ich = aussehenJetzt();
      const { spitzname, ...figur } = ich;
      const basis = kiez.sortiment.find((x) => x.id === id)?.preis ?? preis;
      const lokal = istTestKiez(kiez.id) || istNpcKiez(kiez.id);
      if (istNpcKiez(kiez.id)) { const f = npcKaufZaehlen(kiez.id, NPC_GRENZEN.jeKiezJeTag, NPC_GRENZEN.jeTag); if (f) throw new ApiFehler({ fehler: f, code: "ungueltige_anfrage" }, 409); }
      const r = lokal
        ? { preis: menge === 5 ? basis * KISTE.preisFaktor : basis, menge, haltName: kiez.haltName, lat: kiez.lat, lon: kiez.lon } // Test-/Bahnhofs-Kiez: nur auf dem Gerät
        : await kiezKaufen(kiez.id, id, menge, spitzname ? { spitzname, figur } : undefined);
      spielEreignis({ art: "kiezkauf", kaufId: `${kiez.id}|${Date.now()}|${Math.random().toString(36).slice(2, 6)}`, produkt: id, preis: r.preis ?? preis, menge: r.menge ?? menge, herkunft: { haltName: r.haltName, lat: r.lat, lon: r.lon } });
      // erster Kauf im Kiez eines Freundes – einmal je Freund
      if (kiez.freundId && !lokal) spielEreignis({ art: "freundkiez", freund: kiez.freundId, spitzname: kiez.spitzname });
      const p = PRODUKT_NACH_ID.get(id)!;
      setMeldung({ text: `${p.symbol} gekauft. ${p.art === "frisur" ? "Neue Frisur!" : p.art === "andenken" ? "Andenken – gehört dir." : menge > 1 ? `Kiste mit ${menge} Stück im Rucksack.` : "Liegt im Rucksack."}`, gut: true, editor: p.art === "frisur" });
    } catch (e) { setMeldung({ text: e instanceof ApiFehler ? e.message : "Kauf gerade nicht möglich", gut: false }); }
    finally { setLaeuft(false); }
  }
  return createPortal(
    <div className="modal-hg" role="dialog" aria-modal="true" aria-labelledby="kb-titel" onClick={onZu}>
      <div className="modal kiez-besuch" onClick={(e) => e.stopPropagation()}>
        <div className="kb-kopf"><strong id="kb-titel">{istNpcKiez(kiez.id) ? "🚉 Bahnhofs-Kiez" : "Kiez"} von {kiez.spitzname}{kiez.freundId ? " 🤝" : ""}</strong><span className="klein">am {kiez.haltName}{istNpcKiez(kiez.id) ? " · vom Radar betrieben" : ""}</span>
          <button className="knopf" onClick={onZu} aria-label="Schließen">✕</button></div>
        <div className="kiez-buehne">
          <div dangerouslySetInnerHTML={{ __html: szene }} />
          <div className="kiez-figur" dangerouslySetInnerHTML={{ __html: `<div class="figur">${figurSvg(bereinigen(kiez.figur), 46, "vorne", 0)}</div>` }} />
        </div>
        <h3 className="pr-titel">Am Stand</h3>
        {produkte.length === 0 ? <p className="klein leer">Hier gibt es noch keinen Stand.</p> : (
          <ul className="kb-produkte">
            {produkte.map((e) => {
              const p = PRODUKT_NACH_ID.get(e.id)!;
              const hat = dauerhaft(p) && Boolean(sp.andenken[e.id] || sp.gekauft[e.id]);
              const kiste = markthalle && !dauerhaft(p) && !e.handel;
              const kistenPreis = e.preis * KISTE.preisFaktor;
              const neu = sammelbar(p) && !sp.sammelbuch[e.id];
              return (
                <li key={e.id}>
                  <span className="kb-symbol" aria-hidden>{p.symbol}</span>
                  <span className="kl-text"><strong>{p.name}</strong>
                    <span className="klein">{WARENART[p.art]}{e.handel ? ` · Importware · noch ${e.bestand ?? 0}` : ""}{neu ? ` · neu fürs Sammelbuch (+${SAMMELBUCH_BONUS} ✦)` : ""}</span></span>
                  <span className="kb-knoepfe">
                    {hat ? <span className="kl-fertig">✓ Hast du</span>
                      : <button className="knopf kl-kaufen" disabled={laeuft || sp.funken < e.preis} onClick={() => void kaufen(e.id, e.preis)}>{sp.funken < e.preis ? `noch ${e.preis - sp.funken} ✦` : `Kaufen · ${e.preis} ✦`}</button>}
                    {kiste && <button className="knopf" disabled={laeuft || sp.funken < kistenPreis} onClick={() => void kaufen(e.id, kistenPreis, 5)}>Kiste ×{KISTE.menge} · {kistenPreis} ✦</button>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {meldung && <p className={`klein${meldung.gut ? "" : " warn"}`} role="status">{meldung.text}{meldung.editor && <> <button className="knopf" onClick={() => { onZu(); springe({ ziel: "editor" }); }}>Frisur wählen</button></>}</p>}
        <p className="klein kb-melden">{meldeFrage
          ? <>Spitzname oder Kiez unpassend? <button className="knopf warn" onClick={() => { void kiezMelden(kiez.id).then(() => setMeldung({ text: "Danke – die Moderation schaut es sich an.", gut: true })).catch(() => {}); setMeldeFrage(false); }}>Melden</button> <button className="knopf" onClick={() => setMeldeFrage(false)}>Abbrechen</button></>
          : <button className="link" onClick={() => setMeldeFrage(true)}>Kiez melden</button>}</p>
        <p className="klein">Bei Kauf sieht {kiez.spitzname} deine Figur{aussehenJetzt().spitzname ? ` und „${aussehenJetzt().spitzname}“` : ""} (48 h). <InfoKnopf titel="Einkaufen im Kiez"><ul><li>Deine Funken gehen an {kiez.spitzname}.</li><li>Gekauftes landet im Rucksack.</li><li>Essen und Getränke genießen: +{GENIESSEN.prozent} % Kiez-Einnahmen für 24 h.</li><li>Mit Markthalle ab {HANDEL.mindestKm} km weiterverkaufen – am günstigsten als Kiste.</li><li>Andenken behältst du für immer.</li></ul></InfoKnopf></p>
      </div>
    </div>,
    document.body,
  );
}

/** Bereich „Besuche“ im eigenen Kiez. */
/** erscheint erst, wenn es etwas zu tun gibt – eigener Stand (öffnen) oder Kieze zum Besuchen. */
export function KiezBesucheBereich({ eigenerStand = true }: { eigenerStand?: boolean } = {}) {
  const sp = useSpiel();
  const a = useAussehen();
  const { stand } = useKonto();
  const { offen, fehler } = useKiezOffen();
  const besuchbar = useBesuchbar();
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [gesperrt, setGesperrt] = useState(false);
  const [besuch, setBesuch] = useState<OeffentlicherKiez | null>(null);
  const angemeldet = Boolean(stand?.angemeldet);
  useEffect(() => { if (angemeldet && offen) kiezIch().then((r) => { setGesperrt(Boolean(r.kiez?.gesperrt)); }).catch(() => {}); }, [angemeldet, offen]);
  const heimat = kiezHeimat();
  const markthalle = standStufe(aktiverKiezStand(sp).gekauft) >= 3;
  if (!eigenerStand && besuchbar.length === 0 && !testmodusAktiv()) return null;
  return (
    <>
      <h3 className="pr-titel">Besuche</h3>
      {eigenerStand && <div className="einst-karte">
        <div className="einst-zeile">
          <div className="einst-text"><span>Kiez für Besuche öffnen</span>
            <span className="klein">Sichtbar für Fahrgäste an {heimat ? heimat.name : "deinem Heimathalt"}: Haltestelle, Spitzname{a.spitzname ? ` „${a.spitzname}“` : ""}, Figur, Kiez – nie deine E-Mail.</span></div>
          <div className="einst-wert"><Schalter label="Kiez für Besuche öffnen" an={offen} onChange={async (b) => {
            setHinweis(null);
            if (!angemeldet) { setHinweis("Dafür bitte anmelden."); return; }
            setHinweis(b ? await kiezOeffnen() : await kiezZumachen());
          }} /></div>
        </div>
        {(hinweis || fehler) && <p className="klein warn einst-hinweis" role="status">{hinweis ?? fehler}{!angemeldet ? <> <button className="knopf" onClick={() => springe({ ziel: "konto" })}>Zum Konto</button></> : !a.spitzname && <> <button className="knopf" onClick={() => springe({ ziel: "editor" })}>Spitzname festlegen</button></>}</p>}
        {offen && gesperrt && <p className="klein warn einst-hinweis" role="status">⚠️ Für andere ausgeblendet (Meldung) – bitte Spitznamen prüfen.</p>}
        {offen && <p className="klein einst-hinweis">🟢 Offen – Verkäufe landen in der Kasse.</p>}
      </div>}
      {testmodusAktiv() && (
        <p className="klein"><button className="knopf test-knopf" onClick={() => testKiezeErzeugen(TEST_ORTE).forEach((k) => vorbeigefahren(k))}>🧪 Test-Kieze erzeugen</button>
          {" "}Hamburg, München, Berlin, Köln, Dresden, Warnemünde – nur auf diesem Gerät, verschwinden beim Ausschalten des Testmodus.</p>
      )}
      {besuchbar.length > 0 && <>
        <h3 className="pr-titel">Unterwegs vorbeigefahren · {besuchbar.length}<InfoKnopf titel="Vorbeigefahren"><p>Kieze, an denen du vorbeigefahren bist – besuchbar bis 24 h danach.</p></InfoKnopf></h3>
        <MehrListe className="kb-liste" eintraege={besuchbar} grenze={4}>{(b) => (
          <li key={b.kiez.id}><button className="knopf" onClick={() => setBesuch(b.kiez)}>{istTestKiez(b.kiez.id) ? "🧪" : istNpcKiez(b.kiez.id) ? "🚉" : "🏠"} {b.kiez.spitzname}<span className="klein"> · {b.kiez.haltName}</span></button></li>
        )}</MehrListe>
      </>}
      {besuch && <KiezBesuchDialog kiez={besuch} onZu={() => setBesuch(null)} />}
    </>
  );
}
