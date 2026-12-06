const test = require("node:test");
const assert = require("node:assert/strict");
const slf = require("../api/src/games/slfEngine.ts");
const { startTestServer } = require("./helpers/server");

const P = [
  { id: "p1", name: "Anna", points: 0 },
  { id: "p2", name: "Ben", points: 0 },
  { id: "p3", name: "Clara", points: 0 },
  { id: "p4", name: "David", points: 0 },
];

test("SLF Engine: >= 60 vordefinierte Kategorien & Inhaltsfilter für eigene Kategorien", () => {
  assert.ok(
    slf.SLF_PRESET_CATEGORIES.length >= 60,
    `Erwartet >= 60 Preset-Kategorien, hat ${slf.SLF_PRESET_CATEGORIES.length}`
  );
  const ok = slf.validateCustomCategory("  Lieblings-Film  ");
  assert.equal(ok.ok, true);
  assert.equal(ok.value, "Lieblings-Film");

  const tooLong = slf.validateCustomCategory("A".repeat(31));
  assert.equal(tooLong.ok, false);

  const blocked = slf.validateCustomCategory("Beste Sex-Szenen");
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "CATEGORY_BLOCKED");
});

test("SLF Engine: Buchstabenprüfung (Umlaute, ß, Artikel, Groß-/Kleinschreibung)", () => {
  // Umlaute & ß
  assert.equal(slf.matchesLetter("Ägypten", "A").valid, true);
  assert.equal(slf.matchesLetter("Österreich", "O").valid, true);
  assert.equal(slf.matchesLetter("Übersee", "U").valid, true);
  assert.equal(slf.matchesLetter("ß-Test", "S").valid, true);
  assert.equal(slf.matchesLetter("Éclair", "E").valid, true);

  // Artikel ignorieren (nur wenn weiteres Wort folgt)
  assert.equal(slf.matchesLetter("Der Rhein", "R").valid, true);
  assert.equal(slf.matchesLetter("die elbe", "E").valid, true);
  assert.equal(slf.matchesLetter("Das Haus", "H").valid, true);
  assert.equal(slf.matchesLetter("Ein Apfel", "A").valid, true);
  assert.equal(slf.matchesLetter("Dera", "D").valid, true);

  // Leer & falscher Buchstabe automatisch ungültig
  assert.deepEqual(slf.matchesLetter("", "A"), { valid: false, reason: "empty" });
  assert.deepEqual(slf.matchesLetter("   ", "A"), { valid: false, reason: "empty" });
  assert.deepEqual(slf.matchesLetter("Berlin", "A"), { valid: false, reason: "wrong_letter" });

  // Normalisierung für Duplikat-Erkennung
  assert.equal(
    slf.normalizeAnswerForDuplicate("  Der Rhein! "),
    slf.normalizeAnswerForDuplicate("rhein")
  );
  assert.equal(
    slf.normalizeAnswerForDuplicate("Straße"),
    slf.normalizeAnswerForDuplicate("strasse")
  );
});

test("SLF Engine: Buchstabenziehung ohne Wiederholung und unter Ausschlussliste", () => {
  const state = slf.createSlfState();
  slf.updateConfig(state, {
    rounds: 10,
    excludedLetters: ["Q", "X", "Y", "C", "Z", "W"],
  });
  const drawn = new Set();
  for (let i = 0; i < 10; i++) {
    const ch = slf.drawNextLetter(state);
    assert.equal(drawn.has(ch), false, `Buchstabe ${ch} darf nicht doppelt gezogen werden`);
    assert.equal(state.config.excludedLetters.includes(ch), false);
    drawn.add(ch);
  }
});

test("SLF Engine: Mehrheitsregel, Patt (für Schreiber), Nicht-Abstimmende & Punkte (20 / 10 / 5 / 0)", () => {
  const players = P.map((x) => ({ ...x }));
  const state = slf.createSlfState();
  slf.updateConfig(state, { categories: ["Stadt", "Land", "Fluss", "Tier"], rounds: 3 });
  state.round = 1;
  state.letter = "R";

  // Kategorie 0 (Stadt): Anna=Rom (unique 10), Ben=Rostock (Patt 1✓ 1✗ -> gültig 10), Clara=Regensburg (0✓ 2✗ -> ungültig 0), David="" (leer 0)
  // Kategorie 1 (Land): nur Anna=Rumänien gültig -> ALLEIN = 20 Punkte!
  // Kategorie 2 (Fluss): Anna="Der Rhein", Ben="rhein!" (normalisiert doppelt -> je 5 Punkte!), Clara="Ruhr" (unique -> 10!)
  // Kategorie 3 (Tier): niemand stimmt ab -> Nicht-Abstimmende zählen nicht, gültige Antwort zählt (0 >= 0)!
  slf.submitAnswers(state, "p1", { Stadt: "Rom", Land: "Rumänien", Fluss: "Der Rhein", Tier: "Rabe" });
  slf.submitAnswers(state, "p2", { Stadt: "Rostock", Land: "Berlin", Fluss: "rhein!", Tier: "" });
  slf.submitAnswers(state, "p3", { Stadt: "Regensburg", Land: "", Fluss: "Ruhr", Tier: "" });
  slf.submitAnswers(state, "p4", { Stadt: "", Land: "", Fluss: "", Tier: "" });

  // Kategorie 0 abstimmen:
  state.reviewCategoryIndex = 0;
  // Eigene Stimme muss scheitern:
  assert.throws(() => slf.castVote(state, players, "p1", "p1", true), /CANNOT_VOTE_OWN/);
  // Auto-ungültige Antwort (leer) darf nicht abgestimmt werden:
  assert.throws(() => slf.castVote(state, players, "p1", "p4", true), /ENTRY_AUTO_INVALID/);

  // Ben: Patt 1✓ 1✗ -> zugunsten von Ben!
  slf.castVote(state, players, "p1", "p2", true);
  slf.castVote(state, players, "p3", "p2", false);
  // Clara: 0✓ 2✗ -> ungültig!
  slf.castVote(state, players, "p1", "p3", false);
  slf.castVote(state, players, "p2", "p3", false);
  // Anna: nur p2 stimmt ✓, p3 & p4 stimmen nicht ab -> gültig!
  slf.castVote(state, players, "p2", "p1", true);

  const cat0 = slf.evaluateCategory(state, players, 0);
  const byId0 = Object.fromEntries(cat0.map((e) => [e.playerId, e]));
  assert.equal(byId0.p1.valid, true);
  assert.equal(byId0.p1.points, 10);
  assert.equal(byId0.p2.valid, true, "Patt (1✓ vs 1✗) zählt zugunsten des Schreibers");
  assert.equal(byId0.p2.points, 10);
  assert.equal(byId0.p3.valid, false);
  assert.equal(byId0.p3.points, 0);
  assert.equal(byId0.p4.autoValid, false);
  assert.equal(byId0.p4.points, 0);

  // Kategorie 1 (Land): nur Anna hat gültige Antwort -> 20 Punkte!
  const cat1 = slf.evaluateCategory(state, players, 1);
  const byId1 = Object.fromEntries(cat1.map((e) => [e.playerId, e]));
  assert.equal(byId1.p1.points, 20);
  assert.equal(byId1.p1.scoreReason, "alone");
  assert.equal(byId1.p2.autoReason, "wrong_letter");
  assert.equal(byId1.p2.points, 0);

  // Kategorie 2 (Fluss): Anna & Ben doppelt (je 5), Clara einzigartig (10)
  const cat2 = slf.evaluateCategory(state, players, 2);
  const byId2 = Object.fromEntries(cat2.map((e) => [e.playerId, e]));
  assert.equal(byId2.p1.points, 5);
  assert.equal(byId2.p1.scoreReason, "duplicate");
  assert.equal(byId2.p2.points, 5);
  assert.equal(byId2.p2.scoreReason, "duplicate");
  assert.equal(byId2.p3.points, 10);
  assert.equal(byId2.p3.scoreReason, "unique");

  // Kategorie 3 (Tier): 0 Stimmen abgegeben -> Anna allein gültig (20 Punkte)
  const cat3 = slf.evaluateCategory(state, players, 3);
  assert.equal(cat3.find((e) => e.playerId === "p1").points, 20);

  const rec = slf.finalizeRound(state, players);
  assert.equal(rec.roundPoints.p1, 55); // 10 + 20 + 5 + 20
  assert.equal(rec.roundPoints.p2, 15); // 10 + 0 + 5 + 0
  assert.equal(rec.roundPoints.p3, 10); // 0 + 0 + 10 + 0
  assert.equal(rec.roundPoints.p4, 0);
  assert.ok(rec.drinkHook && rec.drinkHook.includes("David"));
});

test("SLF Durable Object: Admin-Rechte, Geheimhaltung vor Stopp, Stopp-Nachlauf, 4xx & komplettes Spiel", async (t) => {
  const server = await startTestServer();
  t.after(() => server.stop());
  const { call, register } = server;

  const hostUser = await register("slf_host");
  const created = await call(
    "POST",
    "/game-rooms",
    { gameId: "stadt_land_fluss", hostName: "Anna" },
    hostUser.token
  );
  assert.equal(created.status, 201);
  const code = created.json.code;
  const host = { id: created.json.hostId, token: created.json.playerToken, name: "Anna" };

  const j2 = await call("POST", `/game-rooms/${code}/join`, { playerName: "Ben" });
  const j3 = await call("POST", `/game-rooms/${code}/join`, { playerName: "Clara" });
  assert.equal(j2.status, 200);
  assert.equal(j3.status, 200);
  const ben = { id: j2.json.playerId, token: j2.json.playerToken, name: "Ben" };
  const clara = { id: j3.json.playerId, token: j3.json.playerToken, name: "Clara" };
  const all = [host, ben, clara];

  await t.test("Nur Admin darf konfigurieren und starten; Spieler dürfen Kategorien vorschlagen", async () => {
    const nonHostConfig = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: ben.token,
      actionType: "slf_config",
      payload: { rounds: 3 },
    });
    assert.equal(nonHostConfig.status, 403);

    const nonHostStart = await call("POST", `/game-rooms/${code}/start`, {
      playerToken: ben.token,
    });
    assert.equal(nonHostStart.status, 403);

    // Unbekannte Aktion liefert 400 (nicht 500)
    const unknownAct = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: host.token,
      actionType: "totally_invalid_action",
      payload: {},
    });
    assert.equal(unknownAct.status, 400);

    // Ben schlägt eigene Kategorie vor; geblockte Kategorie wird mit 400 abgewiesen
    const badSug = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: ben.token,
      actionType: "slf_suggest_category",
      payload: { category: "Beste Drogen" },
    });
    assert.equal(badSug.status, 400);

    const sug = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: ben.token,
      actionType: "slf_suggest_category",
      payload: { category: "Lieblings-Snack" },
    });
    assert.equal(sug.status, 200);
    const sugId = sug.json.room.gameState.slfPublic.suggestions[0].id;

    // Nicht-Host darf Vorschlag nicht übernehmen
    const badAccept = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: clara.token,
      actionType: "slf_accept_suggestion",
      payload: { suggestionId: sugId },
    });
    assert.equal(badAccept.status, 403);

    // Host übernimmt Vorschlag und stellt 3 Runden / 4 Kategorien / 60s ein
    const acc = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: host.token,
      actionType: "slf_accept_suggestion",
      payload: { suggestionId: sugId },
    });
    assert.equal(acc.status, 200);
    assert.ok(acc.json.room.gameState.slfPublic.config.categories.includes("Lieblings-Snack"));

    const cfg = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: host.token,
      actionType: "slf_config",
      payload: {
        categories: ["Stadt", "Land", "Fluss", "Lieblings-Snack"],
        rounds: 3,
        roundSeconds: 60,
        reviewSeconds: 45,
        drinkHooksEnabled: true,
      },
    });
    assert.equal(cfg.status, 200);
    assert.equal(cfg.json.room.gameState.slfPublic.config.rounds, 3);
  });

  await t.test("Geheimhaltung vor Stopp, Stopp-Regel und 10s-Nachlauf", async () => {
    const started = await call("POST", `/game-rooms/${code}/start`, { playerToken: host.token });
    assert.equal(started.status, 200);
    assert.equal(started.json.room.gameState.phase.kind, "countdown");
    // Im Countdown verrät weder `letter` noch `usedLetters` den neuen Buchstaben.
    assert.equal(started.json.room.gameState.slfPublic.letter, null);
    assert.deepEqual(started.json.room.gameState.slfPublic.usedLetters, []);

    // Host überspringt 3s-Countdown in writing
    const writing = await call("POST", `/game-rooms/${code}/next`, { playerToken: host.token });
    assert.equal(writing.status, 200);
    assert.equal(writing.json.room.gameState.phase.kind, "writing");
    const letter = writing.json.room.gameState.slfPublic.letter;
    assert.ok(/^[A-Z]$/.test(letter));
    assert.deepEqual(writing.json.room.gameState.slfPublic.usedLetters, [letter]);

    // Anna speichert erst 2 Felder -> Stopp muss mit 400 scheitern
    const partial = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: host.token,
      actionType: "slf_submit",
      payload: { answers: { Stadt: `${letter}stadt`, Land: `${letter}land` } },
    });
    assert.equal(partial.status, 200);

    const earlyStop = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: host.token,
      actionType: "slf_stop",
      payload: {},
    });
    assert.equal(earlyStop.status, 400);

    // WICHTIG: Ben darf Annas Antworten vor dem Stopp NICHT sehen!
    const benView = await call("GET", `/game-rooms/${code}?playerToken=${ben.token}`);
    const serialized = JSON.stringify(benView.json.room);
    assert.equal(serialized.includes(`${letter}stadt`), false, "Fremde Antworten dürfen vor Stopp nicht leaken!");
    assert.equal(serialized.includes(`${letter}land`), false);
    assert.equal(benView.json.room.gameState.slfPublic.reviewEntries, null);

    // Anna füllt alle 4 Felder und drückt Stopp! -> Nachlauf (grace, <= 10s)
    const stopped = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: host.token,
      actionType: "slf_stop",
      payload: {
        answers: {
          Stadt: `${letter}stadt`,
          Land: `${letter}land`,
          Fluss: `${letter}fluss`,
          "Lieblings-Snack": `${letter}snack`,
        },
      },
    });
    assert.equal(stopped.status, 200);
    assert.equal(stopped.json.room.gameState.phase.kind, "grace");
    assert.ok(stopped.json.room.gameState.phase.seconds <= 10);
    assert.equal(stopped.json.room.gameState.slfPublic.stoppedByName, "Anna");

    // Zweites Stopp während Nachlauf -> 409
    const dupStop = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: ben.token,
      actionType: "slf_stop",
      payload: {
        answers: {
          Stadt: `${letter}stadt`,
          Land: `${letter}berg`,
          Fluss: `${letter}bach`,
          "Lieblings-Snack": `${letter}chips`,
        },
      },
    });
    assert.equal(dupStop.status, 409);

    // Auch während grace bleiben Annas Antworten geheim, Ben darf aber noch abgeben!
    const benSubmit = await call("POST", `/game-rooms/${code}/action`, {
      playerToken: ben.token,
      actionType: "slf_submit",
      payload: {
        answers: {
          Stadt: `${letter}stadt`,
          Land: `${letter}berg`,
          Fluss: "",
          "Lieblings-Snack": `${letter}chips`,
        },
      },
    });
    assert.equal(benSubmit.status, 200);
    assert.equal(
      JSON.stringify(benSubmit.json.room).includes(`${letter}fluss`),
      false,
      "Auch im Nachlauf bleiben fremde Antworten geheim"
    );
  });

  await t.test("Prüfen (Abstimmen) -> Rundenübersicht -> 3 Runden bis Finale & XP-Claim", async () => {
    for (let r = 1; r <= 3; r++) {
      let stateRes = await call("GET", `/game-rooms/${code}?playerToken=${host.token}`);
      let phaseKind = stateRes.json.room.gameState.phase?.kind;

      if (phaseKind === "countdown") {
        stateRes = await call("POST", `/game-rooms/${code}/next`, { playerToken: host.token });
        phaseKind = stateRes.json.room.gameState.phase?.kind;
      }

      if (phaseKind === "writing") {
        const letter = stateRes.json.room.gameState.slfPublic.letter;
        await call("POST", `/game-rooms/${code}/action`, {
          playerToken: host.token,
          actionType: "slf_stop",
          payload: {
            answers: {
              Stadt: `${letter}hausen`,
              Land: `${letter}reich`,
              Fluss: `${letter}strom`,
              "Lieblings-Snack": `${letter}keks`,
            },
          },
        });
        await call("POST", `/game-rooms/${code}/action`, {
          playerToken: clara.token,
          actionType: "slf_submit",
          payload: {
            answers: {
              Stadt: `${letter}dorf`,
              Land: "",
              Fluss: `${letter}strom`,
              "Lieblings-Snack": `${letter}keks`,
            },
          },
        });
      }

      // Von grace -> review
      stateRes = await call("POST", `/game-rooms/${code}/next`, { playerToken: host.token });
      assert.equal(stateRes.json.room.gameState.phase.kind, "review");

      // Durch alle 4 Kategorien abstimmen
      for (let catIdx = 0; catIdx < 4; catIdx++) {
        const view = (await call("GET", `/game-rooms/${code}?playerToken=${host.token}`)).json.room;
        if (view.gameState.phase?.kind !== "review") break;
        const entries = view.gameState.slfPublic.reviewEntries || [];
        for (const entry of entries) {
          if (!entry.autoValid) continue;
          for (const voter of all) {
            if (voter.id === entry.playerId) continue;
            await call("POST", `/game-rooms/${code}/action`, {
              playerToken: voter.token,
              actionType: "slf_vote",
              payload: { targetPlayerId: entry.playerId, valid: true },
            });
          }
        }
        // Falls Kategorie noch offen ist (z. B. 0 gültige Einträge), per Host weiter
        const after = (await call("GET", `/game-rooms/${code}?playerToken=${host.token}`)).json.room;
        if (
          after.gameState.phase?.kind === "review" &&
          after.gameState.slfPublic.reviewCategoryIndex === catIdx
        ) {
          await call("POST", `/game-rooms/${code}/next`, { playerToken: host.token });
        }
      }

      // Jetzt in round_summary -> weiter zur nächsten Runde oder Finale
      const sumView = (await call("GET", `/game-rooms/${code}?playerToken=${host.token}`)).json.room;
      assert.equal(sumView.gameState.phase.kind, "round_summary");
      assert.ok(sumView.gameState.slfPublic.lastRoundSummary);

      await call("POST", `/game-rooms/${code}/next`, { playerToken: host.token });
    }

    const finView = (await call("GET", `/game-rooms/${code}?playerToken=${host.token}`)).json.room;
    assert.equal(finView.status, "finale");
    assert.ok(finView.gameState.finale.ranking.length === 3);
    assert.equal(finView.gameState.finale.usedLetters.length, 3);

    // XP-Claim für den eingeloggten Host funktioniert wie bei Stories!
    const claim = await call(
      "POST",
      `/game-rooms/${code}/claim`,
      { playerToken: host.token },
      hostUser.token
    );
    assert.equal(claim.status, 200);
    assert.equal(claim.json.awarded, true);
    assert.ok(claim.json.points > 0);
  });
});

test("SLF Zeitlimit: abgelaufener Nachlauf schaltet automatisch in Prüfphase", async (t) => {
  const server = await startTestServer({ env: { TRINKDUELL_PHASE_SEC: "1" } });
  t.after(() => server.stop());
  const { call } = server;

  const created = await call("POST", "/game-rooms", {
    gameId: "stadt_land_fluss",
    hostName: "Anna",
  });
  const code = created.json.code;
  const hostToken = created.json.playerToken;
  await call("POST", `/game-rooms/${code}/join`, { playerName: "Ben" });

  await call("POST", `/game-rooms/${code}/start`, { playerToken: hostToken });
  // Warten über Countdown (1s) + Writing (1s) -> automatisch in review!
  await new Promise((r) => setTimeout(r, 2600));
  const after = await call("GET", `/game-rooms/${code}?playerToken=${hostToken}`);
  assert.ok(
    ["review", "round_summary"].includes(after.json.room.gameState.phase?.kind) ||
      after.json.room.status === "finale",
    `Phase hätte automatisch fortschreiten müssen, war: ${after.json.room.gameState.phase?.kind}`
  );
});
