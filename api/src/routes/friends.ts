/**
 * Freundschafts-Routen (Anfrage senden, annehmen, entfernen, eigene Liste).
 */

import { Hono } from "hono";
import type { AppEnv, DbFriendship } from "../types";
import { authenticate, enrichUserProgress, getJsonBody } from "../middleware";
import { getBlockedUserIds } from "./users";
import { sendPushNotification } from "../push";
import { generateUniqueId } from "../validation";
import { getUsers } from "../db/users";
import { deleteFriendship, getFriendships, saveFriendship } from "../db/social";

export const friendRoutes = new Hono<AppEnv>();

// Send a friend request
friendRoutes.post("/request", authenticate, async (c) => {
  const body = getJsonBody(c);
  const receiver_username = body.receiver_username;
  if (typeof receiver_username !== "string" || !receiver_username) {
    return c.json({ error: "Empfänger wird benötigt." }, 400);
  }

  const sender = c.get("user");
  const sender_username = sender.name;

  if (receiver_username.toLowerCase() === sender_username.toLowerCase()) {
    return c.json({ error: "Du kannst dir nicht selbst eine Anfrage schicken." }, 400);
  }

  const users = await getUsers(c.env.DB);
  const receiver = users.find((u) => u.name.toLowerCase() === receiver_username.toLowerCase());
  if (!receiver) {
    return c.json({ error: "Benutzer existiert nicht." }, 404);
  }

  const hidden = await getBlockedUserIds(c.env.DB, c.get("userId"));
  if (hidden.has(receiver.id)) {
    return c.json({ error: "Benutzer existiert nicht." }, 404);
  }

  const friendships = await getFriendships(c.env.DB);
  const exists = friendships.some(
    (f) =>
      (f.sender_username.toLowerCase() === sender_username.toLowerCase() &&
        f.receiver_username.toLowerCase() === receiver_username.toLowerCase()) ||
      (f.sender_username.toLowerCase() === receiver_username.toLowerCase() &&
        f.receiver_username.toLowerCase() === sender_username.toLowerCase())
  );
  if (exists) {
    return c.json(
      { error: "Freundschaftsanfrage existiert bereits oder ihr seid bereits befreundet." },
      400
    );
  }

  const newRequest: DbFriendship = {
    id: generateUniqueId("friendship"),
    sender_username: sender.name,
    receiver_username: receiver.name,
    status: "pending",
  };

  await saveFriendship(c.env.DB, newRequest);

  c.executionCtx.waitUntil(
    sendPushNotification(
      c.env,
      receiver.id,
      "Neue Freundschaftsanfrage",
      `${sender.name} möchte sich mit dir befreunden.`,
      { type: "friend_request" }
    )
  );

  return c.json({ success: true, request: newRequest }, 201);
});

// Accept a friend request
friendRoutes.post("/accept", authenticate, async (c) => {
  const body = getJsonBody(c);
  const sender_username = body.sender_username;
  if (typeof sender_username !== "string" || !sender_username) {
    return c.json({ error: "Absender wird benötigt." }, 400);
  }

  const receiver_username = c.get("user").name;
  const friendships = await getFriendships(c.env.DB);
  const request = friendships.find(
    (f) =>
      f.status === "pending" &&
      f.sender_username.toLowerCase() === sender_username.toLowerCase() &&
      f.receiver_username.toLowerCase() === receiver_username.toLowerCase()
  );

  if (!request) {
    return c.json({ error: "Keine ausstehende Freundschaftsanfrage gefunden." }, 404);
  }

  request.status = "accepted";
  await saveFriendship(c.env.DB, request);

  const users = await getUsers(c.env.DB);
  const originalSender = users.find((u) => u.name.toLowerCase() === sender_username.toLowerCase());
  if (originalSender) {
    c.executionCtx.waitUntil(
      sendPushNotification(
        c.env,
        originalSender.id,
        "Freundschaftsanfrage angenommen! 🎉",
        `${receiver_username} hat deine Freundschaftsanfrage angenommen.`,
        { type: "friend_accepted" }
      )
    );
  }

  return c.json({ success: true, request });
});

// Remove friend or decline/withdraw request
friendRoutes.delete("/:username", authenticate, async (c) => {
  const other = c.req.param("username");
  const me = c.get("user").name;

  if (other.toLowerCase() === me.toLowerCase()) {
    return c.json({ error: "Ungültiger Benutzer." }, 400);
  }

  const friendships = await getFriendships(c.env.DB);
  const meLower = me.toLowerCase();
  const themLower = other.toLowerCase();
  const exists = friendships.some((f) => {
    const sender = (f.sender_username || "").toLowerCase();
    const receiver = (f.receiver_username || "").toLowerCase();
    return (sender === meLower && receiver === themLower) || (sender === themLower && receiver === meLower);
  });

  if (!exists) {
    return c.json({ error: "Keine Freundschaft oder Anfrage gefunden." }, 404);
  }

  await deleteFriendship(c.env.DB, me, other);
  return c.json({ success: true });
});

// Get own friends list
friendRoutes.get("/:username", authenticate, async (c) => {
  const username = c.req.param("username");
  const me = c.get("user").name;

  if (username.toLowerCase() !== me.toLowerCase()) {
    return c.json({ error: "Du kannst nur deine eigene Freundesliste abrufen." }, 403);
  }

  const [friendships, users, hidden] = await Promise.all([
    getFriendships(c.env.DB),
    getUsers(c.env.DB),
    getBlockedUserIds(c.env.DB, c.get("userId")),
  ]);

  const targetLower = username.toLowerCase();

  const acceptedFriendnames = friendships
    .filter(
      (f) =>
        f.status === "accepted" &&
        (f.sender_username.toLowerCase() === targetLower ||
          f.receiver_username.toLowerCase() === targetLower)
    )
    .map((f) =>
      f.sender_username.toLowerCase() === targetLower ? f.receiver_username : f.sender_username
    );

  const friendsList = users
    .filter(
      (u) =>
        !hidden.has(u.id) &&
        acceptedFriendnames.some((fn) => fn.toLowerCase() === u.name.toLowerCase())
    )
    .map((u) => enrichUserProgress(u));

  const pendingIncomingNames = friendships
    .filter((f) => f.status === "pending" && f.receiver_username.toLowerCase() === targetLower)
    .map((f) => f.sender_username);

  const pendingList = users
    .filter(
      (u) =>
        !hidden.has(u.id) &&
        pendingIncomingNames.some((pn) => pn.toLowerCase() === u.name.toLowerCase())
    )
    .map((u) => enrichUserProgress(u));

  return c.json({ friends: friendsList, pending: pendingList });
});
