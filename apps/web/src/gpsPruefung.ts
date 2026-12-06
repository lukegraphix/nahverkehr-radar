/** GPS-Plausibilität für Funken (0041). */
/** Höchsttempo je Verkehrsmittel (km/h) – darüber ist eine Messung nicht echt. */
const VMAX: Record<string, number> = { bus: 100, tram: 90, u_bahn: 100, s_bahn: 160, regionalzug: 220, fernzug: 330, faehre: 60, seilbahn: 40, sonstiges: 330 };
/**
 * Erkennt unechte Standorte (0041): Sprung mit über 430 km/h über mehr als 800 m, dauerhaft mehr als das 1,5-fache des
 * Höchsttempos der Linie, oder 25 bewegte Messungen mit exakt gleicher Genauigkeit (typisch für GPS-Fälschungs-Apps).
 * Liefert eine Begründung oder null. Bewusst großzügig – echte Ausreißer (Tunnel, Häuserschluchten) lösen nichts aus.
 */
export function gpsPruefen(m: { lat: number; lon: number; genauigkeitM: number; zeit: number }[], vm: string | null): string | null {
  const l = [...m].sort((a, b) => a.zeit - b.zeit);
  const vmax = ((vm ? VMAX[vm] : null) ?? 330) / 3.6;
  let schnell = 0;
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1]!, b = l[i]!;
    const dt = (b.zeit - a.zeit) / 1000; if (dt <= 0) continue;
    const d = Math.hypot((b.lon - a.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180), (b.lat - a.lat) * 110_540);
    const v = d / dt;
    if (d > 800 && v > 120) return "Der Standort springt unmöglich weit";
    if (vm && dt >= 3 && d > 60 && v > vmax * 1.5) { if (++schnell >= 3) return "Der Standort bewegt sich schneller, als dieses Verkehrsmittel fahren kann"; } else schnell = 0;
  }
  const letzte = l.slice(-25);
  if (letzte.length === 25 && letzte.every((x) => x.genauigkeitM === letzte[0]!.genauigkeitM)) {
    const weg = Math.hypot((letzte[24]!.lon - letzte[0]!.lon) * 69_800, (letzte[24]!.lat - letzte[0]!.lat) * 110_540);
    if (weg > 300) return "Der Standort wirkt künstlich (immer gleiche Genauigkeit)";
  }
  return null;
}

