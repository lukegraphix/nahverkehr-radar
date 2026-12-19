import type { Wegpunkt, BoardAntwort, FahrtDetail, FahrzeugeAntwort, Fehlerantwort, NearbyAntwort, OrteAntwort, Reise, ReiseAntwort, ReiseSuche, StatusAntwort, Verkehrsmittel } from "@radar/contracts";

export class ApiFehler extends Error {
  constructor(readonly antwort: Fehlerantwort | null, readonly status: number) {
    super(antwort?.fehler ?? `HTTP ${status}`);
  }
}

async function hole<T>(pfad: string, signal?: AbortSignal, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(pfad, { signal, ...init, headers: { Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}) } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiFehler({ fehler: "Keine Verbindung zum Server", code: "quelle_ausgefallen" }, 0);
  }
  const body = (await r.json().catch(() => null)) as T | Fehlerantwort | null;
  if (r.status === 401 && (body as Fehlerantwort | null)?.code === "anmeldung_noetig") window.dispatchEvent(new Event("radar:anmeldung"));
  if (!r.ok) throw new ApiFehler(body as Fehlerantwort | null, r.status);
  return body as T;
}

/** Auf ~100 m gerundet, bevor die Position das Gerät verlässt (docs/architektur.md). */
export function runde(lat: number, lon: number): [number, number] {
  return [Math.round(lat * 1000) / 1000, Math.round(lon * 1000) / 1000];
}

export function nearby(lat: number, lon: number, radius: number, minuten: number, vm: Verkehrsmittel[], signal?: AbortSignal) {
  const [rl, ro] = runde(lat, lon);
  const q = new URLSearchParams({ lat: String(rl), lon: String(ro), radius: String(radius), minuten: String(minuten) });
  if (vm.length) q.set("vm", vm.join(","));
  return hole<NearbyAntwort>(`/api/nearby?${q}`, signal);
}

/** Haltauswahl mit Präfix „fav:“ = stabiler Halt-Schlüssel eines Favoriten (die Feed-ID wechselt mit dem Fahrplan). */
export const FAVORIT_PREFIX = "fav:";
export const board = (haltId: string, signal?: AbortSignal) => hole<BoardAntwort>(haltId.startsWith(FAVORIT_PREFIX)
  ? `/api/board?schluessel=${encodeURIComponent(haltId.slice(FAVORIT_PREFIX.length))}`
  : `/api/board?halt=${encodeURIComponent(haltId)}`, signal);
export const fahrt = (id: string, signal?: AbortSignal) => hole<FahrtDetail>(`/api/trips/${encodeURIComponent(id)}`, signal);
export const status = () => hole<StatusAntwort>("/api/status");

export function orte(q: string, bias: { lat: number; lon: number } | null, signal?: AbortSignal) {
  const p = new URLSearchParams({ q });
  if (bias) { const [la, lo] = runde(bias.lat, bias.lon); p.set("lat", String(la)); p.set("lon", String(lo)); }
  return hole<OrteAntwort>(`/api/orte?${p}`, signal);
}

/** Start und Ziel gehen nur im Body an den Server (docs/architektur.md). */
export const reisen = (suche: ReiseSuche, signal?: AbortSignal) =>
  hole<ReiseAntwort>("/api/reisen/suche", signal, { method: "POST", body: JSON.stringify(suche) });

export function fahrzeuge(bbox: [number, number, number, number], zoom: number, signal?: AbortSignal) {
  return hole<FahrzeugeAntwort>(`/api/fahrzeuge?bbox=${bbox.map((x) => x.toFixed(3)).join(",")}&zoom=${Math.floor(zoom)}`, signal);
}

/** Genaue Position nur im Body an den eigenen Router (geroutete Gehzeit), nie in der URL. */
/** Echter Fußweg zum Einstieg mit Verlauf + Gehzeiten zu Alternativ-Halten. */
export const gehwegHolen = (von: { lat: number; lon: number }, nach: { lat: number; lon: number }, vergleich: { lat: number; lon: number }[], signal?: AbortSignal) =>
  hole<{ weg: { gehMin: number; distanzM: number; polyline: string; praezision: number } | null; vergleich: (number | null)[] }>("/api/gehweg", signal, { method: "POST", body: JSON.stringify({ von, nach, ...(vergleich.length ? { vergleich } : {}) }) });
export const fusswege = (von: { lat: number; lon: number }, halte: string[], signal?: AbortSignal) =>
  hole<{ wege: { haltId: string; gehMin: number | null }[] }>("/api/fusswege", signal, { method: "POST", body: JSON.stringify({ von, halte }) });

export const pushSchluessel = () => hole<{ aktiv: boolean; schluessel: string | null }>("/api/push/schluessel");

export interface WacheAntwort {
  id: string; status: "geplant" | "versendet" | "abgebrochen" | "fehlgeschlagen" | "verpasst";
  alarmUm: string; sofort: boolean; versendetUm: string | null; fehler: string | null; abfahrt: string; gehMin: number; token?: string;
}
export const wacheAnlegen = (b: unknown) => hole<WacheAntwort>("/api/wachen", undefined, { method: "POST", body: JSON.stringify(b) });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
export async function wacheLesen(id: string, token: string): Promise<WacheAntwort> {
  const r = await fetch(`/api/wachen/${id}`, { headers: auth(token) });
  if (!r.ok) throw new ApiFehler(null, r.status);
  return r.json() as Promise<WacheAntwort>;
}
export async function wacheGehzeit(id: string, token: string, gehMin: number): Promise<WacheAntwort> {
  const r = await fetch(`/api/wachen/${id}`, { method: "PATCH", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify({ gehMin }) });
  if (!r.ok) throw new ApiFehler(null, r.status);
  return r.json() as Promise<WacheAntwort>;
}
export async function wacheLoeschen(id: string, token: string): Promise<void> {
  await fetch(`/api/wachen/${id}`, { method: "DELETE", headers: auth(token) });
}

export async function wacheLive(id: string, token: string, aktiv: boolean, schritte: { zeit: string; titel: string; text: string }[]): Promise<void> {
  const r = await fetch(`/api/wachen/${id}/live`, { method: "PUT", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify({ aktiv, schritte }) });
  if (!r.ok) throw new ApiFehler(null, r.status);
}

/** „Diese Fahrt nehmen“: Ausstieg auf der Fahrt oder beliebiges Ziel (bester Ausstieg wird gesucht). */
export const mitFahrt = (b: { fahrtId: string; einstiegHaltId?: string; ausstiegHaltId?: string; nach?: Wegpunkt; umstiegsreserveMin?: number }) =>
  hole<ReiseAntwort>("/api/reisen/mit-fahrt", undefined, { method: "POST", body: JSON.stringify(b) });

// ---- Konto, Einladung, Meldungen, Moderation ----
export type Rolle = "nutzer" | "moderator" | "admin" | "betreiber";
export interface KontoStatus { angemeldet: boolean; zugang: "invite" | "offen"; registrierungFrei?: boolean; mailBereit: boolean; konto: { email: string; rolle: Rolle; betreiberName?: string | null } | null }
export type MeldeKategorie = "wartezeit" | "abweichung" | "ausfall_anzeige" | "halt_entfaellt" | "umleitung" | "ueberfuellung" | "puenktlich";
export interface MeldungsGruppe {
  kategorie: MeldeKategorie; text: string; personen: number; minutenMedian: number | null; letzteUm: string;
  zustimmung: number; widerspruch: number; bewertung: "unbestaetigt" | "mehrfach_gemeldet" | "umstritten";
  meldungIds: string[]; eigene: boolean; eigeneStimme: -1 | 0 | 1;
  antworten: { absender: string; text: string; um: string }[];
  /** Kommentare – nur eigene und die von Freunden. */
  kommentare?: { von: string; text: string; um: string }[];
}
export interface ModerationsEintrag { id: string; kategorie: string; linie: string; haltName: string; minuten: number | null; grund: string | null; status: string; beobachtetUm: string; autor: string; stimmen: string }
const post = <T,>(pfad: string, body: unknown, method = "POST") => hole<T>(pfad, undefined, { method, body: JSON.stringify(body) });
export const kontoStatus = (signal?: AbortSignal) => hole<KontoStatus>("/api/auth/ich", signal);
export const linkAnfordern = (email: string, einladung?: string | null) => post<{ hinweis: string }>("/api/auth/link", { email, ...(einladung ? { einladung } : {}) });
export const linkEinloesen = (token: string) => post<{ angemeldet: true; konto: { email: string; rolle: Rolle } }>("/api/auth/einloesen", { token });
export const codeEinloesen = (email: string, code: string) => post<{ angemeldet: true; konto: { email: string; rolle: Rolle } }>("/api/auth/code", { email, code });
/** laufende Begleitung – Reise mit DB-Prognosen, Umstiegen, Störungen und Ausfällen nachführen. */
export const reiseLive = (reise: Reise) => post<{ reise: Reise; aktualisiert: boolean }>("/api/reisen/live", { reise });
export const abmelden = () => post<{ angemeldet: false }>("/api/auth/abmelden", {});
export const kontoLoeschen = () => hole<{ geloescht: true }>("/api/konto", undefined, { method: "DELETE" });
export const einladungErstellen = (b: { email?: string; tage?: number; maxNutzungen?: number }) => post<{ code: string; link: string | null }>("/api/einladungen", b);
export const meldungenLesen = (q: { fahrtId?: string; haltId?: string }, signal?: AbortSignal) =>
  hole<{ gruppen: MeldungsGruppe[]; hinweis: string }>(`/api/meldungen?${new URLSearchParams(q as Record<string, string>)}`, signal);
export const melden = (b: { idempotenz: string; fahrtId: string; haltId: string; haltName: string; linie: string; richtung?: string | null; kategorie: MeldeKategorie; minuten?: number | null; grund?: string | null }) =>
  post<{ id: string; neu: boolean }>("/api/meldungen", b);
export const stimmen = (id: string, wert: 1 | -1) => post<{ ok: true }>(`/api/meldungen/${id}/stimme`, { wert });
export const antworten = (id: string, text: string) => post<{ ok: true }>(`/api/meldungen/${id}/antwort`, { text });
export const moderationListe = () => hole<{ meldungen: ModerationsEintrag[] }>("/api/moderation/meldungen");
export const moderieren = (id: string, aktion: "ausblenden" | "einblenden", grund?: string) => post<{ ok: true }>(`/api/moderation/meldungen/${id}`, { aktion, grund: grund ?? null });

// ---- Meine Fahrten mit dem Konto sichern ----
export interface KontoFahrt { id: string; daten: unknown | null; ende: string; geaendert: number; geloescht: boolean }
export const kontoFahrten = () => hole<{ fahrten: KontoFahrt[] }>("/api/konto/fahrten");
export const kontoFahrtSpeichern = (id: string, daten: unknown, ende: string, geaendert: number) =>
  hole<{ ok: true; uebernommen: boolean }>(`/api/konto/fahrten/${encodeURIComponent(id)}`, undefined, { method: "PUT", body: JSON.stringify({ daten, ende, geaendert }) });
export const kontoFahrtEntfernen = (id: string, ende: string, geaendert: number) =>
  hole<{ ok: true }>(`/api/konto/fahrten/${encodeURIComponent(id)}?${new URLSearchParams({ ende, geaendert: String(geaendert) })}`, undefined, { method: "DELETE" });
export const kontoFahrtenEntfernen = () => hole<{ entfernt: number }>("/api/konto/fahrten", undefined, { method: "DELETE" });

export interface MeldungKurz { kategorie: MeldeKategorie; text: string; personen: number; minutenMedian: number | null; bewertung: MeldungsGruppe["bewertung"]; weitere: number }
export const meldungenUebersicht = (fahrtIds: string[]) => post<{ fahrten: Record<string, MeldungKurz> }>("/api/meldungen/uebersicht", { fahrtIds });

// ---- Spielstand mit dem Konto sichern (G2) ----
export interface KontoSpiel { daten: { spiel?: unknown; figur?: { aussehen: unknown; um: number }; heimat?: unknown; einstellungen?: { werte?: Record<string, unknown>; geaendert?: number } } | null; geaendert: number }
export const kontoSpiel = () => hole<KontoSpiel>("/api/konto/spiel");
export const kontoSpielSpeichern = (daten: unknown, geaendert: number) =>
  hole<{ ok: true }>("/api/konto/spiel", undefined, { method: "PUT", body: JSON.stringify({ daten, geaendert }) });
export const kontoSpielEntfernen = () => hole<{ entfernt: boolean }>("/api/konto/spiel", undefined, { method: "DELETE" });

// ---- Private Outfits ----
export interface KontoOutfit { id: string; name: string; aussehen: unknown }
const OUTFITS = "/api/konto/outfits";
export const outfitsLesen = (signal?: AbortSignal) => hole<{ outfits: KontoOutfit[]; limit: number }>(OUTFITS, signal);
export const outfitAnlegen = (outfit: KontoOutfit) => post<KontoOutfit>(OUTFITS, outfit);
export const outfitEntfernen = (id: string) => hole<{ ok: true }>(`${OUTFITS}/${encodeURIComponent(id)}`, undefined, { method: "DELETE" });

// ---- Kiez-Besuche (Opt-in) ----
export interface SortimentEintrag { id: string; preis: number; handel?: boolean; bestand?: number }
export interface OeffentlicherKiez { id: string; haltName: string; lat: number; lon: number; spitzname: string; figur: unknown; teile: string[]; sortiment: SortimentEintrag[]; freundId?: string }
export interface KiezBesucher { name: string | null; figur: unknown | null; produkt: string; um: string; npc?: boolean }
export const kiezIch = () => hole<{ kiez: { id: string; gesperrt: boolean } | null; einnahmen: { summe: number; anzahl: number }; besucher: KiezBesucher[] }>("/api/kiez/ich");
export const kiezVeroeffentlichen = (k: Omit<OeffentlicherKiez, "id">) => hole<{ id: string }>("/api/kiez", undefined, { method: "PUT", body: JSON.stringify(k) });
export const kiezSchliessen = () => hole<{ geschlossen: boolean }>("/api/kiez", undefined, { method: "DELETE" });
export const kiezeAmHalt = (halte: { lat: number; lon: number }[]) => post<{ kieze: OeffentlicherKiez[] }>("/api/kiez/am-halt", { halte });
export const kiezKaufen = (kiez: string, produkt: string, menge: 1 | 5 = 1, besucher?: { spitzname: string; figur: unknown }) =>
  post<{ ok: true; preis: number; menge: number; handel: boolean; haltName: string; lat: number; lon: number }>("/api/kiez/kauf", { kiez, produkt, ...(menge > 1 ? { menge } : {}), ...(besucher ? { besucher } : {}) });
export interface Merkmal { art: string; name: string | null; abstandM: number }
export function umgebungLesen(lat: number, lon: number, signal?: AbortSignal) {
  const [la, lo] = runde(lat, lon);
  return hole<{ merkmale: Merkmal[] }>(`/api/umgebung?lat=${la}&lon=${lo}`, signal);
}
export const kiezAbholen = () => post<{ summe: number; anzahl: number; verkauft: Record<string, number> }>("/api/kiez/abholen", {});
export const kiezMelden = (id: string) => post<{ ok: boolean }>(`/api/kiez/${id}/melden`, {});
export interface KiezModeration { id: string; spitzname: string; haltName: string; gesperrt: boolean; grund: string | null; meldungen: number; aktualisiert: string }
export const kiezModerationListe = () => hole<{ kieze: KiezModeration[] }>("/api/moderation/kieze");
export const kiezModerieren = (id: string, aktion: "sperren" | "freigeben") => post<{ ok: boolean }>(`/api/moderation/kieze/${id}`, { aktion });

// ---- Freunde ----
export interface FreundEintrag {
  id: string; spitzname: string; figur: unknown | null; seit: string;
  beziehung: "freunde" | "partner"; partnerAnfrage: "ich" | "freund" | null;
  /** seit wann Partner (ISO) */
  partnerSeit?: string | null;
  ichTeileBis: string | null; freundTeiltBis: string | null;
  standort: { lat: number; lon: number; genauigkeitM: number; um: string } | null;
}
/** richtung an_mich = Einladung an mich, von_mir = von mir geteilt; freund = der andere; freundAktiv = er begleitet gerade. */
export interface GeteilteFahrt { id: string; richtung: "an_mich" | "von_mir"; von: string; freund: string; spitzname: string; reise: unknown; ende: string; angenommen: boolean; freundAktiv: boolean }
export type Freigabe = "aus" | "1h" | "3h" | "heute" | "dauerhaft" | "bis";
const sende = <T,>(pfad: string, method: string, body?: unknown) => hole<T>(pfad, undefined, { method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
export const freundeLaden = () => hole<{ profil: { spitzname: string; figur: unknown } | null; freunde: FreundEintrag[]; fahrten: GeteilteFahrt[] }>("/api/freunde");
export const freundProfilSetzen = (spitzname: string, figur: unknown | null) => sende<{ ok: true }>("/api/freunde/profil", "PUT", { spitzname, figur });
export const freundCode = () => sende<{ code: string; ablauf: string }>("/api/freunde/code", "POST");
export const freundEinloesen = (code: string) => sende<{ ok: true; spitzname: string }>("/api/freunde/einloesen", "POST", { code });
export const partnerVorschlagen = (id: string) => sende<{ zustand: "vorgeschlagen" | "partner" }>(`/api/freunde/${encodeURIComponent(id)}/partner`, "POST");
export const partnerBeenden = (id: string) => sende<{ ok: true }>(`/api/freunde/${encodeURIComponent(id)}/partner`, "DELETE");
export const freundEntfernen = (id: string) => sende<{ ok: true }>(`/api/freunde/${encodeURIComponent(id)}`, "DELETE");
export const standortFreigeben = (id: string, dauer: Freigabe, bis?: string) => sende<{ ok: true }>(`/api/freunde/${encodeURIComponent(id)}/standort`, "PUT", { dauer, ...(bis ? { bis } : {}) });
export const standortSenden = (p: { lat: number; lon: number; genauigkeitM: number }) => sende<{ geteilt: boolean }>("/api/freunde/standort", "POST", p);
export const standortZurueckziehen = () => sende<{ ok: true }>("/api/freunde/standort", "DELETE");
export const fahrtMitFreund = (id: string, reise: unknown, ende: string) => sende<{ id: string }>(`/api/freunde/${encodeURIComponent(id)}/fahrt`, "POST", { reise, ende });
/** Fahrt mit GPS-Einstieg melden (fahrtId) bzw. nur nachsehen (null); Antwort: Freunde auf derselben Fahrt. */
/** Kiez eines Freundes nur lesend (ohne Koordinaten). */
export const freundKiez = (id: string) => hole<{ haltName: string; spitzname: string; figur: unknown; teile: string[] }>(`/api/freunde/${encodeURIComponent(id)}/kiez`);
export interface GemeinsamFreund { freund: string; spitzname: string; partner: boolean; fahrtId: string }
export const gemeinsamMelden = (fahrtId: string | null) => sende<{ freunde: GemeinsamFreund[] }>("/api/freunde/gemeinsam", "POST", { fahrtId });
/** Mitteilungen für Einladungen auf diesem Gerät an/aus (eigene Einwilligung). */
export const einladungPushAn = (abo: { endpoint: string; keys: { p256dh: string; auth: string } }) => sende<{ ok: true }>("/api/konto/push", "PUT", abo);
export const einladungPushAus = (endpoint: string) => sende<{ ok: true }>("/api/konto/push", "DELETE", { endpoint });
export const geteilteFahrtAktiv = (id: string, aktiv: boolean) => sende<{ ok: true }>(`/api/freunde/fahrten/${encodeURIComponent(id)}/aktiv`, "POST", { aktiv });
export const geteilteFahrtAntwort = (id: string, annehmen: boolean) => sende<{ ok: true }>(`/api/freunde/fahrten/${encodeURIComponent(id)}`, "POST", { annehmen });

// ---- Funken-Geschenke ----
export interface Geschenk { id: string; anzahl: number; grund: string | null; von: string | null; um: string; teil?: string | null }
export const geschenkeLaden = () => hole<{ geschenke: Geschenk[] }>("/api/geschenke");
export const geschenkEinloesen = (id: string, alsFunken = false) => post<{ anzahl: number; grund: string | null; teil?: string | null; alsFunken?: boolean }>(`/api/geschenke/${encodeURIComponent(id)}/einloesen`, alsFunken ? { alsFunken } : {});
/** Freund ein Laden-Teil schenken – Preis bestimmt der Server. */
export const teilSchenken = (freund: string, teil: string) => post<{ id: string; preis: number }>("/api/geschenke/teil", { freund, teil });
export interface GeschenkGesendet { an: string; anzahl: number; grund: string | null; um: string; eingeloest: boolean }
export const adminGeschenke = () => hole<{ geschenke: GeschenkGesendet[]; grenzen: { maxJeGeschenk: number; maxJeTag: number } }>("/api/admin/geschenke");
export const adminSchenken = (b: { freund?: string; email?: string; anzahl: number; grund?: string; mail?: boolean }) => post<{ id: string; gesendet: boolean }>("/api/admin/geschenk", b);

// ---- Extras ----
export const extrasLaden = () => hole<{ gegenstaende: string[] }>("/api/extras");
export interface SpitznameAntwort { spitzname: string | null; aenderungen: number; freiOhneWarten: number; naechsteAb: string | null }
export const spitznameHolen = () => hole<SpitznameAntwort>("/api/spitzname");
export const spitznamePruefen = (name: string) => hole<{ frei: boolean; grund?: string }>(`/api/spitzname/frei?name=${encodeURIComponent(name.trim())}`);
export const spitznamePut = (spitzname: string) => post<SpitznameAntwort>("/api/spitzname", { spitzname }, "PUT");
export const benachrichtigungenLaden = () => hole<{ mailKollektion: boolean; mailMoeglich: boolean }>("/api/konto/benachrichtigungen");
export const benachrichtigungenSetzen = (b: { mailKollektion: boolean }) => post<{ mailKollektion: boolean }>("/api/konto/benachrichtigungen", b, "PUT");
/** Ko-fi-Mitgliedschaft simulieren (gleicher Server-Weg wie der Webhook, ohne Zahlung). */
export const adminExtrasEntfernen = () => hole<{ entfernt: number }>("/api/admin/extras/ich", undefined, { method: "DELETE" });
export const adminKofiSimulieren = (b: { email: string; stufe: "fruehschicht" | "liniencrew" | "kiezatelier" }) => post<{ ergebnis: "zugeordnet" | "wartet" | "doppelt" | "ignoriert"; stufe: string }>("/api/admin/kofi/simulieren", b);
export const adminExtras = (b: { freund?: string; email?: string; stufe?: "fruehschicht" | "liniencrew" | "kiezatelier"; gegenstaende?: string[] }) => post<{ neu: number; teile: string[] }>("/api/admin/extras", b);

// ---- Zugang anfragen ----
export interface ZugangsAnfrage { id: string; email: string; name: string | null; zweck: string; text: string | null; erstelltUm: string; status: "offen" | "angenommen" | "abgelehnt"; entschiedenUm: string | null; grund: string | null }
export const zugangAnfragen = (b: { email: string; name?: string; zweck: string; text?: string; einverstanden: true; webseite?: string }) => post<{ ok: true; hinweis: string }>("/api/zugang/anfrage", b);
export const zugangsAnfragenListe = () => hole<{ anfragen: ZugangsAnfrage[] }>("/api/zugang/anfragen");
export const zugangEntscheiden = (id: string, annehmen: boolean, grund: string | null) => post<{ ok: true; mailGesendet: boolean }>(`/api/zugang/anfragen/${encodeURIComponent(id)}`, { annehmen, grund });

// ---- Fehler melden ----
export interface Fehlerbericht { id: string; text: string; kontext: unknown; erstelltUm: string; status: "offen" | "erledigt"; konto: string | null; kontoGesperrt: boolean; ipGesperrt: boolean }
export const fehlerMelden = (b: { text: string; kontext: Record<string, string | undefined>; dauerMs: number; webseite?: string }) => post<{ ok: true; hinweis: string }>("/api/fehler/melden", b);
export const fehlerListe = () => hole<{ berichte: Fehlerbericht[] }>("/api/fehler");
export const fehlerAktion = (id: string, aktion: "erledigt" | "konto_sperren" | "ip_sperren" | "konto_frei" | "ip_frei") => post<{ ok: true }>(`/api/fehler/${encodeURIComponent(id)}`, { aktion });

// ---- Betrieb (nur admin) ----
export interface BetriebZugang { nurMitAnmeldung: boolean; registrierungFrei: boolean; geaendertUm: string | null }
export interface Messwerte {
  um: string; last1: number; last5: number; last15: number; kerne: number; speicherGesamt: number; speicherFrei: number; prozessRss: number;
  platteGesamt: number | null; platteFrei: number | null; dbGroesse: number | null; dbVerbindungen: number | null;
  anfragen: number; anfragenJeMin: number; p50: number | null; p95: number | null; p99: number | null; fehler5xx: number; begrenzt429: number; eventLoopP99: number;
  routerOk: boolean | null; routerMs: number | null; besucher5: number; besucher60: number; besucherHeute: number; angemeldetHeute: number;
  langsam: { route: string; p95: number; anzahl: number }[];
}
export interface BetriebAntwort {
  zugang: BetriebZugang;
  statistik: {
    konten: { gesamt: number; neu24h: number; neu7: number; neu30: number; aktiv24h: number; aktiv7: number; aktiv30: number; verwaltung: number; fahrtenSicherung: number; spielSicherung: number; freundschaften: number; sitzungen: number };
    offen: { einladungen: number; anfragen: number; fehlerberichte: number };
    besucher: { jetzt: number; stunde: number; heute: number; angemeldetHeute: number };
    tage: { tag: string; besucher: number; angemeldet: number; anfragen: number; neu: number }[];
  };
  jetzt: Messwerte; verlauf: Messwerte[];
  schwellen: { lastJeKern: number; speicherProzent: number; plattenProzent: number; p95Ms: number; besucherStunde: number; intervallMin: number; pauseStunden: number };
  alarme: { art: string; titel: string; wert: string; grenze: string }[];
  bericht: { empfaenger: number; mail: boolean };
}
export const betriebLaden = (stunden = 24) => hole<BetriebAntwort>(`/api/admin/betrieb?stunden=${stunden}`);
export const betriebZugangSetzen = (z: { nurMitAnmeldung: boolean; registrierungFrei: boolean }) => post<{ zugang: BetriebZugang }>("/api/admin/zugang", z, "PUT");
export const betriebBerichtSenden = () => post<{ gesendet: number }>("/api/admin/bericht", {});
export const stadtVon = (lat: number, lon: number, signal?: AbortSignal) => hole<{ stadt: string | null }>(`/api/stadt?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`, signal);
