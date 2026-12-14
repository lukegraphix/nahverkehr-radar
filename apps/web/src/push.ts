/** Gemeinsame Push-Hilfen für Losgeh-Erinnerungen und Einladungs-Mitteilungen. */
import { pushSchluessel } from "./api.ts";

export function base64UrlZuBytes(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const roh = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(roh, (c) => c.charCodeAt(0));
}
export const istIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const istInstalliert = () => matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const pushMoeglich = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export interface PushAboDaten { endpoint: string; keys: { p256dh: string; auth: string } }
/**
 * Push-Abo dieses Geräts holen (fragt bei Bedarf nach der Erlaubnis). Liefert das Abo oder einen verständlichen
 * Grund, warum es nicht geht. `fragen: false` holt nur ein schon bestehendes Abo, ohne Rückfrage.
 */
export async function pushAboHolen(fragen = true): Promise<PushAboDaten | { grund: string }> {
  if (istIos() && !istInstalliert()) return { grund: "Auf iPhone/iPad funktionieren Mitteilungen nur aus der installierten App: Teilen → „Zum Home-Bildschirm“, dann von dort öffnen." };
  if (!pushMoeglich()) return { grund: "Dieser Browser unterstützt keine Mitteilungen." };
  const k = await pushSchluessel();
  if (!k.aktiv || !k.schluessel) return { grund: "Mitteilungen sind auf diesem Server noch nicht eingerichtet." };
  if (Notification.permission !== "granted") {
    if (!fragen) return { grund: "Mitteilungen nicht erlaubt." };
    if ((await Notification.requestPermission()) !== "granted") return { grund: "Mitteilungen nicht erlaubt – du kannst das in den Einstellungen des Geräts ändern." };
  }
  const reg = await navigator.serviceWorker.ready;
  const abo = (await reg.pushManager.getSubscription()) ?? (fragen ? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlZuBytes(k.schluessel) as BufferSource }) : null);
  if (!abo) return { grund: "Kein Push-Abo auf diesem Gerät." };
  return abo.toJSON() as PushAboDaten;
}
