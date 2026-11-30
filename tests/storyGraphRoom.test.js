const test = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer } = require("./helpers/server");

/**
 * End-to-End-Tests fuer Story-Engine v3 (`murder_express_v3`) im echten
 * Cloudflare Durable Object `GameRoom`:
 * - Rollen-Geheimnis (`othersVisibleRoles === 0`)
 * - Passagier-Matrix, Hinweis-Notizbuch & `share_clue` (1x/Runde, kein `isFake`-Leak)
 * - Trink-Hook mit Apple-1.4.3-Alternative & Joker-Zaehlung
 * - 10 Runden bis zum Aufloesungs-Dossier inkl. XP-Claim
 * - Abwaertskompatibilitaet: v2 `murder_express` laeuft unveraendert weiter
 */

async function createRoomWithPlayers(call, gameId, count, hostAuthToken) {
  const created = await call(
    "POST",
    "/game-rooms",
    { gameId, hostName: "Anna" },
    hostAuthToken
  );
  assert.equal(created.status, 201);
  const code = created.json.code;
  const names = ["Ben", "Clara", "David", "Eva", "Felix", "Greta", "Hans"];
  const players = [
    { id: created.json.hostId, token: created.json.playerToken, name: "Anna" },
  ];
  for (let i = 0; i < count - 1; i++) {
    const joined = await call("POST", `/game-rooms/${code}/join`, { playerName: names[i] });
    assert.equal(joined.status, 200);
    players.push({
      id: joined.json.playerId,
      token: joined.json.playerToken,
      name: names[i],
    });
  }
  return { code, players };
}

test("GameRoom v3 (4 Spieler): Geheimhaltung, Notizbuch-Teilen, 10 Runden bis Finale & XP-Claim", async () => {
  const srv = await startTestServer();
  try {
    const reg = await srv.register("v3host", "v3host@example.com", "Geheim123!");
    const { code, players } = await createRoomWithPlayers(srv.call, "murder_express_v3", 4, reg.token);

    // Host kann in der Lobby Story wechseln (select_game)
    const sel = await srv.call("POST", `/game-rooms/${code}/action`, {
      playerToken: players[0].token,
      actionType: "select_game",
      payload: { gameId: "murder_express_v3" },
    });
    assert.equal(sel.status, 200);
    assert.equal(sel.json.room.gameId, "murder_express_v3");

    // Start mit konkreter Fallvariante
    const started = await srv.call("POST", `/game-rooms/${code}/start`, {
      playerToken: players[0].token,
      gameSetupData: { gameId: "murder_express_v3", caseVariantId: "patent_gift" },
    });
    assert.equal(started.status, 200);
    assert.equal(started.json.room.gameState.format, "graph");
    assert.equal(started.json.room.gameState.graphPublic.round, 1);

    // Geheimhaltung pruefen: kein Spieler sieht fremde Rollen oder secretPrompts
    let othersVisibleRoles = 0;
    let murderer = null;
    let detective = null;
    for (const p of players) {
      const view = await srv.call("GET", `/game-rooms/${code}?playerToken=${p.token}`);
      assert.equal(view.status, 200);
      const room = view.json.room;
      assert.deepEqual(room.gameState.variables, {}, "Geheime Zahlen bleiben im Spiel verborgen");
      assert.ok(room.gameState.graphPublic.tension, "Spannungsanzeige sichtbar");
      assert.equal(room.gameState.graphPublic.manifest.length, 4);

      for (const other of room.players) {
        if (other.id !== p.id) {
          if (other.role !== null || other.roleId !== null || other.secretPrompt !== null) {
            othersVisibleRoles += 1;
          }
        } else {
          assert.ok(other.role, "Eigene Rolle sichtbar");
          if (other.roleId === "murderer") murderer = { ...p, priv: room.gameState.graphPrivate };
          if (other.roleId === "detective") detective = { ...p, priv: room.gameState.graphPrivate };
        }
      }
      for (const cl of room.gameState.graphPrivate.clues) {
        assert.equal("isFake" in cl, false, "isFake darf nie an den Client gelangen");
      }
    }
    assert.equal(othersVisibleRoles, 0, "Fremde Rollen muessen strikt verborgen bleiben");
    assert.ok(murderer && detective);

    // Hinweis-Teilen (share_clue): Moerder zeigt Detektiv seine Falschspur
    const fakeClueId = murderer.priv.clues[0].instanceId;
    const shareRes = await srv.call("POST", `/game-rooms/${code}/action`, {
      playerToken: murderer.token,
      actionType: "share_clue",
      payload: { clueId: fakeClueId, targetPlayerId: detective.id },
    });
    assert.equal(shareRes.status, 200);

    // Zweites Teilen in derselben Runde wird abgewiesen (409)
    const shareAgain = await srv.call("POST", `/game-rooms/${code}/action`, {
      playerToken: murderer.token,
      actionType: "share_clue",
      payload: { clueId: fakeClueId, targetPlayerId: detective.id },
    });
    assert.equal(shareAgain.status, 409);

    // Detektiv sieht die gezeigte Karte im Notizbuch — ohne isFake-Flag
    const detView = await srv.call("GET", `/game-rooms/${code}?playerToken=${detective.token}`);
    const received = detView.json.room.gameState.graphPrivate.clues.find(
      (c) => c.sharedBy === murderer.name
    );
    assert.ok(received, "Geteilter Hinweis im Notizbuch des Empfaengers");
    assert.equal("isFake" in received, false);

    // Trink-Hook mit Apple-1.4.3-Alternative & mit Joker testen
    const hookAlt = await srv.call("POST", `/game-rooms/${code}/action`, {
      playerToken: players[0].token,
      actionType: "hook",
      payload: { payWith: "alternative" },
    });
    assert.equal(hookAlt.status, 200);
    assert.equal(hookAlt.json.room.gameState.graphPrivate.jokersLeft, 2);

    const hookJoker = await srv.call("POST", `/game-rooms/${code}/action`, {
      playerToken: players[1].token,
      actionType: "hook",
      payload: { payWith: "joker" },
    });
    assert.equal(hookJoker.status, 200);
    assert.equal(hookJoker.json.room.gameState.graphPrivate.jokersLeft, 1);

    // Alle 10 Runden durchspielen
    for (let round = 1; round <= 10; round++) {
      const stateRes = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
      const room = stateRes.json.room;
      assert.equal(room.gameState.graphPublic.round, round);
      const ia = room.gameState.graphPublic.interaction;

      for (const p of players) {
        if (ia.mode === "suspect_vote") {
          const voteRes = await srv.call("POST", `/game-rooms/${code}/action`, {
            playerToken: p.token,
            actionType: "vote",
            payload: { targetPlayerId: murderer.id },
          });
          assert.equal(voteRes.status, 200);
        } else {
          const choice = ia.choices.find((c) => !c.requiresSipsOrJoker) || ia.choices[0];
          const chRes = await srv.call("POST", `/game-rooms/${code}/action`, {
            playerToken: p.token,
            actionType: "choice",
            payload: { choiceId: choice.id },
          });
          assert.equal(chRes.status, 200);
        }
      }

      // Nach der letzten Abgabe ist sofort die Reveal-Phase offen -> Host geht weiter
      const revState = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
      assert.equal(revState.json.room.gameState.phase.kind, "reveal");
      assert.ok(revState.json.room.gameState.graphPublic.resolution.resolutionText);

      const adv = await srv.call("POST", `/game-rooms/${code}/next`, {
        playerToken: players[0].token,
        expectedRevision: revState.json.room.revision,
      });
      assert.equal(adv.status, 200);
    }

    // Finale pruefen
    const finRes = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
    const finRoom = finRes.json.room;
    assert.equal(finRoom.status, "finale");
    assert.ok(finRoom.gameState.finale);
    assert.equal(finRoom.gameState.finale.caseTruth.variantId, "patent_gift");
    assert.equal(finRoom.gameState.finale.roleReveals.length, 4);
    assert.ok(finRoom.gameState.finale.keyDecisions.length >= 1);

    // XP-Claim fuer Host
    const claim = await srv.call(
      "POST",
      `/game-rooms/${code}/claim`,
      { playerToken: players[0].token },
      reg.token
    );
    assert.equal(claim.status, 200);
    assert.equal(claim.json.awarded, true);
  } finally {
    await srv.stop();
  }
});

test("GameRoom v3: court_treason_v3 & haunted_manor_v3 laufen komplett bis zum Finale", async () => {
  const srv = await startTestServer();
  try {
    const reg = await srv.register("v3allhost", "v3allhost@example.com", "Geheim123!");
    const cases = [
      { gameId: "court_treason_v3", variantId: "nachtschatten_pakt", traitorRole: "assassin" },
      { gameId: "haunted_manor_v3", variantId: "spiegel_pakt", traitorRole: "possessed" },
    ];

    for (const tc of cases) {
      const { code, players } = await createRoomWithPlayers(srv.call, tc.gameId, 4, reg.token);
      const started = await srv.call("POST", `/game-rooms/${code}/start`, {
        playerToken: players[0].token,
        gameSetupData: { gameId: tc.gameId, caseVariantId: tc.variantId },
      });
      assert.equal(started.status, 200);
      assert.equal(started.json.room.gameState.format, "graph");

      let traitor = null;
      let othersVisibleRoles = 0;
      for (const p of players) {
        const view = await srv.call("GET", `/game-rooms/${code}?playerToken=${p.token}`);
        for (const other of view.json.room.players) {
          if (other.id !== p.id) {
            if (other.role !== null || other.roleId !== null || other.secretPrompt !== null) {
              othersVisibleRoles += 1;
            }
          } else if (other.roleId === tc.traitorRole) {
            traitor = p;
          }
        }
      }
      assert.equal(othersVisibleRoles, 0, `${tc.gameId}: keine Rollenleaks`);
      assert.ok(traitor, `${tc.gameId}: Primär-Verräter vorhanden`);

      for (let round = 1; round <= 10; round++) {
        const stateRes = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
        const room = stateRes.json.room;
        assert.equal(room.gameState.graphPublic.round, round);
        const ia = room.gameState.graphPublic.interaction;

        for (const p of players) {
          if (ia.mode === "suspect_vote") {
            const vRes = await srv.call("POST", `/game-rooms/${code}/action`, {
              playerToken: p.token,
              actionType: "vote",
              payload: { targetPlayerId: traitor.id },
            });
            assert.equal(vRes.status, 200);
          } else {
            const choice = ia.choices.find((c) => !c.requiresSipsOrJoker) || ia.choices[0];
            const cRes = await srv.call("POST", `/game-rooms/${code}/action`, {
              playerToken: p.token,
              actionType: "choice",
              payload: { choiceId: choice.id },
            });
            assert.equal(cRes.status, 200);
          }
        }

        const revState = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
        assert.equal(revState.json.room.gameState.phase.kind, "reveal");
        const adv = await srv.call("POST", `/game-rooms/${code}/next`, {
          playerToken: players[0].token,
          expectedRevision: revState.json.room.revision,
        });
        assert.equal(adv.status, 200);
      }

      const finRes = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
      assert.equal(finRes.json.room.status, "finale");
      assert.equal(finRes.json.room.gameState.finale.caseTruth.variantId, tc.variantId);
      assert.equal(finRes.json.room.gameState.finale.roleReveals.length, 4);
    }
  } finally {
    await srv.stop();
  }
});
