import type { KofiStufe } from "./kofi-extras.ts";

/**
 * Direkt an die passende Stelle springen – aus Hinweisen, Meldungen, leeren Listen und dem Ko-fi-Fenster.
 * App hört auf „radar:oeffnen“, wechselt den Reiter und öffnet in Mein Radar den richtigen Bereich.
 */
export type Sprungziel =
  | { ziel: "kiez" } | { ziel: "freunde" } | { ziel: "erfolge" } | { ziel: "konto"; seite?: "spitzname" }
  | { ziel: "laden"; reiter?: "neu" | "figur" | "kiez" | "funkturm" | "saison" | "friseur" | "geschenke" }
  | { ziel: "editor"; kofi?: KofiStufe[] };

export const springe = (z: Sprungziel) => window.dispatchEvent(new CustomEvent<Sprungziel>("radar:oeffnen", { detail: z }));
