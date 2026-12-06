# Playtest-Protokoll: Mord im Mitternachts-Express (v3)

**Datum:** 30.11.2026 · **Branch:** `feature/story-tiefe`
**Getestete Story:** `murder_express_v3` ([`api/src/games/stories/murder_express_v3.json`](../../api/src/games/stories/murder_express_v3.json))
**Umgebung:** Lokaler Cloudflare Worker (`wrangler dev`, `http://127.0.0.1:8787`, isolierte D1/Durable-Object-Instanzen) + lokale Expo-Web-App (`http://localhost:8081`).

---

## 1. Überblick der 3 vollständigen Durchläufe

| Durchlauf | Spieler | Fallvariante | Gewählter Pfad | Ende | Täter logisch auffindbar? | Rückbezüge gezündet | Geheimnis-Leaks (`othersVisibleRoles`) |
|---|---|---|---|---|---|---|---|
| **#1** | **4** | **Variante A** (*Das gestohlene Patent*, Blausäure) | Besonnen / Ermittlung (`r1→r2a→r3→r4a→r5b→r6a→r7→r8a→r9a→r10`) | **Wasserdicht überführt!** (`meisterdetektiv_triumph`, 8 Hinweise, Panik 0) | **Ja** (eindeutig 1 Treffer auf Bordkarten-Matrix) | **4** | **0** |
| **#2** | **4** | **Variante B** (*Die gefälschte Erbschaft*, Schürhaken) | Panik / Sabotage (`r1→r2b→r3→r4b→r5b→r6b→r7→r8b→r9b→r10`) | **Entgleisung am Teufelsjoch** (`entgleisung`, Panik 100, Misstrauen 95) | **Ja** (trotz Sabotage alle 3 Spur-Säulen zusammenführbar) | **2** | **0** |
| **#3** | **6** | **Variante C** (*Der Doppelagent*, Silber-Brieföffner) | Gemischt mit Schaffner & Komplize (`r1→r2a→r3→r4b→r5b→r6a→r7→r8b→r9a→r10`) | **Wasserdicht überführt!** (`meisterdetektiv_triumph`, 6 Hinweise, Panik 0) | **Ja** (eindeutig 1 Treffer trotz Komplize-Notbremse & Falschspur) | **3** | **0** |

---

## 2. Detail-Protokoll je Durchlauf

### Durchlauf 1 — 4 Spieler, Variante A (*Das gestohlene Patent*)
- **Rollen:** Anna (*Erbin*), Ben (*Leibarzt*), Clara (*Mörder*), David (*Meisterdetektiv*).
- **Dauer (Tisch-Schätzung):** ~34 Min (Setup 3 Min + 10 Runden mit kurzen 70–93-Wörter-Texten + 2 Diskussions-/Abstimmungsrunden + 3 Min Auflösung).
- **Warten:** Vor der jeweils letzten Abgabe zeigte `waitingNames` exakt den fehlenden Spieler (`Wartet auf: David`); direkt mit der letzten Stimme schaltete der Server ohne Verzögerung in `reveal`.
- **Deduktion & Notizbuch:**
  - R2: Detektiv teilte Wagen-Flügel mit Leibarzt (`Spur — Wagen-Flügel`).
  - R3: Mörder streute gefälschten Zustiegs-Zettel (`Gepäckzettel am Tatort`, ohne `isFake`-Leak!); Leibarzt teilte Mantel-Faser & Erbin teilte echten Zustiegsbahnhof mit Detektiv.
  - Ergebnis im Detektiv-Notizbuch: 5 Karten inkl. aller 3 echten Spur-Säulen → **genau 1 eindeutiger Treffer** auf der Bordkarten-Matrix (= tatsächlicher Mörder).
- **Gezündete Rückbezüge (4):**
  1. R2 → R3: *„Weil ihr in Runde 1 den Tatort gesichert habt, fallen Manipulationen am Tisch später besonders stark auf.“*
  2. R3 → R4: *„Euer erster Instinkt sitzt — der Druck zwingt die Ermittlung direkt in den Gepäckwagen.“*
  3. R4 → R5: *„Weil ihr in Runde 3 den Druck hochgehalten habt, wagt die Erbin die Flucht nach vorn.“*
  4. R7 → R8: *„Weil ihr in Runde 3 auf [Verdächtiger] gesetzt habt, lässt sich das Alibi jetzt hart prüfen.“*
- **Persönliche Ziele:** Erbin ✅, Leibarzt ✅, Meisterdetektiv ✅, Mörder ❌.

### Durchlauf 2 — 4 Spieler, Variante B (*Die gefälschte Erbschaft*)
- **Rollen:** Anna (*Leibarzt*), Ben (*Meisterdetektiv*), Clara (*Erbin*), David (*Mörder*).
- **Dauer (Tisch-Schätzung):** ~32 Min (etwas schneller, da ab R6 Panik-Pfad dominiert).
- **Pfad & Konsequenzen:**
  - R1 Razzia (`panik_start`) → R2 Tumult im Korridor (`r2_aufruhr`) → Mörder zertritt Moreaus Taschenuhr (`uhr_zerstoert` + `falschspur_gestreut`).
  - R3 falscher Verdacht auf Unschuldigen → R4 Spaltung im Speisewagen (`r4_speisewagen`) → R5 Schwarzes Buch → R6 Totalausfall im Tunnel (`r6_sabotage_strom`, Mörder verbrennt Akte) → R8 Meuterei → R9 Bremsversagen (`panik` erreicht 100) → Ende **Entgleisung am Teufelsjoch**.
- **Deduktion:** Selbst auf dem maximalen Chaos-Pfad waren alle 3 Spur-Säulen im Notizbuch rekonstruierbar (`solvableUniquely: true`), sodass die Gruppe bei besserem Panik-Management noch hätte gewinnen können.
- **Gezündete Rückbezüge (2):**
  1. R2 → R3: *„Weil in Runde 1 Panik im Gang ausbrach, konnte jemand im Gedränge die Taschenuhr unbemerkt zerdrücken.“*
  2. R6 → R7: *„Im Chaos des Stromausfalls konnte der Mörder unbemerkt Spuren im Ofen vernichten.“*
- **Persönliche Ziele:** Mörder ✅, Erbin ✅ (nie verdächtigt), Leibarzt ❌, Meisterdetektiv ❌.

### Durchlauf 3 — 6 Spieler, Variante C (*Der Doppelagent im Postwagen*)
- **Rollen:** Anna (*Leibarzt*), Ben (*Komplize*), Clara (*Mörder*), David (*Meisterdetektiv*), Eva (*Schaffner*), Felix (*Erbin*).
- **Dauer (Tisch-Schätzung):** ~38 Min (6 Spieler diskutieren intensiver über die 6 Bordkarten).
- **Besonderheiten ab 6 Spielern:**
  - Komplize kannte ab Start den Namen des Mörders (`{{rolePlayer:murderer}}`), zog in R7 heimlich die Notbremse (`notbremse_gezogen`, erhielt 2. Falschspur `clue_fake_accomplice`, Panik-Anzeige sprang sofort auf *„Unruhig“*).
  - Schaffner nutzte in R5 seinen Generalschlüssel (`technik_geprueft`).
  - Gruppe stabilisierte in R8 die Bremse (`r8_meuterei` → `r9_letzte_chance`) und überführte den Mörder in R10 mit 6 Hinweisen.
- **Gezündete Rückbezüge (3):**
  1. R2 → R3: *„Weil ihr in Runde 1 den Salonwagen abgeriegelt habt, konnte der Leibarzt ungestört arbeiten.“*
  2. R4 → R5: *„Nach der hitzigen Runde 3 bricht das offengelegte Testament endlich das Schweigen.“*
  3. R7 → R8: *„Ein Komplize an Bord hat kurz vor der Grenze die Notbremse gezogen!“*
- **Persönliche Ziele:** Leibarzt ✅, Meisterdetektiv ✅, Schaffner ✅, Komplize ❌, Mörder ❌, Erbin ❌ (wurde in R3 verdächtigt).

---

## 3. Live-Browser-UI-Prüfung (Expo Web `:8081` + lokaler Worker `:8787`)

Geprüft am 30.11.2026 im echten Browser mit neu registriertem Account (`storytest1`) + 3 Gästen (`Ben`, `Clara`, `David`, beigetreten über „Code eingeben“):

- **Story-Lobby (`MultiplayerLobbyModal`):** 4-stelliger Code (`FHG2`), Dauer (`~35 Min`), Spielerzahl (`4–8 Sp.`), Prämisse/Tagline und gesperrter Start-Button (`Noch 3 weitere Spieler nötig (min. 4)`) sauber gerendert; Live-Polling schaltete nach dem 4. Beitritt automatisch auf „Story starten“.
- **`StoryGameShell` (Party-Sticker-Design):** Top-Bar (`Beenden`, Titel + `Raum FHG2 · Runde 1/10`, gelber Notizbuch-Button `1`, `Beweisfoto`), Countdown-Leiste (`Akt 1 · Entscheidung`), 3-Spalten-Spannungsanzeige (`Panik`, `Misstrauen`, `Beweislage` ohne Rohzahlen), öffentliche Szene, einklappbarer Privatbereich (Rolle, Team-Badge, Joker-Stand, eigene Bordkarte, geheimes Ziel, Runden-Einblick) — **0 Layout-Überlappungen, 0 Console-Errors**.
- **`StoryNotebookModal`:** Stapelt im Web sauber **über** der `StoryGameShell` (RN-Web-Modal-Reihenfolge eingehalten); beide Tabs (`Hinweise (1)` und `Bordkarten (4)`) übersichtlich lesbar.
- **Apple 1.4.3 & Warte-Anzeige:** Tisch-Aktion bot alle 3 gleichwertigen Wege an; Klick auf *„Alibi in einem Satz laut sagen (statt Schluck)“* bestätigte den Hook ohne Schluck/Joker; nach Stimmabgabe stand klar *„Wartet auf: Ben, Clara, David“* sowohl in der Karte als auch in der Fußzeile.

---

## 4. Textlängen & Nachschärfungen aus dem Playtest

- **Textlängen:** Längste Szene über alle 16 Knoten ist Runde 1 mit **90–95 Wörtern**; alle übrigen Szenen liegen kompakt bei **70–77 Wörtern** (~15 s Lesezeit am Handy). Kein Text war zu lang; `validateGraph(..., { strictText: true })` meldet **0 Fehler, 0 Warnungen**.
- **Direkt nachgeschärft nach dem 1. Playtest-Lauf:**
  1. **Persönliches Ziel von Mörder & Komplize:** Prüfte anfangs `notFlag: "r3_taeter_verdacht"`, wodurch der Mörder in Durchlauf 3 trotz Überführung in R10 noch „Ziel erreicht“ bekam. Behoben durch neue Bedingung `endingNotAllegiance: "town"` in `storyGraph.ts` — im Nachtest waren alle Rollenziele 100 % konsistent.
  2. **Spannungs-Anzeige bei Notbremse:** Panik-Stufe 2 (*„Unruhig“*) greift jetzt ab `panik >= 15` (vorher 25), Stufe 3 ab 40, Stufe 4 ab 65 — damit springt der Panik-Balken bei einer `+20`-Sabotage (Notbremse) sofort sichtbar an.

---

## 5. Playtest-Protokoll Schritt 6: Königshof (`court_treason_v3`) & Haunted Manor (`haunted_manor_v3`)

Geprüft am 30.11.2026 gegen echte lokale Cloudflare-Worker-Instanzen (`startTestServer()` / Durable Object `GameRoom` + D1) über je 3 vollständige 10-Runden-Durchläufe (2× 4 Spieler, 1× 6 Spieler, alle 3 Fallvarianten je Story):

### Der Verrat am Königshof (`court_treason_v3`)

| Durchlauf | Spieler | Fallvariante | Pfad | Ende | Täter eindeutig deduzierbar? | Rückbezüge | Geheimnis-Leaks | Längster Text |
|---|---|---|---|---|---|---|---|---|
| **#1** | **4** | **Var A** (*Die Nachtschatten-Verschwörung*) | Besonnen (`r1→r2a→r3→r4a→r5b→r6a→r7→r8a→r9a→r10`) | **Verräter wasserdicht überführt!** (`kronrat_triumph`, 8 Hinweise, Panik 0) | **Ja** (1 Treffer auf Wappen-Matrix) | **4** (R3, R4, R5, R8) | **0** | 89 Wörter (R1) |
| **#2** | **4** | **Var B** (*Der Goldminen-Betrug*) | Chaos / Sabotage (`r1→r2b→r3→r4b→r5b→r6b→r7→r8b→r9b→r10`) | **Bürgerkrieg auf Burg Rabenstein** (`buergerkrieg`, Panik 100, Misstrauen 95) | **Ja** (alle 3 Spur-Säulen zusammenführbar) | **2** (R3, R7) | **0** | 89 Wörter (R1) |
| **#3** | **6** | **Var C** (*Das geraubte Erbe*) | 6-Spieler mit Kronprinzessin & Spion (`r1→r2a→r3→r4b→r5b→r6a→r7→r8a→r9a→r10`) | **Verräter wasserdicht überführt!** (`kronrat_triumph`, 8 Hinweise, Panik 0) | **Ja** (1 Treffer trotz falscher R3-Spur) | **3** (R3, R5, R8) | **0** | 89 Wörter (R1) |

- **Persönliche Ziele:** In Lauf #1 erreichen alle 3 loyalen Rollen ihr Ziel (`alchemist`, `cupbearer`, `inquisitor` ✅), `assassin` ❌; in Lauf #2 erreicht `assassin` sein Ziel ✅ (`80 pt`), die 3 loyalen Rollen ❌; in Lauf #3 verfehlt `cupbearer` nach R3-Verdacht sein Ziel (`neverSuspected`), während `inquisitor`, `alchemist` und `princess` treffen ✅.

### Escape the Haunted Manor (`haunted_manor_v3`)

| Durchlauf | Spieler | Fallvariante | Pfad | Ende | Besessener eindeutig deduzierbar? | Rückbezüge | Geheimnis-Leaks | Längster Text |
|---|---|---|---|---|---|---|---|---|
| **#1** | **4** | **Var A** (*Der Spiegel-Pakt*) | Besonnen (`r1→r2a→r3→r4a→r5b→r6a→r7→r8a→r9a→r10`) | **Der Fluch ist gebrochen!** (`bann_vollendet`, 8 Hinweise, Panik 0) | **Ja** (1 Treffer auf Expeditions-Matrix) | **4** (R3, R4, R5, R8) | **0** | 85 Wörter (R1) |
| **#2** | **4** | **Var B** (*Die Mitternachts-Glocke*) | Chaos / Sabotage (`r1→r2b→r3→r4b→r5b→r6b→r7→r8b→r9b→r10`) | **Das Haus versiegelt sich** (`haus_uebernimmt`, Panik 100, Misstrauen 95) | **Ja** (alle 3 Spur-Säulen zusammenführbar) | **2** (R3, R7) | **0** | 85 Wörter (R1) |
| **#3** | **6** | **Var C** (*Das versiegelte Gewächshaus*) | 6-Spieler mit Schlosswächter & Schatten-Flüsterer (`r1→r2a→r3→r4b→r5b→r6a→r7→r8b→r9a→r10`) | **Der Fluch ist gebrochen!** (`bann_vollendet`, 6 Hinweise, Panik 0) | **Ja** (1 Treffer trotz R7-Kerzen-Sabotage) | **4** (R3, R5, R6, R8) | **0** | 87 Wörter (R1) |

- **Persönliche Ziele:** In Lauf #1 erreichen alle 3 Expeditions-Rollen ihr Ziel (`medium`, `scholar`, `exorcist` ✅), `possessed` ❌; in Lauf #2 erreicht `possessed` sein Ziel ✅ (`80 pt`), die 3 anderen ❌; in Lauf #3 löste der 6-Spieler-Kultist in R7 den Spuk-Ausbruch (`r8_geist_bricht_los`) aus, die Gruppe rettete den Kreis in R8 (`r9_reliquien_check`) und brach den Fluch (`bann_vollendet`), wobei `exorcist` nach falschem R3-Verdacht realistisch sein persönliches Ziel verfehlte.

---

## 6. Vergleich `game_sessions` (v2 vs. v3) — nach Live-Gang ausfüllen

*(Sobald `feature/story-tiefe` deployed ist, Kennzahlen aus der Admin-Konsole / D1-Tabelle `game_sessions` hier nachtragen.)*

| Kennzahl (`game_sessions`) | v2 (historisch) | v3 (`murder_express_v3` / `court_treason_v3` / `haunted_manor_v3`) | Bewertung |
|---|---|---|---|
| Gestartete Sessions | *(historisch)* | *(nach Live-Gang)* | — |
| Median-Dauer (Min) | ~18–25 Min (Spielbericht §3) | Ziel: 30–40 Min | — |
| Abschlussquote (%) | *(historisch)* | Ziel: > 60 % | — |
| Häufigste Abbruch-Szene | *(historisch)* | *(nach Live-Gang)* | — |
| Joker-Nutzung (%) | n/a (v2 hatte keine Joker) | Ziel: 20–50 % | — |

---

## 7. Playtest-Protokoll Eigenständigkeit (`feature/story-eigenstaendig`, 01.12.2026)

Geprüft am **01.12.2026** auf Branch `feature/story-eigenstaendig` nach vollständiger Neugestaltung von **Der Verrat am Königshof** (`court_treason_v3`, Modus `intrigue`, 10 Runden) und **Escape the Haunted Manor** (`haunted_manor_v3`, Modus `escape`, 8 Runden, 100 % Co-Op).

**Umgebung:**
- **6 vollständige E2E-Durchläufe** gegen echte lokale Cloudflare-Worker-Instanzen (`startTestServer()` / Durable Object `GameRoom` + D1, isolierte Session-Datenbanken).
- **Live-Browser-UI-Playtests** im echten Browser gegen den lokalen Cloudflare Worker (`wrangler dev` auf `http://127.0.0.1:8787`) und die lokale Expo-Web-App (`http://localhost:8081`) für beide Stories mit 4 Spielern (`storytest1` im Browser + `Ben`, `Clara`, `David`).

### 7.1 Überblick der 6 vollständigen E2E-Durchläufe (gemessene Laufzeiten)

| Durchlauf | Story & Modus | Spieler | Strategie / Szenario | Gemessene API/E2E-Dauer | Ergebnis / Ende | Rückbezüge | Geheimnis-Leaks |
|---|---|---|---|---|---|---|---|
| **K1** | `court_treason_v3` (`intrigue`, 10 R.) | **4** | Treues Thron-Bündnis (`Anna↔Ben` R2) + Stimm-Pakt (`Clara↔David` R4), R10 Krönung mit Stimmgewicht | **1.320 ms** | **Die Doppelkrone — Triumph des Bündnisses!** (`doppelkrone`, 2 Sieger: `Anna & Ben`) | **3** | **0** |
| **K2** | `court_treason_v3` (`intrigue`, 10 R.) | **4** | **Dauer-Verrat-Test:** Anna schließt in R2, R4, R7 Pakte und bricht jeden einzelnen | **1.311 ms** | **Alleinherrschaft** (`Clara` gewinnt, Anna verliert mit Einfluss 4 & Ziel ❌; bei beidseitiger Eskalation im Kontrolllauf: **Bürgerkrieg**, Unruhe 85, Niemand gewinnt) | **4** | **0** |
| **K3** | `court_treason_v3` (`intrigue`, 10 R.) | **6** | Gemischte Hofrunde (6 Häuser inkl. Schatzmeister & Marschall), **offene Kündigung** (`cancel_pact`) in R7 ohne Verrat | **2.298 ms** | **Alleinherrschaft auf dem Eisenthron!** (`alleinherrschaft`, Sieger: `Eva`, Unruhe 0) | **3** | **0** |
| **M1** | `haunted_manor_v3` (`escape`, 8 R.) | **4** | Saubere Co-Op-Flucht: R2 2-Raum-Split, R3 2-Raum-Rätsel, R4 3-Raum-Split, R5 3-Raum-Rätsel, R7 Altar, R8 Bann | **1.296 ms** | **Der Fluch ist gebrochen — Alle frei!** (`fluch_gebrochen`, Licht 100, Siegel 6, 0 Eingeschlossene) | **6** | **0** |
| **M2** | `haunted_manor_v3` (`escape`, 8 R.) | **4** | **Falle & Selbst-Ausbruch:** R6 Gewalt-Falle sperrt 1 Spieler ein; Eingeschlossener liest Wand-Einblick und nutzt aktiven Ausbruch (`eigener_ausbruch`) in R7 | **1.281 ms** | **Knapp entkommen — Alle im Regen!** (`knapp_entkommen`, Licht 100, Siegel 6, alle 4 entkommen) | **6** | **0** |
| **M3** | `haunted_manor_v3` (`escape`, 8 R.) | **6** | **Große Expedition (0 Verräter):** 6 Team-Rollen inkl. neuer **Botanikerin** (`botanist`) mit Wintergarten-Bonus, 12 geteilte Raum-Funde | **1.948 ms** | **Der Fluch ist gebrochen — Alle frei!** (`fluch_gebrochen`, Licht 100, Siegel 6, alle 6 Ziele ✅) | **6** | **0** |

### 7.2 Balance-Prüfung: Gewinnt „immer verraten“ im Königshof?

**Klare Antwort: Nein.** Im Dauer-Verrat-Lauf **K2** (und dem zusätzlichen Chaos-Kontrolllauf) scheiterte die Dauer-Verrat-Strategie aus drei ineinandergreifenden Gründen:
1. **Gegenkoalition in Runde 10 (`noSelfVote: true`):** Wer wiederholt bricht, darf sich in der Krönung nicht selbst wählen und verliert jede Chance auf die Doppelkrone — die geschädigten Häuser bündeln ihre Stimmen gegen den Verräter (in K2 gewinnt Clara mit 120 Punkten, Anna landet bei 25 Punkten und verfehlt ihr Hausziel).
2. **Bürgerkriegs-Schwelle (`unruhe >= 80`):** Jeder Paktbruch hebt `unruhe` um +10. Eskalieren mehrere Häuser gleichzeitig, stürzt das Reich bei `unruhe >= 80` in den **Bürgerkrieg** — dann verliert auch der Verräter selbst!
3. **Treue zahlt sich kumulativ aus:** Gehaltene Stimm-Pakte (+2 Einfluss) und ein intaktes Thron-Bündnis sichern in K1 beiden Partnern (`Anna & Ben`) den vollen Sieg (`doppelkrone`, je 115 Punkte) bei minimaler Unruhe.

### 7.3 Realistische Live-Browser-UI-Prüfung (01.12.2026)

Gemessen im echten Browser gegen `http://localhost:8081` + `http://127.0.0.1:8787`:
- **Gesamtdauer Live-Browser-Durchgang Königshof (Raum `JQXS`, Lobby → R1 → R2 Pakt → R3 gewichtete Abstimmung):** ~2 Min 42 s aktive Interaktionszeit (entspricht bei realer Tisch-Diskussion über 10 Runden inkl. 3 Pakt-Runden der Ziel-Tischdauer von **~30–35 Min**).
  - Bestätigt: Status-HUD (`Reichsstabilität`, `Hof-Unruhe`, `Einfluss: 3`, `0/2 Pakte`, `Pakt-Runden: 2, 4, 7`), Privatbereich (`Haus Nordwall`, `Geheimes Hausziel`), R2-Statuswechsel (`Pakt-Runde offen →`), modal-gestapeltes **Hof-Dossier & Geheim-Pakte** mit erfolgreichem **Thron-Bündnis**-Angebot an Ben, R3 **Einfluss-Einsatz** (`−1 (+1 St.)` → `Stimmgewicht: 2×`, Einfluss sinkt direkt von 3 auf 2). **0 Console-Errors.**
- **Gesamtdauer Live-Browser-Durchgang Haunted Manor (Raum `QWTV`, Lobby → R1 → Raumkarte → R2 Raum-Aufteilung → Funde):** ~1 Min 29 s aktive Interaktionszeit (entspricht bei 8 Runden + 2 Raum-Splits + 2 Gruppenrätseln der Ziel-Tischdauer von **~24–28 Min**).
  - Bestätigt: Top-Bar (`Runde 1/8 · 23:10 Uhr`, `Karte`), Status-HUD (`23:10 Uhr · bis Mitternacht`, `Alle frei`, `Kerzenlicht 80 / 100`, `Bann-Siegel 0 / 6`), reiner Co-Op-Privatbereich (`Der Kartograf`, `Expedition`, `Eingangshalle`), modal-gestapelte **Raumkarte (7)** mit allen 4 Spielern, R2 **Raum-Aufteilung** mit 3 Raumkarten inkl. Risiko-Badges, private Raum-Beobachtung und exklusiver Raum-Fund (`Spiegelsaal — Schutznotiz`) im Tab `Funde (1)` mit Teilen-Button. **0 Console-Errors.**

### 7.4 Gefundene & direkt behobene Fehler aus den Playtests

1. **Pakt-Typ-Mismatch (`offer_pact`) — kritischer Fund in E2E-Lauf #1:** Der Server las `payload.type`, während der Client `payload.pactType` sendete — dadurch wurden `Thron-Bündnis`-Angebote still als `Stimm-Pakt` gespeichert. **Behoben** in `api/src/games/storyGraph.ts` (akzeptiert `payload.type ?? payload.pactType`) und `src/components/games/StoryGameShell.tsx` (sendet `type`). Im anschließenden Live-Browser- und E2E-Nachtest funktionierte `Thron-Bündnis` + `doppelkrone` tadellos (`7f99fa7`).
2. **Stray Markdown-Sternchen in `haunted_manor_v3.json` (Live-Browser-Fund):** Drei `publicNarrative`-Texte enthielten rohe `**...**`-Hervorhebungen, die in React Native als literale Sternchen sichtbar waren. **Behoben** (Klartext ohne Markdown-Steuerzeichen).
3. **Etagen-Gruppierung in der Raumkarte & Singular/Plural-Label (Live-Browser-Fund):** Himmelsrichtungs-Zusätze wie `Erdgeschoss (Ost)` erzeugten einzelne Abschnitte statt sauberer 3-Etagen-Gruppierung; Button zeigte `(1 Funde)`. **Behoben** in `StoryNotebookModal.tsx` und `StoryGameShell.tsx`.

### 7.5 Eigenständigkeits-Urteil (Ehrlichkeits-Check)

- **Wo diskutiert die Gruppe statt nur zu klicken?**
  - *Königshof:* Vor allem in R2, R4, R7 (offene Tisch-Diplomatie, wer mit wem paktiert und wem man trauen kann), in R3/R6/R8 (Stimmgewicht & Verratsrisiko) und in R10 (Krönungs-Koalition unter `noSelfVote`).
  - *Haunted Manor:* In R2 & R4 (wer geht in welchen Raum, damit kein Pflicht-Raum leer bleibt?), in R3 & R5 (Abgleich der privaten Raum-Funde im Logbuch gegen 3 plausible Ablenker) und in R7 (Rettungs-Dilemma vs. Licht-Budget).
- **Fühlt sich jedes Spiel wirklich anders an als der Express?**
  - **Ja.** *Mord im Mitternachts-Express* bleibt klassische 10-Runden-Deduktion mit Bordkarten-Matrix und Mörder-Entlarvung. *Der Verrat am Königshof* hat keinen Mörder, sondern politisches Aushandeln, Einfluss-Ökonomie, Geheim-Pakte und Mehrfach-Sieger (`doppelkrone`). *Escape the Haunted Manor* ist ein schnelleres 8-Runden-Co-Op-Rennen gegen Mitternacht mit getrennten Räumen, sichtbaren Ressourcen (`licht`/`siegel`), aktiven Eingeschlossenen und null Verrätern.

---

## 8. Kampagne Express (`feature/story-kampagnen`, 06.12.2026)

Geprüft am **06.12.2026** gegen den lokalen Cloudflare Worker (`wrangler dev`, `http://localhost:8787`, inkl. lokaler D1-Migration `0004_story_campaigns.sql`) und die lokale Expo-Web-App (`http://localhost:8081`) in zwei vollständigen Mehr-Tab-Browser-Durchläufen (**0 Console-Errors** über 337 Browser-Schritte).

### 8.1 Gemessene Durchläufe (Durchlauf A & Durchlauf B)

| Durchlauf | Spieler | Räume & Kampagnen-Code | Gemessene Browser-Dauern (Sekunden / Min:Sek) | Ergebnis & Prüfpunkte |
|---|---|---|---|---|
| **Durchlauf A** *(komplett an einem Stück)* | **4** (`storytest1`, `Ben`, `Clara`, `David`) | Raum `WF2U` · Kampagne `XBSQQW` | **Kapitel 1:** `612,66 s` (`10:13`)<br>**Pause 1:** `11,20 s`<br>**Kapitel 2:** `359,75 s` (`06:00`)<br>**Pause 2:** `7,65 s`<br>**Kapitel 3:** `796,07 s` (`13:16`)<br>**Gesamt A:** **`1.787,33 s` (`29:47`)** | Finale: **„Vollständige Aufklärung — Triumph über alle drei Kapitel“** (`Die Meister-Ermittler`, Sieger: `Ben & Clara & David`, `storytest1` als Mörder überführt). Express-Schalter nur bei Express sichtbar (bei Königshof `0` Treffer). |
| **Durchlauf B** *(Pause + Spielerwechsel + Fortsetzen)* | **5** (`storytest1`, `Ben`, `Clara`, `David`, `Eva` → **`Frank`**) | Alt `G25Z` → Code `DV3M42` → Neu `XGDA` | **Kapitel 1:** `~594,08 s` (`09:54`)<br>**Pause + Speichern + Fortsetzen + Slot-Wechsel:** `517,74 s` (`08:38`)<br>**Kapitel 2 (mit Frank):** `608,15 s` (`10:08`)<br>**Gesamt B:** **`~1.719,97 s` (`28:40`)** | Nach K1 sauber pausiert (`Später weiterspielen`), alter Raum geschlossen, in frischem Raum `XGDA` (`Fortsetzung · Kapitel 2/3`) fortgesetzt. **`Eva` fehlte, `Frank` trat neu bei**, übernahm sauber Evas Platz (`Übernimmt Platz: Eva (0 Pkt.)`, per `Platz wechseln` anpassbar) und spielte komplett durch K2 bis zur Kapitel-Pause 2 (`Frank: 25 Pkt.`). |

### 8.2 Ehrliche Dauer-Auswertung (Browser-Messung vs. Tischdauer)

- **Gemessene aktive Browser-Zeit (Durchlauf A, alle 3 Kapitel ohne Tischgespräch):** **`29 Min 47 s`** (da der Host im Browser-Test die `discuss`-Phasen nach Sichtprüfung direkt mit „Jetzt abstimmen“ und `reveal` mit „Weiter“ überspringt).
- **Hochrechnung auf eine echte Tischrunde (4–6 Spieler mit Vorlesen, Notizbuch-Tausch, ausgelebten `discuss`-Phasen und 2× 5-Minuten-Pausen):**
  - Kapitel 1 (10 Runden, noch ohne eigene `discuss`-Phase, da Bestands-JSON unberührt): **~30–35 Min**
  - Pause 1 (Recap + Wasser): **~5 Min**
  - Kapitel 2 (9 Runden, 3× `room_split`, 4× `discuss` à 60–75 s): **~32–40 Min**
  - Pause 2 (Recap + Wasser): **~5 Min**
  - Kapitel 3 (10 Runden, 4× `discuss` à 60–75 s, 2× `suspect_vote`): **~35–42 Min**
  - **Realistische Spanne am Tisch:** **~107–127 Min** — bei einer schnellen, entschlossenen 4er-Runde, die `discuss` öfter abkürzt, kann die Gesamtdauer auf **~85–95 Min** fallen (also **unter 100 Min**!).
- **Konkreter Vorschlag für stabil 120–160 Min (ohne längere Vorlesetexte!):**
  1. **Kapitel 1 im Kampagnen-Modus mit 2 optionalen `discuss`-Karten** (in `GameRoom.ts` per Kampagnen-Overlay vor R3-Verdächtigung & R10-Anklage, ohne `murder_express_v3.json` anzutasten) → +8–10 Min echte Redezeit.
  2. **Mindest-Redezeit („Sperrfrist“) von 25–30 s vor „Jetzt abstimmen“** bzw. 90–120 s Richtzeit bei `group_reconstruction` und `interrogation_spotlight` → verhindert reflexartiges Wegklicken am Tisch (+10–15 Min).
  3. **Strukturierter 3-Minuten-Tisch-Impuls auf dem `chapter_break`-Screen** (*„Wer ist nach diesem Kapitel euer Hauptverdächtiger — und warum?“*) → macht die beiden Pausen zu echten Diskussions-Höhepunkten (+6–10 Min).

### 8.3 Pflicht-Ehrlichkeits-Check je Kapitel

#### Kapitel 1 — *Tod im Hochgebirgstunnel* (`deduction`, 10 Runden, unverändert)
- **Wo wurde wirklich geredet?** In Runde 3 (erste Verdächtigung), beim Teilen von Notizbuch-Hinweisen gegen die Bordkarten-Matrix (R2–R8) und vor der finalen Anklage in Runde 10.
- **Wo wurde nur geklickt?** In einzelnen Zwischenrunden (`majority_branch` wie R2/R4/R6) klicken eingespielte Runden ohne vorgeschaltete `discuss`-Phase recht zügig durch.
- **Spielgefühl:** Klassischer, konzentrierter 1920er Noir-Krimi mit Bordkarten-Deduktion — 100 % identisch zur bewährten Einzelstory.

#### Kapitel 2 — *Jagd durch das Grenzdepot* (`escape`/Verfolgung, 9 Runden)
- **Wo wurde wirklich geredet?**
  - **R1 (`table_negotiation`):** Erster Krisenrat am Bahnsteig — wer geht gleich wohin?
  - **R2, R4, R7 (`room_split`):** Koordinationsgespräch am Tisch, damit Kurierdepot, Telegrafenamt, Zollhaus und Lokschuppen alle abgedeckt werden.
  - **R4 (`group_reconstruction`):** Stärkster Gesprächsmoment des Kapitels! Im Browser-Test zeigte Gast-Tab 1 exklusiv sein privates Fragment B (*„Aus dem Lokschuppen drang vor zwei Minuten frischer Kohledampf…“*), das auf keinem anderen Tab erschien — man **muss** es laut vorlesen, um die richtige Route zu finden.
  - **R6 (`interrogation_spotlight`):** Direktes Kreuzverhör am Tisch, bevor abgestimmt wird.
  - **R9 (`table_negotiation`):** Schwur vor der Abfahrt ins Grand Hotel.
- **Wo wurde nur geklickt?** In R3 (Ofen/Leitung) und R8 (Weiche/Signalbrücke) fällt die Wahl relativ schnell, sobald der Saboteur keinen offenen Widerspruch riskiert — dort sorgt erst die überraschende Sabotage-Auflösung im `reveal` wieder für hitzige Rufe.
- **Hat sich Kapitel 2 wirklich anders angefühlt?** **Eindeutig Ja.** Statt Bordkarten-Verhör im Salonwagen dominieren Zeitdruck (`01:05 Uhr` → `02:25 Uhr` bis Abfahrt `02:30 Uhr`), die Depot-Raumkarte (`Kurierdepot`, `Telegrafenamt`, `Zollhaus`, `Lokschuppen`), das aktive Aufteilen (`room_split`), das neue Depot-HUD (`Panik im Depot` & `Depot-Spuren` statt Kerzenlicht) und echte Einschluss-Situationen (`Eingeschlossen: David` im Lokschuppen in Durchlauf A).

#### Kapitel 3 — *Das Tribunal im Grand Hotel* (`deduction` + Konfrontation, 10 Runden)
- **Wo wurde wirklich geredet?**
  - **R2 (`interrogation_spotlight`):** Eröffnungsplädoyer am Kamin mit Rückbezug auf Zug & Grenzdepot.
  - **R4 (`suspect_vote`) & R5 (`group_reconstruction`):** Die 3-Kapitel-Rekonstruktion zwingt die Runde, Fragmente aus Zug (K1), Grenzdepot (K2) und Tresorfach 17 (K3) laut zusammenzusetzen.
  - **R7 (`table_negotiation`):** Offene Grundsatz-Debatte: stilles Gerichtsdossier oder großer Presseskandal im Foyer?
  - **R9 (`interrogation_spotlight`) & R10 (`suspect_vote`):** Schlussplädoyer und endgültiges Kampagnen-Urteil.
- **Wo wurde nur geklickt?** R1 (Tresor vs. Notar) und R6 (Umgang mit dem Grenztelegramm) sind zügige Einstiegs-/Übergangsentscheidungen — gewollt als Atempausen zwischen den schweren Verhör- und Rekonstruktionsrunden.
- **Rückbezüge & Finale:** Im Browser-Playtest zündeten sichtbare Rückbezüge auf K1 und K2 (u. a. gerettete Depot-Beweismappe in Bens Geheim-Einblick, Grenzbericht in R6, 3 folgenreichste Entscheidungen & Fallvariante im Finale *„Die Meister-Ermittler“*).


