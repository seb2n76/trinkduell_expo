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

export type StoryMode = "deduction" | "intrigue" | "escape";

export type StoryAllegiance = "town" | "traitor" | "neutral" | "house" | "team";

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
  allegiance: StoryAllegiance | null;
  secretPrompt: string | null;
  personalGoalLabel?: string | null;
  eliminated: boolean;
}

export interface PhaseInfo {
  kind: "discuss" | "choice" | "reveal" | "vote";
  startedAt: number;
  deadlineAt: number;
  seconds: number;
}

export type DiscussKind =
  | "interrogation_spotlight"
  | "table_negotiation"
  | "group_reconstruction";

export interface DiscussPublicState {
  kind: DiscussKind;
  seconds: number;
  title: string;
  prompt: string;
  spotlightPlayerIds: string[];
  spotlightNames: string[];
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
  stabilitaet?: TensionStage;
  unruhe?: TensionStage;
  licht?: TensionStage;
  siegel?: TensionStage;
}

export interface InfluenceTierEntry {
  playerId: string;
  playerName: string;
  tier: 1 | 2 | 3 | 4;
  label: string;
}

export interface StoryRoomDef {
  id: string;
  name: string;
  floor: string;
  description: string;
}

export interface PlayerLocationEntry {
  playerId: string;
  playerName: string;
  roomId: string | null;
  trapped: boolean;
}

export interface RoomMapState {
  rooms: StoryRoomDef[];
  playerLocations: PlayerLocationEntry[];
  trappedIds: string[];
}

export interface PactItem {
  id: string;
  type: "vote_pact" | "alliance";
  direction: "incoming" | "outgoing";
  partnerId: string;
  partnerName: string;
  offeredRound: number;
  status: "pending" | "active" | "kept" | "broken" | "cancelled" | "declined" | "expired";
  brokenByMe: boolean;
  resolvedRound: number | null;
}

export interface PactAlert {
  round: number;
  kind: string;
  text: string;
}

export interface PactChronicleEntry {
  id: string;
  type: "vote_pact" | "alliance";
  fromName: string;
  toName: string;
  offeredRound: number;
  status: string;
  brokenByName: string | null;
  resolvedRound: number | null;
}

export interface EscapeReport {
  escapedNames: string[];
  trappedNames: string[];
  finalLight: number;
  finalSeals: number;
}

export interface GraphChoice {
  id: string;
  label: string;
  requiresSipsOrJoker: number;
  alternativeLabel?: string | null;
  roomId?: string | null;
  roomDescription?: string | null;
  riskHint?: string | null;
  breaksAlliance?: boolean;
}

export interface GraphPublicState {
  format: "graph";
  mode?: StoryMode;
  id: string;
  round: number;
  totalRounds: number;
  act: number;
  title: string;
  clockTime?: string | null;
  previousResolution: string | null;
  previousCallbackHint: string | null;
  publicNarrative: string;
  manifestTraits: ManifestTraitDef[];
  manifest: ManifestEntry[];
  tension: TensionSummary;
  resources?: Record<string, number> | null;
  pactRoundOpen?: boolean;
  pactRounds?: number[] | null;
  influenceTiers?: InfluenceTierEntry[] | null;
  roomMap?: RoomMapState | null;
  discuss?: DiscussPublicState | null;
  interaction: {
    mode:
      | "majority_branch"
      | "role_sabotage_check"
      | "suspect_vote"
      | "council_vote"
      | "room_split";
    voteTarget?: "choice" | "player" | null;
    noSelfVote?: boolean;
    maxInfluenceSpend?: number;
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
  myChoice: {
    choiceId?: string;
    targetPlayerId?: string;
    paidWith?: string | null;
    spendInfluence?: number;
    weight?: number;
  } | null;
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
  myInfluence?: number | null;
  pacts?: PactItem[] | null;
  pactOfferedThisRound?: boolean;
  pactAlerts?: PactAlert[];
  myRoomId?: string | null;
  isTrapped?: boolean;
  discussFragment?: string | null;
}

export interface RoleReveal {
  playerId: string;
  playerName: string;
  roleId: string | null;
  role: string | null;
  allegiance: StoryAllegiance | null;
  traits: Record<string, string> | null;
  influence?: number | null;
  escaped?: boolean | null;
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
  winnerPlayerIds?: string[];
  winnerNames?: string[];
  title: string;
  summary: string;
  endingReason?: string | null;
  drinkPenalties: { playerName: string; sips: number; reason: string }[];
  roleReveals?: RoleReveal[];
  caseTruth?: CaseTruth | null;
  keyDecisions?: KeyDecision[];
  variables?: Record<string, number>;
  pactChronicle?: PactChronicleEntry[] | null;
  escapeReport?: EscapeReport | null;
}

export interface ChapterBreakInfo {
  campaignId: string;
  completedChapter: number;
  nextChapter: number;
  totalChapters: number;
  ending: FinaleResult;
  recapLines: string[];
  hydrationHint: string;
}

export interface ResumedCampaignSlot {
  slot: number;
  name: string;
  points: number;
}

export interface ResumedCampaignInfo {
  campaignId: string;
  nextChapter: number;
  totalChapters: number;
  recapLines: string[];
  savedSlots: ResumedCampaignSlot[];
  slotAssignments: Record<string, number>;
}

export interface StoryCampaignInfo {
  campaignMode: boolean;
  campaignId: string | null;
  chapterNumber: number;
  totalChapters: number;
  chapterBreak: ChapterBreakInfo | null;
  resumedCampaign: ResumedCampaignInfo | null;
}

export interface StoryRoom {
  code: string;
  gameId: StoryGameId;
  hostId: string;
  status: "lobby" | "role_reveal" | "story_chapter" | "chapter_break" | "finale";
  revision: number;
  currentChapterIndex: number;
  players: RoomPlayer[];
  campaign?: StoryCampaignInfo | null;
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
