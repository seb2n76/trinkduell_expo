# Auftrag: TrinkDuell aus der Beta in eine Store-Version 1.0 bringen

**Erstellt:** 29.11.2026 · Basis: Branch `feature/cloudflare-api` (PR #2), Backend live auf Cloudflare
**Für:** einen KI-Coding-Agenten ohne Vorwissen. Lies vorher
`docs/PROJEKTUEBERGABE.md`, `docs/CLOUDFLARE_DEPLOYMENT.md`,
`docs/UEBERGABE_CLOUDFLARE_API.md` und `AGENTS.md` (Expo-Doku v55 lesen,
bevor du Code schreibst).

---

## 1. Ausgangslage

| Bereich | Stand |
|---|---|
| Backend | Worker `trinkduell-api` unter `https://api.trinkduell.com` (D1 EU, R2, Durable Objects, Free-Plan). Läuft, Betreiber hat sich neu registriert, App funktioniert auf iOS und Android. |
| Web-App | `cloud.trinkduell.com` (Worker `trinkduell-expo`, Static Assets, baut bei Push auf `main`) **und** `webapp.trinkduell.com` (noch **Netlify**, soll weg) |
| Hauptdomain | `https://trinkduell.com` → **HTTP 525**. Zeigt per A-Record auf einen alten IONOS-Server (217.160.0.231), dessen TLS kaputt ist. Kein `www`. |
| Home-Server | abgelöst. `server/` liegt nur noch als Referenz im Repo. |
| CI | **keine.** Auf GitHub läuft nur die Netlify-Vorschau. |
| Store | Noch nichts eingereicht. EAS-Projekt existiert (`app.json` → `extra.eas.projectId`). |

Ziel: Eine Version **1.0**, die man öffentlich bewerben kann — keine
Beta-Hinweise, keine Platzhalter, alles auf Cloudflare, App Store und Google
Play einreichbar.

---

## 2. Aufgaben für dich (Code im Repo)

Arbeite auf einem neuen Branch `feature/release-1.0` **ab `main`, nachdem PR #2
gemergt ist.** Kleine, thematische Commits. Nach jeder Etappe: `npm test`,
`npx tsc --noEmit`, `npm --prefix api run typecheck`,
`npx eslint src/ tests/ api/src/` → 0 Fehler.

### 2.1 Aufräumen nach dem Umzug

1. `server/` komplett entfernen, ebenso `auto-update.sh`, `backup.sh`,
   `netlify.toml`, `server/Dockerfile`, `server/docker-compose.yml`.
   Vorher prüfen, dass kein Test und kein Skript mehr darauf zeigt (die Tests
   laufen seit PR #2 gegen `api/`).
2. Root-`package.json`: Backend-Abhängigkeiten entfernen (`express`, `cors`,
   `pg`, `multer`, `bcryptjs`, `jsonwebtoken`, `@aws-sdk/*`, `axios` falls
   ungenutzt). Skript `backend` entfernen. `package-lock.json` neu erzeugen.
3. Expo-Vorlagenreste entfernen: `assets/images/react-logo*.png`,
   `expo-badge*.png`, `expo-logo.png`, `tutorial-web.png`,
   `assets/expo.icon/`, `scripts/reset-project.js` und das Skript
   `reset-project` — jeweils erst nach `git grep`, dass nichts sie benutzt.
   `README.md` durch eine echte Projekt-README ersetzen (was ist das, wie
   startet man App und API lokal, wie testet man, wo liegt die Doku).
4. `docs/PROXMOX_DEPLOYMENT.md` und `docs/AUFGABEN_FUER_GEMINI.md` nach
   `docs/archiv/` verschieben. `PROJEKTUEBERGABE.md` und
   `NAECHSTE_SCHRITTE.md` auf den neuen Stand bringen (Netlify raus, Tunnel
   raus, JSON-Modus raus).
5. `api/wrangler.jsonc`: `ALLOWED_ORIGINS` — `webapp.trinkduell.com` bleibt
   (wird auf Cloudflare umgezogen, siehe 3.), neu `https://trinkduell.com` und
   `https://www.trinkduell.com` ergänzen; die `localhost`-Origins in
   Produktion entfernen und für lokal über `.dev.vars` setzen. Der Test
   „lässt die konfigurierte Origin durch" muss weiter grün sein.

### 2.2 Beta raus

1. `git grep -niE "beta|entwurf|platzhalter|TODO|FIXME" src/` — jede
   sichtbare Stelle bewerten. Nutzer-sichtbare Beta-Texte entfernen;
   Code-Kommentare nur, wenn sie falsch geworden sind.
2. **Support-Adresse:** `src/app/help.tsx` hat
   `SUPPORT_ADRESSE = "[support@deine-domain.example]"`. Ersetzen durch
   **`support@trinkduell.com`** (Betreiber richtet die Weiterleitung ein,
   siehe 4.). Überall, wo Datenschutz, AGB oder Impressum eine Kontaktadresse
   nennen, dieselbe Adresse verwenden.
3. **Rechtstexte** (`src/app/legal/privacy.tsx`, `terms.tsx`, `imprint.tsx`):
   - Hinweise „Entwurf … Beta-Phase" entfernen **erst, wenn der Betreiber die
     anwaltliche Prüfung bestätigt hat.** Bis dahin: Texte inhaltlich
     vervollständigen und die Stellen, die eine Prüfung brauchen, in der
     Übergabe auflisten.
   - Datenschutz muss vollständig abdecken: Konto (E-Mail, Name, Passwort-
     Hash), Getränke-Logs, optionaler Standort (drei Modi, Standard aus),
     Fotos (Avatar, Beweisfotos, EXIF wird entfernt), Chat, Push-Token,
     Meldungen/Blockierungen, Server-Logs bei Cloudflare, Speicherdauer,
     Löschung (Kontolöschung in der App), Empfänger (Cloudflare, Expo Push,
     Resend bzw. E-Mail-Dienst, CARTO/OSM-Kacheln), Rechte nach DSGVO,
     Aufsichtsbehörde.
   - AGB müssen für Apple-Richtlinie 1.2 (nutzergenerierte Inhalte) eine
     klare **Null-Toleranz-Regel** für anstößige Inhalte und missbräuchliche
     Nutzer enthalten, und die Registrierung muss die Zustimmung dazu
     einholen (Checkbox oder eindeutiger Hinweis mit Link — prüfen, was
     `register.tsx` heute tut).
4. **Version:** `app.json` → `version` bleibt `1.0.0` für den ersten
   Store-Release. `eas.json` hat `appVersionSource: remote` und
   `autoIncrement` — so lassen. Prüfen, dass `runtimeVersion`/Updates-Config
   sinnvoll ist, falls `expo-updates` genutzt werden soll (sonst weglassen).
5. Admin-Konsole und Moderationsansicht: Sichtbarkeit nur für Admins prüfen
   (Server antwortet Nicht-Admins mit 404 — der Einstieg in der App darf für
   normale Nutzer gar nicht auftauchen).

### 2.3 Store-Anforderungen im Code

1. **Altersfreigabe 18+:** Alters-Gate existiert. Prüfen, dass es vor der
   Registrierung greift und nicht umgehbar ist (Web und nativ).
2. **Verantwortungsvoller Rahmen (Apple 1.4.3 — größtes Ablehnungsrisiko):**
   Apple lehnt Apps ab, die zu übermäßigem Alkoholkonsum animieren. Alle
   Texte in Spielen, Erfolgen, Level-Ups, Push-Nachrichten und
   Store-relevanten Screens durchgehen:
   - nirgends Belohnung für **Menge** oder **Tempo** des Trinkens ohne
     Gegengewicht; Wasser/alkoholfrei muss gleichwertig nutzbar sein
   - in jedem Trinkspiel eine Alternative zum Trinken („oder …") — das ist
     laut Übergabe Projektregel, verifizieren
   - ein sichtbarer Hinweis „Trink verantwortungsvoll" plus Link zu Hilfe
     (z. B. BZgA „Kenn dein Limit") in Hilfe/Einstellungen
   - Ergebnis als Liste in die Übergabe: was geprüft, was geändert
3. **Konto löschen** existiert (Apple 5.1.1(v)) — sicherstellen, dass es ohne
   Umweg in den Einstellungen erreichbar ist und auch R2-Bilder löscht.
   Zusätzlich braucht Google Play eine **Web-URL zum Löschen** (siehe 2.4).
4. **Berechtigungstexte** (`app.json`): Kamera (Profilbild, Barcode,
   Beweisfoto), Fotos, Standort — jeder Text nennt alle tatsächlichen Zwecke.
   Android: nur benötigte Berechtigungen (wurde in PR #2 bereinigt —
   verifizieren mit `npx expo prebuild --no-install --platform android` in
   einem Wegwerf-Ordner oder `expo config --type introspect`).
5. **App-Icon & Splash:** `android.adaptiveIcon.backgroundColor` steht auf
   `#E6F4FE` (Expo-Vorlagenfarbe). Auf die Markenfarbe setzen und prüfen,
   dass alle Icons aus `assets/brand/` stammen (siehe Commit `a1d1572`).
6. **Push:** `expo-notifications` mit `projectId` aus `app.json`. Prüfen,
   dass der Push-Token nach dem Neustart der DB beim Login neu registriert
   wird (Altgeräte hatten Tokens im alten Postgres).

### 2.4 Landingpage auf Cloudflare (`trinkduell.com`)

Die Stores verlangen öffentliche URLs für **Datenschutz**, **Support** und
(Google) **Kontolöschung**. Neu: ein kleiner statischer Worker
**`trinkduell-site`** im Ordner `site/` (Workers Static Assets, kein
Framework nötig):

- `/` — Landingpage: was ist TrinkDuell, Screenshots-Platzhalter, Store-
  Badges (Links erst einsetzen, wenn die Store-Einträge existieren),
  Hinweis 18+ und „verantwortungsvoll trinken"
- `/datenschutz`, `/agb`, `/impressum` — **derselbe Text wie in der App.**
  Nicht kopieren und auseinanderlaufen lassen: die Texte in eine gemeinsame
  Quelle legen (z. B. `src/legal/content.ts`), aus der sowohl die App-
  Screens als auch ein Build-Skript für `site/` lesen.
- `/support` — Kontakt (`support@trinkduell.com`), FAQ-Auszug
- `/konto-loeschen` — Anleitung zur Löschung in der App plus Formular oder
  Mail-Link für Nutzer ohne App (Google-Play-Pflicht)
- `wrangler.jsonc` ohne Routen — Domains setzt der Betreiber-Agent
- Kein Tracking-Skript. Optional Cloudflare Web Analytics (cookieless), nur
  wenn der Betreiber zustimmt.

### 2.5 CI auf GitHub

`.github/workflows/ci.yml`: bei Push und PR → `npm ci`, `npm --prefix api ci`,
Typprüfungen, ESLint, `npm test` (läuft gegen `wrangler dev --local`, braucht
keine Cloudflare-Zugangsdaten). Node-Version wie lokal.

**Kein automatisches Deploy aus CI** in diesem Auftrag — dafür bräuchte es ein
Cloudflare-API-Token als GitHub-Secret; das entscheidet der Betreiber.

### 2.6 Backend-Härtung für den öffentlichen Betrieb

1. **E-Mail für Passwort-Reset:** Ohne `RESEND_API_KEY` funktioniert „Passwort
   vergessen" in Produktion gar nicht. Den E-Mail-Versand so kapseln, dass
   zwei Anbieter möglich sind: Resend (vorhanden) **oder** Cloudflare Email
   Sending (Binding `send_email`, falls in der Workers-Doku für das Konto
   verfügbar — erst recherchieren, dann bauen). Konfiguration über Vars/
   Secrets, Tests mit einem Fake.
2. **Registrierungs-Missbrauch:** Prüfen, ob Cloudflare Turnstile für die
   Web-Registrierung sinnvoll ist (nativ ist es schwierig). Nur vorschlagen,
   nicht bauen, wenn es die native App verkompliziert.
3. **Backups:** D1 hat Time Travel (Free-Plan: 7 Tage). Zusätzlich einen
   wöchentlichen Cron-Export wichtiger Tabellen als JSON nach R2
   (`backups/…`, nicht öffentlich — eigener Präfix, den die CDN-Domain nicht
   ausliefert; prüfen, wie die Custom Domain des Buckets das handhabt, ggf.
   eigener privater Bucket `trinkduell-backups`). Wiederherstellungsweg in
   `CLOUDFLARE_DEPLOYMENT.md` dokumentieren.
4. **Free-Plan-Grenzen beobachten:** In `CLOUDFLARE_DEPLOYMENT.md` eine
   Tabelle der Limits (Requests/Tag, CPU, D1 Reads/Writes, DO) und wo man
   die Nutzung im Dashboard sieht, plus Schwellen, ab denen Workers Paid
   (5 $/Monat) sinnvoll ist — dann `PBKDF2_ITERATIONS` auf 100 000.
5. **Fehlerüberwachung App:** Vorschlag (nicht bauen) für Crash-Reporting
   ohne Datenschutzproblem, z. B. Sentry mit EU-Region oder nur Worker-Logs
   über einen `/api/client-errors`-Endpunkt. Mit Datenschutz-Folgen für den
   Text.

### 2.7 Store-Texte vorbereiten

`docs/store/` anlegen mit:

- `beschreibung_de.md` — Kurzbeschreibung (Google ≤ 80 Zeichen), lange
  Beschreibung (≤ 4000), Untertitel Apple (≤ 30), Werbetext Apple (≤ 170),
  Keywords Apple (≤ 100 Zeichen, kommagetrennt). Ton: Spiel und Freunde,
  **nicht** Trinkmenge. Verantwortung erwähnen.
- `review_notes.md` — Notizen für die Apple-Prüfung: Zweck der App,
  verantwortungsvoller Rahmen (18+, Wasser-Bonus, Alternativen in Spielen,
  Melden/Blockieren, Moderation), **Demo-Zugang** (Platzhalter — Betreiber
  legt das Konto an), wie man die Kernfunktionen ohne Freunde ausprobiert.
- `datenschutz_angaben.md` — Ausfüllhilfe für Apples „App Privacy" und
  Googles „Data safety": welche Daten, verknüpft mit Identität ja/nein,
  Tracking nein, Zweck, optional/pflicht — abgeleitet aus dem tatsächlichen
  Code, nicht geraten.
- `altersfreigabe.md` — Ausfüllhilfe Apple (Häufige/intensive Bezüge zu
  Alkohol → 17+/18+) und IARC-Fragebogen Google.
- `screenshots.md` — Liste der Screens, die gezeigt werden sollen, und
  geforderte Größen (iPhone 6,9", 6,5"; Android Phone). Screenshots selbst
  macht der Betreiber.

---

## 3. Was der Betreiber-Agent macht (nicht du)

- Hauptdomain `trinkduell.com` + `www` vom IONOS-A-Record auf den Worker
  `trinkduell-site` umstellen
- `webapp.trinkduell.com` von Netlify auf den Worker `trinkduell-expo`
  umstellen, Netlify-Projekt danach stilllegen
- alten Tunnel `trinkduell-lxctunnel` löschen
- Deploys, Secrets, Domains, E-Mail-Routing `support@trinkduell.com`

## 4. Was nur der Betreiber selbst kann (in die Übergabe als Checkliste)

1. **Bundle-ID entscheiden** (`com.seb2n56.TrinkDuell` vs. `seb2n76`) —
   vor dem ersten Upload, danach unveränderlich.
2. Apple Developer Program (99 €/Jahr) und Google Play Console (25 $ einmalig).
3. **Google Play, neues Privatkonto:** vor der Produktion ist ein
   geschlossener Test mit **mindestens 12 Testern über 14 Tage** Pflicht.
   Früh starten — das ist der längste Pfad zum Release.
4. Anwaltliche Prüfung von Datenschutz, AGB, Impressum; AVV mit Cloudflare
   (im Dashboard abschließbar).
5. Resend-Konto + Domain-Verifizierung (oder Entscheidung für Cloudflare
   Email Sending).
6. Demo-Konto für die Apple-Prüfung anlegen.
7. Screenshots, App-Store-Connect- und Play-Console-Einträge.
8. Workers Paid ja/nein, sobald es Nutzer gibt.

## 5. Übergabe

Am Ende `docs/UEBERGABE_RELEASE_1.0.md`: was erledigt ist, Testergebnis,
was der Betreiber-Agent deployen/umstellen muss (exakte Befehle), offene
Entscheidungen, und die Checkliste aus Abschnitt 4 mit Status.

## 6. Regeln

- Expo-Doku v55 lesen, bevor du Expo-Konfiguration änderst.
- Deutsche UI-Texte. Repo ist **öffentlich** — keine Secrets.
- Kein Deploy, keine DNS-/Domain-/Secret-Änderungen, nichts im Dashboard.
- Kein Push auf `main`, kein Force-Push. PR gegen `main` am Ende ist okay.
- Bei Rechts-, Datenschutz- oder Sicherheitsentscheidungen, die hier nicht
  festgelegt sind: nachfragen statt annehmen.
