import { describe, expect, it } from "vitest";
import { ALLE_FAHRZEUGTYPEN, fahrzeugSvg, fahrzeugTyp } from "./fahrzeugbilder.ts";

describe("fahrzeugTyp", () => {
  it.each([
    ["fernzug", "ICE 28", "ice"], ["fernzug", "IC 55", "ic"], ["fernzug", "EC 7", "ic"], ["fernzug", "FLX10", "ic"],
    ["regionalzug", "RE10", "re"], ["regionalzug", "IRE 3", "re"], ["regionalzug", "RB20", "rb"], ["regionalzug", "RS1", "rb"],
    ["s_bahn", "S1", "s"], ["u_bahn", "U2", "u"], ["tram", "11", "tram"],
    ["bus", "800", "bus"], ["bus", "65", "bus"], ["bus", "SEV", "sev"], ["bus", "SEV RE10", "sev"], ["bus", "RE10", "sev"], ["bus", "S5 SEV", "sev"], ["bus", "EV1", "sev"],
    ["bus", "N5", "bus"], ["bus", "X80", "bus"], ["faehre", "F1", "faehre"],
  ] as const)("%s %s -> %s", (vm, l, t) => { expect(fahrzeugTyp(vm, l)).toBe(t); });
  it("alle Bilder sind gültiges SVG ohne doppelte Attribute", () => {
    for (const t of ALLE_FAHRZEUGTYPEN) {
      for (const svg of [fahrzeugSvg(t), fahrzeugSvg(t, 120, true)]) {
      expect(svg).toMatch(/^<svg [^>]+viewBox="0 0 120 60">/);
      // Aufschriften bleiben lesbar: im gespiegelten Bild hat jede Schrift ihre eigene Rückspiegelung
      if (svg.includes('<svg') && svg.indexOf('matrix(-1 0 0 1 120 0)') > 0 && svg.indexOf('matrix(-1 0 0 1 120 0)') < svg.indexOf('<path')) expect((svg.match(/matrix\(-1 0 0 1 /g)?.length ?? 0) - 1).toBe(svg.match(/<text/g)?.length ?? 0);
      for (const tag of svg.match(/<[a-z]+ [^>]*>/g) ?? []) {
        const namen = [...tag.matchAll(/\s([a-z-]+)=/g)].map((m) => m[1]);
        expect(new Set(namen).size, `${t}: ${tag.slice(0, 60)}`).toBe(namen.length);
      }
      }
    }
  });
});
