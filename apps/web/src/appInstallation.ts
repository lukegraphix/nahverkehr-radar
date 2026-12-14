/**
 * App-Installation: erkennen, ob das Radar als Home-Bildschirm-App läuft, und neue Mitglieder freundlich
 * und wiederholt zur Installation einladen, bis sie installiert ist.
 *
 * Was sich sicher feststellen lässt:
 *  - Läuft die Seite gerade als installierte App? Ja, zuverlässig über display-mode (alle Plattformen) bzw.
 *    navigator.standalone (iOS).
 *  - Ist die App installiert, während man im Browser ist? Nur teilweise: Chrome/Edge/Samsung (Android) melden die
 *    Installation per „appinstalled“, bieten „beforeinstallprompt“ nur an, solange sie fehlt, und kennen
 *    getInstalledRelatedApps(). Safari (iOS) verrät es gar nicht – dort hilft nur „Habe ich schon“.
 *  - Ein-Tipp-Installation: nur wo der Browser „beforeinstallprompt“ liefert (Chrome/Edge/Samsung auf Android und
 *    Desktop). iOS erlaubt das keiner Webseite – dort zeigen wir die zwei Handgriffe.
 */

const SCHLUESSEL_INSTALLIERT = "radar.app.installiert"; // vom Browser gemeldet oder vom Nutzer bestätigt
const SCHLUESSEL_SPAETER = "radar.app.spaeter"; // Zeitpunkt des letzten „Später“
const SITZUNG_GEFRAGT = "radar.app.gefragt"; // diese Sitzung schon gefragt
/** Nach „Später“ fragt die App beim nächsten Start nach dieser Pause wieder (immer wieder, bis installiert). */
export const PAUSE_NACH_SPAETER_MS = 20 * 60 * 60_000;

export type Plattform = "ios" | "android" | "desktop";
export type Browser = "edge" | "chrome" | "safari" | "firefox" | "andere";

interface InstallEreignis extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

let ereignis: InstallEreignis | null = null;
let verwandtInstalliert = false;
const hoerer = new Set<() => void>();
const melden = () => hoerer.forEach((f) => f());

export function plattform(ua = navigator.userAgent, beruehrung = navigator.maxTouchPoints ?? 0): Plattform {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && beruehrung > 1)) return "ios"; // iPadOS meldet sich als Mac
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/** Browserfamilie für die passende Anleitung (Rechner). */
export function browser(ua = navigator.userAgent): Browser {
  if (/Edg\//.test(ua)) return "edge";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Chrome\/|Chromium\/|CriOS/.test(ua)) return "chrome";
  if (/Safari\//.test(ua)) return "safari";
  return "andere";
}

/** Läuft gerade als installierte App (sicher). */
export function laeuftAlsApp(): boolean {
  try {
    return ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"].some((m) => matchMedia(`(display-mode: ${m})`).matches)
      || (navigator as unknown as { standalone?: boolean }).standalone === true;
  } catch { return false; }
}

function lesen(k: string, s: Storage = localStorage): string | null { try { return s.getItem(k); } catch { return null; } }
function schreiben(k: string, v: string | null, s: Storage = localStorage) { try { if (v === null) s.removeItem(k); else s.setItem(k, v); } catch { /* privat */ } }

/** Installiert laut Browser oder Nutzerangabe – im Browser nur ein Anhaltspunkt, kein Beweis. */
export function vermutlichInstalliert(): boolean {
  return laeuftAlsApp() || verwandtInstalliert || lesen(SCHLUESSEL_INSTALLIERT) !== null;
}

/** Browser kann mit einem Tipp installieren (Systemdialog „Installieren?“). */
export function direktInstallierbar(): boolean { return ereignis !== null; }

export function abonnieren(f: () => void): () => void { hoerer.add(f); return () => { hoerer.delete(f); }; }

/** Früh beim Start aufrufen, damit das einmalige beforeinstallprompt-Ereignis nicht verloren geht. */
export function installationBeobachten() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // eigene Frage statt Browser-Leiste; prompt() später auf Knopfdruck
    ereignis = e as InstallEreignis;
    schreiben(SCHLUESSEL_INSTALLIERT, null); // Browser bietet Installation an → sie fehlt (z. B. wieder entfernt)
    verwandtInstalliert = false;
    melden();
  });
  window.addEventListener("appinstalled", () => { ereignis = null; schreiben(SCHLUESSEL_INSTALLIERT, "browser"); melden(); });
  if (laeuftAlsApp()) schreiben(SCHLUESSEL_INSTALLIERT, "app");
  // Chrome (Android): erkennt die eigene installierte Web-App über related_applications im Manifest
  const nav = navigator as unknown as { getInstalledRelatedApps?: () => Promise<unknown[]> };
  nav.getInstalledRelatedApps?.().then((l) => { if (l.length > 0) { verwandtInstalliert = true; melden(); } }).catch(() => { /* nicht unterstützt */ });
}

export type InstallErgebnis = "installiert" | "abgelehnt" | "nicht-moeglich";

/** Systemdialog des Browsers zeigen (nur nach einem Tipp aufrufen). */
export async function installieren(): Promise<InstallErgebnis> {
  const e = ereignis;
  if (!e) return "nicht-moeglich";
  ereignis = null; // ein Ereignis lässt sich nur einmal verwenden
  melden();
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === "accepted") { schreiben(SCHLUESSEL_INSTALLIERT, "browser"); melden(); return "installiert"; }
    return "abgelehnt";
  } catch { return "nicht-moeglich"; }
}

/** „Habe ich schon installiert“ (vor allem iOS, wo der Browser es nicht verrät). */
export function alsInstalliertMerken() { schreiben(SCHLUESSEL_INSTALLIERT, "nutzer"); melden(); }
export function spaeterMerken(jetzt = Date.now()) { schreiben(SCHLUESSEL_SPAETER, String(jetzt)); }
export function sitzungGefragtMerken() { schreiben(SITZUNG_GEFRAGT, "1", sessionStorage); }

export type Anlass = "start" | "einfuehrung" | "gps" | "einstellungen";

export interface FrageLage {
  plattform: Plattform; browser: Browser; alsApp: boolean; installiert: boolean; direkt: boolean;
  spaeterUm: number | null; sitzungGefragt: boolean; jetzt: number;
}

/** Reine Regel, wann die App von sich aus fragt (testbar). */
export function sollFragen(anlass: Anlass, l: FrageLage): boolean {
  if (l.alsApp) return false;
  if (anlass === "einstellungen") return true;
  // Rechner: Chrome/Edge (Installieren-Symbol) und Safari (Zum Dock) können installieren, Firefox nicht
  if (l.plattform === "desktop" && !l.direkt && !["chrome", "edge", "safari"].includes(l.browser)) return false;
  if (anlass === "gps") return !l.sitzungGefragt; // Standort klappt nicht → einmal je Sitzung helfen (auch bei „schon installiert“)
  if (l.installiert || l.sitzungGefragt) return false;
  if (anlass === "einfuehrung") return true;
  return l.spaeterUm === null || l.jetzt - l.spaeterUm >= PAUSE_NACH_SPAETER_MS;
}

export function aktuelleLage(): FrageLage {
  const s = Number(lesen(SCHLUESSEL_SPAETER));
  return {
    plattform: plattform(), browser: browser(), alsApp: laeuftAlsApp(), installiert: vermutlichInstalliert(), direkt: direktInstallierbar(),
    spaeterUm: Number.isFinite(s) && s > 0 ? s : null, sitzungGefragt: lesen(SITZUNG_GEFRAGT, sessionStorage) !== null, jetzt: Date.now(),
  };
}
