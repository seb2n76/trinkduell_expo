# TrinkDuell Backend – Cloudflare Workers Deployment

**Stand:** 29.11.2026 · Worker: `trinkduell-api` (Ordner `api/`)
**Abgelöst:** [`PROXMOX_DEPLOYMENT.md`](./PROXMOX_DEPLOYMENT.md) (Home-Server + Docker Compose + Cloudflare Tunnel)

Das Backend läuft vollständig auf Cloudflare im kostenlosen Workers-Plan:

| Baustein | Cloudflare-Dienst | Binding / Ressource |
|---|---|---|
| HTTP-API | Cloudflare Workers (Hono, TypeScript) | Worker `trinkduell-api` |
| Datenbank | Cloudflare D1 (SQLite, **EU-Jurisdiktion**) | `DB` → `trinkduell-db` (`3acf5507-7739-4e41-832e-7130b002f16d`) |
| Bildspeicher | Cloudflare R2 | `UPLOADS` → `trinkduell-uploads` (`https://cdn.trinkduell.com`) |
| Spielräume | Cloudflare Durable Objects (SQLite-Storage) | `GAME_ROOMS` → Klasse `GameRoom` (eins pro Raumcode) |
| Flutbremse | Cloudflare Rate Limiting Binding | `LIMIT_GLOBAL` (3000 Req / 60 s pro IP) |
| Aufräumen & Backup | Cron Triggers | `*/30 * * * *` (DB), `17 3 * * *` (DB + R2-Waisen), `17 4 * * SUN` (wöchentliches D1-JSON-Backup nach privatem Bucket `BACKUPS`) |

---

## 1. Aufbau von `api/`

```
api/
  wrangler.jsonc          Worker-Konfiguration, Bindings, Vars, Cron Triggers
  package.json            Laufzeit nur `hono`; Dev: `wrangler`, `typescript`, Workers-Types
  .dev.vars.example       Vorlage fuer lokale Secrets (`api/.dev.vars` ist gitignored)
  migrations/
    0001_init.sql         Vollstaendiges SQLite-Schema (inkl. Indizes und `rate_hits`)
    0002_seed.sql         Eingebauter Getraenkekatalog (inkl. 2 ausgeblendeter Dubletten)
  src/
    index.ts              Hono-App, globale Middleware, Fehlerbehandlung, `scheduled`
    middleware.ts         CORS, Body-Limits, JWT-Auth, Moderator-Pruefung
    rateLimit.ts          D1-basiertes Rate Limiting (`rate_hits`, IP + Konto)
    storage.ts            R2-Binding + HMAC-SHA256-signierte PUT-URLs + Magic-Bytes
    push.ts               Expo Push API (gebuendelt bis 100/Request, `waitUntil`)
    email.ts              Resend-Versand fuer Passwort-Reset (optional)
    cron.ts               Aufraeumen von `rate_hits`, Reset-Codes und verwaisten R2-Objekten
    auth/                 PBKDF2-SHA256 (WebCrypto) und HS256-JWT (WebCrypto)
    db/                   D1-Datenzugriff (users, drinks, logs, social, feed, messages, games)
    games/                `GameRoom` Durable Object + Story-Engine v1–v3 + statische Stories
    routes/               Aufgeteilte Hono-Router je Bereich
```

---

## 2. Konfiguration (Vars & Secrets)

### Vars in `api/wrangler.jsonc` (nicht geheim, im Repo)

| Variable | Wert / Zweck |
|---|---|
| `ENVIRONMENT` | `"production"` (in Tests `"test"`) |
| `ALLOWED_ORIGINS` | `"https://webapp.trinkduell.com,https://cloud.trinkduell.com,http://localhost:8081,http://localhost:19006"` |
| `ADMIN_USER_IDS` | Kommagetrennte Nutzer-IDs für Moderation & Admin-Konsole (leer = niemand) |
| `PUBLIC_CDN_URL` | `"https://cdn.trinkduell.com"` |
| `PUBLIC_API_URL` | `"https://api.trinkduell.com"` |

### Secrets (niemals ins Repo — per `wrangler secret put` setzen!)

| Secret | Pflicht | Zweck |
|---|---|---|
| `JWT_SECRET` | **Ja** (≥ 32 Zeichen) | Signatur aller Session-JWTs (HS256). Ohne gültiges Secret verweigert der Worker jede Auth. |
| `UPLOAD_SIGNING_SECRET` | **Ja** (≥ 16 Zeichen, empfohlen 64 Hex) | Eigenes HMAC-Secret für signierte Upload-URLs (`PUT /api/uploads/put/...`). Nicht identisch mit `JWT_SECRET`. |
| `RESEND_API_KEY` | Optional | Resend-Key für Passwort-Reset-E-Mails. Ohne Key greift der Beta-Rückfall (in Produktion ohne Code-Log). |
| `RESEND_FROM_EMAIL` | Optional | Absenderadresse für Resend (Standard: `TrinkDuell <onboarding@resend.dev>`). |

---

## 3. Lokale Entwicklung & Tests

```bash
# 1. Lokale Secrets anlegen (einmalig)
cp api/.dev.vars.example api/.dev.vars
# -> JWT_SECRET und UPLOAD_SIGNING_SECRET mit mindestens 32 Zeichen fuellen

# 2. Lokale D1-Migrationen anwenden
npm --prefix api run db:migrate:local

# 3. Worker lokal starten (http://localhost:8787)
npm run api:dev

# 4. Gesamte Testsuite gegen den lokalen Worker laufen lassen
npm test
```

---

## 4. Erst-Deployment (Produktion)

Alle Befehle im Ordner `api/` ausführen (erfordert `wrangler login` im Konto `7229f2afbe207675df66779a25ce4f21`):

```bash
cd api

# 1. D1-Schema + Seed-Katalog auf die Produktiv-DB anwenden
npx wrangler d1 migrations apply DB --remote

# 2. Pflicht-Secrets setzen (z. B. jeweils mit `openssl rand -hex 32` erzeugt)
npx wrangler secret put JWT_SECRET
npx wrangler secret put UPLOAD_SIGNING_SECRET

# Optional: E-Mail-Versand ueber Resend
# npx wrangler secret put RESEND_API_KEY
# npx wrangler secret put RESEND_FROM_EMAIL

# 3. Worker deployen
npx wrangler deploy

# 4. Smoke-Test ueber workers.dev
curl https://trinkduell-api.<subdomain>.workers.dev/api/health
# Erwartet: {"ok":true}
```

### Custom Domain & Tunnel-Ablösung

1. Im Cloudflare-Dashboard (oder über `routes` mit `custom_domain: true`) `api.trinkduell.com` auf den Worker `trinkduell-api` legen und den alten DNS-Eintrag des Cloudflare Tunnels entfernen.
2. Erneut testen: `curl https://api.trinkduell.com/api/health`.
3. Nach Registrierung des Betreiber-Kontos dessen Nutzer-ID in `ADMIN_USER_IDS` (Dashboard oder `wrangler.jsonc`) eintragen und neu deployen.

---

## 5. Rollback

Cloudflare speichert jede deployte Version des Workers. Bei einem Problem lässt sich sofort auf die vorherige Version zurückrollen:

```bash
cd api
npx wrangler deployments list
npx wrangler rollback
```

> **Hinweis zu D1-Migrationen:** `wrangler rollback` setzt den Worker-Code zurück, macht aber keine D1-Schemaänderungen rückgängig. Neue Migrationen daher immer abwärtskompatibel (additiv) halten.

---

## 6. Backups & Wiederherstellung

### 6.1 D1 Time Travel (eingebaut)

Cloudflare D1 bietet automatisch **Time Travel** (7 Tage im Free-Plan, 30 Tage ab Workers Paid). Damit lässt sich die Datenbank auf jeden beliebigen Zeitpunkt (auf die Minute genau) zurücksetzen:

```bash
cd api
npx wrangler d1 time-travel info trinkduell-db
npx wrangler d1 time-travel restore trinkduell-db --timestamp="2026-11-29T12:00:00Z"
```

### 6.2 Wöchentliches JSON-Backup in privaten R2-Bucket (`trinkduell-backups`)

Zusätzlich schreibt der Cron-Trigger `17 4 * * SUN` (sonntags 04:17 UTC) einen vollständigen JSON-Export aller 16 Kerntabellen nach `backups/YYYY-MM-DD.json` in das optionale Binding **`BACKUPS`** und bereinigt Backups älter als 8 Wochen.

> **Sicherheitshinweis:** Das Backup schreibt **niemals** in den öffentlichen Bild-Bucket `trinkduell-uploads`, weil dessen Custom Domain `cdn.trinkduell.com` alle Keys des Buckets öffentlich ausliefert. Stattdessen wird ein eigener **privater** R2-Bucket ohne Custom Domain und ohne `r2.dev`-Freigabe angelegt:

```bash
cd api
# 1. Privaten Backup-Bucket anlegen (keine Custom Domain / kein Public Access aktivieren!)
npx wrangler r2 bucket create trinkduell-backups --location weur

# 2. In api/wrangler.jsonc das BACKUPS-Binding unter r2_buckets einkommentieren und deployen:
npx wrangler deploy
```

**Wiederherstellung aus einem R2-JSON-Backup:**
1. Backup lokal herunterladen: `npx wrangler r2 object get trinkduell-backups/backups/YYYY-MM-DD.json --file restore.json --remote`
2. Falls ein kompletter Rollback in ein leeres D1 nötig ist: zuerst `npx wrangler d1 migrations apply DB --remote` ausführen und anschließend die Tabellen in FK-Reihenfolge (`users`, `drinks`, `user_drinks`, `drink_logs`, `friendships`, `groups`, `events`, `posts`, `post_reactions`, `duels`, `group_quests`, `messages`, `conversation_reads`, `blocks`, `reports`, `game_settlements`) per SQL-Import (`npx wrangler d1 execute DB --remote --file ...`) einspielen. Für kurzfristige Fehler (< 7 Tage) ist **D1 Time Travel** immer schneller und verlustfrei.

---

## 7. Free-Plan-Grenzen, Monitoring & Wechsel auf Workers Paid

| Ressource | Workers Free Limit | Wo im Cloudflare Dashboard sichtbar | Upgrade-Schwelle für Workers Paid (\$5/Monat) |
|---|---|---|---|
| **Worker Requests** | 100.000 / Tag | Workers & Pages → `trinkduell-api` → Metrics | Ab ~60.000 Requests/Tag dauerhaft (ca. 30–50 % Puffer lassen) |
| **Worker CPU-Zeit** | **10 ms / Request** | Workers & Pages → `trinkduell-api` → Metrics → CPU Time (p99) | Sobald p99 > 7 ms oder bei gehäuften `1102 Exceeded CPU Limit`-Fehlern |
| **D1 Reads** | 5 Mio. Zeilen / Tag | Storage & Databases → D1 → `trinkduell-db` → Metrics | Ab ~3 Mio. gelesenen Zeilen/Tag |
| **D1 Writes** | **100.000 Zeilen / Tag** | Storage & Databases → D1 → `trinkduell-db` → Metrics | Engster Free-Plan-Wert! Ab ~60.000 Writes/Tag (z. B. aktive Gruppenchats/Logs) |
| **D1 Storage** | 500 MB / DB (5 GB gesamt) | D1 → `trinkduell-db` → Overview | Ab ~350 MB (Base64-Avatare vermeiden, R2 nutzen!) |
| **Durable Objects** | 100.000 Requests/Tag, 13.000 GB-s/Tag | Workers → Durable Objects → `GameRoom` | Ab vielen gleichzeitigen Live-Story-Lobbys (> 50.000 Polls/Tag) |
| **R2 Storage / Ops** | 10 GB Speicher, 1 Mio. Class A, 10 Mio. Class B / Monat | R2 Object Storage → `trinkduell-uploads` → Metrics | R2 ist erst ab > 10 GB kostenpflichtig (sehr günstiger Pay-as-you-go-Tarif) |
| **E-Mail (Cloudflare `send_email`)** | Nur vorab verifizierte Empfänger | Email → Email Service | Beliebige externe Empfänger erst ab Workers Paid (vorher Resend nutzen) |

### Checkliste beim Upgrade auf Workers Paid (\$5/Monat)

1. Im Cloudflare-Dashboard Workers Paid aktivieren (erhöht CPU auf 30 s, 10 Mio. Requests/Monat, 25 Mrd. D1-Reads, 50 Mio. D1-Writes, 30 Tage Time Travel).
2. In `api/src/auth/password.ts` `PBKDF2_ITERATIONS` von `25_000` auf **`100_000`** anheben und deployen — bestehende Passwort-Hashes werden beim nächsten Login automatisch transparent neu gehasht (`needsRehash()`).
3. Optional: `EMAIL_PROVIDER` auf `"cloudflare"` umstellen und `"send_email": [{ "name": "EMAIL" }]` aktivieren, falls Resend abgelöst werden soll.

### Technische Schutzmaßnahmen im Code (schon aktiv)

- **10 ms CPU:** WebCrypto PBKDF2-SHA256 (`25_000` Iterationen, ~3,2 ms CPU pro Aufruf; auch `change-password` mit 2× PBKDF2 bleibt unter 10 ms).
- **100 k D1-Writes/Tag:** Lese-Routen (z. B. Raum-Polling `GET /api/game-rooms/:code`) erzeugen 0 Writes (nur 404-Fehlversuche schreiben in `rate_hits`) und nutzen ETag / `304 Not Modified`.
- **50 Subrequests/Request:** Gruppen-Pushes werden gebündelt (bis 100 Empfänger pro Expo-Request) über `waitUntil` versendet; R2-Cleanup löscht in 1000er-Blöcken.
