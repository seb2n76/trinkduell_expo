const crypto = require("crypto");
const { renderTemplate, shuffle } = require("./template");

/**
 * Story-Engine v3: kausaler Erzählgraph.
 *
 * Ersetzt für „Mord im Mitternachts-Express" den Storylet-Pool. Der Pool hatte
 * im Playtesting zwei Konstruktionsfehler, die sich nicht wegbalancieren
 * ließen:
 *
 *  1. Keine Kausalität. Eine zufällig gezogene Szene ist nie die Folge der
 *     vorigen Entscheidung — die Gruppe merkte, dass ihre Wahl nichts bewegt.
 *  2. Effekte pro Kopf. Wählten sechs Leute „Tatort absuchen", gab es sechsmal
 *     +2 Hinweise. Bei 4+ Spielern rissen die Variablen nach zwei, drei Runden
 *     die Endschwellen, und das Spiel brach ab.
 *
 * Daraus folgen die Gesetze dieses Moduls:
 *
 *  - Ein Durchlauf hat IMMER genau 10 Runden. Es gibt keinen Codepfad, auf dem
 *    eine Variable das Spiel früher beendet: der einzige Ausgang ist ein Ast
 *    eines Runde-10-Knotens, der auf EVALUATE_ENDING zeigt — und das prüft
 *    der Validator beim Laden.
 *  - Pro Runde wird genau EIN Ast ausgewertet, egal wie viele Leute abstimmen.
 *    Welcher, bestimmt die Reihenfolge der Äste: der erste passende gewinnt,
 *    der letzte ist immer `fallback`. Damit ist die Reihenfolge die
 *    resolutionRule — „Sabotage schlägt Mehrheit" heißt schlicht: der
 *    Sabotage-Ast steht oben.
 *  - Jede Variable hat ein Rundenbudget (ROUND_CAPS). Ast und Trink-Hook einer
 *    Runde teilen es sich; was darüber hinausgeht, verfällt.
 *
 * Wie storyEngine.js frei von Raumverwaltung: Definition und Zustand rein,
 * Ergebnis raus. Der Zustand (`gs`) ist reines JSON, damit gameRooms.js ihn
 * wie bisher bei jedem Phasenwechsel in die Datenbank schreiben kann.
 */

const TOTAL_ROUNDS = 10;
const END_NODE = "EVALUATE_ENDING";

const ALLEGIANCES = ["town", "traitor", "neutral"];
const MODES = ["majority_branch", "role_sabotage_check", "suspect_vote"];
const HOOK_TYPES = ["alibi_toast", "nerve_check", "interrogation_bailout", "secret_pact"];
const TRIGGER_TYPES = [
  "choice_majority",
  "choice_selected_by_any",
  "choice_threshold",
  "suspect_has_role",
  "suspect_has_allegiance",
  "fallback",
];

/** Wen ein Trink-Hook ohne eigene `targets`-Angabe betrifft. */
const DEFAULT_HOOK_TARGETS = {
  alibi_toast: "all",
  nerve_check: "all",
  interrogation_bailout: "suspect",
  secret_pact: "pair_random",
};

const DELTA_FIELDS = {
  panikDelta: "panik",
  hinweiseDelta: "hinweise",
  misstrauenDelta: "misstrauen",
};

/**
 * Wie weit sich eine Variable in EINER Runde insgesamt bewegen darf — Ast und
 * Trink-Hook zusammen. Hinweise sind bewusst auf +1 gedeckelt: zehn Runden
 * ergeben so höchstens zehn Hinweise, und die Endschwellen lassen sich
 * verlässlich setzen.
 */
const ROUND_CAPS = {
  panik: [-15, 20],
  hinweise: [-1, 1],
  misstrauen: [-15, 20],
};

const DEFAULT_VARIABLES = { panik: 0, hinweise: 0, misstrauen: 0 };
const DEFAULT_BOUNDS = { panik: [0, 100], hinweise: [0, 10], misstrauen: [0, 100] };
const DEFAULT_JOKERS = 2;
const MAX_SIPS = 5;
const MAX_ENDING_SIPS = 10;
const MAX_ENDING_POINTS = 150;

/** Soll-Längen in Wörtern. Beim Laden nur Warnung, im Content-Test Pflicht. */
const TEXT_LIMITS = {
  publicNarrative: [130, 180],
  resolutionText: [60, 90],
  secretText: [40, 70],
};

const STATE_CHANGE_KEYS = new Set([
  ...Object.keys(DELTA_FIELDS),
  "setFlags",
  "clearFlags",
  "grantPlayerFlags",
  "rememberEvent",
]);

const CONDITION_KEYS = new Set([
  "var",
  "atLeast",
  "atMost",
  "flag",
  "notFlag",
  "suspectRole",
  "suspectAllegiance",
  "noSuspect",
  "minPlayers",
]);

/** Platzhalter, die nur auf dem eigenen Handy stehen dürfen. */
const PRIVATE_TOKEN = /\{\{\s*(rolePlayer|pactPartner)\b/;

function actOfRound(round) {
  if (round <= 3) return 1;
  if (round <= 7) return 2;
  return 3;
}

function isGraphFormat(story) {
  return !!story && story.format === "graph" && !!story.nodes && typeof story.nodes === "object";
}

/** Wörter zählen; ein Platzhalter zählt als ein Wort (meist ein Name). */
function countWords(text) {
  if (typeof text !== "string") return 0;
  return text
    .replace(/\{\{[^}]+\}\}/g, " Name ")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// ─── Bedingungen ─────────────────────────────────────────────────────────────

function conditionHolds(cond, ctx) {
  if (!cond || typeof cond !== "object") return true;
  if (cond.var !== undefined) {
    const value = ctx.variables[cond.var] || 0;
    if (cond.atLeast !== undefined && value < cond.atLeast) return false;
    if (cond.atMost !== undefined && value > cond.atMost) return false;
  }
  if (cond.flag !== undefined && !ctx.flags.includes(cond.flag)) return false;
  if (cond.notFlag !== undefined && ctx.flags.includes(cond.notFlag)) return false;
  if (cond.suspectRole !== undefined && !(ctx.suspect && ctx.suspect.roleId === cond.suspectRole)) {
    return false;
  }
  if (
    cond.suspectAllegiance !== undefined &&
    !(ctx.suspect && ctx.suspect.allegiance === cond.suspectAllegiance)
  ) {
    return false;
  }
  if (cond.noSuspect === true && ctx.suspect) return false;
  if (cond.minPlayers !== undefined && ctx.playerCount < cond.minPlayers) return false;
  return true;
}

function conditionsHold(list, ctx) {
  return !Array.isArray(list) || list.every((c) => conditionHolds(c, ctx));
}

// ─── Validator ───────────────────────────────────────────────────────────────

/** Alle Flags, die irgendwo im Graphen gesetzt werden können. */
function collectProducedFlags(story) {
  const out = new Set();
  const fromChanges = (sc) => {
    if (!sc || typeof sc !== "object") return;
    for (const f of Array.isArray(sc.setFlags) ? sc.setFlags : []) out.add(f);
    for (const g of Array.isArray(sc.grantPlayerFlags) ? sc.grantPlayerFlags : []) {
      if (g && g.flag) out.add(g.flag);
    }
  };
  for (const node of Object.values(story.nodes || {})) {
    if (!node || typeof node !== "object") continue;
    for (const b of Array.isArray(node.branches) ? node.branches : []) fromChanges(b && b.stateChanges);
    const hook = node.drinkingHook;
    if (hook && typeof hook === "object") {
      fromChanges(hook.onComplete);
      fromChanges(hook.onSkip);
      if (hook.reward && hook.reward.grantFlag) out.add(hook.reward.grantFlag);
    }
  }
  return out;
}

function isValidHookTarget(spec, roleIds) {
  if (["all", "suspect", "pair_random", "random_one"].includes(spec)) return true;
  return typeof spec === "string" && spec.startsWith("role:") && roleIds.has(spec.slice(5));
}

function isValidRecipient(spec, roleIds, choiceIds) {
  if (["all", "suspect", "hookTargets"].includes(spec)) return true;
  if (typeof spec !== "string") return false;
  if (spec.startsWith("role:")) return roleIds.has(spec.slice(5));
  if (spec.startsWith("choosers:")) return !!choiceIds && choiceIds.has(spec.slice(9));
  return false;
}

function isValidWho(spec, roleIds) {
  if (["all", "winners", "losers", "suspect"].includes(spec)) return true;
  if (typeof spec !== "string") return false;
  if (spec.startsWith("role:")) return roleIds.has(spec.slice(5));
  if (spec.startsWith("allegiance:")) return ALLEGIANCES.includes(spec.slice(11));
  return false;
}

/**
 * Prüft einen Story-Graphen vollständig.
 *
 * Strukturfehler (tote Verweise, Rundensprünge, fehlender Fallback, Effekte
 * über dem Rundenbudget, verratene Geheimnisse) sind immer Fehler — eine
 * solche Story wird gar nicht erst geladen. Textlängen sind beim Laden nur
 * Warnungen und werden mit `{ strictText: true }` zu Fehlern; so prüft der
 * Content-Test das fertige Pack.
 *
 * @returns {{ ok: boolean, errors: string[], warnings: string[] }}
 */
function validateGraph(story, options = {}) {
  const strictText = !!options.strictText;
  const errors = [];
  const warnings = [];
  const fail = (msg) => errors.push(msg);
  const textIssue = (msg) => (strictText ? errors : warnings).push(msg);

  if (!story || typeof story !== "object") {
    return { ok: false, errors: ["Story ist kein Objekt."], warnings };
  }
  if (!story.id) fail("Story: `id` fehlt.");
  if (!story.title) fail("Story: `title` fehlt.");
  if (!Number.isInteger(story.minPlayers) || story.minPlayers < 2) {
    fail("Story: `minPlayers` muss eine ganze Zahl ≥ 2 sein.");
  }
  if (!Number.isInteger(story.maxPlayers) || story.maxPlayers < story.minPlayers) {
    fail("Story: `maxPlayers` muss eine ganze Zahl ≥ minPlayers sein.");
  }
  if (
    story.jokersPerPlayer !== undefined &&
    (!Number.isInteger(story.jokersPerPlayer) || story.jokersPerPlayer < 0)
  ) {
    fail("Story: `jokersPerPlayer` muss eine ganze Zahl ≥ 0 sein.");
  }

  const knownVars = new Set([...Object.keys(DEFAULT_VARIABLES), ...Object.keys(story.variables || {})]);

  // ── Rollen ──────────────────────────────────────────────────────────────
  const roles = Array.isArray(story.roles) ? story.roles : [];
  const roleIds = new Set();
  if (roles.length === 0) fail("Story: `roles` fehlt oder ist leer.");
  roles.forEach((r, i) => {
    const where = `Rolle #${i + 1}${r && r.id ? ` (${r.id})` : ""}`;
    if (!r || !r.id) {
      fail(`${where}: \`id\` fehlt.`);
      return;
    }
    if (roleIds.has(r.id)) fail(`${where}: doppelte id.`);
    roleIds.add(r.id);
    if (!r.name) fail(`${where}: \`name\` fehlt.`);
    if (!r.secretPrompt) fail(`${where}: \`secretPrompt\` fehlt.`);
    if (!ALLEGIANCES.includes(r.allegiance)) {
      fail(`${where}: \`allegiance\` muss eine von ${ALLEGIANCES.join(", ")} sein.`);
    }
  });
  if (roles.length > 0) {
    const coreTraitor = roles.some(
      (r) => r && r.allegiance === "traitor" && !r.filler && !((r.minPlayers || 0) > story.minPlayers)
    );
    if (!coreTraitor) fail("Story: Es braucht eine Verräter-Rolle, die schon bei minPlayers vergeben wird.");
    const hasFiller = roles.some((r) => r && r.filler);
    const coreCount = roles.filter((r) => r && !r.filler).length;
    if (!hasFiller && coreCount < story.maxPlayers) {
      fail("Story: Ohne Füllrolle (`filler: true`) reichen die Rollen nicht für maxPlayers.");
    }
  }

  const nodes = story.nodes && typeof story.nodes === "object" ? story.nodes : {};
  const nodeIds = Object.keys(nodes);
  if (nodeIds.length === 0) fail("Story: `nodes` fehlt oder ist leer.");

  const producedFlags = collectProducedFlags(story);

  const checkConditions = (where, list) => {
    if (list === undefined) return;
    if (!Array.isArray(list)) {
      fail(`${where}: Bedingungen müssen ein Array sein.`);
      return;
    }
    list.forEach((c, i) => {
      const w = `${where} Bedingung #${i + 1}`;
      if (!c || typeof c !== "object") {
        fail(`${w}: kein Objekt.`);
        return;
      }
      for (const key of Object.keys(c)) {
        if (!CONDITION_KEYS.has(key)) fail(`${w}: unbekanntes Feld \`${key}\`.`);
      }
      if (c.var !== undefined && !knownVars.has(c.var)) fail(`${w}: unbekannte Variable \`${c.var}\`.`);
      if ((c.atLeast !== undefined || c.atMost !== undefined) && c.var === undefined) {
        fail(`${w}: atLeast/atMost ohne \`var\`.`);
      }
      for (const key of ["flag", "notFlag"]) {
        if (c[key] !== undefined && !producedFlags.has(c[key])) {
          fail(`${w}: Flag \`${c[key]}\` wird nirgends gesetzt.`);
        }
      }
      if (c.suspectRole !== undefined && !roleIds.has(c.suspectRole)) {
        fail(`${w}: unbekannte Rolle \`${c.suspectRole}\`.`);
      }
      if (c.suspectAllegiance !== undefined && !ALLEGIANCES.includes(c.suspectAllegiance)) {
        fail(`${w}: unbekannte Gesinnung \`${c.suspectAllegiance}\`.`);
      }
    });
  };

  const checkStateChanges = (where, sc, choiceIds) => {
    if (!sc || typeof sc !== "object" || Array.isArray(sc)) {
      fail(`${where}: stateChanges muss ein Objekt sein.`);
      return;
    }
    for (const key of Object.keys(sc)) {
      if (!STATE_CHANGE_KEYS.has(key)) fail(`${where}: unbekanntes Feld \`${key}\` in stateChanges.`);
    }
    for (const [field, name] of Object.entries(DELTA_FIELDS)) {
      if (sc[field] === undefined) continue;
      const [min, max] = ROUND_CAPS[name];
      if (typeof sc[field] !== "number" || !Number.isFinite(sc[field])) {
        fail(`${where}: \`${field}\` ist keine Zahl.`);
      } else if (sc[field] < min || sc[field] > max) {
        fail(`${where}: \`${field}\` = ${sc[field]} liegt außerhalb des Rundenbudgets ${min} … +${max}.`);
      }
    }
    for (const key of ["setFlags", "clearFlags"]) {
      if (sc[key] !== undefined && !(Array.isArray(sc[key]) && sc[key].every((f) => typeof f === "string" && f))) {
        fail(`${where}: \`${key}\` muss eine Liste nicht-leerer Strings sein.`);
      }
    }
    if (sc.grantPlayerFlags !== undefined) {
      if (!Array.isArray(sc.grantPlayerFlags)) {
        fail(`${where}: \`grantPlayerFlags\` muss ein Array sein.`);
      } else {
        sc.grantPlayerFlags.forEach((g, i) => {
          if (!g || !g.flag) fail(`${where}: grantPlayerFlags[${i}] ohne \`flag\`.`);
          if (!g || !isValidRecipient(g.to, roleIds, choiceIds)) {
            fail(`${where}: grantPlayerFlags[${i}].to = \`${g && g.to}\` ist kein gültiger Empfänger.`);
          }
        });
      }
    }
    if (sc.rememberEvent !== undefined) {
      const ev = sc.rememberEvent;
      if (!ev || typeof ev.kind !== "string" || !ev.kind || typeof ev.text !== "string" || !ev.text) {
        fail(`${where}: \`rememberEvent\` braucht \`kind\` und \`text\`.`);
      } else {
        checkPublicText(`${where} rememberEvent`, ev.text);
      }
    }
  };

  function checkPublicText(where, text) {
    if (typeof text === "string" && PRIVATE_TOKEN.test(text)) {
      fail(`${where}: öffentlicher Text enthält einen privaten Platzhalter ({{rolePlayer}}/{{pactPartner}}).`);
    }
  }

  const checkLength = (where, field, text) => {
    const [min, max] = TEXT_LIMITS[field];
    const n = countWords(text);
    if (n < min || n > max) textIssue(`${where}: ${field} hat ${n} Wörter (Soll ${min}–${max}).`);
  };

  // ── Start ───────────────────────────────────────────────────────────────
  const start = nodes[story.startNodeId];
  if (!start) {
    fail(`Story: startNodeId \`${story.startNodeId}\` existiert nicht.`);
  } else if (start.round !== 1) {
    fail(`Story: Der Startknoten muss in Runde 1 liegen, liegt aber in Runde ${start.round}.`);
  }

  // ── Knoten ──────────────────────────────────────────────────────────────
  for (const id of nodeIds) {
    const node = nodes[id];
    const where = `Knoten ${id}`;
    if (!node || typeof node !== "object") {
      fail(`${where}: kein Objekt.`);
      continue;
    }
    if (node.id !== id) fail(`${where}: \`id\` stimmt nicht mit dem Schlüssel überein.`);
    if (!Number.isInteger(node.round) || node.round < 1 || node.round > TOTAL_ROUNDS) {
      fail(`${where}: \`round\` muss eine ganze Zahl von 1 bis ${TOTAL_ROUNDS} sein.`);
      continue;
    }
    if (node.act !== actOfRound(node.round)) {
      fail(`${where}: Runde ${node.round} gehört zu Akt ${actOfRound(node.round)}, nicht zu Akt ${node.act}.`);
    }
    if (!node.title) fail(`${where}: \`title\` fehlt.`);
    if (!node.publicNarrative) {
      fail(`${where}: \`publicNarrative\` fehlt.`);
    } else {
      checkPublicText(`${where} publicNarrative`, node.publicNarrative);
      checkLength(where, "publicNarrative", node.publicNarrative);
    }

    // Geheimwissen
    if (!Array.isArray(node.privateInsights)) {
      fail(`${where}: \`privateInsights\` muss ein Array sein (darf leer sein).`);
    } else {
      node.privateInsights.forEach((ins, i) => {
        const w = `${where} privateInsights[${i}]`;
        if (!ins || !ins.secretText) {
          fail(`${w}: \`secretText\` fehlt.`);
          return;
        }
        checkLength(w, "secretText", ins.secretText);
        if (!ins.forRole && !ins.requiresFlag) {
          fail(`${w}: braucht \`forRole\` oder \`requiresFlag\` — sonst ist es kein Geheimwissen.`);
        }
        if (ins.forRole && !roleIds.has(ins.forRole)) fail(`${w}: unbekannte Rolle \`${ins.forRole}\`.`);
        if (ins.requiresFlag && !producedFlags.has(ins.requiresFlag)) {
          fail(`${w}: Flag \`${ins.requiresFlag}\` wird nirgends gesetzt.`);
        }
      });
    }

    // Trink-Hook
    const hook = node.drinkingHook;
    if (!hook || typeof hook !== "object") {
      fail(`${where}: \`drinkingHook\` fehlt.`);
    } else {
      if (!HOOK_TYPES.includes(hook.type)) fail(`${where}: unbekannter drinkingHook.type \`${hook.type}\`.`);
      if (!hook.publicInstruction) {
        fail(`${where}: drinkingHook.publicInstruction fehlt.`);
      } else {
        checkPublicText(`${where} drinkingHook.publicInstruction`, hook.publicInstruction);
        if (hook.type === "secret_pact" && /\{\{\s*hookTarget/.test(hook.publicInstruction)) {
          fail(`${where}: Die öffentliche Anweisung eines geheimen Pakts darf die Partner nicht nennen.`);
        }
      }
      if (!Number.isInteger(hook.sips) || hook.sips < 0 || hook.sips > MAX_SIPS) {
        fail(`${where}: drinkingHook.sips muss eine ganze Zahl von 0 bis ${MAX_SIPS} sein.`);
      }
      if (typeof hook.jokerAllowed !== "boolean") fail(`${where}: drinkingHook.jokerAllowed muss boolean sein.`);
      if (hook.targets !== undefined && !isValidHookTarget(hook.targets, roleIds)) {
        fail(`${where}: drinkingHook.targets = \`${hook.targets}\` ist ungültig.`);
      }
      if (hook.type === "secret_pact" && !hook.privateInstruction) {
        fail(`${where}: Ein geheimer Pakt braucht \`privateInstruction\` für die beiden Partner.`);
      }
      if (hook.privateInstruction !== undefined && typeof hook.privateInstruction !== "string") {
        fail(`${where}: drinkingHook.privateInstruction muss ein String sein.`);
      }
      if (hook.reward !== undefined && (!hook.reward || (!hook.reward.secretText && !hook.reward.grantFlag))) {
        fail(`${where}: drinkingHook.reward braucht \`secretText\` oder \`grantFlag\`.`);
      }
      for (const key of ["onComplete", "onSkip"]) {
        if (hook[key] !== undefined) checkStateChanges(`${where} drinkingHook.${key}`, hook[key], null);
      }
    }

    // Interaktion
    const ia = node.interaction;
    const choiceIds = new Set();
    const publicIds = new Set();
    if (!ia || typeof ia !== "object") {
      fail(`${where}: \`interaction\` fehlt.`);
    } else {
      if (!MODES.includes(ia.mode)) fail(`${where}: unbekannter interaction.mode \`${ia.mode}\`.`);
      if (!Number.isInteger(ia.deadlineSec) || ia.deadlineSec < 15 || ia.deadlineSec > 600) {
        fail(`${where}: interaction.deadlineSec muss 15–600 Sekunden betragen.`);
      }
      if (!ia.discussionPrompt) {
        fail(`${where}: interaction.discussionPrompt fehlt.`);
      } else {
        checkPublicText(`${where} discussionPrompt`, ia.discussionPrompt);
      }

      if (!Array.isArray(ia.choices)) {
        fail(`${where}: interaction.choices muss ein Array sein.`);
      } else if (ia.mode === "suspect_vote") {
        if (ia.choices.length > 0) fail(`${where}: suspect_vote stimmt über Spieler ab und hat keine choices.`);
      } else {
        let secretCount = 0;
        let unconditionalPublic = 0;
        for (const c of ia.choices) {
          if (!c || !c.id) {
            fail(`${where}: Wahl ohne \`id\`.`);
            continue;
          }
          if (choiceIds.has(c.id)) fail(`${where}: doppelte Wahl-id \`${c.id}\`.`);
          choiceIds.add(c.id);
          if (!c.label) fail(`${where}: Wahl \`${c.id}\` hat kein label.`);
          if (c.onlyForRole) {
            secretCount += 1;
            if (!roleIds.has(c.onlyForRole)) fail(`${where}: Wahl \`${c.id}\` nennt unbekannte Rolle.`);
            if (!c.coverAs) {
              fail(`${where}: Geheime Wahl \`${c.id}\` braucht \`coverAs\` — sonst verrät die Auszählung sie.`);
            }
          } else {
            publicIds.add(c.id);
            checkPublicText(`${where} Wahl ${c.id}`, c.label);
            if (!c.requires) unconditionalPublic += 1;
          }
          if (
            c.requiresSipsOrJoker !== undefined &&
            (!Number.isInteger(c.requiresSipsOrJoker) || c.requiresSipsOrJoker < 1 || c.requiresSipsOrJoker > MAX_SIPS)
          ) {
            fail(`${where}: Wahl \`${c.id}\`: requiresSipsOrJoker muss 1–${MAX_SIPS} sein.`);
          }
          checkConditions(`${where} Wahl ${c.id}`, c.requires);
        }
        for (const c of ia.choices) {
          if (c && c.onlyForRole && c.coverAs && !publicIds.has(c.coverAs)) {
            fail(`${where}: Wahl \`${c.id}\`: coverAs \`${c.coverAs}\` ist keine öffentliche Wahl.`);
          }
        }
        if (unconditionalPublic < 2) {
          fail(`${where}: braucht mindestens zwei öffentliche Optionen ohne Bedingung.`);
        }
        if (ia.mode === "role_sabotage_check" && secretCount === 0) {
          fail(`${where}: role_sabotage_check ohne geheime Rollen-Wahl.`);
        }
      }
    }

    // Äste
    const branches = node.branches;
    if (!Array.isArray(branches) || branches.length === 0) {
      fail(`${where}: \`branches\` fehlt oder ist leer.`);
      continue;
    }
    const mode = ia && ia.mode;
    const branchIds = new Set();
    branches.forEach((b, i) => {
      const w = `${where} Ast ${(b && b.id) || `#${i + 1}`}`;
      if (!b || typeof b !== "object") {
        fail(`${w}: kein Objekt.`);
        return;
      }
      if (!b.id) fail(`${w}: \`id\` fehlt.`);
      else if (branchIds.has(b.id)) fail(`${w}: doppelte id.`);
      branchIds.add(b.id);

      const t = b.trigger;
      if (!t || !TRIGGER_TYPES.includes(t.type)) {
        fail(`${w}: unbekannter Trigger \`${t && t.type}\`.`);
      } else {
        switch (t.type) {
          case "choice_majority":
          case "choice_threshold":
            if (mode === "suspect_vote") fail(`${w}: ${t.type} passt nicht zu suspect_vote.`);
            else if (!publicIds.has(t.choiceId)) fail(`${w}: kennt keine öffentliche Wahl \`${t.choiceId}\`.`);
            if (t.type === "choice_threshold" && !(typeof t.minShare === "number" && t.minShare > 0 && t.minShare <= 1)) {
              fail(`${w}: choice_threshold braucht minShare in (0, 1].`);
            }
            break;
          case "choice_selected_by_any":
            if (mode === "suspect_vote") fail(`${w}: ${t.type} passt nicht zu suspect_vote.`);
            else if (!choiceIds.has(t.choiceId)) fail(`${w}: kennt keine Wahl \`${t.choiceId}\`.`);
            break;
          case "suspect_has_role":
            if (mode !== "suspect_vote") fail(`${w}: ${t.type} geht nur mit suspect_vote.`);
            if (!roleIds.has(t.roleId)) fail(`${w}: unbekannte Rolle \`${t.roleId}\`.`);
            break;
          case "suspect_has_allegiance":
            if (mode !== "suspect_vote") fail(`${w}: ${t.type} geht nur mit suspect_vote.`);
            if (!ALLEGIANCES.includes(t.allegiance)) fail(`${w}: unbekannte Gesinnung \`${t.allegiance}\`.`);
            break;
          case "fallback":
            if (i !== branches.length - 1) fail(`${w}: \`fallback\` muss der letzte Ast sein.`);
            if (b.conditions) fail(`${w}: \`fallback\` darf keine Bedingungen haben.`);
            break;
          default:
            break;
        }
      }
      checkConditions(w, b.conditions);

      if (!b.resolutionText) {
        fail(`${w}: \`resolutionText\` fehlt.`);
      } else {
        checkPublicText(`${w} resolutionText`, b.resolutionText);
        checkLength(w, "resolutionText", b.resolutionText);
      }
      if (b.stateChanges !== undefined) checkStateChanges(w, b.stateChanges, choiceIds);

      if (node.round === TOTAL_ROUNDS) {
        if (b.nextNodeId !== END_NODE) fail(`${w}: Runde ${TOTAL_ROUNDS} muss auf ${END_NODE} zeigen.`);
      } else if (b.nextNodeId === END_NODE) {
        fail(`${w}: Vor Runde ${TOTAL_ROUNDS} darf kein Ast das Spiel beenden.`);
      } else {
        const next = nodes[b.nextNodeId];
        if (!next) {
          fail(`${w}: nextNodeId \`${b.nextNodeId}\` existiert nicht.`);
        } else if (next.round !== node.round + 1) {
          fail(`${w}: springt von Runde ${node.round} nach Runde ${next.round}; erlaubt ist nur ${node.round + 1}.`);
        }
      }
    });
    const last = branches[branches.length - 1];
    if (!last || !last.trigger || last.trigger.type !== "fallback") {
      fail(`${where}: Der letzte Ast muss \`fallback\` sein — sonst kann eine Runde ohne Folge enden.`);
    }
    for (const cid of publicIds) {
      const referenced = branches.some((b) => b && b.trigger && b.trigger.choiceId === cid);
      if (!referenced) warnings.push(`${where}: Wahl \`${cid}\` hat keinen eigenen Ast und landet immer im Fallback.`);
    }
  }

  // ── Erreichbarkeit ──────────────────────────────────────────────────────
  if (start) {
    const seen = new Set([story.startNodeId]);
    const queue = [story.startNodeId];
    while (queue.length > 0) {
      const n = nodes[queue.shift()];
      for (const b of n && Array.isArray(n.branches) ? n.branches : []) {
        if (b && nodes[b.nextNodeId] && !seen.has(b.nextNodeId)) {
          seen.add(b.nextNodeId);
          queue.push(b.nextNodeId);
        }
      }
    }
    for (const id of nodeIds) {
      if (!seen.has(id)) fail(`Knoten ${id}: vom Start aus nicht erreichbar.`);
    }
  }

  // ── Enden ───────────────────────────────────────────────────────────────
  const endings = Array.isArray(story.endings) ? story.endings : [];
  if (endings.length === 0) fail("Story: `endings` fehlt oder ist leer.");
  const endingIds = new Set();
  endings.forEach((e, i) => {
    const w = `Ende ${(e && e.id) || `#${i + 1}`}`;
    if (!e || typeof e !== "object") {
      fail(`${w}: kein Objekt.`);
      return;
    }
    if (!e.id) fail(`${w}: \`id\` fehlt.`);
    else if (endingIds.has(e.id)) fail(`${w}: doppelte id.`);
    endingIds.add(e.id);
    if (!e.title) fail(`${w}: \`title\` fehlt.`);
    if (!e.summary) fail(`${w}: \`summary\` fehlt.`);
    if (!e.winnerTeam) fail(`${w}: \`winnerTeam\` fehlt.`);
    if (![...ALLEGIANCES, "none"].includes(e.winnerAllegiance)) {
      fail(`${w}: \`winnerAllegiance\` muss town, traitor, neutral oder none sein.`);
    }
    checkConditions(w, e.conditions);
    for (const [j, pen] of (Array.isArray(e.penalties) ? e.penalties : []).entries()) {
      if (!pen || !isValidWho(pen.who, roleIds)) fail(`${w}: penalties[${j}].who ist ungültig.`);
      if (!pen || !Number.isInteger(pen.sips) || pen.sips < 1 || pen.sips > MAX_ENDING_SIPS) {
        fail(`${w}: penalties[${j}].sips muss 1–${MAX_ENDING_SIPS} sein.`);
      }
    }
    for (const [j, rw] of (Array.isArray(e.rewards) ? e.rewards : []).entries()) {
      if (!rw || !isValidWho(rw.who, roleIds)) fail(`${w}: rewards[${j}].who ist ungültig.`);
      if (!rw || !Number.isInteger(rw.points) || rw.points < 0 || rw.points > MAX_ENDING_POINTS) {
        fail(`${w}: rewards[${j}].points muss 0–${MAX_ENDING_POINTS} sein.`);
      }
    }
  });
  const lastEnding = endings[endings.length - 1];
  if (lastEnding && Array.isArray(lastEnding.conditions) && lastEnding.conditions.length > 0) {
    fail("Story: Das letzte Ende darf keine Bedingungen haben — es fängt alle übrigen Verläufe auf.");
  }

  return { ok: errors.length === 0, errors, warnings };
}

// ─── Laufzeit: Hilfen ────────────────────────────────────────────────────────

function nodeOf(story, gs) {
  return story.nodes[gs.nodeId] || null;
}

function nameOf(players, id) {
  const p = players.find((x) => x.id === id);
  return p ? p.name : null;
}

function hasFlag(gs, playerId, flag) {
  return (gs.playerFlags[playerId] || []).includes(flag) || gs.flags.includes(flag);
}

function addPlayerFlag(gs, playerId, flag) {
  const list = gs.playerFlags[playerId] || (gs.playerFlags[playerId] = []);
  if (!list.includes(flag)) list.push(flag);
}

function conditionCtx(gs, players) {
  return {
    variables: gs.variables,
    flags: gs.flags,
    suspect: players.find((p) => p.id === gs.lastSuspectId) || null,
    playerCount: players.length,
  };
}

/**
 * Kontext für die Platzhalter. `{{player:N}}` folgt der Sitzordnung, die beim
 * Start einmal gemischt wurde — unabhängig von der Rollenverteilung, sonst
 * stünde der Mörder (erste Kernrolle) immer auf Platz 1.
 *
 * `roleHolders` kommt nur in private Texte. Öffentliche Texte bekommen es gar
 * nicht erst, auch wenn der Validator `{{rolePlayer}}` dort schon ablehnt.
 */
function templateCtx(gs, players, { isPrivate = false } = {}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const seated = gs.seatOrder.map((id) => byId.get(id) || { id, name: null });
  const suspect = byId.get(gs.lastSuspectId);
  const ctx = {
    players: seated,
    variables: gs.variables,
    memory: gs.memory,
    suspect: suspect ? suspect.name : null,
  };
  if (isPrivate) {
    ctx.roleHolders = {};
    for (const p of players) {
      if (p.roleId && !ctx.roleHolders[p.roleId]) ctx.roleHolders[p.roleId] = p.name;
    }
  }
  return ctx;
}

function resolveHookTargets(hookDef, gs, players) {
  const ids = players.map((p) => p.id);
  if (ids.length === 0) return [];
  const spec = hookDef.targets || DEFAULT_HOOK_TARGETS[hookDef.type];
  if (spec === "all") return ids;
  if (spec === "pair_random") return shuffle(ids).slice(0, 2);
  if (spec === "random_one") return [ids[crypto.randomInt(ids.length)]];
  if (spec === "suspect") {
    // Noch niemand verdächtigt: das Los entscheidet, wer ins Verhör muss.
    return gs.lastSuspectId && ids.includes(gs.lastSuspectId)
      ? [gs.lastSuspectId]
      : [ids[crypto.randomInt(ids.length)]];
  }
  if (typeof spec === "string" && spec.startsWith("role:")) {
    const roleId = spec.slice(5);
    return players.filter((p) => p.roleId === roleId).map((p) => p.id);
  }
  return [];
}

function recipientsOf(spec, gs, players) {
  if (spec === "all") return players.map((p) => p.id);
  if (spec === "suspect") return gs.lastSuspectId ? [gs.lastSuspectId] : [];
  if (spec === "hookTargets") return gs.hook ? [...gs.hook.targetIds] : [];
  if (spec.startsWith("role:")) {
    const roleId = spec.slice(5);
    return players.filter((p) => p.roleId === roleId).map((p) => p.id);
  }
  if (spec.startsWith("choosers:")) {
    const choiceId = spec.slice(9);
    return players
      .filter((p) => gs.submissions[p.id] && gs.submissions[p.id].choiceId === choiceId)
      .map((p) => p.id);
  }
  return [];
}

/**
 * Wendet ein Effekt-Paket an — gedeckelt durch das Rundenbudget.
 * Mehrfaches Anwenden in derselben Runde (Ast + Hook) teilt sich das Budget.
 */
function applyStateChanges(story, gs, players, sc) {
  if (!sc) return;
  const bounds = { ...DEFAULT_BOUNDS, ...(story.variableBounds || {}) };

  for (const [field, name] of Object.entries(DELTA_FIELDS)) {
    const delta = sc[field];
    if (typeof delta !== "number" || delta === 0) continue;
    const [capMin, capMax] = ROUND_CAPS[name];
    const used = gs.roundDeltas[name] || 0;
    const allowed = clamp(used + delta, capMin, capMax) - used;
    gs.roundDeltas[name] = used + allowed;
    const [lo, hi] = bounds[name] || [0, Number.POSITIVE_INFINITY];
    gs.variables[name] = clamp((gs.variables[name] || 0) + allowed, lo, hi);
  }

  for (const f of sc.setFlags || []) {
    if (!gs.flags.includes(f)) gs.flags.push(f);
  }
  if (Array.isArray(sc.clearFlags) && sc.clearFlags.length > 0) {
    gs.flags = gs.flags.filter((f) => !sc.clearFlags.includes(f));
  }
  for (const grant of sc.grantPlayerFlags || []) {
    for (const id of recipientsOf(grant.to, gs, players)) addPlayerFlag(gs, id, grant.flag);
  }
  if (sc.rememberEvent) {
    gs.memory.push({
      kind: sc.rememberEvent.kind,
      text: renderTemplate(sc.rememberEvent.text, templateCtx(gs, players)),
      round: gs.round,
    });
  }
}

/** Eindeutiger Spitzenreiter oder null (Gleichstand, keine Stimmen). */
function uniqueTop(counts) {
  let bestId = null;
  let best = 0;
  let tie = false;
  for (const [id, n] of Object.entries(counts)) {
    if (n > best) {
      best = n;
      bestId = id;
      tie = false;
    } else if (n === best) {
      tie = true;
    }
  }
  return best > 0 && !tie ? bestId : null;
}

/**
 * Zählt die Abgaben dieser Runde.
 *
 * Geheime Rollen-Wahlen zählen öffentlich als ihre `coverAs`-Wahl: die
 * Auszählung zeigt sechs Stimmen für „Abteil durchsuchen", obwohl der Mörder
 * in Wahrheit sabotiert hat. Wer am Tisch nachzählt, findet keinen Fehler.
 */
function computeTally(node, gs, players) {
  const counts = {};
  const selected = new Set();
  let submitted = 0;
  const defs = new Map((node.interaction.choices || []).map((c) => [c.id, c]));

  for (const p of players) {
    const sub = gs.submissions[p.id];
    if (!sub) continue;
    submitted += 1;
    if (node.interaction.mode === "suspect_vote") {
      counts[sub.targetPlayerId] = (counts[sub.targetPlayerId] || 0) + 1;
      continue;
    }
    const def = defs.get(sub.choiceId);
    if (!def) continue;
    selected.add(def.id);
    const shown = def.onlyForRole ? def.coverAs : def.id;
    counts[shown] = (counts[shown] || 0) + 1;
  }

  return { counts, selected, topId: uniqueTop(counts), eligible: players.length, submitted };
}

function triggerMatches(trigger, tally, players) {
  switch (trigger.type) {
    case "choice_majority":
      return tally.topId === trigger.choiceId;
    case "choice_selected_by_any":
      return tally.selected.has(trigger.choiceId);
    case "choice_threshold":
      return tally.eligible > 0 && (tally.counts[trigger.choiceId] || 0) / tally.eligible >= trigger.minShare;
    case "suspect_has_role": {
      const s = players.find((p) => p.id === tally.topId);
      return !!s && s.roleId === trigger.roleId;
    }
    case "suspect_has_allegiance": {
      const s = players.find((p) => p.id === tally.topId);
      return !!s && s.allegiance === trigger.allegiance;
    }
    case "fallback":
      return true;
    default:
      return false;
  }
}

function isHookComplete(hookDef, hookState, players) {
  if (!hookState) return false;
  const present = new Set(players.map((p) => p.id));
  const targets = hookState.targetIds.filter((id) => present.has(id));
  if (targets.length === 0) return false;
  const confirmed = targets.filter((id) => hookState.confirmations[id]);
  switch (hookDef.type) {
    case "nerve_check":
      return confirmed.length > 0;
    case "secret_pact":
      return targets.length >= 2 && confirmed.length === targets.length;
    default:
      return confirmed.length === targets.length;
  }
}

/**
 * Bezahlen mit Schlucken oder Joker. Ehrensystem: „sips" heißt, der Spieler
 * bestätigt, getrunken zu haben. Gezählt wird das wie bisher nur als
 * `sipsTaken` — die Getränke-Historie entsteht weiterhin nur aus eigenen
 * Einträgen.
 */
function pay(gs, player, method, sips, jokerAllowed) {
  if (method === "joker") {
    if (!jokerAllowed) throw new Error("JOKER_NOT_ALLOWED");
    if ((gs.jokers[player.id] || 0) <= 0) throw new Error("NO_JOKERS_LEFT");
    gs.jokers[player.id] -= 1;
    return "joker";
  }
  if (method === "sips") {
    player.sipsTaken = (player.sipsTaken || 0) + sips;
    return "sips";
  }
  throw new Error("PAYMENT_REQUIRED");
}

// ─── Laufzeit: öffentliche API ───────────────────────────────────────────────

/**
 * Verteilt die Rollen und mischt die Sitzordnung.
 *
 * Kernrollen (ohne `filler`) gehen in Definitionsreihenfolge an die gemischte
 * Spielerliste, sofern genug Leute da sind (`minPlayers` der Rolle). Der Rest
 * bekommt Füllrollen. Die Verräter-Rolle gehört deshalb nach oben.
 *
 * @returns {{ assignments: object[], seatOrder: string[] }}
 */
function assignGraphRoles(story, players) {
  const order = shuffle(players);
  const n = order.length;
  const core = story.roles.filter((r) => !r.filler && n >= (r.minPlayers || 0));
  const fillers = shuffle(story.roles.filter((r) => r.filler));
  const picked = order.map((p, i) => {
    if (i < core.length) return core[i];
    return fillers.length ? fillers[(i - core.length) % fillers.length] : null;
  });

  // Eigene Mischung für die Sitzordnung — siehe templateCtx.
  const seatOrder = shuffle(players).map((p) => p.id);

  const withRoles = order.map((p, i) => ({ ...p, roleId: picked[i] ? picked[i].id : null }));
  const ctxBase = templateCtx({ seatOrder, variables: {}, memory: [], lastSuspectId: null }, withRoles, {
    isPrivate: true,
  });

  const assignments = [];
  order.forEach((p, i) => {
    const def = picked[i];
    if (!def) return;
    assignments.push({
      playerId: p.id,
      roleId: def.id,
      role: def.name,
      allegiance: def.allegiance,
      secretPrompt: renderTemplate(def.secretPrompt, { ...ctxBase, role: def.name }),
    });
  });
  return { assignments, seatOrder };
}

/**
 * Baut den Spielzustand und betritt den Startknoten.
 * `players` müssen `roleId`, `role` und `allegiance` bereits tragen.
 */
function createGraphState(story, players, seatOrder) {
  const jokers = {};
  const playerFlags = {};
  const jokerCount = story.jokersPerPlayer !== undefined ? story.jokersPerPlayer : DEFAULT_JOKERS;
  for (const p of players) {
    jokers[p.id] = jokerCount;
    playerFlags[p.id] = [];
  }

  const gs = {
    format: "graph",
    nodeId: story.startNodeId,
    round: 1,
    variables: { ...DEFAULT_VARIABLES, ...(story.variables || {}) },
    flags: [],
    playerFlags,
    jokers,
    seatOrder: seatOrder || players.map((p) => p.id),
    memory: [],
    history: [],
    previousResolution: null,
    lastSuspectId: null,
    submissions: {},
    hook: null,
    insights: {},
    secretChoices: [],
    roundDeltas: {},
    view: null,
    pendingNextNodeId: null,
    lastResolution: null,
    ended: false,
    ending: null,
  };
  enterNode(story, gs, players);
  return gs;
}

/**
 * Betritt `gs.nodeId`: rendert die öffentliche Szene EINMAL (sonst würfelt
 * jedes Gerät eigene Namen), bestimmt die Hook-Betroffenen und legt jedem
 * Spieler sein Geheimwissen hin.
 */
function enterNode(story, gs, players) {
  const node = nodeOf(story, gs);
  if (!node) throw new Error("UNKNOWN_NODE");

  gs.round = node.round;
  gs.submissions = {};
  gs.roundDeltas = { panik: 0, hinweise: 0, misstrauen: 0 };
  gs.pendingNextNodeId = null;
  gs.lastResolution = null;

  const cond = conditionCtx(gs, players);
  const base = templateCtx(gs, players);
  const ia = node.interaction;

  const available = (ia.choices || []).filter((c) => conditionsHold(c.requires, cond));
  // Getrennt von gs.view, damit eine Raumansicht sie nie versehentlich mitschickt.
  gs.secretChoices = available
    .filter((c) => c.onlyForRole)
    .map((c) => ({
      id: c.id,
      label: renderTemplate(c.label, base),
      onlyForRole: c.onlyForRole,
      requiresSipsOrJoker: c.requiresSipsOrJoker || 0,
    }));

  // Trink-Hook
  const hookDef = node.drinkingHook;
  const targetIds = resolveHookTargets(hookDef, gs, players);
  const privateBase = templateCtx(gs, players, { isPrivate: true });
  gs.hook = { type: hookDef.type, targetIds, confirmations: {}, privateTexts: {} };
  if (hookDef.privateInstruction) {
    for (const id of targetIds) {
      const partner = targetIds.find((other) => other !== id);
      gs.hook.privateTexts[id] = renderTemplate(hookDef.privateInstruction, {
        ...privateBase,
        hookTarget: nameOf(players, id),
        pactPartner: partner ? nameOf(players, partner) : null,
      });
    }
  }
  const isSecretPact = hookDef.type === "secret_pact";
  const publicHookTarget = !isSecretPact && targetIds.length === 1 ? nameOf(players, targetIds[0]) : null;

  // Geheimwissen
  gs.insights = {};
  for (const p of players) {
    const list = [];
    for (const ins of node.privateInsights || []) {
      if (ins.forRole && p.roleId !== ins.forRole) continue;
      if (ins.requiresFlag && !hasFlag(gs, p.id, ins.requiresFlag)) continue;
      list.push({ kind: "insight", text: renderTemplate(ins.secretText, { ...privateBase, role: p.role }) });
    }
    gs.insights[p.id] = list;
  }

  gs.view = {
    format: "graph",
    id: node.id,
    round: node.round,
    totalRounds: TOTAL_ROUNDS,
    act: node.act,
    title: node.title,
    previousResolution: gs.previousResolution,
    publicNarrative: renderTemplate(node.publicNarrative, base),
    interaction: {
      mode: ia.mode,
      deadlineSec: ia.deadlineSec,
      discussionPrompt: renderTemplate(ia.discussionPrompt, base),
      choices: available
        .filter((c) => !c.onlyForRole)
        .map((c) => ({
          id: c.id,
          label: renderTemplate(c.label, base),
          requiresSipsOrJoker: c.requiresSipsOrJoker || 0,
        })),
    },
    drinkingHook: {
      type: hookDef.type,
      publicInstruction: renderTemplate(hookDef.publicInstruction, { ...base, hookTarget: publicHookTarget }),
      sips: hookDef.sips,
      jokerAllowed: hookDef.jokerAllowed,
      // Beim geheimen Pakt bleibt öffentlich verborgen, wen es trifft.
      publicTargetIds: isSecretPact ? [] : [...targetIds],
    },
  };
  return gs.view;
}

/**
 * Nimmt die Wahl (oder Verdächtigung) eines Spielers an. Eine pro Runde.
 *
 * Geheime Rollen-Wahlen sind für alle anderen schlicht UNKNOWN_CHOICE — eine
 * eigene Fehlermeldung würde bestätigen, dass es sie gibt.
 */
function submitChoice(story, gs, players, playerId, payload = {}) {
  if (gs.ended) throw new Error("GAME_OVER");
  if (gs.pendingNextNodeId) throw new Error("PHASE_CLOSED");
  const node = nodeOf(story, gs);
  const player = players.find((p) => p.id === playerId);
  if (!player) throw new Error("PLAYER_NOT_IN_ROOM");
  if (gs.submissions[playerId]) throw new Error("ALREADY_CHOSE");

  if (node.interaction.mode === "suspect_vote") {
    const target = players.find((p) => p.id === payload.targetPlayerId);
    if (!target) throw new Error("TARGET_REQUIRED");
    gs.submissions[playerId] = { targetPlayerId: target.id, at: Date.now() };
    return gs.submissions[playerId];
  }

  const publicChoice = gs.view.interaction.choices.find((c) => c.id === payload.choiceId);
  const secretChoice = gs.secretChoices.find(
    (c) => c.id === payload.choiceId && c.onlyForRole === player.roleId
  );
  const choice = publicChoice || secretChoice;
  if (!choice) throw new Error("UNKNOWN_CHOICE");

  let paidWith = null;
  if (choice.requiresSipsOrJoker) {
    paidWith = pay(gs, player, payload.payWith, choice.requiresSipsOrJoker, true);
  }
  gs.submissions[playerId] = { choiceId: choice.id, paidWith, at: Date.now() };
  return gs.submissions[playerId];
}

/**
 * Ein Betroffener erfüllt den Trink-Hook: getrunken (Ehrensystem) oder Joker.
 * Eine Belohnung (nerve_check) liegt sofort auf dem Handy — nicht erst nach
 * der Auflösung, sonst kann der Hinweis die Diskussion nicht mehr drehen.
 */
function confirmHook(story, gs, players, playerId, payload = {}) {
  if (gs.ended) throw new Error("GAME_OVER");
  if (gs.pendingNextNodeId) throw new Error("PHASE_CLOSED");
  const node = nodeOf(story, gs);
  const def = node.drinkingHook;
  const player = players.find((p) => p.id === playerId);
  if (!player) throw new Error("PLAYER_NOT_IN_ROOM");
  if (!gs.hook || !gs.hook.targetIds.includes(playerId)) throw new Error("NOT_HOOK_TARGET");
  if (gs.hook.confirmations[playerId]) throw new Error("ALREADY_CONFIRMED");

  // Null Schlucke: reine Bestätigung, kein Joker nötig.
  const method = def.sips === 0 ? "confirmed" : pay(gs, player, payload.payWith, def.sips, def.jokerAllowed);
  gs.hook.confirmations[playerId] = method;

  if (def.reward) {
    if (def.reward.grantFlag) addPlayerFlag(gs, playerId, def.reward.grantFlag);
    if (def.reward.secretText) {
      const list = gs.insights[playerId] || (gs.insights[playerId] = []);
      list.push({
        kind: "reward",
        text: renderTemplate(def.reward.secretText, {
          ...templateCtx(gs, players, { isPrivate: true }),
          role: player.role,
        }),
      });
    }
  }
  return { paidWith: method };
}

/**
 * Wertet die Runde aus: genau EIN Ast, dann der Hook — beides im selben
 * Rundenbudget. Der nächste Knoten wird nur vorgemerkt; betreten wird er mit
 * advanceGraph(). Dazwischen kann der Raum eine Auflösungsphase zeigen.
 *
 * Idempotent: ein zweiter Aufruf liefert dieselbe Auflösung.
 */
function resolveNode(story, gs, players) {
  if (gs.ended) throw new Error("GAME_OVER");
  if (gs.pendingNextNodeId) return gs.lastResolution;

  const node = nodeOf(story, gs);
  const tally = computeTally(node, gs, players);
  const isSuspectVote = node.interaction.mode === "suspect_vote";
  // Jede Verdächtigungsrunde überschreibt den Verdacht — bei Gleichstand mit
  // „niemand". Sonst hinge eine alte Anklage an einer neuen Szene.
  if (isSuspectVote) gs.lastSuspectId = tally.topId;

  const ctx = conditionCtx(gs, players);
  const branch =
    node.branches.find((b) => triggerMatches(b.trigger, tally, players) && conditionsHold(b.conditions, ctx)) ||
    node.branches[node.branches.length - 1];

  applyStateChanges(story, gs, players, branch.stateChanges);

  const hookDef = node.drinkingHook;
  const hookCompleted = isHookComplete(hookDef, gs.hook, players);
  applyStateChanges(story, gs, players, hookCompleted ? hookDef.onComplete : hookDef.onSkip);

  const resolutionText = renderTemplate(branch.resolutionText, templateCtx(gs, players));
  gs.previousResolution = resolutionText;
  gs.pendingNextNodeId = branch.nextNodeId;
  gs.history.push({
    round: node.round,
    nodeId: node.id,
    branchId: branch.id,
    suspectId: isSuspectVote ? tally.topId : null,
    hookCompleted,
  });
  gs.lastResolution = {
    round: node.round,
    nodeId: node.id,
    branchId: branch.id,
    tally: tally.counts,
    submitted: tally.submitted,
    suspectId: isSuspectVote ? tally.topId : null,
    hookCompleted,
    resolutionText,
  };
  return gs.lastResolution;
}

/**
 * Betritt den vorgemerkten Folgeknoten — oder wertet nach Runde 10 das Ende
 * aus. Das ist der EINZIGE Weg zu einem Ende.
 */
function advanceGraph(story, gs, players) {
  if (gs.ended) return { ended: true, ending: gs.ending };
  if (!gs.pendingNextNodeId) throw new Error("NOT_RESOLVED");

  if (gs.pendingNextNodeId === END_NODE) {
    // Der Validator lässt nur Runde-10-Äste hierher zeigen. Die Prüfung hier
    // ist die zweite Sicherung, falls je eine ungeprüfte Story durchrutscht.
    if (gs.round < TOTAL_ROUNDS) throw new Error("PREMATURE_END");
    gs.ended = true;
    gs.pendingNextNodeId = null;
    gs.ending = evaluateEnding(story, gs, players);
    return { ended: true, ending: gs.ending };
  }

  gs.nodeId = gs.pendingNextNodeId;
  enterNode(story, gs, players);
  return { ended: false, view: gs.view };
}

/**
 * Wählt eines der Enden: das erste, dessen Bedingungen gelten. Das letzte hat
 * keine Bedingungen und fängt alles auf.
 *
 * Liefert dieselbe Form wie evaluateFinale() der Storylets, damit der Client
 * das Finale unverändert darstellen kann.
 */
function evaluateEnding(story, gs, players) {
  const ctx = conditionCtx(gs, players);
  const ending =
    story.endings.find((e) => conditionsHold(e.conditions, ctx)) || story.endings[story.endings.length - 1];

  const suspect = ctx.suspect;
  const traitors = players.filter((p) => p.allegiance === "traitor");
  const tctx = {
    ...templateCtx(gs, players, { isPrivate: true }),
    traitor: traitors.map((p) => p.name).join(" & ") || null,
    condemned: suspect ? suspect.name : null,
  };

  const resolveWho = (who) => {
    if (who === "all") return players;
    if (who === "winners") return players.filter((p) => p.allegiance === ending.winnerAllegiance);
    if (who === "losers") return players.filter((p) => p.allegiance !== ending.winnerAllegiance);
    if (who === "suspect") return suspect ? [suspect] : [];
    if (who.startsWith("role:")) return players.filter((p) => p.roleId === who.slice(5));
    if (who.startsWith("allegiance:")) return players.filter((p) => p.allegiance === who.slice(11));
    return [];
  };

  const drinkPenalties = [];
  for (const pen of ending.penalties || []) {
    for (const p of resolveWho(pen.who)) {
      drinkPenalties.push({ playerName: p.name, sips: pen.sips, reason: pen.reason || "" });
    }
  }
  for (const rw of ending.rewards || []) {
    for (const p of resolveWho(rw.who)) p.points = (p.points || 0) + rw.points;
  }

  return {
    outcomeKey: ending.id,
    endingId: ending.id,
    winnerTeam: ending.winnerTeam,
    winnerAllegiance: ending.winnerAllegiance,
    title: ending.title,
    summary: renderTemplate(ending.summary, tctx),
    drinkPenalties,
    accusedPlayerId: suspect ? suspect.id : null,
    variables: { ...gs.variables },
  };
}

/** Was ALLE sehen dürfen. Keine Rollen, keine geheimen Wahlen, keine Paktpartner. */
function publicNodeState(gs) {
  if (!gs || !gs.view) return null;
  const isSecretPact = gs.hook && gs.hook.type === "secret_pact";
  const res = gs.lastResolution;
  return {
    ...gs.view,
    drinkingHook: {
      ...gs.view.drinkingHook,
      confirmedIds: gs.hook && !isSecretPact ? Object.keys(gs.hook.confirmations) : [],
    },
    submittedIds: Object.keys(gs.submissions),
    // Ohne branchId: schon der Name eines Sabotage-Asts wäre ein Geständnis.
    resolution: res
      ? {
          tally: res.tally,
          submitted: res.submitted,
          suspectId: res.suspectId,
          hookCompleted: isSecretPact ? null : res.hookCompleted,
          resolutionText: res.resolutionText,
        }
      : null,
  };
}

/** Was nur dieser eine Spieler auf seinem Handy sieht. */
function privateNodeState(gs, players, playerId) {
  const me = players.find((p) => p.id === playerId);
  if (!gs || !me) return null;
  const hook = gs.hook;
  return {
    insights: gs.insights[playerId] || [],
    secretChoices: gs.secretChoices
      .filter((c) => c.onlyForRole === me.roleId)
      .map(({ id, label, requiresSipsOrJoker }) => ({ id, label, requiresSipsOrJoker })),
    hook: hook
      ? {
          isTarget: hook.targetIds.includes(playerId),
          privateInstruction: hook.privateTexts[playerId] || null,
          confirmed: hook.confirmations[playerId] || null,
        }
      : null,
    myChoice: gs.submissions[playerId] || null,
    jokersLeft: gs.jokers[playerId] || 0,
  };
}

module.exports = {
  TOTAL_ROUNDS,
  END_NODE,
  ROUND_CAPS,
  TEXT_LIMITS,
  actOfRound,
  isGraphFormat,
  countWords,
  validateGraph,
  assignGraphRoles,
  createGraphState,
  enterNode,
  submitChoice,
  confirmHook,
  resolveNode,
  advanceGraph,
  evaluateEnding,
  publicNodeState,
  privateNodeState,
};
