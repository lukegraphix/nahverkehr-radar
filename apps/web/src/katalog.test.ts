import { describe, expect, it } from "vitest";
import { istNeu, KOFI_PAKETE, NEU_SEIT, ungesehen } from "./katalog.ts";
import { AUSSTATTUNG } from "./hute.ts";

describe("Laden-Katalog (0068)", () => {
  it("„Neu“ gilt 14 Tage ab dem Datum, nicht davor", () => {
    expect(istNeu("hut.linienmuetze", new Date("2026-12-12T10:00:00"))).toBe(true);
    expect(istNeu("hut.linienmuetze", new Date("2026-12-25T10:00:00"))).toBe(true);
    expect(istNeu("hut.linienmuetze", new Date("2026-12-27T10:00:00"))).toBe(false);
    expect(istNeu("hut.linienmuetze", new Date("2026-12-01T10:00:00"))).toBe(false);
    expect(istNeu("hut.partyhut", new Date("2026-12-12T10:00:00"))).toBe(false);
  });
  it("Hinweis-Punkt: neue ungesehene Stücke und nicht abgeholte Dankeschöns, je Stück einmal", () => {
    const tag = new Date("2026-12-13T10:00:00");
    const alleNeu = Object.keys(NEU_SEIT).length;
    expect(ungesehen(new Set(), new Set(), tag)).toBe(alleNeu);
    expect(ungesehen(new Set(["hut.linienmuetze"]), new Set(Object.keys(NEU_SEIT).map((i) => `neu:${i}`)), tag)).toBe(1);
    expect(ungesehen(new Set(["hut.linienmuetze"]), new Set([...Object.keys(NEU_SEIT).map((i) => `neu:${i}`), "extra:hut.linienmuetze"]), tag)).toBe(0);
  });
  it("Ko-fi-Pakete: jede höhere Stufe enthält die niedrigere; Katalogstücke tragen die richtige Mindeststufe", () => {
    expect(KOFI_PAKETE.liniencrew).toEqual(expect.arrayContaining(KOFI_PAKETE.fruehschicht));
    expect(KOFI_PAKETE.kiezatelier).toEqual(expect.arrayContaining(KOFI_PAKETE.liniencrew));
    const stufe = (id: string) => (["fruehschicht", "liniencrew", "kiezatelier"] as const).find((s) => KOFI_PAKETE[s].includes(id));
    for (const h of Object.values(AUSSTATTUNG).flat().filter((x) => x.kofi)) expect(stufe(h.id)).toBe(h.kofi);
  });
});
