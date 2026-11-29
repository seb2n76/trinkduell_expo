# Übergabebericht – Cloudflare-API-Migration (`trinkduell-api`)

**Stand:** 29.11.2026
**Branch:** `feature/cloudflare-api` (basiert auf `main` @ `5d88b7f`)
**Ziel-Worker:** `trinkduell-api` im Ordner `api/` (Cloudflare Workers Free Plan + D1 EU + R2-Binding + SQLite Durable Objects)

---

## 1. Zusammenfassung & Status

Das TrinkDuell-Backend wurde vertragsgleich als Cloudflare Worker in `api/` neu aufgebaut (inkl. Story-Engine v3 als eigener Vorab-Commit `91aaae3`). Die bestehende App benötigt **keine** API-URL- oder Upload-Client-Änderung (`src/services/upload.ts` spricht bereits mit beliebigen `PUT`-URLs).

Folgende Grenzen aus Abschnitt 9 des Auftrags wurden strikt eingehalten:
- Kein `wrangler deploy`, kein `wrangler d1 migrations apply --remote`, kein `wrangler secret put`.
- Keine DNS-/Routing-/Custom-Domain-Änderung, kein Eingriff am Cloudflare Tunnel oder im Cloudflare-Dashboard.
- `server/` und die alten Backend-Abhängigkeiten in der Root-`package.json` bleiben bis zur Produktions-Abnahme als Referenz erhalten.
- `bundleIdentifier` / `package` (`com.seb2n56.TrinkDuell`) in `app.json` wurde **nicht** eigenmächtig geändert (siehe Abschnitt 7).

---

## 2. Testergebnisse, Testanpassungen & Mutationstests

### 2.1 Gesamtergebnis (gegen echten `wrangler dev --local` mit D1, R2 und SQLite-DO)

- **Testsuite (`npm test` → `node --test --test-concurrency=4 "tests/*.test.js"`):** **456 / 456 bestanden, 0 fehlgeschlagen** (Laufzeit: 55,5 s auf Windows).
- **App-Typprüfung (`npx tsc --noEmit`):** 0 Fehler.
- **Worker-Typprüfung (`npm --prefix api run typecheck`):** 0 Fehler.
- **Linting (`npx eslint src/ tests/ api/src/`):** 0 Fehler (0 Warnungen in `api/src/`).
- **Bundle-Dry-Run (`npm --prefix api run check` → `wrangler deploy --dry-run`):** 0 Fehler (`423.86 KiB` / `100.17 KiB` gzip, alle Bindings und DO-Migrationen erkannt).

### 2.2 Angepasste bestehende Tests (nur Harness/Infrastruktur, keine abgeschwächten API-Assertions)

| Datei | Änderung & Begründung |
|---|---|
| `tests/helpers/server.js` | Von `node server/index.js` + `db.json` auf `wrangler dev --local --persist-to <tmpdir>` umgestellt. Wendet `api/migrations/*.sql` einmalig auf eine Vorlagen-DB an und klont sie pro Testdatei (strikte Isolation + schnelle Startzeit). Bietet `executeD1()` für direkte DB-Setup-Schritte und `persistDir` für Neustart-Tests. |
| `tests/groupinvite.test.js` | Direkter `db.json`-Zugriff (Ablaufdatum eines Einladungs-Codes zurückdatieren) auf `server.executeD1(...)` umgestellt. |
| `tests/hiddendrinks.test.js` | Direkter `db.json`-Zugriff auf `server.executeD1(...)` umgestellt. |
| `tests/moderationview.test.js` | Neustart-Persistenztest von `dbFile` auf `persistDir` umgestellt. |
| `tests/admin.test.js` | Neustart-Test (Bootstrap-Admin) von `dbFile` auf `persistDir` umgestellt. |
| `tests/gameengine.test.js` | B2-Neustart-Test (Spielraum überlebt Neustart) von `dbFile` auf `persistDir` umgestellt — prüft echte Durable-Object-SQLite-Persistenz über Worker-Neustarts hinweg. |
| `tests/push.test.js` | Test-Helper `startPushCatcher` akzeptiert jetzt auch gebündelte Expo-Push-Arrays (`[{...}, {...}]`) statt nur Einzelobjekte, weil der Worker Gruppen-Pushes in einem einzigen Expo-Request bündelt (Subrequest-Limit). Keine fachliche Testassertion verändert. |
| `tests/uploads.test.js` | Env-Parameter von `R2_*` (S3) auf `UPLOAD_SIGNING_SECRET` + `PUBLIC_CDN_URL` umgestellt; URL-Formatprüfung von S3-Virtual-Host auf `/api/uploads/put/...` angepasst. |
| `tests/storyGraph.test.js` & `tests/storylets.test.js` | Importe zeigen direkt auf die portierten TypeScript-Module in `api/src/games/storyGraph.ts` und `api/src/games/storyEngine.ts` (Node 24 Type-Stripping). |

### 2.3 Neu hinzugefügte Tests

- **`tests/auth.test.js`:** Latenztest für PBKDF2-Login (`< 500 ms` End-to-End).
- **`tests/uploads.test.js`:** 6 neue Tests für den signierten R2-`PUT`-Upload (`/api/uploads/put/<key>`): gültiges JPEG landet in R2, gefälschte Signatur → `403`, abgelaufene URL → `403`, falscher `Content-Type` (Stored-XSS-Schutz) → `400`, abweichende Dateigröße → `400`, getarnte HTML-Datei mit falschen Magic Bytes → `400`.
- **`tests/asyncerrors.test.js`:** Test, dass Fehlerinjektions-Routen (`/__test__/...`) bei `ENVIRONMENT=production` selbst bei gesetztem `TRINKDUELL_ENABLE_FAULT_ROUTE=1` mit `404` abgelehnt werden.
- **`tests/gamerooms.test.js`:** Test für `ETag` und `If-None-Match` → `304 Not Modified` beim Raum-Polling.

### 2.4 Nachweis „Teste deine Tests“ (3 absichtliche Mutationstests)

Alle drei Fehler wurden einzeln eingebaut, gegen die Testsuite laufen gelassen (Suite wurde wie erwartet **rot**) und danach wieder vollständig rückgängig gemacht:

1. **Mutation 1 – Rate Limiting deaktiviert (`api/src/rateLimit.ts`):**
   - `rateLimitHit` gab bei `row.count > max` fälschlich `{ allowed: true }` zurück.
   - `node --test tests/auth.test.js` → **ROT** (`blockt wiederholte Fehlanmeldungen auf einen Account` scheiterte: `AssertionError: Nach genug Fehlversuchen muss 429 kommen`).
2. **Mutation 2 – Gruppen-Mitgliedschaftsprüfung entfernt (`api/src/routes/helpers.ts`):**
   - `getGroupIfMember` gab die Gruppe auch für Nicht-Mitglieder zurück.
   - `node --test tests/authorization.test.js` → **ROT** (3 Tests gescheitert: `lässt nur Mitglieder den Gruppenchat lesen und schreiben` `200 !== 403`, `lässt Quests nur in der eigenen Gruppe anlegen und sehen` `201 !== 403`, `beschränkt Posts auf den eigenen Kontext` `201 !== 403`).
3. **Mutation 3 – Upload-HMAC-Signaturprüfung deaktiviert (`api/src/storage.ts`):**
   - `verifyUploadSignature` gab pauschal `true` zurück.
   - `node --test tests/uploads.test.js` → **ROT** (`weist eine gefälschte Signatur mit 403 ab` scheiterte: `200 !== 403`).

---

## 3. PBKDF2-Benchmark & CPU-Budget (Free Plan: 10 ms CPU/Request)

### 3.1 Reine WebCrypto-CPU-Messung (`crypto.subtle.deriveBits`, PBKDF2-SHA256, je 10 Durchläufe)

| Iterationen | Durchschnitt | Median (p50) | Maximum | 2× Aufruf (`change-password`) |
|---:|---:|---:|---:|---:|
| `10_000` | 1,34 ms | 1,20 ms | 2,66 ms | ~2,7 ms |
| **`25_000` (gewählt)** | **3,16 ms** | **3,10 ms** | **4,81 ms** | **~6,3 ms (< 10 ms)** |
| `50_000` | 6,23 ms | 6,12 ms | 8,42 ms | ~12,5 ms (> 10 ms!) |
| `100_000` | 12,35 ms | 11,89 ms | 14,70 ms | ~24,7 ms (> 10 ms!) |

### 3.2 End-to-End-Messung in `wrangler dev` bei `PBKDF2_ITERATIONS = 25_000`

- `POST /api/auth/register`: **36,91 ms** Wall-Time (inkl. D1-Schreibzugriff + JWT-Signatur)
- `POST /api/auth/login` (Mittelwert über 5 Aufrufe): **16,04 ms** (`15,36 ms` – `16,53 ms`)
- `POST /api/auth/change-password`: **26,44 ms** (2× PBKDF2 + D1-Update)

### 3.3 Entscheidung & Upgrade-Pfad

- **Gewählt:** `PBKDF2_ITERATIONS = 25_000` in `api/src/auth/password.ts`.
- **Begründung:** `POST /api/auth/change-password` führt PBKDF2 **zweimal** in einem Request aus (altes Passwort prüfen + neues hashen). Bei `50_000` überschreitet allein die Krypto-Zeit das 10-ms-CPU-Limit des Free Plans (~12,5 ms). Mit `25_000` bleiben sowohl Login/Register (~3,2 ms CPU) als auch `change-password` (~6,3 ms CPU) sicher unter 10 ms und deutlich über der Untergrenze von 10.000 Iterationen.
- **Zukunftssicherer Hash:** Format `pbkdf2-sha256$<iterations>$<salt-b64>$<hash-b64>`. Sobald auf **Workers Paid** (bis 30 s CPU) gewechselt wird, reicht es, `PBKDF2_ITERATIONS` auf `100_000` anzuheben — `needsRehash()` aktualisiert bestehende Hashes beim nächsten Login automatisch und transparent.

---

## 4. Secrets & Vars vor dem Produktiv-Deploy

### 4.1 Secrets (per `wrangler secret put` setzen — niemals ins Repo!)

| Secret | Pflicht | Erzeugung / Hinweis |
|---|---|---|
| `JWT_SECRET` | **Ja** (≥ 32 Zeichen) | z. B. `openssl rand -hex 32`. Signiert alle Session-JWTs (HS256). |
| `UPLOAD_SIGNING_SECRET` | **Ja** (≥ 16 Zeichen, empfohlen 64 Hex) | Eigenes Secret (`openssl rand -hex 32`), **nicht** identisch mit `JWT_SECRET`. Signiert kurzlebige Upload-PUT-URLs. |
| `RESEND_API_KEY` | Optional | Resend-API-Schlüssel für Passwort-Reset-E-Mails. Ohne Key greift der Beta-Rückfall (in Produktion ohne Code im Log). |
| `RESEND_FROM_EMAIL` | Optional | Absenderadresse für Resend (Standard: `TrinkDuell <onboarding@resend.dev>`). |

### 4.2 Vars in `api/wrangler.jsonc` (bereits konfiguriert, nicht geheim)

| Variable | Aktueller Wert | Hinweis |
|---|---|---|
| `ENVIRONMENT` | `"production"` | Deaktiviert u. a. Test-Fault-Routen, E-Mail-Reset-Debug-Codes und `X-Forwarded-For`-Vertrauen. |
| `ALLOWED_ORIGINS` | `"https://webapp.trinkduell.com,https://cloud.trinkduell.com,http://localhost:8081,http://localhost:19006"` | Bei Bedarf für Produktion um die `localhost`-Einträge reduzieren, sobald kein lokales Web-Debugging gegen Prod mehr nötig ist. |
| `ADMIN_USER_IDS` | `""` | Nach Registrierung des Betreiber-Kontos mit dessen Nutzer-ID befüllen. |
| `PUBLIC_CDN_URL` | `"https://cdn.trinkduell.com"` | Öffentliche R2-Custom-Domain für gespeicherte Avatare & Beweisfotos. |
| `PUBLIC_API_URL` | `"https://api.trinkduell.com"` | Basis-URL, die der Worker in signierte Upload-PUT-URLs schreibt. |

---

## 5. Exakte Befehlsfolge für den Produktiv-Deploy

Voraussetzung: `wrangler login` im Konto `7229f2afbe207675df66779a25ce4f21`, Branch `feature/cloudflare-api` geprüft und nach `main` gemergt (oder direkt aus dem ausgecheckten Branch deployt).

```bash
cd api

# 1. Abhängigkeiten prüfen (falls frisch geklont)
npm ci

# 2. D1-Schema + Seed-Katalog auf die Produktiv-D1-Datenbank anwenden
#    (trinkduell-db / 3acf5507-7739-4e41-832e-7130b002f16d, EU-Jurisdiktion)
npx wrangler d1 migrations apply DB --remote

# 3. Pflicht-Secrets setzen (jeweils eigenes Secret generieren, z. B. `openssl rand -hex 32`)
npx wrangler secret put JWT_SECRET
npx wrangler secret put UPLOAD_SIGNING_SECRET

# Optional: E-Mail-Versand via Resend aktivieren
# npx wrangler secret put RESEND_API_KEY
# npx wrangler secret put RESEND_FROM_EMAIL

# 4. Worker deployen
npx wrangler deploy

# 5. Smoke-Test über workers.dev
curl -i https://trinkduell-api.<deine-subdomain>.workers.dev/api/health
# Erwartet: HTTP 200  {"ok":true}
```

### 5.1 Umstellung auf `api.trinkduell.com` & Nacharbeiten

1. Im Cloudflare-Dashboard unter **Workers & Pages → `trinkduell-api` → Settings → Domains & Routes** die Custom Domain `api.trinkduell.com` hinzufügen (und zuvor bzw. zeitgleich den alten DNS-CNAME des Cloudflare Tunnels entfernen).
2. Smoke-Test auf der Produktiv-Domain:
   ```bash
   curl -i https://api.trinkduell.com/api/health
   curl -i https://api.trinkduell.com/api/uploads/status
   ```
3. In der App mit dem Betreiber-Konto registrieren, die erzeugte `id` aus D1 auslesen (`npx wrangler d1 execute DB --remote --command "SELECT id, name FROM users;"`), in `ADMIN_USER_IDS` eintragen (Dashboard oder `api/wrangler.jsonc`) und einmal neu deployen (`npx wrangler deploy`).
4. **Rollback im Fehlerfall:**
   ```bash
   cd api
   npx wrangler deployments list
   npx wrangler rollback
   ```
   *(Hinweis: `wrangler rollback` setzt den Worker-Code zurück, nicht die D1-Migrationen.)*

---

## 6. Bewusste Abweichungen vom alten API-Vertrag

**Ziel: Keine brechenden Abweichungen — erreicht.** Sämtliche Endpunkte, HTTP-Statuscodes, Validierungsregeln, Antwortstrukturen und Autorisierungsprüfungen der bestehenden 456-Test-Suite wurden 1:1 erhalten.

Zwei rein interne bzw. nicht-brechende Infrastruktur-Details seien der Transparenz halber dokumentiert:
1. **`POST /api/uploads/presign` (Upload-Ziel-URL):** Antwortstruktur (`{ uploadUrl, publicUrl, key, expiresIn, requiredHeaders }`) ist identisch; `uploadUrl` zeigt nun statt auf den R2-S3-Endpunkt auf den Worker selbst (`https://api.trinkduell.com/api/uploads/put/<key>?exp=...&ct=...&len=...&sig=...`). `src/services/upload.ts` wurde geprüft — der Client führt schlicht `fetch(uploadUrl, { method: "PUT", ... })` aus und funktioniert ohne jede Änderung weiter. Vorteil: kein `@aws-sdk/*`, keine R2-S3-Keys, keine Bucket-CORS-Regel, zusätzliche Magic-Byte-Prüfung gegen Stored-XSS.
2. **`GET /api/admin/stats` (`server`-Objekt):** Da es in Workers keinen persistenten Node-Prozess gibt, meldet `server` nun `nodeVersion: "cloudflare-workers"`, `runtime: "cloudflare-workers"`, `memoryUsageMb: 0`, `isPgMode: false` und die Isolate-Laufzeit als `uptimeSeconds`. Alle Felder sind weiterhin typkompatibel vorhanden.
3. **Passwort-Hashes (Neustart mit leerer DB):** Wie im Auftrag (Abschnitt 2) festgelegt, startet D1 frisch ohne Übernahme alter bcrypt-Hashes — alle neuen Konten nutzen PBKDF2-SHA256.

---

## 7. Offene Fragen an den Betreiber

1. **Bundle-ID / Android-Package (`app.json`) — BITTE VOR DEM ERSTEN STORE-UPLOAD ENTSCHEIDEN:**
   In `app.json` steht aktuell `com.seb2n56.TrinkDuell` (`ios.bundleIdentifier` und `android.package`), dein GitHub-Name lautet jedoch `seb2n76`. Nach dem ersten Upload in den App Store oder die Google Play Console ist diese Kennung dauerhaft unveränderlich.
   → Soll `com.seb2n56.TrinkDuell` bleiben oder noch vor dem ersten Store-Upload auf z. B. `com.seb2n76.trinkduell` / `com.trinkduell.app` geändert werden?
2. **Datenschutzerklärung (`src/app/legal/privacy.tsx`) rechtlich prüfen:**
   Abschnitt 6 wurde als **Entwurf** auf Cloudflare Workers, D1 (EU-Jurisdiktion) und R2 umgeschrieben; der Dateikopf weist auf den AVV/DPA mit Cloudflare hin. Bitte vor Store-Einreichung juristisch prüfen lassen und sicherstellen, dass `https://webapp.trinkduell.com/legal/privacy` öffentlich erreichbar ist.
3. **E-Mail-Versand über Resend (`RESEND_API_KEY`):**
   Soll Resend direkt beim Erst-Deploy eingerichtet werden (für Passwort-Resets mit eigener Absenderdomain `trinkduell.com`), oder zunächst ohne Resend gestartet werden?
4. **Aufräumen des Alt-Backends (`server/`):**
   Soll nach erfolgreichem Produktiv-Smoke-Test ein eigener Aufräum-Commit folgen, der `server/`, `docker-compose.yml`, `auto-update.sh`, `backup.sh` und die alten Express/Postgres/S3-Abhängigkeiten aus der Root-`package.json` entfernt? (Ist bereits in `docs/NAECHSTE_SCHRITTE.md` vorgemerkt.)
