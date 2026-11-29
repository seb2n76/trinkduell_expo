# Übergabebericht – Store-Release 1.0 (`feature/release-1.0`)

**Stand:** 29.11.2026
**Branch:** `feature/release-1.0` (abgezweigt von `feature/cloudflare-api` @ `f5423e0`, da PR #2 beim Start noch nicht in `main` gemergt war; nach Merge von PR #2 sauber gegen `main` als PR stellbar)

---

## 1. Was erledigt wurde

### 1.1 Aufräumen nach dem Cloudflare-Umzug
- **`server/` vollständig entfernt**, ebenso `auto-update.sh`, `backup.sh`, `netlify.toml`.
- **Root-`package.json` & `package-lock.json` bereinigt:** alte Backend-Abhängigkeiten (`express`, `cors`, `pg`, `multer`, `bcryptjs`, `jsonwebtoken`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`) sowie Skripte `backend` und `reset-project` entfernt (88 Pakete aus `package-lock.json` abgebaut; `axios` bleibt, da `src/services/api.ts` und `src/services/sync.ts` es aktiv nutzen).
- **Expo-Vorlagenreste entfernt:** `assets/expo.icon/`, `assets/images/react-logo*.png`, `expo-badge*.png`, `expo-logo.png`, `tutorial-web.png`, ungenutzte `assets/images/tabIcons/`.
- **`README.md`** durch eine vollständige deutsche Projekt-README ersetzt.
- **`docs/PROXMOX_DEPLOYMENT.md`** und **`docs/AUFGABEN_FUER_GEMINI.md`** nach `docs/archiv/` verschoben; `docs/PROJEKTUEBERGABE.md`, `docs/NAECHSTE_SCHRITTE.md` und `docs/EMAIL_SETUP.md` auf reinen Cloudflare-Betrieb aktualisiert.
- **`tests/schema.test.js`** vom entfernten `server/schema.sql` auf statische Prüfung der D1-Migrationen unter `api/migrations/` umgestellt.
- **`api/wrangler.jsonc` (`ALLOWED_ORIGINS`):** `https://trinkduell.com` und `https://www.trinkduell.com` ergänzt, `http://localhost:*` aus Produktion entfernt (lokal in `api/.dev.vars.example` dokumentiert).

### 1.2 Beta raus & gemeinsame Rechtstext-Quelle (`src/legal/content.ts`)
- **Support-Adresse:** Platzhalter `[support@deine-domain.example]` und persönliche Gmail-Adresse in allen sichtbaren Rechtstexten, Hilfe-Screen und Website einheitlich auf **`support@trinkduell.com`** umgestellt.
- **Gemeinsame Quelle [`src/legal/content.ts`](../src/legal/content.ts):** Datenschutz, AGB, Impressum und FAQ liegen einmalig in `src/legal/content.ts` und speisen sowohl die App-Screens (`src/app/legal/*.tsx`, `src/app/help.tsx`) als auch die statische Landingpage (`site/build.mjs`).
- **Vollständige Rechtstexte:**
  - **Datenschutz:** deckt Konto/PBKDF2, Getränke-Logs, optionalen Standort (3 Modi, Standard aus), Fotos (clientseitige EXIF-/GPS-Entfernung), Chat, Push-Token, Meldungen/Blockierungen, Cloudflare-Server-Logs, Speicherdauer & Kontolöschung (In-App + `trinkduell.com/konto-loeschen`), Empfänger (Cloudflare EU-D1/Workers/R2/DO, Expo Push, Resend/Cloudflare Email, CARTO/OSM), DSGVO-Rechte und zuständige Aufsichtsbehörde (LfDI Baden-Württemberg) ab.
  - **AGB:** enthält ausdrückliche **Null-Toleranz-Regel** für anstößige Inhalte und missbräuchliche Nutzer (Apple-Richtlinie 1.2); `src/app/(auth)/register.tsx` holt per Pflicht-Checkbox explizit Zustimmung (18+, AGB inkl. Null-Toleranz, Datenschutz) ein.
  - **Entwurfs-Hinweis:** Alle „Beta-Phase“-Formulierungen wurden entfernt; der Entwurfs-Hinweis (*„abschließende anwaltliche Prüfung vor öffentlicher Store-Freigabe vorbehalten“*) bleibt wie vorgegeben bestehen, bis du die rechtliche Prüfung bestätigst.
- **Admin-/Moderations-Sichtbarkeit geprüft:** Der Menüeintrag „Admin-Konsole“ erscheint in `src/app/(tabs)/_layout.tsx` ausschließlich bei `dbUser?.isModerator === true`; serverseitig liefern `/api/admin/*` und `/api/reports` für Nicht-Admins `404`.
- **Version / Updates:** `app.json` steht auf `1.0.0`, `eas.json` behält `appVersionSource: "remote"` und `autoIncrement: true`; `expo-updates` wird nicht genutzt und bleibt sauber außen vor.

### 1.3 Store-Anforderungen im Code (Audit-Protokoll)

| Bereich | Befund | Maßnahme |
|---|---|---|
| **Alters-Gate 18+** | `AgeGate` umschließt in `src/app/_layout.tsx` die komplette App vor Login/Registrierung (Web + Nativ), zusätzlich Pflicht-Checkbox in `register.tsx`. | Verifiziert, nicht umgehbar. |
| **Apple 1.4.3 – Titel & Erfolge** | Level-100-Titel lautete **`"Alki"`** (`api/src/db/stats.ts`, `src/services/api.ts`, `src/services/mockData.ts`); `FRUEHSCHOPPEN` in `AchievementModal.tsx` enthielt „Kein Bier vor vier? Von wegen!“. | `"Alki"` überall in **`"Stammtisch-Legende"`** umbenannt; `FRUEHSCHOPPEN`-Text neutralisiert. Hydrations-Bonus (+25 % XP nach Wasser) & Erfolge (*Driver of the Night*, *Hydro-Homie*) verifiziert. |
| **Apple 1.4.3 & 1.1.4 – Partyspiele** | `SKULL_RULES_HARDCORE` enthielt „Vernichtung“, „Königs-Ex“ und „Hardcore-Wasserfall (5 Sekunden länger trinken)“; `SKULL_RULES_SPICY` enthielt sexuelle/Strip-Aufgaben („Kleider-Poker“, „Lapdance“, „Sexting-Beichte“, „Strip-Wasserfall“); `src/games/content.ts` enthielt „auf Ex … bis 5 herunterzählen“ und „3 Strafschlucke“; Higher/Lower, Skull, Busfahrer, Wer würde eher und Wortbombe hatten einzelne Prompts ohne Trink-Alternative. | Alle drei `SKULL_RULES_*`-Decks, die betroffenen `DARES` in `content.ts` sowie Higher/Lower, Truth/Dare, Busfahrer, Wer würde eher und Wortbombe bereinigt — **jede** Karte bietet jetzt eine freiwillige Alternative und zählt Wasser/alkoholfrei gleichwertig. |
| **Verantwortungs-Hinweis + Hilfe-Link** | In `help.tsx` fehlte der Link zu einer Hilfestelle; in `settings/index.tsx` stand nur der Satz ohne Link. | Klickbarer Link zu **BZgA „Kenn dein Limit“ (`kenn-dein-limit.de`)** + Sucht & Drogen Hotline in `help.tsx` und `settings/index.tsx` ergänzt. |
| **Kontolöschung (Apple 5.1.1(v))** | In-App unter *Einstellungen → Gefahrenzone* vorhanden, aber `DELETE /api/users/:id` löschte nur D1-Zeilen — R2-Bilder blieben bis zum 24-h-Cron liegen. | `deleteUserObjects()` in `api/src/storage.ts` ergänzt und in `DELETE /api/users/:id` eingebunden; neuer Test in `tests/uploads.test.js` beweist sofortige R2-Löschung von Avatar & Beweisfotos. |
| **Berechtigungen (`app.json`)** | `expo config --type introspect` zeigte: `expo-location` injizierte englische Platzhalter-Keys `NSLocationAlwaysAndWhenInUseUsageDescription` und `NSLocationAlwaysUsageDescription` in die iOS-`Info.plist`. Android-Manifest hatte bereits `tools:node="remove"` für `RECORD_AUDIO`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`. | `locationAlwaysAndWhenInUsePermission: false`, `locationAlwaysPermission: false` und `is*BackgroundLocationEnabled: false` im `expo-location`-Plugin gesetzt → über `expo config --type introspect` bestätigt, dass nur noch `NSLocationWhenInUseUsageDescription` in iOS landet. |
| **App-Icon & Adaptive Icon** | `android.adaptiveIcon.backgroundColor` stand noch auf Expo-Vorlagenfarbe `#E6F4FE`. Alle Icon-PNGs stammen aus `scripts/brand-icon.js` / `assets/brand/`. | Auf Markenfarbe **`#020617`** umgestellt (`expo config --type introspect` verifiziert). |
| **Push-Registrierung** | `registerForPushNotificationsAsync()` läuft bei jedem App-Start (`loadSession`), `login` und `register` ohne veralteten Client-Cache → Altgeräte registrieren ihre Tokens nach dem DB-Neustart automatisch neu. | In `src/services/notifications.ts` zusätzlich `Constants.easConfig?.projectId` als Fallback für produktive EAS-Builds ergänzt. |
| **Push-Texte (`api/src/routes/`)** | Alle Push-Texte geprüft (Freundschaftsanfrage, Gruppenbeitritt, Chat, Duell). | Kein Text animiert zu Alkoholkonsum — unkritisch. |

### 1.4 Statische Landingpage `site/` (`trinkduell-site`)
- Neuer statischer Worker unter `site/` (`site/wrangler.jsonc` ohne Routen, `site/build.mjs`, `npm run site:build`).
- Routen: `/`, `/datenschutz`, `/agb`, `/impressum`, `/support`, `/konto-loeschen`, `404.html`, `_headers`.
- Liest alle Rechtstexte und FAQ direkt aus `src/legal/content.ts`.
- **Kein Tracking-Skript**, keine Cookies, keine externen Font-CDNs (automatisch geprüft in `tests/site.test.js`).

### 1.5 GitHub Actions CI
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml): läuft bei Push (`main`, `feature/**`) und PR mit Node 24 (`npm ci`, `npm --prefix api ci`, `tsc --noEmit` App & Worker, ESLint, `npm run site:build`, `wrangler deploy --dry-run`, `npm test` gegen `wrangler dev --local`). Bewusst **kein** automatisches Deploy.

### 1.6 Backend-Härtung & Doku
- **E-Mail-Provider-Kapselung (`api/src/email.ts`):** Unterstützt `resend` (Free-Plan-tauglich, Empfehlung jetzt) und `cloudflare` (`send_email`-Binding `env.EMAIL`, **erfordert laut Cloudflare-Doku Workers Paid** für beliebige externe Empfänger — im Free-Plan nur vorab verifizierte Zieladressen → `E_RECIPIENT_NOT_ALLOWED`). Getestet in `tests/email-backup.test.js` (Unit + echter Fake-Resend-HTTP-Server gegen `wrangler dev`).
- **Wöchentliches R2-Backup (`api/src/cron.ts`):** Neuer Cron-Trigger `17 4 * * SUN` (sonntags 04:17 UTC) exportiert alle 16 Kerntabellen nach `backups/YYYY-MM-DD.json` in das optionale Binding `BACKUPS` (dedizierter **privater** Bucket `trinkduell-backups` ohne Custom Domain — schreibt **niemals** in den öffentlichen CDN-Bucket `UPLOADS`!) und löscht Backups > 8 Wochen. Restore-Anleitung & D1 Time Travel in `docs/CLOUDFLARE_DEPLOYMENT.md` dokumentiert.
- **Free-Plan-Grenzen & Upgrade-Schwellen:** Vollständige Tabelle mit Dashboard-Pfaden und Upgrade-Checkliste (inkl. `PBKDF2_ITERATIONS = 100_000` ab Workers Paid) in `docs/CLOUDFLARE_DEPLOYMENT.md` ergänzt.

### 1.7 Store-Unterlagen (`docs/store/`)
- [`docs/store/beschreibung_de.md`](./store/beschreibung_de.md) — alle Store-Texte inkl. geprüfter Zeichenlimits
- [`docs/store/review_notes.md`](./store/review_notes.md) — englische Apple-/Google-Review-Notizen + Demo-Zugangs-Platzhalter
- [`docs/store/datenschutz_angaben.md`](./store/datenschutz_angaben.md) — code-abgeleitete Ausfüllhilfe für Apple „App Privacy“ & Google „Data safety“
- [`docs/store/altersfreigabe.md`](./store/altersfreigabe.md) — Ausfüllhilfe Apple Age Rating (17+/18+) & Google IARC
- [`docs/store/screenshots.md`](./store/screenshots.md) — Screen-Plan & exakte Auflösungen (iPhone 6,9"/6,5", Android Phone & Feature Graphic)

---

## 2. Testergebnisse (finaler Stand)

- **`npm test` (gegen `wrangler dev --local`):** **469 / 469 bestanden, 0 fehlgeschlagen** (Laufzeit: **53,5 s** — alle bestehenden + 13 neue Tests in `tests/site.test.js`, `tests/email-backup.test.js`, `tests/uploads.test.js` und `tests/schema.test.js`)
- **`npx tsc --noEmit` (App):** 0 Fehler
- **`npm --prefix api run typecheck` (Worker):** 0 Fehler
- **`npx eslint src/ tests/ api/src/`:** 0 Fehler
- **`npm run site:build` + `wrangler deploy --dry-run --config site/wrangler.jsonc`:** 0 Fehler (`15` Assets)
- **`npm --prefix api run check` (`wrangler deploy --dry-run`):** 0 Fehler (`428.77 KiB` / `101.66 KiB` gzip)

---

## 3. Schritte & exakte Befehle für den Betreiber-Agenten

Voraussetzung: PR #2 (`feature/cloudflare-api`) und danach dieser Branch (`feature/release-1.0`) sind in `main` gemergt; `wrangler` ist im Konto `7229f2afbe207675df66779a25ce4f21` angemeldet.

```bash
# 1. Privaten Backup-Bucket anlegen (OHNE Custom Domain / Public Access!)
cd api
npx wrangler r2 bucket create trinkduell-backups --location weur
# -> Danach in api/wrangler.jsonc das BACKUPS-Binding unter r2_buckets einkommentieren.

# 2. Resend-Secrets setzen (sobald Resend-Konto & Domain verifiziert sind)
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put RESEND_FROM_EMAIL
# Wert fuer RESEND_FROM_EMAIL: TrinkDuell <noreply@trinkduell.com>

# 3. API-Worker neu deployen (aktualisierte CORS-Origins, R2-Account-Delete, E-Mail-Kapselung, Weekly-Backup-Cron)
npx wrangler deploy
curl -i https://api.trinkduell.com/api/health

# 4. Statische Website (`trinkduell-site`) bauen und deployen
cd ..
npm run site:build
./api/node_modules/.bin/wrangler deploy --config site/wrangler.jsonc
```

### Cloudflare-Dashboard-Umstellungen (Betreiber-Agent)
1. **Hauptdomain `trinkduell.com` & `www.trinkduell.com`:** Alten IONOS-A-Record (`217.160.0.231`) entfernen und beide Domains als Custom Domains auf den Worker **`trinkduell-site`** legen (HTTP 525 damit behoben). Prüfen: `https://trinkduell.com`, `https://trinkduell.com/datenschutz`, `https://trinkduell.com/support`, `https://trinkduell.com/konto-loeschen`.
2. **`webapp.trinkduell.com` von Netlify auf Cloudflare umziehen:** DNS-Eintrag von Netlify lösen, `webapp.trinkduell.com` als Custom Domain auf den bestehenden Web-Worker **`trinkduell-expo`** legen, danach das Netlify-Projekt stilllegen/löschen.
3. **Alten Tunnel entfernen:** Cloudflare Tunnel `trinkduell-lxctunnel` in Zero Trust → Networks → Tunnels löschen.
4. **E-Mail-Routing für `support@trinkduell.com`:** Im Cloudflare-Dashboard unter **Email → Email Routing** eine Weiterleitung `support@trinkduell.com` → dein privates Betreiber-Postfach anlegen und per Test-Mail prüfen.

---

## 4. Architekturvorschläge (bewusst nicht gebaut — zur Entscheidung)

### 4.1 Registrierungs-Missbrauch: Cloudflare Turnstile
- **Einschätzung:** In der **Web-App** lässt sich Turnstile leicht als Widget einbinden; in der **nativen iOS-/Android-App** gibt es kein offizielles React-Native-SDK — man bräuchte eine WebView-Brücke, was Registrierung und Barrierefreiheit verkompliziert und fehleranfällig macht.
- **Empfehlung:** Zum Release 1.0 **weglassen** — wir haben bereits IP- + Account-Rate-Limiting (20 Registrierungen/Stunde/IP in D1) plus Cloudflare `LIMIT_GLOBAL` (3000 Req/60 s). Erst bei spürbarem Bot-Spam Turnstile gezielt nur für Browser-Clients (`Origin`-Header vorhanden) oder per Cloudflare WAF Managed Challenge auf `POST /api/auth/register` aktivieren.

### 4.2 Fehlerüberwachung / Crash-Reporting (App)
- **Option A – Sentry mit EU-Datenresidenz (`de.sentry.io`, Empfehlung bei Wachstum):**
  - *Vorteil:* Native iOS/Android-Crash-Dumps + JS-Stacktraces + Source-Map-Auflösung über `@sentry/react-native`.
  - *Datenschutz-Folge:* Neuer Auftragsverarbeiter (**Functional Software, Inc. / Sentry**, EU-Region) muss in `src/legal/content.ts` (Abschnitt 5) ergänzt werden; `sendDefaultPii: false` setzen (keine E-Mail/IP senden); in Apple „App Privacy“ / Google „Data safety“ zusätzlich *Diagnostics → Crash Data* (nicht verknüpft, kein Tracking) angeben.
- **Option B – Eigener schlanker Endpunkt `POST /api/client-errors` im Worker (datenschutzminimal):**
  - *Vorteil:* Kein neuer Drittanbieter, keine neue AVV, Daten bleiben komplett bei Cloudflare; fängt JS-Fehler aus `ErrorBoundary` und `api.ts`.
  - *Nachteil:* Keine nativen iOS/Android-SIGSEGV-Crash-Dumps und kein Source-Map-Symbolicating.
- **Empfehlung:** Für 1.0 zunächst ohne zusätzliches Crash-SDK starten (Datenschutz & Store-Formular bleiben maximal schlank); sobald erste externe Nutzer da sind, entweder Option B für JS-Fehler oder Sentry EU (Option A) mit aktualisierter Datenschutzerklärung ergänzen.

### 4.3 Stellen in den Rechtstexten, die anwaltliche Prüfung brauchen (`src/legal/content.ts`)
1. Auftragsverarbeitungsvertrag (AVV/DPA) mit Cloudflare sowie Drittland-Garantien (DPF/SCCs) für Expo Push und Resend (Datenschutz Abschnitt 5).
2. Aufbewahrungsfrist für Meldungsauszüge und automatische R2-Backups (8 Wochen) bei Kontolöschung (Datenschutz Abschnitt 6).
3. Haftungsausschluss, Null-Toleranz-Klausel und Rechtswahl/Gerichtsstand (AGB Abschnitte 5, 6 und 8).
4. Impressum: Verzicht auf Link zur (seit 20.07.2025 eingestellten) EU-OS-Plattform und Prüfung, ob die Telefonnummer im öffentlichen Impressum bleiben soll (rechtlich nicht zwingend bei schneller E-Mail-Erreichbarkeit).
5. Nach anwaltlicher Freigabe: den Entwurfs-Hinweis im jeweils letzten „Stand“-Abschnitt in `src/legal/content.ts` entfernen und `site/` neu bauen.

---

## 5. Persönliche Betreiber-Checkliste (Abschnitt 4 des Auftrags)

| # | Punkt | Status | Hinweis |
|---|---|---|---|
| 1 | **Bundle-ID entscheiden** (`com.seb2n56.TrinkDuell` vs. `seb2n76`) | ⏳ **Offen (KRITISCH vor 1. Upload!)** | Nach dem ersten Store-Upload dauerhaft unveränderlich. Vor `eas build --profile production` in `app.json` klären. |
| 2 | **Apple Developer Program** (99 €/Jahr) & **Google Play Console** (25 \$ einmalig) | ⏳ Offen | Konten registrieren & Identitätsprüfung abschließen. |
| 3 | **Google Play: Geschlossener Test (12 Tester, 14 Tage)** | ⏳ Offen | Pflicht für neue Privatkonten — **frühzeitig starten**, da längster Pfad zum Release. |
| 4 | **Anwaltliche Prüfung** von Datenschutz, AGB, Impressum + **AVV mit Cloudflare** im Dashboard abschließen | ⏳ Offen | Texte vollständig vorbereitet in `src/legal/content.ts`; Entwurfs-Hinweis erst nach Freigabe entfernen. |
| 5 | **Resend-Konto + Domain-Verifizierung** (`trinkduell.com`) *oder* Wechsel auf Workers Paid + Cloudflare Email Sending | ⏳ Offen | Anleitung in `docs/EMAIL_SETUP.md`. Auf Workers Free ist Resend der sofort gangbare Weg. |
| 6 | **Demo-Konto für Apple-Prüfung anlegen** | ⏳ Offen | Konto registrieren, 2–3 harmlose Beispiel-Einträge + Gruppe anlegen, Zugangsdaten in `docs/store/review_notes.md` eintragen. |
| 7 | **Screenshots erstellen** & App-Store-Connect / Play-Console ausfüllen | ⏳ Offen | Vorlagen komplett in `docs/store/` (`beschreibung_de.md`, `review_notes.md`, `datenschutz_angaben.md`, `altersfreigabe.md`, `screenshots.md`). |
| 8 | **Workers Paid (\$5/Monat) ja/nein** + `PBKDF2_ITERATIONS` auf `100_000` anheben | ⏳ Offen | Schwellenwerte & Upgrade-Schritte in `docs/CLOUDFLARE_DEPLOYMENT.md` (Abschnitt 7). |
| 9 | **Optional:** Cookieless Cloudflare Web Analytics für `trinkduell.com` aktivieren? | ⏳ Offen | Aktuell bewusst **ohne** Analytics/Skripte ausgeliefert. |
