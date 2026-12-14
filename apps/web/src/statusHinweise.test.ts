import { describe, expect, it } from "vitest";
import type { Quellenstatus } from "@radar/contracts";
import { statusHinweise } from "./format.ts";

const q = (id: string, zustand: string): Quellenstatus => ({ id, zustand, hinweis: null, datenstand: null, gueltigBis: null, geprueftUm: "2026-12-14T00:00:00Z" } as unknown as Quellenstatus);

describe("Statushinweis Echtzeit", () => {
  it("mit eingerichteter Bahnhofstafel: Planzeiten, Verspätungen nur an Bahnhöfen", () => {
    expect(statusHinweise([q("echtzeit", "deaktiviert"), q("dbf", "ok")])[0]!.text).toBe("Planzeiten – Verspätungen und Ausfälle nur an Bahnhöfen (Bahnhofstafel)");
  });
  it("ohne Bahnhofstafel: keine Echtzeitdaten", () => {
    expect(statusHinweise([q("echtzeit", "deaktiviert"), q("dbf", "nicht_konfiguriert")])[0]!.text).toBe("Planzeiten – keine Echtzeitdaten eingebunden");
  });
});
