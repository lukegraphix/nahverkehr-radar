import { describe, expect, it } from "vitest";
import { bewerten, grundPruefen } from "./meldungen.ts";

describe("grundPruefen (keine Personendaten)", () => {
  it.each([
    ["Fahrer war max@example.de", /E-Mail/],
    ["siehe www.beispiel.de", /Links/],
    ["ruft 0341 1234567 an", /Telefon/],
    ["Auto L-AB 1234 blockiert", /Kennzeichen/],
    ["@hans hat gedrängelt", /Namen/],
  ])("%s -> abgelehnt", (g, m) => { expect(grundPruefen(g)).toMatch(m); });
  it.each(["Baustelle am Halt", "Anzeige zeigt nichts", "Linie 15 kam 12 min später", "Gleis 2 statt 3", null, ""])("%s -> ok", (g) => {
    expect(grundPruefen(g)).toBeNull();
  });
});

describe("bewerten", () => {
  it("eine Person unbestätigt, zwei mehrfach, Widerspruch überwiegt -> umstritten", () => {
    expect(bewerten(1, 0, 0)).toBe("unbestaetigt");
    expect(bewerten(2, 0, 0)).toBe("mehrfach_gemeldet");
    expect(bewerten(1, 1, 0)).toBe("mehrfach_gemeldet");
    expect(bewerten(1, 0, 1)).toBe("umstritten");
    expect(bewerten(2, 0, 3)).toBe("umstritten");
  });
});
