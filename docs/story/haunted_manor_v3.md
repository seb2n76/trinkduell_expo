# Story-Konzept: Escape the Haunted Manor (v3 — 100 % Kooperatives Raum- & Fluchtspiel gegen die Zeit)

**Status:** Freigegeben mit Nachbesserungen (01.12.2026, siehe `docs/story/FREIGABE_EIGENSTAENDIG.md`) — **Nachbesserungen vollständig eingearbeitet (reines Co-Op, 8 Runden, 7 einheitliche Räume, 3-Raum-Rätsel, aktive Eingeschlossene)**
**Ziel-Datei (Schritt 3):** `api/src/games/stories/haunted_manor_v3.json` (ID: `haunted_manor_v3`)
**Spielerzahl:** 4–8 Spieler · **Zieldauer:** 25–30 Minuten · **Format:** `graph` (Story-Engine v3 + Flucht-/Raum-Erweiterung)

---

## 0. Abgrenzung zum Mitternachts-Express & zum Königshof („Was ist anders?“)

| Dimension | Mord im Mitternachts-Express (Krimi) | Der Verrat am Königshof (Intrigen) | Escape the Haunted Manor (Reines Co-Op-Fluchtspiel) |
|---|---|---|---|
| **Kernmechanik** | Verdeckte Deduktion (3 Spur-Säulen + Bordkarten-Matrix → 1 Mörder). | Bündnisse, Einfluss & Verrat (Pakte anbieten/brechen, Ratsstimmen). | **Aufteilen auf Räume & Rätsel-Zusammensetzen unter Ressourcen-Knappheit:** Alle ziehen an einem Strang, teilen sich auf getrennte Räume auf und kombinieren Puzzleteile, bevor das **Kerzenlicht** ausgeht. |
| **Siegbedingung** | Passagiere vs. Mörder (binär). | Mehrere Gewinner & Haus-Machtziele. | **100 % Team gegen das Haus (4–8 Spieler, kein Verräter!):** 4 Abstufungen — *Fluch gebrochen & alle frei* / *Knapp entkommen* / *Einige bleiben zurück* / *Das Haus behält alle*. |
| **Rolle der Abstimmungen** | Verdächtigungs-Votes (R3, R10). | Geheime Ratsabstimmungen mit Einfluss-Gewicht (R3, R6, R9, R10). | **Keine Verdächtigungs-Votes!** Abwechselnd **Raumwahl (`room_split`)** in R2, R4, R6 und **kooperative Rätsel-/Rettungs-Entscheidungen** in R1, R3, R5, R7, R8. |
| **Art der Hinweise** | Forensische Indizien auf Spielereigenschaften + Falschspuren. | Dossiers & Druckmittel über andere Häuser. | **Raum-Fragmente ohne Komplettlösung:** Kein einzelner Raum nennt die ganze Lösung — erst 2 bzw. **3 Raum-Fragmente zusammen** schließen die plausiblen Ablenker aus! |
| **Graph-Form & Länge** | Zopf, **10 Runden**, 16 Knoten: `[1, 2, 1, 2, 2, 2, 1, 2, 2, 1]` | Macht-Spirale, **10 Runden**, 16 Knoten: `[1, 1, 2, 2, 3, 1, 2, 2, 1, 1]` | **8-Runden-Fluchttrichter (23:10 → 00:00)**, 14 Knoten, 2 Final-Knoten: `[1, 1, 2, 1, 2, 2, 3, 2]` — spürbar straffer, gehetzter, echte Stockwerk- & Routen-Zweige. |

---

## 1. Prämisse & Vollständiger Grundriss (7 einheitliche Räume)

**23:10 Uhr in der alten Villa Rabenhorst.** Ein Gewittersturm treibt eure Gruppe (4–8 Freunde) hinter das schwere Eichentor — das sofort mit lautem Klacken ins Schloss fällt. Die alte Standuhr zeigt **50 Minuten bis Mitternacht** (**8 Runden**). Eine Inschrift am Kamin warnt: *„Vor dem zwölften Schlag müssen drei Riegel fallen — sonst behält die Villa jeden, der noch drinnen steht.“*

Ihr spielt **100 % kooperativ gegen das Haus** (kein Verräter bei keiner Spielerzahl!). Eure größte Gefahr ist die **Dunkelheit**: Ihr teilt euch **80 Einheiten Kerzenlicht**. Ihr habt zu wenig Zeit, um alles zusammen abzulaufen — ihr müsst euch auf die Räume aufteilen, die raum-exklusiven Hinweise am Tisch laut zusammentragen und rechtzeitig entscheiden, ob ihr Eingeschlossene rettet oder den Fluch ganz brecht.

### Vollständiger Grundriss der Villa (alle 7 Räume einheitlich)

Jeder Raum, der in R2, R4, R6 oder den Varianten vorkommt, liegt fest auf diesem Grundriss:

```
Obergeschoss:    [Glockenturm]  ————  [Bibliothek]
                      |                    |
Erdgeschoss:     [Spiegelsaal] — [Eingangshalle (Haustor)] — [Wintergarten]
                                      |          |
Nebenflügel:                     [Hauskapelle]   |
                                      |          |
Untergeschoss:                [Kellergewölbe (Katakomben-Ausgang)]
```

| Raum (`roomId`) | Etage | Wann betretbar? | Funktion im Spiel |
|---|---|---|---|
| **Eingangshalle** (`eingangshalle`) | Erdgeschoss (Zentrum) | Sammelpunkt (R1, R3, R5, R7, R8) | Standuhr, Kamin (Bann-Altar) und das 3-fach verriegelte Haustor. |
| **Spiegelsaal** (`spiegelsaal`) | Erdgeschoss (West) | **R2** (Erdgeschoss-Split) | Enthält Kerzen-Fund & Schutz-Zeichen — aber riskanter großer Spiegel (zerbricht er, wird der Westflügel/Glockenturm ab R4 dunkel!). |
| **Bibliothek** (`bibliothek`) | Erdgeschoss/Galerie (Ost) | **R2** (Erdgeschoss-Split) | Liefert **Fragment A** für das erste Riegel-Rätsel (R3) + Geschichts-Kontext zur Variante. |
| **Wintergarten** (`wintergarten`) | Erdgeschoss (Südost) | **R2** (Erdgeschoss-Split) | Liefert **Fragment B** für das erste Riegel-Rätsel (R3) + trockenen Kerzen-Vorrat (+Licht). |
| **Glockenturm** (`glockenturm`) | Obergeschoss (West) | **R4** (Großer Split) | Liefert **Teil 1 (Schlagzahl/Zeit)** des 3-Raum-Standuhr-Rätsels (R5). Kostet +5 extra Licht, falls der Spiegel in R2 zerbrach! |
| **Hauskapelle** (`kapelle`) | Erdgeschoss (Nord) | **R4** (Großer Split) | Liefert **Teil 2 (Bann-Wort / Richtung)** des 3-Raum-Rätsels (R5) + geweihtes Wachs. |
| **Kellergewölbe** (`kellergewoelbe`) | Untergeschoss | **R4** (Großer Split) & **R6b** (Katakomben-Route) | Liefert **Teil 3 (Metall/Symbol)** des 3-Raum-Rätsels (R5) und führt zum alternativen Katakomben-Ausgang. |

---

## 2. Wiederspielbarkeit & Echte Rätsel-Denkarbeit (3 Haus-Varianten)

**Wichtige Designregel:** Kein einzelner Raumfund nennt die komplette richtige Lösung! Die Antwort-Optionen in R3 und R5 enthalten stets **1 richtige Kombination und 3 plausible Ablenker** (die je einen Teil korrekt und einen Teil falsch haben). Nur wer die Raum-Funde am Tisch laut abgleicht, schließt die Ablenker sicher aus!

| Variante (`id`) | R2→R3 (2-Raum-Rätsel: Bibliothek + Wintergarten) | R4→R5 (**3-Raum-Rätsel**: Glockenturm + Hauskapelle + Kellergewölbe) |
|---|---|---|
| **A: Die drei Glockenschläge** (`glockenschlaege`) | **Bibliothek:** „Nur *Bronze* oder *Silber* öffnet Riegel 1 — nicht Eisen.“<br>**Wintergarten:** „Kein Silber! Drehe *links* beim Kältehauch.“<br>→ Richtige Wahl in R3: **Bronze · Links** *(Ablenker: Silber · Links, Bronze · Rechts, Eisen · Links)* | **Glockenturm:** „Die Uhr verlangt **3** Schläge — nicht 6.“<br>**Hauskapelle:** „Flüstere *Ruhe* — niemals *Licht*!“<br>**Kellergewölbe:** „Lege das **Kupfer**-Siegel ein (nicht Blei).“<br>→ Richtige Wahl in R5: **3 Schläge · Ruhe · Kupfer** *(Ablenker: 3 · Licht · Kupfer, 6 · Ruhe · Kupfer, 3 · Ruhe · Blei)* |
| **B: Das zerrissene Familienporträt** (`familienportraet`) | **Bibliothek:** „Das Porträt zeigt *1894* oder *1884* — das späte Jahr zählt.“<br>**Wintergarten:** „Rahmen zeigt nach *Norden* (nicht Süden).“<br>→ Richtige Wahl in R3: **1894 · Norden** *(Ablenker: 1884 · Norden, 1894 · Süden, 1884 · Süden)* | **Glockenturm:** „Claras Uhr stand um **11:45** still (nicht 11:55).“<br>**Hauskapelle:** „Der Schwur heißt *Vergib* (nicht *Weiche*).“<br>**Kellergewölbe:** „Die Urne trägt ein **Silber**-Wappen (nicht Gold).“<br>→ Richtige Wahl in R5: **11:45 · Vergib · Silber** *(Ablenker: 11:55 · Vergib · Silber, 11:45 · Weiche · Silber, 11:45 · Vergib · Gold)* |
| **C: Die gefrorene Wintergarten-Uhr** (`wintergarten_uhr`) | **Bibliothek:** „Nur *Bernstein* oder *Quarz* bricht Eis — nicht Glas.“<br>**Wintergarten:** „Kein Quarz! Stecke den Schlüssel *oben* ein.“<br>→ Richtige Wahl in R3: **Bernstein · Oben** *(Ablenker: Quarz · Oben, Bernstein · Unten, Glas · Oben)* | **Glockenturm:** „Der Sturm begann beim **7.** Blitz (nicht beim 9.).“<br>**Hauskapelle:** „Das Gebet ruft *Wärme* (nicht *Stille*).“<br>**Kellergewölbe:** „Der Riegel braucht **Eisen** (nicht Bronze).“<br>→ Richtige Wahl in R5: **7. Blitz · Wärme · Eisen** *(Ablenker: 9. · Wärme · Eisen, 7. · Stille · Eisen, 7. · Wärme · Bronze)* |

---

## 3. Kernmechanik: Raumkarte, Knappe Ressourcen, Leere Räume & Aktive Eingeschlossene

### A. Raum-Aufteilung (`room_split` in R2 & R4)
- In **R2** teilen sich alle auf **Spiegelsaal / Bibliothek / Wintergarten** auf; in **R4** auf **Glockenturm / Hauskapelle / Kellergewölbe**.
- Jeder sieht **ausschließlich die Beobachtung & Hinweis-Karte seines eigenen Raums** (`roomInsights` / `roomClues` — strikt privat, getestet!).
- Auf der öffentlichen **Raumkarte** sieht man nach der Wahl, *wer in welchem Raum war* (und ob ein Raum leer blieb).

### B. Umgang mit leeren Räumen (keine Sackgasse bei 4 Spielern!)
- Bleibt in R2 oder R4 ein Raum unbesucht, setzt die Engine automatisch das Flag `room_empty_<roomId>`.
- In der folgenden Sammelrunde (R3 bzw. R5) erscheint automatisch eine **Ausweg-Option**: *„Fehlenden Raum mit vereintem Licht hastig nachprüfen“* — kostet **−10 Kerzenlicht**, liefert aber trotzdem **+1 Siegel** und verhindert jede Sackgasse! Die Gruppe zahlt also mit knapper Ressource statt frustriert steckenzubleiben.

### C. Eingeschlossene Spieler spielen aktiv weiter (`trappedPlayerIds`)
- Fällt das Licht in R4/R5 unter **40** (Pfad `r5b_daemmerung`) oder löst eine Katakomben-Falle in R6 aus, wird **1 Spieler** im Nebenraum eingeschlossen (`trappedPlayerIds`).
- **Kein Zuschauen!** Ein eingeschlossener Spieler:
  1. stimmt weiterhin in jeder Gruppenwahl voll mit,
  2. erhält in R6 und R7 **exklusive Wand-Wahrnehmungen (`trappedInsights`)**, die das Team draußen gar nicht sehen kann (z. B. das richtige Fluch-Symbol an der Innenseite der Tür!),
  3. hat in R7 eine **eigene exklusive Aktion**: *„Von innen gegen den Riegel stemmen (eigener Fluchtversuch)“* — kostet nur 5 Kerzenlicht und befreit ihn gemeinsam mit der Gruppe (oder sogar allein, falls das Team weiterrennt und genug Siegel liegen!).

### D. Gemeinsame knappe Ressourcen & Siegel-Erreichbarkeits-Garantie
- **Kerzenlicht (`licht`, 0–100, Start `80`, Budget −20…+15/Runde):** Sichtbar als echter Fortschrittsbalken + Uhrzeit (`23:10` → `00:00`).
- **Bann-Siegel (`siegel`, 0–6, Start `0`, Budget −1…+2/Runde):** Sichtbar als 6 Siegel-Marken.
- **Erreichbarkeits-Nachweis (`siegel >= 3` auf JEDEM Pfad möglich):**
  - R1: bis +1 Siegel · R2: +1 Siegel (über Raumfund) · R3: **+2** (Rätsel richtig) oder **+1** (Nachprüfen mit Licht) · R4: +1 (über 3-Raum-Erkundung) · R5: **+2** (3-Raum-Rätsel richtig) oder **+1** (Nachprüfen mit Licht) · R6: +1 (Haustor oder Katakomben) · R7: +1 (Riegel oder Altar) · R8: +1 (Finaler Kraftakt).
  - Selbst auf dem härtesten Unglückspfad (Spiegel kaputt + Dämmerung + Katakomben + Rettung) bleiben **mindestens 6 mögliche Siegel-Punkte** erreichbar — `siegel >= 3` (Flucht) ist immer machbar, `siegel >= 5` (Fluch brechen) belohnt starkes Zusammenspiel!

---

## 4. Rollen: 4–8 Reine Co-Op-Spezialisten (KEIN Verräter!)

Entsprechend der Betreiber-Freigabe (*„Nein, reines Co-Op“*) sind **alle 8 Rollen Team-Rollen (`allegiance: "team"`)** — Rolle 6 ist die neue **Botanikerin**:

| # | Rolle (`id`) | Team | Ab Sp. | Fachgebiet / Raum-Bonus | Persönliches Team-Ziel (Bonus +25 Pkt.) |
|---|---|---|---|---|---|
| 1 | **Die Laternen-Trägerin** (`lantern_keeper`) | Team | **4** | Hütet das Feuer: in R1/R6 +5 extra Kerzenlicht bei ruhigem Vorgehen. | Alle entkommen mit mindestens **25 Kerzenlicht** übrig. |
| 2 | **Der Kartograf** (`cartographer`) | Team | **4** | Kennt den Grundriss: sieht in R2 & R4 eine Warnung vor dem riskantesten Raum. | Mindestens **3 Siegel** sichern und das Haus verlassen. |
| 3 | **Die Archivarin** (`archivist`) | Team | **4** | Entziffert alte Schriften: erhält in Bibliothek & Hauskapelle ein Zusatz-Detail. | **Fluch vollständig brechen** (`siegel >= 5`). |
| 4 | **Der Schlosser** (`locksmith`) | Team | **4** | Öffnet klemmende Riegel: spart in R7 bei der Befreiung Eingeschlossener 5 Kerzenlicht. | **Niemand bleibt zurück** (`trappedCount === 0`). |
| 5 | **Die Fotografin** (`photographer`) | Team | **5** | Blitzlicht vertreibt Dunkelheit: schützt in R3/R5 bei dunklem Westflügel vor Extra-Lichtverlust. | Das Haus mit mindestens **4 Siegeln** verlassen. |
| 6 | **Die Botanikerin** (`botanist`) *(neu!)* | Team | **6** | Kennt Heilkräuter & Harz im **Wintergarten & Kellergewölbe**: gewinnt dort frisches Wachs (+10 Licht-Bonus in R2/R4) und liest Pflanzen-Zeichen. | Im Wintergarten oder Kellergewölbe helfen und mit **licht >= 20** entkommen. |
| 7 | **Der Sanitäter** (`medic`) | Team | **7** | Hält die Nerven ruhig: reduziert Lichtverlust bei Schrecks & Fallen in Akt II/III. | Alle Gefährten gemeinsam aus der Villa bringen (`trappedCount === 0`). |
| 8 | **Die Akustikerin** (`acoustician`) | Team | **8** | Hört Echos durch die Wände: bekommt in R2 & R4 ein kurzes **Audio-Fragment aus einem Nachbarraum** — hilft extrem bei unbesuchten Räumen! | Mindestens 1 Hinweis im Notizbuch teilen und entkommen. |

---

## 5. Graph-Skizze: 8 Runden (23:10 → 00:00), 14 Knoten, 2 Final-Knoten

**Knoten pro Runde:** `[1, 1, 2, 1, 2, 2, 3, 2]` (**Gesetz 1:** `totalRounds: 8`, Akt I = R1–2, Akt II = R3–5, Akt III = R6–8 — vom Betreiber ausdrücklich freigegeben).

```mermaid
flowchart TD
    R1["R1 (23:10): Das zugeschlagene Haustor"]
    R2["R2 (23:18): Erdgeschoss — Aufteilen (room_split: Spiegelsaal / Bibliothek / Wintergarten)"]
    R3A["R3a (23:26): Erstes Riegel-Rätsel (Spiegel intakt)"]
    R3B["R3b (23:26): Zersprungener Spiegel — Westflügel dunkel!"]
    R4["R4 (23:34): Turm, Kapelle & Keller — Aufteilen (room_split: Glockenturm / Hauskapelle / Kellergewölbe)"]
    R5A["R5a (23:41): Das 3-Raum-Standuhr-Schloss (Licht >= 40)"]
    R5B["R5b (23:41): Dämmerung im Treppenhaus — Eine Tür fällt zu! (Licht < 40 -> 1 Spieler trapped)"]
    R6A["R6a (23:48): Fluchtroute 1 — Die drei Riegel am Haustor"]
    R6B["R6b (23:48): Fluchtroute 2 — Der Katakomben-Ausgang im Kellergewölbe"]
    R7A["R7a (23:54): Vollzählig vor dem letzten Riegel"]
    R7B["R7b (23:54): Rettungs-Dilemma — Gefährte eingeschlossen! (inkl. Eigenaktion Eingeschlossener)"]
    R7C["R7c (23:54): Der Fluch-Altar am Kamin (>= 4 Siegel & alle frei)"]
    R8A["R8a (23:59): Letzter Sprint in den Regen (Ausgang)"]
    R8B["R8b (23:59): Mitternachts-Bann am Kamin (Fluch brechen)"]
    END(["EVALUATE_ENDING (4 Flucht-Enden + Raum-Bilanz)"])

    R1 --> R2
    R2 -->|"Spiegel intakt"| R3A
    R2 -->|"Spiegel zerbrochen"| R3B
    R3A --> R4
    R3B --> R4
    R4 -->|"Licht >= 40"| R5A
    R4 -->|"Licht < 40"| R5B
    R5A -->|"Haustor-Route"| R6A
    R5A -->|"Katakomben-Route"| R6B
    R5B -->|"Eingeschlossenen im Keller suchen"| R6B
    R5B -->|"Erst Riegel am Tor drücken"| R6A
    R6A -->|"Alle frei & >= 4 Siegel"| R7C
    R6A -->|"Alle frei"| R7A
    R6A -->|"Jemand eingeschlossen"| R7B
    R6B -->|"Jemand eingeschlossen"| R7B
    R6B -->|"Alle frei"| R7A
    R7A --> R8A
    R7B --> R8A
    R7C -->|"Bann vollenden"| R8B
    R7C -->|"Sicher raus"| R8A
    R8A --> END
    R8B --> END
```

### Geplante räumliche Rückbezüge
1. **R2 → R3 & R4:** Zerbricht in R2 der Spiegel im *Spiegelsaal*, meldet R3b sofort den Ausfall (`westfluegel_dunkel`), und der *Glockenturm* in R4 kostet spürbar mehr Kerzenlicht!
2. **R2 → R3:** Waren Spieler in *Bibliothek* + *Wintergarten*, löst die Gruppe das 2-Raum-Rätsel mit +2 Siegeln; blieb ein Raum leer, erscheint die Licht-Ausweg-Option.
3. **R4 → R5:** Waren Spieler in *Glockenturm*, *Hauskapelle* und *Kellergewölbe*, setzen sie in R5 das **3-Raum-Rätsel** zusammen; fällt das Licht < 40, schlägt in R5b eine Tür hinter einem Spieler zu (`trapped`).
4. **R5 → R6:** Wahl zwischen **Haustor** (`r6a`) und **Katakomben-Ausgang** (`r6b`).
5. **R6 → R7:** Verzweigung in 3 völlig unterschiedliche Krisen: *Vollzählig* (`r7a`), *Rettungs-Dilemma mit aktiver Aktion des Eingeschlossenen* (`r7b`), oder *Fluch-Altar* (`r7c`).
6. **R8 → Finale:** Die **Raum-Bilanz** benennt konkret, welche Raumwahl, welches gelöste Rätsel und welche Rettung das Ende entschieden haben.

---

## 6. Enden (feste Priorität von oben nach unten, inkl. `fallback`)

| Priorität | Ende (`id`) | Exakte Bedingung | Ergebnis |
|---|---|---|---|
| **1** | **Der Fluch ist gebrochen — alle frei!** (`fluch_gebrochen`) | `siegel >= 5`, `licht > 0`, `trappedCount === 0` UND Flag `bann_gesprochen` (über R8b). | **Triumph!** (+90 Punkte alle) |
| **2** | **Knapp entkommen!** (`knapp_entkommen`) | `siegel >= 3`, `licht > 0`, `trappedCount === 0`. | **Alle gerettet!** (+65 Punkte alle) |
| **3** | **Einige bleiben zurück** (`teilflucht`) | `siegel >= 3`, `licht > 0`, `trappedCount >= 1`. | **Teilflucht:** Entkommene (+50 Pkt.) & Zurückgebliebene (+20 Pkt.) werden namentlich genannt! |
| **4 (Fallback)** | **Das Haus behält alle** (`haus_behaelt_alle`) | **Bedingungsloses Fallback** (greift bei `licht <= 0` ODER `siegel < 3` um Mitternacht). | **Die Villa versiegelt sich** (+15 Ehrenpunkte alle). |

---

## 7. Tempo-Plan & Textlängen (Apple 1.4.3 & Handy-Lesbarkeit)

- **Textlängen (streng geprüft durch `strictText: true`):**
  - `publicNarrative`: **50–90 Wörter**
  - `resolutionText`: **28–65 Wörter**
  - `secretText` (Raum-Beobachtung / Wand-Hinweis): **15–45 Wörter**
- **Gesamtdauer:** ~22–28 Min (8 gehetzte Runden von 23:10 bis 00:00 Uhr).
- **Apple 1.4.3:** Jeder Team-Hook verlangt max. 1 Schluck (Wasser zählt genauso), erlaubt immer Joker **und** eine gleichwertige kooperative Alternative (z. B. *„5 Sekunden still die Hand ruhig halten“* oder *„Laut deinen nächsten Raum ansagen“*). Klassische Grusel-Atmosphäre ohne drastische Gewalt oder sexuelle Inhalte.

---

## 8. Beispiel-Transkript (Runde 1–3, 4 Spieler)

> **Runde 1 (23:10) — „Das zugeschlagene Haustor“**
> *Öffentlich (58 Wörter):* „Mit lautem Donner schlägt das Eichentor von Villa Rabenhorst zu. Die Standuhr zeigt 23:10 Uhr — um Mitternacht versiegelt sich das Haus. Ihr teilt euch 80 Kerzenlicht und müsst drei Eisenriegel knacken. Allein schafft ihr nicht alle Räume: Teilt euch klug auf, merkt euch jeden Fund und lasst die Flammen nicht erlöschen!“
>
> **Runde 2 (23:18) — „Erdgeschoss — Aufteilen“ *(room_split)***
> - **Am Tisch:** Anna (*Archivarin*) geht in die **Bibliothek**, Ben (*Laternen-Träger*) in den **Wintergarten**, Clara (*Kartograf*) & David (*Schlosser*) in den **Spiegelsaal**.
> - **Raum-exklusive Funde (strikt privat je Raum!):**
>   - Nur **Anna** liest: *„Bibliothek: Nur Bronze oder Silber öffnet Riegel 1 — niemals Eisen.“*
>   - Nur **Ben** liest: *„Wintergarten: Trockene Kerzen (+10 Licht)! Und an der Scheibe steht: Kein Silber! Drehe links beim Kältehauch.“*
>   - Nur **Clara & David** lesen: *„Spiegelsaal: Der große Spiegel zittert, aber ihr sichert den Rahmen ruhig — kein Glas bricht!“*
>
> **Runde 3 (23:26) — „Erstes Riegel-Rätsel“**
> - Am Riegel stehen 4 Kombinationen: *Bronze · Links*, *Silber · Links*, *Bronze · Rechts*, *Eisen · Links*.
> - Anna sagt: *„Bronze oder Silber, kein Eisen!“* Ben ruft: *„Kein Silber und nach links — also Bronze · Links!“* Alle klicken gemeinsam **Bronze · Links** → **Riegel 1 springt auf (`siegel +2`)**!

---

## 9. Konkreter Engine-Bedarf für `haunted_manor_v3`

1. **Gesetz 1 konfigurierbar (`story.totalRounds`, Standard `10`, zulässig `8–10`):**
   - `haunted_manor_v3` nutzt `totalRounds: 8` (Akt I = R1–2, Akt II = R3–5, Akt III = R6–8). Express & Königshof bleiben 10 Runden.
2. **Interaktionsmodus `room_split` (Raumkarte & raum-exklusive Wahrnehmung):**
   - Spieler wählen Räume (`choices` mit `roomId`, `roomDescription`, `riskHint`, `roomInsight`, `roomClueId`, `lightDelta`, `sealDelta`).
   - `resolveNode` speichert `playerLocations[playerId] = roomId`, vergibt `roomInsight`/`roomClueId` **strikt nur an Spieler in diesem Raum**, setzt `room_visited_<id>` / `room_empty_<id>` Flags und protokolliert die Raum-Bilanz.
3. **Sichtbare Survival-Ressourcen & Eingeschlossene Spieler:**
   - Gesetz 3 erweitert um `licht` (`0–100`, Budget −20…+15/Runde) und `siegel` (`0–6`, Budget −1…+2/Runde).
   - `mechanics.visibleResources: ["licht", "siegel"]` liefert echte Ressourcenwerte + `clockTime` pro Knoten an den Client (Express bleibt 100 % unverändert mit `variables: {}`).
   - `trappedPlayerIds` + `trappedInsights` + `onlyForTrapped` / `escapeSelf` für aktive Eingeschlossene.
4. **Client (`StoryGameShell.tsx` & `StoryNotebookModal.tsx`):**
   - Zeigt bei `mode: "escape"` Kerzenlicht-Balken, Siegel-Marken, Uhrzeit (`23:18 Uhr`), interaktive **Raumkarte** (wer ist wo + Eingeschlossen-Hinweis) und Notizbuch-Tab **„Raumkarte“**; blendet Express- und Königshof-Elemente aus.
