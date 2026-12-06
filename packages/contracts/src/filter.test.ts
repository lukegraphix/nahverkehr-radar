import { describe, expect, it } from "vitest";
import { filterNormal, textPruefen } from "./filter.ts";

describe("Wortfilter (0039)", () => {
  it("lässt normale Texte durch", () => {
    for (const t of ["Baustelle am Halt", "Anzeige zeigt nichts", "Linie 88 fällt aus", "blöde Verspätung", "Mist, wieder voll", "Schwanenteich", "Bass-Konzert", "Spaß", "Mongolei-Reise", "Opfer eines Unfalls", "Spastik"])
      expect(textPruefen(t), t).toBeNull();
    expect(textPruefen("Hauptbahnhof Westseite, Gleis 3 gesperrt")).toBeNull();
    expect(textPruefen("Klassenfahrt, sehr voll")).toBeNull();
  });
  it("findet Beleidigungen, auch verschleiert", () => {
    for (const t of ["Du Arschloch", "F1CK dich", "f.i.c.k", "fiiiick", "Hurens0hn", "So ein Idiot", "scheiss bahn", "Scheiße", "a r s c h l o c h", "w1chser", "Drecks4u"]) expect(textPruefen(t), t).not.toBeNull();
  });
  it("findet anzügliche Wörter und Abkürzungen (0041)", () => {
    for (const t of ["Geile Sache ihr Penis", "P3N1S", "zeig titten", "Porno im Bus", "nice dick", "wtf", "STFU", "hdf", "kys", "halt die Fresse", "voll sexy hier", "nudes?", "Fahrer ist ein Vollpfosten"]) expect(textPruefen(t), t).not.toBeNull();
    for (const t of ["Schwanenteich", "Dickes Lob an den Fahrer", "Ausblasen der Kerze", "Blasewitz", "Sexten", "Busenfreund", "Hosenträger", "Sexualkunde im Bus", "Linie 64 Dickhäuterweg", "Bummeln", "Popcorn"]) expect(textPruefen(t), t).toBeNull();
  });
  it("findet strafbare Parolen und Drohungen", () => {
    for (const t of ["Nazis", "du Nazi", "N4zi", "Sieg Heil", "heil hitler", "Ausländer raus", "ich bring dich um"]) expect(textPruefen(t), t).not.toBeNull();
  });
  it("vereinheitlicht", () => {
    expect(filterNormal("Größe ÄÖÜ")).toBe(" groesse aeoeue ");
  });
});
