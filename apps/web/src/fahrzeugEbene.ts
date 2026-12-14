/**
 * Fahrzeuge V2: eigene Ebene über der Karte, Bewegung durch den Grafikchip.
 * - Jedes sichtbare Fahrzeug ist ein kleines Element. Die App setzt ihm einen Zielpunkt 0,3–3 s voraus entlang der
 *   Strecke (an Kurven bis zum nächsten Knick); den Weg dorthin animiert der Compositor mit der Bildrate des Displays
 *   (CSS-Übergang auf transform, linear). Die App rechnet je Fahrzeug nur beim Erreichen des Zielpunkts neu.
 * - Stehende Fahrzeuge kosten nichts; bei verborgener App ruht alles.
 * - Beim Verschieben/Zoomen der Karte werden die Elemente direkt (ohne Übergang) mitgeführt.
 * - Stehende, die sich überlappen würden: höchstens 3 untereinander, dann „+n“ (für alle Arten gleich).
 * - Klick und Zeiger prüft die Karte über `trifft` (tatsächliche Lage der Elemente).
 * Vorher (setData je Sekunde an die Kartenbibliothek) kostete das am Leipziger Hbf ~50 ms je Schritt und ruckelte.
 */
import type { Map as MlMap } from "maplibre-gl";
import { position, positionenMitHalt, type FahrzeugJetzt, type VorbereiteterAbschnitt } from "./fahrzeuge.ts";
import { ALLE_FAHRZEUGTYPEN, fahrzeugSvg, fahrzeugTyp } from "./fahrzeugbilder.ts";
import { VM_FARBE } from "./symbole.tsx";
import { zaehlen } from "./messung.ts";

const MIN_ZOOM = 11;
const SCHRITT_MIN_MS = 300, SCHRITT_MAX_MS = 3000, SCHRITT_PX = 40, KNICK_GRAD = 8;
const VOLL_MS = 2000; // spätestens dann neue/verschwundene Fahrzeuge prüfen
const STAPEL_MAX_M = 40; // größter Versatz auf der Karte fürs Untereinanderstapeln
const ZUEGE_NEBENEINANDER = 3; // höchstens so viele Stehende untereinander, dann „+n“

/** Bildgröße wie bisher (icon-size 0,5 bei Zoom 12, 0,75 bei 15, 0,95 bei 17; Bild 80 × 40 bei Größe 1). */
export function groesse(z: number): number {
  if (z <= 12) return 0.5;
  if (z <= 15) return 0.5 + ((z - 12) / 3) * 0.25;
  if (z <= 17) return 0.75 + ((z - 15) / 2) * 0.2;
  return 0.95;
}
const textVersatz = (z: number) => 1.1 + Math.min(1, Math.max(0, (z - 12) / 5)) * 0.8;

/**
 * Stehende, die sich überlappen würden, bilden eine Gruppe (zusammenhängend, nicht nur nah am ersten).
 * Einheitliche, ruhige Anordnung für alle Arten: höchstens 3 untereinander (wer zuerst weiterfährt, steht an seiner
 * echten Lage in der Mitte, die nächsten darüber/darunter), der Rest als „+n“. `stufe` = Abstand zweier Bilder (px).
 * `hoechstens` = 1 beim Herauszoomen: dann ein Bild mit „+n“ an der echten Lage, nichts wird verschoben.
 * Vorher: Busse/Trams hintereinander entlang der Abfahrtsrichtung des ersten – am Busbahnhof je nach Bus mal waagerecht,
 * mal senkrecht und ohne Obergrenze, beim Herauszoomen quer über die Karte.
 */
export function stapeln<T>(stehend: { p: { x: number; y: number }; ab: number; id: string; ziel: T }[], bw: number, stufe: number, hoechstens = ZUEGE_NEBENEINANDER) {
  const ueberlappt = (u: { x: number; y: number }, w: { x: number; y: number }) => Math.abs(u.x - w.x) < bw * 0.9 && Math.abs(u.y - w.y) < stufe * 0.8;
  const von = stehend.map((_, i) => i);
  const wurzel = (i: number): number => (von[i] === i ? i : (von[i] = wurzel(von[i]!)));
  for (let i = 0; i < stehend.length; i++) for (let j = i + 1; j < stehend.length; j++)
    if (ueberlappt(stehend[i]!.p, stehend[j]!.p)) von[wurzel(j)] = wurzel(i);
  const gruppen = new Map<number, typeof stehend>();
  stehend.forEach((x, i) => { const r = wurzel(i); const g = gruppen.get(r); if (g) g.push(x); else gruppen.set(r, [x]); });
  const raus: { ziel: T; aus: boolean; plus: number }[] = [];
  for (const g of gruppen.values()) {
    g.sort((a, c) => a.ab - c.ab || a.id.localeCompare(c.id));
    const { x: x0, y: y0 } = g[0]!.p;
    g.forEach((x, i) => {
      const aus = i >= hoechstens, letzter = Math.min(hoechstens, g.length) - 1;
      if (g.length > 1 && !aus) { x.p.x = x0; x.p.y = y0 + (i === 0 ? 0 : i === 1 ? -stufe : stufe); }
      raus.push({ ziel: x.ziel, aus, plus: i === letzter && g.length > hoechstens ? g.length - hoechstens : 0 });
    });
  }
  return raus;
}

interface Element { el: HTMLDivElement; img: HTMLImageElement; text: HTMLSpanElement; plus: HTMLSpanElement; typ: string; faellig: number; x: number; y: number }

/** Zielzeitpunkt für die nächste Animation: bis zum Knick, höchstens ~40 px oder 3 s, mindestens 0,3 s, nie über das Abschnittsende. */
export function naechsterZiel(v: VorbereiteterAbschnitt, t: number, pxJeGrad: number): number {
  const gesamt = v.kumuliert.at(-1)!;
  if (v.an <= t || gesamt <= 0) return v.an;
  const proMs = gesamt / (v.an - v.ab);
  const d0 = (t - v.ab) * proMs;
  const dMax = Math.min(gesamt, d0 + SCHRITT_MAX_MS * proMs, d0 + SCHRITT_PX / pxJeGrad);
  let i = 1;
  while (i < v.kumuliert.length - 1 && v.kumuliert[i]! <= d0) i++;
  let ziel = dMax;
  for (; i < v.kumuliert.length - 1 && v.kumuliert[i]! < dMax; i++) {
    const a = v.punkte[i - 1]!, b = v.punkte[i]!, c = v.punkte[i + 1]!;
    const w1 = Math.atan2(b[1] - a[1], b[0] - a[0]), w2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let dw = Math.abs(w2 - w1) * (180 / Math.PI); if (dw > 180) dw = 360 - dw;
    if (dw > KNICK_GRAD) { ziel = v.kumuliert[i]!; break; }
  }
  return Math.min(v.an, Math.max(t + SCHRITT_MIN_MS, v.ab + ziel / proMs));
}

export class FahrzeugEbene {
  private readonly box: HTMLDivElement;
  private readonly urls = new Map<string, string>();
  private readonly richtung = new Map<string, boolean>();
  private readonly elemente = new Map<string, Element>();
  private daten: VorbereiteterAbschnitt[] = [];
  private an = false;
  private takt: ReturnType<typeof setTimeout> | null = null;
  private letzteVoll = 0;
  private readonly ruhig = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  onAnzahl: (n: number) => void = () => {};

  constructor(private readonly map: MlMap) {
    this.box = document.createElement("div");
    this.box.className = "fahrzeug-ebene";
    this.box.setAttribute("aria-hidden", "true");
    map.getCanvasContainer().insertBefore(this.box, map.getCanvas().nextSibling);
    for (const t of ALLE_FAHRZEUGTYPEN) for (const w of [false, true])
      this.urls.set(`${t}${w ? "-w" : ""}`, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(fahrzeugSvg(t, 160, w))}`);
    map.on("move", this.mitfuehren);
    map.on("moveend", this.nachBewegung);
  }

  /** Karte bewegt sich: Elemente ohne Übergang an die aktuelle Lage. */
  private readonly mitfuehren = () => { if (this.an && this.elemente.size) this.voll(true); };
  private readonly nachBewegung = () => { if (this.an) this.planen(); };

  setzen(daten: VorbereiteterAbschnitt[]): void { this.daten = daten; this.an = true; this.planen(); }
  aus(): void { this.an = false; this.daten = []; this.stop(); for (const e of this.elemente.values()) e.el.remove(); this.elemente.clear(); this.onAnzahl(0); }
  stop(): void { if (this.takt) clearTimeout(this.takt); this.takt = null; }

  /** Volle Neuberechnung jetzt und nächsten Weckzeitpunkt planen. */
  planen(): void {
    this.stop();
    if (!this.an || document.visibilityState === "hidden") return;
    const wach = this.voll(false);
    this.wecken(wach);
  }

  private wecken(wach: number): void {
    this.stop();
    let naechst = wach;
    for (const e of this.elemente.values()) if (e.faellig < naechst) naechst = e.faellig;
    if (this.elemente.size) naechst = Math.min(naechst, this.letzteVoll + VOLL_MS);
    if (naechst === Infinity) return;
    this.takt = setTimeout(() => { this.takt = null; this.tick(); }, Math.max(16, Math.min(naechst - Date.now(), 60_000)));
  }

  /** Nur fällige Fahrzeuge neu ansteuern; alle 2 s voll (Ein-/Austritt, Stau, Beschriftung). */
  private tick(): void {
    if (!this.an || document.visibilityState === "hidden") return;
    const t = Date.now();
    if (t - this.letzteVoll >= VOLL_MS) { this.wecken(this.voll(false)); return; }
    const { fahrzeuge, wach } = positionenMitHalt(this.daten, t);
    const nach = new Map(fahrzeuge.map((f) => [f.v.a.fahrtId, f]));
    const pxJeGrad = this.pxJeGrad();
    const faellige: [Element, FahrzeugJetzt][] = [];
    for (const [id, e] of this.elemente) if (e.faellig <= t + 20) { const f = nach.get(id); if (f) faellige.push([e, f]); }
    if (faellige.length) { zaehlen("fahrzeugZeichnen"); this.ansteuern(faellige, t, pxJeGrad); }
    this.wecken(wach);
  }

  private pxJeGrad(): number {
    const c = this.map.getCenter(), a = this.map.project(c), b = this.map.project([c.lng + 0.01, c.lat]);
    return Math.max(1, Math.hypot(b.x - a.x, b.y - a.y) * 100);
  }

  /** Setzt für fahrende Fahrzeuge Startlage (ohne Übergang) und Ziel (mit Übergang). */
  private ansteuern(liste: [Element, FahrzeugJetzt][], t: number, pxJeGrad: number): void {
    const ziele: [Element, number, number, number][] = [];
    for (const [e, f] of liste) {
      if (f.steht) { e.faellig = Infinity; continue; }
      const t1 = this.ruhig ? Math.min(f.v.an, t + 1000) : naechsterZiel(f.v, t, pxJeGrad);
      const q = position(f.v, t1);
      if (!q) { e.faellig = t; continue; }
      const p1 = this.map.project(q);
      ziele.push([e, p1.x, p1.y, t1 - t]);
      e.faellig = t1;
    }
    if (!ziele.length) return;
    // Startlage gilt bereits (vorige Animation endet genau hier); nur den neuen Übergang setzen
    for (const [e, x, y, ms] of ziele) {
      e.el.style.transition = this.ruhig ? "none" : `transform ${Math.round(ms)}ms linear`;
      e.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      e.x = x; e.y = y;
    }
  }

  /**
   * Volle Berechnung: Lage aller sichtbaren Fahrzeuge (mit Stau/Nebeneinander am Halt), Beschriftungen ohne Überlappung,
   * Elemente anlegen/entfernen. `sofort`: nur mitführen (Karte bewegt sich), keine neuen Ziele.
   */
  private voll(sofort: boolean): number {
    const m = this.map, zoom = m.getZoom();
    this.letzteVoll = Date.now();
    if (zoom < MIN_ZOOM) { for (const e of this.elemente.values()) e.el.remove(); this.elemente.clear(); this.onAnzahl(0); return Infinity; }
    zaehlen("fahrzeugVoll");
    const t = Date.now();
    const { fahrzeuge, wach } = positionenMitHalt(this.daten, t);
    const b = m.getCanvas().clientWidth, h = m.getCanvas().clientHeight;
    const s = groesse(zoom), bw = 80 * s, bh = 40 * s;
    // Bildschirmlage, sichtbare zuerst
    const lage = fahrzeuge.map((f) => ({ f, p: m.project(f.pos), plus: 0, aus: false }))
      .filter(({ p }) => p.x > -bw && p.y > -bh && p.x < b + bw && p.y < h + bh);
    // Stehende, die sich überlappen würden, bilden eine Gruppe (zusammenhängend, nicht nur nah am ersten).
    // Einheitliche, ruhige Anordnung für alle Arten: höchstens 3 untereinander, der erste an seiner echten Lage, Rest „+n“.
    // (Vorher: Busse/Trams hintereinander entlang der Abfahrtsrichtung des ersten – am Busbahnhof je nach Bus mal waagerecht,
    // mal senkrecht und ohne Obergrenze, beim Herauszoomen quer über die Karte.)
    // Untereinander nur, solange der Versatz auf der Karte klein bleibt (≤ 40 m); weiter draußen läge der zweite Bus
    // scheinbar Hunderte Meter neben dem Halt → dann ein Bild mit „+n“ an der echten Lage.
    const stufe = bh / 2 + textVersatz(zoom) * 11 + 15;
    const mJePx = (40_075_016.686 * Math.cos((m.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** zoom);
    stapeln(lage.filter((x) => x.f.steht).map((x) => ({ p: x.p, ab: x.f.v.ab, id: x.f.v.a.fahrtId, ziel: x })), bw, stufe,
      stufe * mJePx <= STAPEL_MAX_M ? ZUEGE_NEBENEINANDER : 1)
      .forEach(({ ziel, aus, plus }) => { ziel.aus = aus; ziel.plus = plus; });
    const sichtbar = lage.filter((x) => !x.aus);
    // Beschriftungen ohne Überlappung (wie bisher „optional“)
    const versatz = textVersatz(zoom) * 11, texte: { x: number; y: number; b: number }[] = [];
    const neu = new Set<string>(), fahrend: [Element, FahrzeugJetzt][] = [];
    for (const { f, p, plus } of sichtbar) {
      const id = f.v.a.fahrtId;
      neu.add(id);
      if (f.ost !== null) this.richtung.set(id, f.ost);
      const typ = `${fahrzeugTyp(f.v.a.verkehrsmittel, f.v.a.linie)}${this.richtung.get(id) === false ? "-w" : ""}`;
      let e = this.elemente.get(id);
      if (!e) {
        const el = document.createElement("div"); el.className = "fz"; el.dataset.fahrt = id;
        const img = document.createElement("img"); img.alt = ""; img.draggable = false;
        const text = document.createElement("span"); text.className = "fz-linie";
        const pl = document.createElement("span"); pl.className = "fz-plus";
        el.append(img, text, pl); this.box.append(el);
        e = { el, img, text, plus: pl, typ: "", faellig: 0, x: NaN, y: NaN };
        this.elemente.set(id, e);
      }
      if (e.typ !== typ) { e.img.src = this.urls.get(typ) ?? ""; e.typ = typ; }
      e.el.style.setProperty("--fz-b", `${bw}px`); e.el.style.setProperty("--fz-h", `${bh}px`);
      const wort = f.v.a.linie, tb = wort.length * 6.6 + 4, ty = p.y + versatz;
      const frei = Boolean(wort) && !texte.some((x) => Math.abs(x.x - p.x) < (x.b + tb) / 2 && Math.abs(x.y - ty) < 13);
      if (frei) texte.push({ x: p.x, y: ty, b: tb });
      if (e.text.textContent !== wort) e.text.textContent = wort;
      e.text.style.color = VM_FARBE[f.v.a.verkehrsmittel];
      e.text.style.top = `${versatz - 2}px`; // wie bisher: text-offset ab der Bildmitte
      e.text.hidden = !frei;
      e.plus.textContent = plus ? `+${plus}` : ""; e.plus.hidden = !plus;
      // Lage jetzt ohne Übergang; fahrende bekommen danach (nicht beim Mitführen) ihr nächstes Ziel
      e.el.style.transition = "none";
      e.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      e.x = p.x; e.y = p.y;
      e.faellig = f.steht ? Infinity : t;
      if (!f.steht) fahrend.push([e, f]);
    }
    for (const [id, e] of this.elemente) if (!neu.has(id)) { e.el.remove(); this.elemente.delete(id); }
    if (this.richtung.size > 5000) this.richtung.clear();
    this.onAnzahl(sichtbar.length);
    if (!sofort && fahrend.length) {
      void this.box.offsetWidth; // Startlage festschreiben, damit der Übergang von hier aus läuft
      this.ansteuern(fahrend, t, this.pxJeGrad());
    }
    return wach;
  }

  /** Fahrzeug unter einem Bildschirmpunkt (Kartenkoordinaten in px), oberstes zuerst. */
  /** aktuelle Lage eines Fahrzeugs (gleiche Berechnung wie die Anzeige, inkl. Halt am Gleis); null = nicht geladen. */
  wo(fahrtId: string, t = Date.now()): [number, number] | null {
    const eigene = this.daten.filter((d) => d.a.fahrtId === fahrtId);
    return eigene.length ? positionenMitHalt(eigene, t).fahrzeuge[0]?.pos ?? null : null;
  }

  trifft(x: number, y: number): string | null {
    if (!this.elemente.size) return null;
    const r0 = this.box.getBoundingClientRect();
    const liste = [...this.elemente.entries()];
    for (let i = liste.length - 1; i >= 0; i--) {
      const [id, e] = liste[i]!;
      const r = e.img.getBoundingClientRect();
      if (x + r0.left >= r.left && x + r0.left <= r.right && y + r0.top >= r.top && y + r0.top <= r.bottom) return id;
    }
    return null;
  }

  entfernen(): void {
    this.aus();
    this.map.off("move", this.mitfuehren);
    this.map.off("moveend", this.nachBewegung);
    this.box.remove();
  }
}
