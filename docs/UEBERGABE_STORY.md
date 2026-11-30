# Übergabe: Story-Modus mit echter Tiefe (Story-Engine v3 — alle 3 Welten)

**Datum:** 30.11.2026 · **Branch:** `feature/story-tiefe` (ab `main`)
**Auftrag:** [`docs/AUFTRAG_STORY_TIEFE.md`](./AUFTRAG_STORY_TIEFE.md)

---

## 1. Übersicht & Dokumente

Alle drei Multi-Device-Story-RPGs wurden vollständig auf **Story-Engine v3 (10-Runden-Erzählgraph)** umgestellt. Nach ausdrücklicher Freigabe durch den Betreiber (*„installierte apps müssen nicht aktiv bleiben“*) wurden die alten v2-Storylets sowie der v2-Codepfad restlos und sauber entfernt.

- **Story-Konzepte (alle freigegeben):**
  - [`docs/story/murder_express_v3.md`](./story/murder_express_v3.md) — *Mord im Mitternachts-Express* (1920er Noir-Krimi)
  - [`docs/story/court_treason_v3.md`](./story/court_treason_v3.md) — *Der Verrat am Königshof* (Hof-Intrige & Kronrat)
  - [`docs/story/haunted_manor_v3.md`](./story/haunted_manor_v3.md) — *Escape the Haunted Manor* (Geistervilla & Mitternachts-Bann)
- **Schema- & Engine-Referenz (aktualisiert auf `api/`):** [`docs/STORY_ENGINE_V3.md`](./STORY_ENGINE_V3.md)
- **Playtest-Protokoll (9 vollständige Worker-Durchläufe über alle 3 Stories + Live-Browser-UI):** [`docs/story/playtest_v3.md`](./story/playtest_v3.md)
- **Produktive Story-JSONs (je 16 Knoten, 3 Fallvarianten, 8 Rollen, 11 Hinweise, 6 Rückbezüge, 5 Enden):**
  - [`api/src/games/stories/murder_express_v3.json`](../api/src/games/stories/murder_express_v3.json) (`murder_express_v3`)
  - [`api/src/games/stories/court_treason_v3.json`](../api/src/games/stories/court_treason_v3.json) (`court_treason_v3`)
  - [`api/src/games/stories/haunted_manor_v3.json`](../api/src/games/stories/haunted_manor_v3.json) (`haunted_manor_v3`)

---

## 2. Was an Engine, `GameRoom` und Client geändert wurde

### Backend (`api/src/games/`, `api/src/routes/games.ts`)
- **`storyGraph.ts` & `template.ts`:**
  - **Die drei Gesetze unverändert eingehalten** (10 Runden, 1 Ast/Runde, unveränderte Rundenbudgets `panik` −15…+20, `hinweise` −1…+1, `misstrauen` −15…+20).
  - **Fallvarianten (`caseVariants`) & 3-Merkmals-Matrix (`manifestTraits`):** Einmalige Auslosung beim Spielstart (0 Mehraufwand je Request → Free-Plan < 10 ms CPU). Eindeutige 3-Merkmals-Karten für 4–8 Spieler, bei denen stets exakt 3 Unschuldige je 2 Merkmale mit dem Primär-Verräter (`murderer` / `assassin` / `possessed`) teilen. Neue Platzhalter `{{case:...}}` (öffentlich & privat) und `{{casePrivate:...}}` (strikt privat; im Validator für öffentliche Texte blockiert).
  - **Hinweis-Objekte (`clues`) & `shareClue`:** Private Hinweis-Karten im Notizbuch (Start-Hinweise je Rolle, `grantClues`, `hook.reward.grantClue`), 1× pro Runde privat einem Mitspieler zeigbar (`share_clue`). `isFake` wird strikt serverseitig gehalten und niemals an Clients ausgeliefert.
  - **Rückbezüge, Top-3-Entscheidungen & Rollenziele:** `callbackHint`, `keyDecision` + `impactWeight`, `personalGoal` (inkl. `neverSuspected` und `endingNotAllegiance`), `caseTruth` und `roleReveals` im Finale.
  - **Spannungsanzeige (`tension`):** Qualitative 4-Stufen-Anzeige für Panik (Stufen ab 15/40/65), Misstrauen und Beweislage ohne geheime Rohzahlen.
  - **Apple-1.4.3-Alternative:** `alternativeLabel` + `payWith: "alternative"` für jeden Trink-Hook und jede kostenpflichtige Wahl.
  - **Handytaugliche `TEXT_LIMITS`:** `publicNarrative` 70–130, `resolutionText` 35–75, `secretText` 20–55 Wörter (`validateGraph(..., { strictText: true })` → **0 Fehler, 0 Warnungen** für alle 3 Stories).
- **`storyEngine.ts` & `GameRoom.ts` (v3-only bereinigt):**
  - Veraltete v2-Dateien (`murder_express.json`, `court_treason.json`, `haunted_manor.json`) sowie den kompletten v1/v2-Storylet-/Kapitel-Codepfad entfernt.
  - `GameRoom.ts` ist schlank und rein v3-basiert (`select_game`, `choice`/`vote` inkl. strikter Phasenprüfung, `hook`, `share_clue`, Host-Übergabe bei `/leave`, Doppelklick-Schutz `expectedRevision` auf `/next`, DO-Alarme & `game_sessions`-Messplan).
  - Geheimhaltung: fremde Rollen, `secretPrompt`, `insights`, `secretChoices`, `clues` und `variables` bleiben bis zum Finale strikt verborgen (`othersVisibleRoles === 0`).

### Client (`src/components/games/`, `src/games/`, `src/app/(tabs)/games.tsx`)
- **`StoryGameShell.tsx`** (bereinigt auf v3-only, Party-Sticker-Design nach `docs/DESIGN.md`):
  - Öffentliche Erzählung oben, Rückbezug-Banner (*„Weil ihr in Runde X …“*), 3-Spalten-Spannungsanzeige ohne Rohzahlen, klar abgesetzter Privatbereich mit Sichtschutz (Tippen zum Öffnen), Trink-Hook immer mit 3 gleichwertigen Wegen (Schluck/Wasser · Joker · Alternative), „Wartet auf: …“, und ausführliches Auflösungs-Dossier am Ende (mit thematischem Fraktions-Label *Passagiere / Kronrat / Expedition*).
- **`StoryNotebookModal.tsx`**: Notizbuch mit eigenen & gezeigten Hinweisen, „Einem Spieler zeigen“ (1×/Runde) und thematischer Merkmals-Übersicht (*Bordkarten / Wappen-Liste / Expedition*). Als nachgelagertes `<Modal>` gerendert (RN-Web-Stacking-Regel aus `PROJEKTUEBERGABE.md`).
- **`MultiplayerLobbyModal.tsx`** & **`src/games/stories/index.ts`** & **`src/app/(tabs)/games.tsx`**: Alle 3 v3-Stories (`murder_express_v3`, `court_treason_v3`, `haunted_manor_v3`; je 4–8 Spieler, ~35 Min) mit Live-Sync (`select_game`) im Party-Sticker-Design.

---

## 3. Testergebnis & Verifikation

Alle Pflichtprüfungen laufen mit **0 Fehlern**:

| Prüfung | Ergebnis |
|---|---|
| `npm test` (alle Suiten inkl. `storyGraph.test.js`, `storyGraphRoom.test.js`, `gameengine.test.js`, `gamerooms.test.js`, `gamesessions.test.js`) | **463 / 463 bestanden (0 Fehler)** |
| `npx tsc --noEmit` | **0 Fehler** |
| `npm --prefix api run typecheck` | **0 Fehler** |
| `npx eslint src/ tests/ api/src/` | **0 Fehler, 0 Warnungen** |
| `node scripts/check-contrast.mjs` | **Alle Light- & Dark-Kontraste bestanden** |
| `validateGraph(..., { strictText: true })` (alle 3 v3-Stories) | **OK: 0 Fehler, 0 Warnungen** |
| `src/services/config.ts` (`ACTIVE_ENV` / `USE_MOCK_ONLY`) | `"production"` / `false` (verifiziert) |

---

## 4. Datenbank-Migration

**Keine neue Migration nötig.** Die Tabelle `game_sessions` (Migration `0003_game_sessions.sql`) nimmt die v3-Messwerte (`game_id = 'murder_express_v3' | 'court_treason_v3' | 'haunted_manor_v3'`, `rounds_played`, `last_scene_id`, `jokers_issued`, `jokers_used`, `completed`) direkt ohne Schemaänderung auf.

---

## 5. Apple-1.4.3-Prüfliste aller neuen Texte (alle 3 Stories)

Automatisiert geprüft über alle 48 Knoten (3 × 16) in `tests/storyGraph.test.js` sowie manuell geprüft über alle Rollen, Hinweise, Enden und UI-Komponenten:

- [x] **Gleichwertige Alternative zu jedem Trink-Hook:** Alle 48 Knoten über `murder_express_v3.json`, `court_treason_v3.json` und `haunted_manor_v3.json` haben `jokerAllowed: true` UND ein konkretes `alternativeLabel` (`payWith: "alternative"` — spieltechnisch 100 % gleichwertig).
- [x] **Gleichwertige Alternative bei jeder kostenpflichtigen Wahl:** Alle bezahlten Optionen (`requiresSipsOrJoker: 1`) bieten Schluck (Wasser zählt genauso), Joker und gleichwertige Spiel-Alternative.
- [x] **Keine Belohnung für Menge oder Tempo:** Alle Hooks verlangen moderat 0–1 Schluck (Finale max. 1–2 mit Hinweis *„Wasser zählt genauso — wer aussetzen will, setzt aus.“*). Kein Wetttrinken, keine Punktbelohnung für Alkoholmenge.
- [x] **Nichts Sexuelles:** Geprüft über alle 48 Knoten, 24 Rollen, 33 Hinweise und 15 Enden — 0 entsprechende Stellen.
- [x] **Klassischer Mystery-/Intrigen-/Grusel-Ton statt drastischer Gewalt:** Keine expliziten Gewalt- oder Verletzungsbeschreibungen; klassische Krimi-, Hofintrigen- und Geisterhaus-Atmosphäre.

---

## 6. Nächste Schritte für den Betreiber

1. **Review & Merge / PR:** Branch `feature/story-tiefe` gegen `main` prüfen und mergen.
2. **Deploy (bewusst nicht automatisch ausgeführt):** Nach dem Merge `api/` (`wrangler deploy`) sowie Web/Expo-Build neu ausrollen.
3. **Live-Messung (`game_sessions`):** Nach den ersten echten Party-Runden die Kennzahlen in der Admin-Konsole prüfen und in [`docs/story/playtest_v3.md`](./story/playtest_v3.md) §6 nachtragen.
