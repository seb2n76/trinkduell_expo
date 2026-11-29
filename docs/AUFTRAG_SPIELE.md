# Auftrag: Spiele und Story-Modus spürbar besser machen

**Erstellt:** 29.11.2026 · Basis: `main` @ `fa35a96` (Release 1.0 live auf Cloudflare)
**Für:** einen KI-Coding-Agenten ohne Vorwissen. Lies vorher:
`docs/PROJEKTUEBERGABE.md` (Fallen!), `docs/KONZEPT_SPIELESEKTION.md`,
`docs/STORY_ENGINE_V3.md`, `docs/CLOUDFLARE_DEPLOYMENT.md` und `AGENTS.md`
(Expo-Doku v55 lesen, bevor du Expo-Code schreibst).

---

## 0. Rückmeldung des Betreibers

> *Hier trägt der Betreiber ein, was sich beim Spielen schlecht anfühlt
> (Langeweile, unklare Bildschirme, Abbrüche, Texte, Dauer …). Diese Punkte
> haben Vorrang vor allem, was unten steht.*

---

## 1. Ausgangslage (aus Code und Doku, noch nicht durchgespielt)

### Story-Modus (Multiplayer, je Spieler ein Gerät)

| Befund | Wo |
|---|---|
| **Die v3-Engine ist gebaut, wird aber von keiner Story benutzt.** Erzählgraph mit festen 10 Runden, Variablen (`panik`, `hinweise`, `misstrauen`), Ästen, mehreren Enden, privaten Einblicken je Rolle und Trink-Hooks existiert nur in `api/src/games/storyGraph.ts` + Tests. | `api/src/games/storyGraph.ts`, `tests/storyGraph.test.js` |
| Alle drei Stories laufen noch im alten Storylet-Format (v2): Königshof 25, Haunted Manor 22, Mitternachts-Express 34 Storylets, je 25–40 Minuten. | `api/src/games/stories/*.json` |
| Der Client kann die v3-Informationen (Variablenstand, private Einblicke, Ast-Folgen, Enden) nicht darstellen. | `src/components/games/StoryGameShell.tsx` |
| `docs/STORY_ENGINE_V3.md` verweist noch auf das gelöschte `server/`. | Doku |
| Der **Messplan** aus dem Konzept (§8: Session-Dauer, Abbruchpunkt, Abschlussquote, Joker-Nutzung) ist nicht umgesetzt. Ohne diese Zahlen weiß niemand, *wo* Runden abbrechen. | `api/src/games/GameRoom.ts` |

### Lokale Spiele (ein Gerät, wird herumgereicht)

| Befund | Wo |
|---|---|
| `src/app/(tabs)/games.tsx` ist mit **2373 Zeilen** ein Monolith: Wahrheit/Pflicht, Höher/Tiefer, Skull und 1v1-Duell stecken direkt darin, während Busfahrer, Wortbombe usw. eigene Komponenten haben. | `games.tsx` |
| **14× `Alert.alert`** in Spielen — tut im Browser nichts (Falle 3.2 der Übergabe). Betroffen u. a. Duell-Herausforderung/-Annahme, Lobby, Beweisfoto. | `games.tsx` (10), `MultiplayerLobbyModal.tsx` (2), `ProofPhotoButton.tsx` (2) |
| Offen aus dem Konzept P3: Wahrheit/Pflicht mit Eskalationsleiter, Zeuge und Aufgaben mit Laufzeit (#23); 1v1-Duell als Finale von „Die Nacht“ (#24). | `KONZEPT_SPIELESEKTION.md` §7 |
| Inhaltsmenge grob: „Ich hab noch nie“ ~130, „Wer würde eher“ ~90, Wahrheiten ~70, Pflichten ~50, Wortbombe 84 Kategorien. Nach der Apple-1.4.3-Bereinigung (Release 1.0) ist unklar, ob es sich noch frisch und lustig anfühlt oder zahm/wiederholend. | `src/games/content.ts` |

---

## 2. Vorgehen

### Schritt 1 — Erst spielen, dann bauen (Pflicht)

Bevor du Code änderst, spielst du **jedes Spiel einmal komplett durch** und
schreibst einen Spielbericht nach `docs/SPIELBERICHT.md`.

- Lokal: `npm --prefix api run dev` (Worker mit lokaler D1) und
  `npx expo start --web`, `ACTIVE_ENV` in `src/services/config.ts`
  **nur lokal** auf `"local"` stellen und vor jedem Commit zurücksetzen.
- Story-Modus mit **4 Spielern**: vier Browser-Profile/Inkognito-Fenster mit
  vier Testkonten. Mindestens eine Story komplett bis zum Finale.
- Je Spiel festhalten: Dauer, wo man nicht weiß, was zu tun ist, wo man
  wartet, welche Texte sich wiederholen, Bugs (mit Schritten), was Spaß macht.
- Auch Störfälle: Spieler schließt den Tab, Host verlässt das Spiel, Handy
  sperrt den Bildschirm (Polling-Pause), zweimal schnell tippen.

**Den Spielbericht dem Betreiber zeigen und die Prioritäten bestätigen
lassen, bevor Schritt 3 beginnt.**

### Schritt 2 — Pflichtfixes (ohne Rückfrage)

1. Alle `Alert.alert` in Spielen durch `src/services/dialogs.ts` bzw.
   `notify()` ersetzen, im Browser prüfen.
2. `games.tsx` aufteilen: Wahrheit/Pflicht, Höher/Tiefer, Skull, Duell je in
   eine eigene Komponente unter `src/components/games/`, Verhalten
   unverändert. Danach ist `games.tsx` nur noch Katalog + Navigation.
3. Messplan umsetzen: `GameRoom` schreibt beim Start, bei jeder Runde und beim
   Ende (Finale **oder** Inaktivität) eine Zeile in eine neue D1-Tabelle
   (`game_sessions`: Story, Spielerzahl, Start, Ende, letzte Runde/Storylet,
   Abschluss ja/nein, Joker ausgegeben/verbraucht). Keine personenbezogenen
   Daten außer Raumcode. Auswertung als Karte in der Admin-Konsole. Neue
   Migration `api/migrations/0003_…sql`, nur additiv.
4. Bugs aus dem Spielbericht.

### Schritt 3 — Story-Modus auf v3 (nach Freigabe)

1. **Pilot:** „Mord im Mitternachts-Express“ als v3-Graph neu schreiben
   (Schema in `STORY_ENGINE_V3.md`, alle Gesetze und Wortlängen einhalten,
   `validateGraph(..., { strictText: true })` muss grün sein). Die alte
   v2-Datei bleibt, bis der Pilot abgenommen ist.
2. `StoryGameShell.tsx` für v3 erweitern: öffentliche Erzählung, privater
   Einblick nur für die berechtigte Rolle, sichtbare Spannungsanzeige der
   Variablen (ohne Zahlen zu verraten, die geheim sein sollen), Trink-Hook mit
   Alternative, Ende mit Auflösung, wer welche Rolle hatte.
3. Mit 4 Spielern durchspielen, Messwerte aus Schritt 2 ansehen, nachbessern.
4. Erst danach Königshof und Haunted Manor umziehen.
5. `STORY_ENGINE_V3.md` auf `api/` korrigieren.

### Schritt 4 — Lokale Spiele vertiefen (nach Freigabe)

1. Wahrheit/Pflicht: Eskalationsleiter, Zeuge, Aufgaben mit Laufzeit (#23).
2. 1v1-Duell als Finale von „Die Nacht“ (#24).
3. Keine Wiederholung derselben Karte, bis der Pool einer Stufe durch ist —
   pro Gerät gemerkt.
4. Inhalte nachlegen, wo der Spielbericht Wiederholung oder Langeweile zeigt.
   Zielgröße je Stufe vorher mit dem Betreiber abstimmen.

---

## 3. Regeln, die nicht verhandelbar sind

- **Apple 1.4.3 bleibt eingehalten:** jede Karte und jeder Trink-Hook hat eine
  gleichwertige Alternative zum Trinken, keine Belohnung für Menge oder Tempo,
  nichts Sexuelles. Neue Inhalte gegen diese Regel prüfen und in der Übergabe
  auflisten. Lieber albern und sozial als „hart“.
- API-Vertrag bleibt kompatibel — installierte App-Versionen müssen weiter
  funktionieren (neue Felder ja, Felder entfernen/umbenennen nein).
- Nach jeder Etappe: `npm test`, `npx tsc --noEmit`,
  `npm --prefix api run typecheck`, `npx eslint src/ tests/ api/src/` → 0 Fehler.
- Branch `feature/spiele-v3` ab `main`, kleine thematische Commits, PR gegen
  `main` am Ende. Kein Deploy, keine Secrets, nichts im Cloudflare-Dashboard.
- Deutsche UI-Texte.

## 4. Übergabe

`docs/UEBERGABE_SPIELE.md`: was gespielt wurde (mit Spielbericht-Link), was
geändert ist, Testergebnis, neue Migration, offene Entscheidungen, und die
1.4.3-Prüfliste für alle neuen oder geänderten Texte.
