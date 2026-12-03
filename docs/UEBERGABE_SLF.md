# Übergabe Paket B: Stadt-Land-Fluss (Multiplayer)

**Datum:** 03.12.2026 · **Branch:** `feature/stadt-land-fluss` (ab `main` / `4da331f`)
**Auftrag:** `docs/AUFTRAG_INHALTE_SLF.md` — Paket B
**Status:** Vollständig umgesetzt, automatisiert getestet und in zwei vollständigen 3-Spieler-Browser-Durchläufen gegen die lokale API gemessen und geprüft. **Kein Deploy durchgeführt.**

---

## 1. Architektur-Entscheidung: `GameRoom`-Modus `slf` statt eigener DO-Klasse

**Entscheidung:** Der bestehende Durable Object `GameRoom` wird um einen sauber abgetrennten Modus `slf` (`gameId = "stadt_land_fluss"`, `gameState.format = "slf"`) erweitert; die gesamte Spiellogik lebt gekapselt und IO-frei im eigenen Modul [`api/src/games/slfEngine.ts`](../api/src/games/slfEngine.ts) (analog zu `storyGraph.ts`).

**Begründung:**
1. **Ein gemeinsamer 4-Zeichen-Raumcode-Namensraum:** Über „Code eingeben“ (`JoinRoomModal`) tippen Mitspieler nur 4 Zeichen ein — ohne vorher angeben zu müssen, ob es ein Story-RPG oder Stadt-Land-Fluss ist. Bei einer zweiten DO-Klasse müsste jeder Beitritt und jeder Poll zwei DO-Namespaces abfragen oder Kollisionen zwischen beiden verhindern.
2. **Keine Cloudflare-DO-Migration nötig:** `wrangler.toml` und bestehende SQLite-DO-Bindings bleiben 100 % unverändert; kein Dashboard-Eingriff nötig.
3. **Wiederverwendung bewährter Infrastruktur:** ETag/304-Polling, Rate-Limiting, Host-Übergabe, 3-Stunden-TTL, DO-Alarme, `room_index`, `game_sessions`-Messplan und XP-Claim (inkl. 300/Tag-Deckel) funktionieren automatisch und konsistent mit.
4. **Saubere Trennung & Free-Plan-CPU (< 1 ms):** Alle SLF-Regeln (64 Kategorien, Normalisierung, WebCrypto-Buchstabenziehung, Mehrheitsabstimmung, 20/10/5-Wertung) sind als reine Funktionen in `slfEngine.ts` isoliert und einzeln unit-testbar.

---

## 2. Was gebaut wurde

### Backend (`api/`)
- [`api/src/games/slfEngine.ts`](../api/src/games/slfEngine.ts):
  - **64 vordefinierte Kategorien** in 4 Gruppen (`Klassiker`, `Party & Spaß`, `Popkultur`, `Alltag & Essen`) + **eigene Kategorien** (2–30 Zeichen, `validateText` + Inhaltsfilter-Sperrliste).
  - **Admin-Konfiguration:** 4–8 Kategorien, 3–10 Runden (Standard 5), Schreib-Zeitlimit 60/90/120 s (Standard 90 s), Prüfzeit je Kategorie 30/45/60/90 s (Standard 45 s), ausgeschlossene Buchstaben (Standard `Q, X, Y, C`), optionale Party-Trink-Hooks (an/aus).
  - **Spieler-Vorschläge:** Mitspieler dürfen in der Lobby Kategorien vorschlagen (`slf_suggest_category`); der Admin übernimmt sie mit einem Tipp (`slf_accept_suggestion`).
  - **Buchstabenziehung:** WebCrypto (`randomInt` aus `template.ts`), ohne Wiederholung innerhalb des Spiels.
  - **Geheimhaltung:** `publicSlfState` liefert vor der Prüfphase (`review`) niemals fremde Antworten (nur `filledCounts`); `privateSlfState` liefert ausschließlich die eigenen Antworten.
  - **Stopp + 10 s Nachlauf:** `slf_stop` erfordert alle Felder ausgefüllt (`400 INCOMPLETE_ANSWERS` sonst) und verkürzt die verbleibende Schreibphase auf höchstens 10 Sekunden (`grace`).
  - **Deutsche Normalisierung & Auto-Check:** Leer (`empty`) und falscher Anfangsbuchstabe (`wrong_letter`) sind automatisch `0 Pkt.` ohne Abstimmung. Führende Artikel (`Der/Die/Das/Ein/Eine/...`) werden ignoriert, Umlaute & ß sauber zugeordnet (`Ä→A`, `Ö→O`, `Ü→U`, `ß→S`, Akzente über NFD).
  - **Abstimmung & Punkte:** Keine Eigenstimme (`400 CANNOT_VOTE_OWN`), Mehrheitsregel `✓ >= ✗` (Patt für den Schreiber; Nicht-Abstimmende zählen nicht). Punkte: **20 Pkt.** (einzige gültige Antwort in der Kategorie), **10 Pkt.** (gültig & einzigartig), **5 Pkt.** (normalisiert doppelt), **0 Pkt.** (ungültig).
- [`api/src/games/GameRoom.ts`](../api/src/games/GameRoom.ts) & [`api/src/routes/games.ts`](../api/src/routes/games.ts):
  - Vollständige Phasenmaschine (`lobby → countdown → writing → grace → review (je Kategorie) → round_summary → finale`), automatisches Weiter bei Ablauf/Vollständigkeit, `game_sessions`-Synchronisation, klare deutsche **4xx-Fehlercodes** (kein 500 bei unpassenden/unbekannten Aktionen).

### Client (`src/`)
- [`src/components/games/StadtLandFluss.tsx`](../src/components/games/StadtLandFluss.tsx):
  - Komplett im **Party-Sticker-Design** (`StickerSurface`, `Button`, `TextField`, `Badge`, `ListRow`, `SectionHeader`), deutsche du-Form, mindestens 12 px Text, Touch-Flächen ≥ 44×44 pt.
  - Deckt alle 6 Ansichten ab: Lobby mit 64er-Kategorie-Auswahl & Vorschlägen, Buchstaben-Countdown, Schreibphase mit `TextField`s + Auto-Save + „STOPP!“ + pinkem Nachlauf-Banner, Prüfphase mit großen `✓ Gültig` / `✗ Ungültig`-Knöpfen, Rundenübersicht inkl. optionalem Trink-Hook und Endstand im `SessionReport`-Stil (Gesamtrangliste, Auszeichnungen `Einzelkämpfer`/`Wortakrobat`/`Runden-Rakete`, XP-Claim).
- [`src/app/(tabs)/games.tsx`](../src/app/(tabs)/games.tsx):
  - Neuer Eintrag **„Stadt-Land-Fluss“** ausschließlich unter **„📱 Multi-Handy Partyspiele“** (nicht im Einzelgerät-Katalog).
  - „Code eingeben“ (`JoinRoomModal`) erkennt `gameId === "stadt_land_fluss"` automatisch und öffnet direkt `StadtLandFluss`.

---

## 3. Automatisierte Tests & Pflicht-Prüfungen

Neue Testdatei [`tests/slf.test.js`](../tests/slf.test.js) (9 Tests: 64+ Presets & Inhaltsfilter, Umlaute/Artikel/Duplikat-Normalisierung, Buchstabenziehung ohne Wiederholung, Mehrheitsregel/Patt/Nicht-Abstimmende/20-10-5-0-Punkte, DO-Admin-Rechte, Geheimhaltung vor Stopp, Stopp+10s-Nachlauf, 4xx bei unbekannten Aktionen, kompletter 3-Runden-Lauf + XP-Claim, automatischer Timer-Ablauf).

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| **1. Gesamte Testsuite** | `npm test` | **475 / 475 bestanden** (inkl. 9/9 in `tests/slf.test.js`, 0 Fehler) |
| **2. App TypeScript** | `npx tsc --noEmit` | **0 Fehler** |
| **3. API TypeScript** | `npm --prefix api run typecheck` | **0 Fehler** |
| **4. ESLint (App, Tests, API)** | `npx eslint src/ tests/ api/src/` | **0 Fehler, 0 Warnungen** |
| **5. Kontrast- & Theme-Sync** | `node scripts/check-contrast.mjs` | **Alle Light- & Dark-Paare bestanden** |

---

## 4. Playtest-Protokoll (3 echte Browser-Tabs gegen lokale API, 2 volle Spiele)

Durchgeführt am **03.12.2026** gegen lokalen Cloudflare Worker (`http://127.0.0.1:8787`) und lokale Expo-Web-App (`http://localhost:8081`) mit **3 unabhängigen Browser-Spielern** (`storytest1` als Admin/Host, `Ben` und `Clara` über „Code eingeben“).

| Spiel | Raumcode | Einstellungen | Gezogene Buchstaben | Startzeit (UTC) | Endzeit (UTC) | **Gemessene Dauer** | Endstand | Console-Errors |
|---|---|---|---|---|---|---|---|---|
| **Spiel 1** | `K36U` | 3 Runden · 4 Kategorien (`Stadt`, `Land`, `Fluss`, Vorschlag `Lieblings-Snack`) · **Trink-Hooks AN** | `V`, `T`, `K` (3 verschieden) | `17:49:59.896Z` | `17:55:30.208Z` | **330,3 s (5 Min 30 s)** | `storytest1` 105 · `Clara` 95 · `Ben` 80 (`+105 XP`) | **0** |
| **Spiel 2** | `64Q4` | 3 Runden · 4 Kategorien aus 64er-Liste (`Stadt`, `Getränk (auch alkoholfrei)`, `Promi`, `Pizzabelag`) · **Trink-Hooks AUS** | `N`, `H`, `J` (3 verschieden) | `17:57:29.901Z` | `18:02:06.429Z` | **276,5 s (4 Min 37 s)** | `storytest1` 130 · `Clara` 110 · `Ben` 100 (`+130 XP`) | **0** |

### Geprüfte Spielsituationen im echten Browser
- **Lobby & Rollen:** Nicht-Admin `Ben` sah keine Start-/Einstellknöpfe, schlug `Lieblings-Snack` vor; Admin `storytest1` übernahm den Vorschlag mit 1 Tipp.
- **Geheimhaltung vor Stopp:** Während der Schreibphase waren auf Bens Tab keinerlei Antworten des Hosts sichtbar (`hostAnswersLeaked: []`), nur die Fortschrittszähler (`Fortschritt am Tisch`).
- **Stopp + 10 s Nachlauf:** In Spiel 1 durch Host (`STOPP! von storytest1!`), in Spiel 2 durch Nicht-Hosts (`STOPP! von Ben!` in R2, `STOPP! von Clara!` in R3) — pinkes Nachlauf-Banner mit Countdown erschien jeweils sofort.
- **Wertung & Abstimmung live geprüft:**
  - `Allein gültig · 20 Pkt.` (`Nürnberg` in Spiel 2 R1 → Auszeichnung `Einzelkämpfer`).
  - `Doppelt · 5 Pkt.` (`Venedig`, `Thailand` in Spiel 1).
  - `Leer · 0 Pkt.` & `Falscher Buchstabe · 0 Pkt.` (`Apfel` bei `T`) ohne Abstimmknöpfe.
  - `✗ Ungültig`-Mehrheitsablehnung (`Nblabla` von Ben in Spiel 2 R1 durch `storytest1` + `Clara` abgelehnt → `Abgelehnt · 0 Pkt.`).
- **Trink-Hooks AN vs. AUS:** In Spiel 1 erschienen die optionalen Tisch-Aktionen mit Wasser-/Rede-Alternative in R1, R2 und Finale; in Spiel 2 (`Trink-Hooks: Aus`) erschien an keiner Stelle eine Trink-Aktion.

### Screenshots (beide Endstände aus dem Live-Browser)
- Spiel 1 Finale (`K36U`, Trink-Hooks AN, `+105 XP`): [`docs/screenshots/slf_spiel1_finale.png`](screenshots/slf_spiel1_finale.png)
- Spiel 2 Finale (`64Q4`, Trink-Hooks AUS, `Einzelkämpfer`, `+130 XP`): [`docs/screenshots/slf_spiel2_finale.png`](screenshots/slf_spiel2_finale.png)

---

## 5. Apple-1.4.3-Prüfliste

- [x] **Trink-Hooks optional & abschaltbar:** Admin kann sie in der Lobby komplett deaktivieren (in Spiel 2 live verifiziert).
- [x] **Immer gleichwertige Alternative:** Jeder Runden- und Abschluss-Hook nennt ausdrücklich „Wasser zählt genauso“ / „auch alkoholfrei“ sowie eine unterhaltsame Tisch-Alternative (Antwort verteidigen, Kompliment, Schlachtruf).
- [x] **Keine Belohnung für Menge oder Tempo:** Punkte hängen ausschließlich von kreativen, gültigen Wörtern ab.
- [x] **Inhaltsfilter auf eigenen Kategorien:** Blockiert anstößige/sexuelle Begriffe und begrenzt Länge auf 2–30 Zeichen.

---

## 6. Offene Entscheidungen für den Betreiber

- **Standard-Runden & Zeitlimit:** Aktuell stehen 5 Runden, 90 s Schreibzeit, 45 s Prüfzeit je Kategorie und `Q, X, Y, C` als Ausschluss-Standard. In den Playtests dauerten 3 Runden bei 4 Kategorien rund 5 Minuten — für 5 Runden mit 5–6 Kategorien ergibt sich eine angenehme Party-Runde von ca. 10–15 Minuten.
- **Konfiguration & Betrieb:** `src/services/config.ts` steht wieder auf `ACTIVE_ENV = "production"` und `USE_MOCK_ONLY = false`. Branch `feature/stadt-land-fluss` ist bereit für PR gegen `main` (kein Deploy durchgeführt).
