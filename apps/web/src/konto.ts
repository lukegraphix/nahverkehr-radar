/** Kontostatus als kleiner gemeinsamer Speicher (eine Abfrage, alle Ansichten lesen mit). */
import { useSyncExternalStore } from "react";
import { kontoStatus, linkEinloesen, type KontoStatus } from "./api.ts";

let stand: KontoStatus | null = null;
let fehler = false;
const hoerer = new Set<() => void>();
/** Beobachteter Zustand als ein Objekt – so löst auch ein Fehlschlag ohne Status ein Neuzeichnen aus (0050). */
let zustand: { stand: KontoStatus | null; fehler: boolean } = { stand: null, fehler: false };
const melden = () => { zustand = { stand, fehler }; for (const h of hoerer) h(); };

/**
 * Status vom Server holen – mit Zeitlimit und Wiederholung (0050). Vorher konnte eine hängende oder blockierte erste
 * Abfrage (Funkloch, Schutzfilter mancher Browser) die App ohne Anmeldeseite auf der leeren Karte stehen lassen.
 */
export async function kontoAktualisieren(versuche = 3): Promise<KontoStatus | null> {
  for (let i = 0; i < versuche; i++) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 8000);
    try { stand = await kontoStatus(ac.signal); fehler = false; clearTimeout(t); melden(); return stand; }
    catch { clearTimeout(t); fehler = i === versuche - 1; }
    if (i < versuche - 1) await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
  }
  melden();
  return stand;
}

// Sitzung abgelaufen (401 anmeldung_noetig irgendwo) -> Status neu holen, Einladungsmodus zeigt dann die Anmeldeseite
if (typeof window !== "undefined") window.addEventListener("radar:anmeldung", () => { if (stand?.angemeldet || stand === null) void kontoAktualisieren(); });

/** Aktueller Stand außerhalb von React (z. B. für den Fahrten-Abgleich). */
export const kontoStand = () => stand;
export function kontoAbonnieren(h: () => void) { hoerer.add(h); return () => { hoerer.delete(h); }; }

export function useKonto(): { stand: KontoStatus | null; fehler: boolean } {
  return useSyncExternalStore((h) => { hoerer.add(h); return () => hoerer.delete(h); }, () => zustand, () => zustand);
}

const EINLADUNG = "radar.einladung";
/** Einladungscode aus dem Link merken (bis zur Anmeldung). */
export function einladungsCode(): string | null {
  try { return sessionStorage.getItem(EINLADUNG); } catch { return null; }
}
export function einladungMerken(code: string | null) {
  try { if (code) sessionStorage.setItem(EINLADUNG, code); else sessionStorage.removeItem(EINLADUNG); } catch { /* privat */ }
}

/**
 * Links aus E-Mail/Einladung auswerten und aus der Adresszeile entfernen,
 * damit Token nicht im Verlauf oder in Screenshots stehen bleiben.
 */
export async function linkParameterAuswerten(): Promise<{ art: "angemeldet" | "einladung" | "fehler"; text: string } | null> {
  const u = new URL(location.href);
  const token = u.searchParams.get("anmelden");
  const einladung = u.searchParams.get("einladung");
  if (!token && !einladung) return null;
  u.searchParams.delete("anmelden"); u.searchParams.delete("einladung");
  history.replaceState(null, "", u.pathname + u.search + u.hash);
  if (einladung) einladungMerken(einladung);
  if (token) {
    try {
      const r = await linkEinloesen(token);
      einladungMerken(null);
      await kontoAktualisieren();
      return { art: "angemeldet", text: `Angemeldet als ${r.konto.email}` };
    } catch (e) {
      await kontoAktualisieren();
      return { art: "fehler", text: (e as Error).message || "Anmeldung fehlgeschlagen" };
    }
  }
  return { art: "einladung", text: "Einladung erkannt – gib deine E-Mail-Adresse ein, um den Anmeldelink zu bekommen." };
}
