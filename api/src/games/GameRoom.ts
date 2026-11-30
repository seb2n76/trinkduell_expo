/**
 * Durable Object `GameRoom` — eins pro 4-stelligem Raumcode (`idFromName(code)`).
 *
 * Ersetzt die In-Memory-Map + DB-Persistenz + setInterval aus `server/gameRooms.js`:
 * - Serialisiert alle Aktionen eines Raums ohne Race Conditions.
 * - Persistiert den Zustand im SQLite-Speicher des Durable Objects (ueberlebt
 *   Worker-Neustarts und Deploys).
 * - Phasen-Fristen und 3-Stunden-TTL laufen ueber DO-Alarme (`alarm()`).
 * - Spiel-XP und Settlements (inkl. Tagesobergrenze 300) werden direkt ueber
 *   `this.env.DB` in D1 geschrieben.
 */

import type { Env } from "../types";
import * as storyEngine from "./storyEngine";
import * as storyGraph from "./storyGraph";
import { randomHex } from "../validation";
import {
  awardGamePoints,
  deleteRoomIndex,
  upsertGameSession,
  upsertRoomIndex,
} from "../db/games";

const ROOM_TTL_MS = 3 * 60 * 60 * 1000;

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
  observation?: string | null;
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

interface RoomState {
  code: string;
  gameId: string;
  hostId: string;
  status: string;
  createdAt: number;
  lastActivity: number;
  startedAt?: number | null;
  endedAt?: number | null;
  endReason?: string | null;
  jokersIssued?: number;
  jokersUsed?: number;
  currentChapterIndex: number;
  revision: number;
  players: RoomPlayer[];
  gameState: {
    format?: "chapters" | "storylets" | "graph";
    graph?: any;
    storyLog: string[];
    currentChapter: any;
    votes: Record<string, string>;
    actions: Record<string, any>;
    choices: Record<string, { choiceId: string; outcomeText: string; targetPlayerId: string | null }>;
    variables: Record<string, number>;
    act: number;
    playedInAct: number;
    usedStorylets: string[];
    currentStoryletId: string | null;
    memory: any[];
    phase: RoomPhase | null;
    reveals: any[] | null;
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

function freshGameState(): RoomState["gameState"] {
  return {
    storyLog: [],
    currentChapter: null,
    votes: {},
    actions: {},
    choices: {},
    variables: {},
    act: 1,
    playedInAct: 0,
    usedStorylets: [],
    currentStoryletId: null,
    memory: [],
    phase: null,
    reveals: null,
    finale: null,
  };
}

function currentSceneDef(room: RoomState, story: any) {
  if (!story) return null;
  if (storyGraph.isGraphFormat(story)) {
    const nodeId = room.gameState.graph?.nodeId;
    return nodeId && story.nodes ? story.nodes[nodeId] || null : null;
  }
  if (storyEngine.isStoryletFormat(story)) {
    return room.gameState.currentStoryletId
      ? storyEngine.storyletById(story, room.gameState.currentStoryletId)
      : null;
  }
  return storyEngine.chapterAt(story, room.currentChapterIndex);
}

function livingPlayers(room: RoomState): RoomPlayer[] {
  return room.players.filter((p) => !p.eliminated);
}

function everyoneSubmitted(room: RoomState, kind: string): boolean {
  if (room.gameState.format === "graph" && room.gameState.graph) {
    if (kind !== "choice" && kind !== "vote") return false;
    if (room.players.length === 0) return false;
    const subs = room.gameState.graph.submissions || {};
    return room.players.every((p) => Boolean(subs[p.id]));
  }
  if (kind === "choice") {
    const story = storyEngine.getStory(room.gameId);
    const scene = currentSceneDef(room, story);
    const forRole = scene && scene.prompt && scene.prompt.forRole;
    const dran = forRole
      ? livingPlayers(room).filter((p) => p.role === forRole)
      : livingPlayers(room);
    if (dran.length === 0) return true;
    return dran.every((p) => Boolean(room.gameState.choices[p.id]));
  }
  if (kind === "vote") {
    if (room.players.length === 0) return false;
    return room.players.every((p) => Boolean(room.gameState.votes[p.id]));
  }
  return false;
}

function buildReveals(room: RoomState) {
  const story = storyEngine.getStory(room.gameId);
  const sceneDef = currentSceneDef(room, story);
  const choiceDefs = (sceneDef && sceneDef.prompt && sceneDef.prompt.choices) || [];

  return room.players.map((p) => {
    const choice = room.gameState.choices[p.id];
    const def = choice ? choiceDefs.find((c: any) => c.id === choice.choiceId) : null;
    const target =
      choice && choice.targetPlayerId
        ? room.players.find((t) => t.id === choice.targetPlayerId)
        : null;
    return {
      playerId: p.id,
      playerName: p.name,
      choiceId: choice ? choice.choiceId : null,
      label: def ? def.label : null,
      outcomeText: choice ? choice.outcomeText : null,
      targetName: target ? target.name : null,
    };
  });
}

function clearSceneInput(room: RoomState): void {
  room.gameState.choices = {};
  room.gameState.votes = {};
  room.gameState.reveals = null;
  for (const p of room.players) p.submittedAction = null;
}

function enterFinale(room: RoomState, story: any): void {
  room.gameState.finale = storyEngine.evaluateFinale(
    story,
    room.players,
    room.gameState.votes,
    room.gameState.variables
  );
  room.status = "finale";
  room.endedAt = Date.now();
  room.endReason = "finale";
  room.gameState.phase = null;
  room.gameState.storyLog.push(room.gameState.finale.title);
}

function sanitizeRoomForPlayer(room: RoomState, requestingPlayerId: string | null) {
  const isHost = room.hostId === requestingPlayerId;
  const isFinale = room.status === "finale";
  const isGraph = room.gameState.format === "graph" && !!room.gameState.graph;
  const gs = isGraph ? room.gameState.graph : null;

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
      hasChosen: isGraph ? Boolean(gs.submissions && gs.submissions[p.id]) : !!room.gameState.choices[p.id],
      roleId: isSelf || isFinale ? p.roleId || null : null,
      role: isSelf || isFinale ? p.role : null,
      allegiance: isSelf || isFinale ? p.allegiance : null,
      secretPrompt: isSelf ? p.secretPrompt : null,
      personalGoalLabel: isSelf ? p.personalGoalLabel || null : null,
      observation: isSelf ? p.observation || null : null,
    };
  });

  const myChoice = requestingPlayerId ? room.gameState.choices[requestingPlayerId] || null : null;

  if (isGraph) {
    const subCount = Object.keys(gs.submissions || {}).length;
    const isVoteNode = gs.view?.interaction?.mode === "suspect_vote";
    return {
      code: room.code,
      gameId: room.gameId,
      hostId: room.hostId,
      status: room.status,
      revision: room.revision,
      currentChapterIndex: room.currentChapterIndex,
      players: sanitizedPlayers,
      gameState: {
        format: "graph" as const,
        storyLog: room.gameState.storyLog,
        currentChapter: null,
        variables: isFinale ? { ...gs.variables } : {},
        phase: room.gameState.phase,
        act: room.gameState.act,
        reveals: null,
        myChoice: null,
        choiceCount: subCount,
        voteCount: isVoteNode ? subCount : 0,
        finale: isFinale ? room.gameState.finale : null,
        graphPublic: storyGraph.publicNodeState(gs, room.players),
        graphPrivate: requestingPlayerId
          ? storyGraph.privateNodeState(gs, room.players, requestingPlayerId)
          : null,
      },
      isHost,
      myPlayerId: requestingPlayerId,
      serverTime: Date.now(),
    };
  }

  return {
    code: room.code,
    gameId: room.gameId,
    hostId: room.hostId,
    status: room.status,
    revision: room.revision,
    currentChapterIndex: room.currentChapterIndex,
    players: sanitizedPlayers,
    gameState: {
      format: room.gameState.format,
      storyLog: room.gameState.storyLog,
      currentChapter: room.gameState.currentChapter,
      variables: room.gameState.variables,
      healthPoints: room.gameState.variables.healthPoints,
      phase: room.gameState.phase,
      act: room.gameState.act,
      reveals:
        room.gameState.phase && room.gameState.phase.kind === "reveal"
          ? room.gameState.reveals
          : null,
      myChoice,
      choiceCount: Object.keys(room.gameState.choices).length,
      voteCount: Object.keys(room.gameState.votes || {}).length,
      finalVotes: isFinale ? room.gameState.votes : undefined,
      finale: isFinale ? room.gameState.finale : null,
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

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  private phaseOverrideSec(): number {
    return Number(this.env.TRINKDUELL_PHASE_SEC) || 0;
  }

  private openPhase(room: RoomState, kind: string, explicitSeconds?: number): void {
    const story = storyEngine.getStory(room.gameId);
    const sceneDef = currentSceneDef(room, story);
    const override = this.phaseOverrideSec();
    const seconds =
      override > 0
        ? override
        : typeof explicitSeconds === "number" && explicitSeconds > 0
          ? explicitSeconds
          : storyEngine.deadlineSecFor(sceneDef, kind, override);
    const now = Date.now();
    room.gameState.phase = {
      kind,
      startedAt: now,
      deadlineAt: now + seconds * 1000,
      seconds,
    };
  }

  private advanceStorylet(room: RoomState, story: any): boolean {
    const gs = room.gameState;

    if (storyEngine.actExhausted(story, gs.act, gs.playedInAct)) {
      if (gs.act >= storyEngine.lastAct(story)) return false;
      gs.act += 1;
      gs.playedInAct = 0;
    }

    const ctx = {
      act: gs.act,
      variables: gs.variables,
      used: gs.usedStorylets,
      playedInAct: gs.playedInAct,
      playerCount: room.players.length,
      aliveRoles: livingPlayers(room).map((p) => p.role),
    };

    const storylet = storyEngine.pickStorylet(story, ctx);
    if (!storylet) return false;

    gs.currentStoryletId = storylet.id;
    gs.usedStorylets.push(storylet.id);
    gs.playedInAct += 1;
    gs.currentChapter = storyEngine.buildStorylet(story, storylet, room.players, gs.act, {
      variables: gs.variables,
      memory: gs.memory,
    });
    room.status = "story_chapter";
    gs.storyLog.push(gs.currentChapter.title);
    clearSceneInput(room);
    const opening = storyEngine.openingPhaseKind(storylet);
    if (opening) this.openPhase(room, opening);
    return true;
  }

  private advancePhase(room: RoomState): boolean {
    const story = storyEngine.getStory(room.gameId);
    if (!story || room.status === "finale") return false;

    const kind = room.gameState.phase ? room.gameState.phase.kind : null;

    if (storyGraph.isGraphFormat(story) && room.gameState.graph) {
      const gs = room.gameState.graph;
      if (kind === "choice" || kind === "vote" || !gs.pendingNextNodeId) {
        storyGraph.resolveNode(story, gs, room.players);
        this.openPhase(room, "reveal", 18);
        return true;
      }
      const step = storyGraph.advanceGraph(story, gs, room.players);
      if (step.ended) {
        room.gameState.finale = step.ending;
        room.status = "finale";
        room.endedAt = Date.now();
        room.endReason = "finale";
        room.gameState.phase = null;
        room.gameState.storyLog.push(step.ending.title);
        return true;
      }
      room.gameState.act = step.view.act;
      room.gameState.storyLog.push(step.view.title);
      const nextKind = step.view.interaction.mode === "suspect_vote" ? "vote" : "choice";
      this.openPhase(room, nextKind, step.view.interaction.deadlineSec);
      return true;
    }

    if (kind === "choice") {
      room.gameState.reveals = buildReveals(room);
      this.openPhase(room, "reveal");
      return true;
    }

    if (kind === "vote") {
      enterFinale(room, story);
      return true;
    }

    if (storyEngine.isStoryletFormat(story)) {
      if (!this.advanceStorylet(room, story)) enterFinale(room, story);
      return true;
    }

    if (storyEngine.isLastChapter(story, room.currentChapterIndex)) {
      enterFinale(room, story);
      return true;
    }

    room.currentChapterIndex += 1;
    room.gameState.currentChapter = storyEngine.buildChapter(
      story,
      room.currentChapterIndex,
      room.players
    );
    room.status = "story_chapter";
    room.gameState.storyLog.push(room.gameState.currentChapter.title);
    clearSceneInput(room);

    const chapterDef = storyEngine.chapterAt(story, room.currentChapterIndex);
    const opening = storyEngine.openingPhaseKind(chapterDef);
    if (opening) this.openPhase(room, opening);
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
    const isGraph = room.gameState.format === "graph" && !!room.gameState.graph;
    const gs = isGraph ? room.gameState.graph : null;
    const roundsPlayed = isGraph
      ? Math.min(storyGraph.TOTAL_ROUNDS, (gs.history?.length || 0) + (gs.ended ? 0 : 1))
      : Math.max(
          room.gameState.usedStorylets.length,
          room.currentChapterIndex + 1,
          room.gameState.storyLog.length
        );
    const lastSceneId = isGraph
      ? gs.nodeId || `round_${gs.round || 1}`
      : room.gameState.currentStoryletId ||
        room.gameState.currentChapter?.id ||
        `chapter_${room.currentChapterIndex + 1}`;
    const lastSceneTitle = isGraph
      ? gs.view?.title || null
      : room.gameState.currentChapter?.title || null;
    const lastAct = isGraph
      ? Number(gs.view?.act || storyGraph.actOfRound(gs.round || 1))
      : Number(room.gameState.currentChapter?.act || room.gameState.act || 1);
    const endReason = completed
      ? "finale"
      : overrideEndReason || room.endReason || null;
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

  private async persistRoom(room: RoomState): Promise<void> {
    this.cachedRoom = room;
    await this.state.storage.put("room", room);
    await this.scheduleNextAlarm(room);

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
      // Index-Eintrag wird spaetestens beim Cron aufgeraeumt.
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
          hostName?: string;
          hostAvatar?: string | null;
        };

        const hostPlayerId = body.hostId || `host_${randomHex(4)}`;
        const hostToken = generatePlayerToken();
        const now = Date.now();

        const room: RoomState = {
          code: body.code,
          gameId: body.gameId || "court_treason",
          hostId: hostPlayerId,
          status: "lobby",
          createdAt: now,
          lastActivity: now,
          currentChapterIndex: 0,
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
          gameState: freshGameState(),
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
        if (room.players.length < 2) {
          return Response.json({ error: "NOT_ENOUGH_PLAYERS" }, { status: 400 });
        }

        const requestedGameId =
          typeof body.gameSetupData?.gameId === "string" ? body.gameSetupData.gameId.trim() : "";
        if (requestedGameId && storyEngine.getStory(requestedGameId)) {
          room.gameId = requestedGameId;
        }

        const story = storyEngine.getStory(room.gameId);
        if (story && room.players.length < story.minPlayers) {
          return Response.json({ error: "NOT_ENOUGH_PLAYERS" }, { status: 400 });
        }
        if (story && story.maxPlayers && room.players.length > story.maxPlayers) {
          return Response.json({ error: "TOO_MANY_PLAYERS" }, { status: 400 });
        }

        const now = Date.now();
        room.status = "role_reveal";
        room.currentChapterIndex = 0;
        room.startedAt = now;
        room.endedAt = null;
        room.endReason = null;
        const jokersPerPlayer = storyGraph.isGraphFormat(story)
          ? Number(story.jokersPerPlayer ?? 2)
          : Number((story as any)?.jokersPerPlayer ?? 0);
        room.jokersIssued = jokersPerPlayer > 0 ? jokersPerPlayer * room.players.length : 0;
        room.jokersUsed = 0;
        room.lastActivity = now;
        room.revision += 1;
        room.gameState = freshGameState();

        if (story && storyGraph.isGraphFormat(story)) {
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
              p.observation = null;
            }
          }
          const gs = storyGraph.createGraphState(story, room.players, seatOrder, caseSetup);
          room.gameState.format = "graph";
          room.gameState.graph = gs;
          room.gameState.act = gs.view.act;
          room.gameState.storyLog.push(gs.view.title);
          room.status = "story_chapter";
          const openingKind = gs.view.interaction.mode === "suspect_vote" ? "vote" : "choice";
          this.openPhase(room, openingKind, gs.view.interaction.deadlineSec);
        } else if (story) {
          room.gameState.format = storyEngine.isStoryletFormat(story) ? "storylets" : "chapters";
          room.gameState.variables = storyEngine.initialVariables(story);
          for (const assignment of storyEngine.assignRoles(story, room.players)) {
            const p = room.players.find((pl) => pl.id === assignment.playerId);
            if (p) {
              p.role = assignment.role;
              p.allegiance = assignment.allegiance;
              p.secretPrompt = assignment.secretPrompt;
              p.observation = assignment.observation || null;
            }
          }

          if (storyEngine.isStoryletFormat(story)) {
            room.status = "story_chapter";
            this.advanceStorylet(room, story);
          } else {
            room.gameState.currentChapter = storyEngine.buildChapter(story, 0, room.players);
            room.status = "story_chapter";
            const opening = storyEngine.openingPhaseKind(storyEngine.chapterAt(story, 0));
            if (opening) this.openPhase(room, opening);
          }
        } else if (Array.isArray(body.gameSetupData?.playerRoles)) {
          for (const assignment of body.gameSetupData.playerRoles) {
            const p = room.players.find((pl) => pl.id === assignment.playerId);
            if (p) {
              p.role = assignment.role;
              p.secretPrompt = assignment.secretPrompt;
            }
          }
        }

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

        // Erst faellige Phasen abarbeiten, damit eine abgelaufene Frist nicht
        // noch nachtraegliche Wahlen annimmt.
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
          room.hostId === playerId &&
          typeof body.payload?.gameId === "string" &&
          storyEngine.getStory(body.payload.gameId)
        ) {
          room.gameId = body.payload.gameId;
          room.revision += 1;
          await this.persistRoom(room);
          return Response.json({ room: sanitizeRoomForPlayer(room, playerId) });
        }

        if (room.gameState.format === "graph" && room.gameState.graph) {
          const story = storyEngine.getStory(room.gameId);
          if (!story) return Response.json({ error: "NO_STORY_FOR_GAME" }, { status: 400 });
          const gs = room.gameState.graph;

          const statusForGraphErr = (code: string) => {
            if (
              [
                "ALREADY_CHOSE",
                "PHASE_CLOSED",
                "ALREADY_CONFIRMED",
                "ALREADY_SHARED_THIS_ROUND",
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

        if (body.actionType === "choice") {
          const story = storyEngine.getStory(room.gameId);
          if (!story) return Response.json({ error: "NO_STORY_FOR_GAME" }, { status: 400 });
          if (!room.gameState.phase || room.gameState.phase.kind !== "choice") {
            return Response.json({ error: "PHASE_CLOSED" }, { status: 409 });
          }
          if (room.gameState.choices[playerId]) {
            return Response.json({ error: "ALREADY_CHOSE" }, { status: 409 });
          }
          if (player.eliminated) {
            return Response.json({ error: "ELIMINATED" }, { status: 403 });
          }

          try {
            const result = storyEngine.applyChoice(
              story,
              currentSceneDef(room, story),
              {
                players: room.players,
                variables: room.gameState.variables,
                memory: room.gameState.memory,
              },
              playerId,
              body.payload?.choiceId,
              body.payload?.targetPlayerId
            );
            room.gameState.choices[playerId] = {
              choiceId: body.payload.choiceId,
              outcomeText: result.outcomeText,
              targetPlayerId: result.targetPlayerId,
            };
          } catch (err) {
            const code = err instanceof Error ? err.message : "UNKNOWN_ERROR";
            return Response.json({ error: code }, { status: 400 });
          }
        } else if (body.actionType === "vote" && body.payload?.targetPlayerId) {
          const story = storyEngine.getStory(room.gameId);
          if (story && (!room.gameState.phase || room.gameState.phase.kind !== "vote")) {
            return Response.json({ error: "PHASE_CLOSED" }, { status: 409 });
          }
          room.gameState.votes[playerId] = body.payload.targetPlayerId;
        } else if (body.actionType === "drink") {
          player.sipsTaken = (player.sipsTaken || 0) + (body.payload?.count || 1);
        } else {
          room.gameState.actions[playerId] = {
            actionType: body.actionType,
            payload: body.payload,
            timestamp: Date.now(),
          };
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
          nextStatus?: string;
          nextChapterData?: any;
          outcomeSummary?: string;
          expectedRevision?: number;
        };

        const requester = playerByToken(room, body.playerToken);
        if (!requester || room.hostId !== requester.id) {
          return Response.json({ error: "NOT_HOST" }, { status: 403 });
        }

        // Doppelklick-Schutz: stimmt expectedRevision nicht mehr mit dem Raumstand
        // ueberein, wurde die Phase bereits gewechselt — nicht noch einmal vorspringen.
        if (
          typeof body.expectedRevision === "number" &&
          body.expectedRevision !== room.revision
        ) {
          return Response.json({ room: sanitizeRoomForPlayer(room, requester.id) });
        }

        room.lastActivity = Date.now();
        const story = storyEngine.getStory(room.gameId);

        if (story) {
          if (room.status === "finale") {
            return Response.json({ room: sanitizeRoomForPlayer(room, requester.id) });
          }
          this.advancePhase(room);
        } else {
          if (body.nextStatus) room.status = body.nextStatus;
          if (body.nextChapterData) {
            room.currentChapterIndex += 1;
            room.gameState.currentChapter = body.nextChapterData;
          }
          if (body.outcomeSummary) room.gameState.storyLog.push(body.outcomeSummary);
          room.gameState.choices = {};
          room.gameState.votes = {};
          for (const p of room.players) p.submittedAction = null;
        }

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
            // Host-Uebergabe auch im laufenden Spiel, damit der Austritt des
            // Hosts nicht die gesamte 4-Spieler-Runde zerstoert.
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

        // Nach dem Austritt eines Mitspielers pruefen, ob nun alle verbliebenen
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
