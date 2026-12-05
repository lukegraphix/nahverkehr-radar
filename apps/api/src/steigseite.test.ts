import { describe, expect, it } from "vitest";
import { steigHinweis, type Ueberweg } from "./steigseite.ts";

// Gehrichtung nach Norden entlang lon 12.3380; 1 m Ost ≈ 1/(111320·cos 51.33°) ≈ 0.0000144°
const OST = 0.0000144, NORD = 1 / 110_540;
const weg = (ende: [number, number]): [number, number][] => [[12.338, 51.331], [12.338, 51.332], [12.338, 51.3325], ende];

describe("steigHinweis", () => {
  it("Steig 9 m östlich der Achse bei Gehrichtung Nord -> rechts, mit nächster Ampel", () => {
    const ziel = { lat: 51.3325, lon: 12.338 + 9 * OST };
    const uw: Ueberweg[] = [
      { lat: 51.3325 - 22 * NORD, lon: 12.338, art: "ampel", ton: true },
      { lat: 51.3325 - 5 * NORD, lon: 12.338, art: "ungeregelt", ton: false },
      { lat: 51.3325 - 200 * NORD, lon: 12.338, art: "zebra", ton: false },
    ];
    const h = steigHinweis(weg([ziel.lon, ziel.lat]), ziel, uw, "Steig 1")!;
    expect(h.seite).toBe("rechts");
    expect(h.abstandM).toBe(9);
    expect(h.ueberweg).toMatchObject({ art: "ampel", abstandM: 25 });
    expect(h.text).toBe("Steig 1 liegt in Gehrichtung rechts. Falls du auf der anderen Seite gehst: an der Ampel (mit Ton) ca. 25 m vom Steig die Straßenseite wechseln.");
  });
  it("Steig westlich -> links; ohne gesicherten Überweg Warnhinweis", () => {
    const ziel = { lat: 51.3325, lon: 12.338 - 8 * OST };
    const h = steigHinweis(weg([ziel.lon, ziel.lat]), ziel, [], "Steig 2")!;
    expect(h.seite).toBe("links");
    expect(h.text).toMatch(/Kein gesicherter Überweg/);
  });
  it("Steig direkt am Weg (eigener Gehweg) -> kein Hinweis", () => {
    const ziel = { lat: 51.3325, lon: 12.338 + 2 * OST };
    expect(steigHinweis(weg([ziel.lon, ziel.lat]), ziel, [], "Steig 1")).toBeNull();
  });
});
