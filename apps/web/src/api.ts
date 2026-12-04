import type { BoardAntwort, FahrtDetail, FahrzeugeAntwort, Fehlerantwort, NearbyAntwort, OrteAntwort, ReiseAntwort, ReiseSuche, StatusAntwort, Verkehrsmittel } from "@radar/contracts";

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
