// Statische Prüfung der D1-Migrationen unter `api/migrations/`.
//
// Stellt sicher, dass:
// 1. Alle Migrationen sauber fortlaufend nummeriert sind (`0001_...`, `0002_...`).
// 2. Jeder CREATE INDEX nur auf Tabellen zeigt, die davor angelegt wurden.
// 3. `posts.user_id` bewusst keinen Foreign Key auf `users(id)` trägt (System-Posts).
// 4. Die beiden bekannten Getränke-Dubletten im Seed ausgeblendet (`hidden = 1`) bleiben.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MIGRATIONS_DIR = path.join(__dirname, "..", "api", "migrations");

function readMigrations() {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return files.map((file) => ({
    file,
    sql: fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"),
  }));
}

test("D1-Schema-Migrationen", async (t) => {
  const migrations = readMigrations();

  await t.test("sind fortlaufend nummeriert (`0001_...`, `0002_...`, ...)", () => {
    assert.ok(migrations.length >= 2, "Mindestens Init- und Seed-Migration erwartet");
    migrations.forEach((m, idx) => {
      const expectedPrefix = `${String(idx + 1).padStart(4, "0")}_`;
      assert.ok(
        m.file.startsWith(expectedPrefix),
        `Migration ${m.file} muss mit ${expectedPrefix} beginnen`
      );
    });
  });

  await t.test("legen Indizes nur auf zuvor erzeugten Tabellen an", () => {
    const knownTables = new Set();
    for (const { file, sql } of migrations) {
      const statements = sql.split(";");
      for (const raw of statements) {
        const stmt = raw.trim();
        if (!stmt) continue;
        const createTable = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)/i.exec(stmt);
        if (createTable) {
          knownTables.add(createTable[1].toLowerCase());
          continue;
        }
        const createIndex = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?\w+\s+ON\s+(\w+)\s*\(/i.exec(
          stmt
        );
        if (createIndex) {
          const table = createIndex[1].toLowerCase();
          assert.ok(
            knownTables.has(table),
            `Index in ${file} verweist auf unbekannte Tabelle '${table}'`
          );
        }
      }
    }
  });

  await t.test("`posts.user_id` trägt keinen Foreign Key auf `users(id)` (Systembeiträge)", () => {
    const init = migrations[0].sql;
    const postsBlock = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?posts\s*\(([\s\S]*?)\);/i.exec(
      init
    );
    assert.ok(postsBlock, "Tabelle `posts` muss in 0001_init.sql definiert sein");
    assert.ok(
      !/REFERENCES\s+users\s*\(/i.test(postsBlock[1]),
      "System-Posts schreiben user_id='system' — posts darf keinen FK auf users(id) haben"
    );
  });

  await t.test("Seed blendet bekannte Getränke-Dubletten über `hidden = 1` aus", () => {
    const seed = migrations.find((m) => m.file.includes("seed"));
    assert.ok(seed, "Seed-Migration erwartet");
    assert.match(seed.sql, /drink-beer-500/, "Dublette drink-beer-500 muss im Seed stehen");
    assert.match(seed.sql, /drink-beer-pils/, "Dublette drink-beer-pils muss im Seed stehen");
    assert.match(seed.sql, /hidden\s*=\s*1/i, "Dubletten müssen im Seed ausgeblendet sein");
  });
});
