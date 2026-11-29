# TrinkDuell — Design-System (Richtung C: Party-Sticker)

**Stand:** 29.11.2026 · **Gewählte Richtung:** C · Party-Sticker

---

## 1. Haltung

Wie ein vollgeklebter Kühlschrank auf der WG-Party: hell, spielerisch, laut — aber jede Farbe hat eine feste Aufgabe. Statt generischer „dunkler Glas-Karten mit Neon-Cyan“ arbeitet TrinkDuell mit klaren, warmen Flächen, dicken Konturen (`2 px`), harten Versatzschatten (`3 px`) und gezielt gesetzten Sticker-Akzenten.

- **Grundzustand:** Hell (`#FFF6E5`, warmes Creme-Weiß).
- **Dunkelmodus („Partykeller“):** Tiefes Dunkelviolett-Grau (`#1C1A24`) mit denselben kräftigen Sticker-Farben und tiefschwarzen Konturen (`#0B0A0F`).

---

## 2. Farb-Tokens

Quelle der Wahrheit ist `tailwind.config.js`, exakt gespiegelt in `src/services/theme.tsx` (`PALETTE`).
`node scripts/check-contrast.mjs` prüft automatisch die Synchronität beider Dateien und die WCAG-Kontraste (**≥ 4,5:1** für Text, **≥ 3,0:1** für UI-Elemente/Icons).

| Token | Hell | Dunkel | Aufgabe |
|---|---|---|---|
| `bg` | `#FFF6E5` | `#1C1A24` | Seitenhintergrund |
| `surface` | `#FFFFFF` | `#2A2735` | Karten, Eingabefelder, Tab-Leiste |
| `surface-alt` | `#FFEBC7` | `#23202D` | Abgesetzte Flächen, Hinweisboxen |
| `line` | `#E5D4B3` | `#3D384D` | Feine Trennlinien in Listen |
| `line-strong` / `ink` | `#1B1A17` | `#0B0A0F` | Sticker-Konturen (2 px) & harte Versatzschatten |
| `content` | `#1B1A17` | `#FFF4E2` | Primärtext |
| `content-muted` | `#4D4740` | `#D4CBBD` | Sekundärtext, Unterzeilen |
| `content-faint` | `#635B52` | `#ABA294` | Platzhalter, Zeitstempel, inaktive Tabs |
| `accent` | `#F54E2A` | `#FF6A48` | Primäre Aktion (Tomate), Text darauf immer `on-accent` (`#1B1A17`) |
| `accent-ink` | `#B83214` | `#FF8A6E` | Akzent-Text & Links auf `bg` / `surface` |
| `accent-2` | `#3D5AFE` | `#6F82FF` | Sekundäre Aktion / aktive Auswahl (Blau), Text darauf `on-accent-2` |
| `accent-2-ink` | `#2641D4` | `#9AA8FF` | Sekundär-Text auf `bg` / `surface` |
| `sticker-sun` | `#FFC93C` | `#FFC93C` | Hero-Sticker, Rang #3, Highlights (`on-sticker`: `#1B1A17`) |
| `sticker-mint` | `#3DD598` | `#3DD598` | Wasserpause, eigene Position, Erfolg (`on-sticker`: `#1B1A17`) |
| `sticker-pink` | `#FF9BCB` | `#FF9BCB` | Favoriten-Sticker, Akzent-Kachel (`on-sticker`: `#1B1A17`) |
| `sticker-sky` | `#B9C4FF` | `#B9C4FF` | Favoriten-Sticker, Rang #2 (`on-sticker`: `#1B1A17`) |
| `success` | `#16794B` | `#5FE0A8` | Positiver Status auf `bg`/`surface` |
| `warning` | `#8F5B00` | `#FFC93C` | Warnung / Hinweis |
| `danger` | `#C62828` | `#FF7A7A` | Fehler, Löschen, Destruktiv |

---

## 3. Typografie

Zwei lokal eingebundene Open-Source-Schriften (**SIL Open Font License 1.1**, Google Fonts), konfiguriert über das `expo-font`-Config-Plugin in `app.json` (nativ eingebettet) sowie `useFonts()` in `src/app/_layout.tsx` (Web & Expo Go).

- **Display:** `Fredoka` (`font-display-medium` 500, `font-display` 600, `font-display-bold` 700) — für Überschriften, große Zahlen, Buttons, Sticker-Titel.
- **Text:** `Figtree` (`font-body` 400, `font-body-medium` 500, `font-body-semibold` 600, `font-body-bold` 700) — für Fließtext, Labels, Eingabefelder, Listen.

### Typo-Skala

| Stufe | Tailwind | Einsatz |
|---|---|---|
| `32 px` | `text-3xl font-display-bold` | Begrüßung, große Zähler, Screen-Hero |
| `24 px` | `text-2xl font-display-bold` | Seitentitel, Podiums-Zahlen |
| `20 px` | `text-xl font-display` | Abschnittstitel, Sheet-Kopf |
| `16 px` | `text-base font-body-medium` | Fließtext, Eingabefelder, Listentitel |
| `14 px` | `text-sm font-body-semibold` | Feld-Labels, Unterzeilen, Aktions-Links |
| `12 px` | `text-xs font-body-medium` | Metadaten, Zeitstempel, Badges (**Untergrenze**) |

`text-[10px]`, `text-[9px]`, `text-[8px]` und `font-black uppercase tracking-widest` sind **verboten**. Großbuchstaben werden nicht als Standard-Label eingesetzt.

---

## 4. Formen, Icons & Touch-Ziele

- **Eckenradien:** genau zwei Stufen — `rounded-sticker` (`12 px`) für Buttons, Felder und Karten sowie `rounded-sheet` (`24 px`) für Hero-Flächen und Modals/Sheets. Dazu `rounded-full` für Pillen, Chips und Avatare.
- **Sticker-Rahmen:** `2 px` Kontur in `ink` + harter Versatzschatten (`3 px`). Auf Android ohne nativen Offset-Schatten über `borderRightWidth`/`borderBottomWidth` (`5 px`) gelöst.
- **Icons:** Durchgängig **Ionicons (gefüllt)** als eine einheitliche Bildsprache. Emojis nur dort, wo sie echter Nutzer-Inhalt sind (Feed-Reaktionen), nicht als Deko in Überschriften oder Buttons.
- **Touch-Ziele:** mindestens `44 × 44 pt` für alle Buttons, Icon-Buttons und Listenzeilen.

---

## 5. UI-Bausteine (`src/components/ui/`)

| Baustein | Zweck |
|---|---|
| `StickerSurface` | Grundfläche mit Kontur, Versatzschatten, optionaler Sticker-Farbe (`sun`, `mint`, `pink`, `sky`, `accent`, `accent2`) und optionaler Drehung (`tilt`) |
| `Button` | Primär (`primary` Tomate), Sekundär (`secondary` Blau), Neutral (`neutral`), Destruktiv (`danger`), Text (`ghost`) — immer ≥ 44/52 px hoch |
| `TextField` | Eingabefeld mit lesbarem Label (14 px), optionalem Icon, rechtem Element und Fehlermeldung |
| `SectionHeader` | Abschnittstitel in `Fredoka` mit optionalem Aktions-Link rechts |
| `ListRow` | Listenzeile mit feiner Trennlinie statt Karten-Overhead (≥ 52 px hoch) |
| `Badge` | Pillen-Statusanzeige mit hohem Kontrast |
| `SheetHeader` | Einheitlicher Modal-/Sheet-Kopf mit 44×44 Schließen-Button |
| `BrandLogo` | Zwei gegeneinander gedrehte Sticker (`Trink` Gelb / `Duell` Tomate) |

---

## 6. Do / Don't

- **Do:** Semantische Tokens (`bg-bg`, `bg-surface`, `text-content`, `bg-sticker-sun`) und Bausteine aus `@/components/ui` verwenden.
- **Don't:** Keine festen `bg-slate-900`, `text-cyan-400`, keine `/10`-Glasflächen als Standard, keine 10px-Großbuchstaben-Labels.
- **Do:** Listen als Listen mit `ListRow` rendern; Sticker-Farben gezielt für Hero, Favoriten, Podium und eigene Position reservieren.
- **Don't:** Nicht jede Zeile auf dem Bildschirm bunt einfärben oder drehen — Kontrast entsteht durch Ruhe um die Sticker herum.
