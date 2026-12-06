/**
 * Letzte bekannte eigene Position (nur im Speicher, nie gespeichert oder gesendet) – 0038.
 * Läuft eine Begleitung, liefert deren Standortverfolgung laufend Werte; „Mein Standort“ in der Routensuche nimmt dann
 * sofort diese frische Position, statt parallel eine zweite, oft langsame Hochgenau-Ortung zu starten.
 */
export interface Position { lat: number; lon: number; genauigkeitM: number; zeit: number }
let letzte: Position | null = null;

export function positionMerken(p: GeolocationPosition) {
  letzte = { lat: p.coords.latitude, lon: p.coords.longitude, genauigkeitM: p.coords.accuracy, zeit: Date.now() };
}
export function frischePosition(maxAlterMs = 60_000, maxUngenauM = 150): Position | null {
  return letzte && Date.now() - letzte.zeit <= maxAlterMs && letzte.genauigkeitM <= maxUngenauM ? letzte : null;
}

/** Eigene Position: frischer Wert sofort, sonst Hochgenau-Ortung; nach 4 s läuft parallel eine schnellere, grobe Ortung. */
export function positionHolen(): Promise<Position> {
  const f = frischePosition();
  if (f) return Promise.resolve(f);
  return new Promise((ok, nein) => {
    if (!("geolocation" in navigator)) { nein(new Error("Dieses Gerät kann den Standort nicht bestimmen.")); return; }
    let fertig = false, fehler = 0;
    const gut = (p: GeolocationPosition) => { positionMerken(p); if (!fertig) { fertig = true; clearTimeout(t); ok(letzte!); } };
    const schlecht = (e: GeolocationPositionError) => {
      if (fertig) return;
      if (e.code === e.PERMISSION_DENIED) { fertig = true; clearTimeout(t); nein(new Error("Standort nicht freigegeben – in den Einstellungen des Geräts für diese App erlauben.")); return; }
      if (++fehler >= 2) { fertig = true; clearTimeout(t); nein(new Error("Standort gerade nicht verfügbar.")); }
    };
    navigator.geolocation.getCurrentPosition(gut, schlecht, { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 });
    const t = setTimeout(() => { if (!fertig) navigator.geolocation.getCurrentPosition(gut, schlecht, { enableHighAccuracy: false, timeout: 11_000, maximumAge: 120_000 }); else fehler++; }, 4000);
  });
}
