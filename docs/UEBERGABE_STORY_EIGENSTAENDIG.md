# Übergabe: Eigenständige Story-Spiele — Königshof & Haunted Manor

**Datum:** 01.12.2026 · **Branch:** `feature/story-eigenstaendig` (basiert auf `feature/story-tiefe` / `edf6b3b`)
**Auftrag:** `docs/AUFTRAG_STORY_EIGENSTAENDIG.md` & Betreiber-Freigabe `docs/story/FREIGABE_EIGENSTAENDIG.md`
**Status:** Alle 5 Schritte vollständig umgesetzt, getestet, im echten Browser geprüft und lokal verifiziert. **Kein Deploy durchgeführt.**

---

## 1. Betreiber-Freigaben & Nachbesserungen (01.12.2026)

Alle Entscheidungen aus `docs/story/FREIGABE_EIGENSTAENDIG.md` wurden **vor dem ersten Code-Commit** vollständig in den Konzepten eingearbeitet (eigener Commit `fd28670`) und anschließend 1:1 in Engine, Stories und Client-UI umgesetzt:

| Punkt | Wortlaut der Betreiber-Entscheidung (01.12.2026) | Umsetzung |
|---|---|---|
| **Haunted Manor Rundenanzahl** | **„Ja, 8 Runden“** | Gesetz 1 in `storyGraph.ts` konfigurierbar gemacht (`totalRounds` zulässig `8–10`, Standard `10`). *Express* & *Königshof* bleiben bei 10 Runden, *Haunted Manor* spielt 8 Runden (`23:10 Uhr` bis `23:59 Uhr`). |
| **Störer im Manor** | **„Nein, reines Co-Op“** | 0 Verräter bei allen Spielerzahlen (4–8). Rolle #6 *Fluchgebundener* vollständig durch neue Team-Rolle **Die Botanikerin** (`botanist`, eigener Wintergarten-Bonus) ersetzt; Rollen 1–8 tragen alle `allegiance: "team"`. |
| **Konzept-Freigabe** | **„Mit Nachbesserungen“** | Sämtliche Detail-Nachbesserungen für *Königshof* (exakte Pakt-Regeln, offene Kündigung ohne Verrat, Enden-Priorität + `fallback`, R10 `noSelfVote` & Einfluss-Tiebreak, feste `pactRounds: [2, 4, 7]`) und *Haunted Manor* (einheitlicher 7-Raum-Grundriss, 2- & 3-Raum-Rätsel mit 3 plausiblen Ablenkern, aktive Eingeschlossene inkl. Wand-Einblicken & `escapeSelf`, Ausweg für leere Räume, Siegel-Erreichbarkeit `>= 3`) als eigener Commit `fd28670` festgehalten — ohne wesentliche Abweichung vom freigegebenen Konzept. |

---

## 2. Vergleichstabelle: Was ist bei den drei Story-Spielen anders?

| Merkmal | Mord im Mitternachts-Express (`murder_express_v3`) | Der Verrat am Königshof (`court_treason_v3`) | Escape the Haunted Manor (`haunted_manor_v3`) |
|---|---|---|---|
| **Status** | **100 % unverändert & grün** | **Komplett neu (Eigenständig)** | **Komplett neu (Eigenständig)** |
| **Spielmodus (`mode`)** | `deduction` (Whodunit & Deduktion) | `intrigue` (Politisches Machtspiel) | `escape` (Reines Co-Op Flucht & Rätsel) |
| **Runden & Ziel-Dauer** | 10 Runden · ~35 Min | 10 Runden · ~32 Min | **8 Runden** · ~26 Min (`23:10–23:59 Uhr`) |
| **Graph-Form (paarweise verschieden)** | `[1, 2, 1, 2, 2, 2, 1, 2, 2, 1]` (16 Knoten) | `[1, 1, 2, 2, 3, 1, 2, 2, 1, 1]` (16 Knoten, 3 Arenen in R5) | `[1, 1, 2, 1, 2, 2, 3, 2]` (14 Knoten, 2 Finale in R8) |
| **Verräter / Mörder?** | Ja (1–2 Verräter vs. Passagiere) | **Kein Mörder** — alle 4–8 Häuser kämpfen um Macht (`house`) | **0 Verräter** — 100 % reines Co-Op (`team`, 4–8 Rollen) |
| **Kern-Ressourcen** | Verdeckte qualitative Spannung (`Panik`, `Misstrauen`, `Beweislage`) | Persönlicher **Einfluss (`0–12`, Start 3)** + `Reichsstabilität` & `Hof-Unruhe` | Sichtbares **Kerzenlicht (`0–100`, Start 80)** + **Bann-Siegel (`0–6`, Start 0)** + **Uhrzeit** |
| **Haupt-Interaktion** | Bordkarten-Matrix, Spur-Tausch, `suspect_vote` | **Geheim-Pakte** (`vote_pact` & `alliance`, nur in R2/R4/R7, inkl. offener Kündigung) + gewichtete **`council_vote`** (`0/+1/+2` Einfluss) + R10 Krönung (`noSelfVote`) | **Raum-Aufteilung (`room_split`)** über 7 Räume auf 3 Etagen, streng private Raum-Funde, **2-Raum- (R3)** & **3-Raum-Rätsel (R5)** mit 3 Ablenkern, aktive Eingeschlossene (`escapeSelf`) |
| **Notizbuch / 2. Tab** | `Hinweise` + `Bordkarten` | `Depeschen` + **`Pakte & Macht`** (Angebote, Antworten, Kündigung, Macht-Stufen) | `Funde` + **`Raumkarte`** (7 Räume über 3 Etagen mit Live-Positionen & Eingeschlossen-Status) |
| **Enden & Sieger** | 5 Enden (Passagiere / Mörder / Entgleisung) | **5 Enden** inkl. Mehrfach-Sieger (`doppelkrone` 2 Sieger, `schattenregentschaft`, `alleinherrschaft`, `stabiler_kronrat` Fallback, `buergerkrieg`) + **Pakt- & Verrats-Chronik** | **4 Enden** (`fluch_gebrochen`, `knapp_entkommen`, `teilflucht`, `haus_behaelt_alle`) + **Flucht-Bilanz** |

---

## 3. Engine- & UI-Änderungen im Überblick

### Server & Engine (Commit `5150e00` + `7f99fa7`)
- [`api/src/games/storyGraph.ts`](../api/src/games/storyGraph.ts):
  - Konfigurierbare Rundenanzahl `totalRounds` (8–10), dynamische Akt-Zuordnung `actOfRound(round, totalRounds)`, kompakte Textgrenzen für `intrigue` & `escape` (`publicNarrative`: 50–90 Wörter, `resolutionText`: 28–65 Wörter, `secretText`: 15–45 Wörter), während `deduction` (Express) unverändert bei 70–130 Wörtern bleibt.
  - **Intrigue-Engine:** `playerInfluence` (0–12, Start 3), `offerPact` (akzeptiert `type ?? pactType`), `respondPact`, `cancelPact` (offene Kündigung ohne Verrat), Pakt-Fenster `pactRounds: [2, 4, 7]`, gewichtete `council_vote` (`spendInfluence: 0|1|2`, `noSelfVote` in R10, Einfluss-Tiebreak), automatische Pakt-Auflösung (+2 gehalten / +3 Bruch & +10 Unruhe / private `pactAlerts`), `influenceTiers` (qualitativ öffentlich, exakter Wert privat), `pactChronicle`, Mehrfach-Sieger-Auswertung.
  - **Escape-Engine:** 7-Raum-Grundriss (`rooms`), `room_split` mit streng privaten Raum-Einblicken & Raum-Funden (`room_visited_*` / `room_empty_*`), `roleBonuses` (inkl. `botanist` im Wintergarten), `visibleResources` (`licht`, `siegel`), `clockTime`, aktive `trappedPlayerIds` mit `onlyForTrapped`-Wand-Einblicken & `escapeSelf`-Ausbruch, `escapeReport`.
- [`api/src/games/storyEngine.ts`](../api/src/games/storyEngine.ts), [`api/src/games/GameRoom.ts`](../api/src/games/GameRoom.ts), [`api/src/routes/games.ts`](../api/src/routes/games.ts): neue Action-Handler (`offer_pact`, `respond_pact`, `cancel_pact`), dynamische `totalRounds`-Telemetrie, deutsche Fehlermeldungen (`NO_SELF_VOTE`, `PACT_ROUND_CLOSED`, `NOT_ENOUGH_INFLUENCE` u. a.).
- [`docs/STORY_ENGINE_V3.md`](../docs/STORY_ENGINE_V3.md): Aktualisierte Dokumentation der Drei Gesetze und aller drei Spielmodi.

### Neue Story-Inhalte & Tests (Commit `3ec140d` + Polish)
- [`api/src/games/stories/court_treason_v3.json`](../api/src/games/stories/court_treason_v3.json): 10 Runden, 16 Knoten, 8 Adels-Häuser, 3 Hof-Szenarien, strenge Validierung **0 Fehler / 0 Warnungen**.
- [`api/src/games/stories/haunted_manor_v3.json`](../api/src/games/stories/haunted_manor_v3.json): 8 Runden, 14 Knoten, 8 reine Co-Op-Rollen (inkl. `botanist`), 7 vereinheitlichte Räume, 3 Spuk-Varianten, strenge Validierung **0 Fehler / 0 Warnungen**.
- [`api/src/games/stories/murder_express_v3.json`](../api/src/games/stories/murder_express_v3.json): **Unverändert** (**0 Fehler / 0 Warnungen**).
- [`tests/storyGraph.test.js`](../tests/storyGraph.test.js) & [`tests/storyGraphRoom.test.js`](../tests/storyGraphRoom.test.js): neuer Anti-Reskin-Strukturtest (Graphen paarweise verschieden), 4/6/8-Spieler-Simulation über alle 3 Stories × 3 Varianten, Geheimhaltungs- & DO-Integrationstests für Pakte, `noSelfVote`, Raum-Funde und `escapeReport`.

### Client-UI im Party-Sticker-Design (Commit `7029154` + Polish)
- [`src/games/storyEngine/types.ts`](../src/games/storyEngine/types.ts), [`src/games/stories/index.ts`](../src/games/stories/index.ts), [`src/app/(tabs)/games.tsx`](../src/app/(tabs)/games.tsx): Vollständige Typen und eigenständige Katalog-/Lobby-Karten für alle 3 Stories.
- [`src/components/games/StoryNotebookModal.tsx`](../src/components/games/StoryNotebookModal.tsx): Modus-spezifischer 2. Tab (**Bordkarten** / **Pakte & Macht** / **Raumkarte** über 3 Etagen).
- [`src/components/games/StoryGameShell.tsx`](../src/components/games/StoryGameShell.tsx):
  - Kein Express-Overlay mehr bei Königshof & Haunted Manor.
  - **Königshof:** `Reichsstabilität` & `Hof-Unruhe`, eigener `Einfluss`, Pakt-Runden-Button, eingehende Pakt-Hinweise, **Einfluss-Einsatz-Schalter (`0 / −1 / −2`)** mit Live-Stimmgewicht (`1×–3×`), `noSelfVote`-Sperre in R10, Verrats-Warnbadge bei `breaksAlliance`, **Pakt- & Verrats-Chronik** im Finale.
  - **Haunted Manor:** `Uhrzeit`, **Kerzenlicht-Balken**, **6 Bann-Siegel-Pips**, `Eingeschlossen`-Status-Banner mit aktivem Spielhinweis, interaktive **Raumkarten-Auswahl** (`room_split`), **Flucht-Bilanz** im Finale.

---

## 4. Playtest-Ergebnisse (gemessene Dauern & Balance-Check)

Vollständiges Protokoll in [`docs/story/playtest_v3.md`](story/playtest_v3.md) (§ 7).

### 4.1 6 vollständige E2E-Durchläufe (echter lokaler Cloudflare Worker + Durable Object)

| Lauf | Story | Spieler | Szenario | Gemessene E2E-Dauer | Ergebnis | Leaks |
|---|---|---|---|---|---|---|
| **K1** | `court_treason_v3` | 4 | Treues Bündnis (`Anna↔Ben`) | **1.320 ms** | `doppelkrone` (Anna & Ben gewinnen) | **0** |
| **K2** | `court_treason_v3` | 4 | **Dauer-Verrat-Test** (Anna bricht R2, R4, R7) | **1.311 ms** | `alleinherrschaft` (Clara gewinnt, Anna verliert; bei Eskalation: `buergerkrieg`, Niemand gewinnt) | **0** |
| **K3** | `court_treason_v3` | 6 | Gemischte Hofrunde + **offene Kündigung** R7 | **2.298 ms** | `alleinherrschaft` (Eva gewinnt, Unruhe 0) | **0** |
| **M1** | `haunted_manor_v3` | 4 | Saubere Co-Op-Flucht (R2/R3 + R4/R5 Rätsel) | **1.296 ms** | `fluch_gebrochen` (Licht 100, Siegel 6, 0 Eingeschlossene) | **0** |
| **M2** | `haunted_manor_v3` | 4 | **Falle & aktiver Selbst-Ausbruch** (R6→R7) | **1.281 ms** | `knapp_entkommen` (Eingeschlossener liest Wand-Hinweis & befreit sich selbst) | **0** |
| **M3** | `haunted_manor_v3` | 6 | **Große Expedition (0 Verräter)** + Botanikerin | **1.948 ms** | `fluch_gebrochen` (Botanikerin-Bonus aktiv, 12 geteilte Funde, 6/6 Ziele ✅) | **0** |

### 4.2 Balance-Antwort: Gewinnt „immer verraten“ im Königshof?
**Nein.** Durch die Kombination aus `noSelfVote` in Runde 10, Gegenkoalitionen der geprellten Häuser, der Bürgerkriegs-Schwelle (`unruhe >= 80`, bei der auch der Verräter verliert) und dem Doppelkrone-Vorteil treuer Bündnisse ist blindes Dauer-Verraten klar unterlegen. Gezielter Verrat bleibt als Hochrisiko-Spielzug spannend, dominiert aber das Spiel nicht.

### 4.3 Live-Browser-UI-Prüfung (Expo Web `:8081` + Worker `:8787`, 01.12.2026)
- **Königshof (Raum `JQXS`):** ~2 Min 42 s aktive Durchlaufzeit (Lobby → R1 HUD & Privatbereich → R2 offene Pakt-Runde & `Thron-Bündnis`-Angebot an Ben → R3 gewichtete Abstimmung `−1 (+1 St.)` → `Stimmgewicht: 2×`). **0 Console-Errors.**
- **Haunted Manor (Raum `QWTV`):** ~1 Min 29 s aktive Durchlaufzeit (Lobby → R1 `23:10 Uhr` / `Kerzenlicht` / `Bann-Siegel` → `Raumkarte (7)` → R2 `Raum-Aufteilung` → privater `Spiegelsaal`-Fund in `Funde (1)`). **0 Console-Errors.**
- **Im Playtest gefundene und direkt behobene Fehler:**
  1. `offer_pact`-Payload-Feld (`type` vs. `pactType`) in Server & Client angeglichen (`7f99fa7`).
  2. Drei verbliebene Markdown-`**`-Markierungen in `haunted_manor_v3.json` entfernt.
  3. Etagen-Gruppierung in der Raumkarte (`Erdgeschoss (Ost)` → `Erdgeschoss`) sowie Singular/Plural (`1 Fund` / `2 Funde`) geglättet.

---

## 5. Ergebnisse aller 5 Pflicht-Prüfungen

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| **1. Gesamte Testsuite** | `npm test` | **466 / 466 bestanden**, 0 Fehler, 0 übersprungen (`60,8 s`) |
| **2. App TypeScript** | `npx tsc --noEmit` | **0 Fehler** |
| **3. API TypeScript** | `npm --prefix api run typecheck` | **0 Fehler** |
| **4. ESLint (App, Tests, API)** | `npx eslint src/ tests/ api/src/` | **0 Fehler, 0 Warnungen** |
| **5. Kontrast- & Theme-Sync** | `node scripts/check-contrast.mjs` | **Alle Light- & Dark-Paare bestanden** (`>= 4,5:1` bzw. `>= 3:1`) |
| **6. Strenger Story-Validator** | `validateGraph(..., { strictText: true })` | Alle 3 Stories (`murder_express_v3`, `court_treason_v3`, `haunted_manor_v3`): **0 Fehler, 0 Warnungen** |

---

## 6. Apple-1.4.3-Checkliste (alle neuen Texte & UI-Elemente)

- [x] **Kein Trinkzwang:** Jede Trink-Aktion (`drinkingHook`) und jede kostenpflichtige Wahl (`requiresSipsOrJoker > 0`) bietet `jokerAllowed: true` **und** eine gleichwertige nicht-alkoholische Tisch-Alternative (`alternativeLabel`).
- [x] **Wasser zählt genauso:** Expliziter Hinweis in allen Einsatz-Dialogen und im Abschluss-Screen (`Abschluss-Runde`).
- [x] **Moderate Schluckmengen:** Maximal 1–2 Schlucke pro Hook/Wahl, maximal 3 im Finale (`MAX_ENDING_SIPS` im Validator erzwungen).
- [x] **Altersgerechter Ton:** Keine sexuellen Inhalte, keine grafische Gewalt, keine Diskriminierung; stilvoller Hof-Intrigen- bzw. Grusel-Rätsel-Ton.
- [x] **Freiwillige Teilnahme:** Jeder Hook lässt sich ohne Spielnachteil per gleichwertiger Alternative oder Joker erfüllen.

---

## 7. Offene Entscheidungen & nächste Schritte

1. **Konfiguration verifiziert:** `src/services/config.ts` steht sauber auf `ACTIVE_ENV = "production"` und `USE_MOCK_ONLY = false`. Keine Secrets, keine temporären Dateien im Repo.
2. **Kein Deploy durchgeführt:** Weder Cloudflare Worker noch App wurden deployed; nichts im Cloudflare-Dashboard geändert.
3. **Empfohlene Merge-Reihenfolge:**
   - Zuerst PR #7 (`feature/story-tiefe` → `main`) mergen (falls noch offen).
   - Danach `feature/story-eigenstaendig` auf `main` rebasen/mergen und erst nach finaler Freigabe durch den Betreiber deployen.
4. **Optional nach Live-Gang:** Kennzahlen aus `game_sessions` (Median-Dauer, Abschlussquote, Joker-Nutzung) für alle drei eigenständigen Stories in [`docs/story/playtest_v3.md`](story/playtest_v3.md) (§ 6) nachtragen.
