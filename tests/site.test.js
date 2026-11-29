// Prueft den statischen Landingpage-Build (`site/build.mjs`) inkl. Synchronitaet
// zur gemeinsamen Rechtstext-Quelle (`src/legal/content.ts`).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "site", "dist");

test("Statische Website (`site/`)", async (t) => {
  execFileSync(process.execPath, [path.join(ROOT, "site", "build.mjs")], {
    cwd: ROOT,
    stdio: "pipe",
  });

  const requiredFiles = [
    "index.html",
    "datenschutz/index.html",
    "agb/index.html",
    "impressum/index.html",
    "support/index.html",
    "konto-loeschen/index.html",
    "404.html",
    "_headers",
    "icon.svg",
    "favicon.png",
  ];

  await t.test("erzeugt alle Pflichtseiten und Assets", () => {
    for (const rel of requiredFiles) {
      assert.ok(fs.existsSync(path.join(DIST, rel)), `Fehlende Build-Datei: ${rel}`);
    }
  });

  await t.test("enthaelt keine Tracking-Skripte", () => {
    for (const rel of requiredFiles.filter((f) => f.endsWith(".html"))) {
      const html = fs.readFileSync(path.join(DIST, rel), "utf8");
      assert.ok(!/<script\b/i.test(html), `${rel} darf kein <script>-Tag enthalten`);
    }
  });

  await t.test("nutzt die zentrale Support-Adresse und vollstaendige Rechtstexte", () => {
    const privacy = fs.readFileSync(path.join(DIST, "datenschutz/index.html"), "utf8");
    const terms = fs.readFileSync(path.join(DIST, "agb/index.html"), "utf8");
    const imprint = fs.readFileSync(path.join(DIST, "impressum/index.html"), "utf8");
    const support = fs.readFileSync(path.join(DIST, "support/index.html"), "utf8");
    const delPage = fs.readFileSync(path.join(DIST, "konto-loeschen/index.html"), "utf8");

    for (const [name, html] of [
      ["datenschutz", privacy],
      ["agb", terms],
      ["impressum", imprint],
      ["support", support],
      ["konto-loeschen", delPage],
    ]) {
      assert.ok(html.includes("support@trinkduell.com"), `${name} muss support@trinkduell.com nennen`);
      assert.ok(!html.includes("deine-domain.example"), `${name} darf keinen Platzhalter enthalten`);
    }

    assert.ok(privacy.includes("Cloudflare D1"), "Datenschutz muss Cloudflare D1 nennen");
    assert.ok(privacy.includes("Aufsichtsbehörde"), "Datenschutz muss Aufsichtsbehörde nennen");
    assert.ok(terms.includes("Null-Toleranz"), "AGB müssen Null-Toleranz-Regel enthalten");
    assert.ok(delPage.includes("Konto endgültig löschen"), "Löschseite muss In-App-Weg erklären");
  });
});
