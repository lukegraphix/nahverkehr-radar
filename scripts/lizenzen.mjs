// Erzeugt THIRD_PARTY_NOTICES.md aus den installierten Laufzeit-Abhängigkeiten (ohne devDependencies).
//   scripts/node.sh node scripts/lizenzen.mjs
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";

const baum = JSON.parse(execSync("npm ls --omit=dev --all --json", { encoding: "utf8", maxBuffer: 64 << 20 }));
const pakete = new Map();
(function gehe(deps) {
  for (const [name, d] of Object.entries(deps ?? {})) {
    if (!d.version || name.startsWith("@radar/")) { gehe(d.dependencies); continue; }
    const key = `${name}@${d.version}`;
    if (!pakete.has(key)) pakete.set(key, { name, version: d.version, pfad: d.path });
    gehe(d.dependencies);
  }
})(baum.dependencies);

const zeilen = [];
for (const p of [...pakete.values()].sort((a, b) => a.name.localeCompare(b.name))) {
  const dir = p.pfad && existsSync(p.pfad) ? p.pfad : path.join("node_modules", p.name);
  let pj = {};
  try { pj = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")); } catch {}
  const lizenz = typeof pj.license === "string" ? pj.license : (pj.license?.type ?? (pj.licenses ?? []).map((l) => l.type).join(" OR ")) || "unbekannt";
  const repo = typeof pj.repository === "string" ? pj.repository : pj.repository?.url ?? pj.homepage ?? "";
  const datei = existsSync(dir) ? readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f)) : undefined;
  zeilen.push({ ...p, lizenz, repo: repo.replace(/^git\+/, "").replace(/\.git$/, ""), datei: datei ?? null });
}
const zaehl = {};
for (const z of zeilen) zaehl[z.lizenz] = (zaehl[z.lizenz] ?? 0) + 1;
const out = [
  "# Drittkomponenten (Laufzeit)",
  "",
  "Automatisch erzeugt mit `scripts/node.sh node scripts/lizenzen.mjs` aus den installierten Laufzeit-Abhängigkeiten (npm, ohne Entwicklungswerkzeuge). Lizenztexte liegen im jeweiligen Paket (Spalte „Datei“) bzw. im verlinkten Repository. Daten, Karten, Router (MOTIS) und Schriften: [docs/quellen-und-lizenzen.md](docs/quellen-und-lizenzen.md).",
  "",
  "Übersicht: " + Object.entries(zaehl).sort((a, b) => b[1] - a[1]).map(([l, n]) => `${l} (${n})`).join(", "),
  "",
  "| Paket | Version | Lizenz | Datei | Quelle |",
  "|---|---|---|---|---|",
  ...zeilen.map((z) => `| ${z.name} | ${z.version} | ${z.lizenz} | ${z.datei ?? "–"} | ${z.repo ? `<${z.repo.replace(/^git:\/\//, "https://").replace(/^ssh:\/\/git@/, "https://")}>` : "–"} |`),
  "",
];
writeFileSync("THIRD_PARTY_NOTICES.md", out.join("\n"));
console.log(`${zeilen.length} Pakete, ${JSON.stringify(zaehl)}`);
