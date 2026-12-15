import os from "node:os";
import { describe, expect, it } from "vitest";
import { instanzName } from "./betrieb.ts";

describe("instanzName", () => {
  it("nimmt den Hostnamen aus APP_ORIGIN ohne Port", () => {
    expect(instanzName("https://radar.example.org")).toBe("radar.example.org");
    expect(instanzName("https://test.example.org:4300")).toBe("test.example.org");
  });
  it("fällt ohne gültige Adresse auf den Rechnernamen zurück", () => {
    expect(instanzName(null)).toBe(os.hostname());
    expect(instanzName("kein url")).toBe(os.hostname());
  });
});
