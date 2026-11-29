/**
 * D1-Datenzugriff fuer Duelle, Gruppen-Quests, Spiel-Punkte (Settlements),
 * Spielraum-Index (fuer Admin-Uebersicht) und System-Statistiken.
 */

import type { DbDuel, DbGroupQuest } from "../types";
import { recalculateSingleUser } from "./users";

export async function getDuels(db: D1Database): Promise<DbDuel[]> {
  const res = await db
    .prepare(
      `SELECT id, creator_id AS "creatorId", opponent_id AS "opponentId", duration, status,
              start_time AS "startTime", end_time AS "endTime",
              creator_points AS "creatorPoints", opponent_points AS "opponentPoints"
         FROM duels`
    )
    .all<DbDuel>();
  return (res.results || []).map((row) => ({
    ...row,
    duration: Number(row.duration),
    creatorPoints: Number(row.creatorPoints ?? 0),
    opponentPoints: Number(row.opponentPoints ?? 0),
    startTime: row.startTime ? new Date(row.startTime).toISOString() : null,
    endTime: row.endTime ? new Date(row.endTime).toISOString() : null,
  }));
}

export async function saveDuel(db: D1Database, duel: DbDuel): Promise<void> {
  await db
    .prepare(
      `INSERT INTO duels (id, creator_id, opponent_id, duration, status, start_time, end_time, creator_points, opponent_points)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
       ON CONFLICT (id) DO UPDATE SET
         creator_id = ?2, opponent_id = ?3, duration = ?4, status = ?5,
         start_time = ?6, end_time = ?7, creator_points = ?8, opponent_points = ?9`
    )
    .bind(
      duel.id,
      duel.creatorId,
      duel.opponentId,
      duel.duration,
      duel.status,
      duel.startTime,
      duel.endTime,
      duel.creatorPoints,
      duel.opponentPoints
    )
    .run();
}

export async function getGroupQuests(db: D1Database): Promise<DbGroupQuest[]> {
  const res = await db
    .prepare(
      `SELECT id, group_id AS "groupId", title, type, target_value AS "targetValue",
              current_value AS "currentValue", status, start_time AS "startTime", end_time AS "endTime"
         FROM group_quests`
    )
    .all<DbGroupQuest>();
  return (res.results || []).map((row) => ({
    ...row,
    targetValue: Number(row.targetValue),
    currentValue: Number(row.currentValue),
    startTime: new Date(row.startTime).toISOString(),
    endTime: new Date(row.endTime).toISOString(),
  }));
}

export async function saveGroupQuest(db: D1Database, quest: DbGroupQuest): Promise<void> {
  await db
    .prepare(
      `INSERT INTO group_quests (id, group_id, title, type, target_value, current_value, status, start_time, end_time)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
       ON CONFLICT (id) DO UPDATE SET
         group_id = ?2, title = ?3, type = ?4, target_value = ?5,
         current_value = ?6, status = ?7, start_time = ?8, end_time = ?9`
    )
    .bind(
      quest.id,
      quest.groupId,
      quest.title,
      quest.type,
      quest.targetValue,
      quest.currentValue,
      quest.status,
      quest.startTime,
      quest.endTime
    )
    .run();
}

export async function getDailyGamePoints(db: D1Database, userId: string): Promise<number> {
  const todayPrefix = `${new Date().toISOString().slice(0, 10)}%`;
  const row = await db
    .prepare(
      `SELECT COALESCE(SUM(points), 0) AS total
         FROM game_settlements
        WHERE user_id = ?1 AND timestamp LIKE ?2`
    )
    .bind(userId, todayPrefix)
    .first<{ total: number }>();
  return row ? Number(row.total) : 0;
}

export async function awardGamePoints(
  db: D1Database,
  roomCode: string,
  userId: string,
  points: number
): Promise<{ awarded: boolean; points: number; reason?: string }> {
  const id = `${roomCode}:${userId}`;
  const amount = Math.max(0, Math.round(points || 0));
  const timestamp = new Date().toISOString();

  // 1. Idempotenz-Vorpruefung
  const existing = await db
    .prepare("SELECT points FROM game_settlements WHERE id = ?1")
    .bind(id)
    .first();
  if (existing) {
    return { awarded: false, points: 0, reason: "already_claimed" };
  }

  // 2. Tageslimit (300 XP pro UTC-Kalendertag)
  const todayPoints = await getDailyGamePoints(db, userId);
  const DAILY_CAP = 300;
  const remainingCap = Math.max(0, DAILY_CAP - todayPoints);

  if (remainingCap <= 0) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO game_settlements (id, user_id, room_code, points, timestamp)
         VALUES (?1, ?2, ?3, 0, ?4)`
      )
      .bind(id, userId, roomCode, timestamp)
      .run();
    return { awarded: false, points: 0, reason: "daily_cap" };
  }

  const effectiveAmount = Math.min(amount, remainingCap);
  const isPartial = effectiveAmount < amount;

  const insertResult = await db
    .prepare(
      `INSERT OR IGNORE INTO game_settlements (id, user_id, room_code, points, timestamp)
       VALUES (?1, ?2, ?3, ?4, ?5)`
    )
    .bind(id, userId, roomCode, effectiveAmount, timestamp)
    .run();

  if ((insertResult.meta?.changes ?? 0) === 0) {
    return { awarded: false, points: 0, reason: "already_claimed" };
  }

  await db
    .prepare("UPDATE users SET game_points = COALESCE(game_points, 0) + ?1 WHERE id = ?2")
    .bind(effectiveAmount, userId)
    .run();

  await recalculateSingleUser(db, userId);

  return {
    awarded: true,
    points: effectiveAmount,
    reason: isPartial ? "daily_cap_partial" : undefined,
  };
}

export interface RoomSummary {
  code: string;
  gameId: string;
  status: string;
  playerCount: number;
  hostName: string;
  createdAt: number;
  lastActivity: number;
  currentChapterIndex: number;
}

const ROOM_TTL_MS = 3 * 60 * 60 * 1000;

export async function upsertRoomIndex(db: D1Database, summary: RoomSummary): Promise<void> {
  await db
    .prepare(
      `INSERT INTO game_rooms_index (code, game_id, status, player_count, host_name, created_at, last_activity, current_chapter_index)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       ON CONFLICT (code) DO UPDATE SET
         game_id = ?2, status = ?3, player_count = ?4, host_name = ?5,
         last_activity = ?7, current_chapter_index = ?8`
    )
    .bind(
      summary.code,
      summary.gameId,
      summary.status,
      summary.playerCount,
      summary.hostName,
      summary.createdAt,
      summary.lastActivity,
      summary.currentChapterIndex
    )
    .run();
}

export async function deleteRoomIndex(db: D1Database, code: string): Promise<boolean> {
  const res = await db
    .prepare("DELETE FROM game_rooms_index WHERE code = ?1")
    .bind(code.toUpperCase())
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function getActiveRoomsSummary(db: D1Database): Promise<RoomSummary[]> {
  const cutoff = Date.now() - ROOM_TTL_MS;
  const res = await db
    .prepare(
      `SELECT code, game_id AS "gameId", status, player_count AS "playerCount",
              host_name AS "hostName", created_at AS "createdAt",
              last_activity AS "lastActivity", current_chapter_index AS "currentChapterIndex"
         FROM game_rooms_index
        WHERE last_activity >= ?1
        ORDER BY last_activity DESC`
    )
    .bind(cutoff)
    .all<RoomSummary>();
  return res.results || [];
}

export interface SystemStats {
  usersCount: number;
  bannedUsersCount: number;
  drinksCount: number;
  logsCount: number;
  totalVolumeMl: number;
  totalAlcoholGrams: number;
  postsCount: number;
  reportsCount: number;
  openReportsCount: number;
  duelsCount: number;
  activeDuelsCount: number;
}

export async function getSystemStats(db: D1Database): Promise<SystemStats> {
  const [uRow, dRow, lRow, pRow, rRow, duelRow] = await Promise.all([
    db
      .prepare(
        "SELECT COUNT(*) AS count, SUM(CASE WHEN banned = 1 THEN 1 ELSE 0 END) AS banned_count FROM users"
      )
      .first<{ count: number; banned_count: number | null }>(),
    db.prepare("SELECT COUNT(*) AS count FROM drinks").first<{ count: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS count,
                COALESCE(SUM(d.volume), 0) AS total_volume,
                COALESCE(SUM(d.volume * (d.abv / 100.0) * 0.789), 0) AS total_alcohol
           FROM drink_logs l
           LEFT JOIN drinks d ON d.id = l.drink_id`
      )
      .first<{ count: number; total_volume: number; total_alcohol: number }>(),
    db.prepare("SELECT COUNT(*) AS count FROM posts").first<{ count: number }>(),
    db
      .prepare(
        "SELECT COUNT(*) AS count, SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_count FROM reports"
      )
      .first<{ count: number; open_count: number | null }>(),
    db
      .prepare(
        "SELECT COUNT(*) AS count, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_count FROM duels"
      )
      .first<{ count: number; active_count: number | null }>(),
  ]);

  return {
    usersCount: Number(uRow?.count ?? 0),
    bannedUsersCount: Number(uRow?.banned_count ?? 0),
    drinksCount: Number(dRow?.count ?? 0),
    logsCount: Number(lRow?.count ?? 0),
    totalVolumeMl: Math.round(Number(lRow?.total_volume ?? 0)),
    totalAlcoholGrams: Math.round(Number(lRow?.total_alcohol ?? 0)),
    postsCount: Number(pRow?.count ?? 0),
    reportsCount: Number(rRow?.count ?? 0),
    openReportsCount: Number(rRow?.open_count ?? 0),
    duelsCount: Number(duelRow?.count ?? 0),
    activeDuelsCount: Number(duelRow?.active_count ?? 0),
  };
}
