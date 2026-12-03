/**
 * Zentrales Inhalts-Verzeichnis für die Kartenspiele von TrinkDuell.
 *
 * Aufgeteilt in eine Datei je Modus unter `src/games/content/`. Alle Exporte
 * bleiben namensgleich zum früheren `src/games/content.ts`.
 *
 * Ton & Apple 1.4.3: Jede Aufgabe bietet eine gleichwertige Alternative,
 * Wasser zählt genauso, nichts Sexuelles, keine Belohnung für Menge/Tempo.
 */

import { TRUTHS } from "./truths";
import { DARES } from "./dares";

export { INTENSITY_LABELS } from "./types";
export type { Intensity } from "./types";
export { NEVER_HAVE_I_EVER } from "./neverHaveIEver";
export { WHO_WOULD_RATHER } from "./whoWouldRather";
export { TRUTHS, DARES };
export { WORD_BOMB_CATEGORIES, WORD_BOMB_EASY_CATEGORIES } from "./wordBomb";

export const ALL_TRUTHS: string[] = [
  ...TRUTHS.harmlos,
  ...TRUTHS.party,
  ...TRUTHS.spicy,
];

export const ALL_DARES: string[] = [
  ...DARES.harmlos,
  ...DARES.party,
  ...DARES.spicy,
];

/** Zufälliges Element, ohne das zuletzt gezeigte zu wiederholen. */
export function pickRandom<T>(list: T[], exclude?: T): T {
  if (!list || list.length === 0) throw new Error("pickRandom: leere Liste");
  if (list.length === 1) return list[0];
  let item = list[Math.floor(Math.random() * list.length)];
  let guard = 0;
  while (exclude !== undefined && item === exclude && guard < 10) {
    item = list[Math.floor(Math.random() * list.length)];
    guard++;
  }
  return item;
}
