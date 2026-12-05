import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";
import { themaAnwenden } from "./einstellungen.ts";
import { syncStarten } from "./fahrtenSync.ts";
import { spielSyncStarten } from "./spielSync.ts";

themaAnwenden();
syncStarten();
spielSyncStarten();

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);

// Service Worker nur für die App-Shell; API-Antworten, Kacheln und Standortdaten werden nicht gecacht.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => { void navigator.serviceWorker.register("/sw.js"); });
  // Neue Version übernommen -> einmal neu laden, damit Logo und App sofort aktuell sind
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!neuGeladen && navigator.serviceWorker.controller) { neuGeladen = true; location.reload(); } });
}
