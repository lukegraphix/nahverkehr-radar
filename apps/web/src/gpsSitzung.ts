/**
 * GPS-Sitzung der Fahrtbegleitung (0062).
 *
 * Vorher startete jedes Zurückholen der App eine genaue Beobachtung (watchPosition) UND parallel eine genaue
 * Einzelmessung mit maximumAge 0 – zwei GPS-Anforderungen gleichzeitig. Jetzt:
 * - genau eine Beobachtung je Sitzung;
 * - eine Einzelmessung nur als Rückfall, wenn die Beobachtung nach `rueckfallMs` noch keine frische, brauchbare
 *   Position geliefert hat (brauchbar = so genau wie Einstieg/Kursprüfung es verlangen);
 * - nach `stoppen()` (Pause, ausgeblendete App, Fahrtende, Abbau) werden verspätete Ergebnisse ignoriert.
 */
export interface GpsSitzungOptionen {
  geo: Pick<Geolocation, "watchPosition" | "clearWatch" | "getCurrentPosition">;
  onPosition: (p: GeolocationPosition, quelle: "beobachtung" | "rueckfall") => void;
  onFehler: (e: GeolocationPositionError) => void;
  /** Genauigkeit in Metern, ab der eine Position für die Fahrtlogik zählt (RICHTUNG.maxGenauigkeitM). */
  maxGenauigkeitM: number;
  rueckfallMs?: number;
  jetzt?: () => number;
}

/** Ältere Werte als das gelten nicht als „frisch“ (watchPosition darf bis zu 5 s alte Werte liefern). */
export const FRISCH_TOLERANZ_MS = 5000;
export const RUECKFALL_MS = 3000;

export function gpsSitzungStarten(o: GpsSitzungOptionen): () => void {
  const jetzt = o.jetzt ?? Date.now;
  const beginn = jetzt();
  let aktiv = true;
  let rueckfallOffen = true;
  const brauchbar = (p: GeolocationPosition) => p.coords.accuracy <= o.maxGenauigkeitM && p.timestamp >= beginn - FRISCH_TOLERANZ_MS;

  const timer = setTimeout(() => {
    if (!aktiv || !rueckfallOffen) return;
    rueckfallOffen = false;
    o.geo.getCurrentPosition(
      (p) => { if (aktiv) o.onPosition(p, "rueckfall"); },
      (e) => { if (aktiv && e.code === e.PERMISSION_DENIED) o.onFehler(e); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 },
    );
  }, o.rueckfallMs ?? RUECKFALL_MS);

  const id = o.geo.watchPosition(
    (p) => {
      if (!aktiv) return;
      if (rueckfallOffen && brauchbar(p)) { rueckfallOffen = false; clearTimeout(timer); }
      o.onPosition(p, "beobachtung");
    },
    (e) => {
      if (!aktiv) return;
      if (e.code === e.PERMISSION_DENIED) { rueckfallOffen = false; clearTimeout(timer); }
      o.onFehler(e);
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
  );

  return () => {
    if (!aktiv) return;
    aktiv = false;
    clearTimeout(timer);
    o.geo.clearWatch(id);
  };
}
