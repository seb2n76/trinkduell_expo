// Tests fuer E-Mail-Provider-Kapselung (Resend + Cloudflare Email Sending)
// sowie den woechentlichen D1->R2-Backup-Cron.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { startTestServer } = require("./helpers/server");

async function startEmailCatcher() {
  const received = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        received.push({
          method: req.method,
          url: req.url,
          auth: req.headers.authorization || "",
          body: JSON.parse(raw),
        });
      } catch {
        received.push({ method: req.method, url: req.url, raw });
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: "fake-email-1" }));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}/emails`,
    received,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("E-Mail-Provider-Kapselung (Unit)", async (t) => {
  const emailMod = await import(pathToFileURL(path.join(__dirname, "..", "api/src/email.ts")).href);

  await t.test("waehlt Provider anhand Konfiguration (auto / resend / cloudflare)", () => {
    assert.equal(emailMod.resolveEmailProvider({}), "none");
    assert.equal(emailMod.resolveEmailProvider({ RESEND_API_KEY: "re_test" }), "resend");
    assert.equal(
      emailMod.resolveEmailProvider({ EMAIL: { send: async () => {} } }),
      "cloudflare"
    );
    assert.equal(
      emailMod.resolveEmailProvider({
        EMAIL_PROVIDER: "cloudflare",
        RESEND_API_KEY: "re_test",
        EMAIL: { send: async () => {} },
      }),
      "cloudflare"
    );
    assert.equal(
      emailMod.resolveEmailProvider({
        EMAIL_PROVIDER: "resend",
        EMAIL: { send: async () => {} },
      }),
      "none"
    );
  });

  await t.test("sendet ueber Cloudflare send_email-Binding im strukturierten Format", async () => {
    const sent = [];
    const env = {
      EMAIL_PROVIDER: "cloudflare",
      EMAIL_FROM: "TrinkDuell <noreply@trinkduell.com>",
      EMAIL: {
        async send(msg) {
          sent.push(msg);
        },
      },
    };

    const ok = await emailMod.sendPasswordResetEmail(env, "nutzer@example.test", "654321");
    assert.equal(ok, true);
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].from, { email: "noreply@trinkduell.com", name: "TrinkDuell" });
    assert.deepEqual(sent[0].to, [{ email: "nutzer@example.test" }]);
    assert.match(sent[0].text, /654321/);
    assert.match(sent[0].html, /654321/);
  });

  await t.test("faengt Fehler im send_email-Binding sauber ab und gibt false zurueck", async () => {
    const env = {
      EMAIL_PROVIDER: "cloudflare",
      EMAIL: {
        async send() {
          throw new Error("E_RECIPIENT_NOT_ALLOWED");
        },
      },
    };

    const ok = await emailMod.sendPasswordResetEmail(env, "nutzer@example.test", "111222");
    assert.equal(ok, false);
  });
});

test("Passwort-Reset per E-Mail End-to-End (Fake-Resend gegen wrangler dev)", async (t) => {
  const catcher = await startEmailCatcher();
  t.after(() => catcher.stop());

  const server = await startTestServer({
    env: {
      RESEND_API_KEY: "re_test_fake_key_12345",
      RESEND_FROM_EMAIL: "TrinkDuell <noreply@trinkduell.com>",
      RESEND_API_URL: catcher.url,
    },
  });
  t.after(() => server.stop());

  const user = await server.register("mailreset");
  const reqRes = await server.call("POST", "/auth/forgot-password", { email: user.email });
  assert.equal(reqRes.status, 200);

  assert.equal(catcher.received.length, 1, "Worker muss genau eine Reset-E-Mail an den Fake schicken");
  const mail = catcher.received[0];
  assert.equal(mail.auth, "Bearer re_test_fake_key_12345");
  assert.equal(mail.body.to, user.email);
  assert.equal(mail.body.from, "TrinkDuell <noreply@trinkduell.com>");

  const codeMatch = mail.body.text.match(/\b(\d{6})\b/);
  assert.ok(codeMatch, "Die E-Mail muss den 6-stelligen Reset-Code enthalten");

  const resetRes = await server.call("POST", "/auth/reset-password", {
    email: user.email,
    code: codeMatch[1],
    newPassword: "NeuesSicheresPasswort99!",
  });
  assert.equal(resetRes.status, 200, "Reset-Code aus der E-Mail muss akzeptiert werden");
});

test("Woechentliches R2-Backup (Cron)", async (t) => {
  const cronMod = await import(pathToFileURL(path.join(__dirname, "..", "api/src/cron.ts")).href);

  await t.test("schreibt niemals in den oeffentlichen UPLOADS-Bucket wenn BACKUPS fehlt", async () => {
    let uploadsPutCalled = false;
    const env = {
      UPLOADS: {
        async put() {
          uploadsPutCalled = true;
        },
      },
      DB: {
        prepare() {
          throw new Error("DB sollte ohne BACKUPS-Binding gar nicht abgefragt werden");
        },
      },
    };

    const res = await cronMod.runWeeklyBackup(env);
    assert.equal(res.written, false);
    assert.equal(uploadsPutCalled, false, "Backup darf niemals im oeffentlichen UPLOADS-Bucket landen");
  });

  await t.test("exportiert Tabellen nach backups/YYYY-MM-DD.json und bereinigt Backups > 8 Wochen", async () => {
    const now = Date.UTC(2026, 10, 29, 4, 17, 0); // 2026-11-29
    const oldTime = now - 60 * 24 * 60 * 60 * 1000; // 60 Tage alt
    const freshTime = now - 7 * 24 * 60 * 60 * 1000; // 7 Tage alt

    const stored = new Map([
      ["backups/2026-09-20.json", { body: "{}", uploaded: new Date(oldTime) }],
      ["backups/2026-11-22.json", { body: "{}", uploaded: new Date(freshTime) }],
    ]);
    const deletedKeys = [];

    const fakeEnv = {
      DB: {
        prepare(sql) {
          return { sql };
        },
        async batch(stmts) {
          return stmts.map((s) => ({
            results: s.sql.includes("FROM users") ? [{ id: "u-1", name: "Alice" }] : [],
          }));
        },
      },
      BACKUPS: {
        async put(key, body) {
          stored.set(key, { body, uploaded: new Date(now) });
        },
        async list({ prefix }) {
          const objects = [...stored.entries()]
            .filter(([k]) => k.startsWith(prefix))
            .map(([key, v]) => ({ key, uploaded: v.uploaded }));
          return { objects, truncated: false };
        },
        async delete(keys) {
          for (const k of Array.isArray(keys) ? keys : [keys]) {
            deletedKeys.push(k);
            stored.delete(k);
          }
        },
      },
    };

    const res = await cronMod.runWeeklyBackup(fakeEnv, now);
    assert.equal(res.written, true);
    assert.equal(res.key, "backups/2026-11-29.json");
    assert.equal(res.pruned, 1);
    assert.deepEqual(deletedKeys, ["backups/2026-09-20.json"]);
    assert.ok(stored.has("backups/2026-11-22.json"), "Juengeres Backup muss erhalten bleiben");

    const parsed = JSON.parse(stored.get("backups/2026-11-29.json").body);
    assert.equal(parsed.version, 1);
    assert.equal(parsed.counts.users, 1);
    assert.equal(parsed.tables.users[0].name, "Alice");
    assert.equal(Object.keys(parsed.tables).length, cronMod.BACKUP_TABLES.length);
  });
});
