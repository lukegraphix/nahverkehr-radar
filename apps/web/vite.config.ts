import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

// Öffentliche Version: einzige Quelle ist "version" in der package.json im Projektwurzelverzeichnis.
// Revision (für den Quellcode-Link, AGPL-3.0 § 13): RADAR_REVISION oder SOURCE_COMMIT (z. B. von Coolify), sonst Git,
// sonst leer – ein Build aus dem Release-ZIP ohne .git verlinkt dann den Tag v<version>.
const wurzel = new URL("../../", import.meta.url);
const VERSION = (JSON.parse(readFileSync(new URL("package.json", wurzel), "utf8")) as { version: string }).version;
function revision(): string {
  const aus = (process.env.RADAR_REVISION || process.env.SOURCE_COMMIT || "").trim();
  const wert = aus || (() => {
    try { return execFileSync("git", ["rev-parse", "HEAD"], { cwd: wurzel, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return ""; }
  })();
  return /^[0-9a-f]{7,64}$/i.test(wert) ? wert.toLowerCase() : "";
}

// Im Betrieb liefert die API die gebaute App, Kacheln und Schriften vom selben Ursprung aus.
// Zweiter Einstieg /installieren/ und Seite /roadmap/: ohne Schrägstrich lieferte der Entwicklungsserver die Karte – wie in Fastify weiterleiten.
const installierenWeiterleiten: Plugin = {
  name: "installieren-weiterleiten",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const [pfad, query] = (req.url ?? "").split("?");
      if (pfad === "/roadmap/") { req.url = "/roadmap/index.html"; return next(); } // statische Seite aus public/
      if (pfad !== "/installieren" && pfad !== "/roadmap") return next();
      res.statusCode = 301;
      res.setHeader("location", `${pfad}/${query ? `?${query}` : ""}`);
      res.end();
    });
  },
};

export default defineConfig({
  plugins: [react(), installierenWeiterleiten],
  define: { __APP_VERSION__: JSON.stringify(VERSION), __APP_REVISION__: JSON.stringify(revision()) },
  worker: { format: "es" },
  build: {
    rolldownOptions: { input: { index: "index.html", installieren: "installieren/index.html" } },
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  server: {
    port: 4300,
    proxy: { "/api": "http://127.0.0.1:4310", "/tiles": "http://127.0.0.1:4310", "/glyphs": "http://127.0.0.1:4310" },
  },
});
