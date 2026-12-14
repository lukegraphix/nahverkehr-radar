/**
 * Öffentliche Version und Quellcode-Revision dieses Builds (beim Build aus der package.json im Projektwurzelverzeichnis
 * bzw. RADAR_REVISION/SOURCE_COMMIT übernommen, siehe vite.config.ts) und die daraus abgeleiteten Projektlinks.
 */
declare const __APP_VERSION__: string | undefined;
declare const __APP_REVISION__: string | undefined;

export const APP_VERSION: string = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0-dev";
export const APP_REVISION: string = typeof __APP_REVISION__ === "string" ? __APP_REVISION__ : "";

export interface ProjektLinks { quellcode: string; neu: string | null; selbstHosten: string | null; fehler: string | null; vorschlag: string | null }

/**
 * Links zur laufenden Version. `repo` ist die Quellcode-Adresse der Instanz (QUELLCODE_URL, Standard: Projekt-Repository).
 * Nur bei einer Repository-Adresse der Form https://<host>/<besitzer>/<projekt> werden Versions-, Anleitungs- und
 * Issue-Links abgeleitet; jede andere Adresse (z. B. ein Archiv) wird unverändert als Quellcode-Link verwendet.
 */
export function projektLinks(repo: string, version = APP_VERSION, revision = APP_REVISION): ProjektLinks {
  let u: URL;
  try { u = new URL(repo); } catch { return { quellcode: repo, neu: null, selbstHosten: null, fehler: null, vorschlag: null }; }
  const teile = u.pathname.split("/").filter(Boolean).map((x, i, a) => (i === a.length - 1 ? x.replace(/\.git$/, "") : x));
  const archiv = /\.(zip|tar|gz|tgz|bz2|xz|7z)$/i.test(teile.at(-1) ?? "");
  if (u.protocol !== "https:" || teile.length !== 2 || archiv || u.search || u.hash) return { quellcode: repo, neu: null, selbstHosten: null, fehler: null, vorschlag: null };
  const basis = `${u.origin}/${teile.join("/")}`;
  const ref = revision || `v${version}`;
  return {
    quellcode: `${basis}/tree/${ref}`,
    neu: `${basis}/blob/${ref}/CHANGELOG.md`,
    selbstHosten: `${basis}/blob/${ref}/docs/installation.md`,
    fehler: `${basis}/issues/new?template=fehler.yml`,
    vorschlag: `${basis}/issues/new?template=verbesserung.yml`,
  };
}
