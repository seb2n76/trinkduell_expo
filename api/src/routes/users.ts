/**
 * Nutzer-Routen (Profil, Suche, Avatar, Push-Token, Level-Up, Schnellwahl,
 * Kontoloeschung).
 *
 * WICHTIG (Falle 3.1 aus docs/PROJEKTUEBERGABE.md): Konkrete Pfade wie
 * `/me`, `/me/drinks`, `/search`, `/push-token`, `/level-up` MUESSEN vor
 * `/:id` registriert werden!
 */

import { Hono } from "hono";
import type { AppEnv, DbDrink } from "../types";
import {
  authenticate,
  enrichOwnProfile,
  enrichUserProgress,
  getJsonBody,
} from "../middleware";
import {
  AVATAR_MAX_BYTES,
  generateUniqueId,
  LIMITS,
  USERNAME_PATTERN,
  validateImageReference,
  validateText,
} from "../validation";
import { deleteObject, deleteUserObjects, isOwnStorageUrl, keyFromPublicUrl } from "../storage";
import {
  deleteUser,
  getUserById,
  getUsers,
  isUsernameTaken,
  recalculateAllUsers,
  saveUser,
  searchUsers,
  setPushToken,
} from "../db/users";
import { getBlocks, renameUserInFriendships } from "../db/social";
import { getDrinks, getUserDrinkIds, setUserDrinkIds } from "../db/drinks";
import { savePost } from "../db/feed";
import { getTitleForLevel } from "../db/stats";

export const userRoutes = new Hono<AppEnv>();

const MAX_QUICK_PICKS = 12;

export function isDrinkVisibleTo(drink: DbDrink, userId: string): boolean {
  if (!drink.createdBy) return true;
  if (drink.createdBy === userId) return true;
  return Boolean(drink.ean);
}

export async function getBlockedUserIds(db: D1Database, userId: string): Promise<Set<string>> {
  const blocks = await getBlocks(db);
  const hidden = new Set<string>();
  for (const b of blocks) {
    if (b.blockerId === userId) hidden.add(b.blockedId);
    else if (b.blockedId === userId) hidden.add(b.blockerId);
  }
  return hidden;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// Get All Users
userRoutes.get("/", authenticate, async (c) => {
  const [users, hidden] = await Promise.all([
    getUsers(c.env.DB),
    getBlockedUserIds(c.env.DB, c.get("userId")),
  ]);
  return c.json(users.filter((u) => !hidden.has(u.id)).map((u) => enrichUserProgress(u)));
});

// Concrete routes BEFORE /:id!
userRoutes.get("/me", authenticate, (c) => {
  return c.json(enrichOwnProfile(c.env, c.get("user")));
});

userRoutes.get("/me/drinks", authenticate, async (c) => {
  const [ids, drinks] = await Promise.all([
    getUserDrinkIds(c.env.DB, c.get("userId")),
    getDrinks(c.env.DB),
  ]);
  const byId = new Map(drinks.map((d) => [d.id, d]));
  return c.json(ids.map((id) => byId.get(id)).filter(Boolean));
});

userRoutes.put("/me/drinks", authenticate, async (c) => {
  const body = getJsonBody(c);
  const { drinkIds } = body;
  if (!Array.isArray(drinkIds)) {
    return c.json({ error: "drinkIds muss eine Liste sein." }, 400);
  }
  if (drinkIds.length > MAX_QUICK_PICKS) {
    return c.json({ error: `Höchstens ${MAX_QUICK_PICKS} Getränke in der Schnellwahl.` }, 400);
  }

  const userId = c.get("userId");
  const [drinks, existingIds] = await Promise.all([
    getDrinks(c.env.DB),
    getUserDrinkIds(c.env.DB, userId),
  ]);
  const byId = new Map(drinks.map((d) => [d.id, d]));
  const bisherige = new Set(existingIds);

  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const id of drinkIds) {
    if (typeof id !== "string" || seen.has(id)) continue;
    const drink = byId.get(id);
    if (!drink || !isDrinkVisibleTo(drink, userId)) {
      return c.json({ error: "Unbekanntes Getränk in der Auswahl." }, 400);
    }
    if (drink.hidden && !bisherige.has(id)) {
      return c.json({ error: `„${drink.name}“ steht nicht mehr zur Auswahl.` }, 400);
    }
    seen.add(id);
    cleaned.push(id);
  }

  await setUserDrinkIds(c.env.DB, userId, cleaned);
  return c.json(cleaned.map((id) => byId.get(id)));
});

userRoutes.get("/search", authenticate, async (c) => {
  const q = c.req.query("q") || "";
  const [users, hidden] = await Promise.all([
    searchUsers(c.env.DB, q),
    getBlockedUserIds(c.env.DB, c.get("userId")),
  ]);
  return c.json(users.filter((u) => !hidden.has(u.id)).map((u) => enrichUserProgress(u)));
});

userRoutes.post("/push-token", authenticate, async (c) => {
  const body = getJsonBody(c);
  const token = body.token;
  if (!token || typeof token !== "string") {
    return c.json({ error: "Push-Token fehlt." }, 400);
  }
  await setPushToken(c.env.DB, c.get("userId"), token);
  return c.json({ success: true });
});

userRoutes.post("/level-up", authenticate, async (c) => {
  const userId = c.get("userId");
  const user = await getUserById(c.env.DB, userId);
  if (!user) {
    return c.json({ error: "Benutzer nicht gefunden." }, 404);
  }

  if (!user.level) user.level = 1;
  user.level += 1;
  user.active_quest = null;
  user.title = getTitleForLevel(user.level);
  user.selected_title = user.title;

  await saveUser(c.env.DB, user);
  await recalculateAllUsers(c.env.DB);

  const refreshedUser = await getUserById(c.env.DB, userId);

  const postText = `⭐ LEVEL UP! ${user.name} hat Level ${user.level} erreicht! (${user.title})`;
  await savePost(c.env.DB, {
    id: generateUniqueId("post"),
    userId: "system",
    text: postText,
    contextType: "group",
    contextId: "group-1",
    timestamp: new Date().toISOString(),
    image: null,
  });

  return c.json(enrichOwnProfile(c.env, refreshedUser || user));
});

// Parameterized routes AFTER all concrete paths
userRoutes.get("/:id", authenticate, async (c) => {
  const targetId = c.req.param("id");
  const userId = c.get("userId");
  const [user, hidden] = await Promise.all([
    getUserById(c.env.DB, targetId),
    getBlockedUserIds(c.env.DB, userId),
  ]);
  if (!user || hidden.has(user.id)) {
    return c.json({ error: "Benutzer nicht gefunden." }, 404);
  }
  return c.json(enrichUserProgress(user, { includeEmail: user.id === userId }));
});

userRoutes.put("/:id", authenticate, async (c) => {
  const targetId = c.req.param("id");
  const userId = c.get("userId");
  if (userId !== targetId) {
    return c.json({ error: "Du kannst nur dein eigenes Profil ändern." }, 403);
  }

  const user = await getUserById(c.env.DB, targetId);
  if (!user) {
    return c.json({ error: "Benutzer nicht gefunden." }, 404);
  }

  const body = getJsonBody(c);
  const { name, avatar, title, selected_title } = body;

  if (name !== undefined) {
    const nameCheck = validateText(name, "Username", {
      ...LIMITS.username,
      pattern: USERNAME_PATTERN,
      patternHint:
        "Username darf nur Buchstaben, Zahlen, Punkt, Bindestrich und Unterstrich enthalten.",
    });
    if (!nameCheck.ok) return c.json({ error: nameCheck.error }, 400);

    if (nameCheck.value.toLowerCase() !== user.name.toLowerCase()) {
      if (await isUsernameTaken(c.env.DB, nameCheck.value, user.id)) {
        return c.json({ error: "Dieser Username ist bereits vergeben!" }, 400);
      }
      await renameUserInFriendships(c.env.DB, user.name, nameCheck.value);
    }
    user.name = nameCheck.value;
  }

  if (avatar) {
    const avatarCheck = validateImageReference(c.env, avatar, userId);
    if (!avatarCheck.ok) return c.json({ error: avatarCheck.error }, 400);
    user.avatar = avatarCheck.value;
  }

  if (title !== undefined) {
    const check = validateText(title, "Titel", { max: 40 });
    if (!check.ok) return c.json({ error: check.error }, 400);
    user.title = check.value;
  }
  if (selected_title !== undefined) {
    const check = validateText(selected_title, "Titel", { max: 40 });
    if (!check.ok) return c.json({ error: check.error }, 400);
    user.selected_title = check.value;
  }

  await saveUser(c.env.DB, user);
  await recalculateAllUsers(c.env.DB);

  return c.json(enrichOwnProfile(c.env, user));
});

userRoutes.post("/:id/avatar", authenticate, async (c) => {
  const targetId = c.req.param("id");
  const userId = c.get("userId");
  if (userId !== targetId) {
    return c.json({ error: "Du kannst nur dein eigenes Bild hochladen." }, 403);
  }

  const user = await getUserById(c.env.DB, targetId);
  if (!user) {
    return c.json({ error: "Benutzer nicht gefunden." }, 404);
  }

  const contentType = (c.req.header("content-type") || "").toLowerCase();
  if (contentType.includes("multipart/form-data")) {
    const form = await c.req.formData();
    const file = form.get("avatar");
    if (!file || typeof file === "string") {
      return c.json({ error: "Kein Bild empfangen." }, 400);
    }
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
      return c.json(
        { error: "Ungültiges Bildformat. Erlaubt sind JPEG, PNG, WebP und GIF." },
        400
      );
    }
    if (file.size > AVATAR_MAX_BYTES) {
      return c.json({ error: "Die gesendeten Daten sind zu groß." }, 413);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const dataUrl = `data:${file.type};base64,${bytesToBase64(bytes)}`;
    user.avatar = dataUrl;
    await saveUser(c.env.DB, user);
    return c.json({ avatarUrl: dataUrl });
  }

  const body = getJsonBody(c);
  if (body.image) {
    const check = validateImageReference(c.env, body.image, userId);
    if (!check.ok) {
      return c.json({ error: check.error }, 400);
    }

    const previousAvatar = user.avatar;
    user.avatar = check.value;
    await saveUser(c.env.DB, user);

    if (
      previousAvatar &&
      previousAvatar !== check.value &&
      isOwnStorageUrl(c.env, previousAvatar, userId)
    ) {
      const key = keyFromPublicUrl(c.env, previousAvatar);
      if (key) {
        c.executionCtx.waitUntil(deleteObject(c.env, key));
      }
    }

    return c.json({ avatarUrl: check.value });
  }

  return c.json({ error: "Kein Bild empfangen." }, 400);
});

userRoutes.delete("/:id", authenticate, async (c) => {
  const targetId = c.req.param("id");
  if (c.get("userId") !== targetId) {
    return c.json({ error: "Du kannst nur dein eigenes Konto löschen." }, 403);
  }
  await deleteUser(c.env.DB, targetId);
  await deleteUserObjects(c.env, targetId);
  return c.json({ success: true });
});
