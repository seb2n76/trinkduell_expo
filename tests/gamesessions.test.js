// Tests fuer den Spiel-Messplan (`game_sessions` in D1 + Admin-Auswertung)
// sowie die Spielbericht-Bugfixes (Host-Uebergabe im laufenden Spiel,
// Doppelklick-Schutz auf `/next`, Story-Wechsel beim Start).
const test = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer } = require("./helpers/server");

test("Spiel-Messplan (game_sessions) & Story-Stabilitaet", async (t) => {
  const server = await startTestServer({
    env: { TRINKDUELL_PHASE_SEC: "30" },
  });
  t.after(() => server.stop());
  const { register } = server;

  const admin = await register("gs_admin");
  const p2 = await register("gs_p2");
  const p3 = await register("gs_p3");
  const p4 = await register("gs_p4");

  // Neustart mit ADMIN_USER_IDS = admin.id auf derselben Persist-DB
  const persistDir = server.persistDir;
  await server.stop({ keepPersistDir: true });

  const adminServer = await startTestServer({
    persistDir,
    env: {
      ADMIN_USER_IDS: admin.id,
      TRINKDUELL_PHASE_SEC: "30",
    },
  });
  t.after(() => adminServer.stop({ removePersistDir: true }));
  const acall = adminServer.call;

  await t.test("Nicht-Admin erhaelt 404 auf GET /admin/game-sessions", async () => {
    const res = await acall("GET", "/admin/game-sessions", undefined, p2.token);
    assert.equal(res.status, 404);
  });

  await t.test("erfasst Start, Runden, Finale und Abbruchpunkt in game_sessions", async () => {
    // 1. Vollstaendige Runde mit Story-Wechsel beim Start (court_treason_v3 -> murder_express_v3)
    const created = await acall("POST", "/game-rooms", { gameId: "court_treason_v3" }, admin.token);
    assert.equal(created.status, 201);
    const code = created.json.code;
    const hostTok = created.json.playerToken;

    const j2 = await acall("POST", `/game-rooms/${code}/join`, { playerName: p2.name }, p2.token);
    const j3 = await acall("POST", `/game-rooms/${code}/join`, { playerName: p3.name }, p3.token);
    const j4 = await acall("POST", `/game-rooms/${code}/join`, { playerName: p4.name }, p4.token);
    assert.equal(j4.status, 200);

    const started = await acall(
      "POST",
      `/game-rooms/${code}/start`,
      { playerToken: hostTok, gameSetupData: { gameId: "murder_express_v3" } },
      admin.token
    );
    assert.equal(started.status, 200);
    assert.equal(started.json.room.gameId, "murder_express_v3", "Story-Auswahl beim Start muss greifen");

    // Doppelklick-Schutz auf /next mit derselben expectedRevision
    const revBefore = started.json.room.revision;
    const [n1, n2] = await Promise.all([
      acall("POST", `/game-rooms/${code}/next`, { playerToken: hostTok, expectedRevision: revBefore }, admin.token),
      acall("POST", `/game-rooms/${code}/next`, { playerToken: hostTok, expectedRevision: revBefore }, admin.token),
    ]);
    assert.equal(n1.status, 200);
    assert.equal(n2.status, 200);
    assert.equal(
      n2.json.room.revision,
      n1.json.room.revision,
      "Zweiter /next-Request mit alter expectedRevision darf keine zweite Phase ueberspringen"
    );

    // Bis zum Finale durchklicken
    let room = n2.json.room;
    let guard = 0;
    while (room.status !== "finale" && guard < 30) {
      guard++;
      const step = await acall(
        "POST",
        `/game-rooms/${code}/next`,
        { playerToken: hostTok, expectedRevision: room.revision },
        admin.token
      );
      assert.equal(step.status, 200);
      room = step.json.room;
    }
    assert.equal(room.status, "finale");

    // 2. Zweite Runde starten, Host verlaesst mitten im Spiel -> Host-Uebergabe statt Raum-Tod
    const r2 = await acall("POST", "/game-rooms", { gameId: "murder_express_v3" }, admin.token);
    const code2 = r2.json.code;
    const tok2Host = r2.json.playerToken;
    const r2p2 = await acall("POST", `/game-rooms/${code2}/join`, { playerName: p2.name }, p2.token);
    await acall("POST", `/game-rooms/${code2}/join`, { playerName: p3.name }, p3.token);
    await acall("POST", `/game-rooms/${code2}/join`, { playerName: p4.name }, p4.token);
    await acall("POST", `/game-rooms/${code2}/start`, { playerToken: tok2Host }, admin.token);

    const hostLeave = await acall("POST", `/game-rooms/${code2}/leave`, { playerToken: tok2Host }, admin.token);
    assert.equal(hostLeave.status, 200);
    assert.notEqual(hostLeave.json.roomClosed, true, "Host-Austritt darf laufenden Raum nicht schliessen");

    const stateAfter = await acall(
      "GET",
      `/game-rooms/${code2}?playerToken=${r2p2.json.playerToken}`,
      undefined,
      p2.token
    );
    assert.equal(stateAfter.status, 200, "Raum muss nach Host-Austritt weiter erreichbar sein");
    assert.equal(stateAfter.json.room.isHost, true, "Verbliebener Spieler muss Host uebernehmen");

    // Admin beendet Raum 2 vorzeitig -> zaehlt als unvollstaendige Session / Abbruchpunkt
    const delRes = await acall("DELETE", `/admin/rooms/${code2}`, undefined, admin.token);
    assert.equal(delRes.status, 200);

    // 3. Messplan-Auswertung in /admin/stats und /admin/game-sessions pruefen
    const statsRes = await acall("GET", "/admin/stats", undefined, admin.token);
    assert.equal(statsRes.status, 200);
    const gs = statsRes.json.gameSessions;
    assert.ok(gs, "admin/stats muss gameSessions liefern");
    assert.equal(gs.totalStarted, 2);
    assert.equal(gs.totalCompleted, 1);
    assert.equal(gs.completionRatePct, 50);
    assert.ok(gs.topDropoffs.length >= 1, "Unvollstaendige Session muss in topDropoffs auftauchen");

    const detailRes = await acall("GET", "/admin/game-sessions", undefined, admin.token);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.json.totalStarted, 2);
    assert.equal(detailRes.json.recentSessions.length, 2);

    // Sicherstellen, dass keine personenbezogenen Daten (Namen/E-Mails) in game_sessions stehen
    const serialized = JSON.stringify(detailRes.json);
    assert.ok(!serialized.includes(admin.email), "Keine E-Mails in game_sessions");
    assert.ok(!serialized.includes(p2.name), "Keine Spielernamen in game_sessions");

    void j2;
    void j3;
  });

  await t.test("ein neu vergebener Raumcode ueberschreibt alte Sitzungen nicht", async () => {
    // Raumcodes haben 4 Zeichen und werden nach Ablauf eines Raums neu
    // vergeben. Wir legen deshalb eine "alte", abgeschlossene Sitzung mit
    // genau dem Code an, den der naechste Raum bekommt.
    const created = await acall("POST", "/game-rooms", { gameId: "murder_express_v3" }, admin.token);
    assert.equal(created.status, 201);
    const code = created.json.code;
    const hostTok = created.json.playerToken;

    adminServer.executeD1(
      `INSERT INTO game_sessions (session_id, room_code, game_id, player_count, started_at, ended_at,
         last_activity, rounds_played, last_act, completed, end_reason, jokers_issued, jokers_used)
       VALUES ('${code}:1000', '${code}', 'court_treason_v3', 5, 1000, 2000, 2000, 10, 3, 1, 'finale', 0, 0)`
    );

    await acall("POST", `/game-rooms/${code}/join`, { playerName: p2.name }, p2.token);
    await acall("POST", `/game-rooms/${code}/join`, { playerName: p3.name }, p3.token);
    await acall("POST", `/game-rooms/${code}/join`, { playerName: p4.name }, p4.token);
    const started = await acall("POST", `/game-rooms/${code}/start`, { playerToken: hostTok }, admin.token);
    assert.equal(started.status, 200);
    const del = await acall("DELETE", `/admin/rooms/${code}`, undefined, admin.token);
    assert.equal(del.status, 200);

    const res = await acall("GET", "/admin/game-sessions", undefined, admin.token);
    assert.equal(res.status, 200);
    const sameCode = res.json.recentSessions.filter((s) => s.roomCode === code);
    assert.equal(sameCode.length, 2, "Alte und neue Sitzung muessen getrennte Zeilen sein");

    const old = sameCode.find((s) => s.startedAt === 1000);
    assert.ok(old, "Die alte Sitzung muss erhalten bleiben");
    assert.equal(old.completed, true);
    assert.equal(old.gameId, "court_treason_v3");

    const neu = sameCode.find((s) => s.startedAt !== 1000);
    assert.ok(neu, "Die neue Sitzung muss eine eigene Zeile haben");
    assert.equal(neu.completed, false, "Abschluss der Vorrunde darf nicht auf die neue Sitzung abfaerben");
    assert.equal(neu.gameId, "murder_express_v3");
  });
});
