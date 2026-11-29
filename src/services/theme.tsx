import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useColorScheme } from "nativewind";

/**
 * Farbschema der App (Design-Richtung C: Party-Sticker).
 *
 * Zwei Wege fuehren zur selben Farbe, weil React Native beide braucht:
 *
 *   Klassen  `bg-surface`, `text-content`   → CSS-Variablen (tailwind.config.js)
 *   Werte    `color={c.accent}` bei Icons   → useThemeColors()
 *
 * Ionicons und Inline-Styles nehmen keine Tailwind-Klasse entgegen, sondern
 * einen echten Farbwert. Die beiden Listen muessen deshalb uebereinstimmen —
 * `node scripts/check-contrast.mjs` prueft Kontraste und Synchronitaet.
 */

export type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "trinkduell_theme_preference";

/** Grundzustand von Party-Sticker ist Hell; wer Dunkel waehlt, bekommt den Partykeller. */
const DEFAULT_PREFERENCE: ThemePreference = "light";

export interface ThemeColors {
  bg: string;
  surface: string;
  surfaceAlt: string;
  line: string;
  lineStrong: string;
  ink: string;
  content: string;
  contentMuted: string;
  contentFaint: string;
  accent: string;
  accentInk: string;
  accent2: string;
  accent2Ink: string;
  success: string;
  warning: string;
  danger: string;
  onAccent: string;
  onAccent2: string;
  stickerSun: string;
  stickerMint: string;
  stickerPink: string;
  stickerSky: string;
  onSticker: string;
}

const PALETTE: Record<"light" | "dark", ThemeColors> = {
  light: {
    bg: "#fff6e5",
    surface: "#ffffff",
    surfaceAlt: "#ffebc7",
    line: "#e5d4b3",
    lineStrong: "#1b1a17",
    ink: "#1b1a17",
    content: "#1b1a17",
    contentMuted: "#4d4740",
    contentFaint: "#635b52",
    accent: "#f54e2a",
    accentInk: "#b83214",
    accent2: "#3d5afe",
    accent2Ink: "#2641d4",
    success: "#16794b",
    warning: "#8f5b00",
    danger: "#c62828",
    onAccent: "#1b1a17",
    onAccent2: "#ffffff",
    stickerSun: "#ffc93c",
    stickerMint: "#3dd598",
    stickerPink: "#ff9bcb",
    stickerSky: "#b9c4ff",
    onSticker: "#1b1a17",
  },
  dark: {
    bg: "#1c1a24",
    surface: "#2a2735",
    surfaceAlt: "#23202d",
    line: "#3d384d",
    lineStrong: "#0b0a0f",
    ink: "#0b0a0f",
    content: "#fff4e2",
    contentMuted: "#d4cbbd",
    contentFaint: "#aba294",
    accent: "#ff6a48",
    accentInk: "#ff8a6e",
    accent2: "#6f82ff",
    accent2Ink: "#9aa8ff",
    success: "#5fe0a8",
    warning: "#ffc93c",
    danger: "#ff7a7a",
    onAccent: "#1b1a17",
    onAccent2: "#0b0a0f",
    stickerSun: "#ffc93c",
    stickerMint: "#3dd598",
    stickerPink: "#ff9bcb",
    stickerSky: "#b9c4ff",
    onSticker: "#1b1a17",
  },
};

interface ThemeContextValue {
  /** Was der Nutzer gewaehlt hat. */
  preference: ThemePreference;
  /** Was daraus tatsaechlich folgt — "system" ist hier schon aufgeloest. */
  scheme: "light" | "dark";
  colors: ThemeColors;
  setPreference: (next: ThemePreference) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: DEFAULT_PREFERENCE,
  scheme: "light",
  colors: PALETTE.light,
  setPreference: async () => {},
});

export const useTheme = () => useContext(ThemeContext);

/** Kurzform fuer den haeufigsten Fall: nur die Farbwerte. */
export const useThemeColors = (): ThemeColors => useContext(ThemeContext).colors;

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { colorScheme, setColorScheme } = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(DEFAULT_PREFERENCE);

  useEffect(() => {
    (async () => {
      let gespeichert: ThemePreference = DEFAULT_PREFERENCE;
      try {
        const wert = await AsyncStorage.getItem(STORAGE_KEY);
        if (wert === "system" || wert === "light" || wert === "dark") gespeichert = wert;
      } catch (e) {
        console.warn("Farbschema konnte nicht gelesen werden:", e);
      }
      setPreferenceState(gespeichert);
      setColorScheme(gespeichert);
    })();
  }, [setColorScheme]);

  const setPreference = useCallback(
    async (next: ThemePreference) => {
      setPreferenceState(next);
      setColorScheme(next);
      try {
        await AsyncStorage.setItem(STORAGE_KEY, next);
      } catch (e) {
        console.warn("Farbschema konnte nicht gespeichert werden:", e);
      }
    },
    [setColorScheme]
  );

  // colorScheme kommt von NativeWind und hat "system" bereits aufgeloest.
  const scheme: "light" | "dark" = colorScheme === "dark" ? "dark" : "light";

  return (
    <ThemeContext.Provider
      value={{ preference, scheme, colors: PALETTE[scheme], setPreference }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
