import type { Wegpunkt, BoardAntwort, FahrtDetail, FahrzeugeAntwort, Fehlerantwort, NearbyAntwort, OrteAntwort, ReiseAntwort, ReiseSuche, StatusAntwort, Verkehrsmittel } from "@radar/contracts";

export class ApiFehler extends Error {
  constructor(readonly antwort: Fehlerantwort | null, readonly status: number) {
    super(antwort?.fehler ?? `HTTP ${status}`);
  }
}

async function hole<T>(pfad: string, signal?: AbortSignal, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(pfad, { signal, ...init, headers: { Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}) } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiFehler({ fehler: "Keine Verbindung zum Server", code: "quelle_ausgefallen" }, 0);
  }
  const body = (await r.json().catch(() => null)) as T | Fehlerantwort | null;
  if (!r.ok) throw new ApiFehler(body as Fehlerantwort | null, r.status);
  return body as T;
}

/** Auf ~100 m gerundet, bevor die Position das Gerät verlässt (MODELL.md). */
export function runde(lat: number, lon: number): [number, number] {
  return [Math.round(lat * 1000) / 1000, Math.round(lon * 1000) / 1000];
}

export function nearby(lat: number, lon: number, radius: number, minuten: number, vm: Verkehrsmittel[], signal?: AbortSignal) {
  const [rl, ro] = runde(lat, lon);
  const q = new URLSearchParams({ lat: String(rl), lon: String(ro), radius: String(radius), minuten: String(minuten) });
  if (vm.length) q.set("vm", vm.join(","));
  return hole<NearbyAntwort>(`/api/nearby?${q}`, signal);
}

export const board = (haltId: string, signal?: AbortSignal) => hole<BoardAntwort>(`/api/board?halt=${encodeURIComponent(haltId)}`, signal);
export const fahrt = (id: string, signal?: AbortSignal) => hole<FahrtDetail>(`/api/trips/${encodeURIComponent(id)}`, signal);
export const status = () => hole<StatusAntwort>("/api/status");

export function orte(q: string, bias: { lat: number; lon: number } | null, signal?: AbortSignal) {
  const p = new URLSearchParams({ q });
  if (bias) { const [la, lo] = runde(bias.lat, bias.lon); p.set("lat", String(la)); p.set("lon", String(lo)); }
  return hole<OrteAntwort>(`/api/orte?${p}`, signal);
}

/** Start und Ziel gehen nur im Body an den Server (MODELL.md). */
export const reisen = (suche: ReiseSuche, signal?: AbortSignal) =>
  hole<ReiseAntwort>("/api/reisen/suche", signal, { method: "POST", body: JSON.stringify(suche) });

export function fahrzeuge(bbox: [number, number, number, number], zoom: number, signal?: AbortSignal) {
  return hole<FahrzeugeAntwort>(`/api/fahrzeuge?bbox=${bbox.map((x) => x.toFixed(3)).join(",")}&zoom=${Math.floor(zoom)}`, signal);
}

/** Genaue Position nur im Body an den eigenen Router (geroutete Gehzeit), nie in der URL. */
export const fusswege = (von: { lat: number; lon: number }, halte: string[], signal?: AbortSignal) =>
  hole<{ wege: { haltId: string; gehMin: number | null }[] }>("/api/fusswege", signal, { method: "POST", body: JSON.stringify({ von, halte }) });

export const pushSchluessel = () => hole<{ aktiv: boolean; schluessel: string | null }>("/api/push/schluessel");

export interface WacheAntwort {
  id: string; status: "geplant" | "versendet" | "abgebrochen" | "fehlgeschlagen" | "verpasst";
  alarmUm: string; sofort: boolean; versendetUm: string | null; fehler: string | null; abfahrt: string; gehMin: number; token?: string;
}
export const wacheAnlegen = (b: unknown) => hole<WacheAntwort>("/api/wachen", undefined, { method: "POST", body: JSON.stringify(b) });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
export async function wacheLesen(id: string, token: string): Promise<WacheAntwort> {
  const r = await fetch(`/api/wachen/${id}`, { headers: auth(token) });
  if (!r.ok) throw new ApiFehler(null, r.status);
  return r.json() as Promise<WacheAntwort>;
}
export async function wacheGehzeit(id: string, token: string, gehMin: number): Promise<WacheAntwort> {
  const r = await fetch(`/api/wachen/${id}`, { method: "PATCH", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify({ gehMin }) });
  if (!r.ok) throw new ApiFehler(null, r.status);
  return r.json() as Promise<WacheAntwort>;
}
export async function wacheLoeschen(id: string, token: string): Promise<void> {
  await fetch(`/api/wachen/${id}`, { method: "DELETE", headers: auth(token) });
}

export async function wacheLive(id: string, token: string, aktiv: boolean, schritte: { zeit: string; titel: string; text: string }[]): Promise<void> {
  const r = await fetch(`/api/wachen/${id}/live`, { method: "PUT", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify({ aktiv, schritte }) });
  if (!r.ok) throw new ApiFehler(null, r.status);
}

/** „Diese Fahrt nehmen“: Ausstieg auf der Fahrt oder beliebiges Ziel (bester Ausstieg wird gesucht). */
export const mitFahrt = (b: { fahrtId: string; einstiegHaltId?: string; ausstiegHaltId?: string; nach?: Wegpunkt; umstiegsreserveMin?: number }) =>
  hole<ReiseAntwort>("/api/reisen/mit-fahrt", undefined, { method: "POST", body: JSON.stringify(b) });
