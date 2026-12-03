/**
 * Kartenstapel ohne Wiederholung.
 *
 * `pickRandom` zieht mit Zurücklegen — bei ~40 Karten pro Stufe tauchte die
 * erste Wiederholung im Schnitt schon nach wenigen Runden auf. Hier wird jeder
 * Pool einmal gemischt und Karte für Karte abgetragen; erst wenn er leer ist,
 * wird neu gemischt (ohne dass die letzte Karte direkt wieder oben liegt).
 *
 * Die Stapel liegen auf Modulebene, damit „Pause" (Spiel minimieren und
 * wieder öffnen) den Fortschritt nicht zurücksetzt. Ein App-Neustart beginnt
 * mit frisch gemischten Stapeln.
 */

interface Deck<T> {
  source: readonly T[];
  remaining: T[];
  last?: T;
}

const decks = new Map<string, Deck<unknown>>();

function shuffle<T>(list: readonly T[]): T[] {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Nächste Karte aus dem Stapel `key`. Wiederholt erst, wenn alle durch sind. */
export function drawCard<T>(key: string, source: readonly T[]): T {
  if (!source || source.length === 0) throw new Error(`drawCard: leerer Pool „${key}"`);
  let deck = decks.get(key) as Deck<T> | undefined;
  if (!deck || deck.source !== source) {
    deck = { source, remaining: shuffle(source) };
    decks.set(key, deck as Deck<unknown>);
  }
  if (deck.remaining.length === 0) {
    deck.remaining = shuffle(source);
    // Kein direktes Doppel an der Nahtstelle zweier Durchgänge.
    if (deck.remaining.length > 1 && deck.remaining[deck.remaining.length - 1] === deck.last) {
      deck.remaining.unshift(deck.remaining.pop() as T);
    }
  }
  const card = deck.remaining.pop() as T;
  deck.last = card;
  return card;
}

/** Wie viele Karten im Stapel `key` noch ungesehen sind (für Anzeigen). */
export function cardsLeft(key: string, source: readonly unknown[]): number {
  const deck = decks.get(key);
  if (!deck || deck.source !== source) return source.length;
  return deck.remaining.length;
}

// ---------------------------------------------------------------------------
// Schluck-Statistik
// ---------------------------------------------------------------------------

/**
 * Zählt pro Spiel und Spieler, wie oft jemand „trinken musste" (Schluck oder
 * die alkoholfreie Alternative — die App unterscheidet bewusst nicht und
 * belohnt keine Menge). Liegt ebenfalls auf Modulebene, damit Pause den
 * Zähler behält.
 */
const tallies = new Map<string, Record<string, number>>();

export function getTally(key: string): Record<string, number> {
  return { ...(tallies.get(key) || {}) };
}

export function addTally(key: string, playerIds: string[]): Record<string, number> {
  const t = { ...(tallies.get(key) || {}) };
  for (const id of playerIds) t[id] = (t[id] || 0) + 1;
  tallies.set(key, t);
  return { ...t };
}

export function resetTally(key: string): void {
  tallies.delete(key);
}
