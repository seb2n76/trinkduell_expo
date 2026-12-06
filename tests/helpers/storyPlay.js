const assert = require("node:assert/strict");

/**
 * Spielt das laufende Story-Kapitel per API durch, bis der Raum in
 * `chapter_break` oder `finale` steht (Host ueberspringt discuss/reveal).
 */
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

module.exports = { playCurrentChapterToBreakOrFinale };
