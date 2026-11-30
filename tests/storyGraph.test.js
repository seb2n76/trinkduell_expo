const test = require("node:test");
const assert = require("node:assert/strict");
const graph = require("../api/src/games/storyGraph.ts");

/**
 * Regeln der Story-Engine v3 (Erzählgraph), direkt am Modul geprüft.
 *
 * Getestet wird gegen einen Mini-Graphen mit Kurztexten — die Textlängen
 * prüft der Validator dabei nur als Warnung. Das echte Content-Pack bekommt
 * in Phase 2 einen eigenen Test mit `strictText: true`.
 */

const AB = [
  { id: "a", label: "Option A" },
  { id: "b", label: "Option B" },
];

function hook(type, extra = {}) {
  return { type, publicInstruction: "Alle stoßen an.", sips: 1, jokerAllowed: true, ...extra };
}

function branch(id, trigger, nextNodeId, stateChanges) {
  const b = { id, trigger, resolutionText: `Folge von ${id}.`, nextNodeId };
  if (stateChanges) b.stateChanges = stateChanges;
  return b;
}

function miniGraph() {
  const nodes = {};
  const add = (n) => {
    nodes[n.id] = {
      privateInsights: [],
      title: `Titel ${n.id}`,
      publicNarrative: `Szene ${n.id}: {{player:1|Jemand}} schaut aus dem Fenster.`,
      act: graph.actOfRound(n.round),
      ...n,
    };
  };

  add({
    id: "n1",
    round: 1,
    drinkingHook: hook("alibi_toast"),
    interaction: { mode: "majority_branch", deadlineSec: 60, discussionPrompt: "Was tut ihr?", choices: AB },
    branches: [
      branch("n1_a", { type: "choice_majority", choiceId: "a" }, "n2a", { hinweiseDelta: 1, setFlags: ["searched"] }),
      branch("n1_b", { type: "choice_majority", choiceId: "b" }, "n2b", { panikDelta: -5 }),
      branch("n1_fb", { type: "fallback" }, "n2b", { panikDelta: 10 }),
    ],
  });

  for (const id of ["n2a", "n2b"]) {
    add({
      id,
      round: 2,
      privateInsights: id === "n2a" ? [{ forRole: "murderer", secretText: "Du weißt, wo der Schlüssel liegt." }] : [],
      drinkingHook:
        id === "n2a"
          ? hook("nerve_check", { reward: { secretText: "Ein blutiger Schlüssel.", grantFlag: "has_bloody_key" } })
          : hook("alibi_toast"),
      interaction: {
        mode: "role_sabotage_check",
        deadlineSec: 60,
        discussionPrompt: "Welches Abteil?",
        choices: [
          { id: "x", label: "Durchsuchen" },
          { id: "y", label: "Warten" },
          { id: "sabotage", label: "Spur verwischen", onlyForRole: "murderer", coverAs: "x" },
          { id: "bold", label: "Mutig vorgehen", requiresSipsOrJoker: 2 },
        ],
      },
      branches: [
        branch(`${id}_sab`, { type: "choice_selected_by_any", choiceId: "sabotage" }, "n3", {
          panikDelta: 20,
          setFlags: ["sabotaged"],
        }),
        branch(`${id}_x`, { type: "choice_majority", choiceId: "x" }, "n3", { hinweiseDelta: 1 }),
        branch(`${id}_fb`, { type: "fallback" }, "n3"),
      ],
    });
  }

  add({
    id: "n3",
    round: 3,
    drinkingHook: hook("interrogation_bailout", {
      publicInstruction: "{{hookTarget}} packt aus oder trinkt.",
      onComplete: { misstrauenDelta: 10 },
    }),
    interaction: { mode: "suspect_vote", deadlineSec: 60, discussionPrompt: "Wen verdächtigt ihr?", choices: [] },
    branches: [
      branch("n3_caught", { type: "suspect_has_allegiance", allegiance: "traitor" }, "n4", {
        hinweiseDelta: 1,
        setFlags: ["caught_early"],
      }),
      branch("n3_fb", { type: "fallback" }, "n4", {
        misstrauenDelta: 20,
        grantPlayerFlags: [{ to: "suspect", flag: "wrongly_accused" }],
        rememberEvent: { kind: "accused", text: "{{suspect|Niemand}} wurde verdächtigt." },
      }),
    ],
  });

  add({
    id: "n4",
    round: 4,
    drinkingHook: hook("secret_pact", {
      publicInstruction: "Zwei von euch haben eine geheime Anweisung.",
      privateInstruction: "Stoß unauffällig mit {{pactPartner}} an.",
      onComplete: { grantPlayerFlags: [{ to: "hookTargets", flag: "pact_protected" }] },
    }),
    interaction: { mode: "majority_branch", deadlineSec: 60, discussionPrompt: "Weiter?", choices: AB },
    branches: [
      branch("n4_a", { type: "choice_majority", choiceId: "a" }, "n5", { panikDelta: 20 }),
      branch("n4_b", { type: "choice_threshold", choiceId: "b", minShare: 0.5 }, "n5"),
      branch("n4_fb", { type: "fallback" }, "n5"),
    ],
  });

  for (let r = 5; r <= 9; r++) {
    add({
      id: `n${r}`,
      round: r,
      privateInsights: r === 5 ? [{ requiresFlag: "has_bloody_key", secretText: "Der Schlüssel passt zu Abteil 7." }] : [],
      drinkingHook: hook("alibi_toast"),
      interaction: { mode: "majority_branch", deadlineSec: 60, discussionPrompt: "Weiter?", choices: AB },
      branches: [
        branch(`n${r}_a`, { type: "choice_majority", choiceId: "a" }, `n${r + 1}`, { panikDelta: 20, hinweiseDelta: 1 }),
        branch(`n${r}_fb`, { type: "fallback" }, `n${r + 1}`),
      ],
    });
  }

  add({
    id: "n10",
    round: 10,
    drinkingHook: hook("alibi_toast"),
    interaction: { mode: "suspect_vote", deadlineSec: 90, discussionPrompt: "Die Anklage.", choices: [] },
    branches: [branch("n10_fb", { type: "fallback" }, graph.END_NODE)],
  });

  return {
    id: "mini",
    format: "graph",
    title: "Mini-Express",
    minPlayers: 4,
    maxPlayers: 8,
    jokersPerPlayer: 2,
    startNodeId: "n1",
    roles: [
      { id: "murderer", name: "Mörder", allegiance: "traitor", secretPrompt: "Du warst es." },
      { id: "detective", name: "Detektiv", allegiance: "town", secretPrompt: "Finde den Täter." },
      { id: "doctor", name: "Leibarzt", allegiance: "town", minPlayers: 5, secretPrompt: "Untersuche die Leiche." },
      {
        id: "accomplice",
        name: "Komplize",
        allegiance: "traitor",
        minPlayers: 6,
        secretPrompt: "Du deckst {{rolePlayer:murderer|den Mörder}}.",
      },
      { id: "passenger", name: "Passagier", allegiance: "town", filler: true, secretPrompt: "Du reist mit." },
    ],
    nodes,
    endings: [
      {
        id: "caught",
        title: "Gefasst",
        winnerTeam: "Passagiere",
        winnerAllegiance: "town",
        conditions: [{ suspectAllegiance: "traitor" }],
        summary: "{{condemned}} war es.",
        penalties: [{ who: "allegiance:traitor", sips: 3, reason: "Erwischt" }],
        rewards: [{ who: "winners", points: 50 }],
      },
      {
        id: "chaos",
        title: "Chaos",
        winnerTeam: "Mörder",
        winnerAllegiance: "traitor",
        conditions: [{ var: "panik", atLeast: 80 }],
        summary: "Panik regiert.",
      },
      { id: "escaped", title: "Entkommen", winnerTeam: "Mörder", winnerAllegiance: "traitor", summary: "{{traitor}} entkommt." },
    ],
  };
}

function setup(n = 6, mutate) {
  const story = miniGraph();
  if (mutate) mutate(story);
  const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Spieler${i}`, points: 0, sipsTaken: 0 }));
  const { assignments, seatOrder } = graph.assignGraphRoles(story, players);
  for (const a of assignments) {
    Object.assign(players.find((p) => p.id === a.playerId), {
      roleId: a.roleId,
      role: a.role,
      allegiance: a.allegiance,
      secretPrompt: a.secretPrompt,
    });
  }
  const gs = graph.createGraphState(story, players, seatOrder);
  const murderer = players.find((p) => p.roleId === "murderer");
  const innocents = players.filter((p) => p.allegiance !== "traitor");
  return { story, players, gs, murderer, innocents };
}

function choose(ctx, playerList, choiceId, payWith) {
  for (const p of playerList) graph.submitChoice(ctx.story, ctx.gs, ctx.players, p.id, { choiceId, payWith });
}

function accuse(ctx, playerList, target) {
  for (const p of playerList) graph.submitChoice(ctx.story, ctx.gs, ctx.players, p.id, { targetPlayerId: target.id });
}

function step(ctx) {
  const res = graph.resolveNode(ctx.story, ctx.gs, ctx.players);
  graph.advanceGraph(ctx.story, ctx.gs, ctx.players);
  return res;
}

function errorsOf(mutate) {
  const story = miniGraph();
  mutate(story);
  return graph.validateGraph(story).errors.join("\n");
}

// ─── Validator ───────────────────────────────────────────────────────────────

test("Validator: der Mini-Graph ist strukturell gültig, Kurztexte sind nur Warnungen", () => {
  const story = miniGraph();
  const lax = graph.validateGraph(story);
  assert.deepEqual(lax.errors, [], lax.errors.join("\n"));
  assert.ok(lax.warnings.some((w) => w.includes("publicNarrative")), "Kurze Szenentexte werden angemahnt");

  const strict = graph.validateGraph(story, { strictText: true });
  assert.equal(strict.ok, false, "Mit strictText sind zu kurze Texte Fehler");
});

test("Validator: Kausalkette — tote Verweise, Rundensprünge und vorzeitiges Ende werden abgelehnt", () => {
  assert.match(errorsOf((s) => (s.nodes.n1.branches[0].nextNodeId = "gibts_nicht")), /existiert nicht/);
  assert.match(errorsOf((s) => (s.nodes.n1.branches[0].nextNodeId = "n3")), /springt von Runde 1 nach Runde 3/);
  assert.match(errorsOf((s) => (s.nodes.n5.branches[0].nextNodeId = graph.END_NODE)), /darf kein Ast das Spiel beenden/);
  assert.match(errorsOf((s) => (s.nodes.n10.branches[0].nextNodeId = "n1")), /muss auf EVALUATE_ENDING zeigen/);
  assert.match(errorsOf((s) => (s.nodes.n4.act = 1)), /gehört zu Akt 2/);
  assert.match(
    errorsOf((s) => {
      s.nodes.n2b.branches.forEach((b) => (b.nextNodeId = "n3"));
      s.nodes.n1.branches.forEach((b) => (b.nextNodeId = "n2a"));
    }),
    /n2b: vom Start aus nicht erreichbar/
  );
});

test("Validator: jede Runde braucht einen Fallback als letzten Ast", () => {
  assert.match(errorsOf((s) => s.nodes.n1.branches.pop()), /letzte Ast muss `fallback` sein/);
  assert.match(
    errorsOf((s) => s.nodes.n1.branches.unshift(branch("früh", { type: "fallback" }, "n2a"))),
    /`fallback` muss der letzte Ast sein/
  );
});

test("Validator: Effekte über dem Rundenbudget sind Fehler", () => {
  assert.match(errorsOf((s) => (s.nodes.n1.branches[0].stateChanges.hinweiseDelta = 2)), /hinweiseDelta` = 2/);
  assert.match(errorsOf((s) => (s.nodes.n1.branches[1].stateChanges.panikDelta = 25)), /panikDelta` = 25/);
  assert.match(errorsOf((s) => (s.nodes.n1.branches[1].stateChanges.panikDelta = -20)), /panikDelta` = -20/);
  assert.match(errorsOf((s) => (s.nodes.n1.branches[1].stateChanges.panikDelt = 5)), /unbekanntes Feld `panikDelt`/);
});

test("Validator: Geheimnisse dürfen nicht in öffentliche Texte und Auszählungen", () => {
  assert.match(
    errorsOf((s) => (s.nodes.n1.publicNarrative = "{{rolePlayer:murderer}} steht am Fenster.")),
    /privaten Platzhalter/
  );
  assert.match(errorsOf((s) => delete s.nodes.n2a.interaction.choices[2].coverAs), /braucht `coverAs`/);
  assert.match(
    errorsOf((s) => (s.nodes.n4.drinkingHook.publicInstruction = "{{hookTarget}} und jemand.")),
    /darf die Partner nicht nennen/
  );
  assert.match(errorsOf((s) => (s.nodes.n2a.privateInsights[0].forRole = "butler")), /unbekannte Rolle `butler`/);
  assert.match(errorsOf((s) => (s.nodes.n5.privateInsights[0].requiresFlag = "has_bloddy_key")), /wird nirgends gesetzt/);
});

test("Validator: Enden brauchen ein bedingungsloses Auffang-Ende", () => {
  assert.match(
    errorsOf((s) => (s.endings[2].conditions = [{ var: "panik", atMost: 10 }])),
    /letzte Ende darf keine Bedingungen haben/
  );
});

// ─── Rollen ──────────────────────────────────────────────────────────────────

test("Rollen: Mörder immer dabei, Zusatzrollen erst ab ihrer Spielerzahl", () => {
  for (let i = 0; i < 20; i++) {
    const four = setup(4);
    assert.equal(four.players.filter((p) => p.roleId === "murderer").length, 1);
    assert.ok(!four.players.some((p) => p.roleId === "doctor"), "Leibarzt erst ab 5");
    assert.ok(four.players.every((p) => p.roleId), "Jeder hat eine Rolle");
  }
  const six = setup(6);
  assert.ok(six.players.some((p) => p.roleId === "doctor"));
  const komplize = six.players.find((p) => p.roleId === "accomplice");
  assert.ok(komplize.secretPrompt.includes(six.murderer.name), "Der Komplize kennt den Mörder");
});

// ─── Aggregation ─────────────────────────────────────────────────────────────

test("Aggregation: sechs gleiche Stimmen ergeben EIN Effekt-Paket, nicht sechs", () => {
  const ctx = setup(6);
  choose(ctx, ctx.players, "a");
  const res = step(ctx);
  assert.equal(res.branchId, "n1_a");
  assert.equal(ctx.gs.variables.hinweise, 1, "+1 Hinweis, egal wie viele zustimmen");
  assert.equal(ctx.gs.nodeId, "n2a", "Die Wahl führt kausal in den passenden Folgeknoten");
  assert.ok(ctx.gs.flags.includes("searched"));
});

test("Aggregation: Gleichstand und Schweigen landen im Fallback", () => {
  const tie = setup(6);
  choose(tie, tie.players.slice(0, 3), "a");
  choose(tie, tie.players.slice(3), "b");
  assert.equal(step(tie).branchId, "n1_fb");
  assert.equal(tie.gs.variables.panik, 10);

  const silent = setup(6);
  assert.equal(step(silent).branchId, "n1_fb", "Fristablauf ohne Stimmen");
});

test("Sabotage schlägt die Mehrheit — und versteckt sich in der Auszählung", () => {
  const ctx = setup(6);
  choose(ctx, ctx.players, "a");
  step(ctx);
  assert.equal(ctx.gs.nodeId, "n2a");

  const others = ctx.players.filter((p) => p.id !== ctx.murderer.id);
  for (const p of others) {
    assert.throws(
      () => graph.submitChoice(ctx.story, ctx.gs, ctx.players, p.id, { choiceId: "sabotage" }),
      /UNKNOWN_CHOICE/,
      "Wer nicht Mörder ist, kennt die Sabotage nicht einmal"
    );
  }
  choose(ctx, others, "x");
  choose(ctx, [ctx.murderer], "sabotage");

  const res = step(ctx);
  assert.equal(res.branchId, "n2a_sab");
  assert.deepEqual(res.tally, { x: 6 }, "Öffentlich sieht es aus wie sechs Stimmen für x");
  const pub = graph.publicNodeState(ctx.gs);
  assert.ok(!JSON.stringify(pub).includes("sabotage"), "Kein Wort von Sabotage in der öffentlichen Sicht");
});

test("Schwellenwert-Trigger: choice_threshold greift ab dem Anteil", () => {
  const ctx = setup(4);
  // n1 -> n2b -> n3 -> n4
  choose(ctx, ctx.players, "b");
  step(ctx);
  step(ctx);
  step(ctx);
  assert.equal(ctx.gs.nodeId, "n4");
  choose(ctx, ctx.players.slice(0, 2), "a");
  choose(ctx, ctx.players.slice(2), "b");
  assert.equal(step(ctx).branchId, "n4_b", "2 von 4 für b erreicht minShare 0.5, obwohl keine Mehrheit");
});

// ─── Verdacht ────────────────────────────────────────────────────────────────

test("Verdächtigung: der Ast folgt der echten Gesinnung der verdächtigten Person", () => {
  const ctx = setup(5);
  choose(ctx, ctx.players, "b");
  step(ctx);
  step(ctx);
  assert.equal(ctx.gs.nodeId, "n3");
  accuse(ctx, ctx.players, ctx.murderer);
  const res = step(ctx);
  assert.equal(res.branchId, "n3_caught");
  assert.equal(res.suspectId, ctx.murderer.id);

  const wrong = setup(5);
  choose(wrong, wrong.players, "b");
  step(wrong);
  step(wrong);
  const opfer = wrong.innocents[0];
  accuse(wrong, wrong.players, opfer);
  const res2 = step(wrong);
  assert.equal(res2.branchId, "n3_fb");
  assert.ok(wrong.gs.playerFlags[opfer.id].includes("wrongly_accused"));
  assert.ok(wrong.gs.memory.at(-1).text.includes(opfer.name), "Das Ereignis merkt sich den Namen");
});

// ─── Rundenbudget ────────────────────────────────────────────────────────────

test("Rundenbudget: Ast und Hook zusammen überschreiten das Limit nicht", () => {
  const ctx = setup(5);
  choose(ctx, ctx.players, "b");
  step(ctx);
  step(ctx);
  // n3: Hook-Ziel ist zufällig (noch kein Verdacht) — es bestätigt.
  const target = ctx.gs.hook.targetIds[0];
  graph.confirmHook(ctx.story, ctx.gs, ctx.players, target, { payWith: "sips" });
  accuse(ctx, ctx.players, ctx.innocents[0]);
  step(ctx);
  // Fallback +20 Misstrauen, Hook +10 — gedeckelt auf +20.
  assert.equal(ctx.gs.variables.misstrauen, 20);
});

test("Kein vorzeitiges Ende: Extremwerte beenden das Spiel nie vor Runde 10", () => {
  const ctx = setup(8);
  const rounds = [];
  for (let i = 0; i < 30 && !ctx.gs.ended; i++) {
    rounds.push(ctx.gs.round);
    const node = ctx.story.nodes[ctx.gs.nodeId];
    if (node.interaction.mode === "suspect_vote") accuse(ctx, ctx.players, ctx.innocents[0]);
    else choose(ctx, ctx.players, node.interaction.choices[0].id);
    step(ctx);
  }
  assert.deepEqual(rounds, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "Genau zehn Runden, in Reihenfolge");
  assert.equal(ctx.gs.variables.panik, 100, "Panik am Anschlag — und trotzdem lief es bis Runde 10");
  assert.ok(ctx.gs.variables.hinweise <= 10);
  assert.equal(ctx.gs.history.length, 10);
  assert.equal(ctx.gs.ending.endingId, "chaos");
});

// ─── Enden ───────────────────────────────────────────────────────────────────

function playTo10(ctx, firstChoice = "b") {
  choose(ctx, ctx.players, firstChoice);
  step(ctx);
  while (ctx.gs.round < 10) step(ctx);
}

test("Enden: richtige Anklage in Runde 10 schlägt alles andere", () => {
  const ctx = setup(6);
  playTo10(ctx);
  accuse(ctx, ctx.players, ctx.murderer);
  step(ctx);
  assert.equal(ctx.gs.ended, true);
  assert.equal(ctx.gs.ending.endingId, "caught");
  assert.ok(ctx.gs.ending.summary.includes(ctx.murderer.name));
  assert.ok(ctx.gs.ending.drinkPenalties.some((d) => d.playerName === ctx.murderer.name && d.sips === 3));
  assert.ok(ctx.innocents.every((p) => p.points === 50), "Die Gewinner bekommen Punkte");
});

test("Enden: falsche Anklage bei ruhiger Lage — der Mörder entkommt", () => {
  const ctx = setup(6);
  playTo10(ctx);
  accuse(ctx, ctx.players, ctx.innocents[0]);
  step(ctx);
  assert.equal(ctx.gs.ending.endingId, "escaped");
  assert.throws(() => graph.resolveNode(ctx.story, ctx.gs, ctx.players), /GAME_OVER/);
});

// ─── Geheimwissen & Trinkmechanik ────────────────────────────────────────────

test("Geheimwissen: nach Rolle und nach erkauftem Flag", () => {
  const ctx = setup(6);
  choose(ctx, ctx.players, "a");
  step(ctx);
  assert.equal(ctx.gs.nodeId, "n2a");

  for (const p of ctx.players) {
    const own = graph.privateNodeState(ctx.gs, ctx.players, p.id);
    assert.equal(own.insights.length, p.roleId === "murderer" ? 1 : 0, `${p.roleId} sieht das falsche Wissen`);
    assert.equal(own.secretChoices.length, p.roleId === "murderer" ? 1 : 0);
  }

  // nerve_check: wer trinkt, bekommt den Hinweis SOFORT.
  const mutig = ctx.innocents[0];
  graph.confirmHook(ctx.story, ctx.gs, ctx.players, mutig.id, { payWith: "sips" });
  assert.equal(mutig.sipsTaken, 1);
  assert.ok(graph.privateNodeState(ctx.gs, ctx.players, mutig.id).insights.some((i) => i.kind === "reward"));

  choose(ctx, ctx.players.filter((p) => p !== ctx.murderer), "y");
  choose(ctx, [ctx.murderer], "y");
  step(ctx); // -> n3
  step(ctx); // -> n4
  step(ctx); // -> n5
  assert.equal(ctx.gs.nodeId, "n5");
  for (const p of ctx.players) {
    const n = graph.privateNodeState(ctx.gs, ctx.players, p.id).insights.length;
    assert.equal(n, p.id === mutig.id ? 1 : 0, "Nur wer den Schlüssel hat, sieht das Folgewissen");
  }
});

test("Joker & Schlucke: Bezahlpflicht, Joker-Limit, Joker-Verbot", () => {
  const ctx = setup(4);
  choose(ctx, ctx.players, "a");
  step(ctx);
  const [p0, p1, p2] = ctx.players;

  assert.throws(() => graph.submitChoice(ctx.story, ctx.gs, ctx.players, p0.id, { choiceId: "bold" }), /PAYMENT_REQUIRED/);
  graph.submitChoice(ctx.story, ctx.gs, ctx.players, p0.id, { choiceId: "bold", payWith: "sips" });
  assert.equal(p0.sipsTaken, 2);
  graph.submitChoice(ctx.story, ctx.gs, ctx.players, p1.id, { choiceId: "bold", payWith: "joker" });
  assert.equal(ctx.gs.jokers[p1.id], 1);
  assert.equal(p1.sipsTaken, 0);
  assert.throws(() => graph.submitChoice(ctx.story, ctx.gs, ctx.players, p1.id, { choiceId: "x" }), /ALREADY_CHOSE/);

  // Zweiter und dritter Joker im Hook
  graph.confirmHook(ctx.story, ctx.gs, ctx.players, p1.id, { payWith: "joker" });
  assert.equal(ctx.gs.jokers[p1.id], 0);
  ctx.gs.hook.confirmations = {};
  assert.throws(
    () => graph.confirmHook(ctx.story, ctx.gs, ctx.players, p1.id, { payWith: "joker" }),
    /NO_JOKERS_LEFT/
  );

  const strict = setup(4, (s) => (s.nodes.n1.drinkingHook.jokerAllowed = false));
  assert.throws(
    () => graph.confirmHook(strict.story, strict.gs, strict.players, p2.id, { payWith: "joker" }),
    /JOKER_NOT_ALLOWED/
  );
});

test("Geheimer Pakt: zwei Partner, privat benannt, Schutz nur wenn beide anstoßen", () => {
  const ctx = setup(6);
  choose(ctx, ctx.players, "b");
  step(ctx);
  step(ctx);
  step(ctx);
  assert.equal(ctx.gs.nodeId, "n4");

  const [a, b] = ctx.gs.hook.targetIds;
  assert.equal(ctx.gs.hook.targetIds.length, 2);
  assert.notEqual(a, b);
  const nameB = ctx.players.find((p) => p.id === b).name;
  assert.ok(graph.privateNodeState(ctx.gs, ctx.players, a).hook.privateInstruction.includes(nameB));

  const pub = graph.publicNodeState(ctx.gs);
  assert.deepEqual(pub.drinkingHook.publicTargetIds, [], "Öffentlich unbekannt, wer im Pakt ist");

  const fremd = ctx.players.find((p) => p.id !== a && p.id !== b);
  assert.throws(() => graph.confirmHook(ctx.story, ctx.gs, ctx.players, fremd.id, { payWith: "sips" }), /NOT_HOOK_TARGET/);

  graph.confirmHook(ctx.story, ctx.gs, ctx.players, a, { payWith: "sips" });
  graph.confirmHook(ctx.story, ctx.gs, ctx.players, b, { payWith: "sips" });
  assert.deepEqual(graph.publicNodeState(ctx.gs).drinkingHook.confirmedIds, [], "Auch Bestätigungen bleiben geheim");
  step(ctx);
  assert.ok(ctx.gs.playerFlags[a].includes("pact_protected"));
  assert.ok(ctx.gs.playerFlags[b].includes("pact_protected"));
  assert.ok(!ctx.gs.playerFlags[fremd.id].includes("pact_protected"));
});

// ─── Darstellung & Persistenz ────────────────────────────────────────────────

test("Vier Informationsschichten: Rückblick, Szene, Geheimwissen, Interaktion + Hook", () => {
  const ctx = setup(6);
  const first = graph.publicNodeState(ctx.gs);
  assert.equal(first.previousResolution, null, "Runde 1 hat keinen Rückblick");
  assert.equal(first.round, 1);
  assert.equal(first.totalRounds, 10);
  assert.ok(!first.publicNarrative.includes("{{"), "Platzhalter sind ersetzt");
  assert.ok(first.interaction.choices.length === 2);
  assert.equal(first.drinkingHook.type, "alibi_toast");

  choose(ctx, ctx.players, "a");
  step(ctx);
  const second = graph.publicNodeState(ctx.gs);
  assert.equal(second.previousResolution, "Folge von n1_a.");
  assert.ok(!second.interaction.choices.some((c) => c.id === "sabotage"), "Geheime Wahl nicht öffentlich");
  assert.ok(!JSON.stringify(second).includes("murderer"), "Keine Rollen in der öffentlichen Sicht");
});

test("Der Zustand übersteht JSON-Persistenz mitten im Spiel", () => {
  const ctx = setup(5);
  choose(ctx, ctx.players, "a");
  step(ctx);
  choose(ctx, ctx.players.slice(0, 2), "x");

  ctx.gs = JSON.parse(JSON.stringify(ctx.gs));
  choose(ctx, ctx.players.slice(2).filter((p) => p !== ctx.murderer), "x");
  const res = step(ctx);
  assert.ok(res.branchId === "n2a_x" || res.branchId === "n2a_fb");
  assert.equal(ctx.gs.nodeId, "n3");
});

// ─── v3-Erweiterungen: Fallvarianten, Matrix, Hinweise, Callbacks, 1.4.3 ─────

function richGraph() {
  const s = miniGraph();
  s.caseVariants = [
    {
      id: "var_a",
      title: "Variante A",
      summary: "Gift im Kelch ({{case:weapon}}).",
      publicFields: { weapon: "Blausäure", motiveShort: "Patent" },
      privateFields: { killerBriefing: "Dein Patent stand auf dem Spiel." },
    },
    {
      id: "var_b",
      title: "Variante B",
      summary: "Schlag im Dunkeln ({{case:weapon}}).",
      publicFields: { weapon: "Schürhaken", motiveShort: "Erbe" },
      privateFields: { killerBriefing: "Das Testament war gefälscht." },
    },
  ];
  s.manifestTraits = [
    { key: "sektor", label: "Wagen", values: ["Vorderwagen", "Hinterwagen"] },
    { key: "zustieg", label: "Zustieg", values: ["Wien", "Prag"] },
    { key: "mantel", label: "Mantel", values: ["Wollmantel", "Trenchcoat"] },
  ];
  s.clues = {
    c_wing: { id: "c_wing", title: "Spur Wagen", category: "spur", text: "Kam aus {{case:killer_sektor}}." },
    c_fake: {
      id: "c_fake",
      title: "Gefälschte Spur",
      category: "spur",
      text: "Kam aus {{casePrivate:decoy_sektor}}.",
      isFake: true,
    },
    c_reward: { id: "c_reward", title: "Fund", category: "kontext", text: "Tatwaffe war {{case:weapon}}." },
  };
  s.roles[0].secretPrompt = "Du warst es. {{casePrivate:killerBriefing}}";
  s.roles[0].startingClues = ["c_fake"];
  s.roles[1].startingClues = ["c_wing"];
  s.roles[1].personalGoal = {
    label: "Nie verdächtigt werden.",
    conditions: [{ neverSuspected: true }],
    bonusPoints: 20,
  };
  s.nodes.n1.publicNarrative = "Tatwaffe: {{case:weapon}} — {{player:1|Jemand}} sieht Spuren.";
  s.nodes.n1.drinkingHook.alternativeLabel = "Kurze Alibi-Aussage am Tisch";
  s.nodes.n1.branches[0].callbackHint = "Weil ihr in Runde 1 Option A gewählt habt.";
  s.nodes.n1.branches[0].keyDecision = "Tatort sofort gesichert";
  s.nodes.n1.branches[0].impactWeight = 3;
  s.nodes.n1.branches[0].stateChanges.grantClues = [{ to: "choosers:a", clueId: "c_reward", source: "Tatort" }];
  return s;
}

test("Fallvarianten & Passagier-Matrix: 3 Unschuldige teilen je 2 Merkmale mit dem Mörder", () => {
  for (const n of [4, 6, 8]) {
    const story = richGraph();
    assert.deepEqual(graph.validateGraph(story).errors, []);
    const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `S${i}`, points: 0, sipsTaken: 0 }));
    const { assignments, seatOrder, caseSetup } = graph.assignGraphRoles(story, players, { caseVariantId: "var_b" });
    for (const a of assignments) Object.assign(players.find((p) => p.id === a.playerId), a);
    const gs = graph.createGraphState(story, players, seatOrder, caseSetup);

    assert.equal(gs.caseVariantId, "var_b");
    assert.ok(gs.view.publicNarrative.includes("Schürhaken"), "Fallvarianten-Platzhalter aufgelöst");

    const murderer = players.find((p) => p.roleId === "murderer");
    assert.ok(murderer.secretPrompt.includes("Testament war gefälscht"), "Privates Briefing aufgelöst");

    const mById = new Map(gs.manifest.map((m) => [m.playerId, m.traits]));
    const kTraits = mById.get(murderer.id);
    const serialized = new Set(gs.manifest.map((m) => JSON.stringify(m.traits)));
    assert.equal(serialized.size, n, `Alle ${n} Bordkarten sind eindeutig`);

    const exact2Shared = players
      .filter((p) => p.id !== murderer.id)
      .filter((p) => {
        const t = mById.get(p.id);
        return ["sektor", "zustieg", "mantel"].filter((k) => t[k] === kTraits[k]).length === 2;
      });
    assert.equal(exact2Shared.length, 3, `Bei ${n} Spielern teilen exakt 3 Unschuldige 2 Merkmale mit dem Mörder`);
  }
});

test("Validator: {{casePrivate:...}} ist im öffentlichen Text verboten", () => {
  const story = richGraph();
  story.nodes.n1.publicNarrative = "Geheim: {{casePrivate:killerBriefing}}.";
  const res = graph.validateGraph(story);
  assert.equal(res.ok, false);
  assert.match(res.errors.join("\n"), /privaten Platzhalter/);
});

test("Hinweis-Notizbuch & shareClue: 1x pro Runde teilbar, isFake wird nie geleakt", () => {
  const story = richGraph();
  const players = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, name: `S${i}`, points: 0, sipsTaken: 0 }));
  const { assignments, seatOrder, caseSetup } = graph.assignGraphRoles(story, players, { caseVariantId: "var_a" });
  for (const a of assignments) Object.assign(players.find((p) => p.id === a.playerId), a);
  const gs = graph.createGraphState(story, players, seatOrder, caseSetup);

  const murderer = players.find((p) => p.roleId === "murderer");
  const det = players.find((p) => p.roleId === "detective");
  const mPriv = graph.privateNodeState(gs, players, murderer.id);
  const dPriv = graph.privateNodeState(gs, players, det.id);

  assert.equal(mPriv.clues.length, 1);
  assert.equal(dPriv.clues.length, 1);
  assert.equal("isFake" in mPriv.clues[0], false, "isFake darf nie in Client-Daten stehen");
  assert.notEqual(mPriv.clues[0].text, dPriv.clues[0].text, "Falschspur widerspricht echter Spur");

  // Mörder teilt Falschspur mit Detektiv
  const shared = graph.shareClue(story, gs, players, murderer.id, {
    clueId: mPriv.clues[0].instanceId,
    targetPlayerId: det.id,
  });
  assert.equal(shared.shared, true);
  assert.throws(
    () => graph.shareClue(story, gs, players, murderer.id, { clueId: "c_fake", targetPlayerId: det.id }),
    /ALREADY_SHARED_THIS_ROUND/
  );

  const dPrivAfter = graph.privateNodeState(gs, players, det.id);
  assert.equal(dPrivAfter.clues.length, 2);
  assert.equal(dPrivAfter.clues[1].sharedBy, murderer.name);
  assert.equal("isFake" in dPrivAfter.clues[1], false, "Auch geteilte Falschspur leakt isFake nicht");
});

test("Apple 1.4.3 Alternative, Callback, Top-3-Entscheidungen und persönliches Ziel", () => {
  const story = richGraph();
  const players = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, name: `S${i}`, points: 0, sipsTaken: 0 }));
  const { assignments, seatOrder, caseSetup } = graph.assignGraphRoles(story, players, { caseVariantId: "var_a" });
  for (const a of assignments) Object.assign(players.find((p) => p.id === a.playerId), a);
  const gs = graph.createGraphState(story, players, seatOrder, caseSetup);

  // Hook mit payWith: "alternative" (0 Schlucke, 0 Joker verbraucht)
  const resHook = graph.confirmHook(story, gs, players, players[0].id, { payWith: "alternative" });
  assert.equal(resHook.paidWith, "alternative");
  assert.equal(players[0].sipsTaken, 0);
  assert.equal(gs.jokers[players[0].id], 2);

  for (const p of players) graph.submitChoice(story, gs, players, p.id, { choiceId: "a" });
  const r1 = graph.resolveNode(story, gs, players);
  assert.equal(r1.callbackHint, "Weil ihr in Runde 1 Option A gewählt habt.");
  graph.advanceGraph(story, gs, players);

  const pub2 = graph.publicNodeState(gs, players);
  assert.equal(pub2.previousCallbackHint, "Weil ihr in Runde 1 Option A gewählt habt.");
  assert.equal(pub2.waitingNames.length, 4);
  assert.ok(pub2.tension && pub2.tension.panik.label);

  // Bis Runde 10 durchspielen und Mörder anklagen
  while (gs.round < 10) {
    graph.resolveNode(story, gs, players);
    graph.advanceGraph(story, gs, players);
  }
  const murderer = players.find((p) => p.roleId === "murderer");
  const det = players.find((p) => p.roleId === "detective");
  for (const p of players) graph.submitChoice(story, gs, players, p.id, { targetPlayerId: murderer.id });
  graph.resolveNode(story, gs, players);
  const fin = graph.advanceGraph(story, gs, players);

  assert.equal(fin.ended, true);
  assert.equal(fin.ending.keyDecisions.length, 1);
  assert.equal(fin.ending.keyDecisions[0].text, "Tatort sofort gesichert");
  assert.ok(fin.ending.caseTruth && fin.ending.caseTruth.variantTitle === "Variante A");
  const detReveal = fin.ending.roleReveals.find((r) => r.playerId === det.id);
  assert.equal(detReveal.personalGoalMet, true);
  assert.equal(det.points, 70, "50 Siegpunkte + 20 persönliches Ziel");
});

// ─── Alle 3 Produktiv-Stories v3: strictText, Apple 1.4.3 & Durchläufe ──────

const V3_STORIES = [
  {
    file: "murder_express_v3.json",
    traitorRole: "murderer",
    variants: ["patent_gift", "erbschaft_schuerhaken", "kurier_briefoeffner"],
    townEndings: ["meisterdetektiv_triumph", "glueckstreffer"],
  },
  {
    file: "court_treason_v3.json",
    traitorRole: "assassin",
    variants: ["nachtschatten_pakt", "goldminen_betrug", "geraubtes_erbe"],
    townEndings: ["kronrat_triumph", "knappes_urteil"],
  },
  {
    file: "haunted_manor_v3.json",
    traitorRole: "possessed",
    variants: ["spiegel_pakt", "mitternachts_glocke", "versiegeltes_gewaechshaus"],
    townEndings: ["bann_vollendet", "knapper_exorzismus"],
  },
];

test("Alle 3 v3-Stories: strictText = 0 Fehler & 0 Warnungen, Apple 1.4.3 überall", () => {
  const fs = require("node:fs");
  const path = require("node:path");

  for (const cfg of V3_STORIES) {
    const story = JSON.parse(
      fs.readFileSync(path.join(__dirname, "../api/src/games/stories", cfg.file), "utf8")
    );
    const res = graph.validateGraph(story, { strictText: true });
    assert.deepEqual(res.errors, [], `${cfg.file}:\n${res.errors.join("\n")}`);
    assert.deepEqual(res.warnings, [], `${cfg.file}:\n${res.warnings.join("\n")}`);

    // Apple 1.4.3: Jeder Hook und jede kostenpflichtige Option braucht Joker + gleichwertige Alternative
    for (const [id, node] of Object.entries(story.nodes)) {
      assert.equal(node.drinkingHook.jokerAllowed, true, `${cfg.file}/${id}: jokerAllowed muss true sein`);
      assert.ok(
        typeof node.drinkingHook.alternativeLabel === "string" &&
          node.drinkingHook.alternativeLabel.length > 5,
        `${cfg.file}/${id}: drinkingHook braucht alternativeLabel`
      );
      for (const c of node.interaction.choices || []) {
        if (c.requiresSipsOrJoker) {
          assert.ok(
            typeof c.alternativeLabel === "string" && c.alternativeLabel.length > 5,
            `${cfg.file}/${id}.${c.id}: bezahlte Wahl braucht alternativeLabel`
          );
        }
      }
    }
  }
});

test("Alle 3 v3-Stories: 4-, 6- und 8-Spieler-Durchläufe über alle 3 Fallvarianten", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const counts = [4, 6, 8];

  for (const cfg of V3_STORIES) {
    const story = JSON.parse(
      fs.readFileSync(path.join(__dirname, "../api/src/games/stories", cfg.file), "utf8")
    );

    for (let idx = 0; idx < cfg.variants.length; idx++) {
      const n = counts[idx];
      const players = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        name: `Gast${i + 1}`,
        points: 0,
        sipsTaken: 0,
      }));
      const { assignments, seatOrder, caseSetup } = graph.assignGraphRoles(story, players, {
        caseVariantId: cfg.variants[idx],
      });
      for (const a of assignments) Object.assign(players.find((p) => p.id === a.playerId), a);
      const gs = graph.createGraphState(story, players, seatOrder, caseSetup);

      assert.equal(gs.caseVariantId, cfg.variants[idx]);
      const traitor = players.find((p) => p.roleId === cfg.traitorRole);
      assert.ok(traitor, `${cfg.file}: Primär-Verräter (${cfg.traitorRole}) muss vergeben sein`);

      // 10 Runden sauber durchspielen (mit echten Wahlen und finaler Anklage)
      const visitedRounds = [];
      while (!gs.ended) {
        visitedRounds.push(gs.round);
        const node = story.nodes[gs.nodeId];
        assert.ok(
          !gs.view.publicNarrative.includes("{{"),
          `${cfg.file}: Unaufgelöster Platzhalter in ${gs.nodeId}`
        );
        if (node.interaction.mode === "suspect_vote") {
          for (const p of players) {
            graph.submitChoice(story, gs, players, p.id, { targetPlayerId: traitor.id });
          }
        } else {
          const firstPub = gs.view.interaction.choices.find((c) => !c.requiresSipsOrJoker);
          for (const p of players) {
            graph.submitChoice(story, gs, players, p.id, { choiceId: firstPub.id });
          }
        }
        graph.resolveNode(story, gs, players);
        graph.advanceGraph(story, gs, players);
      }

      assert.deepEqual(visitedRounds, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      assert.ok(gs.ending, `${cfg.file}: Finale erzeugt`);
      assert.ok(
        cfg.townEndings.includes(gs.ending.endingId),
        `${cfg.file}: Erwartetes Town-Ende, bekommen: ${gs.ending.endingId}`
      );
      assert.ok(gs.ending.caseTruth && gs.ending.caseTruth.variantId === cfg.variants[idx]);
      assert.equal(gs.ending.roleReveals.length, n);
    }
  }
});
