/** Dekodiert eine Encoded Polyline (Google-Format) mit gegebener Präzision zu [lon, lat]-Paaren. */
export function dekodiere(s: string, praezision: number): [number, number][] {
  const faktor = 10 ** praezision;
  const punkte: [number, number][] = [];
  let i = 0, lat = 0, lon = 0;
  while (i < s.length) {
    for (const achse of [0, 1]) {
      let erg = 0, shift = 0, b: number;
      do {
        b = s.charCodeAt(i++) - 63;
        erg |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20 && i < s.length + 1);
      const d = erg & 1 ? ~(erg >> 1) : erg >> 1;
      if (achse === 0) lat += d; else lon += d;
    }
    punkte.push([lon / faktor, lat / faktor]);
  }
  return punkte;
}
