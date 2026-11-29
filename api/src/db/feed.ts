/**
 * D1-Datenzugriff fuer Beitraege (Posts) und Feed-Reaktionen.
 */

import type { DbPost, FeedReactions } from "../types";
import { randomHex } from "../validation";

function mapPostRow(row: DbPost): DbPost {
  return {
    id: row.id,
    userId: row.userId,
    text: row.text,
    contextType: row.contextType,
    contextId: row.contextId,
    timestamp: new Date(row.timestamp).toISOString(),
    image: row.image || null,
  };
}

export async function getPosts(db: D1Database): Promise<DbPost[]> {
  const res = await db
    .prepare(
      'SELECT id, user_id AS "userId", text, context_type AS "contextType", context_id AS "contextId", timestamp, image FROM posts'
    )
    .all<DbPost>();
  return (res.results || []).map(mapPostRow);
}

export async function getFriendFeedPosts(
  db: D1Database,
  authorIds: Iterable<string>,
  options: { limit?: number; before?: string | null } = {}
): Promise<DbPost[]> {
  const ids = Array.from(authorIds || []);
  const limit = options.limit ?? 50;
  const before = options.before ?? null;

  if (ids.length === 0) {
    const res = await db
      .prepare(
        `SELECT id, user_id AS "userId", text, context_type AS "contextType", context_id AS "contextId", timestamp, image
           FROM posts
          WHERE user_id = 'system'
            AND (?1 IS NULL OR timestamp < ?1)
          ORDER BY timestamp DESC
          LIMIT ?2`
      )
      .bind(before, limit)
      .all<DbPost>();
    return (res.results || []).map(mapPostRow);
  }

  const placeholders = ids.map((_, i) => `?${i + 1}`).join(", ");
  const beforeIdx = ids.length + 1;
  const limitIdx = ids.length + 2;

  const res = await db
    .prepare(
      `SELECT id, user_id AS "userId", text, context_type AS "contextType", context_id AS "contextId", timestamp, image
         FROM posts
        WHERE (user_id = 'system' OR (user_id IN (${placeholders}) AND context_type <> 'group'))
          AND (?${beforeIdx} IS NULL OR timestamp < ?${beforeIdx})
        ORDER BY timestamp DESC
        LIMIT ?${limitIdx}`
    )
    .bind(...ids, before, limit)
    .all<DbPost>();
  return (res.results || []).map(mapPostRow);
}

export async function getGroupFeedPosts(
  db: D1Database,
  groupIds: Iterable<string>,
  options: { limit?: number; before?: string | null } = {}
): Promise<DbPost[]> {
  const ids = Array.from(groupIds || []);
  if (ids.length === 0) return [];
  const limit = options.limit ?? 50;
  const before = options.before ?? null;

  const placeholders = ids.map((_, i) => `?${i + 1}`).join(", ");
  const beforeIdx = ids.length + 1;
  const limitIdx = ids.length + 2;

  const res = await db
    .prepare(
      `SELECT id, user_id AS "userId", text, context_type AS "contextType", context_id AS "contextId", timestamp, image
         FROM posts
        WHERE context_type = 'group' AND context_id IN (${placeholders})
          AND (?${beforeIdx} IS NULL OR timestamp < ?${beforeIdx})
        ORDER BY timestamp DESC
        LIMIT ?${limitIdx}`
    )
    .bind(...ids, before, limit)
    .all<DbPost>();
  return (res.results || []).map(mapPostRow);
}

export async function savePost(db: D1Database, post: DbPost): Promise<void> {
  await db
    .prepare(
      `INSERT INTO posts (id, user_id, text, context_type, context_id, timestamp, image)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    )
    .bind(
      post.id,
      post.userId,
      post.text,
      post.contextType,
      post.contextId,
      post.timestamp,
      post.image || null
    )
    .run();
}

export async function deletePost(db: D1Database, postId: string): Promise<void> {
  await db.prepare("DELETE FROM posts WHERE id = ?1").bind(postId).run();
}

export async function adminDeletePost(
  db: D1Database,
  postId: string
): Promise<{ image: string | null; userId: string } | null> {
  const post = await db
    .prepare('SELECT image, user_id AS "userId" FROM posts WHERE id = ?1')
    .bind(postId)
    .first<{ image: string | null; userId: string }>();
  if (!post) return null;
  await db.prepare("DELETE FROM posts WHERE id = ?1").bind(postId).run();
  return post;
}

export async function getFeedReactionsFor(
  db: D1Database,
  targetIds: string[]
): Promise<Record<string, FeedReactions>> {
  const reactions: Record<string, FeedReactions> = {};
  if (targetIds.length === 0) return reactions;

  const placeholders = targetIds.map((_, i) => `?${i + 1}`).join(", ");
  const res = await db
    .prepare(
      `SELECT target_id AS "targetId", user_id AS "userId", emoji
         FROM feed_reactions
        WHERE target_id IN (${placeholders})`
    )
    .bind(...targetIds)
    .all<{ targetId: string; userId: string; emoji: keyof FeedReactions }>();

  for (const row of res.results || []) {
    if (!reactions[row.targetId]) {
      reactions[row.targetId] = { cheers: [], fire: [], water: [] };
    }
    if (reactions[row.targetId][row.emoji]) {
      reactions[row.targetId][row.emoji].push(row.userId);
    }
  }
  return reactions;
}

export async function toggleFeedReaction(
  db: D1Database,
  targetId: string,
  userId: string,
  emoji: keyof FeedReactions
): Promise<FeedReactions> {
  const existing = await db
    .prepare("SELECT id FROM feed_reactions WHERE target_id = ?1 AND user_id = ?2 AND emoji = ?3")
    .bind(targetId, userId, emoji)
    .first<{ id: string }>();

  if (existing) {
    await db
      .prepare("DELETE FROM feed_reactions WHERE target_id = ?1 AND user_id = ?2 AND emoji = ?3")
      .bind(targetId, userId, emoji)
      .run();
  } else {
    const id = `react-${Date.now()}-${randomHex(4)}`;
    await db
      .prepare(
        "INSERT OR IGNORE INTO feed_reactions (id, target_id, user_id, emoji, timestamp) VALUES (?1, ?2, ?3, ?4, ?5)"
      )
      .bind(id, targetId, userId, emoji, new Date().toISOString())
      .run();
  }

  const all = await db
    .prepare('SELECT emoji, user_id AS "userId" FROM feed_reactions WHERE target_id = ?1')
    .bind(targetId)
    .all<{ emoji: keyof FeedReactions; userId: string }>();

  const result: FeedReactions = { cheers: [], fire: [], water: [] };
  for (const row of all.results || []) {
    if (result[row.emoji]) result[row.emoji].push(row.userId);
  }
  return result;
}
