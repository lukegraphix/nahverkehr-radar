/**
 * Kiezkollektionen: kostenlos erspielbare Sets in drei Etappen (mindestens 14 Tage, mindestens drei aktive Tage).
 * Gemeinsames Modell für App (Fortschritt) und Server (Prüfung der Vergabe). Alle Daten sind lokale Kalendertage
 * in Europe/Berlin als „JJJJ-MM-TT“. Es gibt keine Serien und keinen Verfall an inaktiven Tagen.
 */

export type Aufgabe =
  | "fahrt" | "zwei" | "halte" | "stern" | "plan" | "wechsel" | "rueck" | "vergleich" | "tafel" | "weiter" | "ziel"
  | "arten" | "linie" | "kiez" | "details" | "pass" | "sechs" | "fuenf" | "wochenende" | "stamm" | "planung";

export const AUFGABE_TEXT: Record<Aufgabe, string> = {
  fahrt: "Eine begleitete Fahrt abschließen",
  zwei: "Zwei begleitete Fahrten abschließen",
  halte: "Zwei verschiedene Haltestellen besuchen",
  stern: "Einen Halt als Favorit speichern oder aus Favoriten aufrufen",
  plan: "Eine gültige Verbindung planen",
  wechsel: "Eine Verbindung mit Umstieg finden",
  rueck: "Eine Rückverbindung zum Ausgangsort planen",
  vergleich: "Zwei unterschiedliche Abfahrten für dieselbe Strecke vergleichen",
  tafel: "Die Abfahrtstafel eines ausgewählten Halts öffnen",
  weiter: "Eine Fahrt an einem zweiten Reisetag abschließen",
  ziel: "Zwei verschiedene Ziele erreichen",
  arten: "Zwei Verkehrsmittel benutzen",
  linie: "Zwei Linien nutzen",
  kiez: "Eine Spur in der kostenlosen Kiezvorschau untersuchen",
  details: "Den Verlauf einer geplanten Verbindung öffnen",
  pass: "Vier verschiedene Stempel im Entdeckerpass erhalten",
  sechs: "Sechs begleitete Fahrten an mindestens drei Tagen",
  fuenf: "Fünf Haltestellen an mindestens drei Reisetagen",
  wochenende: "An drei verschiedenen Wochenenden je eine Fahrt abschließen",
  stamm: "Dieselbe Linie an drei Reisetagen nutzen",
  planung: "An drei Tagen je eine Verbindung planen und deren Verlauf ansehen",
};

export interface Etappe {
  name: string;
  /** Frühester Tag ab Start D (0, 7, 14). */
  abTag: number;
  /** Mindestens so viele verschiedene aktive Tage seit D. */
  minAktiveTage: number;
  /** So viele verschiedene Aufgaben aus der Auswahl. */
  anzahl: number;
  auswahl: Aufgabe[];
  belohnung: string;
  /** Kanonische Gegenstands-IDs (Extras des Kontos). */
  teile: string[];
}
export interface Kollektion {
  /** Stabile Serien-ID (nie wiederverwenden; neue Jahresedition = neue ID). */
  id: string;
  name: string;
  /** Veröffentlichung (erster Tag). */
  ab: string;
  /** Saisonal: Start nur bis vor diesem Tag. */
  startBis: string | null;
  /** Saisonal: persönliches Fenster in Tagen ab Start (Ende D+fenster, exklusiv). */
  fensterTage: number | null;
  modus: "achievement" | "seasonal";
  geschichte: string;
  /** Regelstand: gestartete Serien bleiben an ihrem Stand. */
  regeln: 1;
  etappen: [Etappe, Etappe, Etappe];
}

const E = (name: string, abTag: number, minAktiveTage: number, anzahl: number, auswahl: Aufgabe[], belohnung: string, teile: string[]): Etappe =>
  ({ name, abTag, minAktiveTage, anzahl, auswahl, belohnung, teile });

export const KOLLEKTIONEN: Kollektion[] = [
  { id: "fruehschicht", name: "Entdecker · Frühschicht", ab: "2027-01-01", startBis: null, fensterTage: null, modus: "achievement", geschichte: "Entdeckerpass", regeln: 1, etappen: [
    E("Erste Spur", 0, 1, 2, ["fahrt", "plan", "tafel", "stern", "details"], "Linienmütze", ["hut.linienmuetze"]),
    E("Rund um den Halt", 7, 2, 2, ["weiter", "linie", "rueck", "vergleich", "tafel", "details"], "Weichenjacke und Kupfersträhne", ["oberteil.weichenjacke", "frisur-kupferstraehne"]),
    E("Pass voll", 14, 3, 1, ["pass", "stamm", "wochenende", "planung"], "Bahnsteig Frühschicht", ["kulisse.fruehschicht"]),
  ] },
  { id: "regenlinie", name: "Weltenbummler · Regenlinie", ab: "2027-02-01", startBis: null, fensterTage: null, modus: "achievement", geschichte: "Fiete im Regen", regeln: 1, etappen: [
    E("Pfoten im Regen", 0, 1, 2, ["fahrt", "halte", "plan", "details"], "Regenkappe", ["hut.regenkappe"]),
    E("Unter dem Umhang", 7, 2, 2, ["weiter", "arten", "rueck", "vergleich", "tafel", "details"], "Regenparka und Linienumhang", ["oberteil.regenparka", "umhang.linienumhang"]),
    E("Fiete kommt mit", 14, 3, 1, ["stamm", "fuenf", "wochenende", "planung"], "Fiete und Regenkulisse", ["begleiter.fiete", "kulisse.regenlinie"]),
  ] },
  { id: "nachtzug", name: "Schienenlegende · Nachtzug", ab: "2027-03-01", startBis: null, fensterTage: null, modus: "achievement", geschichte: "Der Bahnhof-Dackel", regeln: 1, etappen: [
    E("Eine Pfotenspur", 0, 1, 2, ["fahrt", "stern", "plan", "details"], "Schirmmütze", ["hut.schirmmuetze"]),
    E("Das Halsband", 7, 2, 2, ["weiter", "ziel", "rueck", "vergleich", "tafel", "details"], "Schaffnermantel", ["oberteil.schaffnermantel"]),
    E("Ein neues Zuhause", 14, 3, 1, ["stamm", "sechs", "wochenende", "planung"], "Bahnhof-Dackel und Kanallichter", ["begleiter.dackel", "kulisse.kanallichter"]),
  ] },
  { id: "osterfahrt", name: "Osterfahrt", ab: "2027-04-01", startBis: "2027-05-01", fensterTage: 45, modus: "seasonal", geschichte: "Sieben Ostereier", regeln: 1, etappen: [
    E("Frühlingserwachen", 0, 1, 2, ["zwei", "halte", "stern", "wechsel", "plan", "details"], "Blütenband", ["hut.bluetenband"]),
    E("Auf Entdeckungsreise", 7, 2, 2, ["weiter", "arten", "ziel", "rueck", "vergleich", "tafel", "details"], "Latzhose", ["oberteil.latzhose"]),
    E("Der Frühling zieht ein", 14, 3, 1, ["sechs", "fuenf", "wochenende", "planung"], "Blütenkulisse", ["kulisse.osterfahrt"]),
  ] },
  { id: "seebrise", name: "Seebrise", ab: "2027-06-01", startBis: "2027-07-01", fensterTage: 45, modus: "seasonal", geschichte: "Ausflug ans Wasser", regeln: 1, etappen: [
    E("Wohin geht’s?", 0, 1, 2, ["fahrt", "tafel", "plan", "stern", "details"], "Strohhut", ["hut.seebrise"]),
    E("Hin und zurück", 7, 2, 2, ["weiter", "ziel", "rueck", "vergleich", "tafel", "details"], "Matrosenshirt", ["oberteil.matrosenshirt"]),
    E("Am Ufer", 14, 3, 1, ["fuenf", "sechs", "wochenende", "planung"], "Seebrise am Wasser", ["kulisse.seebrise"]),
  ] },
  { id: "geisterbahn", name: "Geisterbahn", ab: "2027-10-01", startBis: "2027-11-01", fensterTage: 45, modus: "seasonal", geschichte: "Das Geisterticket", regeln: 1, etappen: [
    E("Die Laterne", 0, 1, 2, ["fahrt", "kiez", "plan", "details"], "Hexenhut", ["hut.geisterbahn"]),
    E("Spuk am Gleis", 7, 2, 2, ["weiter", "linie", "vergleich", "rueck", "tafel", "details"], "Fledermausfrack", ["oberteil.fledermausfrack"]),
    E("Das ganze Ticket", 14, 3, 1, ["stamm", "fuenf", "wochenende", "planung"], "Geisterbahn", ["kulisse.geisterbahn"]),
  ] },
  { id: "winterdorf", name: "Winterdorf", ab: "2027-12-01", startBis: "2028-01-01", fensterTage: 45, modus: "seasonal", geschichte: "Ein Dorf im Schnee", regeln: 1, etappen: [
    E("Erstes Licht", 0, 1, 2, ["fahrt", "stern", "plan", "details"], "Zipfelmütze", ["hut.zipfelmuetze"]),
    E("Am Markt", 7, 2, 2, ["weiter", "arten", "vergleich", "rueck", "tafel", "details"], "Steppjacke", ["oberteil.steppjacke"]),
    E("Fest im Kiez", 14, 3, 1, ["stamm", "sechs", "wochenende", "planung"], "Winterdorf", ["kulisse.winterdorf"]),
  ] },
];
export const kollektion = (id: string) => KOLLEKTIONEN.find((k) => k.id === id) ?? null;
/** Alle Gegenstände aus Kollektionen (für die serverseitige Liste erlaubter Extras). */
export const KOLLEKTION_TEILE: string[] = [...new Set(KOLLEKTIONEN.flatMap((k) => k.etappen.flatMap((e) => e.teile)))];

// ---------- Kalendertage ----------

const fmt = typeof Intl !== "undefined" ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }) : null;
/** Lokaler Kalendertag in Europe/Berlin. */
export const tagBerlin = (d: Date = new Date()) => fmt!.format(d);
const ms = (t: string) => Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1, Number(t.slice(8, 10)));
export const plusTage = (t: string, n: number) => new Date(ms(t) + n * 86_400_000).toISOString().slice(0, 10);
export const tageZwischen = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 86_400_000);
/** Wochenende über den Samstag identifizieren; Sonntag gehört zum Vortag. Werktage: null. */
export function wochenende(t: string): string | null {
  const w = new Date(ms(t)).getUTCDay();
  return w === 6 ? t : w === 0 ? plusTage(t, -1) : null;
}

// ---------- Tagebuch: minimaler Fortschritt je Tag, ohne Standortverlauf ----------

/** Je Kalendertag nur Mengen pseudonymer Schlüssel. Zusammenführen = Vereinigung (Reihenfolge egal, idempotent). */
export interface Tag {
  /** abgeschlossene begleitete Fahrten (Kurz-ID je Reise) */
  f?: string[];
  /** Halte mit bestätigtem Ein-, Um- oder Ausstieg */
  h?: string[];
  /** Ziele (Ausstiegshalt bei Ankunft) */
  z?: string[];
  /** Linien (Bezeichner|Betreiber|Verkehrsmittel) */
  l?: string[];
  /** Verkehrsmittel */
  v?: string[];
  /** Umstieg bei einer bestätigten Fahrt */
  u?: 1;
  /** geplante Strecken (Pseudonym) und ihre Gegenrichtung */
  p?: string[];
  g?: string[];
  /** Verbindung mit Fahrzeugwechsel gefunden */
  w?: 1;
  /** geöffnete Verläufe „Strecke|Abfahrt“ */
  d?: string[];
  /** Tafel geöffnet, Favorit gesetzt/aufgerufen, Kiezspur untersucht */
  t?: 1; s?: 1; k?: 1;
}
export type Tagebuch = Record<string, Tag>;
const MENGEN = ["f", "h", "z", "l", "v", "p", "g", "d"] as const;
const MARKEN = ["u", "w", "t", "s", "k"] as const;
const MAX_JE_TAG = 40;

export function tageVereinen(a: Tagebuch, b: Tagebuch): Tagebuch {
  const r: Tagebuch = { ...a };
  for (const [t, x] of Object.entries(b)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || !x || typeof x !== "object") continue;
    const y: Tag = { ...(r[t] ?? {}) };
    for (const m of MENGEN) {
      const l = Array.isArray(x[m]) ? (x[m] as unknown[]).filter((s): s is string => typeof s === "string" && s.length <= 120) : [];
      if (l.length) y[m] = [...new Set([...(y[m] ?? []), ...l])].slice(0, MAX_JE_TAG);
    }
    for (const m of MARKEN) if (x[m] === 1) y[m] = 1;
    r[t] = y;
  }
  return r;
}

// ---------- Auswertung ----------

export interface KollektionStand {
  /** Start D (lokaler Tag), sobald die erste passende Aktion gezählt hat. */
  start: string | null;
  /** Vergebene Etappen: Tag der Vergabe. */
  vergeben: (string | null)[];
}
export interface Auswertung {
  status: "angekuendigt" | "bereit" | "laeuft" | "fertig" | "pausiert" | "vorbei";
  start: string | null;
  /** Saisonal: letzter spielbarer Tag (einschließlich). */
  letzterTag: string | null;
  /** Index der offenen Etappe (0–2), bei „fertig“ 3. */
  etappe: number;
  /** Ab diesem Tag zählt die offene Etappe. */
  offenAb: string | null;
  /** Frühester Tag, an dem die offene Etappe abgeschlossen werden kann. */
  fruehestens: string | null;
  /** Erfüllte Aufgaben der offenen Etappe. */
  haken: Aufgabe[];
  aktiveTage: number;
  /** Etappe kann vergeben werden: Tag, an dem sie erfüllt war. */
  faellig: { etappe: number; tag: string } | null;
}

const aktiv = (x: Tag | undefined) => Boolean(x && (x.f?.length || x.l?.length || x.p?.length || x.d?.length || x.t || x.s || x.k));
/** Ist der Tag für eine der Aufgaben relevant (Start nur mit passender Aktion aus Etappe 1)? */
function passt(a: Aufgabe, x: Tag): boolean {
  switch (a) {
    case "fahrt": case "zwei": case "weiter": case "ziel": case "sechs": case "wochenende": return Boolean(x.f?.length);
    case "halte": case "fuenf": return Boolean(x.h?.length);
    case "arten": case "linie": case "stamm": return Boolean(x.l?.length);
    case "stern": return Boolean(x.s);
    case "tafel": return Boolean(x.t);
    case "kiez": return Boolean(x.k);
    case "plan": case "rueck": case "wechsel": return Boolean(x.p?.length);
    case "details": case "vergleich": return Boolean(x.d?.length);
    case "planung": return Boolean(x.p?.length && x.d?.length);
    case "pass": return Boolean(x.f?.length || x.p?.length);
  }
}
const menge = (tage: Tag[], k: (typeof MENGEN)[number]) => new Set(tage.flatMap((x) => x[k] ?? []));
const streckenMitVerlauf = (x: Tag) => { const ds = new Set((x.d ?? []).map((s) => s.split("|")[0])); return (x.p ?? []).filter((s) => ds.has(s)); };

/** Entdeckerpass: Halt, Linie, Umstieg, Hin und zurück, weiterer Ausflugstag (Stadtstempel ohne eindeutige Gemeindedaten entfällt). */
export function stempel(tage: [string, Tag][]): string[] {
  const s: string[] = [];
  const xs = tage.map(([, x]) => x);
  if (xs.some((x) => x.h?.length)) s.push("halt");
  if (xs.some((x) => x.l?.length)) s.push("linie");
  if (xs.some((x) => x.u)) s.push("umstieg");
  if (rueckErfuellt(tage, tage)) s.push("rueck");
  if (tage.filter(([, x]) => x.f?.length).length >= 2) s.push("ausflug");
  return s;
}
function rueckErfuellt(fenster: [string, Tag][], verlauf: [string, Tag][]): boolean {
  return fenster.some(([t, x]) => (x.p ?? []).some((p) => verlauf.some(([u, y]) => u <= t && (y.g ?? []).includes(p))));
}

/** Aufgabe erfüllt? Etappe 1/2: nur Tage im Fenster; Finale: Gesamtwerte seit D plus frische Aktion im Fenster. */
export function erfuellt(a: Aufgabe, fenster: [string, Tag][], verlauf: [string, Tag][]): boolean {
  const fx = fenster.map(([, x]) => x);
  const vx = verlauf.map(([, x]) => x);
  const frisch = fenster.some(([, x]) => passt(a, x));
  switch (a) {
    case "fahrt": return menge(fx, "f").size >= 1;
    case "zwei": return menge(fx, "f").size >= 2;
    case "halte": return menge(fx, "h").size >= 2;
    case "ziel": return menge(fx, "z").size >= 2;
    case "arten": return menge(fx, "v").size >= 2;
    case "linie": return menge(fx, "l").size >= 2;
    case "stern": return fx.some((x) => x.s);
    case "tafel": return fx.some((x) => x.t);
    case "kiez": return fx.some((x) => x.k);
    case "plan": return fx.some((x) => x.p?.length);
    case "details": return fx.some((x) => x.d?.length);
    case "wechsel": return fx.some((x) => x.w);
    case "rueck": return rueckErfuellt(fenster, verlauf);
    case "vergleich": {
      const ab = new Map<string, Set<string>>();
      for (const x of fx) for (const d of x.d ?? []) { const [st, z] = d.split("|"); ab.set(st!, (ab.get(st!) ?? new Set()).add(z ?? "")); }
      return [...ab.values()].some((m) => m.size >= 2);
    }
    case "weiter": {
      const reisetage = verlauf.filter(([, x]) => x.f?.length).map(([t]) => t);
      return fenster.some(([t, x]) => x.f?.length && reisetage.some((u) => u !== t));
    }
    case "sechs": return frisch && menge(vx, "f").size >= 6 && verlauf.filter(([, x]) => x.f?.length).length >= 3;
    case "fuenf": return frisch && menge(vx, "h").size >= 5 && verlauf.filter(([, x]) => x.h?.length).length >= 3;
    case "wochenende": {
      const we = new Set(verlauf.filter(([t, x]) => x.f?.length && wochenende(t)).map(([t]) => wochenende(t)));
      return we.size >= 3 && fenster.some(([t, x]) => x.f?.length && wochenende(t));
    }
    case "stamm": {
      const tageJeLinie = new Map<string, Set<string>>();
      for (const [t, x] of verlauf) for (const l of x.l ?? []) tageJeLinie.set(l, (tageJeLinie.get(l) ?? new Set()).add(t));
      return [...tageJeLinie.entries()].some(([l, ts]) => ts.size >= 3 && fenster.some(([, x]) => x.l?.includes(l)));
    }
    case "planung": {
      const tage = verlauf.filter(([, x]) => streckenMitVerlauf(x).length).map(([t]) => t);
      return tage.length >= 3 && fenster.some(([, x]) => streckenMitVerlauf(x).length > 0);
    }
    case "pass": return frisch && stempel(verlauf).length >= 4;
  }
}

/**
 * Stand einer Kollektion berechnen. `stand` enthält Start und Vergabetage (vom Gerät bzw. Konto),
 * `buch` die Aktionen. Belohnungen werden nie zurückgenommen; die Auswertung bestimmt nur die nächste fällige Etappe.
 */
export function auswerten(k: Kollektion, buch: Tagebuch, stand: KollektionStand, heute: string): Auswertung {
  const leer = { start: null, letzterTag: null, etappe: 0, offenAb: null, fruehestens: null, haken: [] as Aufgabe[], aktiveTage: 0, faellig: null };
  if (heute < k.ab) return { ...leer, status: "angekuendigt" };
  const alle = Object.entries(buch).filter(([t]) => t >= k.ab && t <= heute).sort(([a], [b]) => (a < b ? -1 : 1));
  let start = stand.start;
  if (!start) {
    const e1 = k.etappen[0];
    const erster = alle.find(([t, x]) => (!k.startBis || t < k.startBis) && e1.auswahl.some((a) => passt(a, x)));
    start = erster?.[0] ?? null;
  }
  if (!start) return { ...leer, status: k.startBis && heute >= k.startBis ? "vorbei" : "bereit" };
  const ende = k.fensterTage ? plusTage(start, k.fensterTage) : null; // exklusiv
  const letzterTag = ende ? plusTage(ende, -1) : null;
  const vergeben = [0, 1, 2].map((i) => stand.vergeben[i] ?? null);
  const etappe = vergeben.findIndex((v) => !v);
  if (etappe < 0) return { ...leer, status: "fertig", start, letzterTag, etappe: 3 };
  const e = k.etappen[etappe]!;
  const offenAb = etappe === 0 ? start : [plusTage(start, e.abTag), plusTage(vergeben[etappe - 1]!, 1)].sort().at(-1)!;
  const bis = ende && heute >= ende ? letzterTag! : heute;
  const verlaufBis = (x: string) => alle.filter(([t]) => t >= start! && t <= x);
  const auswertenBis = (x: string) => {
    const verlauf = verlaufBis(x);
    const fenster = verlauf.filter(([t]) => t >= offenAb);
    const haken = e.auswahl.filter((a) => erfuellt(a, fenster, verlauf));
    const aktiveTage = verlauf.filter(([, y]) => aktiv(y)).length;
    return { haken, aktiveTage, ok: haken.length >= e.anzahl && aktiveTage >= e.minAktiveTage };
  };
  // frühester erfüllter Tag im Fenster (deterministisch, auch bei spät eintreffenden Ereignissen)
  let faellig: Auswertung["faellig"] = null;
  if (offenAb <= bis) for (const [t] of alle.filter(([t]) => t >= offenAb && t <= bis)) if (auswertenBis(t).ok) { faellig = { etappe, tag: t }; break; }
  const jetzt = auswertenBis(bis);
  const fruehestens = [offenAb, plusTage(start, e.minAktiveTage - 1)].sort().at(-1)!;
  const pausiert = Boolean(ende && heute >= ende && !faellig);
  return { status: pausiert ? "pausiert" : "laeuft", start, letzterTag, etappe, offenAb, fruehestens, haken: jetzt.haken, aktiveTage: jetzt.aktiveTage, faellig };
}

/** Erfüllte Aufgaben einer bereits vergebenen Etappe (Anzeige der Haken), ausgewertet bis zu ihrem Vergabetag. */
export function etappeHaken(k: Kollektion, buch: Tagebuch, stand: KollektionStand, i: number): Aufgabe[] {
  const start = stand.start, tag = stand.vergeben[i];
  if (!start || !tag) return [];
  const e = k.etappen[i]!;
  const offenAb = i === 0 ? start : [plusTage(start, e.abTag), plusTage(stand.vergeben[i - 1] ?? start, 1)].sort().at(-1)!;
  const verlauf = Object.entries(buch).filter(([t]) => t >= start && t <= tag).sort(([a], [b]) => (a < b ? -1 : 1));
  const fenster = verlauf.filter(([t]) => t >= offenAb);
  return e.auswahl.filter((a) => erfuellt(a, fenster, verlauf));
}

/** Serverseitige Prüfung einer Vergabe: Zeitregeln, Reihenfolge und Fenster (die Aufgaben selbst wertet die App aus). */
export function vergabePruefen(k: Kollektion, etappe: number, start: string, tag: string, vorher: { start: string; tag: string } | null, heute: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(tag)) return "Datum ungültig";
  if (etappe < 0 || etappe > 2) return "Etappe ungültig";
  if (start < k.ab || tag > heute || tag < start) return "Zeitraum ungültig";
  if (k.startBis && start >= k.startBis) return "Startfenster vorbei";
  if (k.fensterTage && tag >= plusTage(start, k.fensterTage)) return "Persönliches Saisonfenster vorbei";
  const e = k.etappen[etappe]!;
  if (tag < plusTage(start, e.abTag)) return "Etappe noch nicht offen";
  if (etappe > 0) {
    if (!vorher) return "Vorige Etappe fehlt";
    if (vorher.start !== start) return "Start passt nicht";
    if (tag <= vorher.tag) return "Frühestens am Tag nach der vorigen Etappe";
  }
  return null;
}
