# Übergabe: Eigenes Design (Richtung C · Party-Sticker)

**Erstellt:** 29.11.2026 · **Branch:** `feature/design` · **Basis:** `main` @ `4ae2ecd`

---

## 1. Gewählte Richtung

**Richtung C · Party-Sticker** (ausgewählt vom Betreiber nach Gegenüberstellung der drei Richtungen in `docs/design/richtungen/`):

- Hell (`#FFF6E5`, warmes Creme-Weiß) als Grundzustand, Dunkelmodus „Partykeller“ (`#1C1A24`) als Option.
- Kräftige Grundfarben mit klarer Rollenverteilung: Tomate (`#F54E2A`) für Primäraktionen, Elektrisch-Blau (`#3D5AFE`) für Auswahl/Scannen, dazu vier Sticker-Farben (`sticker-sun`, `sticker-mint`, `sticker-pink`, `sticker-sky`) mit garantiertem Dunkeltext (`on-sticker` `#1B1A17`).
- Einheitliche `2 px`-Konturen (`ink`), harte Versatzschatten (`3 px`), zwei feste Eckenradien (`rounded-sticker` 12 px, `rounded-sheet` 24 px) plus Pillen (`rounded-full`).
- Eine Bildsprache: gefüllte **Ionicons**; Emojis nur noch als echte Feed-Reaktionen (`Prost`, `Feuer`, `Wasser`).

Alle Details, Tokens, Typo-Skala und Do/Don't-Beispiele stehen in [`docs/DESIGN.md`](DESIGN.md).

---

## 2. Schriften & Lizenzen

Lokal eingebunden in `assets/fonts/` über das `expo-font`-Config-Plugin in `app.json` (nativ eingebettet ohne Nachladen) sowie `useFonts()` in `src/app/_layout.tsx` (Web & Expo Go):

- **Fredoka** (`500 Medium`, `600 SemiBold`, `700 Bold`) — Display-Schrift · Lizenz: **SIL Open Font License 1.1 (OFL)** (Google Fonts).
- **Figtree** (`400 Regular`, `500 Medium`, `600 SemiBold`, `700 Bold`) — Textschrift · Lizenz: **SIL Open Font License 1.1 (OFL)** (Google Fonts).

---

## 3. Kontrast- & Token-Synchronität

`node scripts/check-contrast.mjs` prüft automatisch:
- alle Text-Kombinationen (Hell & Dunkel) ≥ **4,5:1**,
- alle UI-/Icon-Kombinationen ≥ **3,0:1**,
- exakte Synchronität zwischen `tailwind.config.js` (`LIGHT` / `DARK`) und `src/services/theme.tsx` (`PALETTE`).

Ergebnis: **alle 50 Prüfungen bestanden**.

---

## 4. UI-Bausteine (`src/components/ui/`)

Neu angelegt, damit Screens keine Klassen-Ketten mehr zusammenkopieren:
- `StickerSurface` (+ `useStickerShadow`, Cross-Platform für Web `boxShadow`, iOS `shadowOffset` und Android `borderRightWidth`/`borderBottomWidth`)
- `Button` (`primary`, `secondary`, `neutral`, `danger`, `ghost`, Mindesthöhe 44/52 px)
- `TextField` (14 px Label, Icon, Fehlerzustand)
- `SectionHeader`
- `ListRow`
- `Badge`
- `SheetHeader`
- `BrandLogo` (gedrehte `Trink`/`Duell`-Sticker)

---

## 5. Umgestellte Screens & Komponenten (Vorher / Nachher)

Vorher-Screenshots: `docs/design/vorher/` · Nachher-Screenshots: `docs/design/nachher/` (jeweils 375 × 812 in Hell & Dunkel).

| Bereich | Dateien | Nachher-Screenshots |
|---|---|---|
| Altersabfrage & Root-Header | `src/app/_layout.tsx` | `altersabfrage-light.png`, `altersabfrage-dark.png` |
| Login | `src/app/(auth)/login.tsx` | `login-light.png`, `login-dark.png` |
| Registrierung | `src/app/(auth)/register.tsx` | `registrierung-light.png`, `registrierung-dark.png` |
| Passwort vergessen | `src/app/(auth)/forgot-password.tsx` | `passwort-vergessen-light.png`, `passwort-vergessen-dark.png` |
| Tab-Leiste, Header & Menü-Drawer | `src/app/(tabs)/_layout.tsx` | in allen Tab-Screenshots |
| Dashboard (inkl. Katalog-, Custom-Drink-, Portions-Sheet & Undo) | `src/app/(tabs)/index.tsx` | `dashboard-light.png`, `dashboard-dark.png` |
| Rangliste (Siegertreppchen + Liste ab Platz 4) | `src/app/(tabs)/scoreboard.tsx` | `rangliste-light.png`, `rangliste-dark.png` |
| Feed (Freunde-Radar, Filter, Creator, Karten, Reaktionen, Modale) | `src/app/(tabs)/feed.tsx` | `feed-light.png`, `feed-dark.png` |
| Profil (Hero-Sticker, Erfolge, Verlauf) | `src/app/profile.tsx` | `profil-light.png`, `profil-dark.png` |
| Einstellungen (gemeinsame Bausteine für alle Settings-Seiten) | `src/components/SettingsList.tsx` | `einstellungen-light.png`, `einstellungen-dark.png` |
| Hilfe & Feedback | `src/app/help.tsx` | `hilfe-light.png`, `hilfe-dark.png` |
| Benachrichtigungen / Anfragen | `src/app/notifications.tsx` | `benachrichtigungen-light.png`, `benachrichtigungen-dark.png` |
| Chat (Einzel- & Gruppenchat) | `src/app/chat/[id].tsx` | `chat-light.png`, `chat-dark.png` |
| Karte (Ladezustand & Rahmen) | `src/app/map.tsx` | — |
| Erfolgs-Popup | `src/components/AchievementModal.tsx` | — |
| Landingpage (`site/`) | `site/build.mjs` (lokale Fonts in `site/dist/fonts/`, Party-Sticker-Tokens in Hell + Dunkel) | — |

### Noch nicht einzeln umgestellt (erben bereits die neuen semantischen Tokens)
- Spiele-Sektion (`src/app/(tabs)/games.tsx` und `src/components/games/*`) — `feature/spiele-v3` wurde kurz vor Beginn gemergt; die Spiele-Screens nutzen bereits die neuen Tokens (`bg-bg`, `bg-surface`, `text-content`, `accent`) und können schrittweise auf `src/components/ui/` gehoben werden.
- Freunde/Gruppen-Detailseiten (`src/app/friends/*`), Admin/Moderation (`src/app/admin.tsx`, `src/app/moderation.tsx`) — erben ebenfalls automatisch die neuen Tokens.

---

## 6. Nativ ungeprüft

In dieser Umgebung stand kein iOS-Simulator / Android-Emulator zur Verfügung. Alle Änderungen wurden auf **Web** (375 × 812, Hell & Dunkel) geprüft. Nativ per Expo Go / Dev-Build (nach `npx expo prebuild` für das `expo-font`-Config-Plugin) noch kurz gegenzuprüfen:
- Einbindung der 7 TTF-Dateien über das `expo-font`-Config-Plugin auf iOS & Android.
- Visueller Eindruck der Android-Sticker-Kanten (`borderRightWidth`/`borderBottomWidth`) und iOS-`shadowOffset`-Schatten.
- `KeyboardAvoidingView` / `KeyboardSafe` auf echten Geräten bei Login, Chat und Modalen.

---

## 7. Offene Entscheidungen (Freigabe durch Betreiber)

1. **App-Icon & Splash (`docs/design/icon/`):**
   Drei Varianten liegen als SVG + gerenderte Übersicht (`docs/design/icon/vorschau.png`) bereit:
   - **Variante 1:** Doppel-Sticker „TD“ (Gelb & Tomate auf Creme-Weiß)
   - **Variante 2:** Krug-Sticker (gelber Bierkrug mit Kontur auf Tomatenrot)
   - **Variante 3:** Partykeller-Plakette (gelbes Schild mit Tomaten-Punkt auf `#1C1A24`)
   `assets/brand/`, `assets/images/` und `app.json` (Icon/Splash) wurden bewusst noch **nicht** überschrieben — Austausch erfolgt erst nach Freigabe.
2. **Store-Screenshots (`docs/store/screenshots.md`):** erst nach Freigabe von Icon & finalem Feinschliff erzeugen.

---

## 8. Testergebnisse

- `node scripts/check-contrast.mjs` → **50/50 bestanden** (Kontraste & Token-Sync)
- `npx tsc --noEmit` → **0 Fehler**
- `npm --prefix api run typecheck` → **0 Fehler**
- `npx eslint src/ tests/ api/src/` → **0 Fehler, 0 Warnungen**
- `npm run site:build` + `node --test tests/site.test.js` → **4/4 bestanden**
- `npm test` → **473/473 bestanden** (0 fehlgeschlagen, 0 übersprungen)
- `src/services/config.ts` (`ACTIVE_ENV`) → steht wieder auf `"production"`.
