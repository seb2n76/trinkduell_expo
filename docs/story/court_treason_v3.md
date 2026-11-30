# Story-Konzept: Der Verrat am Königshof (v3 — Eigenständiges Intrigen- & Machtspiel)

**Status:** Entwurf zur Freigabe (Schritt 1 aus `docs/AUFTRAG_STORY_EIGENSTAENDIG.md`)
**Ziel-Datei (Schritt 3):** `api/src/games/stories/court_treason_v3.json` (ID: `court_treason_v3`)
**Spielerzahl:** 4–8 Spieler · **Zieldauer:** 30–35 Minuten · **Format:** `graph` (Story-Engine v3 + Intrigen-Erweiterung)

---

## 0. Abgrenzung zum Mitternachts-Express („Was ist anders?“)

| Dimension | Mord im Mitternachts-Express (Krimi) | Der Verrat am Königshof (Intrigen- & Machtspiel) |
|---|---|---|
| **Kernmechanik** | Verdeckte Deduktion: 3 Spur-Säulen sammeln, Falschspuren entlarven, einen Mörder finden. | **Bündnisse, Einfluss & Verrat:** Geheime Pakte anbieten/annehmen/brechen, Einfluss in Ratsabstimmungen einsetzen, politisch überleben. |
| **Siegbedingung** | Binär: Passagiere gewinnen (Mörder gefasst) ODER Verräter gewinnt (entkommen/Chaos). | **Mehrere Gewinner & Machtziele:** Ein Haus holt die Krone, ein **intaktes 2er-Bündnis** regiert gemeinsam, ein stabiler Kronrat siegt — oder Bürgerkrieg. Jedes Haus hat ein eigenes politisches Ziel. |
| **Rolle der Abstimmungen** | Verdächtigungs-Votes (R3, R10): „Wer ist der Mörder?“ | **Geheime Ratsabstimmungen mit Einfluss-Gewicht (R3, R6, R9, R10):** Gesetze, Machtämter und Krönung. Man kann öffentlich zustimmen und geheim das Gegenteil wählen — oder Einfluss (+1/+2 Stimmen) einsetzen. |
| **Art der Hinweise** | Forensische Indizien + 3-Merkmals-Bordkarten-Matrix (eindeutiger Täter). | **Keine Merkmals-Matrix, kein Mörder.** Stattdessen **Dossiers & Gerüchte** über Machtziele, Schulden und Geheimnisse anderer Häuser — reine Verhandlungsmasse und Druckmittel. |
| **Graph-Form** | Zopf mit 16 Knoten über 10 Runden: `[1, 2, 1, 2, 2, 2, 1, 2, 2, 1]` | **Macht-Spirale mit 3-Wege-Krise** (16 Knoten, 10 Runden): `[1, 1, 2, 2, 3, 1, 2, 2, 1, 1]` — keine frühe Einzel-Verdächtigung, sondern 3 getrennte Machtarenen in R5 (*Schatzkammer*, *Burggarde*, *Hohe Kirche*). |

---

## 1. Prämisse & Schauplatz

**Winter auf Burg Rabenstein.** König Aldric stirbt nach langer Krankheit **ohne versiegeltes Testament**. Noch bevor die Glocken im Tal geläutet werden, sperrt der Kronrat die Burg ab: Bis Mitternacht muss feststehen, **wer künftig das Reich lenkt** — ein neues Königshaus, ein mächtiges Doppel-Bündnis oder ein starker Rat.

Kein Mörder sitzt im Saal — stattdessen sitzen **4 bis 8 ehrgeizige Adelshäuser** an derselben langen Eichentafel. Niemand hat allein genug Stimmen für die Krone. Wer gewinnen will, muss **geheime Pakte schmieden**, Einfluss im richtigen Moment ausspielen und entscheiden, wem man am Tisch wirklich vertrauen kann — und wann ein sauberer Verrat mehr einbringt als Treue.

### 4 Hof-Institutionen (NPCs als politische Hebel, nicht als Krimi-Zeugen)

| Institution / Figur | Was sie kontrolliert | Wie sie auf die Häuser reagiert |
|---|---|---|
| **Schatzmeisterin Klara von Berg** | Goldreserven & Steuerrecht | Stützt das Haus, das in Akt I/II finanzielle Ordnung sichert; verweigert verschuldeten Häusern Kredite. |
| **Hauptmann Garret (Burggarde)** | Schwerter, Fallgitter & Ordnung | Bleibt neutral, solange *Unruhe < 65*; stellt sich hinter das Bündnis, das die Garde bezahlt oder ehrt. |
| **Erzkanzler Oswin** | Kronarchiv & Krönungssiegel | Kennt die geheimen Schulden der Häuser — verkauft Dossiers an Spieler, die Einfluss opfern. |
| **Äbtissin Hildegard (Hohe Kirche)** | Legitimität & Volkstreue | Verleiht dem Thronanwärter moralisches Gewicht — verurteilt aber offene Paktbrecher laut vor dem Rat. |

### 3 politische Ausgangslagen (`caseVariants` — Wiederspielbarkeit)

Beim Spielstart lost der Server eine von drei **Hof-Krisen** aus, die festlegt, welcher Machthebel im Spiel besonders zählt:

| Variante | ID | Ausgangslage | Effekt auf das Machtspiel |
|---|---|---|---|
| **A: Die leere Schatzkammer** | `leere_kasse` | Der verstorbene König hinterließ massive Kriegsschulden. | Einfluss aus Steuer- und Handelsbeschlüssen zählt doppelt; wer die Schatzkammer kontrolliert, diktiert Akt II. |
| **B: Das Heer vor den Toren** | `heer_vor_toren` | Nachbarfürsten sammeln Truppen an der Grenze. | Die Burggarde und *Reichsstabilität* stehen im Zentrum; zu viel Streit treibt schnell in den Bürgerkrieg. |
| **C: Das umstrittene Konzil** | `streit_konzil` | Kirche und Adel ringen um das Krönungsrecht. | Gebrochene Pakte wiegen schwerer; die Äbtissin deckt im Finale jeden Wortbruch schonungslos auf. |

---

## 2. Kernmechanik: Geheime Pakte, Einfluss & geheime Ratsstimmen

### A. Geheime Pakte zwischen Spielern (`pacts`)
- **Pakt anbieten:** In jeder Runde (außer R10) kann jeder Spieler **1× pro Runde** über den neuen **Pakt-Bereich** (im Notizbuch / Pakt-Tab) einem anderen Haus einen **geheimen Pakt** anbieten — mit klarem Versprechen, z. B.:
  - *„Stimm-Pakt“:* „Wir wählen in der nächsten Abstimmung dieselbe Option.“
  - *„Thron-Bündnis“:* „Wir stützen einander bis zum Ende — kein Angriff gegeneinander.“
- **Annehmen / Ablehnen:** Der Empfänger sieht das Angebot nur auf seinem eigenen Handy und nimmt es an oder lehnt ab (maximal **2 aktive Pakte** gleichzeitig pro Spieler, damit es am Tisch klar bleibt).
- **Halten vs. Brechen (automatisch durch die Engine geprüft!):**
  - Bei einer Abstimmung oder Pakt-Probe prüft der Server automatisch: Haben beide Partner gleich gestimmt (bzw. bei einer Verrats-Wahl nicht verraten)?
  - **Gehalten:** Beide Partner erhalten **+2 Einfluss** und einen positiven Vertrauens-Vermerk (*„Pakt gehalten in Runde X“*).
  - **Gebrochen:** Wer gegen seinen Paktpartner stimmt oder eine Verrats-Option wählt, stiehlt **+3 Einfluss** (einmaliger Machtschub!), das Opfer verliert **−1 Einfluss** — **aber** der Pakt wird als **gebrochen** markiert (`brokenPacts`). Das Opfer erhält sofort eine private Benachrichtigung (*„[Name] hat euren Pakt in Runde X gebrochen!“*), und die Engine triggert spätere **Rückbezüge** darauf!
- **Geheimhaltung:** Wer mit wem einen Pakt hat, sehen **nur die beiden Beteiligten** — erst im großen Finale werden alle gehaltenen und gebrochenen Pakte aufgedeckt!

### B. Persönlicher Einfluss (`influence`)
- Jedes Haus startet mit **3 Einfluss** (Wertebereich `0–12`).
- **Einfluss gewinnen:** Gehaltene Pakte (+2), geschickter Verrat (+3, aber Risiko!), gewonnene Rats-Agenda (+2), Trink-/Hof-Hooks (+1).
- **Einfluss ausgeben (`spendInfluence`):**
  - In **Ratsabstimmungen** (R3, R6, R9, R10) kann jeder Spieler geheim **0, 1 oder 2 Einfluss** auf seine Stimme legen → seine Stimme zählt dann **1×, 2× oder 3×**!
  - In bestimmten Szenen kann man **1 Einfluss** zahlen, um ein **Geheimdossier** über das Machtziel eines anderen Hauses zu erhalten.
- **Sichtbarkeit:** Den exakten eigenen Einfluss kennt jeder selbst; von anderen sieht man nur eine grobe Machtstufe (*Schwach / Etabliert / Mächtig / Dominierend*), damit das Finale spannend bleibt.

### C. Öffentliche Hof-Spannung (`stabilitaet`, `unruhe`)
Statt `panik / hinweise / misstrauen` misst der Hof zwei politische Globale:
- **Reichsstabilität (`0–100`, Start 60):** Sinkt bei Machtgier und Wortbruch, steigt bei Kompromissen. Fällt sie unter 25, droht Bürgerkrieg.
- **Hof-Unruhe (`0–100`, Start 15):** Steigt bei offenen Konflikten, Blockaden und Aufständen. Erreicht sie ≥ 75 in R10, zerbricht das Reich.
- *(Beide werden im Client als qualitative 4-Stufen-Anzeige ohne Rohzahlen dargestellt — wie beim Express, aber thematisch klar als Macht-Barometer.)*

---

## 3. Rollen: 4–8 Hohe Häuser mit eigenen Machtzielen

Keine „Guten vs. Bösen“-Aufteilung! Jedes Haus gehört zu `allegiance: "house"` (bzw. eigenständige Haus-ID) und verfolgt ein **eigenes politisches Machtziel** — manche harmonieren gut für ein Doppel-Bündnis, andere schließen sich direkt aus.

| # | Haus (`id`) | Ab Sp. | Charakter & Hebel | Eigenes Machtziel (für Sieg / Bonus) | Start-Dossier |
|---|---|---|---|---|---|
| 1 | **Haus Nordwall** (`nordwall`) | **4** | Traditionelle Kronanwärter, stark bei der Burggarde. | **Allein oder im Bündnis die Krone tragen** ODER höchsten Einfluss im stabilen Rat. | Kennt die geheime Forderung von Hauptmann Garret. |
| 2 | **Haus Goldbach** (`goldbach`) | **4** | Reiche Handelsfürsten, kontrollieren die Kredite. | **Mindestens 7 Einfluss** am Ende halten UND das Steuer-Gesetz (R3/R5) durchbringen. | Kennt ein finanzielles Druckmittel gegen ein zufälliges anderes Haus. |
| 3 | **Haus Rabenfels** (`rabenfels`) | **4** | Meister der Diplomatie & Schattenkanzlei. | **Mindestens 1 Pakt brechen** UND am Ende Teil der siegreichen Regierung sein (Krone oder Rat). | Erhält in R2 Einblick in die aktuelle Machtverteilung am Tisch. |
| 4 | **Haus Silberquell** (`silberquell`) | **4** | Bewahrer der Krone, beliebt bei Kirche und Volk. | **Bürgerkrieg verhindern** (*Unruhe < 65*) UND **mindestens 1 Pakt bis zum Ende halten**. | Kennt die geheime Bedingung von Äbtissin Hildegard. |
| 5 | **Haus Eisenhart** (`eisenhart`) | **5** | Militärische Grenzmark, ungeduldig und direkt. | **Burggarde an sich binden** (R5) ODER eine klare Alleinherrschaft erzwingen. | Kennt die Truppenstärke an der Grenze (`{{case:motiveShort}}`). |
| 6 | **Haus Morgenstern** (`morgenstern`) | **6** | Junge Reformer, wollen einen geteilten Kronrat statt Alleinherrscher. | **Stabiler Kronrat oder Doppel-Bündnis** als Ende (keine Alleinherrschaft!). | Kennt die Stimm-Tendenz der niederen Häuser. |
| 7 | **Haus Falkenhorst** (`falkenhorst`) | **7** | Alte Erzrivalen von Nordwall, geschickte Königsmacher. | **Haus Nordwall darf nicht allein regieren**, und eigenes Haus hat ≥ 5 Einfluss. | Weiß, wer Haus Nordwall spielt (`{{rolePlayer:nordwall}}`). |
| 8 | **Haus Schwanensee** (`schwanensee`) | **8** | Stille Vermittler mit geheimer Archiv-Verbindung. | **Nie selbst gebrochener Pakt** + am Ende mit einem Bündnispartner gewinnen. | Erhält ein geheimes Archiv-Dossier über ein anderes Haus. |

### Was passiert bei 4 Spielern?
- Aktiv sind exakt die **4 Grundhäuser**: **Nordwall** (Krone/Garde), **Goldbach** (Gold/Einfluss), **Rabenfels** (Intrige/Paktbruch), **Silberquell** (Stabilität/Treue).
- Diese 4 Ziele erzeugen automatisch ein geniales Dreieck: Nordwall braucht Goldbach oder Silberquell für die Mehrheit; Silberquell will Stabilität und Treue; Rabenfels sucht den perfekten Moment für einen Paktbruch!

---

## 4. Graph-Skizze: 10 Runden, 16 Knoten, 3-Wege-Machtkrise

**Knoten pro Runde:** `[1, 1, 2, 2, 3, 1, 2, 2, 1, 1]` (zum Vergleich Express: `[1, 2, 1, 2, 2, 2, 1, 2, 2, 1]`).

```mermaid
flowchart TD
    R1["R1: Der leere Thron (Auftakt & Erste Ansage)"]
    R2["R2: Nacht der Boten (Erste geheime Pakte)"]
    R3A["R3a: Ratsabstimmung — Das Notstandsgesetz (Ordnung)"]
    R3B["R3b: Ratsabstimmung — Die Handelsfreiheit (Gold)"]
    R4A["R4a: Die belagerte Kanzlei (Druck auf Oswin)"]
    R4B["R4b: Das Festmahl der Bündnisse (Offener Handel)"]
    R5A["R5a: Arena 1 — Die Schatzkammer (Klara)"]
    R5B["R5b: Arena 2 — Die Burggarde (Garret)"]
    R5C["R5c: Arena 3 — Die Hohe Kirche (Hildegard)"]
    R6["R6: Große Konzil-Abstimmung (Pakt-Prüfung!)"]
    R7A["R7a: Das gestürzte Edikt (Nach Paktbruch / Eskalation)"]
    R7B["R7b: Der goldene Kompromiss (Nach stabilem Beschluss)"]
    R8A["R8a: Die Klingen im Burghof (Krise am Tor)"]
    R8B["R8b: Das Geheimkabinett (Letzte Koalitionen)"]
    R9["R9: Vorabend der Krönung (Kandidaten-Nominierung)"]
    R10["R10: Die Krönung — Geheime Schlussabstimmung"]
    END(["EVALUATE_ENDING (5 Macht-Enden + Multi-Gewinner)"])

    R1 --> R2
    R2 -->|"Fokus Ordnung/Garde"| R3A
    R2 -->|"Fokus Gold/Freiheit"| R3B
    R3A -->|"Gesetz beschlossen"| R4B
    R3A -->|"Blockiert / Streit"| R4A
    R3B -->|"Handel frei"| R4B
    R3B -->|"Paktbruch / Streit"| R4A
    R4A -->|"Schatzkammer stürmen"| R5A
    R4A -->|"Garde rufen"| R5B
    R4B -->|"Klara gewinnen"| R5A
    R4B -->|"Hildegard gewinnen"| R5C
    R5A --> R6
    R5B --> R6
    R5C --> R6
    R6 -->|"Pakt gebrochen / Unruhe hoch"| R7A
    R6 -->|"Stabiler Beschluss"| R7B
    R7A -->|"Eskalation"| R8A
    R7A -->|"Einlenken"| R8B
    R7B -->|"Schatten-Coup"| R8A
    R7B -->|"Bündnis festigen"| R8B
    R8A --> R9
    R8B --> R9
    R9 --> R10
    R10 --> END
```

### Geplante Rückbezüge (aus gehaltenen & gebrochenen Pakten!)
1. **R3 → R4:** Wenn in R3 ein geheimer Pakt gebrochen wurde → `r4_belagerte_kanzlei` meldet direkt: *„Ein gebrochenes Versprechen aus der ersten Abstimmung vergiftet den Saal — jemand hat sein Wort verraten!“*
2. **R4 → R5:** Die Entscheidung, welche Macht-Institution (Schatzkammer / Garde / Kirche) die Häuser in R4 ansteuern, öffnet eine von **3 völlig unterschiedlichen Arenen** in R5 — jede verleiht dauerhaft einen politischen Hebel (`schatz_kontrolliert`, `garde_loyal`, `kirche_segen`).
3. **R5 → R6:** Wer in R5 den Kirchensegen geholt hat, bestraft Paktbrecher in R6 doppelt hart; wer die Garde kontrolliert, senkt Unruhe.
4. **R6 → R7:** Die große Konzil-Abstimmung prüft **alle aktiven Pakte**! Mindestens ein Paktbruch stürzt den Hof in `r7a_gestuerztes_edikt`; Treue führt zu `r7b_goldener_kompromiss`.
5. **R8 → R9:** Wurde in R8 die Garde am Tor besänftigt oder ein Coup versucht? Das bestimmt, ob in R9 noch Einfluss gesammelt oder nur noch Schaden begrenzt werden kann.
6. **R10 → Finale:** Das große **Macht-Dossier** zeigt öffentlich: *Wer hat welchen geheimen Pakt angeboten, gehalten oder gebrochen? Wer hat wie viel Einfluss in welcher Abstimmung eingesetzt?*

---

## 5. Enden (5 echte Macht-Ausgänge, mehrere Gewinner möglich!)

| Ende | ID | Bedingung | Wer gewinnt? |
|---|---|---|---|
| **1. Doppelkrone (Das siegreiche Bündnis)** | `doppelkrone` | Meistgewählter Krönungs-Kandidat in R10 hat einen **intakten, gehaltenen Pakt** mit einem Partner + *Unruhe < 75*. | **Beide Bündnispartner gewinnen gemeinsam!** (+80 Punkte beide) |
| **2. Alleinherrschaft auf dem Eisenthron** | `alleinherrschaft` | Ein Haus gewinnt die R10-Abstimmung eindeutig (mit Einfluss-Übergewicht) ohne intakten Thron-Pakt + *Unruhe < 75*. | **Dieses eine Haus** (+90 Punkte) + wer sein persönliches Ziel erfüllt. |
| **3. Der Stabile Kronrat** | `stabiler_kronrat` | Patt in R10 ODER Abstimmung für den Rat bei *Reichsstabilität ≥ 65* und *Unruhe < 50*. | **Alle Häuser ohne gebrochenen Pakt** gewinnen gemeinsam (+65 Punkte)! |
| **4. Schattenregentschaft** | `schattenregentschaft` | Ein Haus mit ≥ 1 gebrochenem Pakt erreicht den höchsten Einfluss am Tisch, obwohl ein anderes Haus symbolisch gekrönt wird. | **Das einflussreichste Schattenhaus** (+85 Punkte) und der formale Regent (+40). |
| **5. Bürgerkrieg auf Burg Rabenstein** | `buergerkrieg` | *Unruhe ≥ 75* ODER *Reichsstabilität ≤ 20* in R10. | **Niemand regiert** (Fallback-Ende; Häuser, die ihr Sonderziel trotzdem erreicht haben, retten Ehrenpunkte). |

---

## 6. Tempo-Plan & Textlängen (Apple 1.4.3 & Handy-Lesbarkeit)

- **Textlängen:** Deutlich kürzer als beim Express!
  - `publicNarrative`: **50–90 Wörter** (~15–20 Sek. laut vorlesbar in einer lauten Partyrunde)
  - `resolutionText`: **30–60 Wörter**
  - `secretText`: **15–45 Wörter**
- **Gesamtdauer:** ~30–35 Min (Setup 3 Min + 10 Runden à ~2,5–3 Min inkl. 45–90 Sek. offenem Verhandeln & geheimem Pakt-Klick + 3 Min Enthüllung aller Pakte & Verrate).
- **Apple 1.4.3:** Jeder Hof-Hook (z. B. *„Trinkspruch auf die Krone“*, *„Versprechen vor dem Rat“*, *„Schweigeschwur“*) verlangt max. 1 Schluck (Wasser zählt genauso), erlaubt immer Joker **und** eine gleichwertige rhetorische Spiel-Alternative (z. B. *„Ein anderes Haus öffentlich loben oder warnen“*). Keine Belohnung für Trinkmenge/Tempo, nichts Sexuelles, keine drastische Gewalt.

---

## 7. Beispiel-Transkript (Runde 1–3, 4 Spieler)

> **Runde 1 — „Der leere Thron“**
> *Öffentlich (64 Wörter):* „König Aldric starb heute Nacht ohne Testament. Im Thronsaal von Burg Rabenstein flackern die Fackeln über der leeren Krone. Hauptmann Garret riegelt die Tore ab, während Schatzmeisterin Klara nervös die leeren Kriegskassen meldet. Bis Mitternacht bestimmt der Kronrat, wer das Reich lenkt. Niemand hat allein genug Stimmen — sucht Verbündete, bevor andere euch zuvorkommen.“
> - **Am Tisch:** Anna (*Nordwall*, 3 Einfluss) blickt zu David (*Silberquell*, 3 Einfluss): *„Wir brauchen zuerst Ruhe am Tor!“* Ben (*Goldbach*, 3 Einfluss) lacht: *„Ohne mein Gold zahlt Garret nicht mal die Wachen.“*
> - **Wahl:** Mehrheit wählt *„Vorläufige Ordnung ausrufen“* (Stabilität +10). Alle nutzen den Hof-Hook (*„Ein Haus öffentlich benennen, dem man vorerst vertraut“* oder 1 Schluck / Joker → +1 Einfluss).
>
> **Runde 2 — „Nacht der Boten“**
> *Öffentlich (58 Wörter):* „Im Kerzenschein ziehen sich die Häuser in die Nischen zurück. Jetzt fallen die ersten leisen Absprachen: Wer stützt wen in der ersten Ratsabstimmung? Gleichzeitig drängen zwei Anträge auf den Tisch — Hauptmann Garret fordert ein strenges Notstandsgesetz, während die Kaufleute auf Handelsfreiheit pochen. Wofür euer Rat stimmt, entscheidet den ersten Machthebel.“
> - **Geheime Pakte (nur auf den Handys!):**
>   - Anna (*Nordwall*) bietet David (*Silberquell*) einen geheimen Stimm-Pakt an → David **nimmt an**.
>   - Clara (*Rabenfels*) bietet Ben (*Goldbach*) ebenfalls einen geheimen Pakt an → Ben **nimmt an**!
> - **Wahl:** Mehrheit wählt *„Zuerst über das Notstandsgesetz abstimmen“* → Graph verzweigt zu **`r3a_notstandsgesetz`**.
>
> **Runde 3 — „Ratsabstimmung: Das Notstandsgesetz“**
> - **Diskussion am Tisch:** Anna & David versprechen laut, für Ordnung zu stimmen. Ben fragt Clara laut: *„Wir stimmen dagegen, abgemacht?“* Clara nickt scheinheilig — und tippt auf ihrem Handy **heimlich auf „Dafür“ + 1 Einfluss**!
> - **Auflösung:** Das Gesetz geht durch! **Anna & David** haben ihren Pakt gehalten (+2 Einfluss beide). Auf Bens Handy erscheint privat: **„Clara (Haus Rabenfels) hat euren Pakt in Runde 3 gebrochen!“** Ben ruft empört über den Tisch: *„Verräterin!“* — und in Runde 4 steht als öffentlicher Rückbezug: *„Ein geheimer Pakt wurde in der ersten Abstimmung gebrochen — der Hof flüstert über Wortbruch!“*

---

## 8. Konkreter Engine-Bedarf für `court_treason_v3`

Damit `murder_express_v3` **unverändert** bleibt und `court_treason_v3` sauber auf derselben v3-Engine läuft, brauchen wir folgende gezielte Erweiterungen:

1. **Optionaler Story-Modus `story.mechanics` (z. B. `mode: "intrigue"`):**
   - Deaktiviert `manifestTraits` / `murderer`-Zwang (kein Mörder nötig!).
   - Aktiviert **Einfluss pro Spieler (`playerInfluence`, Start z. B. 3, Bereich 0–12)** — privat exakt sichtbar, für andere nur als 4-Stufen-Label (*Schwach / Etabliert / Mächtig / Dominierend*).
2. **Pakt-System (`actionType: "offer_pact" | "respond_pact"`):**
   - Maximal 1 Pakt-Angebot pro Spieler und Runde; maximal 2 aktive Pakte pro Spieler.
   - Pakte sind strikt privat (`graphPrivate.pacts`: eingehende Angebote, aktive Pakte, gehaltene/gebrochene Historie). **Kein Leak** an Unbeteiligte (Tests!).
   - In Abstimmungsrunden (`council_vote` / markierte Knoten) prüft `resolveNode` automatisch gehaltene vs. gebrochene Pakte, verteilt Einfluss-Boni/Strafen, setzt ggf. globales Flag `pakt_gebrochen` + Rückbezug-Text und protokolliert alles fürs Finale.
3. **Neuer Interaktionsmodus `council_vote` (Ratsabstimmung mit Einfluss-Einsatz):**
   - Spieler wählen geheim eine Option (oder in R10 einen Spieler als Thronkandidaten) **und optional `spendInfluence: 0 | 1 | 2`**.
   - Stimmgewicht = `1 + spendInfluence`. In der Auszählung erscheinen Gesamtzahlen, nicht wer heimlich wie gestimmt hat — erst im Finale wird das Abstimmungs- & Pakt-Dossier gelüftet!
4. **Mehrere Gewinner (`winnerPlayerIds` / `multiWinner` im Finale):**
   - Endings unterstützen Bedingungen wie `topVotedHasIntactPact`, `anyPactBroken`, `minInfluence` sowie Auswertung von `winners: "topVotedAndPactPartner" | "noBrokenPacts" | "highestInfluence"`.
5. **Angepasste Textlängen-Grenzen (Story-konfigurierbar oder `50–130` für `publicNarrative`):**
   - Vorschlag: `TEXT_LIMITS` erlaubt künftig `publicNarrative: [50, 130]`, `resolutionText: [28, 75]`, `secretText: [15, 55]` (und optional per Story strenger, z. B. `max: 90` für die beiden neuen Stories). Dadurch bleibt `murder_express_v3` (70–95 Wörter) 100 % grün, und die neuen Stories erreichen die gewünschten knackigen **50–90 Wörter**!
6. **Die drei Gesetze (Bewertung):**
   - Gesetz 1 (10 Runden) & Gesetz 2 (1 Ast pro Runde) bleiben beim Königshof **100 % unverändert**.
   - Gesetz 3 (Rundenbudget): Erweiterung um konfigurierbare Story-Variablen (`stabilitaet`, `unruhe`, jeweils Budget −15…+20, Bereich 0–100), sodass der Validator alle Variablen jeder Story mit festen Rundenbudgets prüft.
7. **Client-UI (`StoryGameShell.tsx` & `StoryNotebookModal.tsx`):**
   - Bei `mode: "intrigue"` zeigt der Client statt „Bordkarten“ und „Beweislage“ die **Einfluss-Leiste**, den **Pakt-Tab** (Pakte anbieten / annehmen / gehaltene & gebrochene Pakte sehen) sowie den **Einfluss-Regler (0 / +1 / +2 Stimmen)** bei Ratsabstimmungen.
   - Express-Anzeigen (Bordkarten, Detektiv-Beweislage) werden im Königshof ausgeblendet.
