/**
 * Laden-Katalog: seit wann es ein Stück gibt („Neu“ 14 Tage lang mit Hinweis-Punkt) und die Ko-fi-Pakete.
 * Neues Stück: Eintrag im jeweiligen Katalog (Hüte, Umhänge, Kiez …) und hier das Datum – Listen wachsen nicht,
 * weil „Neu“ von selbst ausläuft.
 */
import { useSyncExternalStore } from "react";
import type { KofiStufe } from "./kofi-extras.ts";

export const NEU_TAGE = 14;
/** Stück-ID → erster Tag im Spiel (YYYY-MM-DD). */
export const NEU_SEIT: Record<string, string> = {
  "hut.linienmuetze": "2026-12-12", "oberteil.weichenjacke": "2026-12-12", "umhang.linienumhang": "2026-12-12",
  "begleiter.fiete": "2026-12-12", "frisur-kupferstraehne": "2026-12-12", "kulisse.kanallichter": "2026-12-12",
};
export const istNeu = (id: string, jetzt = new Date()) => {
  const s = NEU_SEIT[id];
  return Boolean(s && jetzt.getTime() - Date.parse(`${s}T00:00:00`) < NEU_TAGE * 86_400_000 && jetzt.getTime() >= Date.parse(`${s}T00:00:00`));
};

/** Ko-fi-Willkommenspakete je Stufe (wie der Server, apps/api/src/extras.ts). */
export const KOFI_PAKETE: Record<KofiStufe, string[]> = {
  fruehschicht: ["hut.linienmuetze", "oberteil.weichenjacke"],
  liniencrew: ["hut.linienmuetze", "oberteil.weichenjacke", "umhang.linienumhang", "begleiter.fiete"],
  kiezatelier: ["hut.linienmuetze", "oberteil.weichenjacke", "umhang.linienumhang", "begleiter.fiete", "frisur-kupferstraehne", "kulisse.kanallichter"],
};
export const EXTRA_NAME: Record<string, string> = {
  "hut.linienmuetze": "Linienmütze", "oberteil.weichenjacke": "Weichenjacke", "umhang.linienumhang": "Linienumhang",
  "begleiter.fiete": "Fiete, der Bahnsteigfuchs", "frisur-kupferstraehne": "Frisur Kupfersträhne", "kulisse.kanallichter": "Kulisse Kanallichter",
  // Kiezkollektionen 2027
  "hut.regenkappe": "Regenkappe", "hut.schirmmuetze": "Schirmmütze", "hut.bluetenband": "Blütenband", "hut.seebrise": "Strohhut Seebrise",
  "hut.geisterbahn": "Hexenhut Geisterbahn", "hut.zipfelmuetze": "Zipfelmütze", "oberteil.regenparka": "Regenparka",
  "oberteil.schaffnermantel": "Schaffnermantel", "oberteil.latzhose": "Latzhose", "oberteil.matrosenshirt": "Matrosenshirt",
  "oberteil.fledermausfrack": "Fledermausfrack", "oberteil.steppjacke": "Steppjacke", "begleiter.dackel": "Bahnhofsdackel",
  "kulisse.fruehschicht": "Bahnsteig Frühschicht", "kulisse.regenlinie": "Regenkulisse", "kulisse.osterfahrt": "Blütenkulisse",
  "kulisse.seebrise": "Seebrise am Wasser", "kulisse.geisterbahn": "Geisterbahn", "kulisse.winterdorf": "Winterdorf",
};

// ---------- Gesehen-Merker (auf dem Gerät): neue Stücke und abgeholte Dankeschöns ----------
const KEY = "radar.laden.gesehen";
let gesehen: ReadonlySet<string> = (() => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]); } catch { return new Set<string>(); } })();
const hoerer = new Set<() => void>();
export function alsGesehen(ids: string[]): void {
  const neu = ids.filter((i) => !gesehen.has(i));
  if (!neu.length) return;
  gesehen = new Set([...gesehen, ...neu]);
  try { localStorage.setItem(KEY, JSON.stringify([...gesehen].slice(-300))); } catch { /* privat */ }
  hoerer.forEach((h) => h());
}
/** Merker wieder entfernen (Admin: Ko-fi-Stücke entfernt → Dankeschön soll erneut erscheinen). */
export function nichtMehrGesehen(ids: string[]): void {
  const weg = new Set(ids);
  if (![...gesehen].some((i) => weg.has(i))) return;
  gesehen = new Set([...gesehen].filter((i) => !weg.has(i)));
  try { localStorage.setItem(KEY, JSON.stringify([...gesehen])); } catch { /* privat */ }
  hoerer.forEach((h) => h());
}
export const useGesehen = () => useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, () => gesehen, () => gesehen);
/** Hinweis-Punkt: neue, noch nicht angesehene Stücke und erhaltene, noch nicht abgeholte Dankeschöns. */
export function ungesehen(extras: ReadonlySet<string>, gesehenSet: ReadonlySet<string> = gesehen, jetzt = new Date()): number {
  const neu = Object.keys(NEU_SEIT).filter((id) => istNeu(id, jetzt) && !gesehenSet.has(`neu:${id}`));
  const abholen = [...extras].filter((id) => !gesehenSet.has(`extra:${id}`));
  return new Set([...neu, ...abholen]).size;
}
