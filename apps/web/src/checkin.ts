/** „Alles gut?“ – wann fragen? Web-App: meist nur kurz offen, daher zählt vor allem das Öffnen während der Fahrt. */
export const CHECKIN = { nachAbfahrtMs: 60_000, vorAnkunftMs: 45_000, nachOeffnenMs: 5 * 60_000, offenMs: 8 * 60_000 } as const;
export function checkinFaellig(o: { jetzt: number; abMs: number; anMs: number; zuletzt: number | null; neuGeoeffnet: boolean; mitfahrt: boolean }): boolean {
  if (!o.mitfahrt || o.jetzt < o.abMs + CHECKIN.nachAbfahrtMs || o.jetzt > o.anMs - CHECKIN.vorAnkunftMs) return false;
  return o.zuletzt === null || o.jetzt - o.zuletzt >= (o.neuGeoeffnet ? CHECKIN.nachOeffnenMs : CHECKIN.offenMs);
}
