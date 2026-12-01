# Story-Konzept: Der Verrat am Königshof (v3 — Eigenständiges Intrigen- & Machtspiel)

**Status:** Freigegeben mit Nachbesserungen (01.12.2026, siehe `docs/story/FREIGABE_EIGENSTAENDIG.md`) — **Nachbesserungen vollständig eingearbeitet**
**Ziel-Datei (Schritt 3):** `api/src/games/stories/court_treason_v3.json` (ID: `court_treason_v3`)
**Spielerzahl:** 4–8 Spieler · **Zieldauer:** 30–35 Minuten · **Format:** `graph` (Story-Engine v3 + Intrigen-Erweiterung)

---

## 0. Abgrenzung zum Mitternachts-Express („Was ist anders?“)

| Dimension | Mord im Mitternachts-Express (Krimi) | Der Verrat am Königshof (Intrigen- & Machtspiel) |
|---|---|---|
| **Kernmechanik** | Verdeckte Deduktion: 3 Spur-Säulen sammeln, Falschspuren entlarven, einen Mörder finden. | **Bündnisse, Einfluss & Verrat:** Geheime Pakte anbieten/annehmen/offen kündigen/brechen, Einfluss in Ratsabstimmungen einsetzen, politisch überleben. |
| **Siegbedingung** | Binär: Passagiere gewinnen (Mörder gefasst) ODER Verräter gewinnt (entkommen/Chaos). | **Mehrere Gewinner & Machtziele:** Doppelkrone (2er-Bündnis), Schattenregentschaft, Alleinherrschaft oder Stabiler Kronrat (alle Treuen) — oder Bürgerkrieg. Jedes Haus hat ein eigenes politisches Ziel. |
| **Rolle der Abstimmungen** | Verdächtigungs-Votes (R3, R10): „Wer ist der Mörder?“ | **Geheime Ratsabstimmungen mit Einfluss-Gewicht (R3, R6, R9, R10):** Gesetze, Machtämter und Krönung. Man kann öffentlich zustimmen und geheim das Gegenteil wählen — oder 0/+1/+2 Einfluss auf seine Stimme legen. |
| **Art der Hinweise** | Forensische Indizien + 3-Merkmals-Bordkarten-Matrix (eindeutiger Täter). | **Keine Merkmals-Matrix, kein Mörder.** Stattdessen **Dossiers & Gerüchte** über Machtziele, Schulden und Hebel anderer Häuser — reine Verhandlungsmasse am Tisch. |
| **Graph-Form** | Zopf mit 16 Knoten über 10 Runden: `[1, 2, 1, 2, 2, 2, 1, 2, 2, 1]` | **Macht-Spirale mit 3-Wege-Krise** (16 Knoten, 10 Runden): `[1, 1, 2, 2, 3, 1, 2, 2, 1, 1]` — keine frühe Einzel-Verdächtigung, sondern 3 getrennte Macht-Arenen in R5 (*Schatzkammer*, *Burggarde*, *Hohe Kirche*). |

---

## 1. Prämisse & Schauplatz

**Winter auf Burg Rabenstein.** König Aldric stirbt nach langer Krankheit **ohne versiegeltes Testament**. Noch bevor die Glocken im Tal geläutet werden, sperrt der Kronrat die Burg ab: Bis Mitternacht muss feststehen, **wer künftig das Reich lenkt** — ein neues Königshaus, ein mächtiges Doppel-Bündnis oder ein starker Rat.

Kein Mörder sitzt im Saal — stattdessen sitzen **4 bis 8 ehrgeizige Adelshäuser** an derselben langen Eichentafel. Niemand hat allein genug Stimmen für die Krone (Selbstwahl in Runde 10 ist verboten!). Wer gewinnen will, muss **geheime Pakte schmieden**, Einfluss im richtigen Moment ausspielen und entscheiden, wem man am Tisch wirklich vertrauen kann — und wann ein sauberer Verrat mehr einbringt als Treue.

### 4 Hof-Institutionen (NPCs als politische Hebel, nicht als Krimi-Zeugen)

| Institution / Figur | Was sie kontrolliert | Wie sie auf die Häuser reagiert |
|---|---|---|
| **Schatzmeisterin Klara von Berg** | Goldreserven & Steuerrecht | Stützt das Haus, das in Akt I/II finanzielle Ordnung sichert; verweigert verschuldeten Häusern Kredite. |
| **Hauptmann Garret (Burggarde)** | Schwerter, Fallgitter & Ordnung | Bleibt neutral, solange *Unruhe < 65*; stellt sich hinter die Fraktion, die die Garde bezahlt oder ehrt. |
| **Erzkanzler Oswin** | Kronarchiv & Krönungssiegel | Kennt die geheimen Schulden der Häuser — liefert Dossiers an Häuser, die sich in Akt II durchsetzen. |
| **Äbtissin Hildegard (Hohe Kirche)** | Legitimität & Volkstreue | Verleiht dem Thronanwärter moralisches Gewicht — prangert Paktbrecher ab dem ersten Bruch öffentlich im Rat an. |

### 3 politische Ausgangslagen (`caseVariants` — Wiederspielbarkeit)

Beim Spielstart lost der Server eine von drei **Hof-Krisen** aus, die Motiv, Druckpunkte und Fokus der Dossiers bestimmt:

| Variante | ID | Ausgangslage | Effekt auf das Machtspiel |
|---|---|---|---|
| **A: Die leere Schatzkammer** | `leere_kasse` | Der verstorbene König hinterließ massive Kriegsschulden. | Steuer- und Handelsbeschlüsse dominieren Akt I/II; Schatzmeisterin Klara hält den Schlüssel zum Gold. |
| **B: Das Heer vor den Toren** | `heer_vor_toren` | Nachbarfürsten sammeln Truppen an der Grenze. | Burggarde und *Reichsstabilität* stehen im Zentrum; zu viel Streit treibt schnell in den Bürgerkrieg. |
| **C: Das umstrittene Konzil** | `streit_konzil` | Kirche und Adel ringen um das Krönungsrecht. | Äbtissin Hildegard deckt gebrochene Schwüre besonders hart auf; Legitimität zählt in Akt III doppelt. |

---

## 2. Kernmechanik: Exakte Pakt-Regeln, Einfluss & Ratsabstimmungen

### A. Begrenzte Handy-Zeit: Pakt-Runden (`pactRounds: [2, 4, 7]`)
Damit am Tisch **mehr geredet als getippt** wird, sind Pakt-Aktionen (Anbieten, Annehmen, Ablehnen, offenes Kündigen) **ausschließlich in drei festen Verhandlungsrunden** freigeschaltet:
- **Runde 2 (*Nacht der Boten*):** Erste Bündnisse vor der ersten Ratsabstimmung (R3).
- **Runde 4 (*Kanzlei / Festmahl*):** Neuausrichtung nach dem ersten Abstimmungsergebnis und vor der 3-Wege-Krise (R5) & Konzil-Abstimmung (R6).
- **Runde 7 (*Edikt / Kompromiss*):** Finale Koalitionsbildung vor Akt III und der Krönung (R9–R10).

In allen übrigen Runden (`1, 3, 5, 6, 8, 9, 10`) ist das Pakt-Menü rein lesend (Übersicht eigener Pakte). Jeder Spieler darf pro Pakt-Runde **höchstens 1 Angebot senden** und gleichzeitig **höchstens 2 aktive Pakte** halten (davon maximal **1 Thron-Bündnis**).

### B. Exakte Definition der beiden Pakt-Arten

| Pakt-Art | Laufzeit | Wann gilt er als **gehalten**? | Wann gilt er als **gebrochen**? | Offene Kündigung? |
|---|---|---|---|---|
| **1. Stimm-Pakt** (`vote_pact`) | Gilt für **genau die nächste** Ratsabstimmung (`R3`, `R6` oder `R9`) und endet direkt nach deren Auswertung. | Beide Partner stimmen in jener Ratsabstimmung für **dieselbe Option (`choiceId`)** (bei beiden abgegebener Stimme). | Beide Partner geben eine Stimme ab, aber wählen **unterschiedliche Optionen**. *(Stimmt ein Partner wegen Timeout nicht ab, verfällt der Pakt neutral ohne Bruch.)* | Nicht nötig (läuft nach 1 Abstimmung aus). |
| **2. Thron-Bündnis** (`alliance`) | Gilt **dauerhaft bis zum Spielende (R10)**. Max. 1 aktives Thron-Bündnis je Spieler. | In jeder Ratsabstimmung (R6, R9) **keine gegensätzliche Stimme**, keine Verrats-Aktion gewählt, **und** in der Krönung (R10) stimmt mindestens ein Partner für den anderen (keiner stimmt gegen das Bündnis für einen Dritten, wenn der Partner für ihn gestimmt hat). | Sobald einer der beiden Partner (a) in R6/R9 explizit eine **als Verrat markierte Option** (`breaksAlliance: true`, z. B. *„Schatten-Coup“* in R7/R8) wählt, ODER (b) in R6/R9 eine andere Option wählt als der Partner, ODER (c) in R10 gegen die Abmachung für einen **Dritten** stimmt statt für seinen Bündnispartner. | **Ja!** In jeder Pakt-Runde (`R4` oder `R7`) kann ein Thron-Bündnis über `cancel_pact` **offen gekündigt** werden: beide Seiten erhalten sofort eine Meldung, der Pakt endet **ohne Bruch-Malus und ohne Verrats-Bonus**. |

### C. Warum Verrat NICHT die sichere dominante Strategie ist
Ein einzelner Paktbruch bringt zwar kurzfristig **+3 Einfluss** (gegenüber **+2 Einfluss** beim Halten), trägt aber **vier spürbare Gegenkosten**, die Dauer-Verrat unrentabel machen:
1. **Langfristiger Einfluss-Verlust:** Das Opfer erhält sofort privat die Nachricht *„[Name] hat euren Pakt in Runde X gebrochen!“* und warnt den Tisch. Mit einem enttarnten Verräter schließt kaum noch jemand Pakte ab — wer dagegen 2× treu hält, sammelt **+4 Einfluss** ohne Feinde.
2. **Kein Zugang zu den stärksten Siegen:** Wer jemals einen Pakt gebrochen hat (`brokenPactsGiven > 0`), ist von der **Doppelkrone** (Priorität 2) und vom **Stabilen Kronrat** (Fallback-Koalitionssieg) **ausgeschlossen**!
3. **Unruhe-Strafe (`unruhe +10` je Bruch):** Jeder gebrochene Pakt schürt das Misstrauen im Saal und treibt die globale *Hof-Unruhe* hoch — wer mehrfach bricht, riskiert den **Bürgerkrieg** (`unruhe >= 75`), bei dem **niemand** regiert.
4. **Hürde der Schattenregentschaft:** Das einzige reine Verräter-Ende (*Schattenregentschaft*) verlangt **gleichzeitig** ≥ 1 Paktbruch, **mindestens 7 Einfluss** UND **strikt mehr Einfluss** als der gekrönte R10-Sieger — ohne den Hof in den Bürgerkrieg zu stürzen. Verrat ist also ein scharfes Risiko-Werkzeug, keine Gratis-Strategie! *(Wird im Playtest explizit gegengeprüft.)*

### D. Persönlicher Einfluss (`influence`) & Ratsabstimmungen (`council_vote`)
- **Start:** Jedes Haus startet mit **3 Einfluss** (`0–12`).
- **Einsatz in Ratsabstimmungen (R3, R6, R9, R10):** Jedes Haus wählt geheim seine Option (bzw. in R10 einen Thronkandidaten) **und** legt optional **0, 1 oder 2 Einfluss** darauf → Stimmgewicht = **`1 + spendInfluence`**. Der eingesetzte Einfluss wird sofort abgezogen.
- **Sichtbarkeit:** Den eigenen Einfluss sieht man exakt (`5 Einfluss`); bei anderen Häusern sieht man nur eine grobe 4-Stufen-Machtanzeige (*Schwach 0–2 · Etabliert 3–5 · Mächtig 6–8 · Dominierend 9–12*).

### E. Exakte Regeln der Krönungsabstimmung in Runde 10
- **Selbstwahl verboten:** Ein Spieler darf in R10 **nicht für sich selbst** stimmen (`targetPlayerId !== self`). Um die Krone zu gewinnen, braucht man zwingend mindestens einen Verbündeten oder Königsmacher am Tisch!
- **Abwesende / Nicht-Abstimmer:** Wer in R10 (z. B. nach Timeout oder Verlassen) keine Stimme abgibt, trägt **0 Stimmen** bei — keine automatische Zufallsstimme.
- **Patt-Auflösung:** Haben zwei oder mehr Häuser in R10 exakt dasselbe Gesamt-Stimmgewicht, entscheidet der **höhere verbleibende Einfluss** nach Abzug des R10-Einsatzes. Bleibt es auch danach unentschieden (oder stimmte niemand ab), gibt es keinen eindeutigen Monarchen → die Enden-Prüfung fällt sauber auf **`stabiler_kronrat`** (bzw. `buergerkrieg` bei hoher Unruhe) zurück.

### F. Öffentliche Hof-Spannung (`stabilitaet`, `unruhe`)
- **Reichsstabilität (`0–100`, Start `60`, Budget −15…+20/Runde):** Sinkt bei Blockaden und Coups, steigt bei Kompromissen.
- **Hof-Unruhe (`0–100`, Start `15`, Budget −15…+20/Runde):** Steigt bei offenen Konflikten und jedem Paktbruch (+10).
- Beide erscheinen oben in `StoryGameShell` als qualitative 4-Stufen-Anzeige ohne Rohzahlen.

---

## 3. Rollen: 4–8 Hohe Häuser mit eigenen Machtzielen

Keine „Guten vs. Bösen“-Aufteilung! Jedes Haus hat `allegiance: "house"` und ein individuelles Machtziel:

| # | Haus (`id`) | Ab Sp. | Charakter & Hebel | Eigenes Machtziel (Bonus +30 Pkt.) | Start-Dossier |
|---|---|---|---|---|---|
| 1 | **Haus Nordwall** (`nordwall`) | **4** | Traditionelle Kronanwärter, stark bei der Burggarde. | **Krone gewinnen** (Alleinherrschaft oder Doppelkrone) ODER am Ende ≥ 6 Einfluss halten. | Kennt die geheime Forderung von Hauptmann Garret. |
| 2 | **Haus Goldbach** (`goldbach`) | **4** | Reiche Handelsfürsten, kontrollieren Kredite & Zölle. | **Mindestens 6 Einfluss** am Ende halten UND die Schatzkammer- oder Handels-Spur beeinflussen (`handel_frei` oder `schatz_kontrolliert`). | Kennt ein finanzielles Druckmittel aus der Hofkasse (`{{case:motiveShort}}`). |
| 3 | **Haus Rabenfels** (`rabenfels`) | **4** | Meister der Diplomatie & Schattenkanzlei. | **Mindestens 1 Pakt brechen** UND Bürgerkrieg verhindern (`unruhe < 75`). | Kennt Erzkanzler Oswins geheime Archiv-Lücke. |
| 4 | **Haus Silberquell** (`silberquell`) | **4** | Bewahrer der Krone, beliebt bei Kirche und Volk. | **Bürgerkrieg verhindern** (`unruhe < 75`) UND **mindestens 1 Pakt halten** (ohne selbst je zu brechen). | Kennt Äbtissin Hildegards Schwur-Bedingung. |
| 5 | **Haus Eisenhart** (`eisenhart`) | **5** | Militärische Grenzmark, ungeduldig und direkt. | **Burggarde gewinnen** (`garde_loyal`) ODER Teil eines klaren Sieger-Endes sein (nicht Bürgerkrieg). | Kennt die Truppenlage vor den Toren (`{{case:evidenceObject}}`). |
| 6 | **Haus Morgenstern** (`morgenstern`) | **6** | Junge Reformer gegen Alleinherrschaft. | **Doppelkrone oder Stabiler Kronrat** als Ausgang (keine Alleinherrschaft!). | Kennt die Stimm-Tendenz der niederen Häuser. |
| 7 | **Haus Falkenhorst** (`falkenhorst`) | **7** | Alte Erzrivalen von Nordwall, geschickte Königsmacher. | **Haus Nordwall regiert nicht allein**, und eigenes Haus hat ≥ 5 Einfluss. | Weiß, wer Haus Nordwall spielt (`{{rolePlayer:nordwall}}`). |
| 8 | **Haus Schwanensee** (`schwanensee`) | **8** | Stille Vermittler mit geheimer Archiv-Verbindung. | **Keinen eigenen Pakt gebrochen** UND mindestens 1 Pakt bis zum Ende gehalten. | Kennt ein brisantes Dossier aus Oswins Geheimfach. |

### Was passiert bei 4 Spielern?
- Aktiv sind die 4 Grundhäuser: **Nordwall** (Krone), **Goldbach** (Einfluss & Handel), **Rabenfels** (gezielter Bruch ohne Bürgerkrieg), **Silberquell** (Stabilität & Treue). Da sich niemand in R10 selbst wählen darf, entsteht sofort echter Verhandlungsdruck!

---

## 4. Graph-Skizze: 10 Runden, 16 Knoten, 3-Wege-Machtkrise

**Knoten pro Runde:** `[1, 1, 2, 2, 3, 1, 2, 2, 1, 1]` (Express: `[1, 2, 1, 2, 2, 2, 1, 2, 2, 1]`).

```mermaid
flowchart TD
    R1["R1: Der leere Thron (Auftakt)"]
    R2["R2: Nacht der Boten [Pakt-Runde 1]"]
    R3A["R3a: Ratsabstimmung — Das Notstandsgesetz (council_vote)"]
    R3B["R3b: Ratsabstimmung — Die Handelsfreiheit (council_vote)"]
    R4A["R4a: Die belagerte Kanzlei [Pakt-Runde 2]"]
    R4B["R4b: Das Festmahl der Bündnisse [Pakt-Runde 2]"]
    R5A["R5a: Arena 1 — Die Schatzkammer (Klara)"]
    R5B["R5b: Arena 2 — Die Burggarde (Garret)"]
    R5C["R5c: Arena 3 — Die Hohe Kirche (Hildegard)"]
    R6["R6: Große Konzil-Abstimmung (council_vote + Pakt-Prüfung)"]
    R7A["R7a: Das gestürzte Edikt [Pakt-Runde 3]"]
    R7B["R7b: Der goldene Kompromiss [Pakt-Runde 3]"]
    R8A["R8a: Die Klingen im Burghof (Krise am Tor)"]
    R8B["R8b: Das Geheimkabinett (Letzte Weichen)"]
    R9["R9: Vorabend der Krönung (council_vote — Wahlordnung)"]
    R10["R10: Die Krönung (council_vote — Spielerwahl, keine Selbstwahl)"]
    END(["EVALUATE_ENDING (5 Macht-Enden in fester Reihenfolge)"])

    R1 --> R2
    R2 -->|"Fokus Ordnung/Garde"| R3A
    R2 -->|"Fokus Gold/Freiheit"| R3B
    R3A -->|"Gesetz beschlossen & kein Bruch"| R4B
    R3A -->|"Paktbruch / Blockade"| R4A
    R3B -->|"Handel frei & kein Bruch"| R4B
    R3B -->|"Paktbruch / Blockade"| R4A
    R4A -->|"Schatzkammer öffnen"| R5A
    R4A -->|"Burggarde rufen"| R5B
    R4B -->|"Klara umwerben"| R5A
    R4B -->|"Hildegard gewinnen"| R5C
    R5A --> R6
    R5B --> R6
    R5C --> R6
    R6 -->|"Paktbruch / Unruhe >= 50"| R7A
    R6 -->|"Stabiler Beschluss"| R7B
    R7A -->|"Eskalation / Coup"| R8A
    R7A -->|"Einlenken"| R8B
    R7B -->|"Schatten-Coup"| R8A
    R7B -->|"Bündnis festigen"| R8B
    R8A --> R9
    R8B --> R9
    R9 --> R10
    R10 --> END
```

### Geplante Rückbezüge (aus gebrochenen & gehaltenen Versprechen)
1. **R3 → R4:** Wurde in R3 ein geheimer Stimm-Pakt gebrochen → `r4a_belagerte_kanzlei` mit Rückbezug *„Ein Wortbruch in der ersten Abstimmung vergiftet den Saal — jemand hat seinen Partner verraten!“*
2. **R4 → R5:** Die gewählte Institution öffnet 1 von 3 komplett verschiedenen Arenen (`schatz_kontrolliert`, `garde_loyal`, `kirche_segen`).
3. **R5 → R6:** Kirchensegen dämpft Verrat; Garde-Kontrolle hält die Unruhe im Zaum.
4. **R6 → R7:** Die Konzil-Abstimmung prüft alle Stimm-Pakte & Thron-Bündnisse → Bruch führt zu `r7a_gestuerztes_edikt`, Treue zu `r7b_goldener_kompromiss`.
5. **R7/R8 → R9:** Ein gewagter Schatten-Coup in R7/R8 treibt das Reich in `r8a_klingen_burghof` und stellt in R9 die Entscheidung *Notfrieden vs. Machtprobe*.
6. **R10 → Finale:** Vollständige öffentliche **Pakt- & Stimm-Chronik**: Alle Angebote, gehaltenen Bündnisse, offenen Kündigungen, Verrate und Einfluss-Einsätze kommen ans Licht!

---

## 5. Enden-Reihenfolge (strikt von oben nach unten geprüft, inkl. `fallback`)

| Priorität | Ende (`id`) | Exakte Bedingung | Gewinner & Belohnung |
|---|---|---|---|
| **1** | **Bürgerkrieg auf Burg Rabenstein** (`buergerkrieg`) | `unruhe >= 75` ODER `stabilitaet <= 20` | **Niemand regiert** (`winnerAllegiance: "none"`, +15 Ehrenpunkte alle; persönliche Ziele ohne Bürgerkriegs-Klausel können noch Bonus retten). *Krise schlägt Politik!* |
| **2** | **Doppelkrone — Das siegreiche Bündnis** (`doppelkrone`) | Eindeutiger R10-Sieger (inkl. Einfluss-Tiebreak) hat ein **intaktes Thron-Bündnis** mit einem Partner, der ihn in R10 gewählt hat (`topVotedHasIntactAlliance: true`). | **Beide Bündnispartner gewinnen gemeinsam!** (+85 Punkte beide) |
| **3** | **Schattenregentschaft** (`schattenregentschaft`) | Ein Haus mit `brokenPactsGiven >= 1` hat **≥ 7 Einfluss** UND **strikt mehr Einfluss** als der R10-Sieger (`shadowHouseWins: true`). | **Das mächtigste Schattenhaus** (+85 Punkte) lenkt die Puppenkrone; der formale R10-Sieger erhält +35 Punkte. |
| **4** | **Alleinherrschaft auf dem Eisenthron** (`alleinherrschaft`) | Eindeutiger R10-Sieger (inkl. Einfluss-Tiebreak), ohne intaktes Thron-Bündnis (`hasUniqueTopVoted: true`). | **Dieses eine Haus** (+90 Punkte) regiert allein. |
| **5 (Fallback)** | **Der Stabile Kronrat** (`stabiler_kronrat`) | **Bedingungsloses Fallback** (greift bei vollständigem Patt in R10 oder fehlenden Stimmen bei stabiler Lage). | **Alle Häuser mit `brokenPactsGiven === 0`** gewinnen gemeinsam (+70 Punkte); haben alle mindestens 1 Pakt gebrochen, regiert ein Not-Konzil (+30 Punkte alle). |

---

## 6. Tempo-Plan & Textlängen (Apple 1.4.3 & Handy-Lesbarkeit)

- **Textlängen (streng geprüft durch `strictText: true`):**
  - `publicNarrative`: **50–90 Wörter** (~15 Sek. Vorlesezeit am lauten Partytisch)
  - `resolutionText`: **28–65 Wörter**
  - `secretText`: **15–45 Wörter**
- **Gesamtdauer:** ~28–35 Min (Setup 3 Min + 10 knackige Runden; Pakt-Interaktion nur in R2, R4, R7).
- **Apple 1.4.3:** Jeder Hof-Hook verlangt max. 1 Schluck (Wasser zählt genauso), erlaubt immer Joker **und** eine gleichwertige rhetorische Alternative (z. B. *„Ein anderes Haus öffentlich loben oder herausfordern“*). Keine Belohnung für Menge/Tempo, nichts Sexuelles, keine drastische Gewalt.

---

## 7. Beispiel-Transkript (Runde 1–3, 4 Spieler)

> **Runde 1 — „Der leere Thron“**
> *Öffentlich (62 Wörter):* „König Aldric starb heute Nacht ohne Testament. Im Thronsaal von Burg Rabenstein flackern die Fackeln über der leeren Krone. Hauptmann Garret riegelt die Tore ab, während Schatzmeisterin Klara nervös die leeren Kriegskassen meldet. Bis Mitternacht bestimmt der Kronrat, wer das Reich lenkt. Niemand darf sich am Ende selbst wählen — sucht Verbündete, bevor andere euch zuvorkommen.“
> - **Am Tisch:** Kurze Eröffnungsrunde ohne Pakt-Klicks; alle stimmen ab, ob der Rat ruhig beginnt oder sofort Druck macht.
>
> **Runde 2 — „Nacht der Boten“ *(Pakt-Runde 1)***
> - **Am Tisch & geheim:** Anna (*Nordwall*) bietet David (*Silberquell*) ein **Thron-Bündnis** an → David nimmt an. Clara (*Rabenfels*) bietet Ben (*Goldbach*) einen **Stimm-Pakt** für R3 an → Ben nimmt an.
> - **Wahl:** Mehrheit wählt das *Notstandsgesetz* als ersten Tagesordnungspunkt → `r3a_notstandsgesetz`.
>
> **Runde 3 — „Ratsabstimmung: Das Notstandsgesetz“ *(council_vote)***
> - **Verhandlung am Tisch:** Ben fragt Clara: *„Wir stimmen dagegen, abgemacht?“* Clara lächelt — und tippt heimlich **„Dafür“ + 1 Einfluss**!
> - **Auflösung:** Das Gesetz passiert den Rat! **Anna & David** bleiben intakt (+2 Einfluss beide). **Clara** bricht ihren Stimm-Pakt mit Ben (+3 Einfluss für Clara, −1 für Ben, Hof-Unruhe +10). Auf Bens Handy erscheint privat: *„Clara (Haus Rabenfels) hat euren Stimm-Pakt gebrochen!“* — Ben deckt es laut am Tisch auf, und in Runde 4 startet `r4a_belagerte_kanzlei` mit einem direkten Rückbezug!

---

## 8. Konkreter Engine-Bedarf für `court_treason_v3`

1. **`story.mechanics` (`mode: "intrigue"`):**
   - Deaktiviert `manifestTraits`/`murderer`-Pflicht.
   - Aktiviert `playerInfluence` (Start `3`, Grenzen `0–12`), `pactRounds: [2, 4, 7]`, konfigurierbare `variableBudgets` (`stabilitaet`, `unruhe`) und `textLimits` (`publicNarrative: [50, 90]`, `resolutionText: [28, 65]`, `secretText: [15, 45]`).
2. **Pakt-Aktionen (`offer_pact`, `respond_pact`, `cancel_pact`):**
   - Nur in `pactRounds` erlaubt (sonst `409 PACT_ROUND_CLOSED`).
   - Max. 1 Angebot/Runde/Spieler, max. 2 aktive Pakte, max. 1 aktives Thron-Bündnis.
   - Strikt privat (`graphPrivate.pacts`), kein Leak an Dritte!
3. **Interaktionsmodus `council_vote`:**
   - Geheime Wahl (`choiceId` ODER in R10 `targetPlayerId` mit `noSelfVote: true`) + `spendInfluence: 0 | 1 | 2`.
   - Automatische Auswertung aller Stimm-Pakte & Thron-Bündnisse bei `resolveNode` + private Bruch-Benachrichtigungen.
4. **Multi-Gewinner-Finale & Pakt-Dossier:**
   - `winnerPlayerIds`, `winnerNames`, `pactChronicle` im Finale-Objekt; feste Enden-Priorität inkl. bedingungslosem `fallback`.
5. **Client (`StoryGameShell.tsx` & `StoryNotebookModal.tsx`):**
   - Zeigt bei `mode: "intrigue"` Einfluss-Leiste, Hof-Barometer (Stabilität & Unruhe), Pakt-Tab (nur in Pakt-Runden schreibbar, sonst Übersicht) und Einfluss-Regler (`0 / +1 / +2`) bei Ratsabstimmungen; blendet Express-Bordkarten aus.
