/**
 * Leben im Kiez (0028): Die eigene Figur läuft, dreht sich und hat kleine Abläufe –
 * Sport an der Stelle des Geräts (das Gerät wird solange ausgeblendet), Rad fahren quer durch den Kiez,
 * am Stand verkaufen, wenn Besuch da ist. Besucher stehen in der vorderen Reihe (Plätze begrenzt).
 * Bei „Bewegung reduzieren“ steht alles still.
 */
import { useEffect, useRef } from "react";
import { bereinigen, figurErzeugen, zufallsAussehen, type Blick, type FigurSteuerung, type Sport } from "./figur.ts";
import { PRODUKTE } from "./wirtschaft.ts";

export interface BuehnenBesucher { name: string | null; figur: unknown | null; produkt: string }
const SYMBOL = new Map(PRODUKTE.map((p) => [p.id, p.symbol]));
const MITTE = 180;
const STAND_X = 77;
const GERAET: Partial<Record<Sport, { id: string; x: number }>> = { seil: { id: "kiez.seil", x: 124 }, ball: { id: "kiez.ball", x: 214 }, yoga: { id: "kiez.matte", x: 180 } };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Akteur { f: FigurSteuerung; box: HTMLDivElement; x: number }

export function KiezBuehne({ szene, onAntippen, gekauft, sport, besucher, plaetze }: {
  szene: string; onAntippen: (e: React.MouseEvent<HTMLDivElement>) => void;
  gekauft: Record<string, unknown>; sport: () => readonly Sport[]; besucher: BuehnenBesucher[]; plaetze: number;
}) {
  const buehne = useRef<HTMLDivElement>(null);
  const daten = useRef({ gekauft, sport, besucher, plaetze });
  daten.current = { gekauft, sport, besucher, plaetze };
  const ruhig = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const b = buehne.current!;
    let aus = false;
    const breite = () => b.clientWidth || 360;
    const neu = (titel: string, aussehen?: ReturnType<typeof bereinigen>, zuhause?: () => readonly Sport[]): Akteur => {
      const f = figurErzeugen("mensch", titel, { ...(aussehen ? { aussehen } : {}), ...(zuhause ? { zuhause } : {}) });
      const box = document.createElement("div");
      box.className = "kiez-akteur";
      box.appendChild(f.el);
      b.appendChild(box);
      return { f, box, x: MITTE };
    };
    const setzen = (a: Akteur, x: number, ms = 0, tiefe = 0) => {
      a.box.style.transition = ms ? `left ${ms}ms linear` : "none";
      a.box.style.left = `${(x / 360) * 100}%`;
      a.box.style.bottom = `${3 + tiefe}%`;
      a.box.style.zIndex = String(10 - tiefe);
      a.x = x;
      a.box.style.setProperty("--s", String((breite() * 0.13) / 46 * (1 - tiefe * 0.02)));
    };
    const gehe = async (a: Akteur, x: number, tempo = 70) => {
      if (Math.abs(a.x - x) < 2) return;
      a.f.blick(x > a.x ? "rechts" : "links");
      a.f.zustand("laufen");
      const ms = (Math.abs(a.x - x) / tempo) * 1000;
      setzen(a, x, ms);
      await pause(ms);
      a.f.zustand("frei");
    };
    const teil = (id: string) => b.querySelector<SVGGElement>(`.kz-teil[data-id="${id}"]`);
    const ausblenden = (id: string, an: boolean) => teil(id)?.classList.toggle("kz-weg", an);

    // Übungen mit Gerät (Seil, Ball, Matte) nur über den Ablauf unten – dort wird das Gerät ausgeblendet
    const ich = neu("Deine Figur", undefined, () => daten.current.sport().filter((x) => !GERAET[x]));
    setzen(ich, MITTE);
    if (ruhig) return () => { ich.f.stoppen(); ich.box.remove(); };

    // Besucher in der vorderen Reihe (Plätze leicht versetzt), eigener Platz in der Mitte ist reserviert
    const besucherAkteure: Akteur[] = [];
    const SLOTS = [138, 238, 300, 112];
    const besucherZeigen = () => {
      besucherAkteure.splice(0).forEach((a) => { a.f.stoppen(); a.box.remove(); });
      daten.current.besucher.slice(0, daten.current.plaetze).forEach((v, i) => {
        const a = neu(v.name ?? "Fahrgast", v.figur ? bereinigen(v.figur) : zufallsAussehen());
        a.f.pausieren(true);
        setzen(a, SLOTS[i % SLOTS.length]!, 0, 1 + (i % 3));
        a.box.classList.add("kiez-besucher");
        a.box.insertAdjacentHTML("beforeend", `<span class="kb-name">${(v.name ?? "Fahrgast").replace(/[<>&"]/g, "")}</span>`);
        besucherAkteure.push(a);
      });
    };
    besucherZeigen();

    const blase = (a: Akteur, text: string, ms = 1800) => {
      const el = document.createElement("span");
      el.className = "kiez-blase";
      el.textContent = text;
      a.box.appendChild(el);
      setTimeout(() => el.remove(), ms);
    };

    const ablauf = async () => {
      await pause(1500);
      while (!aus) {
        const g = daten.current.gekauft;
        const moeglich: (() => Promise<void>)[] = [];
        // 1) Verkaufen am Stand, wenn Besuch da ist
        if (g["kiez.stand"] && besucherAkteure.length) moeglich.push(async () => {
          const v = besucherAkteure[Math.floor(Math.random() * besucherAkteure.length)]!;
          const daten2 = daten.current.besucher[besucherAkteure.indexOf(v)];
          await gehe(ich, STAND_X + 4);
          ich.f.blick("vorne");
          const zurueck = v.x;
          v.f.pausieren(false);
          await gehe(v, STAND_X + 26, 60);
          v.f.blick("links");
          blase(v, "Hallo! 👋");
          await pause(1200);
          ich.f.aktion("winken");
          blase(ich, SYMBOL.get(daten2?.produkt ?? "") ?? "🍋");
          await pause(1600);
          blase(v, "Danke! ✦");
          await pause(900);
          await gehe(v, zurueck, 60);
          v.f.blick("vorne"); v.f.pausieren(true);
        });
        // 2) Sport mit Gerät: Gerät verschwindet, Figur nutzt es an seiner Stelle
        const sp = daten.current.sport().filter((x) => GERAET[x] && g[GERAET[x]!.id]);
        if (sp.length) moeglich.push(async () => {
          const s = sp[Math.floor(Math.random() * sp.length)]!;
          const geraet = GERAET[s]!;
          await gehe(ich, geraet.x);
          ich.f.blick("vorne");
          ausblenden(geraet.id, true);
          ich.f.aktion(s);
          await pause(s === "yoga" ? 3300 : 2500);
          ausblenden(geraet.id, false);
        });
        // 3) Rad fahren quer durch den Kiez
        if (g["kiez.fahrrad"]) moeglich.push(async () => {
          await gehe(ich, 268);
          ausblenden("kiez.fahrrad", true);
          ich.box.classList.add("faehrt");
          await gehe(ich, 400, 160);
          setzen(ich, -40);
          await pause(400);
          await gehe(ich, 268, 160);
          ich.box.classList.remove("faehrt");
          ausblenden("kiez.fahrrad", false);
        });
        // 4) Friseur: zur Tür, umdrehen, schneiden – Kiosk: Kaffee holen
        if (teil("kiez.friseur")) moeglich.push(async () => {
          await gehe(ich, 63);
          ich.f.blick("hinten"); blase(ich, "✂️ Schnipp, schnapp", 2200); await pause(2300);
          ich.f.blick("vorne"); ich.f.aktion("winken"); await pause(900);
        });
        if (teil("kiez.kiosk")) moeglich.push(async () => {
          await gehe(ich, 118);
          ich.f.blick("hinten"); await pause(1200);
          ich.f.blick("vorne"); blase(ich, "☕", 1600); await pause(1700);
        });
        // 5) Spazieren, umdrehen (Rücken zeigen), Grundübungen in der Mitte
        moeglich.push(async () => {
          await gehe(ich, 120 + Math.random() * 140);
          ich.f.blick("hinten"); await pause(1600);
          ich.f.blick(Math.random() < 0.5 ? "links" : "rechts"); await pause(900);
          ich.f.blick("vorne");
        });
        moeglich.push(async () => { await gehe(ich, MITTE); ich.f.blick("vorne"); await pause(5000); });
        await moeglich[Math.floor(Math.random() * moeglich.length)]!();
        await pause(800 + Math.random() * 1500);
      }
    };
    void ablauf();
    const groesse = () => [ich, ...besucherAkteure].forEach((a) => a.box.style.setProperty("--s", String((breite() * 0.13) / 46)));
    addEventListener("resize", groesse);
    return () => {
      aus = true;
      removeEventListener("resize", groesse);
      [ich, ...besucherAkteure].forEach((a) => { a.f.stoppen(); a.box.remove(); });
    };
  }, [daten.current.besucher.map((x) => x.name).join("|"), plaetze]);

  return (
    <div className="kiez-buehne" ref={buehne} onClick={onAntippen}>
      <div dangerouslySetInnerHTML={{ __html: szene }} />
    </div>
  );
}

export type { Blick };
