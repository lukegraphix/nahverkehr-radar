import http from "node:http";
/**
 * Schmaler Client für den internen MOTIS-Router. Nur Felder, die die API wirklich nutzt.
 * Das MOTIS-Schema verlässt diesen Dienst nie (Grundsatz: API verbirgt interne Router-Schemata).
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
  /** Haltestellenmitte, wenn sie vom Steig abweicht (von uns ergänzt). */
  mitte?: { lat: number; lon: number };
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
  /** Ziel der Fahrt (Bahnhofsansicht: Ausfahrtrichtung) */
  tripTo?: { name: string; lat: number; lon: number };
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

/**
 * Verbindungssuche darf länger dauern als Abfahrten: Nach längerer Ruhe braucht die erste Suche mehr als 4 s, weil der
 * Router seine Fahrplandaten erst wieder von der Platte lesen muss (dev: 4,0 s → 503, gleich danach 0,3–0,8 s).
 */
export const PLAN_TIMEOUT_MS = 12_000;

export class Motis {
  private readonly agent = new http.Agent({ keepAlive: true, maxSockets: 16, timeout: 30_000 });
  private gesundUm = 0;
  private gesund = false;

  constructor(private readonly basis: string, private readonly timeoutMs = 4000) {}

  /**
   * Interner Router über node:http mit eigenem Keep-Alive-Pool. Nodes eingebautes fetch (undici) brach
   * beim Schließen von Keep-Alive-Verbindungen durch MOTIS mit einer nicht abfangbaren Assertion ab
   * und beendete den Prozess.
   */
  private hole<T>(pfad: string, params: Record<string, string | number | boolean>, timeoutMs = this.timeoutMs): Promise<T> {
    const url = new URL(pfad, this.basis);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    return new Promise<T>((ok, fehler) => {
      const req = http.get(url, { agent: this.agent, headers: { accept: "application/json" } }, (res) => {
        const teile: Buffer[] = [];
        res.on("data", (c: Buffer) => teile.push(c));
        res.on("error", () => fehler(new RouterFehler("Router-Antwort abgebrochen")));
        res.on("end", () => {
          if ((res.statusCode ?? 500) >= 400) return fehler(new RouterFehler(`Router antwortet ${res.statusCode}`, res.statusCode));
          try { ok(JSON.parse(Buffer.concat(teile).toString("utf8")) as T); } catch { fehler(new RouterFehler("Router-Antwort unlesbar")); }
        });
      });
      req.setTimeout(timeoutMs, () => req.destroy(new Error("Timeout")));
      req.on("error", (e) => fehler(new RouterFehler(`Router nicht erreichbar: ${e.message}`)));
    });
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

  /** Verbindungssuche. Umstiegswege immer über echte Straßen (sonst fehlen z. B. Bf -> Busbahnhof Weißenfels). */
  async plan(p: { von: string; nach: string; zeit: Date; ankunft: boolean; modi: string[]; reserveMin: number; rollstuhl?: boolean }) {
    const params: Record<string, string | number | boolean> = {
      fromPlace: p.von, toPlace: p.nach, time: p.zeit.toISOString(), arriveBy: p.ankunft,
      useRoutedTransfers: true, numItineraries: 5, searchWindow: 3600, maxPreTransitTime: 1200, maxPostTransitTime: 1200,
      additionalTransferTime: p.reserveMin, pedestrianProfile: p.rollstuhl ? "WHEELCHAIR" : "FOOT",
    };
    if (p.modi.length) params.transitModes = p.modi.join(",");
    return this.hole<{ itineraries: import("./reise.ts").MotisItinerary[]; direct: import("./reise.ts").MotisItinerary[] }>("/api/v6/plan", params, PLAN_TIMEOUT_MS);
  }

  async orte(text: string, bias: { lat: number; lon: number } | null): Promise<import("./reise.ts").MotisGeo[]> {
    const params: Record<string, string> = { text, language: "de" };
    if (bias) params.place = `${bias.lat},${bias.lon}`;
    return this.hole("/api/v1/geocode", params);
  }

  /** Stadt/Gemeinde eines Punkts (Rückwärtssuche, Standardgebiet = Gemeinde), z. B. für „Kiez in einer anderen Stadt“. */
  async stadt(lat: number, lon: number): Promise<string | null> {
    const r = await this.hole<import("./reise.ts").MotisGeo[]>("/api/v1/reverse-geocode", { place: `${lat},${lon}` });
    for (const g of r ?? []) {
      const a = g.areas?.find((x) => x.default)?.name ?? g.areas?.filter((x) => x.adminLevel >= 6 && x.adminLevel <= 8).at(-1)?.name;
      if (a) return a;
    }
    return null;
  }

  async fahrzeuge(min: [number, number], max: [number, number], zoom: number, von: Date, bis: Date): Promise<import("./reise.ts").MotisMapTrip[]> {
    return this.hole("/api/v5/map/trips", {
      min: `${min[0]},${min[1]}`, max: `${max[0]},${max[1]}`, zoom, startTime: von.toISOString(), endTime: bis.toISOString(),
    });
  }

  /** Fußweg mit Verlauf: reine Gehverbindung über echte Wege; null = nicht gefunden. */
  async gehweg(von: { lat: number; lon: number }, nach: { lat: number; lon: number }, zeit: Date): Promise<{ sek: number; meter: number; polyline: string; praezision: number } | null> {
    const d = await this.hole<{ direct?: { legs: { mode: string; duration: number; distance?: number; legGeometry: { points: string; precision: number } }[] }[] }>("/api/v6/plan", {
      fromPlace: `${von.lat},${von.lon}`, toPlace: `${nach.lat},${nach.lon}`, time: zeit.toISOString(),
      directModes: "WALK", transitModes: "WALK", maxDirectTime: 2700, numItineraries: 1, pedestrianProfile: "FOOT",
    });
    const l = d.direct?.[0]?.legs?.find((x) => x.mode === "WALK");
    return l ? { sek: l.duration, meter: Math.round(l.distance ?? 0), polyline: l.legGeometry.points, praezision: l.legGeometry.precision } : null;
  }

  /** Geroutete Gehzeiten (Sekunden) von einem Punkt zu mehreren Zielen; null = nicht erreichbar (max. 30 min). */
  async gehzeiten(von: { lat: number; lon: number }, ziele: { lat: number; lon: number }[]): Promise<(number | null)[]> {
    const d = await this.hole<{ duration?: number }[]>("/api/v1/one-to-many", {
      one: `${von.lat};${von.lon}`, many: ziele.map((z) => `${z.lat};${z.lon}`).join(","), mode: "WALK", max: 1800, maxMatchingDistance: 250, arriveBy: false,
    });
    return ziele.map((_, i) => (typeof d[i]?.duration === "number" ? d[i]!.duration! : null));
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
