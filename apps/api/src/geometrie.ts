/**
 * Bereinigung berechneter Linienverläufe (0007).
 * Der Feed hat keine shapes.txt; MOTIS routet den Verlauf von Halt zu Halt über OSM. Liegt ein Halt
 * neben der Straße, entsteht ein kurzer Stichweg „hinein, wenden, zurück“, den Bus und Tram nicht fahren.
 */

export type LonLat = [number, number];

export function dekodieren(s: string, praezision: number): LonLat[] {
  const f = 10 ** praezision;
  const pts: LonLat[] = [];
  let i = 0, lat = 0, lon = 0;
  while (i < s.length) {
    for (const achse of [0, 1]) {
      let erg = 0, shift = 0, b: number;
      do { b = s.charCodeAt(i++) - 63; erg |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i <= s.length);
      const d = erg & 1 ? ~(erg >> 1) : erg >> 1;
      if (achse === 0) lat += d; else lon += d;
    }
    pts.push([lon / f, lat / f]);
  }
  return pts;
}

export function kodieren(pts: LonLat[], praezision: number): string {
  const f = 10 ** praezision;
  let out = "", plat = 0, plon = 0;
  const zahl = (v: number) => {
    let x = v < 0 ? ~(v << 1) : v << 1;
    let s = "";
    while (x >= 0x20) { s += String.fromCharCode((0x20 | (x & 0x1f)) + 63); x >>= 5; }
    return s + String.fromCharCode(x + 63);
  };
  for (const [lon, lat] of pts) {
    const la = Math.round(lat * f), lo = Math.round(lon * f);
    out += zahl(la - plat) + zahl(lo - plon);
    plat = la; plon = lo;
  }
  return out;
}

export function meter(a: LonLat, b: LonLat): number {
  const dx = (b[0] - a[0]) * 111_320 * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  const dy = (b[1] - a[1]) * 110_540;
  return Math.hypot(dx, dy);
}

function richtung(a: LonLat, b: LonLat): number {
  return Math.atan2((b[0] - a[0]) * Math.cos(a[1] * (Math.PI / 180)), b[1] - a[1]);
}

/**
 * Entfernt Stichwege: Kehren (Richtungswechsel > 150°), an denen der Weg auf sich selbst zurückläuft.
 * Der Stichweg wird bis dorthin zurückverfolgt, wo Hin- und Rückweg auseinandergehen (Abstand > toleranzM),
 * und nur entfernt, wenn er einfach gemessen höchstens maxM lang ist.
 */
export function stichwegeEntfernen(pts: LonLat[], maxM = 300, toleranzM = 20): { punkte: LonLat[]; entfernt: number } {
  let p = pts.slice();
  let entfernt = 0;
  for (let runde = 0; runde < 20; runde++) {
    let geaendert = false;
    for (let k = 1; k < p.length - 1; k++) {
      const a0 = p[k - 1]!, k0 = p[k]!, b0 = p[k + 1]!;
      if (meter(a0, k0) < 1 || meter(k0, b0) < 1) continue;
      let w = Math.abs(richtung(a0, k0) - richtung(k0, b0));
      if (w > Math.PI) w = 2 * Math.PI - w;
      if (w < (150 * Math.PI) / 180) continue;
      // zurückverfolgen, solange der Rückweg auf dem Hinweg liegt
      let a = k - 1, b = k + 1;
      const naheRueckweg = (i: number, j: number) => {
        for (let x = j; x < Math.min(p.length, j + 6); x++) if (meter(p[i]!, p[x]!) <= toleranzM) return x;
        return -1;
      };
      while (a > 0) {
        const t = naheRueckweg(a - 1, b);
        if (t < 0) break;
        a--; b = t;
      }
      let laenge = 0;
      for (let i = a; i < k; i++) laenge += meter(p[i]!, p[i + 1]!);
      if (laenge < 5 || laenge > maxM || a === 0 || b >= p.length - 1) continue;
      p = [...p.slice(0, a + 1), ...p.slice(b)];
      entfernt++;
      geaendert = true;
      break;
    }
    if (!geaendert) break;
  }
  return { punkte: p, entfernt };
}

/**
 * Entfernt geschlossene Bögen: Der Weg kehrt nach 150–maxM Metern bis auf schliessM an einen früheren
 * Punkt zurück, ohne dass im Bogen ein Halt liegt (Bus 65 Grünau-Nord: 207 m, 0007). Bögen mit Halt
 * bleiben – das können echte Wendeschleifen sein.
 */
export function boegenEntfernen(pts: LonLat[], halte: LonLat[], maxM = 500, schliessM = 40, haltM = 30): { punkte: LonLat[]; entfernt: number } {
  const p = pts.slice();
  const cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1]! + meter(p[i - 1]!, p[i]!));
  const raus = new Set<number>();
  let entfernt = 0;
  let i = 0;
  while (i < p.length) {
    let fund = -1;
    for (let k = i + 3; k < p.length && cum[k]! - cum[i]! <= maxM; k++) {
      if (cum[k]! - cum[i]! >= 150 && meter(p[i]!, p[k]!) <= schliessM) fund = k;
    }
    if (fund > 0) {
      let mitHalt = false;
      for (const h of halte) {
        if (meter(h, p[i]!) <= haltM || meter(h, p[fund]!) <= haltM) continue; // Halte an den Enden zählen nicht
        for (let x = i + 1; x < fund; x++) if (meter(h, p[x]!) <= haltM) { mitHalt = true; break; }
        if (mitHalt) break;
      }
      if (!mitHalt) {
        for (let x = i + 1; x < fund; x++) raus.add(x);
        entfernt++;
        i = fund;
        continue;
      }
    }
    i++;
  }
  return { punkte: raus.size ? p.filter((_, x) => !raus.has(x)) : p, entfernt };
}

/** Nur Bus und Tram: Züge wenden tatsächlich (Kopfbahnhöfe). */
export function verlaufBereinigen(polyline: string, praezision: number, schienenfern: boolean, halte: LonLat[] = []): { polyline: string; entfernt: number } {
  if (!schienenfern || !polyline) return { polyline, entfernt: 0 };
  const s = stichwegeEntfernen(dekodieren(polyline, praezision));
  const b = boegenEntfernen(s.punkte, halte);
  const entfernt = s.entfernt + b.entfernt;
  return entfernt ? { polyline: kodieren(b.punkte, praezision), entfernt } : { polyline, entfernt: 0 };
}
