/**
 * D1-Zugriff fuer persistente Story-Kampagnen (`story_campaigns`).
 *
 * Schreibzugriffe finden ausschliesslich an Kapitelgrenzen (chapter_break),
 * beim Pausieren, Abschliessen oder Fortsetzen statt — niemals beim Polling
 * oder bei einzelnen Rundenaktionen (Cloudflare Free-Plan-Schreibbudget).
 */

import { randomInt } from "../validation";

/** Unverwechselbares Alphabet ohne 0/O/1/I/L — leicht am Tisch abzutippen. */
export const CAMPAIGN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CAMPAIGN_CODE_LENGTH = 6;
export const CAMPAIGN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 Tage

export interface SavedCampaignSlot {
  slot: number;
  name: string;
  roleId: string | null;
  role: string | null;
  allegiance: string | null;
  points: number;
}

export interface StoryCampaignRecord {
  campaignId: string;
  gameId: string;
  currentChapter: number;
  totalChapters: number;
  status: "active" | "paused" | "completed";
  hostUserId: string | null;
  hostName: string;
  playerCount: number;
  players: SavedCampaignSlot[];
  carryover: any;
  recap: string[];
  lastRoomCode: string | null;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

interface RawCampaignRow {
  campaign_id: string;
  game_id: string;
  current_chapter: number;
  total_chapters: number;
  status: string;
  host_user_id: string | null;
  host_name: string;
  player_count: number;
  players_json: string;
  carryover_json: string;
  recap_json: string;
  last_room_code: string | null;
  created_at: number;
  updated_at: number;
  expires_at: number;
}

export function generateCampaignCode(): string {
  let code = "";
  for (let i = 0; i < CAMPAIGN_CODE_LENGTH; i++) {
    code += CAMPAIGN_CODE_ALPHABET[randomInt(0, CAMPAIGN_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeCampaignCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function parseRow(row: RawCampaignRow): StoryCampaignRecord {
  let players: SavedCampaignSlot[] = [];
  let carryover: any = null;
  let recap: string[] = [];
  try {
    players = JSON.parse(row.players_json);
  } catch {
    players = [];
  }
  try {
    carryover = JSON.parse(row.carryover_json);
  } catch {
    carryover = null;
  }
  try {
    recap = JSON.parse(row.recap_json);
  } catch {
    recap = [];
  }
  const status =
    row.status === "paused" || row.status === "completed" ? row.status : "active";
  return {
    campaignId: row.campaign_id,
    gameId: row.game_id,
    currentChapter: Number(row.current_chapter || 1),
    totalChapters: Number(row.total_chapters || 3),
    status,
    hostUserId: row.host_user_id || null,
    hostName: row.host_name,
    playerCount: Number(row.player_count || players.length),
    players,
    carryover,
    recap,
    lastRoomCode: row.last_room_code || null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    expiresAt: Number(row.expires_at),
  };
}

export async function upsertCampaign(
  db: D1Database,
  input: {
    campaignId: string;
    gameId: string;
    currentChapter: number;
    totalChapters: number;
    status: "active" | "paused" | "completed";
    hostUserId: string | null;
    hostName: string;
    playerCount: number;
    players: SavedCampaignSlot[];
    carryover: any;
    recap: string[];
    lastRoomCode: string | null;
    nowMs?: number;
  }
): Promise<void> {
  const now = input.nowMs ?? Date.now();
  const expiresAt = now + CAMPAIGN_TTL_MS;
  await db
    .prepare(
      `INSERT INTO story_campaigns (
         campaign_id, game_id, current_chapter, total_chapters, status,
         host_user_id, host_name, player_count, players_json,
         carryover_json, recap_json, last_room_code,
         created_at, updated_at, expires_at
       ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
       ON CONFLICT(campaign_id) DO UPDATE SET
         current_chapter = excluded.current_chapter,
         total_chapters = excluded.total_chapters,
         status = excluded.status,
         host_name = excluded.host_name,
         player_count = excluded.player_count,
         players_json = excluded.players_json,
         carryover_json = excluded.carryover_json,
         recap_json = excluded.recap_json,
         last_room_code = excluded.last_room_code,
         updated_at = excluded.updated_at,
         expires_at = excluded.expires_at`
    )
    .bind(
      normalizeCampaignCode(input.campaignId),
      input.gameId,
      input.currentChapter,
      input.totalChapters,
      input.status,
      input.hostUserId,
      input.hostName.slice(0, 32),
      input.playerCount,
      JSON.stringify(input.players),
      JSON.stringify(input.carryover ?? {}),
      JSON.stringify(input.recap ?? []),
      input.lastRoomCode,
      now,
      now,
      expiresAt
    )
    .run();
}

export async function getCampaign(
  db: D1Database,
  campaignId: string,
  nowMs = Date.now()
): Promise<StoryCampaignRecord | null> {
  const normalized = normalizeCampaignCode(campaignId);
  if (normalized.length !== CAMPAIGN_CODE_LENGTH) return null;
  const row = await db
    .prepare(
      `SELECT campaign_id, game_id, current_chapter, total_chapters, status,
              host_user_id, host_name, player_count, players_json,
              carryover_json, recap_json, last_room_code,
              created_at, updated_at, expires_at
         FROM story_campaigns
        WHERE campaign_id = ?1 AND expires_at >= ?2`
    )
    .bind(normalized, nowMs)
    .first<RawCampaignRow>();
  return row ? parseRow(row) : null;
}

export async function updateCampaignResumeMeta(
  db: D1Database,
  campaignId: string,
  lastRoomCode: string,
  nowMs = Date.now()
): Promise<void> {
  const normalized = normalizeCampaignCode(campaignId);
  await db
    .prepare(
      `UPDATE story_campaigns
          SET status = 'active',
              last_room_code = ?2,
              updated_at = ?3,
              expires_at = ?4
        WHERE campaign_id = ?1`
    )
    .bind(normalized, lastRoomCode, nowMs, nowMs + CAMPAIGN_TTL_MS)
    .run();
}

export async function listHostCampaigns(
  db: D1Database,
  hostUserId: string,
  nowMs = Date.now()
): Promise<
  {
    campaignId: string;
    gameId: string;
    currentChapter: number;
    totalChapters: number;
    status: string;
    hostName: string;
    playerCount: number;
    recap: string[];
    updatedAt: number;
  }[]
> {
  const res = await db
    .prepare(
      `SELECT campaign_id, game_id, current_chapter, total_chapters, status,
              host_name, player_count, recap_json, updated_at
         FROM story_campaigns
        WHERE host_user_id = ?1
          AND status != 'completed'
          AND expires_at >= ?2
        ORDER BY updated_at DESC
        LIMIT 10`
    )
    .bind(hostUserId, nowMs)
    .all<{
      campaign_id: string;
      game_id: string;
      current_chapter: number;
      total_chapters: number;
      status: string;
      host_name: string;
      player_count: number;
      recap_json: string;
      updated_at: number;
    }>();

  return (res.results || []).map((r) => {
    let recap: string[] = [];
    try {
      recap = JSON.parse(r.recap_json);
    } catch {
      recap = [];
    }
    return {
      campaignId: r.campaign_id,
      gameId: r.game_id,
      currentChapter: Number(r.current_chapter || 1),
      totalChapters: Number(r.total_chapters || 3),
      status: r.status,
      hostName: r.host_name,
      playerCount: Number(r.player_count || 0),
      recap,
      updatedAt: Number(r.updated_at),
    };
  });
}
