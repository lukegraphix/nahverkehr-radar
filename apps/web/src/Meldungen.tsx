/**
 * Fahrgastmeldungen: Melden in drei Tipps, Anzeige immer klar als „Fahrgastmeldung“ –
 * nie als amtliche Störung (getrennte Entscheidung). Keine Gesten, nur Knöpfe.
 */
import { textPruefen } from "@radar/contracts";
import { useCallback, useEffect, useState } from "react";
import { ApiFehler, melden, meldungenLesen, stimmen, type MeldeKategorie, type MeldungsGruppe } from "./api.ts";
import { useKonto } from "./konto.ts";
import { springe } from "./sprung.ts";
import { UiSymbol } from "./symbole.tsx";

export interface MeldeKontext { fahrtId: string; linie: string; richtung: string | null; halte: { id: string; name: string }[]; haltIndex: number }

const KATEGORIEN: { id: MeldeKategorie; name: string; zeichen: string; minuten?: "warten" | "abweichung" }[] = [
  { id: "wartezeit", name: "Kommt nicht", zeichen: "⏳", minuten: "warten" },
  { id: "abweichung", name: "Verspätet", zeichen: "⏱", minuten: "abweichung" },
  { id: "ausfall_anzeige", name: "Ausfall laut Anzeige", zeichen: "✕" },
  { id: "halt_entfaellt", name: "Halt entfällt", zeichen: "⤼" },
  { id: "umleitung", name: "Umleitung", zeichen: "↪" },
  { id: "ueberfuellung", name: "Sehr voll", zeichen: "👥" },
  { id: "puenktlich", name: "Läuft pünktlich", zeichen: "✓" },
];
export const KAT_NAME = Object.fromEntries(KATEGORIEN.map((k) => [k.id, k.name])) as Record<MeldeKategorie, string>;

const BEWERTUNG: Record<MeldungsGruppe["bewertung"], string> = { unbestaetigt: "unbestätigt", mehrfach_gemeldet: "mehrfach gemeldet", umstritten: "umstritten" };
const vorMin = (iso: string) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));

/** Gemeldete Beobachtungen zu einer Fahrt, mit „Stimmt / Stimmt nicht“. Aktualisiert alle 60 s. */
export function MeldungenAnzeige({ fahrtId, neu }: { fahrtId: string; neu?: number }) {
  const { stand } = useKonto();
  const [gruppen, setGruppen] = useState<MeldungsGruppe[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = useCallback(async (s?: AbortSignal) => {
    try { setGruppen((await meldungenLesen({ fahrtId }, s)).gruppen); setFehler(null); }
    catch (e) { if ((e as Error).name !== "AbortError" && !(e instanceof ApiFehler && e.status === 401)) setFehler("Meldungen gerade nicht abrufbar"); }
  }, [fahrtId]);
  // im Hintergrund kein Abruf (niemand sieht die Liste), beim Zurückkehren sofort der aktuelle Stand
  useEffect(() => {
    const a = new AbortController(); void laden(a.signal);
    const i = setInterval(() => { if (document.visibilityState !== "hidden") void laden(a.signal); }, 60_000);
    const sicht = () => { if (document.visibilityState === "visible") void laden(a.signal); };
    document.addEventListener("visibilitychange", sicht);
    return () => { a.abort(); clearInterval(i); document.removeEventListener("visibilitychange", sicht); };
  }, [laden, neu]);
  if (!gruppen.length) return fehler ? <p className="klein">{fehler}</p> : null;
  const angemeldet = Boolean(stand?.angemeldet);
  return (
    <div className="meldungen" aria-label="Fahrgastmeldungen">
      {gruppen.map((g) => (
        <div key={g.kategorie} className={`meldung-karte bew-${g.bewertung}${g.kategorie === "puenktlich" ? " gut" : ""}`}>
          <div className="mk-kopf">
            <span className="mk-etikett">Fahrgastmeldung</span>
            <span className={`mk-bewertung bew-${g.bewertung}`}>{BEWERTUNG[g.bewertung]}</span>
          </div>
          <strong>{KAT_NAME[g.kategorie]}{g.minutenMedian !== null && ` · ${g.kategorie === "wartezeit" ? `wartet seit ${g.minutenMedian} min` : `${g.minutenMedian > 0 ? "+" : ""}${g.minutenMedian} min`}`}</strong>
          <span className="klein">{g.personen} {g.personen === 1 ? "Person" : "Personen"} · zuletzt vor {vorMin(g.letzteUm)} min{g.zustimmung + g.widerspruch > 0 && ` · ${g.zustimmung} bestätigt, ${g.widerspruch} widersprochen`}</span>
          {angemeldet && !g.eigene && (
            <div className="mk-knoepfe">
              <button className="knopf" aria-pressed={g.eigeneStimme === 1} onClick={async () => { for (const id of g.meldungIds) await stimmen(id, 1).catch(() => {}); void laden(); }}>Stimmt</button>
              <button className="knopf" aria-pressed={g.eigeneStimme === -1} onClick={async () => { for (const id of g.meldungIds) await stimmen(id, -1).catch(() => {}); void laden(); }}>Stimmt nicht</button>
            </div>
          )}
          {g.eigene && <span className="klein">Enthält deine Meldung</span>}
          {g.antworten.map((a, i) => (
            <div key={i} className="mk-antwort"><span className="mk-etikett">Antwort · {a.absender}</span><span>{a.text}</span></div>
          ))}
          {(g.kommentare ?? []).map((c, i) => (
            <div key={`k${i}`} className="mk-kommentar"><span className="mk-etikett">💬 {c.von}{c.von === "Du" ? "" : " · Freund"}</span><span>„{c.text}“</span></div>
          ))}
        </div>
      ))}
      <p className="klein mk-hinweis">Beobachtungen anderer Fahrgäste, nicht vom Verkehrsunternehmen geprüft.</p>
    </div>
  );
}

/** Melden: Kategorie → (Minuten) → Senden. Optionaler Grund ≤ 140 Zeichen, ohne Personendaten. */
export function MeldenDialog({ k, onFertig, onAbbrechen }: { k: MeldeKontext; onFertig: () => void; onAbbrechen: () => void }) {
  const { stand } = useKonto();
  const [kat, setKat] = useState<(typeof KATEGORIEN)[number] | null>(null);
  const [haltIndex, setHaltIndex] = useState(Math.min(Math.max(0, k.haltIndex), k.halte.length - 1));
  const [minuten, setMinuten] = useState(5);
  const [grund, setGrund] = useState("");
  const [sendet, setSendet] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [idem] = useState(() => crypto.randomUUID());

  if (!stand?.angemeldet) {
    return (
      <div className="melden-karte" role="dialog" aria-label="Beobachtung melden">
        <strong>Beobachtung melden</strong>
        <p className="klein">Zum Melden brauchst du ein Konto – so zählt jede Person nur einmal. <button className="knopf" onClick={() => { onAbbrechen(); springe({ ziel: "konto" }); }}>Zum Konto</button></p>
        <button className="knopf" onClick={onAbbrechen}>Schließen</button>
      </div>
    );
  }
  const halt = k.halte[haltIndex];
  async function senden() {
    if (!kat || !halt) return;
    setSendet(true); setFehler(null);
    try {
      await melden({ idempotenz: idem, fahrtId: k.fahrtId, haltId: halt.id, haltName: halt.name, linie: k.linie, richtung: k.richtung,
        kategorie: kat.id, minuten: kat.minuten ? minuten : null, grund: grund.trim() || null });
      onFertig();
    } catch (e) { setFehler(e instanceof ApiFehler ? e.message : "Senden fehlgeschlagen – bitte erneut versuchen"); }
    finally { setSendet(false); }
  }
  return (
    <div className="melden-karte" role="dialog" aria-label="Beobachtung melden">
      <div className="mk-kopf"><strong>Was beobachtest du?</strong><button className="knopf" onClick={onAbbrechen} aria-label="Abbrechen"><UiSymbol name="schliessen" groesse={18} /></button></div>
      <div className="melde-kategorien" role="radiogroup" aria-label="Kategorie">
        {KATEGORIEN.map((x) => (
          <button key={x.id} role="radio" aria-checked={kat?.id === x.id} className="melde-kat" onClick={() => setKat(x)}>
            <span className="mk-zeichen" aria-hidden>{x.zeichen}</span>{x.name}
          </button>
        ))}
      </div>
      {kat && (
        <>
          {k.halte.length > 1 && (
            <label className="melde-feld">An welchem Halt?
              <select value={haltIndex} onChange={(e) => setHaltIndex(Number(e.target.value))}>
                {k.halte.map((h, i) => <option key={`${h.id}-${i}`} value={i}>{h.name}</option>)}
              </select>
            </label>
          )}
          {kat.minuten && (
            <div className="melde-feld">
              <span>{kat.minuten === "warten" ? "Ich warte seit" : "Abweichung"}</span>
              <div className="stepper">
                <button className="knopf" aria-label="Weniger" onClick={() => setMinuten((m) => Math.max(kat.minuten === "warten" ? 1 : -30, m - (Math.abs(m) > 10 ? 5 : 1)))}>−</button>
                <strong aria-live="polite">{kat.minuten === "abweichung" && minuten > 0 ? "+" : ""}{minuten} min</strong>
                <button className="knopf" aria-label="Mehr" onClick={() => setMinuten((m) => Math.min(180, m + (Math.abs(m) >= 10 ? 5 : 1)))}>+</button>
              </div>
            </div>
          )}
          <label className="melde-feld">Grund (optional)
            <input value={grund} maxLength={140} onChange={(e) => setGrund(e.target.value)} placeholder="z. B. Baustelle, Anzeige zeigt nichts" aria-invalid={Boolean(textPruefen(grund))} />
            <span className={`klein${textPruefen(grund) ? " warn" : ""}`}>{textPruefen(grund) ?? `Bitte keine Namen, Kennzeichen oder Beschreibungen von Personen. Den Grund sehen nur deine Freunde und die Moderation. ${140 - grund.length} Zeichen übrig.`}</span>
          </label>
          {fehler && <p className="hinweis fehler">{fehler}</p>}
          <button className="primaer" disabled={sendet || Boolean(textPruefen(grund))} onClick={() => void senden()}>{sendet ? "Sende …" : "Meldung senden"}</button>
          <p className="klein">Andere sehen nur Kategorie, Halt und Zeit – nie dein Konto. Meldungen laufen nach 30–60 min ab.</p>
        </>
      )}
    </div>
  );
}

/** Knopf + Dialog + Anzeige als ein Baustein für Fahrt- und Begleitansicht. */
export function MeldenBereich({ k, offen, setOffen }: { k: MeldeKontext; offen: boolean; setOffen: (b: boolean) => void }) {
  const [neu, setNeu] = useState(0);
  const [danke, setDanke] = useState(false);
  return (
    <div className="melden-bereich">
      <MeldungenAnzeige fahrtId={k.fahrtId} neu={neu} />
      {danke && <p className="hinweis info" role="status">Danke! Deine Meldung ist für 30–60 Minuten sichtbar.</p>}
      {offen
        ? <MeldenDialog k={k} onAbbrechen={() => setOffen(false)} onFertig={() => { setOffen(false); setNeu((n) => n + 1); setDanke(true); setTimeout(() => setDanke(false), 6000); }} />
        : <button className="knopf melden-knopf" onClick={() => { setDanke(false); setOffen(true); }}><UiSymbol name="melden" groesse={18} /> Beobachtung melden</button>}
    </div>
  );
}
