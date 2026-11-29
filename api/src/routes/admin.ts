/**
 * Admin-Konsole — geschuetzt ueber `authenticate` + `requireModerator`
 * (404 fuer Nicht-Moderatoren).
 */

import { Hono } from "hono";
import type { AppEnv } from "../types";
import { authenticate, getJsonBody, isModerator, requireModerator } from "../middleware";
import { deleteObjectByUrl } from "../storage";
import { generateUniqueId } from "../validation";
import {
  cleanUserProfile,
  getUsers,
  resetUserStats,
  setUserBanned,
} from "../db/users";
import { adminUpdateDrink, getDrinks } from "../db/drinks";
import { adminDeletePost, savePost } from "../db/feed";
import {
  deleteRoomIndex,
  getActiveRoomsSummary,
  getGameSessionAnalytics,
  getSystemStats,
} from "../db/games";

const WORKER_STARTED_AT = Date.now();

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.use("*", authenticate, requireModerator);

// System- & Live-Dashboard KPIs
adminRoutes.get("/stats", async (c) => {
  const [stats, rooms, gameSessions] = await Promise.all([
    getSystemStats(c.env.DB),
    getActiveRoomsSummary(c.env.DB),
    getGameSessionAnalytics(c.env.DB),
  ]);
  const serverInfo = {
    uptimeSeconds: Math.floor((Date.now() - WORKER_STARTED_AT) / 1000),
    memoryUsageMb: 0,
    nodeVersion: "cloudflare-workers",
    isPgMode: false,
    runtime: "cloudflare-workers",
  };
  return c.json({ stats, server: serverInfo, activeRoomsCount: rooms.length, gameSessions });
});

// Spiel-Messplan Detailabruf
adminRoutes.get("/game-sessions", async (c) => {
  const analytics = await getGameSessionAnalytics(c.env.DB);
  return c.json(analytics);
});

// Benutzerverwaltung
adminRoutes.get("/users", async (c) => {
  const q = (c.req.query("q") || "").toLowerCase().trim();
  const filter = c.req.query("filter") || "all";
  const users = await getUsers(c.env.DB);

  let filtered = users;
  if (filter === "banned") {
    filtered = filtered.filter((u) => u.banned);
  }
  if (q) {
    filtered = filtered.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
    );
  }

  return c.json(
    filtered.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      avatar: u.avatar,
      points: u.points,
      level: u.level,
      rank: u.rank,
      title: u.title,
      banned: Boolean(u.banned),
      alcoholGrams: u.alcoholGrams,
      isModerator: isModerator(c.env, u.id),
    }))
  );
});

// User bannen / entsperren
adminRoutes.post("/users/:id/ban", async (c) => {
  const targetUserId = c.req.param("id");
  if (targetUserId === c.get("userId")) {
    return c.json({ error: "Du kannst dich nicht selbst sperren." }, 400);
  }
  const body = getJsonBody(c);
  const banned = body.banned !== undefined ? Boolean(body.banned) : true;
  await setUserBanned(c.env.DB, targetUserId, banned);
  console.log(
    `[TrinkDuell] ADMIN: ${c.get("user").name} hat Nutzer ${targetUserId} ${banned ? "gesperrt" : "entsperrt"}.`
  );
  return c.json({ success: true, userId: targetUserId, banned });
});

// Anti-Cheat: Stats zuruecksetzen
adminRoutes.post("/users/:id/reset-stats", async (c) => {
  const targetUserId = c.req.param("id");
  await resetUserStats(c.env.DB, targetUserId);
  console.log(
    `[TrinkDuell] ADMIN: ${c.get("user").name} hat Stats von Nutzer ${targetUserId} zurückgesetzt.`
  );
  return c.json({ success: true, userId: targetUserId });
});

// Profil saeubern
adminRoutes.post("/users/:id/clean-profile", async (c) => {
  const targetUserId = c.req.param("id");
  const body = getJsonBody(c);
  const resetName = typeof body.resetName === "string" ? body.resetName : undefined;
  await cleanUserProfile(c.env.DB, targetUserId, resetName);
  console.log(
    `[TrinkDuell] ADMIN: ${c.get("user").name} hat Profil von ${targetUserId} bereinigt.`
  );
  return c.json({ success: true, userId: targetUserId });
});

// Post & Beweisfoto als Admin loeschen
adminRoutes.delete("/posts/:id", async (c) => {
  const postId = c.req.param("id");
  const deletedPost = await adminDeletePost(c.env.DB, postId);
  if (!deletedPost) {
    return c.json({ error: "Beitrag nicht gefunden." }, 404);
  }
  if (deletedPost.image) {
    c.executionCtx.waitUntil(deleteObjectByUrl(c.env, deletedPost.image));
  }
  console.log(`[TrinkDuell] ADMIN: ${c.get("user").name} hat Beitrag ${postId} gelöscht.`);
  return c.json({ success: true, id: postId });
});

// Getraenke-Katalog verwalten
adminRoutes.get("/drinks", async (c) => {
  const drinks = await getDrinks(c.env.DB);
  return c.json(drinks);
});

adminRoutes.patch("/drinks/:id", async (c) => {
  const drinkId = c.req.param("id");
  const body = getJsonBody(c);
  const updated = await adminUpdateDrink(c.env.DB, drinkId, body);
  if (!updated) {
    return c.json({ error: "Getränk nicht gefunden." }, 404);
  }
  console.log(`[TrinkDuell] ADMIN: ${c.get("user").name} hat Getränk ${drinkId} bearbeitet.`);
  return c.json(updated);
});

// Multi-Device Party Game-Rooms
adminRoutes.get("/rooms", async (c) => {
  const rooms = await getActiveRoomsSummary(c.env.DB);
  return c.json(rooms);
});

adminRoutes.delete("/rooms/:code", async (c) => {
  const code = c.req.param("code").toUpperCase();
  const stub = c.env.GAME_ROOMS.get(c.env.GAME_ROOMS.idFromName(code));
  const doRes = await stub.fetch("https://game-room/admin-delete", { method: "DELETE" });
  const doJson = (await doRes.json().catch(() => ({ removed: false }))) as { removed?: boolean };
  const removedIndex = await deleteRoomIndex(c.env.DB, code);
  const removed = Boolean(doJson.removed || removedIndex);
  console.log(`[TrinkDuell] ADMIN: ${c.get("user").name} hat Raum ${code} geschlossen.`);
  return c.json({ success: true, code, removed });
});

// Globaler Broadcast
adminRoutes.post("/broadcast", async (c) => {
  const body = getJsonBody(c);
  const message = body.message;
  if (!message || typeof message !== "string" || !message.trim()) {
    return c.json({ error: "Nachricht darf nicht leer sein." }, 400);
  }
  const cleanMessage = message.trim();
  const post = {
    id: generateUniqueId("post"),
    userId: "system",
    text: `📢 [SYSTEM-MITTEILUNG]: ${cleanMessage}`,
    contextType: "friends",
    contextId: "all",
    timestamp: new Date().toISOString(),
    image: null,
  };
  await savePost(c.env.DB, post);
  console.log(`[TrinkDuell] ADMIN: ${c.get("user").name} hat Broadcast veröffentlicht.`);
  return c.json({ success: true, post });
});
