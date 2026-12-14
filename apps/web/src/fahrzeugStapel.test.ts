import { describe, expect, it } from "vitest";
import { stapeln } from "./fahrzeugEbene.ts";

const bw = 60, stufe = 50;
const fz = (id: string, x: number, y: number, ab: number) => ({ p: { x, y }, ab, id, ziel: id });

describe("Stehende Fahrzeuge stapeln", () => {
  it("Busbahnhof: 11 Busse eng beieinander → 3 untereinander an der Lage des ersten, Rest „+8“", () => {
    // wie am Busbahnhof: Steige versetzt, jede Lücke kleiner als ein Bild (Kette)
    const liste = Array.from({ length: 11 }, (_, i) => fz(`b${i}`, 100 + i * 40, 300 + (i % 2) * 20, 1000 + i));
    const r = stapeln(liste, bw, stufe);
    const sichtbar = r.filter((x) => !x.aus);
    expect(sichtbar).toHaveLength(3);
    expect(r.find((x) => x.plus)?.plus).toBe(8);
    const lagen = liste.filter((x) => sichtbar.some((s) => s.ziel === x.id)).map((x) => [x.p.x, x.p.y]);
    expect(lagen).toEqual([[100, 300], [100, 250], [100, 350]]); // immer senkrecht, nie quer über die Karte
  });

  it("Getrennte Halte bleiben getrennt, Einzelne unverändert", () => {
    const liste = [fz("a", 0, 0, 1), fz("b", 30, 10, 2), fz("c", 400, 0, 3)];
    const r = stapeln(liste, bw, stufe);
    expect(r.every((x) => !x.aus && !x.plus)).toBe(true);
    expect(liste.map((x) => [x.p.x, x.p.y])).toEqual([[0, 0], [0, -50], [400, 0]]);
  });

  it("Herausgezoomt: ein Bild mit „+n“ an der echten Lage, nichts verschoben", () => {
    const liste = [fz("a", 0, 0, 1), fz("b", 30, 10, 2), fz("c", 50, 0, 3)];
    const r = stapeln(liste, bw, stufe, 1);
    expect(r.filter((x) => !x.aus).map((x) => [x.ziel, x.plus])).toEqual([["a", 2]]);
    expect(liste[0]!.p).toEqual({ x: 0, y: 0 });
  });

  it("Reihenfolge stabil: wer zuerst abfährt, steht in der Mitte", () => {
    const liste = [fz("spaet", 0, 0, 9), fz("frueh", 5, 5, 1)];
    stapeln(liste, bw, stufe);
    expect(liste.find((x) => x.id === "frueh")!.p).toEqual({ x: 5, y: 5 });
  });
});
