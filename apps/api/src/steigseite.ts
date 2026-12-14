/**
 * Straßenseite des Steigs am Ende eines Fußwegs. Ohne I/O.
 * Viele Straßen haben in OSM keine eigenen Gehwege; der Fußweg läuft dann auf der Straßenachse und endet mit
 * einem kurzen Stück zum Steig. Liegt der Steig ≥ 5 m neben der Achse, steht er auf einer Seite: links/rechts in
 * Gehrichtung. Dazu der nächste sichere Überweg (Ampel, Zebrastreifen, markiert) bis 60 m vom Steig.
 */
export type Ueberweg = { lat: number; lon: number; art: "ampel" | "zebra" | "markiert" | "ungeregelt" | "bahn"; ton: boolean };
export interface SteigHinweis { seite: "links" | "rechts"; abstandM: number; ueberweg: { art: Ueberweg["art"]; abstandM: number; lat: number; lon: number } | null; text: string }

type P = { x: number; y: number };

export function steigHinweis(weg: [number, number][], ziel: { lat: number; lon: number }, ueberwege: Ueberweg[], steigName: string): SteigHinweis | null {
  if (weg.length < 2) return null;
  const k = Math.cos((ziel.lat * Math.PI) / 180);
  const m = ([lon, lat]: [number, number]): P => ({ x: (lon - ziel.lon) * k * 111_320, y: (lat - ziel.lat) * 110_540 });
  const pts = weg.map(m);
  // Kurzes Endstück direkt zum Steig weglassen (Punkte < 4 m am Ende), dann die letzten ~120 m betrachten
  let ende = pts.length;
  while (ende > 1 && Math.hypot(pts[ende - 1]!.x, pts[ende - 1]!.y) < 4) ende--;
  if (ende < 2) return null;
  let beste: { d: number; a: P; b: P } | null = null;
  let strecke = 0;
  for (let i = ende - 1; i > 0 && strecke < 120; i--) {
    const a = pts[i - 1]!, b = pts[i]!;
    strecke += Math.hypot(b.x - a.x, b.y - a.y);
    const d = abstand({ x: 0, y: 0 }, a, b);
    if (!beste || d < beste.d) beste = { d, a, b };
  }
  if (!beste || beste.d < 5 || beste.d > 40) return null; // am Weg selbst bzw. Endstück unplausibel lang
  const kreuz = (beste.b.x - beste.a.x) * (0 - beste.a.y) - (beste.b.y - beste.a.y) * (0 - beste.a.x);
  const seite = kreuz > 0 ? "links" : "rechts";
  const sicher = ueberwege
    .filter((u) => u.art === "ampel" || u.art === "zebra" || u.art === "markiert")
    .map((u) => ({ u, d: Math.hypot((u.lon - ziel.lon) * k * 111_320, (u.lat - ziel.lat) * 110_540) }))
    .filter((x) => x.d <= 60)
    .sort((x, y) => x.d - y.d)[0];
  const rund = (x: number) => Math.max(5, Math.round(x / 5) * 5);
  const name = { ampel: "Ampel", zebra: "Zebrastreifen", markiert: "markierten Querung", ungeregelt: "Querung", bahn: "Querung" };
  const text = `${steigName} liegt in Gehrichtung ${seite}. ` + (sicher
    ? `Falls du auf der anderen Seite gehst: an der ${name[sicher.u.art]}${sicher.u.ton ? " (mit Ton)" : ""} ca. ${rund(sicher.d)} m vom Steig die Straßenseite wechseln.`
    : "Kein gesicherter Überweg in der Nähe – bitte die Straße aufmerksam überqueren.");
  return {
    seite, abstandM: Math.round(beste.d),
    ueberweg: sicher ? { art: sicher.u.art, abstandM: rund(sicher.d), lat: sicher.u.lat, lon: sicher.u.lon } : null, text,
  };
}

function abstand(p: P, a: P, b: P): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
