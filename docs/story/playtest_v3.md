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

