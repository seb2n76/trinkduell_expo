/**
 * Zeitgesteuerte Aufraeumarbeiten (Cron Triggers):
 * - alle 30 Minuten (`* /30 * * * *`): abgelaufene `rate_hits`, abgelaufene
 *   Reset-Codes und veraltete Eintraege in `game_rooms_index` loeschen.
 * - einmal taeglich (`17 3 * * *`): verwaiste R2-Objekte loeschen (Logik aus
 *   `server/cleanup-r2.js` mit 24-Stunden-Schonfrist und „Referenzen zuerst,
 *   dann Bucket listen").
 */

import type { Env } from "./types";
import { keyFromPublicUrl } from "./storage";

const ROOM_TTL_MS = 3 * 60 * 60 * 1000;
const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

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
  ]);
}

/**
 * Loescht verwaiste R2-Objekte (aelter als 24 h und von keinem Nutzer-Avatar
 * oder Beitrag mehr referenziert).
 *
 * Reihenfolge ist Absicht (aus cleanup-r2.js): erst ALLE Referenzen aus D1
 * einsammeln, dann den Bucket listen — sonst koennte ein gerade verknuepftes
 * Objekt faelschlich als verwaist gelten.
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
}
