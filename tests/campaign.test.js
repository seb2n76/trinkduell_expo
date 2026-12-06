const test = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer, executeD1 } = require("./helpers/server");

const UNAMBIGUOUS_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

async function playCurrentChapterToBreakOrFinale(call, code, players) {
  for (let guard = 0; guard < 40; guard++) {
    const stateRes = await call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
    assert.equal(stateRes.status, 200);
    const room = stateRes.json.room;
    if (room.status === "chapter_break" || room.status === "finale") {
      return room;
    }

    const phaseKind = room.gameState.phase?.kind;
    if (phaseKind === "discuss" || phaseKind === "reveal") {
      const adv = await call("POST", `/game-rooms/${code}/next`, {
        playerToken: players[0].token,
        expectedRevision: room.revision,
      });
      assert.equal(adv.status, 200);
      continue;
    }

    const gPub = room.gameState.graphPublic;
    const ia = gPub.interaction;
    const isPlayerVote =
      ia.mode === "suspect_vote" || (ia.mode === "council_vote" && ia.voteTarget === "player");

    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (isPlayerVote) {
        const target = players[(i + 1) % players.length];
        const res = await call("POST", `/game-rooms/${code}/action`, {
          playerToken: p.token,
          actionType: "vote",
          payload: { targetPlayerId: target.id },
        });
        assert.equal(res.status, 200, `Vote fehlgeschlagen: ${JSON.stringify(res.json)}`);
      } else {
        const choice = ia.choices[i % ia.choices.length];
        const res = await call("POST", `/game-rooms/${code}/action`, {
          playerToken: p.token,
          actionType: "choice",
          payload: {
            choiceId: choice.id,
            ...(choice.requiresSipsOrJoker ? { payWith: "alternative" } : {}),
          },
        });
        assert.equal(res.status, 200, `Choice fehlgeschlagen: ${JSON.stringify(res.json)}`);
      }
    }
  }
  throw new Error("Kapitel erreichte weder chapter_break noch finale innerhalb des Guards.");
}

async function createLobby(call, gameId, playerNames, authToken) {
  const created = await call(
    "POST",
    "/game-rooms",
    { gameId, hostName: playerNames[0] },
    authToken
  );
  assert.equal(created.status, 201);
  const code = created.json.code;
  const players = [{ id: created.json.hostId, token: created.json.playerToken, name: playerNames[0] }];
  for (let i = 1; i < playerNames.length; i++) {
    const joined = await call("POST", `/game-rooms/${code}/join`, {
      playerName: playerNames[i],
    });
    assert.equal(joined.status, 200);
    players.push({ id: joined.json.playerId, token: joined.json.playerToken, name: playerNames[i] });
  }
  return { code, players };
}

test("Kampagne Express: Durchlauf Ch1->Pause->Ch2->Pause->Ch3->Finale, Spielerwechsel, Host-Ownership & Rate-Limit", async () => {
  const srv = await startTestServer();
  try {
    const hostA = await srv.register("kampHostA", "kamphosta@example.com", "Geheim123!");
    const foreignUser = await srv.register("kampFremdB", "kampfremdb@example.com", "Geheim123!");

    // 1. Nicht-Express-Stories ignorieren campaignMode=true
    {
      const { code, players } = await createLobby(
        srv.call,
        "court_treason_v3",
        ["H1", "H2", "H3", "H4"],
        hostA.token
      );
      const started = await srv.call("POST", `/game-rooms/${code}/start`, {
        playerToken: players[0].token,
        gameSetupData: { gameId: "court_treason_v3", campaignMode: true },
      });
      assert.equal(started.status, 200);
      assert.equal(started.json.room.campaign.campaignMode, false);
      assert.equal(started.json.room.campaign.totalChapters, 1);
    }

    // 2. Express Kampagne in EINEM Raum komplett Ch1 -> continue -> Ch2 -> continue -> Ch3 -> Finale
    {
      const { code, players } = await createLobby(
        srv.call,
        "murder_express_v3",
        ["Anna", "Ben", "Clara", "David"],
        hostA.token
      );
      const started = await srv.call("POST", `/game-rooms/${code}/start`, {
        playerToken: players[0].token,
        gameSetupData: { gameId: "murder_express_v3", campaignMode: true },
      });
      assert.equal(started.status, 200);
      assert.equal(started.json.room.campaign.campaignMode, true);
      assert.equal(started.json.room.campaign.totalChapters, 3);
      assert.match(started.json.room.campaign.campaignId, UNAMBIGUOUS_RE);

      const break1 = await playCurrentChapterToBreakOrFinale(srv.call, code, players);
      assert.equal(break1.status, "chapter_break");
      assert.equal(break1.campaign.chapterBreak.completedChapter, 1);
      assert.equal(break1.campaign.chapterBreak.nextChapter, 2);
      assert.equal(break1.campaign.chapterBreak.recapLines.length, 3);

      // Direkt weiter zu Kapitel 2 im selben Raum
      const cont2 = await srv.call("POST", `/game-rooms/${code}/action`, {
        playerToken: players[0].token,
        actionType: "continue_campaign",
        payload: {},
      });
      assert.equal(cont2.status, 200);
      assert.equal(cont2.json.room.status, "story_chapter");
      assert.equal(cont2.json.room.campaign.chapterNumber, 2);
      assert.equal(cont2.json.room.gameState.graphPublic.mode, "escape");

      const break2 = await playCurrentChapterToBreakOrFinale(srv.call, code, players);
      assert.equal(break2.status, "chapter_break");
      assert.equal(break2.campaign.chapterBreak.completedChapter, 2);
      assert.equal(break2.campaign.chapterBreak.nextChapter, 3);

      // Direkt weiter zu Kapitel 3 im selben Raum
      const cont3 = await srv.call("POST", `/game-rooms/${code}/action`, {
        playerToken: players[0].token,
        actionType: "continue_campaign",
        payload: {},
      });
      assert.equal(cont3.status, 200);
      assert.equal(cont3.json.room.campaign.chapterNumber, 3);
      assert.equal(cont3.json.room.gameState.graphPublic.mode, "deduction");

      const finaleRoom = await playCurrentChapterToBreakOrFinale(srv.call, code, players);
      assert.equal(finaleRoom.status, "finale");
      assert.ok(finaleRoom.gameState.finale.endingId);
    }

    // 3. Pause, D1-Speicherung, Host-Ownership-Check (403) & Fortsetzen mit Spielerwechsel (5 Spieler)
    {
      const { code, players } = await createLobby(
        srv.call,
        "murder_express_v3",
        ["Alice", "Bob", "Clara", "David", "Eva"],
        hostA.token
      );
      const started = await srv.call("POST", `/game-rooms/${code}/start`, {
        playerToken: players[0].token,
        gameSetupData: { gameId: "murder_express_v3", campaignMode: true },
      });
      assert.equal(started.status, 200);
      const campaignCode = started.json.room.campaign.campaignId;
      assert.match(campaignCode, UNAMBIGUOUS_RE);

      const break1 = await playCurrentChapterToBreakOrFinale(srv.call, code, players);
      assert.equal(break1.status, "chapter_break");

      // Host pausiert und schließt den Live-Raum
      const paused = await srv.call("POST", `/game-rooms/${code}/action`, {
        playerToken: players[0].token,
        actionType: "pause_campaign",
        payload: {},
      });
      assert.equal(paused.status, 200);
      assert.equal(paused.json.roomClosed, true);
      assert.equal(paused.json.campaignId, campaignCode);

      // Alter Raum ist sauber geschlossen (404)
      const oldState = await srv.call("GET", `/game-rooms/${code}?playerToken=${players[0].token}`);
      assert.equal(oldState.status, 404);

      // Eigene Kampagnen-Liste des Hosts enthält den gespeicherten Stand
      const mine = await srv.call("GET", "/game-rooms/campaigns/mine", undefined, hostA.token);
      assert.equal(mine.status, 200);
      assert.ok(mine.json.campaigns.some((c) => c.campaignId === campaignCode && c.status === "paused"));

      // Sicherheit: Fremder eingeloggter Nutzer bekommt 403 (kein Daten-Leak)
      const foreignTry = await srv.call(
        "POST",
        "/game-rooms/resume-campaign",
        { campaignCode, hostName: "Eindringling" },
        foreignUser.token
      );
      assert.equal(foreignTry.status, 403);
      assert.equal(foreignTry.json.room, undefined);

      // Sicherheit: Anonymer Nutzer ohne Host-JWT bekommt ebenfalls 403
      const anonTry = await srv.call("POST", "/game-rooms/resume-campaign", {
        campaignCode,
        hostName: "Gast",
      });
      assert.equal(anonTry.status, 403);

      // Ursprünglicher Host setzt Kampagne in frischem Raum fort
      const resumed = await srv.call(
        "POST",
        "/game-rooms/resume-campaign",
        { campaignCode, hostName: "Alice" },
        hostA.token
      );
      assert.equal(resumed.status, 201);
      const freshCode = resumed.json.code;
      assert.notEqual(freshCode, code);
      assert.equal(resumed.json.room.status, "lobby");
      assert.equal(resumed.json.room.campaign.resumedCampaign.nextChapter, 2);
      assert.equal(resumed.json.room.campaign.resumedCampaign.savedSlots.length, 5);

      // Spielerwechsel am 2. Abend: Eva fehlt, dafür tritt Frank neu bei!
      const newPlayers = [
        { id: resumed.json.hostId, token: resumed.json.playerToken, name: "Alice" },
      ];
      for (const name of ["Bob", "Clara", "David", "Frank"]) {
        const joined = await srv.call("POST", `/game-rooms/${freshCode}/join`, {
          playerName: name,
        });
        assert.equal(joined.status, 200);
        newPlayers.push({ id: joined.json.playerId, token: joined.json.playerToken, name });
      }

      // Host weist Frank explizit Evas Slot (Index 4) zu
      const frank = newPlayers[4];
      const slotRes = await srv.call("POST", `/game-rooms/${freshCode}/action`, {
        playerToken: newPlayers[0].token,
        actionType: "assign_slot",
        payload: { targetPlayerId: frank.id, slot: 4 },
      });
      assert.equal(slotRes.status, 200);
      assert.equal(slotRes.json.room.campaign.resumedCampaign.slotAssignments[frank.id], 4);

      // Kapitel 2 starten & komplett bis Pause nach Kapitel 2 spielen
      const startCh2 = await srv.call("POST", `/game-rooms/${freshCode}/start`, {
        playerToken: newPlayers[0].token,
        gameSetupData: {},
      });
      assert.equal(startCh2.status, 200);
      assert.equal(startCh2.json.room.campaign.chapterNumber, 2);
      assert.equal(startCh2.json.room.gameState.graphPublic.mode, "escape");

      const break2 = await playCurrentChapterToBreakOrFinale(srv.call, freshCode, newPlayers);
      assert.equal(break2.status, "chapter_break");
      assert.equal(break2.campaign.chapterBreak.completedChapter, 2);
      assert.equal(break2.campaign.chapterBreak.nextChapter, 3);
    }

    // 4. Rate-Limiting auf falsche Kampagnen-Codes (20 Fehlversuche -> 429)
    {
      let got429 = false;
      for (let i = 0; i < 22; i++) {
        const r = await srv.call("POST", "/game-rooms/resume-campaign", {
          campaignCode: "ZZZZZZ",
          hostName: "BruteForce",
        });
        if (r.status === 429) {
          got429 = true;
          break;
        }
        assert.equal(r.status, 404);
      }
      assert.equal(got429, true, "Wiederholte falsche Kampagnen-Codes müssen per Rate-Limit 429 gebremst werden");
    }

    // 5. Abgelaufene Kampagnen werden nicht mehr ausgeliefert
    {
      const pastTs = Date.now() - 10_000;
      executeD1(
        srv.persistDir,
        `INSERT INTO story_campaigns (campaign_id, game_id, current_chapter, total_chapters, status, host_user_id, host_name, player_count, players_json, carryover_json, recap_json, last_room_code, created_at, updated_at, expires_at)
         VALUES ('EXP234', 'murder_express_v3', 2, 3, 'paused', NULL, 'Alt', 4, '[]', '{}', '[]', NULL, ${pastTs}, ${pastTs}, ${pastTs})`
      );
      // Rate-Limit-Zeile fuer lokalen Test leeren, damit wir explizit 404 (abgelaufen) pruefen koennen
      executeD1(srv.persistDir, `DELETE FROM rate_hits`);
      const expiredRes = await srv.call("POST", "/game-rooms/resume-campaign", {
        campaignCode: "EXP234",
        hostName: "Gast",
      });
      assert.equal(expiredRes.status, 404);
    }
  } finally {
    await srv.stop();
  }
});
