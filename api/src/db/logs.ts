/**
 * D1-Datenzugriff fuer drink_logs, Ranglisten-Aggregation und Karten-Koordinaten.
 */

import type { DbLog } from "../types";
import { recalculateSingleUser } from "./users";

interface RawLogRow {
  id: string;
  userId: string;
  drinkId: string;
  timestamp: string;
  latitude: number | null;
  longitude: number | null;
}

function mapLogRow(row: RawLogRow): DbLog {
  return {
    id: row.id,
    userId: row.userId,
    drinkId: row.drinkId,
    timestamp: new Date(row.timestamp).toISOString(),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
  };
}

export async function getLogs(db: D1Database): Promise<DbLog[]> {
  const res = await db
    .prepare(
      'SELECT id, user_id AS "userId", drink_id AS "drinkId", timestamp, latitude, longitude FROM drink_logs'
    )
    .all<RawLogRow>();
  return (res.results || []).map(mapLogRow);
}

export async function getLogById(db: D1Database, logId: string): Promise<DbLog | null> {
  const row = await db
    .prepare(
      'SELECT id, user_id AS "userId", drink_id AS "drinkId", timestamp, latitude, longitude FROM drink_logs WHERE id = ?1'
    )
    .bind(logId)
    .first<RawLogRow>();
  return row ? mapLogRow(row) : null;
}

export async function hasForeignLogsForDrink(
  db: D1Database,
  drinkId: string,
  ownerUserId: string
): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS found FROM drink_logs WHERE drink_id = ?1 AND user_id <> ?2 LIMIT 1")
    .bind(drinkId, ownerUserId)
    .first();
  return Boolean(row);
}

export async function getLogsForUser(
  db: D1Database,
  userId: string,
  options: { limit?: number } = {}
): Promise<DbLog[]> {
  if (!userId) return [];
  const limit = options.limit ?? 500;
  const res = await db
    .prepare(
      `SELECT id, user_id AS "userId", drink_id AS "drinkId", timestamp, latitude, longitude
         FROM drink_logs
        WHERE user_id = ?1
        ORDER BY timestamp DESC
        LIMIT ?2`
    )
    .bind(userId, limit)
    .all<RawLogRow>();
  return (res.results || []).map(mapLogRow);
}

export async function getLogsForUsers(
  db: D1Database,
  userIds: Iterable<string>,
  options: { limit?: number; before?: string | null } = {}
): Promise<DbLog[]> {
  const ids = Array.from(userIds || []);
  if (ids.length === 0) return [];
  const limit = options.limit ?? 50;
  const before = options.before ?? null;

  const placeholders = ids.map((_, i) => `?${i + 1}`).join(", ");
  const beforeIdx = ids.length + 1;
  const limitIdx = ids.length + 2;

  const res = await db
    .prepare(
      `SELECT id, user_id AS "userId", drink_id AS "drinkId", timestamp, latitude, longitude
         FROM drink_logs
        WHERE user_id IN (${placeholders})
          AND (?${beforeIdx} IS NULL OR timestamp < ?${beforeIdx})
        ORDER BY timestamp DESC
        LIMIT ?${limitIdx}`
    )
    .bind(...ids, before, limit)
    .all<RawLogRow>();
  return (res.results || []).map(mapLogRow);
}

export async function saveLog(db: D1Database, log: DbLog): Promise<void> {
  await db
    .prepare(
      `INSERT INTO drink_logs (id, user_id, drink_id, timestamp, latitude, longitude)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
    )
    .bind(
      log.id,
      log.userId,
      log.drinkId,
      log.timestamp,
      log.latitude !== undefined ? log.latitude : null,
      log.longitude !== undefined ? log.longitude : null
    )
    .run();
  await recalculateSingleUser(db, log.userId);
}

export async function deleteLog(db: D1Database, logId: string): Promise<void> {
  const existing = await db
    .prepare('SELECT user_id AS "userId" FROM drink_logs WHERE id = ?1')
    .bind(logId)
    .first<{ userId: string }>();
  if (!existing) return;

  await db.prepare("DELETE FROM drink_logs WHERE id = ?1").bind(logId).run();
  await recalculateSingleUser(db, existing.userId);
}

export interface UserPeriodStats {
  count: number;
  alcoholGrams: number;
  volume: number;
  calories: number;
  categoryTally: Record<string, number>;
}

export async function getDrinkStatsPerUser(
  db: D1Database,
  options: { since?: string | null; until?: string | null } = {}
): Promise<Record<string, UserPeriodStats>> {
  const since = options.since ?? null;
  const until = options.until ?? null;

  const emptyStats = (): UserPeriodStats => ({
    count: 0,
    alcoholGrams: 0,
    volume: 0,
    calories: 0,
    categoryTally: {
      Bier: 0,
      Wein: 0,
      Sekt: 0,
      Schnaps: 0,
      "Mischgetränk": 0,
      Alkoholfrei: 0,
    },
  });

  const res = await db
    .prepare(
      `SELECT l.user_id AS "userId",
              d.category AS category,
              COUNT(*) AS count,
              COALESCE(SUM(d.volume), 0) AS volume,
              COALESCE(SUM(d.calories), 0) AS calories,
              COALESCE(SUM(d.volume * (d.abv / 100.0) * 0.789), 0) AS "alcoholGrams"
         FROM drink_logs l
         JOIN drinks d ON d.id = l.drink_id
        WHERE (?1 IS NULL OR l.timestamp >= ?1)
          AND (?2 IS NULL OR l.timestamp < ?2)
        GROUP BY l.user_id, d.category`
    )
    .bind(since, until)
    .all<{
      userId: string;
      category: string;
      count: number;
      volume: number;
      calories: number;
      alcoholGrams: number;
    }>();

  const perUser = new Map<string, UserPeriodStats>();
  for (const row of res.results || []) {
    let entry = perUser.get(row.userId);
    if (!entry) {
      entry = emptyStats();
      perUser.set(row.userId, entry);
    }
    const count = Number(row.count);
    entry.count += count;
    entry.volume += Number(row.volume);
    entry.calories += Number(row.calories);
    entry.alcoholGrams += Number(row.alcoholGrams);
    if (row.category in entry.categoryTally) {
      entry.categoryTally[row.category] += count;
    }
  }

  const out: Record<string, UserPeriodStats> = {};
  for (const [userId, stats] of perUser) {
    out[userId] = { ...stats, alcoholGrams: Number(stats.alcoholGrams.toFixed(2)) };
  }
  return out;
}

export interface MapEntry {
  id: string;
  userId: string;
  username: string;
  avatar: string | null;
  drinkName: string;
  latitude: number;
  longitude: number;
  timestamp: string;
}

export async function getMapCoordinates(db: D1Database): Promise<MapEntry[]> {
  const res = await db
    .prepare(
      `SELECT dl.id, dl.user_id AS "userId", u.name AS "username", u.avatar,
              d.name AS "drinkName", dl.latitude, dl.longitude, dl.timestamp
         FROM drink_logs dl
         JOIN users u ON dl.user_id = u.id
         JOIN drinks d ON dl.drink_id = d.id
        WHERE dl.latitude IS NOT NULL AND dl.longitude IS NOT NULL
        ORDER BY dl.timestamp DESC
        LIMIT 100`
    )
    .all<MapEntry>();
  return (res.results || []).map((row) => ({
    ...row,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    timestamp: new Date(row.timestamp).toISOString(),
  }));
}
