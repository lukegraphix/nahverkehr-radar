import { describe, expect, it } from "vitest";
import { kiezSzene } from "./kiez.ts";

describe("Böen im Kiez", () => {
  it("laufen als CSS-Animation (kein SMIL), mit gleichen Startversätzen und Höhen", () => {
    const s = kiezSzene({}, { saisons: [], ortsMerkmale: [], heimat: null }, false, { ort: "stadt", schicht: "hinten" });
    const boeen = s.slice(s.indexOf('<g class="kz-boeen">'), s.indexOf('<rect y="148"'));
    expect(boeen).not.toMatch(/<animate/);
    expect(boeen.match(/class="kz-boe-zug"/g)?.length).toBe(3);
    expect(boeen.match(/class="kz-boe-strich"/g)?.length).toBe(9);
    for (const v of ["0s", "0.7s", "1.3s"]) expect(boeen).toContain(`animation-delay:${v}`);
    expect(boeen).toContain("--y:66px"); expect(boeen).toContain("--y2:90px");
  });
});
