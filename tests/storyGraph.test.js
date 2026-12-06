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

// ─── Alle 3 Produktiv-Stories v3: strictText, Apple 1.4.3, paarweise verschieden & Durchläufe ──

const V3_STORIES = [
  {
    file: "murder_express_v3.json",
    mode: "deduction",
    totalRounds: 10,
    variants: ["patent_gift", "erbschaft_schuerhaken", "kurier_briefoeffner"],
  },
  {
    file: "court_treason_v3.json",
    mode: "intrigue",
    totalRounds: 10,
    variants: ["leere_kasse", "heer_vor_toren", "streit_konzil"],
  },
  {
    file: "haunted_manor_v3.json",
    mode: "escape",
    totalRounds: 8,
    variants: ["glockenschlaege", "familienportraet", "wintergarten_uhr"],
  },
];

function graphStructureSignature(story) {
  const total = graph.totalRoundsOf(story);
  const perRound = Array.from({ length: total }, () => 0);
  const edges = [];
  for (const node of Object.values(story.nodes)) {
    perRound[node.round - 1] += 1;
    const targets = [...new Set(node.branches.map((b) => (b.nextNodeId === graph.END_NODE ? "END" : `R${story.nodes[b.nextNodeId].round}`)))].sort();
    edges.push(`R${node.round}:${node.interaction.mode}->${targets.join(",")}`);
  }
  edges.sort();
  return {
    totalRounds: total,
    mode: graph.storyModeOf(story),
    nodesPerRound: perRound,
    edgeKey: `${total}|${perRound.join(",")}|${edges.join(";")}`,
  };
}

test("Anti-Reskin: Graph-Struktur aller drei Stories unterscheidet sich paarweise", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const sigs = V3_STORIES.map((cfg) => {
    const story = JSON.parse(
      fs.readFileSync(path.join(__dirname, "../api/src/games/stories", cfg.file), "utf8")
    );
    return { file: cfg.file, ...graphStructureSignature(story) };
  });

  for (let i = 0; i < sigs.length; i++) {
    for (let j = i + 1; j < sigs.length; j++) {
      assert.notEqual(
        sigs[i].mode,
        sigs[j].mode,
        `${sigs[i].file} und ${sigs[j].file} müssen unterschiedliche Kern-Modi haben`
      );
      assert.notDeepEqual(
        sigs[i].nodesPerRound,
        sigs[j].nodesPerRound,
        `${sigs[i].file} und ${sigs[j].file} dürfen nicht dieselben Knoten pro Runde haben`
      );
      assert.notEqual(
        sigs[i].edgeKey,
        sigs[j].edgeKey,
        `${sigs[i].file} und ${sigs[j].file} dürfen nicht denselben Graphen haben`
      );
    }
  }
});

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

    if (cfg.mode === "escape") {
      // Freigabe 01.12.2026: Haunted Manor ist 100 % reines Co-Op (0 Verräter bei allen Spielerzahlen)
      assert.equal(
        story.roles.some((r) => r.allegiance === "traitor"),
        false,
        "haunted_manor_v3 darf keine Verräter-Rolle enthalten"
      );
    }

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
      const expectedRounds = Array.from({ length: cfg.totalRounds }, (_, i) => i + 1);
      const visitedRounds = [];

      while (!gs.ended) {
        visitedRounds.push(gs.round);
        const node = story.nodes[gs.nodeId];
        assert.ok(
          !gs.view.publicNarrative.includes("{{"),
          `${cfg.file}: Unaufgelöster Platzhalter in ${gs.nodeId}`
        );

        if (cfg.mode === "intrigue" && gs.round === 2) {
          const pact = graph.offerPact(story, gs, players, players[0].id, {
            targetPlayerId: players[1].id,
            type: "alliance",
          });
          graph.respondPact(story, gs, players, players[1].id, { pactId: pact.id, accept: true });
        }

        const ia = node.interaction;
        if (ia.mode === "suspect_vote") {
          const murderer = players.find((p) => p.roleId === "murderer");
          for (const p of players) {
            graph.submitChoice(story, gs, players, p.id, { targetPlayerId: murderer.id });
          }
        } else if (ia.mode === "council_vote" && ia.voteTarget === "player") {
          for (const p of players) {
            const target = p.id === players[0].id ? players[1].id : players[0].id;
            graph.submitChoice(story, gs, players, p.id, { targetPlayerId: target, spendInfluence: 0 });
          }
        } else if (ia.mode === "room_split") {
          const rooms = gs.view.interaction.choices;
          players.forEach((p, pi) => {
            graph.submitChoice(story, gs, players, p.id, { choiceId: rooms[pi % rooms.length].id });
          });
        } else {
          const right =
            gs.view.interaction.choices.find((c) => c.id.includes("right") || c.id.includes("bann")) ||
            gs.view.interaction.choices.find((c) => !c.requiresSipsOrJoker) ||
            gs.view.interaction.choices[0];
          for (const p of players) {
            graph.submitChoice(story, gs, players, p.id, { choiceId: right.id });
          }
        }
        graph.resolveNode(story, gs, players);
        graph.advanceGraph(story, gs, players);
      }

      assert.deepEqual(visitedRounds, expectedRounds, `${cfg.file}: falsche Rundenfolge`);
      assert.ok(gs.ending, `${cfg.file}: Finale erzeugt`);
      assert.ok(gs.ending.caseTruth && gs.ending.caseTruth.variantId === cfg.variants[idx]);
      assert.equal(gs.ending.roleReveals.length, n);
      if (cfg.mode === "deduction") {
        assert.ok(["meisterdetektiv_triumph", "glueckstreffer"].includes(gs.ending.endingId));
      } else if (cfg.mode === "intrigue") {
        assert.equal(gs.ending.endingId, "doppelkrone");
        assert.ok(gs.ending.pactChronicle.length >= 1);
      } else if (cfg.mode === "escape") {
        assert.ok(["fluch_gebrochen", "knapp_entkommen"].includes(gs.ending.endingId));
        assert.equal(gs.ending.escapeReport.escapedNames.length, n);
      }
    }
  }
});

// ─── Erweiterungen für eigenständige Modi (Intrige & Flucht) ────────────────

function miniIntrigueStory() {
  const mkNode = (round, mode, opts = {}) => {
    const isEnd = round === 10;
    const next = isEnd ? graph.END_NODE : `r${round + 1}`;
    const choices =
      mode === "council_vote" && opts.voteTarget === "player"
        ? []
        : [
            { id: "opt_a", label: "Für Ordnung stimmen" },
            { id: "opt_b", label: "Für Handel stimmen", breaksAlliance: !!opts.bBreaks },
          ];
    return {
      id: `r${round}`,
      round,
      act: graph.actOfRound(round, 10),
      title: `Runde ${round}`,
      publicNarrative: "Ein kurzer höfischer Text im Thronsaal ".repeat(7).trim() + ".",
      privateInsights: [],
      drinkingHook: {
        type: "alibi_toast",
        publicInstruction: "Stoßt auf das Haus an.",
        sips: 1,
        jokerAllowed: true,
        alternativeLabel: "Kurze Ansage machen",
      },
      interaction: {
        mode,
        voteTarget: opts.voteTarget,
        noSelfVote: !!opts.noSelfVote,
        deadlineSec: 90,
        discussionPrompt: "Verhandelt!",
        choices,
      },
      branches: [
        ...(mode === "council_vote" && opts.voteTarget === "player"
          ? []
          : [
              {
                id: `b${round}_a`,
                trigger: { type: "choice_majority", choiceId: "opt_a" },
                resolutionText: "Die Ordnung setzt sich durch. ".repeat(6).trim(),
                stateChanges: { stabilitaetDelta: 5 },
                nextNodeId: next,
              },
            ]),
        {
          id: `b${round}_fb`,
          trigger: { type: "fallback" },
          resolutionText: "Der Rat ringt weiter um Macht. ".repeat(6).trim(),
          nextNodeId: next,
        },
      ],
    };
  };
  const nodes = {};
  for (let r = 1; r <= 10; r++) {
    if (r === 3 || r === 6) nodes[`r${r}`] = mkNode(r, "council_vote", { voteTarget: "choice" });
    else if (r === 10) nodes[`r${r}`] = mkNode(r, "council_vote", { voteTarget: "player", noSelfVote: true });
    else nodes[`r${r}`] = mkNode(r, "majority_branch");
  }
  return {
    id: "mini_intrigue",
    format: "graph",
    title: "Mini-Hof",
    minPlayers: 4,
    maxPlayers: 6,
    totalRounds: 10,
    mechanics: {
      mode: "intrigue",
      startingInfluence: 3,
      pactRounds: [2, 4, 7],
    },
    variables: { stabilitaet: 60, unruhe: 15 },
    roles: [
      { id: "h1", name: "Haus A", allegiance: "house", secretPrompt: "Regiere." },
      { id: "h2", name: "Haus B", allegiance: "house", secretPrompt: "Handel." },
      { id: "h3", name: "Haus C", allegiance: "house", secretPrompt: "Intrige." },
      { id: "h4", name: "Haus D", allegiance: "house", secretPrompt: "Stabilität.", filler: true },
    ],
    startNodeId: "r1",
    nodes,
    endings: [
      {
        id: "buergerkrieg",
        title: "Bürgerkrieg",
        winnerTeam: "Niemand",
        winnerAllegiance: "none",
        conditions: [{ var: "unruhe", atLeast: 75 }],
        summary: "Alles zerfällt.",
      },
      {
        id: "doppelkrone",
        title: "Doppelkrone",
        winnerTeam: "{{case:topVoted}} & {{case:alliancePartner}}",
        winnerAllegiance: "house",
        conditions: [{ topVotedHasIntactAlliance: true }],
        summary: "Das Bündnis siegt.",
        rewards: [{ who: "topVotedAndPartner", points: 85 }],
      },
      {
        id: "alleinherrschaft",
        title: "Alleinherrschaft",
        winnerTeam: "{{case:topVoted}}",
        winnerAllegiance: "house",
        conditions: [{ hasUniqueTopVoted: true }],
        summary: "Ein Haus regiert.",
        rewards: [{ who: "topVoted", points: 90 }],
      },
      {
        id: "stabiler_kronrat",
        title: "Stabiler Kronrat",
        winnerTeam: "Der Kronrat",
        winnerAllegiance: "house",
        conditions: [],
        summary: "Alle Treuen teilen die Macht.",
        rewards: [{ who: "cleanHouses", points: 70 }],
      },
    ],
  };
}

test("Intrige-Engine: Pakte nur in Pakt-Runden, Geheimhaltung, Halten/Brechen, Einfluss & Doppelkrone", () => {
  const story = miniIntrigueStory();
  const val = graph.validateGraph(story);
  assert.equal(val.ok, true, val.errors.join("\n"));

  const players = [
    { id: "p1", name: "Anna", points: 0, sipsTaken: 0 },
    { id: "p2", name: "Ben", points: 0, sipsTaken: 0 },
    { id: "p3", name: "Clara", points: 0, sipsTaken: 0 },
    { id: "p4", name: "David", points: 0, sipsTaken: 0 },
  ];
  const { assignments, seatOrder, caseSetup } = graph.assignGraphRoles(story, players);
  for (const a of assignments) Object.assign(players.find((p) => p.id === a.playerId), a);
  const gs = graph.createGraphState(story, players, seatOrder, caseSetup);

  // R1 ist keine Pakt-Runde -> PACT_ROUND_CLOSED
  assert.throws(
    () => graph.offerPact(story, gs, players, "p1", { targetPlayerId: "p2", type: "alliance" }),
    /PACT_ROUND_CLOSED/
  );
  graph.resolveNode(story, gs, players);
  graph.advanceGraph(story, gs, players); // -> R2 (Pakt-Runde)

  const pact = graph.offerPact(story, gs, players, "p1", { targetPlayerId: "p2", type: "alliance" });
  const vp = graph.offerPact(story, gs, players, "p3", { targetPlayerId: "p4", type: "vote_pact" });
  graph.respondPact(story, gs, players, "p2", { pactId: pact.id, accept: true });
  graph.respondPact(story, gs, players, "p4", { pactId: vp.id, accept: true });

  // Geheimhaltung: p3 darf den Pakt von p1 & p2 niemals sehen; publicNodeState auch nicht!
  const pub = graph.publicNodeState(gs, players);
  assert.equal(pub.pacts, undefined);
  const p3Priv = graph.privateNodeState(gs, players, "p3");
  assert.equal(p3Priv.pacts.length, 1);
  assert.equal(p3Priv.pacts[0].id, vp.id);

  graph.resolveNode(story, gs, players);
  graph.advanceGraph(story, gs, players); // -> R3 (council_vote)

  // p1 & p2 stimmen gleich (halten Bündnis: +2/+2); p3 & p4 stimmen verschieden (Bruch: +3/-1, unruhe +10)
  graph.submitChoice(story, gs, players, "p1", { choiceId: "opt_a", spendInfluence: 1 }); // Gewicht 2
  graph.submitChoice(story, gs, players, "p2", { choiceId: "opt_a", spendInfluence: 0 }); // Gewicht 1
  graph.submitChoice(story, gs, players, "p3", { choiceId: "opt_a", spendInfluence: 0 }); // bricht gegen p4 (auf Siegerseite)
  graph.submitChoice(story, gs, players, "p4", { choiceId: "opt_b", spendInfluence: 0 });
  graph.resolveNode(story, gs, players);

  assert.equal(gs.playerInfluence.p1, 4, "3 - 1 + 2 = 4");
  assert.equal(gs.playerInfluence.p2, 5, "3 + 2 = 5");
  assert.equal(gs.playerInfluence.p3, 6, "3 + 3 (Bruch) = 6");
  assert.equal(gs.playerInfluence.p4, 2, "3 - 1 (Opfer) = 2");
  assert.ok(gs.variables.unruhe >= 25, "Paktbruch erhöht Hof-Unruhe um +10");
  assert.ok(graph.privateNodeState(gs, players, "p4").pactAlerts.some((a) => a.kind === "broken"));

  // Bis R10 durchspielen
  while (gs.round < 10) {
    graph.advanceGraph(story, gs, players);
    if (gs.round < 10) graph.resolveNode(story, gs, players);
  }
  // R10 Selbstwahl verboten
  assert.throws(
    () => graph.submitChoice(story, gs, players, "p1", { targetPlayerId: "p1" }),
    /NO_SELF_VOTE/
  );
  // p2 & p4 wählen p1 (+Einfluss), p1 wählt p2 -> p1 gewinnt mit intaktem Thron-Bündnis -> Doppelkrone!
  graph.submitChoice(story, gs, players, "p2", { targetPlayerId: "p1", spendInfluence: 2 });
  graph.submitChoice(story, gs, players, "p1", { targetPlayerId: "p2", spendInfluence: 0 });
  graph.submitChoice(story, gs, players, "p3", { targetPlayerId: "p4", spendInfluence: 0 });
  graph.submitChoice(story, gs, players, "p4", { targetPlayerId: "p1", spendInfluence: 0 });
  graph.resolveNode(story, gs, players);
  const fin = graph.advanceGraph(story, gs, players);

  assert.equal(fin.ended, true);
  assert.equal(fin.ending.endingId, "doppelkrone");
  assert.deepEqual(fin.ending.winnerPlayerIds.sort(), ["p1", "p2"]);
  assert.ok(Array.isArray(fin.ending.pactChronicle) && fin.ending.pactChronicle.length === 2);
});

test("Flucht-Engine: 8 Runden, room_split Geheimhaltung, leere Räume & aktive Eingeschlossene", () => {
  const mkNode = (round, mode) => {
    const isEnd = round === 8;
    const next = isEnd ? graph.END_NODE : `e${round + 1}`;
    const choices =
      mode === "room_split"
        ? [
            {
              id: "go_bib",
              label: "Bibliothek",
              roomId: "bibliothek",
              roomInsight: "Nur in der Bibliothek sichtbar: Symbol Bronze oder Silber ist richtig.",
              roomClueId: "c_bib",
              roomSealDelta: 1,
            },
            {
              id: "go_gar",
              label: "Wintergarten",
              roomId: "wintergarten",
              roomInsight: "Nur im Wintergarten sichtbar: Kein Silber, drehe den Riegel links.",
              roomClueId: "c_gar",
              roomLightDelta: 10,
            },
          ]
        : [
            { id: "stay_calm", label: "Ruhig vorgehen" },
            { id: "push_door", label: "Tür aufdrücken" },
            ...(round === 6
              ? [
                  {
                    id: "self_escape",
                    label: "Von innen ausbrechen",
                    onlyForTrapped: true,
                    escapeSelf: true,
                    coverAs: "push_door",
                  },
                ]
              : []),
          ];
    return {
      id: `e${round}`,
      round,
      act: graph.actOfRound(round, 8),
      title: `Flucht ${round}`,
      clockTime: `23:${10 + round * 5} Uhr`,
      publicNarrative: "Kaltes Licht flackert durch die alte Villa ".repeat(8).trim() + ".",
      privateInsights:
        round === 6
          ? [{ onlyForTrapped: true, secretText: "Du hörst hinter der Wand das richtige Symbol für das Team." }]
          : [],
      drinkingHook: {
        type: "nerve_check",
        publicInstruction: "Ruhige Hand an der Kerze.",
        sips: 1,
        jokerAllowed: true,
        alternativeLabel: "5 Sekunden still stehen",
      },
      interaction: { mode, deadlineSec: 90, discussionPrompt: "Teilt euch auf!", choices },
      branches: [
        ...(round === 5
          ? [
              {
                id: "b5_trap",
                trigger: { type: "choice_majority", choiceId: "push_door" },
                resolutionText: "Eine schwere Tür fällt hinter einem Gefährten ins Schloss! ".repeat(4).trim(),
                stateChanges: { lichtDelta: -10, trapPlayer: "random_any" },
                nextNodeId: next,
              },
            ]
          : []),
        {
          id: `be${round}_fb`,
          trigger: { type: "fallback" },
          resolutionText: "Die Gruppe rückt mit flackernden Kerzen weiter vor. ".repeat(4).trim(),
          stateChanges: { lichtDelta: -5, siegelDelta: round === 3 ? 2 : 0 },
          nextNodeId: next,
        },
      ],
    };
  };
  const nodes = {};
  for (let r = 1; r <= 8; r++) nodes[`e${r}`] = mkNode(r, r === 2 ? "room_split" : "majority_branch");

  const escapeStory = {
    id: "mini_escape",
    format: "graph",
    title: "Mini-Manor",
    minPlayers: 4,
    maxPlayers: 6,
    totalRounds: 8,
    mechanics: { mode: "escape", visibleResources: ["licht", "siegel"] },
    variables: { licht: 80, siegel: 0 },
    rooms: [
      { id: "halle", name: "Halle", floor: "EG", description: "Start" },
      { id: "bibliothek", name: "Bibliothek", floor: "EG", description: "Bücher" },
      { id: "wintergarten", name: "Wintergarten", floor: "EG", description: "Glas" },
    ],
    clues: {
      c_bib: { id: "c_bib", title: "Bibliothek-Fragment", category: "spur", text: "Bronze oder Silber." },
      c_gar: { id: "c_gar", title: "Wintergarten-Fragment", category: "spur", text: "Kein Silber, links." },
    },
    roles: [
      { id: "r1", name: "Laterne", allegiance: "team", secretPrompt: "Licht halten." },
      { id: "r2", name: "Archiv", allegiance: "team", secretPrompt: "Lesen." },
      { id: "r3", name: "Schlosser", allegiance: "team", secretPrompt: "Öffnen." },
      { id: "r4", name: "Kartograf", allegiance: "team", secretPrompt: "Planen.", filler: true },
    ],
    startNodeId: "e1",
    nodes,
    endings: [
      {
        id: "knapp_entkommen",
        title: "Entkommen",
        winnerTeam: "Alle",
        winnerAllegiance: "team",
        conditions: [{ var: "siegel", atLeast: 3 }, { var: "licht", atLeast: 1 }, { trappedCountAtMost: 0 }],
        summary: "Alle sind draußen!",
        rewards: [{ who: "escaped", points: 65 }],
      },
      {
        id: "haus_behaelt_alle",
        title: "Gefangen",
        winnerTeam: "Die Villa",
        winnerAllegiance: "none",
        conditions: [],
        summary: "Das Licht erlischt.",
      },
    ],
  };

  const v = graph.validateGraph(escapeStory);
  assert.equal(v.ok, true, v.errors.join("\n"));

  const players = [
    { id: "p1", name: "Anna", points: 0, sipsTaken: 0 },
    { id: "p2", name: "Ben", points: 0, sipsTaken: 0 },
    { id: "p3", name: "Clara", points: 0, sipsTaken: 0 },
    { id: "p4", name: "David", points: 0, sipsTaken: 0 },
  ];
  const { assignments, seatOrder, caseSetup } = graph.assignGraphRoles(escapeStory, players);
  for (const a of assignments) Object.assign(players.find((p) => p.id === a.playerId), a);
  const gs = graph.createGraphState(escapeStory, players, seatOrder, caseSetup);

  assert.equal(graph.publicNodeState(gs, players).resources.licht, 80);
  graph.resolveNode(escapeStory, gs, players);
  graph.advanceGraph(escapeStory, gs, players); // -> R2 (room_split)

  // Alle gehen in die Bibliothek -> Wintergarten bleibt leer!
  for (const p of players) graph.submitChoice(escapeStory, gs, players, p.id, { choiceId: "go_bib" });
  graph.resolveNode(escapeStory, gs, players);

  assert.ok(gs.flags.includes("room_visited_bibliothek"));
  assert.ok(gs.flags.includes("room_empty_wintergarten"));
  assert.ok(graph.privateNodeState(gs, players, "p1").clues.some((c) => c.clueId === "c_bib"));
  assert.equal(graph.privateNodeState(gs, players, "p1").clues.some((c) => c.clueId === "c_gar"), false);

  // Weiter bis R5, Falle schnappt zu -> 1 Spieler trapped -> in R6 eigener Ausbruch!
  while (gs.round < 5) {
    graph.advanceGraph(escapeStory, gs, players);
    if (gs.round < 5) graph.resolveNode(escapeStory, gs, players);
  }
  for (const p of players) graph.submitChoice(escapeStory, gs, players, p.id, { choiceId: "push_door" });
  graph.resolveNode(escapeStory, gs, players);
  assert.equal(gs.trappedPlayerIds.length, 1);
  const trappedId = gs.trappedPlayerIds[0];

  graph.advanceGraph(escapeStory, gs, players); // -> R6
  const trappedPriv = graph.privateNodeState(gs, players, trappedId);
  assert.equal(trappedPriv.isTrapped, true);
  assert.ok(trappedPriv.insights.some((i) => i.kind === "trapped"));
  assert.ok(trappedPriv.secretChoices.some((c) => c.id === "self_escape"));

  // Eingeschlossener bricht selbst aus
  graph.submitChoice(escapeStory, gs, players, trappedId, { choiceId: "self_escape" });
  graph.resolveNode(escapeStory, gs, players);
  assert.equal(gs.trappedPlayerIds.length, 0, "Eingeschlossener hat sich selbst befreit");

  while (gs.round < 8) {
    graph.advanceGraph(escapeStory, gs, players);
    graph.resolveNode(escapeStory, gs, players);
  }
  const fin = graph.advanceGraph(escapeStory, gs, players);
  assert.equal(fin.ended, true);
  assert.equal(fin.ending.endingId, "knapp_entkommen");
  assert.equal(fin.ending.escapeReport.escapedNames.length, 4);
});

// ─── Etappe 1: Kampagnen-Carryover, Sprechphase discuss & validateCampaign ───

test("Kampagne Carryover: deterministisch, < 4 KB, gedämpfte Variablen, frische Joker & Rollen-Mapping bei Spielerwechsel", () => {
  const ctx = setup(4, (s) => {
    s.clues = {
      c_key: { id: "c_key", title: "Messingschlüssel", category: "spur", text: "Passt zum Depot-Schrank." },
      c_note: { id: "c_note", title: "Fahrplan-Notiz", category: "kontext", text: "Umleitung über Gleis 4." },
    };
    s.roles[0].startingClues = ["c_key"];
    s.roles[1].startingClues = ["c_note"];
  });

  // Extremer Zustand am Ende von Kapitel 1
  ctx.gs.variables.panik = 95;
  ctx.gs.variables.misstrauen = 100;
  ctx.gs.variables.hinweise = 9;
  ctx.gs.flags.push("notbremse_gezogen", "brief_gesichert");
  ctx.gs.jokers[ctx.players[0].id] = 0;
  ctx.gs.jokers[ctx.players[1].id] = 0;

  const fakeEnding = {
    endingId: "taeter_gefasst",
    outcomeKey: "taeter_gefasst",
    title: "Täter gestellt",
    winnerAllegiance: "town",
    keyDecisions: [{ round: 6, nodeTitle: "Notbremse", text: "Die Gruppe zog die Notbremse." }],
    roleReveals: [{ roleId: "detective", personalGoalMet: true }],
  };

  const co1 = graph.extractCarryover(ctx.story, ctx.gs, ctx.players, fakeEnding, 1);
  const co2 = graph.extractCarryover(ctx.story, ctx.gs, ctx.players, fakeEnding, 1);
  assert.deepEqual(co1, co2, "extractCarryover muss deterministisch sein");

  const byteSize = Buffer.byteLength(JSON.stringify(co1), "utf8");
  assert.ok(byteSize < 4096, `Carryover muss < 4 KB bleiben (war ${byteSize} B)`);

  // Dämpfer prüfen
  assert.ok(co1.variables.panik <= 40, `panik gedämpft <= 40 (war ${co1.variables.panik})`);
  assert.ok(co1.variables.misstrauen <= 40, `misstrauen gedämpft <= 40 (war ${co1.variables.misstrauen})`);
  assert.ok(co1.variables.hinweise <= 3, `hinweise gedämpft <= 3 (war ${co1.variables.hinweise})`);
  assert.equal(co1.recapLines.length, 3, "Genau 3 Sätze für Was bisher geschah");
  assert.ok(co1.flags.includes("k1_taeter_gefasst"));
  assert.ok(co1.flags.includes("notbremse_gezogen"));

  // Neues Kapitel mit gewechselten Spieler-IDs (Spielerwechsel am 2. Abend)
  const ch2Story = miniGraph();
  ch2Story.chapterNumber = 2;
  ch2Story.carryoverFlags = ["k1_taeter_gefasst", "notbremse_gezogen"];
  const ch2Players = ctx.players.map((p, idx) => ({
    id: `night2_p${idx}`,
    name: idx === 3 ? "NeuerGast" : p.name,
    roleId: p.roleId,
    role: p.role,
    allegiance: p.allegiance,
    points: 0,
    sipsTaken: 0,
  }));
  const gs2 = graph.createGraphState(ch2Story, ch2Players, ch2Players.map((p) => p.id), null, co1);

  assert.equal(gs2.variables.panik, co1.variables.panik);
  assert.equal(gs2.variables.misstrauen, co1.variables.misstrauen);
  assert.equal(gs2.variables.hinweise, co1.variables.hinweise);
  assert.ok(gs2.flags.includes("k1_taeter_gefasst"));
  assert.ok(gs2.flags.includes("notbremse_gezogen"));

  // Frische Joker in Kapitel 2
  for (const p of ch2Players) {
    assert.equal(gs2.jokers[p.id], 2, "Jedes Kapitel startet mit frischen 2 Jokern");
  }

  // Spuren per Rolle auf den neuen Spieler gemappt
  const detCh2 = ch2Players.find((p) => p.roleId === "detective");
  const detPriv = graph.privateNodeState(gs2, ch2Players, detCh2.id);
  assert.ok(
    detPriv.clues.some((c) => c.clueId === "c_note"),
    "Spuren aus Kapitel 1 werden über roleId ins nächste Kapitel übernommen"
  );
});

test("Sprechphase discuss: Validator und strikte Fragment-Geheimhaltung bei group_reconstruction", () => {
  // Ungültige discuss-Konfigurationen ablehnen
  assert.match(
    errorsOf((s) => {
      s.nodes.n1.discuss = { kind: "unknown_kind", seconds: 60, title: "T", prompt: "P" };
    }),
    /unbekannter discuss\.kind/
  );
  assert.match(
    errorsOf((s) => {
      s.nodes.n1.discuss = { kind: "table_negotiation", seconds: 30, title: "T", prompt: "P" };
    }),
    /45–90 Sekunden/
  );
  assert.match(
    errorsOf((s) => {
      s.nodes.n1.discuss = {
        kind: "group_reconstruction",
        seconds: 60,
        title: "Rekonstruktion",
        prompt: "Legt eure Beobachtungen zusammen.",
        privateFragments: [{ text: "Nur ein Fragment" }],
      };
    }),
    /mindestens 3 privateFragments/
  );
  assert.match(
    errorsOf((s) => {
      s.nodes.n1.discuss = {
        kind: "interrogation_spotlight",
        seconds: 60,
        title: "Verhör",
        prompt: "Befragt {{rolePlayer:murderer}} sofort.",
      };
    }),
    /privaten Platzhalter/
  );

  // Gültige group_reconstruction: Fragmente nur privat sichtbar, nie in publicNodeState
  const ctx = setup(4, (s) => {
    s.nodes.n1.discuss = {
      kind: "group_reconstruction",
      seconds: 60,
      title: "Spuren zusammenlegen",
      prompt: "Jeder von euch hat genau ein Puzzleteil — sprecht es laut aus.",
      privateFragments: [
        { roleId: "detective", text: "GEHEIM_FRAG_DET: Um 23:12 war der Gang leer." },
        { roleId: "murderer", text: "GEHEIM_FRAG_MUR: Der Schaffner prüfte das Schloss." },
        { text: "GEHEIM_FRAG_ALLG1: Ein Koffer stand offen am Ausgang." },
        { text: "GEHEIM_FRAG_ALLG2: Die Uhr im Gang ging vier Minuten nach." },
      ],
    };
  });

  const v = graph.validateGraph(ctx.story);
  assert.equal(v.ok, true, v.errors.join("\n"));

  const pub = graph.publicNodeState(ctx.gs, ctx.players);
  assert.ok(pub.discuss, "publicNodeState enthält discuss-Metadaten");
  assert.equal(pub.discuss.kind, "group_reconstruction");
  assert.equal(pub.discuss.seconds, 60);
  const pubJson = JSON.stringify(pub);
  assert.ok(!pubJson.includes("GEHEIM_FRAG_"), "Private Fragmente dürfen nie im öffentlichen State erscheinen");

  // Jeder Spieler sieht nur sein eigenes Fragment
  const seenFragments = new Set();
  for (const p of ctx.players) {
    const priv = graph.privateNodeState(ctx.gs, ctx.players, p.id);
    assert.ok(typeof priv.discussFragment === "string" && priv.discussFragment.startsWith("GEHEIM_FRAG_"));
    seenFragments.add(priv.discussFragment);
  }
  assert.equal(seenFragments.size, 4, "Alle 4 Spieler erhalten unterschiedliche Fragmente");
});

test("validateCampaign: lehnt identische Graph-Signaturen ab und akzeptiert distinkte Kapitel", () => {
  const ch1 = miniGraph();
  const ch2Same = miniGraph();
  ch2Same.id = "mini_ch2_same";
  ch2Same.chapterNumber = 2;

  const bad = graph.validateCampaign([ch1, ch2Same]);
  assert.equal(bad.ok, false, "Identische Graph-Signaturen müssen fehlschlagen");
  assert.ok(bad.errors.some((e) => e.includes("identische Graph-Signatur")));

  const ch2Diff = miniGraph();
  ch2Diff.id = "mini_ch2_diff";
  ch2Diff.chapterNumber = 2;
  ch2Diff.mechanics = { mode: "escape", compactText: true };
  const ok = graph.validateCampaign([ch1, ch2Diff]);
  assert.equal(ok.ok, true, ok.errors.join("\n"));

  assert.equal(graph.validateCampaign([]).ok, false);
  assert.equal(graph.validateCampaign([ch1, ch2Diff, ch2Diff, ch2Diff, ch2Diff]).ok, false);
});

// ─── Etappe 2: Express Kapitel 2 & 3 + 5-Graphen-Anti-Reskin + 3-Kapitel-Simulation ───

test("Express Kampagne Kapitel 1–3: strictText 0 Fehler/Warnungen, nur Express hat Kampagne, 5 Graphen paarweise verschieden", () => {
  const storyEngine = require("../api/src/games/storyEngine.ts");
  const ch1 = require("../api/src/games/stories/murder_express_v3.json");
  const ch2 = require("../api/src/games/stories/murder_express_v3_ch2.json");
  const ch3 = require("../api/src/games/stories/murder_express_v3_ch3.json");
  const court = require("../api/src/games/stories/court_treason_v3.json");
  const manor = require("../api/src/games/stories/haunted_manor_v3.json");

  assert.equal(storyEngine.hasCampaign("murder_express_v3"), true);
  assert.equal(storyEngine.hasCampaign("court_treason_v3"), false);
  assert.equal(storyEngine.hasCampaign("haunted_manor_v3"), false);
  assert.equal(storyEngine.getCampaignChapters("murder_express_v3").length, 3);

  const v2 = graph.validateGraph(ch2, { strictText: true });
  assert.equal(v2.ok, true, v2.errors.join("\n"));
  assert.deepEqual(v2.warnings, [], v2.warnings.join("\n"));

  const v3 = graph.validateGraph(ch3, { strictText: true });
  assert.equal(v3.ok, true, v3.errors.join("\n"));
  assert.deepEqual(v3.warnings, [], v3.warnings.join("\n"));

  const vc = graph.validateCampaign([ch1, ch2, ch3], { strictText: true });
  assert.equal(vc.ok, true, vc.errors.join("\n"));

  // 5-Graphen Anti-Reskin: alle 5 Graphen müssen paarweise verschiedene Signaturen haben
  const allFive = [ch1, ch2, ch3, court, manor];
  const sigs = allFive.map((s) => graph.graphSignature(s));
  assert.equal(new Set(sigs).size, 5, `Alle 5 Graphen müssen paarweise verschieden sein:\n${sigs.join("\n")}`);

  // Kapitel 2 muss sich mechanisch von Kapitel 1 unterscheiden (escape + room_split + discuss)
  assert.equal(ch2.mechanics.mode, "escape");
  assert.ok(Object.values(ch2.nodes).some((n) => n.interaction.mode === "room_split"));
  assert.ok(Object.values(ch2.nodes).filter((n) => n.discuss).length >= 3);

  // Kapitel 3: mindestens 6 Enden + letztes bedingungslos + mind. 3 discuss-Knoten
  assert.ok(ch3.endings.length >= 6, `Kapitel 3 braucht >= 6 Enden (hat ${ch3.endings.length})`);
  assert.equal((ch3.endings[ch3.endings.length - 1].conditions || []).length, 0);
  assert.ok(Object.values(ch3.nodes).filter((n) => n.discuss).length >= 3);

  // Apple 1.4.3: pro neuem Kapitel max. 3 freiwillige Trink-Hooks (sips > 0), max 2 Schlucke, immer Joker + Alternative
  for (const ch of [ch2, ch3]) {
    const drinkingNodes = Object.values(ch.nodes).filter((n) => n.drinkingHook && n.drinkingHook.sips > 0);
    assert.ok(
      drinkingNodes.length <= 3,
      `${ch.id}: höchstens 3 Trink-Hooks pro Kapitel (hat ${drinkingNodes.length})`
    );
    for (const n of Object.values(ch.nodes)) {
      if (!n.drinkingHook) continue;
      assert.ok(n.drinkingHook.sips <= 2, `${ch.id}/${n.id}: max 2 Schlucke`);
      assert.equal(n.drinkingHook.jokerAllowed, true, `${ch.id}/${n.id}: jokerAllowed muss true sein`);
      assert.ok(
        typeof n.drinkingHook.alternativeLabel === "string" && n.drinkingHook.alternativeLabel.length > 0,
        `${ch.id}/${n.id}: alternativeLabel erforderlich`
      );
    }
  }
});

test("Express Kampagne 3-Kapitel-Simulation (4, 6 und 8 Spieler): Ch1 -> Carryover -> Ch2 -> Carryover -> Ch3 -> Finale", () => {
  const ch1 = require("../api/src/games/stories/murder_express_v3.json");
  const ch2 = require("../api/src/games/stories/murder_express_v3_ch2.json");
  const ch3 = require("../api/src/games/stories/murder_express_v3_ch3.json");

  function playChapter(story, players, seatOrder, caseSetup, carryover) {
    const gs = graph.createGraphState(story, players, seatOrder, caseSetup, carryover);
    const total = graph.totalRoundsOf(story);
    let fin = null;
    for (let r = 1; r <= total; r++) {
      const pub = graph.publicNodeState(gs, players);
      const mode = pub.interaction.mode;
      const isPlayerVote = mode === "suspect_vote" || (mode === "council_vote" && pub.interaction.voteTarget === "player");
      for (const p of players) {
        if (isPlayerVote) {
          const target = players.find((x) => x.roleId === "murderer") || players[0];
          const pick = target.id === p.id ? players.find((x) => x.id !== p.id) : target;
          graph.submitChoice(story, gs, players, p.id, { targetPlayerId: pick.id });
        } else {
          const choices = pub.interaction.choices;
          const pick = mode === "room_split" ? choices[players.indexOf(p) % choices.length] : choices[0];
          graph.submitChoice(story, gs, players, p.id, { choiceId: pick.id });
        }
      }
      graph.resolveNode(story, gs, players);
      const adv = graph.advanceGraph(story, gs, players);
      if (adv.ended) fin = adv.ending;
    }
    assert.ok(fin && fin.endingId, `${story.id}: muss mit gültigem Ende abschließen`);
    return { gs, ending: fin };
  }

  for (const n of [4, 6, 8]) {
    const players = Array.from({ length: n }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Gast${i + 1}`,
      points: 0,
      sipsTaken: 0,
    }));
    const { assignments, seatOrder, caseSetup } = graph.assignGraphRoles(ch1, players);
    for (const a of assignments) Object.assign(players.find((p) => p.id === a.playerId), a);

    const res1 = playChapter(ch1, players, seatOrder, caseSetup, null);
    const co1 = graph.extractCarryover(ch1, res1.gs, players, res1.ending, 1);
    assert.ok(Buffer.byteLength(JSON.stringify(co1), "utf8") < 4096);

    const res2 = playChapter(ch2, players, seatOrder, caseSetup, co1);
    const co2 = graph.extractCarryover(ch2, res2.gs, players, res2.ending, 2);
    assert.ok(Buffer.byteLength(JSON.stringify(co2), "utf8") < 4096);
    assert.ok(co2.flags.some((f) => f.startsWith("k1_")), "Kapitel-1-Flags bleiben bis Kapitel 3 erhalten");

    const res3 = playChapter(ch3, players, seatOrder, caseSetup, co2);
    assert.ok(res3.ending.endingId, `n=${n}: Kapitel 3 erreicht Kampagnen-Finale (${res3.ending.endingId})`);
  }
});

// ─── Etappe 6: Kerzenlicht-Balance-Fix im Haunted Manor ──────────────────────

test("Haunted Manor Kerzenlicht-Kurve: Start 70, kein +Licht auf Hooks, fehlerfrei 35–60, 1–2 Fehler < 35 in R4–R6", () => {
  const manor = require("../api/src/games/stories/haunted_manor_v3.json");
  assert.equal(manor.variables.licht, 70, "Startlicht muss 70 betragen");

  // Kein Trink-Hook darf positives Kerzenlicht gutschreiben
  for (const node of Object.values(manor.nodes)) {
    const gain = node.drinkingHook?.onComplete?.lichtDelta || 0;
    assert.ok(gain <= 0, `${node.id}: drinkingHook.onComplete darf kein +Licht geben (war ${gain})`);
    for (const b of node.branches) {
      const d = b.stateChanges?.lichtDelta ?? 0;
      assert.ok(d <= -5, `${node.id}/${b.id}: Grundverbrauch mindestens -5 Licht (war ${d})`);
    }
  }

  function simulateManor({ confirmHooks, wrongRounds = new Set() }) {
    const players = [
      { id: "p1", name: "Anna", points: 0, sipsTaken: 0 },
      { id: "p2", name: "Ben", points: 0, sipsTaken: 0 },
      { id: "p3", name: "Clara", points: 0, sipsTaken: 0 },
      { id: "p4", name: "David", points: 0, sipsTaken: 0 },
    ];
    const { assignments, seatOrder, caseSetup } = graph.assignGraphRoles(manor, players, {
      caseVariantId: "glockenschlaege",
    });
    for (const a of assignments) Object.assign(players.find((p) => p.id === a.playerId), a);
    const gs = graph.createGraphState(manor, players, seatOrder, caseSetup);

    const lightByRound = [];
    let fin = null;
    for (let r = 1; r <= 8; r++) {
      const pub = graph.publicNodeState(gs, players);
      if (confirmHooks && pub.drinkingHook) {
        for (const p of players) {
          const priv = graph.privateNodeState(gs, players, p.id);
          if (priv.hook?.isTarget) {
            graph.confirmHook(manor, gs, players, p.id, { payWith: "alternative" });
          }
        }
      }
      const ia = pub.interaction;
      if (ia.mode === "room_split") {
        // Auf alle Räume sauber aufteilen
        for (let i = 0; i < players.length; i++) {
          graph.submitChoice(manor, gs, players, players[i].id, {
            choiceId: ia.choices[i % ia.choices.length].id,
          });
        }
      } else if (wrongRounds.has(r)) {
        const wrongChoice =
          ia.choices.find((c) => c.id.includes("wrong") || c.id.includes("falsch") || c.id.includes("gewalt")) ||
          ia.choices[ia.choices.length - 1];
        for (const p of players) {
          graph.submitChoice(manor, gs, players, p.id, {
            choiceId: wrongChoice.id,
            ...(wrongChoice.requiresSipsOrJoker ? { payWith: "alternative" } : {}),
          });
        }
      } else {
        const rightChoice =
          ia.choices.find(
            (c) => c.id.includes("right") || c.id.includes("bann") || c.id === "tor_siegel_bergen"
          ) ||
          ia.choices.find((c) => !c.requiresSipsOrJoker) ||
          ia.choices[0];
        for (const p of players) {
          graph.submitChoice(manor, gs, players, p.id, {
            choiceId: rightChoice.id,
            ...(rightChoice.requiresSipsOrJoker ? { payWith: "alternative" } : {}),
          });
        }
      }
      graph.resolveNode(manor, gs, players);
      lightByRound.push({ round: r, licht: gs.variables.licht });
      const adv = graph.advanceGraph(manor, gs, players);
      if (adv.ended) fin = adv.ending;
    }
    return { lightByRound, finalLight: gs.variables.licht, ending: fin };
  }

  // 1. Fehlerfreier Co-Op-Lauf (mit & ohne Hook-Bestätigung): Ende strikt in 35–60 (nie 100!)
  const cleanWithHooks = simulateManor({ confirmHooks: true });
  const cleanNoHooks = simulateManor({ confirmHooks: false });
  assert.ok(
    cleanWithHooks.finalLight >= 35 && cleanWithHooks.finalLight <= 60,
    `Fehlerfreier Lauf (mit Hooks) muss bei 35–60 Licht enden (war ${cleanWithHooks.finalLight})`
  );
  assert.ok(
    cleanNoHooks.finalLight >= 35 && cleanNoHooks.finalLight <= 60,
    `Fehlerfreier Lauf (ohne Hooks) muss bei 35–60 Licht enden (war ${cleanNoHooks.finalLight})`
  );
  assert.equal(cleanWithHooks.ending.endingId, "fluch_gebrochen");

  // 2. Lauf mit 2 Fehlern (R3 + R5 falsch): fällt in R4–R6 unter 35 Licht
  const twoErrors = simulateManor({ confirmHooks: true, wrongRounds: new Set([3, 5]) });
  const r4to6 = twoErrors.lightByRound.filter((x) => x.round >= 4 && x.round <= 6);
  assert.ok(
    r4to6.some((x) => x.licht < 35),
    `Lauf mit 2 Fehlern muss in R4–R6 unter 35 Licht fallen (Verlauf: ${JSON.stringify(r4to6)})`
  );
});
