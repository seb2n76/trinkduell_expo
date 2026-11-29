/**
 * Transaktionale E-Mails ueber Resend (`fetch`).
 *
 * `RESEND_API_KEY` ist optional — ohne Key bleibt der Beta-Rueckfall aktiv.
 * Logs enthalten keine E-Mail-Adressen.
 */

import type { Env } from "./types";

const RESEND_API_URL = "https://api.resend.com/emails";

export function isEmailConfigured(env: Env): boolean {
  return Boolean(env.RESEND_API_KEY);
}

export async function sendEmail(
  env: Env,
  to: string,
  subject: string,
  html: string,
  text: string
): Promise<boolean> {
  if (!isEmailConfigured(env)) return false;

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL || "TrinkDuell <onboarding@resend.dev>",
        to,
        subject,
        html,
        text,
      }),
    });

    if (!res.ok) {
      console.warn(`[Email] Resend responded ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("[Email] Failed to send email:", err instanceof Error ? err.message : err);
    return false;
  }
}

function renderEmailShell(bodyHtml: string): string {
  return `
    <div style="font-family: -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; background: #f1f5f9; padding: 32px 16px;">
      <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 4px 16px rgba(2, 6, 23, 0.08);">
        <div style="background: linear-gradient(135deg, #22d3ee, #d946ef); padding: 24px 32px;">
          <span style="color: #ffffff; font-size: 20px; font-weight: 900; letter-spacing: 2px;">TRINKDUELL</span>
        </div>
        <div style="padding: 32px;">
          ${bodyHtml}
        </div>
        <div style="padding: 20px 32px; background: #f8fafc; border-top: 1px solid #e2e8f0;">
          <p style="margin: 0; color: #94a3b8; font-size: 11px; line-height: 1.5;">
            Diese E-Mail wurde automatisch von TrinkDuell verschickt. Falls du diese Aktion nicht selbst
            ausgelöst hast, kannst du sie einfach ignorieren — es passiert nichts weiter.
          </p>
        </div>
      </div>
    </div>`;
}

export async function sendPasswordResetEmail(env: Env, to: string, code: string): Promise<boolean> {
  const html = renderEmailShell(`
    <h2 style="margin: 0 0 12px; color: #0f172a; font-size: 20px;">Passwort zurücksetzen</h2>
    <p style="margin: 0 0 20px; color: #475569; font-size: 14px; line-height: 1.6;">
      Trage diesen Code in der App ein, um ein neues Passwort zu setzen:
    </p>
    <div style="background: #f1f5f9; border-radius: 14px; padding: 20px; text-align: center; margin-bottom: 20px;">
      <span style="font-size: 36px; font-weight: 900; letter-spacing: 10px; color: #0f172a;">${code}</span>
    </div>
    <p style="margin: 0; color: #94a3b8; font-size: 13px;">Der Code ist 15 Minuten gültig.</p>
  `);

  const text = `Passwort zurücksetzen\n\nDein Reset-Code: ${code}\n\nTrage diesen Code in der App ein, um ein neues Passwort zu setzen. Der Code ist 15 Minuten gültig.\n\nFalls du das nicht warst, ignoriere diese E-Mail.`;

  return sendEmail(env, to, "Dein TrinkDuell Reset-Code", html, text);
}
