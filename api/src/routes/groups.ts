/**
 * Gruppen-Routen: Liste, Anlegen, Einladungscode (anzeigen/rotieren/beitreten),
 * Beitrittsanfragen, Mitgliederverwaltung.
 */

import { Hono } from "hono";
import type { AppEnv, DbGroup } from "../types";
import { authenticate, getJsonBody } from "../middleware";
import { getBlockedUserIds } from "./users";
import { getGroupIfMember } from "./helpers";
import { sendPushNotification } from "../push";
import { generateInviteCode, generateUniqueId, LIMITS, validateText } from "../validation";
import { getUserById, getUsers } from "../db/users";
import { deleteGroup, getGroups, saveGroup } from "../db/social";

export const groupRoutes = new Hono<AppEnv>();

const MAX_GROUP_MEMBERS = 100;

async function ensureGroupInviteCode(db: D1Database, group: DbGroup): Promise<string> {
  if (group.inviteCode) return group.inviteCode;
  group.inviteCode = generateInviteCode();
  await saveGroup(db, group);
  return group.inviteCode;
}

// Get own groups
groupRoutes.get("/", authenticate, async (c) => {
  const userId = c.get("userId");
  const groups = await getGroups(c.env.DB);
  const meine = groups.filter(
    (g) => (g.memberIds || []).includes(userId) || (g.pendingUserIds || []).includes(userId)
  );

  // Einladungscode nur fuer den Admin ausliefern.
  return c.json(
    meine.map(({ inviteCode, ...rest }) =>
      rest.adminId === userId ? { ...rest, inviteCode } : rest
    )
  );
});

// Create group
groupRoutes.post("/", authenticate, async (c) => {
  const userId = c.get("userId");
  const body = getJsonBody(c);
  const { memberIds } = body;

  const nameCheck = validateText(body.name, "Gruppenname", LIMITS.groupName);
  if (!nameCheck.ok) {
    return c.json({ error: nameCheck.error }, 400);
  }

  let initialMembers = [userId];
  if (Array.isArray(memberIds)) {
    if (memberIds.length > MAX_GROUP_MEMBERS - 1) {
      return c.json(
        { error: `Eine Gruppe fasst höchstens ${MAX_GROUP_MEMBERS} Mitglieder.` },
        400
      );
    }
    const allUsers = await getUsers(c.env.DB);
    const knownIds = new Set(allUsers.map((u) => u.id));
    initialMembers = Array.from(
      new Set([
        userId,
        ...memberIds.filter((id): id is string => typeof id === "string" && knownIds.has(id)),
      ])
    );
  }

  const newGroup: DbGroup = {
    id: generateUniqueId("group"),
    name: nameCheck.value,
    adminId: userId,
    memberIds: initialMembers,
    pendingUserIds: [],
    inviteCode: generateInviteCode(),
  };

  await saveGroup(c.env.DB, newGroup);
  return c.json(newGroup, 201);
});

// Join by invite code (concrete path BEFORE /:id/*)
groupRoutes.post("/join", authenticate, async (c) => {
  const userId = c.get("userId");
  const currentUser = c.get("user");
  const body = getJsonBody(c);
  const code = body.code;

  if (typeof code !== "string" || !code.trim() || code.length > 32) {
    return c.json({ error: "Einladungscode fehlt oder ist ungültig." }, 400);
  }

  const gesucht = code.trim().toUpperCase();
  const groups = await getGroups(c.env.DB);
  const group = groups.find((g) => g.inviteCode && g.inviteCode === gesucht);
  if (!group) {
    return c.json({ error: "Ungültiger Code. Gruppe nicht gefunden." }, 404);
  }

  if ((group.memberIds || []).includes(userId)) {
    const { inviteCode: _schonDrin, ...ohneCode } = group;
    return c.json(ohneCode, 200);
  }
  if ((group.memberIds || []).length >= MAX_GROUP_MEMBERS) {
    return c.json({ error: `Diese Gruppe ist voll (${MAX_GROUP_MEMBERS} Mitglieder).` }, 400);
  }

  const blocked = await getBlockedUserIds(c.env.DB, userId);
  if (blocked.has(group.adminId)) {
    return c.json({ error: "Zwischen euch besteht eine Blockierung." }, 403);
  }

  group.memberIds.push(userId);
  group.pendingUserIds = (group.pendingUserIds || []).filter((id) => id !== userId);
  await saveGroup(c.env.DB, group);

  c.executionCtx.waitUntil(
    sendPushNotification(
      c.env,
      group.adminId,
      "Neues Gruppenmitglied",
      `${currentUser.name} ist "${group.name}" beigetreten.`,
      { type: "group_joined", groupId: group.id }
    )
  );

  const { inviteCode: _verbraucht, ...ohneCode } = group;
  return c.json(ohneCode);
});

// View invite code (admin only)
groupRoutes.get("/:id/invite", authenticate, async (c) => {
  const groupId = c.req.param("id");
  const groups = await getGroups(c.env.DB);
  const group = groups.find((g) => g.id === groupId);
  if (!group) {
    return c.json({ error: "Gruppe nicht gefunden." }, 404);
  }
  if (group.adminId !== c.get("userId")) {
    return c.json({ error: "Nur Administratoren sehen den Einladungscode." }, 403);
  }

  const inviteCode = await ensureGroupInviteCode(c.env.DB, group);
  return c.json({ inviteCode });
});

// Rotate invite code (admin only)
groupRoutes.post("/:id/invite/rotate", authenticate, async (c) => {
  const groupId = c.req.param("id");
  const groups = await getGroups(c.env.DB);
  const group = groups.find((g) => g.id === groupId);
  if (!group) {
    return c.json({ error: "Gruppe nicht gefunden." }, 404);
  }
  if (group.adminId !== c.get("userId")) {
    return c.json({ error: "Nur Administratoren können den Code erneuern." }, 403);
  }

  group.inviteCode = generateInviteCode();
  await saveGroup(c.env.DB, group);
  return c.json({ inviteCode: group.inviteCode });
});

// Join Group Request
groupRoutes.post("/:id/join", authenticate, async (c) => {
  const groupId = c.req.param("id");
  const userId = c.get("userId");
  const currentUser = c.get("user");
  const groups = await getGroups(c.env.DB);
  const group = groups.find((g) => g.id === groupId);
  if (!group) {
    return c.json({ error: "Gruppe nicht gefunden." }, 404);
  }

  if (!group.pendingUserIds.includes(userId) && !group.memberIds.includes(userId)) {
    group.pendingUserIds.push(userId);
    await saveGroup(c.env.DB, group);

    c.executionCtx.waitUntil(
      sendPushNotification(
        c.env,
        group.adminId,
        "Neue Beitrittsanfrage",
        `${currentUser.name} möchte "${group.name}" beitreten.`,
        { type: "group_join_request", groupId: group.id }
      )
    );
  }

  return c.json({ success: true });
});

// Handle Join Request (Accept/Reject)
groupRoutes.post("/:id/requests", authenticate, async (c) => {
  const groupId = c.req.param("id");
  const body = getJsonBody(c);
  const { targetUserId, accept } = body;

  if (typeof targetUserId !== "string" || !targetUserId || accept === undefined) {
    return c.json({ error: "targetUserId und accept-Status fehlen." }, 400);
  }

  const groups = await getGroups(c.env.DB);
  const group = groups.find((g) => g.id === groupId);
  if (!group) {
    return c.json({ error: "Gruppe nicht gefunden." }, 404);
  }
  if (group.adminId !== c.get("userId")) {
    return c.json({ error: "Nur Administratoren können Anfragen bearbeiten." }, 403);
  }

  group.pendingUserIds = group.pendingUserIds.filter((id) => id !== targetUserId);
  if (accept && !group.memberIds.includes(targetUserId)) {
    group.memberIds.push(targetUserId);
  }

  await saveGroup(c.env.DB, group);
  return c.json({ success: true });
});

// Add member (admin only)
groupRoutes.post("/:id/members", authenticate, async (c) => {
  const groupId = c.req.param("id");
  const requesterId = c.get("userId");
  const requester = c.get("user");
  const body = getJsonBody(c);
  const targetUserId = body.userId;

  if (typeof targetUserId !== "string" || !targetUserId) {
    return c.json({ error: "userId fehlt." }, 400);
  }

  const groups = await getGroups(c.env.DB);
  const group = groups.find((g) => g.id === groupId);
  if (!group) {
    return c.json({ error: "Gruppe nicht gefunden." }, 404);
  }
  if (group.adminId !== requesterId) {
    return c.json({ error: "Nur Administratoren können Mitglieder hinzufügen." }, 403);
  }

  const target = await getUserById(c.env.DB, targetUserId);
  if (!target) {
    return c.json({ error: "Benutzer nicht gefunden." }, 404);
  }
  if ((group.memberIds || []).includes(targetUserId)) {
    return c.json({ error: `${target.name} ist bereits Mitglied.` }, 409);
  }
  if ((group.memberIds || []).length >= MAX_GROUP_MEMBERS) {
    return c.json(
      { error: `Eine Gruppe fasst höchstens ${MAX_GROUP_MEMBERS} Mitglieder.` },
      400
    );
  }

  const blocked = await getBlockedUserIds(c.env.DB, requesterId);
  if (blocked.has(targetUserId)) {
    return c.json({ error: "Zwischen euch besteht eine Blockierung." }, 403);
  }

  group.memberIds.push(targetUserId);
  group.pendingUserIds = (group.pendingUserIds || []).filter((id) => id !== targetUserId);
  await saveGroup(c.env.DB, group);

  c.executionCtx.waitUntil(
    sendPushNotification(
      c.env,
      targetUserId,
      "Zu einer Gruppe hinzugefügt",
      `${requester.name} hat dich zu "${group.name}" hinzugefügt.`,
      { type: "group_added", groupId: group.id }
    )
  );

  return c.json(group);
});

// Remove member or leave group
groupRoutes.delete("/:id/members/:userId", authenticate, async (c) => {
  const groupId = c.req.param("id");
  const targetId = c.req.param("userId");
  const requesterId = c.get("userId");

  const groups = await getGroups(c.env.DB);
  const group = groups.find((g) => g.id === groupId);
  if (!group) {
    return c.json({ error: "Gruppe nicht gefunden." }, 404);
  }

  const selbst = targetId === requesterId;
  if (!selbst && group.adminId !== requesterId) {
    return c.json({ error: "Nur Administratoren können Mitglieder entfernen." }, 403);
  }
  if (!(group.memberIds || []).includes(targetId)) {
    return c.json({ error: "Diese Person ist kein Mitglied dieser Gruppe." }, 404);
  }

  group.memberIds = group.memberIds.filter((id) => id !== targetId);
  group.pendingUserIds = (group.pendingUserIds || []).filter((id) => id !== targetId);

  if (group.memberIds.length === 0) {
    await deleteGroup(c.env.DB, group.id);
    return c.json({ success: true, groupDeleted: true });
  }

  let newAdminId: string | null = null;
  if (group.adminId === targetId) {
    newAdminId = group.memberIds[0];
    group.adminId = newAdminId;
  }

  await saveGroup(c.env.DB, group);

  if (newAdminId) {
    c.executionCtx.waitUntil(
      sendPushNotification(
        c.env,
        newAdminId,
        "Du bist jetzt Gruppen-Admin",
        `Du verwaltest ab sofort "${group.name}".`,
        { type: "group_admin", groupId: group.id }
      )
    );
  }
  if (!selbst) {
    c.executionCtx.waitUntil(
      sendPushNotification(
        c.env,
        targetId,
        "Aus einer Gruppe entfernt",
        `Du bist nicht mehr Mitglied von "${group.name}".`,
        { type: "group_removed", groupId: group.id }
      )
    );
  }

  return c.json({ success: true, groupDeleted: false, adminId: group.adminId });
});

// List group members (members only)
groupRoutes.get("/:id/members", authenticate, async (c) => {
  const groupId = c.req.param("id");
  const requesterId = c.get("userId");
  const group = await getGroupIfMember(c.env.DB, groupId, requesterId);
  if (!group) {
    return c.json({ error: "Gruppe nicht gefunden." }, 404);
  }

  const users = await getUsers(c.env.DB);
  const byId = new Map(users.map((u) => [u.id, u]));
  const members = (group.memberIds || [])
    .map((id) => byId.get(id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u))
    .map((u) => ({
      id: u.id,
      name: u.name,
      avatar: u.avatar,
      isAdmin: u.id === group.adminId,
    }));

  const pending = (group.pendingUserIds || [])
    .map((id) => byId.get(id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u))
    .map((u) => ({ id: u.id, name: u.name, avatar: u.avatar }));

  return c.json({ members, pending, adminId: group.adminId, isAdmin: group.adminId === requesterId });
});
