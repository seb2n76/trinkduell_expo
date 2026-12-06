# Konzept: Abendfüllende Story-Kampagnen (2–3 Stunden)

**Datum:** 03.12.2026 · **Branch:** `feature/story-kampagnen` (ab `main` / `4da331f`)
**Auftrag:** `docs/AUFTRAG_INHALTE_SLF.md` — Paket C (Schritt 1: Konzept vor Code)
**Status:** **Wartet auf ausdrückliche Freigabe durch den Betreiber.** Kein Engine- oder Story-Code wurde geschrieben.

---

## 1. Ausgangslage & Ziel

Die drei eigenständigen v3-Stories (*Mord im Mitternachts-Express*, *Der Verrat am Königshof*, *Escape the Haunted Manor*) dauern aktuell gemessen **26–35 Minuten**. Für einen echten Spieleabend sind **2 bis 3 Stunden (120–160 Minuten)** immersiver Spielspaß gewünscht — **ohne** aufgeblähte Vorlesetexte und **ohne** stumpfes Durchklicken.

**Kernprinzip:**
1. Jede der drei bestehenden Stories wird zu einer **3-Kapitel-Kampagne** ausgebaut (je Kapitel ~40–50 Minuten → gesamt **2–2,5 Stunden** inkl. kurzer Kapitelpausen).
2. Die **bestehenden v3-Graphen bilden jeweils Kapitel 1** (IDs `murder_express_v3`, `court_treason_v3`, `haunted_manor_v3` bleiben unverändert → Lobby, Katalog und `game_sessions`-Messplan laufen nahtlos weiter).
3. Spielzeit entsteht durch **Diskussionsanlässe am Tisch** (Verhöre, Verhandlungen, Rekonstruktionen mit klarem Sprechauftrag), **nicht** durch längere Texte (`publicNarrative` bleibt streng bei **50–90 Wörtern**; im Express Kapitel 1 unverändert 70–130).
4. Nach jedem Kapitel gibt es einen **natürlichen Pausenpunkt** mit Zwischenstand, *„Was bisher geschah“*, Wasser-Pause und **serverseitigem Speichern in D1**, sodass Gruppen entweder direkt weiterspielen oder an einem zweiten Abend nahtlos fortsetzen können.

---

## 2. Kapitelstruktur je Story (inkl. Spielgefühl-Wechsel & Cliffhanger)

### 2.1 Mord im Mitternachts-Express (`murder_express_v3` · ~135 Min)

| Kapitel | Titel | Modus & Runden | Graph-Form (paarweise verschieden) | Spielgefühl & Cliffhanger |
|---|---|---|---|---|
| **Kapitel 1** *(Bestand)* | *Tod im Hochgebirgstunnel* | `deduction` · 10 Runden (~38 Min) | `[1, 2, 1, 2, 2, 2, 1, 2, 2, 1]` (16 Knoten) | Klassischer Noir-Krimi im Zug, Bordkarten-Matrix & Täter-Überführung. **Cliffhanger:** Am Grenzbahnhof platzt eine Eildepesche herein — der Mord im Salonwagen war nur das Ablenkungsmanöver für einen zweiten Drahtzieher im verschneiten Kurierdepot! |
| **Kapitel 2** *(Spielgefühl-Wechsel!)* | *Jagd durch das Grenzdepot* | `escape` / Verfolgung · 9 Runden (~45 Min) | `[1, 1, 2, 2, 2, 1, 2, 2, 1]` (14 Knoten) | **Wechsel von Verhör zu Zeitdruck-Verfolgung & Kooperation:** Schneesturm legt den Bahnhof lahm. Die Gruppe teilt sich auf Depot, Telegrafenamt und Zollhaus auf, um die Beweismappe vor dem Verbrennen zu retten und den Kontaktmann zu stellen — während ein heimlicher Saboteur weiter falsche Fährten legt. **Cliffhanger:** Der gesicherte Brief nennt ein Konto im *Grand Hotel Alpenblick* — und ein Name aus eurer eigenen Runde steht drauf! |
| **Kapitel 3** | *Das Tribunal im Grand Hotel* | `deduction` + Konfrontations-Verhör · 10 Runden (~52 Min) | `[1, 2, 2, 1, 3, 2, 1, 2, 1, 1]` (16 Knoten) | Großes Finale mit **Verhör-Spotlights am Tisch**, Gegenüberstellungen, Beweis-Rekonstruktion aus Kapitel 1+2 und finaler Anklage gegen den wahren Drahtzieher (6 Kampagnen-Enden). |

### 2.2 Der Verrat am Königshof (`court_treason_v3` · ~135 Min)

| Kapitel | Titel | Modus & Runden | Graph-Form (paarweise verschieden) | Spielgefühl & Cliffhanger |
|---|---|---|---|---|
| **Kapitel 1** *(Bestand)* | *Die leere Krone* | `intrigue` · 10 Runden (~38 Min) | `[1, 1, 2, 2, 3, 1, 2, 2, 1, 1]` (16 Knoten) | Politisches Machtspiel, Geheim-Pakte (R2/R4/R7), Einfluss-Stimmen, erste Regentschaft. **Cliffhanger:** Kaum steht der vorläufige Regent fest, melden Späher das Heer der Nordmark an der Grenze — und ein versiegeltes zweites Testament stellt die Erbfolge infrage! |
| **Kapitel 2** *(Spielgefühl-Wechsel!)* | *Der Winterfeldzug der Häuser* | `intrigue` + Krisen-Kooperation · 9 Runden (~45 Min) | `[1, 2, 1, 3, 2, 2, 1, 2, 1]` (15 Knoten) | **Wechsel von Hof-Intrige zu prekärer Zweck-Allianz unter äußerem Druck:** Alle Häuser müssen gemeinsam die Reichskasse & Grenzfestungen halten (`stabilitaet` darf nicht auf 0 fallen, sonst verlieren *alle* ans Nachbarreich!), während hinter verschlossenen Türen Söldner, Erpressungen und neue Pakte ausgehandelt werden. **Cliffhanger:** Das Heer weicht zurück — aber ein Haus hat heimlich Geheimbriefe mit dem Feind gewechselt! |
| **Kapitel 3** | *Der Große Reichstag* | `intrigue` · 10 Runden (~52 Min) | `[1, 1, 2, 3, 2, 2, 2, 1, 1, 1]` (16 Knoten) | Offene Verhandlungen am Tisch, Enthüllung alter Verrate aus Kapitel 1 & 2, geschärfte Einfluss-Ökonomie, endgültige Krönung (inkl. Doppelkrone, Schattenregentschaft, Kronrats-Republik oder Reichszerfall) und vollständige 3-Kapitel-Pakt-Chronik. |

### 2.3 Escape the Haunted Manor (`haunted_manor_v3` · ~125 Min · 100 % Co-Op)

| Kapitel | Titel | Modus & Runden | Graph-Form (paarweise verschieden) | Spielgefühl & Cliffhanger |
|---|---|---|---|---|
| **Kapitel 1** *(Bestand + Licht-Balance-Fix)* | *Mitternacht in Villa Rabenhorst* | `escape` · 8 Runden (~35 Min) | `[1, 1, 2, 1, 2, 2, 3, 2]` (14 Knoten) | 100 % Co-Op Flucht aus den 7 Zimmern bis 23:59 Uhr. **Cliffhanger:** Das Haustor springt auf — doch draußen umgibt ein undurchdringlicher Nebelring das gesamte Anwesen! Die Standuhr zeigt plötzlich wieder `00:01 Uhr`, und aus dem Garten leuchten drei alte Laternen. |
| **Kapitel 2** *(Spielgefühl-Wechsel!)* | *Der versunkene Garten* | `escape` + Co-Op-Rekonstruktion · 8 Runden (~42 Min) | `[1, 2, 2, 2, 1, 2, 2, 2]` (14 Knoten) | **Wechsel von hektischer Flucht zu gemeinsamer Spurensuche & Rekonstruktion:** Im Nebel-Park (Gewächshaus, Bootshaus, Mausoleum, Brunnen, Pavillon) muss das Team die wahre Geschichte der Familie Rabenhorst durch Sprech-Rekonstruktionen zusammensetzen — und eventuelle in Kapitel 1 zurückgebliebene Gefährten gezielt aus dem Keller befreien! **Cliffhanger:** Das richtige Geburtsdatum öffnet die geheime Steintreppe unter der Kapelle. |
| **Kapitel 3** | *Die Gruft unter der Kapelle* | `escape` · 9 Runden (~48 Min) | `[1, 1, 2, 2, 3, 2, 2, 2, 2]` (17 Knoten) | Finales 3-Ebenen-Ritual gegen die Zeit bis zum Morgengrauen (`03:00 Uhr`): knappe Lichtreserven, 3-Raum-Schlussrätsel, Opfer-Dilemma und gemeinsamer Befreiungsschlag (4 Kampagnen-Enden). |

---

## 3. Was zwischen Kapiteln übertragen wird (`CampaignCarryover`)

Jedes Kapitel startet nicht bei null, sondern übernimmt einen kompakten, deterministischen **Carryover-Snapshot** (JSON, < 4 KB) aus dem Vor-Kapitel — mit bewusstem **Gummiband-Dämpfer**, damit ein schwaches Kapitel 1 das Kapitel 2 spannend macht, aber niemals unspielbar zerstört:

| Bereich | Übertrag von Kapitel N → N+1 | Sicherheits-Dämpfer (keine Sackgasse) |
|---|---|---|
| **Rollen & Spieler** | Rollen-IDs, Namen, Sitzreihenfolge, persönliche Kampagnen-Meilensteine (z. B. `k1_ziel_erreicht`). | Falls am 2. Abend ein Spieler fehlt oder neu dazukommt, darf der Host beim Fortsetzen Rollen neu zuweisen oder freie Nebenrollen zuteilen. |
| **Express (`deduction`)** | Gesammelte `clues` (max. 6 Schlüssel-Spuren als „Akte Kapitel 1“), `caseVariantId`, `manifest` (Bordkarten), wichtige Story-Flags (`k1_taeter_ueberfuehrt`, `k1_entgleisung`, `notbremse_gezogen`), `keyDecisions`. | `panik` & `misstrauen` starten in Kapitel 2 bei `Math.round(wert * 0.4)` (gedämpft auf max. 40), Joker werden auf 2 pro Kapitel aufgefrischt. |
| **Königshof (`intrigue`)** | Aktive `alliance`-Pakte, `brokenPactsGiven`-Ruf (als öffentliches „Misstrauens-Zeichen“ in Kapitel 2!), `pactChronicle`, `keyDecisions`, Flags (`k1_regent_<roleId>`, `k1_buergerkrieg`). | `playerInfluence` wird sanft komprimiert: `2 + Math.min(4, Math.floor(alt / 3))` (Startwert 2–6 statt 0–12) — Vorsprung bleibt spürbar, aber Aufholen ist realistisch! `stabilitaet`/`unruhe` starten bei `50` ± 15 Bonus/Malus aus K1. |
| **Haunted Manor (`escape`)** | `trappedPlayerIds` (falls jemand in K1 zurückblieb → sofortige Rettungsmission in K2 R2!), gesammelte Raum-Funde als „Logbuch K1“, `siegel`-Überschuss als Start-Reliquie (`k1_bann_stark` / `k1_knapp`), `keyDecisions`. | `licht` startet in K2 bei `Math.max(45, Math.min(75, Math.round(restLicht * 0.85)))` (spürbare Folge aus K1, aber immer gewinnbar!), `siegel` startet pro neuem Kapitel bei `0` (neues Ziel: 6 Siegel im Garten / 6 in der Gruft). |

---

## 4. Speicher- und Fortsetzmodell (D1 additiv + Pausenpunkt)

### 4.1 Additive D1-Migration (`api/migrations/0004_story_campaigns.sql`)
Keine bestehende Tabelle wird verändert oder gelöscht — nur eine neue Tabelle:

```sql
CREATE TABLE IF NOT EXISTS story_campaigns (
  campaign_id TEXT PRIMARY KEY,          -- z. B. "KMP7X4" (6 Zeichen, leicht abzutippen)
  game_id TEXT NOT NULL,                 -- murder_express_v3 | court_treason_v3 | haunted_manor_v3
  current_chapter INTEGER NOT NULL DEFAULT 1,
  total_chapters INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'active', -- active | paused | completed
  host_user_id TEXT,                     -- optional: eingeloggter Host
  host_name TEXT NOT NULL,
  player_count INTEGER NOT NULL,
  players_json TEXT NOT NULL,            -- [{ slot, name, roleId, role, allegiance, points }]
  carryover_json TEXT NOT NULL,          -- Variablen, Flags, Hinweise, Pakte, Chronik
  recap_json TEXT NOT NULL,              -- ["Kapitel 1: ...", "Schlüsselentscheidungen: ..."]
  last_room_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL            -- +30 Tage ab letzter Aktivität (Cron räumt abgelaufene auf)
);
CREATE INDEX IF NOT EXISTS idx_story_campaigns_host ON story_campaigns(host_user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_story_campaigns_expires ON story_campaigns(expires_at);
```

### 4.2 Ablauf am Kapitelende & Fortsetzen
1. **Kapitel-Abschluss-Screen (`room.status = "chapter_break"`):**
   - Zeigt Kapitel-Ergebnis, **„Was bisher geschah“** (3 prägnante Sätze aus `keyDecisions` + Kapitel-Ende), Zwischenstand (Punkte, Einfluss/Licht, erreichte Ziele) und eine kurze **Hydrations-Erinnerung** (*„Kurze Pause? Glas Wasser nachfüllen, durchatmen — euer Spielstand ist gespeichert!“*).
   - Zeigt den **6-stelligen Kampagnen-Code** (z. B. `KMP7X4`) mit Kopier-Button.
   - **Host-Optionen:**
     - **„Direkt weiter zu Kapitel 2“** (lädt Kapitel 2 im selben Raum ohne neuen Beitritt!).
     - **„Pause & später weiterspielen“** (speichert Status `paused` in `story_campaigns` und schließt den temporären DO-Raum sauber).
2. **Später fortsetzen (`POST /api/game-rooms/resume-campaign`):**
   - Host gibt den 6-stelligen Kampagnen-Code (oder wählt aus „Meine laufenden Kampagnen“, falls eingeloggt) ein.
   - Server lädt `story_campaigns`, eröffnet einen frischen 4-stelligen Live-Raum mit dem gespeicherten `carryover_json` und zeigt im Lobby-Header **„Fortsetzung · Kapitel 2/3 · Was bisher geschah“**.
   - Mitspieler treten per 4-stelligen Raum-Code bei und wählen beim Beitritt ihren bisherigen Namen/Slot (automatisches Matching über Namen, plus Fallback-Zuweisung falls ein Gast wechselt).
   - **Einzelkapitel-Option bleibt erhalten:** In der Lobby kann der Host wählen zwischen **„Kurzspiel (nur Kapitel 1, ~35 Min)“** und **„Vollständige Kampagne (3 Kapitel, ~2–2,5 Std.)“** — so verliert niemand die schnelle 30-Minuten-Option!

---

## 5. Tempo-Plan & Diskussions-Mechaniken (Warum es 2–3 Stunden füllt)

Aus `docs/story/playtest_v3.md` wissen wir: Spielzeit entsteht am Tisch durch **echte Gespräche**, nicht durch lange Texte. Deshalb bleibt `publicNarrative` kompakt (**50–90 Wörter**), und pro Kapitel kommen **3–4 gezielte Diskussions-Phasen** hinzu:

### 5.1 Neue Diskussions-Interaktionen (kurz am Handy, stark am Tisch)
1. **`interrogation_spotlight` (Verhör / Anklage, ~3–4 Min am Tisch):**
   - Die Engine wählt 1–2 Spieler (z. B. den Hauptverdächtigen oder zwei Rivalen) und zeigt einen **klaren Sprechauftrag** (*„Du hast 45 Sekunden: Erkläre laut am Tisch, warum dein Name auf der Depesche steht!“*).
   - Ein sichtbarer Tisch-Timer läuft (Host kann jederzeit abkürzen), erst danach öffnet sich die geheime Abstimmung.
2. **`table_negotiation` (Offene Verhandlung, ~3–4 Min am Tisch):**
   - Vor wichtigen Rats- oder Pakt-Runden benennt die Szene ein konkretes Tauschobjekt (*„Wer gibt wem jetzt sein Wort für die Grenzfestung?“*) — erst nach 90 s Gespräch öffnet sich die geheime Eingabe.
3. **`group_reconstruction` (Gruppen-Rekonstruktion, ~4–5 Min am Tisch):**
   - Drei bis vier Spieler erhalten jeweils 1 kurzes Fragment (15–30 Wörter). Nur durch lautes Vorlesen und gemeinsames Sortieren am Tisch lässt sich die 4-Optionen-Lösung mit 3 plausiblen Ablenkern sicher treffen.

### 5.2 Minuten-Budget je Kampagne

| Abschnitt | Express | Königshof | Haunted Manor |
|---|---|---|---|
| Setup, Lobby & Rollenbriefing | 5 Min | 5 Min | 5 Min |
| **Kapitel 1** (8–10 Runden + 2 Sprech-Runden) | 38 Min | 38 Min | 35 Min |
| Kapitelpause 1 („Was bisher geschah“ + Wasser) | 5 Min | 5 Min | 5 Min |
| **Kapitel 2** (8–9 Runden + 3 Diskussions-Runden + Modus-Wechsel) | 45 Min | 45 Min | 42 Min |
| Kapitelpause 2 (Cliffhanger-Recap + Wasser) | 5 Min | 5 Min | 5 Min |
| **Kapitel 3** (9–10 Runden + 3 Finale-Verhöre/Verhandlungen) | 50 Min | 50 Min | 45 Min |
| Großes Kampagnen-Finale & Auswertung | 7 Min | 7 Min | 6 Min |
| **Gesamtdauer am Tisch (Ziel: 120–180 Min)** | **~155 Min (2,5 Std.)** | **~155 Min (2,5 Std.)** | **~143 Min (2,4 Std.)** |

---

## 6. Engine-Bedarf, Änderung von Gesetz 1 & Manor-Licht-Balance

### 6.1 Änderung von Gesetz 1 (`docs/STORY_ENGINE_V3.md`)
- **Bisher:** 1 Story = genau 1 Graph mit `totalRounds` 8–10.
- **Neu (Kampagnen-Erweiterung):**
  - Eine Story-Definition darf optional `chapters: StoryChapterRef[]` (1–4 Kapitel) besitzen.
  - **Gesetz 1 gilt weiterhin streng innerhalb jedes einzelnen Kapitels:** Jedes Kapitel hat eine feste Rundenanzahl `totalRounds` (8–10), strenge Sprünge `N → N+1`, keine vorzeitigen Enden und am Ende `EVALUATE_ENDING` (das bei Zwischenkapiteln das **Kapitel-Ende + Carryover** berechnet, beim letzten Kapitel das **Kampagnen-Finale**).
  - **Abwärtskompatibilität:** Stories ohne `chapters` laufen unverändert als 1-Kapitel-Spiel. Alle bestehenden Express-/Königshof-/Manor-Tests bleiben 100 % grün.
  - **Anti-Reskin-Test erweitert:** Alle Kapitel-Graphen (3 Stories × 3 Kapitel = **9 Graphen**) müssen paarweise verschiedene Graph-Signaturen haben!

### 6.2 Konkreter Engine-Bedarf
1. **Kapitel-Loader (`storyEngine.ts`):** Lädt `stories/<gameId>_ch2.json` und `stories/<gameId>_ch3.json` (Kapitel 1 bleibt `<gameId>.json`) und validiert alle 9 Graphen beim Start.
2. **Carryover-Engine (`storyGraph.ts`):** `extractCarryover(story, gs, players, chapterEnding)` und `applyCarryover(story, gs, players, carryover)` mit deterministischem Dämpfer.
3. **Sprech-Phase (`GameRoom.ts`):** Optionale vorgeschaltete Diskussions-Phase `discuss` (`discussSeconds: 45–90`, vom Host per „Jetzt abstimmen“ überspringbar), damit die Gruppe nicht reflexartig sofort klickt, sondern erst am Tisch redet!
4. **D1-Persistenz (`api/src/db/campaigns.ts` + `0004_story_campaigns.sql`):** `saveCampaign`, `loadCampaign`, `listHostCampaigns`, Cron-Cleanup nach 30 Tagen.
5. **Client-UI:** Kampagnen-Schalter in `MultiplayerLobbyModal` („Kurzspiel ~35 Min“ vs. „Kampagne ~2,5 Std.“ + „Kampagne fortsetzen“), `chapter_break`-Pausenbildschirm in `StoryGameShell` („Was bisher geschah“, Kampagnen-Code, „Weiter zu Kapitel X“ / „Später weiterspielen“), Sprechauftrag-Karte in `discuss`-Phase.

### 6.3 Offener Balance-Fix: Kerzenlicht in Haunted Manor (aus letztem Review)
Im letzten Playtest (`playtest_v3.md` § 7) endeten fehlerfreie Manor-Läufe bei **100 / 100 Kerzenlicht**, weil Trink-Hooks `+5 Licht` gutschrieben und Raum-Boni zu großzügig waren. Im Zuge von Paket C beheben wir das sauber in allen drei Manor-Kapiteln:
- **Startlicht Kapitel 1:** `70` (statt `80`), Kapitel 2/3 gedämpft `45–75`.
- **Kein Licht-Gewinn durch Trink-Hooks:** Hooks geben statt `+5 Licht` einen erzählerischen Vorteil (Flag, Zusatz-Hinweis oder Rettungshilfe).
- **Konstanter Grundverbrauch:** Jede Runde zieht mindestens `-5` bis `-10` Licht ab (die Kerzen brennen realistisch herunter!), nur gezielte Wachs-Funde/Laternen-Boni fangen einen Teil davon ab.
- **Ziel-Kurve (per Simulation in Tests abgesichert):**
  - Fehlerfreier Co-Op-Lauf: endet bei **35–60 Licht** (fühlbare Spannung, nie 100!).
  - Lauf mit 1–2 Fehlern / falscher Rätsel-Wahl: fällt in R4–R6 unter **35 Licht** → Dämmerungs-Fallen und Rettungs-Dilemmata greifen wirklich!

---

## 7. Apple-1.4.3-Prüfliste für 2–3-Stunden-Kampagnen

- [x] **Kein kumulativer Trinkdruck über 2–3 Stunden:** Maximal 2–3 freiwillige Hooks pro Kapitel, höchstens 1–2 Schlucke, **immer** mit `jokerAllowed: true` (2 frische Joker pro Kapitel) und gleichwertiger nicht-alkoholischer Tisch-Alternative (`alternativeLabel`).
- [x] **Aktive Hydrations-Pausen:** Jeder `chapter_break`-Pausenbildschirm erinnert freundlich an Wasser & eine kurze Pause.
- [x] **Nichts Sexuelles, keine grafische Gewalt, keine Drogen/Fahren:** Alle neuen Kapitel 2 & 3 durchlaufen dieselbe strenge Text- & 1.4.3-Prüfung (`validateGraph(..., { strictText: true })`).
- [x] **Kein Belohnen von Trinkmenge oder Tempo.**

---

## 8. Entscheidungen für den Betreiber (vor Start von Schritt 3)

Bitte gib kurz dein Go (oder Anpassungen) zu diesen **4 Punkten** — erst nach deiner ausdrücklichen Freigabe beginne ich mit Engine, Migration, Kapiteln und Browser-Playtest:

1. **Umfang der ersten Kampagnen-Ausbaustufe:**
   - **Option A (Empfohlen):** Alle **3 Kampagnen komplett mit je 3 Kapiteln** (Express + Königshof + Haunted Manor, gesamt 6 neue Kapitel-Graphen + bestehende 3 als Kapitel 1) bauen.
   - **Option B (Pilot zuerst):** Erst **1 Referenz-Kampagne** (z. B. *Mord im Mitternachts-Express* Kapitel 1–3) inkl. Engine, D1-Persistenz & komplettem 2-Stunden-Browser-Playtest fertigstellen, und Königshof/Manor danach.
2. **Kurzspiel-Modus erhalten?**
   - Soll der Host in der Lobby zwischen **„Kurzspiel (1 Kapitel, ~35 Min)“** und **„Kampagne (3 Kapitel, ~2,5 Std.)“** wählen können? *(Empfohlen: Ja.)*
3. **Vorgeschaltete Tisch-Diskussionsphase (`discuss`, 45–90 s, vom Host überspringbar):**
   - Einverstanden mit kurzen Sprech-/Verhör-Phasen, die echte Redezeit erzeugen statt längerer Texte? *(Empfohlen: Ja.)*
4. **Änderung von Gesetz 1 (`STORY_ENGINE_V3.md`) & Manor-Licht-Balance-Fix (`Start 70`, kein `+5 Licht` auf Hooks):**
   - Einverstanden? *(Empfohlen: Ja.)*
