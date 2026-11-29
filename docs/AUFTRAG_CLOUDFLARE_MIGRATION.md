# Auftrag: Backend von Home-Server auf Cloudflare Workers umziehen

**Erstellt:** 29.11.2026 · Basis: Commit `29cb04c` + nicht committete Story-Engine-v3-Arbeit
**Für:** einen KI-Coding-Agenten, der das ohne Vorwissen umsetzt.
**Danach:** Deploy, Secrets, Domain-Routing und Abschaltung des Tunnels übernimmt
ein zweiter Agent bzw. der Betreiber — **nicht du** (siehe Abschnitt 9).

Lies vorher: `docs/PROJEKTUEBERGABE.md` (v. a. Abschnitt 3 „Fallen") und
`AGENTS.md` (Expo-Doku v55). Viele Regeln dort gelten weiter, einige fallen mit
diesem Umbau weg — das ist unten jeweils gesagt.

---

## 1. Ausgangslage

| | Stand |
|---|---|
| App | Expo SDK 55 / RN 0.83 / expo-router, läuft auf Android + iPhone (Dev/EAS-Builds), **noch nicht im Store** |
| Backend | Express 4, `server/index.js` (~4100 Zeilen, 91 Routen), `server/db.js` (~2500 Zeilen, Postgres **und** JSON-Datei-Fallback), `server/gameRooms.js` (Spielräume, In-Memory-Map + DB-Persistenz), `server/games/*` (Story-Engine) |
| Hosting bisher | Proxmox-LXC beim Betreiber zu Hause, Docker Compose (Postgres 15 + Node), öffentlich über Cloudflare Tunnel als `https://api.trinkduell.com` |
| **Problem** | Der Home-Server ist weg. `api.trinkduell.com` liefert **HTTP 530** (Tunnel-Ursprung nicht erreichbar). Die App ist damit komplett offline. |
| Web-App | `cloud.trinkduell.com` (Worker `trinkduell-expo`, Static Assets, läuft) und `webapp.trinkduell.com` (Netlify, läuft) |
| Bilder | R2-Bucket `trinkduell-uploads`, öffentlich als `cdn.trinkduell.com` |
| Tests | `npm test` → **446/446 grün** (Stand 29.11.2026). Jede Testdatei startet den echten Server als Kindprozess und testet über HTTP. |

**Entscheidungen des Betreibers (fest, nicht neu verhandeln):**

1. **Neustart ohne Altdaten.** Keine Migration aus Postgres. Alle Beta-Nutzer
   registrieren sich neu.
2. **Kostenloser Workers-Plan.** Kein Workers Paid. Daraus folgen harte
   Grenzen: **10 ms CPU pro Request**, 50 Subrequests pro Request, D1 Free
   (5 M Reads / 100 k Writes pro Tag), Durable Objects nur mit SQLite-Storage.
3. **Alles auf Cloudflare.** Kein externer Datenbank-Anbieter, kein Container.

**Bereits angelegt (vom Betreiber-Agenten):**

| Ressource | Wert |
|---|---|
| Cloudflare-Konto | `7229f2afbe207675df66779a25ce4f21` |
| Zone | `trinkduell.com` (aktiv, im selben Konto) |
| D1-Datenbank | `trinkduell-db`, ID `3acf5507-7739-4e41-832e-7130b002f16d`, **Jurisdiction EU** |
| R2-Bucket | `trinkduell-uploads` (existiert, Custom Domain `cdn.trinkduell.com` aktiv) |

---

## 2. Ziel

Ein neuer Worker **`trinkduell-api`** im Ordner **`api/`** des Repos, der die
bestehende HTTP-API **vertragsgleich** bereitstellt — gleiche Pfade, gleiche
Methoden, gleiche Statuscodes, gleiche JSON-Formen, gleiche Fehlerform, gleiche
Header, auf die der Client reagiert (z. B. das ETag der Spielraum-Abfrage).

**Warum vertragsgleich:** Die schon installierten Builds auf den Handys haben
`https://api.trinkduell.com` fest eingebaut (`src/services/config.ts`). Wenn
der neue Worker unter genau dieser Domain dieselbe API spricht, funktionieren
sie ohne neuen Build weiter. Jede Abweichung im Vertrag ist ein Bug.

**Messlatte:** Die vorhandene Testsuite (`tests/*.test.js`) läuft gegen den
Worker (lokal über `wrangler dev`) und ist grün. Tests dürfen nur dort
angepasst werden, wo sie Interna des alten Servers voraussetzen (JSON-Datei,
`process.env`, Node-Prozess) — **nie** an einer Zusicherung über das
Verhalten der API. Wo du eine Verhaltenszusicherung ändern musst, begründe es
im Commit und in der Übergabe.

---

## 3. Zielarchitektur

```
api/
  wrangler.jsonc
  package.json            (wrangler, hono, ggf. jose — sonst keine Laufzeit-Abhängigkeiten)
  tsconfig.json
  migrations/
    0001_init.sql         (SQLite-Schema, aus server/schema.sql + initPgSchema() abgeleitet)
    0002_seed.sql         (eingebauter Getränkekatalog, Standard-Schnellwahl usw.)
  src/
    index.ts              (fetch + scheduled, Hono-App)
    routes/*.ts           (nach Bereichen aufgeteilt: auth, users, drinks, logs, feed, friends, groups, chat, events, quests, games, uploads, moderation, admin)
    db/*.ts               (Datenzugriff auf D1, ersetzt server/db.js)
    auth/password.ts      (PBKDF2 über WebCrypto)
    auth/jwt.ts           (HS256 über WebCrypto)
    rateLimit.ts
    push.ts, email.ts, storage.ts
    games/GameRoom.ts     (Durable Object, eins pro Raumcode)
    games/storyEngine.ts, storyGraph.ts, template.ts (portiert aus server/games)
```

### 3.1 Framework

**Hono** auf Workers (TypeScript). Express läuft dort nicht sinnvoll, und
`nodejs_compat` + Express-Shim kostet CPU, die der Free-Plan nicht hat. Die
Routenlogik wird 1:1 übertragen, nicht neu erfunden — die Validierungs- und
Autorisierungsregeln in `server/index.js` sind über viele Runden gehärtet und
durch Tests belegt. Kommentare, die eine Regel begründen, mitnehmen.

Achtung Routen-Reihenfolge (Falle 3.1 der Übergabe) gilt in Hono genauso:
konkrete Pfade (`/api/users/me`, `/api/users/search`) vor `/api/users/:id`.

Zentrale Fehlerbehandlung über `app.onError` — gleiche Fehlerform und gleiche
„verrät keine Interna"-Regel wie bisher (`tests/validation.test.js`). Das
`wrapAsync`-Konstrukt entfällt, Hono fängt Promise-Fehler selbst.

### 3.2 Datenbank: D1 (SQLite)

- Binding `DB`, Datenbank `trinkduell-db` (ID oben).
- Schema aus `server/schema.sql` **plus** allen `ALTER TABLE … ADD COLUMN` in
  `initPgSchema()` (`server/db.js`) zu **einem** sauberen SQLite-Schema in
  `migrations/0001_init.sql` zusammenführen. Es gibt keine Altdaten, also keine
  Upgrade-Pfade nötig. Indizes mitnehmen (inkl. `idx_messages_receiver_time`,
  `idx_messages_group_time`).
- Typen übersetzen: `JSONB`/Arrays → `TEXT` mit JSON, `BOOLEAN` → `INTEGER`
  0/1, `TIMESTAMP` → ISO-String oder Epoch-ms (eine Konvention, durchgehend —
  prüfe, was der Client heute bekommt, und liefere genau das aus).
  `GREATEST` → `MAX(a, b)`, `ILIKE` → `LIKE` mit `lower()` (Umlaute beachten),
  `NOW()` → Wert aus dem Worker übergeben.
- `ON CONFLICT … DO UPDATE` gibt es in SQLite ebenfalls — Upsert-Semantik
  1:1 übernehmen.
- **Der JSON-Datei-Modus entfällt komplett.** Damit ist die Falle „jede
  Änderung in beiden DB-Zweigen" erledigt. Nicht nachbauen.
- `ON DELETE CASCADE` funktioniert in D1 (Foreign Keys sind aktiv) — die
  Warnung zu `drinks`/`drink_logs` aus der Übergabe gilt weiter.
- Mehrschrittige Schreibvorgänge mit `env.DB.batch([...])` (atomar), nicht mit
  einzelnen `run()`-Aufrufen hintereinander.
- Seeds (`DEFAULT_QUICK_PICKS`, eingebaute Getränke inkl. der zwei
  ausgeblendeten Dubletten mit `hidden = 1`) in `0002_seed.sql`. Die
  Einmal-Skripte `server/migrate-*.js` sind damit überflüssig.
- Free-Plan-Writes (100 k/Tag) im Blick behalten: kein Schreiben pro
  Lese-Request (z. B. „zuletzt gesehen" nur, wenn sich der Wert ändert oder
  höchstens alle paar Minuten).

### 3.3 Spielräume: Durable Object `GameRoom`

`server/gameRooms.js` hält Räume in einer Prozess-Map und persistiert sie in
der DB, TTL 3 h, Aufräumen per `setInterval`. Auf Workers gibt es keinen
geteilten Prozessspeicher → **ein SQLite-Durable-Object pro Raumcode**
(`idFromName(code)`), wie im Schwesterprojekt `C:\Projekte\pizzaTimer\worker`
(`src/room.ts` — dort abschauen, das Muster läuft produktiv auf dem Free-Plan).

- Der Worker validiert Auth, leitet Raum-Requests an das DO weiter.
- Das DO serialisiert Zugriffe → simultane Auflösung und Phasenwechsel sind
  ohne Race Conditions.
- TTL und Phasen-Timer über **DO-Alarme**, nicht über Cron.
- Codevergabe: Code erzeugen, DO fragen „existierst du schon?", bei Kollision
  neu würfeln.
- Spiel-XP, Settlements und Tagesobergrenze (300 Punkte) schreibt das DO über
  `env.DB` in D1 — es hat dieselben Bindings.
- ETag/`If-None-Match`-Verhalten der Raumabfrage exakt beibehalten — der
  Client pollt (`src/services/polling.ts`) und spart damit Antworten.
- Story-Dateien (`server/games/stories/*.json`) **statisch importieren**
  statt `fs.readdirSync`. `validateGraph()` beim Modulstart laufen lassen;
  eine ungültige Story darf den Worker nicht abstürzen lassen, sie wird nur
  nicht angeboten (wie bisher).

### 3.4 Authentifizierung

- **JWT** HS256 über WebCrypto (`hono/jwt` oder `jose`), gleiche Claims,
  gleiche Laufzeit (30 Tage), gleicher Mechanismus zum Invalidieren aller
  anderen Sitzungen bei Passwortänderung/-reset (im alten Code nachsehen, wie
  das gelöst ist, und identisch nachbauen). Secret: `JWT_SECRET` (≥ 32
  Zeichen, Worker verweigert den Start bzw. jede Auth ohne gültiges Secret).
- **Passwörter: PBKDF2-SHA256 über `crypto.subtle`** statt bcrypt. bcryptjs in
  reinem JS sprengt das 10-ms-CPU-Limit des Free-Plans.
  - Format: `pbkdf2-sha256$<iterationen>$<salt-b64>$<hash-b64>` — die
    Iterationszahl steht im Hash, damit sie später angehoben werden kann
    (beim nächsten erfolgreichen Login neu hashen, falls kleiner als der
    aktuelle Sollwert).
  - Iterationszahl **messen, nicht raten:** im deployten Zustand ist das nicht
    deine Aufgabe, aber lokal mit `wrangler dev` die CPU-Zeit von Login und
    Registrierung grob ermitteln und einen Wert wählen, bei dem ein Login
    deutlich unter 10 ms CPU bleibt. Untergrenze 10 000. Wert als Konstante mit
    Kommentar, warum er so ist, und Hinweis, dass er bei Wechsel auf Workers
    Paid auf 100 000 (WebCrypto-Maximum) gehoben werden soll.
  - Vergleich in konstanter Zeit.
- Altersgate 18+, Passwort-Reset (Resend optional, sonst Beta-Rückfall wie
  bisher), Kontolöschung — Verhalten unverändert.

### 3.5 Rate Limiting

Bisher In-Memory pro IP **und** pro Konto. In Workers gibt es keinen
gemeinsamen Speicher zwischen Instanzen.

- Die sicherheitsrelevanten Limits (Login, Registrierung, Reset-Code,
  Passwortänderung — pro IP **und** pro Konto) mit **denselben Schwellen und
  Fenstern** in einer D1-Tabelle `rate_hits` (Schlüssel, Fensterbeginn,
  Zähler) umsetzen. Die Tests prüfen die genauen Schwellen.
- Optional zusätzlich die Rate-Limiting-Bindings (`ratelimits` in
  wrangler.jsonc, Perioden nur 10 oder 60 s) als grober Schutz vor Flut —
  siehe pizzaTimer.
- **Client-IP:** `CF-Connecting-IP`. `X-Forwarded-For` nur auswerten, wenn
  `ENVIRONMENT` = `test` ist (die Tests simulieren damit verschiedene
  Rechner). In Produktion ist `X-Forwarded-For` fälschbar.

### 3.6 Bild-Uploads

Bisher: Server signiert eine S3-URL (`@aws-sdk`), Client lädt direkt zu R2.
Das braucht R2-S3-Zugangsdaten (lagen auf dem toten Server) und eine
CORS-Regel am Bucket.

Neu: **R2-Binding `UPLOADS`**, und der Worker signiert seine eigene URL.

1. Die bestehende „Upload-URL anfordern"-Route liefert dieselbe JSON-Form wie
   bisher, aber die Upload-URL zeigt auf den Worker selbst:
   `https://api.trinkduell.com/api/uploads/put/<key>?exp=…&sig=<HMAC>`.
   Die öffentliche Bild-URL bleibt `https://cdn.trinkduell.com/<key>`.
2. Eine neue `PUT`-Route prüft Signatur, Ablauf, Content-Type, Größe und
   Magic Bytes (dieselben Prüfungen wie heute, `tests/uploads.test.js`) und
   schreibt per `env.UPLOADS.put()`.
3. Löschen (Beitrag löschen, Avatar ersetzen) per `env.UPLOADS.delete()`.
4. Prüfe `src/services/upload.ts`: wenn der Client die URL nur durchreicht,
   ist **keine** Client-Änderung nötig. Wenn doch, minimal halten und
   begründen — alte Builds müssen weiter funktionieren.
5. `@aws-sdk/*` wird im Worker nicht verwendet.
6. `server/cleanup-r2.js` (verwaiste Objekte) → Cron-Job, siehe 3.8.

Signatur-Secret: `UPLOAD_SIGNING_SECRET` (eigenes Secret, nicht das JWT-Secret).

### 3.7 Push, E-Mail

- `server/push.js` (Expo Push API über `fetch`) übernehmen. Versand mit
  `c.executionCtx.waitUntil(...)`, damit die Antwort nicht wartet.
  **Gebündelt** senden (Expo nimmt bis zu 100 Nachrichten pro Request) —
  wegen des Subrequest-Limits.
- `server/email.js` (Resend über `fetch`) übernehmen. `RESEND_API_KEY` ist
  optional; ohne Key bleibt der bisherige Beta-Rückfall.

### 3.8 Zeitgesteuerte Aufgaben (Cron Triggers)

Alles, was heute an `setInterval` hängt, plus Aufräumarbeiten:

- abgelaufene `rate_hits` löschen
- abgelaufene Reset-Codes löschen
- verwaiste R2-Objekte (Logik aus `cleanup-r2.js`), höchstens 1× täglich

Raum-TTL läuft über DO-Alarme, nicht hier.

### 3.9 Konfiguration (`api/wrangler.jsonc`)

```jsonc
{
  "name": "trinkduell-api",
  "main": "src/index.ts",
  "compatibility_date": "2026-11-01",
  "workers_dev": true,
  "observability": { "enabled": true },
  "vars": {
    "ENVIRONMENT": "production",
    "ALLOWED_ORIGINS": "https://webapp.trinkduell.com,https://cloud.trinkduell.com,http://localhost:8081,http://localhost:19006",
    "ADMIN_USER_IDS": "",
    "PUBLIC_CDN_URL": "https://cdn.trinkduell.com",
    "PUBLIC_API_URL": "https://api.trinkduell.com"
  },
  "d1_databases": [
    { "binding": "DB", "database_name": "trinkduell-db", "database_id": "3acf5507-7739-4e41-832e-7130b002f16d", "migrations_dir": "migrations" }
  ],
  "r2_buckets": [{ "binding": "UPLOADS", "bucket_name": "trinkduell-uploads" }],
  "durable_objects": { "bindings": [{ "name": "GAME_ROOMS", "class_name": "GameRoom" }] },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["GameRoom"] }],
  "triggers": { "crons": ["17 3 * * *", "*/30 * * * *"] }
  // KEINE "routes" / custom_domain eintragen — das Routing auf
  // api.trinkduell.com macht der Betreiber-Agent nach der Abnahme.
}
```

Prüfe die tatsächlichen Standard-Origins in `server/index.js`
(`DEFAULT_ALLOWED_ORIGINS`) und übernimm sie. Secrets (`JWT_SECRET`,
`UPLOAD_SIGNING_SECRET`, optional `RESEND_API_KEY`) kommen **nicht** in die
Datei. Für lokal: `api/.dev.vars` (gitignoren!) und `api/.dev.vars.example`
(committen, mit Platzhaltern).

Logs: keine E-Mail-Adressen, Passwörter, Tokens oder Koordinaten loggen.
Der Reset-Code darf nur bei `ENVIRONMENT=test` im Log stehen (die Tests lesen
ihn dort).

---

## 4. Tests umstellen

`tests/helpers/server.js` startet heute `node server/index.js` mit einer
Wegwerf-`db.json`. Umbauen auf:

- `wrangler dev` im Ordner `api/` auf freiem Port, `--local`,
  `--persist-to <tmpdir>` pro Testdatei (frische lokale D1/R2/DO),
  `--var ENVIRONMENT:test` und Test-Secrets.
- Vor dem Start `wrangler d1 migrations apply DB --local --persist-to <tmpdir>`.
- Bereit-Erkennung über einen Health-Endpoint (gibt es `/api/health`? sonst
  anlegen, ohne Auth, ohne Interna).
- Fehlerinjektions-Routen (`TRINKDUELL_ENABLE_FAULT_ROUTE`) → nur bei
  `ENVIRONMENT=test` registrieren. Der Test „existieren ohne Flag nicht" muss
  weiter gelten (Worker mit `ENVIRONMENT=production` lokal starten).
- Tests, die `db.json` direkt lesen oder schreiben, auf API-Aufrufe oder
  `wrangler d1 execute --local` umstellen.
- Wenn `wrangler dev` pro Datei zu langsam wird: Parallelität begrenzen
  (`node --test --test-concurrency=4`), nicht die Isolation aufgeben.

Zusätzlich neu:

- `tests/storyGraph.test.js` und `tests/storylets.test.js` testen reine Logik
  — die portierten TS-Module dort direkt importierbar halten oder die Tests
  auf die neuen Module zeigen lassen.
- Ein Test, dass ein Login lokal in vertretbarer Zeit durchläuft (PBKDF2).
- Ein Test für den signierten Upload: falsche Signatur, abgelaufen, falscher
  Typ, zu groß → abgewiesen; gültig → Objekt liegt in R2.
- **Teste deine Tests** (Regel aus der Übergabe): mindestens drei Lücken
  absichtlich einbauen (z. B. Rate Limit aus, Autorisierungsprüfung bei
  Gruppen raus, Signaturprüfung raus) und zeigen, dass die Suite rot wird.

---

## 5. Was außerhalb von `api/` zu ändern ist

1. **Vorab:** Die nicht committete Story-Engine-v3-Arbeit
   (`server/games/storyGraph.js`, `template.js`, geänderte `storyEngine.js`,
   `tests/storyGraph.test.js`, `docs/STORY_ENGINE_V3.md`) ist grün getestet.
   Zuerst als eigenen Commit sichern, **dann** portieren.
2. `src/services/config.ts`: URL bleibt `https://api.trinkduell.com`.
   `LOCAL_API_URL` auf den `wrangler dev`-Port (Standard 8787) umstellen. Die
   veralteten Proxmox-Kommentare ersetzen. `ACTIVE_ENV` bleibt `"production"`.
3. `app.json` – Store-Lücken (siehe 6.).
4. `src/app/legal/privacy.tsx`: Abschnitt zum Hosting ist falsch („selbst
   betriebener Server in Deutschland … Cloudflare Tunnel"). Neu: Cloudflare
   Workers, D1 mit EU-Jurisdiktion, R2. Formulierung als **Entwurf**
   kennzeichnen, die anwaltliche Prüfung bleibt Betreiber-Sache. Den
   Kommentar am Dateianfang (AVV mit Cloudflare) aktualisieren.
5. Doku:
   - neu `docs/CLOUDFLARE_DEPLOYMENT.md` (Aufbau, Bindings, Secrets,
     Migrationen, Deploy-Befehle, Rollback über `wrangler rollback`)
   - `docs/PROJEKTUEBERGABE.md`: Infrastruktur-Abschnitt, Fallen-Liste
     (was entfällt: JSON-Modus, docker-compose-Doppeleintrag, Auto-Update-Cron,
     R2-CORS; was neu ist: CPU-Limit, D1-Typen, DO-Muster)
   - `docs/NAECHSTE_SCHRITTE.md` aktualisieren
   - `docs/PROXMOX_DEPLOYMENT.md` mit Hinweis „abgelöst am …" versehen, nicht
     löschen.
6. **`server/` noch nicht löschen.** Es bleibt als Referenz, bis der Worker
   in Produktion abgenommen ist. Das Entfernen (inkl. `auto-update.sh`,
   `backup.sh`, Backend-Abhängigkeiten `express`, `pg`, `multer`,
   `@aws-sdk/*`, `bcryptjs`, `jsonwebtoken`, `cors` aus der Root-
   `package.json`) ist ein späterer, eigener Schritt — notiere ihn in
   `NAECHSTE_SCHRITTE.md`.
7. Root-`package.json`: Skripte `api:dev`, `api:test` ergänzen; `npm test`
   läuft die umgestellte Suite.

---

## 6. Store-Lücken (gleich mit erledigen)

1. **Android-Berechtigungen** in `app.json`: `RECORD_AUDIO`,
   `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` entfernen. Die App nimmt
   kein Audio auf (`recordAudioAndroid: false` steht schon im Kamera-Plugin),
   und die Speicher-Berechtigungen sind ab Android 13 wirkungslos und lösen in
   der Play-Console Rückfragen aus. Prüfen, ob `expo-image-picker` sie
   ohnehin selbst einträgt, und ggf. mit `blockedPermissions` sperren (Expo-
   Doku v55 lesen).
2. `NSCameraUsageDescription` nennt nur das Profilbild, die Kamera wird aber
   auch für Barcode und Beweisfotos benutzt → Text so fassen, dass alle drei
   Zwecke drinstehen (Apple lehnt unvollständige Begründungen ab). Plugin-
   Texte und `infoPlist` dürfen sich nicht widersprechen.
3. **Nicht ändern, nur melden:** Bundle-ID / Package ist
   `com.seb2n56.TrinkDuell`, der GitHub-Name ist `seb2n76`. Nach dem ersten
   Store-Upload ist die ID nicht mehr änderbar. Der Betreiber entscheidet —
   im Übergabebericht ausdrücklich nachfragen.

---

## 7. Regeln

- Deutsche UI-Texte; Code-Kommentare im Stil der jeweiligen Datei.
- Nach jeder Etappe: `npm test`, `npx tsc --noEmit` (App) und Typprüfung im
  `api/`-Ordner, `npx eslint src/ tests/ api/src/` → 0 Fehler.
- Kleine, thematische Commits auf einem Branch `feature/cloudflare-api`.
  Kein Push auf `main`, kein Force-Push.
- Keine echten Secrets ins Repo. Das Repo ist **öffentlich**.
- Bei Sicherheits- oder Datenschutzentscheidungen, die hier nicht festgelegt
  sind: nachfragen statt annehmen.

---

## 8. Reihenfolge (Vorschlag)

1. Story-Engine-v3 committen. Branch anlegen.
2. `api/` gerüsten, Schema + Seeds, Health-Route, Test-Helper umbauen, bis
   ein erster Test gegen `wrangler dev` grün ist.
3. Auth (PBKDF2, JWT, Rate Limiting) → `auth`, `changepassword`, `validation`.
4. Nutzer, Getränke, Logs, Schnellwahl, Barcode, Feed, Reaktionen.
5. Freunde, Gruppen, Einladungen, Chat/Ungelesen, Events/Quests, Moderation,
   Blockieren, Admin.
6. Uploads (R2-Binding, signierte URL).
7. Spielräume als Durable Object + Story-Engine.
8. Push, E-Mail, Cron.
9. App-Änderungen (config, privacy, app.json), Doku.
10. Gesamtsuite grün, Mutationstests, Übergabebericht.

---

## 9. Was du NICHT tust (macht der Betreiber-Agent danach)

- kein `wrangler deploy`, kein `wrangler d1 migrations apply --remote`,
  kein `wrangler secret put`
- keine DNS-/Routing-Änderungen, keine Custom Domain, Tunnel nicht anfassen
- nichts im Cloudflare-Dashboard

## 10. Übergabe

Am Ende `docs/UEBERGABE_CLOUDFLARE_API.md` mit:

- Testergebnis (Anzahl, Laufzeit) und welche Tests aus welchem Grund
  angepasst wurden
- gemessene CPU-Zeit Login/Registrierung lokal und gewählte PBKDF2-Iterationen
- Liste aller Secrets und Vars, die vor dem Deploy gesetzt werden müssen
- exakte Befehlsfolge für den Deploy (Migrationen remote, Secrets, Deploy)
- jede bewusste Abweichung vom alten API-Vertrag (Ziel: keine)
- offene Fragen an den Betreiber (mindestens: Bundle-ID)
