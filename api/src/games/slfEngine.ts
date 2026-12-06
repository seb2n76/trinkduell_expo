/**
 * Stadt-Land-Fluss (Multiplayer) — reine Spiellogik ohne IO.
 *
 * Läuft im Cloudflare Durable Object `GameRoom` (Modus `slf`, `gameId = "stadt_land_fluss"`)
 * sowie direkt in Node-Unit-Tests.
 *
 * - Zufällige Buchstabenziehung per WebCrypto (`randomInt`), ohne Wiederholung.
 * - Antworten anderer Spieler bleiben bis zur Prüfphase strikt geheim.
 * - Saubere deutsche Normalisierung (Artikel, Umlaute, ß, Groß-/Kleinschreibung).
 * - Mehrheitsregel bei Abstimmung: gültig bei ✓ >= ✗ (Patt für den Schreiber).
 * - Punkte: 20 (einzige gültige Antwort), 10 (gültig & einzigartig), 5 (doppelt), 0 (ungültig).
 */

import { randomInt } from "./template.ts";
import { validateText } from "../validation.ts";

export const SLF_GAME_ID = "stadt_land_fluss";
export const SLF_MIN_PLAYERS = 2;
export const SLF_MAX_PLAYERS = 16;
export const SLF_MIN_CATEGORIES = 4;
export const SLF_MAX_CATEGORIES = 8;
export const SLF_MIN_ROUNDS = 3;
export const SLF_MAX_ROUNDS = 10;
export const SLF_GRACE_SECONDS = 10;
export const SLF_COUNTDOWN_SECONDS = 3;
export const SLF_SUMMARY_SECONDS = 20;

export const SLF_ALLOWED_ROUND_SECONDS = [60, 90, 120] as const;
export const SLF_ALLOWED_REVIEW_SECONDS = [30, 45, 60, 90] as const;
export const SLF_DEFAULT_EXCLUDED_LETTERS = ["Q", "X", "Y", "C"];
export const SLF_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export interface SlfPresetCategory {
  name: string;
  group: "Klassiker" | "Party & Spaß" | "Popkultur" | "Alltag & Essen";
}

/** 64 vordefinierte Kategorien (Klassiker + Party + Popkultur + Alltag). */
export const SLF_PRESET_CATEGORIES: SlfPresetCategory[] = [
  // Klassiker (16)
  { name: "Stadt", group: "Klassiker" },
  { name: "Land", group: "Klassiker" },
  { name: "Fluss", group: "Klassiker" },
  { name: "Name", group: "Klassiker" },
  { name: "Beruf", group: "Klassiker" },
  { name: "Tier", group: "Klassiker" },
  { name: "Pflanze", group: "Klassiker" },
  { name: "Berg oder Gebirge", group: "Klassiker" },
  { name: "Insel", group: "Klassiker" },
  { name: "Hauptstadt", group: "Klassiker" },
  { name: "Farbe", group: "Klassiker" },
  { name: "Kleidungsstück", group: "Klassiker" },
  { name: "Sportart", group: "Klassiker" },
  { name: "Musikinstrument", group: "Klassiker" },
  { name: "Schulfach", group: "Klassiker" },
  { name: "Werkzeug", group: "Klassiker" },

  // Party & Spaß (16)
  { name: "Getränk (auch alkoholfrei)", group: "Party & Spaß" },
  { name: "Ausrede fürs Zuspätkommen", group: "Party & Spaß" },
  { name: "Grund für Streit in der WG", group: "Party & Spaß" },
  { name: "Typischer Kater-Snack", group: "Party & Spaß" },
  { name: "Ding auf einer WG-Party", group: "Party & Spaß" },
  { name: "Festival-Ausrüstung", group: "Party & Spaß" },
  { name: "Partyspiel", group: "Party & Spaß" },
  { name: "Schlechtes Geschenk", group: "Party & Spaß" },
  { name: "Grund zum Anstoßen", group: "Party & Spaß" },
  { name: "Nutzlose Superkraft", group: "Party & Spaß" },
  { name: "Peinlich beim Fallenlassen", group: "Party & Spaß" },
  { name: "Nicht beim Date sagen", group: "Party & Spaß" },
  { name: "Ausrede beim Sport", group: "Party & Spaß" },
  { name: "Typische Eltern-Floskel", group: "Party & Spaß" },
  { name: "Motto für eine Party", group: "Party & Spaß" },
  { name: "Ding nachts an der Tanke", group: "Party & Spaß" },

  // Popkultur (16)
  { name: "Promi", group: "Popkultur" },
  { name: "Serie", group: "Popkultur" },
  { name: "Song", group: "Popkultur" },
  { name: "Marke", group: "Popkultur" },
  { name: "Film", group: "Popkultur" },
  { name: "Band oder Musiker", group: "Popkultur" },
  { name: "Videospiel", group: "Popkultur" },
  { name: "Comic- oder Filmfigur", group: "Popkultur" },
  { name: "Superheld oder Schurke", group: "Popkultur" },
  { name: "Brettspiel", group: "Popkultur" },
  { name: "App auf dem Handy", group: "Popkultur" },
  { name: "Buch oder Roman", group: "Popkultur" },
  { name: "Schauspieler", group: "Popkultur" },
  { name: "Fußballverein", group: "Popkultur" },
  { name: "TV-Show", group: "Popkultur" },
  { name: "Fabelwesen", group: "Popkultur" },

  // Alltag & Essen (16)
  { name: "Pizzabelag", group: "Alltag & Essen" },
  { name: "Eissorte", group: "Alltag & Essen" },
  { name: "Obst oder Gemüse", group: "Alltag & Essen" },
  { name: "Süßigkeit", group: "Alltag & Essen" },
  { name: "Käsesorte", group: "Alltag & Essen" },
  { name: "Gericht aus aller Welt", group: "Alltag & Essen" },
  { name: "Gewürz oder Kraut", group: "Alltag & Essen" },
  { name: "Ding im Kühlschrank", group: "Alltag & Essen" },
  { name: "Möbelstück", group: "Alltag & Essen" },
  { name: "Ding im Badezimmer", group: "Alltag & Essen" },
  { name: "Ding im Reisekoffer", group: "Alltag & Essen" },
  { name: "Urlaubsziel", group: "Alltag & Essen" },
  { name: "Sehenswürdigkeit", group: "Alltag & Essen" },
  { name: "Wetterphänomen", group: "Alltag & Essen" },
  { name: "Hobby", group: "Alltag & Essen" },
  { name: "Gegenstand aus Holz", group: "Alltag & Essen" },
];

export const SLF_DEFAULT_CATEGORIES = ["Stadt", "Land", "Fluss", "Beruf", "Tier"];

const CUSTOM_CATEGORY_BLOCKLIST = [
  /\bsex(?!ta\b|tant)/iu,
  /\bnackt/iu,
  /porn|erotik|fetisch/iu,
  /\bdrogen|\bkokain|\bheroin/iu,
  /nazi|hitler|hurensohn|wichser|fotze|arschloch|schwuchtel|missgeburt/iu,
];

const LEADING_ARTICLE_RE = /^(der|die|das|ein|eine|einen|einem|einer|the)\s+(?=\S)/i;

const DRINK_HOOK_TEMPLATES = [
  (names: string) =>
    `Letzter der Runde (${names}): 1 Schluck (auch Wasser zählt) — oder verteidige deine kreativste Antwort 15 Sekunden lang laut am Tisch!`,
  (names: string) =>
    `Letzter der Runde (${names}): 1 Schluck (Wasser zählt genauso) — oder mach dem Rundensieger ein übertriebenes Kompliment!`,
  (names: string) =>
    `Letzter der Runde (${names}): 1 Schluck (auch alkoholfrei) — oder erfinde für die nächste Runde einen spontanen Schlachtruf!`,
];

export interface SlfConfig {
  categories: string[];
  rounds: number;
  roundSeconds: number;
  reviewSeconds: number;
  excludedLetters: string[];
  drinkHooksEnabled: boolean;
}

export interface SlfSuggestion {
  id: string;
  category: string;
  byPlayerId: string;
  byPlayerName: string;
}

export interface SlfEntryResult {
  playerId: string;
  playerName: string;
  answer: string;
  autoValid: boolean;
  autoReason: "ok" | "empty" | "wrong_letter";
  valid: boolean;
  upVotes: number;
  downVotes: number;
  points: number;
  scoreReason: "alone" | "unique" | "duplicate" | "invalid";
}

export interface SlfRoundRecord {
  round: number;
  letter: string;
  stoppedByName: string | null;
  byCategory: Record<string, SlfEntryResult[]>;
  roundPoints: Record<string, number>;
  drinkHook: string | null;
}

export interface SlfState {
  config: SlfConfig;
  suggestions: SlfSuggestion[];
  round: number;
  letter: string | null;
  usedLetters: string[];
  /** Antworten pro Spieler (streng privat vor Prüfphase!). */
  answers: Record<string, Record<string, string>>;
  /** Zeitstempel der letzten Speicherung je Spieler. */
  submittedAt: Record<string, number>;
  /** Spieler, die in writing/grace „Fertig“ oder Stopp gedrückt haben. */
  stoppedById: string | null;
  stoppedByName: string | null;
  writingDeadlineAt: number | null;
  /** Prüfphase: aktueller Kategorie-Index (0..categories.length-1). */
  reviewCategoryIndex: number;
  /** Stimmen: votes[catIdx][targetPlayerId][voterPlayerId] = boolean (true = ✓, false = ✗). */
  votes: Record<number, Record<string, Record<string, boolean>>>;
  /** Abgeschlossene Runden. */
  history: SlfRoundRecord[];
  /** Zuletzt berechnete Runde (für `round_summary`). */
  lastRoundSummary: SlfRoundRecord | null;
}

export interface SlfPlayerRef {
  id: string;
  name: string;
  points: number;
}

export function createDefaultSlfConfig(): SlfConfig {
  return {
    categories: [...SLF_DEFAULT_CATEGORIES],
    rounds: 5,
    roundSeconds: 90,
    reviewSeconds: 45,
    excludedLetters: [...SLF_DEFAULT_EXCLUDED_LETTERS],
    drinkHooksEnabled: true,
  };
}

export function createSlfState(): SlfState {
  return {
    config: createDefaultSlfConfig(),
    suggestions: [],
    round: 0,
    letter: null,
    usedLetters: [],
    answers: {},
    submittedAt: {},
    stoppedById: null,
    stoppedByName: null,
    writingDeadlineAt: null,
    reviewCategoryIndex: 0,
    votes: {},
    history: [],
    lastRoundSummary: null,
  };
}

/** Validiert eine eigene Kategorie (max. 30 Zeichen + Inhaltsfilter). */
export function validateCustomCategory(raw: unknown): { ok: true; value: string } | { ok: false; code: string; error: string } {
  const base = validateText(raw, "Kategorie", { min: 2, max: 30 });
  if (!base.ok) {
    return { ok: false, code: "INVALID_CATEGORY", error: base.error };
  }
  const clean = base.value.replace(/\s+/g, " ");
  for (const re of CUSTOM_CATEGORY_BLOCKLIST) {
    if (re.test(clean)) {
      return {
        ok: false,
        code: "CATEGORY_BLOCKED",
        error: "Diese Kategorie verstößt gegen unsere Inhaltsregeln.",
      };
    }
  }
  return { ok: true, value: clean };
}

/**
 * Entfernt führende Satzzeichen/Artikel und normalisiert Umlaute/ß am Wortanfang
 * für die Buchstabenprüfung (z. B. „Ägypten“ → A, „Der Rhein“ → R, „Übersee“ → U).
 */
export function extractInitialLetter(rawAnswer: string): string | null {
  if (typeof rawAnswer !== "string") return null;
  let s = rawAnswer.trim().replace(/^[„"‚'([{\s]+/, "").replace(/\s+/g, " ");
  if (!s) return null;
  s = s.replace(LEADING_ARTICLE_RE, "").trim();
  if (!s) return null;

  const first = s[0].toLowerCase();
  if (first === "ä") return "A";
  if (first === "ö") return "O";
  if (first === "ü") return "U";
  if (first === "ß") return "S";
  const ascii = first.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/^[a-z]$/.test(ascii)) return ascii.toUpperCase();
  return null;
}

export function matchesLetter(rawAnswer: string, letter: string): { valid: boolean; reason: "ok" | "empty" | "wrong_letter" } {
  if (typeof rawAnswer !== "string" || !rawAnswer.trim()) {
    return { valid: false, reason: "empty" };
  }
  const initial = extractInitialLetter(rawAnswer);
  if (!initial || initial !== letter.toUpperCase()) {
    return { valid: false, reason: "wrong_letter" };
  }
  return { valid: true, reason: "ok" };
}

/**
 * Normalisiert eine Antwort zum Duplikat-Vergleich:
 * Groß-/Kleinschreibung, führende Artikel, Satzzeichen, Mehrfach-Leerzeichen, ß → ss.
 */
export function normalizeAnswerForDuplicate(rawAnswer: string): string {
  if (typeof rawAnswer !== "string") return "";
  let s = rawAnswer
    .trim()
    .toLowerCase()
    .replace(/^[„"‚'([{\s]+/, "")
    .replace(/\s+/g, " ");
  s = s.replace(LEADING_ARTICLE_RE, "").trim();
  s = s
    .replace(/ß/g, "ss")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

export function updateConfig(slf: SlfState, payload: any): SlfConfig {
  const next: SlfConfig = {
    categories: [...slf.config.categories],
    rounds: slf.config.rounds,
    roundSeconds: slf.config.roundSeconds,
    reviewSeconds: slf.config.reviewSeconds,
    excludedLetters: [...slf.config.excludedLetters],
    drinkHooksEnabled: slf.config.drinkHooksEnabled,
  };

  if (Array.isArray(payload.categories)) {
    const deduped: string[] = [];
    const seen = new Set<string>();
    for (const raw of payload.categories) {
      const checked = validateCustomCategory(raw);
      if (!checked.ok) throw new Error(checked.code);
      const key = checked.value.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(checked.value);
      }
    }
    if (deduped.length < SLF_MIN_CATEGORIES || deduped.length > SLF_MAX_CATEGORIES) {
      throw new Error("INVALID_CATEGORIES_COUNT");
    }
    next.categories = deduped;
  }

  if (payload.rounds !== undefined) {
    const r = Number(payload.rounds);
    if (!Number.isInteger(r) || r < SLF_MIN_ROUNDS || r > SLF_MAX_ROUNDS) {
      throw new Error("INVALID_ROUNDS");
    }
    next.rounds = r;
  }

  if (payload.roundSeconds !== undefined) {
    const sec = Number(payload.roundSeconds);
    if (!(SLF_ALLOWED_ROUND_SECONDS as readonly number[]).includes(sec)) {
      throw new Error("INVALID_ROUND_SECONDS");
    }
    next.roundSeconds = sec;
  }

  if (payload.reviewSeconds !== undefined) {
    const sec = Number(payload.reviewSeconds);
    if (!(SLF_ALLOWED_REVIEW_SECONDS as readonly number[]).includes(sec)) {
      throw new Error("INVALID_REVIEW_SECONDS");
    }
    next.reviewSeconds = sec;
  }

  if (Array.isArray(payload.excludedLetters)) {
    const rawList: unknown[] = payload.excludedLetters;
    const cleaned = Array.from(
      new Set<string>(
        rawList
          .filter((x): x is string => typeof x === "string")
          .map((x) => x.trim().toUpperCase())
          .filter((x) => /^[A-Z]$/.test(x))
      )
    );
    next.excludedLetters = cleaned;
  }

  if (typeof payload.drinkHooksEnabled === "boolean") {
    next.drinkHooksEnabled = payload.drinkHooksEnabled;
  }

  const available = SLF_ALPHABET.filter((l) => !next.excludedLetters.includes(l));
  if (available.length < next.rounds) {
    throw new Error("TOO_FEW_LETTERS");
  }

  slf.config = next;
  // Bereits übernommene Vorschläge aufräumen
  const activeLower = new Set(next.categories.map((c) => c.toLowerCase()));
  slf.suggestions = slf.suggestions.filter((s) => !activeLower.has(s.category.toLowerCase()));
  return next;
}

export function addSuggestion(
  slf: SlfState,
  playerId: string,
  playerName: string,
  rawCategory: unknown
): SlfSuggestion {
  const checked = validateCustomCategory(rawCategory);
  if (!checked.ok) throw new Error(checked.code);
  const lower = checked.value.toLowerCase();
  if (slf.config.categories.some((c) => c.toLowerCase() === lower)) {
    throw new Error("CATEGORY_ALREADY_ACTIVE");
  }
  if (slf.suggestions.some((s) => s.category.toLowerCase() === lower)) {
    throw new Error("SUGGESTION_EXISTS");
  }
  if (slf.suggestions.length >= 16) {
    throw new Error("SUGGESTION_LIMIT");
  }
  const suggestion: SlfSuggestion = {
    id: `sug_${Date.now()}_${slf.suggestions.length + 1}`,
    category: checked.value,
    byPlayerId: playerId,
    byPlayerName: playerName,
  };
  slf.suggestions.push(suggestion);
  return suggestion;
}

export function acceptSuggestion(slf: SlfState, suggestionId: string): SlfConfig {
  const idx = slf.suggestions.findIndex((s) => s.id === suggestionId);
  if (idx === -1) throw new Error("SUGGESTION_NOT_FOUND");
  if (slf.config.categories.length >= SLF_MAX_CATEGORIES) {
    throw new Error("INVALID_CATEGORIES_COUNT");
  }
  const [sug] = slf.suggestions.splice(idx, 1);
  if (!slf.config.categories.some((c) => c.toLowerCase() === sug.category.toLowerCase())) {
    slf.config.categories.push(sug.category);
  }
  return slf.config;
}

export function drawNextLetter(slf: SlfState): string {
  const excluded = new Set([
    ...slf.config.excludedLetters.map((l) => l.toUpperCase()),
    ...slf.usedLetters.map((l) => l.toUpperCase()),
  ]);
  const pool = SLF_ALPHABET.filter((l) => !excluded.has(l));
  if (pool.length === 0) throw new Error("TOO_FEW_LETTERS");
  const chosen = pool[randomInt(pool.length)];
  slf.usedLetters.push(chosen);
  slf.letter = chosen;
  return chosen;
}

export function startRound(slf: SlfState): string {
  slf.round += 1;
  slf.answers = {};
  slf.submittedAt = {};
  slf.stoppedById = null;
  slf.stoppedByName = null;
  slf.writingDeadlineAt = null;
  slf.reviewCategoryIndex = 0;
  slf.votes = {};
  return drawNextLetter(slf);
}

export function submitAnswers(
  slf: SlfState,
  playerId: string,
  rawAnswers: Record<string, unknown>
): Record<string, string> {
  if (!rawAnswers || typeof rawAnswers !== "object") {
    throw new Error("INVALID_ANSWERS");
  }
  const cleaned: Record<string, string> = {};
  for (const cat of slf.config.categories) {
    const val = rawAnswers[cat];
    if (typeof val === "string") {
      cleaned[cat] = val
        .replace(/[\x00-\x1f\x7f]/g, "")
        .trim()
        .slice(0, 60);
    } else {
      cleaned[cat] = slf.answers[playerId]?.[cat] ?? "";
    }
  }
  slf.answers[playerId] = cleaned;
  slf.submittedAt[playerId] = Date.now();
  return cleaned;
}

export function hasAllFieldsFilled(slf: SlfState, playerId: string): boolean {
  const ans = slf.answers[playerId];
  if (!ans) return false;
  return slf.config.categories.every((cat) => typeof ans[cat] === "string" && ans[cat].trim().length > 0);
}

export function triggerStop(
  slf: SlfState,
  playerId: string,
  playerName: string,
  rawAnswers?: Record<string, unknown>
): void {
  if (slf.stoppedById) throw new Error("ALREADY_STOPPED");
  if (rawAnswers && typeof rawAnswers === "object") {
    submitAnswers(slf, playerId, rawAnswers);
  }
  if (!hasAllFieldsFilled(slf, playerId)) {
    throw new Error("INCOMPLETE_ANSWERS");
  }
  slf.stoppedById = playerId;
  slf.stoppedByName = playerName;
}

export function castVote(
  slf: SlfState,
  players: SlfPlayerRef[],
  voterId: string,
  targetPlayerId: string,
  valid: boolean,
  explicitCategoryIndex?: number
): void {
  const catIdx =
    typeof explicitCategoryIndex === "number" ? explicitCategoryIndex : slf.reviewCategoryIndex;
  if (catIdx !== slf.reviewCategoryIndex) throw new Error("PHASE_CLOSED");
  const cat = slf.config.categories[catIdx];
  if (!cat || !slf.letter) throw new Error("PHASE_CLOSED");

  if (voterId === targetPlayerId) throw new Error("CANNOT_VOTE_OWN");
  const target = players.find((p) => p.id === targetPlayerId);
  if (!target) throw new Error("INVALID_TARGET");

  const ans = slf.answers[targetPlayerId]?.[cat] || "";
  const auto = matchesLetter(ans, slf.letter);
  if (!auto.valid) throw new Error("ENTRY_AUTO_INVALID");

  if (!slf.votes[catIdx]) slf.votes[catIdx] = {};
  if (!slf.votes[catIdx][targetPlayerId]) slf.votes[catIdx][targetPlayerId] = {};
  slf.votes[catIdx][targetPlayerId][voterId] = Boolean(valid);
}

export function evaluateCategory(
  slf: SlfState,
  players: SlfPlayerRef[],
  catIdx: number
): SlfEntryResult[] {
  const cat = slf.config.categories[catIdx];
  const letter = slf.letter || "";
  const catVotes = slf.votes[catIdx] || {};

  // Schritt 1: Auto-Check + Mehrheitsregel (✓ >= ✗, Patt zugunsten des Schreibers)
  const prelim = players.map((p) => {
    const answer = slf.answers[p.id]?.[cat] || "";
    const auto = matchesLetter(answer, letter);
    const entryVotes = catVotes[p.id] || {};
    let upVotes = 0;
    let downVotes = 0;
    for (const [voterId, val] of Object.entries(entryVotes)) {
      if (voterId === p.id) continue;
      if (val) upVotes += 1;
      else downVotes += 1;
    }
    const valid = auto.valid && upVotes >= downVotes;
    return {
      playerId: p.id,
      playerName: p.name,
      answer,
      autoValid: auto.valid,
      autoReason: auto.reason,
      valid,
      upVotes,
      downVotes,
      norm: valid ? normalizeAnswerForDuplicate(answer) : "",
    };
  });

  // Schritt 2: Punkte (20 allein, 10 einzigartig, 5 doppelt, 0 ungültig)
  const validEntries = prelim.filter((e) => e.valid);
  const normCounts = new Map<string, number>();
  for (const e of validEntries) {
    normCounts.set(e.norm, (normCounts.get(e.norm) || 0) + 1);
  }

  return prelim.map((e) => {
    let points = 0;
    let scoreReason: SlfEntryResult["scoreReason"] = "invalid";
    if (e.valid) {
      if (validEntries.length === 1) {
        points = 20;
        scoreReason = "alone";
      } else if ((normCounts.get(e.norm) || 0) > 1) {
        points = 5;
        scoreReason = "duplicate";
      } else {
        points = 10;
        scoreReason = "unique";
      }
    }
    return {
      playerId: e.playerId,
      playerName: e.playerName,
      answer: e.answer,
      autoValid: e.autoValid,
      autoReason: e.autoReason,
      valid: e.valid,
      upVotes: e.upVotes,
      downVotes: e.downVotes,
      points,
      scoreReason,
    };
  });
}

/** Prüft, ob alle berechtigten Spieler für jede abstimmungsfähige Antwort der aktuellen Kategorie abgestimmt haben. */
export function allCategoryVotesCast(slf: SlfState, players: SlfPlayerRef[]): boolean {
  if (players.length < 2) return true;
  const catIdx = slf.reviewCategoryIndex;
  const cat = slf.config.categories[catIdx];
  if (!cat || !slf.letter) return false;
  const catVotes = slf.votes[catIdx] || {};

  let votableCount = 0;
  for (const target of players) {
    const ans = slf.answers[target.id]?.[cat] || "";
    if (!matchesLetter(ans, slf.letter).valid) continue;
    votableCount += 1;
    const entryVotes = catVotes[target.id] || {};
    for (const voter of players) {
      if (voter.id === target.id) continue;
      if (typeof entryVotes[voter.id] !== "boolean") return false;
    }
  }
  return votableCount > 0;
}

export function finalizeRound(slf: SlfState, players: SlfPlayerRef[]): SlfRoundRecord {
  const byCategory: Record<string, SlfEntryResult[]> = {};
  const roundPoints: Record<string, number> = {};
  for (const p of players) roundPoints[p.id] = 0;

  slf.config.categories.forEach((cat, idx) => {
    const results = evaluateCategory(slf, players, idx);
    byCategory[cat] = results;
    for (const r of results) {
      roundPoints[r.playerId] = (roundPoints[r.playerId] || 0) + r.points;
    }
  });

  for (const p of players) {
    p.points = (p.points || 0) + (roundPoints[p.id] || 0);
  }

  let drinkHook: string | null = null;
  if (slf.config.drinkHooksEnabled && players.length >= 2) {
    const scores = players.map((p) => roundPoints[p.id] || 0);
    const minScore = Math.min(...scores);
    const maxScore = Math.max(...scores);
    if (maxScore > minScore) {
      const lowest = players.filter((p) => (roundPoints[p.id] || 0) === minScore);
      const names = lowest.map((p) => p.name).join(" & ");
      const tpl = DRINK_HOOK_TEMPLATES[(slf.round - 1) % DRINK_HOOK_TEMPLATES.length];
      drinkHook = tpl(names);
    } else {
      drinkHook =
        "Gleichstand in dieser Runde! Alle stoßen kurz an (auch Wasser zählt) oder teilen eine schnelle Anekdote.";
    }
  }

  const record: SlfRoundRecord = {
    round: slf.round,
    letter: slf.letter || "",
    stoppedByName: slf.stoppedByName,
    byCategory,
    roundPoints,
    drinkHook,
  };
  slf.history.push(record);
  slf.lastRoundSummary = record;
  return record;
}

export function buildSlfFinale(slf: SlfState, players: SlfPlayerRef[]) {
  const statsByPlayer: Record<
    string,
    { alone: number; unique: number; duplicate: number; invalid: number; bestRound: number }
  > = {};
  for (const p of players) {
    statsByPlayer[p.id] = { alone: 0, unique: 0, duplicate: 0, invalid: 0, bestRound: 0 };
  }

  for (const rec of slf.history) {
    for (const p of players) {
      const rp = rec.roundPoints[p.id] || 0;
      if (rp > statsByPlayer[p.id].bestRound) statsByPlayer[p.id].bestRound = rp;
    }
    for (const entries of Object.values(rec.byCategory)) {
      for (const e of entries) {
        const st = statsByPlayer[e.playerId];
        if (!st) continue;
        st[e.scoreReason] += 1;
      }
    }
  }

  const ranking = [...players]
    .sort((a, b) => (b.points || 0) - (a.points || 0))
    .map((p, idx) => ({
      rank: idx + 1,
      playerId: p.id,
      playerName: p.name,
      points: p.points || 0,
      ...statsByPlayer[p.id],
    }));

  const topPoints = ranking[0]?.points ?? 0;
  const winners = ranking.filter((r) => r.points === topPoints);
  const winnerNames = winners.map((w) => w.playerName);

  const awards: { title: string; playerName: string; detail: string }[] = [];
  const topAlone = [...ranking].sort((a, b) => b.alone - a.alone)[0];
  if (topAlone && topAlone.alone > 0) {
    awards.push({
      title: "Einzelkämpfer",
      playerName: topAlone.playerName,
      detail: `${topAlone.alone}× als Einziger eine gültige Antwort (je 20 Pkt.)`,
    });
  }
  const topUnique = [...ranking].sort((a, b) => b.unique - a.unique)[0];
  if (topUnique && topUnique.unique > 0) {
    awards.push({
      title: "Wortakrobat",
      playerName: topUnique.playerName,
      detail: `${topUnique.unique}× einzigartige Treffer`,
    });
  }
  const topBestRound = [...ranking].sort((a, b) => b.bestRound - a.bestRound)[0];
  if (topBestRound && topBestRound.bestRound > 0) {
    awards.push({
      title: "Runden-Rakete",
      playerName: topBestRound.playerName,
      detail: `Stärkste Einzelrunde mit ${topBestRound.bestRound} Punkten`,
    });
  }

  const lowestPoints = ranking[ranking.length - 1]?.points ?? 0;
  const drinkPenalties =
    slf.config.drinkHooksEnabled && topPoints > lowestPoints
      ? ranking
          .filter((r) => r.points === lowestPoints)
          .map((r) => ({
            playerName: r.playerName,
            sips: 1,
            reason: "Abschluss-Runde (Wasser zählt genauso — oder eine lustige Siegesrede auf den 1. Platz!)",
          }))
      : [];

  return {
    outcomeKey: "slf_complete",
    winnerTeam: winnerNames.length > 1 ? `Gleichstand: ${winnerNames.join(" & ")}` : winnerNames[0] || "Niemand",
    winnerNames,
    winnerPlayerIds: winners.map((w) => w.playerId),
    title:
      winnerNames.length > 1
        ? `Geteilter Sieg für ${winnerNames.join(" & ")}!`
        : `${winnerNames[0] || "Niemand"} gewinnt Stadt-Land-Fluss!`,
    summary: `Nach ${slf.history.length} Runden (${slf.usedLetters.join(", ")}) steht das Endergebnis fest.`,
    ranking,
    awards,
    usedLetters: [...slf.usedLetters],
    categories: [...slf.config.categories],
    drinkPenalties,
  };
}

/**
 * Öffentliche Sicht auf den SLF-Zustand.
 * WICHTIG: Vor `phaseKind === "review"` werden NIEMALS fremde Antworten mitgesendet!
 */
export function publicSlfState(
  slf: SlfState,
  players: SlfPlayerRef[],
  phaseKind: string | null
) {
  const isReview = phaseKind === "review";
  const isSummary = phaseKind === "round_summary";
  const currentCategory = isReview ? slf.config.categories[slf.reviewCategoryIndex] || null : null;

  const filledCounts: Record<string, number> = {};
  for (const p of players) {
    const ans = slf.answers[p.id] || {};
    filledCounts[p.id] = slf.config.categories.filter(
      (cat) => typeof ans[cat] === "string" && ans[cat].trim().length > 0
    ).length;
  }

  const reviewEntries =
    isReview && currentCategory
      ? evaluateCategory(slf, players, slf.reviewCategoryIndex).map((e) => ({
          playerId: e.playerId,
          playerName: e.playerName,
          answer: e.answer,
          autoValid: e.autoValid,
          autoReason: e.autoReason,
          valid: e.valid,
          upVotes: e.upVotes,
          downVotes: e.downVotes,
          previewPoints: e.points,
          previewReason: e.scoreReason,
        }))
      : null;

  return {
    config: slf.config,
    presetCategories: phaseKind === null ? SLF_PRESET_CATEGORIES : undefined,
    suggestions: slf.suggestions,
    round: slf.round,
    totalRounds: slf.config.rounds,
    letter: phaseKind === "countdown" ? null : slf.letter,
    // Im Countdown ist der neue Buchstabe noch geheim — er steht aber schon
    // als letzter Eintrag in usedLetters und darf darüber nicht vorab durchsickern.
    usedLetters: phaseKind === "countdown" ? slf.usedLetters.slice(0, -1) : slf.usedLetters,
    stoppedById: slf.stoppedById,
    stoppedByName: slf.stoppedByName,
    filledCounts,
    reviewCategoryIndex: isReview ? slf.reviewCategoryIndex : null,
    reviewCategoryTotal: slf.config.categories.length,
    currentCategory,
    reviewEntries,
    lastRoundSummary: isSummary ? slf.lastRoundSummary : null,
    completedRounds: slf.history.length,
  };
}

/** Private Sicht eines einzelnen Spielers: eigene Antworten + eigene Stimmen in der aktuellen Kategorie. */
export function privateSlfState(
  slf: SlfState,
  playerId: string,
  phaseKind: string | null
) {
  const myAnswers: Record<string, string> = {};
  for (const cat of slf.config.categories) {
    myAnswers[cat] = slf.answers[playerId]?.[cat] ?? "";
  }

  const myVotes: Record<string, boolean> = {};
  if (phaseKind === "review") {
    const catVotes = slf.votes[slf.reviewCategoryIndex] || {};
    for (const [targetId, voterMap] of Object.entries(catVotes)) {
      if (typeof voterMap[playerId] === "boolean") {
        myVotes[targetId] = voterMap[playerId];
      }
    }
  }

  return {
    myAnswers,
    allFieldsFilled: hasAllFieldsFilled(slf, playerId),
    myVotes,
  };
}
