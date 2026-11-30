# Übergabe: Story-Modus mit echter Tiefe (v3-Pilot Mitternachts-Express)

**Datum:** 30.11.2026 · **Branch:** `feature/story-tiefe` (ab `main`)
**Auftrag:** [`docs/AUFTRAG_STORY_TIEFE.md`](./AUFTRAG_STORY_TIEFE.md)

---

## 1. Übersicht & Dokumente

- **Story-Konzept (Schritt 1, freigegeben):** [`docs/story/murder_express_v3.md`](./story/murder_express_v3.md)
- **Schema- & Engine-Referenz (aktualisiert auf `api/`):** [`docs/STORY_ENGINE_V3.md`](./STORY_ENGINE_V3.md)
- **Playtest-Protokoll (2× 4 Spieler, 1× 6 Spieler, Live-Browser):** [`docs/story/playtest_v3.md`](./story/playtest_v3.md)
- **Pilot-Story-JSON:** [`api/src/games/stories/murder_express_v3.json`](../api/src/games/stories/murder_express_v3.json) (ID: `murder_express_v3`; die alte v2-Datei `murder_express.json` bleibt bis zur Abnahme und App-Versions-Prüfung voll lauffähig).

---

## 2. Was an Engine, `GameRoom` und Client geändert wurde

### Backend (`api/src/games/`, `api/src/routes/games.ts`)
- **`storyGraph.ts` & `template.ts`:**
  - **Die drei Gesetze unverändert eingehalten** (10 Runden, 1 Ast/Runde, unveränderte Rundenbudgets `panik` −15…+20, `hinweise` −1…+1, `misstrauen` −15…+20).
  - **Fallvarianten (`caseVariants`) & Passagier-Matrix (`manifestTraits`):** Einmalige Auslosung beim Spielstart (0 Mehraufwand je Request → Free-Plan < 10 ms CPU). Eindeutige 3-Merkmals-Bordkarten für 4–8 Spieler, bei denen stets exakt 3 Unschuldige je 2 Merkmale mit dem Mörder teilen. Neue Platzhalter `{{case:...}}` (öffentlich & privat) und `{{casePrivate:...}}` (strikt privat; im Validator für öffentliche Texte blockiert).
  - **Hinweis-Objekte (`clues`) & `shareClue`:** Private Hinweis-Karten im Notizbuch (Start-Hinweise je Rolle, `grantClues`, `hook.reward.grantClue`), 1× pro Runde privat einem Mitspieler zeigbar (`share_clue`). `isFake` wird strikt serverseitig gehalten und niemals an Clients ausgeliefert.
  - **Rückbezüge, Top-3-Entscheidungen & Rollenziele:** `callbackHint`, `keyDecision` + `impactWeight`, `personalGoal` (inkl. `neverSuspected` und `endingNotAllegiance`), `caseTruth` und `roleReveals` im Finale.
  - **Spannungsanzeige (`tension`):** Qualitative 4-Stufen-Anzeige für Panik, Misstrauen und Beweislage ohne geheime Rohzahlen.
  - **Apple-1.4.3-Alternative:** `alternativeLabel` + `payWith: "alternative"` für jeden Trink-Hook und jede kostenpflichtige Wahl.
  - **Handytaugliche `TEXT_LIMITS`:** `publicNarrative` 70–130, `resolutionText` 35–75, `secretText` 20–55 Wörter (`validateGraph(..., { strictText: true })` → 0 Fehler, 0 Warnungen).
- **`GameRoom.ts` & `routes/games.ts`:**
  - Spielt **v2 (`chapters`/`storylets`) und v3 (`graph`) parallel** anhand des Story-Formats.
  - Neue v3-Aktionen (`choice`/`vote`, `hook`, `share_clue`) sowie Lobby-Sync (`select_game`).
  - Messplan-Hooks (`syncGameSession` → D1 `game_sessions`) erfassen für v3 Rundenfortschritt, letzte Szene, Akt, Abschluss und Joker-Verbrauch.
  - Geheimhaltung: fremde Rollen, `secretPrompt`, `insights`, `secretChoices`, `clues` und `variables` bleiben bis zum Finale strikt verborgen (`othersVisibleRoles === 0`).

### Client (`src/components/games/`, `src/games/`, `src/app/(tabs)/games.tsx`)
- **`StoryGameShell.tsx`** vollständig im Party-Sticker-Design (`StickerSurface`, `Button`, `Badge`, `ListRow`, `SectionHeader`, `docs/DESIGN.md`) neu aufgebaut (unterstützt v3 und v2):
  - Öffentliche Erzählung oben, Rückbezug-Banner (*„Weil ihr in Runde X …“*), 3-Spalten-Spannungsanzeige ohne Rohzahlen, klar abgesetzter Privatbereich mit Sichtschutz (Tippen zum Öffnen), Trink-Hook immer mit 3 gleichwertigen Wegen (Schluck/Wasser · Joker · Alternative), „Wartet auf: Anna, Ben“, und ausführliches Auflösungs-Dossier am Ende.
- **`StoryNotebookModal.tsx`** (neu): Notizbuch mit eigenen & gezeigten Hinweisen, „Einem Spieler zeigen“ (1×/Runde) und öffentlicher Bordkarten-Liste. Als nachgelagertes `<Modal>` gerendert (RN-Web-Stacking-Regel aus `PROJEKTUEBERGABE.md`).
- **`MultiplayerLobbyModal.tsx`** im Party-Sticker-Design neu aufgebaut: Story-Auswahl mit Dauer, Spielerzahl, Prämisse und Live-Sync an Gäste (`select_game`).
- **Abwärtskompatibilität:** Alte installierte App-Versionen kennen `murder_express_v3` nicht und spielen unverändert `murder_express` (v2). Neue Clients starten `murder_express_v3`, können aber weiterhin v2-Räumen beitreten.

---

## 3. Testergebnis & Verifikation

Alle Pflichtprüfungen laufen mit **0 Fehlern**:

| Prüfung | Ergebnis |
|---|---|
| `npm test` (inkl. 27 v3-Engine-/Content-Tests & `storyGraphRoom.test.js`) | **481 / 481 bestanden (0 Fehler)** |
| `npx tsc --noEmit` | **0 Fehler** |
| `npm --prefix api run typecheck` | **0 Fehler** |
| `npx eslint src/ tests/ api/src/` | **0 Fehler, 0 Warnungen** |
| `node scripts/check-contrast.mjs` | **Alle Light- & Dark-Kontraste bestanden** |
| `validateGraph(murder_express_v3, { strictText: true })` | **OK: 0 Fehler, 0 Warnungen** |
| `src/services/config.ts` (`ACTIVE_ENV` / `USE_MOCK_ONLY`) | `"production"` / `false` (zurückgesetzt) |

---

## 4. Datenbank-Migration

**Keine neue Migration nötig.** Die Tabelle `game_sessions` (Migration `0003_game_sessions.sql`) nimmt die v3-Messwerte (`game_id = 'murder_express_v3'`, `rounds_played`, `last_scene_id`, `jokers_issued`, `jokers_used`, `completed`) direkt ohne Schemaänderung auf.

---

## 5. Apple-1.4.3-Prüfliste aller neuen Texte

Geprüft wurden alle Texte in `api/src/games/stories/murder_express_v3.json`, `StoryGameShell.tsx`, `StoryNotebookModal.tsx` und `MultiplayerLobbyModal.tsx` (zudem automatisiert im Test `Pilot murder_express_v3.json: strictText = 0 Fehler & 0 Warnungen, Apple 1.4.3 überall`):

- [x] **Gleichwertige Alternative zu jedem Trink-Hook:** Alle 16 Knoten haben `jokerAllowed: true` UND ein konkretes `alternativeLabel` (z. B. *„Alibi in einem Satz laut sagen“*, *„5 Sekunden ruhigen Blickkontakt halten“*, *„20-sekündiges Schlussplädoyer halten“*), spieltechnisch 100 % gleichwertig (`payWith: "alternative"`).
- [x] **Gleichwertige Alternative bei bezahlten Choices:** `r1_salonwagen.kovacs_druck` (`requiresSipsOrJoker: 1`) bietet ebenfalls Schluck (Wasser zählt genauso), Joker und gleichwertige Frage-Alternative.
- [x] **Keine Belohnung für Menge oder Tempo:** Alle Hooks haben `sips: 0` oder `1` (Abschluss-Runde max. 1–2 mit explizitem Hinweis *„Wasser zählt genauso — wer aussetzen will, setzt aus.“*). Kein Wetttrinken, keine Punktbelohnung für Alkoholmenge.
- [x] **Nichts Sexuelles:** Geprüft über alle 16 Knoten, 8 Rollen, 11 Hinweise und 5 Enden — 0 entsprechende Stellen.
- [x] **Krimi-Ton statt drastischer Gewalt:** Klassischer 1920er-Whodunnit-Ton (wie Agatha Christie); keine expliziten Gewalt- oder Verletzungsbeschreibungen.

---

## 6. Offene Entscheidungen & Nächste Schritte

1. **Deploy & Live-Messung (`game_sessions`):** Nach Merge & Deploy (`wrangler deploy` für `api/`, Static-Assets-Deploy für Web) die `game_sessions`-Werte für `murder_express` (v2) vs. `murder_express_v3` (v3) vergleichen und in `docs/story/playtest_v3.md` §5 ergänzen.
2. **Schritt 6 (erst nach Pilot-Abnahme durch den Betreiber):**
   - **Der Verrat am Königshof (`court_treason_v3`):** Eigenes Erzähl-Konzept nach `docs/story/court_treason_v3.md` erstellen und freigeben lassen (Intrigen-Matrix, 3 Hof-Komplott-Varianten, Giftbecher-/Siegel-Hinweise, 10-Runden-Graph).
   - **Escape the Haunted Manor (`haunted_manor_v3`):** Eigenes Erzähl-Konzept nach `docs/story/haunted_manor_v3.md` erstellen und freigeben lassen (Co-Op-Spuk + Besessenheits-Varianten, Raum-Schlüssel im Notizbuch, 10-Runden-Graph).
   - **Entfernung von v2 (`murder_express.json`, `court_treason.json`, `haunted_manor.json` und v2-Pfad in `GameRoom.ts`):** Erst nach ausdrücklicher Rückfrage beim Betreiber, sobald keine installierte App-Version mehr v2-Story-IDs anfragt.
