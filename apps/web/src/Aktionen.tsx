/**
 * Feste Aktionsleiste unten im Panel (Bedienkonzept v2): Hauptaktionen sind nach einer Auswahl sofort sichtbar,
 * ohne zu scrollen. Komponenten rendern ihre Knöpfe per Portal in den Slot #panel-aktionen.
 */
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function Aktionsleiste({ children }: { children: ReactNode }) {
  const [ziel, setZiel] = useState<HTMLElement | null>(null);
  useEffect(() => { setZiel(document.getElementById("panel-aktionen")); }, []);
  return ziel ? createPortal(<div className="aktionsleiste" role="toolbar" aria-label="Aktionen">{children}</div>, ziel) : null;
}
