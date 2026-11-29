export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/**
 * Cloudflare Email Service (`send_email` Binding, erfordert Workers Paid
 * fuer beliebige externe Empfaenger).
 */
export interface SendEmailBinding {
  send(message: {
    from: string | { email: string; name?: string };
    to: string | string[] | { email: string; name?: string }[];
    subject: string;
    html?: string;
    text?: string;
  }): Promise<unknown>;
}

export interface Env {
  DB: D1Database;
  UPLOADS: R2Bucket;
  /** Privater Backup-Bucket (`trinkduell-backups`, OHNE Custom Domain / Public Access). */
  BACKUPS?: R2Bucket;
  GAME_ROOMS: DurableObjectNamespace;
  LIMIT_GLOBAL?: RateLimitBinding;
  EMAIL?: SendEmailBinding;

  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  ADMIN_USER_IDS?: string;
  PUBLIC_CDN_URL?: string;
  PUBLIC_API_URL?: string;
  EMAIL_PROVIDER?: string;
  EMAIL_FROM?: string;

  // Secrets (nicht in wrangler.jsonc)
  JWT_SECRET?: string;
  UPLOAD_SIGNING_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;

  // Test-/Entwicklungs-Schalter
  EXPO_PUSH_URL?: string;
  RESEND_API_URL?: string;
  TRINKDUELL_ENABLE_FAULT_ROUTE?: string;
  TRINKDUELL_PHASE_SEC?: string;
}

export interface Achievement {
  id: string;
  unlockedAt: string;
}

export interface DbUser {
  id: string;
  name: string;
  avatar: string | null;
  title: string | null;
  rank: string | null;
  points: number;
  alcoholGrams: number;
  achievements: Achievement[];
  email: string;
  password?: string;
  selected_title: string | null;
  level: number;
  active_quest: string | null;
  banned: boolean;
  gamePoints: number;
  sessionValidAfter: string | null;
}

export interface DbDrink {
  id: string;
  name: string;
  category: string;
  volume: number;
  abv: number;
  calories: number;
  createdBy: string | null;
  ean: string | null;
  hidden: boolean;
}

export interface DbLog {
  id: string;
  userId: string;
  drinkId: string;
  timestamp: string;
  latitude: number | null;
  longitude: number | null;
  eventId?: string;
}

export interface DbGroup {
  id: string;
  name: string;
  adminId: string;
  memberIds: string[];
  pendingUserIds: string[];
  inviteCode: string | null;
}

export interface DbEvent {
  id: string;
  name: string;
  creatorId: string;
  inviteCode: string;
  memberIds: string[];
  endTimestamp: string | null;
}

export interface DbPost {
  id: string;
  userId: string;
  text: string;
  contextType: string;
  contextId: string;
  timestamp: string;
  image: string | null;
}

export interface DbDuel {
  id: string;
  creatorId: string;
  opponentId: string;
  duration: number;
  status: string;
  startTime: string | null;
  endTime: string | null;
  creatorPoints: number;
  opponentPoints: number;
}

export interface DbGroupQuest {
  id: string;
  groupId: string;
  title: string;
  type: string;
  targetValue: number;
  currentValue: number;
  status: string;
  startTime: string;
  endTime: string;
}

export interface DbFriendship {
  id: string;
  sender_username: string;
  receiver_username: string;
  status: string;
}

export interface DbMessage {
  id: string;
  sender_id: string;
  receiver_id: string | null;
  group_id: string | null;
  content: string;
  timestamp: string;
  sender_name?: string;
  sender_avatar?: string | null;
}

export interface DbBlock {
  id: string;
  blockerId: string;
  blockedId: string;
  timestamp: string;
}

export interface DbReport {
  id: string;
  reporterId: string | null;
  reportedUserId: string | null;
  reportedUsername: string | null;
  contentType: string;
  contentId: string | null;
  contentExcerpt: string | null;
  reason: string;
  details: string | null;
  status: string;
  timestamp: string;
}

export interface FeedReactions {
  cheers: string[];
  fire: string[];
  water: string[];
}

export interface UserProgress {
  currentLevel: number;
  xpForNextLevel: number;
  xpProgressInCurrentLevel: number;
  isLocked: boolean;
}

export interface AppVariables {
  user: DbUser;
  userId: string;
  token: string;
  jsonBody?: Record<string, unknown>;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};
