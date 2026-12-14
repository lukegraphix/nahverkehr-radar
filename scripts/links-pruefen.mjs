// Prüft relative Links in allen Markdown-Dateien (ohne Netzwerk): Ziel-Datei bzw. -Ordner muss existieren.
// Externe Links (http/https/mailto) und reine Anker werden nicht geprüft. Aufruf: node scripts/links-pruefen.mjs
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const wurzel = new URL("..", import.meta.url).pathname;
const md = [];
(function suchen(ordner) {
  for (const n of readdirSync(ordner)) {
    // Versteckte Ordner (lokale Werkzeug- und Betreiberdateien) außer .github nicht prüfen; tote Verknüpfungen überspringen.
    if (n === "node_modules" || n === ".git" || n === "dist" || (n.startsWith(".") && n !== ".github")) continue;
    const p = join(ordner, n);
    if (!existsSync(p)) continue;
    if (statSync(p).isDirectory()) suchen(p); else if (n.endsWith(".md")) md.push(p);
  }
})(wurzel);
const kaputt = [];
for (const datei of md) {
  const text = readFileSync(datei, "utf8").replace(/```[\s\S]*?```/g, "");
  for (const [, ziel] of text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    if (/^(https?:|mailto:|#)/.test(ziel)) continue;
    const pfad = decodeURIComponent(ziel.split("#")[0]);
    if (pfad && !existsSync(join(dirname(datei), pfad))) kaputt.push(`${relative(wurzel, datei)} → ${ziel}`);
  }
}
if (kaputt.length) { console.log(`Kaputte relative Links (${kaputt.length}):\n${kaputt.join("\n")}`); process.exit(1); }
console.log(`Links: ${md.length} Markdown-Dateien geprüft, alle relativen Links in Ordnung`);
