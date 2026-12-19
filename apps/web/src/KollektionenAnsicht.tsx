/** Laden → Kollektionen: Karten mit Motiv, Zeitraum, Etappen, erfüllten Aufgaben und nächstem möglichen Tag. */
import { useState } from "react";
import { AUFGABE_TEXT, tagBerlin, type Kollektion } from "@radar/contracts";
import { figurSvg, useAussehen, type Ansicht, type Aussehen } from "./figur.ts";
import { useExtras } from "./extras.ts";
import { useInstanz } from "./instanz.tsx";
import { useKonto } from "./konto.ts";
import { heuteKollektion, merken, testTag, testTagSetzen, testZuruecksetzen, useKollektionen, type KollektionAnsicht } from "./kollektionenSpiel.ts";
import { testmodusAktiv } from "./testmodus.ts";
import { GESCHICHTE, KollektionMotiv, zwischenstaende } from "./kollektionenBilder.tsx";

const datum = (t: string, jahr = false) => new Date(`${t}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "short", ...(jahr ? { year: "numeric" } : {}), timeZone: "UTC" });

function zeitraum(k: Kollektion): string {
  if (!k.startBis) return `dauerhaft ab ${datum(k.ab, true)}`;
  const letzter = new Date(Date.parse(`${k.startBis}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return `Start ${datum(k.ab)} – ${datum(letzter, true)} · ${k.fensterTage} Tage ab deinem Start`;
}

function statusText(v: KollektionAnsicht, heute: string): string {
  const { a, k } = v;
  switch (a.status) {
    case "angekuendigt": return `Ab ${datum(k.ab, true)}`;
    case "bereit": return "Beginnt mit deiner ersten passenden Aufgabe aus Etappe 1";
    case "vorbei": return "Startfenster vorbei";
    case "fertig": return "Komplett ✓";
    case "pausiert": return "Pausiert – Fortschritt und Teile bleiben";
    case "laeuft": {
      const e = k.etappen[a.etappe]!;
      const wann = a.offenAb && a.offenAb > heute ? `Etappe ${a.etappe + 1} öffnet am ${datum(a.offenAb)}`
        : `${Math.min(a.haken.length, e.anzahl)} von ${e.anzahl} Aufgaben${a.fruehestens && a.fruehestens > heute ? ` · frühestens am ${datum(a.fruehestens)}` : ""}`;
      return `${wann}${a.letzterTag ? ` · spielbar bis ${datum(a.letzterTag)}` : ""}`;
    }
  }
}

/** Anprobieren: eigene Figur mit allen Teilen der Kollektion, drehbar. Nur Vorschau – das Outfit bleibt unverändert. */
function Anprobe({ k }: { k: Kollektion }) {
  const a = useAussehen();
  const [ansicht, setAnsicht] = useState<Ansicht | "links">("vorne");
  const probe: Aussehen = { ...a };
  for (const t of k.etappen.flatMap((e) => e.teile)) {
    if (t.startsWith("hut.")) probe.hut = t;
    else if (t.startsWith("oberteil.")) probe.kleidung = t;
    else if (t.startsWith("umhang.")) probe.umhang = t;
    else if (t.startsWith("begleiter.")) probe.begleiter = t;
    else if (t === "frisur-kupferstraehne") probe.frisur = t as Aussehen["frisur"];
  }
  const svg = figurSvg(probe, 92, ansicht === "links" ? "seite" : ansicht, 0);
  return <div className="ko-anprobe">
    <span className={`figur ko-figur${ansicht === "links" ? " ko-gespiegelt" : ""}`} aria-label={`Vorschau ${k.name}`} dangerouslySetInnerHTML={{ __html: svg }} />
    <div className="ed-chips" role="group" aria-label="Drehen">{(["vorne", "seite", "hinten", "links"] as const).map((v) =>
      <button key={v} className="ed-chip" aria-pressed={ansicht === v} onClick={() => setAnsicht(v)}>{{ vorne: "Vorne", seite: "Rechts", hinten: "Hinten", links: "Links" }[v]}</button>)}</div>
  </div>;
}

/** Nur Admin-Testmodus: Testdatum stellen und Aktionen eintragen. Eigenes Tagebuch, keine Vergabe im Konto. */
function TestFeld() {
  const tag = testTag() ?? tagBerlin();
  const plus = (n: number) => testTagSetzen(new Date(Date.parse(`${tag}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10));
  const id = () => Math.random().toString(36).slice(2, 8);
  const hin = Number(tag.slice(8)) % 2 === 0;
  return <div className="einst-karte ko-test">
    <strong>🧪 Kollektionen testen</strong>
    <span className="klein">Eigenes Test-Tagebuch, nichts geht ins Konto. Erspielte Teile sind im Testmodus tragbar.</span>
    <label className="feld">Testdatum <input type="date" value={tag} onChange={(e) => e.target.value && testTagSetzen(e.target.value)} /></label>
    <div className="ed-chips">
      <button className="ed-chip" onClick={() => plus(1)}>+1 Tag</button>
      <button className="ed-chip" onClick={() => plus(7)}>+7 Tage</button>
      <button className="ed-chip" onClick={() => testTagSetzen("2027-01-01")}>1. Jan. 2027</button>
      <button className="ed-chip" onClick={() => testTagSetzen("2027-04-04")}>Ostern 2027</button>
    </div>
    <div className="ed-chips">
      <button className="ed-chip" onClick={() => merken({ f: [id()], h: [`H${id()}`], z: [`Z${id()}`], l: ["S1|Test|sbahn"], v: ["sbahn"] })}>🚆 Fahrt</button>
      <button className="ed-chip" onClick={() => merken({ f: [id()], h: [`H${id()}`], z: [`Z${id()}`], l: [`RE${id().slice(0, 2)}|Test|regio`], v: ["regio"], u: 1 })}>🔁 Fahrt mit Umstieg</button>
      <button className="ed-chip" onClick={() => merken(hin ? { p: ["A>B"], g: ["B>A"], d: [`A>B|${id()}`] } : { p: ["B>A"], g: ["A>B"], d: [`B>A|${id()}`] })}>🗺️ Planen + Verlauf</button>
      <button className="ed-chip" onClick={() => merken({ w: 1, p: ["A>C"], g: ["C>A"] })}>🔀 Umstiegsverbindung</button>
      <button className="ed-chip" onClick={() => merken({ t: 1 })}>🚉 Tafel</button>
      <button className="ed-chip" onClick={() => merken({ s: 1 })}>⭐ Favorit</button>
      <button className="ed-chip" onClick={() => merken({ k: 1 })}>🏘️ Kiez</button>
    </div>
    <button className="link-knopf" onClick={testZuruecksetzen}>Test zurücksetzen</button>
  </div>;
}

export function KollektionenAnsicht() {
  const instanz = useInstanz();
  const angemeldet = Boolean(useKonto().stand?.angemeldet);
  const liste = useKollektionen();
  const heute = heuteKollektion();
  const extras = useExtras();
  if (!instanz.kollektionen) return <p className="leer">Kollektionen sind auf dieser Instanz ausgeschaltet. Bereits erhaltene Teile bleiben in deinem Konto.</p>;
  return <>
    {testmodusAktiv() && <TestFeld />}
    <p className="klein">Kostenlos erspielbar: drei Etappen, mindestens 14 Tage und drei aktive Tage. Du bestimmst das Tempo – jede Etappe hat mehrere Wege, auch ohne Standort.</p>
    {!angemeldet && <p className="hinweis info">Als Gast zählt dein Fortschritt auf diesem Gerät. Erspielte Teile behältst du dauerhaft, sobald du dich anmeldest.</p>}
    <ul className="ko-liste">{liste.filter((v) => v.a.status !== "vorbei" || v.vergeben.some(Boolean)).map((v) => {
      const geschafft = v.vergeben.filter(Boolean).length;
      const nurLokal = !angemeldet ? v.offen.length : 0;
      return (
        <li key={v.k.id} className={`einst-karte ko-karte ko-${v.a.status}`}>
          <KollektionMotiv id={v.k.id} stufe={geschafft} />
          <div className="ko-kopf"><strong>{v.k.name}</strong><span className="ko-etappen" aria-label={`${geschafft} von 3 Etappen`}>{[0, 1, 2].map((i) => <span key={i} className={v.vergeben[i] ? "an" : ""} />)} {geschafft} von 3</span></div>
          <span className="klein">{zeitraum(v.k)}</span>
          <span className="klein ko-status" role="status">{statusText(v, heute)}{nurLokal ? ` · ${nurLokal} erspielt (anmelden zum Behalten)` : ""}</span>
          {v.k.etappen.every((e) => e.teile.every((t) => extras.has(t))) && <span className="klein">✓ Alle Teile hast du schon – die Etappen kannst du trotzdem spielen.</span>}
          <details className="ko-details">
            <summary>{GESCHICHTE[v.k.id]?.titel ?? v.k.geschichte} · Etappen und Wege</summary>
            <Anprobe k={v.k} />
            {GESCHICHTE[v.k.id] && <p className="klein ko-geschichte">{GESCHICHTE[v.k.id]!.texte[Math.min(geschafft, 3)]}</p>}
            {GESCHICHTE[v.k.id]?.meilensteine && (() => { const n = zwischenstaende(v); return (
              <ul className="ko-meilensteine" aria-label={`${n} von ${GESCHICHTE[v.k.id]!.meilensteine!.length} Zwischenständen`}>
                {GESCHICHTE[v.k.id]!.meilensteine!.map((m, i) => <li key={m} className={i < n ? "an" : ""}>{m}</li>)}</ul>); })()}
            <ol className="ko-etappenliste">{v.k.etappen.map((e, i) => {
              const offen = v.a.status === "laeuft" && v.a.etappe === i;
              return (
                <li key={e.name} className={v.vergeben[i] ? "fertig" : offen ? "offen" : ""}>
                  <strong>{e.name}</strong> <span className="klein">{i === 0 ? "ab Start" : `ab Tag ${e.abTag + 1}`} · {e.anzahl === 1 ? "eine Aufgabe" : `${e.anzahl} verschiedene Aufgaben`} · 🎁 {e.belohnung}{v.vergeben[i] ? ` ✓ ${datum(v.vergeben[i]!)}` : ""}</span>
                  <ul className="ko-aufgaben">{e.auswahl.map((x) => <li key={x} className={(offen ? v.a.haken : v.haken[i] ?? []).includes(x) ? "erfuellt" : ""}>{(offen ? v.a.haken : v.haken[i] ?? []).includes(x) ? "✓" : "○"} {AUFGABE_TEXT[x]}</li>)}</ul>
                </li>);
            })}</ol>
          </details>
        </li>);
    })}</ul>
  </>;
}
