# Auftrag: Mehr Inhalt, Stadt-Land-Fluss und abendfüllende Stories

**Erstellt:** 03.12.2026
**Basis:** `main` nach dem Merge von `fix/spiele-feedback`. Der Branch bringt:
- Kartenstapel ohne Wiederholung (`src/games/decks.ts`)
- Trink-Statistik bei „Ich hab noch nie“
- neue Flasche bei Wahrheit oder Pflicht
- OSM-Karte

**Für:** einen KI-Coding-Agenten ohne Vorwissen. Lies vorher:
- `docs/PROJEKTUEBERGABE.md` (Fallen!)
- `docs/DESIGN.md`
- `docs/STORY_ENGINE_V3.md`
- `docs/UEBERGABE_STORY_EIGENSTAENDIG.md`
- `docs/story/playtest_v3.md`
- `AGENTS.md`: vor jedem Expo-Code die Expo-Doku v55 lesen.

---

## 0. Warum dieser Auftrag

Feedback des Betreibers nach echten Spielabenden, sinngemäß:

1. **Zu wenig Karten.** Bei „Ich hab noch nie“ wiederholen sich Fragen nach
   wenigen Runden.
   - Ab sofort wiederholt der Stapel nichts mehr, bis er leer ist.
   - Mit 30–54 Karten pro Stufe ist er nach einer halben Stunde trotzdem
     durch.
   - **Ziel: jeder Kartenmodus hat über 300 Karten**, damit ein ganzer Abend
     ohne Wiederholung läuft.
2. **Stories sind nach einer halben Stunde vorbei.**
   - Gemessen: Express ~35, Königshof ~32, Manor ~26 Minuten.
   - Gewünscht sind **2–3 Stunden immersiver Spielspaß**.
3. **Neues Spiel: Stadt-Land-Fluss**, nur Multiplayer.
   - Der Admin legt die Kategorien fest oder wählt sie aus einer Liste.
   - Über richtig oder falsch entscheidet ein einfaches Abstimmungssystem.

Die drei Pakete sind unabhängig. **Reihenfolge: A → B → C**, **je Paket ein
eigener Branch und PR**.

---

## Paket A — Über 300 Karten pro Modus

### Ist-Stand (`src/games/content.ts`)

| Modus | harmlos | party | spicy | gesamt | Ziel |
|---|---|---|---|---|---|
| Ich hab noch nie (`NEVER_HAVE_I_EVER`) | 54 | 40 | 30 | 124 | **≥ 300** |
| Wer würde eher (`WHO_WOULD_RATHER`) | 30 | 30 | 20 | 80 | **≥ 300** |
| Wahrheit (`TRUTHS`) | 25 | 20 | 15 | 60 | **≥ 300** |
| Pflicht (`DARES`) | 15 | 15 | 10 | 40 | **≥ 300** |
| Wortbombe (`WORD_BOMB_CATEGORIES`) | – | – | – | 84 | **≥ 300** |

### Verteilung je Modus

- Mindestens 120 Karten `harmlos`, 120 `party` und 60 `spicy`.
- Bei Wahrheit/Pflicht gilt das für Wahrheit und Pflicht **jeweils
  getrennt**.
- Wortbombe hat keine Stufen. 300 Kategorien, davon mindestens 100
  „leicht“ (z. B. Obstsorten), damit auch nach drei Bier noch jemandem etwas
  einfällt.

### Struktur

- `content.ts` wird bei rund 1.800 Karten unlesbar. Teile ihn auf in
  `src/games/content/` mit einer Datei je Modus und einer `index.ts`.
- Die Exporte (`NEVER_HAVE_I_EVER`, `TRUTHS`, `ALL_TRUTHS`, `Intensity`,
  `INTENSITY_LABELS` und so weiter) bleiben **namensgleich**. Kein
  Spiel-Screen darf sich ändern müssen.
- Karten weiter als einfache Strings, im Stil der vorhandenen Karten:
  - „Ich hab noch nie“ beginnt mit „…“ und setzt den Satz fort;
  - „Wer würde eher“ ist eine Frage ohne „Wer würde eher“-Präfix (siehe
    Bestand).
- Pflicht-Karten enthalten wie bisher eine **gleichwertige Alternative**,
  z. B. „… oder nimm einen Schluck (Wasser zählt genauso)“. Ein Teil der
  Karten darf statt Trinken eine andere Alternative haben (Tanz, Geständnis,
  Kompliment).

### Herkunft der Inhalte (wichtig)

Der Betreiber hat angeregt, „Beispiele aus dem Internet“ einzubauen.

- **Das Internet dient als Inspiration für Formate und Themen**, nicht als
  Quelle zum Kopieren.
- Keine Listen von Websites, Apps oder Kartenspielen (z. B. kommerzielle
  Partyspiele) wörtlich oder leicht umformuliert übernehmen. Das ist ein
  Urheberrechts- und Store-Risiko.
- Schreib **eigene** Karten:
  - auf Deutsch, du-Form, locker und kurz;
  - mit Bezug zum Alltag in Deutschland (WG, Uni, Ausbildung, Festival,
    Deutsche Bahn, Familienfeier, Vereinsleben, Urlaub, Arbeit, Dating-Apps
    ohne Sex);
  - mit Pointen statt Plattitüden.

### Regeln, die jede Karte erfüllen muss (Apple 1.4.3 und Ton)

- Nichts Sexuelles. Das gilt auch für „spicy“: Spicy heißt peinlich,
  frech, persönlich, **nicht anzüglich**. Es gibt keine Andeutungen über
  Sex, Körperteile oder Nacktheit.
- Keine Belohnung für Menge oder Tempo, kein „ex“, kein „wer am meisten
  trinkt“.
- Nichts Gefährliches (Fahren, Klettern, Feuer, Essen von Ungenießbarem,
  Mutproben mit Verletzungsrisiko), nichts Illegales, keine Drogen.
- Niemand wird gezwungen, private Daten zu zeigen. Pflicht-Karten wie
  „zeig deinen letzten Chat“ sind verboten. „Erzähl von …“ ist okay.
- Kein Mobbing von Aussehen, Gewicht, Herkunft, Religion, Behinderung oder
  sexueller Orientierung.

### Qualitätstests (neu: `tests/content.test.js`)

Nötig, weil ein Mensch 1.800 Karten nicht prüft. Prüfe als
Node-Test, ohne Server:

- **Mindestmengen** je Modus und Stufe wie oben.
- **Keine Duplikate**, auch nicht fast gleiche:
  - Vergleich nach Kleinschreibung, ohne Satzzeichen und ohne „…“;
  - zusätzlich Jaccard-Ähnlichkeit auf Wort-Ebene von 0,8 oder mehr als
    Fehler.
- **Länge:** 15–140 Zeichen (Wortbombe 3–60). Die Karten werden am Handy
  in lauter Runde vorgelesen.
- **Sperrliste** (Teilstring, case-insensitive), die nirgends vorkommen
  darf. Beispiele:
  - sex, nackt, küss, knutsch, brust, intim;
  - auf ex, exen, kippen, wetttrinken, schnellste;
  - fahr, auto, drogen, kiffen.
  - Wort-Grenzen beachten (z. B. „Sexta“ nicht sperren).
  - Die Liste im Test pflegen.
- **Alternative:** Jede Pflicht-Karte, die „Schluck“ oder „trink“ enthält,
  enthält auch „Wasser“ oder „oder“.

### Abnahme Paket A

- Alle Tests grün.
- Stichprobe von 30 zufälligen Karten je Modus in der Übergabe zitieren,
  damit der Betreiber den Ton prüfen kann.
- In `src/games/decks.ts` nichts ändern. Die Stapel funktionieren mit jeder
  Poolgröße.

---

## Paket B — Stadt-Land-Fluss (Multiplayer)

### Spielablauf

1. **Lobby**
   - Der Admin (Raum-Ersteller) wählt **4–8 Kategorien**:
     - aus einer **vordefinierten Liste mit mindestens 60 Kategorien**:
       - Klassiker: Stadt, Land, Fluss, Name, Beruf, Tier, Pflanze;
       - Party-Kategorien: Cocktail oder Getränk (auch alkoholfrei),
         Ausrede fürs Zuspätkommen, Promi, Serie, Song, Marke, Grund für
         einen Streit in der WG, …;
     - und/oder als **eigene Kategorien** (Freitext, höchstens 30 Zeichen,
       läuft durch den vorhandenen Inhaltsfilter der API).
   - Außerdem stellt der Admin ein:
     - Rundenzahl (3–10, Standard 5);
     - Zeitlimit pro Runde (60/90/120 s);
     - ausgeschlossene Buchstaben (Standard: Q, X, Y, C).
   - Optional dürfen Spieler Kategorien **vorschlagen**, der Admin übernimmt
     sie mit einem Tipp. Das ist die „aus einer Liste auswählen“-Variante
     für alle.
2. **Buchstabe**
   - Der Server zieht den Buchstaben (WebCrypto, `template.ts` →
     `randomInt`), ohne Wiederholung innerhalb des Spiels.
   - Kurzer Countdown, dann geht's los.
3. **Schreiben**
   - Jeder füllt seine Felder.
   - Antworten bleiben **bis zum Stopp geheim auf dem Server**: kein
     Mitsenden im öffentlichen Zustand, mit Test absichern.
   - Wer alle Felder voll hat, darf „Stopp!“ drücken. Danach bekommen alle
     anderen noch **10 Sekunden**. Spätestens beim Zeitlimit ist Schluss.
4. **Prüfen**
   - Pro Kategorie sehen alle die Antworten aller Spieler.
   - Jeder stimmt bei **fremden** Antworten mit ✓ oder ✗ ab. Die eigene
     Antwort kann man nicht bewerten.
   - Automatisch ungültig, ohne Abstimmung:
     - leer;
     - fängt nicht mit dem Buchstaben an (Umlaute, ß und „Der/Die/Das“
       vorne sauber behandeln, z. B. „Ä“ zählt für „A“, Artikel ignorieren).
   - **Mehrheitsregel:** gültig, wenn ✓ ≥ ✗ unter den Abstimmenden. Ein Patt
     zählt zugunsten des Schreibers.
   - Wer nicht abstimmt, zählt nicht mit.
   - Der Admin kann ein Prüf-Zeitlimit setzen (Standard 45 s pro Kategorie).
     Danach gilt der Stand.
5. **Punkte**
   - 10 Punkte für eine gültige eigene Antwort.
   - 5 Punkte, wenn jemand anderes dieselbe Antwort hat (normalisiert
     verglichen).
   - 20 Punkte, wenn man als Einziger in der Kategorie eine gültige
     Antwort hat.
   - Rundenübersicht, dann nächste Runde. Nach der letzten Runde ein
     Endstand im Stil von `SessionReport`.
6. **Trink-Hooks**
   - Optional und vom Admin abschaltbar, z. B. „Letzter der Runde: 1 Schluck
     **oder** eine Antwort laut verteidigen“.
   - Immer mit gleichwertiger Alternative.
   - Keine Belohnung für Menge.

### Technik

- **Server:** Den bestehenden Durable Object `GameRoom` um einen Modus
  `slf` erweitern. Aktuell kennt er nur Stories.
  - Prüfe, ob eine eigene Klasse sauberer ist. Entscheidung mit Begründung
    in die Übergabe.
  - Gleiche Lobby/Raum-Code-Mechanik wie bei den Stories: Code eingeben,
    Polling, Rejoin.
- **Routen:** `api/src/routes/games.ts` braucht neue Aktionen, z. B.
  `slf_config`, `slf_submit`, `slf_stop`, `slf_vote`.
  - Unbekannte oder unpassende Aktionen liefern **4xx, nicht 500**. Seit
    PR #9 gilt das Durchreichen von 4xx aus dem Durable Object.
  - Dafür gibt es Tests.
- **Client:**
  - `src/components/games/StadtLandFluss.tsx` im Party-Sticker-Design mit
    den Bausteinen aus `src/components/ui/`.
  - Eingabefelder mit `TextField`.
  - Abstimm-Ansicht: große ✓/✗-Knöpfe, mindestens 12 px Text.
  - Eintrag auf `src/app/(tabs)/games.tsx` unter „Multi-Handy
    Partyspiele“, und zwar nur dort, denn das Spiel ist nur Multiplayer.
- **Free-Plan:** höchstens 10 ms CPU je Request. Keine Auswertung über alle
  Räume pro Poll.
- **Messung:** wie bei den Stories einen `game_sessions`-Eintrag schreiben
  (Dauer, Spielerzahl).

### Tests (Pflicht)

- Antworten anderer Spieler sind vor dem Stopp nicht im Zustand eines
  Spielers sichtbar.
- Buchstabenprüfung (Umlaute, Artikel, Groß/klein), Mehrheitsregel, Patt
  und Nicht-Abstimmende.
- Punkte für unique, doppelt und allein.
- Stopp-Nachlauf und Zeitlimit.
- Admin-Rechte: Nur der Admin konfiguriert und startet.

### Abnahme Paket B

- Playtest mit **mindestens 3 echten Browser-Profilen** gegen die lokale
  API, zwei volle Spiele. Die Dauer wird gemessen.
- Screenshots und Protokoll in die Übergabe.

---

## Paket C — Stories für 2–3 Stunden

### Ausgangslage

Die drei v3-Stories sind dicht und eigenständig, aber in 26–35 Minuten
durch. Der Betreiber will **2–3 Stunden** Immersion.

Das widerspricht bewusst den bisherigen Vorgaben: 30–40 Minuten und
`totalRounds` 8–10 laut „Gesetz 1“ in `STORY_ENGINE_V3.md`. Deshalb
**zuerst ein Konzept, dann anhalten**, wie bei den Story-Aufträgen davor.

### Richtung (im Konzept begründet abweichen erlaubt)

- **Kampagnen statt Einzelabend:** Jede Story wird eine Kampagne aus
  **3–4 Kapiteln à 40–50 Minuten**.
  - Rollen, Hinweise, Pakte, Licht und Siegel tragen von Kapitel zu Kapitel
    weiter.
  - Nach jedem Kapitel gibt es einen **natürlichen Pausenpunkt**:
    Zwischenstand, „Was bisher geschah“, Speichern.
  - Die Runde kann **später weiterspielen**: Spielstand serverseitig in D1,
    Fortsetzen über den Raum-Code oder eine Kampagnen-ID. D1-Migrationen
    nur additiv.
- **Mehr Tiefe pro Kapitel statt mehr Klicks:**
  - Nebenhandlungen, persönliche Ziele pro Rolle, die sich über Kapitel
    entwickeln.
  - Wendepunkte am Kapitelende (Cliffhanger).
  - Mindestens ein Kapitel pro Kampagne, das das Spielgefühl wechselt.
    Beispiel: Im Express wird aus dem Verhör eine Verfolgung, und die Gruppe
    muss gemeinsam etwas erreichen.
- **Diskussion als Zeitfüller, nicht Text:**
  - Laut `playtest_v3.md` entsteht Spielzeit beim Reden.
  - Kapitel brauchen Diskussionsanlässe wie Verhöre, Verhandlungen,
    Rekonstruktionen und Rollenspiel-Szenen mit Sprechauftrag. Längere
    Vorlesetexte sind kein Ersatz.
  - `publicNarrative` bleibt bei 50–90 Wörtern.
- **Bestehende Stories als Kapitel 1:** Die heutigen Graphen dürfen das
  erste Kapitel bilden. Die IDs bleiben, damit Lobby und Messplan
  weiterlaufen.
- **Offener Balance-Punkt aus dem letzten Review:** Im Manor gibt es zu
  viel Kerzenlicht. Hooks geben bei Abschluss +5, fehlerfreie Läufe enden
  bei 100. Beim Kampagnen-Umbau mit beheben.

### Vorgehen

1. **Konzept** `docs/story/KAMPAGNEN_KONZEPT.md`:
   - Kapitelstruktur je Story;
   - was zwischen Kapiteln übertragen wird;
   - Speicher- und Fortsetzmodell;
   - Tempo-Plan mit Minuten je Kapitel;
   - Engine-Bedarf;
   - Änderung von Gesetz 1;
   - 1.4.3-Prüfliste.
2. **Anhalten und dem Betreiber vorlegen.**
   - Nicht weiterbauen ohne **ausdrückliche** Freigabe in der Unterhaltung.
   - Die Freigabe mit Datum und Wortlaut festhalten.
3. Engine erweitern: Kapitel, Persistenz, Fortsetzen. Validator-Regeln und
   Tests. Die Express-Tests bleiben grün.
4. Kapitel schreiben. `validateGraph(..., { strictText: true })` ist grün,
   der Anti-Reskin-Test gilt auch zwischen Kapiteln.
5. **Playtest:**
   - mindestens eine Kampagne komplett mit echten Browser-Profilen;
   - Dauer gemessen;
   - Protokoll in `playtest_v3.md`.

---

## Regeln für alle Pakete (nicht verhandelbar)

- **Apple 1.4.3:**
  - Jede Trink-Aufforderung hat eine gleichwertige Alternative.
  - Keine Belohnung für Menge oder Tempo.
  - Nichts Sexuelles.
  - Grusel und Intrige ohne drastische Gewalt.
- **Nach jeder Etappe** laufen diese Prüfungen mit 0 Fehlern:
  - `npm test`
  - `npx tsc --noEmit`
  - `npm --prefix api run typecheck`
  - `npx eslint src/ tests/ api/src/`
  - `node scripts/check-contrast.mjs`
- **`src/services/config.ts`:**
  - `ACTIVE_ENV` bleibt `"production"`.
  - `USE_MOCK_ONLY` nur lokal auf `true` setzen und **vor jedem Commit**
    zurück auf `false` stellen.
  - Im Mock-Modus angelegte Testkonten landen in einer Sync-Queue. Nach dem
    Test den Browser-Speicher (localStorage) leeren.
- **Kein Prettier:** Das Projekt hat keine Prettier-Config, ein Lauf
  formatiert ganze Dateien um.
- **Web-Fallen:**
  - FlatList-`className`-Padding wirkt auf Web doppelt, nimm
    `contentContainerStyle`.
  - `Animated.View` mit `layout` verliert auf Web Flex-Styles, in eine
    normale `View` wickeln.
- **Git und Betrieb:**
  - Ein Branch je Paket ab `main`: `feature/karten-300`,
    `feature/stadt-land-fluss`, `feature/story-kampagnen`.
  - Kleine thematische Commits, PR gegen `main`.
  - **Kein Deploy, keine Secrets, nichts im Cloudflare-Dashboard.**
- Deutsche UI-Texte, du-Form, locker, kurz.

## Übergabe

Je Paket eine Datei, z. B. `docs/UEBERGABE_KARTEN.md`,
`docs/UEBERGABE_SLF.md` und `docs/UEBERGABE_KAMPAGNEN.md`, jeweils mit:
- was gebaut wurde;
- Testergebnis;
- 1.4.3-Prüfliste;
- gemessene Dauern (B, C);
- Stichproben (A);
- offene Entscheidungen für den Betreiber.
