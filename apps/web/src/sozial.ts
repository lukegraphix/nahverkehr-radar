/**
 * Belohnungen für Freundschaften und Geschenke (0061).
 * - Gemeinsam gefahren: Fahrt mit GPS-Einstieg an den Server melden; er nennt Freunde auf derselben Fahrt
 *   (auch nachträglich, wenn der Freund später meldet: Nachsehen beim Start und nach jeder Fahrt).
 * - Partnertage: aus der Freundesliste (für die Auszeichnung nach 30 Tagen).
 * - Geschenke der Verwaltung: beim Start abholen, jedes genau einmal einlösen.
 * Nichts davon läuft ohne Konto oder im Admin-Testmodus (eigener Spielstand, der nie gesichert wird).
 */
import { gemeinsamMelden, geschenkEinloesen, geschenkeLaden, type FreundEintrag } from "./api.ts";
import { kontoStand } from "./konto.ts";
import { spielEreignis } from "./spiel.ts";
import { testmodusAktiv } from "./testmodus.ts";

const bereit = () => Boolean(kontoStand()?.angemeldet) && !testmodusAktiv();

/** Nach dem GPS-Einstieg (fahrtId) oder nur nachsehen (null). */
export async function gemeinsamPruefen(fahrtId: string | null): Promise<void> {
  if (!bereit()) return;
  try {
    const r = await gemeinsamMelden(fahrtId);
    for (const f of r.freunde) spielEreignis({ art: "gemeinsam", fahrtId: f.fahrtId, freund: f.freund, spitzname: f.spitzname, partner: f.partner });
    if (r.freunde.some((f) => f.partner)) herzen();
  } catch { /* ohne Netz: beim nächsten Nachsehen */ }
}

/** Kleiner Herz-Effekt für Partner (respektiert „Bewegung reduzieren“). */
export function herzen(): void {
  if (typeof document === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div");
  box.className = "herzen"; box.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 7; i++) {
    const h = document.createElement("span");
    h.textContent = "❤";
    h.style.left = `${12 + i * 12 + Math.random() * 6}%`;
    h.style.animationDelay = `${(i * 0.18).toFixed(2)}s`;
    box.appendChild(h);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3200);
}

export function partnerTagePruefen(freunde: FreundEintrag[], jetzt = Date.now()): void {
  if (testmodusAktiv()) return;
  const tage = Math.max(0, ...freunde.map((f) => (f.partnerSeit ? Math.floor((jetzt - Date.parse(f.partnerSeit)) / 86_400_000) : 0)));
  if (tage > 0) spielEreignis({ art: "partnertage", tage });
}

let geschenkeLaeuft = false;
export async function geschenkePruefen(): Promise<void> {
  if (!bereit() || geschenkeLaeuft) return;
  geschenkeLaeuft = true;
  try {
    const { geschenke } = await geschenkeLaden();
    for (const g of geschenke) {
      try {
        const r = await geschenkEinloesen(g.id);
        spielEreignis({ art: "geschenk", id: g.id, anzahl: r.anzahl, grund: r.grund });
      } catch { /* schon eingelöst (anderes Gerät) */ }
    }
  } catch { /* später erneut */ } finally { geschenkeLaeuft = false; }
}
