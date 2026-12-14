import type { Ereignis, Quellenstatus, Verkehrsmittel, Zeitwert } from "@radar/contracts";

const uhr = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
export const uhrzeit = (iso: string) => uhr.format(new Date(iso));

export const VM_NAME: Record<Verkehrsmittel, string> = {
  fernzug: "Fernzug", regionalzug: "Regionalzug", s_bahn: "S-Bahn", u_bahn: "U-Bahn", tram: "Tram", bus: "Bus",
  faehre: "Fähre", seilbahn: "Seilbahn", sonstiges: "Sonstiges",
};
export const VM_KURZ: Record<Verkehrsmittel, string> = {
  fernzug: "Fern", regionalzug: "Regio", s_bahn: "S", u_bahn: "U", tram: "Tram", bus: "Bus", faehre: "Fähre", seilbahn: "Seilb.", sonstiges: "?",
};

/** Minuten bis zur (erwarteten) Abfahrt, für "in 4 min". */
export function minutenBis(z: Zeitwert, jetzt: number): number {
  return Math.round((Date.parse(z.erwartet ?? z.geplant) - jetzt) / 60_000);
}

export function verspaetungMin(z: Zeitwert): number | null {
  if (!z.erwartet) return null;
  return Math.round((Date.parse(z.erwartet) - Date.parse(z.geplant)) / 60_000);
}

/** Text zur Herkunft der Zeit – Soll, Prognose, gemessen und Fahrgast müssen unterscheidbar sein. */
export function herkunft(z: Zeitwert, jetzt: number): string {
  if (z.typ === "soll") return "Fahrplan";
  const quelle = z.quelle === "dbf" ? "Bahnhofstafel" : z.quelle === "echtzeit" ? "Echtzeit" : z.quelle;
  if (z.gueltigBis && Date.parse(z.gueltigBis) < jetzt && z.beobachtetUm) return `letzter Stand ${uhrzeit(z.beobachtetUm)} (${quelle})`;
  const alter = z.beobachtetUm ? Math.max(0, Math.round((jetzt - Date.parse(z.beobachtetUm)) / 60_000)) : null;
  const typ = z.typ === "prognose" ? "Prognose" : z.typ === "gemessen" ? "gemessen" : "Fahrgastmeldung";
  return `${typ} ${quelle}${alter !== null ? `, vor ${alter} min` : ""}`;
}

export function ereignisText(e: Ereignis, jetzt: number): string {
  const v = verspaetungMin(e.zeit);
  const teile = [
    `${VM_NAME[e.verkehrsmittel]} ${e.linie} nach ${e.richtung}`,
    e.ausfall ? "fällt aus" : `ab ${uhrzeit(e.zeit.geplant)}`,
    v !== null && v !== 0 && !e.ausfall ? `voraussichtlich ${v > 0 ? "+" : ""}${v} Minuten` : null,
    `${e.halt.name}${e.halt.steig ? `, Steig ${e.halt.steig}` : ""}`,
    e.haltEntfaellt ? "Halt entfällt" : null,
    herkunft(e.zeit, jetzt),
  ];
  return teile.filter(Boolean).join(", ");
}

/** Hinweise, die über der Liste stehen müssen (Ausfall braucht expliziten Status). */
export function statusHinweise(quellen: Quellenstatus[]): { text: string; schwere: "info" | "warnung" | "fehler" }[] {
  const h: { text: string; schwere: "info" | "warnung" | "fehler" }[] = [];
  for (const q of quellen) {
    if (q.zustand === "ok" || q.zustand === "nicht_konfiguriert") continue;
    if (q.id === "echtzeit" && q.zustand === "deaktiviert") {
      const tafel = quellen.some((x) => x.id === "dbf" && x.zustand !== "nicht_konfiguriert");
      h.push({ text: tafel ? "Planzeiten – Verspätungen und Ausfälle nur an Bahnhöfen (Bahnhofstafel)" : "Planzeiten – keine Echtzeitdaten eingebunden", schwere: "info" });
      continue;
    }
    if (q.zustand === "wartung") { h.push({ text: q.hinweis ?? "Geplante Aktualisierung läuft", schwere: "warnung" }); continue; }
    h.push({ text: q.hinweis ?? `${q.id}: ${q.zustand}`, schwere: q.zustand === "ausgefallen" ? "fehler" : "warnung" });
  }
  return h;
}
