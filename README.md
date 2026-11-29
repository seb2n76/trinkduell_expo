# TrinkDuell

**TrinkDuell** ist eine soziale Spiele- und Getränke-Tracker-App für Freunde (ab 18 Jahren) — mit Ranglisten, Gruppen, Events, Quests, Feed, optionaler Karte, Barcode-Scanner und 8 Partyspielen (inkl. Story-Engine). Die App setzt auf einen verantwortungsvollen Rahmen mit Hydrations-Bonus (+25 % XP nach Wasser) und freiwilligen Spiel-Alternativen.

## Architektur

| Bereich | Ordner | Technologie / Ziel |
|---|---|---|
| Mobile & Web-App | `src/` | Expo SDK 55, React Native 0.83, TypeScript, NativeWind, expo-router (`cloud.trinkduell.com` / `webapp.trinkduell.com` auf Cloudflare Workers Static Assets) |
| Backend-API | `api/` | Cloudflare Worker `trinkduell-api` (Hono, TypeScript), D1 (EU), R2 (`cdn.trinkduell.com`), Durable Objects (`GameRoom`), Cron Triggers (`https://api.trinkduell.com`) |
| Landingpage & Rechtstexte | `site/` | Statischer Cloudflare Worker `trinkduell-site` (`https://trinkduell.com`), Rechtstexte aus gemeinsamer Quelle (`src/legal/content.ts`) |
| Automatisierte Tests | `tests/` | `node:test` gegen echten lokalen `wrangler dev --local` (D1 + R2 + Durable Objects) |

## Lokal starten

Voraussetzung: Node.js 22+ (empfohlen Node 24) und npm.

```bash
# 1. Abhängigkeiten installieren (App + Worker)
npm install
npm --prefix api install

# 2. Lokale Worker-Secrets anlegen (Datei api/.dev.vars ist gitignored)
cp api/.dev.vars.example api/.dev.vars

# 3. Lokale D1-Datenbank migrieren & seeden
npm --prefix api run db:migrate:local

# 4. API-Worker lokal starten (http://localhost:8787)
npm run api:dev

# 5. App im zweiten Terminal starten
#    Hinweis: Fuer lokale API in src/services/config.ts kurz ACTIVE_ENV = "local"
#    setzen (und vor einem Commit wieder auf "production" zurueckstellen!).
npx expo start --web
```

## Tests & Qualitätssicherung

```bash
npm test                          # volle Testsuite gegen lokalen Cloudflare Worker
npx tsc --noEmit                  # Typprüfung Expo-App
npm --prefix api run typecheck    # Typprüfung Cloudflare Worker
npx eslint src/ tests/ api/src/   # Linting
npm --prefix api run check        # Wrangler Bundle-Dry-Run
```

## Dokumentation

- [`docs/PROJEKTUEBERGABE.md`](./docs/PROJEKTUEBERGABE.md) — Architektur, Konventionen und bekannte Fallen
- [`docs/CLOUDFLARE_DEPLOYMENT.md`](./docs/CLOUDFLARE_DEPLOYMENT.md) — Bindings, Secrets, D1-Migrationen, Deploy, Backups, Rollback & Free-Plan-Limits
- [`docs/NAECHSTE_SCHRITTE.md`](./docs/NAECHSTE_SCHRITTE.md) — Aktuelle Arbeitsliste
- [`docs/EMAIL_SETUP.md`](./docs/EMAIL_SETUP.md) — E-Mail-Versand für Passwort-Resets
- [`docs/store/`](./docs/store/) — Store-Texte, Review-Notizen, Datenschutz- und Altersfreigabe-Angaben für App Store & Google Play
