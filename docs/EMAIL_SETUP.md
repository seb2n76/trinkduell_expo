# E-Mail-Versand einrichten (Resend & Cloudflare Email Sending)

Kurzanleitung, um echten E-Mail-Versand für den Passwort-Reset-Flow im Cloudflare Worker `trinkduell-api` zu aktivieren.

> **Sicherheitshinweis:** Der 6-stellige Reset-Code wird **nie** in der HTTP-Antwort ausgeliefert — und in Produktion (`ENVIRONMENT=production`) auch **nicht** im Log ausgegeben. Ohne konfigurierten E-Mail-Anbieter funktioniert „Passwort vergessen“ produktiv daher nicht.

`api/src/email.ts` kapselt zwei Anbieter (steuerbar über `EMAIL_PROVIDER`: `"auto"` | `"resend"` | `"cloudflare"`):

| Anbieter | Geeignet für | Voraussetzung |
|---|---|---|
| **Resend** (`resend`, Empfehlung im Free-Plan) | Workers Free & Paid | Kostenloses Resend-Konto (3.000 Mails/Monat gratis), Domain `trinkduell.com` in Resend verifiziert, Secret `RESEND_API_KEY` |
| **Cloudflare Email Sending** (`cloudflare`) | **Nur Workers Paid** (\$5/Monat) | Cloudflare Email Service mit verifizierter Domain `trinkduell.com` und `send_email`-Binding `EMAIL` in `api/wrangler.jsonc`. *(Im Free-Plan erlaubt Cloudflare `send_email` nur an vorab verifizierte Empfängeradressen → `E_RECIPIENT_NOT_ALLOWED` für externe Nutzer.)* |

---

## Weg A: Resend einrichten (funktioniert sofort im Free-Plan)

### 1. Resend-Account anlegen & Domain verifizieren
1. Auf [resend.com](https://resend.com) registrieren (Free Tier: 3.000 E-Mails/Monat, 100/Tag).
2. Dashboard → **Domains** → **Add Domain** → `trinkduell.com` eintragen.
3. Die angezeigten DNS-Einträge (SPF/DKIM/MX) in der Cloudflare-DNS-Zone von `trinkduell.com` anlegen und auf **Verify** klicken.
4. Unter **API Keys** → **Create API Key** einen Schlüssel mit **Sending access** (nur für `trinkduell.com`) erzeugen.

### 2. Secrets im Cloudflare Worker setzen

```bash
cd api
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put RESEND_FROM_EMAIL
# Wert fuer RESEND_FROM_EMAIL: TrinkDuell <noreply@trinkduell.com>
```

### 3. Testen
In der App „Passwort vergessen“ ausführen — die E-Mail mit dem 6-stelligen Code sollte nach wenigen Sekunden ankommen. Zustellfehler erscheinen in `npx wrangler tail` mit Präfix `[Email]`.

---

## Weg B: Cloudflare Email Sending (ab Workers Paid)

Sobald der Account auf **Workers Paid** läuft und `trinkduell.com` im Cloudflare-Dashboard unter **Email → Email Service → Email Sending** eingerichtet ist:

1. In `api/wrangler.jsonc` das auskommentierte Binding aktivieren:
   ```jsonc
   "send_email": [{ "name": "EMAIL" }]
   ```
2. Optional `EMAIL_PROVIDER: "cloudflare"` und `EMAIL_FROM: "TrinkDuell <noreply@trinkduell.com>"` unter `vars` setzen.
3. `cd api && npx wrangler deploy`.
