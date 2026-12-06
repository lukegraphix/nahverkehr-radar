/**
 * Wortfilter für alle freien Texte (0039): Grund einer Meldung, Spitznamen, Kiez-Namen, Antworten.
 * Gleiche Liste in App (sofortige Rückmeldung) und Server (verbindlich). Der Text wird vor dem Vergleich
 * vereinheitlicht: Kleinschreibung, Umlaute, Ziffern-/Zeichenersatz (f1ck, a$$), Trennzeichen zwischen
 * Einzelbuchstaben (f.i.c.k) und gedehnte Buchstaben (fiiick).
 *
 * Bewusst nicht in der Liste: harmlose Alltagswörter („blöd“, „mist“) und bloße Zahlen (Linie 88).
 * Die Liste ist nie vollständig – Meldungen bleiben zusätzlich moderierbar.
 */

/** Wortanfänge: treffen nur am Anfang eines Worts (vermeidet Treffer mitten in harmlosen Wörtern). */
const ANFANG = [
  // Beleidigungen
  "arsch", "fick", "fotz", "wichs", "hure", "nutte", "schlampe", "bastard", "penner", "idiot", "vollidiot", "trottel",
  "depp", "spast ", "spasti ", "spacko", "mongo ", "behindi", "missgeburt", "drecksau", "dreckssau", "sau ", "schwein ", "kotzbrocken",
  "pisser", "pissnelke", "hackfresse", "huso", "hurensohn", "wixer", "wixxer", "schwanzlutsch",
  "scheiss", "scheis ", "kacke", "verpiss",
  // abwertende Begriffe für Gruppen
  "nazi", "neonazi", "neger", "kanake", "kanacke", "zigeuner", "schwuchtel", "transe ", "judensau", "kameltreiber", "polacke", "fidschi",
  // englisch, häufig
  "fuck", "shit", "bitch", "cunt", "asshole", "nigg", "faggot", "retard",
  // anzüglich / sexuell (0041) – deutsch
  "penis", "vagina", "muschi", "pimmel", "schwanz ", "schwaenz", "pussy", "titten", "tittchen", "moepse", "brueste ", "busen ", "arschbacken",
  "bumsen", "bums ", "poppen", "voegeln", "vogeln", "rammeln", "blasen ", "lutsch", "wichs", "sperma", "orgasm", "erektion", "steifer ", "latte ",
  "porno", "porn", "sexy", "sex ", "nackt", "nacktbild", "nudes", "dildo", "vibrator", "kondom", "puff ", "bordell", "stripper", "nutt", "hure",
  "geil auf", "notgeil", "spermien", "eier lecken", "lecken ",
  // anzüglich / sexuell – englisch
  "dick ", "dicks", "cock", "boob", "tits", "titty", "nude", "naked", "horny", "blowjob", "handjob", "cum ", "cumm", "jerk off", "wank", "slut", "whore", "milf", "anal ", "dildo",
  // Abkürzungen (deutsch/englisch)
  "wtf", "stfu", "gtfo", "fml", "omfg", "fck", "fcking", "fuk", "fking", "mf ", "mfs ", "kys", "hdf", "hdgdl ", "hs ", "lmfao", "nsfw", "dafuq", "biatch", "b1tch",
  "v*gina", "p*nis",
];
/** Wendungen und Teilwörter, die überall im Text gelten (auch in Zusammensetzungen). */
const UEBERALL = [
  "hurensohn", "arschloch", "wichser", "fotze", "missgeburt", "drecksfotze", "schwanzlutscher", "motherfucker",
  // strafbare Parolen (u. a. § 86a StGB) und Gewaltandrohung
  "siegheil", "heilhitler", "sieg heil", "heil hitler", "juden raus", "judenraus", "auslaender raus", "auslaenderraus",
  "ichbringdichum", "ich bring dich um", "bring dich um", "umbringen", "abstechen", "vergasen", "aufhaengen",
  "abknallen", "totschlagen",
  // anzüglich, auch in Zusammensetzungen (0041)
  "penis", "vagina", "pimmel", "titten", "muschi", "porno", "blowjob", "handjob", "motherfuck", "fickt", "gefickt", "wichser", "vollpfosten",
  "halt die fresse", "haltdiefresse", "halts maul", "haltsmaul", "fresse halten", "verpiss dich", "kill yourself", "killyourself",
];

const ERSATZ: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "€": "e", "!": "i", "|": "i" };

/** Vereinheitlicht einen Text für den Vergleich. */
export function filterNormal(text: string): string {
  let t = text.normalize("NFC").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFKD").replace(/[̀-ͯ​-‍﻿]/g, "")
    .replace(/[0134578@$€!|]/g, (z) => ERSATZ[z] ?? z);
  // Einzelbuchstaben mit Trennzeichen zusammenziehen: „f.i.c.k“, „f i c k“ -> „fick“
  t = t.replace(/\b(?:[a-z][\s._*\-+~]+){2,}[a-z]\b/g, (m) => m.replace(/[^a-z]/g, ""));
  // Trennzeichen mitten im Wort entfernen: „ar-sch“ -> „arsch“
  t = t.replace(/([a-z])[*._\-+~]+([a-z])/g, "$1$2");
  return ` ${t.replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim()} `;
}
/** Gleiche Buchstaben hintereinander zu einem: „fiiiick“ = „fick“, „scheisse“ = „scheise“ (beide Seiten gleich behandelt). */
const einfach = (s: string) => s.replace(/([a-z])\1+/g, "$1");

/** Prüft einen freien Text. Liefert eine freundliche Begründung (ohne das Wort zu wiederholen) oder null. */
export function textPruefen(text: string | null | undefined): string | null {
  if (!text) return null;
  const n = einfach(filterNormal(text));
  const ohneLeer = n.replace(/ /g, "");
  const gefunden =
    ANFANG.some((w) => n.includes(` ${einfach(w)}`)) ||
    UEBERALL.some((w) => (w.includes(" ") ? n.includes(` ${einfach(w)}`) : ohneLeer.includes(einfach(w))));
  return gefunden ? "Bitte freundlich bleiben – der Text enthält ein Wort, das hier nicht erlaubt ist." : null;
}
