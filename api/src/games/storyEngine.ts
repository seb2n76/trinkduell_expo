/**
 * Story-Engine fuer die Multi-Device-RPGs (statische Story-Imports statt fs.readdirSync).
 * Ungueltige Stories werden beim Modulstart geloggt und uebersprungen — der
 * Worker stuerzt nie wegen einer fehlerhaften Story-Datei ab.
 */

import courtTreason from "./stories/court_treason.json" with { type: "json" };
import hauntedManor from "./stories/haunted_manor.json" with { type: "json" };
import murderExpress from "./stories/murder_express.json" with { type: "json" };
import murderExpressV3 from "./stories/murder_express_v3.json" with { type: "json" };
import { randomInt, renderTemplate, shuffle } from "./template.ts";
import * as storyGraph from "./storyGraph.ts";

const RAW_STORIES: { file: string; data: any }[] = [
  { file: "court_treason.json", data: courtTreason },
  { file: "haunted_manor.json", data: hauntedManor },
  { file: "murder_express.json", data: murderExpress },
  { file: "murder_express_v3.json", data: murderExpressV3 },
];

const stories = new Map<string, any>();

function loadStories(): void {
  for (const { file, data: story } of RAW_STORIES) {
    try {
      if (!story || typeof story !== "object") {
        console.error(`[StoryEngine] ${file} ist kein gültiges Objekt — übersprungen.`);
        continue;
      }

      if (story.format === "graph") {
        const { errors, warnings } = storyGraph.validateGraph(story);
        if (errors.length > 0) {
          console.error(
            `[StoryEngine] ${file}: Story-Graph ungültig — übersprungen:\n  - ${errors.join("\n  - ")}`
          );
          continue;
        }
        if (warnings.length > 0) {
          console.warn(
            `[StoryEngine] ${file}: ${warnings.length} Hinweise (Textlängen, ungenutzte Wahlen).`
          );
        }
        stories.set(story.id, Object.freeze(story));
        continue;
      }

      const hatKapitel = Array.isArray(story.chapters) && story.chapters.length > 0;
      const hatStorylets =
        story.format === "storylets" &&
        Array.isArray(story.storylets) &&
        story.storylets.length > 0 &&
        story.structure &&
        Array.isArray(story.structure.acts);
      if (!story.id || (!hatKapitel && !hatStorylets)) {
        console.error(
          `[StoryEngine] ${file} hat keine id oder keine spielbaren Szenen — übersprungen.`
        );
        continue;
      }
      stories.set(story.id, Object.freeze(story));
    } catch (err) {
      console.error(
        `[StoryEngine] ${file} konnte nicht geladen werden:`,
        err instanceof Error ? err.message : err
      );
    }
  }
}

loadStories();

export function hasStory(id: string): boolean {
  return stories.has(id);
}

export function getStory(id: string): any | null {
  return stories.get(id) || null;
}

export function listStories() {
  return [...stories.values()].map((s) => ({
    id: s.id,
    title: s.title,
    subtitle: s.subtitle,
    genre: s.genre,
    durationMinutes: s.durationMinutes,
    minPlayers: s.minPlayers,
    maxPlayers: s.maxPlayers,
    themeColor: s.themeColor,
    accentColor: s.accentColor,
    icon: s.icon,
    tagline: s.tagline,
    description: s.description,
    chapterCount: storyGraph.isGraphFormat(s)
      ? storyGraph.TOTAL_ROUNDS
      : Array.isArray(s.chapters)
        ? s.chapters.length
        : s.structure && Array.isArray(s.structure.acts)
          ? s.structure.acts.reduce((sum: number, a: any) => sum + (a.count || 0), 0)
          : 0,
  }));
}

export function assignRoles(story: any, players: any[]) {
  const order = shuffle(players);
  const fixed = (story.roles && story.roles.fixed) || [];
  const pool = (story.roles && story.roles.pool) || [];
  const assignments: any[] = [];

  for (let i = 0; i < order.length; i++) {
    const def =
      i < fixed.length
        ? fixed[i]
        : pool.length
          ? pool[(i - fixed.length) % pool.length]
          : null;
    if (!def) continue;

    assignments.push({
      playerId: order[i].id,
      role: def.name,
      allegiance: def.allegiance || "town",
      secretPrompt: renderTemplate(def.secretPrompt, {
        players: order,
        role: def.name,
      }),
    });
  }

  attachObservations(story, assignments, order);
  return assignments;
}

function attachObservations(story: any, assignments: any[], order: any[]): void {
  const pinholes = story.pinholes;
  if (!pinholes) return;

  const traitorRole = story.finale && story.finale.traitorRole;
  const traitor = assignments.find((a) => a.role === traitorRole);
  const unschuldige = assignments.filter((a) => a.playerId !== (traitor && traitor.playerId));
  if (unschuldige.length === 0) return;

  const nameOf = (playerId: string) => {
    const p = order.find((x) => x.id === playerId);
    return p ? p.name : "jemand";
  };

  const zeuge = unschuldige[randomInt(unschuldige.length)];
  zeuge.observation = renderTemplate(pinholes.witness, {
    players: order,
    traitor: traitor ? nameOf(traitor.playerId) : "die richtige Person",
  });

  if (traitor && pinholes.traitor) {
    traitor.observation = renderTemplate(pinholes.traitor, { players: order });
  }

  const rauschen = pinholes.noise || [];
  for (const a of unschuldige) {
    if (a.observation || rauschen.length === 0) continue;
    const andere = assignments.filter((x) => x.playerId !== a.playerId);
    const ziel = andere[randomInt(andere.length)];
    a.observation = renderTemplate(rauschen[randomInt(rauschen.length)], {
      players: order,
      other: nameOf(ziel.playerId),
    });
  }
}

export function buildChapter(story: any, index: number, players: any[]) {
  const chapter = story.chapters[index];
  if (!chapter) return null;

  return {
    id: chapter.id,
    act: chapter.act,
    index,
    title: chapter.title,
    atmosphereHint: chapter.atmosphereHint || null,
    text: renderTemplate(chapter.textTemplate, {
      players,
      picks: chapter.picks,
    }),
    prompt: chapter.prompt
      ? {
          title: chapter.prompt.title,
          description: chapter.prompt.description,
          choices: chapter.prompt.choices.map((c: any) => ({
            id: c.id,
            label: c.label,
            targetRequired: !!c.targetRequired,
          })),
        }
      : null,
    voting: chapter.voting || null,
  };
}

const DEFAULT_DEADLINE_SEC: Record<string, number> = {
  choice: 60,
  reveal: 15,
  vote: 75,
  discussion: 90,
};

export function openingPhaseKind(scene: any): string | null {
  if (!scene) return null;
  if (scene.prompt) return "choice";
  if (scene.discussion) return "discussion";
  if (scene.voting) return "vote";
  return "reveal";
}

export function deadlineSecFor(scene: any, kind: string, overrideSec = 0): number {
  if (overrideSec > 0) return overrideSec;
  if (kind === "discussion" && scene && scene.discussion && scene.discussion.seconds) {
    return scene.discussion.seconds;
  }
  const fromScene = scene && scene.deadlineSec && scene.deadlineSec[kind];
  return fromScene || DEFAULT_DEADLINE_SEC[kind] || 60;
}

export function chapterAt(story: any, index: number) {
  return (Array.isArray(story.chapters) && story.chapters[index]) || null;
}

export function isLastChapter(story: any, index: number): boolean {
  return index >= story.chapters.length - 1;
}

export function isStoryletFormat(story: any): boolean {
  return !!story && story.format === "storylets" && Array.isArray(story.storylets);
}

function conditionHolds(cond: any, ctx: any): boolean {
  if (!cond) return true;
  if (cond.act !== undefined && ctx.act !== cond.act) return false;
  if (cond.minPlayers !== undefined && ctx.playerCount < cond.minPlayers) return false;
  if (cond.var !== undefined) {
    const value = ctx.variables[cond.var] || 0;
    if (cond.atLeast !== undefined && value < cond.atLeast) return false;
    if (cond.atMost !== undefined && value > cond.atMost) return false;
    if (cond.equals !== undefined && value !== cond.equals) return false;
  }
  if (cond.roleAlive !== undefined && !ctx.aliveRoles.includes(cond.roleAlive)) return false;
  return true;
}

function conditionsHold(requires: any, ctx: any): boolean {
  if (!Array.isArray(requires) || requires.length === 0) return true;
  return requires.every((c) => conditionHolds(c, ctx));
}

export function actConfig(story: any, act: number) {
  const acts = (story.structure && story.structure.acts) || [];
  return acts.find((a: any) => a.act === act) || null;
}

export function lastAct(story: any): number {
  const acts = (story.structure && story.structure.acts) || [];
  return acts.length ? acts[acts.length - 1].act : 1;
}

export function pickStorylet(story: any, ctx: any) {
  const passend = story.storylets.filter((s: any) => {
    if (s.act !== ctx.act) return false;
    if (s.once && ctx.used.includes(s.id)) return false;
    return conditionsHold(s.requires, ctx);
  });
  if (passend.length === 0) return null;

  const cfg = actConfig(story, ctx.act);
  const gespielt = ctx.playedInAct;
  const gesamt = cfg ? cfg.count : passend.length;

  if (gespielt === 0) {
    const opener = passend.find((s: any) => s.opening);
    if (opener) return opener;
  }
  if (gespielt >= gesamt - 1) {
    const closer = passend.find((s: any) => s.closing);
    if (closer) return closer;
  }

  const mitte = passend.filter((s: any) => !s.opening && !s.closing);
  const basis = mitte.length > 0 ? mitte : passend;
  // Unbenutzte Storylets immer bevorzugen, damit dieselbe Szene im selben
  // Durchlauf nicht doppelt gezogen wird (z. B. zweimal hintereinander).
  const unbenutzt = basis.filter((s: any) => !ctx.used.includes(s.id));
  const pool = unbenutzt.length > 0 ? unbenutzt : basis;

  const gesamtGewicht = pool.reduce((sum: number, s: any) => sum + (s.weight || 1), 0);
  let wurf = randomInt(Math.max(1, gesamtGewicht));
  for (const s of pool) {
    wurf -= s.weight || 1;
    if (wurf < 0) return s;
  }
  return pool[pool.length - 1];
}

export function actExhausted(story: any, act: number, playedInAct: number): boolean {
  const cfg = actConfig(story, act);
  return playedInAct >= (cfg ? cfg.count : 0);
}

export function buildStorylet(
  story: any,
  storylet: any,
  players: any[],
  act: number,
  ctx: any = {}
) {
  if (!storylet) return null;
  const cfg = actConfig(story, act);

  return {
    id: storylet.id,
    act,
    index: 0,
    title: storylet.title || (cfg ? cfg.title : ""),
    atmosphereHint: storylet.atmosphereHint || (cfg ? cfg.atmosphereHint : null) || null,
    text: renderTemplate(storylet.textTemplate, {
      players,
      picks: storylet.picks,
      variables: ctx.variables,
      memory: ctx.memory,
    }),
    prompt: storylet.prompt
      ? {
          title: storylet.prompt.title,
          description: storylet.prompt.description,
          forRole: storylet.prompt.forRole || null,
          choices: storylet.prompt.choices.map((c: any) => ({
            id: c.id,
            label: c.label,
            targetRequired: !!c.targetRequired,
          })),
        }
      : null,
    discussion: storylet.discussion || null,
    voting: storylet.voting || null,
  };
}

export function storyletById(story: any, id: string) {
  return story.storylets.find((s: any) => s.id === id) || null;
}

export function initialVariables(story: any): Record<string, number> {
  return { ...(story.variables || {}) };
}

export function applyChoice(
  story: any,
  scene: any,
  state: any,
  actingPlayerId: string,
  choiceId: string,
  targetPlayerId?: string
) {
  if (!scene || !scene.prompt) {
    throw new Error("NO_PROMPT_IN_CHAPTER");
  }

  const choice = scene.prompt.choices.find((c: any) => c.id === choiceId);
  if (!choice) {
    throw new Error("UNKNOWN_CHOICE");
  }

  const actor = state.players.find((p: any) => p.id === actingPlayerId);
  if (!actor) {
    throw new Error("PLAYER_NOT_IN_ROOM");
  }

  if (scene.prompt.forRole && actor.role !== scene.prompt.forRole) {
    throw new Error("NOT_YOUR_SCENE");
  }

  const target = targetPlayerId
    ? state.players.find((p: any) => p.id === targetPlayerId)
    : null;
  if (choice.targetRequired && !target) {
    throw new Error("TARGET_REQUIRED");
  }

  const sips = choice.sips || {};
  if (sips.self) actor.sipsTaken = (actor.sipsTaken || 0) + sips.self;
  if (sips.target && target) target.sipsTaken = (target.sipsTaken || 0) + sips.target;
  if (sips.all) {
    for (const p of state.players) p.sipsTaken = (p.sipsTaken || 0) + sips.all;
  }

  for (const effect of choice.effects || []) {
    if (typeof effect.points === "number") {
      actor.points = (actor.points || 0) + effect.points;
    }
    if (effect.variable) {
      const current = state.variables[effect.variable] || 0;
      const ceiling = (story.variableLimits || {})[effect.variable];
      let next = current + (effect.delta || 0);
      next = Math.max(0, next);
      if (typeof ceiling === "number") next = Math.min(ceiling, next);
      state.variables[effect.variable] = next;
    }
    if (effect.remember && state.memory) {
      state.memory.push({
        kind: effect.remember,
        playerId: actor.id,
        playerName: actor.name,
        targetName: target ? target.name : null,
        at: Date.now(),
      });
    }
    if (effect.eliminate) {
      const opfer = effect.eliminate === "target" ? target : actor;
      if (opfer) opfer.eliminated = true;
    }
  }

  return {
    outcomeText: choice.outcomeText || "",
    sips,
    targetPlayerId: target ? target.id : null,
  };
}

function topVoted(players: any[], votes: Record<string, string>) {
  const counts: Record<string, number> = {};
  const gewicht: Record<string, number> = {};
  for (const p of players) gewicht[p.id] = p.eliminated ? 0.5 : 1;

  for (const [voterId, targetId] of Object.entries(votes || {})) {
    if (targetId) {
      counts[targetId] = (counts[targetId] || 0) + (gewicht[voterId] ?? 1);
    }
  }
  let bestId = "";
  let best = 0;
  for (const [id, count] of Object.entries(counts)) {
    if (count > best) {
      best = count;
      bestId = id;
    }
  }
  return players.find((p) => p.id === bestId) || null;
}

export function evaluateFinale(
  story: any,
  players: any[],
  votes: Record<string, string>,
  variables: Record<string, number>
) {
  const finale = story.finale || {};
  const traitor = players.find((p) => p.role === finale.traitorRole) || null;
  const condemned = topVoted(players, votes);

  let key = "escaped";
  const wipe = finale.teamWipe;
  if (wipe && (variables[wipe.variable] || 0) <= wipe.atMost) {
    key = "wipe";
  } else if (traitor && condemned && traitor.id === condemned.id) {
    key = "caught";
  }

  const outcome = (finale.outcomes || {})[key];
  if (!outcome) {
    return {
      outcomeKey: key,
      winnerTeam: "Unentschieden",
      title: "Das Spiel endet",
      summary: "Für diesen Ausgang ist keine Auflösung hinterlegt.",
      drinkPenalties: [],
    };
  }

  const ctx = {
    players,
    traitor: traitor ? traitor.name : "Der Verräter",
    condemned: condemned ? condemned.name : "Niemand",
    variables,
  };

  const drinkPenalties: { playerName: string; sips: number; reason: string }[] = [];
  for (const penalty of outcome.penalties || []) {
    let targets: any[] = [];
    switch (penalty.who) {
      case "traitor":
        targets = traitor ? [traitor] : [];
        break;
      case "condemned":
        targets = condemned ? [condemned] : [];
        break;
      case "all":
        targets = players;
        break;
      case "others":
        targets = players.filter(
          (p) => p.id !== (traitor && traitor.id) && p.id !== (condemned && condemned.id)
        );
        break;
      default:
        targets = [];
    }
    for (const t of targets) {
      drinkPenalties.push({
        playerName: t.name,
        sips: penalty.sips,
        reason: penalty.reason,
      });
    }
  }

  return {
    outcomeKey: key,
    winnerTeam: outcome.winnerTeam,
    title: outcome.title,
    summary: renderTemplate(outcome.summary, ctx),
    drinkPenalties,
  };
}

export const isGraphFormat = storyGraph.isGraphFormat;
export const _renderTemplate = renderTemplate;
export const _shuffle = shuffle;
