# Story-Konzept: Der Verrat am Königshof (v3)

**Status:** Entwurf zur Freigabe (Schritt 6 aus `docs/AUFTRAG_STORY_TIEFE.md`)
**Ziel-Datei:** `api/src/games/stories/court_treason_v3.json` (ID: `court_treason_v3`)
**Spielerzahl:** 4–8 Spieler · **Zieldauer:** 30–40 Minuten · **Format:** `graph` (Story-Engine v3, keine Engine-Änderung nötig)

---

## 1. Prämisse & Schauplatz

**Winter-Bankett auf Burg Rabenstein.** Während die Hohen Häuser am langen Eichentisch auf den Frieden anstoßen, greift **König Aldric** plötzlich nach seiner Kehle und sinkt leblos vom Thron. Der goldene Kelch rollt scheppernd über die kalten Steinfliesen.

Die Palastgarde lässt das schwere Fallgitter herunter: Niemand verlässt die Burg, bis der Verräter vor dem Kronrat überführt ist. Zwischen Fackelschein, alten Fehden und versteckten Schuldbriefen sitzt der Attentäter mitten unter euch — und fast jedes Haus am Tisch hat ein eigenes Geheimnis zu verbergen.

### Burg-Aufbau (5 Schauplätze)

```
[Thronsaal (Tatort)] — [Weinkeller] — [Alchemie-Turm] — [Archiv & Schatzkammer] — [Burgtor & Zinnen]
```

### 5 Nebenfiguren (NPCs) mit Geheimnissen

| NPC | Position | Rolle bei Hof | Geheimes Wissen / Geheimnis |
|---|---|---|---|
| **Hauptmann Garret** | Palastwache (Burgtor) | Streng, pflichtbewusst, unter Druck. | Ließ vor dem Bankett heimlich einen Boten durchs Nordtor; sah, von welcher **Tafel-Seite** (`Nordtafel` vs. `Südtafel`) der Giftmischer aufstand. |
| **Küchenmeisterin Martha** | Burgküche & Weinkeller | Resolut, schützt ihre Mägde. | Mischte aus Angst vor einer Strafe harmloses Schlafkraut in den Becher der Wache — beobachtete dabei aber, welcher **Haus-Bund** (`Adler-Bund` vs. `Löwen-Bund`) am Weinfass hantierte. |
| **Kanzler Oswin** | Archiv & Schatzkammer | Berechnend, kennt jede Schuld. | Führt geheime Schuldbücher über alle Häuser; kennt das wahre **Motiv** und sah, wer heimlich den versiegelten Brief stahl. |
| **Hofdame Isolde** | Empore im Thronsaal | Scharfzüngig, stets bestens informiert. | Belauschte kurz vor dem Trinkspruch eine Absprache hinter den Wandteppichen und erkannte den **Siegelring** (`Goldring` vs. `Silberring`) des Verräters. |
| **Bruder Anselm** | Burgkapelle & Alchemie-Turm | Ruhig, unbestechlich. | Bewahrte den geheimen Erbfolge-Vertrag in der Sakristei auf und bemerkte den Diebstahl aus der Gift-Kammer. |

---

## 2. Wiederspielbarkeit: 3 Fallvarianten & Wappen-Matrix

### Ebene A: 3 Fallvarianten (`caseVariants`)

| | Variante A: **Die Nachtschatten-Verschwörung** | Variante B: **Der Goldminen-Betrug** | Variante C: **Das geraubte Erbe** |
|---|---|---|---|
| **ID** | `nachtschatten_pakt` | `goldminen_betrug` | `geraubtes_erbe` |
| **Motiv** | Ein geheimer Friedensvertrag hätte das Haus des Verräters politisch entmachtet. | Der König wollte jahrelange Steuer-Fälschungen in den Goldminen vor dem Rat enthüllen. | Ein neues Thron-Dekret hätte das Haus des Verräters endgültig enterbt. |
| **Tatwaffe / Gift** | **Nachtschatten-Extrakt** im Gewürzwein (bläulicher Schimmer, verzögerte Wirkung). | **Schlangengift am Kelchrand** (süßlich-scharfer Geruch, erst beim Trinkspruch aufgetragen). | **Alchemisten-Asche** im Gewürzbeutel (metallischer Geschmack, aus dem Turm gestohlen). |
| **Tatzeitpunkt** | **10 Minuten vor dem Trinkspruch** im Weinkeller vorbereitet. | **Unmittelbar beim Trinkspruch** am Thron aufgetragen. | **Beim Hauptgang** heimlich am Serviertisch untergemischt. |
| **Schlüssel-NPCs** | Küchenmeisterin Martha & Hofdame Isolde. | Kanzler Oswin & Hauptmann Garret. | Bruder Anselm & Küchenmeisterin Martha. |

### Ebene B: Die Wappen-Matrix (`manifestTraits`)

Jeder Spieler erhält öffentlich 3 sichtbare Hof-Merkmale (2³ = 8 eindeutige Kombinationen; stets teilen exakt 3 Unschuldige je 2 Merkmale mit dem Attentäter):

1. **Tafel (`tafel`):** `Nordtafel` vs. `Südtafel`
2. **Bund (`bund`):** `Adler-Bund` vs. `Löwen-Bund`
3. **Ring (`ring`):** `Goldring` vs. `Silberring`

---

## 3. Hinweis-Netz & Notizbuch

Alle 11 Hinweis-Karten sind privat im Notizbuch und 1× pro Runde privat einem Mitspieler zeigbar (`share_clue`):

| ID | Säule / Typ | Empfänger & Zeitpunkt | Inhalt |
|---|---|---|---|
| `clue_poison_analysis` | Kontext (Gift & Zeit) | **Hofalchemist** (Start) | Enthüllt Gift (`{{case:weapon}}`) & Zeitpunkt (`{{case:timeOfDeath}}`). |
| `clue_table_primary` | **Säule 1: Tafel** | **Großinquisitor** (Start) | Wachen-Bericht: Der Täter verließ kurz vor dem Vorfall die **`{{case:killer_tafel}}`**. |
| `clue_bund_primary` | **Säule 2: Bund** | **Mundschenk** (Start) | Am Weinfass klebte ein Wachsabdruck des **`{{case:killer_bund}}`** (Mundschenk hat Schein-Motiv!). |
| `clue_ring_primary` | **Säule 3: Ring** | **Hofalchemist** (R2-Analyse) oder Nervenprobe | Am Kelchrand ein feiner Kratzer von einem **`{{case:killer_ring}}`**. |
| `clue_fake_assassin` | **Falschspur (Attentäter)** | **Attentäter** (Start / R2) | Gefälschter Siegel-Abdruck: deutet auf **`{{casePrivate:decoy_bund}}`** (`isFake: true`, strikt serverseitig). |
| `clue_isolde_letter` | Kontext (Motiv) | Nervenprobe R2 / R4 | Isoldes gestohlener Brief nennt das wahre Motiv (`{{case:motiveShort}}`). |
| `clue_table_confirm` | **Säule 1 (Bestätigung)** | **Kronprinzessin** (ab 5 Sp.) oder **Inquisitor** in R5 | Hauptmann Garret bestätigt eindeutig die **`{{case:killer_tafel}}`**. |
| `clue_bund_confirm` | **Säule 2 (Bestätigung)** | R4/R5 (Archiv / Oswin) | Kanzler Oswins Schuldbuch belastet ein Mitglied aus dem **`{{case:killer_bund}}`**. |
| `clue_ring_confirm` | **Säule 3 (Bestätigung)** | **Marschall** (ab 8 Sp.) oder R6 (Hofdame Isolde) | Isolde sah hinter dem Wandteppich klar das Blitzen eines **`{{case:killer_ring}}`**. |
| `clue_fake_conspirator` | **2. Falschspur (Schatten-Rat)** | **Schatten-Rat** (ab 6 Sp., R7) | Gefälschte Fackel-Notiz: deutet auf **`{{casePrivate:decoy_ring}}`** (`isFake: true`). |
| `clue_jester_rumor` | Kontext / Joker-Spur | **Hofnarr** (ab 7 Sp., Start + R8) | Verspottet Kanzler Oswin und verrät Motiv + **`{{case:killer_ring}}`**. |

---

## 4. Rollen (4–8 Spieler)

| # | Rolle (`id`) | Team | Ab Spielern | Geheimes Ziel | Startwissen | Sonderfähigkeit (eigene Szene) |
|---|---|---|---|---|---|---|
| 1 | **Der Attentäter** (`assassin`) | Verräter | **4** | Unentdeckt bleiben oder Bürgerkrieg auslösen (`endingNotAllegiance: "town"`). | Fallvariante + Falschspur `clue_fake_assassin`. | **R2 & R6:** Kelchspur verwischen / Falschspur streuen / Schuldbuch-Seite verbrennen. |
| 2 | **Großinquisitor** (`inquisitor`) | Krone | **4** | Attentäter mit ≥ 5 Hinweisen überführen. | Start-Spur **Säule 1 (Tafel)**. | **R5:** Strenges Rats-Verhör mit Hauptmann Garret / Kanzler Oswin → sichert Bestätigung. |
| 3 | **Hofalchemist** (`alchemist`) | Krone | **4** | Attentäter überführen UND Unruhe/Panik < 60 halten. | Start-Hinweis **Gift & Zeitpunkt**. | **R2:** Genaue Kelch-Analyse → sichert **Säule 3 (Siegelring)**. |
| 4 | **Der Mundschenk** (`cupbearer`) | Krone | **4** | Nie im Kronrat als Hauptverdächtiger nominiert werden (`neverSuspected: true`). | Start-Spur **Säule 2 (Bund)** (riskantes Schein-Motiv!). | **R4:** Weinkeller-Protokoll offenlegen (entlastet ihn + öffnet Archiv-Spur) oder verstecken. |
| 5 | **Die Kronprinzessin** (`princess`) | Krone | **5** | Ordnung wahren (Panik < 70) und Verräter stellen. | Bestätigung **Säule 1 (Tafel)**. | **R5:** Königliches Siegel brechen → öffnet die Schatzkammer (`hinweise +1`). |
| 6 | **Der Schatten-Rat** (`conspirator`) | Verräter | **6** | `{{rolePlayer:assassin}}` decken (`endingNotAllegiance: "town"`). | Kennt Namen des Attentäters + Fallvariante. | **R7:** Sturmglocke läuten & 2. Falschspur streuen (`sturmglocke_gelaeutet`). |
| 7 | **Der Hofnarr** (`jester`) | Neutral | **7** | Spott-Enthüllung in R8 durchziehen + ≥ 5 Hinweise. | Belauschte Intrige (`clue_jester_rumor`). | **R8:** Spott-Gedicht vor dem Kronrat entlarvt Hofdame Isolde (`skandal_enthuellt`). |
| 8 | **Haus Löwenstein** (`captain`) | Krone | **8** | Überstehen, ohne dass das eigene Geheim-Depot auffliegt. | Beobachtung in der Waffenkammer (**Säule 3**). | **R6:** Geheime Waffenkammer prüfen → sichert Ring-Spur. |

**Bei 4 Spielern:** Exakt das Kern-Quartett (*Attentäter, Großinquisitor, Hofalchemist, Mundschenk*). Alle 3 Spur-Säulen liegen direkt auf den 3 unschuldigen Kernrollen; alle übrigen `onlyForRole`-Optionen blenden sich sauber aus.

---

## 5. Graph-Skizze: 10 Runden, 16 Knoten, 6 Rückbezüge

```mermaid
flowchart TD
    R1["R1: Der vergiftete Kelch"]
    R2A["R2a: Probe am Thron"]
    R2B["R2b: Aufruhr an den Toren"]
    R3["R3: Erstes Rats-Tribunal (Vote)"]
    R4A["R4a: Der dunkle Weinkeller"]
    R4B["R4b: Spaltung im Thronsaal"]
    R5A["R5a: Verhör am Burgtor (Garret)"]
    R5B["R5b: Oswins Schuldbuch"]
    R6A["R6a: Hinter den Wandteppichen"]
    R6B["R6b: Fackeln erlöschen"]
    R7["R7: Schwur vor dem Kronrat"]
    R8A["R8a: Beweise vor dem Thron"]
    R8B["R8b: Aufstand der Häuser"]
    R9A["R9a: Letzte Zeugen-Anhörung"]
    R9B["R9b: Das Fallgitter droht zu fallen"]
    R10["R10: Urteil des Schafotts (Vote)"]
    END(["EVALUATE_ENDING (5 Enden)"])

    R1 -->|"Saal abriegeln"| R2A
    R1 -->|"Tore stürmen / Tumult"| R2B
    R2A --> R3
    R2B --> R3
    R3 -->|"Verräter im Visier"| R4A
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
    R7 -->|"Geordnet"| R8A
    R7 -->|"Sturmglocke / Panik ≥ 65"| R8B
    R8A --> R9A
    R8A --> R9B
    R8B --> R9A
    R8B --> R9B
    R9A --> R10
    R9B --> R10
    R10 --> END
```

**6 Rückbezüge:** (1) R1 Saal gesichert vs. Tumult → Garret kooperiert/blockt in R5 · (2) R2 Kelch-Sabotage → Widerspruch platzt in R6 · (3) R3 Falscher Verdacht → Hofdame Isolde hilft dem Beschuldigten in R4 & Konfrontation in R7 · (4) R4 Weinkeller-Protokoll offen vs. versteckt → Kanzler Oswin entlastet/belastet Mundschenk in R5 · (5) R4 Geheimer Schwur (`secret_pact`) → Insider-Spur in R6 · (6) R6 Verbranntes Schuldbuch & R7 Sturmglocke → kippt Akt III in `r8_aufstand`.

---

## 6. Die 5 Enden

1. **`buergerkrieg`** (`panik >= 85`, `none`): Die Häuser ziehen blank, die Burg versinkt im Chaos — `{{traitor}}` verschwindet durchs Nordtor.
2. **`kronrat_triumph`** (`suspectRole: "assassin"` & `hinweise >= 5`, `town`): Wasserdicht überführt — die Krone ist gerettet!
3. **`knappes_urteil`** (`suspectAllegiance: "traitor"`, `town`): Richtiger Verdacht, aber dünne Beweise — knapper Sieg der Häuser.
4. **`fehlurteil_schafott`** (`suspectAllegiance: "town"`, `traitor`): Ein unschuldiges Haus fällt — der Attentäter lacht im Schatten.
5. **`thronraub`** *(Fallback, `traitor`)*: Uneinigkeit im Kronrat — der Verräter reißt die Macht an sich.

---

## 7. Tempo-Plan & Beispiel-Transkript (Runde 1–3)

- **Tempo:** Identisch zum Piloten (~35 Min; R1–2 120 s, R3 180 s, R4–9 150 s, R10 210 s; alle Hooks mit gleichwertiger Apple-1.4.3-Alternative).
- **Kurz-Transkript (4 Spieler: Anna = Alchemist, Ben = Attentäter, Clara = Inquisitor, David = Mundschenk; Variante A Nachtschatten):**
  - **R1:** König Aldric bricht zusammen. Anna liest im Notizbuch *„Nachtschatten-Extrakt, 10 Min vor Trinkspruch im Weinkeller vorbereitet“*. Ben (Attentäter) sieht seine Falschspur *„Löwen-Bund“* (er selbst gehört zum Adler-Bund). Gruppe riegelt den Saal ab (`saal_gesichert`) → R2a.
  - **R2 (`r2_probe_am_thron`):** Anna wählt geheim ihre Alchemisten-Analyse und sichert *„Goldring-Kratzer am Kelch“*. Ben nutzt seine Sabotage-Wahl und streut heimlich Verwirrung (`falschspur_gestreut`).
  - **R3 (`r3_erstes_tribunal`):** Anna teilt ihre Goldring-Spur mit Clara (Inquisitor), die bereits *„Nordtafel“* hat → nur noch Ben und ein Unschuldiger bleiben übrig. Ben zeigt David (Mundschenk) privat seine gefälschte *„Löwen-Bund“*-Karte — doch David besitzt die echte *„Adler-Bund“*-Karte aus dem Weinkeller und deckt Bens Lüge auf!
