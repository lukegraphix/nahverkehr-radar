/** E-Mail-Versand für Anmeldelinks (SMTP über nodemailer). Ohne SMTP_URL: Fähigkeit aus (Status „nicht eingerichtet“). */
import nodemailer from "nodemailer";

export type MailSender = (an: string, betreff: string, text: string, html?: string) => Promise<void>;

export interface SmtpEnv { SMTP_URL?: string; SMTP_HOST?: string; SMTP_PORT?: string; SMTP_USER?: string; SMTP_PASS?: string; SMTP_SECURE?: string }

/**
 * SMTP-Einstellungen: bevorzugt Einzelwerte (Passwort roh, ohne URL-Kodierung, wie bei anderen Diensten),
 * sonst SMTP_URL. Port 465 = TLS sofort, 587 = STARTTLS.
 */
export function smtpOptionen(e: SmtpEnv): string | { host: string; port: number; secure: boolean; auth?: { user: string; pass: string } } | null {
  if (e.SMTP_HOST) {
    const port = Number(e.SMTP_PORT || 587);
    const secure = e.SMTP_SECURE ? e.SMTP_SECURE === "true" : port === 465;
    return { host: e.SMTP_HOST, port, secure, ...(e.SMTP_USER ? { auth: { user: e.SMTP_USER, pass: e.SMTP_PASS ?? "" } } : {}) };
  }
  return e.SMTP_URL || null;
}

export function smtpSender(optionen: ReturnType<typeof smtpOptionen>, von: string | undefined): MailSender | null {
  if (!optionen || !von) return null;
  const t = nodemailer.createTransport(optionen as Parameters<typeof nodemailer.createTransport>[0]);
  return async (an, betreff, text, html) => { await t.sendMail({ from: von, to: an, subject: betreff, text, ...(html ? { html } : {}) }); };
}

/** Sachlicher Text ohne Tracking, ohne externe Bilder. Code zuerst: die Home-Bildschirm-App öffnet keine Links. */
export function anmeldeText(link: string, code: string, minuten: number): { betreff: string; text: string } {
  return {
    betreff: `${code} ist dein Anmeldecode für Nahverkehr-Radar`,
    text: `Hallo,

dein Anmeldecode für Nahverkehr-Radar:

    ${code}

Gib ihn in der App ein (dort, wo du deine E-Mail-Adresse eingetragen hast).

Oder öffne diesen Link im Browser:
${link}

Code und Link gelten ${minuten} Minuten und funktionieren genau einmal.
Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren.

Nahverkehr-Radar`,
  };
}

/** Zugang anfragen: Mail an die Verwaltung – ohne Freitext der anfragenden Person im Betreff. */
export function anfrageAdminText(app: string, zweck: string, anzahlOffen: number): { betreff: string; text: string } {
  return { betreff: `Neue Zugangsanfrage für Nahverkehr-Radar (${anzahlOffen} offen)`, text: `Hallo,

es gibt eine neue Zugangsanfrage (Zweck: ${zweck}).

Annehmen oder ablehnen: ${app}/?moderation=1  (Einstellungen → Moderation)

Offene Anfragen: ${anzahlOffen}
` };
}
export function anfrageAngenommenText(link: string, code: string): { betreff: string; text: string } {
  return { betreff: "Deine Einladung für Nahverkehr-Radar", text: `Hallo,

deine Anfrage wurde angenommen – willkommen!

Öffne diesen Link, um dich anzumelden (gilt 14 Tage, einmal):
${link}

Oder trage in der App unter „Ich habe einen Einladungscode“ diesen Code ein:
    ${code}

Viel Spaß beim Ausprobieren.
` };
}
export function anfrageAbgelehntText(grund: string | null): { betreff: string; text: string } {
  return { betreff: "Deine Anfrage für Nahverkehr-Radar", text: `Hallo,

danke für dein Interesse. Im Moment können wir dir leider keinen Zugang geben.
${grund ? `\nBegründung: ${grund}\n` : ""}
Der Quellcode ist frei verfügbar – du kannst die App auch selbst betreiben.
` };
}

/** Funken-Geschenk der Verwaltung. */
export function kollektionText(kollektion: string, etappe: number, belohnung: string, app: string): { betreff: string; text: string } {
  const komplett = etappe === 2;
  return { betreff: komplett ? `Kollektion „${kollektion}“ komplett` : `Etappe ${etappe + 1} geschafft: ${kollektion}`, text: `Hallo,

${komplett ? `du hast die Kollektion „${kollektion}“ vollständig erspielt.` : `du hast Etappe ${etappe + 1} der Kollektion „${kollektion}“ geschafft.`}
Neu für deine Figur: ${belohnung}

Öffne die App, die Teile liegen im Laden unter „Geschenke“ zum Abholen bereit:
${app}

Diese E-Mail kannst du in der App unter Einstellungen → Benachrichtigungen abschalten.
` };
}

export function geschenkText(anzahl: number, grund: string | null, app: string): { betreff: string; text: string } {
  return { betreff: `Du hast ${anzahl} Funken geschenkt bekommen`, text: `Hallo,

die Verwaltung von Nahverkehr-Radar schenkt dir ${anzahl} ✦ Funken.
${grund ? `\nAnlass: ${grund}\n` : ""}
Öffne die App, das Geschenk wird dort automatisch gutgeschrieben:
${app}
` };
}

/** Fehlerbericht an die Verwaltung – mit signierten Sperr-Links (öffnen erst eine Bestätigungsseite). */
export function fehlerberichtText(o: { text: string; kontext: string; konto: string; sperreKonto: string | null; sperreIp: string; app: string }): { betreff: string; text: string } {
  return { betreff: "Fehlerbericht für Nahverkehr-Radar", text: `Hallo,

neuer Fehlerbericht von ${o.konto}:

${o.text}

Kontext: ${o.kontext}

Alle Berichte: ${o.app}/?moderation=1

Missbrauch? Sperren für 30 Tage (es öffnet sich erst eine Bestätigung):
${o.sperreKonto ? `- Konto sperren: ${o.sperreKonto}\n` : ""}- IP sperren: ${o.sperreIp}
` };
}
