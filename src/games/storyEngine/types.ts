/**
 * Typen für die Multi-Device-Story-Spiele (Story-Engine v3 — Erzählgraph).
 *
 * Alle Spiellogik liegt ausschließlich auf dem Server (`api/src/games/`).
 * Der Client rendert den Raumzustand und schickt Absichten zurück.
 */

export type StoryGameId =
  | "murder_express_v3"
  | "court_treason_v3"
  | "haunted_manor_v3";

/** Anzeigedaten für Katalog und Lobby. Kein Spielinhalt. */
export interface StoryGameMeta {
  id: StoryGameId;
  title: string;
  subtitle: string;
  genre: string;
  durationMinutes: number;
  minPlayers: number;
  maxPlayers: number;
  themeColor: string;
  accentColor: string;
  icon: string;
  tagline: string;
  description: string;
  /** Thematische Bezeichnung für die Merkmals-Übersicht im Notizbuch (z. B. „Bordkarten“). */
  manifestLabel: string;
  /** Thematische Bezeichnung der guten Fraktion im Finale (z. B. „Passagiere“). */
  townLabel: string;
  /** Kennzeichnet Stories auf der tiefen v3-Erzählgraph-Engine. */
  isV3: true;
}

// ─── Raumzustand, wie der Server ihn liefert ────────────────────────────────

export interface RoomPlayer {
  id: string;
  name: string;
  avatar?: string | null;
  isHost: boolean;
  isReady: boolean;
  points: number;
  sipsTaken: number;
  hasSubmittedAction: boolean;
  /** Hat in der aktuellen Runde gewählt — was, bleibt geheim. */
  hasChosen: boolean;
  /** Nur die eigene Rolle, oder alle im Finale. */
  roleId?: string | null;
  role: string | null;
  allegiance: "town" | "traitor" | "neutral" | null;
  secretPrompt: string | null;
  personalGoalLabel?: string | null;
  eliminated: boolean;
}

export interface PhaseInfo {
  kind: "choice" | "reveal" | "vote";
  startedAt: number;
  deadlineAt: number;
  seconds: number;
}

// ─── Story-Engine v3 (Erzählgraph) ───────────────────────────────────────────

export interface ManifestTraitDef {
  key: string;
  label: string;
  values: [string, string];
}

export interface ManifestEntry {
  playerId: string;
  playerName: string;
  traits: Record<string, string>;
}

export interface TensionStage {
  level: 1 | 2 | 3 | 4;
  label: string;
}

export interface TensionSummary {
  panik: TensionStage;
  misstrauen: TensionStage;
  hinweise: TensionStage;
}

export interface GraphChoice {
  id: string;
  label: string;
  requiresSipsOrJoker: number;
  alternativeLabel?: string | null;
}

export interface GraphPublicState {
  format: "graph";
  id: string;
  round: number;
  totalRounds: number;
  act: number;
  title: string;
  previousResolution: string | null;
  previousCallbackHint: string | null;
  publicNarrative: string;
  manifestTraits: ManifestTraitDef[];
  manifest: ManifestEntry[];
  tension: TensionSummary;
  interaction: {
    mode: "majority_branch" | "role_sabotage_check" | "suspect_vote";
    deadlineSec: number;
    discussionPrompt: string;
    choices: GraphChoice[];
  };
  drinkingHook: {
    type: "alibi_toast" | "nerve_check" | "interrogation_bailout" | "secret_pact";
    publicInstruction: string;
    sips: number;
    jokerAllowed: boolean;
    alternativeLabel?: string | null;
    publicTargetIds: string[];
    confirmedIds: string[];
  };
  submittedIds: string[];
  waitingNames: string[];
  resolution: {
    tally: Record<string, number>;
    submitted: number;
    suspectId: string | null;
    hookCompleted: boolean | null;
    resolutionText: string;
    callbackHint?: string | null;
  } | null;
}

export interface ClueItem {
  instanceId: string;
  clueId: string;
  title: string;
  category: string;
  text: string;
  round: number;
  source: string;
  sharedBy: string | null;
}

export interface GraphPrivateState {
  insights: { kind: string; text: string }[];
  secretChoices: GraphChoice[];
  hook: {
    isTarget: boolean;
    privateInstruction: string | null;
    confirmed: string | null;
  } | null;
  myChoice: { choiceId?: string; targetPlayerId?: string; paidWith?: string | null } | null;
  jokersLeft: number;
  clues: ClueItem[];
  sharedThisRound: {
    clueId: string;
    clueTitle: string;
    targetPlayerId: string;
    targetName: string;
  } | null;
  personalGoalLabel: string | null;
  myTraits: Record<string, string> | null;
}

export interface RoleReveal {
  playerId: string;
  playerName: string;
  roleId: string | null;
  role: string | null;
  allegiance: "town" | "traitor" | "neutral" | null;
  traits: Record<string, string> | null;
  personalGoalLabel: string | null;
  personalGoalMet: boolean;
  points: number;
}

export interface CaseTruth {
  variantId: string | null;
  variantTitle: string | null;
  variantSummary: string | null;
  killerTraits: Record<string, string> | null;
}

export interface KeyDecision {
  round: number;
  nodeTitle: string;
  text: string;
}

export interface FinaleResult {
  outcomeKey: string;
  endingId?: string;
  winnerTeam: string;
  winnerAllegiance?: string;
  title: string;
  summary: string;
  endingReason?: string | null;
  drinkPenalties: { playerName: string; sips: number; reason: string }[];
  roleReveals?: RoleReveal[];
  caseTruth?: CaseTruth | null;
  keyDecisions?: KeyDecision[];
  variables?: Record<string, number>;
}

export interface StoryRoom {
  code: string;
  gameId: StoryGameId;
  hostId: string;
  status: "lobby" | "role_reveal" | "story_chapter" | "finale";
  revision: number;
  currentChapterIndex: number;
  players: RoomPlayer[];
  gameState: {
    format: "graph";
    storyLog: string[];
    variables: Record<string, number>;
    phase: PhaseInfo | null;
    act?: number;
    choiceCount: number;
    voteCount: number;
    finale: FinaleResult | null;
    graphPublic?: GraphPublicState | null;
    graphPrivate?: GraphPrivateState | null;
  };
  isHost: boolean;
  myPlayerId: string;
  serverTime: number;
}
