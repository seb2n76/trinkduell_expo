/**
 * Durable Object `GameRoom` — eins pro 4-stelligem Raumcode (`idFromName(code)`).
 *
 * - Serialisiert alle Aktionen eines Raums ohne Race Conditions.
 * - Persistiert den Zustand im SQLite-Speicher des Durable Objects (überlebt
 *   Worker-Neustarts und Deploys).
 * - Phasen-Fristen und 3-Stunden-TTL laufen über DO-Alarme (`alarm()`).
 * - Spiel-XP und Settlements (inkl. Tagesobergrenze 300) werden direkt über
 *   `this.env.DB` in D1 geschrieben.
 * - Betreibt alle Multi-Device-Story-RPGs auf der v3-Erzählgraph-Engine.
 */

import type { Env } from "../types";
import * as storyEngine from "./storyEngine";
import * as storyGraph from "./storyGraph";
import * as slfEngine from "./slfEngine";
import { randomHex } from "../validation";
import {
  awardGamePoints,
  deleteRoomIndex,
  upsertGameSession,
  upsertRoomIndex,
} from "../db/games";
import {
  generateCampaignCode,
  type SavedCampaignSlot,
  upsertCampaign,
} from "../db/campaigns";

const ROOM_TTL_MS = 3 * 60 * 60 * 1000;
const DEFAULT_GAME_ID = "murder_express_v3";
const REVEAL_PHASE_SEC = 18;

interface RoomPlayer {
  id: string;
  token: string;
  name: string;
  avatar: string | null;
  isHost: boolean;
  isReady: boolean;
  roleId?: string | null;
  role: string | null;
  allegiance: string | null;
  secretPrompt: string | null;
  personalGoalLabel?: string | null;
  eliminated?: boolean;
  points: number;
  sipsTaken: number;
  joinedAt: number;
  submittedAction: any;
}

interface RoomPhase {
  kind: string;
  startedAt: number;
  deadlineAt: number;
  seconds: number;
}

interface ChapterBreakInfo {
  campaignId: string;
  completedChapter: number;
  nextChapter: number;
  totalChapters: number;
  ending: any;
  recapLines: string[];
  hydrationHint: string;
}

interface ResumedCampaignLobby {
  campaignId: string;
  nextChapter: number;
  totalChapters: number;
  recapLines: string[];
  savedSlots: SavedCampaignSlot[];
  /** playerId -> slotIndex (0-basiert in savedSlots) */
  slotAssignments: Record<string, number>;
}

interface RoomState {
  code: string;
  gameId: string;
  hostId: string;
  hostUserId?: string | null;
  status: string;
  createdAt: number;
  lastActivity: number;
  startedAt?: number | null;
  endedAt?: number | null;
  endReason?: string | null;
  jokersIssued?: number;
  jokersUsed?: number;
  currentChapterIndex: number;
  chapterNumber?: number;
  totalChapters?: number;
  campaignMode?: boolean;
  campaignId?: string | null;
  carryover?: storyGraph.CampaignCarryover | null;
  chapterBreak?: ChapterBreakInfo | null;
  resumedCampaign?: ResumedCampaignLobby | null;
  revision: number;
  players: RoomPlayer[];
  gameState: {
    format?: "graph" | "slf";
    graph?: any;
    slf?: slfEngine.SlfState | null;
    storyLog: string[];
    act: number;
    phase: RoomPhase | null;
    finale: any;
  };
}

function generatePlayerToken(): string {
  return randomHex(24);
}

function playerByToken(room: RoomState, token: string | null | undefined): RoomPlayer | null {
  if (!token) return null;
  return room.players.find((p) => p.token === token) || null;
}

function newPlayer(params: {
  id: string;
  token: string;
  name: string;
  avatar: string | null;
  isHost: boolean;
}): RoomPlayer {
  return {
    id: params.id,
    token: params.token,
    name: params.name,
    avatar: params.avatar || null,
    isHost: !!params.isHost,
    isReady: true,
    role: null,
    allegiance: null,
    secretPrompt: null,
    points: 0,
    sipsTaken: 0,
    joinedAt: Date.now(),
    submittedAction: null,
  };
}

function freshGameState(format: "graph" | "slf" = "graph"): RoomState["gameState"] {
  return {
    format,
    slf: format === "slf" ? slfEngine.createSlfState() : null,
    storyLog: [],
    act: 1,
    phase: null,
    finale: null,
  };
}

function isSlfRoom(room: RoomState): boolean {
  return room.gameId === slfEngine.SLF_GAME_ID || room.gameState.format === "slf";
}

function everyoneSubmitted(room: RoomState, kind: string): boolean {
  if (isSlfRoom(room)) {
    const slf = room.gameState.slf;
    if (!slf || kind !== "review") return false;
    return slfEngine.allCategoryVotesCast(slf, room.players);
  }
  if (!room.gameState.graph) return false;
  if (kind !== "choice" && kind !== "vote") return false;
  if (room.players.length === 0) return false;
  const subs = room.gameState.graph.submissions || {};
  return room.players.every((p) => Boolean(subs[p.id]));
}

function isPlayerVoteView(view: any): boolean {
  const ia = view?.interaction;
  return !!ia && (ia.mode === "suspect_vote" || (ia.mode === "council_vote" && ia.voteTarget === "player"));
}

function sanitizeRoomForPlayer(room: RoomState, requestingPlayerId: string | null) {
  const isHost = room.hostId === requestingPlayerId;
  const isFinale = room.status === "finale";
  const slfMode = isSlfRoom(room);
  const gs = slfMode ? null : room.gameState.graph || null;
  const slf = slfMode ? room.gameState.slf || null : null;
  const phaseKind = room.gameState.phase ? room.gameState.phase.kind : null;

  const sanitizedPlayers = room.players.map((p) => {
    const isSelf = p.id === requestingPlayerId;
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isHost: p.isHost,
      isReady: p.isReady,
      points: p.points,
      sipsTaken: p.sipsTaken,
      hasSubmittedAction: !!p.submittedAction,
      eliminated: !!p.eliminated,
      hasChosen: slfMode
        ? Boolean(slf && slf.submittedAt && slf.submittedAt[p.id])
        : Boolean(gs && gs.submissions && gs.submissions[p.id]),
      roleId: isSelf || isFinale ? p.roleId || null : null,
      role: isSelf || isFinale ? p.role : null,
      allegiance: isSelf || isFinale ? p.allegiance : null,
      secretPrompt: isSelf ? p.secretPrompt : null,
      personalGoalLabel: isSelf ? p.personalGoalLabel || null : null,
    };
  });

  const subCount = slfMode
    ? Object.keys(slf?.submittedAt || {}).length
    : gs
      ? Object.keys(gs.submissions || {}).length
      : 0;
  const isVoteNode = !slfMode && isPlayerVoteView(gs?.view);

  const campaignInfo = slfMode
    ? null
    : {
        campaignMode: Boolean(room.campaignMode),
        campaignId: room.campaignId || null,
        chapterNumber: room.chapterNumber || 1,
        totalChapters: room.totalChapters || 1,
        chapterBreak: room.status === "chapter_break" ? room.chapterBreak || null : null,
        resumedCampaign:
          room.status === "lobby" && room.resumedCampaign
            ? {
                campaignId: room.resumedCampaign.campaignId,
                nextChapter: room.resumedCampaign.nextChapter,
                totalChapters: room.resumedCampaign.totalChapters,
                recapLines: room.resumedCampaign.recapLines,
                savedSlots: room.resumedCampaign.savedSlots.map((s) => ({
                  slot: s.slot,
                  name: s.name,
                  points: s.points,
                })),
                slotAssignments: { ...room.resumedCampaign.slotAssignments },
              }
            : null,
      };

  return {
    code: room.code,
    gameId: room.gameId,
    hostId: room.hostId,
    status: room.status,
    revision: room.revision,
    currentChapterIndex: room.currentChapterIndex,
    players: sanitizedPlayers,
    campaign: campaignInfo,
    gameState: {
      format: slfMode ? ("slf" as const) : ("graph" as const),
      storyLog: room.gameState.storyLog,
      variables: isFinale && gs ? { ...gs.variables } : {},
      phase: room.gameState.phase,
      act: room.gameState.act,
      choiceCount: subCount,
      voteCount: isVoteNode ? subCount : 0,
      finale: isFinale ? room.gameState.finale : null,
      graphPublic: gs ? storyGraph.publicNodeState(gs, room.players) : null,
      graphPrivate:
        gs && requestingPlayerId
          ? storyGraph.privateNodeState(gs, room.players, requestingPlayerId)
          : null,
      slfPublic: slf ? slfEngine.publicSlfState(slf, room.players, phaseKind) : null,
      slfPrivate:
        slf && requestingPlayerId
          ? slfEngine.privateSlfState(slf, requestingPlayerId, phaseKind)
          : null,
    },
    isHost,
    myPlayerId: requestingPlayerId,
    serverTime: Date.now(),
  };
}

export class GameRoom {
  private readonly state: DurableObjectState;
  private readonly env: Env;
  private cachedRoom: RoomState | null | undefined = undefined;
  private pendingCampaignSave: "active" | "completed" | null = null;

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  private buildSavedSlots(room: RoomState): SavedCampaignSlot[] {
    return room.players.map((p, idx) => ({
      slot: idx,
      name: p.name,
      roleId: p.roleId || null,
      role: p.role || null,
      allegiance: p.allegiance || null,
      points: p.points || 0,
    }));
  }

  /** Schreibt den Kampagnen-Stand nach D1. Gibt false zurueck, wenn das Speichern scheiterte. */
  private async saveCampaignSnapshot(
    room: RoomState,
    status: "active" | "paused" | "completed"
  ): Promise<boolean> {
    if (isSlfRoom(room) || !room.campaignMode || !room.campaignId) return false;
    const host = room.players.find((p) => p.isHost) || room.players[0];
    const nextChapter =
      status === "completed"
        ? room.totalChapters || room.chapterNumber || 1
        : Math.min(room.totalChapters || 3, (room.chapterNumber || 1) + 1);
    const recap =
      room.chapterBreak?.recapLines ||
      room.carryover?.recapLines ||
      [];
    try {
      await upsertCampaign(this.env.DB, {
        campaignId: room.campaignId,
        gameId: room.gameId,
        currentChapter: nextChapter,
        totalChapters: room.totalChapters || 3,
        status,
        hostUserId: room.hostUserId || null,
        hostName: host ? host.name : "Host",
        playerCount: room.players.length,
        players: this.buildSavedSlots(room),
        carryover: room.carryover || {},
        recap,
        lastRoomCode: status === "paused" ? null : room.code,
      });
      return true;
    } catch (err) {
      console.warn(
        "[GameRoom] Kampagnen-Snapshot in D1 fehlgeschlagen:",
        err instanceof Error ? err.message : err
      );
      return false;
    }
  }

  private hydratePlayersForChapter(
    story: any,
    players: RoomPlayer[],
    carryover: storyGraph.CampaignCarryover | null | undefined,
    resumed?: ResumedCampaignLobby | null
  ): { seatOrder: string[]; caseSetup: any } {
    const roles: any[] = Array.isArray(story.roles) ? story.roles : [];
    const roleById = new Map<string, any>(roles.map((r) => [r.id, r]));

    if (resumed) {
      const usedSlots = new Set<number>();
      const assignedByPlayer = new Map<string, SavedCampaignSlot>();
      // 1. Explizite Slot-Zuweisungen anwenden
      for (const p of players) {
        const slotIdx = resumed.slotAssignments?.[p.id];
        if (
          Number.isInteger(slotIdx) &&
          slotIdx >= 0 &&
          slotIdx < resumed.savedSlots.length &&
          !usedSlots.has(slotIdx)
        ) {
          usedSlots.add(slotIdx);
          assignedByPlayer.set(p.id, resumed.savedSlots[slotIdx]);
        }
      }
      // 2. Namens-Match für noch unzugewiesene Spieler
      for (const p of players) {
        if (assignedByPlayer.has(p.id)) continue;
        const match = resumed.savedSlots.find(
          (s) => !usedSlots.has(s.slot) && s.name.toLowerCase() === p.name.toLowerCase()
        );
        if (match) {
          usedSlots.add(match.slot);
          assignedByPlayer.set(p.id, match);
        }
      }
      // 3. Restliche Spieler auf freie gespeicherte Slots verteilen (Spielerwechsel!)
      for (const p of players) {
        if (assignedByPlayer.has(p.id)) continue;
        const free = resumed.savedSlots.find((s) => !usedSlots.has(s.slot));
        if (free) {
          usedSlots.add(free.slot);
          assignedByPlayer.set(p.id, free);
        }
      }
      // 4. Rollen & Punkte aus Slots auf Spieler übertragen
      const takenRoleIds = new Set<string>();
      for (const p of players) {
        const slot = assignedByPlayer.get(p.id);
        if (slot && slot.roleId && roleById.has(slot.roleId)) {
          p.roleId = slot.roleId;
          p.points = slot.points || 0;
          takenRoleIds.add(slot.roleId);
        } else {
          p.roleId = null;
        }
      }
      // 5. Falls ein zusätzlicher Spieler beigetreten ist oder eine Rolle fehlte: freie Rolle zuteilen
      for (const p of players) {
        if (p.roleId && roleById.has(p.roleId)) continue;
        const fallbackRole =
          roles.find((r) => !takenRoleIds.has(r.id) && r.allegiance !== "traitor") ||
          roles.find((r) => !takenRoleIds.has(r.id)) ||
          roles[0];
        if (fallbackRole) {
          p.roleId = fallbackRole.id;
          takenRoleIds.add(fallbackRole.id);
        }
      }
      // 6. Sicherstellen, dass genau eine Mörder-Rolle (traitor) im Raum existiert
      if (
        !players.some((p) => p.roleId === "murderer") &&
        roleById.has("murderer") &&
        players.length > 0
      ) {
        players[players.length - 1].roleId = "murderer";
      }
    }

    const seatOrder = players.map((p) => p.id);
    const caseSetup = carryover
      ? {
          caseVariantId: carryover.caseVariantId || null,
          caseVariantTitle: carryover.caseVariantTitle || null,
          caseVariantSummary: carryover.caseVariantSummary || null,
          casePublic: { ...(carryover.casePublic || {}) },
          casePrivate: { ...(carryover.casePrivate || {}) },
          manifestTraits: Array.isArray(carryover.manifestTraits) ? [...carryover.manifestTraits] : [],
          manifest: [],
          killerTraits: carryover.killerTraits ? { ...carryover.killerTraits } : null,
        }
      : undefined;

    const roleHolders: Record<string, string> = {};
    for (const p of players) {
      if (p.roleId && !roleHolders[p.roleId]) roleHolders[p.roleId] = p.name;
    }
    const tmplCtx: any = {
      players,
      variables: {},
      memory: [],
      suspect: null,
      roleHolders,
      caseValues: carryover?.casePublic || {},
      casePrivateValues: carryover?.casePrivate || {},
    };

    for (const p of players) {
      const def = p.roleId ? roleById.get(p.roleId) : null;
      if (!def) continue;
      p.role = def.name;
      p.allegiance = def.allegiance;
      p.secretPrompt = storyEngine._renderTemplate(def.secretPrompt, { ...tmplCtx, role: def.name });
      p.personalGoalLabel = def.personalGoal
        ? storyEngine._renderTemplate(def.personalGoal.label, tmplCtx)
        : null;
      p.submittedAction = null;
    }

    return { seatOrder, caseSetup };
  }

  private startNextCampaignChapter(room: RoomState, nextChapter: number): boolean {
    const story = storyEngine.getStoryChapter(room.gameId, nextChapter);
    if (!story) return false;
    room.chapterNumber = nextChapter;
    room.currentChapterIndex = 0;
    const { seatOrder, caseSetup } = this.hydratePlayersForChapter(
      story,
      room.players,
      room.carryover,
      room.resumedCampaign
    );
    room.resumedCampaign = null;
    room.chapterBreak = null;
    const jokersPerPlayer = Number(story.jokersPerPlayer ?? 2);
    room.jokersIssued = (room.jokersIssued || 0) + (jokersPerPlayer > 0 ? jokersPerPlayer * room.players.length : 0);
    const gs = storyGraph.createGraphState(
      story,
      room.players,
      seatOrder,
      caseSetup,
      room.carryover
    );
    room.gameState.format = "graph";
    room.gameState.graph = gs;
    room.gameState.act = gs.view.act;
    room.gameState.finale = null;
    room.gameState.storyLog.push(`Kapitel ${nextChapter}: ${gs.view.title}`);
    room.status = "story_chapter";
    this.openNodePhase(room, gs);
    return true;
  }

  private phaseOverrideSec(): number {
    return Number(this.env.TRINKDUELL_PHASE_SEC) || 0;
  }

  private openPhase(room: RoomState, kind: string, explicitSeconds?: number): void {
    const override = this.phaseOverrideSec();
    const seconds =
      override > 0
        ? override
        : typeof explicitSeconds === "number" && explicitSeconds > 0
          ? explicitSeconds
          : kind === "reveal"
            ? REVEAL_PHASE_SEC
            : 120;
    const now = Date.now();
    room.gameState.phase = {
      kind,
      startedAt: now,
      deadlineAt: now + seconds * 1000,
      seconds,
    };
  }

  private advanceSlfPhase(room: RoomState): boolean {
    const slf = room.gameState.slf;
    if (!slf || room.status === "finale") return false;
    const kind = room.gameState.phase ? room.gameState.phase.kind : null;

    if (kind === "countdown") {
      this.openPhase(room, "writing", slf.config.roundSeconds);
      slf.writingDeadlineAt = room.gameState.phase?.deadlineAt ?? null;
      return true;
    }

    if (kind === "writing" || kind === "grace") {
      slf.reviewCategoryIndex = 0;
      this.openPhase(room, "review", slf.config.reviewSeconds);
      return true;
    }

    if (kind === "review") {
      if (slf.reviewCategoryIndex + 1 < slf.config.categories.length) {
        slf.reviewCategoryIndex += 1;
        this.openPhase(room, "review", slf.config.reviewSeconds);
        return true;
      }
      slfEngine.finalizeRound(slf, room.players);
      this.openPhase(room, "round_summary", slfEngine.SLF_SUMMARY_SECONDS);
      return true;
    }

    if (kind === "round_summary") {
      if (slf.round >= slf.config.rounds) {
        room.gameState.finale = slfEngine.buildSlfFinale(slf, room.players);
        room.status = "finale";
        room.endedAt = Date.now();
        room.endReason = "finale";
        room.gameState.phase = null;
        room.gameState.storyLog.push(room.gameState.finale.title);
        return true;
      }
      const nextLetter = slfEngine.startRound(slf);
      room.currentChapterIndex = Math.max(0, slf.round - 1);
      room.gameState.act = slf.round;
      room.gameState.storyLog.push(`Runde ${slf.round}: Buchstabe ${nextLetter}`);
      this.openPhase(room, "countdown", slfEngine.SLF_COUNTDOWN_SECONDS);
      return true;
    }

    return false;
  }

  private activeStoryOf(room: RoomState): any | null {
    const chNum = room.chapterNumber || 1;
    return storyEngine.getStoryChapter(room.gameId, chNum) || storyEngine.getStory(room.gameId);
  }

  private openNodePhase(room: RoomState, gs: any): void {
    if (gs?.discussState && typeof gs.discussState.seconds === "number") {
      this.openPhase(room, "discuss", gs.discussState.seconds);
      return;
    }
    const nextKind = isPlayerVoteView(gs?.view) ? "vote" : "choice";
    this.openPhase(room, nextKind, gs?.view?.interaction?.deadlineSec);
  }

  private advancePhase(room: RoomState): boolean {
    if (isSlfRoom(room)) {
      return this.advanceSlfPhase(room);
    }
    const story = this.activeStoryOf(room);
    const gs = room.gameState.graph;
    if (!story || !gs || room.status === "finale") return false;

    const kind = room.gameState.phase ? room.gameState.phase.kind : null;

    if (kind === "discuss") {
      const nextKind = isPlayerVoteView(gs.view) ? "vote" : "choice";
      this.openPhase(room, nextKind, gs.view.interaction.deadlineSec);
      return true;
    }

    if (kind === "choice" || kind === "vote" || !gs.pendingNextNodeId) {
      storyGraph.resolveNode(story, gs, room.players);
      this.openPhase(room, "reveal", REVEAL_PHASE_SEC);
      return true;
    }

    const step = storyGraph.advanceGraph(story, gs, room.players);
    if (step.ended) {
      const currentChapter = room.chapterNumber || 1;
      const totalChapters = room.totalChapters || 1;
      if (room.campaignMode && currentChapter < totalChapters) {
        if (!room.campaignId) {
          room.campaignId = generateCampaignCode();
        }
        const carryover = storyGraph.extractCarryover(
          story,
          gs,
          room.players,
          step.ending,
          currentChapter
        );
        room.carryover = carryover;
        room.chapterBreak = {
          campaignId: room.campaignId,
          completedChapter: currentChapter,
          nextChapter: currentChapter + 1,
          totalChapters,
          ending: step.ending,
          recapLines: carryover.recapLines,
          hydrationHint:
            "Kurze Pause? Glas Wasser nachfüllen, kurz durchatmen — euer Kampagnen-Stand ist sicher gespeichert!",
        };
        room.status = "chapter_break";
        room.gameState.phase = null;
        room.gameState.finale = null;
        room.gameState.storyLog.push(
          `Kapitel ${currentChapter} abgeschlossen: ${step.ending.title}`
        );
        this.pendingCampaignSave = "active";
        return true;
      }

      room.gameState.finale = step.ending;
      room.status = "finale";
      room.endedAt = Date.now();
      room.endReason = "finale";
      room.gameState.phase = null;
      room.gameState.storyLog.push(step.ending.title);
      if (room.campaignMode && room.campaignId) {
        this.pendingCampaignSave = "completed";
      }
      return true;
    }

    room.currentChapterIndex = Math.max(0, (gs.round || 1) - 1);
    room.gameState.act = step.view.act;
    room.gameState.storyLog.push(step.view.title);
    this.openNodePhase(room, gs);
    return true;
  }

  private resolveDuePhases(room: RoomState): boolean {
    let changed = false;
    for (let guard = 0; guard < 12; guard++) {
      const phase = room.gameState.phase;
      if (!phase || room.status === "finale") break;

      const due = Date.now() >= phase.deadlineAt || everyoneSubmitted(room, phase.kind);
      if (!due) break;

      if (!this.advancePhase(room)) break;
      changed = true;
    }
    if (changed) room.revision += 1;
    return changed;
  }

  private async loadRoom(): Promise<RoomState | null> {
    if (this.cachedRoom === undefined) {
      const stored = await this.state.storage.get<RoomState>("room");
      this.cachedRoom = stored || null;
    }
    if (this.cachedRoom && Date.now() - this.cachedRoom.lastActivity > ROOM_TTL_MS) {
      await this.destroyRoom(this.cachedRoom, "inactivity");
      return null;
    }
    return this.cachedRoom;
  }

  private async scheduleNextAlarm(room: RoomState): Promise<void> {
    const ttlAt = room.lastActivity + ROOM_TTL_MS;
    const phaseAt = room.gameState.phase?.deadlineAt;
    const nextAt = phaseAt && phaseAt < ttlAt ? phaseAt : ttlAt;
    await this.state.storage.setAlarm(nextAt);
  }

  private async syncGameSession(room: RoomState, overrideEndReason?: string): Promise<void> {
    if (!room.startedAt) return;
    const completed = room.status === "finale";
    const slf = isSlfRoom(room) ? room.gameState.slf : null;
    const gs = slf ? null : room.gameState.graph;
    const totalRounds = slf
      ? slf.config.rounds
      : gs?.totalRounds || storyGraph.TOTAL_ROUNDS;
    const roundsPlayed = slf
      ? Math.max(1, slf.round)
      : gs
        ? Math.min(totalRounds, (gs.history?.length || 0) + (gs.ended ? 0 : 1))
        : Math.max(room.currentChapterIndex + 1, room.gameState.storyLog.length);
    const lastSceneId = slf
      ? room.gameState.phase?.kind || (completed ? "finale" : `round_${slf.round}`)
      : gs?.nodeId || `round_${gs?.round || 1}`;
    const lastSceneTitle = slf
      ? completed
        ? "Finale"
        : slf.letter
          ? `Runde ${slf.round} (${slf.letter})`
          : `Runde ${slf.round}`
      : gs?.view?.title || null;
    const lastAct = slf
      ? Math.max(1, slf.round)
      : Number(gs?.view?.act || storyGraph.actOfRound(gs?.round || 1, totalRounds));
    const endReason = completed ? "finale" : overrideEndReason || room.endReason || null;
    const endedAt = completed
      ? room.endedAt || Date.now()
      : overrideEndReason
        ? room.lastActivity || Date.now()
        : room.endedAt || null;

    try {
      await upsertGameSession(this.env.DB, {
        roomCode: room.code,
        gameId: room.gameId,
        playerCount: room.players.length,
        startedAt: room.startedAt,
        endedAt,
        lastActivity: room.lastActivity,
        roundsPlayed,
        lastSceneId,
        lastSceneTitle,
        lastAct,
        completed,
        endReason,
        jokersIssued: room.jokersIssued ?? 0,
        jokersUsed: room.jokersUsed ?? 0,
      });
    } catch (err) {
      console.warn(
        "[GameRoom] Session-Messplan-Sync fehlgeschlagen:",
        err instanceof Error ? err.message : err
      );
    }
  }

  private async persistRoom(
    room: RoomState,
    opts: { syncIndex?: boolean } = {}
  ): Promise<void> {
    this.cachedRoom = room;
    await this.state.storage.put("room", room);
    await this.scheduleNextAlarm(room);
    if (opts.syncIndex === false) return;

    const host = room.players.find((p) => p.isHost);
    try {
      await upsertRoomIndex(this.env.DB, {
        code: room.code,
        gameId: room.gameId,
        status: room.status,
        playerCount: room.players.length,
        hostName: host ? host.name : "Unbekannt",
        createdAt: room.createdAt,
        lastActivity: room.lastActivity,
        currentChapterIndex: room.currentChapterIndex,
      });
    } catch (err) {
      console.warn("[GameRoom] Index-Sync fehlgeschlagen:", err instanceof Error ? err.message : err);
    }

    if (room.startedAt) {
      await this.syncGameSession(room);
    }

    if (this.pendingCampaignSave) {
      const saveStatus = this.pendingCampaignSave;
      this.pendingCampaignSave = null;
      await this.saveCampaignSnapshot(room, saveStatus);
    }
  }

  private async destroyRoom(room: RoomState, reason: string): Promise<void> {
    if (room.startedAt && room.status !== "finale") {
      await this.syncGameSession(room, reason);
    }
    this.cachedRoom = null;
    await this.state.storage.deleteAll();
    try {
      await deleteRoomIndex(this.env.DB, room.code);
    } catch {
      // Index-Eintrag wird spätestens beim Cron aufgeräumt.
    }
  }

  async alarm(): Promise<void> {
    const room = await this.loadRoom();
    if (!room) return;

    if (Date.now() - room.lastActivity >= ROOM_TTL_MS) {
      await this.destroyRoom(room, "inactivity");
      return;
    }

    if (this.resolveDuePhases(room)) {
      await this.persistRoom(room);
    } else {
      await this.scheduleNextAlarm(room);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method;

    try {
      if (method === "POST" && pathname === "/create") {
        const existing = await this.loadRoom();
        if (existing) {
          return Response.json({ error: "CODE_EXISTS" }, { status: 409 });
        }
        const body = (await request.json()) as {
          code: string;
          gameId?: string;
          hostId?: string;
          hostUserId?: string | null;
          hostName?: string;
          hostAvatar?: string | null;
        };

        const hostPlayerId = body.hostId || `host_${randomHex(4)}`;
        const hostToken = generatePlayerToken();
        const now = Date.now();
        const requestedGameId =
          typeof body.gameId === "string" &&
          (body.gameId === slfEngine.SLF_GAME_ID || storyEngine.getStory(body.gameId))
            ? body.gameId
            : DEFAULT_GAME_ID;
        const format: "graph" | "slf" =
          requestedGameId === slfEngine.SLF_GAME_ID ? "slf" : "graph";

        const room: RoomState = {
          code: body.code,
          gameId: requestedGameId,
          hostId: hostPlayerId,
          hostUserId: body.hostUserId || null,
          status: "lobby",
          createdAt: now,
          lastActivity: now,
          currentChapterIndex: 0,
          chapterNumber: 1,
          totalChapters: 1,
          campaignMode: false,
          campaignId: null,
          carryover: null,
          chapterBreak: null,
          resumedCampaign: null,
          revision: 0,
          players: [
            newPlayer({
              id: hostPlayerId,
              token: hostToken,
              name: body.hostName || "Host",
              avatar: body.hostAvatar || null,
              isHost: true,
            }),
          ],
          gameState: freshGameState(format),
        };

        await this.persistRoom(room);
        return Response.json(
          {
            code: room.code,
            hostId: hostPlayerId,
            playerToken: hostToken,
            room: sanitizeRoomForPlayer(room, hostPlayerId),
          },
          { status: 201 }
        );
      }

      if (method === "POST" && pathname === "/create-resume") {
        const existing = await this.loadRoom();
        if (existing) {
          return Response.json({ error: "CODE_EXISTS" }, { status: 409 });
        }
        const body = (await request.json()) as {
          code: string;
          campaignId: string;
          gameId: string;
          nextChapter: number;
          totalChapters: number;
          hostId?: string;
          hostUserId?: string | null;
          hostName?: string;
          hostAvatar?: string | null;
          savedSlots: SavedCampaignSlot[];
          carryover: storyGraph.CampaignCarryover;
          recapLines: string[];
        };

        const hostPlayerId = body.hostId || `host_${randomHex(4)}`;
        const hostToken = generatePlayerToken();
        const hostName = (body.hostName || "Host").trim() || "Host";
        const now = Date.now();
        const savedSlots = Array.isArray(body.savedSlots) ? body.savedSlots : [];
        const slotAssignments: Record<string, number> = {};
        if (savedSlots.length > 0) {
          const matched = savedSlots.find(
            (s) => s.name.toLowerCase() === hostName.toLowerCase()
          );
          slotAssignments[hostPlayerId] = matched ? matched.slot : 0;
        }

        const room: RoomState = {
          code: body.code,
          gameId: body.gameId,
          hostId: hostPlayerId,
          hostUserId: body.hostUserId || null,
          status: "lobby",
          createdAt: now,
          lastActivity: now,
          currentChapterIndex: 0,
          chapterNumber: body.nextChapter,
          totalChapters: body.totalChapters,
          campaignMode: true,
          campaignId: body.campaignId,
          carryover: body.carryover || null,
          chapterBreak: null,
          resumedCampaign: {
            campaignId: body.campaignId,
            nextChapter: body.nextChapter,
            totalChapters: body.totalChapters,
            recapLines: Array.isArray(body.recapLines) ? body.recapLines : [],
            savedSlots,
            slotAssignments,
          },
          revision: 0,
          players: [
            newPlayer({
              id: hostPlayerId,
              token: hostToken,
              name: hostName,
              avatar: body.hostAvatar || null,
              isHost: true,
            }),
          ],
          gameState: freshGameState("graph"),
        };

        await this.persistRoom(room);
        return Response.json(
          {
            code: room.code,
            hostId: hostPlayerId,
            playerToken: hostToken,
            room: sanitizeRoomForPlayer(room, hostPlayerId),
          },
          { status: 201 }
        );
      }

      if (method === "GET" && pathname === "/state") {
        const room = await this.loadRoom();
        if (!room) {
          return Response.json({ error: "ROOM_NOT_FOUND" }, { status: 404 });
        }
        room.lastActivity = Date.now();
        if (this.resolveDuePhases(room)) {
          await this.persistRoom(room);
        }
        const playerToken = url.searchParams.get("playerToken");
        const player = playerByToken(room, playerToken);
        return Response.json({ room: sanitizeRoomForPlayer(room, player ? player.id : null) });
      }

      if (method === "POST" && pathname === "/join") {
        const room = await this.loadRoom();
        if (!room) {
          return Response.json({ error: "ROOM_NOT_FOUND" }, { status: 404 });
        }
        const body = (await request.json()) as {
          playerToken?: string | null;
          playerName?: string;
          playerAvatar?: string | null;
        };

        const rejoining = playerByToken(room, body.playerToken);
        if (rejoining) {
          room.lastActivity = Date.now();
          return Response.json({
            code: room.code,
            playerId: rejoining.id,
            playerToken: rejoining.token,
            room: sanitizeRoomForPlayer(room, rejoining.id),
          });
        }

        if (room.status !== "lobby") {
          return Response.json({ error: "GAME_ALREADY_STARTED" }, { status: 400 });
        }
        if (room.players.length >= 16) {
          return Response.json({ error: "ROOM_FULL" }, { status: 400 });
        }

        const assignedPlayerId = `p_${randomHex(4)}`;
        const assignedToken = generatePlayerToken();
        let finalName = (body.playerName || `Gast ${room.players.length + 1}`).trim();
        const nameExists = room.players.some(
          (p) => p.name.toLowerCase() === finalName.toLowerCase() && p.id !== assignedPlayerId
        );
        if (nameExists) {
          finalName = `${finalName} #${room.players.length + 1}`;
        }

        room.players.push(
          newPlayer({
            id: assignedPlayerId,
            token: assignedToken,
            name: finalName,
            avatar: body.playerAvatar || null,
            isHost: false,
          })
        );
        // Bei fortgesetzter Kampagne: automatisches Slot-Matching über Namen oder ersten freien Slot
        if (room.resumedCampaign && room.resumedCampaign.savedSlots.length > 0) {
          const used = new Set(Object.values(room.resumedCampaign.slotAssignments || {}));
          const byName = room.resumedCampaign.savedSlots.find(
            (s) => !used.has(s.slot) && s.name.toLowerCase() === finalName.toLowerCase()
          );
          const free =
            byName || room.resumedCampaign.savedSlots.find((s) => !used.has(s.slot));
          if (free) {
            room.resumedCampaign.slotAssignments[assignedPlayerId] = free.slot;
          }
        }
        room.lastActivity = Date.now();
        room.revision += 1;
        await this.persistRoom(room);

        return Response.json({
          code: room.code,
          playerId: assignedPlayerId,
          playerToken: assignedToken,
          room: sanitizeRoomForPlayer(room, assignedPlayerId),
        });
      }

      if (method === "POST" && pathname === "/start") {
        const room = await this.loadRoom();
        if (!room) {
          return Response.json({ error: "ROOM_NOT_FOUND" }, { status: 404 });
        }
        const body = (await request.json()) as {
          playerToken?: string | null;
          gameSetupData?: any;
        };

        const requester = playerByToken(room, body.playerToken);
        if (!requester || room.hostId !== requester.id) {
          return Response.json({ error: "NOT_HOST" }, { status: 403 });
        }

        const requestedGameId =
          typeof body.gameSetupData?.gameId === "string" ? body.gameSetupData.gameId.trim() : "";
        if (
          requestedGameId &&
          (requestedGameId === slfEngine.SLF_GAME_ID || storyEngine.getStory(requestedGameId))
        ) {
          room.gameId = requestedGameId;
        }

        // ── Stadt-Land-Fluss (Multiplayer) Start ─────────────────────────────
        if (room.gameId === slfEngine.SLF_GAME_ID) {
          if (room.players.length < slfEngine.SLF_MIN_PLAYERS) {
            return Response.json({ error: "NOT_ENOUGH_PLAYERS" }, { status: 400 });
          }
          if (room.players.length > slfEngine.SLF_MAX_PLAYERS) {
            return Response.json({ error: "TOO_MANY_PLAYERS" }, { status: 400 });
          }
          const slf = room.gameState.slf || slfEngine.createSlfState();
          if (body.gameSetupData?.slfConfig && typeof body.gameSetupData.slfConfig === "object") {
            try {
              slfEngine.updateConfig(slf, body.gameSetupData.slfConfig);
            } catch (err) {
              const code = err instanceof Error ? err.message : "INVALID_CONFIG";
              return Response.json({ error: code }, { status: 400 });
            }
          }
          const now = Date.now();
          for (const p of room.players) {
            p.points = 0;
            p.submittedAction = null;
          }
          const firstLetter = slfEngine.startRound(slf);
          room.currentChapterIndex = 0;
          room.startedAt = now;
          room.endedAt = null;
          room.endReason = null;
          room.jokersIssued = 0;
          room.jokersUsed = 0;
          room.lastActivity = now;
          room.revision += 1;
          room.gameState = {
            format: "slf",
            slf,
            storyLog: [`Runde 1: Buchstabe ${firstLetter}`],
            act: 1,
            phase: null,
            finale: null,
          };
          room.status = "slf_round";
          this.openPhase(room, "countdown", slfEngine.SLF_COUNTDOWN_SECONDS);
          await this.persistRoom(room);
          return Response.json({ room: sanitizeRoomForPlayer(room, requester.id) });
        }

        // ── Fortgesetzte Kampagne direkt im Zielkapitel starten ──────────────
        if (room.resumedCampaign) {
          const targetChapter = room.resumedCampaign.nextChapter;
          const story = storyEngine.getStoryChapter(room.gameId, targetChapter);
          if (!story) {
            return Response.json({ error: "NO_STORY_FOR_GAME" }, { status: 400 });
          }
          if (room.players.length < (story.minPlayers || 4)) {
            return Response.json({ error: "NOT_ENOUGH_PLAYERS" }, { status: 400 });
          }
          if (story.maxPlayers && room.players.length > story.maxPlayers) {
            return Response.json({ error: "TOO_MANY_PLAYERS" }, { status: 400 });
          }
          const now = Date.now();
          room.startedAt = now;
          room.endedAt = null;
          room.endReason = null;
          room.jokersIssued = 0;
          room.jokersUsed = 0;
          room.lastActivity = now;
          room.revision += 1;
          room.gameState = freshGameState("graph");
          this.startNextCampaignChapter(room, targetChapter);
          await this.persistRoom(room);
          return Response.json({ room: sanitizeRoomForPlayer(room, requester.id) });
        }

        // Ein frischer Start beginnt immer mit Kapitel 1. Spaetere Kapitel gibt es
        // nur ueber continue_campaign oder eine fortgesetzte Kampagne (mit Carryover).
        const story =
          storyEngine.getStoryChapter(room.gameId, 1) || storyEngine.getStory(room.gameId);
        if (!story) {
          return Response.json({ error: "NO_STORY_FOR_GAME" }, { status: 400 });
        }
        const wantsCampaign =
          (body.gameSetupData?.campaignMode === true || room.campaignMode === true) &&
          storyEngine.hasCampaign(room.gameId);
        room.campaignMode = wantsCampaign;
        room.totalChapters = wantsCampaign
          ? storyEngine.getCampaignChapters(room.gameId)?.length || 3
          : 1;
        room.chapterNumber = Number(story.chapterNumber || 1);
        room.campaignId = wantsCampaign ? room.campaignId || generateCampaignCode() : null;
        room.carryover = null;
        room.chapterBreak = null;
        if (room.players.length < (story.minPlayers || 4)) {
          return Response.json({ error: "NOT_ENOUGH_PLAYERS" }, { status: 400 });
        }
        if (story.maxPlayers && room.players.length > story.maxPlayers) {
          return Response.json({ error: "TOO_MANY_PLAYERS" }, { status: 400 });
        }

        const now = Date.now();
        room.currentChapterIndex = 0;
        room.startedAt = now;
        room.endedAt = null;
        room.endReason = null;
        const jokersPerPlayer = Number(story.jokersPerPlayer ?? 2);
        room.jokersIssued = jokersPerPlayer > 0 ? jokersPerPlayer * room.players.length : 0;
        room.jokersUsed = 0;
        room.lastActivity = now;
        room.revision += 1;
        room.gameState = freshGameState();

        const { assignments, seatOrder, caseSetup } = storyGraph.assignGraphRoles(
          story,
          room.players,
          {
            caseVariantId:
              typeof body.gameSetupData?.caseVariantId === "string"
                ? body.gameSetupData.caseVariantId
                : undefined,
          }
        );
        for (const assignment of assignments) {
          const p = room.players.find((pl) => pl.id === assignment.playerId);
          if (p) {
            p.roleId = assignment.roleId;
            p.role = assignment.role;
            p.allegiance = assignment.allegiance;
            p.secretPrompt = assignment.secretPrompt;
            p.personalGoalLabel = assignment.personalGoalLabel || null;
          }
        }
        const gs = storyGraph.createGraphState(story, room.players, seatOrder, caseSetup);
        room.gameState.format = "graph";
        room.gameState.graph = gs;
        room.gameState.act = gs.view.act;
        room.gameState.storyLog.push(gs.view.title);
        room.status = "story_chapter";
        this.openNodePhase(room, gs);

        await this.persistRoom(room);
        return Response.json({ room: sanitizeRoomForPlayer(room, requester.id) });
      }

      if (method === "POST" && pathname === "/action") {
        const room = await this.loadRoom();
        if (!room) {
          return Response.json({ error: "ROOM_NOT_FOUND" }, { status: 404 });
        }
        const body = (await request.json()) as {
          playerToken?: string | null;
          actionType?: string;
          payload?: any;
        };

        const player = playerByToken(room, body.playerToken);
        if (!player) {
          return Response.json({ error: "PLAYER_NOT_IN_ROOM" }, { status: 403 });
        }
        const playerId = player.id;

        // Erst fällige Phasen abarbeiten, damit eine abgelaufene Frist nicht
        // noch nachträgliche Wahlen annimmt.
        this.resolveDuePhases(room);

        room.lastActivity = Date.now();
        player.submittedAction = {
          actionType: body.actionType,
          payload: body.payload,
          timestamp: Date.now(),
        };

        if (
          body.actionType === "select_game" &&
          room.status === "lobby" &&
          !room.resumedCampaign &&
          room.hostId === playerId &&
          typeof body.payload?.gameId === "string" &&
          (body.payload.gameId === slfEngine.SLF_GAME_ID || storyEngine.getStory(body.payload.gameId))
        ) {
          room.gameId = body.payload.gameId;
          if (!storyEngine.hasCampaign(room.gameId)) {
            room.campaignMode = false;
            room.totalChapters = 1;
          }
          if (room.gameId === slfEngine.SLF_GAME_ID && !room.gameState.slf) {
            room.gameState = freshGameState("slf");
          } else if (room.gameId !== slfEngine.SLF_GAME_ID) {
            room.gameState = freshGameState("graph");
          }
          room.revision += 1;
          await this.persistRoom(room);
          return Response.json({ room: sanitizeRoomForPlayer(room, playerId) });
        }

        // Kampagnen-Modus-Schalter in der Lobby (nur Host, nur für Stories mit Kampagne, NIE SLF)
        if (
          body.actionType === "set_campaign_mode" &&
          room.status === "lobby" &&
          !room.resumedCampaign &&
          !isSlfRoom(room)
        ) {
          if (room.hostId !== playerId) {
            return Response.json({ error: "NOT_HOST" }, { status: 403 });
          }
          const enabled =
            Boolean(body.payload?.campaignMode) && storyEngine.hasCampaign(room.gameId);
          room.campaignMode = enabled;
          room.totalChapters = enabled
            ? storyEngine.getCampaignChapters(room.gameId)?.length || 3
            : 1;
          room.revision += 1;
          await this.persistRoom(room);
          return Response.json({ room: sanitizeRoomForPlayer(room, playerId) });
        }

        // Rollen-Slot in einer fortgesetzten Kampagnen-Lobby zuweisen (Host oder eigener Slot)
        if (
          body.actionType === "assign_slot" &&
          room.status === "lobby" &&
          room.resumedCampaign &&
          !isSlfRoom(room)
        ) {
          const targetPlayerId =
            typeof body.payload?.targetPlayerId === "string" && room.hostId === playerId
              ? body.payload.targetPlayerId
              : playerId;
          const slotIndex = Number(body.payload?.slot);
          if (
            !Number.isInteger(slotIndex) ||
            slotIndex < 0 ||
            slotIndex >= room.resumedCampaign.savedSlots.length ||
            !room.players.some((p) => p.id === targetPlayerId)
          ) {
            return Response.json({ error: "INVALID_SLOT" }, { status: 400 });
          }
          const assignments = room.resumedCampaign.slotAssignments;
          const prevSlot = assignments[targetPlayerId];
          const occupant = Object.entries(assignments).find(
            ([pid, s]) => pid !== targetPlayerId && s === slotIndex
          );
          if (occupant) {
            if (typeof prevSlot === "number") {
              assignments[occupant[0]] = prevSlot;
            } else {
              delete assignments[occupant[0]];
            }
          }
          assignments[targetPlayerId] = slotIndex;
          room.revision += 1;
          await this.persistRoom(room);
          return Response.json({ room: sanitizeRoomForPlayer(room, playerId) });
        }

        // Kapitel-Pause: direkt weiter oder pausieren & Raum schließen (nur Host, nie SLF)
        if (
          (body.actionType === "continue_campaign" || body.actionType === "pause_campaign") &&
          !isSlfRoom(room)
        ) {
          if (room.hostId !== playerId) {
            return Response.json({ error: "NOT_HOST" }, { status: 403 });
          }
          if (room.status !== "chapter_break" || !room.chapterBreak) {
            return Response.json({ error: "PHASE_CLOSED" }, { status: 409 });
          }
          if (body.actionType === "pause_campaign") {
            const savedCode = room.campaignId;
            // Raum nur schliessen, wenn der Stand wirklich in D1 liegt —
            // sonst ginge die Kampagne mit einem toten Code verloren.
            if (!(await this.saveCampaignSnapshot(room, "paused"))) {
              return Response.json({ error: "CAMPAIGN_SAVE_FAILED" }, { status: 503 });
            }
            await this.destroyRoom(room, "campaign_paused");
            return Response.json({
              success: true,
              roomClosed: true,
              campaignId: savedCode,
            });
          }
          const nextChapter = room.chapterBreak.nextChapter;
          if (!this.startNextCampaignChapter(room, nextChapter)) {
            return Response.json({ error: "NO_STORY_FOR_GAME" }, { status: 400 });
          }
          room.revision += 1;
          await this.persistRoom(room);
          return Response.json({ room: sanitizeRoomForPlayer(room, playerId) });
        }

        // ── Stadt-Land-Fluss (Multiplayer) Aktionen ──────────────────────────
        if (isSlfRoom(room)) {
          const slf = room.gameState.slf || (room.gameState.slf = slfEngine.createSlfState());
          const phaseKind = room.gameState.phase ? room.gameState.phase.kind : null;
          const statusForSlfErr = (code: string) => {
            if (["NOT_HOST", "PLAYER_NOT_IN_ROOM"].includes(code)) return 403;
            if (
              [
                "PHASE_CLOSED",
                "ALREADY_STOPPED",
                "CATEGORY_ALREADY_ACTIVE",
                "SUGGESTION_EXISTS",
                "SUGGESTION_LIMIT",
                "GAME_OVER",
              ].includes(code)
            ) {
              return 409;
            }
            return 400;
          };

          try {
            if (body.actionType === "slf_config") {
              if (room.status !== "lobby") throw new Error("PHASE_CLOSED");
              if (room.hostId !== playerId) throw new Error("NOT_HOST");
              slfEngine.updateConfig(slf, body.payload || {});
            } else if (body.actionType === "slf_suggest_category") {
              if (room.status !== "lobby") throw new Error("PHASE_CLOSED");
              slfEngine.addSuggestion(slf, playerId, player.name, body.payload?.category);
            } else if (body.actionType === "slf_accept_suggestion") {
              if (room.status !== "lobby") throw new Error("PHASE_CLOSED");
              if (room.hostId !== playerId) throw new Error("NOT_HOST");
              slfEngine.acceptSuggestion(slf, String(body.payload?.suggestionId || ""));
            } else if (body.actionType === "slf_submit") {
              if (room.status === "finale") throw new Error("GAME_OVER");
              if (phaseKind !== "writing" && phaseKind !== "grace") {
                throw new Error("PHASE_CLOSED");
              }
              slfEngine.submitAnswers(slf, playerId, body.payload?.answers || {});
            } else if (body.actionType === "slf_stop") {
              if (room.status === "finale") throw new Error("GAME_OVER");
              if (phaseKind === "grace") throw new Error("ALREADY_STOPPED");
              if (phaseKind !== "writing") throw new Error("PHASE_CLOSED");
              slfEngine.triggerStop(slf, playerId, player.name, body.payload?.answers);
              // 10 Sekunden Nachlauf, aber spätestens beim ursprünglichen Zeitlimit Schluss.
              const now = Date.now();
              const override = this.phaseOverrideSec();
              const graceSec = override > 0 ? Math.min(slfEngine.SLF_GRACE_SECONDS, override) : slfEngine.SLF_GRACE_SECONDS;
              const currentDeadline = room.gameState.phase?.deadlineAt ?? now + graceSec * 1000;
              const graceDeadline = Math.min(currentDeadline, now + graceSec * 1000);
              room.gameState.phase = {
                kind: "grace",
                startedAt: now,
                deadlineAt: graceDeadline,
                seconds: Math.max(1, Math.ceil((graceDeadline - now) / 1000)),
              };
            } else if (body.actionType === "slf_vote") {
              if (room.status === "finale") throw new Error("GAME_OVER");
              if (phaseKind !== "review") throw new Error("PHASE_CLOSED");
              slfEngine.castVote(
                slf,
                room.players,
                playerId,
                String(body.payload?.targetPlayerId || ""),
                Boolean(body.payload?.valid),
                typeof body.payload?.categoryIndex === "number"
                  ? body.payload.categoryIndex
                  : undefined
              );
            } else if (body.actionType === "drink") {
              player.sipsTaken = (player.sipsTaken || 0) + (body.payload?.count || 1);
            } else {
              return Response.json({ error: "UNKNOWN_ACTION" }, { status: 400 });
            }
          } catch (err) {
            const code = err instanceof Error ? err.message : "UNKNOWN_ERROR";
            return Response.json({ error: code }, { status: statusForSlfErr(code) });
          }

          room.revision += 1;
          const statusBefore = room.status;
          this.resolveDuePhases(room);
          // Zwischenspeichern von Antworten kommt beim Tippen oft. Solange sich
          // Phase und Status nicht ändern, reicht der DO-Speicher: Raum-Index
          // und game_sessions in D1 bleiben gleich (Free-Plan-Schreiblimit).
          const onlyDraftSave =
            body.actionType === "slf_submit" &&
            room.status === statusBefore &&
            (room.gameState.phase ? room.gameState.phase.kind : null) === phaseKind;
          await this.persistRoom(room, { syncIndex: !onlyDraftSave });
          return Response.json({ room: sanitizeRoomForPlayer(room, playerId) });
        }

        const story = this.activeStoryOf(room);
        const gs = room.gameState.graph;
        if (!story || !gs) {
          if (body.actionType === "drink") {
            player.sipsTaken = (player.sipsTaken || 0) + (body.payload?.count || 1);
            room.revision += 1;
            await this.persistRoom(room);
            return Response.json({ room: sanitizeRoomForPlayer(room, playerId) });
          }
          return Response.json({ error: "PHASE_CLOSED" }, { status: 409 });
        }

        const statusForGraphErr = (code: string) => {
          if (
            [
              "ALREADY_CHOSE",
              "PHASE_CLOSED",
              "ALREADY_CONFIRMED",
              "ALREADY_SHARED_THIS_ROUND",
              "PACT_ROUND_CLOSED",
              "ALREADY_OFFERED_PACT",
              "PACT_LIMIT_REACHED",
              "GAME_OVER",
            ].includes(code)
          ) {
            return 409;
          }
          if (["PLAYER_NOT_IN_ROOM", "NOT_HOOK_TARGET"].includes(code)) return 403;
          return 400;
        };

        try {
          if (body.actionType === "choice" || body.actionType === "vote") {
            const expectedKind = body.actionType === "vote" ? "vote" : "choice";
            if (!room.gameState.phase || room.gameState.phase.kind !== expectedKind) {
              throw new Error("PHASE_CLOSED");
            }
            const sub = storyGraph.submitChoice(
              story,
              gs,
              room.players,
              playerId,
              body.payload || {}
            );
            if (sub && sub.paidWith === "joker") {
              room.jokersUsed = (room.jokersUsed || 0) + 1;
            }
          } else if (body.actionType === "hook") {
            const res = storyGraph.confirmHook(
              story,
              gs,
              room.players,
              playerId,
              body.payload || {}
            );
            if (res && res.paidWith === "joker") {
              room.jokersUsed = (room.jokersUsed || 0) + 1;
            }
          } else if (body.actionType === "share_clue") {
            storyGraph.shareClue(story, gs, room.players, playerId, body.payload || {});
          } else if (body.actionType === "offer_pact") {
            storyGraph.offerPact(story, gs, room.players, playerId, body.payload || {});
          } else if (body.actionType === "respond_pact") {
            storyGraph.respondPact(story, gs, room.players, playerId, body.payload || {});
          } else if (body.actionType === "cancel_pact") {
            storyGraph.cancelPact(story, gs, room.players, playerId, body.payload || {});
          } else if (body.actionType === "drink") {
            player.sipsTaken = (player.sipsTaken || 0) + (body.payload?.count || 1);
          } else {
            return Response.json({ error: "UNKNOWN_ACTION" }, { status: 400 });
          }
        } catch (err) {
          const code = err instanceof Error ? err.message : "UNKNOWN_ERROR";
          return Response.json({ error: code }, { status: statusForGraphErr(code) });
        }

        room.revision += 1;
        this.resolveDuePhases(room);
        await this.persistRoom(room);
        return Response.json({ room: sanitizeRoomForPlayer(room, playerId) });
      }

      if (method === "POST" && pathname === "/next") {
        const room = await this.loadRoom();
        if (!room) {
          return Response.json({ error: "ROOM_NOT_FOUND" }, { status: 404 });
        }
        const body = (await request.json()) as {
          playerToken?: string | null;
          expectedRevision?: number;
        };

        const requester = playerByToken(room, body.playerToken);
        if (!requester || room.hostId !== requester.id) {
          return Response.json({ error: "NOT_HOST" }, { status: 403 });
        }

        // Doppelklick-Schutz: stimmt expectedRevision nicht mehr mit dem Raumstand
        // überein, wurde die Phase bereits gewechselt — nicht noch einmal vorspringen.
        if (
          typeof body.expectedRevision === "number" &&
          body.expectedRevision !== room.revision
        ) {
          return Response.json({ room: sanitizeRoomForPlayer(room, requester.id) });
        }

        room.lastActivity = Date.now();
        if (room.status === "finale") {
          return Response.json({ room: sanitizeRoomForPlayer(room, requester.id) });
        }
        if (room.status === "chapter_break" && room.chapterBreak && !isSlfRoom(room)) {
          this.startNextCampaignChapter(room, room.chapterBreak.nextChapter);
          room.revision += 1;
          await this.persistRoom(room);
          return Response.json({ room: sanitizeRoomForPlayer(room, requester.id) });
        }
        this.advancePhase(room);
        room.revision += 1;
        await this.persistRoom(room);
        return Response.json({ room: sanitizeRoomForPlayer(room, requester.id) });
      }

      if (method === "POST" && pathname === "/claim") {
        const room = await this.loadRoom();
        if (!room) {
          return Response.json({ error: "ROOM_NOT_FOUND" }, { status: 404 });
        }
        const body = (await request.json()) as {
          playerToken?: string | null;
          userId: string;
        };

        const player = playerByToken(room, body.playerToken);
        if (!player) {
          return Response.json({ error: "PLAYER_NOT_IN_ROOM" }, { status: 403 });
        }
        if (room.status !== "finale") {
          return Response.json({ error: "GAME_NOT_FINISHED" }, { status: 400 });
        }

        const claimPoints = Math.min(player.points || 0, 150);
        const result = await awardGamePoints(this.env.DB, room.code, body.userId, claimPoints);
        return Response.json({
          success: true,
          awarded: result.awarded,
          points: result.points,
          reason: result.reason,
        });
      }

      if (method === "POST" && pathname === "/leave") {
        const room = await this.loadRoom();
        if (!room) return Response.json({ success: true });

        const body = (await request.json()) as { playerToken?: string | null };
        const leaver = playerByToken(room, body.playerToken);
        if (!leaver) return Response.json({ success: true });

        const playerId = leaver.id;
        room.lastActivity = Date.now();

        if (room.hostId === playerId) {
          const remaining = room.players.filter((p) => p.id !== playerId);
          if (remaining.length > 0 && room.status !== "finale") {
            // Host-Übergabe auch im laufenden Spiel, damit der Austritt des
            // Hosts nicht die gesamte Runde zerstört.
            room.players = remaining;
            const nextHost = remaining.find((p) => !p.eliminated) || remaining[0];
            room.hostId = nextHost.id;
            nextHost.isHost = true;
          } else {
            await this.destroyRoom(room, room.status === "finale" ? "finale" : "host_left");
            return Response.json({ success: true, roomClosed: true });
          }
        } else {
          room.players = room.players.filter((p) => p.id !== playerId);
          if (room.players.length === 0) {
            await this.destroyRoom(room, room.status === "finale" ? "finale" : "empty");
            return Response.json({ success: true, roomClosed: true });
          }
        }

        // Nach dem Austritt eines Mitspielers prüfen, ob nun alle verbliebenen
        // Spieler ihre Wahl/Stimme abgegeben haben.
        this.resolveDuePhases(room);
        room.revision += 1;
        await this.persistRoom(room);
        return Response.json({ success: true, room: sanitizeRoomForPlayer(room, playerId) });
      }

      if (method === "DELETE" && pathname === "/admin-delete") {
        const room = await this.loadRoom();
        if (!room) return Response.json({ removed: false });
        await this.destroyRoom(room, "admin_deleted");
        return Response.json({ removed: true });
      }

      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    } catch (err) {
      console.error("[GameRoom] Fehler:", err);
      return Response.json({ error: "INTERNAL_ERROR" }, { status: 500 });
    }
  }
}
