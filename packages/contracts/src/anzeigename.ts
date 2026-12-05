/**
 * Anzeigename für Halte (Entscheidung 0014). Der Deutschlandfahrplan enthält Flix-Halte mit englischen Namen,
 * z. B. „Leipzig Central Station (FlixTrain)“ oder „Anklam central bus station“. Nur eindeutige Muster werden
 * übersetzt; alles andere (auch „Amsterdam Central Station“, „… (Bus)“) bleibt unverändert.
 * Haltschlüssel und Abfragen nutzen weiter den Originalnamen.
 */
export function anzeigeName(name: string): string {
  let n = name.trim();
  const flixZug = /\s*\(FlixTrain\)\s*$/i.test(n);
  n = n.replace(/\s*\((FlixTrain|FlixBus)\)\s*$/i, "");
  if (flixZug) n = n.replace(/\s+(central\s+)?(train\s+)?station$/i, (m) => (/central/i.test(m) ? " Hbf" : ""));
  n = n
    .replace(/\s+central bus station$/i, " ZOB")
    .replace(/\s+\(central bus station\)$/i, " ZOB")
    .replace(/\s+central train station$/i, " Hbf")
    .replace(/\s+train station$/i, " Bahnhof");
  return n || name;
}
