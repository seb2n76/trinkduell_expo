// Test harness: startet den echten Cloudflare Worker (`api/`) lokal ueber
// `wrangler dev --local` gegen eine frische Wegwerf-Persistenz (D1, R2, DO)
// und stellt den Tests einen kleinen HTTP-Client bereit.
const { execFileSync, spawn } = require("node:child_process");
const net = require("node:net");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const API_DIR = path.join(__dirname, "..", "..", "api");
const WRANGLER_BIN = path.join(API_DIR, "node_modules", "wrangler", "bin", "wrangler.js");
const STARTUP_TIMEOUT_MS = 30000;

// Einmal pro Test-Prozess migrierte Vorlage — Kopieren dauert ~5 ms statt ~2 s
// fuer jeden `wrangler d1 migrations apply`-Aufruf.
let migratedTemplateDir = null;

function ensureMigratedTemplate() {
  if (migratedTemplateDir && fs.existsSync(migratedTemplateDir)) {
    return migratedTemplateDir;
  }
  const tplDir = fs.mkdtempSync(path.join(os.tmpdir(), "trinkduell-d1-tpl-"));
  execFileSync(
    process.execPath,
    [WRANGLER_BIN, "d1", "migrations", "apply", "DB", "--local", "--persist-to", tplDir],
    {
      cwd: API_DIR,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
      stdio: "pipe",
    }
  );
  migratedTemplateDir = tplDir;
  process.once("exit", () => {
    try {
      fs.rmSync(tplDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors on process exit
    }
  });
  return tplDir;
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/**
 * Fuehrt ein SQL-Statement direkt gegen die lokale D1-Instanz eines
 * `persistDir` aus (Ersatz fuer direkte Manipulationen an `db.json`).
 */
function executeD1(persistDir, sql) {
  execFileSync(
    process.execPath,
    [
      WRANGLER_BIN,
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      persistDir,
      "--command",
      sql,
    ],
    {
      cwd: API_DIR,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
      stdio: "pipe",
    }
  );
}

/**
 * Startet eine lokale Worker-Instanz ueber `wrangler dev --local`.
 *
 * Optionen:
 *   env         - zusaetzliche Worker-Vars/Secrets (z. B. ADMIN_USER_IDS, EXPO_PUSH_URL)
 *   persistDir  - optional bestehendes Persistenzverzeichnis (fuer Neustart-Tests)
 */
async function startTestServer({ env: extraEnv, persistDir: existingPersistDir } = {}) {
  const port = await findFreePort();
  const inspectorPort = await findFreePort();

  const ownsPersistDir = !existingPersistDir;
  let persistDir = existingPersistDir;
  if (!persistDir) {
    const templateDir = ensureMigratedTemplate();
    persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "trinkduell-test-"));
    fs.cpSync(templateDir, persistDir, { recursive: true });
  }

  const workerVars = {
    ENVIRONMENT: "test",
    JWT_SECRET: "test-secret-not-used-anywhere-else-32chars",
    PUBLIC_API_URL: `http://127.0.0.1:${port}`,
    // Standardmaessig leer -> Uploads deaktiviert bis Tests ein Secret setzen
    // (analog zum bisherigen Verhalten ohne R2_*-Umgebungsvariablen).
    UPLOAD_SIGNING_SECRET: "",
    ADMIN_USER_IDS: "",
    RESEND_API_KEY: "",
    TRINKDUELL_ENABLE_FAULT_ROUTE: "",
    ...(extraEnv || {}),
  };

  const wranglerArgs = [
    WRANGLER_BIN,
    "dev",
    "--local",
    "--ip",
    "127.0.0.1",
    "--port",
    String(port),
    "--inspector-port",
    String(inspectorPort),
    "--persist-to",
    persistDir,
    "--log-level",
    "info",
    "--show-interactive-dev-session=false",
  ];

  for (const [key, value] of Object.entries(workerVars)) {
    if (value === undefined || value === null) continue;
    wranglerArgs.push("--var", `${key}:${String(value)}`);
  }

  const childEnv = {
    ...process.env,
    CI: "1",
    WRANGLER_SEND_METRICS: "false",
    NO_COLOR: "1",
  };
  // Keine zufaellig lokal gesetzten Produktiv-Vars in den Worker durchreichen.
  delete childEnv.RESEND_API_KEY;

  const child = spawn(process.execPath, wranglerArgs, {
    cwd: API_DIR,
    env: childEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let log = "";
  child.stdout.on("data", (chunk) => {
    log += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    log += chunk.toString();
  });

  const base = `http://127.0.0.1:${port}/api`;
  await waitUntilReady(base, child, () => log);

  async function call(method, routePath, body, token, ip, extraHeaders) {
    const res = await fetch(base + routePath, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(ip ? { "X-Forwarded-For": ip } : {}),
        ...(extraHeaders || {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let json = null;
    try {
      json = await res.json();
    } catch {
      // Einige Antworten haben absichtlich keinen Rumpf (z. B. 304 Not Modified).
    }
    return { status: res.status, json, headers: res.headers };
  }

  let seq = 0;
  async function register(prefix = "user") {
    seq += 1;
    const name = `${prefix.slice(0, 12)}${Date.now().toString(36).slice(-5)}${seq}`;
    const res = await call(
      "POST",
      "/auth/register",
      {
        username: name,
        email: `${name}@test.local`,
        password: "testpasswort1",
      },
      undefined,
      `10.${(seq >> 16) & 255}.${(seq >> 8) & 255}.${seq & 255}`
    );
    if (res.status !== 201) {
      throw new Error(`Registrierung fehlgeschlagen (${res.status}): ${JSON.stringify(res.json)}`);
    }
    return {
      token: res.json.token,
      id: res.json.user.id,
      name: res.json.user.name,
      email: `${name}@test.local`,
      password: "testpasswort1",
    };
  }

  async function stop({ keepPersistDir = false, removePersistDir = false } = {}) {
    await new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once("exit", resolve);
      if (process.platform === "win32" && child.pid) {
        try {
          execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
        } catch {
          child.kill();
        }
      } else {
        child.kill("SIGTERM");
      }
      setTimeout(resolve, 4000).unref();
    });

    if ((ownsPersistDir || removePersistDir) && !keepPersistDir) {
      try {
        fs.rmSync(persistDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 120 });
      } catch {
        // Auf Windows kann workerd Dateihandles minimal verzoegert freigeben.
      }
    }
  }

  return {
    base,
    call,
    register,
    stop,
    persistDir,
    executeD1: (sql) => executeD1(persistDir, sql),
    serverLog: () => log,
    // wrangler dev reicht console-Ausgaben asynchron ueber stdout weiter. Unter
    // Last (--test-concurrency) kommt die Zeile oft erst NACH der HTTP-Antwort
    // an — ein sofortiges serverLog().match() greift dann ins Leere. Deshalb
    // kurz warten, bis die Zeile da ist. Gibt den Match oder null zurueck.
    waitForLog: async (regex, timeoutMs = 5000) => {
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        const match = log.match(regex);
        if (match || Date.now() > deadline) return match;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    },
  };
}

async function waitUntilReady(base, child, getLog) {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Worker ist beim Start beendet worden (Code ${child.exitCode}):\n${getLog()}`);
    }
    try {
      const res = await fetch(`${base}/health`);
      if (res.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }

  throw new Error(`Worker war nach ${STARTUP_TIMEOUT_MS} ms nicht erreichbar:\n${getLog()}`);
}

module.exports = { startTestServer, executeD1 };
