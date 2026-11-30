# Story-Konzept: Escape the Haunted Manor (v3)

**Status:** Entwurf zur Freigabe (Schritt 6 aus `docs/AUFTRAG_STORY_TIEFE.md`)
**Ziel-Datei:** `api/src/games/stories/haunted_manor_v3.json` (ID: `haunted_manor_v3`)
**Spielerzahl:** 4–8 Spieler · **Zieldauer:** 30–40 Minuten · **Format:** `graph` (Story-Engine v3, keine Engine-Änderung nötig)

---

## 1. Prämisse & Schauplatz

**Mitternacht auf Villa Rabenhorst.** Eure Expeditionsgruppe sucht im Gewittersturm Schutz in dem verlassenen Herrenhaus — da schlagen die schweren Flügeltüren wie von selbst ins Schloss! Blaue Flammen flackern im Kamin, und eine eisige Präsenz erwacht in den Gemäuern.

Doch der Hausgeist greift nicht nur von außen an: **Eine Person aus eurer Gruppe wurde heimlich vom Spuk übernommen** und sabotiert still das Bann-Ritual. Bis die Turmuhr zwölf schlägt, müsst ihr die Villa unter Kontrolle halten, drei harte Spuk-Spuren im Notizbuch kombinieren und beim finalen Exorzismus genau die besessene Person enttarnen.

*(Gruselspiel-/Mystery-Ton im Stil klassischer Geisterhaus-Geschichten — keine drastische Gewalt, Apple-1.4.3-konform.)*

### Villa-Aufbau (5 Schauplätze)

```
[Eingangshalle] — [Spiegelsaal] — [Alte Bibliothek] — [Verwildertes Gewächshaus] — [Katakomben & Ritualkammer]
```

### 5 Nebenfiguren / Erscheinungen (NPCs) mit Geheimnissen

| NPC / Spur | Ort | Rolle in der Villa | Geheimes Wissen / Geheimnis |
|---|---|---|---|
| **Echo von Haushälterin Greiner** | Eingangshalle | Flüsternde Erscheinung am Treppenaufgang. | Sperrte das Haus einst ab, um den Fluch einzuschließen; weiß, aus welchem **Flügel** (`Ostflügel` vs. `Westflügel`) die Kältewelle kam. |
| **Gärtner Jakobs Tagebuch** | Gewächshaus | Vergilbte Seiten unter dem Glasbeet. | Vergrub die Bann-Reliquie im Gewächshaus und notierte, welches **Licht** (`Laterne` vs. `Taschenlampe`) vom Schatten gestört wurde. |
| **Dr. Albrechts Grammophon** | Alte Bibliothek | Knisternde Wachswalzen-Aufnahme. | Enthüllt das wahre Fluch-Motiv und welches **Schutz-Utensil** (`Salzbeutel` vs. `Silberkreuz`) die besessene Person nicht berühren kann. |
| **Der stumme Spiegel-Butler** | Spiegelsaal | Schatten im hohen Wandspiegel. | Zeigt nur den Mutigen das verzerrte Spiegelbild des Besessenen — wenn niemand den Spiegel zerschlägt. |
| **Clara von Rabenhorsts Brief** | Katakomben | Versteckt hinter einem losen Ziegel. | Warnt vor gefälschten Bann-Runen und bestätigt die wahre Schwachstelle des Spuks. |

---

## 2. Wiederspielbarkeit: 3 Spuk-Varianten & Expeditions-Matrix

### Ebene A: 3 Spuk-Varianten (`caseVariants`)

| | Variante A: **Der Spiegel-Pakt** | Variante B: **Die Mitternachts-Glocke** | Variante C: **Das versiegelte Gewächshaus** |
|---|---|---|---|
| **ID** | `spiegel_pakt` | `mitternachts_glocke` | `versiegeltes_gewaechshaus` |
| **Ursprung / Motiv** | Ein gebrochenes Erbversprechen band einen unruhigen Geist an den Spiegelsaal. | Ein abgebrochenes Ritual im Glockenturm weckte den Schatten des Hauses. | Eine seltene Nachtblume aus den Katakomben brach das alte Schutzsiegel. |
| **Spuk-Manifestation** | **Eisiger Kältehauch & beschlagene Spiegel** (Frostspuren an Türgriffen). | **Dreizehn dumpfe Glockenschläge & flackernde Lichter** (Schwingungen im Gebälk). | **Wispernde Schatten & verdorrte Ranken** (Modergeruch im Korridor). |
| **Bann-Reliquie** | **Der silberne Handspiegel** aus dem Obergeschoss. | **Der geweihte Bronze-Klöppel** aus dem Turm. | **Die leuchtende Bernstein-Phiole** aus dem Gewächshaus. |
| **Schlüssel-Orte** | Spiegelsaal & Bibliothek. | Eingangshalle & Katakomben. | Gewächshaus & Spiegelsaal. |

### Ebene B: Die Expeditions-Matrix (`manifestTraits`)

Jeder Spieler trägt 3 öffentliche Expeditions-Merkmale (2³ = 8 eindeutige Kombinationen; stets teilen exakt 3 Unschuldige je 2 Merkmale mit dem Besessenen):

1. **Flügel (`fluegel`):** `Ostflügel` vs. `Westflügel` (erster Suchbereich bei Ankunft)
2. **Licht (`licht`):** `Laterne` vs. `Taschenlampe`
3. **Schutz (`talisman`):** `Salzbeutel` vs. `Silberkreuz`

---

## 3. Hinweis-Netz & Notizbuch

Alle 11 Hinweise liegen privat im Notizbuch und können 1× pro Runde privat gezeigt werden (`share_clue`):

| ID | Säule / Typ | Empfänger & Zeitpunkt | Inhalt |
|---|---|---|---|
| `clue_curse_origin` | Kontext (Fluch & Reliquie) | **Der Gelehrte** (Start) | Enthüllt Spuk-Variante (`{{case:weapon}}`) & nötige Bann-Reliquie (`{{case:evidenceObject}}`). |
| `clue_wing_aura` | **Säule 1: Flügel** | **Das Medium** (Start) | Kalte Geister-Aura zog direkt aus dem **`{{case:killer_fluegel}}`** in die Halle. |
| `clue_light_flicker` | **Säule 2: Licht** | **Der Exorzist** (Start) | Beim Spuk-Ausbruch flackerte ausgerechnet eine **`{{case:killer_licht}}`** unnatürlich violett. |
| `clue_talisman_burn` | **Säule 3: Schutz** | **Das Medium** (R2-Séance) oder Nervenprobe | Der Geist scheut ein Schutz-Utensil — am Türrahmen klebt Asche von einem **`{{case:killer_talisman}}`**. |
| `clue_fake_possessed` | **Trugbild (Besessener)** | **Der Besessene** (Start / R2) | Gefälschte Spuk-Spur: deutet auf **`{{casePrivate:decoy_licht}}`** (`isFake: true`, strikt serverseitig). |
| `clue_grammophon` | Kontext (Motiv) | Nervenprobe R2 / R4 | Dr. Albrechts Aufnahme nennt den Ursprung des Fluchs (`{{case:motiveShort}}`). |
| `clue_wing_confirm` | **Säule 1 (Bestätigung)** | **Schlosswächter** (ab 5 Sp.) oder **Medium** in R5 | Haushälterin Greiners Echo zeigt klar Richtung **`{{case:killer_fluegel}}`**. |
| `clue_light_confirm` | **Säule 2 (Bestätigung)** | R4/R5 (Gewächshaus / Bibliothek) | Gärtner Jakobs Notiz bestätigt eine manipulierte **`{{case:killer_licht}}`**. |
| `clue_talisman_confirm` | **Säule 3 (Bestätigung)** | **Archäologin** (ab 8 Sp.) oder R6 (Katakomben) | Claras Brief bestätigt, dass der Besessene einen **`{{case:killer_talisman}}`** trägt. |
| `clue_fake_cultist` | **2. Trugbild (Flüsterer)** | **Schatten-Flüsterer** (ab 6 Sp., R7) | Falsche Rune: deutet auf **`{{casePrivate:decoy_talisman}}`** (`isFake: true`). |
| `clue_camera_tape` | Kontext / Beweis | **Dokumentarfilmer** (ab 7 Sp., Start + R8) | Auf der Tonspur ist das Fluch-Motiv + **`{{case:killer_talisman}}`** zu erkennen. |

---

## 4. Rollen (4–8 Spieler)

| # | Rolle (`id`) | Team | Ab Spielern | Geheimes Ziel | Startwissen | Sonderfähigkeit (eigene Szene) |
|---|---|---|---|---|---|---|
| 1 | **Der Besessene** (`possessed`) | Verräter | **4** | Unentdeckt bleiben oder Haus-Panik ≥ 85 auslösen (`endingNotAllegiance: "town"`). | Spuk-Variante + Trugbild `clue_fake_possessed`. | **R2 & R6:** Spiegel zerschlagen / Trugbild legen / Bann-Kreis heimlich unterbrechen. |
| 2 | **Das Medium** (`medium`) | Team | **4** | Besessenen mit ≥ 5 Hinweisen bannen. | Start-Spur **Säule 1 (Flügel)**. | **R2:** Kontrollierte Séance → sichert **Säule 3 (Schutz)** und beruhigt die Halle. |
| 3 | **Der Gelehrte** (`scholar`) | Team | **4** | Besessenen bannen UND Spuk-Panik < 60 halten. | Start-Hinweis **Fluch & Reliquie**. | **R5:** Bann-Texte entziffern → sichert verifizierte Bestätigung. |
| 4 | **Der Exorzist** (`exorcist`) | Team | **4** | Nie im Kreis als Besessener verdächtigt werden (`neverSuspected: true`). | Start-Spur **Säule 2 (Licht)** (starker Spuk-Magnet!). | **R4:** Raum weihen (senkt Panik + sichert Licht-Bestätigung) oder Reliquie verbergen. |
| 5 | **Der Schlosswächter** (`warden`) | Team | **5** | Ordnung halten (Panik < 70) und Villa befreien. | Bestätigung **Säule 1 (Flügel)**. | **R5:** Geheimgang öffnen → findet Bann-Reliquie (`hinweise +1`). |
| 6 | **Der Schatten-Flüsterer** (`cultist`) | Verräter | **6** | `{{rolePlayer:possessed}}` decken (`endingNotAllegiance: "town"`). | Kennt den Besessenen + Spuk-Variante. | **R7:** Alle Kerzen im Gang löschen + 2. Trugbild streuen (`lichter_geloescht`). |
| 7 | **Der Dokumentarfilmer** (`cameraman`) | Neutral | **7** | Aufnahme in R8 durchziehen + ≥ 5 Hinweise. | Tonspur (`clue_camera_tape`). | **R8:** Scheinwerfer-Enthüllung im Spiegelsaal (`aufnahme_gesichert`). |
| 8 | **Die Archäologin** (`archaeologist`) | Team | **8** | Überstehen, ohne das Siegel in den Katakomben zu brechen. | Fund in den Katakomben (**Säule 3**). | **R6:** Geheime Wandnische prüfen → sichert Schutz-Spur. |

**Bei 4 Spielern:** Exakt das Kern-Quartett (*Besessener, Medium, Gelehrter, Exorzist*). Alle 3 Spur-Säulen sind direkt auf die 3 unschuldigen Rollen verteilt.

---

## 5. Graph-Skizze: 10 Runden, 16 Knoten, 6 Rückbezüge

```mermaid
flowchart TD
    R1["R1: Die verriegelte Eingangshalle"]
    R2A["R2a: Séance am Kamin"]
    R2B["R2b: Scherben im Spiegelsaal"]
    R3["R3: Erste Aura-Prüfung (Vote)"]
    R4A["R4a: Das verwilderte Gewächshaus"]
    R4B["R4b: Schatten im Spiegelsaal"]
    R5A["R5a: Dr. Albrechts Bibliothek"]
    R5B["R5b: Der Geheimgang im Keller"]
    R6A["R6a: Claras Tagebuch"]
    R6B["R6b: Finsternis in den Katakomben"]
    R7["R7: Der Schutzkreis wankt"]
    R8A["R8a: Vorbereitung des Bann-Rituals"]
    R8B["R8b: Der Hausgeist bricht los"]
    R9A["R9a: Letzte Reliquien-Prüfung"]
    R9B["R9b: Das Haustor friert zu"]
    R10["R10: Der finale Exorzismus (Vote)"]
    END(["EVALUATE_ENDING (5 Enden)"])

    R1 -->|"Schutzkreis ziehen"| R2A
    R1 -->|"In Panik flüchten"| R2B
    R2A --> R3
    R2B --> R3
    R3 -->|"Besessener im Visier"| R4A
    R3 -->|"Falscher Verdacht / Patt"| R4B
    R4A --> R5A
    R4A --> R5B
    R4B --> R5A
    R4B --> R5B
    R5A --> R6A
    R5A --> R6B
    R5B --> R6A
    R5B --> R6B
    R6A --> R7
    R6B --> R7
    R7 -->|"Stabil"| R8A
    R7 -->|"Lichter aus / Panik ≥ 65"| R8B
    R8A --> R9A
    R8A --> R9B
    R8B --> R9A
    R8B --> R9B
    R9A --> R10
    R9B --> R10
    R10 --> END
```

**6 Rückbezüge:** (1) R1 Schutzkreis vs. Flucht → Bibliothek-Grammophon kooperiert/stört in R5 · (2) R2 Trugbild / zerschlagener Spiegel → Widerspruch platzt in R6 · (3) R3 Falsche Aura-Verdächtigung → Spiegel-Butler hilft dem Unschuldigen in R4 & Konfrontation in R7 · (4) R4 Raum geweiht vs. Reliquie versteckt → Wirkung in R5 · (5) R4 Geheimer Schutz-Pakt (`secret_pact`) → Insider-Spur in R6 · (6) R6 Unterbrochener Bannkreis & R7 Gelöschte Kerzen → kippt Akt III in `r8_geist_bricht_los`.

---

## 6. Die 5 Enden

1. **`haus_uebernimmt`** (`panik >= 85`, `none`): Die Spuk-Panik sprengt den letzten Schutzkreis — die Villa versiegelt sich im Sturm, und `{{traitor}}` verschwindet im Schatten.
2. **`bann_vollendet`** (`suspectRole: "possessed"` & `hinweise >= 5`, `town`): Vollständiger Exorzismus! Die Reliquie leuchtet auf, der Spuk weicht, die Flügeltüren springen auf!
3. **`knappe_flucht`** (`suspectAllegiance: "traitor"`, `town`): Richtige Person gebannt, aber mit schwacher Reliquien-Spur — ihr entkommt knapp in den Regen.
4. **`falscher_exorzismus`** (`suspectAllegiance: "town"`, `traitor`): Das Ritual trifft einen Unschuldigen — der Besessene übernimmt das Herrenhaus!
5. **`mitternacht_verstrichen`** *(Fallback, `traitor`)*: Die Turmuhr schlägt zwölf ohne klare Mehrheit — der Schlüssel verschwindet mit dem Besessenen.

---

## 7. Tempo-Plan & Beispiel-Transkript (Runde 1–3)

- **Tempo:** ~35 Min (R1–2 120 s, R3 180 s, R4–9 150 s, R10 210 s; alle Hooks mit gleichwertiger Apple-1.4.3-Alternative).
- **Kurz-Transkript (4 Spieler: Anna = Medium, Ben = Besessener, Clara = Gelehrter, David = Exorzist; Variante A Spiegel-Pakt):**
  - **R1:** Flügeltüren schlagen zu, Frost überzieht die Klinken. Anna spürt die Aura aus dem *Westflügel*, Clara liest *„Spiegel-Pakt / silberner Handspiegel“*, David hat *„Laterne“* im Notizbuch. Die Gruppe zieht ruhig den Schutzkreis (`schutzkreis_aktiv`) → R2a.
  - **R2 (`r2_seance`):** Anna führt heimlich die Séance durch und sichert *„Salzbeutel-Asche“*. Ben (Besessener) sabotiert still den Rand des Kreises (`trugbild_gestreut`).
  - **R3 (`r3_aura_pruefung`):** Anna teilt *„Salzbeutel“* mit David; David vergleicht mit *„Laterne“* und fragt Anna nach dem Flügel → zusammen mit den 4 Bordkarten bleibt nur noch Ben! Ben zeigt Clara sein falsches *„Taschenlampen“*-Trugbild — jetzt muss die Gruppe klären, ob David oder Ben die Wahrheit sagt!
