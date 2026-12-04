/**
 * Schmaler Client für den internen MOTIS-Router. Nur Felder, die die API wirklich nutzt.
 * Das MOTIS-Schema verlässt diesen Dienst nie (PLAN.md: API verbirgt interne Router-Schemata).
 */

export interface MotisPlace {
  name: string;
  stopId?: string;
  parentId?: string;
  lat: number;
  lon: number;
  arrival?: string;
  departure?: string;
  scheduledArrival?: string;
  scheduledDeparture?: string;
  track?: string | null;
  scheduledTrack?: string | null;
  cancelled?: boolean;
}

export interface MotisStopTime {
  place: MotisPlace;
  mode: string;
  realTime: boolean;
  headsign: string;
  tripId: string;
  agencyName: string;
  routeShortName: string;
  displayName?: string;
  cancelled?: boolean;
  tripCancelled?: boolean;
}

export interface MotisLeg {
  mode: string;
  from: MotisPlace;
  to: MotisPlace;
  intermediateStops?: MotisPlace[];
  legGeometry: { points: string; precision: number; length: number };
  realTime: boolean;
  headsign?: string;
  tripId?: string;
  agencyName?: string;
  routeShortName?: string;
  displayName?: string;
  cancelled?: boolean;
}

export class RouterFehler extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

export class Motis {
  private gesundUm = 0;
  private gesund = false;

  constructor(private readonly basis: string, private readonly timeoutMs = 4000) {}

  private async hole<T>(pfad: string, params: Record<string, string | number | boolean>): Promise<T> {
    const url = new URL(pfad, this.basis);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    let r: Response;
    try {
      r = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
    } catch (e) {
      throw new RouterFehler(`Router nicht erreichbar: ${(e as Error).name}`);
    }
    if (!r.ok) throw new RouterFehler(`Router antwortet ${r.status}`, r.status);
    return (await r.json()) as T;
  }

  async abfahrten(stopId: string, zeit: Date, fensterSek: number, ankunft = false): Promise<MotisStopTime[]> {
    const d = await this.hole<{ stopTimes: MotisStopTime[] }>("/api/v6/stoptimes", {
      stopId, time: zeit.toISOString(), window: fensterSek, n: 1, arriveBy: ankunft, withScheduledSkippedStops: true,
    });
    return d.stopTimes ?? [];
  }

  async fahrt(tripId: string): Promise<MotisLeg | null> {
    try {
      const d = await this.hole<{ legs: MotisLeg[] }>("/api/v6/trip", { tripId });
      return d.legs?.find((l) => l.tripId === tripId) ?? d.legs?.[0] ?? null;
    } catch (e) {
      if (e instanceof RouterFehler && (e.status === 404 || e.status === 400)) return null;
      throw e;
    }
  }

  /** Verbindungssuche. Umstiegswege immer über echte Straßen (sonst fehlen z. B. Bf -> Busbahnhof Weißenfels, 0006). */
  async plan(p: { von: string; nach: string; zeit: Date; ankunft: boolean; modi: string[]; reserveMin: number; rollstuhl?: boolean }) {
    const params: Record<string, string | number | boolean> = {
      fromPlace: p.von, toPlace: p.nach, time: p.zeit.toISOString(), arriveBy: p.ankunft,
      useRoutedTransfers: true, numItineraries: 5, searchWindow: 3600, maxPreTransitTime: 1200, maxPostTransitTime: 1200,
      additionalTransferTime: p.reserveMin, pedestrianProfile: p.rollstuhl ? "WHEELCHAIR" : "FOOT",
    };
    if (p.modi.length) params.transitModes = p.modi.join(",");
    return this.hole<{ itineraries: import("./reise.ts").MotisItinerary[]; direct: import("./reise.ts").MotisItinerary[] }>("/api/v6/plan", params);
  }

  async orte(text: string, bias: { lat: number; lon: number } | null): Promise<import("./reise.ts").MotisGeo[]> {
    const params: Record<string, string> = { text, language: "de" };
    if (bias) params.place = `${bias.lat},${bias.lon}`;
    return this.hole("/api/v1/geocode", params);
  }

  async fahrzeuge(min: [number, number], max: [number, number], zoom: number, von: Date, bis: Date): Promise<import("./reise.ts").MotisMapTrip[]> {
    return this.hole("/api/v5/map/trips", {
      min: `${min[0]},${min[1]}`, max: `${max[0]},${max[1]}`, zoom, startTime: von.toISOString(), endTime: bis.toISOString(),
    });
  }

  /** Gesundheitsprüfung, 10 s zwischengespeichert. */
  async istGesund(): Promise<boolean> {
    if (Date.now() - this.gesundUm < 10_000) return this.gesund;
    try {
      await this.hole("/api/v1/health", {});
      this.gesund = true;
    } catch {
      this.gesund = false;
    }
    this.gesundUm = Date.now();
    return this.gesund;
  }
}
