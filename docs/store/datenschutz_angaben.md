# Datenschutz-Angaben für App Store Connect („App Privacy“) & Google Play („Data safety“)

Abgeleitet aus dem **tatsächlichen Code** (`api/migrations/0001_init.sql`, `api/src/`, `src/services/`). Keine geratenen Angaben.

---

## Allgemeine Angaben (beide Stores)

| Frage | Antwort | Code-Beleg |
|---|---|---|
| Erhebt die App Nutzerdaten? | **Ja** | Registrierung, Logs, Posts, Chat, optional Standort & Push-Token |
| Werden Daten bei der Übertragung verschlüsselt? | **Ja (HTTPS / TLS)** | `https://api.trinkduell.com`, `https://cdn.trinkduell.com` |
| Können Nutzer die Löschung ihrer Daten beantragen? | **Ja** | In-App: `DELETE /api/users/:id` (inkl. R2-Bilder) + Web-URL `https://trinkduell.com/konto-loeschen` |
| Datenschutzerklärungs-URL | **`https://trinkduell.com/datenschutz`** | Statischer Worker `trinkduell-site`, wortgleich zur App |
| Support-URL | **`https://trinkduell.com/support`** | Kontakt: `support@trinkduell.com` |
| Tracking über fremde Apps/Websites (Apple ATT)? | **Nein** | Keine Ad-SDKs, keine Analytics-SDKs, kein IDFA/GAID |
| Weitergabe an Dritte zu Werbe-/Trackingzwecken? | **Nein** | Nur Auftragsverarbeiter / technische Zustellung (Cloudflare, Expo Push, Resend/E-Mail, CARTO-Kartenkacheln) |

---

## Datenarten im Detail (Apple „App Privacy“ & Google „Data safety“)

| Datenkategorie (Apple / Google) | Konkretes Feld im Code | Pflicht / Optional | Verknüpft mit Identität | Tracking | Zweck |
|---|---|---|---|---|---|
| **Kontaktinfo → E-Mail-Adresse** (*Personal info → Email address*) | `users.email` (`POST /api/auth/register`, Passwort-Reset) | **Pflicht** | **Ja** | Nein | App-Funktionalität, Kontoverwaltung (E-Mail für andere Nutzer nie sichtbar) |
| **Kontaktinfo → Name / Benutzername** (*Personal info → Name / User IDs*) | `users.name`, `users.id` | **Pflicht** | **Ja** | Nein | App-Funktionalität, Kontoverwaltung, Freundessuche |
| **Nutzerinhalte → Fotos** (*Photos and videos → Photos*) | `users.avatar`, `posts.image` (R2-Bucket `trinkduell-uploads`, clientseitig ohne EXIF/GPS neu kodiert) | **Optional** | **Ja** | Nein | App-Funktionalität (Profilbild & Feed-Beweisfotos) |
| **Nutzerinhalte → E-Mails/Textnachrichten & sonstige Inhalte** (*Messages → Other in-app messages*, *App activity → Other user-generated content*) | `messages.content`, `posts.text`, `reports.reason/details`, selbst angelegte `drinks.name`, `groups.name`, `events.name` | **Optional** | **Ja** | Nein | App-Funktionalität (Chat, Feed, Gruppen, Meldungen) |
| **Standort → Genauer Standort** (*Location → Precise location*) | `drink_logs.latitude`, `drink_logs.longitude` (über `expo-location`, **Standard: AUS**) | **Optional** | **Ja** | Nein | App-Funktionalität (Kartenansicht für Freunde & Gruppen) |
| **Kennungen → Nutzer-ID & Geräte-ID** (*Personal info → User IDs*, *Device or other IDs*) | `users.id`, `users.push_token` (Expo Push Token, nur nativ nach Einwilligung) | User-ID: **Pflicht**; Push-Token: **Optional** | **Ja** | Nein | App-Funktionalität (Konto, Zustellung von Push-Benachrichtigungen) |
| **App-Aktivität / sonstige Nutzungsdaten** (*App activity → In-app search history* = **Nein**; *Other actions* = **Ja**) | `drink_logs` (Getränk, Zeitstempel), `post_reactions`, `game_settlements` (Spielpunkte), `conversation_reads` | **Pflicht** (Kernfunktion) | **Ja** | Nein | App-Funktionalität (Statistiken, Level, Erfolge, Rangliste, Ungelesen-Zähler) |
| **Sicherheit / Missbrauchsabwehr** | `rate_hits` (gehashte/temporäre IP-/Account-Schlüssel), Cloudflare-Zugriffslogs | Automatisch (kurzlebig) | Teilweise | Nein | Betrugsprävention, Sicherheit & Compliance |

---

## Ausdrücklich NICHT erhoben (überall „Nein“ ankreuzen)

- Finanzdaten / Zahlungsdaten (keine In-App-Käufe, kein Bezahlsystem)
- Gesundheits- oder Fitnessdaten (Apple HealthKit / Health Connect wird nicht verwendet)
- Kontakte / Adressbuch (Freunde werden nur über Benutzernamen gesucht)
- Audio / Mikrofon (`RECORD_AUDIO` gesperrt, `microphonePermission: false`)
- Browserverlauf / Suchverlauf über Drittanbieter
- Werbe-IDs (IDFA / Advertising ID)
- Crash-Analytics / Drittanbieter-Telemetry-SDKs (aktuell keine eingebunden)

---

## Hinweis zu Google Play „Data shared“ vs. „Data collected“

- Bei Google Play zählen **Auftragsverarbeiter** (Cloudflare als Infrastruktur-Anbieter) und **reine Zustelldienste auf Nutzeranforderung** (Expo Push / Resend beim Passwort-Reset) in der Regel **nicht** als „Data shared with third parties“, sondern als „Data collected“ (Verarbeitung im Auftrag).
- **Wichtig für Google Play:** „Accounts can be created in the app“ = **Ja**, „Provide a link for users to request account deletion“ = **`https://trinkduell.com/konto-loeschen`**.
