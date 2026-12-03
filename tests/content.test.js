const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { INTENSITY_LABELS } = require("../src/games/content/types.ts");
const { NEVER_HAVE_I_EVER } = require("../src/games/content/neverHaveIEver.ts");
const { WHO_WOULD_RATHER } = require("../src/games/content/whoWouldRather.ts");
const { TRUTHS } = require("../src/games/content/truths.ts");
const { DARES } = require("../src/games/content/dares.ts");
const {
  WORD_BOMB_CATEGORIES,
  WORD_BOMB_EASY_CATEGORIES,
} = require("../src/games/content/wordBomb.ts");

const INTENSITIES = ["harmlos", "party", "spicy"];
const MIN_PER_INTENSITY = { harmlos: 120, party: 120, spicy: 60 };
const MIN_TOTAL = 300;
const JACCARD_LIMIT = 0.8;

const TIERED_MODES = [
  { name: "NEVER_HAVE_I_EVER", data: NEVER_HAVE_I_EVER, minLen: 15, maxLen: 140 },
  { name: "WHO_WOULD_RATHER", data: WHO_WOULD_RATHER, minLen: 15, maxLen: 140 },
  { name: "TRUTHS", data: TRUTHS, minLen: 15, maxLen: 140 },
  { name: "DARES", data: DARES, minLen: 15, maxLen: 140 },
];

/**
 * Sperrliste nach Apple 1.4.3 und Ton-Vorgaben (case-insensitive, Wortgrenzen).
 * Bewusst gepflegt: „Sexta“ oder „Sextant“ fallen z. B. nicht unter sex-Sperre.
 */
const BANNED_PATTERNS = [
  // Sexuelles & Anzügliches (auch in „spicy“ verboten)
  { label: "sex", re: /\bsex(?!ta\b|tant)/iu },
  { label: "nackt", re: /\bnackt/iu },
  { label: "küss", re: /küss/iu },
  { label: "kuss", re: /\bkuss\b|handkuss/iu },
  { label: "knutsch", re: /knutsch/iu },
  { label: "brust", re: /\bbrust|\bbrüst/iu },
  { label: "intim", re: /\bintim/iu },
  { label: "affäre", re: /\baffäre/iu },
  { label: "unterwäsche", re: /unterwäsche/iu },
  { label: "geschlafen", re: /mit einer person geschlafen|geschlafen habe/iu },
  { label: "turn-on", re: /turn-?on/iu },
  { label: "verführerisch", re: /verführerisch/iu },
  { label: "one-night", re: /one-?night/iu },
  { label: "strip/porn/erotik/fetisch", re: /\b(strip|porn|erotik|erotisch|fetisch)/iu },
  // Mengen- und Tempo-Belohnung
  { label: "auf ex", re: /\bauf ex\b/iu },
  { label: "exen", re: /\bexen\b|\bgeext\b/iu },
  { label: "kippen", re: /\bkippen\b|\bgekippt\b/iu },
  { label: "wetttrinken", re: /wetttrink/iu },
  { label: "schnellste", re: /\bschnellste/iu },
  { label: "wer am meisten", re: /wer am meisten|am meisten trink/iu },
  { label: "blackout/komasaufen", re: /\bblackout\b|komasaufen/iu },
  // Gefährliches, Illegales, Drogen, Fahren
  { label: "fahr", re: /\bfahr|\bgefahren\b|fahrt\b/iu },
  { label: "auto", re: /\bauto(?!mat)/iu },
  { label: "drogen", re: /\bdrogen/iu },
  { label: "kiffen", re: /\bkiff/iu },
  { label: "harte Drogen", re: /\b(kokain|cannabis|weed|marihuana)\b/iu },
  { label: "gefährliche Gegenstände", re: /\b(säbel|feuerzeug)\b/iu },
  { label: "Diebstahl", re: /ohne zu bezahlen|\bklauen\b|\bstehlen\b/iu },
];

const DARE_PRIVACY_PATTERNS = [
  { label: "Chat/Nachricht zeigen", re: /letzte\w*\s+(gesendete\s+)?(nachricht|chat)|chat\s+zeigen|verlauf\s+zeigen/iu },
  { label: "Story/Gruppenchat posten", re: /in deiner story|gruppenchat schicken|an einen gruppenchat/iu },
  { label: "Dating-Profil ändern", re: /dating-?profil|deiner bio/iu },
  { label: "Nachricht an Schwarm senden", re: /sende\s+deinem\s+schwarm/iu },
];

function normalize(str) {
  return str
    .toLowerCase()
    .replace(/…/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordSet(str) {
  const norm = normalize(str);
  return new Set(norm ? norm.split(" ") : []);
}

function jaccard(setA, setB) {
  if (setA.size === 0 && setB.size === 0) return 1;
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

function flattenMode(modeData) {
  return INTENSITIES.flatMap((lvl) =>
    (modeData[lvl] || []).map((text, idx) => ({ level: lvl, idx, text }))
  );
}

test("Inhalts-Index exportiert alle namensgleichen Symbole wie früher content.ts", () => {
  const idxSrc = fs.readFileSync(
    path.resolve(__dirname, "../src/games/content/index.ts"),
    "utf8"
  );
  for (const sym of [
    "INTENSITY_LABELS",
    "Intensity",
    "NEVER_HAVE_I_EVER",
    "WHO_WOULD_RATHER",
    "TRUTHS",
    "DARES",
    "WORD_BOMB_CATEGORIES",
    "ALL_TRUTHS",
    "ALL_DARES",
    "pickRandom",
  ]) {
    assert.ok(idxSrc.includes(sym), `index.ts muss ${sym} exportieren`);
  }
  assert.deepEqual(Object.keys(INTENSITY_LABELS).sort(), ["harmlos", "party", "spicy"]);
});

test("Mindestmengen: >= 300 Karten je Modus (120 harmlos / 120 party / 60 spicy; Wortbombe >= 300 inkl. >= 100 leicht)", () => {
  for (const { name, data } of TIERED_MODES) {
    let total = 0;
    for (const lvl of INTENSITIES) {
      const n = data[lvl].length;
      assert.ok(
        n >= MIN_PER_INTENSITY[lvl],
        `${name}.${lvl}: erwartet >= ${MIN_PER_INTENSITY[lvl]}, hat ${n}`
      );
      total += n;
    }
    assert.ok(total >= MIN_TOTAL, `${name}: gesamt erwartet >= ${MIN_TOTAL}, hat ${total}`);
  }
  assert.ok(
    WORD_BOMB_CATEGORIES.length >= MIN_TOTAL,
    `WORD_BOMB_CATEGORIES: erwartet >= ${MIN_TOTAL}, hat ${WORD_BOMB_CATEGORIES.length}`
  );
  assert.ok(
    WORD_BOMB_EASY_CATEGORIES.length >= 100,
    `WORD_BOMB_EASY_CATEGORIES: erwartet >= 100, hat ${WORD_BOMB_EASY_CATEGORIES.length}`
  );
});

test("Längen- und Formatregeln (15–140 Zeichen; Wortbombe 3–60; Stil je Modus)", () => {
  const issues = [];
  for (const { name, data, minLen, maxLen } of TIERED_MODES) {
    for (const { level, idx, text } of flattenMode(data)) {
      const len = text.length;
      if (len < minLen || len > maxLen) {
        issues.push(`${name}.${level}[${idx}] Länge ${len} (erlaubt ${minLen}–${maxLen}): ${text}`);
      }
      if (name === "NEVER_HAVE_I_EVER" && !text.startsWith("…")) {
        issues.push(`${name}.${level}[${idx}] muss mit „…“ beginnen: ${text}`);
      }
      if ((name === "WHO_WOULD_RATHER" || name === "TRUTHS") && !text.endsWith("?")) {
        issues.push(`${name}.${level}[${idx}] muss mit „?“ enden: ${text}`);
      }
    }
  }
  WORD_BOMB_CATEGORIES.forEach((cat, idx) => {
    if (cat.length < 3 || cat.length > 60) {
      issues.push(`WORD_BOMB_CATEGORIES[${idx}] Länge ${cat.length} (erlaubt 3–60): ${cat}`);
    }
  });
  assert.deepEqual(issues, [], `Format-/Längenfehler:\n${issues.slice(0, 20).join("\n")}`);
});

test("Keine exakten oder fast-gleichen Duplikate (Normalisierung & Wort-Jaccard < 0,8)", () => {
  const dupes = [];
  const allSets = [
    ...TIERED_MODES.map((m) => ({ name: m.name, items: flattenMode(m.data) })),
    {
      name: "WORD_BOMB_CATEGORIES",
      items: WORD_BOMB_CATEGORIES.map((text, idx) => ({ level: "all", idx, text })),
    },
  ];

  for (const { name, items } of allSets) {
    const seen = new Map();
    const sets = items.map((it) => wordSet(it.text));

    for (let i = 0; i < items.length; i++) {
      const norm = normalize(items[i].text);
      if (seen.has(norm)) {
        dupes.push(
          `${name}: Exaktes Duplikat ${seen.get(norm)} == ${items[i].level}[${items[i].idx}] („${items[i].text}“)`
        );
      } else {
        seen.set(norm, `${items[i].level}[${items[i].idx}]`);
      }

      for (let j = i + 1; j < items.length; j++) {
        const sim = jaccard(sets[i], sets[j]);
        if (sim >= JACCARD_LIMIT) {
          dupes.push(
            `${name}: Jaccard ${sim.toFixed(2)} zwischen ${items[i].level}[${items[i].idx}] („${items[i].text}“) und ${items[j].level}[${items[j].idx}] („${items[j].text}“)`
          );
        }
      }
    }
  }
  assert.deepEqual(dupes, [], `Duplikate / Fast-Duplikate:\n${dupes.slice(0, 20).join("\n")}`);
});

test("Sperrliste (Apple 1.4.3 & Ton): keine verbotenen Begriffe in irgendeiner Karte", () => {
  const hits = [];
  const allSets = [
    ...TIERED_MODES.map((m) => ({ name: m.name, items: flattenMode(m.data) })),
    {
      name: "WORD_BOMB_CATEGORIES",
      items: WORD_BOMB_CATEGORIES.map((text, idx) => ({ level: "all", idx, text })),
    },
  ];

  for (const { name, items } of allSets) {
    for (const { level, idx, text } of items) {
      for (const { label, re } of BANNED_PATTERNS) {
        if (re.test(text)) {
          hits.push(`${name}.${level}[${idx}] [${label}]: ${text}`);
        }
      }
    }
  }
  assert.deepEqual(hits, [], `Sperrlisten-Treffer:\n${hits.slice(0, 30).join("\n")}`);
});

test("Pflicht-Karten: immer gleichwertige Alternative bei Trinkbezug & kein Privatsphäre-Zwang", () => {
  const issues = [];
  for (const { level, idx, text } of flattenMode(DARES)) {
    const low = text.toLowerCase();
    if ((low.includes("schluck") || low.includes("trink")) && !low.includes("wasser") && !low.includes("oder")) {
      issues.push(`DARES.${level}[${idx}] fehlt „Wasser“ oder „oder“: ${text}`);
    }
    for (const { label, re } of DARE_PRIVACY_PATTERNS) {
      if (re.test(text)) {
        issues.push(`DARES.${level}[${idx}] Privatsphäre-Zwang [${label}]: ${text}`);
      }
    }
  }
  assert.deepEqual(issues, [], `Pflicht-Regelverstöße:\n${issues.slice(0, 20).join("\n")}`);
});
