# Story-Konzept: Escape the Haunted Manor (v3 — Kooperatives Raum- & Fluchtspiel gegen die Zeit)

**Status:** Entwurf zur Freigabe (Schritt 1 aus `docs/AUFTRAG_STORY_EIGENSTAENDIG.md`)
**Ziel-Datei (Schritt 3):** `api/src/games/stories/haunted_manor_v3.json` (ID: `haunted_manor_v3`)
**Spielerzahl:** 4–8 Spieler · **Zieldauer:** 25–30 Minuten · **Format:** `graph` (Story-Engine v3 + Flucht-/Raum-Erweiterung)

---

## 0. Abgrenzung zum Mitternachts-Express & zum Königshof („Was ist anders?“)

| Dimension | Mord im Mitternachts-Express (Krimi) | Der Verrat am Königshof (Intrigen) | Escape the Haunted Manor (Kooperatives Fluchtspiel) |
|---|---|---|---|
| **Kernmechanik** | Verdeckte Deduktion (3 Spur-Säulen + Bordkarten-Matrix → 1 Mörder). | Bündnisse, Einfluss & Verrat (Pakte anbieten/brechen, Ratsstimmen). | **Aufteilen auf Räume & Zusammensetzen unter Ressourcen-Knappheit:** Spieler teilen sich auf getrennte Räume auf, sehen raumspezifische Dinge und kombinieren Infos, bevor das **Kerzenlicht** ausgeht. |
| **Siegbedingung** | Passagiere vs. Mörder (binär). | Mehrere Gewinner & Haus-Machtziele. | **Gruppe gegen das Haus (4 Abstufungen):** Fluch gebrochen & alle frei / Knapp entkommen / **Einige bleiben zurück** / Das Haus behält alle. |
| **Rolle der Abstimmungen** | Verdächtigungs-Votes (R3, R10). | Geheime Ratsabstimmungen mit Einfluss-Gewicht (R3, R6, R9, R10). | **Keine Verdächtigungs-Votes!** Stattdessen abwechselnd **Raumwahl (Aufteilen)** in R2/R4/R6 und **kooperative Gruppen-Entscheidungen** (Rätsel-Kombination, Rettung vs. Flucht) in R1/R3/R5/R7/R8. |
| **Art der Hinweise** | Forensische Indizien auf Spielereigenschaften + Falschspuren. | Dossiers & Druckmittel über andere Häuser. | **Raum-Fragmente (Puzzleteile aus verschiedenen Zimmern):** Wer in der Bibliothek steht, sieht den linken Code-Teil; wer im Wintergarten ist, sieht den rechten. Nur durch lautes Austauschen entsteht die Lösung! |
| **Graph-Form & Länge** | Zopf, **10 Runden**, 16 Knoten: `[1, 2, 1, 2, 2, 2, 1, 2, 2, 1]` | Macht-Spirale, **10 Runden**, 16 Knoten: `[1, 1, 2, 2, 3, 1, 2, 2, 1, 1]` | **8-Runden-Fluchttrichter (23:10 → 00:00)**, 14 Knoten, 2 Final-Knoten: `[1, 1, 2, 1, 2, 2, 3, 2]` — kürzer, gehetzter, mit echten Stockwerk- & Fluchtrouten-Zweigen. |

---

## 1. Prämisse & Schauplatz

**23:10 Uhr in der alten Villa Rabenhorst.** Ein plötzlicher Gewittersturm zwingt eure Gruppe (4–8 Freunde) hinter das schwere Eichentor — das sofort mit einem metallischen Klacken ins Schloss fällt. Die alte Standuhr in der Halle zeigt **50 Minuten bis Mitternacht** (8 Runden). Eine vergilbte Warnung am Kamin verkündet: *„Vor dem zwölften Glockenschlag müssen alle drei Riegel fallen — sonst behält die Villa jeden, der noch drinnen steht.“*

Euer größter Feind ist **kein Mörder unter euch, sondern das Haus selbst — und die Dunkelheit**: Ihr tragt gemeinsam **80 Einheiten Kerzenlicht**. Jeder Raum, jede falsche Tür und jeder Schreck zehrt an den Flammen. Ihr habt zu wenig Zeit, um alles gemeinsam abzulaufen — ihr **müsst euch auf verschiedene Räume aufteilen**, merkt euch dort, was nur ihr seht, und setzt die Stücke in der Halle wieder zusammen!

### Grundriss der Villa (6 Räume auf 2 Etagen + Keller)

```
Obergeschoss:  [Glockenturm]  —  [Bibliothek]
                    |                  |
Erdgeschoss:   [Spiegelsaal] — [Eingangshalle (Haustor)] — [Wintergarten]
                                       |
Untergeschoss:                 [Katakomben-Ausgang]
```

### 3 Haus-Konfigurationen (`caseVariants` — Wiederspielbarkeit)

Beim Spielstart lost der Server eine von drei **Villa-Konfigurationen** aus, damit die Raum-Rätsel und richtigen Kombinationen bei jeder Partie neu sind:

| Variante | ID | Fluch-Ursprung | Raum-Puzzle-Kombination (aus je 2–3 Räumen) |
|---|---|---|---|
| **A: Die drei Glockenschläge** | `glockenschlaege` | Abgebrochenes Mitternachts-Geläut im Turm | Symbol aus Bibliothek (*„Bronze“*) + Reihenfolge aus Wintergarten (*„Dreimal links“*) + Schutzsatz aus Kapelle → löst alle Riegel. |
| **B: Das zerrissene Familienporträt** | `familienportraet` | Verschwundene Erbin Clara von Rabenhorst | Jahreszahl aus Spiegelsaal (*„1894“*) + Siegel aus Keller (*„Silber“*) + Name aus Bibliothek → öffnet Haustor & bricht Fluch. |
| **C: Die gefrorene Wintergarten-Uhr** | `wintergarten_uhr` | Angehaltene Standuhr unter dem Glasdach | Uhrzeit aus Wintergarten (*„Viertel vor zwölf“*) + Schlüssel-Ort aus Glockenturm (*„Unterm Kamin“*) + Spruch aus Katakomben → öffnet Fluchtweg. |

---

## 2. Kernmechanik: Aufteilen auf Räume, Zusammensetzen & Kerzenlicht

### A. Raum-Aufteilung (`room_split` in R2, R4, R6)
- In den Erkundungsrunden (R2: Erdgeschoss, R4: Obergeschoss/Keller, R6: Fluchtwege) zeigt die **Raumkarte** in der App **3 begehbare Räume** (mit Kurzbeschreibung: Risiko vs. Fundchance, z. B. *„Spiegelsaal — hell, aber zerbrechliche Falle“*, *„Bibliothek — Rätsel-Fragment“*, *„Wintergarten — Kerzen-Vorrat & 2. Fragment“*).
- **Jeder Spieler wählt privat seinen Raum.** Die Gruppe kann sich vorher am Tisch absprechen (*„Anna und Ben gehen in die Bibliothek, Clara in den Wintergarten, David in den Spiegelsaal!“*) — muss aber schnell sein!
- **Raum-exklusive Wahrnehmung (`roomInsights` & `roomClues`):**
  - Nach der Wahl (oder sofort in der Auflösung) bekommt **jeder Spieler ausschließlich die Beobachtung und die Hinweis-Karte aus SEINEM Raum** ins private Notizbuch!
  - Wer in der Bibliothek war, erfährt *nicht*, was im Spiegelsaal passiert ist — das müssen die Spieler am Tisch laut erzählen (oder 1×/Runde als Karte im Notizbuch teilen).
  - **Raum-Konsequenz:** Bleibt ein wichtiger Raum **völlig leer**, fehlt das dortige Fragment — das Spiel merkt sich das (`raum_unbesucht_*`)! Geht jemand in den Spiegelsaal und löst die unvorsichtige Option aus, zerbricht der Spiegel → *„Weil der Spiegel in Runde 2 zerbrach, ist der Westflügel ab Runde 4 dunkel!“*

### B. Gemeinsame knappe Ressourcen (`licht` & `siegel`)
Statt `panik / hinweise / misstrauen` zeigt `StoryGameShell` oben eine klare **Flucht-Ressourcenleiste**:
1. **Kerzenlicht (`licht`, 0–100, Start: 80):**
   - Die zentrale Survival-Ressource! Jede Runde verbraucht Grundlicht (−5 bis −10), Fehler oder Schrecks kosten −15, kluge Raumfunde (z. B. Kerzenkammer, Team-Hooks) bringen +10 bis +15 zurück.
   - **Sichtbar als echte Ressource** (z. B. `65 % Kerzenlicht · Flackernd`), denn Spannung entsteht hier durch **spürbare Knappheit**, nicht durch versteckte Zahlen!
   - **Schwellenwerte:** `< 40` = *Dämmerung* (bestimmte sichere Optionen kosten Extra-Mut), `< 20` = *Letzte Flammen* (Gefahr, dass jemand im Dunkeln zurückbleibt), `= 0` = *Finsternis* (sofortiger Nachteil in R8 → Haus übernimmt, wenn nicht gerettet!).
2. **Gelöste Riegel / Siegel (`siegel`, 0–6, Start: 0):**
   - Durch kombinierte Raum-Infos in R3, R5 und R7 entsperrt die Gruppe die Riegel der Villa.
   - `≥ 3 Siegel` = Flucht möglich; `≥ 5 Siegel` = Fluch vollständig gebrochen!
3. **Eingeschlossene Spieler (`trappedPlayerIds`):**
   - Wenn das Licht unter 35 fällt ODER eine Raumfalle in R5/R6 zuschnappt, kann **1 Spieler in einem Nebenraum eingeschlossen** werden (`trapped`).
   - In **Runde 7** steht die Gruppe vor dem härtesten Party-Dilemma: **Zurückgehen und retten** (kostet −15 Kerzenlicht, rettet alle!) ODER **direkt zum Ausgang rennen** (spart Licht, aber der Eingeschlossene bleibt zurück → Ende *„Einige bleiben zurück“*!).

### C. Team-Zusammensetzung: Reines Co-Op (4–5 Sp.), optional subtiler Störer ab 6 Sp.
- **4–5 Spieler: 100 % reines Co-Op!** Kein Verräter, kein Verdacht — volle Konzentration auf Zeitdruck, Raum-Aufteilung, Rätsel-Zusammensetzen und Rettung.
- **Ab 6 Spielern: 1 verdeckter Fluchträger (*„Der Fluchgebundene“*) optional** — er will zwar nicht unbedingt allein sterben, bekommt aber einen geheimen Bonus, wenn das Licht unter 25 fällt oder der Fluch ungebrochen bleibt (darf in R4/R6 heimlich in einem Raum eine Kerze löschen). Schwerpunkt bleibt trotzdem zu 85 % Team-Überleben!
- *(Hinweis zur Freigabe: Falls gewünscht, können wir auch bei 6–8 Spielern 100 % reines Co-Op ohne Störer lassen — bitte bei der Freigabe kurz rückmelden!)*

---

## 3. Rollen: 4–8 Spezialisten der Expedition

Jede Rolle hat eine **praktische Stärke in bestimmten Räumen** (kein Rollen-Misstrauen, sondern echte Team-Arbeitsteilung!):

| # | Rolle (`id`) | Team | Ab Sp. | Fachgebiet / Raum-Bonus | Persönliches Bonus-Ziel |
|---|---|---|---|---|---|
| 1 | **Die Laternen-Trägerin** (`lantern_keeper`) | Team | **4** | Hütet das Feuer: spart in ihrem gewählten Raum 5 Kerzenlicht oder füllt in R5 Reserven auf. | Alle entkommen mit mindestens **30 Kerzenlicht** übrig. |
| 2 | **Der Kartograf** (`cartographer`) | Team | **4** | Kennt den Grundriss: sieht in R2/R4 eine Warnung, welcher Raum eine Falle birgt. | Mindestens **3 verschiedene Räume** erfolgreich erkundet. |
| 3 | **Die Archivarin** (`archivist`) | Team | **4** | Entziffert alte Schriften: gewinnt in Bibliothek & Kapelle +1 zusätzliches Siegel-Fragment. | Mindestens **5 Bann-Siegel** sammeln (Fluch gebrochen). |
| 4 | **Der Schlosser** (`locksmith`) | Team | **4** | Öffnet klemmende Türen: kann in R7 einen eingeschlossenen Gefährten mit geringerem Lichtverlust befreien. | **Niemand bleibt zurück** (alle entkommen gemeinsam). |
| 5 | **Die Fotografin** (`photographer`) | Team | **5** | Blitzlicht vertreibt Schatten: kann in einem dunklen Raum 1× ohne Lichtverlust erkunden. | Den Spuk-Ursprung fotografieren (`foto_gesichert`) und entkommen. |
| 6 | **Der Fluchgebundene** (`cursed_one`) | Störer *(optional ab 6 Sp.)* | **6** | Trägt heimlich den Ring der Villa: kann in R4 oder R6 in seinem Raum still das Licht drücken (`licht -10`). | Entkommen, **ohne** dass der Fluch gebrochen wird (oder Licht < 25). |
| 7 | **Der Sanitäter** (`medic`) | Team | **7** | Hält Nerven ruhig: reduziert Lichtverlust bei Fehltritten in seinem Raum. | Alle Gefährten gesund aus dem Haus bringen (`licht > 15`). |
| 8 | **Die Akustikerin** (`acoustician`) | Team | **8** | Hört Geräusche durch Wände: erhält in Erkundungsrunden 1 Bonus-Hinweis aus einem **Nachbarraum**. | Mindestens 2 Raum-Infos mit dem Team teilen und entkommen. |

---

## 4. Graph-Skizze: 8 Runden (23:10 → 00:00), 14 Knoten, 2 Final-Knoten

**Knoten pro Runde:** `[1, 1, 2, 1, 2, 2, 3, 2]` — eine völlig eigenständige **8-Runden-Flucht-Topologie**!
*(Vorschlag für Gesetz 1: `totalRounds` wird pro Story konfigurierbar, Standard `10`, zulässig `8–10` — Express und Königshof bleiben bei 10 Runden, Haunted Manor läuft als atemloser 8-Runden-Countdown bis Mitternacht!)*

```mermaid
flowchart TD
    R1["R1 (23:10): Das zugeschlagene Haustor (Start-Plan)"]
    R2["R2 (23:18): Aufteilen — Erdgeschoss (Spiegelsaal / Bibliothek / Wintergarten)"]
    R3A["R3a (23:26): Erstes Zusammensetzen — Klarer Schein (Spiegel intakt)"]
    R3B["R3b (23:26): Der zersprungene Spiegel — Westflügel dunkel!"]
    R4["R4 (23:34): Aufteilen — Turm, Kapelle & Kellergewölbe"]
    R5A["R5a (23:41): Die Standuhr tickt — Licht stark (Rätsel-Schloss)"]
    R5B["R5b (23:41): Dämmerung im Treppenhaus — Falle schnappt zu!"]
    R6A["R6a (23:48): Route 1 — Die drei Riegel am Haustor"]
    R6B["R6b (23:48): Route 2 — Der verschüttete Katakomben-Ausgang"]
    R7A["R7a (23:54): Vollzählig vor dem letzten Riegel"]
    R7B["R7b (23:54): Einer ist eingeschlossen! (Retten vs. Fliehen)"]
    R7C["R7c (23:54): Der Fluch-Altar (Risiko für vollständigen Bann)"]
    R8A["R8a (23:59): Letzter Sprint durch den Ausgang"]
    R8B["R8b (23:59): Mitternachts-Ritual am Kamin (Fluch brechen)"]
    END(["EVALUATE_ENDING (4 Flucht-Enden + Raum-Bilanz)"])

    R1 --> R2
    R2 -->|"Spiegel intakt"| R3A
    R2 -->|"Spiegel zerbrochen / Panik"| R3B
    R3A --> R4
    R3B --> R4
    R4 -->|"Licht >= 40"| R5A
    R4 -->|"Licht < 40"| R5B
    R5A -->|"Haustor-Riegel wählen"| R6A
    R5A -->|"Katakomben-Flucht"| R6B
    R5B -->|"Eingeschlossener im Keller"| R6B
    R5B -->|"Durchbruch zur Halle"| R6A
    R6A -->|"Alle frei & >= 4 Siegel"| R7C
    R6A -->|"Alle frei"| R7A
    R6A -->|"Jemand eingeschlossen"| R7B
    R6B -->|"Jemand eingeschlossen"| R7B
    R6B -->|"Alle frei"| R7A
    R7A --> R8A
    R7B --> R8A
    R7C -->|"Bann wagen"| R8B
    R7C -->|"Sicher raus"| R8A
    R8A --> END
    R8B --> END
```

### Geplante räumliche Rückbezüge (materielle Konsequenzen im Haus!)
1. **R2 → R3 & R4:** Wenn in R2 jemand im *Spiegelsaal* die riskante Aktion auslöst (Spiegel zerbricht) → `r3b_spiegel_zerbrochen` + dauerhaftes Flag `westfluegel_dunkel`: Ab R4 kostet das Betreten des Westflügels (Glockenturm) extra Kerzenlicht!
2. **R2 → R3:** Waren Spieler sowohl in der *Bibliothek* als auch im *Wintergarten*? Dann passen ihre beiden Fragmente perfekt zusammen (`erste_kombi_geloest` → +2 Siegel ohne Lichtverlust!). Blieb ein Raum leer, müssen sie raten oder Extra-Licht opfern.
3. **R4 → R5:** Fiel das gemeinsame `licht` unter 40? Dann landet die Gruppe in `r5b_daemmerung` — eine schwere Tür fällt hinter einem zufälligen Raum-Erkunder ins Schloss (`trapped`)!
4. **R5 → R6:** Die Gruppe entscheidet sich aktiv für eine **Fluchtroute**: das gesicherte **Haustor** (`r6a_haustor`) oder den riskanten **Katakomben-Ausgang** (`r6b_katakomben`) — völlig unterschiedliche Szenen!
5. **R6 → R7:** Je nach Zustand verzweigt R7 in **3 komplett verschiedene Hürden**: *Vollzählig am Riegel* (`r7a`), *Rettungs-Dilemma für eingeschlossenen Spieler* (`r7b`), oder *Fluch-Altar* (`r7c`, nur wenn ≥ 4 Siegel gesammelt wurden!).
6. **R8 → Finale:** Das Auflösungs-Dossier zeigt explizit die **Raum-Bilanz** (*„Welche Raumwahl und welche Rettung haben über euren Ausgang entschieden?“*).

---

## 5. Enden (4 echte Flucht-Ausgänge)

| Ende | ID | Bedingung | Gefühl am Tisch |
|---|---|---|---|
| **1. Der Fluch ist gebrochen — alle frei!** | `fluch_gebrochen` | `siegel >= 5`, `licht > 0`, niemand eingeschlossen (`trappedCount == 0`) & R8-Ritual geschafft. | Triumph! Die Villa verstummt, das Tor schwingt von selbst auf (+90 Punkte alle). |
| **2. Knapp entkommen!** | `knapp_entkommen` | `siegel >= 3`, `licht > 0`, niemand eingeschlossen (`trappedCount == 0`). | Erleichterung! Alle stolpern um 23:59 Uhr in den Regen, doch hinter ihnen glüht die Villa weiter (+65 Punkte alle). |
| **3. Einige bleiben zurück** | `teilflucht` | `siegel >= 3`, `licht > 0`, aber `trappedCount >= 1` (Spieler nicht gerettet). | Gänsehaut & Gelächter! Die Namen der Entkommenen vs. Zurückgebliebenen werden namentlich gezeigt (+50 Punkte Entkommene, +20 Zurückgebliebene). |
| **4. Das Haus behält alle** | `haus_behaelt_alle` | `licht <= 0` ODER `siegel < 3` bei Mitternacht. | Dramatisches Scheitern: Mit dem zwölften Schlag erlischt die letzte Kerze (+15 Ehrenpunkte). |

---

## 6. Tempo-Plan & Textlängen (Apple 1.4.3 & Handy-Lesbarkeit)

- **Textlängen:** Knackig für eine laute Partyrunde!
  - `publicNarrative`: **50–90 Wörter**
  - `resolutionText`: **30–60 Wörter**
  - `secretText` (Raum-Beobachtung): **15–45 Wörter**
- **Gesamtdauer:** ~25–30 Min (Setup 2 Min + 8 knackige Runden à ~2,5–3 Min mit spürbarem Mitternachts-Countdown + 2 Min Raum-Bilanz).
- **Apple 1.4.3:** Jeder Team-Hook (z. B. *„Ruhige Hand an der Kerze“*, *„Mutprobe im dunklen Flur“*, *„Gemeinsamer Schwur vor dem letzten Riegel“*) verlangt max. 1 Schluck (Wasser zählt genauso), erlaubt immer Joker **und** eine gleichwertige kooperative Alternative (z. B. *„5 Sekunden still die Hand ruhig halten“* oder *„Laut benennen, in welchen Raum man als Nächstes geht“*). Klassische Geisterhaus-Spannung ohne drastische Gewalt oder sexuelle Inhalte.

---

## 7. Beispiel-Transkript (Runde 1–3, 4 Spieler)

> **Runde 1 (23:10) — „Das zugeschlagene Haustor“**
> *Öffentlich (62 Wörter):* „Mit lautem Donner fällt das schwere Eichentor von Villa Rabenhorst ins Schloss. Die alte Standuhr schlägt 23:10 Uhr — um Mitternacht versiegelt sich das Haus. Ihr tragt zusammen 80 Kerzenlicht, doch jeder dunkle Raum zehrt an den Flammen. Drei schwere Eisenriegel blockieren das Tor. Teilt euch klug auf, tragt Hinweise zusammen und lasst das Licht nicht ausgehen!“
> - **Am Tisch:** *„Okay, 80 Licht, 8 Runden! Wer geht wohin?“* — In R1 wählt die Gruppe gemeinsam *„Kerzen sauber verteilen & Plan machen“* (`licht +5`, ruhig in R2).
>
> **Runde 2 (23:18) — „Aufteilen im Erdgeschoss“ (Raumkarte!)**
> *Öffentlich (56 Wörter):* „Drei Türen gehen von der Halle ab, doch die Standuhr tickt unerbittlich. Allein schafft ihr nicht alle drei Zimmer — teilt euch auf! Jeder wählt jetzt einen Raum auf der Raumkarte. Was ihr dort entdeckt, erscheint nur auf eurem eigenen Handy. Sprecht euch vorher ab, damit kein wichtiger Raum leer bleibt.“
> - **Absprache am Tisch:** Anna (*Archivarin*) geht in die **Bibliothek**, Ben (*Laternen-Träger*) in den **Wintergarten**, Clara (*Kartograf*) und David (*Schlosser*) in den **Spiegelsaal**.
> - **Raum-Funde (strikt privat je Raum!):**
>   - Nur **Anna** sieht auf ihrem Handy: *„Bibliothek: Auf dem aufgeschlagenen Buch steht die erste Hälfte des Riegel-Codes: ‚Symbol: Bronze‘.“*
>   - Nur **Ben** sieht auf seinem Handy: *„Wintergarten: Du findest einen trockenen Kerzen-Vorrat (+10 Licht) und die zweite Hälfte des Codes: ‚Dreimal links‘.“*
>   - Nur **Clara & David** sehen: *„Spiegelsaal: Ein riesiger Spiegel zittert! David rettet die Laterne gerade noch — doch das Glas reißt nicht (Spiegel bleibt intakt!).“*
>
> **Runde 3 (23:26) — „Erstes Zusammensetzen in der Halle“**
> *Öffentlich (60 Wörter):* „Zurück in der Halle! Der Spiegel blieb heil — der Westflügel bleibt erleuchtet. Am ersten Eisenriegel warten zwei Drehscheiben mit alten Symbolen. Jetzt zählt, was ihr in den getrennten Räumen gesehen habt: Erzählt einander laut eure Funde aus Bibliothek und Wintergarten und stellt gemeinsam die richtige Kombination ein, bevor die nächste Kältewelle euer Kerzenlicht frisst!“
> - **Am Tisch:** Anna ruft: *„Bei mir stand Bronze!“* Ben ergänzt: *„Und im Wintergarten stand dreimal links!“* Gemeinsam wählen alle die passende Kombination → **Riegel 1 springt auf (`siegel +2`, kein Lichtverlust!)**.

---

## 8. Konkreter Engine-Bedarf für `haunted_manor_v3`

Damit `murder_express_v3` **unverändert** bleibt und `haunted_manor_v3` echte Raum-Erkundung und Ressourcen-Knappheit abbildet, brauchen wir folgende gezielte Erweiterungen:

1. **Gesetz 1 konfigurierbar machen (`story.totalRounds`, Standard `10`, zulässig `8–10`) — EXPLIZITE FREIGABE ERBETEN:**
   - `murder_express_v3` und `court_treason_v3` bleiben bei `10` Runden.
   - `haunted_manor_v3` nutzt `totalRounds: 8` (Akt I = R1–2, Akt II = R3–5, Akt III = R6–8) für echtes Countdown-Tempo bis Mitternacht!
   - `validateGraph` prüft streng, dass jeder Ast auf `round + 1` zeigt und ausschließlich Knoten der `totalRounds`-ten Runde auf `EVALUATE_ENDING` zeigen (weiterhin **kein vorzeitiges Ende** durch Variablen!).
2. **Neuer Interaktionsmodus `room_split` (Raumkarte & raum-exklusive Wahrnehmung):**
   - Jeder Raum ist eine Wahl mit `{ id, label, roomDescription, riskHint, roomInsight, roomClueId, onVisited?, onEmpty? }`.
   - `resolveNode` wertet aus, **wer in welchem Raum war**:
     - Speichert `gs.playerLocations[playerId] = roomId` (sichtbar auf der Raumkarte in der Auflösung & Folgerunde!).
     - Vergibt `roomInsight` / `roomClueId` **ausschließlich an die Spieler in diesem Raum** (strikt privat, Tests gegen Raum-Info-Leaks!).
     - Setzt automatisch Flags wie `room_visited_<roomId>` bzw. `room_empty_<roomId>`, sodass Folge-Knoten und Rückbezüge exakt darauf reagieren können (*„Weil niemand im Glockenturm war …“*).
3. **Gemeinsame Survival-Ressourcen (`licht`, `siegel`) & Eingeschlossene Spieler (`trappedPlayerIds`):**
   - Erweiterung von Gesetz 3 (Rundenbudget) um die Manor-Variablen: `licht` (`0–100`, Budget `−20…+15` pro Runde) und `siegel` (`0–6`, Budget `−1…+2` pro Runde) — strikt vom Validator geprüft!
   - `story.mechanics.visibleResources: ["licht", "siegel"]` erlaubt es `publicNodeState`, genau diese beiden Überlebens-Ressourcen als echte Fortschritts-/Knappheitsbalken an den Client zu senden (während beim Express weiterhin `variables: {}` geheim bleiben!).
   - `stateChanges.trapPlayer: "random_in_room:<id>" | "random_any"` und `stateChanges.rescueAll: true` verwalten eingeschlossene Gefährten (`trappedPlayerIds`) — für echte Teil-Flucht-Enden (`einige bleiben zurück`)!
4. **Angepasste Textlängen-Grenzen (gemeinsam mit Königshof):**
   - `publicNarrative`: 50–90 Wörter für die beiden neuen Stories (Express 70–130 bleibt 100 % unverändert grün).
5. **Client-UI (`StoryGameShell.tsx` & `StoryNotebookModal.tsx`):**
   - Bei `mode: "escape"` zeigt `StoryGameShell` oben die **Kerzenlicht- & Siegel-Anzeige + Uhrzeit (`23:18 Uhr`)** statt „Panik/Misstrauen/Beweislage“.
   - In `room_split`-Runden erscheint die **interaktive Raumkarte** (Räume als Party-Sticker-Karten mit Risiko-Badge & wer wohin gegangen ist); im Notizbuch ersetzt der Tab **„Raumkarte“** die Express-Bordkarten.
   - Express- und Königshof-Elemente (Bordkarten, Pakte, Einfluss) werden im Manor ausgeblendet.
