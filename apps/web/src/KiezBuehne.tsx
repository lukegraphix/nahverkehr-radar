/**
 * Leben im Kiez (0028, Ebenen und Szenen 0030).
 * Ebenen: Hintergrund-Bild → hintere Laufbahn (Passanten, Radfahrer) → mittlere Bahn (eigene Figur, Besucher) →
 * Vordergrund-Bild (Stand, Fahrrad, Brunnen, Sportgeräte …) → vordere Bahn (Radfahren vorne, Kundschaft am Stand).
 * Szenen: hinter dem Stand verkaufen, beim Friseur Haare schneiden lassen (Tür geht auf, Meister winkt), Café,
 * Kiosk, in die Bahn steigen und herauswinken (Lichthupe), auf der Bank sitzen, Sport an der Stelle des Geräts,
 * Rad fahren hinten oder vorne. Größe ohne transform (Safari), Figuren wachsen mit der Bühne (ResizeObserver).
 */
import { useEffect, useRef } from "react";
import { aussehen, bereinigen, figurErzeugen, figurSvg, zufallsAussehen, type Aussehen, type FigurSteuerung, type Sport } from "./figur.ts";
import { PRODUKTE } from "./wirtschaft.ts";

export interface BuehnenBesucher { name: string | null; figur: unknown | null; produkt: string }
const SYMBOL = new Map(PRODUKTE.map((p) => [p.id, p.symbol]));
const MITTE = 180;
const STAND_X = 77;
const GERAET: Partial<Record<Sport, { id: string; x: number }>> = { seil: { id: "kiez.seil", x: 124 }, ball: { id: "kiez.ball", x: 214 }, yoga: { id: "kiez.matte", x: 180 } };
type Bahn = "hinten" | "mitte" | "vorne" | "theke";
/** theke = hinter dem Stand: etwas weiter hinten, daher kleiner – Gesicht zwischen Dach und Theke sichtbar (0031) */
const BAHN: Record<Bahn, { unten: number; faktor: number }> = { hinten: { unten: 21, faktor: 0.74 }, theke: { unten: 9, faktor: 0.52 }, mitte: { unten: 5, faktor: 1 }, vorne: { unten: 1, faktor: 1.06 } };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const zufall = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]!;
const RAD = `<svg viewBox="0 0 60 34" class="kiez-rad" aria-hidden="true">
  ${[12, 48].map((x) => `<g class="rad-rad" style="transform-origin:${x}px 24px"><circle cx="${x}" cy="24" r="9" fill="none" stroke="#1f2937" stroke-width="2.6"/><path d="M${x - 8} 24 H${x + 8} M${x} 16 V32 M${x - 5.7} 18.3 L${x + 5.7} 29.7 M${x - 5.7} 29.7 L${x + 5.7} 18.3" stroke="#94a3b8" stroke-width=".8"/></g>`).join("")}
  <path d="M12 24 L24 11 L42 11 L48 24 M24 11 L30 24 L12 24 M30 24 L42 11" fill="none" stroke="#2563eb" stroke-width="2.6" stroke-linejoin="round"/>
  <path d="M42 11 L40 5 M37 5 H44" stroke="#1f2937" stroke-width="2.2" stroke-linecap="round"/><path d="M20 8 H28" stroke="#1f2937" stroke-width="3" stroke-linecap="round"/><path d="M24 11 V8" stroke="#1f2937" stroke-width="2"/>
  <g class="rad-kurbel" style="transform-origin:30px 24px"><path d="M30 24 L33 29 M30 24 L27 19" stroke="#1f2937" stroke-width="1.6"/></g>
</svg>`;
const aufsRad = (a: { box: HTMLDivElement; f: FigurSteuerung }, an: boolean) => {
  a.box.classList.toggle("faehrt", an);
  a.box.querySelector(".kiez-rad")?.remove();
  if (an) { a.f.zustand("frei"); a.box.insertAdjacentHTML("afterbegin", RAD); }
};

interface Akteur { f: FigurSteuerung; box: HTMLDivElement; x: number; tiefeFaktor: number }

/** Kopf einer Figur als kleines Bild (für Fenster: Friseurstuhl, Bahnfenster). */
function kopfSvg(a: Aussehen): string {
  return figurSvg({ ...a, begleiter: null, umhang: null }, 40, "vorne", 0).replace(/^<svg[^>]*>/, '<svg viewBox="7 -4 34 34" width="100%" height="100%" aria-hidden="true">')
    .replace(/id="([^"]+)"/g, 'id="$1-fk"').replace(/url\(#([^)]+)\)/g, "url(#$1-fk)");
}

export function KiezBuehne({ szene, vorne, onAntippen, gekauft, sport, besucher, plaetze }: {
  szene: string; vorne: string; onAntippen: (e: React.MouseEvent<HTMLDivElement>) => void;
  gekauft: Record<string, unknown>; sport: () => readonly Sport[]; besucher: BuehnenBesucher[]; plaetze: number;
}) {
  const buehne = useRef<HTMLDivElement>(null);
  const daten = useRef({ gekauft, sport, besucher, plaetze });
  daten.current = { gekauft, sport, besucher, plaetze };
  const ruhig = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const besucherSchluessel = besucher.map((x) => x.name).join("|");

  useEffect(() => {
    const b = buehne.current!;
    let aus = false;
    const breite = () => b.clientWidth || 360;
    const alle: Akteur[] = [];
    const skalieren = (a: Akteur) => a.box.style.setProperty("--s", String(((breite() * 0.13) / 46) * a.tiefeFaktor));
    const neu = (titel: string, ausseh?: Aussehen, zuhause?: () => readonly Sport[]): Akteur => {
      const f = figurErzeugen("mensch", titel, { ...(ausseh ? { aussehen: ausseh } : {}), ...(zuhause ? { zuhause } : {}) });
      const box = document.createElement("div");
      box.className = "kiez-akteur";
      box.appendChild(f.el);
      b.appendChild(box);
      const a: Akteur = { f, box, x: MITTE, tiefeFaktor: 1 };
      alle.push(a);
      return a;
    };
    const weg = (a: Akteur) => { a.f.stoppen(); a.box.remove(); alle.splice(alle.indexOf(a), 1); };
    const setzen = (a: Akteur, x: number, ms = 0, bahn: Bahn = "mitte", versatz = 0) => {
      // Wechsel zwischen den Bahnen (vor/zurück) weich über „bottom“
      a.box.style.transition = ms ? `left ${ms}ms linear, bottom .45s ease-in-out, opacity .5s` : "bottom .45s ease-in-out, opacity .5s";
      a.box.style.left = `${(x / 360) * 100}%`;
      a.box.style.bottom = `${BAHN[bahn].unten + versatz}%`;
      a.box.classList.remove("bahn-hinten", "bahn-mitte", "bahn-vorne", "hinter-stand");
      a.box.classList.add(`bahn-${bahn === "theke" ? "hinten" : bahn}`);
      // hinter dem Stand: Füße stehen hinter der Theke, Begleiter wartet woanders
      if (bahn === "theke") a.box.classList.add("hinter-stand");
      a.tiefeFaktor = BAHN[bahn].faktor * (1 - versatz * 0.015);
      skalieren(a);
      a.x = x;
    };
    const gehe = async (a: Akteur, x: number, tempo = 70, bahn: Bahn = "mitte") => {
      if (Math.abs(a.x - x) < 2) { setzen(a, x, 0, bahn); return; }
      a.f.blick(x > a.x ? "rechts" : "links");
      // Auf dem Rad wird getreten (CSS), nicht gelaufen
      if (!a.box.classList.contains("faehrt")) a.f.zustand("laufen");
      const ms = (Math.abs(a.x - x) / tempo) * 1000;
      setzen(a, x, ms, bahn);
      await pause(ms);
      a.f.zustand("frei");
    };
    const teil = (id: string) => b.querySelector<SVGGElement>(`.kz-teil[data-id="${id}"]`);
    const ausblenden = (id: string, an: boolean) => teil(id)?.classList.toggle("kz-weg", an);
    const effekt = (id: string, klasse: string, an: boolean) => teil(id)?.classList.toggle(klasse, an);
    const blase = (a: Akteur, text: string, ms = 1800) => {
      const el = document.createElement("span");
      el.className = "kiez-blase";
      el.textContent = text;
      a.box.appendChild(el);
      setTimeout(() => el.remove(), ms);
    };
    /** Kopf in einem Fenster der Szene zeigen (Koordinaten im Szenen-Raster 360×200). */
    const fensterKopf = (x: number, y: number, w: number, winken: boolean) => {
      const el = document.createElement("div");
      el.className = "kiez-fenster-kopf";
      Object.assign(el.style, { left: `${(x / 360) * 100}%`, top: `${(y / 200) * 100}%`, width: `${(w / 360) * 100}%`, height: `${(w / 200) * 100}%`, opacity: "0" });
      el.innerHTML = kopfSvg(aussehen()) + (winken ? '<span class="winke">👋</span>' : "");
      b.appendChild(el);
      requestAnimationFrame(() => { el.style.opacity = "1"; });
      return () => { el.style.opacity = "0"; setTimeout(() => el.remove(), 500); };
    };
    const hineingehen = async (a: Akteur, tuerX: number, tuerTeil: string | null) => {
      await gehe(a, tuerX, 60, "hinten");
      a.f.blick("hinten");
      if (tuerTeil) effekt(tuerTeil, "e-tuer", true);
      await pause(500);
      a.box.classList.add("drinnen");
      await pause(400);
      if (tuerTeil) effekt(tuerTeil, "e-tuer", false);
    };
    const herauskommen = async (a: Akteur, tuerTeil: string | null, bleibHinten = false) => {
      if (tuerTeil) effekt(tuerTeil, "e-tuer", true);
      await pause(400);
      a.f.blick("vorne");
      a.box.classList.remove("drinnen");
      await pause(600);
      if (tuerTeil) effekt(tuerTeil, "e-tuer", false);
      if (!bleibHinten) { await gehe(a, a.x + 14, 50, "hinten"); setzen(a, a.x, 0, "mitte"); }
    };

    const ich = neu("Deine Figur", undefined, () => daten.current.sport().filter((x) => !GERAET[x]));
    setzen(ich, MITTE);

    // Besucher (mittlere Bahn, leicht versetzt); der Platz in der Mitte gehört der eigenen Figur
    const besucherAkteure: Akteur[] = [];
    const SLOTS: [number, number][] = [[140, 1.5], [240, 0.8], [292, 2], [112, 2.6]];
    daten.current.besucher.slice(0, daten.current.plaetze).forEach((v, i) => {
      const a = neu(v.name ?? "Fahrgast", v.figur ? bereinigen(v.figur) : zufallsAussehen());
      a.f.pausieren(true);
      const [x, versatz] = SLOTS[i % SLOTS.length]!;
      setzen(a, x, 0, "mitte", versatz);
      a.box.classList.add("kiez-besucher");
      a.box.insertAdjacentHTML("beforeend", `<span class="kb-name${i % 2 ? " kb-name-tief" : ""}">${(v.name ?? "Fahrgast").replace(/[<>&"]/g, "")}</span>`);
      besucherAkteure.push(a);
    });

    const ro = new ResizeObserver(() => alle.forEach(skalieren));
    ro.observe(b);
    // „Bewegung reduzieren“: auch die SVG-Animationen (Möwen, Wellen, Böen, Windrad) anhalten
    if (ruhig) { b.querySelectorAll("svg").forEach((x) => (x as SVGSVGElement).pauseAnimations?.()); return () => { aus = true; ro.disconnect(); [...alle].forEach(weg); }; }

    // Passanten und Radfahrer in der hinteren Reihe
    const passanten = async () => {
      while (!aus) {
        await pause(9000 + Math.random() * 14000);
        if (aus || document.visibilityState !== "visible") continue;
        const p = neu("Passant", zufallsAussehen());
        p.f.pausieren(true);
        const rechtsNachLinks = Math.random() < 0.5;
        const rad = Math.random() < 0.4;
        if (rad) aufsRad(p, true);
        setzen(p, rechtsNachLinks ? 400 : -40, 0, "hinten");
        await pause(50);
        await gehe(p, rechtsNachLinks ? -40 : 400, rad ? 120 : 45, "hinten");
        weg(p);
      }
    };

    const ablauf = async () => {
      await pause(1200);
      while (!aus) {
        const g = daten.current.gekauft;
        const moeglich: (() => Promise<void>)[] = [];
        // Hinter dem Stand verkaufen (Kundschaft vorne vor dem Stand)
        if (teil("kiez.stand")) moeglich.push(async () => {
          // hinter den Stand: hintere (höhere) Bahn – Kopf und Oberkörper zwischen Markise und Theke sichtbar
          await gehe(ich, STAND_X + 34);
          await gehe(ich, STAND_X, 50, "theke");
          ich.f.blick("vorne");
          const v = besucherAkteure.length ? zufall(besucherAkteure) : null;
          if (v) {
            const produkt = daten.current.besucher[besucherAkteure.indexOf(v)]?.produkt ?? "";
            const [zx, zv] = [v.x, SLOTS[besucherAkteure.indexOf(v) % SLOTS.length]![1]];
            v.f.pausieren(false);
            await gehe(v, STAND_X + 30, 60, "vorne");
            v.f.blick("links");
            blase(v, "Hallo! 👋");
            await pause(1100);
            ich.f.aktion("winken");
            blase(ich, SYMBOL.get(produkt) ?? "🍋");
            await pause(1700);
            blase(v, "Danke! ✦");
            await pause(900);
            await gehe(v, zx, 60, "vorne");
            setzen(v, zx, 0, "mitte", zv);
            v.f.blick("vorne"); v.f.pausieren(true);
          } else {
            blase(ich, `Frisch: ${[...b.querySelectorAll<SVGTextElement>('.kz-teil[data-id="kiez.stand"] text')].map((t) => t.textContent).join(" ")}`, 2200);
            await pause(2600);
          }
          await gehe(ich, STAND_X + 34, 50, "theke");
          setzen(ich, ich.x, 0, "mitte");
        });
        // Friseur: Tür auf, rein, Haare schneiden (Kopf im Stuhl am Fenster), raus
        if (teil("kiez.friseur")) moeglich.push(async () => {
          await hineingehen(ich, 63, "kiez.friseur");
          const zu = fensterKopf(25, 109, 14, false);
          effekt("kiez.friseur", "e-schneiden", true);
          await pause(3400);
          zu(); effekt("kiez.friseur", "e-schneiden", false);
          await herauskommen(ich, "kiez.friseur");
          blase(ich, "✨ Frisch geschnitten!", 1800); await pause(1900);
        });
        if (teil("kiez.cafe")) moeglich.push(async () => {
          // rein, Kaffee holen, draußen am Tisch sitzen und trinken
          await hineingehen(ich, 61, "kiez.cafe");
          await pause(1600);
          await herauskommen(ich, "kiez.cafe", true);
          await gehe(ich, 37, 50, "hinten");
          ich.f.blick("vorne"); setzen(ich, 37, 0, "hinten", 5); ich.f.zustand("warten");
          effekt("kiez.cafe", "e-tasse", true);
          blase(ich, "☕ Mmh!", 1800);
          await pause(4200);
          effekt("kiez.cafe", "e-tasse", false);
          ich.f.zustand("frei"); setzen(ich, 37, 0, "hinten"); await pause(450);
          await gehe(ich, 70, 50, "hinten");
          setzen(ich, ich.x, 0, "mitte");
        });
        if (teil("kiez.kiosk")) moeglich.push(async () => {
          await gehe(ich, 118, 60, "hinten");
          ich.f.blick("hinten"); await pause(1200);
          ich.f.blick("vorne"); blase(ich, zufall(["📰", "☕", "🥨"]), 1600); await pause(1700);
          await gehe(ich, 130, 50, "hinten"); setzen(ich, ich.x, 0, "mitte");
        });
        // In die Bahn im Depot steigen und herauswinken – die Bahn macht Lichthupe
        if (teil("kiez.depot")) moeglich.push(async () => {
          await hineingehen(ich, 321, null);
          const zu = fensterKopf(313, 104, 15, true);
          effekt("kiez.depot", "e-licht", true);
          await pause(3200);
          effekt("kiez.depot", "e-licht", false);
          zu();
          await herauskommen(ich, null);
        });
        // Auf der Bank sitzen
        if (teil("kiez.bank")) moeglich.push(async () => {
          await gehe(ich, 220, 60, "hinten");
          // Hüfte auf Sitzhöhe der Bank: etwas anheben, dann Sitzhaltung
          ich.f.blick("vorne"); setzen(ich, 220, 0, "hinten", 6.5); ich.f.zustand("warten");
          await pause(4500);
          ich.f.zustand("frei"); setzen(ich, 220, 0, "hinten");
          await pause(450);
          await gehe(ich, 236, 50, "hinten"); setzen(ich, ich.x, 0, "mitte");
        });
        // Schneemann: Schneeball formen und nach hinten oder zur Seite werfen
        if (teil("kiez.schneemann")) moeglich.push(async () => {
          await gehe(ich, 212);
          ich.f.blick("vorne"); ich.f.aktion("kniebeuge");
          blase(ich, "❄️", 1200); await pause(1400);
          const richtung = zufall(["hinten", "links", "rechts"] as const);
          ich.f.blick(richtung);
          await pause(250);
          const ball = document.createElement("div");
          ball.className = "kiez-schneeball";
          Object.assign(ball.style, { left: `${(ich.x / 360) * 100}%`, bottom: "26%" });
          b.appendChild(ball);
          const w = b.clientWidth, h = b.clientHeight;
          const [dx, dy, sc] = richtung === "hinten" ? [w * 0.05, -h * 0.28, 0.4] : richtung === "links" ? [-w * 0.35, -h * 0.05, 0.8] : [w * 0.35, -h * 0.05, 0.8];
          await ball.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${dx / 2}px, ${dy - h * 0.2}px) scale(${(1 + sc) / 2})`, opacity: 1, offset: 0.45 }, { transform: `translate(${dx}px, ${dy}px) scale(${sc})`, opacity: 0 }], { duration: 1000, easing: "ease-out" }).finished.catch(() => {});
          ball.remove();
          ich.f.blick("vorne"); await pause(800);
        });
        // Sport mit Gerät: Gerät verschwindet, Figur nutzt es an seiner Stelle
        const sp = daten.current.sport().filter((x) => GERAET[x] && g[GERAET[x]!.id]);
        if (sp.length) moeglich.push(async () => {
          const s = zufall(sp);
          const geraet = GERAET[s]!;
          await gehe(ich, geraet.x);
          ich.f.blick("vorne");
          ausblenden(geraet.id, true);
          ich.f.aktion(s);
          await pause(s === "yoga" ? 3300 : 2500);
          ausblenden(geraet.id, false);
        });
        // Rad fahren quer durch den Kiez – hinten oder vorne
        if (teil("kiez.fahrrad")) moeglich.push(async () => {
          const bahn: Bahn = Math.random() < 0.5 ? "hinten" : "mitte"; // nie vorne – nicht vor dem Brunnen
          await gehe(ich, 268);
          ausblenden("kiez.fahrrad", true);
          aufsRad(ich, true);
          setzen(ich, 268, 0, bahn);
          await gehe(ich, 400, 150, bahn);
          setzen(ich, -40, 0, bahn);
          await pause(500);
          await gehe(ich, 268, 150, bahn);
          aufsRad(ich, false);
          setzen(ich, 268, 0, "mitte");
          ausblenden("kiez.fahrrad", false);
        });
        // Spazieren, Rücken zeigen, umschauen; Grundübungen in der Mitte
        moeglich.push(async () => {
          await gehe(ich, 120 + Math.random() * 140);
          ich.f.blick("hinten"); await pause(1500);
          ich.f.blick(Math.random() < 0.5 ? "links" : "rechts"); await pause(900);
          ich.f.blick("vorne");
        });
        moeglich.push(async () => { await gehe(ich, MITTE); ich.f.blick("vorne"); await pause(5000); });
        await zufall(moeglich)();
        await pause(700 + Math.random() * 1400);
      }
    };
    void ablauf();
    void passanten();
    return () => { aus = true; ro.disconnect(); [...alle].forEach(weg); b.querySelectorAll(".kiez-fenster-kopf").forEach((x) => x.remove()); };
  }, [besucherSchluessel, plaetze]);

  return (
    <div className="kiez-buehne" ref={buehne} onClick={onAntippen}>
      <div dangerouslySetInnerHTML={{ __html: szene }} />
      <div className="kiez-schicht-vorne" dangerouslySetInnerHTML={{ __html: vorne }} />
    </div>
  );
}
