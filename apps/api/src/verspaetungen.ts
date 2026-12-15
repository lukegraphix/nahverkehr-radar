/**
 * Verspätungen je Fahrt. Quelle ist allein die eigene DBF-Instanz (offizielle DB-Prognose): Jede eindeutige
 * Zuordnung einer Tafel (abgleichen) wird hier je fahrtId gemerkt. Fahrzeuge auf der Karte und der Fahrtverlauf
 * verschieben damit ihre Zeiten – sonst fuhr ein Zug mit +13 nach Plan ein, obwohl die Liste +13 zeigte.
 * Nur im Speicher, ohne Personenbezug; Einträge verfallen nach 45 min ohne neue Beobachtung.
 */
import type { Ereignis, FahrtDetail, Zeitwert } from "@radar/contracts";
import type { MotisMapTrip } from "./reise.ts";

export interface Beobachtung { min: number; haltId: string; um: number }

export class Verspaetungen {
  private m = new Map<string, Beobachtung>();
  constructor(private readonly maxAlterMs = 45 * 60_000, private readonly maxEintraege = 20_000) {}

  merken(fahrtId: string, min: number, haltId: string, um = Date.now()): void {
    if (!fahrtId || !Number.isFinite(min)) return;
    this.m.delete(fahrtId); // neu einsortieren (älteste zuerst löschen)
    this.m.set(fahrtId, { min: Math.round(min), haltId, um });
    if (this.m.size > this.maxEintraege) this.m.delete(this.m.keys().next().value!);
  }
  /** Aus abgeglichenen Ereignissen (Quelle dbf, mit Prognose) übernehmen. */
  ausEreignissen(ereignisse: Ereignis[], um = Date.now()): number {
    let n = 0;
    for (const e of ereignisse) {
      if (e.zeit.quelle !== "dbf" || !e.zeit.erwartet) continue;
      this.merken(e.fahrtId, (Date.parse(e.zeit.erwartet) - Date.parse(e.zeit.geplant)) / 60_000, e.halt.id, um); n++;
    }
    return n;
  }
  /** Letzte Beobachtung, wenn frisch genug; sonst null. */
  fuer(fahrtId: string, jetzt = Date.now()): Beobachtung | null {
    const b = this.m.get(fahrtId);
    if (!b) return null;
    if (jetzt - b.um > this.maxAlterMs) { this.m.delete(fahrtId); return null; }
    return b;
  }
  /** Verschiedene frische Verspätungen in Minuten (für die Zeitfenster der Fahrzeuge). */
  minuten(jetzt = Date.now()): number[] {
    const m = new Set<number>();
    for (const b of this.m.values()) if (jetzt - b.um <= this.maxAlterMs) m.add(b.min);
    return [...m];
  }
  /** Muss die Tafel für diese Fahrt neu gelesen werden? (keine oder ältere Beobachtung als `frischMs`) */
  veraltet(fahrtId: string, jetzt = Date.now(), frischMs = 2 * 60_000): boolean {
    const b = this.m.get(fahrtId);
    return !b || jetzt - b.um > frischMs;
  }
}

const verschoben = (iso: string, min: number) => new Date(Date.parse(iso) + min * 60_000).toISOString();

/**
 * Fahrzeugabschnitte vom Router um die bekannte Verspätung verschieben. Liefert neue Objekte, `realTime` markiert die
 * verschobenen (Anzeige „Prognose“). Abschnitte, die nach der Verschiebung schon vor `ab` enden, fallen weg.
 */
export function fahrzeugeVerschieben(roh: MotisMapTrip[], v: Verspaetungen, ab: number, jetzt = Date.now()): MotisMapTrip[] {
  const aus: MotisMapTrip[] = [];
  for (const t of roh) {
    const b = t.trips[0] ? v.fuer(t.trips[0].tripId, jetzt) : null;
    const n = b && b.min !== 0 ? { ...t, departure: verschoben(t.departure, b.min), arrival: verschoben(t.arrival, b.min), realTime: true } : t;
    if (Date.parse(n.arrival) >= ab) aus.push(n);
  }
  return aus;
}

/** Fahrtverlauf: noch nicht erreichte Halte bekommen die bekannte Verspätung als Prognose (Quelle dbf). */
export function fahrtVerschieben(f: Omit<FahrtDetail, "vertrag" | "datenstand" | "quellen">, v: Verspaetungen, jetzt = Date.now()): typeof f {
  const b = v.fuer(f.fahrtId, jetzt);
  if (!b || b.min === 0) return f;
  const z = (w: Zeitwert | null): Zeitwert | null => {
    if (!w || w.erwartet) return w; // vorhandene Prognose nicht überschreiben
    const erwartet = verschoben(w.geplant, b.min);
    if (Date.parse(erwartet) < jetzt - 2 * 60_000) return w; // schon vorbei
    return { geplant: w.geplant, erwartet, typ: "prognose", quelle: "dbf", beobachtetUm: new Date(b.um).toISOString(), gueltigBis: null };
  };
  return { ...f, halte: f.halte.map((h) => ({ ...h, ankunft: z(h.ankunft), abfahrt: z(h.abfahrt) })) };
}

/** Abfahrtslisten: Ereignisse ohne eigene Prognose bekommen die bekannte Verspätung der Fahrt (Quelle dbf). */
export function ereignisseVerschieben(es: Ereignis[], v: Verspaetungen, jetzt = Date.now()): Ereignis[] {
  return es.map((e) => {
    if (e.zeit.erwartet) return e;
    const b = v.fuer(e.fahrtId, jetzt);
    if (!b || b.min === 0) return e;
    return { ...e, zeit: { geplant: e.zeit.geplant, erwartet: verschoben(e.zeit.geplant, b.min), typ: "prognose", quelle: "dbf", beobachtetUm: new Date(b.um).toISOString(), gueltigBis: null } };
  });
}
