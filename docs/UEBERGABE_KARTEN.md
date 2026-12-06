# Übergabe Paket A: Über 300 Karten je Spielmodus

**Datum:** 03.12.2026 · **Branch:** `feature/karten-300` (ab `main` / `4da331f`)
**Auftrag:** `docs/AUFTRAG_INHALTE_SLF.md` — Paket A
**Status:** Vollständig umgesetzt, geprüft und lokal verifiziert. **Kein Deploy durchgeführt.**

---

## 1. Was gebaut wurde

- **Aufspaltung von `src/games/content.ts` in ein eigenes Verzeichnis `src/games/content/`:**
  - [`src/games/content/types.ts`](../src/games/content/types.ts): `Intensity` & `INTENSITY_LABELS`
  - [`src/games/content/neverHaveIEver.ts`](../src/games/content/neverHaveIEver.ts): **315 Karten** (`125 harmlos / 125 party / 65 spicy`)
  - [`src/games/content/whoWouldRather.ts`](../src/games/content/whoWouldRather.ts): **315 Karten** (`125 harmlos / 125 party / 65 spicy`)
  - [`src/games/content/truths.ts`](../src/games/content/truths.ts): **315 Karten** (`125 harmlos / 125 party / 65 spicy`)
  - [`src/games/content/dares.ts`](../src/games/content/dares.ts): **315 Karten** (`125 harmlos / 125 party / 65 spicy`)
  - [`src/games/content/wordBomb.ts`](../src/games/content/wordBomb.ts): **315 Kategorien**, davon **115 leichte Alltagskategorien** (`WORD_BOMB_EASY_CATEGORIES`) für spät am Abend
  - [`src/games/content/index.ts`](../src/games/content/index.ts): namensgleiche Re-Exporte (`NEVER_HAVE_I_EVER`, `WHO_WOULD_RATHER`, `TRUTHS`, `DARES`, `WORD_BOMB_CATEGORIES`, `ALL_TRUTHS`, `ALL_DARES`, `Intensity`, `INTENSITY_LABELS`, `pickRandom`). Kein einziger Spiel-Screen musste angepasst werden; `src/games/decks.ts` blieb **100 % unverändert**.
- **Gesamtumfang:** **1.575 Karten & Kategorien** (vorher 388) — alle eigenständig auf Deutsch in der du-Form formuliert, mit Alltagspointen aus WG, Uni, Ausbildung, Festival, Deutscher Bahn, Familienfeier, Urlaub, Arbeit und Dating-Alltag.
- **Bereinigung von Altlasten:** Bestehende Karten, die gegen die neuen Apple-1.4.3-/Ton-Regeln oder den Privatsphäre-Schutz verstießen (z. B. Kuss-/Nackt-Anspielungen, „Lies deine letzte gesendete Nachricht vor“, „Auto/Fahren“, „Blackout“), wurden durch regelkonforme, witzige Karten ersetzt.
- **Hinweis zu `WHO_WOULD_RATHER`-Format:** Im Bestand begannen alle Fragen bereits mit `"Wer würde eher …?"`, weil `src/components/games/WhoWouldRather.tsx` `{prompt}` ohne eigenes Präfix rendert. Damit kein Spiel-Screen geändert werden muss, bleibt dieses Format durchgängig beibehalten.
- **Automatisierte Qualitätsprüfung ([`tests/content.test.js`](../tests/content.test.js)):** Prüft ohne Server Mindestmengen, Längen- und Stilregeln (15–140 Zeichen bzw. 3–60 bei Wortbombe), Duplikate & Wort-Jaccard `< 0,8`, die gepflegte Sperrliste mit Wortgrenzen sowie die Pflicht-Alternativen- und Privatsphäre-Regeln.

### Mengentabelle

| Modus | Vorher | harmlos | party | spicy | Neu gesamt | Ziel |
|---|---:|---:|---:|---:|---:|---|
| Ich hab noch nie (`NEVER_HAVE_I_EVER`) | 124 | 125 | 125 | 65 | **315** | ≥ 300 ✅ |
| Wer würde eher (`WHO_WOULD_RATHER`) | 80 | 125 | 125 | 65 | **315** | ≥ 300 ✅ |
| Wahrheit (`TRUTHS`) | 60 | 125 | 125 | 65 | **315** | ≥ 300 ✅ |
| Pflicht (`DARES`) | 40 | 125 | 125 | 65 | **315** | ≥ 300 ✅ |
| Wortbombe (`WORD_BOMB_CATEGORIES`) | 84 | — | — | — | **315** (115 leicht) | ≥ 300 (≥ 100 leicht) ✅ |
| **Summe** | **388** | **500** | **500** | **260** | **1.575** | **≥ 1.500 ✅** |

---

## 2. Ergebnisse aller 5 Pflicht-Prüfungen

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| **1. Gesamte Testsuite** | `npm test` | **472 / 472 bestanden** (inkl. 6/6 in `tests/content.test.js`, 0 Fehler) |
| **2. App TypeScript** | `npx tsc --noEmit` | **0 Fehler** |
| **3. API TypeScript** | `npm --prefix api run typecheck` | **0 Fehler** |
| **4. ESLint (App, Tests, API)** | `npx eslint src/ tests/ api/src/` | **0 Fehler, 0 Warnungen** |
| **5. Kontrast- & Theme-Sync** | `node scripts/check-contrast.mjs` | **Alle Light- & Dark-Paare bestanden** |

---

## 3. Apple-1.4.3- & Ton-Prüfliste

- [x] **Nichts Sexuelles (auch in `spicy`):** „Spicy“ steht konsequent für peinlich, frech, persönlich und Dating-Alltag ohne Sex, Nacktheit oder Anzüglichkeiten — per Sperrliste automatisiert abgesichert.
- [x] **Kein Trinkzwang, keine Mengen-/Tempo-Belohnung:** Kein „auf ex“, kein „am meisten trinken“, keine Straf-Eskalation.
- [x] **Gleichwertige Alternativen in `DARES`:** Jede Pflicht-Karte mit Trinkbezug nennt „Wasser zählt genauso“ bzw. „auch Wasser“ oder bietet direkt eine soziale Alternative (Kompliment, Anekdote, Mini-Pantomime, Summen).
- [x] **Keine Gefährdung / Drogen / Fahren / Privatsphäre-Zwang:** Keine Auto-/Fahr-Aufgaben, keine Drogen, keine Verletzungsrisiken, kein Zeigen von Chats, Galerien oder Social-Media-Posts.
- [x] **Kein Mobbing & keine Kopien:** 100 % eigenständige, respektvolle deutsche Texte; Jaccard-Ähnlichkeit zwischen allen Karten eines Modus `< 0,8`.

---

## 4. Zufalls-Stichproben (30 Karten je Modus zur Ton-Prüfung)

### Ich hab noch nie (`NEVER_HAVE_I_EVER` — 30 zufällige Karten)
1. `[party]` …auf einer Party ein riesiges Gruppenfoto organisiert, auf dem am Ende mein Gesicht verdeckt war.
2. `[party]` …am Morgen danach mit mulmigem Gefühl meine Galerie nach peinlichen Partyfotos durchsucht.
3. `[party]` …auf einer Party spontan das Mikrofon geschnappt und eine Ansage gemacht.
4. `[harmlos]` …eine Nachricht gelesen, stundenlang ignoriert und behauptet, ich sah sie erst jetzt.
5. `[party]` …auf einer Party-Couch friedlich eingeschlafen, während rundherum laut Musik lief.
6. `[party]` …eine neue Runde bestellt, obwohl der halbe Tisch eigentlich schon müde war.
7. `[harmlos]` …einen Kochversuch so verbockt, dass wir kurzfristig Pizza bestellen mussten.
8. `[harmlos]` …im ICE einen Sitzplatz beansprucht, obwohl ich mich im Wagen geirrt hatte.
9. `[spicy]` …beim Flirten vor lauter Nervosität mein eigenes Glas umgestoßen.
10. `[spicy]` …in einer Runde aus Versehen ein Geheimnis fast ausgeplaudert und mich gerade noch gebremst.
11. `[spicy]` …jemanden aus dem Freundeskreis heimlich verkuppeln wollen und es völlig unauffällig vermasselt.
12. `[spicy]` …vor einem wichtigen Treffen drei verschiedene Outfits anprobiert und alles auf dem Bett verteilt.
13. `[harmlos]` …im Urlaub mutig in der Landessprache bestellt und etwas völlig Unerwartetes bekommen.
14. `[spicy]` …jemandem ein Geschenk gemacht, das viel romantischer wirkte als von mir gemeint.
15. `[spicy]` …bei einem Date die Rechnung teilen wollen und mein Portemonnaie zu Hause vergessen.
16. `[spicy]` …in einer Runde über meinen Schwarm geredet und plötzlich stand die Person direkt hinter mir.
17. `[spicy]` …eine romantische Geste geplant, die am Wetter oder an meiner Schusseligkeit gescheitert ist.
18. `[spicy]` …meinem Schwarm scheinbar zufällig ein Foto geschickt, nur um wieder ins Gespräch zu kommen.
19. `[harmlos]` …im Regen ohne Schirm getan, als wäre das Wetter überhaupt kein Problem für mich.
20. `[harmlos]` …ein Kleidungsstück mit Etikett getragen, bis mich abends jemand darauf hinwies.
21. `[harmlos]` …meine Brille auf dem eigenen Kopf gesucht und die ganze Wohnung abgesucht.
22. `[party]` …auf einer Studentenparty die Garderobenmarke verloren und genau beschreiben müssen, wie meine Jacke aussieht.
23. `[spicy]` …jemanden aus dieser Runde schon einmal heimlich richtig charmant gefunden.
24. `[spicy]` …auf einer Party absichtlich fröhlich getanzt, nur damit eine bestimmte Person eifersüchtig wird.
25. `[spicy]` …einen alten Chat aus Nostalgie noch einmal von ganz oben durchgelesen.
26. `[harmlos]` …beim Friseur lächelnd genickt, obwohl mir der Schnitt überhaupt nicht gefiel.
27. `[spicy]` …beim Flirten einen Witz gerissen, über den außer mir wirklich niemand gelacht hat.
28. `[harmlos]` …beim Sportkurs in der letzten Reihe gestanden und gehofft, dass mich niemand sieht.
29. `[spicy]` …ein Kompliment gemacht, das deutlich zweideutiger ankam, als ich es geplant hatte.
30. `[harmlos]` …einen Film allein wegen des Trailers im Kino geschaut und die Handlung verflucht.

### Wer würde eher (`WHO_WOULD_RATHER` — 30 zufällige Karten)
1. `[harmlos]` Wer würde eher beim Kochen den Rauchmelder auslösen und es auf den Herd schieben?
2. `[party]` Wer würde eher auf einer Party ein spontanes Duett mit dem Gastgeber anstimmen?
3. `[party]` Wer würde eher beim Limbo viel zu optimistisch starten und elegant abrollen?
4. `[party]` Wer würde eher eine Party-Wette eingehen und sie am nächsten Tag eiskalt durchziehen?
5. `[spicy]` Wer würde eher eine geplante romantische Überraschung aus Versehen selbst schon vorher verraten?
6. `[party]` Wer würde eher beim Spielen plötzlich eine völlig neue Bonusregel für die letzte Runde ausrufen?
7. `[party]` Wer würde eher auf einer Feier irgendwann barfuß tanzen, weil die Schuhe drücken?
8. `[harmlos]` Wer würde eher nach einem kurzen Nickerchen aufwachen und nicht wissen, welcher Wochentag ist?
9. `[harmlos]` Wer würde eher bei einem Gruppenfoto immer genau im Blitzmoment wegschauen?
10. `[party]` Wer würde eher versehentlich auf einer fremden Party landen und am Ende alle kennen?
11. `[harmlos]` Wer würde eher beim Campen als Einziger ein richtiges Kopfkissen von zu Hause mitnehmen?
12. `[party]` Wer würde eher ein neues Partyspiel erfinden, dessen Regeln nach Runde drei niemand versteht?
13. `[harmlos]` Wer würde eher aus Versehen ein weißes Hemd zusammen mit roten Socken waschen?
14. `[harmlos]` Wer würde eher beim Einkaufen die Liste vergessen und mit fünf Snacks heimkommen?
15. `[party]` Wer würde eher am Tag danach als Erster fragen: „Wann treffen wir uns eigentlich wieder?“?
16. `[party]` Wer würde eher beim Dart in der Kneipe eine legendäre Glücksserie hinlegen?
17. `[harmlos]` Wer würde eher im Supermarkt alle Rabatt-Aufkleber aufspüren wie ein Profi?
18. `[harmlos]` Wer würde eher beim Wandern eine Abkürzung vorschlagen und alle im Wald verirren?
19. `[spicy]` Wer würde eher heimlich ein eigenes Lied oder Gedicht für seinen Schwarm schreiben?
20. `[harmlos]` Wer würde eher beim Basteln mehr Kleber an den Fingern haben als auf dem Papier?
21. `[harmlos]` Wer würde eher einen Regenschirm kaufen, weil der eigene schon wieder zu Hause liegt?
22. `[spicy]` Wer würde eher das größte Flirt-Talent in dieser ganzen Runde besitzen?
23. `[spicy]` Wer würde eher aus Eifersucht plötzlich ein Hobby anfangen, das er vorher nie mochte?
24. `[harmlos]` Wer würde eher eine komplette Wohnung umstellen, nur weil ein einziger Stuhl stört?
25. `[spicy]` Wer würde eher nach dem ersten Date schon im Kopf den gemeinsamen Sommerurlaub planen?
26. `[party]` Wer würde eher mitten auf der Tanzfläche einen wilden Breakdance-Move testen?
27. `[harmlos]` Wer würde eher ohne Navi starten und nach zwanzig Minuten im Nachbarort landen?
28. `[party]` Wer würde eher beim Karaoke das Mikrofon bis zum Ende des Abends nicht mehr hergeben?
29. `[spicy]` Wer würde eher eine geheime Schwärmerei für eine prominente Person niemals ablegen?
30. `[party]` Wer würde eher eine Party verlassen, ohne tschüss zu sagen, und zehn Minuten später schon im Bett liegen?

### Wahrheit (`TRUTHS` — 30 zufällige Karten)
1. `[spicy]` Hast du schon einmal heimlich das Profil einer alten Flamme überprüft, wie es ihr heute geht?
2. `[spicy]` Welche kleine Notlüge hast du bei einem Date erzählt, um besser dazustehen?
3. `[harmlos]` Welche Mode-Sünde aus deiner Jugend findest du auf alten Fotos heute besonders lustig?
4. `[harmlos]` Was war dein schlimmster Haarschnitt aller Zeiten und wie lange musstest du damit leben?
5. `[party]` Hast du schon einmal einen Geburtstag von jemandem fast vergessen und genial gerettet?
6. `[harmlos]` Was ist die seltsamste Essenskombination, die du heimlich richtig gerne magst?
7. `[harmlos]` Welcher Trend der letzten zehn Jahre hat dich komplett ratlos zurückgelassen?
8. `[party]` Was war der verrückteste Vorschlag, dem du auf einer Party spontan zugestimmt hast?
9. `[harmlos]` Welchen Film hast du mindestens fünfmal gesehen und kannst ganze Szenen mitsprechen?
10. `[party]` Wer in dieser Runde macht die besten Fotos, wenn alle zusammen unterwegs sind?
11. `[spicy]` Wann hast du zuletzt so getan, als wäre dir etwas egal, obwohl es dich sehr beschäftigt hat?
12. `[party]` Was war dein lustigster Moment mit einem Türsteher oder an einer Club-Garderobe?
13. `[harmlos]` Welche Serie aus deiner Kindheit würdest du heimlich heute noch einmal schauen?
14. `[harmlos]` Wann hast du zuletzt ein Tutorial geschaut für etwas, das eigentlich simpel klingt?
15. `[party]` Welche spontane Party-Idee hast du am nächsten Morgen beim Aufwachen am meisten bereut?
16. `[harmlos]` Wann hast du zuletzt so getan, als hättest du eine Nachricht erst viel später gesehen?
17. `[harmlos]` Was ist das Mutigste, das du in einem Urlaub jemals ausprobiert hast?
18. `[spicy]` Wann warst du das letzte Mal richtig stolz darauf, dass du dich getraut hast, ehrlich zu sein?
19. `[harmlos]` Was war dein lustigster Moment in einer Videokonferenz oder Online-Vorlesung?
20. `[party]` Was war der lustigste Grund, warum eine Party bei euch einmal frühzeitig abgebrochen wurde?
21. `[spicy]` Wann hast du das letzte Mal einen alten Chat geöffnet, nur um in Erinnerungen zu schwelgen?
22. `[party]` Welche Partygeschichte aus deinem Freundeskreis wird heute noch mindestens einmal im Jahr erzählt?
23. `[party]` Welchen Tanzmove packst du erst aus, wenn die Stimmung richtig hoch ist?
24. `[spicy]` Was ist der lustigste Grund, warum aus einem eigentlich guten Flirt nie mehr geworden ist?
25. `[party]` Was war dein lustigster Moment beim Versuch, ein Gruppenfoto mit Selbstauslöser zu schießen?
26. `[spicy]` Wer in dieser Runde hat deiner Meinung nach die charmanteste Ausstrahlung?
27. `[spicy]` Welches Kompliment hast du einmal bekommen, das dich bis heute noch ein bisschen freut?
28. `[harmlos]` Was ist die verrückteste Regel, die es bei euch in der Familie oder WG jemals gab?
29. `[party]` Welcher Snack darf auf keiner Party fehlen, damit der Abend für dich gerettet ist?
30. `[spicy]` Wann hast du das letzte Mal vor Nervosität vor einem Treffen fast abgesagt?

### Pflicht (`DARES` — 30 zufällige Karten)
1. `[party]` Mach fünfzehn Sekunden lang eine liebevolle Parodie auf typische Werbespots oder erzähle einen lustigen Versprecher.
2. `[harmlos]` Mach zehn Sekunden lang eine Zeitlupen-Reaktion auf einen imaginären Lottogewinn oder nimm 1 Schluck (Wasser zählt genauso).
3. `[party]` Nenne drei Dinge, die du sofort auf eine einsame Party-Insel mitnehmen würdest, oder nimm 1 Schluck (auch Wasser).
4. `[party]` Mach zehn Sekunden lang einen eleganten Walzer-Schritt mit einem imaginären Partner oder nimm 1 Schluck (auch Wasser).
5. `[party]` Nenne in zehn Sekunden fünf Snacks, die nachts um zwei Uhr fantastisch schmecken, oder nimm 1 Schluck (auch Wasser).
6. `[harmlos]` Nenne in zehn Sekunden vier Dinge, die man im Baumarkt findet, oder mach ein Kompliment an die Person gegenüber.
7. `[party]` Mach zwanzig Sekunden Pantomime von jemandem, der im Regen ein Festivalzelt aufbaut, oder erzähle eine Camping-Panne.
8. `[party]` Sag reihum jeder Person einen Grund, warum sie auf keiner Party fehlen darf, oder nimm 1 Schluck (auch Wasser).
9. `[harmlos]` Zähle in zehn Sekunden fünf Berufe auf, die mit K oder B anfangen, oder nimm 1 Schluck (auch Wasser).
10. `[spicy]` Erfinde spontan einen kitschigen Buchtitel für dein bisheriges Liebesleben oder nimm 1 Schluck (auch Wasser zählt).
11. `[harmlos]` Rede die nächste Runde besonders fein und geschwollen wie am Hofe oder mach drei kurze Hampelmänner.
12. `[party]` Halte eine flammende Rede für mehr Snacks auf dieser Party oder nimm 1 Schluck (Wasser zählt genauso).
13. `[harmlos]` Erzähle in drei Sätzen eine völlig erfundene Geschichte über einen sprechenden Hund oder nimm 1 Schluck (auch Wasser).
14. `[harmlos]` Mach drei perfekte Verbeugungen wie nach einer Theaterpremiere oder nimm 1 Schluck (Wasser zählt genauso).
15. `[spicy]` Zeige zehn Sekunden lang, wie dein „Ich-bin-überhaupt-nicht-nervös“-Blick vor einem Date aussieht, oder nimm 1 Schluck (auch Wasser).
16. `[spicy]` Gib der Person gegenüber einen ehrlichen Tipp, womit sie bei einem ersten Treffen sofort punktet — oder nimm 1 Schluck (auch Wasser).
17. `[harmlos]` Mach zwanzig Sekunden lang Luftschlagzeug zu einem Takt, den die Gruppe klatscht, oder erzähle deinen Lieblingswitz.
18. `[harmlos]` Erkläre in zwei Sätzen, was deine persönliche Superkraft im Alltag ist, oder nimm 1 Schluck (auch Wasser).
19. `[party]` Erfinde spontan ein lustiges Trinkspiel-Gesetz für genau eine Runde (mit Wasser-Option) oder mach ein Kompliment.
20. `[spicy]` Stoße mit der Person an, die heute den besten Humor hat (auch Wasser zählt), und sag ihr warum.
21. `[party]` Lass dir von der Gruppe eine lustige Foto-Pose vorgeben und halte sie zwanzig Sekunden — oder mach ein Kompliment.
22. `[harmlos]` Sprich die nächste Minute in Zeitlupe mit tiefer Filmtrailer-Stimme oder nimm 1 Schluck (Wasser zählt genauso).
23. `[spicy]` Halte zwanzig Sekunden lang ununterbrochenen Blickkontakt mit einer Person deiner Wahl ohne zu lachen — oder nimm 1 Schluck (Wasser zählt).
24. `[spicy]` Tausche für zwei Runden den Platz mit jemandem, mit dem du heute noch wenig geredet hast — oder nimm 1 Schluck (Wasser zählt).
25. `[spicy]` Stoße gezielt mit der Person an, mit der du am liebsten auf einen Kurztrip gehen würdest (auch Wasser zählt), und sag wohin.
26. `[harmlos]` Nenne drei Dinge, die dich garantiert sofort zum Lachen bringen, oder nimm 1 Schluck (Wasser zählt genauso).
27. `[spicy]` Sag in einem Satz, was dein absolutes Traum-Date ohne großes Budget wäre, oder nimm 1 Schluck (Wasser zählt genauso).
28. `[harmlos]` Spiele fünfzehn Sekunden Pantomime von jemandem beim Zähneputzen im Halbschlaf oder summe ein Kinderlied.
29. `[harmlos]` Lobe den Musikgeschmack der Person gegenüber wie ein erfahrener Kritiker oder sag einen guten Flachwitz.
30. `[spicy]` Nenne eine Sache, die du bei einem Kennenlernen viel wichtiger findest als Aussehen, oder mach ein Kompliment nach links.

### Wortbombe (`WORD_BOMB_CATEGORIES` — 30 zufällige Kategorien)
1. Dinge in der Schultasche
2. Dinge im Werkzeugkasten
3. Berühmte Sportler
4. Podcast-Themen
5. Dinge, die man im Club verliert
6. Dinge am Strand
7. Dinge, die kalt sind
8. Desserts & Nachspeisen
9. Kuchen & Torten
10. Comic-Figuren
11. Obstsorten
12. Dinge, die rund sind
13. Dinge, die man schüttelt
14. Dinge im Supermarkt
15. Dinge im Schlafzimmer
16. Dinge im Gefrierfach
17. Dinge, die kleben
18. Dinge, die sich drehen
19. Brettspiel-Figuren & Zubehör
20. Wassersportarten
21. Wilde Tiere in Afrika
22. Länder in Nord- & Mittelamerika
23. Burger-Zutaten
24. Dinge auf dem Grill
25. Kräuter auf dem Balkon
26. Tech- & Handymarken
27. Märchenfiguren
28. Videospiel-Helden
29. Nutzlose Superkräfte
30. Berufe im Freien

---

## 5. Offene Entscheidungen für den Betreiber

- **Ton-Check:** Die 30 Stichproben je Modus oben können direkt gegengelesen werden; Anpassungen sind dank der Einzeldateien unter `src/games/content/` schnell möglich.
- **Label „Prickelnd 18+“:** `INTENSITY_LABELS.spicy` heißt weiterhin `"Prickelnd 18+"` (namensgleich zum Bestand). Falls das Label künftig noch stärker zu „Frech & Persönlich“ passen soll, kann es an einer einzigen Stelle in `src/games/content/types.ts` geändert werden.
- **PR & Merge:** Branch `feature/karten-300` ist sauber bereit für einen PR gegen `main` (kein Deploy durchgeführt, `src/services/config.ts` unverändert auf `ACTIVE_ENV = "production"` und `USE_MOCK_ONLY = false`).
