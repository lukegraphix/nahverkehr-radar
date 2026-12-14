import { describe, expect, it } from "vitest";
import { browser, PAUSE_NACH_SPAETER_MS, plattform, sollFragen, type FrageLage } from "./appInstallation.ts";

const basis: FrageLage = { plattform: "android", browser: "chrome", alsApp: false, installiert: false, direkt: false, spaeterUm: null, sitzungGefragt: false, jetzt: 1e12 };

describe("App-Installation", () => {
  it("erkennt Plattformen inkl. iPadOS", () => {
    expect(plattform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe("ios");
    expect(plattform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe("ios");
    expect(plattform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe("desktop");
    expect(plattform("Mozilla/5.0 (Linux; Android 15; Pixel 9)", 5)).toBe("android");
  });
  it("fragt nie in der installierten App", () => {
    for (const a of ["start", "einfuehrung", "gps", "einstellungen"] as const) expect(sollFragen(a, { ...basis, alsApp: true })).toBe(false);
  });
  it("fragt nach der Einführung und bei späteren Starts erneut, bis installiert", () => {
    expect(sollFragen("einfuehrung", basis)).toBe(true);
    expect(sollFragen("start", basis)).toBe(true);
    expect(sollFragen("start", { ...basis, spaeterUm: basis.jetzt - 60_000 })).toBe(false);
    expect(sollFragen("start", { ...basis, spaeterUm: basis.jetzt - PAUSE_NACH_SPAETER_MS })).toBe(true);
    expect(sollFragen("start", { ...basis, sitzungGefragt: true })).toBe(false);
    expect(sollFragen("start", { ...basis, installiert: true })).toBe(false);
  });
  it("hilft beim Standort einmal je Sitzung, auch wenn schon installiert", () => {
    expect(sollFragen("gps", { ...basis, installiert: true })).toBe(true);
    expect(sollFragen("gps", { ...basis, sitzungGefragt: true })).toBe(false);
  });
  it("fragt am Rechner in Chrome, Edge und Safari, nicht in Firefox", () => {
    expect(sollFragen("start", { ...basis, plattform: "desktop", browser: "edge" })).toBe(true);
    expect(sollFragen("start", { ...basis, plattform: "desktop", browser: "safari" })).toBe(true);
    expect(sollFragen("start", { ...basis, plattform: "desktop", browser: "firefox" })).toBe(false);
    expect(sollFragen("start", { ...basis, plattform: "desktop", browser: "firefox", direkt: true })).toBe(true);
  });
  it("erkennt Browser", () => {
    expect(browser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0")).toBe("edge");
    expect(browser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36")).toBe("chrome");
    expect(browser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15")).toBe("safari");
    expect(browser("Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0")).toBe("firefox");
  });
});
