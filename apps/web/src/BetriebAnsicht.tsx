/**
 * Betrieb für Admins: Einladungsmodus schalten, Nutzungszahlen und Leistung des Servers.
 * Messung alle 5 Minuten auf dem Server; bei Auffälligkeiten geht ein Bericht per Mail raus.
 */
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { adminExtras, adminKofiSimulieren, adminGeschenke, adminSchenken, betriebBerichtSenden, betriebLaden, betriebZugangSetzen, type BetriebAntwort, type GeschenkGesendet, type Messwerte } from "./api.ts";
import { useFreunde } from "./freunde.ts";
import { kontoAktualisieren, useKonto } from "./konto.ts";
import { Schalter } from "./EinstellungenAnsicht.tsx";
import { UiSymbol } from "./symbole.tsx";
import { uhrzeit } from "./format.ts";
import { useInstanz } from "./instanz.tsx";

const gb = (b: number | null) => (b == null ? "–" : `${(b / 1024 ** 3).toFixed(1)} GB`);
const pz = (teil: number, ganz: number) => (ganz > 0 ? Math.round((teil / ganz) * 100) : 0);

/** Einladungsmodus = nur mit Anmeldung nutzbar und neue Konten nur mit Einladung. Aus = offen lesen, frei registrieren. */
export function EinladungsmodusZeile() {
  const { stand } = useKonto();
  const [sendet, setSendet] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  if (!stand) return null;
  const an = stand.zugang === "invite" && !stand.registrierungFrei;
  const gemischt = (stand.zugang === "invite") === Boolean(stand.registrierungFrei);
  const setzen = async (z: { nurMitAnmeldung: boolean; registrierungFrei: boolean }) => {
    setSendet(true); setFehler(null);
    try { await betriebZugangSetzen(z); await kontoAktualisieren(); } catch (e) { setFehler((e as Error).message); } finally { setSendet(false); }
  };
  return (
    <>
      <div className="einst-zeile">
        <div className="einst-text"><span>Einladungsmodus</span>
          <span className="klein">{an ? "An: Nutzung nur angemeldet, neue Konten nur mit Einladung oder angenommener Anfrage."
            : gemischt ? `Gemischt: ${stand.zugang === "invite" ? "nur angemeldet nutzbar" : "Lesen ohne Konto"}, neue Konten ${stand.registrierungFrei ? "frei" : "nur mit Einladung"}.`
            : "Aus: Lesen ohne Konto, jeder kann sich mit E-Mail ein Konto anlegen."}</span></div>
        <div className="einst-wert"><Schalter an={an} label="Einladungsmodus" onChange={(b) => { if (!sendet) void setzen({ nurMitAnmeldung: b, registrierungFrei: !b }); }} /></div>
      </div>
      {fehler && <p className="hinweis fehler">{fehler}</p>}
    </>
  );
}

/** Linie über die Zeit mit Grenzwert und Anzeige beim Zeigen (Finger oder Maus). */
function Verlauf({ titel, punkte, grenze, einheit, nachkomma = 0 }: { titel: string; punkte: { t: string; v: number | null }[]; grenze?: number; einheit: string; nachkomma?: number }) {
  const [wahl, setWahl] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const B = 320, H = 90, R = 4;
  const werte = punkte.map((p) => p.v ?? 0);
  const max = Math.max(1e-9, grenze ? grenze * 1.15 : 0, ...werte) * 1.05;
  const x = (i: number) => (punkte.length <= 1 ? B / 2 : R + (i / (punkte.length - 1)) * (B - 2 * R));
  const y = (v: number) => H - R - (v / max) * (H - 2 * R);
  const pfad = punkte.map((p, i) => (p.v == null ? null : `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`)).filter(Boolean).join(" ");
  const zeigen = (e: RPointerEvent<SVGSVGElement>) => {
    const r = ref.current?.getBoundingClientRect(); if (!r || !punkte.length) return;
    const i = Math.round(((e.clientX - r.left) / r.width) * (punkte.length - 1));
    setWahl(Math.max(0, Math.min(punkte.length - 1, i)));
  };
  const p = wahl != null ? punkte[wahl] : punkte[punkte.length - 1];
  const fmt = (v: number | null) => (v == null ? "–" : `${v.toFixed(nachkomma)}${einheit}`);
  return (
    <figure className="bt-verlauf">
      <figcaption><span>{titel}</span><span className="klein">{p ? `${wahl != null ? `${new Date(p.t).toLocaleDateString("de-DE", { day: "numeric", month: "numeric" })} ${uhrzeit(p.t)}: ` : "jetzt "}${fmt(p.v)}` : "noch keine Messung"}</span></figcaption>
      <svg ref={ref} viewBox={`0 0 ${B} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${titel}, ${punkte.length} Messungen, zuletzt ${fmt(punkte[punkte.length - 1]?.v ?? null)}`}
        onPointerMove={zeigen} onPointerDown={zeigen} onPointerLeave={() => setWahl(null)}>
        <line x1={0} x2={B} y1={H - R} y2={H - R} className="bt-achse" />
        {grenze != null && <line x1={0} x2={B} y1={y(grenze)} y2={y(grenze)} className="bt-grenze" />}
        {pfad && <polyline points={pfad} className="bt-linie" vectorEffect="non-scaling-stroke" />}
        {wahl != null && <line x1={x(wahl)} x2={x(wahl)} y1={0} y2={H} className="bt-fadenkreuz" vectorEffect="non-scaling-stroke" />}
      </svg>
      {grenze != null && <span className="klein bt-legende"><i className="bt-grenze-muster" /> Alarmgrenze {grenze}{einheit}</span>}
    </figure>
  );
}

function TageBalken({ tage, feld, titel }: { tage: BetriebAntwort["statistik"]["tage"]; feld: "besucher" | "neu" | "angemeldet"; titel: string }) {
  const [wahl, setWahl] = useState<number | null>(null);
  const max = Math.max(1, ...tage.map((t) => t[feld]));
  const t = wahl != null ? tage[wahl] : tage[tage.length - 1];
  return (
    <figure className="bt-verlauf">
      <figcaption><span>{titel}</span><span className="klein">{t ? `${new Date(`${t.tag}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" })}: ${t[feld]}` : ""}</span></figcaption>
      <div className="bt-balken" role="img" aria-label={`${titel} der letzten ${tage.length} Tage`} onPointerLeave={() => setWahl(null)}>
        {tage.map((d, i) => (
          <span key={d.tag} className={wahl === i ? "gewaehlt" : ""} onPointerEnter={() => setWahl(i)} onPointerDown={() => setWahl(i)} title={`${d.tag}: ${d[feld]}`}>
            <i style={{ height: `${Math.max(d[feld] ? 4 : 0, (d[feld] / max) * 100)}%` }} />
          </span>
        ))}
      </div>
    </figure>
  );
}

function Kachel({ zahl, text, warn = false }: { zahl: string | number; text: string; warn?: boolean }) {
  return <div className={`bt-kachel${warn ? " warn" : ""}`}><strong>{zahl}</strong><span>{text}</span></div>;
}

/** Funken schenken – an einen Freund oder an ein bestehendes Konto per E-Mail-Adresse. */
function FunkenSchenken() {
  const fr = useFreunde();
  const [an, setAn] = useState<"freund" | "email">("freund");
  const [freund, setFreund] = useState("");
  const [email, setEmail] = useState("");
  const [anzahl, setAnzahl] = useState(50);
  const [grund, setGrund] = useState("");
  const [mail, setMail] = useState(true);
  const [liste, setListe] = useState<GeschenkGesendet[]>([]);
  const [grenze, setGrenze] = useState(500);
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);
  const [sendet, setSendet] = useState(false);
  const laden = () => adminGeschenke().then((r) => { setListe(r.geschenke); setGrenze(r.grenzen.maxJeGeschenk); }).catch(() => {});
  useEffect(() => { void laden(); }, []);
  const ok = anzahl >= 1 && anzahl <= grenze && (an === "freund" ? Boolean(freund) : /^\S+@\S+\.\S+$/.test(email.trim()));
  return (
    <div className="einst-karte bt-geschenk">
      <div className="bt-zeitraum" role="group" aria-label="Empfänger">
        <button className={`knopf${an === "freund" ? " aktiv" : ""}`} aria-pressed={an === "freund"} onClick={() => setAn("freund")}>An einen Freund</button>
        <button className={`knopf${an === "email" ? " aktiv" : ""}`} aria-pressed={an === "email"} onClick={() => setAn("email")}>Per E-Mail-Adresse</button>
      </div>
      {an === "freund"
        ? (fr.freunde.length
          ? <label className="feld">Freund<select value={freund} onChange={(e) => setFreund(e.target.value)}><option value="">– auswählen –</option>{fr.freunde.map((f) => <option key={f.id} value={f.id}>{f.spitzname}{f.beziehung === "partner" ? " 💞" : ""}</option>)}</select></label>
          : <p className="klein">Du hast noch keine Freunde in der App.</p>)
        : <label className="feld">E-Mail-Adresse eines bestehenden Kontos<input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
      <label className="feld">Funken (1–{grenze})<input type="number" inputMode="numeric" min={1} max={grenze} value={anzahl} onChange={(e) => setAnzahl(Math.round(Number(e.target.value) || 0))} /></label>
      <label className="feld">Anlass (optional)<input maxLength={120} value={grund} placeholder="z. B. Danke fürs Testen" onChange={(e) => setGrund(e.target.value)} /></label>
      <div className="einst-zeile"><div className="einst-text"><span>Per E-Mail benachrichtigen</span></div><div className="einst-wert"><Schalter an={mail} label="Per E-Mail benachrichtigen" onChange={setMail} /></div></div>
      <button className="primaer" disabled={!ok || sendet} onClick={async () => {
        setSendet(true); setMeldung(null);
        try {
          const r = await adminSchenken({ ...(an === "freund" ? { freund } : { email: email.trim() }), anzahl, ...(grund.trim() ? { grund: grund.trim() } : {}), mail });
          setMeldung({ text: `🎁 ${anzahl} ✦ verschenkt${r.gesendet ? " – E-Mail ist unterwegs" : ""}. Gutschrift beim nächsten Öffnen der App.`, gut: true });
          setGrund(""); void laden();
        } catch (e) { setMeldung({ text: (e as Error).message, gut: false }); } finally { setSendet(false); }
      }}>{sendet ? "Schenke …" : `${anzahl} ✦ schenken`}</button>
      {meldung && <p className={`klein${meldung.gut ? "" : " fehler"}`} role="status">{meldung.text}</p>}
      {liste.length > 0 && (
        <details className="bt-fein"><summary className="klein">Zuletzt verschenkt ({liste.length})</summary>
          <ul className="bt-langsam">{liste.map((g, i) => <li key={i}><span>{g.an}</span><span>{g.anzahl} ✦ · {new Date(g.um).toLocaleDateString("de-DE")} · {g.eingeloest ? "eingelöst" : "offen"}</span></li>)}</ul>
        </details>
      )}
    </div>
  );
}

const EXTRA_NAMEN: Record<string, string> = {
  "hut.linienmuetze": "Linienmütze", "oberteil.weichenjacke": "Weichenjacke", "umhang.linienumhang": "Linienumhang",
  "begleiter.fiete": "Fiete (Bahnsteigfuchs)", "frisur-kupferstraehne": "Frisur Kupfersträhne", "kulisse.kanallichter": "Kulisse Kanallichter",
};
/** Ko-fi-Extras vergeben – ganze Stufe oder einzelne Teile, an einen Freund oder per E-Mail-Adresse. */
function ExtrasVergeben() {
  const tiers = useInstanz().kofiTiers;
  const fr = useFreunde();
  const [an, setAn] = useState<"freund" | "email">("freund");
  const [freund, setFreund] = useState("");
  const [email, setEmail] = useState("");
  const [stufe, setStufe] = useState<"" | "fruehschicht" | "liniencrew" | "kiezatelier">("");
  const [teile, setTeile] = useState<string[]>([]);
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);
  const [sendet, setSendet] = useState(false);
  const ok = (stufe || teile.length) && (an === "freund" ? Boolean(freund) : /^\S+@\S+\.\S+$/.test(email.trim()));
  return (
    <div className="einst-karte bt-geschenk">
      <div className="bt-zeitraum" role="group" aria-label="Empfänger">
        <button className={`knopf${an === "freund" ? " aktiv" : ""}`} aria-pressed={an === "freund"} onClick={() => setAn("freund")}>An einen Freund</button>
        <button className={`knopf${an === "email" ? " aktiv" : ""}`} aria-pressed={an === "email"} onClick={() => setAn("email")}>Per E-Mail-Adresse</button>
      </div>
      {an === "freund"
        ? <label className="feld">Freund<select value={freund} onChange={(e) => setFreund(e.target.value)}><option value="">– auswählen –</option>{fr.freunde.map((f) => <option key={f.id} value={f.id}>{f.spitzname}</option>)}</select></label>
        : <label className="feld">E-Mail-Adresse eines bestehenden Kontos<input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
      {tiers && <label className="feld">Ganze Stufe<select value={stufe} onChange={(e) => setStufe(e.target.value as typeof stufe)}>
        <option value="">– keine –</option><option value="fruehschicht">Frühschicht (2 Teile)</option><option value="liniencrew">Liniencrew (4 Teile)</option><option value="kiezatelier">Kiezatelier (alle 6)</option>
      </select></label>}
      <fieldset className="feld"><legend>oder einzelne Teile</legend>
        {Object.entries(EXTRA_NAMEN).map(([id, n]) => <label key={id} className="einst-zeile"><input type="checkbox" checked={teile.includes(id)} onChange={(e) => setTeile(e.target.checked ? [...teile, id] : teile.filter((x) => x !== id))} /> {n}</label>)}
      </fieldset>
      <button className="primaer" disabled={!ok || sendet} onClick={async () => {
        setSendet(true); setMeldung(null);
        try {
          const r = await adminExtras({ ...(an === "freund" ? { freund } : { email: email.trim() }), ...(stufe ? { stufe } : {}), ...(teile.length ? { gegenstaende: teile } : {}) });
          setMeldung({ text: r.neu ? `${r.neu} ${r.neu === 1 ? "Teil" : "Teile"} freigeschaltet. Erscheint beim nächsten Öffnen der App.` : "War schon alles freigeschaltet.", gut: true });
          setTeile([]); setStufe("");
        } catch (e) { setMeldung({ text: (e as Error).message, gut: false }); } finally { setSendet(false); }
      }}>{sendet ? "Vergebe …" : "Freischalten"}</button>
      {meldung && <p className={`klein${meldung.gut ? "" : " fehler"}`} role="status">{meldung.text}</p>}
      <p className="klein">{tiers ? "Ko-fi-Mitgliedschaften werden automatisch über die E-Mail-Adresse zugeordnet. " : "Ko-fi-Stufen sind ausgeschaltet (KOFI_TIERS_AKTIV): keine automatische Zuordnung. "}Hier vergibst du Extras von Hand, z. B. wenn bei Ko-fi eine andere Adresse verwendet wurde.</p>
    </div>
  );
}

/** Testweg ohne Geld – eine Ko-fi-Mitgliedschaft läuft durch denselben Server-Weg wie eine echte Ko-fi-Nachricht. */
function KofiSimulieren() {
  const ich = useKonto().stand;
  const [email, setEmail] = useState("");
  const [stufe, setStufe] = useState<"fruehschicht" | "liniencrew" | "kiezatelier">("fruehschicht");
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);
  const [sendet, setSendet] = useState(false);
  const adresse = email.trim() || (ich?.konto?.email ?? "");
  const TEXT = { zugeordnet: "Zugeordnet – die Teile erscheinen beim nächsten Öffnen der App.", wartet: "Noch kein Konto mit dieser Adresse – wird beim ersten Anmelden zugeordnet.", doppelt: "Diese Nachricht war schon da.", ignoriert: "Nicht gezählt." } as const;
  return (
    <div className="einst-karte bt-geschenk">
      <label className="feld">E-Mail-Adresse (leer = dein Konto)<input type="email" autoComplete="off" placeholder={ich?.konto?.email ?? ""} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="feld">Stufe<select value={stufe} onChange={(e) => setStufe(e.target.value as typeof stufe)}>
        <option value="fruehschicht">Frühschicht</option><option value="liniencrew">Liniencrew</option><option value="kiezatelier">Kiezatelier</option>
      </select></label>
      <button className="knopf" disabled={!/^\S+@\S+\.\S+$/.test(adresse) || sendet} onClick={async () => {
        setSendet(true); setMeldung(null);
        try { const r = await adminKofiSimulieren({ email: adresse, stufe }); setMeldung({ text: TEXT[r.ergebnis], gut: true }); }
        catch (e) { setMeldung({ text: (e as Error).message, gut: false }); } finally { setSendet(false); }
      }}>{sendet ? "Sende …" : "Mitgliedschaft simulieren"}</button>
      {meldung && <p className={`klein${meldung.gut ? "" : " fehler"}`} role="status">{meldung.text}</p>}
      <p className="klein">Prüft Token, Stufenerkennung und Zuordnung wie bei einer echten Ko-fi-Nachricht, ohne Zahlung. Die freigeschalteten Teile bleiben im Konto.</p>
    </div>
  );
}

export function BetriebAnsicht({ onZurueck }: { onZurueck: () => void }) {
  const tiers = useInstanz().kofiTiers;
  const [d, setD] = useState<BetriebAntwort | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [stunden, setStunden] = useState(24);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [sendet, setSendet] = useState(false);
  const laden = () => betriebLaden(stunden).then((r) => { setD(r); setFehler(null); }).catch((e: Error) => setFehler(e.message));
  useEffect(() => { void laden(); const t = setInterval(() => { if (document.visibilityState === "visible") void laden(); }, 60_000); return () => clearInterval(t); }, [stunden]);
  const zugangFein = async (z: { nurMitAnmeldung: boolean; registrierungFrei: boolean }) => {
    try { await betriebZugangSetzen(z); await kontoAktualisieren(); await laden(); } catch (e) { setFehler((e as Error).message); }
  };
  const w: Messwerte | undefined = d?.jetzt;
  const v = d?.verlauf ?? [];
  const st = d?.statistik;
  const sp = w ? 100 - pz(w.speicherFrei, w.speicherGesamt) : 0;
  const pp = w?.platteGesamt && w.platteFrei != null ? 100 - pz(w.platteFrei, w.platteGesamt) : null;
  return (
    <section className="betrieb" aria-label="Betrieb">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Einstellungen</button>
      <h2>Betrieb</h2>
      {fehler && <p className="hinweis fehler" role="alert">{fehler}</p>}
      {!d && !fehler && <p className="leer">lädt …</p>}
      {d && st && w && (
        <>
          {d.alarme.length > 0 && (
            <div className="hinweis fehler bt-alarme" role="status">
              {d.alarme.map((a) => <p key={a.art}><strong>⚠ {a.titel}</strong> – {a.wert} (Grenze {a.grenze})</p>)}
            </div>
          )}

          <h3>Zugang</h3>
          <div className="einst-karte">
            <EinladungsmodusZeile />
            <details className="bt-fein"><summary className="klein">Feiner einstellen</summary>
              <div className="einst-zeile"><div className="einst-text"><span>Nur angemeldet nutzbar</span><span className="klein">Aus: Abfahrten, Karte und Routen ohne Konto</span></div>
                <div className="einst-wert"><Schalter an={d.zugang.nurMitAnmeldung} label="Nur angemeldet nutzbar" onChange={(b) => void zugangFein({ ...d.zugang, nurMitAnmeldung: b })} /></div></div>
              <div className="einst-zeile"><div className="einst-text"><span>Konto anlegen ohne Einladung</span><span className="klein">An: jede E-Mail-Adresse bekommt einen Code und ein Konto</span></div>
                <div className="einst-wert"><Schalter an={d.zugang.registrierungFrei} label="Konto anlegen ohne Einladung" onChange={(b) => void zugangFein({ ...d.zugang, registrierungFrei: b })} /></div></div>
            </details>
            {d.zugang.geaendertUm && <p className="klein bt-fuss">Zuletzt geändert {new Date(d.zugang.geaendertUm).toLocaleDateString("de-DE")} {uhrzeit(d.zugang.geaendertUm)}. Bestehende Konten und Sitzungen bleiben immer gültig.</p>}
          </div>

          <h3>Nutzung</h3>
          <div className="bt-kacheln">
            <Kachel zahl={st.besucher.jetzt} text="gerade aktiv (5 min)" />
            <Kachel zahl={st.besucher.stunde} text="letzte Stunde" warn={st.besucher.stunde > d.schwellen.besucherStunde} />
            <Kachel zahl={st.besucher.heute} text="Besucher heute" />
            <Kachel zahl={st.besucher.angemeldetHeute} text="angemeldet heute" />
          </div>
          <p className="klein">Besucher = verschiedene IP-Adressen. Gezählt wird nur im Arbeitsspeicher mit einem Tagesschlüssel; gespeichert werden nur die Tageszahlen. Mehrere Personen hinter einem Router zählen einmal.</p>
          <TageBalken tage={st.tage} feld="besucher" titel="Besucher je Tag (30 Tage)" />

          <h3>Konten</h3>
          <div className="bt-kacheln">
            <Kachel zahl={st.konten.gesamt} text="Konten gesamt" />
            <Kachel zahl={st.konten.neu7} text={`neu in 7 Tagen (${st.konten.neu24h} heute)`} />
            <Kachel zahl={st.konten.aktiv7} text={`aktiv in 7 Tagen (${st.konten.aktiv30} in 30)`} />
            <Kachel zahl={`${st.konten.fahrtenSicherung} / ${st.konten.spielSicherung}`} text="mit Sicherung (Fahrten / Spiel)" />
            <Kachel zahl={st.konten.freundschaften} text="Freundschaften" />
            <Kachel zahl={`${st.offen.anfragen} / ${st.offen.fehlerberichte}`} text="offen: Anfragen / Fehler" warn={st.offen.anfragen > 0} />
          </div>
          <TageBalken tage={st.tage} feld="neu" titel="Neue Konten je Tag" />

          <h3>Server <span className="klein">Messung alle {d.schwellen.intervallMin} min · Stand {uhrzeit(w.um)}</span></h3>
          <div className="bt-kacheln">
            <Kachel zahl={(w.last5 / w.kerne).toFixed(2)} text={`CPU-Last je Kern (${w.kerne} Kerne)`} warn={w.last5 / w.kerne > d.schwellen.lastJeKern} />
            <Kachel zahl={`${sp} %`} text={`RAM belegt (${gb(w.speicherFrei)} frei)`} warn={sp > d.schwellen.speicherProzent} />
            <Kachel zahl={pp == null ? "–" : `${pp} %`} text={`Platte belegt (${gb(w.platteFrei)} frei)`} warn={pp != null && pp > d.schwellen.plattenProzent} />
            <Kachel zahl={w.routerOk == null ? "–" : w.routerOk ? `${w.routerMs} ms` : "aus"} text="Router (Routensuche)" warn={w.routerOk === false} />
            <Kachel zahl={gb(w.dbGroesse)} text={`Datenbank (${w.dbVerbindungen ?? "–"} Verbindungen)`} warn={w.dbGroesse == null} />
            <Kachel zahl={v.length ? `${v[v.length - 1]!.p95 ?? "–"} ms` : "–"} text="API p95 (letzte 5 min)" />
          </div>
          <div className="bt-zeitraum" role="group" aria-label="Zeitraum">
            {[[24, "24 h"], [24 * 7, "7 Tage"], [24 * 30, "30 Tage"]].map(([h, t]) => <button key={h} className={`knopf${stunden === h ? " aktiv" : ""}`} aria-pressed={stunden === h} onClick={() => setStunden(h as number)}>{t}</button>)}
          </div>
          {v.length < 2 && <p className="klein">Der Verlauf füllt sich mit jeder Messung (alle {d.schwellen.intervallMin} Minuten).</p>}
          <Verlauf titel="CPU-Last je Kern" punkte={v.map((m) => ({ t: m.um, v: m.last5 / m.kerne }))} grenze={d.schwellen.lastJeKern} einheit="" nachkomma={2} />
          <Verlauf titel="RAM belegt" punkte={v.map((m) => ({ t: m.um, v: 100 - pz(m.speicherFrei, m.speicherGesamt) }))} grenze={d.schwellen.speicherProzent} einheit=" %" />
          <Verlauf titel="Besucher (letzte Stunde)" punkte={v.map((m) => ({ t: m.um, v: m.besucher60 }))} grenze={d.schwellen.besucherStunde} einheit="" />
          <Verlauf titel="API-Antwortzeit p95" punkte={v.map((m) => ({ t: m.um, v: m.p95 }))} grenze={d.schwellen.p95Ms} einheit=" ms" />
          {w.langsam.length > 0 && (
            <details className="bt-fein"><summary className="klein">Langsamste Endpunkte seit der letzten Messung</summary>
              <ul className="bt-langsam">{w.langsam.map((l) => <li key={l.route}><code>{l.route}</code><span>p95 {l.p95} ms · {l.anzahl}×</span></li>)}</ul>
            </details>
          )}

          <h3>Funken schenken</h3>
          <FunkenSchenken />

          <h3>Extras vergeben</h3>
          <ExtrasVergeben />
          {tiers && <><h3>Ko-fi testen</h3>
          <KofiSimulieren /></>}

          <h3>Bericht per E-Mail</h3>
          <div className="einst-karte">
            <p className="klein">Bei Auffälligkeiten (CPU über {d.schwellen.lastJeKern} je Kern, RAM oder Platte über {d.schwellen.speicherProzent} %, Antworten über {d.schwellen.p95Ms / 1000} s, Router aus, über {d.schwellen.besucherStunde} Besucher/h) kommt automatisch ein ausführlicher Bericht mit Verlauf und Empfehlung – je Art höchstens alle {d.schwellen.pauseStunden} Stunden.
              {" "}{d.bericht.mail ? `Empfänger: ${d.bericht.empfaenger} ${d.bericht.empfaenger === 1 ? "Adresse" : "Adressen"} (BERICHT_EMAIL, sonst alle Admins).` : "E-Mail-Versand ist nicht eingerichtet."}</p>
            <button className="knopf" disabled={sendet || !d.bericht.mail} onClick={async () => {
              setSendet(true); setMeldung(null);
              try { const r = await betriebBerichtSenden(); setMeldung(r.gesendet ? `Bericht an ${r.gesendet} ${r.gesendet === 1 ? "Adresse" : "Adressen"} gesendet.` : "Kein Empfänger erreichbar."); }
              catch (e) { setMeldung((e as Error).message); } finally { setSendet(false); }
            }}>{sendet ? "Sende …" : "Bericht jetzt senden"}</button>
            {meldung && <p className="klein" role="status">{meldung}</p>}
          </div>
        </>
      )}
    </section>
  );
}
