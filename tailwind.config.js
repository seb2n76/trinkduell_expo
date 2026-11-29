/** @type {import('tailwindcss').Config} */

// Design-System: Richtung C — Party-Sticker
//
// Semantische Farben statt fester Paletten-Toene.
// Die Werte stehen als CSS-Variablen HIER und nicht in global.css: auf iOS und
// Android gibt es keine CSS-Datei, dort liest NativeWind die Variablen aus der
// Tailwind-Config. In global.css definiert haetten sie nur im Browser gewirkt.
//
// Schreibweise `rgb(var(--x) / <alpha-value>)`: so bleiben Opazitaets-Modifier
// wie `bg-surface/50` oder `border-accent/30` benutzbar.

const TOKENS = [
  "bg",
  "surface",
  "surface-alt",
  "line",
  "line-strong",
  "ink",
  "content",
  "content-muted",
  "content-faint",
  "accent",
  "accent-ink",
  "accent-2",
  "accent-2-ink",
  "success",
  "warning",
  "danger",
  "on-accent",
  "on-accent-2",
  "sticker-sun",
  "sticker-mint",
  "sticker-pink",
  "sticker-sky",
  "on-sticker",
];

// RGB-Tripel ohne rgb() — das verlangt die <alpha-value>-Schreibweise oben.
// Alle Kontraste sind per `node scripts/check-contrast.mjs` belegt (>= 4,5:1 Text, >= 3:1 UI).
const LIGHT = {
  bg: "255 246 229", // #FFF6E5 warmes Creme-Weiss
  surface: "255 255 255", // #FFFFFF
  "surface-alt": "255 235 199", // #FFEBC7
  line: "229 212 179", // #E5D4B3
  "line-strong": "27 26 23", // #1B1A17 harte Sticker-Kontur
  ink: "27 26 23", // #1B1A17 Kontur & Versatzschatten
  content: "27 26 23", // #1B1A17
  "content-muted": "77 71 64", // #4D4740
  "content-faint": "99 91 82", // #635B52
  accent: "245 78 42", // #F54E2A Tomate (Aktionsflaeche, >= 3.1:1 auf bg)
  "accent-ink": "184 50 20", // #B83214 Tomate-Text auf Hell (>= 5.4:1)
  "accent-2": "61 90 254", // #3D5AFE Elektrisch-Blau (Auswahl / Scannen)
  "accent-2-ink": "38 65 212", // #2641D4 Blau-Text auf Hell (>= 6.3:1)
  success: "22 121 75", // #16794B
  warning: "143 91 0", // #8F5B00
  danger: "198 40 40", // #C62828
  "on-accent": "27 26 23", // #1B1A17
  "on-accent-2": "255 255 255", // #FFFFFF
  "sticker-sun": "255 201 60", // #FFC93C
  "sticker-mint": "61 213 152", // #3DD598
  "sticker-pink": "255 155 203", // #FF9BCB
  "sticker-sky": "185 196 255", // #B9C4FF
  "on-sticker": "27 26 23", // #1B1A17
};

// Dunkelmodus: Partykeller — Sticker-Farben bleiben kraeftig, Konturen tiefschwarz.
const DARK = {
  bg: "28 26 36", // #1C1A24
  surface: "42 39 53", // #2A2735
  "surface-alt": "35 32 45", // #23202D
  line: "61 56 77", // #3D384D
  "line-strong": "11 10 15", // #0B0A0F
  ink: "11 10 15", // #0B0A0F
  content: "255 244 226", // #FFF4E2
  "content-muted": "212 203 189", // #D4CBBD
  "content-faint": "171 162 148", // #ABA294
  accent: "255 106 72", // #FF6A48
  "accent-ink": "255 138 110", // #FF8A6E
  "accent-2": "111 130 255", // #6F82FF
  "accent-2-ink": "154 168 255", // #9AA8FF
  success: "95 224 168", // #5FE0A8
  warning: "255 201 60", // #FFC93C
  danger: "255 122 122", // #FF7A7A
  "on-accent": "27 26 23", // #1B1A17
  "on-accent-2": "11 10 15", // #0B0A0F
  "sticker-sun": "255 201 60", // #FFC93C
  "sticker-mint": "61 213 152", // #3DD598
  "sticker-pink": "255 155 203", // #FF9BCB
  "sticker-sky": "185 196 255", // #B9C4FF
  "on-sticker": "27 26 23", // #1B1A17
};

const asVars = (palette) =>
  Object.fromEntries(Object.entries(palette).map(([k, v]) => [`--td-${k}`, v]));

const config = {
  content: ["./src/app/**/*.{js,jsx,ts,tsx}", "./src/components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  // Pflicht fuer setColorScheme() aus nativewind — ohne das wirft der Aufruf.
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        // Display: Fredoka (OFL)
        display: ["Fredoka_600SemiBold", "sans-serif"],
        "display-medium": ["Fredoka_500Medium", "sans-serif"],
        "display-bold": ["Fredoka_700Bold", "sans-serif"],
        // Text: Figtree (OFL)
        body: ["Figtree_400Regular", "sans-serif"],
        "body-medium": ["Figtree_500Medium", "sans-serif"],
        "body-semibold": ["Figtree_600SemiBold", "sans-serif"],
        "body-bold": ["Figtree_700Bold", "sans-serif"],
        sans: ["Figtree_400Regular", "sans-serif"],
      },
      borderRadius: {
        // Zwei feste Eckenradien (plus full fuer Pillen/Avatare)
        sticker: "12px",
        sheet: "24px",
      },
      colors: {
        // ── Semantische Tokens ────────────────────────────────────────────
        ...Object.fromEntries(
          TOKENS.map((name) => [name, `rgb(var(--td-${name}) / <alpha-value>)`])
        ),

        // ── Bestand ───────────────────────────────────────────────────────
        // Bleibt fuer noch nicht umgestellte Spiele-/Admin-Screens.
        slate: { 950: "#1C1A24" },
        fuchsia: { 500: "#FF9BCB" },
        cyan: { 400: "#FF5A36" },
        emerald: { 500: "#3DD598" },
        yellow: { 400: "#FFC93C" },
        rose: { 500: "#C62828" },
      },
    },
  },
  plugins: [
    ({ addBase }) =>
      addBase({
        // Hell als Grundzustand, Dunkel als Ausnahme darueber.
        ":root": asVars(LIGHT),
        ".dark:root": asVars(DARK),
        ".dark": asVars(DARK),
      }),
  ],
};

// Export fuer scripts/check-contrast.mjs (wird von Tailwind ignoriert)
config._palettes = { LIGHT, DARK };

module.exports = config;
