/**
 * Gemeinsame Autorisierungs-Helfer fuer Routen (Freundschaft, Gruppenmitgliedschaft).
 */

import type { DbFriendship, DbGroup, DbUser } from "../types";
import { getFriendships, getGroups } from "../db/social";

export async function areFriends(
  db: D1Database,
  usernameA: string,
  usernameB: string
): Promise<boolean> {
  const a = (usernameA || "").toLowerCase();
  const b = (usernameB || "").toLowerCase();
  if (!a || !b) return false;

  const friendships = await getFriendships(db);
  return friendships.some((f) => {
    if (f.status !== "accepted") return false;
    const sender = (f.sender_username || "").toLowerCase();
    const receiver = (f.receiver_username || "").toLowerCase();
    return (sender === a && receiver === b) || (sender === b && receiver === a);
  });
}

export async function getGroupIfMember(
  db: D1Database,
  groupId: string,
  userId: string
): Promise<DbGroup | null> {
  const groups = await getGroups(db);
  const group = groups.find((g) => g.id === groupId);
  if (!group) return null;
  return (group.memberIds || []).includes(userId) ? group : null;
}

export function resolveFriendUserIds(
  currentUser: Pick<DbUser, "id" | "name">,
  users: Pick<DbUser, "id" | "name">[],
  friendships: DbFriendship[],
  options: { includeSelf?: boolean } = {}
): Set<string> {
  const { includeSelf = true } = options;
  const currentUsername = (currentUser.name || "").toLowerCase();
  const friendUsernames = new Set<string>();

  for (const f of friendships) {
    if (f.status !== "accepted") continue;
    const sender = (f.sender_username || "").toLowerCase();
    const receiver = (f.receiver_username || "").toLowerCase();
    if (sender === currentUsername) friendUsernames.add(receiver);
    else if (receiver === currentUsername) friendUsernames.add(sender);
  }

  const friendUserIds = new Set<string>();
  if (includeSelf) friendUserIds.add(currentUser.id);

  for (const u of users) {
    if (friendUsernames.has((u.name || "").toLowerCase())) {
      friendUserIds.add(u.id);
    }
  }

  return friendUserIds;
}
