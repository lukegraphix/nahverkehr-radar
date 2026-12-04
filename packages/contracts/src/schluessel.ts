/**
 * Stabiler Haltestellenschlüssel für Favoriten und gespeicherte Reisen.
 * Feed-IDs ändern sich zwischen Datenständen (0004), Name + auf ~10 m gerundete Koordinate nicht.
 * Beim Laden ordnet die API den Schlüssel dem nächstgelegenen gleichnamigen Halt im aktiven Stand zu.
 */
export function haltSchluessel(name: string, lat: number, lon: number): string {
  const n = name.normalize("NFC").trim().replace(/\s+/g, " ");
  return `${n}@${lat.toFixed(4)},${lon.toFixed(4)}`;
}
