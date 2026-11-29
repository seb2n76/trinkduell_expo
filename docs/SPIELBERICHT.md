# Spielbericht – TrinkDuell Spielesektion & Story-Modus

**Getestet am:** 29.11.2026 · **Branch:** `feature/spiele-v3` (Basis `main` @ `ddfbfe0`)
**Umgebung:** Lokaler Cloudflare Worker (`wrangler dev`, `http://127.0.0.1:8787`, lokale D1/DO) + lokale Expo-Web-App (`http://localhost:8081`).
**Testumfang:** Alle 8 lokalen Spiele + Session-Layer „Die Nacht“ im echten Browser (3er-Runde `spieler1`, `Anna`, `Ben`) sowie kompletter 4-Spieler-Durchlauf von **Mord im Mitternachts-Express** bis zum Finale inkl. XP-Claim und aller 4 Störfälle.

---

## 1. Gesamteindruck & Top-Erkenntnisse

### Was richtig Spaß macht
- **„Die Nacht“-Meta-Layer:** Durchlaufender Punktestand, Joker/Wasserrunde-Knopf, persistente Skull-Regeln über Spielwechsel hinweg und die abschließende *Auswertung der Nacht* mit Dossier tragen eine echte Runde zusammen.
- **Zuschauer-Tipprunde in Höher/Tiefer:** Macht Zuschauen zu einer aktiven Handlung und erzeugt sofort Spannung.
- **Konzept von Wer würde eher & Wortbombe:** Tipprunde + Verteidigungsrede und Ausscheiden + Duell-Finale funktionieren als Gruppen-Idee spürbar besser als stumpfe Kartenstapel.
- **Story-RPG (4 Spieler, simultane Auflösung):** Rollengeheimnis (`othersVisibleRoles === 0` geprüft), gleichzeitiges Entscheiden und automatisches Weiterlaufen nach der letzten Eingabe funktionieren technisch stabil, und Spiel-XP werden sauber über `/claim` gutgeschrieben.

### Was am stärksten bremst (Top-Bugs & Reibungspunkte)
1. **Stille `Alert.alert`-Ausfälle im Browser (Falle 3.2):** Bestätigt in `Wahrheit/Pflicht -> Gekniffen 🍻`, `1v1-Duell -> Senden` (ohne Gegner) und `Wortbombe -> Einspruch` — im Browser passiert absolut nichts.
2. **Leere Pflichtaufgabe in Wahrheit oder Pflicht (Bug):** `setTodIndex(Math.floor(Math.random() * TRUTHS.length))` würfelt bis `59`, `DARES` hat aber nur `40` Einträge → in **einem Drittel aller Fälle** erscheint eine komplett leere Pflichtkarte!
3. **Multiplayer-Lobby-Auswahl kaputt (Bug):** Klick auf *Mord im Mitternachts-Express* öffnet die Lobby immer mit vorselektiertem *Der Verrat am Königshof* (`useState("court_treason")`). Ein Klick auf eine andere Story in der Lobby ändert nur lokalen UI-State und **nicht** `room.gameId` auf dem Server; Gäste sehen in der Lobby zudem immer *Königshof*.
4. **Host-Austritt zerstört laufendes 4-Spieler-Spiel (Störfall-Bug):** Verlässt der Host ein laufendes Story-Spiel (z. B. versehentlicher Tipp auf „Beenden“, der zudem keine Rückfrage hat!), löscht `GameRoom.ts` den gesamten Raum (`destroyRoom`) statt den Host an den nächsten Spieler zu übergeben. Die anderen 3 Spieler hängen danach endlos auf einem eingefrorenen Bildschirm (404 wird nur per `console.warn` geloggt).
5. **Doppelklick auf „Phase überspringen“ (`/next`) überspringt eine ganze Szene (Störfall-Bug):** Zwei schnelle Requests hintereinander erhöhen die Revision zweimal und überspringen das nächste Storylet komplett.
6. **Storylet-Wiederholung im selben Durchlauf (Bug):** Im 4-Spieler-Durchlauf von *Mord im Mitternachts-Express* wurde `"Ein halbes Geständnis"` in Akt 2 **zweimal direkt hintereinander** ausgespielt.
7. **Destruktives „Abbrechen“ löscht die gesamte „Die Nacht“-Session:** Wer im „Spiel läuft noch!“-Banner auf `Abbrechen` klickt, löscht nicht nur das aktuelle Minispiel, sondern die gesamte Nacht inkl. Spielerliste und Punktestand.

---

## 2. Lokale Spiele im Detail (Browser-Playtest, 3 Spieler)

### Einstieg & Session-Layer „Die Nacht“
- **Auffindbarkeit:** Kein eigener Einstieg für „Die Nacht“ auf `/games` — startet nur implizit über die Party-Lobby eines lokalen Spiels (eingeloggter Nutzer `spieler1` ist nicht vorausgefüllt). Das Banner `LAUFENDE NACHT AKTIV 🌙` erscheint erst nach dem Pausieren eines Spiels.
- **Party-Lobby:**
  - `Enter` im Namensfeld fügt keinen Spieler hinzu (nur `+`-Button).
  - Deaktivierter „Spiel starten“-Button (< 2 Spieler) ist optisch kaum lesbar (dunkel auf dunkel) und liegt bei kleinen Viewports (`796×734`) außerhalb des sichtbaren Bereichs.
- **Pre-Login Console Errors:** Auf `/register` feuern Layout-Requests (`/api/duels`, `/api/quests`, `/api/users`, `/api/users/me`) bereits ohne Token → 401-Fehler; der rote Expo-Error-Toast bleibt nach erfolgreicher Registrierung über dem Dashboard-Tab liegen.

### A) Ich hab noch nie (2 Runden)
- **Dauer & Gefühl:** Flott (~30–45 s/Runde), Minderheitswertung („Ganz allein — erzähl!“) zündet sofort. Intensitätswechsel (`Harmlos` → `Prickelnd 18+`) lädt sauber neue Karten.
- **Reibung:** „Pause“-Button oben rechts hat ein Home-Icon und sehr schwachen Kontrast; aufgeklappte `Akt I`-Leiste schiebt die Spielerliste hinter den unteren CTA.
- **Wiederholungen:** Bei `Math.random()` ohne Ziehen-ohne-Zurücklegen können Karten kurz hintereinander doppelt kommen (→ Schritt 4.3).

### B) Wer würde eher (1 voller Zyklus)
- **Dauer & Gefühl:** ~2 Min pro Runde; Tipprunde + Verteidigungsrede erzeugt echte Gruppendynamik.
- **Bugs & Reibung:**
  - **Kein echter 30s-Timer** auf dem Verteidigungsscreen — nur statischer Text + „Fertig — nochmal abstimmen“.
  - **Inkonsistente Stimmabgabe:** Tipprunde zeigt eine Zeile pro Spieler, Abstimmung dagegen nur 3 Ziel-Zähler ohne Anzeige, wer schon abgestimmt hat.
  - **Doppelwertung / Dossier-Bug:** Schon nach der 1. Abstimmung vergab `aufloesen()` Punkte und schrieb ins Dossier (`Anna`), nach der 2. Abstimmung nochmal (`Ben`) → im Dossier landeten beide; der Endscreen nannte weder das klare Urteil noch die Gewinner der Tipprunde.

### C) Wahrheit oder Pflicht
- **Dauer & Gefühl:** Flaschen-Drehanimation dauert relativ lange (~3 s, Button gesperrt), klassisches Spielgefühl.
- **Bugs & Reibung:**
  - **Kritischer Bug:** `Pflicht 😈` liefert in ~33 % der Fälle einen **leeren Text** (`todIndex` aus `TRUTHS.length` statt `DARES.length`).
  - **Web-`Alert.alert`-Ausfall:** Klick auf `Gekniffen 🍻` tut im Browser still gar nichts (Prompt verschwindet kommentarlos).
  - **Optik & Konsistenz:** Nutzt veralteten Header („Spiel abbrechen“ / „Minimieren“), hat weder `Akt I`-Leiste noch Intensitäts-Filter oder Beweisfoto. „Gekniffen 🍻“ ist farblich prominenter als „Erledigt“.

### D) Höher oder Tiefer (3 Karten + Cashout + Falsch-Modal)
- **Dauer & Gefühl:** Hoher Spaßfaktor durch Zuschauer-Tipprunde und „Sichern vs. Weiter“.
- **Bugs & Reibung:**
  - **Serienzähler hängt um 1 nach:** Nach der 1. richtigen Karte stand „Aktuelle Serie“ noch auf `0 🔥`, sprang erst bei Karte 2 auf `1`.
  - **Asymmetrische Buttons:** `HÖHER ⬆️` leuchtend gelb, `TIEFER ⬇️` dunkel/unscheinbar.
  - **Falsch-geraten-Modal:** Bier-Emoji bricht ungünstig um; `spieler1` bekam trotz falscher Karte ohne Zuschauer-Tipp +5 Punkte in der Leiste.

### E) Skull (3 Karten über Normal, Hardcore, 18+ Spicy)
- **Dauer & Gefühl:** Sehr flott; **Highlight:** Gezogene Regeln (`3 Regeln`) erscheinen persistent in der `Akt I`-Leiste und wandern in andere Spiele (z. B. *Wortbombe*) mit!
- **Bugs & Reibung:**
  - Moduswechsel (`Normal` → `Hardcore` → `18+ Spicy`) setzt das Deck komplett zurück (erneutes „Mischen & Starten“ nötig).
  - Aufgeklappte `Akt I`-Leiste drückt „Ziehen“-Button aus dem Viewport.
  - **Inhaltliches Gefühl nach Apple-1.4.3-Bereinigung:** `Hardcore` und `18+ Spicy` fühlen sich im Vergleich zu `Normal` spürbar zu gleichförmig/zahm an — klare Tonalitäts-Abstufung (albern/kreativ vs. mutig/sozial statt „hart“) wäre in Schritt 4.4 sinnvoll.

### F) Wortbombe (Explosion + Duell-Übergang)
- **Dauer & Gefühl:** ~15–25 s/Runde, guter Zeitdruck; Übergang bei 2 Spielern in „Duell — nur noch zwei“ macht Bock.
- **Bugs & Reibung:**
  - **Kein sichtbarer Bomben-Träger:** Alle Spieler-Chips sehen gleich aus; „Weitergeben“ zeigt kein visuelles Feedback.
  - **Einspruch ohne Rückmeldung:** Klick auf „Einspruch — das gilt nicht!“ löst im Browser nur `triggerHaptic` aus (im Browser ein No-op → null sichtbare Reaktion, keine Abstimmung).

### G) Busfahrer (Austeilen + Pyramide + Busfahrt)
- **Dauer & Gefühl:** Vollständig in 3 Phasen, aber auf einem Gerät sehr klick-intensiv:
  - Phase 1 (3 Spieler × 4 Karten × 2 Klicks = **24 Klicks**), Phase 2 (**15 Pyramidenkarten** = 30+ Klicks).
- **Bugs & Reibung:**
  - **Keine Handkarten-Übersicht in Phase 2:** Während der Pyramide sieht niemand mehr seine 4 Karten aus Phase 1 — man muss sie aus dem Kopf wissen.
  - **Kartenfarben:** Auf Frage 4 („Welche Farbe?“) sind `♥` und `♦` weiß statt rot.
  - **Gleichstand:** Bei gleicher Restkartenzahl wird stumm der erste Spieler in der Liste zum Busfahrer bestimmt (ohne Tie-Breaker-Hinweis).

### H) 1v1-Duell (Spiele-Tab)
- **Bugs & Reibung:**
  - **Fehlender Empty State:** Bei 0 Freunden ist der Bereich `GEGNER AUSWÄHLEN` komplett leer (kein Hinweis / kein Link zu Freunde).
  - **Web-`Alert.alert`-Ausfall:** `Senden` ist aktiv, tut ohne gewählten Gegner im Browser aber gar nichts (`Alert.alert` schlägt still fehl).

---

## 3. Story-Modus im Detail (4 Spieler, *Mord im Mitternachts-Express* komplett bis Finale)

### Durchlauf-Daten (`murder_express`, 4 Spieler: Host + 3 Gäste)
- **Rollenvergabe & Geheimhaltung:** `Die Erbin`, `Meisterdetektiv`, `Der Mörder`, `Der Leibarzt` — jeder erhielt `secretPrompt` + `observation`, fremde Rollen blieben strikt `null` bis zum Finale.
- **Szenen & Dauer:** 12 Szenen über 3 Akte (Choice 60 s, Reveal 15 s, Discussion 75–90 s, Vote 75 s → reale Tischdauer ~18–25 Min).
- **Endstand:** Finale erreicht (`Fall gelöst!`, Sieger *Die Passagiere & der Detektiv*), Variablen `{ hinweise: 15, verdacht: 11, panik: 2 }`, Spielerpunkte `97–156`, `/claim` schrieb `140 XP` sauber gut.
- **UI-Beobachtungen (`MultiplayerLobbyModal` & `StoryGameShell`):**
  - **Lobby-Auswahl-Bug:** Klick auf *Mitternachts-Express* öffnet Lobby mit *Königshof* selektiert; Wechsel der Story-Karte wird nicht an den Server übertragen.
  - **Lobby-Start-Button:** Bei 1 Spieler funktional `disabled`, aber optisch leuchtend gelb ohne Hinweis (`Mindestens 3 Spieler benötigt`).
  - **Kein Copy-Button** am 4-stelligen Raum-Code; Hinweistext sagt `„Lobby beitreten“`, Button auf `/games` heißt `„Code eingeben“`.
  - **Keine v3-Darstellung:** Variablenstand (`hinweise`, `verdacht`, `panik`) ist im Client unsichtbar (nur `healthPoints` wird gerendert).
  - **Finale (Gäste):** Nicht-Hosts haben unten keinen „Zurück“-Button, nur statischen Text „Das Spiel ist beendet!“.
  - **Textfehler:** Fußzeile sagt `"Es läuft — keiner wartet auf keinen."` (doppelte Verneinung).
  - **Kein Bestätigungsdialog** auf „Beenden“ in der laufenden Story.

### Störfall-Tests (alle 4 durchgeführt)

| Störfall | Beobachtetes Verhalten | Bewertung |
|---|---|---|
| **1. Gast schließt Tab (ohne „Verlassen“)** | Raum läuft weiter; bei simultanen Entscheidungen wartet die Gruppe bis zum Ablauf der Phasen-Frist (60 s) oder bis der Host „Phase überspringen“ drückt. | Akzeptabel dank Server-Deadline + Host-Notbremse; ein Hinweis „Wartet auf X“ wäre hilfreich. |
| **2. Gast verlässt aktiv (`/leave`)** | Spieler wird sauber aus `room.players` entfernt (4 → 3); Spiel läuft normal weiter. | OK (allerdings wird bei offenem `choice` nicht sofort geprüft, ob die verbliebenen Spieler nun alle abgegeben haben!). |
| **3. Host verlässt mitten im Spiel (`/leave`)** | **`GameRoom.ts` löscht den kompletten Raum (`roomClosed: true`)!** Alle 3 verbliebenen Spieler bekommen beim nächsten Poll `404`, und `StoryGameShell.tsx` schluckt den Fehler still (`console.warn`) → **eingefrorener Screen für alle**. | **Schwerer Bug** → Host-Übergabe auch im laufenden Spiel + 404-Behandlung im Client in Schritt 2 fixen! |
| **4. Doppelklick (Choice / Vote / `/next`)** | `choice`: 2. Request korrekt mit `409 ALREADY_CHOSE` abgewiesen ✅. `vote`: idempotent `200` ✅. **`/next` (Host): 2. Request führt `advancePhase()` ein zweites Mal aus und überspringt eine ganze Szene ❌!** | **Bug** → `expectedRevision` / Debounce auf `/next` in Schritt 2 fixen! |
| **5. Polling-Pause / Reconnect** | `usePolling` pausiert im Hintergrund und holt nach Rückkehr mit `serverOffset` den aktuellen Server-Stand nach; Rejoin mit `playerToken` funktioniert, solange der Raum existiert. | OK, solange Host den Raum nicht gelöscht hat. |

---

## 4. Priorisierte Empfehlung für Schritt 2 (Pflichtfixes) & Rückfrage vor Schritt 3/4

### Sofort in Schritt 2 (ohne Rückfrage laut Auftrag):
1. Alle **14 `Alert.alert`** in Spielen (`games.tsx`, `MultiplayerLobbyModal.tsx`, `ProofPhotoButton.tsx`) auf `src/services/dialogs.ts` (`notify` / `confirmAction`) umstellen und im Browser prüfen.
2. **`games.tsx` (2373 Zeilen) aufteilen** in `TruthOrDare.tsx`, `HigherLower.tsx`, `Skull.tsx`, `DuelsModal.tsx` unter `src/components/games/`.
3. **Messplan (`game_sessions`)** mit additiver Migration `api/migrations/0003_game_sessions.sql`, Hooks in `GameRoom.ts` (Start, Runde, Finale/Inaktivität) und Auswertungs-Karte in der Admin-Konsole umsetzen.
4. **Konkrete Bugs aus diesem Spielbericht direkt mitbeheben:**
   - Leere Pflichtaufgabe in Wahrheit/Pflicht (`DARES.length` statt `TRUTHS.length`)
   - Lobby-Story-Auswahl mit `room.gameId` synchronisieren + Disabled-Optik/Hinweis + Copy-Button + Wording „Code eingeben“
   - Host-Übergabe bei `/leave` auch im laufenden Spiel + 404-Hinweis in `StoryGameShell.tsx` + Rückfrage bei „Beenden“ + Fix „keiner wartet auf keinen“ + Verlassen-Button für Gäste im Finale
   - Doppelklick-Schutz für `/next` (`expectedRevision`) + `resolveDuePhases` nach Gast-`/leave`
   - Storylet-Wiederholung im selben Durchlauf verhindern (`usedStorylets` in `storyEngine.ts` prüfen!)
   - 1v1-Duell Empty State bei 0 Freunden
   - Höher/Tiefer Serienzähler-Off-by-One + Wer-würde-eher Doppel-Dossier-Eintrag
   - Wortbombe Einspruch-Feedback (statt stillem No-op) & Busfahrer-Kartenfarben (`♥ ♦` rot)

### Vor Schritt 3 & 4 mit dem Betreiber abstimmen:
- Prioritäten & ggf. eigene Spiel-Rückmeldungen für Abschnitt 0 des Auftrags.
- Zielgröße für neue Karten je Stufe (Schritt 4.4) und gewünschte Tonalität für *Skull Hardcore / Spicy*.
