/**
 * Messzähler für Akku-/Leistungstests (0062). Nur aktiv mit `?messung` in der Adresse; sonst `null` und ohne Kosten.
 * Zählt React-Renderings der App und Statusmeldungen der Fahrzeugkarte. setData, Abrufe und GPS zählt der Test von außen.
 */
type Zaehler = Record<string, number>;
export const MESSUNG: Zaehler | null = (() => {
  try {
    if (!new URLSearchParams(location.search).has("messung")) return null;
    const w = window as unknown as { __radarMessung?: Zaehler };
    return (w.__radarMessung ??= {});
  } catch { return null; }
})();
export const zaehlen = (k: string) => { if (MESSUNG) MESSUNG[k] = (MESSUNG[k] ?? 0) + 1; };
