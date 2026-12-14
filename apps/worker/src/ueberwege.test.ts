import { describe, expect, it } from "vitest";
import { ueberwegArt } from "./ueberwege.ts";

describe("ueberwegArt (OSM-Tags)", () => {
  it.each([
    [{ highway: "crossing", crossing: "traffic_signals" }, "ampel"],
    [{ highway: "crossing", crossing: "marked", "crossing:signals": "yes" }, "ampel"],
    [{ highway: "crossing", crossing: "zebra" }, "zebra"],
    [{ highway: "crossing", crossing: "uncontrolled", crossing_ref: "zebra" }, "zebra"],
    [{ highway: "crossing", crossing: "marked", "crossing:markings": "dashes" }, "markiert"],
    [{ highway: "crossing", crossing: "uncontrolled" }, "markiert"],
    [{ highway: "crossing", crossing: "unmarked" }, "ungeregelt"],
    [{ highway: "crossing" }, "ungeregelt"],
    [{ railway: "crossing" }, "bahn"],
  ] as const)("%o -> %s", (p, art) => { expect(ueberwegArt(p as Record<string, string>)).toBe(art); });
});
