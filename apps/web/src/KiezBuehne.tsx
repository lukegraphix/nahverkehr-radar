/**
 * Leben im Kiez (Ebenen und Szenen).
 * Ebenen: Hintergrund-Bild → hintere Laufbahn (Passanten, Radfahrer) → mittlere Bahn (eigene Figur, Besucher) →
 * Vordergrund-Bild (Stand, Fahrrad, Brunnen, Sportgeräte …) → vordere Bahn (Radfahren vorne, Kundschaft am Stand).
 * Szenen: hinter dem Stand verkaufen, beim Friseur Haare schneiden lassen (Tür geht auf, Meister winkt), Café,
 * Kiosk, in die Bahn steigen und herauswinken (Lichthupe), auf der Bank sitzen, Sport an der Stelle des Geräts,
 * Rad fahren hinten oder vorne. Größe ohne transform (Safari), Figuren wachsen mit der Bühne (ResizeObserver).
 */
import { useEffect, useRef } from "react";
import { aussehen, bereinigen, figurErzeugen, figurSvg, zufallsAussehen, type Aussehen, type FigurSteuerung, type Sport } from "./figur.ts";
import { PRODUKTE } from "./wirtschaft.ts";
import { testFlag } from "./testmodus.ts";
import { GESTEN, tageBekannt } from "./kiezBekannt.ts";

export interface BuehnenBesucher { name: string | null; figur: unknown | null; produkt: string; /** erstes Treffen */ bekanntSeit?: number }
const SYMBOL = new Map(PRODUKTE.map((p) => [p.id, p.symbol]));
const MITTE = 180;
const STAND_X = 77;
const GERAET: Partial<Record<Sport, { id: string; x: number }>> = { seil: { id: "kiez.seil", x: 124 }, ball: { id: "kiez.ball", x: 214 }, yoga: { id: "kiez.matte", x: 180 } };
type Bahn = "hinten" | "mitte" | "vorne" | "theke";
/** theke = hinter dem Stand: etwas weiter hinten, daher kleiner – Gesicht zwischen Dach und Theke sichtbar */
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

export function KiezBuehne({ szene, vorne, onAntippen, gekauft, sport, besucher, plaetze, ecke }: {
  szene: string; vorne: string; /** Schild oben rechts (z. B. aktive Stärkungen) */ ecke?: React.ReactNode; onAntippen: (e: React.MouseEvent<HTMLDivElement>) => void;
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
      // Gehen über transform statt left: der Compositor bewegt die Figur, kein Layout/Malen je Bild; gleicher Weg und Takt
      a.box.style.transition = ms ? `transform ${ms}ms linear, bottom .45s ease-in-out, opacity .5s` : "bottom .45s ease-in-out, opacity .5s";
      a.box.style.left = "0";
      a.box.style.transform = `translateX(${((x / 360) * breite()).toFixed(1)}px)`;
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
    /** Sprechblase über allem: liegt auf der Bühne, nicht in der Figur – so verdecken weder Stand noch Kundschaft sie. */
    const blase = (a: Akteur, text: string, ms = 1800, hoeher = 0) => {
      const el = document.createElement("span");
      el.className = "kiez-blase kiez-blase-oben";
      el.textContent = text;
      const sk = parseFloat(a.box.style.getPropertyValue("--s")) || 1.25;
      Object.assign(el.style, { left: `${(a.x / 360) * 100}%`, bottom: `calc(${a.box.style.bottom || "5%"} + ${Math.round(sk * 62 + hoeher)}px)` });
      b.appendChild(el);
      setTimeout(() => el.remove(), ms);
    };
    /** Geste zwischen zwei Figuren (Herz, Umarmung, Kuss): steigt zwischen ihnen auf. */
    const geste = (a: Akteur, v: Akteur, text: string, ms = 2200) => {
      const el = document.createElement("span");
      el.className = "kiez-geste";
      el.textContent = text;
      const sk = parseFloat(a.box.style.getPropertyValue("--s")) || 1.25;
      Object.assign(el.style, { left: `${(((a.x + v.x) / 2) / 360) * 100}%`, bottom: `calc(${a.box.style.bottom || "5%"} + ${Math.round(sk * 44)}px)` });
      b.appendChild(el);
      setTimeout(() => el.remove(), ms);
    };
    /** Zwei sitzende Figuren lehnen sich zueinander (Umarmung/Kuss). */
    const anlehnen = (a: Akteur, v: Akteur, an: boolean) => {
      const [l, r] = a.x < v.x ? [a, v] : [v, a];
      l.box.classList.toggle("lehnt-rechts", an); r.box.classList.toggle("lehnt-links", an);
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

    // Belegte Plätze: Bankplätze, Brunnen, Schneemann, Geräte, Stand, Rad – wer zuerst kommt, ist dran
    const belegt = new Set<string>();
    const nehmen = (id: string) => { if (belegt.has(id)) return false; belegt.add(id); return true; };
    const lassen = (id: string) => { belegt.delete(id); };
    const beschaeftigt = new Set<Akteur>();

    // Besucher (mittlere Bahn, leicht versetzt); der Platz in der Mitte gehört der eigenen Figur
    const besucherAkteure: Akteur[] = [];
    // Besucherplätze: nie direkt hinter Gegenständen im Vordergrund (Rad, Schneemann, Stand, Brunnen, Blumen),
    // sonst sieht es aus, als säße jemand auf dem Rad. Freie Stellen mit Abstand, sonst die alten Plätze.
    const BELEGT: Record<string, [number, number]> = { "kiez.fahrrad": [244, 296], "kiez.schneemann": [224, 252], "kiez.stand": [40, 116], "kiez.brunnen": [298, 346], "kiez.blumen": [8, 44], "kiez.kuerbis": [150, 176], "kiez.hase": [150, 176] };
    const gesperrt = Object.entries(BELEGT).filter(([id]) => teil(id)).map(([, r]) => r);
    const frei = [140, 206, 232, 318, 266, 104, 158].filter((x) => x !== MITTE && !gesperrt.some(([l, r]) => x > l - 6 && x < r + 6));
    const gewaehlt: number[] = [];
    for (const x of frei) if (gewaehlt.every((g) => Math.abs(g - x) >= 24) && Math.abs(x - MITTE) >= 22) gewaehlt.push(x);
    const SLOTS: [number, number][] = (gewaehlt.length ? gewaehlt : [140, 206]).slice(0, 4).map((x, i) => [x, [1.5, 0.8, 2.2, 2.6][i]!]);
    daten.current.besucher.slice(0, daten.current.plaetze).forEach((v, i) => {
      const a = neu(v.name ?? "Fahrgast", v.figur ? bereinigen(v.figur) : zufallsAussehen());
      a.f.pausieren(true);
      const [x, versatz] = SLOTS[i % SLOTS.length]!;
      setzen(a, x, 0, "mitte", versatz);
      a.box.classList.add("kiez-besucher");
      a.box.insertAdjacentHTML("beforeend", `<span class="kb-name${i % 2 ? " kb-name-tief" : ""}">${(v.name ?? "Fahrgast").replace(/[<>&"]/g, "")}</span>`);
      besucherAkteure.push(a);
    });
    const heimkehren = async (v: Akteur) => {
      const i = besucherAkteure.indexOf(v);
      const [x, versatz] = SLOTS[i % SLOTS.length]!;
      await gehe(v, x, 55, "mitte");
      setzen(v, x, 0, "mitte", versatz);
      v.f.blick("vorne"); v.f.pausieren(true);
    };
    const freieBesucher = () => besucherAkteure.filter((v) => !beschaeftigt.has(v));
    const tage = (v: Akteur) => tageBekannt(daten.current.besucher[besucherAkteure.indexOf(v)]?.bekanntSeit);
    /** Ich und ein Besucher nebeneinander auf der Bank: je nach Bekanntschaft Umarmung, Herz oder Kuss. */
    const bankGeste = async (v: Akteur, erzwungen?: number) => {
      const t = erzwungen ?? tage(v);
      if (t < GESTEN.umarmen) { blase(v, zufall(["Hallo!", "🙂", "Schön hier."]), 1500); return; }
      const moeglich: ("umarmen" | "herz" | "kuss")[] = ["umarmen"];
      if (t >= GESTEN.herz) moeglich.push("herz");
      if (t >= GESTEN.kuss) moeglich.push("kuss", "kuss");
      const g = zufall(moeglich);
      if (g === "umarmen") { anlehnen(ich, v, true); geste(ich, v, "🤗"); await pause(1800); anlehnen(ich, v, false); }
      if (g === "herz") { geste(ich, v, "❤️", 2600); await pause(1200); blase(v, "😊", 1400); }
      if (g === "kuss") { anlehnen(ich, v, true); await pause(500); geste(ich, v, "😘", 2000); setTimeout(() => geste(ich, v, "💕", 2200), 600); await pause(1900); anlehnen(ich, v, false); }
    };

    // Bühne ändert die Größe: Figuren wachsen mit, Lage (px) ohne Übergang neu
    const ro = new ResizeObserver(() => alle.forEach((a) => { skalieren(a); a.box.style.transition = "none"; a.box.style.transform = `translateX(${((a.x / 360) * breite()).toFixed(1)}px)`; }));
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

    /** Etwas fliegt von Akteur a zu einer Stelle (x im Raster, Höhe in % von unten) – Schneeball, Funke. */
    const werfen = async (a: Akteur, zielX: number, zielUnten: number, klasse: string, inhalt = "", ms = 900, groesse = 1) => {
      const el = document.createElement("div");
      el.className = klasse;
      el.textContent = inhalt;
      const startUnten = parseFloat(a.box.style.bottom || "5") + 18 * a.tiefeFaktor;
      Object.assign(el.style, { left: `${(a.x / 360) * 100}%`, bottom: `${startUnten}%` });
      b.appendChild(el);
      const w = b.clientWidth, h = b.clientHeight;
      const dx = ((zielX - a.x) / 360) * w, dy = -((zielUnten - startUnten) / 100) * h;
      const hoch = -h * (0.16 + Math.abs(dx) / w * 0.12);
      await el.animate([
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx / 2}px, ${Math.min(dy, 0) + hoch}px) scale(${(1 + groesse) / 2})`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) scale(${groesse})`, opacity: 0.9 },
      ], { duration: ms, easing: "cubic-bezier(.3,.6,.6,1)" }).finished.catch(() => {});
      el.remove();
    };
    /** Kreis auf dem Wasser oder Schneespritzer an einer Stelle. */
    const spritzer = (x: number, unten: number, klasse: string) => {
      const el = document.createElement("div");
      el.className = klasse;
      Object.assign(el.style, { left: `${(x / 360) * 100}%`, bottom: `${unten}%` });
      b.appendChild(el);
      setTimeout(() => el.remove(), 1300);
    };

    // ---------- Szenen, die jede Figur spielen kann (eigene Figur und Besucher) ----------
    const BANK = [220, 203, 237] as const; // Mitte zuerst für dich, links/rechts für Besucher
    /** Auf der Bank sitzen – länger, mit Zwischenszenen (Zeitung, Kaffee, umschauen, plaudern). */
    const bankSitzen = async (a: Akteur, platz: number, dauerMs: number, zeitung = false) => {
      const x = BANK[platz]!;
      await gehe(a, x, 55, "hinten");
      a.f.blick("vorne"); setzen(a, x, 0, "hinten", 6.5); a.f.zustand("warten");
      const ende = Date.now() + dauerMs;
      let blatt: HTMLElement | null = null;
      if (zeitung) { blatt = document.createElement("span"); blatt.className = "kiez-zeitung"; blatt.textContent = "📰"; a.box.appendChild(blatt); }
      while (!aus && Date.now() < ende) {
        await pause(2200 + Math.random() * 1800);
        if (aus) break;
        const nachbar = BANK.some((bx, i) => i !== platz && belegt.has(`bank${i}`));
        const r = Math.random();
        if (blatt) { if (r < 0.35) { blatt.classList.toggle("umblaettern"); blase(a, zufall(["📰 Hm …", "😮", "🤔"]), 1500); } }
        else if (nachbar && r < 0.4) {
          // Sitzt ein Besucher direkt neben dir, gibt es je nach Bekanntschaft eine Geste
          const v = a === ich ? besucherAkteure.find((x) => Math.abs(x.x - a.x) < 20 && x.box.querySelector(".fz-warten")) : null;
          if (v) await bankGeste(v); else blase(a, zufall(["😄", "Schönes Wetter!", "Na?", "Ha ha!", "🙂"]), 1600);
        }
        else if (r < 0.55) blase(a, zufall(["☕", "🎶", "💭", "🥨"]), 1500);
        else if (r < 0.7) a.f.aktion("uhr");
      }
      blatt?.remove();
      a.f.zustand("frei"); setzen(a, x, 0, "hinten"); await pause(450);
    };
    /** Funken in den Brunnen werfen: zielen, werfen, Wasser kräuselt sich, kurzes Glitzern. */
    const brunnenWurf = async (a: Akteur) => {
      const x = 290 + Math.random() * 10;
      await gehe(a, x, 55, "mitte");
      a.f.blick("rechts"); await pause(500);
      blase(a, "✦ Wunsch …", 1300); await pause(1200);
      a.f.aktion("winken");
      await werfen(a, 318 + Math.random() * 8, 11.5, "kiez-funke-wurf", "✦", 900, 0.75);
      spritzer(322, 10.5, "kiez-wasserkreis");
      effekt("kiez.brunnen", "e-glitzer", true);
      await pause(1300);
      effekt("kiez.brunnen", "e-glitzer", false);
      a.f.blick("vorne");
      blase(a, zufall(["🍀", "✨", "🤞"]), 1300); await pause(1300);
    };
    const schneeballAllein = async (a: Akteur) => {
      await gehe(a, 212);
      a.f.blick("vorne"); a.f.aktion("kniebeuge");
      blase(a, "❄️", 1200); await pause(1400);
      const richtung = zufall(["hinten", "links", "rechts"] as const);
      a.f.blick(richtung); await pause(250);
      const ziel = richtung === "hinten" ? [a.x + 18, 40, 0.4] : richtung === "links" ? [a.x - 120, 22, 0.8] : [a.x + 120, 22, 0.8];
      await werfen(a, ziel[0]!, ziel[1]!, "kiez-schneeball", "", 1000, ziel[2]);
      a.f.blick("vorne"); await pause(800);
    };
    /** Schneeballschlacht zu zweit: abwechselnd formen und werfen, Treffer mit Spritzer. */
    const schneeballschlacht = async (a: Akteur, v: Akteur) => {
      // Gegenüber: der freieste Platz rechts, nicht hinter einem anderen Besucher
      const andere = besucherAkteure.filter((x) => x !== v).map((x) => x.x);
      const ziel = [272, 232, 304].reduce((best, x) => (Math.min(999, ...andere.map((o) => Math.abs(o - x))) > Math.min(999, ...andere.map((o) => Math.abs(o - best))) ? x : best));
      await Promise.all([gehe(a, 150), gehe(v, ziel, 60)]);
      a.f.blick("rechts"); v.f.blick("links");
      blase(v, "Fang!", 1200); await pause(900);
      for (let runde = 0; runde < 4 && !aus; runde++) {
        const [werfer, ziel] = runde % 2 ? [a, v] : [v, a];
        werfer.f.aktion("kniebeuge"); await pause(1100);
        const treffer = Math.random() < 0.6;
        await werfen(werfer, ziel.x + (treffer ? 0 : (ziel.x > werfer.x ? 30 : -30)), treffer ? 15 : 8, "kiez-schneeball", "", 750, 0.95);
        spritzer(ziel.x + (treffer ? 0 : (ziel.x > werfer.x ? 30 : -30)), treffer ? 15 : 8, "kiez-schneespritzer");
        blase(ziel, treffer ? zufall(["Hey! 😆", "Uff! ❄️", "😂"]) : zufall(["Daneben! 😜", "Ha!"]), 1200);
        await pause(900);
      }
      a.f.aktion("winken"); v.f.aktion("winken");
      await pause(1200);
      a.f.blick("vorne"); v.f.blick("vorne");
    };
    const sportMitGeraet = async (a: Akteur, s: Sport) => {
      const geraet = GERAET[s]!;
      await gehe(a, geraet.x);
      a.f.blick("vorne");
      ausblenden(geraet.id, true);
      a.f.aktion(s);
      await pause(s === "yoga" ? 3300 : 2500);
      ausblenden(geraet.id, false);
    };
    const kiosk = async (a: Akteur) => {
      await gehe(a, 118, 60, "hinten");
      a.f.blick("hinten"); await pause(1200);
      a.f.blick("vorne"); blase(a, zufall(["📰", "☕", "🥨"]), 1600); await pause(1700);
      await gehe(a, 130, 50, "hinten"); setzen(a, a.x, 0, "mitte");
    };
    /** Belegung für die Dauer einer Szene; ist der Platz besetzt, findet sie nicht statt. */
    const mit = async (ids: string[], szene: () => Promise<void>) => {
      const genommen: string[] = [];
      for (const id of ids) { if (!nehmen(id)) { genommen.forEach(lassen); return false; } genommen.push(id); }
      try { await szene(); } finally { genommen.forEach(lassen); }
      return true;
    };
    const freierBankplatz = (bevorzugt: number[]) => bevorzugt.find((i) => !belegt.has(`bank${i}`));

    /** Hinter dem Stand verkaufen; ein freier Besucher kauft vorne (Sprechblasen liegen über Stand und Kundschaft). */
    const standVerkauf = async () => {
          // hinter den Stand: hintere (höhere) Bahn – Kopf und Oberkörper zwischen Markise und Theke sichtbar
          await gehe(ich, STAND_X + 34);
          await gehe(ich, STAND_X, 50, "theke");
          ich.f.blick("vorne");
          const frei = freieBesucher();
          const v = frei.length ? zufall(frei) : null;
          if (v) {
            beschaeftigt.add(v);
            const produkt = daten.current.besucher[besucherAkteure.indexOf(v)]?.produkt ?? "";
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
            await heimkehren(v);
            beschaeftigt.delete(v);
          } else {
            blase(ich, `Frisch: ${[...b.querySelectorAll<SVGTextElement>('.kz-teil[data-id="kiez.stand"] text')].map((t) => t.textContent).join(" ")}`, 2200);
            await pause(2600);
          }
          await gehe(ich, STAND_X + 34, 50, "theke");
          setzen(ich, ich.x, 0, "mitte");
        };

    // Testmodus: einzelne Szenen gezielt auslösen (Geräte-QA), dann ruhen die Zufallsabläufe
    let manuell = false;
    if (testFlag()) (window as unknown as { radarKiezSzene?: (n: string) => Promise<void> }).radarKiezSzene = async (n: string) => {
      manuell = true;
      await pause(50);
      const v = besucherAkteure[0], w = besucherAkteure[1];
      if (n === "brunnen") await brunnenWurf(ich);
      if (n === "stand") await standVerkauf();
      if (n === "schneeballschlacht" && v) { v.f.pausieren(false); await schneeballschlacht(ich, v); await heimkehren(v); }
      if (n === "bank") {
        const gaeste = [v, w].filter(Boolean).map(async (x, i) => { await pause(1200 + i * 1500); x!.f.pausieren(false); await bankSitzen(x!, i + 1, 9000, i === 0); await heimkehren(x!); });
        await bankSitzen(ich, 0, 12000, false); await Promise.all(gaeste);
      }
      if (n === "zeitung") await bankSitzen(ich, 0, 8000, true);
      const paar = /^paar-(\d+)$/.exec(n);
      if (paar && v) {
        v.f.pausieren(false);
        const gast = (async () => { await pause(1200); await bankSitzen(v, 1, 9000, false); await heimkehren(v); })();
        const ichSitzt = bankSitzen(ich, 0, 13000, false);
        await pause(6500);
        await bankGeste(v, Number(paar[1]));
        await Promise.all([ichSitzt, gast]);
      }
    };

    // ---------- Eigene Figur ----------
    const ablauf = async () => {
      await pause(1200);
      while (!aus) {
        if (manuell) { await pause(500); continue; }
        const g = daten.current.gekauft;
        const moeglich: (() => Promise<unknown>)[] = [];
        // Hinter dem Stand verkaufen (Kundschaft vorne vor dem Stand)
        if (teil("kiez.stand")) moeglich.push(() => mit(["stand"], standVerkauf));
        // Friseur: Tür auf, rein, Haare schneiden (Kopf im Stuhl am Fenster), raus
        if (teil("kiez.friseur")) moeglich.push(() => mit(["friseur"], async () => {
          await hineingehen(ich, 63, "kiez.friseur");
          const zu = fensterKopf(25, 109, 14, false);
          effekt("kiez.friseur", "e-schneiden", true);
          await pause(3400);
          zu(); effekt("kiez.friseur", "e-schneiden", false);
          await herauskommen(ich, "kiez.friseur");
          blase(ich, "✨ Frisch geschnitten!", 1800); await pause(1900);
        }));
        if (teil("kiez.cafe")) moeglich.push(() => mit(["cafe"], async () => {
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
        }));
        if (teil("kiez.kiosk")) moeglich.push(() => mit(["kiosk"], () => kiosk(ich)));
        // In die Bahn im Depot steigen und herauswinken – die Bahn macht Lichthupe
        if (teil("kiez.depot")) moeglich.push(() => mit(["depot"], async () => {
          await hineingehen(ich, 321, null);
          const zu = fensterKopf(313, 104, 15, true);
          effekt("kiez.depot", "e-licht", true);
          await pause(3200);
          effekt("kiez.depot", "e-licht", false);
          zu();
          await herauskommen(ich, null);
        }));
        // Auf der Bank sitzen – länger; freie Besucher setzen sich gern links und rechts dazu
        if (teil("kiez.bank")) {
          const bankSzene = async () => {
            const platz = freierBankplatz([0, 1, 2]);
            if (platz === undefined) return;
            await mit([`bank${platz}`], async () => {
              const dauer = 11000 + Math.random() * 9000;
              const dazu = freieBesucher().filter(() => Math.random() < 0.6).slice(0, 2);
              const gaeste = dazu.map(async (v, i) => {
                await pause(1500 + i * 1800);
                const p = freierBankplatz([1, 2]);
                if (p === undefined || aus) return;
                beschaeftigt.add(v); v.f.pausieren(false);
                await mit([`bank${p}`], () => bankSitzen(v, p, dauer - 4000 - i * 1800, Math.random() < 0.4));
                await heimkehren(v); beschaeftigt.delete(v);
              });
              await bankSitzen(ich, platz, dauer, Math.random() < 0.3);
              await Promise.all(gaeste);
            });
            await gehe(ich, 236, 50, "hinten"); setzen(ich, ich.x, 0, "mitte");
          };
          moeglich.push(bankSzene, bankSzene);
        }
        // Brunnen: einen Funken hineinwerfen und etwas wünschen
        if (teil("kiez.brunnen")) moeglich.push(() => mit(["brunnen"], () => brunnenWurf(ich)));
        // Schneemann: allein werfen oder – wenn ein Besucher Zeit hat – Schneeballschlacht
        if (teil("kiez.schneemann")) moeglich.push(() => mit(["schnee"], async () => {
          const frei = freieBesucher();
          if (frei.length && Math.random() < 0.65) {
            const v = zufall(frei);
            beschaeftigt.add(v); v.f.pausieren(false);
            await schneeballschlacht(ich, v);
            await heimkehren(v); beschaeftigt.delete(v);
          } else await schneeballAllein(ich);
        }));
        // Sport mit Gerät: Gerät verschwindet, Figur nutzt es an seiner Stelle
        const sp = daten.current.sport().filter((x) => GERAET[x] && g[GERAET[x]!.id]);
        if (sp.length) moeglich.push(() => { const s = zufall(sp); return mit([GERAET[s]!.id], () => sportMitGeraet(ich, s)); });
        // Rad fahren quer durch den Kiez – hinten oder vorne
        if (teil("kiez.fahrrad")) moeglich.push(() => mit(["kiez.fahrrad"], async () => {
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
        }));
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

    // ---------- Besucher: machen ab und zu, was du auch machst – wenn der Platz frei ist ----------
    const besucherAblauf = async (v: Akteur, nr: number) => {
      await pause(6000 + nr * 4500 + Math.random() * 6000);
      while (!aus) {
        await pause(7000 + Math.random() * 11000);
        if (aus || manuell || beschaeftigt.has(v) || document.visibilityState !== "visible") continue;
        const g = daten.current.gekauft;
        const moeglich: (() => Promise<unknown>)[] = [];
        if (teil("kiez.bank")) moeglich.push(async () => {
          const p = freierBankplatz([1, 2, 0]);
          if (p !== undefined) await mit([`bank${p}`], () => bankSitzen(v, p, 9000 + Math.random() * 8000, Math.random() < 0.45));
        });
        if (teil("kiez.brunnen")) moeglich.push(() => mit(["brunnen"], () => brunnenWurf(v)));
        if (teil("kiez.schneemann")) moeglich.push(() => mit(["schnee"], () => schneeballAllein(v)));
        if (teil("kiez.kiosk")) moeglich.push(() => mit(["kiosk"], () => kiosk(v)));
        const sp = daten.current.sport().filter((x) => GERAET[x] && g[GERAET[x]!.id]);
        if (sp.length) moeglich.push(() => { const s = zufall(sp); return mit([GERAET[s]!.id], () => sportMitGeraet(v, s)); });
        moeglich.push(async () => { v.f.blick(zufall(["links", "rechts", "hinten"] as const)); await pause(1400); v.f.blick("vorne"); });
        if (!moeglich.length) continue;
        beschaeftigt.add(v); v.f.pausieren(false);
        try { await zufall(moeglich)(); } finally { if (!aus) await heimkehren(v); beschaeftigt.delete(v); }
      }
    };
    void ablauf();
    void passanten();
    besucherAkteure.forEach((v, i) => void besucherAblauf(v, i));
    return () => { aus = true; ro.disconnect(); [...alle].forEach(weg); b.querySelectorAll(".kiez-fenster-kopf").forEach((x) => x.remove()); };
  }, [besucherSchluessel, plaetze]);

  return (
    <div className="kiez-buehne" ref={buehne} onClick={onAntippen}>
      <div dangerouslySetInnerHTML={{ __html: szene }} />
      <div className="kiez-schicht-vorne" dangerouslySetInnerHTML={{ __html: vorne }} />
      {ecke && <div className="kiez-ecke">{ecke}</div>}
    </div>
  );
}
