/**
 * Transaktionale E-Mails fuer Passwort-Resets (zwei Anbieter gekapselt):
 *
 * 1. `resend` (Standard auf Workers Free): HTTP-API via `RESEND_API_KEY`
 *    (kostenloser Resend-Tarif funktioniert auch im Cloudflare Free-Plan).
 * 2. `cloudflare` (ab Workers Paid): natives `send_email`-Binding (`env.EMAIL`).
 *    Auf dem Free-Plan erlaubt Cloudflare Email Sending nur vorab verifizierte
 *    Zieladressen — beliebige externe Nutzer setzen Workers Paid voraus.
 *
 * Steuerung ueber `EMAIL_PROVIDER` (`"auto"` | `"resend"` | `"cloudflare"`).
 * Logs enthalten niemals E-Mail-Adressen.
 */

import type { Env } from "./types";

const DEFAULT_RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM_EMAIL = "TrinkDuell <noreply@trinkduell.com>";

export type ActiveEmailProvider = "resend" | "cloudflare" | "none";

export function resolveEmailProvider(env: Env): ActiveEmailProvider {
  const configured = (env.EMAIL_PROVIDER || "auto").toLowerCase().trim();
  const hasResend = Boolean(env.RESEND_API_KEY);
  const hasCloudflare = Boolean(env.EMAIL && typeof env.EMAIL.send === "function");

  if (configured === "resend") return hasResend ? "resend" : "none";
  if (configured === "cloudflare") return hasCloudflare ? "cloudflare" : "none";

  // "auto": Resend zuerst (funktioniert auch auf Free-Plan), sonst Cloudflare Email Sending.
  if (hasResend) return "resend";
  if (hasCloudflare) return "cloudflare";
  return "none";
}

export function isEmailConfigured(env: Env): boolean {
  return resolveEmailProvider(env) !== "none";
}

function getFromHeader(env: Env): string {
  return env.EMAIL_FROM || env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL;
}

function parseFromAddress(fromHeader: string): { email: string; name?: string } {
  const match = /^(.*?)<([^>]+)>\s*$/.exec(fromHeader.trim());
  if (!match) return { email: fromHeader.trim() };
  const name = match[1].trim().replace(/^"|"$/g, "");
  return name ? { email: match[2].trim(), name } : { email: match[2].trim() };
}

async function sendViaResend(
  env: Env,
  to: string,
  subject: string,
  html: string,
  text: string
): Promise<boolean> {
  const endpoint = env.RESEND_API_URL || DEFAULT_RESEND_API_URL;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: getFromHeader(env),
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
}

async function sendViaCloudflare(
  env: Env,
  to: string,
  subject: string,
  html: string,
  text: string
): Promise<boolean> {
  if (!env.EMAIL) return false;
  await env.EMAIL.send({
    from: parseFromAddress(getFromHeader(env)),
    to: [{ email: to }],
    subject,
    html,
    text,
  });
  return true;
}

export async function sendEmail(
  env: Env,
  to: string,
  subject: string,
  html: string,
  text: string
): Promise<boolean> {
  const provider = resolveEmailProvider(env);
  if (provider === "none") return false;

  try {
    if (provider === "resend") {
      return await sendViaResend(env, to, subject, html, text);
    }
    return await sendViaCloudflare(env, to, subject, html, text);
  } catch (err) {
    console.warn(
      `[Email] Failed to send email via ${provider}:`,
      err instanceof Error ? err.message : err
    );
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
