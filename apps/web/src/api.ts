import type { BoardAntwort, FahrtDetail, Fehlerantwort, NearbyAntwort, StatusAntwort, Verkehrsmittel } from "@radar/contracts";

export class ApiFehler extends Error {
  constructor(readonly antwort: Fehlerantwort | null, readonly status: number) {
    super(antwort?.fehler ?? `HTTP ${status}`);
  }
}

async function hole<T>(pfad: string, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try {
    r = await fetch(pfad, { signal, headers: { Accept: "application/json" } });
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
