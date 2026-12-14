import { describe, expect, it } from "vitest";
import { projektLinks } from "./appVersion.ts";

describe("Versionsanzeige: Projektlinks", () => {
  it("Release ohne Revision verlinkt den Tag der Version", () => {
    const l = projektLinks("https://github.com/beispiel/nahverkehr-radar", "0.1.0", "");
    expect(l.quellcode).toBe("https://github.com/beispiel/nahverkehr-radar/tree/v0.1.0");
    expect(l.neu).toBe("https://github.com/beispiel/nahverkehr-radar/blob/v0.1.0/CHANGELOG.md");
    expect(l.fehler).toBe("https://github.com/beispiel/nahverkehr-radar/issues/new?template=fehler.yml");
  });
  it("mit Revision verlinkt genau diesen Stand; .git und Schrägstrich am Ende stören nicht", () => {
    expect(projektLinks("https://github.com/beispiel/radar.git/", "0.1.0", "abc1234").quellcode).toBe("https://github.com/beispiel/radar/tree/abc1234");
  });
  it("andere Quellcode-Adresse (z. B. Archiv) bleibt unverändert, keine abgeleiteten Links", () => {
    const l = projektLinks("https://example.org/quellen/radar-0.1.0.tar.gz", "0.1.0", "");
    expect(l).toEqual({ quellcode: "https://example.org/quellen/radar-0.1.0.tar.gz", neu: null, selbstHosten: null, fehler: null, vorschlag: null });
  });
});
