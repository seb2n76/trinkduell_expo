# Auftrag: Story-Modus mit echter Tiefe

**Erstellt:** 29.11.2026 · Basis: `main` nach Merge von PR #5 (Spiele-Fixes) und PR #6 (Design)
**Ersetzt:** Schritt 3 aus `docs/AUFTRAG_SPIELE.md`. Schritt 4 (lokale Spiele) bleibt dort offen und ist **nicht** Teil dieses Auftrags.
**Für:** einen KI-Coding-Agenten ohne Vorwissen. Lies vorher:
`docs/PROJEKTUEBERGABE.md` (Fallen!), `docs/SPIELBERICHT.md` (Abschnitt 3),
`docs/STORY_ENGINE_V3.md`, `docs/KONZEPT_SPIELESEKTION.md`, `docs/DESIGN.md`,
`docs/CLOUDFLARE_DEPLOYMENT.md` und `AGENTS.md` (Expo-Doku v55 lesen, bevor du
Expo-Code schreibst).

---

## 0. Was der Betreiber will

> Die Story-Spiele sollen **richtig überarbeitet** werden, sodass es **mehr in
> die Tiefe geht**.

Übersetzt in Ziele, an denen du dich messen lässt:

1. **Entscheidungen haben Folgen, die man spürt.** Was in Runde 2 passiert,
   kommt in Runde 6 zurück („Du hast ihr ein Alibi gegeben — jetzt zeigt sie
   auf dich“). Heute ziehen die v2-Stories gewichtete Zufalls-Szenen; eine
   Wahl bringt meist nur Punkte.
2. **Man ermittelt wirklich.** Hinweise sind auf Spieler verteilt und ergeben
   erst zusammengesetzt ein Bild. Wer aufpasst und redet, kann den Fall lösen —
   nicht nur, wer am Ende richtig rät.
3. **Jede Rolle hat ein eigenes Spiel.** Geheimes Ziel, privates Wissen,
   mindestens eine Szene, in der genau diese Rolle etwas Besonderes kann.
4. **Das Ende ist verdient.** Mehrere Enden, abhängig davon, was die Runde
   getan hat, mit Auflösung: wer wer war, welche Entscheidung was ausgelöst hat.
5. **Wiederspielbar.** Eine zweite Runde derselben Story fühlt sich anders an
   (anderer Täter / anderes Motiv / andere Hinweisverteilung).
6. **Tempo bleibt party-tauglich.** Ziel ~30–40 Minuten, niemand wartet lange
   untätig, Texte am Handy in Sekunden lesbar.

---

## 1. Ausgangslage

| Befund | Wo |
|---|---|
| v3-Engine (Erzählgraph: 10 Runden, Äste, Variablen `panik`/`hinweise`/`misstrauen`, private Einblicke je Rolle, Trink-Hooks, mehrere Enden) ist **gebaut und getestet, aber von keiner Story genutzt**. | `api/src/games/storyGraph.ts`, `tests/storyGraph.test.js` |
| Alle drei Stories sind noch v2 (Storylet-Ziehung): Königshof 25, Haunted Manor 22, Mitternachts-Express 34 Storylets. | `api/src/games/stories/*.json`, `api/src/games/storyEngine.ts` |
| `GameRoom` kennt nur den v2-Ablauf. | `api/src/games/GameRoom.ts` |
| Der Client zeigt keine v3-Infos (Variablen, private Einblicke, Ast-Folgen, Enden); nur `healthPoints` wird gerendert. | `src/components/games/StoryGameShell.tsx` |
| `STORY_ENGINE_V3.md` verweist noch auf das gelöschte `server/`. | Doku |
| Messplan `game_sessions` ist **live** (seit 29.11.2026): Dauer, Abbruch-Szene, Abschlussquote, Joker je Runde. Auswertung in der Admin-Konsole. | `api/src/db/games.ts`, `src/app/admin.tsx` |
| Neues Design-System „Party-Sticker“ mit Bausteinen in `src/components/ui/`. Story-Screens sind noch im alten Layout. | `docs/DESIGN.md` |

Aus dem 4-Spieler-Playtest (Spielbericht §3): Technik stabil, Rollen-Geheimnis
hält, aber Variablenstand unsichtbar, Szenen fühlen sich austauschbar an, ~18–25
Minuten ohne echten Spannungsbogen.

---

## 2. Vorgehen

### Schritt 1 — Erzähl-Design zuerst, Code danach (Pflicht, mit Freigabe)

Schreibe für **„Mord im Mitternachts-Express“** ein Story-Konzept nach
`docs/story/murder_express_v3.md`, **bevor** du JSON schreibst:

- Prämisse, Schauplatz, 4–6 Nebenfiguren (NPCs) mit je einem Geheimnis.
- **Fallvarianten:** mindestens 3 Kombinationen aus Täter-Motiv-Tatwaffe, die
  beim Start ausgelost werden (Wiederspielbarkeit, Ziel 5). Der Graph bleibt
  derselbe; Texte nutzen Platzhalter.
- **Hinweis-Netz:** Liste aller Hinweise, wer sie wann privat bekommt, welche
  sich widersprechen, welche zusammen den Täter belasten. Mindestens ein
  falscher Hinweis, den der Täter streuen kann.
- **Rollen** (4–8 Spieler): geheimes Ziel, privates Startwissen, eine
  Sonderfähigkeit mit eigener Szene. Was passiert mit Rollen bei nur 4 Spielern?
- **Graph-Skizze:** 10 Runden, je Runde Knoten und Äste, welche frühere
  Entscheidung wo zurückkommt (mindestens 4 solcher Rückbezüge).
- **Enden:** mindestens 4 (z. B. Täter gefasst / falscher Verdächtiger
  verurteilt / Täter entkommt / Zug entgleist durch Panik), je mit Auflösung.
- **Tempo-Plan:** Phasendauer je Rundentyp, Ziel 30–40 Minuten.

**Das Konzept dem Betreiber vorlegen und freigeben lassen, bevor Schritt 2
beginnt.** Ein kurzes Beispiel-Transkript (Runde 1–3 aus Sicht von zwei Rollen)
hilft beim Beurteilen.

### Schritt 2 — Engine an das Erzähl-Design anpassen

Prüfe, was die v3-Engine für das Konzept nicht kann, und ergänze nur das:

- Fallvarianten / Platzhalter, die beim Start einmal ausgelost werden.
- Gedächtnis: Entscheidungen einzelner Spieler oder der Runde als Flags, die
  spätere Äste, Texte und private Einblicke beeinflussen.
- Hinweise als Objekte (privat zugeteilt, später teilbar/zeigbar), nicht nur
  als Zähler `hinweise`.
- Falls du an den **drei Gesetzen** (§ „Die drei Gesetze“ in
  `STORY_ENGINE_V3.md`) etwas ändern willst: begründen und im Konzept
  vorschlagen, nicht stillschweigend.
- `GameRoom.ts` spielt v2 **und** v3 (anhand `format`), damit die alten Stories
  laufen, bis sie umgezogen sind. Messplan-Hooks auch für v3.
- `validateGraph(..., { strictText: true })` und neue Tests für jede
  Erweiterung. `STORY_ENGINE_V3.md` auf `api/` korrigieren und aktualisieren.

### Schritt 3 — Pilot schreiben

`api/src/games/stories/murder_express_v3.json` (eigene ID, z. B.
`murder_express_v3`), die alte v2-Datei bleibt bis zur Abnahme. Alle
Textlängen einhalten — Texte werden am Handy in einer lauten Runde gelesen.

### Schritt 4 — Client für Tiefe

`StoryGameShell.tsx` mit den Bausteinen aus `src/components/ui/` und den Regeln
aus `docs/DESIGN.md` neu aufbauen:

- Öffentliche Erzählung oben, **privater Bereich** klar abgesetzt (nur für die
  berechtigte Rolle sichtbar, nie im öffentlichen Zustand vom Server).
- **Notizbuch:** gesammelte Hinweise des Spielers, jederzeit aufrufbar;
  Hinweis einem anderen Spieler zeigen.
- **Rückbezug sichtbar machen:** kurzer Satz „Weil ihr in Runde 2 …“, wenn ein
  Ast wegen einer früheren Entscheidung gewählt wurde.
- Spannungsanzeige für Variablen ohne geheime Zahlen zu verraten.
- „Wartet auf: Anna, Ben“ statt stummem Warten.
- Trink-Hook immer mit gleichwertiger Alternative.
- **Auflösung am Ende:** wer welche Rolle hatte, wahre Fallvariante, die 3
  folgenreichsten Entscheidungen des Abends, welches Ende und warum.
- Lobby: Story-Auswahl mit Dauer, Spielerzahl und kurzer Prämisse.

### Schritt 5 — Durchspielen und nachschärfen

- Mindestens **zwei vollständige Runden mit 4 Spielern** und **eine mit 6**,
  jeweils mit anderer Fallvariante (vier/sechs Browser-Profile, lokale API).
- Je Durchlauf in `docs/story/playtest_v3.md`: Dauer, wo gewartet wurde, ob der
  Täter logisch auffindbar war, welche Rückbezüge gezündet haben, welche Texte
  zu lang waren.
- Nach dem Live-Gang die `game_sessions`-Zahlen (Abbruch-Szene, Abschlussquote)
  für v2 und v3 vergleichen und im Playtest-Dokument festhalten.

### Schritt 6 — Erst nach Abnahme des Piloten

Königshof und Haunted Manor nach demselben Muster umziehen (je eigenes Konzept,
je Freigabe). Danach v2-Dateien und v2-Pfad entfernen — **nur** wenn keine
installierte App-Version mehr eine v2-Story-ID anfragt (Rückfrage beim Betreiber).

---

## 3. Regeln, die nicht verhandelbar sind

- **Apple 1.4.3:** jede Wahl und jeder Trink-Hook hat eine gleichwertige
  Alternative zum Trinken; keine Belohnung für Menge oder Tempo; nichts
  Sexuelles; Mord/Spuk bleiben Krimi-/Gruselspiel-Ton, keine drastische Gewalt.
  Alle neuen Texte in der Übergabe gegen diese Regel abhaken.
- **Geheimnisse bleiben geheim:** private Daten nie im öffentlichen Raumzustand,
  Test dafür wie bisher (`othersVisibleRoles === 0`).
- **API-Vertrag kompatibel:** installierte App-Versionen müssen weiter spielen
  können (neue Felder ja, entfernen/umbenennen nein). Alte App + v3-Story: lieber
  in der Lobby ausblenden als kaputt anzeigen.
- **Free-Plan-Grenzen** (10 ms CPU je Request): Graph-Auswertung muss billig
  bleiben, keine großen JSON-Parses pro Request.
- Nach jeder Etappe: `npm test`, `npx tsc --noEmit`,
  `npm --prefix api run typecheck`, `npx eslint src/ tests/ api/src/`,
  `node scripts/check-contrast.mjs` → 0 Fehler.
- `ACTIVE_ENV` / `USE_MOCK_ONLY` in `src/services/config.ts` nur lokal ändern,
  vor jedem Commit zurücksetzen.
- Branch `feature/story-tiefe` ab `main`, kleine thematische Commits, PR gegen
  `main` am Ende. Kein Deploy, keine Secrets, nichts im Cloudflare-Dashboard.
  Neue D1-Migrationen nur additiv.
- Deutsche UI-Texte, du-Form, locker, kurz.

## 4. Übergabe

`docs/UEBERGABE_STORY.md`: Konzept-Link, was an der Engine geändert wurde,
Playtest-Ergebnisse (Link), Testergebnis, neue Migration (falls nötig), offene
Entscheidungen, 1.4.3-Prüfliste aller neuen Texte, und was für Königshof /
Haunted Manor als Nächstes ansteht.
