/**
 * Chat-Routen: Ungelesen-Zaehler, Lesestand, Direkt- und Gruppennachrichten.
 * Konkrete Pfade (`/unread`, `/read`) vor parametrisierten Routen.
 */

import { Hono } from "hono";
import type { AppEnv, DbGroup, DbMessage } from "../types";
import { authenticate, getJsonBody } from "../middleware";
import { getBlockedUserIds } from "./users";
import { areFriends, getGroupIfMember } from "./helpers";
import { sendPushNotification, sendPushNotificationsBatch } from "../push";
import { generateUniqueId, LIMITS, validateText } from "../validation";
import { getUserById, getUsers } from "../db/users";
import { getBlocks, getGroups } from "../db/social";
import {
  getConversationReads,
  getDirectMessages,
  getGroupMessages,
  getMessagesForUnread,
  MESSAGE_PAGE_SIZE,
  saveMessage,
  setConversationRead,
} from "../db/messages";

export const chatRoutes = new Hono<AppEnv>();

const MESSAGE_PREVIEW_LENGTH = 120;
const MAX_GROUP_PUSH_RECIPIENTS = 50;

function conversationKey(params: { otherUserId?: string; groupId?: string }): string {
  return params.groupId ? `group:${params.groupId}` : `dm:${params.otherUserId}`;
}

function messagePageParams(query: { limit?: string; before?: string }): {
  limit: number;
  before: string | null;
} {
  const raw = Number.parseInt(query.limit || "", 10);
  const limit = Math.min(
    Math.max(Number.isFinite(raw) ? raw : MESSAGE_PAGE_SIZE, 1),
    MESSAGE_PAGE_SIZE
  );
  const before = query.before ? query.before : null;
  return { limit, before };
}

// Unread counts for all conversations
chatRoutes.get("/unread", authenticate, async (c) => {
  const userId = c.get("userId");
  const groups = await getGroups(c.env.DB);
  const meineGruppen = groups.filter((g) => (g.memberIds || []).includes(userId));
  const gruppenIds = meineGruppen.map((g) => g.id);

  const [nachrichten, staende, blockiert] = await Promise.all([
    getMessagesForUnread(c.env.DB, userId, gruppenIds),
    getConversationReads(c.env.DB, userId),
    getBlockedUserIds(c.env.DB, userId),
  ]);

  const zaehler: Record<string, number> = {};
  for (const m of nachrichten) {
    if (blockiert.has(m.sender_id)) continue;

    const key = m.group_id ? `group:${m.group_id}` : `dm:${m.sender_id}`;
    const stand = staende[key];
    if (stand && new Date(m.timestamp).getTime() <= new Date(stand).getTime()) continue;

    zaehler[key] = (zaehler[key] || 0) + 1;
  }

  const total = Object.values(zaehler).reduce((a, b) => a + b, 0);
  return c.json({ total, conversations: zaehler });
});

// Mark conversation as read
chatRoutes.post("/read", authenticate, async (c) => {
  const userId = c.get("userId");
  const body = getJsonBody(c);
  const receiverId = typeof body.receiverId === "string" ? body.receiverId : undefined;
  const groupId = typeof body.groupId === "string" ? body.groupId : undefined;

  if (!receiverId && !groupId) {
    return c.json({ error: "receiverId oder groupId muss angegeben werden." }, 400);
  }
  if (receiverId && groupId) {
    return c.json({ error: "Entweder receiverId oder groupId, nicht beides." }, 400);
  }

  if (groupId) {
    if (!(await getGroupIfMember(c.env.DB, groupId, userId))) {
      return c.json({ error: "Du bist kein Mitglied dieser Gruppe." }, 403);
    }
  } else if (receiverId) {
    if (!(await getUserById(c.env.DB, receiverId))) {
      return c.json({ error: "Benutzer nicht gefunden." }, 404);
    }
  }

  const key = conversationKey({ otherUserId: receiverId, groupId });
  await setConversationRead(c.env.DB, userId, key, new Date().toISOString());
  return c.json({ success: true, conversationKey: key });
});

// Direct messages
chatRoutes.get("/direct/:otherUserId", authenticate, async (c) => {
  const otherUserId = c.req.param("otherUserId");
  const messages = await getDirectMessages(
    c.env.DB,
    c.get("userId"),
    otherUserId,
    messagePageParams({ limit: c.req.query("limit"), before: c.req.query("before") })
  );
  return c.json(messages);
});

// Group messages (members only, blocked senders filtered out)
chatRoutes.get("/group/:groupId", authenticate, async (c) => {
  const groupId = c.req.param("groupId");
  const userId = c.get("userId");

  const group = await getGroupIfMember(c.env.DB, groupId, userId);
  if (!group) {
    return c.json({ error: "Du bist kein Mitglied dieser Gruppe." }, 403);
  }

  const [messages, hidden] = await Promise.all([
    getGroupMessages(
      c.env.DB,
      groupId,
      messagePageParams({ limit: c.req.query("limit"), before: c.req.query("before") })
    ),
    getBlockedUserIds(c.env.DB, userId),
  ]);

  return c.json(messages.filter((m) => !hidden.has(m.sender_id)));
});

// Send message (DM or Group)
chatRoutes.post("/", authenticate, async (c) => {
  const userId = c.get("userId");
  const sender = c.get("user");
  const body = getJsonBody(c);
  const receiverId = typeof body.receiverId === "string" ? body.receiverId : undefined;
  const groupId = typeof body.groupId === "string" ? body.groupId : undefined;

  const contentCheck = validateText(body.content, "Nachricht", {
    max: LIMITS.messageContent.max,
  });
  if (!contentCheck.ok) {
    return c.json({ error: contentCheck.error }, 400);
  }
  const content = contentCheck.value;

  if (!receiverId && !groupId) {
    return c.json({ error: "Empfänger oder Gruppe muss angegeben werden." }, 400);
  }

  let group: DbGroup | null = null;
  if (groupId) {
    group = await getGroupIfMember(c.env.DB, groupId, userId);
    if (!group) {
      return c.json({ error: "Du bist kein Mitglied dieser Gruppe." }, 403);
    }
  } else if (receiverId) {
    const [allUsers, hidden] = await Promise.all([
      getUsers(c.env.DB),
      getBlockedUserIds(c.env.DB, userId),
    ]);
    const receiver = allUsers.find((u) => u.id === receiverId);
    if (!receiver || hidden.has(receiver.id)) {
      return c.json({ error: "Du kannst nur befreundeten Nutzern schreiben." }, 403);
    }
    if (!(await areFriends(c.env.DB, sender.name, receiver.name))) {
      return c.json({ error: "Du kannst nur befreundeten Nutzern schreiben." }, 403);
    }
  }

  const newMessage: DbMessage = {
    id: generateUniqueId("msg"),
    sender_id: userId,
    receiver_id: receiverId || null,
    group_id: groupId || null,
    content,
    timestamp: new Date().toISOString(),
  };

  await saveMessage(c.env.DB, newMessage);

  const senderName = sender.name || "Unbekannt";
  const preview =
    content.length > MESSAGE_PREVIEW_LENGTH
      ? `${content.slice(0, MESSAGE_PREVIEW_LENGTH)}…`
      : content;

  // Gebuendelter Push-Versand via waitUntil (Subrequest-Limit beachten)
  c.executionCtx.waitUntil(
    (async () => {
      if (group) {
        const recipients = (group.memberIds || [])
          .filter((id) => id !== userId)
          .slice(0, MAX_GROUP_PUSH_RECIPIENTS);

        const blocks = await getBlocks(c.env.DB);
        const blockedPairs = new Set(blocks.map((b) => `${b.blockerId}:${b.blockedId}`));

        const batch = recipients
          .filter(
            (memberId) =>
              !blockedPairs.has(`${memberId}:${userId}`) &&
              !blockedPairs.has(`${userId}:${memberId}`)
          )
          .map((memberId) => ({
            userId: memberId,
            title: `${group!.name}`,
            body: `${senderName}: ${preview}`,
            data: { type: "group_message", groupId: group!.id },
          }));

        await sendPushNotificationsBatch(c.env, batch);
        return;
      }

      if (receiverId) {
        await sendPushNotification(c.env, receiverId, senderName, preview, {
          type: "direct_message",
          senderId: userId,
        });
      }
    })()
  );

  return c.json(
    {
      ...newMessage,
      sender_name: senderName,
      sender_avatar: sender.avatar || null,
    },
    201
  );
});
