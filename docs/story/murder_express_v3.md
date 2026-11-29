# Story-Konzept: Mord im Mitternachts-Express (v3)

**Status:** Entwurf zur Freigabe (Schritt 1 aus `docs/AUFTRAG_STORY_TIEFE.md`)
**Ziel-Datei (Schritt 3):** `api/src/games/stories/murder_express_v3.json` (ID: `murder_express_v3`)
**Spielerzahl:** 4–8 Spieler · **Zieldauer:** 30–40 Minuten · **Format:** `graph` (Story-Engine v3)

---

## 1. Prämisse & Schauplatz

**Winter 1928.** Der legendäre Nachtzug **Mitternachts-Express** (Wien → Prag → Paris) bleibt kurz vor Mitternacht mitten im verschneiten Hochgebirgstunnel **„Teufelsjoch“** stehen. Drei Minuten lang fällt das Licht aus. Als die Notbeleuchtung aufflackert, liegt der berüchtigte Industrielle und Erpresser **Baron Viktor von Falkenstein** tot über dem Schachtisch im Salonwagen.

Niemand kann den Zug verlassen — draußen tobt ein Schneesturm, die Grenzstation ist noch eine halbe Stunde entfernt, und die Telegraphenleitung wurde gekappt. Unter den Passagieren im Wagen ist der Mörder — und fast jeder an Bord hat ein eigenes Geheimnis, das besser im Dunkeln bliebe.

### Zug-Aufbau (5 Schauplätze)

```
[Lok & Technik] — [Post- & Gepäckwagen] — [Salonwagen (Tatort)] — [Speisewagen] — [Schlafwagen: Vorderwagen 1–4 | Hinterwagen 5–8]
```

### 5 Nebenfiguren (NPCs) mit Geheimnissen

Keiner dieser NPCs überschneidet sich mit Spielerrollen. Alle fünf reagieren auf frühere Entscheidungen der Runde:

| NPC | Position im Zug | Rolle im Krimi | Geheimes Wissen / Geheimnis |
|---|---|---|---|
| **Emil Kovacs** | Oberkellner (Speisewagen) | Bediente den Baron zuletzt; nervös, höflich. | Hat hohe Spielschulden beim Baron und transportierte heimlich ein versiegeltes Paket für ihn. Sah, wer kurz vor der Tat am Salonwagen vorbeiging — redet aber nur, wenn man ihn nicht einschüchtert. |
| **Madame Colette Moreau** | Konzertpianistin (Salonwagen) | Ex-Verlobte des Barons; kühl, scharfzüngig. | Hat die Taschenuhr des Barons heimlich an sich genommen, bevor alle den Raum betraten — sie blieb exakt zur **wahren Todeszeit** stehen. Will nicht zugeben, dass sie vor dem Schrei im Salonwagen war. |
| **Karl Brenner** | Lokführer (Lok & Technik) | Mürrisch, schweigsam, kennt jeden Schalter. | Der Stromausfall war kein technischer Defekt — jemand lenkte ihn am Sicherungskasten ab. Er hat gesehen, in welchen **Wagen-Flügel** die Person floh, fürchtet aber um seine Stelle. |
| **Fräulein Greta Lindner** | Privatsekretärin des Barons | Perfektionistisch, trägt immer eine Ledermappe bei sich. | Führt das **„Schwarze Buch“** des Barons mit Erpressungsakten über Passagiere. Heute Abend wurde eine Seite herausgerissen — sie weiß noch, aus welchem **Zustiegsbahnhof** das Opfer der Akte kam. |
| **Heinrich Voss** | Postbeamter (Post- & Gepäckwagen) | Unscheinbar, schließt den Postwagen nervös ab. | Schmuggelte im Postsack ein verbotenes Dokument über die Grenze und beobachtete deshalb unfreiwillig, wer im Gepäckwagen Beweise versteckte — samt **Mantel-Detail** der Person. |

---

## 2. Wiederspielbarkeit: Fallvarianten & Passagier-Matrix

Damit sich eine zweite oder dritte Runde **wirklich anders** anfühlt, kombiniert das Spiel beim Start **zwei zufällige Ebenen** — der 10-Runden-Graph bleibt derselbe, Texte und Hinweise nutzen Platzhalter (`{{case:...}}`).

### Ebene A: 3 Fallvarianten (Motiv + Tatwaffe + Tatablauf)

Beim Spielstart lost der Server eine von drei Varianten aus:

| | Variante A: **Das gestohlene Patent** | Variante B: **Die gefälschte Erbschaft** | Variante C: **Der Doppelagent** |
|---|---|---|---|
| **ID** | `patent_gift` | `erbschaft_schuerhaken` | `kurier_briefoeffner` |
| **Motiv** | Der Baron wollte dem Täter in Paris ein wertvolles Motoren-Patent abpressen und dessen Lebenswerk ruinieren. | Der Baron hatte Beweise, dass der Täter ein früheres Testament gefälscht hatte, und drohte mit Anzeige. | Der Baron wollte den Täter an der Grenze als Kurier geheimer Dokumente auffliegen lassen. |
| **Tatwaffe** | **Blausäure-Ampulle** im vergoldeten Tokajer-Kelch (Bittermandel-Geruch, Glassplitter unterm Tisch). | **Schwerer Messing-Schürhaken** aus dem Salonwagen-Kamin (Rußspuren, verbogene Spitze). | **Gravierter Silber-Brieföffner** des Barons (Stofffasern am Griff, im Gepäckwagen versteckt). |
| **Wahrer Tatzeitpunkt** | **23:40 Uhr** — *vor* dem Stromausfall. Der Schrei im Dunkeln war inszeniert. | **23:52 Uhr** — *mitten* im dreiminütigen Stromausfall. Die Sicherung war gezielt gezogen. | **23:46 Uhr** — am Übergang zum Gepäckwagen; der Baron wurde in den Salonwagen geschleppt. |
| **Schlüssel-NPCs** | Emil Kovacs (Tokajer-Tablett) & Greta Lindner (Patent-Akte). | Karl Brenner (Sicherungskasten) & Colette Moreau (metallisches Klirren). | Heinrich Voss (Versteck im Gepäckwagen) & Greta Lindner (zerrissenes Telegramm). |

### Ebene B: Die Passagier-Matrix (echte Deduktion statt Raten)

Wie finden Spieler über verteilte Hinweise heraus, **welcher Mitspieler** der Mörder ist, ohne dass ein einzelner Hinweis direkt den Namen verrät?

Jeder Spieler erhält beim Start automatisch eine **öffentliche Bordkarte** (für alle jederzeit im Notizbuch sichtbar) mit genau **3 binären Merkmalen** (2³ = 8 eindeutige Kombinationen — perfekt für 4–8 Spieler):

1. **Wagen-Flügel (`sektor`):** `Vorderwagen` (Abteil 1–4) vs. `Hinterwagen` (Abteil 5–8)
2. **Zustieg (`zustieg`):** `Wien` vs. `Prag`
3. **Mantel (`mantel`):** `Wollmantel` vs. `Trenchcoat`

**Verteilungsregel des Servers (mathematisch abgesichert für 4–8 Spieler):**
- Der Mörder bekommt eine zufällige Kombination, z. B. `(Vorderwagen · Wien · Wollmantel)`.
- Drei unschuldige Spieler erhalten garantiert die **drei direkten Nachbar-Kombinationen**, die jeweils **2 von 3 Merkmalen** mit dem Mörder teilen:
  - Unschuldiger 1: `(Hinterwagen · Wien · Wollmantel)`
  - Unschuldiger 2: `(Vorderwagen · Prag · Wollmantel)`
  - Unschuldiger 3: `(Vorderwagen · Wien · Trenchcoat)`
- Weitere Spieler (bei 5–8 Spielern) erhalten eindeutig verbleibende Kombinationen.

**Warum das am Tisch genial funktioniert:**
- **1 Hinweis allein** lässt die halbe Gruppe verdächtig (2–4 Personen).
- **2 Hinweise zusammen** lassen immer noch **genau 2 Verdächtige** übrig (den Mörder + 1 unschuldigen Doppelgänger).
- **Erst alle 3 echten Spur-Säulen zusammen** identifizieren den Mörder eindeutig!
- Streut der Mörder eine **Falschspur** (die exakt ein Merkmal invertiert), entsteht ein **logischer Widerspruch** im Notizbuch — die Runde muss herausfinden, wessen Hinweis echt ist und wer gelogen hat.

---

## 3. Hinweis-Netz & Notizbuch

Hinweise sind keine bloßen Zähler mehr, sondern **private Hinweis-Karten** im persönlichen **Notizbuch** jedes Spielers.

### Spielregel „Hinweis zeigen“ (Notizbuch-Mechanik)
- Jeder Spieler sieht jederzeit seine eigenen Hinweise und die öffentliche **Passagierliste** (mit den 3 Merkmalen pro Spieler).
- **1× pro Runde** darf jeder Spieler eine seiner Hinweis-Karten **privat einem anderen Spieler zeigen** („Unter vier Augen teilen“). Der Empfänger erhält die Karte ins eigene Notizbuch mit dem Vermerk *„Gezeigt von [Name] (Runde X)“*.
- **Auch gefälschte Hinweise (Falschspuren)** des Mörders/Komplizen sehen exakt wie normale Hinweis-Karten aus und können gezeigt werden! Sie tragen für den Empfänger keine Warnung — nur der Vergleich mit echten Hinweisen und der Herkunft (*„Gezeigt von …“*) entlarvt die Lüge.

### Vollständige Übersicht aller Hinweise

| ID | Spur-Säule / Typ | Wer bekommt ihn? | Wann? | Inhalt (Platzhalter aus Fallvariante & Matrix) | Beziehung / Widerspruch |
|---|---|---|---|---|---|
| `clue_forensic_time` | Kontext (Tatablauf) | **Leibarzt** (Start) | Runde 1 | Enthüllt Tatwaffe (`{{case:weapon}}`) & wahren Todeszeitpunkt (`{{case:timeOfDeath}}`). | Entlarvt Alibi-Lügen je nach Fallvariante; bestätigt/widerlegt Colette Moreaus Uhr. |
| `clue_wing_primary` | **Säule 1: Wagen** | **Detektiv** (Start) | Runde 1 | Frische Spuren / entriegelte Zwischentür: Der Täter kam aus dem **`{{case:killerWing}}`**. | Belastet alle im `killerWing` (50 % der Gruppe). Widerspricht ggf. Falschspur `fake_wing`. |
| `clue_station_primary` | **Säule 2: Zustieg** | **Erbin** (Start) | Runde 1 | Abgerissener Gepäck-Abriss am Salonwagen-Eingang: Zustieg **`{{case:killerStation}}`**. | Erbin hat ein Motiv zu schweigen, weil sie selbst dort war! |
| `clue_gear_primary` | **Säule 3: Mantel** | **Leibarzt** (R2-Aktion) ODER **Gewinner des Nerven-Checks** (R2) | Runde 2 | Am Tatort / an der Waffe hängen Fasern eines **`{{case:killerGear}}`**. | Schließt zusammen mit Säule 1 & 2 den Kreis eindeutig auf den Mörder! |
| `clue_fake_murderer` | **Falschspur (Mörder)** | **Mörder** (Start oder R2-Sabotage) | Runde 1 / 2 | Gefälschte Spur: deutet auf **`{{case:decoyStation}}`** (invertierter Zustieg) oder **`{{case:decoyWing}}`**. | **Widerspricht direkt** `clue_station_primary` bzw. `clue_wing_primary`! Belastet gezielt einen Unschuldigen. |
| `clue_npc_watch` | Kontext (Alibi) | Nerven-Check in R2 (`r2_aufruhr`) oder R4 | Runde 2 / 4 | Madame Moreaus stehengebliebene Taschenuhr bestätigt exakt `{{case:timeOfDeath}}`. | Bestätigt den Leibarzt-Befund öffentlich glaubwürdig. |
| `clue_wing_confirm` | **Säule 1 (Bestätigung)** | **Schaffner** (Start ab 5 Sp.) ODER **Detektiv** in R5 (`r5_lokfuehrer`) | Runde 1 / 5 | Lokführer Karl Brenner sah die fliehende Person Richtung **`{{case:killerWing}}`** verschwinden. | Zweite unabhängige Quelle für Säule 1 — entlarvt eine gefälschte Wagen-Spur! |
| `clue_station_confirm` | **Säule 2 (Bestätigung)** | **Alle Wähler / Erbin** in R4/R5 (`r5_schwarzes_buch`) bei `testament_offen` | Runde 4 / 5 | Greta Lindner bestätigt: Die herausgerissene Akte im Schwarzen Buch betraf einen Gast aus **`{{case:killerStation}}`** (Motiv: `{{case:motiveShort}}`). | Zweite unabhängige Quelle für Säule 2 — entlastet die Erbin und entlarvt eine gefälschte Zustiegs-Spur! |
| `clue_gear_confirm` | **Säule 3 (Bestätigung)** | **Schmuggler** (Start ab 8 Sp.) ODER R6 (`r6_konfrontation_greta` / `r6_sabotage_strom`) | Runde 1 / 6 | Postbeamter Heinrich Voss sah jemanden im **`{{case:killerGear}}`** die Tatwaffe verstecken. | Zweite unabhängige Quelle für Säule 3 — sichert Lösbarkeit selbst wenn R2 sabotiert wurde! |
| `clue_fake_accomplice` | **2. Falschspur (Komplize)** | **Komplize** (ab 6 Sp., R7-Sabotage) | Runde 7 | Gefälschte Notiz: deutet auf **`{{case:decoyGear}}`** (invertierter Mantel). | Erzeugt im Endspurt bei 6–8 Spielern noch einmal maximalen Zweifel. |
| `clue_reporter_scoop` | Kontext / Joker-Spur | **Reporterin** (ab 7 Sp., Start + R8-Aktion) | Runde 1 / 8 | Enthüllt das wahre Motiv (`{{case:motiveShort}}`) und verifiziert eine noch offene Spur-Säule. | Gibt der neutralen Reporterin echtes Druckmittel im Finale. |

**Lösbarkeits-Garantie:** Selbst im schlimmsten Fall (4 Spieler + Mörder sabotiert in R2 und R6) existieren für **alle 3 Spur-Säulen** jeweils **2 unabhängige Quellen** im Graphen. Wer kommuniziert, Notizbuch-Hinweise teilt und Widersprüche abgleicht, kann den Täter logisch überführen.

---

## 4. Rollen (4–8 Spieler)

Keine generischen Füllrollen — jede der 8 Rollen hat ein **geheimes Ziel**, **privates Startwissen** und eine **eigene Sonderfähigkeit in mindestens einer Szene**.

| # | Rolle (`id`) | Team | Ab Spielern | Geheimes Ziel (Bonus am Ende) | Privates Startwissen | Sonderfähigkeit (eigene Szene / geheime Option) |
|---|---|---|---|---|---|---|
| 1 | **Der Mörder** (`murderer`) | Verräter | **4** | Unentdeckt bleiben — falschen Verdächtigen verurteilen lassen ODER Panik ≥ 85 auslösen. | Kennt Fallvariante (Motiv & Tatwaffe), eigenes Alibi-Risiko + erhält Falschspur-Option. | **R2 & R6 (Sabotage):** Spuren am Tatort verwischen, Falschspur generieren/streuen oder Gästebuch-Seite vernichten (`coverAs` versteckt Wahl). |
| 2 | **Meisterdetektiv** (`detective`) | Passagiere | **4** | Den Mörder mit ≥ 5 Hinweisen überführen. | Start-Hinweis **Säule 1 (Wagen-Flügel)** + Dossier zum Baron. | **R5 (Verhör-Vollmacht):** Zwingt Lokführer Brenner / Greta Lindner zur lückenlosen Aussage → sichert verifizierte Bestätigungs-Spur. |
| 3 | **Der Leibarzt** (`doctor`) | Passagiere | **4** | Den Mörder fassen UND Panik unter 60 halten. | Start-Hinweis **Tatwaffe & Todeszeit** (`clue_forensic_time`). | **R2 (Obduktion):** Gründliche Spurensicherung am Revers des Barons → sichert **Säule 3 (Mantel-Faser)** direkt ins Notizbuch. |
| 4 | **Die Erbin** (`heiress`) | Passagiere | **4** | Den Mörder fassen UND selbst nie zur Hauptverdächtigen gewählt werden. | Start-Hinweis **Säule 2 (Zustieg)**; weiß, dass der Baron ihr Geld schuldete (starkes Schein-Motiv!). | **R4 (Das Testament):** Testament offenlegen (entlastet sie + schaltet Greta-Hinweis frei) ODER verstecken (senkt Misstrauen gegen sie, verschleiert Motiv). |
| 5 | **Der Schaffner** (`conductor`) | Passagiere | **5** | Den Mörder fassen UND Ordnung wahren (Panik < 70). | Bestätigung für **Säule 1 (Wagen-Flügel)** (unverschlossene Zwischentür). | **R5 (Generalschlüssel):** Öffnet das verschlossene Technik-/Postabteil → findet Tatwaffen-Beweis (`hinweise +1`). |
| 6 | **Der Komplize** (`accomplice`) | Verräter | **6** | Den Mörder (`{{rolePlayer:murderer}}`) decken und gemeinsam gewinnen. | Kennt den Namen des Mörders + die Fallvariante. | **R7 (Ablenkungsmanöver):** Zieht heimlich die Notbremse / manipuliert das Licht + erhält 2. Falschspur (`clue_fake_accomplice`). |
| 7 | **Die Reporterin** (`reporter`) | Neutral | **7** | Exklusiv-Story: Mindestens 2 Geheimnisse aufdecken (`testament_offen` oder `schmuggel_aufgedeckt` + `skandal_enthuellt`) UND am Ende gibt es ein klares Urteil (`hinweise ≥ 5`). | Belauschter Streit (Motiv-Hinweis) + weiß, dass Colette Moreau lügt. | **R8 (Exklusiv-Enthüllung):** Zwingt Madame Moreau zur Offenlegung und erhält eine fehlende Spur-Säule ins Notizbuch. |
| 8 | **Der Schmuggler** (`smuggler`) | Passagiere | **8** | Den Mörder fassen, ohne dass `schmuggel_aufgedeckt` eintritt. | War heimlich im Gepäckwagen → kennt **Säule 3 (Mantel)** (`clue_gear_confirm`). | **R6 (Geheimfach):** Prüft heimlich das Versteck im Gepäckwagen und sichert Beweis, ohne seinen eigenen Koffer zu öffnen. |

### Was passiert bei nur 4 Spielern?
- Aktiv sind exakt die **4 Kernrollen**: **Der Mörder** (1 Verräter) vs. **Meisterdetektiv, Leibarzt, Erbin** (3 Passagiere).
- **Kein Komplize** (Verhältnis bleibt fair 1 vs. 3).
- **Alle 3 Spur-Säulen** sind direkt auf die 3 unschuldigen Kernrollen verteilt (Detektiv = Wagen, Erbin = Zustieg, Leibarzt = Mantel in R2) — niemand kann den Fall allein lösen, aber zu dritt haben sie alle Puzzleteile!
- **Keine toten Szenen:** Rollen-Aktionen von Schaffner (R5), Komplize (R7), Reporterin (R8) und Schmuggler (R6) sind als `onlyForRole`-Zusatzoptionen in Knoten eingebettet, die immer mindestens 2–3 öffentliche Optionen besitzen. Sind diese Rollen nicht vergeben, spielen die 4 Spieler den Knoten ganz normal ohne Lücke oder Wartezeit.

---

## 5. Graph-Skizze: 10 Runden, 16 Knoten, 6 Rückbezüge

Der Graph folgt **Gesetz 1** (immer genau 10 Runden: Akt I = R1–3, Akt II = R4–7, Akt III = R8–10, jeder Ast zeigt streng auf `N+1`, R10 auf `EVALUATE_ENDING`). Er nutzt eine **Zopf-Topologie (16 Knoten)**: Frühe Entscheidungen spalten den Zug auf unterschiedliche Schauplätze und Zustände; Schlüsselmomente (R3, R7, R10) führen die Gruppe zum Verhör wieder zusammen und tragen alle Konsequenzen weiter.

```mermaid
flowchart TD
    R1["R1: Der Fund im Salonwagen"]
    R2A["R2a: Befund bei Notlicht"]
    R2B["R2b: Tumult im Korridor"]
    R3["R3: Erstes Kreuzverhör (Abstimmung)"]
    R4A["R4a: Spuren im Gepäckwagen"]
    R4B["R4b: Spaltung im Speisewagen"]
    R5A["R5a: Die Hauptsicherung (Brenner)"]
    R5B["R5b: Das Schwarze Buch (Greta)"]
    R6A["R6a: Die zerrissene Akte"]
    R6B["R6b: Totalausfall im Tunnel"]
    R7["R7: Die Notbremse / Deal im Wagen"]
    R8A["R8a: Alle Karten auf den Tisch"]
    R8B["R8b: Meuterei vor der Grenze"]
    R9A["R9a: Fünf Minuten vor der Grenze"]
    R9B["R9b: Bremsversagen am Abhang"]
    R10["R10: Die finale Anklage (Abstimmung)"]
    END(["EVALUATE_ENDING (5 Enden)"])

    R1 -->|"Tatort sichern / Kovacs"| R2A
    R1 -->|"Panik / Durchsuchen"| R2B
    R2A --> R3
    R2B --> R3
    R3 -->|"Verräter im Visier"| R4A
    R3 -->|"Falscher Verdacht / Patt"| R4B
    R4A -->|"Voss befragen"| R5A
    R4A -->|"Koffer aufbrechen"| R5B
    R4B -->|"Zug-Technik prüfen"| R5A
    R4B -->|"Greta konfrontieren"| R5B
    R5A -->|"Spur gesichert"| R6A
    R5A -->|"Eskalation / Sabotage"| R6B
    R5B -->|"Akte gerettet"| R6A
    R5B -->|"Streit / Strom weg"| R6B
    R6A --> R7
    R6B --> R7
    R7 -->|"Ruhiger Kurs"| R8A
    R7 -->|"Notbremse / Panik ≥ 65"| R8B
    R8A -->|"Panik < 65"| R9A
    R8A -->|"Panik ≥ 65"| R9B
    R8B -->|"Bremse stabilisiert"| R9A
    R8B -->|"Kontrollverlust"| R9B
    R9A --> R10
    R9B --> R10
    R10 --> END
```

### Detail-Übersicht der 10 Runden

| Runde | Knoten | Modus | Öffentliche Optionen & geheime Rollen-Aktionen | Trink-Hook (immer mit Alternative!) | Flags / Folgen |
|---|---|---|---|---|---|
| **R1** | `r1_salonwagen` | `majority_branch` | **A:** Salonwagen abriegeln (`tatort_gesichert`) · **B:** Sofort alle Gänge durchsuchen (`panik_start`) · **C:** Oberkellner Kovacs unter Druck setzen (`kovacs_eingeschuechtert`, Einsatz: 1 Schluck/Joker/Alibi-Satz) | `alibi_toast`: Alle heben das Glas (oder Joker / 1-Satz-Alibi) auf den Start der Ermittlung. | Spaltet in `r2_obduktion` vs. `r2_aufruhr`. |
| **R2** | `r2_obduktion` / `r2_aufruhr` | `role_sabotage_check` | **A:** Tatort/Uhr sichern · **B:** Passagiere im Gang beobachten · **Geheim (Leibarzt):** Gründliche Obduktion (`obduktion_gruendlich` → `clue_gear_primary`) · **Geheim (Mörder):** Spur verwischen & Falschspur auslegen (`falschspur_gestreut`, in `r2_aufruhr` auch `uhr_zerstoert`). | `nerve_check`: Wer Nerven zeigt (1 Schluck/Joker/kurze Mut-Antwort), entdeckt einen privaten Hinweis-Fetzen (`hat_tisch_notiz` / `kennt_uhrzeit`). | Beide führen in `r3_erste_verdaechtigung`. |
| **R3** | `r3_erste_verdaechtigung` | `suspect_vote` | Jeder nominiert eine verdächtige Person. | `interrogation_bailout` (Ziel: `suspect`): Verteidigungsrede + 1 Schluck/Joker/Wahrheits-Antwort → setzt `alibi_gewaehrt`. | Verräter nominiert → `r4_gepaeckwagen` (`r3_taeter_verdacht`); Unschuldiger/Patt → `r4_speisewagen` (`r3_falscher_verdacht`, Player-Flag `zu_unrecht_beschuldigt`). |
| **R4** | `r4_gepaeckwagen` / `r4_speisewagen` | `role_sabotage_check` | **In R4a:** Voss befragen vs. Koffer aufbrechen (`schmuggel_aufgedeckt`) · **In R4b:** Technik prüfen vs. Greta holen · **Geheim (Erbin):** Testament offenlegen (`testament_offen` + Hinweis) ODER verstecken (`testament_versteckt`). | `secret_pact`: Zwei zufällige Spieler stoßen heimlich an (oder tauschen Blick/Joker) → erhalten Player-Flag `pact_verbuendete`. | Spaltet in `r5_lokfuehrer` vs. `r5_schwarzes_buch`. |
| **R5** | `r5_lokfuehrer` / `r5_schwarzes_buch` | `role_sabotage_check` | **In R5a:** Brenner ruhig befragen vs. unter Druck setzen · **In R5b:** Greta das Buch abnehmen vs. verhandeln · **Geheim (Detektiv):** Profi-Verhör (`brenner_aussage` / verifizierte Spur) · **Geheim (Schaffner):** Generalschlüssel (`technik_geprueft`, `hinweise +1`). | `alibi_toast` (R5a: gegen die Kälte) / `nerve_check` (R5b: heimlich im Schwarzen Buch blättern). | Führt in `r6_konfrontation_greta` (geordnet) oder `r6_sabotage_strom` (wenn Sabotage/Eskalation). |
| **R6** | `r6_konfrontation_greta` / `r6_sabotage_strom` | `role_sabotage_check` | **A:** Widersprüche offen abgleichen · **B:** Gepäck & Abteile abriegeln · **Geheim (Mörder):** Gästebuch-Seite vernichten (`akte_verbrannt`, `hinweise -1`) · **Geheim (Schmuggler):** Geheimfach prüfen (`schmuggler_beweis` → `clue_gear_confirm`). | `interrogation_bailout` (R6a) / `nerve_check` im Dunkeln (R6b: `sah_silhouette`). | Beide führen in `r7_notbremse_deal`. |
| **R7** | `r7_notbremse_deal` | `role_sabotage_check` | Konfrontation mit dem bisherigen Hauptverdächtigen (`{{suspect}}`) — **A:** Alibi hart überprüfen · **B:** Wagen sichern & Ruhe bewahren · **Geheim (Komplize):** Notbremse ziehen & 2. Falschspur streuen (`notbremse_gezogen`, `panik +20`). | `nerve_check`: Wer für `{{suspect}}` bürgt (oder kontert), setzt ein klares Signal (`buergschaft_gesetzt`). | Geordneter Kurs → `r8_showdown_salon`; Notbremse oder `panik ≥ 65` → `r8_meuterei`. |
| **R8** | `r8_showdown_salon` / `r8_meuterei` | `role_sabotage_check` | **In R8a:** Beweise im Salonwagen abgleichen vs. Grenz-Telegramm vorbereiten · **In R8b:** Bremsdruck retten (`panik -15`) vs. Abteile stürmen · **Geheim (Reporterin):** Exklusiv-Enthüllung (`skandal_enthuellt` + fehlende Spur). | `alibi_toast` (R8a) / `nerve_check` an der Bremse (R8b, senkt Panik). | `panik < 65` → `r9_letzte_chance`; `panik ≥ 65` → `r9_entgleisung_droht`. |
| **R9** | `r9_letzte_chance` / `r9_entgleisung_droht` | `majority_branch` | **In R9a:** Letztes Zeugen-Gegenüber vs. Koffer-Check · **In R9b:** Alle an die Handbremse (`panik -15`) vs. trotz Gefahr Beweise sichern (`hinweise +1`, `panik +15`). | `interrogation_bailout` (R9a: letztes Wort von `{{suspect}}`) / `alibi_toast` (R9b: Zusammenhalt gegen Entgleisung). | Beide führen in `r10_anklage`. |
| **R10** | `r10_anklage` | `suspect_vote` | **Die finale Anklage:** Jeder Spieler stimmt geheim für den Täter. | `alibi_toast` (`sips: 0` oder `1` freiwillig): „Kein Zurück mehr — auf die Auflösung!“ | `EVALUATE_ENDING` → eines der 5 Enden. |

### Die 6 spürbaren Rückbezüge (Callbacks)

Im Client wird jeder ausgelöste Rückbezug explizit als eigener Satz im Rückblick hervorgehoben (*„Weil ihr in Runde X …“*):

1. **R1 → R3 & R5 (Tatort vs. Panik / Kovacs):**
   - Wurde in R1 `kovacs_eingeschuechtert`, blockt Oberkellner Kovacs in R3 ab; wurde `tatort_gesichert`, übergibt er ein wichtiges Detail.
   - Wurde in R1 `panik_start` ausgelöst, verweigert Lokführer Brenner in R5 die Aussage ohne Gegenleistung; bei `tatort_gesichert` nennt er den Wagen-Flügel sofort.
2. **R2 → R6 (Falschspur & zerstörte Uhr):**
   - Hat der Mörder in R2 `falschspur_gestreut` ausgelöst, platzt in R6 genau dieser Widerspruch mitten in der Gruppe auf (*„Weil in Runde 2 am Tatort manipuliert wurde, liegen plötzlich zwei widersprüchliche Spuren auf dem Tisch…“*).
   - Wurde `uhr_zerstoert`, fehlt in R3/R6 der Zeitbeweis gegen falsche Alibis.
3. **R3 → R4 & R7 (Falscher Verdacht & gewährtes Alibi):**
   - Wer in R3 zu Unrecht beschuldigt wurde (`zu_unrecht_beschuldigt`), bekommt in R4 von Madame Moreau einen privaten Hinweis zugesteckt — und in R7 dreht sich die Konfrontation direkt um den Namen aus R3 (*„Weil ihr in Runde 3 auf {{suspect}} gezeigt habt…“*).
4. **R4 → R5 & R8 (Testament & Schmuggel):**
   - Legt die Erbin in R4 das Testament offen (`testament_offen`), bestätigt Greta Lindner in R5 sofort die Zustiegs-Spur und das Motiv. Versteckt sie es (`testament_versteckt`), lenkt Greta in R5 den Verdacht auf die Erbin!
   - Wird in R4 `schmuggel_aufgedeckt`, eskaliert in R8 (`r8_meuterei`) der Kampf um den Gepäckwagen.
5. **R4 → R6 & R8 (Geheimer Pakt):**
   - Haben die zwei Spieler in R4 den `secret_pact` erfüllt (`pact_verbuendete`), erhalten beide in R6 einen privaten Zusatz-Einblick, der ihnen hilft, die Falschspur zu enttarnen.
6. **R6 & R7 → R8 & R9 (Verbrannte Akte & Notbremse):**
   - Vernichtet der Mörder in R6 die Gästebuch-Seite (`akte_verbrannt`), fehlt in R8 ein Beweisstück und das Misstrauen steigt.
   - Zieht der Komplize in R7 die Notbremse (`notbremse_gezogen`), kippt der Zug direkt in den Chaos-Pfad `r8_meuterei` → `r9_entgleisung_droht`!

---

## 6. Die 5 Enden & Auflösungs-Dossier

Ausgewertet von oben nach unten (erstes passendes Ende gewinnt; das letzte hat keine Bedingungen):

| # | Ende (`id`) | Bedingung | Sieger | Kurzfassung & Stimmung |
|---|---|---|---|---|
| 1 | **`entgleisung`** — *Entgleisung am Teufelsjoch* | `panik >= 85` | Niemand (`none`) — Chaos-Ende (Trostpunkte für Verräter) | Die Panik im Zug sprengt die letzte Sicherung. An der vereisten Weiche vor der Grenze springt der letzte Wagen aus den Schienen — niemand wird verletzt, aber im Schneegestöber verschwindet `{{traitor}}` spurlos. |
| 2 | **`meisterdetektiv_triumph`** — *Wasserdicht überführt!* | `suspectRole: "murderer"` UND `hinweise >= 5` | Passagiere (`town`) | Meisterleistung! Ihr legt `{{condemned}}` nicht nur den Verdacht, sondern alle Fakten vor (`{{case:weapon}}`, `{{case:motiveShort}}`). Am Bahnsteig klickt das Handschellen-Schloss. (+80 Punkte Gewinner + Bonus für erfüllte Rollenziele) |
| 3 | **`glueckstreffer`** — *Richtiger Verdacht — dünne Beweise* | `suspectAllegiance: "traitor"` (also `hinweise < 5`, oder Komplize erwischt) | Passagiere (`town`) | Treffer — aber knapp! `{{condemned}}` wird am Bahnsteig festgehalten, grinst jedoch kühl: Ohne lückenlose Beweise wird der Prozess zäh. (+50 Punkte Gewinner) |
| 4 | **`justizirrtum`** — *Der falsche Passagier in Handschellen* | `suspectAllegiance: "town"` | Verräter (`traitor`) | Bitterer Irrtum: Die Gendarmerie führt `{{condemned}}` ab — völlig unschuldig. Zwei Waggons weiter steigt `{{traitor}}` mit einem ruhigen Nicken in den Nachtwagen Richtung Paris. (+80 Punkte Verräter) |
| 5 | **`taeter_entkommt`** — *Verschwunden im Schneegestöber* | *(Fallback — z. B. Patt oder Neutrale angeklagt)* | Verräter (`traitor`) | Bis zur letzten Minute uneinig! Ohne klare Mehrheit öffnen sich die Türen an der Grenzstation — und `{{traitor}}` taucht unbemerkt in der Menge unter. (+65 Punkte Verräter) |

### Abschluss-Auflösung im Client (für alle 5 Enden)
Am Ende sieht die Gruppe ein vollständiges **Abschluss-Dossier**:
1. **Ende & Begründung:** Welches Ende eingetreten ist und *warum* (z. B. *„Richtiger Täter angeklagt + 6 Hinweise“* oder *„Panik erreichte 88 → Entgleisung“*).
2. **Die wahre Fallvariante:** Motiv, Tatwaffe, wahrer Tatzeitpunkt und die 3 echten Merkmale des Mörders auf der Passagierliste.
3. **Rollen-Enthüllung:** Wer welche Rolle hatte — inklusive Status des geheimen persönlichen Ziels (*Erreicht* / *Verfehlt*).
4. **Die 3 folgenreichsten Entscheidungen des Abends:** Automatisch aus den markierten Schlüsselmomenten der Runde generiert (z. B. *„Runde 1: Salonwagen abgeriegelt → Brenner kooperierte in Runde 5“*).
5. **Einsatz-Runde (Apple-1.4.3-konform):** Freiwillige Sieger-/Verlierer-Runde mit gleichwertiger Wasser-/Spaß-Alternative.

---

## 7. Tempo-Plan (Ziel: 30–40 Minuten)

Alle Spieler entscheiden **simultan**. Sobald der letzte Spieler getippt hat, löst der Server sofort auf (kein Warten auf Ablauf des Timers; Anzeige *„Wartet auf: Anna, Ben“* verhindert stummes Warten).

| Abschnitt | Runden / Phasen | Server-Deadline | Realistische Tischdauer |
|---|---|---|---|
| **Setup & Rollen-Briefing** | Lobby, Passagierliste + geheime Rolle + Start-Notizbuch lesen | — | **~3 Min** |
| **Akt I: Der Schrei im Tunnel** | R1 (120 s) + R2 (120 s) + R3 Abstimmung (180 s) + 3× Reveal (je ~20 s) | max. 8 Min | **~9 Min** |
| **Akt II: Das Netz zieht sich zu** | R4 (150 s) + R5 (150 s) + R6 (150 s) + R7 (150 s) + 4× Reveal (je ~20 s) | max. 11,5 Min | **~13 Min** |
| **Akt III: Die Entlarvung** | R8 (150 s) + R9 (150 s) + R10 Finale Anklage (210 s) + 2× Reveal | max. 9 Min | **~10 Min** |
| **Auflösung & Nachspiel** | Dossier lesen, lachen, Rollen vergleichen, XP sichern | — | **~3 Min** |
| **Gesamt** | **10 Runden, 3 Akte** | — | **~35–38 Min** *(Bandbreite 30–42 Min)* |

---

## 8. Vorgeschlagene Engine-Anpassungen (für Schritt 2)

Die **drei Gesetze** aus `docs/STORY_ENGINE_V3.md` (10 Runden / 1 Ast pro Runde / Rundenbudget `panik`, `hinweise`, `misstrauen`) bleiben **unverändert gültig**.

Für die Tiefe dieses Konzepts schlage ich folgende gezielte Erweiterungen vor (alle abwärtskompatibel, validiert in `validateGraph`, getestet in `tests/storyGraph.test.js`):

1. **Fallvarianten & Passagier-Matrix (`caseVariants` + `manifest`):**
   - Einmalige Auslosung beim Spielstart in `createGraphState` (0 Mehraufwand pro Request → Free-Plan-konform < 10 ms CPU).
   - Neue Platzhalter `{{case:<key>}}` (öffentlich & privat erlaubt, enthält nie Spielernamen) und `{{casePrivate:<key>}}` (nur privat).
2. **Hinweis-Objekte (`clues`) & Aktion `share_clue`:**
   - Strukturierte Hinweise im privaten Zustand (`gs.playerClues[playerId]`), vergebbar beim Start, über `stateChanges.grantClues` und über `drinkingHook.reward.grantClue`.
   - Neue Spieler-Aktion `share_clue` (max. 1× pro Runde pro Spieler): zeigt einem gewählten Mitspieler eine eigene Hinweis-Karte privat (inkl. Falschspuren; `isFake` bleibt strikt serverseitig!).
3. **Sichtbare Rückbezüge (`callbackHint`) & Top-3-Entscheidungen (`keyDecision`):**
   - Optionale Felder auf `Branch`, damit der Client direkt anzeigen kann: *„Weil ihr in Runde 2 …“* — und am Ende automatisch die 3 folgenreichsten Entscheidungen des Abends ins Dossier übernimmt.
4. **Persönliche Rollenziele (`personalGoal`):**
   - Optionales Feld auf `RoleDefinition` (`label`, `conditions`, `bonusPoints`), ausgewertet in `evaluateEnding` für das Abschluss-Dossier.
5. **Apple-1.4.3-Alternative auf jedem Hook & Einsatz:**
   - Neues optionales Feld `alternativeLabel` auf `drinkingHook` und `requiresSipsOrJoker`-Choices plus `payWith: "alternative"` — damit hat **jeder** Trink-Hook selbst ohne verbleibende Joker eine gleichwertige, spielerische Alternative (z. B. Wasser-Schluck oder kurze Alibi-Aussage am Tisch).
6. **Vorschlag zur Textlänge (`TEXT_LIMITS` in `storyGraph.ts`) — bitte um Entscheidung:**
   - Aktuell erzwingt `validateGraph(..., { strictText: true })` mindestens **130–180 Wörter** für `publicNarrative`, **60–90 Wörter** für `resolutionText` und **40–70 Wörter** für `secretText`.
   - 150 Wörter auf dem Handy in einer lauten Partyrunde sind ca. 13–15 Zeilen Text (~40 Sekunden Lesezeit pro Szene).
   - **Vorschlag:** Grenzen party- und handytauglich anpassen auf:
     - `publicNarrative`: **70–130 Wörter** (2–3 knackige Absätze, in ~15–20 s lesbar)
     - `resolutionText`: **35–75 Wörter**
     - `secretText`: **20–55 Wörter**
   - Falls du lieber bei den ursprünglichen `130–180 / 60–90 / 40–70` bleiben möchtest, halte ich die Texte exakt dort.

---

## 9. Beispiel-Transkript (Runde 1–3 aus Sicht von zwei Rollen)

**Runde mit 4 Spielern:** Anna (*Leibarzt*), Ben (*Mörder*), Clara (*Meisterdetektiv*), David (*Erbin*).
**Ausgeloste Fallvariante:** Variante A — *Das gestohlene Patent* (Blausäure im Tokajer, Tatzeit 23:40 *vor* dem Stromausfall).
**Öffentliche Passagierliste (für alle im Notizbuch):**
- **Anna:** Hinterwagen · Zustieg Wien · Wollmantel
- **Ben (Mörder):** Vorderwagen · Zustieg Wien · Wollmantel
- **Clara:** Vorderwagen · Zustieg Prag · Wollmantel
- **David:** Vorderwagen · Zustieg Wien · Trenchcoat

*(Man sieht sofort: Anna, Clara und David teilen jeweils exakt 2 Merkmale mit Ben!)*

---

### Runde 1 — „Der Fund im Salonwagen“

**Öffentliche Szene (alle sehen dasselbe):**
> Der Mitternachts-Express steht tief im Tunnel „Teufelsjoch“ still. Nach drei Minuten Finsternis flackert das Notlicht auf — und Baron Viktor von Falkenstein liegt reglos über dem Schachtisch. Neben seiner Hand liegt ein umgestürzter Tokajer-Kelch; ein schwacher Duft nach Bittermandeln liegt in der Luft. Oberkellner Emil Kovacs starrt bleich auf den Boden, während Madame Moreau nervös ihre Handtasche umklammert. Niemand verlässt diesen Zug vor der Grenze.

| Ansicht **Anna (Leibarzt)** — *Privatbereich* | Ansicht **Ben (Mörder)** — *Privatbereich* |
|---|---|
| **Deine Rolle:** Der Leibarzt *(Passagiere)* · Ziel: Täter fassen & Panik < 60. | **Deine Rolle:** Der Mörder *(Verräter)* · Ziel: Unentdeckt bleiben oder Panik ≥ 85. |
| **Notizbuch (+1 Start-Hinweis):** *„Ärztlicher Erstblick: Der Baron war bereits um **23:40** tot — zehn Minuten vor dem Stromausfall! Der Schrei im Dunkeln war inszeniert. Todesursache: Blausäure im Tokajer.“* | **Dein Geheimwissen:** *„Du hast den Baron vergiftet, weil er dein Motoren-Patent an sich reißen wollte. Vorsicht: Drei Mitreisende teilen je zwei deiner Merkmale — aber nur wer alle drei kombiniert, kommt auf dich.“* |
| **Wahl:** Anna wählt *„Salonwagen sofort abriegeln“*. | **Wahl:** Ben wählt ebenfalls *„Salonwagen abriegeln“*, um unauffällig zu wirken. |

**Hook (`alibi_toast`):** Alle bestätigen den kurzen Alibi-Satz (Clara und David stoßen an, Anna nimmt die Alibi-Alternative, Ben trinkt 1 Schluck).
**Auflösung Runde 1:** 3 von 4 Stimmen für *„Salonwagen abriegeln“*.
> *Die Türen schließen sich mit einem dumpfen Klick. Oberkellner Kovacs atmet sichtbar auf — er bietet an, später auszusagen. Der Tatort bleibt unberührt.* (`hinweise: 1`, `panik: 5`, Flag `tatort_gesichert` → weiter zu **`r2_obduktion`**)

---

### Runde 2 — „Der Befund bei Notlicht“

**Rückbezug-Banner:** *„Weil ihr in Runde 1 den Salonwagen abgeriegelt habt, bleiben die Spuren am Schachtisch ungestört.“*

**Öffentliche Szene:**
> Im ruhigen Salonwagen kniet der Leibarzt neben dem Baron, während die übrigen Passagiere am Tisch warten. Der Duft nach Bittermandeln ist deutlich. Wer genau hinsieht, entdeckt unter der Tischkante feine Glassplitter — und eine dunkle Faser am Ärmel des Barons.

| Ansicht **Anna (Leibarzt)** — *Privatbereich* | Ansicht **Ben (Mörder)** — *Privatbereich* |
|---|---|
| **Exklusive Rollen-Option sichtbar:** *„Revers & Glas heimlich genau prüfen“* (zählt öffentlich als *„Tatort absuchen“*). | **Exklusive Sabotage-Option sichtbar:** *„Falschspur auslegen (Prager Abriss unterschieben)“* (zählt öffentlich als *„Tatort absuchen“*). |
| **Anna wählt ihre Leibarzt-Option** → erhält sofort ins Notizbuch: *„Spur — Mantel: Am Ärmel des Barons kleben grobe Fasern eines **Wollmantels**.“* (Damit ist David mit seinem Trenchcoat für Anna schon fast raus!) | **Ben wählt seine Sabotage-Option** → Flag `falschspur_gestreut` wird gesetzt; Ben bekommt die gefälschte Karte ins Notizbuch: *„Gepäckzettel-Fetzen: Zustieg **Prag**“* (belastet Clara!). |
| **Hook (`nerve_check`):** Anna setzt 1 Joker ein und entdeckt unter dem Tisch einen halben Zettel: *„Patent-Übergabe 23:30“*. | **Hook:** Ben verzichtet. |

**Auflösung Runde 2 (öffentlich):** Auszählung zeigt *„4× Tatort absuchen“* — **niemand sieht**, dass Ben sabotiert hat!
> *Ein kurzer Windstoß fährt durch den Gang, als jemand die Tür einen Spalt öffnet. Der Leibarzt sichert seinen Befund, doch am Boden taucht unerwartet ein zerknüllter Zettel auf, den vorhin niemand gesehen hat.* (`hinweise: 1` netto, `misstrauen: +10` → weiter zu **`r3_erste_verdaechtigung`**)

---

### Runde 3 — „Das erste Kreuzverhör“ *(Abstimmung)*

**Rückbezug-Banner:** *„Weil ihr in Runde 1 den Salonwagen abgeriegelt habt, packt Oberkellner Kovacs freiwillig aus.“*

**Was am Tisch passiert (3–4 Minuten Diskussion + Notizbuch-Tausch):**
- **Anna** sagt laut: *„Leute, der Baron war schon um 23:40 tot — vor dem Stromausfall! Wer ein Dunkelheits-Alibi bringt, kann sich das sparen.“* Sie zeigt **Clara** über den Button *„Hinweis zeigen“* privat ihre **Wollmantel-Spur**.
- **Clara (Detektiv)** vergleicht mit ihrem eigenen Start-Hinweis (**Vorderwagen**): *„Vorderwagen + Wollmantel — dann bleiben nur noch **Ben** und **ich**! Und ich war’s nicht!“*
- **Ben (Mörder)** reagiert blitzschnell und zeigt **David** privat seine **gefälschte Prag-Spur** (*„Gepäckzettel: Zustieg Prag“*): *„Schau mal, David — ich hab das unterm Tisch gefunden. Nur Clara kam aus Prag!“*
- **David (Erbin)** stutzt — denn er hat ja selbst den **echten Wien-Hinweis** im Notizbuch! Aber wenn er ihn jetzt vorliest, muss er zugeben, warum er vor dem Mord am Salonwagen war…
  - **Szenario 1 (David schweigt aus Angst vor seinem Erbschafts-Motiv):** David glaubt kurz an Bens Karte und stimmt mit Ben gegen **Clara** → **Unrechtmäßige Verdächtigung (`r3_falscher_verdacht`)**! Weiter in **`r4_speisewagen`**, wo Clara das Flag `zu_unrecht_beschuldigt` bekommt und Madame Moreau ihr heimlich hilft.
  - **Szenario 2 (David deckt den Widerspruch sofort auf):** *„Moment mal — Ben, dein Zettel sagt Prag, meiner sagt Wien! Einer lügt!“* → Die Gruppe nominiert **Ben** (`r3_taeter_verdacht`) → Weiter offensiv in **`r4_gepaeckwagen`**, wo Ben in der Verteidigung (`interrogation_bailout`) unter Druck gerät!

---

## 10. Offene Punkte zur Freigabe vor Schritt 2

Bitte gib kurz Rückmeldung zu folgenden Punkten, bevor ich mit Schritt 2 (Engine-Erweiterung) starte:

1. **Gesamtkonzept (Fallvarianten, Passagier-Matrix, 8 Rollen, 16-Knoten-Graph, 5 Enden):** Passt die Richtung und Tiefe so?
2. **Textlängen-Grenzen (`TEXT_LIMITS`):** Soll ich wie in § 8.6 vorgeschlagen auf handytaugliche **`70–130 / 35–75 / 20–55` Wörter** umstellen, oder lieber die bisherigen **`130–180 / 60–90 / 40–70` Wörter** beibehalten?
3. **Hinweis-Teilen (`share_clue`):** Passt *„1× pro Runde privat einem anderen Spieler zeigen“* — oder soll man Hinweise auch für alle öffentlich auf den Tisch legen können?
