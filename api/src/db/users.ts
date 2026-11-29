/**
 * D1-Datenzugriff fuer Nutzer, Passwort-Resets, Push-Tokens und Kontoloeschung.
 */

import type { Achievement, DbUser } from "../types";
import { getDrinks } from "./drinks";
import { getGroups } from "./social";
import { getLogs, getLogsForUser } from "./logs";
import { recalculateUserStats } from "./stats";

interface RawUserRow {
  id: string;
  name: string;
  avatar: string | null;
  title: string | null;
  rank: string | null;
  points: number;
  alcohol_grams: number;
  achievements: string;
  email: string;
  password: string;
  selected_title: string | null;
  level: number | null;
  active_quest: string | null;
  banned: number;
  game_points: number;
  session_valid_after: string | null;
}

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function mapUserRow(row: RawUserRow): DbUser {
  return {
    id: row.id,
    name: row.name,
    avatar: row.avatar ?? null,
    title: row.title ?? null,
    rank: row.rank ?? null,
    points: Number(row.points ?? 0),
    alcoholGrams: Number(row.alcohol_grams ?? 0),
    achievements: parseJsonArray<Achievement>(row.achievements),
    email: row.email,
    password: row.password,
    selected_title: row.selected_title ?? null,
    level: row.level !== undefined && row.level !== null ? Number(row.level) : 1,
    active_quest: row.active_quest || null,
    banned: Boolean(row.banned),
    gamePoints: Number(row.game_points ?? 0),
    sessionValidAfter: row.session_valid_after
      ? new Date(row.session_valid_after).toISOString()
      : null,
  };
}

export async function getUsers(db: D1Database): Promise<DbUser[]> {
  const res = await db.prepare("SELECT * FROM users").all<RawUserRow>();
  return (res.results || []).map(mapUserRow);
}

/**
 * Ein einzelner Nutzer ohne Passwort-Hash (identisch zu server/db.js).
 */
export async function getUserById(db: D1Database, userId: string): Promise<DbUser | null> {
  if (!userId) return null;
  const row = await db
    .prepare("SELECT * FROM users WHERE id = ?1")
    .bind(userId)
    .first<RawUserRow>();
  if (!row) return null;
  const { password: _pw, ...rest } = mapUserRow(row);
  return rest;
}

export async function getUserForLogin(db: D1Database, emailOrUsername: string): Promise<DbUser | null> {
  const needle = emailOrUsername.trim().toLowerCase();
  if (!needle) return null;
  const row = await db
    .prepare("SELECT * FROM users WHERE lower(email) = ?1 OR lower(name) = ?1 LIMIT 1")
    .bind(needle)
    .first<RawUserRow>();
  return row ? mapUserRow(row) : null;
}

export async function getUserByEmail(db: D1Database, email: string): Promise<DbUser | null> {
  const needle = email.trim().toLowerCase();
  if (!needle) return null;
  const row = await db
    .prepare("SELECT * FROM users WHERE lower(email) = ?1 LIMIT 1")
    .bind(needle)
    .first<RawUserRow>();
  return row ? mapUserRow(row) : null;
}

export async function isUsernameTaken(
  db: D1Database,
  name: string,
  exceptUserId: string | null = null
): Promise<boolean> {
  const needle = String(name || "").trim().toLowerCase();
  if (!needle) return false;
  const row = exceptUserId
    ? await db
        .prepare("SELECT 1 AS found FROM users WHERE lower(name) = ?1 AND id <> ?2 LIMIT 1")
        .bind(needle, exceptUserId)
        .first()
    : await db
        .prepare("SELECT 1 AS found FROM users WHERE lower(name) = ?1 LIMIT 1")
        .bind(needle)
        .first();
  return Boolean(row);
}

export async function getPasswordHash(db: D1Database, userId: string): Promise<string | null> {
  if (!userId) return null;
  const row = await db
    .prepare("SELECT password FROM users WHERE id = ?1")
    .bind(userId)
    .first<{ password: string }>();
  return row ? row.password : null;
}

export async function updatePasswordHashOnly(
  db: D1Database,
  userId: string,
  hashedPassword: string
): Promise<void> {
  await db
    .prepare("UPDATE users SET password = ?1 WHERE id = ?2")
    .bind(hashedPassword, userId)
    .run();
}

export async function saveUser(db: D1Database, user: DbUser): Promise<void> {
  // SQLite prueft NOT NULL auf `password` VOR `ON CONFLICT DO UPDATE`.
  // Nutzerobjekte aus `getUserById()` tragen bewusst keinen Passwort-Hash,
  // daher laufen reine Profil-/Stat-Updates ueber ein explizites UPDATE.
  if (!user.password) {
    await db
      .prepare(
        `UPDATE users
            SET name = ?1,
                avatar = ?2,
                title = ?3,
                rank = ?4,
                points = ?5,
                alcohol_grams = ?6,
                achievements = ?7,
                email = ?8,
                selected_title = ?9,
                level = ?10,
                active_quest = ?11,
                banned = ?12
          WHERE id = ?13`
      )
      .bind(
        user.name,
        user.avatar ?? null,
        user.title ?? null,
        user.rank ?? null,
        user.points ?? 0,
        user.alcoholGrams ?? 0,
        JSON.stringify(user.achievements || []),
        user.email,
        user.selected_title ?? null,
        user.level || 1,
        user.active_quest || null,
        user.banned ? 1 : 0,
        user.id
      )
      .run();
    return;
  }

  await db
    .prepare(
      `INSERT INTO users (id, name, avatar, title, rank, points, alcohol_grams, achievements, email, password, selected_title, level, active_quest, banned)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
       ON CONFLICT (id) DO UPDATE SET
         name = ?2,
         avatar = ?3,
         title = ?4,
         rank = ?5,
         points = ?6,
         alcohol_grams = ?7,
         achievements = ?8,
         email = ?9,
         password = ?10,
         selected_title = ?11,
         level = ?12,
         active_quest = ?13,
         banned = ?14`
    )
    .bind(
      user.id,
      user.name,
      user.avatar ?? null,
      user.title ?? null,
      user.rank ?? null,
      user.points ?? 0,
      user.alcoholGrams ?? 0,
      JSON.stringify(user.achievements || []),
      user.email,
      user.password,
      user.selected_title ?? null,
      user.level || 1,
      user.active_quest || null,
      user.banned ? 1 : 0
    )
    .run();
}

export async function setUserBanned(db: D1Database, userId: string, banned: boolean): Promise<void> {
  await db
    .prepare("UPDATE users SET banned = ?1 WHERE id = ?2")
    .bind(banned ? 1 : 0, userId)
    .run();
}

export async function resetUserStats(db: D1Database, userId: string): Promise<void> {
  await db.batch([
    db
      .prepare(
        "UPDATE users SET points = 0, alcohol_grams = 0, level = 1, rank = 'Neuling', title = 'Neuling', selected_title = 'Neuling', achievements = '[]' WHERE id = ?1"
      )
      .bind(userId),
    db.prepare("DELETE FROM drink_logs WHERE user_id = ?1").bind(userId),
  ]);
}

export async function cleanUserProfile(
  db: D1Database,
  userId: string,
  resetName?: string
): Promise<void> {
  if (resetName) {
    await db
      .prepare("UPDATE users SET name = ?1, avatar = NULL WHERE id = ?2")
      .bind(resetName, userId)
      .run();
  } else {
    await db.prepare("UPDATE users SET avatar = NULL WHERE id = ?1").bind(userId).run();
  }
}

export async function deleteUser(db: D1Database, userId: string): Promise<void> {
  const userRow = await db
    .prepare("SELECT name FROM users WHERE id = ?1")
    .bind(userId)
    .first<{ name: string }>();
  if (!userRow) return;

  const username = userRow.name;
  const [groups, events] = await Promise.all([
    getGroups(db),
    db
      .prepare("SELECT id, creator_id, member_ids FROM events")
      .all<{ id: string; creator_id: string; member_ids: string }>(),
  ]);

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        "DELETE FROM friendships WHERE lower(sender_username) = lower(?1) OR lower(receiver_username) = lower(?1)"
      )
      .bind(username),
    // posts hat bewusst keinen FK auf users(id) (wegen user_id = 'system').
    db.prepare("DELETE FROM posts WHERE user_id = ?1").bind(userId),
  ];

  for (const g of groups) {
    if (g.adminId === userId) continue;
    const memberIds = g.memberIds.filter((id) => id !== userId);
    const pendingUserIds = g.pendingUserIds.filter((id) => id !== userId);
    if (
      memberIds.length !== g.memberIds.length ||
      pendingUserIds.length !== g.pendingUserIds.length
    ) {
      statements.push(
        db
          .prepare("UPDATE groups SET member_ids = ?1, pending_user_ids = ?2 WHERE id = ?3")
          .bind(JSON.stringify(memberIds), JSON.stringify(pendingUserIds), g.id)
      );
    }
  }

  for (const e of events.results || []) {
    if (e.creator_id === userId) continue;
    const memberIds = parseJsonArray<string>(e.member_ids).filter((id) => id !== userId);
    statements.push(
      db
        .prepare("UPDATE events SET member_ids = ?1 WHERE id = ?2")
        .bind(JSON.stringify(memberIds), e.id)
    );
  }

  statements.push(db.prepare("DELETE FROM users WHERE id = ?1").bind(userId));
  await db.batch(statements);
}

export async function setPasswordResetCode(
  db: D1Database,
  userId: string,
  code: string,
  expiresAt: string
): Promise<void> {
  await db
    .prepare(
      "UPDATE users SET reset_code = ?1, reset_code_expires_at = ?2, reset_code_attempts = 0 WHERE id = ?3"
    )
    .bind(code, expiresAt, userId)
    .run();
}

export async function verifyPasswordResetCode(
  db: D1Database,
  userId: string,
  code: string
): Promise<{ valid: boolean; reason?: "no_code" | "expired" | "too_many_attempts" | "wrong_code" }> {
  const MAX_RESET_ATTEMPTS = 5;
  const row = await db
    .prepare(
      "SELECT reset_code, reset_code_expires_at, reset_code_attempts FROM users WHERE id = ?1"
    )
    .bind(userId)
    .first<{
      reset_code: string | null;
      reset_code_expires_at: string | null;
      reset_code_attempts: number | null;
    }>();

  if (!row || !row.reset_code) return { valid: false, reason: "no_code" };
  if (!row.reset_code_expires_at || new Date(row.reset_code_expires_at).getTime() < Date.now()) {
    return { valid: false, reason: "expired" };
  }
  if ((row.reset_code_attempts || 0) >= MAX_RESET_ATTEMPTS) {
    await db
      .prepare("UPDATE users SET reset_code = NULL, reset_code_expires_at = NULL WHERE id = ?1")
      .bind(userId)
      .run();
    return { valid: false, reason: "too_many_attempts" };
  }
  if (row.reset_code !== code) {
    await db
      .prepare(
        "UPDATE users SET reset_code_attempts = COALESCE(reset_code_attempts, 0) + 1 WHERE id = ?1"
      )
      .bind(userId)
      .run();
    return { valid: false, reason: "wrong_code" };
  }
  return { valid: true };
}

export async function setPasswordAndClearResetCode(
  db: D1Database,
  userId: string,
  hashedPassword: string
): Promise<void> {
  const validAfter = new Date().toISOString();
  await db
    .prepare(
      `UPDATE users
          SET password = ?1,
              reset_code = NULL,
              reset_code_expires_at = NULL,
              reset_code_attempts = 0,
              session_valid_after = ?2
        WHERE id = ?3`
    )
    .bind(hashedPassword, validAfter, userId)
    .run();
}

export async function setPushToken(
  db: D1Database,
  userId: string,
  token: string | null
): Promise<void> {
  await db
    .prepare("UPDATE users SET push_token = ?1 WHERE id = ?2")
    .bind(token, userId)
    .run();
}

export async function getPushToken(db: D1Database, userId: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT push_token FROM users WHERE id = ?1")
    .bind(userId)
    .first<{ push_token: string | null }>();
  return row?.push_token || null;
}

export async function getPushTokensForUsers(
  db: D1Database,
  userIds: string[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (userIds.length === 0) return map;
  const placeholders = userIds.map((_, i) => `?${i + 1}`).join(", ");
  const res = await db
    .prepare(`SELECT id, push_token FROM users WHERE id IN (${placeholders}) AND push_token IS NOT NULL`)
    .bind(...userIds)
    .all<{ id: string; push_token: string }>();
  for (const row of res.results || []) {
    if (row.push_token) map.set(row.id, row.push_token);
  }
  return map;
}

/**
 * Username-Suche (case-insensitiv inkl. Umlaute ueber JS-Fallback auf ASCII-LIKE).
 * SQLite's eingebautes `lower()` behandelt nur ASCII; fuer Umlaute wie Ae/Oe/Ue
 * laden wir die Treffer sauber mit JS-Filterung, da die Tabelle fuer Beta-Groessen
 * klein ist, und nutzen `lower()` nur als Vorfilter wenn rein ASCII.
 */
export async function searchUsers(db: D1Database, query: string): Promise<DbUser[]> {
  const q = (query || "").trim().toLowerCase();
  if (!q) return [];

  // Reines ASCII: direkt per SQLite LIKE, ansonsten alle Nutzer kurz in JS filtern
  // (damit "müller" auch "MÜLLER" findet).
  const isAscii = /^[\x00-\x7f]+$/.test(q);
  if (isAscii) {
    const escaped = q.replace(/[\\%_]/g, "\\$&");
    const res = await db
      .prepare("SELECT * FROM users WHERE lower(name) LIKE ?1 ESCAPE '\\' LIMIT 20")
      .bind(`%${escaped}%`)
      .all<RawUserRow>();
    return (res.results || []).map(mapUserRow);
  }

  const all = await getUsers(db);
  return all.filter((u) => u.name.toLowerCase().includes(q)).slice(0, 20);
}

/**
 * Berechnet Stats fuer EINEN Nutzer neu (liest nur dessen Logs statt der
 * gesamten Tabelle).
 */
export async function recalculateSingleUser(db: D1Database, userId: string): Promise<void> {
  const [user, userLogs, allDrinks, allGroups] = await Promise.all([
    getUserById(db, userId),
    getLogsForUser(db, userId, { limit: 100_000 }),
    getDrinks(db),
    getGroups(db),
  ]);
  if (!user) return;
  const drinksById = new Map(allDrinks.map((d) => [d.id, d]));
  const updated = await recalculateUserStats(db, user, userLogs, drinksById, allGroups);
  await saveUser(db, updated);
}

export async function recalculateAllUsers(db: D1Database): Promise<void> {
  const [allLogs, allDrinks, allGroups, users] = await Promise.all([
    getLogs(db),
    getDrinks(db),
    getGroups(db),
    getUsers(db),
  ]);
  const drinksById = new Map(allDrinks.map((d) => [d.id, d]));
  const logsByUser = new Map<string, typeof allLogs>();
  for (const log of allLogs) {
    const list = logsByUser.get(log.userId) || [];
    list.push(log);
    logsByUser.set(log.userId, list);
  }
  for (const u of users) {
    const updated = await recalculateUserStats(
      db,
      u,
      logsByUser.get(u.id) || [],
      drinksById,
      allGroups
    );
    await saveUser(db, updated);
  }
}
