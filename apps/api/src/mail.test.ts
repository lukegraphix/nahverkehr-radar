import { describe, expect, it } from "vitest";
import { smtpOptionen } from "./mail.ts";

describe("smtpOptionen", () => {
  it("Einzelwerte: Passwort roh mit Sonderzeichen, 587 = STARTTLS", () => {
    expect(smtpOptionen({ SMTP_HOST: "mail.example.de", SMTP_PORT: "587", SMTP_USER: "info@example.de", SMTP_PASS: "a$b@c:d/#%e'" }))
      .toEqual({ host: "mail.example.de", port: 587, secure: false, auth: { user: "info@example.de", pass: "a$b@c:d/#%e'" } });
  });
  it("465 = TLS sofort; Einzelwerte haben Vorrang vor SMTP_URL", () => {
    expect(smtpOptionen({ SMTP_HOST: "h", SMTP_PORT: "465", SMTP_URL: "smtp://x" })).toMatchObject({ port: 465, secure: true });
  });
  it("nur SMTP_URL bzw. nichts", () => {
    expect(smtpOptionen({ SMTP_URL: "smtp://mailpit:1025" })).toBe("smtp://mailpit:1025");
    expect(smtpOptionen({})).toBeNull();
  });
});
