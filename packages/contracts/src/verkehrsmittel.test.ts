import { describe, expect, it } from "vitest";
import { haltSchluessel, verkehrsmittelAus } from "./index.ts";

describe("verkehrsmittelAus", () => {
  it.each([
    ["REGIONAL_RAIL", "ICE 29", "fernzug"],
    ["REGIONAL_RAIL", "IC 61", "fernzug"],
    ["REGIONAL_RAIL", "EC 97", "fernzug"],
    ["REGIONAL_RAIL", "FLX10", "fernzug"],
    ["REGIONAL_RAIL", "NJ 40421", "fernzug"],
    ["REGIONAL_RAIL", "RE15", "regionalzug"],
    ["REGIONAL_RAIL", "RB76", "regionalzug"],
    ["REGIONAL_RAIL", "IRE 3", "regionalzug"], // IRE ist Regionalverkehr, nicht IR/IC
    ["REGIONAL_RAIL", "ICX", "regionalzug"],   // kein Präfix-Fehlgriff
    ["REGIONAL_RAIL", "S6", "s_bahn"],
    ["REGIONAL_RAIL", "S 1", "s_bahn"],
    ["REGIONAL_RAIL", "STB", "regionalzug"],   // beginnt mit S, ist aber keine S-Bahn
    ["SUBWAY", "U3", "u_bahn"],
    ["TRAM", "11", "tram"],
    ["BUS", "497 RufBus", "bus"],
    ["BUS", "ICE-Ersatz", "bus"],              // SEV-Bus bleibt Bus
    ["FERRY", "F1", "faehre"],
    ["FUNICULAR", "", "seilbahn"],
    ["WALK", "", "sonstiges"],
  ] as const)("%s %s -> %s", (modus, linie, erwartet) => {
    expect(verkehrsmittelAus(modus, linie)).toBe(erwartet);
  });
});

describe("haltSchluessel", () => {
  it("rundet und normalisiert", () => {
    expect(haltSchluessel(" Leipzig  Hbf ", 51.345473999, 12.382064)).toBe("Leipzig Hbf@51.3455,12.3821");
  });
});
