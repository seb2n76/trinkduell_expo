# Freigabe der Konzepte Königshof & Haunted Manor

**Datum:** 01.12.2026 · **Vom Betreiber freigegeben, mit Nachbesserungen**
**Betrifft:** `docs/story/court_treason_v3.md` und `docs/story/haunted_manor_v3.md` (Commit `238595c` auf `feature/story-eigenstaendig`)

## Entscheidungen des Betreibers (Wortlaut der Auswahl)

1. **Haunted Manor mit 8 Runden:** „Ja, 8 Runden“.
   - Gesetz 1 wird pro Story konfigurierbar: `totalRounds`, Standard 10,
     zulässig 8–10.
   - Express und Königshof bleiben bei 10 Runden.
2. **Störer im Manor:** „Nein, reines Co-Op“.
   - Die Rolle „Der Fluchgebundene“ entfällt bei allen Spielerzahlen.
   - Die Rollen 6–8 sind Team-Rollen.
   - Für 6 Spieler wird eine neue Team-Rolle mit eigenem Raum-Bonus
     ergänzt.
3. **Freigabe:** „Mit Nachbesserungen“.
   - Beide Konzepte sind freigegeben.
   - **Vor** dem ersten Code-Commit werden die Punkte unten im jeweiligen
     Konzept-Dokument geklärt und als eigener Commit festgehalten.
   - Für diese Klärung ist keine erneute Rückfrage nötig.
   - Weicht eine Klärung spürbar vom Konzept ab, kurz in der Übergabe
     begründen.

## Nachbesserungen Königshof

- **Pakt-Regeln exakt definieren:**
  - Wann gilt ein *Stimm-Pakt* als gehalten oder gebrochen?
  - Wann gilt ein *Thron-Bündnis* als gebrochen? Welche Aktionen zählen
    als „Angriff“?
  - Gilt ein Pakt nur für eine Runde oder bis zum Ende? Kann man ihn
    offen kündigen, ohne ihn zu brechen?
- **Verrat darf nicht die sichere Strategie sein:**
  - Bruch bringt +3, Halten +2.
  - Beschreibe, warum Treue sich über das ganze Spiel lohnt (Enden,
    Ziele, Rückbezüge).
  - Im Playtest prüfen, ob Spieler einfach immer brechen.
- **Enden-Reihenfolge festlegen:**
  - Wenn mehrere Bedingungen zutreffen (z. B. Schattenregentschaft und
    Alleinherrschaft), welche gewinnt?
  - Es braucht ein ausdrückliches `fallback`-Ende.
- **Krönungsabstimmung in R10:**
  - Darf man sich selbst wählen?
  - Wie wird ein Patt aufgelöst?
  - Wie werden Gewichtungen gezählt, wenn Spieler fehlen?
- **Handy-Zeit begrenzen:**
  - Pakt-Angebote nur in festgelegten Runden, nicht in jeder.
  - Ziel: In jeder Runde wird mehr geredet als getippt.

## Nachbesserungen Haunted Manor

- **Raumliste vereinheitlichen:**
  - Varianten und R4 nennen „Kapelle“ und „Keller/Kellergewölbe“, der
    Grundriss kennt sie nicht.
  - Ein vollständiger Grundriss mit allen Räumen, die irgendwo vorkommen.
- **Rätsel brauchen echte Denkarbeit:**
  - Die Kombinations-Optionen enthalten plausible Ablenker.
  - Die richtige Lösung darf nicht direkt in einem einzelnen Fund stehen.
  - Mindestens ein Rätsel verlangt Infos aus drei Räumen.
- **Eingeschlossene Spieler spielen weiter:**
  - Wer eingeschlossen ist, darf nicht untätig warten.
  - Er bekommt eigene Wahrnehmungen und Aktionen, z. B. Hinweise durch
    die Wand oder einen eigenen Fluchtversuch.
- **Leere Räume:**
  - Was passiert, wenn bei 4 Spielern ein Pflicht-Raum leer bleibt?
  - Es muss einen Ausweg geben (Extra-Licht opfern), keine Sackgasse.
- **Zu wenig Siegel ergibt kein Spiel ohne Ausweg:**
  - Prüfen, dass `siegel >= 3` auf jedem Pfad noch erreichbar ist, wenn
    die Gruppe gut spielt.

## Für beide

- Neue Textgrenzen (`publicNarrative` 50–90 Wörter) gelten für beide neuen
  Stories, der Express bleibt unverändert grün.
- Struktur-Test „Graphen paarweise verschieden“ wie im Auftrag.
- Playtest mit echten Browser-Profilen. Dauer wird gemessen, nicht geschätzt.
