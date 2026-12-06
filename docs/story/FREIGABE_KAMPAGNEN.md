# Freigabe Kampagnen-Konzept (Paket C)

**Datum:** 06.12.2026
**Vom Betreiber freigegeben, mit Einschränkung auf einen Pilot**
**Betrifft:** `docs/story/KAMPAGNEN_KONZEPT.md`, Commit `33130c7` auf
`feature/story-kampagnen`

## Wortlaut der Freigabe

> „Express als Pilot, sonst alles Ja“

## Entscheidungen zu den vier Fragen aus § 8 des Konzepts

1. **Umfang: Option B, Pilot zuerst.**
   - Nur *Mord im Mitternachts-Express* wird zur vollständigen
     3-Kapitel-Kampagne ausgebaut:
     - Kapitel 1 ist der Bestand;
     - Kapitel 2 heißt „Jagd durch das Grenzdepot“;
     - Kapitel 3 heißt „Das Tribunal im Grand Hotel“.
   - Dazu gehören Engine-Kapitel, Carryover, D1-Persistenz, Fortsetzen
     und ein kompletter Browser-Playtest.
   - **Königshof und Haunted Manor bekommen in diesem Schritt keine neuen
     Kapitel.** Ihr Ausbau wird erst nach dem Playtest des Piloten neu
     entschieden.
2. **Kurzspiel-Modus bleibt: Ja.**
   - Der Host wählt in der Lobby „Kurzspiel“ (1 Kapitel) oder „Kampagne“.
   - Für Königshof und Manor gibt es vorerst nur das Kurzspiel. Der
     Kampagnen-Schalter erscheint dort nicht.
3. **Tisch-Diskussionsphase `discuss`: Ja.**
   - 45–90 s, vom Host überspringbar.
   - Sprechauftrag-Karte wie im Konzept beschrieben.
4. **Änderung von Gesetz 1 und Kerzenlicht-Fix im Manor: Ja.**
   - Gesetz 1 gilt künftig pro Kapitel (`chapters`, je 8–10 Runden).
     Stories ohne `chapters` verhalten sich unverändert.
   - Der Kerzenlicht-Fix gilt **für das bestehende Manor-Kapitel 1** auch
     ohne neue Manor-Kapitel:
     - Startlicht 70;
     - kein Licht-Bonus durch Trink-Hooks;
     - Grundverbrauch pro Runde.
   - Die Licht-Zielkurve wird per Simulationstest abgesichert.

## Auflagen für die Umsetzung

- **Gemessen statt geschätzt:**
  - Im Konzept ist Kapitel 1 mit 38 Minuten angesetzt, gemessen wurden
    26–35 Minuten.
  - Der Pilot-Playtest misst alle drei Kapitel einzeln und die Kampagne
    gesamt.
  - Liegt die Kampagne unter 100 Minuten, steht das in der Übergabe
    zusammen mit einem Vorschlag, wie man auf 120–160 Minuten kommt.
- **Fortsetzen testen:**
  - Mindestens ein Durchlauf pausiert nach Kapitel 1 und wird später mit
    einem frischen Raum fortgesetzt.
  - Dabei wechselt mindestens ein Spieler, also eine Neuzuweisung von
    Name oder Slot.
- **Kampagnen-Code:**
  - Das Fortsetzen über den 6-stelligen Code darf keine Spielstände
    fremder Gruppen preisgeben.
  - Ist der Host eingeloggt, ist die Kampagne an `host_user_id` gebunden.
  - Codes werden ohne leicht verwechselbare Zeichen erzeugt, mit
    Rate-Limit auf Fortsetz-Versuche.
- **Express-Bestand:**
  - Kapitel 1 und alle Express-Tests bleiben unverändert grün.
  - Der Anti-Reskin-Test umfasst die drei Express-Kapitel und die
    bestehenden Königshof- und Manor-Graphen.
- Es gelten weiter alle Regeln aus `docs/AUFTRAG_INHALTE_SLF.md`, darunter:
  - Apple 1.4.3;
  - die 5 Pflicht-Prüfungen;
  - kein Prettier;
  - kein Deploy;
  - D1-Migrationen nur additiv;
  - `config.ts` vor jedem Commit zurücksetzen.
