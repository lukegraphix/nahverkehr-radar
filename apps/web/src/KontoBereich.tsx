/**
 * Konto: Anmeldung per E-Mail-Link, Einladung, Abmelden, Konto löschen,
 * Einladungen erstellen und Moderation (nur Moderator/Admin). Auch als Startseite im Einladungsmodus.
 */
import { aktiverKiezStand } from "./kiezBesuch.ts";
import { useEffect, useState, useSyncExternalStore } from "react";
import { abmelden, antworten, ApiFehler, codeEinloesen, kontoFahrtenEntfernen, kontoSpielEntfernen, einladungErstellen, kontoLoeschen, linkAnfordern, moderationListe, moderieren, kiezModerationListe, kiezModerieren, type KiezModeration, type ModerationsEintrag } from "./api.ts";
import { einladungMerken, einladungsCode, kontoAktualisieren, useKonto } from "./konto.ts";
import { KAT_NAME } from "./Meldungen.tsx";
import { Logo } from "./Logo.tsx";
import { UiSymbol } from "./symbole.tsx";
import { uhrzeit } from "./format.ts";
import { setzen as einstellungSetzen, useEinstellungen } from "./einstellungen.ts";
import { abgleichen, syncAbonnieren, syncStatus } from "./fahrtenSync.ts";
import { spielAbgleichen } from "./spielSync.ts";
import { kofiAusKontoEntfernen } from "./kofiEntfernen.ts";
import { SAISON_SIMULATIONEN, testmodusSetzen, testpartnerSetzen, testSaison, testSaisonSetzen, testZuruecksetzen, useTestmodus, useTestpartner } from "./testmodus.ts";
import { spielEreignis, spielstand, testAllesFreischalten, testNpcBesuch, testRucksackFuellen } from "./spiel.ts";
import { ALLE_WAREN, standStufe } from "./kiez.ts";
import { BEGLEITER, HUETE, MEILENSTEINE, UMHAENGE } from "./hute.ts";
import { PRODUKTE, saisonsAm, sortiment } from "./wirtschaft.ts";
import { zufallsAussehen } from "./figur.ts";
import { Schalter } from "./EinstellungenAnsicht.tsx";
import { RechtLinks, useInstanz } from "./instanz.tsx";
import { ZugangAnfrageFormular, ZugangsAnfragenListe } from "./ZugangAnfrage.tsx";
import { EinladungsmodusZeile } from "./BetriebAnsicht.tsx";
import { FehlerberichteListe } from "./FehlerMelden.tsx";
import { abmeldenMitAufraeumen } from "./kontoBindung.ts";

/** Opt-in: Meine Fahrten mit dem Konto sichern. Ausschalten entfernt alle Kopien auf dem Server. */
function FahrtenSichern() {
  const e = useEinstellungen();
  const st = useSyncExternalStore(syncAbonnieren, syncStatus, syncStatus);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const info = !e.fahrtenSync ? "Gemerkte Fahrten überstehen Neuinstallation und Gerätewechsel. Gespeichert werden Start, Ziel und Zeiten bis 24 h nach Fahrtende."
    : st.zustand === "laeuft" ? "Wird abgeglichen …"
    : st.zustand === "fehler" ? `Abgleich fehlgeschlagen – wird nachgeholt${st.text ? ` (${st.text})` : ""}`
    : st.um ? `Gesichert · zuletzt ${uhrzeit(new Date(st.um).toISOString())}` : "An";
  return (
    <>
      <div className="einst-zeile">
        <div className="einst-text"><span>Fahrten mit Konto sichern</span><span className={`klein${st.zustand === "fehler" && e.fahrtenSync ? " warn" : ""}`}>{info}</span></div>
        <div className="einst-wert">
          <Schalter label="Fahrten mit Konto sichern" an={e.fahrtenSync} onChange={async (b) => {
            setHinweis(null);
            if (b) { einstellungSetzen({ fahrtenSync: true }); await abgleichen(); return; }
            einstellungSetzen({ fahrtenSync: false });
            try { const r = await kontoFahrtenEntfernen(); setHinweis(`Aus. ${r.entfernt} ${r.entfernt === 1 ? "Kopie" : "Kopien"} im Konto gelöscht – die Fahrten bleiben auf diesem Gerät.`); }
            catch { setHinweis("Aus. Kopien im Konto konnten gerade nicht gelöscht werden – bitte später erneut ein- und ausschalten."); }
          }} />
        </div>
      </div>
      {hinweis && <p className="klein einst-hinweis" role="status">{hinweis}</p>}
    </>
  );
}

/** Opt-in: Funken, Stempel, Kiez, Figur und Heimathalte mit dem Konto sichern (inkl. Heimathalte). */
function SpielSichern() {
  const e = useEinstellungen();
  const [hinweis, setHinweis] = useState<string | null>(null);
  return (
    <>
      <div className="einst-zeile">
        <div className="einst-text"><span>Mein Radar mit Konto sichern</span><span className="klein">Funken, Stempelheft, Kiez, Figur, deine Heimathalte (Haltestelle, keine Adresse) und deine Einstellungen samt „Fahrten mit Konto sichern“ – auch auf anderen Geräten. Ausschalten löscht die Kopie im Konto.</span></div>
        <div className="einst-wert">
          <Schalter label="Mein Radar mit Konto sichern" an={e.spielSync} onChange={async (b) => {
            setHinweis(null);
            if (b) { einstellungSetzen({ spielSync: true }); await spielAbgleichen(); setHinweis("An. Dein Fortschritt ist gesichert."); return; }
            einstellungSetzen({ spielSync: false });
            try { await kontoSpielEntfernen(); setHinweis("Aus. Kopie im Konto gelöscht – dein Fortschritt bleibt auf diesem Gerät."); }
            catch { setHinweis("Aus. Die Kopie im Konto konnte gerade nicht gelöscht werden – bitte später erneut ein- und ausschalten."); }
          }} />
        </div>
      </div>
      {hinweis && <p className="klein einst-hinweis" role="status">{hinweis}</p>}
    </>
  );
}

/** Admin entfernt die eigenen Ko-fi-Stücke (auch im Livemodus), um das Abholen erneut zu testen. */
function KofiEntfernenZeile() {
  const [frage, setFrage] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  return (
    <div className="einst-zeile">
      <div className="einst-text"><span>💛 Ko-fi-Stücke entfernen</span><span className="klein">{meldung ?? "Aus deinem Konto – danach wie ohne Mitgliedschaft. Erneut testen: Betrieb → Mitgliedschaft simulieren."}</span></div>
      <div className="einst-wert admin-knoepfe">{frage
        ? <><button className="knopf warn" onClick={async () => { setFrage(false); try { const n = await kofiAusKontoEntfernen(); setMeldung(`${n} Stück${n === 1 ? "" : "e"} entfernt.`); } catch { setMeldung("Ging gerade nicht – später erneut."); } }}>Ja, entfernen</button><button className="knopf" onClick={() => setFrage(false)}>Nein</button></>
        : <button className="knopf warn" onClick={() => { setMeldung(null); setFrage(true); }}>Entfernen</button>}</div>
    </div>
  );
}

/** Admin: Live-/Testmodus. Im Testmodus eigener Spielstand, Funken zum Testen, Fahrt-Simulation in der Begleitung. */
function AdminTest() {
  const an = useTestmodus();
  const partner = useTestpartner();
  return (
    <>
      <div className="einst-zeile">
        <div className="einst-text"><span>🧪 Testmodus</span><span className="klein">{an ? "An: eigener Test-Spielstand, keine Konto-Sicherung. In der Begleitung kannst du eine Fahrt simulieren." : "Aus: Livemodus. Nur für Admins sichtbar."}</span></div>
        <div className="einst-wert"><Schalter label="Testmodus" an={an} onChange={(b) => testmodusSetzen(b)} /></div>
      </div>
      <KofiEntfernenZeile />
      {an && (
        <div className="einst-zeile einst-zeile-block">
          <div className="einst-text"><span>Saison simulieren</span><span className="klein">Feste und Jahreszeiten vorab ansehen: Laden, Deko, Stand-Produkte und Kiez verhalten sich wie zu dieser Zeit. Nur im Testmodus.</span></div>
          <div className="ed-chips" role="radiogroup" aria-label="Saison simulieren">
            {SAISON_SIMULATIONEN.map((x) => <button key={x.id} role="radio" aria-checked={testSaison() === x.id} className="ed-chip" onClick={() => testSaisonSetzen(x.id)}>{x.name}</button>)}
          </div>
        </div>
      )}
      {an && (
        <div className="einst-zeile">
          <div className="einst-text"><span>Testpartner</span><span className="klein">Ein simulierter Partner steht neben deiner Figur und fährt in der simulierten Begleitung mit: Wagen zu zweit, Herzen und +10 ✦ im Test-Spielstand.</span></div>
          <div className="einst-wert"><Schalter label="Testpartner" an={partner} onChange={(b) => testpartnerSetzen(b)} /></div>
        </div>
      )}
      {an && (
        <div className="einst-zeile">
          <div className="einst-text"><span>Testmodus zurücksetzen</span><span className="klein">Test-Spielstand, Figur, Outfits und Kieze löschen. Entfernt auch deine Ko-fi-Stücke aus dem Konto.</span></div>
          <div className="einst-wert admin-knoepfe"><button className="knopf warn" onClick={async () => { await kofiAusKontoEntfernen().catch(() => 0); await testZuruecksetzen(); }}>Zurücksetzen</button></div>
        </div>
      )}
      {an && (
        <div className="einst-zeile">
          <div className="einst-text"><span>Funken zum Testen</span><span className="klein">Nur im Test-Spielstand.</span></div>
          <div className="einst-wert admin-knoepfe">
            <button className="knopf" onClick={() => spielEreignis({ art: "test", plus: 100 })}>+100 ✦</button>
            <button className="knopf" onClick={() => spielEreignis({ art: "test", plus: 1000 })}>+1000 ✦</button>
          </div>
        </div>
      )}
      {an && (
        <div className="einst-zeile">
          <div className="einst-text"><span>Alles freischalten</span><span className="klein">Alle Kiez-Teile, Ausrüstung, Hüte, Umhänge, Begleiter (auch Saison- und Auszeichnungsstücke) und Andenken – nur im Test-Spielstand.</span></div>
          <div className="einst-wert admin-knoepfe">
            <button className="knopf" onClick={() => testAllesFreischalten(
              [...ALLE_WAREN.map((w) => w.id), ...HUETE.map((h) => h.id), ...UMHAENGE.map((h) => h.id), ...BEGLEITER.map((h) => h.id)],
              MEILENSTEINE.map((m) => m.id), PRODUKTE.filter((p) => p.art === "andenken" || p.art === "frisur").map((p) => p.id))}>Freischalten</button>
          </div>
        </div>
      )}
      {an && (
        <div className="einst-zeile">
          <div className="einst-text"><span>Rucksack füllen</span><span className="klein">Waren aus Hamburg, Bayern, Dresden, von der Küste und aus Leipzig – zum Testen von Genießen und Handel (Markthalle, ab 50 km).</span></div>
          <div className="einst-wert admin-knoepfe">
            <button className="knopf" onClick={() => testRucksackFuellen([
              { id: "franzbroetchen", anzahl: 5, herkunft: { haltName: "Hamburg Hbf", lat: 53.553, lon: 10.007 } },
              { id: "brezn", anzahl: 5, herkunft: { haltName: "München Hbf", lat: 48.14, lon: 11.558 } },
              { id: "eierschecke", anzahl: 3, herkunft: { haltName: "Dresden Hbf", lat: 51.04, lon: 13.732 } },
              { id: "fischbroetchen", anzahl: 3, herkunft: { haltName: "Rostock Hbf", lat: 54.078, lon: 12.131 } },
              { id: "lerche", anzahl: 2, herkunft: { haltName: "Leipzig Hbf", lat: 51.345, lon: 12.382 } },
              { id: "tee", anzahl: 2, herkunft: { haltName: "Leipzig Hbf", lat: 51.345, lon: 12.382 } },
            ])}>Füllen</button>
          </div>
        </div>
      )}
      {an && (
        <div className="einst-zeile">
          <div className="einst-text"><span>NPC-Besuch</span><span className="klein">Ein erfundener Fahrgast kauft an deinem Stand und erscheint in deinem Kiez.</span></div>
          <div className="einst-wert admin-knoepfe">
            <button className="knopf" onClick={() => {
              const namen = ["Pendlerin Paula", "Nachtbus-Nick", "Tram-Toni", "S-Bahn-Sam", "Opa Otto", "Radlerin Rike"];
              const s = aktiverKiezStand();
              const so = sortiment(Math.max(1, standStufe(s.gekauft)), { saisons: saisonsAm(new Date()), ortsMerkmale: [], heimat: null });
              const p = so[Math.floor(Math.random() * so.length)]!;
              testNpcBesuch(namen[Math.floor(Math.random() * namen.length)]!, zufallsAussehen(), p.id, p.preis);
            }}>Besuch schicken</button>
          </div>
        </div>
      )}
    </>
  );
}

const ROLLE = { nutzer: "Fahrgast", moderator: "Moderation", admin: "Verwaltung", betreiber: "Verkehrsunternehmen" } as const;

function AnmeldeFormular({ gross, onAnfragen }: { gross?: boolean; onAnfragen?: (email: string) => void }) {
  const { stand } = useKonto();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState(() => einladungsCode() ?? "");
  const [codeOffen, setCodeOffen] = useState(() => Boolean(einladungsCode()));
  const [sendet, setSendet] = useState(false);
  const [gesendet, setGesendet] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  if (stand && !stand.mailBereit) return <p className="klein">Anmeldung ist auf diesem Server noch nicht eingerichtet (E-Mail-Versand fehlt).</p>;
  async function senden(form: HTMLFormElement) {
    // Werte direkt aus den Feldern lesen: iOS-Autofill löst nicht immer onChange aus
    const f = new FormData(form);
    const adresse = String(f.get("email") ?? email).trim();
    const einl = String(f.get("einladung") ?? code).trim();
    setEmail(adresse); setCode(einl); setFehler(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse)) { setFehler("Bitte zuerst deine E-Mail-Adresse eingeben – dorthin schicken wir den Anmeldecode."); return; }
    setSendet(true);
    try {
      const r = await linkAnfordern(adresse, einl || null);
      if (einl) einladungMerken(einl);
      setGesendet(r.hinweis);
    } catch (e) { setFehler(e instanceof ApiFehler ? e.message : "Senden fehlgeschlagen"); }
    finally { setSendet(false); }
  }
  if (gesendet) return <CodeEingabe email={email} gross={gross} onZurueck={() => setGesendet(null)} einladungsModus={!stand?.registrierungFrei} onAnfragen={onAnfragen ? () => onAnfragen(email) : undefined} />;
  return (
    <form className="anmelde-form" noValidate onSubmit={(e) => { e.preventDefault(); void senden(e.currentTarget); }}>
      <p className="anmelde-schritte klein"><strong>1.</strong> E-Mail eingeben{codeOffen ? <> · <strong>2.</strong> Einladungscode</> : null} · <strong>{codeOffen ? 3 : 2}.</strong> Code aus der Mail eingeben</p>
      <label>E-Mail-Adresse
        <input name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@beispiel.de" />
      </label>
      {codeOffen ? (
        <label>Einladungscode
          <input name="einladung" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="aus deiner Einladung" />
        </label>
      ) : <button type="button" className="link" onClick={() => setCodeOffen(true)}>Ich habe einen Einladungscode</button>}
      {fehler && <p className="hinweis fehler">{fehler}</p>}
      <button className="primaer" type="submit" disabled={sendet}>{sendet ? "Sende …" : code.trim() ? "Registrieren – Code senden" : stand?.registrierungFrei ? "Anmelden oder registrieren – Code senden" : "Anmelden – Code senden"}</button>
      <p className="klein">{stand?.registrierungFrei ? "Kein Passwort: Du bekommst einen 6-stelligen Code per Mail (15 Minuten gültig). Ist die Adresse neu, legen wir damit dein Konto an – gespeichert werden nur Adresse und Rolle." : stand?.zugang === "invite" || !stand ? "Kein Passwort: Ist deine Adresse eingeladen oder schon registriert, bekommst du einen 6-stelligen Code per Mail (15 Minuten gültig)." : "Kein Passwort: Hast du schon ein Konto oder eine Einladung, bekommst du einen 6-stelligen Code per Mail (15 Minuten gültig). Neue Konten gibt es gerade nur mit Einladung."}</p>
    </form>
  );
}

/**
 * Code aus der Mail eingeben – funktioniert auch in der Home-Bildschirm-App (iOS öffnet Links aus Mail in Safari,
 * dessen Anmeldung die App nicht sieht). autocomplete=one-time-code: iOS schlägt den Code über der Tastatur vor.
 */
function CodeEingabe({ email, gross, onZurueck, einladungsModus = false, onAnfragen }: { email: string; gross?: boolean; onZurueck: () => void; einladungsModus?: boolean; onAnfragen?: () => void }) {
  const [code, setCode] = useState("");
  const [pruefe, setPruefe] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  async function pruefen(wert: string) {
    const c = wert.replace(/\D/g, "");
    if (c.length !== 6) { setFehler("Der Code hat 6 Ziffern."); return; }
    setPruefe(true); setFehler(null);
    try { await codeEinloesen(email, c); einladungMerken(null); await kontoAktualisieren(); }
    catch (e) { setFehler(e instanceof ApiFehler ? e.message : "Prüfen fehlgeschlagen"); setPruefe(false); }
  }
  return (
    <form className="anmelde-form code-form" noValidate onSubmit={(e) => { e.preventDefault(); void pruefen(String(new FormData(e.currentTarget).get("code") ?? code)); }}>
      <div className="anmelde-ok" role="status">
        <UiSymbol name="brief" groesse={gross ? 40 : 28} />
        {einladungsModus
          ? <div><strong>Wenn {email} eingeladen ist oder ein Konto hat, kommt gleich ein Code.</strong><p className="klein">Gib den 6-stelligen Code aus der Mail hier ein (15 Minuten gültig). Schau auch im Spam-Ordner. Kommt nach ein paar Minuten nichts, ist die Adresse noch nicht eingeladen – dann frag einfach Zugang an.</p></div>
          : <div><strong>Code an {email} geschickt</strong><p className="klein">Gib den 6-stelligen Code aus der Mail hier ein. Er gilt 15 Minuten. Keine Mail? Schau im Spam-Ordner nach.</p></div>}
      </div>
      <label>Anmeldecode
        <input name="code" className="code-feld" value={code} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={7} placeholder="123456" autoFocus
          onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) void pruefen(v); }} />
      </label>
      {fehler && <p className="hinweis fehler">{fehler}</p>}
      <button className="primaer" type="submit" disabled={pruefe}>{pruefe ? "Prüfe …" : "Anmelden"}</button>
      <button type="button" className="link" onClick={onZurueck}>Andere Adresse / Code neu senden</button>
      {einladungsModus && onAnfragen && <button type="button" className="link" onClick={onAnfragen}>Keine Mail bekommen? Zugang anfragen</button>}
    </form>
  );
}

/** Vollbild im Einladungsmodus, solange niemand angemeldet ist. */
export function AnmeldeSeite({ meldung }: { meldung: { art: string; text: string } | null }) {
  const i = useInstanz();
  const [anfrage, setAnfrage] = useState<{ offen: boolean; email: string }>({ offen: false, email: "" });
  const frei = Boolean(useKonto().stand?.registrierungFrei);
  return (
    <div className="anmelde-seite">
      <div className="anmelde-box">
        <Logo groesse={72} />
        <h1>Nahverkehr-Radar</h1>
        <p className="anmelde-unter">Abfahrten, Routen und Begleitung für ganz Deutschland. {frei ? <>Zum Nutzen bitte anmelden – ein Konto bekommst du direkt mit deiner E-Mail-Adresse.</> : <>Diese Demo ist <strong>nur mit Einladung</strong> nutzbar.</>}</p>
        {meldung && <p className={`hinweis ${meldung.art === "fehler" ? "fehler" : "info"}`} role="status">{meldung.text}</p>}
        <h2 className="anmelde-abschnitt">{frei ? "Anmelden oder Konto anlegen" : "Schon eingeladen oder registriert?"}</h2>
        <AnmeldeFormular gross onAnfragen={frei ? undefined : (email) => setAnfrage({ offen: true, email })} />
        {!frei && <>
          <h2 className="anmelde-abschnitt">Noch keine Einladung?</h2>
          {/* Demo nur mit Einladung: wer keine hat, kann mit Zweck anfragen */}
          <ZugangAnfrageFormular key={anfrage.email} offenStart={anfrage.offen} emailStart={anfrage.email} />
        </>}
        <p className="klein anmelde-selbst">Oder selbst betreiben: Die App ist frei (AGPL-3.0) – <a href={i.quellcode} target="_blank" rel="noopener">Quellcode und Anleitung</a>.</p>
        <RechtLinks />
      </div>
    </div>
  );
}

function EinladungErstellen() {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [kopiert, setKopiert] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  return (
    <div className="einladung-neu">
      <label>Für E-Mail (optional)
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="leer = beliebige Adresse" />
      </label>
      <button className="knopf haupt" onClick={async () => {
        setFehler(null); setKopiert(false);
        try { const r = await einladungErstellen(email ? { email } : {}); setLink(r.link ?? r.code); }
        catch (e) { setFehler((e as Error).message); }
      }}>Einladung erstellen</button>
      {link && (
        <div className="einladung-link">
          <code>{link}</code>
          <button className="knopf" onClick={async () => {
            try { if (navigator.share) await navigator.share({ title: "Einladung Nahverkehr-Radar", url: link }); else { await navigator.clipboard.writeText(link); setKopiert(true); } }
            catch { /* abgebrochen */ }
          }}>{kopiert ? "Kopiert" : "Teilen"}</button>
          <span className="klein">Gilt 14 Tage, einmal nutzbar.</span>
        </div>
      )}
      {fehler && <p className="hinweis fehler">{fehler}</p>}
    </div>
  );
}

function AntwortFeld({ id, onFertig }: { id: string; onFertig: () => void }) {
  const [text, setText] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  return (
    <div className="antwort-feld">
      <textarea value={text} maxLength={280} rows={3} onChange={(e) => setText(e.target.value)} placeholder="z. B. Fahrt fällt wegen Fahrzeugstörung aus, nächste Fahrt 10:20." aria-label="Antwort" />
      <span className="klein">{280 - text.length} Zeichen · erscheint öffentlich mit eurem Namen</span>
      {fehler && <p className="hinweis fehler">{fehler}</p>}
      <button className="knopf haupt" disabled={text.trim().length < 2} onClick={async () => { try { await antworten(id, text.trim()); onFertig(); } catch (e) { setFehler((e as Error).message); } }}>Antwort veröffentlichen</button>
    </div>
  );
}

/** Kieze moderieren: gemeldete/gesperrte zuerst; Sperren blendet sofort aus. */
function KiezModerationListe() {
  const [liste, setListe] = useState<KiezModeration[] | null>(null);
  const laden = () => kiezModerationListe().then((r) => setListe(r.kieze)).catch(() => setListe([]));
  useEffect(() => { void laden(); }, []);
  return (
    <>
      <h2>Geöffnete Kieze</h2>
      <p className="klein">Spitzname, Haltestelle und Meldungen. Ab 3 Meldungen wird ein Kiez automatisch ausgeblendet. Freigeben löscht die Meldungen.</p>
      {liste?.length === 0 && <p className="leer">Keine geöffneten Kieze.</p>}
      <ul className="mod-liste">
        {liste?.map((k) => (
          <li key={k.id} className={k.gesperrt ? "ausgeblendet" : ""}>
            <div><strong>{k.spitzname}</strong><span className="klein">{k.haltName} · {k.meldungen} {k.meldungen === 1 ? "Meldung" : "Meldungen"}{k.gesperrt ? ` · ausgeblendet (${k.grund ?? "Moderation"})` : ""}</span></div>
            <span className="mod-knoepfe"><button className={`knopf${k.gesperrt ? "" : " warn"}`} onClick={async () => { await kiezModerieren(k.id, k.gesperrt ? "freigeben" : "sperren").catch(() => {}); void laden(); }}>{k.gesperrt ? "Freigeben" : "Ausblenden"}</button></span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ModerationAnsicht({ onZurueck }: { onZurueck: () => void }) {
  const { stand } = useKonto();
  const rolle = stand?.konto?.rolle ?? "nutzer";
  const darfModerieren = rolle === "moderator" || rolle === "admin";
  const darfAntworten = rolle === "betreiber" || rolle === "admin";
  const [antwortAuf, setAntwortAuf] = useState<string | null>(null);
  const [liste, setListe] = useState<ModerationsEintrag[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = () => moderationListe().then((r) => setListe(r.meldungen)).catch((e: Error) => setFehler(e.message));
  useEffect(() => { void laden(); }, []);
  return (
    <section aria-label="Moderation" className="moderation">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Einstellungen</button>
      {darfModerieren && <ZugangsAnfragenListe />}
      {darfModerieren && <FehlerberichteListe />}
      <h2>Meldungen der letzten 7 Tage</h2>
      <p className="klein">{darfModerieren ? "Autor nur als Kürzel. Ausblenden entfernt eine Meldung sofort aus allen Ansichten; jede Aktion wird 30 Tage protokolliert." : "Antworten erscheinen öffentlich als „Antwort · " + (stand?.konto?.betreiberName ?? "Verkehrsunternehmen") + "“ bei der Meldung."}</p>
      {fehler && <p className="hinweis fehler">{fehler}</p>}
      {liste?.length === 0 && <p className="leer">Keine Meldungen.</p>}
      <ul className="mod-liste">
        {liste?.map((m) => (
          <li key={m.id} className={m.status !== "aktiv" ? "ausgeblendet" : ""}>
            <div><strong>{m.linie} · {KAT_NAME[m.kategorie as keyof typeof KAT_NAME] ?? m.kategorie}{m.minuten !== null && ` · ${m.minuten} min`}</strong>
              <span className="klein">{m.haltName} · {uhrzeit(m.beobachtetUm)} · Autor {m.autor} · Stimmen {m.stimmen}</span>
              {m.grund && <span className="mod-grund">„{m.grund}“</span>}</div>
            <span className="mod-knoepfe">
              {darfAntworten && m.status === "aktiv" && <button className="knopf" aria-expanded={antwortAuf === m.id} onClick={() => setAntwortAuf(antwortAuf === m.id ? null : m.id)}>Antworten</button>}
              {darfModerieren && <button className={`knopf${m.status === "aktiv" ? " warn" : ""}`} onClick={async () => { await moderieren(m.id, m.status === "aktiv" ? "ausblenden" : "einblenden").catch(() => {}); void laden(); }}>
                {m.status === "aktiv" ? "Ausblenden" : "Einblenden"}</button>}
            </span>
            {antwortAuf === m.id && <AntwortFeld id={m.id} onFertig={() => { setAntwortAuf(null); void laden(); }} />}
          </li>
        ))}
      </ul>
      {darfModerieren && <KiezModerationListe />}
    </section>
  );
}

/** Inhalt der Gruppe „Konto“ in den Einstellungen. */
/** teil „konto“: Anmeldung, Sicherung, Löschen; teil „verwaltung“: Admin-, Moderations- und Betreiberfunktionen. */
export function KontoBereich({ onModeration, onBetrieb, teil = "konto" }: { onModeration: () => void; onBetrieb?: () => void; teil?: "konto" | "verwaltung" }) {
  const { stand, fehler } = useKonto();
  const [frage, setFrage] = useState(false);
  const [einladen, setEinladen] = useState(false);
  if (!stand) return <p className="klein">{fehler ? "Kontostatus nicht abrufbar." : "lädt …"}</p>;
  if (!stand.konto) {
    if (teil === "verwaltung") return null;
    return (
      <div className="konto-aus">
        <p className="klein einst-hinweis">Ein Konto brauchst du nur zum Melden von Beobachtungen{stand.zugang === "invite" ? " und während der Testphase" : ""}. Merken, Begleiten und Erinnerungen funktionieren ohne.</p>
        <AnmeldeFormular />
        {!stand.registrierungFrei && <ZugangAnfrageFormular />}
      </div>
    );
  }
  const k = stand.konto;
  const mod = k.rolle === "moderator" || k.rolle === "admin";
  const betreiber = k.rolle === "betreiber";
  if (teil === "verwaltung") return (
    <>
      {k.rolle === "admin" && <>
        <EinladungsmodusZeile />
        {onBetrieb && <button className="einst-link" onClick={onBetrieb}><UiSymbol name="info" groesse={18} /> Betrieb: Statistik und Serverleistung <UiSymbol name="rechts" groesse={16} /></button>}
        <AdminTest />
      </>}
      {betreiber && <button className="einst-link" onClick={onModeration}><UiSymbol name="melden" groesse={18} /> Fahrgastmeldungen beantworten <UiSymbol name="rechts" groesse={16} /></button>}
      {mod && (
        <>
          <div className="einst-zeile">
            <div className="einst-text"><span>Freunde einladen</span><span className="klein">Link für die Testphase</span></div>
            <div className="einst-wert"><button className="knopf" aria-expanded={einladen} onClick={() => setEinladen(!einladen)}>{einladen ? "Schließen" : "Einladen"}</button></div>
          </div>
          {einladen && <EinladungErstellen />}
          <button className="einst-link" onClick={onModeration}><UiSymbol name="schild" groesse={18} /> Zugangsanfragen, Fehlerberichte, Meldungen <UiSymbol name="rechts" groesse={16} /></button>
        </>
      )}
    </>
  );
  return (
    <>
      <div className="einst-zeile">
        <div className="einst-text"><span className="konto-mail"><UiSymbol name="person" groesse={18} /> {k.email}</span><span className="klein">{ROLLE[k.rolle]}{k.betreiberName ? ` · ${k.betreiberName}` : ""}</span></div>
        <div className="einst-wert"><button className="knopf" onClick={() => void abmeldenMitAufraeumen(async () => { await abgleichen(); await spielAbgleichen(); })}>Abmelden</button></div>
      </div>
      <FahrtenSichern />
      <SpielSichern />
      <div className="einst-zeile">
        <div className="einst-text"><span>Konto löschen</span><span className="klein">Entfernt Adresse, Sitzungen, Meldungen und Stimmen sofort</span></div>
        <div className="einst-wert">
          {!frage ? <button className="knopf warn" onClick={() => setFrage(true)}>Löschen</button> : (
            <span className="fk-frage"><button className="knopf warn" onClick={async () => { await kontoLoeschen().catch(() => {}); setFrage(false); await kontoAktualisieren(); }}>Ja, endgültig</button>
              <button className="knopf" onClick={() => setFrage(false)}>Nein</button></span>
          )}
        </div>
      </div>
    </>
  );
}
