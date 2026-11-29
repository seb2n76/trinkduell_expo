/**
 * D1-Datenzugriff fuer Gruppen, Events, Freundschaften, Blocks und Meldungen.
 */

import type { DbBlock, DbEvent, DbFriendship, DbGroup, DbReport } from "../types";
import { recalculateSingleUser } from "./users";

function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export async function getGroups(db: D1Database): Promise<DbGroup[]> {
  const res = await db
    .prepare(
      'SELECT id, name, admin_id AS "adminId", member_ids AS "memberIds", pending_user_ids AS "pendingUserIds", invite_code FROM groups'
    )
    .all<{
      id: string;
      name: string;
      adminId: string;
      memberIds: string;
      pendingUserIds: string;
      invite_code: string | null;
    }>();
  return (res.results || []).map((row) => ({
    id: row.id,
    name: row.name,
    adminId: row.adminId,
    memberIds: parseJsonStringArray(row.memberIds),
    pendingUserIds: parseJsonStringArray(row.pendingUserIds),
    inviteCode: row.invite_code || null,
  }));
}

export async function saveGroup(db: D1Database, group: DbGroup): Promise<void> {
  await db
    .prepare(
      `INSERT INTO groups (id, name, admin_id, member_ids, pending_user_ids, invite_code)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT (id) DO UPDATE SET
         name = ?2, admin_id = ?3, member_ids = ?4, pending_user_ids = ?5, invite_code = ?6`
    )
    .bind(
      group.id,
      group.name,
      group.adminId,
      JSON.stringify(group.memberIds),
      JSON.stringify(group.pendingUserIds),
      group.inviteCode || null
    )
    .run();

  await recalculateSingleUser(db, group.adminId);
}

export async function deleteGroup(db: D1Database, groupId: string): Promise<void> {
  await db.prepare("DELETE FROM groups WHERE id = ?1").bind(groupId).run();
}

export async function getEvents(db: D1Database): Promise<DbEvent[]> {
  const res = await db
    .prepare(
      'SELECT id, name, creator_id AS "creatorId", invite_code AS "inviteCode", member_ids AS "memberIds", end_timestamp AS "endTimestamp" FROM events'
    )
    .all<{
      id: string;
      name: string;
      creatorId: string;
      inviteCode: string;
      memberIds: string;
      endTimestamp: string | null;
    }>();
  return (res.results || []).map((row) => ({
    id: row.id,
    name: row.name,
    creatorId: row.creatorId,
    inviteCode: row.inviteCode,
    memberIds: parseJsonStringArray(row.memberIds),
    endTimestamp: row.endTimestamp ? new Date(row.endTimestamp).toISOString() : null,
  }));
}

export async function saveEvent(db: D1Database, event: DbEvent): Promise<void> {
  await db
    .prepare(
      `INSERT INTO events (id, name, creator_id, invite_code, member_ids, end_timestamp)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT (id) DO UPDATE SET
         name = ?2, creator_id = ?3, invite_code = ?4, member_ids = ?5, end_timestamp = ?6`
    )
    .bind(
      event.id,
      event.name,
      event.creatorId,
      event.inviteCode,
      JSON.stringify(event.memberIds),
      event.endTimestamp
    )
    .run();
}

export async function getFriendships(db: D1Database): Promise<DbFriendship[]> {
  const res = await db
    .prepare("SELECT id, sender_username, receiver_username, status FROM friendships")
    .all<DbFriendship>();
  return res.results || [];
}

export async function saveFriendship(db: D1Database, friendship: DbFriendship): Promise<void> {
  await db
    .prepare(
      `INSERT INTO friendships (id, sender_username, receiver_username, status)
       VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT (id) DO UPDATE SET
         sender_username = ?2, receiver_username = ?3, status = ?4`
    )
    .bind(
      friendship.id,
      friendship.sender_username,
      friendship.receiver_username,
      friendship.status
    )
    .run();
}

export async function deleteFriendship(
  db: D1Database,
  usernameA: string,
  usernameB: string
): Promise<void> {
  await db
    .prepare(
      `DELETE FROM friendships
        WHERE (lower(sender_username) = lower(?1) AND lower(receiver_username) = lower(?2))
           OR (lower(sender_username) = lower(?2) AND lower(receiver_username) = lower(?1))`
    )
    .bind(usernameA, usernameB)
    .run();
}

export async function renameUserInFriendships(
  db: D1Database,
  oldName: string,
  newName: string
): Promise<void> {
  if (!oldName || !newName || oldName.toLowerCase() === newName.toLowerCase()) return;
  await db.batch([
    db
      .prepare(
        "UPDATE friendships SET sender_username = ?1 WHERE lower(sender_username) = lower(?2)"
      )
      .bind(newName, oldName),
    db
      .prepare(
        "UPDATE friendships SET receiver_username = ?1 WHERE lower(receiver_username) = lower(?2)"
      )
      .bind(newName, oldName),
  ]);
}

export async function getBlocks(db: D1Database): Promise<DbBlock[]> {
  const res = await db
    .prepare(
      'SELECT id, blocker_id AS "blockerId", blocked_id AS "blockedId", timestamp FROM blocks'
    )
    .all<DbBlock>();
  return (res.results || []).map((r) => ({
    ...r,
    timestamp: new Date(r.timestamp).toISOString(),
  }));
}

export async function saveBlock(db: D1Database, block: DbBlock): Promise<void> {
  await db
    .prepare(
      `INSERT INTO blocks (id, blocker_id, blocked_id, timestamp)
       VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT (blocker_id, blocked_id) DO NOTHING`
    )
    .bind(block.id, block.blockerId, block.blockedId, block.timestamp)
    .run();
}

export async function deleteBlock(
  db: D1Database,
  blockerId: string,
  blockedId: string
): Promise<void> {
  await db
    .prepare("DELETE FROM blocks WHERE blocker_id = ?1 AND blocked_id = ?2")
    .bind(blockerId, blockedId)
    .run();
}

export async function getReports(db: D1Database): Promise<DbReport[]> {
  const res = await db
    .prepare(
      `SELECT id, reporter_id AS "reporterId", reported_user_id AS "reportedUserId",
              reported_username AS "reportedUsername", content_type AS "contentType",
              content_id AS "contentId", content_excerpt AS "contentExcerpt",
              reason, details, status, timestamp
         FROM reports
        ORDER BY timestamp DESC`
    )
    .all<DbReport>();
  return (res.results || []).map((r) => ({
    ...r,
    timestamp: new Date(r.timestamp).toISOString(),
  }));
}

export async function saveReport(db: D1Database, report: DbReport): Promise<void> {
  await db
    .prepare(
      `INSERT INTO reports (id, reporter_id, reported_user_id, reported_username,
                            content_type, content_id, content_excerpt, reason, details, status, timestamp)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
    )
    .bind(
      report.id,
      report.reporterId,
      report.reportedUserId,
      report.reportedUsername,
      report.contentType,
      report.contentId,
      report.contentExcerpt,
      report.reason,
      report.details,
      report.status,
      report.timestamp
    )
    .run();
}

export async function setReportStatus(
  db: D1Database,
  reportId: string,
  status: string
): Promise<void> {
  await db
    .prepare("UPDATE reports SET status = ?1 WHERE id = ?2")
    .bind(status, reportId)
    .run();
}
