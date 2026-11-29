# Auftrag: Eigenes Design statt „KI-Template-Look“

**Erstellt:** 29.11.2026 · Basis: `main` @ `ddfbfe0`
**Für:** einen KI-Coding-Agenten ohne Vorwissen. Lies vorher
`docs/PROJEKTUEBERGABE.md` (Fallen, v. a. Modal-Reihenfolge auf Web und
`Alert.alert`), `AGENTS.md` (Expo-Doku v55 lesen, bevor du Expo-Code oder
`app.json` änderst), `tailwind.config.js` und `src/services/theme.tsx`.

---

## 0. Ziel in einem Satz

TrinkDuell soll aussehen wie eine App mit eigener Handschrift — eine Bar, ein
Stammtisch, ein Spieleabend mit Freunden — und nicht wie das Standard-Ergebnis
aus „dunkles Tailwind-Dashboard, Neon-Cyan, alles fett und in Großbuchstaben“.

**Was sich nicht ändert:** Funktionen, Abläufe, API, Texte mit rechtlicher
Bedeutung (Altersabfrage, Rechtstexte, Verantwortungs-Hinweise). Das ist ein
Design-Auftrag, kein Umbau.

---

## 1. Befund (gemessen im Code und an der Live-App)

### Warum es „nach KI“ aussieht

| Muster | Zahl | Wirkung |
|---|---|---|
| Palette = Tailwind-Standard: `slate-950/900` Grund, `cyan-400` Akzent, `purple-400` Zweitakzent, Lila→Cyan-Verlauf im Logo | durchgehend | die häufigste Kombination generierter UIs; nichts daran ist „TrinkDuell“ |
| **Keine eigene Schrift** (`fontFamily` kommt 0× vor) — nur die Systemschrift | – | keine Wiedererkennung |
| `font-black` | **541×** | alles schreit gleich laut, keine Hierarchie |
| `uppercase` | **351×** | Labels wie „USERNAME ODER E-MAIL“ wirken wie ein Admin-Panel |
| `tracking-widest` / `tracking-wider` | **268×** | dito |
| Schrift **unter 11 px** (`text-[10px]` 198×, `[9px]` 107×, `[8px]` 42×, `[7px]` 9×) | **356×** | auf dem Handy kaum lesbar, wirkt gedrängt; Barrierefreiheit |
| `rounded-2xl` / `rounded-3xl` | 296× | jede Fläche ist dieselbe weiche Karte |
| Halbtransparente Farbflächen `/10` `/20` | 210× | „Glas-Karte mit Tönung“-Look überall |
| Emojis als Deko/Icons | 163× (games.tsx 61, AchievementModal 34, Busfahrer 17, Dashboard 14) | gemischt mit 267 Ionicons → zwei Bildsprachen gleichzeitig |
| Generische Texte | z. B. „Der gamifizierte Party-Tracker“, „Willkommen zurück!“ (`src/app/(auth)/login.tsx`) | klingt nach Vorlage, nicht nach Marke |

### Was gut ist und bleibt

- **Semantische Tokens** (`bg-surface`, `text-content`, `accent` …) in
  `tailwind.config.js`, gespiegelt in `src/services/theme.tsx` (`PALETTE`)
  — ein Re-Design ist damit an einer Stelle möglich. **Beide Stellen müssen
  immer übereinstimmen** (Kommentar in `theme.tsx` beachten).
- Hell- und Dunkel-Modus existieren, Kontraste sind bewusst gewählt
  (Kommentare in `tailwind.config.js`).

---

## 2. Vorgehen

### Schritt 1 — Bestandsaufnahme mit Screenshots

App lokal starten (Worker `npm --prefix api run dev`, App `npx expo start --web`,
`ACTIVE_ENV` **nur lokal** auf `"local"`, vor jedem Commit zurück auf
`"production"`). Mit Testkonten jeden Bildschirm in **375 × 812** (Handy) in
Dunkel und Hell aufnehmen:

Altersabfrage, Login, Registrierung, Passwort vergessen · Dashboard
(`(tabs)/index`) · Feed · Spiele-Katalog + je ein lokales Spiel + Story-Lobby ·
Rangliste · Profil · Freunde/Gruppen · Chat · Karte · Benachrichtigungen ·
Einstellungen · Hilfe · Erfolgs-Popup (`AchievementModal`) · Level-Up.

Ablage: `docs/design/vorher/<screen>-<dark|light>.png`. Zu jedem Screen ein
Satz: was ist die *eine* wichtigste Aktion, und sieht man sie sofort?

### Schritt 2 — Drei Richtungen zur Auswahl (Betreiber entscheidet)

Baue **drei** Richtungen als statische Mockups von je **drei Screens**
(Login, Dashboard, Rangliste) — als HTML-Datei oder Screenshot-Collage unter
`docs/design/richtungen/`. Jede Richtung mit Palette, Schriftpaar, Icon-Stil
und einem Satz Haltung. Vorschläge als Startpunkt, nicht als Pflicht:

| Richtung | Haltung | Farbe | Schrift |
|---|---|---|---|
| **A · Stammtisch** | warm, analog: Bierdeckel, Kreidetafel, Strichliste | Creme/Papier, tiefes Flaschengrün, Kupfer/Ocker | kräftige Condensed- oder Slab-Display-Schrift + ruhige Grotesk |
| **B · Späte Bar** | dunkel, aber warm und edel statt Neon | warmes Fast-Schwarz (kein Slate-Blau), **eine** Signaturfarbe (z. B. Bernstein) | Display-Serif oder markante Grotesk + neutrale Textschrift |
| **C · Party-Sticker** | hell, verspielt, laut — aber gezielt | kräftige Grundfarben auf Weiß, dicke Konturen, Sticker-Formen | runde, verspielte Display-Schrift + klare Textschrift |

**Dem Betreiber die drei Richtungen zeigen und die Wahl abwarten, bevor
Schritt 3 beginnt.**

### Schritt 3 — Design-System (nach der Wahl)

1. **Schriften:** zwei Familien (Display + Text), Lizenz OFL (z. B. aus
   Google Fonts), lokal eingebunden über `expo-font` (Doku v55: Config-Plugin
   bevorzugt, damit nativ nichts nachlädt). In `tailwind.config.js` als
   `font-display` / `font-body` hinterlegen.
2. **Typo-Skala** mit festen Stufen (z. B. 12 / 14 / 16 / 20 / 24 / 32).
   **Untergrenze 12 px**, 11 px nur für echte Fußnoten. `font-black` nur noch
   für Display-Momente (Zahlen, Titel), Fließtext und Labels normal/medium.
   Großbuchstaben nur dort, wo es Absicht ist (z. B. eine Kategorie-Marke),
   nicht als Standard-Label.
3. **Farben:** neue Werte in `LIGHT`/`DARK` (`tailwind.config.js`) **und**
   `PALETTE` (`theme.tsx`). Kontrast Text ≥ 4,5:1, große Schrift/Icons ≥ 3:1
   — mit Prüfskript belegen. `accent-2` nur behalten, wenn die Richtung eine
   zweite Farbe wirklich braucht.
4. **Formen & Tiefe:** höchstens zwei Eckenradien (klein für Felder/Buttons,
   groß für Sheets). Karten nicht automatisch überall: Listen dürfen Listen
   sein. Getönte `/10`-Flächen sparsam.
5. **Icons:** **eine** Bildsprache. Ionicons behalten *oder* ein anderes Set
   konsequent — Emojis nur dort, wo sie Inhalt sind (Reaktionen im Feed,
   Getränke-Symbole), nicht als Deko in Überschriften und Buttons.
6. **Bausteine** als Komponenten unter `src/components/ui/` (Button,
   Textfeld mit Label, Karte, Listenzeile, Abschnittstitel, Badge, Sheet-
   Kopf), damit nicht jeder Screen Klassen neu zusammensetzt.
7. Doku `docs/DESIGN.md`: Tokens, Skala, Bausteine, Do/Don't mit Beispielen.

### Schritt 4 — Screens umstellen

Reihenfolge: Altersabfrage/Login/Registrierung → Dashboard → Rangliste →
Feed → Profil/Einstellungen/Hilfe → Freunde/Chat/Karte → Erfolge/Level-Up.

**Spiele-Bildschirme zuletzt:** Ein anderer Agent arbeitet parallel auf
`feature/spiele-v3` und teilt dort `src/app/(tabs)/games.tsx` auf und baut
`StoryGameShell.tsx` um. Die Spiele-Dateien erst anfassen, wenn dieser Branch
gemergt ist — bis dahin nur Tokens und `src/components/ui/` liefern, die die
Spiele dann übernehmen.

Nach jedem Screen: Vorher/Nachher-Screenshot nach `docs/design/nachher/`.

### Schritt 5 — Marke & Store

1. **Texte mit Stimme:** Login-Unterzeile, Leerzustände, Fehlermeldungen,
   Buttons neu formulieren — kurz, mit Humor, passend zur gewählten
   Richtung. Verantwortungs- und Rechtstexte **nicht** umschreiben.
2. **App-Icon & Splash:** Vorschlag passend zur Richtung (das aktuelle
   Lila-Cyan-Verlaufs-Icon gehört zum Template-Look). Nur als Vorschlag in
   `docs/design/icon/` mit Varianten — Austausch erst nach Freigabe, weil das
   Icon auch in den Store-Einträgen landet (`scripts/brand-icon.js`,
   `assets/brand/`, `app.json`).
3. Landingpage `site/` an dieselben Tokens/Schriften angleichen.
4. Store-Screenshots (`docs/store/screenshots.md`) erst nach dem Umbau machen.

---

## 3. Regeln

- **Keine Funktionsänderungen.** Alle Tests bleiben grün: `npm test`,
  `npx tsc --noEmit`, `npm --prefix api run typecheck`,
  `npx eslint src/ tests/ api/src/` → 0 Fehler.
- Jede Änderung auf **Web und nativ** prüfen (Web im Browser bei 375 px und
  ≥ 1024 px; nativ mindestens ein Blick per Expo Go/Dev-Build oder Hinweis in
  der Übergabe, was ungeprüft ist). Hell **und** Dunkel.
- Touch-Ziele ≥ 44 × 44 pt. Keine Information nur über Farbe.
- Modale: neue Dialoge im JSX **nach** dem öffnenden Modal (Falle der
  Übergabe), keine `Alert.alert`.
- Apple 1.4.3: Bildsprache und Texte animieren nicht zu viel/schnell Trinken
  (keine Bilder von Shots in Serie, keine „Saufen“-Sprache).
- Branch `feature/design` ab `main`, kleine Commits (je Schritt/Screen),
  PR gegen `main`. Kein Deploy, keine Secrets, kein Dashboard.
- Deutsche UI-Texte.

## 4. Übergabe

`docs/UEBERGABE_DESIGN.md`: gewählte Richtung, Tokens, Schriften mit
Lizenz, Liste der umgestellten Screens mit Vorher/Nachher, was nativ
ungeprüft ist, offene Entscheidungen (Icon, Splash), Testergebnis.
