/** E-Mail-Versand für Anmeldelinks (SMTP über nodemailer). Ohne SMTP_URL: Fähigkeit aus (Status „nicht eingerichtet“). */
import nodemailer from "nodemailer";

export type MailSender = (an: string, betreff: string, text: string) => Promise<void>;

export function smtpSender(smtpUrl: string | undefined, von: string | undefined): MailSender | null {
  if (!smtpUrl || !von) return null;
  const t = nodemailer.createTransport(smtpUrl);
  return async (an, betreff, text) => { await t.sendMail({ from: von, to: an, subject: betreff, text }); };
}

/** Sachlicher Text ohne Tracking, ohne externe Bilder. */
export function anmeldeText(link: string, minuten: number): { betreff: string; text: string } {
  return {
    betreff: "Dein Anmeldelink für Nahverkehr-Radar",
    text: `Hallo,

hier ist dein Anmeldelink für Nahverkehr-Radar:

${link}

Der Link gilt ${minuten} Minuten und funktioniert genau einmal.
Wenn du ihn nicht angefordert hast, kannst du diese E-Mail ignorieren.

Nahverkehr-Radar`,
  };
}
