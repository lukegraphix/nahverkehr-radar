/**
 * Eigene Positionsfigur (0021): kleines Männchen in App-Farben (orange Mütze/Schal, blaue Jacke) als Kartenmarker.
 * Lebt ein bisschen (Gamification): atmet, blinzelt, macht alle 4–9 s zufällig etwas – umschauen, winken, auf die Uhr
 * schauen, hüpfen, strecken. Antippen lässt es winken. Bei „Bewegung reduzieren“ bleibt es ruhig.
 * Für einen frei auf der Karte gewählten Punkt gibt es stattdessen eine Stecknadel.
 */
const AKTIONEN = ["links", "rechts", "winken", "uhr", "huepfen", "strecken", "winken", "links"] as const;
type Aktion = (typeof AKTIONEN)[number];
const DAUER: Record<Aktion, number> = { links: 1400, rechts: 1400, winken: 1800, uhr: 2000, huepfen: 900, strecken: 1500 };

const FIGUR_SVG = `<svg viewBox="0 0 48 62" width="46" height="59" aria-hidden="true" class="f-svg">
  <ellipse class="f-schatten" cx="24" cy="59" rx="10" ry="2.6"/>
  <g class="f-koerper">
    <rect x="18" y="47" width="5" height="10" rx="2.5" class="f-bein"/><rect x="25" y="47" width="5" height="10" rx="2.5" class="f-bein"/>
    <rect x="15" y="29" width="18" height="21" rx="8" class="f-jacke"/>
    <path d="M15.5 31 Q24 36.5 32.5 31 L32.5 34.5 Q24 40 15.5 34.5 Z" class="f-schal"/>
    <g class="f-arm f-arm-l"><path d="M16 33 L10 44" /><circle cx="10" cy="44.5" r="2.6" class="f-hand"/><circle cx="11" cy="41.6" r="1.6" class="f-uhr"/></g>
    <g class="f-arm f-arm-r"><path d="M32 33 L38 44" /><circle cx="38" cy="44.5" r="2.6" class="f-hand"/></g>
    <g class="f-kopf">
      <circle cx="24" cy="18" r="11" class="f-gesicht"/>
      <path d="M12.6 16.5 Q13 6 24 6 Q35 6 35.4 16.5 Q30 12 24 12 Q18 12 12.6 16.5 Z" class="f-muetze"/>
      <circle cx="24" cy="5.2" r="2.4" class="f-bommel"/>
      <g class="f-augen"><circle cx="20" cy="19" r="1.7"/><circle cx="28" cy="19" r="1.7"/></g>
      <path d="M20.5 23.6 Q24 26.6 27.5 23.6" class="f-mund"/>
    </g>
  </g>
</svg>`;

const PIN_SVG = `<svg viewBox="0 0 32 44" width="30" height="41" aria-hidden="true"><ellipse cx="16" cy="42" rx="7" ry="2" fill="rgb(0 0 0 / .2)"/>
  <path d="M16 2C8.8 2 3 7.6 3 14.6 3 24 16 40 16 40s13-16 13-25.4C29 7.6 23.2 2 16 2z" fill="#2563eb" stroke="#fff" stroke-width="2.5"/><circle cx="16" cy="14.5" r="5" fill="#fff"/></svg>`;

export interface FigurSteuerung { el: HTMLElement; stoppen: () => void }

export function figurErzeugen(art: "mensch" | "pin", titel: string): FigurSteuerung {
  const el = document.createElement("div");
  el.className = art === "mensch" ? "figur" : "figur-pin";
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", titel);
  el.innerHTML = art === "mensch" ? `${FIGUR_SVG}<span class="f-puls"></span>` : PIN_SVG;
  if (art === "pin") return { el, stoppen: () => {} };

  const ruhig = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let aus: ReturnType<typeof setTimeout> | null = null;
  const tun = (a: Aktion) => {
    for (const x of AKTIONEN) el.classList.remove(`fa-${x}`);
    void el.offsetWidth; // Animation neu starten
    el.classList.add(`fa-${a}`);
    if (aus) clearTimeout(aus);
    aus = setTimeout(() => el.classList.remove(`fa-${a}`), DAUER[a]);
  };
  const naechste = () => {
    timer = setTimeout(() => {
      if (document.visibilityState === "visible") tun(AKTIONEN[Math.floor(Math.random() * AKTIONEN.length)]!);
      naechste();
    }, 4000 + Math.random() * 5000);
  };
  if (!ruhig) {
    naechste();
    setTimeout(() => tun("winken"), 600); // Begrüßung beim Erscheinen
  }
  // Antippen: winkt zurück (und setzt keinen neuen Suchpunkt)
  el.addEventListener("click", (e) => { e.stopPropagation(); if (!ruhig) tun("winken"); });
  return { el, stoppen: () => { if (timer) clearTimeout(timer); if (aus) clearTimeout(aus); } };
}
