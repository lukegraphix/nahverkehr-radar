/**
 * Auslieferung der Web-App sowie Kacheln und Schriften aus dem internen Router.
 * Kachelpfade verraten Kartenausschnitte: diese Routen loggen nichts.
 */
import http from "node:http";
import path from "node:path";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance, FastifyReply } from "fastify";

function durchreichen(routerBasis: string, pfad: string, reply: FastifyReply, cache: string): Promise<void> {
  const ziel = new URL(pfad, routerBasis);
  return new Promise((ok) => {
    const req = http.get(ziel, { headers: { "accept-encoding": "gzip" }, timeout: 8000 }, (res) => {
      const status = res.statusCode ?? 502;
      reply.code(status === 200 ? 200 : status === 404 ? 404 : 502);
      for (const h of ["content-type", "content-encoding", "content-length"]) {
        const v = res.headers[h];
        if (v) reply.header(h, v);
      }
      reply.header("cache-control", status === 200 ? cache : "no-store");
      reply.header("access-control-allow-origin", null as unknown as string);
      void reply.send(res);
      ok();
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", () => { if (!reply.sent) void reply.code(502).header("cache-control", "no-store").send(); ok(); });
  });
}

export async function statischRegistrieren(app: FastifyInstance, opts: { routerBasis: string; webDist: string | null }): Promise<void> {
  app.get<{ Params: { z: string; x: string; y: string } }>("/tiles/:z/:x/:y", { logLevel: "silent" }, async (req, reply) => {
    const { z, x, y } = req.params;
    if (!/^\d{1,2}$/.test(z) || !/^\d{1,7}$/.test(x) || !/^\d{1,7}\.mvt$/.test(y)) return reply.code(400).send();
    await durchreichen(opts.routerBasis, `/tiles/${z}/${x}/${y}`, reply, "public, max-age=86400");
    return reply;
  });
  app.get<{ Params: { font: string; range: string } }>("/glyphs/:font/:range", { logLevel: "silent" }, async (req, reply) => {
    const { font, range } = req.params;
    if (!/^Noto Sans (Regular|Bold)$/.test(font) || !/^\d{1,5}-\d{1,5}\.pbf$/.test(range)) return reply.code(404).send();
    await durchreichen(opts.routerBasis, `/glyphs/${encodeURIComponent(font)}/${range}`, reply, "public, max-age=604800, immutable");
    return reply;
  });

  // Notausgang: löscht für diese Seite Zwischenspeicher, Service Worker und lokale Daten im Browser
  // (Clear-Site-Data, von Firefox, Chromium und Safari unterstützt). Für Fälle, in denen ein alter Service Worker
  // die App nicht mehr starten lässt. Mit dem Konto gesicherte Daten bleiben im Konto.
  app.get("/zuruecksetzen", async (_req, reply) => {
    reply.header("clear-site-data", '"cache", "storage"').header("cache-control", "no-store").type("text/html; charset=utf-8");
    return `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nahverkehr-Radar zurückgesetzt</title>
<body style="font:16px system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem;color:#0f172a"><h1 style="font-size:1.3rem">Nahverkehr-Radar zurückgesetzt</h1>
<p>Zwischenspeicher und App-Daten dieses Browsers für diese Seite sind gelöscht. Mit dem Konto gesicherte Fahrten und Fortschritte bleiben im Konto.</p>
<p><a href="/" style="display:inline-block;padding:.6rem 1rem;border-radius:10px;background:#2563eb;color:#fff;text-decoration:none">App neu öffnen</a></p></body></html>`;
  });

  if (opts.webDist) {
    const root = path.resolve(opts.webDist);
    app.get("/installieren", async (_req, reply) => reply.redirect("/installieren/"));
    app.get("/roadmap", async (_req, reply) => reply.redirect("/roadmap/"));
    // Versionierte Bundles: ein Jahr; alles andere (index.html, sw.js, manifest): immer neu prüfen.
    await app.register(fastifyStatic, { root: path.join(root, "assets"), prefix: "/assets/", maxAge: "365d", immutable: true, decorateReply: false });
    await app.register(fastifyStatic, { root, prefix: "/", maxAge: 0, allowedPath: (p) => !p.startsWith("/assets/") });
  }
}
