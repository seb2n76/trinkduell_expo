const test = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer } = require("./helpers/server");

/**
 * Kern-Invarianten der Multi-Device-Story-Engine v3 im echten Cloudflare DO:
 *
 *   B1  Entscheidungen haben serverseitige Folgen (Verzweigung, Spannungsanzeige, Finale).
 *   B2  Eine laufende Runde überlebt einen Worker-Neustart (DO-SQLite + D1).
 *   B3  Spiel-XP überleben die Neuberechnung aus den Getränke-Logs inkl. 300-Tagesgrenze.
 *   P1  Simultane Auflösung (niemand wartet auf den Host) + automatische Phasenfristen.
 */

async function raumMitVierSpielern(call, gameId, hostAuthToken) {
  const created = await call(
    "POST",
    "/game-rooms",
    { gameId, hostName: "Gastgeberin" },
    hostAuthToken
  );
  assert.equal(created.status, 201);
  const code = created.json.code;

  const zwei = await call("POST", `/game-rooms/${code}/join`, { playerName: "Bea" });
  const drei = await call("POST", `/game-rooms/${code}/join`, { playerName: "Cem" });
  const vier = await call("POST", `/game-rooms/${code}/join`, { playerName: "Dora" });

  return {
    code,
    spieler: [
      { id: created.json.hostId, token: created.json.playerToken, name: "Gastgeberin" },
      { id: zwei.json.playerId, token: zwei.json.playerToken, name: "Bea" },
      { id: drei.json.playerId, token: drei.json.playerToken, name: "Cem" },
      { id: vier.json.playerId, token: vier.json.playerToken, name: "Dora" },
    ],
  };
}

async function naechsteRunde(call, code, hostToken) {
  await call("POST", `/game-rooms/${code}/next`, { playerToken: hostToken });
  await call("POST", `/game-rooms/${code}/next`, { playerToken: hostToken });
}

async function spieleRuhigBisRunde10(call, code, spieler) {
  const host = spieler[0];
  for (let round = 1; round <= 9; round++) {
    const sicht = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    const room = sicht.json.room;
    const ia = room.gameState.graphPublic.interaction;
    for (const s of spieler) {
      if (ia.mode === "suspect_vote") {
        await call("POST", `/game-rooms/${code}/action`, {
          playerToken: s.token,
          actionType: "vote",
          payload: { targetPlayerId: spieler[1].id },
        });
      } else {
        const calm = ia.choices.find((c) => !c.requiresSipsOrJoker) || ia.choices[0];
        await call("POST", `/game-rooms/${code}/action`, {
          playerToken: s.token,
          actionType: "choice",
          payload: { choiceId: calm.id },
        });
      }
    }
    const rev = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    await call("POST", `/game-rooms/${code}/next`, {
      playerToken: host.token,
      expectedRevision: rev.json.room.revision,
    });
  }
  const r10 = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
  return r10.json.room;
}

async function findeVerraeter(call, code, spieler) {
  for (const s of spieler) {
    const sicht = await call("GET", `/game-rooms/${code}?playerToken=${s.token}`);
    const ich = sicht.json.room.players.find((p) => p.id === sicht.json.room.myPlayerId);
    if (ich && ich.allegiance === "traitor") return s;
  }
  return null;
}

test("Story-Engine v3: Entscheidungen haben Folgen (B1)", async (t) => {
  const server = await startTestServer();
  t.after(() => server.stop());
  const { call } = server;

  const { code, spieler } = await raumMitVierSpielern(call, "haunted_manor_v3");
  const [host, bea, cem, dora] = spieler;

  const started = await call("POST", `/game-rooms/${code}/start`, { playerToken: host.token });
  assert.equal(started.status, 200);

  await t.test("startet in Runde 1 mit Spannungsanzeige und ohne geleakte Rohvariablen", async () => {
    const sicht = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    const gs = sicht.json.room.gameState;
    assert.equal(sicht.json.room.status, "story_chapter");
    assert.equal(gs.format, "graph");
    assert.equal(gs.graphPublic.round, 1);
    assert.equal(gs.graphPublic.act, 1);
    assert.deepEqual(gs.variables, {}, "Rohvariablen bleiben während des Spiels verborgen");
    assert.ok(gs.graphPublic.tension.panik.label);
  });

  await t.test("der öffentliche Text ist gerendert und für alle identisch", async () => {
    const a = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    const b = await call("GET", `/game-rooms/${code}?playerToken=${bea.token}`);
    const text = a.json.room.gameState.graphPublic.publicNarrative;

    assert.equal(text, b.json.room.gameState.graphPublic.publicNarrative, "Alle sehen denselben Text");
    assert.ok(!text.includes("{{"), "Keine Platzhalter mehr im Text");
  });

  await t.test("der Client bekommt interne Zweig-Effekte nicht zu sehen", async () => {
    const sicht = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    const auswahl = sicht.json.room.gameState.graphPublic.interaction.choices;
    assert.ok(auswahl.length >= 2);
    for (const c of auswahl) {
      assert.equal(c.effects, undefined, "Effekte bleiben auf dem Server");
      assert.equal(c.stateChanges, undefined);
    }
  });

  await t.test("die eigene Entscheidung bleibt vor den anderen geheim", async () => {
    const res = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: host.token,
      actionType: "choice",
      payload: { choiceId: "spiegelsaal_rennen" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.room.gameState.graphPrivate.myChoice.choiceId, "spiegelsaal_rennen");

    const fremd = await call("GET", `/game-rooms/${code}?playerToken=${bea.token}`);
    assert.equal(fremd.json.room.gameState.graphPrivate.myChoice, null, "Bea sieht nicht fremde Wahl");
    assert.equal(fremd.json.room.gameState.choiceCount, 1);
    const hostEntry = fremd.json.room.players.find((p) => p.id === host.id);
    assert.equal(hostEntry.hasChosen, true);
  });

  await t.test("zweimal wählen geht nicht (409)", async () => {
    const res = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: host.token,
      actionType: "choice",
      payload: { choiceId: "schutzkreis_ziehen" },
    });
    assert.equal(res.status, 409);
  });

  await t.test("eine erfundene Auswahl wird abgewiesen (400)", async () => {
    const res = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: bea.token,
      actionType: "choice",
      payload: { choiceId: "ich_gewinne_einfach" },
    });
    assert.equal(res.status, 400);
  });

  await t.test("Mehrheitswahl bestimmt den nächsten Knoten und verändert die Spannung", async () => {
    for (const p of [bea, cem, dora]) {
      const r = await call("POST", `/game-rooms/${code}/action`, {
        playerToken: p.token,
        actionType: "choice",
        payload: { choiceId: "spiegelsaal_rennen" },
      });
      assert.equal(r.status, 200);
    }

    const rev = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    assert.equal(rev.json.room.gameState.phase.kind, "reveal");
    assert.ok(rev.json.room.gameState.graphPublic.resolution.resolutionText.length > 20);
    // Spiegelsaal-Flucht hebt Panik (+15 -> Stufe 2) und verzweigt nach r2_spiegelsaal
    assert.ok(rev.json.room.gameState.graphPublic.tension.panik.level >= 2);

    const next = await call("POST", `/game-rooms/${code}/next`, { playerToken: host.token });
    assert.equal(next.status, 200);
    assert.equal(next.json.room.gameState.graphPublic.id, "r2_spiegelsaal");
    assert.equal(next.json.room.gameState.choiceCount, 0, "In Runde 2 darf jeder wieder wählen");
  });
});

test("Story-Engine v3: das Finale rechnet der Server (B1)", async (t) => {
  const server = await startTestServer();
  t.after(() => server.stop());
  const { call } = server;

  const { code, spieler } = await raumMitVierSpielern(call, "murder_express_v3");
  const host = spieler[0];

  await call("POST", `/game-rooms/${code}/start`, { playerToken: host.token });
  const verraeter = await findeVerraeter(call, code, spieler);

  await t.test("genau ein Mörder sitzt im Zug", () => {
    assert.ok(verraeter, "Ohne Verräter wäre das Spiel sinnlos");
  });

  await t.test("überführt die Gruppe den Mörder in Runde 10, gewinnen die Passagiere", async () => {
    const r10 = await spieleRuhigBisRunde10(call, code, spieler);
    assert.equal(r10.gameState.graphPublic.interaction.mode, "suspect_vote");
    assert.equal(r10.gameState.phase.kind, "vote");

    for (const s of spieler) {
      const vr = await call("POST", `/game-rooms/${code}/action`, {
        playerToken: s.token,
        actionType: "vote",
        payload: { targetPlayerId: verraeter.id },
      });
      assert.equal(vr.status, 200);
    }

    // Nach der letzten Stimme sofort Reveal, dann ein Klick ins Finale
    const rev = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    assert.equal(rev.json.room.gameState.phase.kind, "reveal");

    const ende = await call("POST", `/game-rooms/${code}/next`, { playerToken: host.token });
    assert.equal(ende.json.room.status, "finale");

    const finale = ende.json.room.gameState.finale;
    assert.equal(finale.winnerAllegiance, "town");
    assert.ok(finale.summary.includes(verraeter.name), "Die Auflösung nennt den Täter");
    assert.ok(!finale.summary.includes("{{"), "Keine Platzhalter in der Auflösung");
    assert.ok(finale.caseTruth && finale.caseTruth.variantId);
    assert.equal(finale.roleReveals.length, 4);
  });

  await t.test("im Finale sind alle Rollen offen", async () => {
    const sicht = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    for (const p of sicht.json.room.players) {
      assert.ok(p.role, `${p.name} muss jetzt sichtbar sein`);
    }
  });
});

test("Simultane Auflösung: niemand wartet auf den Host (P1)", async (t) => {
  const server = await startTestServer();
  t.after(() => server.stop());
  const { call } = server;

  const { code, spieler } = await raumMitVierSpielern(call, "haunted_manor_v3");
  const [host, bea, cem, dora] = spieler;
  await call("POST", `/game-rooms/${code}/start`, { playerToken: host.token });

  await t.test("jede Phase hat eine absolute Frist und eine Serveruhr dazu", async () => {
    const sicht = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    const { phase } = sicht.json.room.gameState;

    assert.equal(phase.kind, "choice");
    assert.ok(phase.deadlineAt > sicht.json.room.serverTime, "Die Frist liegt in der Zukunft");
    assert.ok(phase.seconds > 0);
    assert.ok(sicht.json.room.serverTime > 0, "Der Client kann seinen Versatz bestimmen");
  });

  await t.test("mit der letzten Eingabe löst der Server sofort auf", async () => {
    for (const p of [host, bea, cem]) {
      const r = await call("POST", `/game-rooms/${code}/action`, {
        playerToken: p.token,
        actionType: "choice",
        payload: { choiceId: "schutzkreis_ziehen" },
      });
      assert.equal(r.status, 200);
      assert.equal(r.json.room.gameState.phase.kind, "choice");
    }

    const letzte = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: dora.token,
      actionType: "choice",
      payload: { choiceId: "schutzkreis_ziehen" },
    });
    assert.equal(letzte.status, 200);
    assert.equal(letzte.json.room.gameState.phase.kind, "reveal");
  });

  await t.test("nach der Auflösung lässt sich nicht mehr nachwählen (409)", async () => {
    const res = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: host.token,
      actionType: "choice",
      payload: { choiceId: "spiegelsaal_rennen" },
    });
    assert.equal(res.status, 409);
  });
});

test("Eine abgelaufene Frist löst von selbst auf (P1)", async (t) => {
  const server = await startTestServer({ env: { TRINKDUELL_PHASE_SEC: "1" } });
  t.after(() => server.stop());
  const { call } = server;

  const { code, spieler } = await raumMitVierSpielern(call, "haunted_manor_v3");
  const host = spieler[0];
  await call("POST", `/game-rooms/${code}/start`, { playerToken: host.token });

  await t.test("ohne jede Eingabe geht es weiter", async () => {
    const vorher = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    assert.equal(vorher.json.room.gameState.phase.kind, "choice");

    await new Promise((resolve) => setTimeout(resolve, 1800));

    const nachher = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    assert.equal(
      nachher.json.room.gameState.phase.kind,
      "reveal",
      "Die Runde hängt nicht an einem Spieler, der weggegangen ist"
    );
  });

  await t.test("mehrere verpasste Fristen holt der Server auf einmal nach", async () => {
    await new Promise((resolve) => setTimeout(resolve, 3200));

    const sicht = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    assert.ok(
      sicht.json.room.gameState.graphPublic.round >= 2 ||
        sicht.json.room.gameState.storyLog.length >= 2,
      "Der Server arbeitet alle fälligen Fristen ab, nicht nur die erste"
    );
  });
});

test("Spielräume überleben einen Serverneustart (B2)", async (t) => {
  const ersterLauf = await startTestServer();
  const persistDir = ersterLauf.persistDir;
  const { code, spieler } = await raumMitVierSpielern(ersterLauf.call, "haunted_manor_v3");
  const host = spieler[0];

  await ersterLauf.call("POST", `/game-rooms/${code}/start`, { playerToken: host.token });
  const hookRes = await ersterLauf.call("POST", `/game-rooms/${code}/action`, {
    playerToken: host.token,
    actionType: "hook",
    payload: { payWith: "joker" },
  });
  assert.equal(hookRes.status, 200);
  await ersterLauf.call("POST", `/game-rooms/${code}/action`, {
    playerToken: host.token,
    actionType: "choice",
    payload: { choiceId: "schutzkreis_ziehen" },
  });

  await ersterLauf.stop({ keepPersistDir: true });

  const zweiterLauf = await startTestServer({ persistDir });
  t.after(() => zweiterLauf.stop({ removePersistDir: true }));

  await t.test("der Raum ist nach dem Neustart noch da", async () => {
    const sicht = await zweiterLauf.call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    assert.equal(sicht.status, 200);
    assert.equal(sicht.json.room.status, "story_chapter");
    assert.equal(sicht.json.room.players.length, 4);
  });

  await t.test("Spielstand, Joker-Stand, Wahl und Geheimrolle haben überlebt", async () => {
    const sicht = await zweiterLauf.call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    const gp = sicht.json.room.gameState.graphPrivate;
    assert.equal(gp.jokersLeft, 1, "Der eingesetzte Joker bleibt verbraucht");
    assert.equal(gp.myChoice.choiceId, "schutzkreis_ziehen");
    const ich = sicht.json.room.players.find((p) => p.id === host.id);
    assert.ok(ich.role, "Die eigene Rolle ist weiterhin lesbar");
  });

  await t.test("das Spiel läuft normal weiter", async () => {
    await naechsteRunde(zweiterLauf.call, code, host.token);
    const res = await zweiterLauf.call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
    assert.equal(res.status, 200);
    assert.equal(res.json.room.gameState.graphPublic.round, 2);
  });
});

test("Spiel-XP überleben die Neuberechnung (B3)", async (t) => {
  const server = await startTestServer();
  t.after(() => server.stop());
  const { call, register } = server;

  const konto = await register("spieler");
  const { code, spieler } = await raumMitVierSpielern(call, "murder_express_v3", konto.token);
  const host = spieler[0];

  await call("POST", `/game-rooms/${code}/start`, { playerToken: host.token });
  const verraeter = await findeVerraeter(call, code, spieler);
  const r10 = await spieleRuhigBisRunde10(call, code, spieler);
  assert.equal(r10.gameState.phase.kind, "vote");

  // Immer so abstimmen, dass der Host garantiert gewinnt (wenn Host Verräter -> Unschuldigen wählen, sonst Verräter)
  const target =
    verraeter.id === host.id ? spieler.find((s) => s.id !== host.id) : verraeter;
  for (const s of spieler) {
    await call("POST", `/game-rooms/${code}/action`, {
      playerToken: s.token,
      actionType: "vote",
      payload: { targetPlayerId: target.id },
    });
  }
  const fin = await call("POST", `/game-rooms/${code}/next`, { playerToken: host.token });
  assert.equal(fin.json.room.status, "finale");
  const earned = fin.json.room.players.find((p) => p.id === host.id).points;
  assert.ok(earned > 0, `Host muss Punkte verdient haben (bekommen: ${earned})`);

  await t.test("vor dem Abrechnen steht der Punktestand auf null", async () => {
    const me = await call("GET", "/users/me", undefined, konto.token);
    assert.equal(me.json.points, 0);
  });

  await t.test("schreibt die Punkte der Runde gut", async () => {
    const res = await call(
      "POST",
      `/game-rooms/${code}/claim`,
      { playerToken: host.token },
      konto.token
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.awarded, true);
    assert.equal(res.json.points, earned);
  });

  await t.test("ein zweiter Aufruf schreibt NICHT nochmal gut", async () => {
    const res = await call(
      "POST",
      `/game-rooms/${code}/claim`,
      { playerToken: host.token },
      konto.token
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.awarded, false);
    assert.equal(res.json.points, 0);
  });

  await t.test("die Punkte überstehen die Neuberechnung aus den Trink-Logs", async () => {
    const me = await call("GET", "/users/me", undefined, konto.token);
    assert.equal(me.json.gamePoints, earned, "gamePoints bleiben exakt erhalten");
    // Level-1-Sperre deckelt `points` bei 100 bis zur ersten Level-Quest.
    assert.equal(me.json.points, Math.min(earned, 100));
    const nochmal = await call("GET", "/users/me", undefined, konto.token);
    assert.equal(nochmal.json.gamePoints, earned);
    assert.equal(nochmal.json.points, Math.min(earned, 100));
  });

  await t.test("ohne Raum-Nachweis gibt es nichts", async () => {
    const res = await call(
      "POST",
      `/game-rooms/${code}/claim`,
      { playerToken: "nicht-mein-token" },
      konto.token
    );
    assert.equal(res.status, 403);
  });
});

test("Tagesobergrenze für Spiel-XP (300 Punkte pro Kalendertag)", async (t) => {
  const server = await startTestServer();
  t.after(() => server.stop());
  const { call, register } = server;

  const konto = await register("vielspieler");

  async function gewonneneRundeBisFinale() {
    const { code, spieler } = await raumMitVierSpielern(call, "murder_express_v3", konto.token);
    const host = spieler[0];
    await call("POST", `/game-rooms/${code}/start`, { playerToken: host.token });
    const verraeter = await findeVerraeter(call, code, spieler);
    await spieleRuhigBisRunde10(call, code, spieler);
    const target =
      verraeter.id === host.id ? spieler.find((s) => s.id !== host.id) : verraeter;
    for (const s of spieler) {
      await call("POST", `/game-rooms/${code}/action`, {
        playerToken: s.token,
        actionType: "vote",
        payload: { targetPlayerId: target.id },
      });
    }
    const fin = await call("POST", `/game-rooms/${code}/next`, { playerToken: host.token });
    assert.equal(fin.json.room.status, "finale");
    const earned = fin.json.room.players.find((p) => p.id === host.id).points;
    return { code, hostToken: host.token, earned };
  }

  let totalAwarded = 0;
  let lastClaimed = null;
  let guard = 0;
  while (totalAwarded < 300 && guard < 12) {
    guard++;
    const r = await gewonneneRundeBisFinale();
    const res = await call(
      "POST",
      `/game-rooms/${r.code}/claim`,
      { playerToken: r.hostToken },
      konto.token
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.awarded, true);
    totalAwarded += res.json.points;
    lastClaimed = r;
  }

  await t.test("an der Grenze wird exakt bei 300 gekappt", async () => {
    assert.equal(totalAwarded, 300, "Tagesobergrenze liegt bei genau 300 Spiel-XP");
    const me = await call("GET", "/users/me", undefined, konto.token);
    assert.equal(me.json.gamePoints, 300);
  });

  await t.test("oberhalb der Grenze wird nichts mehr gutgeschrieben", async () => {
    const rUeber = await gewonneneRundeBisFinale();
    const res = await call(
      "POST",
      `/game-rooms/${rUeber.code}/claim`,
      { playerToken: rUeber.hostToken },
      konto.token
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.awarded, false);
    assert.equal(res.json.points, 0);
    assert.equal(res.json.reason, "daily_cap");
  });

  await t.test("die Idempotenz pro Runde bleibt bestehen", async () => {
    const res = await call(
      "POST",
      `/game-rooms/${lastClaimed.code}/claim`,
      { playerToken: lastClaimed.hostToken },
      konto.token
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.awarded, false);
    assert.equal(res.json.points, 0);
  });
});

test("Erfolge für Spiele schalten wie vorgesehen frei", async (t) => {
  const server = await startTestServer();
  t.after(() => server.stop());
  const { call, register } = server;

  const konto = await register("party_spieler");

  async function spieleUndClaim(gameId = "court_treason_v3") {
    const { code, spieler } = await raumMitVierSpielern(call, gameId, konto.token);
    const hostToken = spieler[0].token;
    await call("POST", `/game-rooms/${code}/start`, { playerToken: hostToken });

    for (let i = 0; i < 30; i++) {
      const sicht = await call("GET", `/game-rooms/${code}?playerToken=${hostToken}`);
      if (sicht.json.room.status === "finale") break;
      await call("POST", `/game-rooms/${code}/next`, { playerToken: hostToken });
    }

    const claimRes = await call(
      "POST",
      `/game-rooms/${code}/claim`,
      { playerToken: hostToken },
      konto.token
    );
    return { code, claimRes };
  }

  await t.test("Erste Runde schaltet GAME_FIRST_ROUND frei", async () => {
    await spieleUndClaim("court_treason_v3");
    const me = await call("GET", "/users/me", undefined, konto.token);
    const achIds = me.json.achievements.map((a) => a.id);
    assert.ok(achIds.includes("GAME_FIRST_ROUND"), "Erster Spielabend freigeschaltet");
  });

  await t.test("Nach 3 verschiedenen Räumen schaltet GAME_MASTER frei", async () => {
    await spieleUndClaim("murder_express_v3");
    await spieleUndClaim("haunted_manor_v3");
    const me = await call("GET", "/users/me", undefined, konto.token);
    const achIds = me.json.achievements.map((a) => a.id);
    assert.ok(achIds.includes("GAME_MASTER"), "Meister aller Runden freigeschaltet");
  });

  await t.test("Nach 5 Runden schaltet GAME_FIVE_ROUNDS frei", async () => {
    await spieleUndClaim("court_treason_v3");
    await spieleUndClaim("murder_express_v3");
    const me = await call("GET", "/users/me", undefined, konto.token);
    const achIds = me.json.achievements.map((a) => a.id);
    assert.ok(achIds.includes("GAME_FIVE_ROUNDS"), "Spielratte freigeschaltet");
  });
});
