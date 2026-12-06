# Auftrag: Express-Kampagne als Pilot (Paket C, Umsetzung)

**Erstellt:** 06.12.2026
**Branch:** `feature/story-kampagnen` (enthält Konzept und Freigabe)
**Für:** einen KI-Coding-Agenten. Lies vorher in dieser Reihenfolge:

1. `docs/story/FREIGABE_KAMPAGNEN.md`: **Was freigegeben ist und was
   nicht.** Bei Widerspruch gilt diese Datei.
2. `docs/story/KAMPAGNEN_KONZEPT.md`: Dein eigenes Konzept. Gebaut wird nur
   der Express-Teil.
3. `docs/STORY_ENGINE_V3.md`, `docs/story/murder_express_v3.md` und
   `docs/story/playtest_v3.md`.
4. `docs/PROJEKTUEBERGABE.md` (Fallen!), `docs/DESIGN.md` und `AGENTS.md`.
   Vor jedem Expo-Code die Expo-Doku v55 lesen.

---

## 0. Ziel

*Mord im Mitternachts-Express* wird zu einer Kampagne mit drei Kapiteln:

| Kapitel | Titel |
|---|---|
| 1 | Bestand, `murder_express_v3` |
| 2 | Jagd durch das Grenzdepot |
| 3 | Das Tribunal im Grand Hotel |

- Eine Runde spielt sie **an einem Abend in 2–2,5 Stunden** oder pausiert
  nach einem Kapitel und **setzt später fort**.
- Das Kurzspiel mit einem Kapitel bleibt unverändert erhalten.
- **Nicht in diesem Auftrag:**
  - neue Kapitel für Königshof oder Manor; dort gibt es keinen
    Kampagnen-Schalter;
  - Änderungen am Text oder Graph von Express-Kapitel 1.
- **Doch in diesem Auftrag:** der Kerzenlicht-Fix im bestehenden Manor
  (siehe Schritt 6).

## 1. Vorbereitung

- **Erst starten, wenn PR #11 (Karten) und PR #12 (Stadt-Land-Fluss) auf
  `main` gemergt sind.** PR #12 baut `GameRoom.ts` stark um (Modus `slf`,
  `persistRoom(room, { syncIndex })`).
- Danach `main` in `feature/story-kampagnen` **mergen**, nicht rebasen, und
  erst dann Code schreiben.
- Stadt-Land-Fluss darf durch deine Änderungen nicht brechen:
  - `tests/slf.test.js` bleibt grün;
  - Kapitel-Logik greift nur bei Story-Räumen, nie bei `isSlfRoom(room)`.

## 2. Vorgehen in Etappen

**Je Etappe ein thematischer Commit**, dazwischen alle 5 Pflicht-Prüfungen.

### Etappe 1 — Engine: Kapitel und Carryover

- **Story-Definition:** Optionales Feld `chapters` (1–4 Einträge).
  - Kapitel 1 bleibt `stories/murder_express_v3.json`.
  - Kapitel 2 und 3 kommen nach `stories/murder_express_v3_ch2.json` und
    `stories/murder_express_v3_ch3.json`.
  - Stories ohne `chapters` laufen exakt wie heute.
- **Gesetz 1 pro Kapitel:**
  - je 8–10 Runden, strenge Sprünge `N → N+1`;
  - `EVALUATE_ENDING` liefert bei Zwischenkapiteln das Kapitel-Ende plus
    Carryover, beim letzten Kapitel das Kampagnen-Finale.
  - Die Änderung kommt nach `STORY_ENGINE_V3.md`, mit Verweis auf die
    Freigabe.
- **Carryover:** `extractCarryover(...)` und `applyCarryover(...)`, wie im
  Konzept § 3 (Express-Zeile).
  - Deterministisch, als JSON unter 4 KB.
  - Mit Dämpfer: `panik` und `misstrauen` landen bei höchstens 40, Joker
    werden pro Kapitel wieder auf 2 aufgefüllt.
- **Validator:**
  - Kapitel-Referenzen müssen existieren.
  - Jeder Kapitel-Graph besteht `validateGraph(..., { strictText: true })`.
  - Kapitel 2 und 3 halten `publicNarrative` mit 50–90 Wörtern ein.
  - Kapitel 1 bleibt bei seinen bisherigen Grenzen.
- **Tests:**
  - Carryover-Roundtrip und Dämpfer-Grenzen.
  - Eine Story ohne `chapters` verhält sich unverändert.
  - Der Anti-Reskin-Test umfasst die 3 Express-Kapitel plus die
    Königshof- und Manor-Graphen, also 5 Graphen paarweise verschieden.

### Etappe 2 — Kapitel 2 und 3 schreiben

- Inhalt nach Konzept § 2.1.
  - Kapitel 2 **muss sich anders spielen**: Verfolgung, Aufteilen auf
    Depot, Telegrafenamt und Zollhaus, Zeitdruck. Es darf kein zweites
    Verhör-Kapitel werden.
  - Kapitel 3 greift Hinweise und Entscheidungen aus 1 und 2 sichtbar auf,
    mit Rückbezügen im Text.
- **Mindestens 6 Kampagnen-Enden**, eines davon als ausdrücklicher
  `fallback`.
  - Lege fest, welches Ende gewinnt, wenn mehrere zutreffen.
- **Pro Kapitel 3–4 Diskussionsanlässe**, mit Sprechauftrag statt längerer
  Texte. Siehe Etappe 3.

### Etappe 3 — Sprechphase `discuss`

- Vorgeschaltete Phase vor ausgewählten Wahl- und Abstimmungsknoten.
  - Dauer 45–90 s, steht im Knoten.
  - Der Host kann sie mit „Jetzt abstimmen“ überspringen.
- Arten: `interrogation_spotlight`, `table_negotiation`,
  `group_reconstruction`.
  - Bei `group_reconstruction` bekommt jeder ein **privates** Fragment.
  - Fragmente anderer Spieler gehören nie in den öffentlichen Zustand.
    Das sichert ein Test ab, wie bei den Raum-Infos im Manor.
- **Client:** Sprechauftrag-Karte mit Tisch-Timer im Party-Sticker-Design.
  Während der Phase gibt es keine Eingaben außer „Jetzt abstimmen“ für den
  Host.

### Etappe 4 — Pause, Speichern, Fortsetzen

- **D1-Migration** `api/migrations/0004_story_campaigns.sql` nach Konzept
  § 4.1, **nur additiv**.
  - Eine Zeile pro Kampagne.
  - Geschrieben wird **nur am Kapitelende und beim Fortsetzen**, nie pro
    Poll oder Aktion (Free-Plan).
- **Kapitelende:** `room.status = "chapter_break"` mit
  - „Was bisher geschah“ (3 Sätze);
  - Zwischenstand;
  - Wasser-Erinnerung;
  - Kampagnen-Code.
- **Host-Optionen:** „Weiter zu Kapitel X“ im selben Raum, oder „Später
  weiterspielen“. Letzteres speichert und schließt den Raum sauber.
- **Fortsetzen:** `POST /api/game-rooms/resume-campaign` öffnet einen
  frischen Raum mit dem gespeicherten Stand.
  - Mitspieler wählen beim Beitritt ihren Slot.
  - Fehlt jemand oder kommt jemand neu dazu, weist der Host Rollen neu zu.
- **Sicherheit beim Kampagnen-Code** (Auflage aus der Freigabe):
  - 6 Zeichen ohne verwechselbare Zeichen (kein 0/O, 1/I/L).
  - Rate-Limit auf Fortsetz-Versuche: die vorhandenen Helfer `rateLimit`
    bzw. `rateLimitHit` in `api/src/routes/games.ts` nutzen.
  - Ist der Host eingeloggt, darf nur `host_user_id` fortsetzen.
  - Gäste-Kampagnen dürfen per Code fortgesetzt werden, aber die Antwort
    gibt nichts heraus, bevor der Raum eröffnet ist.
  - Abgelaufene Kampagnen nach 30 Tagen im vorhandenen Cron löschen.
- **Lobby** (`MultiplayerLobbyModal`):
  - beim Express ein Schalter „Kurzspiel (~35 Min)“ / „Kampagne
    (~2,5 Std.)“;
  - Eintrag „Kampagne fortsetzen“ mit Code-Eingabe.
  - Bei Königshof und Manor erscheint der Schalter nicht.

### Etappe 5 — Playtest (Pflicht, gemessen)

- **Durchlauf A:** komplette Kampagne an einem Stück mit 4 echten
  Browser-Profilen gegen die lokale API.
- **Durchlauf B:** mit 5 Spielern bis zum Ende von Kapitel 1, dann „Später
  weiterspielen“.
  - Danach in einem frischen Raum fortsetzen, **ein Spieler fehlt und ein
    neuer kommt dazu**.
  - Kapitel 2 zu Ende spielen.
- Gemessen werden die Dauer je Kapitel, jede Pause und die Gesamtdauer
  (Konzept-Schätzung: ~135 Minuten).
- **Liegt die Kampagne unter 100 Minuten:** nicht mit Text auffüllen. In
  der Übergabe stehen der Befund und ein konkreter Vorschlag, wie man auf
  120–160 Minuten kommt.
- Protokoll in `docs/story/playtest_v3.md` mit Abschnitt „Kampagne Express“.
  Je Kapitel beantworten:
  - Wo wurde wirklich geredet?
  - Wo wurde nur geklickt?
  - Hat sich Kapitel 2 anders angefühlt?

### Etappe 6 — Kerzenlicht-Fix im Manor (nur Balance, kein neuer Inhalt)

- In `haunted_manor_v3.json`:
  - Startlicht 70;
  - **kein Licht-Gewinn durch Trink-Hooks**, stattdessen ein erzählerischer
    Vorteil;
  - Grundverbrauch von 5 bis 10 Licht pro Runde.
- Ein Simulationstest sichert die Zielkurve ab:
  - Ein fehlerfreier Lauf endet bei **35–60 Licht**, nie bei 100.
  - Ein Lauf mit 1–2 Fehlern fällt zwischen Runde 4 und 6 unter 35.
- Bestehende Manor-Tests anpassen, wo sie das alte Verhalten festschreiben.
  Jede Anpassung in der Übergabe begründen.

## 3. Regeln (nicht verhandelbar)

- **Apple 1.4.3:**
  - höchstens 2–3 freiwillige Trink-Hooks pro Kapitel;
  - immer mit gleichwertiger Alternative und Joker;
  - keine Belohnung für Menge oder Tempo;
  - nichts Sexuelles, keine drastische Gewalt.
  - Über 2,5 Stunden darf sich kein Trinkdruck aufbauen: pro Kapitel prüfen
    und in der Übergabe abhaken.
- **Geheimnisse bleiben auf dem Server**, dafür gibt es Tests:
  - Rollen;
  - private Fragmente;
  - Täter;
  - geheime Stimmen;
  - Carryover-Details, die Spieler nicht sehen dürfen.
- **Free-Plan:** höchstens 10 ms CPU je Request. Keine D1-Schreibzugriffe
  pro Poll oder Aktion, nur an Kapitelgrenzen.
- **Nach jeder Etappe** laufen diese Prüfungen mit 0 Fehlern:
  - `npm test`
  - `npx tsc --noEmit`
  - `npm --prefix api run typecheck`
  - `npx eslint src/ tests/ api/src/`
  - `node scripts/check-contrast.mjs`
- **Kein Prettier.** Das Projekt hat keine Prettier-Config.
- **`src/services/config.ts`:**
  - `ACTIVE_ENV` bleibt `"production"`.
  - `USE_MOCK_ONLY` nur lokal ändern und vor jedem Commit zurücksetzen.
  - Nach Mock-Tests den Browser-Speicher leeren.
- **Git und Betrieb:**
  - Kleine Commits auf `feature/story-kampagnen`, am Ende ein PR gegen
    `main`.
  - **Kein Deploy, keine Migration gegen die Produktionsdatenbank, keine
    Secrets, nichts im Cloudflare-Dashboard.**
- Deutsche UI-Texte, du-Form, locker, kurz.

## 4. Übergabe

`docs/UEBERGABE_KAMPAGNEN.md` enthält:

- die Freigabe mit Verweis auf `FREIGABE_KAMPAGNEN.md`;
- die Engine-Änderungen und die geänderte Fassung von Gesetz 1;
- Kapitelübersicht und Enden-Reihenfolge;
- die Playtest-Ergebnisse mit **gemessenen** Dauern beider Durchläufe;
- die Kerzenlicht-Kurve vorher und nachher;
- das Testergebnis;
- die 1.4.3-Prüfliste;
- offene Entscheidungen, vor allem ob Königshof und Manor danach ausgebaut
  werden sollen.
