import { describe, expect, it } from "vitest";
import { anzeigeName } from "./anzeigename.ts";

describe("anzeigeName", () => {
  it.each([
    ["Leipzig Central Station (FlixTrain)", "Leipzig Hbf"],
    ["Basel Bad Bf (FlixTrain)", "Basel Bad Bf"],
    ["Anklam central bus station", "Anklam ZOB"],
    ["Annecy (Central Bus Station)", "Annecy ZOB"],
    ["Bayreuth central train station", "Bayreuth Hbf"],
    ["Bamberg train station", "Bamberg Bahnhof"],
    // unverändert
    ["Amsterdam Central Station (De Ruijterkade)", "Amsterdam Central Station (De Ruijterkade)"],
    ["Aachen, Hauptbahnhof (Bus)", "Aachen, Hauptbahnhof (Bus)"],
    ["S+U Berlin Hauptbahnhof", "S+U Berlin Hauptbahnhof"],
    ["Aabenraa FlixBus stop (Circkle K-tanken)", "Aabenraa FlixBus stop (Circkle K-tanken)"],
    ["Weißenfels", "Weißenfels"],
  ])("%s -> %s", (a, b) => { expect(anzeigeName(a)).toBe(b); });
});
