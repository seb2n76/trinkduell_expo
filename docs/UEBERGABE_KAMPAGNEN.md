# Übergabe: Pilot-Kampagne „Mord im Mitternachts-Express“ (Paket C)

**Datum:** 06.12.2026  
**Branch:** `feature/story-kampagnen`  
**Auftrag:** [`docs/AUFTRAG_KAMPAGNE_EXPRESS.md`](./AUFTRAG_KAMPAGNE_EXPRESS.md)  
**Freigabe:** [`docs/story/FREIGABE_KAMPAGNEN.md`](./story/FREIGABE_KAMPAGNEN.md) (Betreiber-Entscheidung vom 06.12.2026: *„Express als Pilot, sonst alles Ja“*)

> **Betriebshinweis:** Es wurde **kein Deploy**, **keine Migration gegen die Produktionsdatenbank**, keine Secrets-Änderung und keine Änderung im Cloudflare-Dashboard durchgeführt. `src/services/config.ts` steht wieder auf `ACTIVE_ENV = "production"` und `USE_MOCK_ONLY = false`.

---

## 1. Freigabe & Scope-Einhaltung

- **Umgesetzt laut Freigabe:**
  - **Ausschließlich *Mord im Mitternachts-Express*** (`murder_express_v3`) wurde zur 3-Kapitel-Kampagne ausgebaut.
  - **Kapitel 1 (`api/src/games/stories/murder_express_v3.json`) blieb byte-genau unverändert** (`0` Zeilen Diff gegen `main`).
  - **Kurzspiel (~35 Min) erhalten:** In der Lobby wählt der Host nur beim Express zwischen *„Kurzspiel (~35 Min)“* (1 Kapitel) und *„Kampagne (~2,5 Std.)“* (3 Kapitel). Bei *Königshof* und *Haunted Manor* erscheint der Schalter nicht.
  - **Stadt-Land-Fluss (PR #12) sauber gemergt & geschützt:** `isSlfRoom(room)` überspringt sämtliche Kampagnen- und `discuss`-Logik; alle 9 SLF-Tests bleiben 100 % grün.
  - **Haunted Manor Kerzenlicht-Fix (Etappe 6):** Reine Balance-Korrektur ohne neue Kapitel.

---

## 2. Engine-Änderungen & geänderte Fassung von Gesetz 1

### 2.1 Aktualisiertes Gesetz 1 (`docs/STORY_ENGINE_V3.md`)
- **Bisher:** 1 Story = genau 1 Graph mit `totalRounds` 8–10.
- **Neu (freigegeben am 06.12.2026 via `docs/story/FREIGABE_KAMPAGNEN.md`):**
  - Eine Story darf optional aus **1–4 Kapiteln** bestehen (`chapters` bzw. `storyEngine.getCampaignChapters(gameId)`).
  - Innerhalb **jedes einzelnen Kapitels** gilt Gesetz 1 unverändert streng: feste Rundenanzahl `totalRounds` (8–10), strenge Vorwärtssprünge `N → N+1`, kein vorzeitiges Spielende, letzter Ast immer `fallback`, Ende in `EVALUATE_ENDING`.
  - Bei Zwischenkapiteln erzeugt `EVALUATE_ENDING` den Kapitelabschluss + deterministischen `CampaignCarryover` (`room.status = "chapter_break"`); im letzten Kapitel entsteht das Kampagnen-Finale (`room.status = "finale"`).
  - Stories ohne weitere Kapitel laufen 100 % abwärtskompatibel als 1-Kapitel-Kurzspiel.
  - Für Kapitel ≥ 2 (`mechanics.compactText: true`) gelten kompaktere Textgrenzen (`publicNarrative`: 50–90 Wörter, `resolutionText`: 28–65 Wörter, `secretText`: 15–45 Wörter), damit Spielzeit am Tisch durch Gespräche statt Textwände entsteht.

### 2.2 Technische Kernänderungen
- **`api/src/games/storyGraph.ts`:**
  - `extractCarryover` & `applyCarryover`: deterministischer Carryover-Snapshot mit harter **< 4 KB UTF-8-Garantie** (`TextEncoder`), gedämpften Startwerten (`panik <= 40`, `misstrauen <= 40`, `hinweise <= 3`), Rollen-Mapping (`manifestByRole`, `cluesByRole`) für Spielerwechsel am 2. Abend, genau 3 Recap-Sätzen (*„Was bisher geschah“*) und **frischen 2 Jokern je Kapitel**.
  - `node.discuss` (Validator + Laufzeit): unterstützt `interrogation_spotlight`, `table_negotiation` und `group_reconstruction` (mind. 3 `privateFragments`, strikt in `privateNodeState.discussFragment`, nie in `publicNodeState`).
  - `graphSignature(story)` & `validateCampaign(chapters, opts)`: sichert paarweise verschiedene Graph-Signaturen ab.
- **`api/src/games/storyEngine.ts`:** Statische Imports für `murder_express_v3_ch2.json` und `murder_express_v3_ch3.json`; `hasCampaign(gameId)` ist ausschließlich für `murder_express_v3` `true`.
- **`api/src/games/GameRoom.ts`:**
  - Vorgeschaltete Sprechphase `discuss` (45–90 s): blockt `choice`/`vote` mit `409 PHASE_CLOSED` (*„Diese Phase ist vorbei.“*), öffnet Abstimmung erst nach Ablauf oder Host-`/next` (*„Jetzt abstimmen“*).
  - Kapitelübergang `chapter_break`, Host-Aktionen `continue_campaign` (direkt im selben Raum) und `pause_campaign` (D1-Speicherung + sauberes Schließen), `/create-resume` + `assign_slot` für Spielerwechsel.
  - **Free-Plan-Disziplin:** D1-Schreibzugriffe in `story_campaigns` erfolgen ausschließlich an Kapitelgrenzen, bei Pause, Abschluss oder Fortsetzen — niemals pro Poll oder Rundenaktion.
- **`api/migrations/0004_story_campaigns.sql`, `api/src/db/campaigns.ts`, `api/src/cron.ts`:**
  - Rein additive Tabelle `story_campaigns` + 2 Indizes; 6-stellige unverwechselbare Kampagnen-Codes (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, ohne `0/O/1/I/L`); 30-Tage-TTL mit automatischer Bereinigung im bestehenden Cron (`cleanupExpiredDbRecords`).
- **`api/src/routes/games.ts` (Sicherheit laut Freigabe):**
  - Statische Routen `GET /api/game-rooms/campaigns/mine` und `POST /api/game-rooms/resume-campaign` **vor** `/:code` registriert.
  - Rate-Limit auf `POST /resume-campaign` (`campaignresume:ip:<ip>`, max. 20 Fehlversuche / 10 Min → `429`).
  - Strenge `host_user_id`-Prüfung: Gehört eine Kampagne einem eingeloggten Host, erhalten fremde oder anonyme Aufrufer `403` ohne jeglichen Daten-Leak.
- **Client-UI (`StoryGameShell.tsx`, `MultiplayerLobbyModal.tsx`, `ResumeCampaignModal.tsx`, `src/app/(tabs)/games.tsx`, `src/services/api.ts`, `src/games/storyEngine/types.ts`):**
  - Party-Sticker-Sprechauftrag-Karte (`discuss`) inkl. privater Fragment-Karte bei `group_reconstruction` und eigenem Depot-HUD in Express Kapitel 2 (`01:05 Uhr · Abfahrt 02:30 Uhr`, `Panik im Depot`, `Depot-Spuren`).
  - `chapter_break`-Pausenbildschirm mit Kapitel-Ergebnis, *„Was bisher geschah“*, Zwischenstand, Hydrations-Erinnerung, 6-stelligem Code mit Kopier-Button sowie Host-Aktionen.
  - Express-exklusiver Lobby-Schalter (*Kurzspiel* vs. *Kampagne*), Fortsetzungs-Modal (`ResumeCampaignModal`) und Rollenplatz-Wechsel (`Platz wechseln`) in fortgesetzten Lobbys.

---

## 3. Kapitelübersicht, 5-Graphen-Anti-Reskin & Enden-Reihenfolge

### 3.1 Die 5 paarweise verschiedenen Graph-Signaturen

| Graph | Modus | Runden | Graph-Signatur (`mode\|rounds\|shape`) | Knoten |
|---|---|---|---|---|
| **Express Kapitel 1** (`murder_express_v3`, Bestand unverändert) | `deduction` | 10 | `deduction\|10\|1,2,1,2,2,2,1,2,2,1` | 16 |
| **Express Kapitel 2** (*Jagd durch das Grenzdepot*) | `escape` | 9 | `escape\|9\|1,1,2,2,2,1,2,2,1` | 14 |
| **Express Kapitel 3** (*Das Tribunal im Grand Hotel*) | `deduction` | 10 | `deduction\|10\|1,2,2,1,3,2,1,2,1,1` | 16 |
| **Königshof** (`court_treason_v3`) | `intrigue` | 10 | `intrigue\|10\|1,1,2,2,3,1,2,2,1,1` | 16 |
| **Haunted Manor** (`haunted_manor_v3`) | `escape` | 8 | `escape\|8\|1,1,2,1,2,2,3,2` | 14 |

Alle 5 Graphen sind im Test (`tests/storyGraph.test.js`) paarweise auf Ungleichheit geprüft; Kapitel 2 und 3 erfüllen `validateGraph(..., { strictText: true })` mit **0 Fehlern und 0 Warnungen**.

### 3.2 Kapitel-3-Enden in fester Prioritätsreihenfolge (7 Enden inkl. `fallback`)

Wenn mehrere Bedingungen gleichzeitig zutreffen, gewinnt stets das **erste** zutreffende Ende von oben nach unten (`evaluateEnding`):

| Prio | Ende (`id`) | Titel | Sieger-Team | Bedingungen |
|---:|---|---|---|---|
| **1** | `vollstaendige_aufklaerung` | *Vollständige Aufklärung — Triumph über alle drei Kapitel* | Die Meister-Ermittler (`town`) | `suspectRole: "murderer"`, `hinweise >= 5`, Flag `c3_beweiskette_komplett`, `panik <= 65` |
| **2** | `doppelter_triumph` | *Doppelter Triumph — Vom Express bis ins Grand Hotel* | Die Ermittler (`town`) | `suspectAllegiance: "traitor"`, Flag `k1_taeter_gefasst` (K1), Flag `c2_mappe_gesichert` (K2) |
| **3** | `spaete_gerechtigkeit` | *Späte Gerechtigkeit im Kaminzimmer* | Die Ermittler (`town`) | `suspectAllegiance: "traitor"`, `panik <= 79` |
| **4** | `presse_skandal` | *Schlagzeile im Morgengrauen — Der große Skandal* | Die Öffentlichkeit & Reporterin (`neutral`) | Flag `c3_skandal_oeffentlich`, `misstrauen >= 45` |
| **5** | `hotel_im_chaos` | *Blackout im Grand Hotel — Flucht in den Schneesturm* | Die Verschwörung (`traitor`) | `panik >= 80` |
| **6** | `justizirrtum_am_tribunal` | *Bitterer Justizirrtum — Ein Unschuldiger zahlt* | Die Verschwörung (`traitor`) | `suspectAllegiance: "town"` |
| **7** | `schatten_siegt` *(Fallback)* | *Die Schatten des Mitternachts-Express leben weiter* | Die Verschwörung (`traitor`) | **bedingungslos (`conditions: []`)** |

---

## 4. Playtest-Ergebnisse (gemessen im echten Browser, 06.12.2026)

Ausführliches Protokoll: [`docs/story/playtest_v3.md`](./story/playtest_v3.md) (§ 8 „Kampagne Express“).

| Durchlauf | Setup | Gemessene Dauern (lokaler Browser, 0 Console-Errors) | Befund |
|---|---|---|---|
| **Durchlauf A** *(4 Tabs an einem Stück)* | Raum `WF2U` · Kampagne `XBSQQW` · 4 Spieler | K1: `612,66 s` (`10:13`) · Pause 1: `11,20 s` · K2: `359,75 s` (`06:00`) · Pause 2: `7,65 s` · K3: `796,07 s` (`13:16`) · **Gesamt: `1.787,33 s` (`29:47`)** | Kompletter Durchlauf bis K3-Finale (*Vollständige Aufklärung*). `discuss`-Karte, Fragment-Geheimhaltung bei `group_reconstruction`, Depot-HUD & K2-`room_split` sowie K3-Rückbezüge im Browser verifiziert. |
| **Durchlauf B** *(5 Tabs, Pause & Spielerwechsel)* | Alt `G25Z` → Code `DV3M42` → Neu `XGDA` · 5 Spieler (`Eva` → **`Frank`**) | K1: `~594,08 s` (`09:54`) · Pause+Save+Resume+Slot-Wechsel: `517,74 s` (`08:38`) · K2 (mit Frank): `608,15 s` (`10:08`) · **Gesamt: `~1.719,97 s` (`28:40`)** | Pausieren & Schließen sauber, Fortsetzen über Code `DV3M42` eröffnete frischen Raum `XGDA` (`Fortsetzung · Kapitel 2/3`). Neuer Spieler `Frank` übernahm nahtlos `Eva`s Platz und spielte K2 komplett durch bis zur Pause vor K3. |

### Befund zur Gesamtspielzeit (< 100 Min-Risiko bei schnellen Runden)
- Die gemessene Browser-Klickzeit ohne echte Tischdebatten betrug **29:47 Min** für alle 3 Kapitel.
- Am realen Tisch ergibt sich eine realistische Spanne von **~107–127 Min**, bei sehr zügigen 4er-Runden (die `discuss` früh überspringen) jedoch potenziell **~85–95 Min** (unter 100 Min).
- **Konkreter Vorschlag für sicher 120–160 Min (ohne Text aufzublähen):**
  1. **2 optionale `discuss`-Overlays für Kapitel 1 nur im Kampagnen-Modus** (vor R3-Verdächtigung & R10-Anklage über `GameRoom.ts`, ohne `murder_express_v3.json` anzutasten) → +8–10 Min.
  2. **25–30 s Mindest-Sprechzeit** bevor der Host-Button „Jetzt abstimmen“ aktiv wird + 90–120 s Richtzeit für `group_reconstruction` / `interrogation_spotlight` → +10–15 Min.
  3. **Geführte 3-Minuten-Tischfrage auf dem Pausenbildschirm** (*„Wer steht nach diesem Kapitel unter Verdacht — und welche Spur fehlt noch?“*) → +6–10 Min.

---

## 5. Kerzenlicht-Fix im Haunted Manor (Etappe 6)

### Kurve vorher vs. nachher (`haunted_manor_v3.json`)

| Kennzahl / Verlauf | Vorher (`feature/story-eigenstaendig`) | Nachher (`078ebb6`) |
|---|---|---|
| **Startlicht** | `80 / 100` | **`70 / 100`** |
| **Licht-Gewinn durch Trink-Hooks (`onComplete`)** | `+5` bis `+10` pro Runde (bis +55 gesamt!) | **`0` (komplett entfernt)** |
| **Grundverbrauch je Runde** | `0` bis `-5` (teilw. `+5` auf Hauptästen) | **`-5` bis `-10` je Runde** (`-15` bei falscher Rätselwahl), nur gezielte Wachs-/Altarfunde in Wintergarten & Kapelle (`+10`) |
| **Fehlerfreier Co-Op-Lauf (R0 → R8)** | `80 → … → 100` (dauerhaft am Maximum) | **`70 → 65 → 70 → 65 → 60 → 55 → 50 → 45 → 40`** *(Ziel: 35–60 ✅, nie 100!)* |
| **1 Fehler (R3 falsch)** | ~85–95 | **`70 → 65 → 70 → 55 → 50 → 45 → 40 → 35 → 30`** |
| **2 Fehler (R3 + R5 falsch)** | ~70–80 (Dämmerung löste nie aus) | **`70 → 65 → 70 → 55 → 50 → 35 → 30 → 25 → 20`** *(fällt in R6 unter 35 ✅)* |

### Begründung der angepassten Bestands-Tests
- **`tests/storyGraphRoom.test.js` (Zeile 301):** `assert.equal(started.json.room.gameState.graphPublic.resources.licht, 80)` wurde auf **`70`** angepasst, weil das Startlicht laut Auftrag Etappe 6 gezielt von `80` auf `70` gesenkt wurde. Alle übrigen Manor-Assertions (8 Runden, `room_split`-Geheimhaltung, Ende `fluch_gebrochen`, 4 Entkommene) blieben unverändert grün.
- **Neuer Zielkurven-Test in `tests/storyGraph.test.js`:** Prüft Startwert `70`, `<= 0` Lichtgewinn auf allen `drinkingHook.onComplete`, mindestens `-5` Grundverbrauch auf allen Ästen, fehlerfreien Lauf im Korridor `35–60` (mit und ohne Hook-Bestätigung) sowie Drop `< 35` in R4–R6 bei 2 Fehlern.

---

## 6. Testergebnisse (alle 5 Pflicht-Checks)

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| **Testsuite (Unit + Worker/D1/DO)** | `npm test` | **488 / 488 bestanden**, 0 Fehler (inkl. `tests/campaign.test.js`, `tests/storyGraph.test.js`, `tests/storyGraphRoom.test.js`, `tests/slf.test.js`) |
| **TypeScript App** | `npx tsc --noEmit` | **0 Fehler** |
| **TypeScript API** | `npm --prefix api run typecheck` | **0 Fehler** |
| **ESLint** | `npx eslint src/ tests/ api/src/` | **0 Fehler, 0 Warnungen** |
| **Kontrast & Token-Sync** | `node scripts/check-contrast.mjs` | **Alle Light- & Dark-Kontrastprüfungen bestanden** |

---

## 7. Apple-1.4.3-Prüfliste (über 2,5 Stunden je Kapitel geprüft)

- [x] **Kapitel 1 (`murder_express_v3.json`):** Unverändert aus v3-Abnahme — alle Hooks mit `jokerAllowed: true` & gleichwertiger Alternative, 2 Joker.
- [x] **Kapitel 2 (`murder_express_v3_ch2.json`):** Maximal **3** Knoten mit `sips > 0` in der gesamten Datei (höchstens 2 auf einem Durchlaufpfad, max. **1 Schluck**), alle 14 Knoten mit `jokerAllowed: true` und gleichwertiger nicht-alkoholischer `alternativeLabel`, **2 frische Joker** zu Kapitelbeginn.
- [x] **Kapitel 3 (`murder_express_v3_ch3.json`):** Maximal **3** Knoten mit `sips > 0` in der gesamten Datei (höchstens 2 auf einem Durchlaufpfad, max. **1 Schluck**), alle 16 Knoten mit `jokerAllowed: true` und gleichwertiger `alternativeLabel`, **2 frische Joker** zu Kapitelbeginn.
- [x] **Aktive Hydrations-Pausen:** Jeder `chapter_break`-Pausenbildschirm zeigt eine prominente Wasser- & Verschnaufpause-Karte.
- [x] **Keine Belohnung für Trinkmenge oder Tempo; nichts Sexuelles, keine grafische Gewalt:** Automatisiert per `tests/storyGraph.test.js` (`strictText: true`) und manueller Prüfung abgesichert.
- [x] **Haunted Manor Balance-Fix:** Entfernt zusätzlich den früheren `+5/+10 Licht`-Vorteil auf Trink-Hooks — Trinken bringt nun auch dort keinen Ressourcen-Vorteil mehr.

---

## 8. Offene Entscheidungen für den Betreiber

1. **Ausbau von *Der Verrat am Königshof* & *Escape the Haunted Manor*:**
   - Die gesamte Kampagnen-Infrastruktur (Engine, Carryover, `discuss`, D1-Migration `0004`, Cron, Pause/Resume-UI) ist jetzt fertig und am Express-Piloten bewährt. Sollen als Nächstes Kapitel 2 & 3 für **Königshof** (`court_treason_v3`) und **Haunted Manor** (`haunted_manor_v3`) nach demselben Muster folgen?
2. **Tempo-Option für stabil > 120 Min am Tisch:**
   - Sollen die in § 4 vorgeschlagenen 2 optionalen `discuss`-Overlays für Express Kapitel 1 (nur im Kampagnen-Modus) + 25–30 s Mindest-Sprechzeit nachgezogen werden, oder soll erst reales Gruppen-Feedback aus der ersten Live-Testrunde abgewartet werden?
3. **Produktion (erst nach deinem PR-Review & Merge):**
   - Vor dem nächsten API-Deploy muss `wrangler d1 migrations apply DB --remote` die additive Migration `0004_story_campaigns.sql` auf der Produktions-D1 ausführen (hier bewusst noch **nicht** erfolgt).
