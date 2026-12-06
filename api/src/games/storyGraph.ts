/**
 * Story-Engine v3: kausaler Erzaehlgraph (1:1 Port aus server/games/storyGraph.js).
 */

import { randomInt, renderTemplate, shuffle } from "./template.ts";

export const TOTAL_ROUNDS = 10;
export const MIN_ROUNDS = 8;
export const MAX_ROUNDS = 10;
export const END_NODE = "EVALUATE_ENDING";

const ALLEGIANCES = ["town", "traitor", "neutral", "house", "team"];
const STORY_MODES = ["deduction", "intrigue", "escape"];
const MODES = ["majority_branch", "role_sabotage_check", "suspect_vote", "council_vote", "room_split"];
const DISCUSS_KINDS = ["interrogation_spotlight", "table_negotiation", "group_reconstruction"];
const HOOK_TYPES = ["alibi_toast", "nerve_check", "interrogation_bailout", "secret_pact"];
const TRIGGER_TYPES = [
  "choice_majority",
  "choice_selected_by_any",
  "choice_threshold",
  "suspect_has_role",
  "suspect_has_allegiance",
  "fallback",
];

const DEFAULT_HOOK_TARGETS: Record<string, string> = {
  alibi_toast: "all",
  nerve_check: "all",
  interrogation_bailout: "suspect",
  secret_pact: "pair_random",
};

const DELTA_FIELDS: Record<string, string> = {
  panikDelta: "panik",
  hinweiseDelta: "hinweise",
  misstrauenDelta: "misstrauen",
  stabilitaetDelta: "stabilitaet",
  unruheDelta: "unruhe",
  lichtDelta: "licht",
  siegelDelta: "siegel",
};

export const ROUND_CAPS: Record<string, [number, number]> = {
  panik: [-15, 20],
  hinweise: [-1, 1],
  misstrauen: [-15, 20],
  stabilitaet: [-15, 20],
  unruhe: [-15, 20],
  licht: [-20, 15],
  siegel: [-1, 2],
};

const DEFAULT_VARIABLES: Record<string, number> = { panik: 0, hinweise: 0, misstrauen: 0 };
const DEFAULT_BOUNDS: Record<string, [number, number]> = {
  panik: [0, 100],
  hinweise: [0, 10],
  misstrauen: [0, 100],
  stabilitaet: [0, 100],
  unruhe: [0, 100],
  licht: [0, 100],
  siegel: [0, 6],
};
const DEFAULT_JOKERS = 2;
const DEFAULT_INFLUENCE = 3;
const MIN_INFLUENCE = 0;
const MAX_INFLUENCE = 12;
const MAX_SIPS = 5;
const MAX_ENDING_SIPS = 10;
const MAX_ENDING_POINTS = 150;

export const TEXT_LIMITS: Record<string, [number, number]> = {
  publicNarrative: [70, 130],
  resolutionText: [35, 75],
  secretText: [20, 55],
};

export const COMPACT_TEXT_LIMITS: Record<string, [number, number]> = {
  publicNarrative: [50, 90],
  resolutionText: [28, 65],
  secretText: [15, 45],
};

const STATE_CHANGE_KEYS = new Set([
  ...Object.keys(DELTA_FIELDS),
  "setFlags",
  "clearFlags",
  "grantPlayerFlags",
  "grantClues",
  "grantInfluence",
  "trapPlayer",
  "rescueAll",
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
  "neverSuspected",
  "endingNotAllegiance",
  // Intrigue (Königshof)
  "topVotedHasIntactAlliance",
  "shadowHouseWins",
  "hasUniqueTopVoted",
  "anyPactBroken",
  "minInfluence",
  "noBrokenPacts",
  "keptPact",
  "brokePact",
  "isWinner",
  "roleNotSoleWinner",
  "endingIdIn",
  // Escape (Haunted Manor)
  "trappedCountAtLeast",
  "trappedCountAtMost",
  "playerEscaped",
  "visitedRoomsAtLeast",
]);

const PRIVATE_TOKEN = /\{\{\s*(rolePlayer|pactPartner|casePrivate)\b/;

export function storyModeOf(story: any): "deduction" | "intrigue" | "escape" {
  const m = story?.mechanics?.mode;
  return m === "intrigue" || m === "escape" ? m : "deduction";
}

export function totalRoundsOf(story: any): number {
  const r = story?.totalRounds;
  return Number.isInteger(r) && r >= MIN_ROUNDS && r <= MAX_ROUNDS ? r : TOTAL_ROUNDS;
}

export function textLimitsOf(story: any): Record<string, [number, number]> {
  const custom = story?.mechanics?.textLimits;
  const useCompact =
    storyModeOf(story) !== "deduction" ||
    Number(story?.chapterNumber ?? 1) >= 2 ||
    story?.mechanics?.compactText === true;
  const base = useCompact ? COMPACT_TEXT_LIMITS : TEXT_LIMITS;
  if (!custom || typeof custom !== "object") return base;
  return {
    publicNarrative: Array.isArray(custom.publicNarrative) ? custom.publicNarrative : base.publicNarrative,
    resolutionText: Array.isArray(custom.resolutionText) ? custom.resolutionText : base.resolutionText,
    secretText: Array.isArray(custom.secretText) ? custom.secretText : base.secretText,
  };
}

/** Eindeutige Struktur-Signatur eines Story-Graphen für den Anti-Reskin-Test. */
export function graphSignature(story: any): string {
  const total = totalRoundsOf(story);
  const perRound = Array.from({ length: total }, (_, idx) => {
    const r = idx + 1;
    return Object.values(story?.nodes || {}).filter((n: any) => n && n.round === r).length;
  });
  return `${storyModeOf(story)}|${total}|${perRound.join(",")}`;
}

export function actOfRound(round: number, totalRounds = TOTAL_ROUNDS): number {
  if (totalRounds <= 8) {
    if (round <= 2) return 1;
    if (round <= 5) return 2;
    return 3;
  }
  if (round <= 3) return 1;
  if (round <= 7) return 2;
  return 3;
}

export function isGraphFormat(story: any): boolean {
  return !!story && story.format === "graph" && !!story.nodes && typeof story.nodes === "object";
}

export function countWords(text: unknown): number {
  if (typeof text !== "string") return 0;
  return text
    .replace(/\{\{[^}]+\}\}/g, " Name ")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function conditionHolds(cond: any, ctx: any): boolean {
  if (!cond || typeof cond !== "object") return true;
  if (cond.var !== undefined) {
    const value = ctx.variables[cond.var] || 0;
    if (cond.atLeast !== undefined && value < cond.atLeast) return false;
    if (cond.atMost !== undefined && value > cond.atMost) return false;
  }
  const hasFlagValue = (f: string) =>
    ctx.flags.includes(f) || (Array.isArray(ctx.playerFlags) && ctx.playerFlags.includes(f));
  if (cond.flag !== undefined && !hasFlagValue(cond.flag)) return false;
  if (cond.notFlag !== undefined && hasFlagValue(cond.notFlag)) return false;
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
  if (cond.neverSuspected === true && !ctx.neverSuspected) return false;
  if (
    cond.endingNotAllegiance !== undefined &&
    ctx.endingWinnerAllegiance === cond.endingNotAllegiance
  ) {
    return false;
  }
  if (cond.topVotedHasIntactAlliance === true && !ctx.topVotedHasIntactAlliance) return false;
  if (cond.shadowHouseWins === true && !ctx.shadowHouseWins) return false;
  if (cond.hasUniqueTopVoted === true && !ctx.topVotedId) return false;
  if (cond.anyPactBroken === true && !ctx.anyPactBroken) return false;
  if (cond.anyPactBroken === false && ctx.anyPactBroken) return false;
  if (cond.minInfluence !== undefined && (ctx.playerInfluence ?? 0) < cond.minInfluence) return false;
  if (cond.noBrokenPacts === true && (ctx.playerBrokenPactsGiven ?? 0) > 0) return false;
  if (cond.keptPact === true && (ctx.playerKeptPacts ?? 0) < 1) return false;
  if (cond.brokePact === true && (ctx.playerBrokenPactsGiven ?? 0) < 1) return false;
  if (cond.isWinner === true && !ctx.playerIsWinner) return false;
  if (cond.roleNotSoleWinner !== undefined && ctx.soleWinnerRoleId === cond.roleNotSoleWinner) {
    return false;
  }
  if (Array.isArray(cond.endingIdIn) && !cond.endingIdIn.includes(ctx.endingId)) return false;
  if (
    cond.trappedCountAtLeast !== undefined &&
    (ctx.trappedCount ?? 0) < cond.trappedCountAtLeast
  ) {
    return false;
  }
  if (
    cond.trappedCountAtMost !== undefined &&
    (ctx.trappedCount ?? 0) > cond.trappedCountAtMost
  ) {
    return false;
  }
  if (cond.playerEscaped === true && !ctx.playerEscaped) return false;
  if (
    cond.visitedRoomsAtLeast !== undefined &&
    (ctx.playerVisitedRoomsCount ?? 0) < cond.visitedRoomsAtLeast
  ) {
    return false;
  }
  return true;
}

function conditionsHold(list: any, ctx: any): boolean {
  return !Array.isArray(list) || list.every((c) => conditionHolds(c, ctx));
}

function collectProducedFlags(story: any): Set<string> {
  const out = new Set<string>();
  const mode = storyModeOf(story);
  if (mode === "intrigue") {
    out.add("pakt_gebrochen");
    out.add("pakt_gebrochen_runde");
    out.add("pakt_gehalten");
    out.add("hat_pakt_gebrochen");
    out.add("hat_pakt_gehalten");
  }
  if (mode === "escape") {
    out.add("ist_eingeschlossen");
    out.add("jemand_eingeschlossen");
    for (const r of Array.isArray(story.rooms) ? story.rooms : []) {
      if (r && r.id) {
        out.add(`room_visited_${r.id}`);
        out.add(`room_empty_${r.id}`);
      }
    }
  }
  if (Array.isArray(story.carryoverFlags)) {
    for (const f of story.carryoverFlags) {
      if (typeof f === "string" && f) out.add(f);
    }
  }
  const fromChanges = (sc: any) => {
    if (!sc || typeof sc !== "object") return;
    for (const f of Array.isArray(sc.setFlags) ? sc.setFlags : []) out.add(f);
    for (const g of Array.isArray(sc.grantPlayerFlags) ? sc.grantPlayerFlags : []) {
      if (g && g.flag) out.add(g.flag);
    }
  };
  for (const node of Object.values(story.nodes || {}) as any[]) {
    if (!node || typeof node !== "object") continue;
    for (const b of Array.isArray(node.branches) ? node.branches : []) fromChanges(b && b.stateChanges);
    const hook = node.drinkingHook;
    if (hook && typeof hook === "object") {
      fromChanges(hook.onComplete);
      fromChanges(hook.onSkip);
      if (hook.reward && hook.reward.grantFlag) out.add(hook.reward.grantFlag);
    }
    const ia = node.interaction;
    if (ia && ia.mode === "room_split" && Array.isArray(ia.choices)) {
      for (const c of ia.choices) {
        if (c && c.roomId) {
          out.add(`room_visited_${c.roomId}`);
          out.add(`room_empty_${c.roomId}`);
        }
      }
    }
  }
  return out;
}

function isValidHookTarget(spec: any, roleIds: Set<string>): boolean {
  if (["all", "suspect", "pair_random", "random_one"].includes(spec)) return true;
  return typeof spec === "string" && spec.startsWith("role:") && roleIds.has(spec.slice(5));
}

function isValidRecipient(spec: any, roleIds: Set<string>, choiceIds: Set<string> | null): boolean {
  if (["all", "suspect", "hookTargets", "trapped", "free"].includes(spec)) return true;
  if (typeof spec !== "string") return false;
  if (spec.startsWith("role:")) return roleIds.has(spec.slice(5));
  if (spec.startsWith("choosers:")) return !!choiceIds && choiceIds.has(spec.slice(9));
  return false;
}

function isValidWho(spec: any, roleIds: Set<string>): boolean {
  if (
    [
      "all",
      "winners",
      "losers",
      "suspect",
      "topVoted",
      "topVotedAndPartner",
      "shadowHouse",
      "cleanHouses",
      "escaped",
      "trapped",
    ].includes(spec)
  ) {
    return true;
  }
  if (typeof spec !== "string") return false;
  if (spec.startsWith("role:")) return roleIds.has(spec.slice(5));
  if (spec.startsWith("allegiance:")) return ALLEGIANCES.includes(spec.slice(11));
  return false;
}

export function validateGraph(
  story: any,
  options: { strictText?: boolean } = {}
): { ok: boolean; errors: string[]; warnings: string[] } {
  const strictText = !!options.strictText;
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (msg: string) => errors.push(msg);
  const textIssue = (msg: string) => (strictText ? errors : warnings).push(msg);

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
  if (
    story.totalRounds !== undefined &&
    (!Number.isInteger(story.totalRounds) ||
      story.totalRounds < MIN_ROUNDS ||
      story.totalRounds > MAX_ROUNDS)
  ) {
    fail(`Story: \`totalRounds\` muss eine ganze Zahl ${MIN_ROUNDS}–${MAX_ROUNDS} sein.`);
  }
  const totalRounds = totalRoundsOf(story);
  const storyMode = storyModeOf(story);
  if (story.mechanics !== undefined) {
    if (!story.mechanics || typeof story.mechanics !== "object" || Array.isArray(story.mechanics)) {
      fail("Story: `mechanics` muss ein Objekt sein.");
    } else {
      if (story.mechanics.mode !== undefined && !STORY_MODES.includes(story.mechanics.mode)) {
        fail(`Story: mechanics.mode muss eine von ${STORY_MODES.join(", ")} sein.`);
      }
      if (story.mechanics.pactRounds !== undefined) {
        if (
          !Array.isArray(story.mechanics.pactRounds) ||
          !story.mechanics.pactRounds.every(
            (r: unknown) => Number.isInteger(r) && (r as number) >= 1 && (r as number) <= totalRounds
          )
        ) {
          fail("Story: mechanics.pactRounds muss eine Liste gültiger Rundenzahlen sein.");
        }
      }
    }
  }

  const roomIds = new Set<string>();
  if (story.rooms !== undefined) {
    if (!Array.isArray(story.rooms) || story.rooms.length === 0) {
      fail("Story: `rooms` muss ein nicht-leeres Array sein.");
    } else {
      story.rooms.forEach((rm: any, i: number) => {
        const w = `Raum #${i + 1}${rm && rm.id ? ` (${rm.id})` : ""}`;
        if (!rm || !rm.id || !rm.name) {
          fail(`${w}: braucht \`id\` und \`name\`.`);
          return;
        }
        if (roomIds.has(rm.id)) fail(`${w}: doppelte Raum-id.`);
        roomIds.add(rm.id);
      });
    }
  }

  const knownVars = new Set([
    ...Object.keys(DEFAULT_VARIABLES),
    ...Object.keys(ROUND_CAPS),
    ...Object.keys(story.variables || {}),
  ]);

  const clueIds = new Set<string>();
  if (story.clues !== undefined) {
    if (!story.clues || typeof story.clues !== "object" || Array.isArray(story.clues)) {
      fail("Story: `clues` muss ein Objekt sein.");
    } else {
      for (const [cid, clue] of Object.entries(story.clues as Record<string, any>)) {
        const w = `Hinweis ${cid}`;
        if (!clue || typeof clue !== "object") {
          fail(`${w}: kein Objekt.`);
          continue;
        }
        if (clue.id && clue.id !== cid) fail(`${w}: \`id\` stimmt nicht mit dem Schlüssel überein.`);
        if (!clue.title || typeof clue.title !== "string") fail(`${w}: \`title\` fehlt.`);
        if (!clue.text || typeof clue.text !== "string") fail(`${w}: \`text\` fehlt.`);
        clueIds.add(cid);
      }
    }
  }

  if (story.caseVariants !== undefined) {
    if (!Array.isArray(story.caseVariants) || story.caseVariants.length === 0) {
      fail("Story: `caseVariants` muss ein nicht-leeres Array sein.");
    } else {
      const variantIds = new Set<string>();
      story.caseVariants.forEach((v: any, i: number) => {
        const w = `Fallvariante #${i + 1}${v && v.id ? ` (${v.id})` : ""}`;
        if (!v || typeof v !== "object") {
          fail(`${w}: kein Objekt.`);
          return;
        }
        if (!v.id) fail(`${w}: \`id\` fehlt.`);
        else if (variantIds.has(v.id)) fail(`${w}: doppelte id.`);
        else variantIds.add(v.id);
        if (!v.title) fail(`${w}: \`title\` fehlt.`);
        if (!v.summary) fail(`${w}: \`summary\` fehlt.`);
        if (!v.publicFields || typeof v.publicFields !== "object" || Array.isArray(v.publicFields)) {
          fail(`${w}: \`publicFields\` muss ein Objekt sein.`);
        }
      });
    }
  }

  if (story.manifestTraits !== undefined) {
    if (!Array.isArray(story.manifestTraits) || story.manifestTraits.length !== 3) {
      fail("Story: `manifestTraits` muss genau 3 binäre Merkmale definieren.");
    } else {
      const traitKeys = new Set<string>();
      story.manifestTraits.forEach((t: any, i: number) => {
        const w = `Manifest-Merkmal #${i + 1}`;
        if (!t || typeof t !== "object" || !t.key || !t.label) {
          fail(`${w}: braucht \`key\` und \`label\`.`);
          return;
        }
        if (traitKeys.has(t.key)) fail(`${w}: doppelter key \`${t.key}\`.`);
        traitKeys.add(t.key);
        if (!Array.isArray(t.values) || t.values.length !== 2 || !t.values[0] || !t.values[1]) {
          fail(`${w}: \`values\` braucht genau 2 nicht-leere Werte.`);
        }
      });
    }
  }

  const roles: any[] = Array.isArray(story.roles) ? story.roles : [];
  const roleIds = new Set<string>();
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
    if (r.startingClues !== undefined) {
      if (!Array.isArray(r.startingClues)) {
        fail(`${where}: \`startingClues\` muss ein Array sein.`);
      } else {
        for (const cid of r.startingClues) {
          if (!clueIds.has(cid)) fail(`${where}: unbekannter Start-Hinweis \`${cid}\`.`);
        }
      }
    }
  });
  if (roles.length > 0) {
    if (storyMode === "deduction") {
      const coreTraitor = roles.some(
        (r) => r && r.allegiance === "traitor" && !r.filler && !((r.minPlayers || 0) > story.minPlayers)
      );
      if (!coreTraitor) {
        fail("Story: Es braucht eine Verräter-Rolle, die schon bei minPlayers vergeben wird.");
      }
    }
    const hasFiller = roles.some((r) => r && r.filler);
    const coreCount = roles.filter((r) => r && !r.filler).length;
    if (!hasFiller && coreCount < story.maxPlayers) {
      fail("Story: Ohne Füllrolle (`filler: true`) reichen die Rollen nicht für maxPlayers.");
    }
  }

  const nodes: Record<string, any> =
    story.nodes && typeof story.nodes === "object" ? story.nodes : {};
  const nodeIds = Object.keys(nodes);
  if (nodeIds.length === 0) fail("Story: `nodes` fehlt oder ist leer.");

  const producedFlags = collectProducedFlags(story);

  const checkConditions = (where: string, list: any) => {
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

  function checkPublicText(where: string, text: unknown) {
    if (typeof text === "string" && PRIVATE_TOKEN.test(text)) {
      fail(
        `${where}: öffentlicher Text enthält einen privaten Platzhalter ({{rolePlayer}}/{{pactPartner}}/{{casePrivate}}).`
      );
    }
  }

  for (const r of roles) {
    if (r && r.personalGoal !== undefined) {
      const w = `Rolle ${r.id} personalGoal`;
      if (!r.personalGoal || typeof r.personalGoal !== "object" || !r.personalGoal.label) {
        fail(`${w}: braucht \`label\`.`);
      } else {
        checkConditions(w, r.personalGoal.conditions);
        if (
          r.personalGoal.bonusPoints !== undefined &&
          (!Number.isInteger(r.personalGoal.bonusPoints) ||
            r.personalGoal.bonusPoints < 0 ||
            r.personalGoal.bonusPoints > 50)
        ) {
          fail(`${w}: \`bonusPoints\` muss eine ganze Zahl 0–50 sein.`);
        }
      }
    }
  }

  const checkStateChanges = (where: string, sc: any, choiceIds: Set<string> | null) => {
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
      if (
        sc[key] !== undefined &&
        !(Array.isArray(sc[key]) && sc[key].every((f: unknown) => typeof f === "string" && f))
      ) {
        fail(`${where}: \`${key}\` muss eine Liste nicht-leerer Strings sein.`);
      }
    }
    if (sc.grantPlayerFlags !== undefined) {
      if (!Array.isArray(sc.grantPlayerFlags)) {
        fail(`${where}: \`grantPlayerFlags\` muss ein Array sein.`);
      } else {
        sc.grantPlayerFlags.forEach((g: any, i: number) => {
          if (!g || !g.flag) fail(`${where}: grantPlayerFlags[${i}] ohne \`flag\`.`);
          if (!g || !isValidRecipient(g.to, roleIds, choiceIds)) {
            fail(`${where}: grantPlayerFlags[${i}].to = \`${g && g.to}\` ist kein gültiger Empfänger.`);
          }
        });
      }
    }
    if (sc.grantClues !== undefined) {
      if (!Array.isArray(sc.grantClues)) {
        fail(`${where}: \`grantClues\` muss ein Array sein.`);
      } else {
        sc.grantClues.forEach((g: any, i: number) => {
          if (!g || !g.clueId || !clueIds.has(g.clueId)) {
            fail(`${where}: grantClues[${i}].clueId = \`${g && g.clueId}\` existiert nicht in story.clues.`);
          }
          if (!g || !isValidRecipient(g.to, roleIds, choiceIds)) {
            fail(`${where}: grantClues[${i}].to = \`${g && g.to}\` ist kein gültiger Empfänger.`);
          }
        });
      }
    }
    if (sc.grantInfluence !== undefined) {
      if (!Array.isArray(sc.grantInfluence)) {
        fail(`${where}: \`grantInfluence\` muss ein Array sein.`);
      } else {
        sc.grantInfluence.forEach((g: any, i: number) => {
          if (!g || typeof g.delta !== "number" || g.delta < -3 || g.delta > 3) {
            fail(`${where}: grantInfluence[${i}].delta muss zwischen -3 und +3 liegen.`);
          }
          if (!g || !isValidRecipient(g.to, roleIds, choiceIds)) {
            fail(`${where}: grantInfluence[${i}].to = \`${g && g.to}\` ist kein gültiger Empfänger.`);
          }
        });
      }
    }
    if (sc.trapPlayer !== undefined) {
      const ok =
        sc.trapPlayer === "random_any" ||
        (typeof sc.trapPlayer === "string" &&
          sc.trapPlayer.startsWith("random_in_room:") &&
          roomIds.has(sc.trapPlayer.slice(15)));
      if (!ok) fail(`${where}: \`trapPlayer\` = \`${sc.trapPlayer}\` ist ungültig.`);
    }
    if (sc.rescueAll !== undefined && typeof sc.rescueAll !== "boolean") {
      fail(`${where}: \`rescueAll\` muss boolean sein.`);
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

  const activeTextLimits = textLimitsOf(story);
  const checkLength = (where: string, field: string, text: string) => {
    const [min, max] = activeTextLimits[field] || TEXT_LIMITS[field];
    const n = countWords(text);
    if (n < min || n > max) textIssue(`${where}: ${field} hat ${n} Wörter (Soll ${min}–${max}).`);
  };

  const start = nodes[story.startNodeId];
  if (!start) {
    fail(`Story: startNodeId \`${story.startNodeId}\` existiert nicht.`);
  } else if (start.round !== 1) {
    fail(`Story: Der Startknoten muss in Runde 1 liegen, liegt aber in Runde ${start.round}.`);
  }

  for (const id of nodeIds) {
    const node = nodes[id];
    const where = `Knoten ${id}`;
    if (!node || typeof node !== "object") {
      fail(`${where}: kein Objekt.`);
      continue;
    }
    if (node.id !== id) fail(`${where}: \`id\` stimmt nicht mit dem Schlüssel überein.`);
    if (!Number.isInteger(node.round) || node.round < 1 || node.round > totalRounds) {
      fail(`${where}: \`round\` muss eine ganze Zahl von 1 bis ${totalRounds} sein.`);
      continue;
    }
    if (node.act !== actOfRound(node.round, totalRounds)) {
      fail(
        `${where}: Runde ${node.round} gehört zu Akt ${actOfRound(node.round, totalRounds)}, nicht zu Akt ${node.act}.`
      );
    }
    if (!node.title) fail(`${where}: \`title\` fehlt.`);
    if (!node.publicNarrative) {
      fail(`${where}: \`publicNarrative\` fehlt.`);
    } else {
      checkPublicText(`${where} publicNarrative`, node.publicNarrative);
      checkLength(where, "publicNarrative", node.publicNarrative);
    }

    if (!Array.isArray(node.privateInsights)) {
      fail(`${where}: \`privateInsights\` muss ein Array sein (darf leer sein).`);
    } else {
      node.privateInsights.forEach((ins: any, i: number) => {
        const w = `${where} privateInsights[${i}]`;
        if (!ins || !ins.secretText) {
          fail(`${w}: \`secretText\` fehlt.`);
          return;
        }
        checkLength(w, "secretText", ins.secretText);
        if (!ins.forRole && !ins.requiresFlag && !ins.onlyForTrapped) {
          fail(`${w}: braucht \`forRole\`, \`requiresFlag\` oder \`onlyForTrapped\` — sonst ist es kein Geheimwissen.`);
        }
        if (ins.forRole && !roleIds.has(ins.forRole)) fail(`${w}: unbekannte Rolle \`${ins.forRole}\`.`);
        if (ins.requiresFlag && !producedFlags.has(ins.requiresFlag)) {
          fail(`${w}: Flag \`${ins.requiresFlag}\` wird nirgends gesetzt.`);
        }
      });
    }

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
      if (hook.alternativeLabel !== undefined) {
        if (typeof hook.alternativeLabel !== "string" || !hook.alternativeLabel) {
          fail(`${where}: drinkingHook.alternativeLabel muss ein nicht-leerer String sein.`);
        } else {
          checkPublicText(`${where} drinkingHook.alternativeLabel`, hook.alternativeLabel);
        }
      }
      if (
        hook.reward !== undefined &&
        (!hook.reward ||
          (!hook.reward.secretText &&
            !hook.reward.grantFlag &&
            !hook.reward.grantClue &&
            !hook.reward.grantInfluence))
      ) {
        fail(
          `${where}: drinkingHook.reward braucht \`secretText\`, \`grantFlag\`, \`grantClue\` oder \`grantInfluence\`.`
        );
      }
      if (hook.reward && hook.reward.grantClue !== undefined) {
        const gc = hook.reward.grantClue;
        if (!gc || !gc.clueId || !clueIds.has(gc.clueId)) {
          fail(`${where}: drinkingHook.reward.grantClue.clueId existiert nicht in story.clues.`);
        }
      }
      for (const key of ["onComplete", "onSkip"]) {
        if (hook[key] !== undefined) checkStateChanges(`${where} drinkingHook.${key}`, hook[key], null);
      }
    }

    if (node.discuss !== undefined) {
      const disc = node.discuss;
      if (!disc || typeof disc !== "object") {
        fail(`${where}: \`discuss\` muss ein Objekt sein.`);
      } else {
        if (!DISCUSS_KINDS.includes(disc.kind)) {
          fail(`${where}: unbekannter discuss.kind \`${disc.kind}\`.`);
        }
        if (!Number.isInteger(disc.seconds) || disc.seconds < 45 || disc.seconds > 90) {
          fail(`${where}: discuss.seconds muss 45–90 Sekunden betragen.`);
        }
        if (!disc.title || typeof disc.title !== "string") {
          fail(`${where}: discuss.title fehlt.`);
        } else {
          checkPublicText(`${where} discuss.title`, disc.title);
        }
        if (!disc.prompt || typeof disc.prompt !== "string") {
          fail(`${where}: discuss.prompt fehlt.`);
        } else {
          checkPublicText(`${where} discuss.prompt`, disc.prompt);
        }
        if (disc.kind === "group_reconstruction") {
          if (!Array.isArray(disc.privateFragments) || disc.privateFragments.length < 3) {
            fail(`${where}: group_reconstruction braucht mindestens 3 privateFragments.`);
          } else {
            disc.privateFragments.forEach((frag: any, fi: number) => {
              if (!frag || typeof frag.text !== "string" || !frag.text.trim()) {
                fail(`${where}: discuss.privateFragments[${fi}].text fehlt.`);
              }
              if (frag && frag.roleId && !roleIds.has(frag.roleId)) {
                fail(`${where}: discuss.privateFragments[${fi}].roleId \`${frag.roleId}\` unbekannt.`);
              }
            });
          }
        }
      }
    }

    const ia = node.interaction;
    const choiceIds = new Set<string>();
    const publicIds = new Set<string>();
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

      const isPlayerVote =
        ia.mode === "suspect_vote" ||
        (ia.mode === "council_vote" && ia.voteTarget === "player");

      if (!Array.isArray(ia.choices)) {
        fail(`${where}: interaction.choices muss ein Array sein.`);
      } else if (isPlayerVote) {
        if (ia.choices.length > 0) {
          fail(`${where}: ${ia.mode} (Spielerwahl) stimmt über Spieler ab und hat keine choices.`);
        }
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
          } else if (c.onlyForTrapped) {
            if (!c.coverAs) {
              fail(`${where}: Eingeschlossenen-Wahl \`${c.id}\` braucht \`coverAs\`.`);
            }
          } else {
            publicIds.add(c.id);
            checkPublicText(`${where} Wahl ${c.id}`, c.label);
            if (!c.requires) unconditionalPublic += 1;
          }
          if (ia.mode === "room_split" && !c.onlyForRole && !c.onlyForTrapped) {
            if (!c.roomId || !roomIds.has(c.roomId)) {
              fail(`${where}: room_split Wahl \`${c.id}\` braucht gültige \`roomId\` aus story.rooms.`);
            }
            if (!c.roomInsight || typeof c.roomInsight !== "string") {
              fail(`${where}: room_split Wahl \`${c.id}\` braucht \`roomInsight\`.`);
            } else {
              checkLength(`${where} Wahl ${c.id} roomInsight`, "secretText", c.roomInsight);
            }
            if (c.roomClueId && !clueIds.has(c.roomClueId)) {
              fail(`${where}: room_split Wahl \`${c.id}\` kennt roomClueId \`${c.roomClueId}\` nicht.`);
            }
          }
          if (
            c.requiresSipsOrJoker !== undefined &&
            (!Number.isInteger(c.requiresSipsOrJoker) || c.requiresSipsOrJoker < 1 || c.requiresSipsOrJoker > MAX_SIPS)
          ) {
            fail(`${where}: Wahl \`${c.id}\`: requiresSipsOrJoker muss 1–${MAX_SIPS} sein.`);
          }
          if (c.alternativeLabel !== undefined) {
            if (typeof c.alternativeLabel !== "string" || !c.alternativeLabel) {
              fail(`${where}: Wahl \`${c.id}\`: alternativeLabel muss ein nicht-leerer String sein.`);
            } else if (!c.onlyForRole) {
              checkPublicText(`${where} Wahl ${c.id} alternativeLabel`, c.alternativeLabel);
            }
          }
          checkConditions(`${where} Wahl ${c.id}`, c.requires);
        }
        for (const c of ia.choices) {
          if (c && (c.onlyForRole || c.onlyForTrapped) && c.coverAs && !publicIds.has(c.coverAs)) {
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

    const branches = node.branches;
    if (!Array.isArray(branches) || branches.length === 0) {
      fail(`${where}: \`branches\` fehlt oder ist leer.`);
      continue;
    }
    const mode = ia && ia.mode;
    const isPlayerVoteBranch =
      mode === "suspect_vote" || (mode === "council_vote" && ia && ia.voteTarget === "player");
    const branchIds = new Set<string>();
    branches.forEach((b: any, i: number) => {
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
            if (isPlayerVoteBranch) fail(`${w}: ${t.type} passt nicht zu Spielerwahl.`);
            else if (!publicIds.has(t.choiceId)) fail(`${w}: kennt keine öffentliche Wahl \`${t.choiceId}\`.`);
            if (
              t.type === "choice_threshold" &&
              !(typeof t.minShare === "number" && t.minShare > 0 && t.minShare <= 1)
            ) {
              fail(`${w}: choice_threshold braucht minShare in (0, 1].`);
            }
            break;
          case "choice_selected_by_any":
            if (isPlayerVoteBranch) fail(`${w}: ${t.type} passt nicht zu Spielerwahl.`);
            else if (!choiceIds.has(t.choiceId)) fail(`${w}: kennt keine Wahl \`${t.choiceId}\`.`);
            break;
          case "suspect_has_role":
            if (!isPlayerVoteBranch) fail(`${w}: ${t.type} geht nur mit Spielerwahl.`);
            if (!roleIds.has(t.roleId)) fail(`${w}: unbekannte Rolle \`${t.roleId}\`.`);
            break;
          case "suspect_has_allegiance":
            if (!isPlayerVoteBranch) fail(`${w}: ${t.type} geht nur mit Spielerwahl.`);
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
      if (b.callbackHint !== undefined) {
        if (typeof b.callbackHint !== "string") fail(`${w}: \`callbackHint\` muss ein String sein.`);
        else checkPublicText(`${w} callbackHint`, b.callbackHint);
      }
      if (b.keyDecision !== undefined) {
        if (typeof b.keyDecision !== "string") fail(`${w}: \`keyDecision\` muss ein String sein.`);
        else checkPublicText(`${w} keyDecision`, b.keyDecision);
      }
      if (b.impactWeight !== undefined && (typeof b.impactWeight !== "number" || b.impactWeight <= 0)) {
        fail(`${w}: \`impactWeight\` muss eine positive Zahl sein.`);
      }
      if (b.stateChanges !== undefined) checkStateChanges(w, b.stateChanges, choiceIds);

      if (node.round === totalRounds) {
        if (b.nextNodeId !== END_NODE) fail(`${w}: Runde ${totalRounds} muss auf ${END_NODE} zeigen.`);
      } else if (b.nextNodeId === END_NODE) {
        fail(`${w}: Vor Runde ${totalRounds} darf kein Ast das Spiel beenden.`);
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
    if (mode !== "room_split") {
      for (const cid of publicIds) {
        const referenced = branches.some((b: any) => b && b.trigger && b.trigger.choiceId === cid);
        if (!referenced) {
          warnings.push(`${where}: Wahl \`${cid}\` hat keinen eigenen Ast und landet immer im Fallback.`);
        }
      }
    }
  }

  if (start) {
    const seen = new Set<string>([story.startNodeId]);
    const queue: string[] = [story.startNodeId];
    while (queue.length > 0) {
      const n = nodes[queue.shift()!];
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

  const endings: any[] = Array.isArray(story.endings) ? story.endings : [];
  if (endings.length === 0) fail("Story: `endings` fehlt oder ist leer.");
  const endingIds = new Set<string>();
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

export function validateCampaign(
  chapters: any[],
  options: { strictText?: boolean } = {}
): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!Array.isArray(chapters) || chapters.length < 1 || chapters.length > 4) {
    errors.push("Kampagne: `chapters` muss 1 bis 4 Kapitel enthalten.");
    return { ok: false, errors, warnings };
  }
  const sigs = new Map<string, string>();
  chapters.forEach((ch, idx) => {
    const label = `Kapitel ${idx + 1} (${ch?.id || "unbekannt"})`;
    const res = validateGraph(ch, options);
    for (const e of res.errors) errors.push(`${label}: ${e}`);
    for (const w of res.warnings) warnings.push(`${label}: ${w}`);
    if (res.ok) {
      const sig = graphSignature(ch);
      if (sigs.has(sig)) {
        errors.push(
          `${label}: identische Graph-Signatur wie ${sigs.get(sig)} (${sig}) — Kapitel müssen sich strukturell unterscheiden.`
        );
      } else {
        sigs.set(sig, label);
      }
    }
  });
  return { ok: errors.length === 0, errors, warnings };
}

function nodeOf(story: any, gs: any) {
  return story.nodes[gs.nodeId] || null;
}

function nameOf(players: any[], id: string): string | null {
  const p = players.find((x) => x.id === id);
  return p ? p.name : null;
}

function hasFlag(gs: any, playerId: string, flag: string): boolean {
  return (gs.playerFlags[playerId] || []).includes(flag) || gs.flags.includes(flag);
}

function addPlayerFlag(gs: any, playerId: string, flag: string): void {
  const list = gs.playerFlags[playerId] || (gs.playerFlags[playerId] = []);
  if (!list.includes(flag)) list.push(flag);
}

function influenceTier(value: number): { tier: 1 | 2 | 3 | 4; label: string } {
  if (value >= 9) return { tier: 4, label: "Dominierend" };
  if (value >= 6) return { tier: 3, label: "Mächtig" };
  if (value >= 3) return { tier: 2, label: "Etabliert" };
  return { tier: 1, label: "Schwach" };
}

function getIntactAlliancePartner(gs: any, playerId: string | null): string | null {
  if (!playerId || !Array.isArray(gs.pacts)) return null;
  const pact = gs.pacts.find(
    (p: any) =>
      p.type === "alliance" &&
      (p.status === "active" || p.status === "kept") &&
      (p.fromId === playerId || p.toId === playerId)
  );
  if (!pact) return null;
  return pact.fromId === playerId ? pact.toId : pact.fromId;
}

function getShadowHouseWinner(gs: any, players: any[], topVotedId: string | null): string | null {
  if (!gs.playerInfluence || !gs.brokenPactsGiven) return null;
  const topInf = topVotedId ? gs.playerInfluence[topVotedId] ?? 0 : -1;
  let bestId: string | null = null;
  let bestInf = -1;
  for (const p of players) {
    const broken = gs.brokenPactsGiven[p.id] || 0;
    const inf = gs.playerInfluence[p.id] ?? 0;
    if (broken >= 1 && inf >= 7 && inf > topInf && inf > bestInf) {
      bestInf = inf;
      bestId = p.id;
    }
  }
  return bestId;
}

function conditionCtx(gs: any, players: any[]) {
  const topVotedId = gs.lastTopVotedId || gs.lastSuspectId || null;
  const partnerId = getIntactAlliancePartner(gs, topVotedId);
  const lastSubs = gs.lastVoteSubmissions || gs.submissions || {};
  const partnerVotedForTop =
    !!partnerId &&
    !!topVotedId &&
    lastSubs[partnerId] &&
    lastSubs[partnerId].targetPlayerId === topVotedId;
  const shadowWinnerId = getShadowHouseWinner(gs, players, topVotedId);
  const anyPactBroken = Array.isArray(gs.pacts) && gs.pacts.some((p: any) => p.status === "broken");
  const trappedCount = Array.isArray(gs.trappedPlayerIds) ? gs.trappedPlayerIds.length : 0;

  return {
    variables: gs.variables,
    flags: gs.flags,
    suspect: players.find((p) => p.id === gs.lastSuspectId) || null,
    playerCount: players.length,
    topVotedId,
    topVotedHasIntactAlliance: Boolean(topVotedId && partnerId && partnerVotedForTop),
    shadowHouseWins: Boolean(shadowWinnerId),
    shadowWinnerId,
    anyPactBroken,
    trappedCount,
  };
}

function templateCtx(gs: any, players: any[], { isPrivate = false } = {}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const seated = gs.seatOrder.map((id: string) => byId.get(id) || { id, name: null });
  const suspect = byId.get(gs.lastSuspectId);
  const ctx: any = {
    players: seated,
    variables: gs.variables,
    memory: gs.memory,
    suspect: suspect ? suspect.name : null,
    caseValues: gs.casePublic || {},
  };
  if (isPrivate) {
    ctx.roleHolders = {};
    for (const p of players) {
      if (p.roleId && !ctx.roleHolders[p.roleId]) ctx.roleHolders[p.roleId] = p.name;
    }
    ctx.casePrivateValues = gs.casePrivate || {};
  }
  return ctx;
}

function buildCaseSetup(story: any, playersWithRoles: any[], seatOrder: string[], options: any = {}) {
  const variants: any[] = Array.isArray(story.caseVariants) ? story.caseVariants : [];
  let chosenVariant: any = null;
  if (variants.length > 0) {
    if (options && options.caseVariantId) {
      chosenVariant = variants.find((v) => v.id === options.caseVariantId) || null;
    }
    if (!chosenVariant) {
      chosenVariant = variants[randomInt(variants.length)];
    }
  }

  const casePublic: Record<string, string> = {};
  const casePrivate: Record<string, string> = {};
  if (chosenVariant) {
    casePublic.variantTitle = chosenVariant.title;
    casePublic.variantSummary = chosenVariant.summary;
    Object.assign(casePublic, chosenVariant.publicFields || {});
    Object.assign(casePrivate, chosenVariant.privateFields || {});
  }

  const manifestTraits: any[] = Array.isArray(story.manifestTraits) ? story.manifestTraits : [];
  let manifest: { playerId: string; playerName: string; traits: Record<string, string> }[] = [];
  let killerTraits: Record<string, string> | null = null;

  if (manifestTraits.length === 3 && playersWithRoles.length > 0) {
    const primaryTraitor =
      playersWithRoles.find((p) => p.roleId === "murderer") ||
      playersWithRoles.find((p) => p.allegiance === "traitor") ||
      playersWithRoles[0];
    const killerBits: [number, number, number] = [randomInt(2), randomInt(2), randomInt(2)];

    const hamming1: [number, number, number][] = shuffle([
      [1 - killerBits[0], killerBits[1], killerBits[2]],
      [killerBits[0], 1 - killerBits[1], killerBits[2]],
      [killerBits[0], killerBits[1], 1 - killerBits[2]],
    ]);
    const restTuples: [number, number, number][] = shuffle([
      [1 - killerBits[0], 1 - killerBits[1], killerBits[2]],
      [1 - killerBits[0], killerBits[1], 1 - killerBits[2]],
      [killerBits[0], 1 - killerBits[1], 1 - killerBits[2]],
      [1 - killerBits[0], 1 - killerBits[1], 1 - killerBits[2]],
    ]);
    const innocentPool = [...hamming1, ...restTuples];

    const bitsByPlayer = new Map<string, [number, number, number]>();
    bitsByPlayer.set(primaryTraitor.id, killerBits);
    const others = shuffle(playersWithRoles.filter((p) => p.id !== primaryTraitor.id));
    others.forEach((p, idx) => {
      bitsByPlayer.set(p.id, innocentPool[idx % innocentPool.length]);
    });

    killerTraits = {};
    manifestTraits.forEach((t, idx) => {
      const kVal = t.values[killerBits[idx]];
      const dVal = t.values[1 - killerBits[idx]];
      killerTraits![t.key] = kVal;
      casePublic[`killer_${t.key}`] = kVal;
      casePrivate[`killer_${t.key}`] = kVal;
      casePrivate[`decoy_${t.key}`] = dVal;
    });

    const byId = new Map(playersWithRoles.map((p) => [p.id, p]));
    const orderedIds = seatOrder && seatOrder.length === playersWithRoles.length
      ? seatOrder
      : playersWithRoles.map((p) => p.id);
    manifest = orderedIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((p) => {
        const bits = bitsByPlayer.get(p.id) || [0, 0, 0];
        const traits: Record<string, string> = {};
        manifestTraits.forEach((t, idx) => {
          traits[t.key] = t.values[bits[idx]];
        });
        return { playerId: p.id, playerName: p.name, traits };
      });
  }

  return {
    caseVariantId: chosenVariant ? chosenVariant.id : null,
    caseVariantTitle: chosenVariant ? chosenVariant.title : null,
    caseVariantSummary: chosenVariant ? chosenVariant.summary : null,
    casePublic,
    casePrivate,
    manifestTraits,
    manifest,
    killerTraits,
  };
}

function grantClueToPlayer(
  story: any,
  gs: any,
  players: any[],
  playerId: string,
  clueId: string,
  source = "Ermittlung"
): void {
  const def = story.clues && story.clues[clueId];
  if (!def) return;
  const list = gs.playerClues[playerId] || (gs.playerClues[playerId] = []);
  if (list.some((c: any) => c.clueId === clueId && !c.sharedBy)) return;
  const privateCtx = templateCtx(gs, players, { isPrivate: true });
  list.push({
    instanceId: `${clueId}_${gs.round}_${list.length}`,
    clueId,
    title: renderTemplate(def.title, privateCtx),
    category: def.category || "spur",
    text: renderTemplate(def.text, privateCtx),
    round: gs.round,
    source,
    sharedBy: null,
    isFake: !!def.isFake,
  });
}

function sanitizeClueForClient(clue: any) {
  return {
    instanceId: clue.instanceId,
    clueId: clue.clueId,
    title: clue.title,
    category: clue.category,
    text: clue.text,
    round: clue.round,
    source: clue.source,
    sharedBy: clue.sharedBy || null,
  };
}

function buildTensionSummary(gs: any) {
  const mode = gs.mode || "deduction";
  if (mode === "intrigue") {
    const stab = gs.variables.stabilitaet ?? 60;
    const unruhe = gs.variables.unruhe ?? 15;
    const stabilitaetStage =
      stab >= 70
        ? { level: 4, label: "Fester Kronrat" }
        : stab >= 45
          ? { level: 3, label: "Fragiles Gleichgewicht" }
          : stab >= 25
            ? { level: 2, label: "Risse im Reich" }
            : { level: 1, label: "Kurz vor dem Zerfall" };
    const unruheStage =
      unruhe >= 70
        ? { level: 4, label: "Aufstand vor den Toren" }
        : unruhe >= 45
          ? { level: 3, label: "Klingen locker" }
          : unruhe >= 20
            ? { level: 2, label: "Gespannte Stimmung" }
            : { level: 1, label: "Höfische Ruhe" };
    return {
      panik: unruheStage,
      misstrauen: unruheStage,
      hinweise: stabilitaetStage,
      stabilitaet: stabilitaetStage,
      unruhe: unruheStage,
    };
  }
  if (mode === "escape") {
    const licht = gs.variables.licht ?? 80;
    const siegel = gs.variables.siegel ?? 0;
    const lichtStage =
      licht >= 65
        ? { level: 4, label: "Helle Flammen" }
        : licht >= 40
          ? { level: 3, label: "Flackernd" }
          : licht >= 20
            ? { level: 2, label: "Dämmerung" }
            : { level: 1, label: "Letzte Glut" };
    const siegelStage =
      siegel >= 5
        ? { level: 4, label: "Bann bereit" }
        : siegel >= 3
          ? { level: 3, label: "Fluchtweg offen" }
          : siegel >= 1
            ? { level: 2, label: "Erster Riegel" }
            : { level: 1, label: "Verschlossen" };
    return {
      panik: lichtStage,
      misstrauen: lichtStage,
      hinweise: siegelStage,
      licht: lichtStage,
      siegel: siegelStage,
    };
  }

  const panik = gs.variables.panik || 0;
  const misstrauen = gs.variables.misstrauen || 0;
  const hinweise = gs.variables.hinweise || 0;

  const panikStage =
    panik >= 65
      ? { level: 4, label: "Kurz vor Eskalation" }
      : panik >= 40
        ? { level: 3, label: "Nerven liegen blank" }
        : panik >= 15
          ? { level: 2, label: "Unruhig" }
          : { level: 1, label: "Noch gefasst" };

  const misstrauenStage =
    misstrauen >= 70
      ? { level: 4, label: "Keiner traut niemandem" }
      : misstrauen >= 45
        ? { level: 3, label: "Offener Argwohn" }
        : misstrauen >= 20
          ? { level: 2, label: "Erste Zweifel" }
          : { level: 1, label: "Vorsichtig" };

  const hinweiseStage =
    hinweise >= 6
      ? { level: 4, label: "Beweislast erdrückend" }
      : hinweise >= 4
        ? { level: 3, label: "Bild fügt sich" }
        : hinweise >= 2
          ? { level: 2, label: "Erste Spuren" }
          : { level: 1, label: "Kaum Anhaltspunkte" };

  return {
    panik: panikStage,
    misstrauen: misstrauenStage,
    hinweise: hinweiseStage,
  };
}

function resolveHookTargets(hookDef: any, gs: any, players: any[]): string[] {
  const ids = players.map((p) => p.id);
  if (ids.length === 0) return [];
  const spec = hookDef.targets || DEFAULT_HOOK_TARGETS[hookDef.type];
  if (spec === "all") return ids;
  if (spec === "pair_random") return shuffle(ids).slice(0, 2);
  if (spec === "random_one") return [ids[randomInt(ids.length)]];
  if (spec === "suspect") {
    return gs.lastSuspectId && ids.includes(gs.lastSuspectId)
      ? [gs.lastSuspectId]
      : [ids[randomInt(ids.length)]];
  }
  if (typeof spec === "string" && spec.startsWith("role:")) {
    const roleId = spec.slice(5);
    return players.filter((p) => p.roleId === roleId).map((p) => p.id);
  }
  return [];
}

function recipientsOf(spec: string, gs: any, players: any[]): string[] {
  if (spec === "all") return players.map((p) => p.id);
  if (spec === "suspect") return gs.lastSuspectId ? [gs.lastSuspectId] : [];
  if (spec === "hookTargets") return gs.hook ? [...gs.hook.targetIds] : [];
  if (spec === "trapped") return Array.isArray(gs.trappedPlayerIds) ? [...gs.trappedPlayerIds] : [];
  if (spec === "free") {
    const trapped = new Set(gs.trappedPlayerIds || []);
    return players.filter((p) => !trapped.has(p.id)).map((p) => p.id);
  }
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

function adjustInfluence(gs: any, playerId: string, delta: number): void {
  if (!gs.playerInfluence) gs.playerInfluence = {};
  const cur = gs.playerInfluence[playerId] ?? DEFAULT_INFLUENCE;
  gs.playerInfluence[playerId] = clamp(cur + delta, MIN_INFLUENCE, MAX_INFLUENCE);
}

function applyVarDelta(story: any, gs: any, name: string, delta: number): void {
  if (typeof delta !== "number" || delta === 0) return;
  const bounds: Record<string, [number, number]> = {
    ...DEFAULT_BOUNDS,
    ...(story.variableBounds || {}),
  };
  const cap = ROUND_CAPS[name];
  let allowed = delta;
  if (cap) {
    const [capMin, capMax] = cap;
    const used = gs.roundDeltas[name] || 0;
    allowed = clamp(used + delta, capMin, capMax) - used;
    gs.roundDeltas[name] = used + allowed;
  }
  const [lo, hi] = bounds[name] || [0, Number.POSITIVE_INFINITY];
  gs.variables[name] = clamp((gs.variables[name] || 0) + allowed, lo, hi);
}

function applyStateChanges(story: any, gs: any, players: any[], sc: any): void {
  if (!sc) return;

  for (const [field, name] of Object.entries(DELTA_FIELDS)) {
    const delta = sc[field];
    if (typeof delta !== "number" || delta === 0) continue;
    applyVarDelta(story, gs, name, delta);
  }

  for (const f of sc.setFlags || []) {
    if (!gs.flags.includes(f)) gs.flags.push(f);
  }
  if (Array.isArray(sc.clearFlags) && sc.clearFlags.length > 0) {
    gs.flags = gs.flags.filter((f: string) => !sc.clearFlags.includes(f));
  }
  for (const grant of sc.grantPlayerFlags || []) {
    for (const id of recipientsOf(grant.to, gs, players)) addPlayerFlag(gs, id, grant.flag);
  }
  for (const grant of sc.grantClues || []) {
    for (const id of recipientsOf(grant.to, gs, players)) {
      grantClueToPlayer(story, gs, players, id, grant.clueId, grant.source || "Notiz");
    }
  }
  for (const grant of sc.grantInfluence || []) {
    for (const id of recipientsOf(grant.to, gs, players)) {
      adjustInfluence(gs, id, grant.delta);
    }
  }
  if (sc.trapPlayer && Array.isArray(players) && players.length > 0) {
    if (!Array.isArray(gs.trappedPlayerIds)) gs.trappedPlayerIds = [];
    const already = new Set(gs.trappedPlayerIds);
    let pool = players.filter((p) => !already.has(p.id));
    if (typeof sc.trapPlayer === "string" && sc.trapPlayer.startsWith("random_in_room:")) {
      const targetRoom = sc.trapPlayer.slice(15);
      const inRoom = pool.filter((p) => gs.playerLocations && gs.playerLocations[p.id] === targetRoom);
      if (inRoom.length > 0) pool = inRoom;
    }
    if (pool.length > 0) {
      const victim = pool[randomInt(pool.length)];
      gs.trappedPlayerIds.push(victim.id);
      addPlayerFlag(gs, victim.id, "ist_eingeschlossen");
      if (!gs.flags.includes("jemand_eingeschlossen")) gs.flags.push("jemand_eingeschlossen");
      gs.memory.push({
        kind: "trapped_player",
        text: `${victim.name} wurde eingeschlossen!`,
        round: gs.round,
      });
    }
  }
  if (sc.rescueAll === true) {
    gs.trappedPlayerIds = [];
    gs.flags = gs.flags.filter((f: string) => f !== "jemand_eingeschlossen");
    for (const p of players) {
      if (Array.isArray(gs.playerFlags[p.id])) {
        gs.playerFlags[p.id] = gs.playerFlags[p.id].filter((f: string) => f !== "ist_eingeschlossen");
      }
    }
  }
  if (sc.rememberEvent) {
    gs.memory.push({
      kind: sc.rememberEvent.kind,
      text: renderTemplate(sc.rememberEvent.text, templateCtx(gs, players)),
      round: gs.round,
    });
  }
}

function uniqueTop(
  counts: Record<string, number>,
  tiebreakValues?: Record<string, number>
): string | null {
  let bestIds: string[] = [];
  let best = 0;
  for (const [id, n] of Object.entries(counts)) {
    if (n > best) {
      best = n;
      bestIds = [id];
    } else if (n === best && best > 0) {
      bestIds.push(id);
    }
  }
  if (best <= 0 || bestIds.length === 0) return null;
  if (bestIds.length === 1) return bestIds[0];
  if (tiebreakValues) {
    let tbBest = -Infinity;
    let tbIds: string[] = [];
    for (const id of bestIds) {
      const val = tiebreakValues[id] ?? 0;
      if (val > tbBest) {
        tbBest = val;
        tbIds = [id];
      } else if (val === tbBest) {
        tbIds.push(id);
      }
    }
    return tbIds.length === 1 ? tbIds[0] : null;
  }
  return null;
}

function computeTally(node: any, gs: any, players: any[]) {
  const counts: Record<string, number> = {};
  const selected = new Set<string>();
  let submitted = 0;
  const defs = new Map<string, any>((node.interaction.choices || []).map((c: any) => [c.id, c]));
  const isPlayerVote =
    node.interaction.mode === "suspect_vote" ||
    (node.interaction.mode === "council_vote" && node.interaction.voteTarget === "player");

  for (const p of players) {
    const sub = gs.submissions[p.id];
    if (!sub) continue;
    submitted += 1;
    const weight = node.interaction.mode === "council_vote" ? sub.weight || 1 : 1;
    if (isPlayerVote) {
      if (sub.targetPlayerId) {
        counts[sub.targetPlayerId] = (counts[sub.targetPlayerId] || 0) + weight;
      }
      continue;
    }
    const def = defs.get(sub.choiceId);
    if (!def) continue;
    selected.add(def.id);
    const shown = def.onlyForRole || def.onlyForTrapped ? def.coverAs : def.id;
    counts[shown] = (counts[shown] || 0) + weight;
  }

  const tiebreak =
    node.interaction.mode === "council_vote" && node.interaction.voteTarget === "player"
      ? gs.playerInfluence
      : undefined;

  return {
    counts,
    selected,
    topId: uniqueTop(counts, tiebreak),
    eligible: players.length,
    submitted,
  };
}

function triggerMatches(trigger: any, tally: any, players: any[]): boolean {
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

function isHookComplete(hookDef: any, hookState: any, players: any[]): boolean {
  if (!hookState) return false;
  const present = new Set(players.map((p) => p.id));
  const targets = hookState.targetIds.filter((id: string) => present.has(id));
  if (targets.length === 0) return false;
  const confirmed = targets.filter((id: string) => hookState.confirmations[id]);
  switch (hookDef.type) {
    case "nerve_check":
      return confirmed.length > 0;
    case "secret_pact":
      return targets.length >= 2 && confirmed.length === targets.length;
    default:
      return confirmed.length === targets.length;
  }
}

function pay(gs: any, player: any, method: string, sips: number, jokerAllowed: boolean): string {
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
  if (method === "alternative") {
    return "alternative";
  }
  throw new Error("PAYMENT_REQUIRED");
}

export function assignGraphRoles(story: any, players: any[], options: any = {}) {
  const order = shuffle(players);
  const n = order.length;
  const core = story.roles.filter((r: any) => !r.filler && n >= (r.minPlayers || 0));
  const fillers = shuffle(story.roles.filter((r: any) => r.filler));
  const picked = order.map((_p, i) => {
    if (i < core.length) return core[i];
    return fillers.length ? fillers[(i - core.length) % fillers.length] : null;
  });

  const seatOrder = shuffle(players).map((p) => p.id);
  const withRoles = order.map((p, i) => ({
    ...p,
    roleId: picked[i] ? picked[i].id : null,
    allegiance: picked[i] ? picked[i].allegiance : null,
  }));
  const caseSetup = buildCaseSetup(story, withRoles, seatOrder, options);

  const ctxBase = templateCtx(
    {
      seatOrder,
      variables: {},
      memory: [],
      lastSuspectId: null,
      casePublic: caseSetup.casePublic,
      casePrivate: caseSetup.casePrivate,
    },
    withRoles,
    { isPrivate: true }
  );

  const assignments: any[] = [];
  order.forEach((p, i) => {
    const def = picked[i];
    if (!def) return;
    assignments.push({
      playerId: p.id,
      roleId: def.id,
      role: def.name,
      allegiance: def.allegiance,
      secretPrompt: renderTemplate(def.secretPrompt, { ...ctxBase, role: def.name }),
      personalGoalLabel: def.personalGoal ? renderTemplate(def.personalGoal.label, ctxBase) : null,
    });
  });
  return { assignments, seatOrder, caseSetup };
}

export interface CampaignCarryover {
  fromChapter: number;
  chapterEndingId: string;
  chapterEndingTitle: string;
  caseVariantId: string | null;
  caseVariantTitle: string | null;
  caseVariantSummary: string | null;
  casePublic: Record<string, string>;
  casePrivate: Record<string, string>;
  manifestTraits: any[];
  manifestByRole: Record<string, Record<string, string>>;
  killerTraits: Record<string, string> | null;
  variables: Record<string, number>;
  flags: string[];
  cluesByRole: Record<
    string,
    { clueId: string; title: string; category: string; text: string; round: number; source: string }[]
  >;
  keyDecisions: { chapter: number; round: number; nodeTitle: string; text: string }[];
  recapLines: string[];
  goalsMetByRole: Record<string, number>;
}

const MAX_CARRYOVER_BYTES = 4096;

/**
 * Extrahiert einen deterministischen, gedämpften Carryover-Snapshot (< 4 KB JSON)
 * am Ende eines Kapitels für das nächste Kapitel der Kampagne.
 */
export function extractCarryover(
  _story: any,
  gs: any,
  players: any[],
  chapterEnding: any,
  chapterNumber = 1
): CampaignCarryover {
  const endingId = chapterEnding?.endingId || chapterEnding?.outcomeKey || "unknown";
  const endingTitle = chapterEnding?.title || `Kapitel ${chapterNumber} abgeschlossen`;

  // Deterministische Dämpfer: panik/misstrauen max. 40, hinweise max. 3
  const dampedVars: Record<string, number> = {
    panik: clamp(Math.round((gs.variables?.panik || 0) * 0.4), 0, 40),
    misstrauen: clamp(Math.round((gs.variables?.misstrauen || 0) * 0.4), 0, 40),
    hinweise: clamp(Math.round((gs.variables?.hinweise || 0) * 0.35), 0, 3),
  };

  // Wichtige Flags + explizites Kapitel-Ergebnis-Flag für spätere Rückbezüge
  const carriedFlags = new Set<string>(
    (Array.isArray(gs.flags) ? gs.flags : []).filter((f: string) => typeof f === "string" && f.length <= 48)
  );
  carriedFlags.add(`k${chapterNumber}_ending_${endingId}`);
  if (chapterNumber === 1) {
    if (chapterEnding?.winnerAllegiance === "town") {
      carriedFlags.add("k1_taeter_gefasst");
    } else if (endingId === "entgleisung") {
      carriedFlags.add("k1_entgleisung");
    } else {
      carriedFlags.add("k1_taeter_entkommen");
    }
  } else {
    if (chapterEnding?.winnerAllegiance === "town" || chapterEnding?.winnerAllegiance === "team") {
      carriedFlags.add(`k${chapterNumber}_erfolg`);
    } else {
      carriedFlags.add(`k${chapterNumber}_gescheitert`);
    }
  }

  // Bordkarten pro Rolle (stabil auch bei Spielerwechsel am 2. Abend!)
  const manifestByRole: Record<string, Record<string, string>> = {};
  const manifestByPlayer = new Map<string, Record<string, string>>(
    (gs.manifest || []).map((m: any) => [m.playerId, m.traits || {}])
  );
  for (const p of players) {
    if (p.roleId && manifestByPlayer.has(p.id)) {
      manifestByRole[p.roleId] = { ...manifestByPlayer.get(p.id)! };
    }
  }

  // Schlüssel-Spuren (max. 2 pro Rolle, insgesamt max. 6, damit Carryover kompakt < 4 KB bleibt)
  const cluesByRole: CampaignCarryover["cluesByRole"] = {};
  let totalClues = 0;
  for (const p of players) {
    if (!p.roleId || totalClues >= 6) continue;
    const raw: any[] = (gs.playerClues && gs.playerClues[p.id]) || [];
    const picked = raw
      .filter((c) => !c.sharedBy && !c.isFake)
      .slice(0, Math.min(2, 6 - totalClues))
      .map((c) => ({
        clueId: String(c.clueId || ""),
        title: String(c.title || "").slice(0, 60),
        category: String(c.category || "kontext"),
        text: String(c.text || "").slice(0, 140),
        round: Number(c.round || 1),
        source: `Akte K${chapterNumber}`,
      }));
    if (picked.length > 0) {
      cluesByRole[p.roleId] = picked;
      totalClues += picked.length;
    }
  }

  const priorDecs: CampaignCarryover["keyDecisions"] = Array.isArray(gs.priorKeyDecisions)
    ? [...gs.priorKeyDecisions]
    : [];
  const newDecs = (chapterEnding?.keyDecisions || []).slice(0, 2).map((d: any) => ({
    chapter: chapterNumber,
    round: Number(d.round || 1),
    nodeTitle: String(d.nodeTitle || "").slice(0, 48),
    text: String(d.text || "").slice(0, 130),
  }));
  const keyDecisions = [...priorDecs, ...newDecs].slice(-4);

  const goalsMetByRole: Record<string, number> = { ...(gs.goalsMetByRole || {}) };
  for (const rev of chapterEnding?.roleReveals || []) {
    if (rev.roleId && rev.personalGoalMet) {
      goalsMetByRole[rev.roleId] = (goalsMetByRole[rev.roleId] || 0) + 1;
    }
  }

  // Genau 3 prägnante Sätze für „Was bisher geschah“
  const nextHookLine =
    chapterNumber === 1
      ? chapterEnding?.winnerAllegiance === "town"
        ? "Der Täter im Zug wurde gestellt — doch am Grenzbahnhof taucht eine Spur zum wahren Drahtzieher auf."
        : "Die Wahrheit im Zug blieb im Sturm verborgen — nun beginnt die fieberhafte Jagd durch das Grenzdepot."
      : chapterNumber === 2
        ? chapterEnding?.winnerAllegiance === "town" || chapterEnding?.winnerAllegiance === "team"
          ? "Ihr habt das Grenzdepot gesichert — jetzt versammeln sich alle Zeugen zum Tribunal im Grand Hotel."
          : "Das Grenzdepot versank im Nebel — im Grand Hotel folgt nun die letzte, gnadenlose Gegenüberstellung."
        : "Alle Spuren aus den bisherigen Kapiteln laufen im großen Finale zusammen.";
  const recapLines: string[] = [
    `Kapitel ${chapterNumber} endete mit „${endingTitle}“.`,
    newDecs[0]
      ? `Entscheidend in Runde ${newDecs[0].round}: ${newDecs[0].text}`
      : `Die Gruppe sicherte ${gs.variables?.hinweise ?? 0} Hinweise bei Panik-Stand ${gs.variables?.panik ?? 0}.`,
    nextHookLine,
  ];

  // Kompakte Kopie von casePublic/casePrivate (max. 120 Zeichen je Wert, damit Carryover sicher < 4 KB bleibt)
  const trimRecord = (rec: Record<string, any> | undefined, maxValLen = 120): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(rec || {})) {
      if (typeof v === "string") out[k] = v.slice(0, maxValLen);
    }
    return out;
  };

  const carryover: CampaignCarryover = {
    fromChapter: chapterNumber,
    chapterEndingId: endingId,
    chapterEndingTitle: endingTitle,
    caseVariantId: gs.caseVariantId || null,
    caseVariantTitle: gs.caseVariantTitle ? String(gs.caseVariantTitle).slice(0, 80) : null,
    caseVariantSummary: gs.caseVariantSummary ? String(gs.caseVariantSummary).slice(0, 140) : null,
    casePublic: trimRecord(gs.casePublic, 90),
    casePrivate: trimRecord(gs.casePrivate, 90),
    manifestTraits: Array.isArray(gs.manifestTraits) ? [...gs.manifestTraits] : [],
    manifestByRole,
    killerTraits: gs.killerTraits ? { ...gs.killerTraits } : null,
    variables: dampedVars,
    flags: [...carriedFlags].slice(0, 24),
    cluesByRole,
    keyDecisions,
    recapLines,
    goalsMetByRole,
  };

  // Harte 4-KB-UTF-8-Garantie (Worker- & Node-kompatibel via TextEncoder)
  const encoder = new TextEncoder();
  const utf8Len = () => encoder.encode(JSON.stringify(carryover)).length;
  while (utf8Len() >= MAX_CARRYOVER_BYTES) {
    const rolesWithClues = Object.keys(carryover.cluesByRole);
    if (rolesWithClues.length > 0) {
      delete carryover.cluesByRole[rolesWithClues[rolesWithClues.length - 1]];
      continue;
    }
    if (Object.keys(carryover.casePrivate).length > 0) {
      carryover.casePrivate = {};
      continue;
    }
    if (Object.keys(carryover.casePublic).length > 0) {
      carryover.casePublic = {};
      continue;
    }
    if (carryover.keyDecisions.length > 1) {
      carryover.keyDecisions.shift();
      continue;
    }
    break;
  }

  return carryover;
}

/**
 * Wendet einen gespeicherten Carryover-Snapshot deterministisch auf den Zustand
 * eines neuen Kapitels an (inkl. gedämpfter Variablen, Flags, Akten-Spuren und
 * konsistenter Bordkarten-Zuordnung per Rolle). Joker bleiben frisch aufgefüllt.
 */
export function applyCarryover(
  story: any,
  gs: any,
  players: any[],
  carryover: CampaignCarryover | null | undefined
): void {
  if (!carryover) return;

  // 1. Gedämpfte Variablen innerhalb der Story-Grenzen anwenden
  const varBounds: Record<string, [number, number]> = {
    ...DEFAULT_BOUNDS,
    ...(story.variableBounds || {}),
  };
  for (const [k, rawVal] of Object.entries(carryover.variables || {})) {
    if (typeof rawVal !== "number") continue;
    const capped =
      k === "panik" || k === "misstrauen"
        ? clamp(rawVal, 0, 40)
        : k === "hinweise"
          ? clamp(rawVal, 0, 3)
          : rawVal;
    const [lo, hi] = varBounds[k] || [0, Number.POSITIVE_INFINITY];
    gs.variables[k] = clamp(capped, lo, hi);
  }

  // 2. Flags übernehmen (ohne Duplikate)
  for (const f of carryover.flags || []) {
    if (typeof f === "string" && !gs.flags.includes(f)) gs.flags.push(f);
  }

  // 3. Fall-Kontext & Bordkarten-Konsistenz über roleId erhalten
  if (carryover.caseVariantId) gs.caseVariantId = carryover.caseVariantId;
  if (carryover.caseVariantTitle) gs.caseVariantTitle = carryover.caseVariantTitle;
  if (carryover.caseVariantSummary) gs.caseVariantSummary = carryover.caseVariantSummary;
  if (carryover.casePublic && Object.keys(carryover.casePublic).length > 0) {
    gs.casePublic = { ...gs.casePublic, ...carryover.casePublic };
  }
  if (carryover.casePrivate && Object.keys(carryover.casePrivate).length > 0) {
    gs.casePrivate = { ...gs.casePrivate, ...carryover.casePrivate };
  }
  if (carryover.killerTraits) {
    gs.killerTraits = { ...carryover.killerTraits };
  }
  if (Array.isArray(carryover.manifestTraits) && carryover.manifestTraits.length > 0 && gs.manifestTraits.length === 0) {
    gs.manifestTraits = [...carryover.manifestTraits];
  }
  if (carryover.manifestByRole && Object.keys(carryover.manifestByRole).length > 0 && gs.manifestTraits.length > 0) {
    gs.manifest = players.map((p) => {
      const savedTraits = p.roleId ? carryover.manifestByRole[p.roleId] : null;
      const existing = (gs.manifest || []).find((m: any) => m.playerId === p.id);
      return {
        playerId: p.id,
        playerName: p.name,
        traits: savedTraits ? { ...savedTraits } : existing ? { ...existing.traits } : {},
      };
    });
  }

  // 4. Schlüssel-Spuren aus Vor-Kapitel ins Notizbuch übernehmen (gemappt nach roleId)
  for (const p of players) {
    const carried = p.roleId ? carryover.cluesByRole?.[p.roleId] : null;
    if (!Array.isArray(carried) || carried.length === 0) continue;
    const list = gs.playerClues[p.id] || (gs.playerClues[p.id] = []);
    for (const c of carried) {
      if (list.some((x: any) => x.clueId === c.clueId)) continue;
      list.push({
        instanceId: `carry_${c.clueId}_${list.length}`,
        clueId: c.clueId,
        title: c.title,
        category: c.category || "kontext",
        text: c.text,
        round: 0,
        source: c.source || `Akte K${carryover.fromChapter}`,
        sharedBy: null,
        isFake: false,
      });
    }
  }

  // 5. Entscheidungs-Historie & Ziel-Zähler mitführen; Joker immer frisch pro Kapitel!
  gs.priorKeyDecisions = Array.isArray(carryover.keyDecisions) ? [...carryover.keyDecisions] : [];
  gs.goalsMetByRole = { ...(carryover.goalsMetByRole || {}) };
  gs.carryoverRecap = Array.isArray(carryover.recapLines) ? [...carryover.recapLines] : [];
  const jokerCount = story.jokersPerPlayer !== undefined ? story.jokersPerPlayer : DEFAULT_JOKERS;
  for (const p of players) {
    gs.jokers[p.id] = jokerCount;
  }
}

export function createGraphState(
  story: any,
  players: any[],
  seatOrder?: string[],
  caseSetup?: any,
  carryover?: CampaignCarryover | null
) {
  const mode = storyModeOf(story);
  const totalRounds = totalRoundsOf(story);
  const startInfluence = Number(story?.mechanics?.startingInfluence ?? DEFAULT_INFLUENCE);
  const jokers: Record<string, number> = {};
  const playerFlags: Record<string, string[]> = {};
  const playerClues: Record<string, any[]> = {};
  const playerInfluence: Record<string, number> = {};
  const brokenPactsGiven: Record<string, number> = {};
  const keptPactsCount: Record<string, number> = {};
  const pactAlerts: Record<string, { round: number; kind: string; text: string }[]> = {};
  const playerLocations: Record<string, string> = {};
  const visitedRoomsHistory: Record<string, string[]> = {};
  const jokerCount = story.jokersPerPlayer !== undefined ? story.jokersPerPlayer : DEFAULT_JOKERS;
  const startRoom = Array.isArray(story.rooms) && story.rooms[0] ? story.rooms[0].id : null;

  for (const p of players) {
    jokers[p.id] = jokerCount;
    playerFlags[p.id] = [];
    playerClues[p.id] = [];
    if (mode === "intrigue") {
      playerInfluence[p.id] = clamp(startInfluence, MIN_INFLUENCE, MAX_INFLUENCE);
      brokenPactsGiven[p.id] = 0;
      keptPactsCount[p.id] = 0;
      pactAlerts[p.id] = [];
    }
    if (mode === "escape") {
      if (startRoom) playerLocations[p.id] = startRoom;
      visitedRoomsHistory[p.id] = [];
    }
  }

  const effectiveSeatOrder = seatOrder || players.map((p) => p.id);
  const resolvedCase =
    caseSetup || buildCaseSetup(story, players, effectiveSeatOrder);

  const gs: any = {
    format: "graph",
    mode,
    totalRounds,
    nodeId: story.startNodeId,
    round: 1,
    variables: { ...DEFAULT_VARIABLES, ...(story.variables || {}) },
    visibleResources: Array.isArray(story?.mechanics?.visibleResources)
      ? [...story.mechanics.visibleResources]
      : [],
    pactRounds: Array.isArray(story?.mechanics?.pactRounds) ? [...story.mechanics.pactRounds] : [],
    rooms: Array.isArray(story.rooms) ? story.rooms : [],
    flags: [],
    playerFlags,
    playerClues,
    playerInfluence,
    pacts: [],
    pactOfferedThisRound: {},
    brokenPactsGiven,
    keptPactsCount,
    pactAlerts,
    playerLocations,
    visitedRoomsHistory,
    trappedPlayerIds: [],
    sharedThisRound: {},
    jokers,
    seatOrder: effectiveSeatOrder,
    caseVariantId: resolvedCase.caseVariantId,
    caseVariantTitle: resolvedCase.caseVariantTitle,
    caseVariantSummary: resolvedCase.caseVariantSummary,
    casePublic: resolvedCase.casePublic || {},
    casePrivate: resolvedCase.casePrivate || {},
    manifestTraits: resolvedCase.manifestTraits || [],
    manifest: resolvedCase.manifest || [],
    killerTraits: resolvedCase.killerTraits || null,
    memory: [],
    history: [],
    decisionLog: [],
    previousResolution: null,
    previousCallbackHint: null,
    lastSuspectId: null,
    lastTopVotedId: null,
    lastVoteSubmissions: null,
    submissions: {},
    hook: null,
    insights: {},
    secretChoices: [],
    trappedChoices: [],
    roundDeltas: {},
    view: null,
    pendingNextNodeId: null,
    lastResolution: null,
    ended: false,
    ending: null,
  };

  // Start-Hinweise je Rolle ins Notizbuch eintragen
  for (const p of players) {
    const roleDef = (story.roles || []).find((r: any) => r.id === p.roleId);
    if (roleDef && Array.isArray(roleDef.startingClues)) {
      for (const cid of roleDef.startingClues) {
        grantClueToPlayer(story, gs, players, p.id, cid, "Startwissen");
      }
    }
  }

  if (carryover) {
    applyCarryover(story, gs, players, carryover);
  }

  enterNode(story, gs, players);
  return gs;
}

export function enterNode(story: any, gs: any, players: any[]) {
  const node = nodeOf(story, gs);
  if (!node) throw new Error("UNKNOWN_NODE");

  gs.round = node.round;
  gs.submissions = {};
  gs.sharedThisRound = {};
  gs.pactOfferedThisRound = {};
  gs.flags = gs.flags.filter((f: string) => f !== "pakt_gebrochen_runde");
  gs.roundDeltas = {
    panik: 0,
    hinweise: 0,
    misstrauen: 0,
    stabilitaet: 0,
    unruhe: 0,
    licht: 0,
    siegel: 0,
  };
  gs.pendingNextNodeId = null;
  gs.lastResolution = null;

  const cond = conditionCtx(gs, players);
  const base = templateCtx(gs, players);
  const privateBase = templateCtx(gs, players, { isPrivate: true });
  const ia = node.interaction;

  const available = (ia.choices || []).filter((c: any) => conditionsHold(c.requires, cond));
  gs.secretChoices = available
    .filter((c: any) => c.onlyForRole)
    .map((c: any) => ({
      id: c.id,
      label: renderTemplate(c.label, privateBase),
      onlyForRole: c.onlyForRole,
      requiresSipsOrJoker: c.requiresSipsOrJoker || 0,
      alternativeLabel: c.alternativeLabel ? renderTemplate(c.alternativeLabel, base) : null,
      breaksAlliance: !!c.breaksAlliance,
    }));
  gs.trappedChoices = available
    .filter((c: any) => c.onlyForTrapped)
    .map((c: any) => ({
      id: c.id,
      label: renderTemplate(c.label, privateBase),
      onlyForTrapped: true,
      escapeSelf: !!c.escapeSelf,
      requiresSipsOrJoker: c.requiresSipsOrJoker || 0,
      alternativeLabel: c.alternativeLabel ? renderTemplate(c.alternativeLabel, base) : null,
    }));

  const hookDef = node.drinkingHook;
  const targetIds = resolveHookTargets(hookDef, gs, players);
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
  const trappedSet = new Set(gs.trappedPlayerIds || []);

  gs.insights = {};
  for (const p of players) {
    const list: any[] = [];
    for (const ins of node.privateInsights || []) {
      if (ins.forRole && p.roleId !== ins.forRole) continue;
      if (ins.onlyForTrapped && !trappedSet.has(p.id)) continue;
      if (ins.requiresFlag && !hasFlag(gs, p.id, ins.requiresFlag)) continue;
      list.push({
        kind: ins.onlyForTrapped ? "trapped" : "insight",
        text: renderTemplate(ins.secretText, { ...privateBase, role: p.role }),
      });
    }
    gs.insights[p.id] = list;
  }

  // Optionale vorgeschaltete Sprech-/Diskussionsphase (`discuss`)
  gs.discussState = null;
  if (node.discuss && typeof node.discuss === "object") {
    const disc = node.discuss;
    const spec = disc.spotlightTarget || "all";
    let spotlightIds: string[] = [];
    if (spec === "all") {
      spotlightIds = players.map((p) => p.id);
    } else if (spec === "suspect") {
      spotlightIds = gs.lastSuspectId
        ? [gs.lastSuspectId]
        : players.length > 0
          ? [players[randomInt(players.length)].id]
          : [];
    } else if (spec === "random") {
      spotlightIds = players.length > 0 ? [players[randomInt(players.length)].id] : [];
    } else if (typeof spec === "string" && spec.startsWith("role:")) {
      const targetRole = spec.slice(5);
      spotlightIds = players.filter((p) => p.roleId === targetRole).map((p) => p.id);
      if (spotlightIds.length === 0 && players.length > 0) spotlightIds = [players[0].id];
    }

    const fragmentsByPlayer: Record<string, string> = {};
    if (disc.kind === "group_reconstruction" && Array.isArray(disc.privateFragments)) {
      const roleMatched = new Set<string>();
      const unusedFrags: any[] = [];
      for (const frag of disc.privateFragments) {
        if (frag.roleId) {
          const holder = players.find((p) => p.roleId === frag.roleId);
          if (holder && !fragmentsByPlayer[holder.id]) {
            fragmentsByPlayer[holder.id] = renderTemplate(frag.text, {
              ...privateBase,
              role: holder.role,
            });
            roleMatched.add(holder.id);
            continue;
          }
        }
        unusedFrags.push(frag);
      }
      const remainingPlayers = players.filter((p) => !roleMatched.has(p.id));
      const pool = unusedFrags.length > 0 ? unusedFrags : disc.privateFragments;
      remainingPlayers.forEach((p, idx) => {
        const frag = pool[idx % pool.length];
        fragmentsByPlayer[p.id] = renderTemplate(frag.text, {
          ...privateBase,
          role: p.role,
        });
      });
    }

    gs.discussState = {
      kind: disc.kind,
      seconds: disc.seconds,
      title: renderTemplate(disc.title, base),
      prompt: renderTemplate(disc.prompt, base),
      spotlightPlayerIds: spotlightIds,
      spotlightNames: spotlightIds
        .map((id) => nameOf(players, id))
        .filter((n): n is string => Boolean(n)),
      fragmentsByPlayer,
    };
  }

  gs.view = {
    format: "graph",
    mode: gs.mode || storyModeOf(story),
    id: node.id,
    round: node.round,
    totalRounds: gs.totalRounds || totalRoundsOf(story),
    act: node.act,
    title: node.title,
    clockTime: node.clockTime || null,
    previousResolution: gs.previousResolution,
    previousCallbackHint: gs.previousCallbackHint || null,
    publicNarrative: renderTemplate(node.publicNarrative, base),
    interaction: {
      mode: ia.mode,
      voteTarget: ia.voteTarget || null,
      noSelfVote: !!ia.noSelfVote,
      maxInfluenceSpend: ia.mode === "council_vote" ? Number(ia.maxInfluenceSpend ?? 2) : 0,
      deadlineSec: ia.deadlineSec,
      discussionPrompt: renderTemplate(ia.discussionPrompt, base),
      choices: available
        .filter((c: any) => !c.onlyForRole && !c.onlyForTrapped)
        .map((c: any) => ({
          id: c.id,
          label: renderTemplate(c.label, base),
          requiresSipsOrJoker: c.requiresSipsOrJoker || 0,
          alternativeLabel: c.alternativeLabel ? renderTemplate(c.alternativeLabel, base) : null,
          roomId: c.roomId || null,
          roomDescription: c.roomDescription ? renderTemplate(c.roomDescription, base) : null,
          riskHint: c.riskHint ? renderTemplate(c.riskHint, base) : null,
          breaksAlliance: !!c.breaksAlliance,
        })),
    },
    drinkingHook: {
      type: hookDef.type,
      publicInstruction: renderTemplate(hookDef.publicInstruction, {
        ...base,
        hookTarget: publicHookTarget,
      }),
      sips: hookDef.sips,
      jokerAllowed: hookDef.jokerAllowed,
      alternativeLabel: hookDef.alternativeLabel
        ? renderTemplate(hookDef.alternativeLabel, base)
        : null,
      publicTargetIds: isSecretPact ? [] : [...targetIds],
    },
  };
  return gs.view;
}

export function offerPact(
  story: any,
  gs: any,
  players: any[],
  fromPlayerId: string,
  payload: any = {}
) {
  if (gs.ended) throw new Error("GAME_OVER");
  if (gs.mode !== "intrigue") throw new Error("UNKNOWN_ACTION");
  const pactRounds: number[] = Array.isArray(gs.pactRounds) ? gs.pactRounds : [];
  if (!pactRounds.includes(gs.round)) throw new Error("PACT_ROUND_CLOSED");
  if (gs.pendingNextNodeId) throw new Error("PHASE_CLOSED");

  const from = players.find((p) => p.id === fromPlayerId);
  const to = players.find((p) => p.id === payload.targetPlayerId);
  if (!from) throw new Error("PLAYER_NOT_IN_ROOM");
  if (!to || to.id === from.id) throw new Error("INVALID_TARGET");

  const rawType = payload.type ?? payload.pactType;
  const pactType = rawType === "alliance" ? "alliance" : "vote_pact";
  if (gs.pactOfferedThisRound && gs.pactOfferedThisRound[from.id]) {
    throw new Error("ALREADY_OFFERED_PACT");
  }

  const activeForFrom = (gs.pacts || []).filter(
    (p: any) =>
      (p.status === "active" || p.status === "pending") &&
      (p.fromId === from.id || p.toId === from.id)
  );
  if (activeForFrom.length >= 2) throw new Error("PACT_LIMIT_REACHED");
  if (
    pactType === "alliance" &&
    activeForFrom.some((p: any) => p.type === "alliance")
  ) {
    throw new Error("PACT_LIMIT_REACHED");
  }
  const dup = (gs.pacts || []).some(
    (p: any) =>
      (p.status === "active" || p.status === "pending") &&
      p.type === pactType &&
      ((p.fromId === from.id && p.toId === to.id) || (p.fromId === to.id && p.toId === from.id))
  );
  if (dup) throw new Error("PACT_LIMIT_REACHED");

  const pact = {
    id: `pact_r${gs.round}_${gs.pacts.length + 1}`,
    type: pactType,
    fromId: from.id,
    toId: to.id,
    offeredRound: gs.round,
    status: "pending",
    resolvedRound: null,
    brokenById: null,
  };
  gs.pacts.push(pact);
  gs.pactOfferedThisRound[from.id] = pact.id;
  return pact;
}

export function respondPact(
  _story: any,
  gs: any,
  players: any[],
  playerId: string,
  payload: any = {}
) {
  if (gs.ended) throw new Error("GAME_OVER");
  if (gs.mode !== "intrigue") throw new Error("UNKNOWN_ACTION");
  const pactRounds: number[] = Array.isArray(gs.pactRounds) ? gs.pactRounds : [];
  if (!pactRounds.includes(gs.round)) throw new Error("PACT_ROUND_CLOSED");

  const me = players.find((p) => p.id === playerId);
  if (!me) throw new Error("PLAYER_NOT_IN_ROOM");
  const pact = (gs.pacts || []).find(
    (p: any) => p.id === payload.pactId && p.toId === playerId && p.status === "pending"
  );
  if (!pact) throw new Error("PACT_NOT_FOUND");

  if (payload.accept) {
    const activeForMe = (gs.pacts || []).filter(
      (p: any) => p.status === "active" && (p.fromId === playerId || p.toId === playerId)
    );
    if (activeForMe.length >= 2) throw new Error("PACT_LIMIT_REACHED");
    if (pact.type === "alliance" && activeForMe.some((p: any) => p.type === "alliance")) {
      throw new Error("PACT_LIMIT_REACHED");
    }
    pact.status = "active";
  } else {
    pact.status = "declined";
    pact.resolvedRound = gs.round;
  }
  return pact;
}

export function cancelPact(
  _story: any,
  gs: any,
  players: any[],
  playerId: string,
  payload: any = {}
) {
  if (gs.ended) throw new Error("GAME_OVER");
  if (gs.mode !== "intrigue") throw new Error("UNKNOWN_ACTION");
  const pactRounds: number[] = Array.isArray(gs.pactRounds) ? gs.pactRounds : [];
  if (!pactRounds.includes(gs.round)) throw new Error("PACT_ROUND_CLOSED");

  const me = players.find((p) => p.id === playerId);
  if (!me) throw new Error("PLAYER_NOT_IN_ROOM");
  const pact = (gs.pacts || []).find(
    (p: any) =>
      p.id === payload.pactId &&
      p.type === "alliance" &&
      p.status === "active" &&
      (p.fromId === playerId || p.toId === playerId)
  );
  if (!pact) throw new Error("PACT_NOT_FOUND");

  pact.status = "cancelled";
  pact.resolvedRound = gs.round;
  const otherId = pact.fromId === playerId ? pact.toId : pact.fromId;
  const pushAlert = (pid: string, text: string) => {
    const list = gs.pactAlerts[pid] || (gs.pactAlerts[pid] = []);
    list.push({ round: gs.round, kind: "cancelled", text });
  };
  pushAlert(otherId, `${me.name} hat euer Thron-Bündnis in Runde ${gs.round} offen gekündigt (kein Verrat).`);
  pushAlert(playerId, `Du hast dein Thron-Bündnis mit ${nameOf(players, otherId)} offen gekündigt.`);
  return pact;
}

export function submitChoice(story: any, gs: any, players: any[], playerId: string, payload: any = {}) {
  if (gs.ended) throw new Error("GAME_OVER");
  if (gs.pendingNextNodeId) throw new Error("PHASE_CLOSED");
  const node = nodeOf(story, gs);
  const player = players.find((p) => p.id === playerId);
  if (!player) throw new Error("PLAYER_NOT_IN_ROOM");
  if (gs.submissions[playerId]) throw new Error("ALREADY_CHOSE");

  const mode = node.interaction.mode;
  const isPlayerVote =
    mode === "suspect_vote" || (mode === "council_vote" && node.interaction.voteTarget === "player");

  let spendInfluence = 0;
  if (mode === "council_vote" && payload.spendInfluence !== undefined && payload.spendInfluence !== 0) {
    const req = Number(payload.spendInfluence);
    const maxSpend = Number(node.interaction.maxInfluenceSpend ?? 2);
    if (!Number.isInteger(req) || req < 0 || req > maxSpend) {
      throw new Error("INVALID_INFLUENCE_SPEND");
    }
    const have = (gs.playerInfluence && gs.playerInfluence[playerId]) ?? 0;
    if (req > have) throw new Error("NOT_ENOUGH_INFLUENCE");
    spendInfluence = req;
  }

  if (isPlayerVote) {
    const target = players.find((p) => p.id === payload.targetPlayerId);
    if (!target) throw new Error("TARGET_REQUIRED");
    if (node.interaction.noSelfVote && target.id === playerId) {
      throw new Error("NO_SELF_VOTE");
    }
    if (spendInfluence > 0) adjustInfluence(gs, playerId, -spendInfluence);
    gs.submissions[playerId] = {
      targetPlayerId: target.id,
      spendInfluence,
      weight: 1 + spendInfluence,
      at: Date.now(),
    };
    return gs.submissions[playerId];
  }

  const trappedSet = new Set(gs.trappedPlayerIds || []);
  const publicChoice = gs.view.interaction.choices.find((c: any) => c.id === payload.choiceId);
  const secretChoice = gs.secretChoices.find(
    (c: any) => c.id === payload.choiceId && c.onlyForRole === player.roleId
  );
  const trappedChoice = trappedSet.has(playerId)
    ? (gs.trappedChoices || []).find((c: any) => c.id === payload.choiceId)
    : null;
  const choice = publicChoice || secretChoice || trappedChoice;
  if (!choice) throw new Error("UNKNOWN_CHOICE");

  let paidWith: string | null = null;
  if (choice.requiresSipsOrJoker) {
    paidWith = pay(gs, player, payload.payWith, choice.requiresSipsOrJoker, true);
  }
  if (spendInfluence > 0) adjustInfluence(gs, playerId, -spendInfluence);
  gs.submissions[playerId] = {
    choiceId: choice.id,
    paidWith,
    spendInfluence,
    weight: 1 + spendInfluence,
    at: Date.now(),
  };
  return gs.submissions[playerId];
}

export function confirmHook(story: any, gs: any, players: any[], playerId: string, payload: any = {}) {
  if (gs.ended) throw new Error("GAME_OVER");
  if (gs.pendingNextNodeId) throw new Error("PHASE_CLOSED");
  const node = nodeOf(story, gs);
  const def = node.drinkingHook;
  const player = players.find((p) => p.id === playerId);
  if (!player) throw new Error("PLAYER_NOT_IN_ROOM");
  if (!gs.hook || !gs.hook.targetIds.includes(playerId)) throw new Error("NOT_HOOK_TARGET");
  if (gs.hook.confirmations[playerId]) throw new Error("ALREADY_CONFIRMED");

  const method =
    def.sips === 0 ? "confirmed" : pay(gs, player, payload.payWith, def.sips, def.jokerAllowed);
  gs.hook.confirmations[playerId] = method;

  if (def.reward) {
    if (def.reward.grantFlag) addPlayerFlag(gs, playerId, def.reward.grantFlag);
    if (typeof def.reward.grantInfluence === "number" && gs.mode === "intrigue") {
      adjustInfluence(gs, playerId, def.reward.grantInfluence);
    }
    if (def.reward.grantClue && def.reward.grantClue.clueId) {
      grantClueToPlayer(
        story,
        gs,
        players,
        playerId,
        def.reward.grantClue.clueId,
        def.reward.grantClue.source || "Mut-Probe"
      );
    }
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

export function shareClue(
  _story: any,
  gs: any,
  players: any[],
  fromPlayerId: string,
  payload: any = {}
) {
  if (gs.ended) throw new Error("GAME_OVER");
  const sender = players.find((p) => p.id === fromPlayerId);
  if (!sender) throw new Error("PLAYER_NOT_IN_ROOM");
  const target = players.find((p) => p.id === payload.targetPlayerId);
  if (!target || target.id === sender.id) throw new Error("INVALID_TARGET");
  if (!gs.sharedThisRound) gs.sharedThisRound = {};
  if (gs.sharedThisRound[fromPlayerId]) throw new Error("ALREADY_SHARED_THIS_ROUND");

  const ownClues: any[] = (gs.playerClues && gs.playerClues[fromPlayerId]) || [];
  const clue = ownClues.find(
    (c) => c.instanceId === payload.clueId || c.clueId === payload.clueId
  );
  if (!clue) throw new Error("CLUE_NOT_OWNED");

  const targetList: any[] = gs.playerClues[target.id] || (gs.playerClues[target.id] = []);
  const alreadyHasSame = targetList.some(
    (c) => c.clueId === clue.clueId && c.sharedBy === sender.name
  );
  if (!alreadyHasSame) {
    targetList.push({
      instanceId: `${clue.clueId}_from_${sender.id}_r${gs.round}_${targetList.length}`,
      clueId: clue.clueId,
      title: clue.title,
      category: clue.category,
      text: clue.text,
      round: gs.round,
      source: `Gezeigt von ${sender.name}`,
      sharedBy: sender.name,
      isFake: !!clue.isFake,
    });
  }

  gs.sharedThisRound[fromPlayerId] = {
    clueId: clue.clueId,
    clueTitle: clue.title,
    targetPlayerId: target.id,
    targetName: target.name,
  };
  return { shared: true, targetName: target.name, clueTitle: clue.title };
}

function evaluateIntriguePacts(story: any, node: any, gs: any, players: any[], tally: any): void {
  if (gs.mode !== "intrigue" || !Array.isArray(gs.pacts)) return;
  const isCouncil = node.interaction.mode === "council_vote";
  const isPlayerVote = isCouncil && node.interaction.voteTarget === "player";
  const choiceMap = new Map<string, any>(
    (node.interaction.choices || []).map((c: any) => [c.id, c])
  );

  // Offene Angebote am Ende einer Pakt-Runde verfallen lassen
  for (const p of gs.pacts) {
    if (p.status === "pending" && p.offeredRound < gs.round) {
      p.status = "expired";
      p.resolvedRound = gs.round;
    }
  }

  const pushAlert = (pid: string, kind: string, text: string) => {
    const list = gs.pactAlerts[pid] || (gs.pactAlerts[pid] = []);
    list.push({ round: gs.round, kind, text });
  };

  const markBroken = (pact: any, breakerId: string, victimId: string) => {
    pact.status = "broken";
    pact.brokenById = breakerId;
    pact.resolvedRound = gs.round;
    gs.brokenPactsGiven[breakerId] = (gs.brokenPactsGiven[breakerId] || 0) + 1;
    adjustInfluence(gs, breakerId, 3);
    adjustInfluence(gs, victimId, -1);
    applyVarDelta(story, gs, "unruhe", 10);
    addPlayerFlag(gs, breakerId, "hat_pakt_gebrochen");
    if (!gs.flags.includes("pakt_gebrochen")) gs.flags.push("pakt_gebrochen");
    if (!gs.flags.includes("pakt_gebrochen_runde")) gs.flags.push("pakt_gebrochen_runde");
    const breakerName = nameOf(players, breakerId) || "Ein Haus";
    const victimName = nameOf(players, victimId) || "dein Partner";
    const label = pact.type === "alliance" ? "Thron-Bündnis" : "Stimm-Pakt";
    pushAlert(victimId, "broken", `${breakerName} hat euer ${label} in Runde ${gs.round} gebrochen (−1 Einfluss)!`);
    pushAlert(breakerId, "broke", `Du hast das ${label} mit ${victimName} gebrochen (+3 Einfluss, Hof-Unruhe steigt).`);
  };

  const markKept = (pact: any, keepActiveForAlliance: boolean) => {
    if (!keepActiveForAlliance) {
      pact.status = "kept";
      pact.resolvedRound = gs.round;
    }
    gs.keptPactsCount[pact.fromId] = (gs.keptPactsCount[pact.fromId] || 0) + 1;
    gs.keptPactsCount[pact.toId] = (gs.keptPactsCount[pact.toId] || 0) + 1;
    adjustInfluence(gs, pact.fromId, 2);
    adjustInfluence(gs, pact.toId, 2);
    addPlayerFlag(gs, pact.fromId, "hat_pakt_gehalten");
    addPlayerFlag(gs, pact.toId, "hat_pakt_gehalten");
    if (!gs.flags.includes("pakt_gehalten")) gs.flags.push("pakt_gehalten");
    const label = pact.type === "alliance" ? "Thron-Bündnis" : "Stimm-Pakt";
    pushAlert(
      pact.fromId,
      "kept",
      `${label} mit ${nameOf(players, pact.toId)} in Runde ${gs.round} gehalten (+2 Einfluss)!`
    );
    pushAlert(
      pact.toId,
      "kept",
      `${label} mit ${nameOf(players, pact.fromId)} in Runde ${gs.round} gehalten (+2 Einfluss)!`
    );
  };

  for (const pact of gs.pacts) {
    if (pact.status !== "active") continue;
    const subA = gs.submissions[pact.fromId];
    const subB = gs.submissions[pact.toId];
    const defA = subA && subA.choiceId ? choiceMap.get(subA.choiceId) : null;
    const defB = subB && subB.choiceId ? choiceMap.get(subB.choiceId) : null;

    // Explizite Verrats-Aktion (breaksAlliance) bricht Thron-Bündnisse in jeder Runde!
    if (pact.type === "alliance" && !isPlayerVote) {
      if (defA && defA.breaksAlliance && !(defB && defB.breaksAlliance)) {
        markBroken(pact, pact.fromId, pact.toId);
        continue;
      }
      if (defB && defB.breaksAlliance && !(defA && defA.breaksAlliance)) {
        markBroken(pact, pact.toId, pact.fromId);
        continue;
      }
    }

    if (!isCouncil) continue;

    if (isPlayerVote) {
      // R10 Krönung: Thron-Bündnis prüfen
      if (pact.type === "alliance" && subA && subB) {
        const aVotedB = subA.targetPlayerId === pact.toId;
        const bVotedA = subB.targetPlayerId === pact.fromId;
        const sameTarget = subA.targetPlayerId === subB.targetPlayerId;
        if (aVotedB && !bVotedA) {
          markBroken(pact, pact.toId, pact.fromId);
        } else if (bVotedA && !aVotedB) {
          markBroken(pact, pact.fromId, pact.toId);
        } else if (aVotedB && bVotedA) {
          markKept(pact, true);
        } else if (sameTarget) {
          markKept(pact, true);
        }
      } else if (pact.type === "vote_pact" && subA && subB) {
        if (subA.targetPlayerId === subB.targetPlayerId) {
          markKept(pact, false);
        } else {
          const breaker = subA.targetPlayerId === tally.topId ? pact.fromId : pact.toId;
          const victim = breaker === pact.fromId ? pact.toId : pact.fromId;
          markBroken(pact, breaker, victim);
        }
      }
      continue;
    }

    // Normale Ratsabstimmung (choice)
    if (!subA || !subB) {
      if (pact.type === "vote_pact") {
        pact.status = "expired";
        pact.resolvedRound = gs.round;
      }
      continue;
    }
    const effA = defA && defA.onlyForRole ? defA.coverAs : subA.choiceId;
    const effB = defB && defB.onlyForRole ? defB.coverAs : subB.choiceId;
    if (effA === effB) {
      markKept(pact, pact.type === "alliance");
    } else {
      const aBetrayed = !!(defA && defA.breaksAlliance);
      const bBetrayed = !!(defB && defB.breaksAlliance);
      const breaker =
        aBetrayed && !bBetrayed
          ? pact.fromId
          : bBetrayed && !aBetrayed
            ? pact.toId
            : effA === tally.topId
              ? pact.fromId
              : pact.toId;
      const victim = breaker === pact.fromId ? pact.toId : pact.fromId;
      markBroken(pact, breaker, victim);
    }
  }
}

function evaluateRoomSplit(story: any, node: any, gs: any, players: any[]): void {
  if (node.interaction.mode !== "room_split") return;
  const privateBase = templateCtx(gs, players, { isPrivate: true });
  const visitedAnyRooms: string[] = [];

  for (const choice of node.interaction.choices || []) {
    if (!choice.roomId) continue;
    const visitors = players.filter(
      (p) => gs.submissions[p.id] && gs.submissions[p.id].choiceId === choice.id
    );
    const visitedFlag = `room_visited_${choice.roomId}`;
    const emptyFlag = `room_empty_${choice.roomId}`;

    if (visitors.length > 0) {
      visitedAnyRooms.push(choice.roomId);
      if (!gs.flags.includes(visitedFlag)) gs.flags.push(visitedFlag);
      gs.flags = gs.flags.filter((f: string) => f !== emptyFlag);

      if (typeof choice.roomLightDelta === "number") {
        applyVarDelta(story, gs, "licht", choice.roomLightDelta);
      }
      if (typeof choice.roomSealDelta === "number") {
        applyVarDelta(story, gs, "siegel", choice.roomSealDelta);
      }

      for (const v of visitors) {
        gs.playerLocations[v.id] = choice.roomId;
        const hist = gs.visitedRoomsHistory[v.id] || (gs.visitedRoomsHistory[v.id] = []);
        if (!hist.includes(choice.roomId)) hist.push(choice.roomId);

        if (choice.roomInsight) {
          const list = gs.insights[v.id] || (gs.insights[v.id] = []);
          list.push({
            kind: "room",
            text: renderTemplate(choice.roomInsight, { ...privateBase, role: v.role }),
          });
        }
        if (choice.roomClueId) {
          const roomDef = (story.rooms || []).find((r: any) => r.id === choice.roomId);
          grantClueToPlayer(
            story,
            gs,
            players,
            v.id,
            choice.roomClueId,
            roomDef ? roomDef.name : choice.label
          );
        }
        for (const rb of choice.roleBonuses || []) {
          if (rb.roleId !== v.roleId) continue;
          if (typeof rb.lightDelta === "number") applyVarDelta(story, gs, "licht", rb.lightDelta);
          if (typeof rb.sealDelta === "number") applyVarDelta(story, gs, "siegel", rb.sealDelta);
          if (rb.extraText) {
            const list = gs.insights[v.id] || (gs.insights[v.id] = []);
            list.push({
              kind: "room_bonus",
              text: renderTemplate(rb.extraText, { ...privateBase, role: v.role }),
            });
          }
        }
      }
    } else {
      if (!gs.flags.includes(emptyFlag)) gs.flags.push(emptyFlag);
      gs.flags = gs.flags.filter((f: string) => f !== visitedFlag);
    }
  }

  // Akustikerin-Bonus (ab 8 Sp.): hört kurzes Echo aus einem besuchten Nachbarraum
  const acoustician = players.find((p) => p.roleId === "acoustician");
  if (acoustician && visitedAnyRooms.length > 0) {
    const myRoom = gs.playerLocations[acoustician.id];
    const otherChoice = (node.interaction.choices || []).find(
      (c: any) => c.roomId && c.roomId !== myRoom && c.roomClueId
    );
    if (otherChoice && otherChoice.roomClueId) {
      grantClueToPlayer(story, gs, players, acoustician.id, otherChoice.roomClueId, "Wand-Echo");
    }
  }
}

export function resolveNode(story: any, gs: any, players: any[]) {
  if (gs.ended) throw new Error("GAME_OVER");
  if (gs.pendingNextNodeId) return gs.lastResolution;

  const node = nodeOf(story, gs);
  const tally = computeTally(node, gs, players);
  const isSuspectVote = node.interaction.mode === "suspect_vote";
  const isCouncilPlayerVote =
    node.interaction.mode === "council_vote" && node.interaction.voteTarget === "player";

  if (isSuspectVote) gs.lastSuspectId = tally.topId;
  if (isCouncilPlayerVote) {
    gs.lastTopVotedId = tally.topId;
    gs.lastVoteSubmissions = { ...gs.submissions };
  }

  // Eingeschlossene Spieler: eigener Ausbruchsversuch (escapeSelf) befreit direkt
  if (Array.isArray(gs.trappedPlayerIds) && gs.trappedPlayerIds.length > 0) {
    for (const tc of gs.trappedChoices || []) {
      if (!tc.escapeSelf) continue;
      for (const pid of [...gs.trappedPlayerIds]) {
        if (gs.submissions[pid] && gs.submissions[pid].choiceId === tc.id) {
          gs.trappedPlayerIds = gs.trappedPlayerIds.filter((id: string) => id !== pid);
          if (Array.isArray(gs.playerFlags[pid])) {
            gs.playerFlags[pid] = gs.playerFlags[pid].filter((f: string) => f !== "ist_eingeschlossen");
          }
          if (gs.trappedPlayerIds.length === 0) {
            gs.flags = gs.flags.filter((f: string) => f !== "jemand_eingeschlossen");
          }
          applyVarDelta(story, gs, "licht", -5);
        }
      }
    }
  }

  // Raum-Aufteilung (Manor) & Pakt-Auswertung (Königshof) vor Ast-Prüfung!
  evaluateRoomSplit(story, node, gs, players);
  evaluateIntriguePacts(story, node, gs, players, tally);

  const ctx = conditionCtx(gs, players);
  const branch =
    node.branches.find((b: any) => triggerMatches(b.trigger, tally, players) && conditionsHold(b.conditions, ctx)) ||
    node.branches[node.branches.length - 1];

  applyStateChanges(story, gs, players, branch.stateChanges);

  const hookDef = node.drinkingHook;
  const hookCompleted = isHookComplete(hookDef, gs.hook, players);
  applyStateChanges(story, gs, players, hookCompleted ? hookDef.onComplete : hookDef.onSkip);

  const pubCtx = templateCtx(gs, players);
  const resolutionText = renderTemplate(branch.resolutionText, pubCtx);
  const callbackHint = branch.callbackHint ? renderTemplate(branch.callbackHint, pubCtx) : null;
  if (branch.keyDecision) {
    if (!Array.isArray(gs.decisionLog)) gs.decisionLog = [];
    gs.decisionLog.push({
      round: node.round,
      nodeTitle: node.title,
      text: renderTemplate(branch.keyDecision, pubCtx),
      impactWeight: typeof branch.impactWeight === "number" ? branch.impactWeight : 1,
    });
  }
  gs.previousResolution = resolutionText;
  gs.previousCallbackHint = callbackHint;
  gs.pendingNextNodeId = branch.nextNodeId;
  gs.history.push({
    round: node.round,
    nodeId: node.id,
    branchId: branch.id,
    suspectId: isSuspectVote || isCouncilPlayerVote ? tally.topId : null,
    hookCompleted,
  });
  gs.lastResolution = {
    round: node.round,
    nodeId: node.id,
    branchId: branch.id,
    tally: tally.counts,
    submitted: tally.submitted,
    suspectId: isSuspectVote || isCouncilPlayerVote ? tally.topId : null,
    hookCompleted,
    resolutionText,
    callbackHint,
  };
  return gs.lastResolution;
}

export function advanceGraph(story: any, gs: any, players: any[]) {
  if (gs.ended) return { ended: true, ending: gs.ending };
  if (!gs.pendingNextNodeId) throw new Error("NOT_RESOLVED");

  const expectedTotal = gs.totalRounds || totalRoundsOf(story);
  if (gs.pendingNextNodeId === END_NODE) {
    if (gs.round < expectedTotal) throw new Error("PREMATURE_END");
    gs.ended = true;
    gs.pendingNextNodeId = null;
    gs.ending = evaluateEnding(story, gs, players);
    return { ended: true, ending: gs.ending };
  }

  gs.nodeId = gs.pendingNextNodeId;
  enterNode(story, gs, players);
  return { ended: false, view: gs.view };
}

export function evaluateEnding(story: any, gs: any, players: any[]) {
  const ctx = conditionCtx(gs, players);
  const ending =
    story.endings.find((e: any) => conditionsHold(e.conditions, ctx)) ||
    story.endings[story.endings.length - 1];

  const suspect = ctx.suspect;
  const topVoted = players.find((p) => p.id === ctx.topVotedId) || null;
  const partnerId = getIntactAlliancePartner(gs, ctx.topVotedId);
  const alliancePartner = players.find((p) => p.id === partnerId) || null;
  const shadowWinner = players.find((p) => p.id === ctx.shadowWinnerId) || null;
  const trappedSet = new Set(gs.trappedPlayerIds || []);
  const escapedPlayers = players.filter((p) => !trappedSet.has(p.id));
  const trappedPlayers = players.filter((p) => trappedSet.has(p.id));
  const cleanHouses = players.filter((p) => ((gs.brokenPactsGiven && gs.brokenPactsGiven[p.id]) || 0) === 0);

  let winnerPlayers: any[] = [];
  if (gs.mode === "intrigue") {
    if (ending.id === "doppelkrone" && topVoted && alliancePartner) {
      winnerPlayers = [topVoted, alliancePartner];
    } else if (ending.id === "schattenregentschaft" && shadowWinner) {
      winnerPlayers = [shadowWinner];
    } else if (ending.id === "alleinherrschaft" && topVoted) {
      winnerPlayers = [topVoted];
    } else if (ending.id === "stabiler_kronrat") {
      winnerPlayers = cleanHouses.length > 0 ? cleanHouses : [];
    }
  } else if (gs.mode === "escape") {
    if (ending.id === "fluch_gebrochen" || ending.id === "knapp_entkommen") {
      winnerPlayers = players;
    } else if (ending.id === "teilflucht") {
      winnerPlayers = escapedPlayers;
    }
  } else {
    winnerPlayers = players.filter((p) => p.allegiance === ending.winnerAllegiance);
  }
  const winnerIdSet = new Set(winnerPlayers.map((p) => p.id));

  const traitors = players.filter((p) => p.allegiance === "traitor");
  const tctx = {
    ...templateCtx(gs, players, { isPrivate: true }),
    traitor: traitors.map((p) => p.name).join(" & ") || null,
    condemned: (topVoted || suspect) ? (topVoted || suspect).name : null,
    caseValues: {
      ...(gs.casePublic || {}),
      topVoted: topVoted ? topVoted.name : "Niemand",
      alliancePartner: alliancePartner ? alliancePartner.name : "Niemand",
      shadowWinner: shadowWinner ? shadowWinner.name : "Niemand",
      escapedList: escapedPlayers.map((p) => p.name).join(", ") || "Niemand",
      trappedList: trappedPlayers.map((p) => p.name).join(", ") || "Niemand",
      winnerNames: winnerPlayers.map((p) => p.name).join(" & ") || "Niemand",
    },
  };

  const resolveWho = (who: string) => {
    if (who === "all") return players;
    if (who === "winners") return winnerPlayers;
    if (who === "losers") return players.filter((p) => !winnerIdSet.has(p.id));
    if (who === "suspect") return suspect ? [suspect] : [];
    if (who === "topVoted") return topVoted ? [topVoted] : [];
    if (who === "topVotedAndPartner") {
      return [topVoted, alliancePartner].filter(Boolean);
    }
    if (who === "shadowHouse") return shadowWinner ? [shadowWinner] : [];
    if (who === "cleanHouses") return cleanHouses;
    if (who === "escaped") return escapedPlayers;
    if (who === "trapped") return trappedPlayers;
    if (who.startsWith("role:")) return players.filter((p) => p.roleId === who.slice(5));
    if (who.startsWith("allegiance:")) return players.filter((p) => p.allegiance === who.slice(11));
    return [];
  };

  const drinkPenalties: { playerName: string; sips: number; reason: string }[] = [];
  for (const pen of ending.penalties || []) {
    for (const p of resolveWho(pen.who)) {
      drinkPenalties.push({ playerName: p.name, sips: pen.sips, reason: pen.reason || "" });
    }
  }
  for (const rw of ending.rewards || []) {
    for (const p of resolveWho(rw.who)) p.points = (p.points || 0) + rw.points;
  }

  const manifestByPlayer = new Map(
    (gs.manifest || []).map((m: any) => [m.playerId, m.traits || {}])
  );
  const soleWinnerRoleId =
    ending.id === "alleinherrschaft" && topVoted ? topVoted.roleId : null;

  const roleReveals = players.map((p) => {
    const roleDef = (story.roles || []).find((r: any) => r.id === p.roleId);
    let personalGoalLabel: string | null = null;
    let personalGoalMet = false;
    if (roleDef && roleDef.personalGoal) {
      personalGoalLabel = renderTemplate(roleDef.personalGoal.label, tctx);
      const pCtx = {
        ...ctx,
        playerFlags: (gs.playerFlags && gs.playerFlags[p.id]) || [],
        neverSuspected: !(gs.history || []).some((h: any) => h.suspectId === p.id),
        endingWinnerAllegiance: ending.winnerAllegiance,
        endingId: ending.id,
        playerInfluence: gs.playerInfluence ? gs.playerInfluence[p.id] ?? 0 : 0,
        playerBrokenPactsGiven: gs.brokenPactsGiven ? gs.brokenPactsGiven[p.id] || 0 : 0,
        playerKeptPacts: gs.keptPactsCount ? gs.keptPactsCount[p.id] || 0 : 0,
        playerIsWinner: winnerIdSet.has(p.id),
        soleWinnerRoleId,
        playerEscaped: !trappedSet.has(p.id) && ending.id !== "haus_behaelt_alle",
        playerVisitedRoomsCount: (gs.visitedRoomsHistory && gs.visitedRoomsHistory[p.id]?.length) || 0,
      };
      personalGoalMet = conditionsHold(roleDef.personalGoal.conditions, pCtx);
      if (personalGoalMet && roleDef.personalGoal.bonusPoints) {
        p.points = (p.points || 0) + roleDef.personalGoal.bonusPoints;
      }
    }
    return {
      playerId: p.id,
      playerName: p.name,
      roleId: p.roleId || null,
      role: p.role || null,
      allegiance: p.allegiance || null,
      traits: manifestByPlayer.get(p.id) || null,
      influence: gs.mode === "intrigue" ? (gs.playerInfluence?.[p.id] ?? 0) : null,
      escaped: gs.mode === "escape" ? !trappedSet.has(p.id) && ending.id !== "haus_behaelt_alle" : null,
      personalGoalLabel,
      personalGoalMet,
      points: p.points || 0,
    };
  });

  const decisionLog: any[] = Array.isArray(gs.decisionLog) ? [...gs.decisionLog] : [];
  decisionLog.sort((a, b) => (b.impactWeight - a.impactWeight) || (a.round - b.round));
  const keyDecisions = decisionLog
    .slice(0, 3)
    .sort((a, b) => a.round - b.round)
    .map(({ round, nodeTitle, text }) => ({ round, nodeTitle, text }));

  const caseTruth =
    gs.caseVariantTitle || gs.killerTraits
      ? {
          variantId: gs.caseVariantId || null,
          variantTitle: gs.caseVariantTitle || null,
          variantSummary: gs.caseVariantSummary
            ? renderTemplate(gs.caseVariantSummary, tctx)
            : null,
          killerTraits: gs.killerTraits || null,
        }
      : null;

  const pactChronicle =
    gs.mode === "intrigue"
      ? (gs.pacts || [])
          .filter((p: any) => p.status !== "declined" && p.status !== "expired")
          .map((p: any) => ({
            id: p.id,
            type: p.type,
            fromName: nameOf(players, p.fromId) || "Unbekannt",
            toName: nameOf(players, p.toId) || "Unbekannt",
            offeredRound: p.offeredRound,
            status: p.status,
            brokenByName: p.brokenById ? nameOf(players, p.brokenById) : null,
            resolvedRound: p.resolvedRound,
          }))
      : null;

  const escapeReport =
    gs.mode === "escape"
      ? {
          escapedNames: ending.id === "haus_behaelt_alle" ? [] : escapedPlayers.map((p) => p.name),
          trappedNames:
            ending.id === "haus_behaelt_alle"
              ? players.map((p) => p.name)
              : trappedPlayers.map((p) => p.name),
          finalLight: gs.variables.licht ?? 0,
          finalSeals: gs.variables.siegel ?? 0,
        }
      : null;

  return {
    outcomeKey: ending.id,
    endingId: ending.id,
    winnerTeam: renderTemplate(ending.winnerTeam, tctx),
    winnerAllegiance: ending.winnerAllegiance,
    winnerPlayerIds: winnerPlayers.map((p) => p.id),
    winnerNames: winnerPlayers.map((p) => p.name),
    title: ending.title,
    summary: renderTemplate(ending.summary, tctx),
    endingReason: ending.endingReason ? renderTemplate(ending.endingReason, tctx) : null,
    drinkPenalties,
    accusedPlayerId: (topVoted || suspect) ? (topVoted || suspect).id : null,
    variables: { ...gs.variables },
    roleReveals,
    caseTruth,
    keyDecisions,
    pactChronicle,
    escapeReport,
  };
}

export function publicNodeState(gs: any, players?: any[]) {
  if (!gs || !gs.view) return null;
  const isSecretPact = gs.hook && gs.hook.type === "secret_pact";
  const res = gs.lastResolution;
  const submittedIds = Object.keys(gs.submissions || {});
  const waitingNames = Array.isArray(players)
    ? players.filter((p) => !gs.submissions[p.id]).map((p) => p.name)
    : [];

  const resources: Record<string, number> | null =
    Array.isArray(gs.visibleResources) && gs.visibleResources.length > 0
      ? Object.fromEntries(gs.visibleResources.map((k: string) => [k, gs.variables[k] ?? 0]))
      : null;

  const influenceTiers =
    gs.mode === "intrigue" && Array.isArray(players)
      ? players.map((p) => {
          const t = influenceTier(gs.playerInfluence?.[p.id] ?? DEFAULT_INFLUENCE);
          return { playerId: p.id, playerName: p.name, tier: t.tier, label: t.label };
        })
      : null;

  const roomMap =
    gs.mode === "escape"
      ? {
          rooms: gs.rooms || [],
          playerLocations: Array.isArray(players)
            ? players.map((p) => ({
                playerId: p.id,
                playerName: p.name,
                roomId: gs.playerLocations?.[p.id] || null,
                trapped: Array.isArray(gs.trappedPlayerIds) && gs.trappedPlayerIds.includes(p.id),
              }))
            : [],
          trappedIds: [...(gs.trappedPlayerIds || [])],
        }
      : null;

  return {
    ...gs.view,
    previousCallbackHint: gs.previousCallbackHint || null,
    manifestTraits: gs.manifestTraits || [],
    manifest: gs.manifest || [],
    tension: buildTensionSummary(gs),
    resources,
    pactRoundOpen: gs.mode === "intrigue" && Array.isArray(gs.pactRounds) && gs.pactRounds.includes(gs.round),
    pactRounds: gs.mode === "intrigue" ? gs.pactRounds || [] : null,
    influenceTiers,
    roomMap,
    discuss: gs.discussState
      ? {
          kind: gs.discussState.kind,
          seconds: gs.discussState.seconds,
          title: gs.discussState.title,
          prompt: gs.discussState.prompt,
          spotlightPlayerIds: [...gs.discussState.spotlightPlayerIds],
          spotlightNames: [...gs.discussState.spotlightNames],
        }
      : null,
    drinkingHook: {
      ...gs.view.drinkingHook,
      confirmedIds: gs.hook && !isSecretPact ? Object.keys(gs.hook.confirmations) : [],
    },
    submittedIds,
    waitingNames,
    resolution: res
      ? {
          tally: res.tally,
          submitted: res.submitted,
          suspectId: res.suspectId,
          hookCompleted: isSecretPact ? null : res.hookCompleted,
          resolutionText: res.resolutionText,
          callbackHint: res.callbackHint || null,
        }
      : null,
  };
}

export function privateNodeState(gs: any, players: any[], playerId: string) {
  const me = players.find((p) => p.id === playerId);
  if (!gs || !me) return null;
  const hook = gs.hook;
  const rawClues: any[] = (gs.playerClues && gs.playerClues[playerId]) || [];
  const manifestEntry = (gs.manifest || []).find((m: any) => m.playerId === playerId);
  const isTrapped = Array.isArray(gs.trappedPlayerIds) && gs.trappedPlayerIds.includes(playerId);

  const roleSecrets = gs.secretChoices
    .filter((c: any) => c.onlyForRole === me.roleId)
    .map(({ id, label, requiresSipsOrJoker, alternativeLabel }: any) => ({
      id,
      label,
      requiresSipsOrJoker,
      alternativeLabel: alternativeLabel || null,
    }));
  const trappedSecrets = isTrapped
    ? (gs.trappedChoices || []).map(({ id, label, requiresSipsOrJoker, alternativeLabel }: any) => ({
        id,
        label,
        requiresSipsOrJoker,
        alternativeLabel: alternativeLabel || null,
      }))
    : [];

  const myPacts =
    gs.mode === "intrigue"
      ? (gs.pacts || [])
          .filter((p: any) => p.fromId === playerId || p.toId === playerId)
          .map((p: any) => ({
            id: p.id,
            type: p.type,
            direction: p.fromId === playerId ? "outgoing" : "incoming",
            partnerId: p.fromId === playerId ? p.toId : p.fromId,
            partnerName: nameOf(players, p.fromId === playerId ? p.toId : p.fromId) || "Unbekannt",
            offeredRound: p.offeredRound,
            status: p.status,
            brokenByMe: p.brokenById === playerId,
            resolvedRound: p.resolvedRound,
          }))
      : null;

  return {
    insights: gs.insights[playerId] || [],
    secretChoices: [...roleSecrets, ...trappedSecrets],
    hook: hook
      ? {
          isTarget: hook.targetIds.includes(playerId),
          privateInstruction: hook.privateTexts[playerId] || null,
          confirmed: hook.confirmations[playerId] || null,
        }
      : null,
    myChoice: gs.submissions[playerId] || null,
    jokersLeft: gs.jokers[playerId] || 0,
    clues: rawClues.map(sanitizeClueForClient),
    sharedThisRound: (gs.sharedThisRound && gs.sharedThisRound[playerId]) || null,
    personalGoalLabel: me.personalGoalLabel || null,
    myTraits: manifestEntry ? manifestEntry.traits : null,
    myInfluence: gs.mode === "intrigue" ? (gs.playerInfluence?.[playerId] ?? DEFAULT_INFLUENCE) : null,
    pacts: myPacts,
    pactOfferedThisRound:
      gs.mode === "intrigue" ? Boolean(gs.pactOfferedThisRound?.[playerId]) : false,
    pactAlerts: gs.mode === "intrigue" ? (gs.pactAlerts?.[playerId] || []) : [],
    myRoomId: gs.mode === "escape" ? (gs.playerLocations?.[playerId] || null) : null,
    isTrapped: gs.mode === "escape" ? isTrapped : false,
    discussFragment: gs.discussState?.fragmentsByPlayer?.[playerId] || null,
  };
}
