/**
 * D1-Datenzugriff fuer Direkt- und Gruppenchat sowie Ungelesen-Staende.
 */

import type { DbMessage } from "../types";

export const MESSAGE_PAGE_SIZE = 100;

function mapMessageRow(row: DbMessage): DbMessage {
  return {
    id: row.id,
    sender_id: row.sender_id,
    sender_name: row.sender_name,
    sender_avatar: row.sender_avatar ?? null,
    receiver_id: row.receiver_id,
    group_id: row.group_id,
    content: row.content,
    timestamp: new Date(row.timestamp).toISOString(),
  };
}

export async function getDirectMessages(
  db: D1Database,
  user1Id: string,
  user2Id: string,
  options: { limit?: number; before?: string | null } = {}
): Promise<DbMessage[]> {
  const limit = options.limit ?? MESSAGE_PAGE_SIZE;
  const before = options.before ?? null;

  const res = await db
    .prepare(
      `SELECT m.id, m.sender_id, m.receiver_id, m.group_id, m.content, m.timestamp,
              u.name AS sender_name, u.avatar AS sender_avatar
         FROM messages m
         JOIN users u ON m.sender_id = u.id
        WHERE ((m.sender_id = ?1 AND m.receiver_id = ?2) OR (m.sender_id = ?2 AND m.receiver_id = ?1))
          AND (?3 IS NULL OR m.timestamp < ?3)
        ORDER BY m.timestamp DESC
        LIMIT ?4`
    )
    .bind(user1Id, user2Id, before, limit)
    .all<DbMessage>();

  return (res.results || []).map(mapMessageRow).reverse();
}

export async function getGroupMessages(
  db: D1Database,
  groupId: string,
  options: { limit?: number; before?: string | null } = {}
): Promise<DbMessage[]> {
  const limit = options.limit ?? MESSAGE_PAGE_SIZE;
  const before = options.before ?? null;

  const res = await db
    .prepare(
      `SELECT m.id, m.sender_id, m.receiver_id, m.group_id, m.content, m.timestamp,
              u.name AS sender_name, u.avatar AS sender_avatar
         FROM messages m
         JOIN users u ON m.sender_id = u.id
        WHERE m.group_id = ?1
          AND (?2 IS NULL OR m.timestamp < ?2)
        ORDER BY m.timestamp DESC
        LIMIT ?3`
    )
    .bind(groupId, before, limit)
    .all<DbMessage>();

  return (res.results || []).map(mapMessageRow).reverse();
}

export async function saveMessage(db: D1Database, msg: DbMessage): Promise<void> {
  await db
    .prepare(
      `INSERT INTO messages (id, sender_id, receiver_id, group_id, content, timestamp)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
    )
    .bind(
      msg.id,
      msg.sender_id,
      msg.receiver_id || null,
      msg.group_id || null,
      msg.content,
      msg.timestamp
    )
    .run();
}

export async function getConversationReads(
  db: D1Database,
  userId: string
): Promise<Record<string, string>> {
  const res = await db
    .prepare("SELECT conversation_key, last_read_at FROM conversation_reads WHERE user_id = ?1")
    .bind(userId)
    .all<{ conversation_key: string; last_read_at: string }>();
  const map: Record<string, string> = {};
  for (const row of res.results || []) {
    map[row.conversation_key] = new Date(row.last_read_at).toISOString();
  }
  return map;
}

/**
 * Nie zurueckdatieren: ISO-8601-UTC-Strings sind lexikographisch sortierbar,
 * daher entspricht SQLite's `MAX(a, b)` genau Postgres' `GREATEST(a, b)`.
 */
export async function setConversationRead(
  db: D1Database,
  userId: string,
  conversationKey: string,
  lastReadAt: string
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO conversation_reads (user_id, conversation_key, last_read_at)
       VALUES (?1, ?2, ?3)
       ON CONFLICT (user_id, conversation_key) DO UPDATE
         SET last_read_at = MAX(conversation_reads.last_read_at, ?3)`
    )
    .bind(userId, conversationKey, lastReadAt)
    .run();
}

export interface UnreadMessageRow {
  sender_id: string;
  receiver_id: string | null;
  group_id: string | null;
  timestamp: string;
}

export async function getMessagesForUnread(
  db: D1Database,
  userId: string,
  groupIds: string[]
): Promise<UnreadMessageRow[]> {
  if (groupIds.length === 0) {
    const res = await db
      .prepare("SELECT sender_id, receiver_id, group_id, timestamp FROM messages WHERE receiver_id = ?1")
      .bind(userId)
      .all<UnreadMessageRow>();
    return (res.results || []).map((r) => ({
      ...r,
      timestamp: new Date(r.timestamp).toISOString(),
    }));
  }

  const placeholders = groupIds.map((_, i) => `?${i + 2}`).join(", ");
  const res = await db
    .prepare(
      `SELECT sender_id, receiver_id, group_id, timestamp
         FROM messages
        WHERE receiver_id = ?1
           OR (group_id IN (${placeholders}) AND sender_id <> ?1)`
    )
    .bind(userId, ...groupIds)
    .all<UnreadMessageRow>();

  return (res.results || []).map((r) => ({
    ...r,
    timestamp: new Date(r.timestamp).toISOString(),
  }));
}
