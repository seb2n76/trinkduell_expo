#!/usr/bin/env node
/**
 * Prueft die WCAG-Kontrastverhaeltnisse aller Farbpaare aus tailwind.config.js
 * und prueft, dass src/services/theme.tsx (PALETTE) exakt dieselben Werte fuehrt.
 *
 * Vorgabe aus docs/AUFTRAG_DESIGN.md:
 *   - Normaler Text >= 4.5:1
 *   - Grosse Schrift / UI-Icons / Buttons >= 3.0:1
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");

function relLum([r, g, b]) {
  const f = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function ratio(rgb1, rgb2) {
  const l1 = relLum(rgb1);
  const l2 = relLum(rgb2);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

function parseRgb(str) {
  return str.trim().split(/\s+/).map(Number);
}

function rgbToHex([r, g, b]) {
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}

// tailwind.config.js exportiert die Paletten nicht direkt — wir lesen sie ueber
// einen kleinen Export-Helper oder direkt via require (wir exportieren LIGHT/DARK).
const tw = require(path.join(root, "tailwind.config.js"));
const LIGHT = tw._palettes?.LIGHT;
const DARK = tw._palettes?.DARK;

if (!LIGHT || !DARK) {
  console.error("tailwind.config.js muss _palettes = { LIGHT, DARK } exportieren.");
  process.exit(1);
}

const checks = [
  // [fg, bg, minRatio, label]
  ["content", "bg", 4.5, "Text auf Hintergrund"],
  ["content", "surface", 4.5, "Text auf Karte"],
  ["content", "surface-alt", 4.5, "Text auf Alternativflaeche"],
  ["content-muted", "bg", 4.5, "Sekundaertext auf Hintergrund"],
  ["content-muted", "surface", 4.5, "Sekundaertext auf Karte"],
  ["content-faint", "bg", 4.5, "Schwacher Text auf Hintergrund"],
  ["content-faint", "surface", 4.5, "Schwacher Text auf Karte"],
  ["accent-ink", "bg", 4.5, "Akzent-Text auf Hintergrund"],
  ["accent-ink", "surface", 4.5, "Akzent-Text auf Karte"],
  ["accent-2-ink", "bg", 4.5, "Akzent-2-Text auf Hintergrund"],
  ["accent-2-ink", "surface", 4.5, "Akzent-2-Text auf Karte"],
  ["on-accent", "accent", 4.5, "Button-Text auf Akzent"],
  ["on-accent-2", "accent-2", 4.5, "Button-Text auf Akzent-2"],
  ["success", "bg", 4.5, "Erfolg auf Hintergrund"],
  ["success", "surface", 4.5, "Erfolg auf Karte"],
  ["warning", "bg", 4.5, "Warnung auf Hintergrund"],
  ["warning", "surface", 4.5, "Warnung auf Karte"],
  ["danger", "bg", 4.5, "Gefahr auf Hintergrund"],
  ["danger", "surface", 4.5, "Gefahr auf Karte"],
  ["on-sticker", "sticker-sun", 4.5, "Text auf Sticker Gelb"],
  ["on-sticker", "sticker-mint", 4.5, "Text auf Sticker Mint"],
  ["on-sticker", "sticker-pink", 4.5, "Text auf Sticker Rosa"],
  ["on-sticker", "sticker-sky", 4.5, "Text auf Sticker Himmel"],
  ["accent", "bg", 3.0, "Akzent-Icon/Flaeche auf Hintergrund"],
  ["accent-2", "bg", 3.0, "Akzent-2-Icon/Flaeche auf Hintergrund"],
];

let failed = 0;

for (const [mode, pal] of [["LIGHT", LIGHT], ["DARK", DARK]]) {
  console.log(`\n=== ${mode} ===`);
  for (const [fg, bg, min, label] of checks) {
    const r = ratio(parseRgb(pal[fg]), parseRgb(pal[bg]));
    const ok = r >= min;
    if (!ok) failed++;
    console.log(`${ok ? "OK  " : "FAIL"} ${r.toFixed(2).padStart(5)}:1 (>= ${min})  ${fg} auf ${bg} — ${label}`);
  }
}

// Pruefen ob theme.tsx exakt dieselben Hex-Werte enthaelt
const themeSrc = fs.readFileSync(path.join(root, "src/services/theme.tsx"), "utf8");
for (const [mode, pal] of [["light", LIGHT], ["dark", DARK]]) {
  const blockMatch = themeSrc.match(new RegExp(`${mode}:\\s*\\{([\\s\\S]*?)\\n  \\},`));
  if (!blockMatch) {
    console.error(`Konnte ${mode}-Block in theme.tsx nicht finden.`);
    failed++;
    continue;
  }
  const block = blockMatch[1];
  for (const [k, v] of Object.entries(pal)) {
    const camel = k.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
    const hex = rgbToHex(parseRgb(v));
    const m = block.match(new RegExp(`${camel}:\\s*"(#[0-9a-fA-F]{6})"`));
    if (!m || m[1].toLowerCase() !== hex.toLowerCase()) {
      console.error(`SYNC FAIL (${mode}.${camel}): erwartet ${hex}, gefunden ${m ? m[1] : "fehlt"}`);
      failed++;
    }
  }
}

if (failed > 0) {
  console.error(`\n${failed} Pruefung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log("\nAlle Kontrast- und Sync-Pruefungen bestanden.");
