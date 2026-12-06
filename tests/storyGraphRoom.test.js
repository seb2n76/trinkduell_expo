const test = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer } = require("./helpers/server");
const { playCurrentChapterToBreakOrFinale } = require("./helpers/storyPlay");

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

test("GameRoom v3: court_treason_v3 (Intrige) & haunted_manor_v3 (8-Runden-Co-Op) komplett bis Finale", async () => {
  const srv = await startTestServer();
  try {
    const reg = await srv.register("v3allhost", "v3allhost@example.com", "Geheim123!");

    // 1. Königshof: Intrige, Pakt-Geheimhaltung, Einfluss-Wahl & Doppelkrone
    {
      const { code, players } = await createRoomWithPlayers(srv.call, "court_treason_v3", 4, reg.token);
      const started = await srv.call("POST", `/game-rooms/${code}/start`, {
        playerToken: players[0].token,
        gameSetupData: { gameId: "court_treason_v3", caseVariantId: "leere_kasse" },
      });
      assert.equal(started.status, 200);
      assert.equal(started.json.room.gameState.graphPublic.mode, "intrigue");

      // Pakt in Runde 1 ist gesperrt (409)
      const earlyPact = await srv.call("POST", `/game-rooms/${code}/action`, {
        playerToken: players[0].token,
        actionType: "offer_pact",
        payload: { targetPlayerId: players[1].id, type: "alliance" },
      });
      assert.equal(earlyPact.status, 409);

      for (let round = 1; round <= 10; round++) {
        const stateRes = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
        const room = stateRes.json.room;
        assert.equal(room.gameState.graphPublic.round, round);

        // In Pakt-Runde 2 schließen Spieler 0 und 1 ein geheimes Thron-Bündnis
        if (round === 2) {
          const offer = await srv.call("POST", `/game-rooms/${code}/action`, {
            playerToken: players[0].token,
            actionType: "offer_pact",
            payload: { targetPlayerId: players[1].id, type: "alliance" },
          });
          assert.equal(offer.status, 200);
          const p1State = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[1].token}`);
          const p2State = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[2].token}`);
          assert.equal(p1State.json.room.gameState.graphPrivate.pacts.length, 1);
          assert.equal(p2State.json.room.gameState.graphPrivate.pacts.length, 0, "Dritte sehen keine fremden Pakte");
          const accept = await srv.call("POST", `/game-rooms/${code}/action`, {
            playerToken: players[1].token,
            actionType: "respond_pact",
            payload: { pactId: p1State.json.room.gameState.graphPrivate.pacts[0].id, accept: true },
          });
          assert.equal(accept.status, 200);
        }

        const ia = room.gameState.graphPublic.interaction;
        if (ia.mode === "council_vote" && ia.voteTarget === "player") {
          // Selbstwahl in R10 wird abgewiesen (400)
          const selfVote = await srv.call("POST", `/game-rooms/${code}/action`, {
            playerToken: players[0].token,
            actionType: "vote",
            payload: { targetPlayerId: players[0].id, spendInfluence: 0 },
          });
          assert.equal(selfVote.status, 400);

          for (const p of players) {
            const target = p.id === players[0].id ? players[1].id : players[0].id;
            const vRes = await srv.call("POST", `/game-rooms/${code}/action`, {
              playerToken: p.token,
              actionType: "vote",
              payload: { targetPlayerId: target, spendInfluence: 0 },
            });
            assert.equal(vRes.status, 200);
          }
        } else {
          const choice = ia.choices.find((c) => !c.requiresSipsOrJoker) || ia.choices[0];
          for (const p of players) {
            const cRes = await srv.call("POST", `/game-rooms/${code}/action`, {
              playerToken: p.token,
              actionType: "choice",
              payload: { choiceId: choice.id, spendInfluence: 0 },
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
      assert.equal(finRes.json.room.gameState.finale.endingId, "doppelkrone");
      assert.equal(finRes.json.room.gameState.finale.pactChronicle.length, 1);
    }

    // 2. Haunted Manor: 8 Runden, reines Co-Op, Raum-Aufteilung & strikte Raum-Geheimhaltung
    {
      const { code, players } = await createRoomWithPlayers(srv.call, "haunted_manor_v3", 4, reg.token);
      const started = await srv.call("POST", `/game-rooms/${code}/start`, {
        playerToken: players[0].token,
        gameSetupData: { gameId: "haunted_manor_v3", caseVariantId: "glockenschlaege" },
      });
      assert.equal(started.status, 200);
      assert.equal(started.json.room.gameState.graphPublic.mode, "escape");
      assert.equal(started.json.room.gameState.graphPublic.totalRounds, 8);
      assert.equal(started.json.room.gameState.graphPublic.resources.licht, 70);

      // Pakte gibt es im Co-Op-Modus nicht: sauberer 400 statt Serverfehler
      const pactInEscape = await srv.call("POST", `/game-rooms/${code}/action`, {
        playerToken: players[0].token,
        actionType: "offer_pact",
        payload: { targetPlayerId: players[1].id, type: "vote_pact" },
      });
      assert.equal(pactInEscape.status, 400);

      for (let round = 1; round <= 8; round++) {
        const stateRes = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
        const room = stateRes.json.room;
        assert.equal(room.gameState.graphPublic.round, round);
        const ia = room.gameState.graphPublic.interaction;

        if (ia.mode === "room_split") {
          for (let i = 0; i < players.length; i++) {
            const cRes = await srv.call("POST", `/game-rooms/${code}/action`, {
              playerToken: players[i].token,
              actionType: "choice",
              payload: { choiceId: ia.choices[i % ia.choices.length].id },
            });
            assert.equal(cRes.status, 200);
          }
          // Raum-Geheimhaltung pruefen: Spieler 0 (Bibliothek/Turm) sieht nicht den Hinweis aus Wintergarten/Kapelle
          if (round === 2) {
            const v0 = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
            const v1 = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[1].token}`);
            assert.ok(v0.json.room.gameState.graphPrivate.clues.some((c) => c.clueId === "clue_bib_frag"));
            assert.equal(v0.json.room.gameState.graphPrivate.clues.some((c) => c.clueId === "clue_garden_frag"), false);
            assert.ok(v1.json.room.gameState.graphPrivate.clues.some((c) => c.clueId === "clue_garden_frag"));
          }
        } else {
          const choice =
            ia.choices.find((c) => c.id.includes("right") || c.id.includes("bann") || c.id === "tor_siegel_bergen") ||
            ia.choices.find((c) => !c.requiresSipsOrJoker) ||
            ia.choices[0];
          for (const p of players) {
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
      assert.equal(finRes.json.room.gameState.finale.endingId, "fluch_gebrochen");
      assert.equal(finRes.json.room.gameState.finale.escapeReport.escapedNames.length, 4);
    }

    // 3. Etappe 3: Sprechphase `discuss` (Express Kapitel 2) — blockt Wahl mit 409,
    //    Host /next öffnet Wahl, und group_reconstruction-Fragmente bleiben strikt privat.
    {
      const { code, players } = await createRoomWithPlayers(srv.call, "murder_express_v3", 4, reg.token);
      // Ein Direktstart in Kapitel 2 (ohne Carryover) ist gesperrt: Start landet immer in Kapitel 1.
      const kickoff = await srv.call("POST", `/game-rooms/${code}/start`, {
        playerToken: players[0].token,
        gameSetupData: { gameId: "murder_express_v3", campaignMode: true, chapterNumber: 2 },
      });
      assert.equal(kickoff.status, 200);
      assert.equal(kickoff.json.room.campaign.chapterNumber, 1, "Kapitel 2 nur über die Kampagne");

      const break1 = await playCurrentChapterToBreakOrFinale(srv.call, code, players);
      assert.equal(break1.status, "chapter_break");
      const started = await srv.call("POST", `/game-rooms/${code}/action`, {
        playerToken: players[0].token,
        actionType: "continue_campaign",
        payload: {},
      });
      assert.equal(started.status, 200);
      assert.equal(started.json.room.campaign.chapterNumber, 2);
      assert.equal(started.json.room.gameState.phase.kind, "discuss", "R1 startet in der Sprechphase discuss");
      assert.equal(started.json.room.gameState.graphPublic.discuss.kind, "table_negotiation");

      // Während discuss sind choice & vote strikt gesperrt (409 PHASE_CLOSED)
      const blockedChoice = await srv.call("POST", `/game-rooms/${code}/action`, {
        playerToken: players[0].token,
        actionType: "choice",
        payload: { choiceId: "plan_machen" },
      });
      assert.equal(blockedChoice.status, 409);
      assert.equal(blockedChoice.json.error, "Diese Phase ist vorbei.");

      // Nicht-Host darf discuss nicht abkürzen
      const guestNext = await srv.call("POST", `/game-rooms/${code}/next`, {
        playerToken: players[1].token,
        expectedRevision: started.json.room.revision,
      });
      assert.equal(guestNext.status, 403);

      // Host schaltet discuss -> choice frei
      const opened = await srv.call("POST", `/game-rooms/${code}/next`, {
        playerToken: players[0].token,
        expectedRevision: started.json.room.revision,
      });
      assert.equal(opened.status, 200);
      assert.equal(opened.json.room.gameState.phase.kind, "choice");

      // Bis Runde 4 (group_reconstruction) durchspielen und Fragment-Geheimhaltung prüfen
      for (let round = 1; round <= 4; round++) {
        let stateRes = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
        let room = stateRes.json.room;
        if (round === 4) {
          assert.equal(room.gameState.phase.kind, "discuss");
          assert.equal(room.gameState.graphPublic.discuss.kind, "group_reconstruction");
          const pubJson = JSON.stringify(room.gameState.graphPublic);
          const fragments = [];
          for (const p of players) {
            const pv = await srv.call("GET", `/game-rooms/${code}?playerToken=${p.token}`);
            const frag = pv.json.room.gameState.graphPrivate.discussFragment;
            assert.ok(typeof frag === "string" && frag.length > 10, "Jeder Spieler erhält sein privates Fragment");
            assert.ok(!pubJson.includes(frag), "Privates Fragment darf nie in graphPublic auftauchen");
            fragments.push(frag);
          }
          assert.equal(new Set(fragments).size, 4, "Alle 4 Spieler erhalten distinkte private Fragmente");
          break;
        }
        if (room.gameState.phase.kind === "discuss") {
          const skip = await srv.call("POST", `/game-rooms/${code}/next`, {
            playerToken: players[0].token,
            expectedRevision: room.revision,
          });
          assert.equal(skip.status, 200);
          stateRes = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
          room = stateRes.json.room;
        }
        const ia = room.gameState.graphPublic.interaction;
        for (let i = 0; i < players.length; i++) {
          const choice = ia.choices[i % ia.choices.length];
          const res = await srv.call("POST", `/game-rooms/${code}/action`, {
            playerToken: players[i].token,
            actionType: "choice",
            payload: { choiceId: choice.id },
          });
          assert.equal(res.status, 200);
        }
        const revState = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
        assert.equal(revState.json.room.gameState.phase.kind, "reveal");
        const adv = await srv.call("POST", `/game-rooms/${code}/next`, {
          playerToken: players[0].token,
          expectedRevision: revState.json.room.revision,
        });
        assert.equal(adv.status, 200);
      }
    }
  } finally {
    await srv.stop();
  }
});
