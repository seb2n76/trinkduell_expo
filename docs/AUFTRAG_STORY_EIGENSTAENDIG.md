# Auftrag: Königshof und Haunted Manor zu eigenständigen Spielen machen

**Erstellt:** 30.11.2026 · Basis: `main` nach Merge von PR #7 (Story-Modus v3)
**Für:** einen KI-Coding-Agenten ohne Vorwissen. Lies vorher:
`docs/UEBERGABE_STORY.md`, `docs/STORY_ENGINE_V3.md`,
`docs/story/murder_express_v3.md`, `docs/story/playtest_v3.md`,
`docs/DESIGN.md`, `docs/PROJEKTUEBERGABE.md` (Fallen!) und `AGENTS.md`
(Expo-Doku v55 lesen, bevor du Expo-Code schreibst).

---

## 0. Warum dieser Auftrag

Der Review von PR #7 hat ergeben: **„Der Verrat am Königshof“ und „Escape the
Haunted Manor“ sind Szene für Szene derselbe Ablauf wie „Mord im
Mitternachts-Express“**, nur mit neuer Kulisse.

- Alle drei haben denselben Graphen: gleiche Knoten pro Runde, identische
  Verzweigungen, gleiche Trigger.
- Aus dem „Stromausfall im Speisewagen“ wird „Fackeln erlöschen im
  Thronsaal“, mit denselben vier Optionen.
- Alle drei sind ein Krimi mit verstecktem Täter, Merkmals-Matrix und
  Überführung am Ende.

Wer eine Story gespielt hat, kennt die anderen beiden. Der Betreiber will
**Tiefe und Abwechslung**: Jede Story soll sich wie ein **anderes Spiel**
anfühlen. Der Express bleibt der Krimi und wird in diesem Auftrag **nicht**
verändert.

---

## 1. Zielbild je Story

Das ist eine Richtung, keine fertige Vorgabe. Im Konzept darfst du begründet
abweichen. Nicht verhandelbar ist nur: **anderes Spielgefühl, anderer Graph,
andere Kernmechanik als der Express**.

### Der Verrat am Königshof → Intrigen- und Machtspiel

- **Kein klassisches Whodunit.** Es geht darum, wer am Ende die Krone hält
  oder den Thron lenkt.
- Jeder Spieler führt ein **Haus mit eigenem Machtziel**. Ziele können sich
  überschneiden oder widersprechen, mehrere Gewinner sind möglich.
- **Kernmechanik: Bündnisse und Verrat.**
  - Geheime Absprachen zwischen zwei Spielern (Pakt anbieten, annehmen,
    brechen).
  - Offene Ratsabstimmungen, bei denen geheime Stimmen anders ausfallen
    können als angekündigt.
  - Einfluss als Ressource, die man einsetzt oder verspielt.
- Rückbezüge leben von **gebrochenen und gehaltenen Versprechen**: „Haus
  Löwenstein erinnert sich, wer in Runde 3 gegen sie gestimmt hat.“
- **Enden:** wer regiert (ein Haus, ein Bündnis, ein Rat, Bürgerkrieg),
  aufgelöst mit allen geheimen Pakten und Stimmen.

### Escape the Haunted Manor → kooperatives Fluchtspiel gegen die Zeit

- **Die Gruppe gegen das Haus.** Höchstens ein verdeckter Störer
  (Besessener), der auch fehlen darf. Der Schwerpunkt liegt auf Zusammenarbeit
  unter Druck, nicht auf Verdacht.
- **Kernmechanik: Aufteilen und Zusammensetzen.**
  - Die Gruppe teilt sich auf verschiedene Räume auf.
  - Wer in einem Raum ist, sieht dort andere Dinge als die anderen.
  - Rätsel lösen sich nur, wenn Informationen aus mehreren Räumen
    zusammengetragen werden.
- **Gemeinsame Ressource**, zum Beispiel Kerzenlicht oder die Zeit bis
  Mitternacht. Sie wird verbraucht, und jede Entscheidung kostet davon.
  Spannung entsteht durch Knappheit, nicht durch Verdächtigen.
- Rückbezüge: „Weil ihr den Spiegel in Runde 2 zerbrochen habt, ist der
  Westflügel jetzt dunkel.“
- **Enden:** alle entkommen, einige bleiben zurück, das Haus behält alle,
  der Fluch wird gebrochen. Das Ende zeigt, welche Raumwahl entschieden hat.

---

## 2. Vorgehen

### Schritt 1 — Zwei Konzepte, dann **anhalten**

Überarbeite `docs/story/court_treason_v3.md` und `docs/story/haunted_manor_v3.md`
grundlegend. Inhalt wie beim Express-Konzept (Prämisse, Rollen, Mechanik,
Graph-Skizze, Rückbezüge, Enden, Tempo-Plan, Beispiel-Transkript Runde 1–3),
dazu je:

- **Abgrenzung zum Express:** eine Tabelle „Was ist anders?“ für
  Kernmechanik, Siegbedingung, Rolle der Abstimmungen, Art der Hinweise,
  Graph-Form.
- **Engine-Bedarf:** was die v3-Engine dafür neu können muss, zum Beispiel
  Pakte zwischen Spielern, getrennte Aufenthaltsorte, eine Ressource, die
  verbraucht wird, oder mehrere Gewinner.

**Danach stoppst du und legst beide Konzepte dem Betreiber vor.**

- Nicht weiterbauen, bis der Betreiber in der Unterhaltung **ausdrücklich**
  freigegeben hat.
- Die Freigabe mit Datum und Wortlaut in die Übergabe übernehmen.
- Keine Freigaben annehmen oder vorwegnehmen.

### Schritt 2 — Engine erweitern

Ergänze nur, was die freigegebenen Konzepte brauchen.

- Jede Erweiterung bekommt Validator-Regeln und Tests.
- Wenn du die **drei Gesetze** in `STORY_ENGINE_V3.md` ändern willst
  (z. B. Rundenzahl beim Fluchtspiel), gehört das ins Konzept und muss
  freigegeben sein.
- Bestehendes Verhalten des Express darf sich nicht ändern. Die
  Express-Tests müssen unverändert grün bleiben.

### Schritt 3 — Stories neu schreiben

`court_treason_v3.json` und `haunted_manor_v3.json` ersetzen.

- **Die IDs bleiben**, damit Lobby und Messplan weiterlaufen.
- Neuer Test in `tests/storyGraph.test.js`: Die Graph-Struktur (Knoten pro
  Runde und Ast-Ziele) aller drei Stories muss sich **paarweise
  unterscheiden**. Damit kann kein Reskin mehr unbemerkt durchrutschen.
- `validateGraph(..., { strictText: true })` muss grün sein.
- **Erzähltexte kürzer als beim Express:** Ziel 50–90 Wörter. Die Texte
  werden am Handy in einer lauten Runde gelesen.

### Schritt 4 — Client

`StoryGameShell.tsx` und das Notizbuch zeigen die neuen Mechaniken
verständlich an:

- Königshof: Pakt-Übersicht (eigene Pakte, wer was versprochen hat) und
  Einfluss.
- Manor: Raumkarte (wer ist wo) und Ressourcenanzeige.

Anzeigen, die nicht zur gespielten Story passen, werden ausgeblendet. Alles
im Party-Sticker-Design mit den Bausteinen aus `src/components/ui/`.

### Schritt 5 — Durchspielen

- **Spieler:** Je Story zwei vollständige Durchläufe mit 4 Spielern und einer
  mit 6 Spielern.
- **Testumgebung:** echte Browser-Profile gegen die lokale API, nicht nur
  API-Skripte. Die Dauer wird **gemessen**, nicht geschätzt.
- **Protokoll in `docs/story/playtest_v3.md`, je Durchlauf:**
  - Wo hat die Runde wirklich diskutiert?
  - Wo hat sie nur geklickt?
  - Hat sich das Spiel anders angefühlt als der Express?

---

## 3. Regeln, die nicht verhandelbar sind

- **Apple 1.4.3:**
  - Jede Wahl und jeder Trink-Hook hat eine gleichwertige Alternative zum
    Trinken.
  - Keine Belohnung für Menge oder Tempo.
  - Nichts Sexuelles.
  - Grusel und Intrige ohne drastische Gewalt.
  - Alle neuen Texte in der Übergabe abhaken.
- **Geheimnisse bleiben auf dem Server:**
  - Pakte, geheime Stimmen und Raum-Informationen anderer Spieler gehören nie
    in den öffentlichen Zustand.
  - Dafür gibt es Tests.
- **Free-Plan:**
  - höchstens 10 ms CPU je Request
  - keine teuren Auswertungen pro Poll
- **Nach jeder Etappe:** Diese Prüfungen müssen mit 0 Fehlern durchlaufen:
  - `npm test`
  - `npx tsc --noEmit`
  - `npm --prefix api run typecheck`
  - `npx eslint src/ tests/ api/src/`
  - `node scripts/check-contrast.mjs`
- **`src/services/config.ts`:** `ACTIVE_ENV` und `USE_MOCK_ONLY` nur lokal
  ändern und vor jedem Commit zurücksetzen.
- **Git und Betrieb:**
  - Branch `feature/story-eigenstaendig` ab `main`.
  - Kleine thematische Commits, am Ende ein PR gegen `main`.
  - Kein Deploy, keine Secrets, nichts im Cloudflare-Dashboard.
  - D1-Migrationen nur additiv.
- Deutsche UI-Texte, du-Form, locker, kurz.

## 4. Übergabe

`docs/UEBERGABE_STORY_EIGENSTAENDIG.md` enthält:

- die Freigaben des Betreibers mit Datum und Wortlaut
- die Abgrenzungstabellen
- die Engine-Änderungen
- die Playtest-Ergebnisse mit gemessenen Dauern
- das Testergebnis
- die 1.4.3-Prüfliste
- die offenen Entscheidungen
