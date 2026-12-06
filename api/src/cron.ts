/**
 * Zeitgesteuerte Aufraeum- und Backup-Arbeiten (Cron Triggers):
 * - alle 30 Minuten (`* /30 * * * *`): abgelaufene `rate_hits`, abgelaufene
 *   Reset-Codes und veraltete Eintraege in `game_rooms_index` loeschen.
 * - einmal taeglich (`17 3 * * *`): verwaiste R2-Objekte loeschen (24-Stunden-
 *   Schonfrist, „Referenzen zuerst, dann Bucket listen").
 * - einmal woechentlich (`17 4 * * SUN`): JSON-Export der wichtigsten D1-Tabellen
 *   in den dedizierten PRIVATEN R2-Bucket `BACKUPS` (`trinkduell-backups`,
 *   NIEMALS in den oeffentlichen CDN-Bucket `UPLOADS`!).
 */

import type { Env } from "./types";
import { keyFromPublicUrl } from "./storage.ts";

const ROOM_TTL_MS = 3 * 60 * 60 * 1000;
const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;
const BACKUP_RETENTION_MS = 56 * 24 * 60 * 60 * 1000; // 8 Wochen

export const BACKUP_TABLES = [
  "users",
  "drinks",
  "user_drinks",
  "drink_logs",
  "friendships",
  "groups",
  "events",
  "posts",
  "post_reactions",
  "duels",
  "group_quests",
  "messages",
  "conversation_reads",
  "blocks",
  "reports",
  "game_settlements",
] as const;

export async function cleanupExpiredDbRecords(db: D1Database, nowMs = Date.now()): Promise<void> {
  const nowIso = new Date(nowMs).toISOString();
  const roomCutoff = nowMs - ROOM_TTL_MS;

  await db.batch([
    db.prepare("DELETE FROM rate_hits WHERE expires_at < ?1").bind(nowMs),
    db
      .prepare(
        `UPDATE users
            SET reset_code = NULL,
                reset_code_expires_at = NULL,
                reset_code_attempts = 0
          WHERE reset_code_expires_at IS NOT NULL
            AND reset_code_expires_at < ?1`
      )
      .bind(nowIso),
    db.prepare("DELETE FROM game_rooms_index WHERE last_activity < ?1").bind(roomCutoff),
    db.prepare("DELETE FROM story_campaigns WHERE expires_at < ?1").bind(nowMs),
  ]);
}

/**
 * Loescht verwaiste R2-Objekte (aelter als 24 h und von keinem Nutzer-Avatar
 * oder Beitrag mehr referenziert).
 *
 * Reihenfolge ist Absicht: erst ALLE Referenzen aus D1 einsammeln, dann den
 * Bucket listen — sonst koennte ein gerade verknuepftes Objekt faelschlich als
 * verwaist gelten.
 */
export async function cleanupOrphanedR2Objects(env: Env, nowMs = Date.now()): Promise<number> {
  if (!env.UPLOADS || !env.PUBLIC_CDN_URL) return 0;

  const [userRows, postRows] = await Promise.all([
    env.DB.prepare("SELECT avatar FROM users WHERE avatar IS NOT NULL").all<{ avatar: string }>(),
    env.DB.prepare("SELECT image FROM posts WHERE image IS NOT NULL").all<{ image: string }>(),
  ]);

  const referenced = new Set<string>();
  for (const row of userRows.results || []) {
    const key = keyFromPublicUrl(env, row.avatar);
    if (key) referenced.add(key);
  }
  for (const row of postRows.results || []) {
    const key = keyFromPublicUrl(env, row.image);
    if (key) referenced.add(key);
  }

  const graceCutoff = nowMs - ORPHAN_GRACE_MS;
  const toDelete: string[] = [];

  let cursor: string | undefined;
  do {
    const listed = await env.UPLOADS.list({ cursor, limit: 500 });
    for (const obj of listed.objects) {
      if (referenced.has(obj.key)) continue;
      if (obj.uploaded.getTime() > graceCutoff) continue;
      toDelete.push(obj.key);
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  if (toDelete.length === 0) return 0;

  // R2 delete() akzeptiert bis zu 1000 Keys in einem Aufruf (Subrequest-Limit!).
  let deleted = 0;
  for (let i = 0; i < toDelete.length; i += 1000) {
    const chunk = toDelete.slice(i, i + 1000);
    await env.UPLOADS.delete(chunk);
    deleted += chunk.length;
  }

  console.log(`[Cron] R2-Aufraeumen: ${deleted} verwaiste Objekte entfernt.`);
  return deleted;
}

/**
 * Woechentlicher JSON-Export der wichtigsten D1-Tabellen in den privaten
 * R2-Bucket `env.BACKUPS` (`backups/YYYY-MM-DD.json`).
 *
 * WICHTIG: Schreibt ausschliesslich nach `env.BACKUPS`, niemals in den
 * oeffentlichen CDN-Bucket `env.UPLOADS` (`cdn.trinkduell.com` wuerde sonst
 * alle Keys im Bucket oeffentlich ausliefern).
 */
export async function runWeeklyBackup(
  env: Env,
  nowMs = Date.now()
): Promise<{ written: boolean; key?: string; pruned: number; counts?: Record<string, number> }> {
  if (!env.BACKUPS) {
    console.warn(
      "[Cron] Woechentliches Backup uebersprungen: Binding BACKUPS (privater Bucket trinkduell-backups) nicht konfiguriert."
    );
    return { written: false, pruned: 0 };
  }

  const createdAt = new Date(nowMs).toISOString();
  const dateStamp = createdAt.slice(0, 10);
  const key = `backups/${dateStamp}.json`;

  const statements = BACKUP_TABLES.map((table) => env.DB.prepare(`SELECT * FROM ${table}`));
  const results = await env.DB.batch<Record<string, unknown>>(statements);

  const tables: Record<string, Record<string, unknown>[]> = {};
  const counts: Record<string, number> = {};
  BACKUP_TABLES.forEach((table, idx) => {
    const rows = results[idx]?.results || [];
    tables[table] = rows;
    counts[table] = rows.length;
  });

  const payload = JSON.stringify({
    version: 1,
    createdAt,
    counts,
    tables,
  });

  await env.BACKUPS.put(key, payload, {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });

  // Backups aelter als 8 Wochen automatisch bereinigen
  const cutoff = nowMs - BACKUP_RETENTION_MS;
  const expired: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.BACKUPS.list({ prefix: "backups/", cursor, limit: 500 });
    for (const obj of page.objects) {
      if (obj.key === key) continue;
      if (obj.uploaded.getTime() < cutoff) {
        expired.push(obj.key);
      }
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  let pruned = 0;
  for (let i = 0; i < expired.length; i += 1000) {
    const chunk = expired.slice(i, i + 1000);
    await env.BACKUPS.delete(chunk);
    pruned += chunk.length;
  }

  console.log(
    `[Cron] Woechentliches D1-Backup geschrieben: ${key} (${payload.length} Bytes, ${pruned} alte Backups bereinigt).`
  );
  return { written: true, key, pruned, counts };
}

export async function handleScheduled(
  controller: ScheduledController,
  env: Env
): Promise<void> {
  const now = Date.now();
  await cleanupExpiredDbRecords(env.DB, now);

  // Taeglicher Cron ("17 3 * * *") raeumt zusaetzlich verwaiste R2-Objekte auf.
  if (controller.cron === "17 3 * * *") {
    await cleanupOrphanedR2Objects(env, now);
  }

  // Woechentlicher Cron ("17 4 * * SUN", sonntags 04:17 UTC) erstellt JSON-Backup.
  if (controller.cron === "17 4 * * SUN") {
    await runWeeklyBackup(env, now);
  }
}
