/**
 * Kiez-Besuche (0026): fremden Kiez ansehen und am Stand kaufen; eigener Bereich „Besuche“ im Kiez
 * (öffnen/schließen, Einnahmen abholen, Rucksack, Handelsware für die Markthalle).
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ApiFehler, kiezAbholen, kiezIch, kiezKaufen, kiezMelden, type OeffentlicherKiez } from "./api.ts";
import { aussehen as aussehenJetzt, bereinigen, figurSvg } from "./figur.ts";
import { kiezSzene, KIEZ, ORTSCHAFTEN, standStufe } from "./kiez.ts";
import { aktiveStaerkungen, frischerRucksack, haltbarkeit, handelSetzen, npcKaufZaehlen, spielEreignis, useSpiel } from "./spiel.ts";
import { HANDEL, istNpcKiez, NPC_GRENZEN, istTestKiez, testKiezeErzeugen, TEST_ORTE, vorbeigefahren, handelErlaubt, handelsPreis, kiezHeimat, kiezOeffnen, kiezZumachen, PRODUKT_NACH_ID, useBesuchbar, useKiezOffen } from "./kiezBesuch.ts";
import { dauerhaft, GENIESSEN, KISTE, SAMMELBUCH_BONUS, saisonsAm, sammelbar, type Warenart } from "./wirtschaft.ts";

export const WARENART: Record<Warenart, string> = { getraenk: "Getränk · 3 Tage frisch", essen: "Essen · 7 Tage frisch", suess: "Süßes · 21 Tage frisch", blumen: "Blumen · 4 Tage frisch", andenken: "Andenken · für immer", frisur: "Frisur · für immer, nur beim Friseur" };
import { useKonto } from "./konto.ts";
import { useAussehen } from "./figur.ts";
import { testmodusAktiv } from "./testmodus.ts";
import { Schalter } from "./EinstellungenAnsicht.tsx";

export function KiezBesuchDialog({ kiez, onZu }: { kiez: OeffentlicherKiez; onZu: () => void }) {
  const sp = useSpiel();
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);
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
  const markthalle = standStufe(sp.gekauft) >= 3;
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
      const p = PRODUKT_NACH_ID.get(id)!;
      setMeldung({ text: `${p.symbol} gekauft – ${kiez.spitzname} freut sich. ${p.art === "frisur" ? "Neue Frisur – unter „Figur gestalten“ auswählen." : p.art === "andenken" ? "Gehört jetzt dir (Andenken verderben nie)." : menge > 1 ? `Kiste mit ${menge} Stück im Rucksack.` : "Liegt in deinem Rucksack."}`, gut: true });
    } catch (e) { setMeldung({ text: e instanceof ApiFehler ? e.message : "Kauf gerade nicht möglich", gut: false }); }
    finally { setLaeuft(false); }
  }
  return createPortal(
    <div className="modal-hg" role="dialog" aria-modal="true" aria-labelledby="kb-titel" onClick={onZu}>
      <div className="modal kiez-besuch" onClick={(e) => e.stopPropagation()}>
        <div className="kb-kopf"><strong id="kb-titel">{istNpcKiez(kiez.id) ? "🚉 Bahnhofs-Kiez" : "Kiez"} von {kiez.spitzname}</strong><span className="klein">am {kiez.haltName}{istNpcKiez(kiez.id) ? " · vom Radar betrieben" : ""}</span>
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
        {meldung && <p className={`klein${meldung.gut ? "" : " warn"}`} role="status">{meldung.text}</p>}
        <p className="klein kb-melden">{meldeFrage
          ? <>Spitzname oder Kiez unpassend? <button className="knopf warn" onClick={() => { void kiezMelden(kiez.id).then(() => setMeldung({ text: "Danke – die Moderation schaut es sich an.", gut: true })).catch(() => {}); setMeldeFrage(false); }}>Melden</button> <button className="knopf" onClick={() => setMeldeFrage(false)}>Abbrechen</button></>
          : <button className="link" onClick={() => setMeldeFrage(true)}>Kiez melden</button>}</p>
        <p className="klein">Bei einem Kauf sieht {kiez.spitzname} deine Figur{aussehenJetzt().spitzname ? ` und deinen Spitznamen „${aussehenJetzt().spitzname}“` : ""} als Besuch im Kiez (48 h). Deine Funken gehen an {kiez.spitzname}. Essen und Getränke kannst du genießen (+{GENIESSEN.prozent} % Kiez-Einnahmen für 24 h) oder – mit einer Markthalle und ab {HANDEL.mindestKm} km Entfernung – weiterverkaufen, am günstigsten als Kiste. Andenken behältst du für immer.</p>
      </div>
    </div>,
    document.body,
  );
}

/** Bereich „Besuche“ im eigenen Kiez. */
export function KiezBesucheBereich() {
  const sp = useSpiel();
  const a = useAussehen();
  const { stand } = useKonto();
  const { offen, fehler } = useKiezOffen();
  const besuchbar = useBesuchbar();
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [einnahmen, setEinnahmen] = useState<{ summe: number; anzahl: number } | null>(null);
  const [gesperrt, setGesperrt] = useState(false);
  const [besuch, setBesuch] = useState<OeffentlicherKiez | null>(null);
  const angemeldet = Boolean(stand?.angemeldet);
  useEffect(() => { if (angemeldet && offen) kiezIch().then((r) => { setEinnahmen(r.einnahmen); setGesperrt(Boolean(r.kiez?.gesperrt)); }).catch(() => {}); }, [angemeldet, offen]);
  const heimat = kiezHeimat();
  const rucksack = Object.entries(frischerRucksack(sp.rucksack)).filter(([id]) => PRODUKT_NACH_ID.has(id));
  const erlaubt = new Set(handelErlaubt(sp, heimat));
  const markthalle = standStufe(sp.gekauft) >= 3;
  const staerkungen = aktiveStaerkungen(sp).length;
  return (
    <>
      <h3 className="pr-titel">Besuche</h3>
      <div className="einst-karte">
        <div className="einst-zeile">
          <div className="einst-text"><span>Kiez für Besuche öffnen</span>
            <span className="klein">Andere Fahrgäste, die an {heimat ? heimat.name : "deinem Heimathalt"} vorbeifahren, sehen deinen Kiez mit Spitzname{a.spitzname ? ` „${a.spitzname}“` : ""} und kaufen an deinem Stand. Geteilt werden nur Haltestelle, Spitzname, Figur, Kiez und Sortiment – nie deine E-Mail.</span></div>
          <div className="einst-wert"><Schalter label="Kiez für Besuche öffnen" an={offen} onChange={async (b) => {
            setHinweis(null);
            if (!angemeldet) { setHinweis("Dafür bitte unter Einstellungen → Konto anmelden."); return; }
            setHinweis(b ? await kiezOeffnen() : await kiezZumachen());
          }} /></div>
        </div>
        {(hinweis || fehler) && <p className="klein warn einst-hinweis" role="status">{hinweis ?? fehler}</p>}
        {offen && gesperrt && <p className="klein warn einst-hinweis" role="status">Dein Kiez ist gerade für andere ausgeblendet (Meldungen oder Moderation). Bitte prüfe deinen Spitznamen – die Moderation gibt ihn danach wieder frei.</p>}
        {offen && (
          <div className="einst-zeile">
            <div className="einst-text"><span>Einnahmen von Besuchern</span><span className="klein">{einnahmen ? (einnahmen.anzahl ? `${einnahmen.anzahl} ${einnahmen.anzahl === 1 ? "Verkauf" : "Verkäufe"} · ${einnahmen.summe} ✦` : "Noch keine neuen Verkäufe") : "…"} · höchstens 40 ✦ am Tag</span></div>
            <div className="einst-wert"><button className="knopf kl-kaufen" disabled={!einnahmen?.summe} onClick={async () => {
              try { const r = await kiezAbholen(); spielEreignis({ art: "verkaeufe", summe: r.summe, anzahl: r.anzahl, verkauft: r.verkauft }); setEinnahmen({ summe: 0, anzahl: 0 }); }
              catch { setHinweis("Abholen gerade nicht möglich."); }
            }}>Abholen</button></div>
          </div>
        )}
      </div>
      {testmodusAktiv() && (
        <p className="klein"><button className="knopf test-knopf" onClick={() => testKiezeErzeugen(TEST_ORTE).forEach((k) => vorbeigefahren(k))}>🧪 Test-Kieze erzeugen</button>
          {" "}Hamburg, München, Berlin, Köln, Dresden, Warnemünde – nur auf diesem Gerät, verschwinden beim Ausschalten des Testmodus.</p>
      )}
      {besuchbar.length > 0 && <>
        <h3 className="pr-titel">Unterwegs vorbeigefahren</h3>
        <ul className="kb-liste">{besuchbar.map((b) => (
          <li key={b.kiez.id}><button className="knopf" onClick={() => setBesuch(b.kiez)}>{istTestKiez(b.kiez.id) ? "🧪" : istNpcKiez(b.kiez.id) ? "🚉" : "🏠"} {b.kiez.spitzname}<span className="klein"> · {b.kiez.haltName}</span></button></li>
        ))}</ul>
        <p className="klein">Besuchbar bis 24 h nach dem Vorbeifahren.</p>
      </>}
      <h3 className="pr-titel">Rucksack{staerkungen ? ` · 😋 gestärkt +${staerkungen * GENIESSEN.prozent} %` : ""}</h3>
      {rucksack.length === 0 ? <p className="klein leer">Leer – kaufe unterwegs in anderen Kiezen ein.</p> : (
        <ul className="kb-produkte">
          {rucksack.map(([id, w]) => {
            const p = PRODUKT_NACH_ID.get(id)!;
            const tage = Math.max(1, Math.ceil(haltbarkeit(id) - (Date.now() - w.um) / 86_400_000));
            const darf = erlaubt.has(id);
            const an = sp.handel.includes(id);
            return (
              <li key={id}>
                <span className="kb-symbol" aria-hidden>{p.symbol}</span>
                <span className="kl-text"><strong>{w.anzahl}× {p.name}</strong><span className="klein">aus {w.herkunft.haltName} · noch {tage} {tage === 1 ? "Tag" : "Tage"} frisch</span></span>
                <span className="kb-knoepfe">
                  <button className="knopf" disabled={staerkungen >= GENIESSEN.maxAktiv} title={staerkungen >= GENIESSEN.maxAktiv ? "Schon zweimal gestärkt" : undefined}
                    onClick={() => spielEreignis({ art: "geniessen", produkt: id })}>{p.art === "blumen" ? "Aufstellen" : "Genießen"}</button>
                  {markthalle && darf ? <button className={`knopf${an ? " kl-kaufen" : ""}`} aria-pressed={an} disabled={!an && sp.handel.length >= HANDEL.plaetze}
                      onClick={() => handelSetzen(an ? sp.handel.filter((x) => x !== id) : [...sp.handel, id])}>{an ? `Im Stand · ${handelsPreis(p)} ✦` : "Anbieten"}</button>
                    : <span className="klein">{markthalle ? `Handel ab ${HANDEL.mindestKm} km` : "Handel mit Markthalle"}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {besuch && <KiezBesuchDialog kiez={besuch} onZu={() => setBesuch(null)} />}
    </>
  );
}
