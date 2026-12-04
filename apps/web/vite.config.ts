import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Im Betrieb liefert die API die gebaute App, Kacheln und Schriften vom selben Ursprung aus.
export default defineConfig({
  plugins: [react()],
  worker: { format: "es" },
  build: { outDir: "dist", sourcemap: false, chunkSizeWarningLimit: 1500 },
  server: {
    port: 4300,
    proxy: { "/api": "http://127.0.0.1:4310", "/tiles": "http://127.0.0.1:4310", "/glyphs": "http://127.0.0.1:4310" },
  },
});
