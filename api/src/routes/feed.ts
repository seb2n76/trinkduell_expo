/**
 * Feed, Feed-Reaktionen, Beitraege (Posts), Freunde-Radar, GPS-Karte und Rangliste.
 */

import { Hono } from "hono";
import type { AppEnv, DbPost, FeedReactions } from "../types";
import { authenticate, getJsonBody } from "../middleware";
import { getBlockedUserIds } from "./users";
import { getGroupIfMember, resolveFriendUserIds } from "./helpers";
import {
  generateUniqueId,
  LIMITS,
  validateImageReference,
  validateText,
} from "../validation";
import { deleteObject, isOwnStorageUrl, keyFromPublicUrl } from "../storage";
import { getUsers } from "../db/users";
import { getDrinks } from "../db/drinks";
import {
  getDrinkStatsPerUser,
  getLogs,
  getLogsForUsers,
  getMapCoordinates,
} from "../db/logs";
import { getEvents, getFriendships, getGroups } from "../db/social";
import {
  deletePost,
  getFeedReactionsFor,
  getFriendFeedPosts,
  getGroupFeedPosts,
  getPosts,
  savePost,
  toggleFeedReaction,
} from "../db/feed";
import { getUserProgress } from "../db/stats";

const FEED_PAGE_SIZE = 30;
const SCOREBOARD_PERIODS = ["all", "this_month", "last_month"] as const;

function scoreboardPeriodRange(period: string): { since: string | null; until: string | null } {
  const now = new Date();
  if (period === "this_month") {
    return {
      since: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
      until: null,
    };
  }
  if (period === "last_month") {
    return {
      since: new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString(),
      until: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
    };
  }
  return { since: null, until: null };
}

export const feedRoutes = new Hono<AppEnv>();

// Friends radar
feedRoutes.get("/radar", authenticate, async (c) => {
  const userId = c.get("userId");
  const currentUser = c.get("user");
  const [logs, users, drinks, friendships, hidden] = await Promise.all([
    getLogs(c.env.DB),
    getUsers(c.env.DB),
    getDrinks(c.env.DB),
    getFriendships(c.env.DB),
    getBlockedUserIds(c.env.DB, userId),
  ]);

  const friendIds = resolveFriendUserIds(currentUser, users, friendships, { includeSelf: false });
  const now = Date.now();
  const ACTIVE_MS = 30 * 60 * 1000;
  const RECENT_MS = 3 * 60 * 60 * 1000;
  const drinksById = new Map(drinks.map((d) => [d.id, d]));

  const radar = users
    .filter((u) => friendIds.has(u.id) && !hidden.has(u.id))
    .map((u) => {
      const userLogs = logs.filter((l) => l.userId === u.id);
      let lastLog = null;
      for (const log of userLogs) {
        if (!lastLog || new Date(log.timestamp).getTime() > new Date(lastLog.timestamp).getTime()) {
          lastLog = log;
        }
      }

      const lastActivityMs = lastLog ? new Date(lastLog.timestamp).getTime() : null;
      const elapsed = lastActivityMs === null ? null : now - lastActivityMs;

      let status: "active" | "recent" | "idle" = "idle";
      if (elapsed !== null && elapsed <= ACTIVE_MS) status = "active";
      else if (elapsed !== null && elapsed <= RECENT_MS) status = "recent";

      const lastDrink = lastLog ? drinksById.get(lastLog.drinkId) : null;

      return {
        id: u.id,
        username: u.name,
        avatar: u.avatar || null,
        level: u.level || 1,
        status,
        lastDrinkName: lastDrink ? lastDrink.name : null,
        lastActivity: lastLog ? lastLog.timestamp : null,
      };
    });

  const statusRank = { active: 0, recent: 1, idle: 2 };
  radar.sort((a, b) => {
    if (statusRank[a.status] !== statusRank[b.status]) {
      return statusRank[a.status] - statusRank[b.status];
    }
    const aTime = a.lastActivity ? new Date(a.lastActivity).getTime() : 0;
    const bTime = b.lastActivity ? new Date(b.lastActivity).getTime() : 0;
    return bTime - aTime;
  });

  return c.json(radar);
});

// Live Feed
feedRoutes.get("/feed", authenticate, async (c) => {
  const userId = c.get("userId");
  const currentUser = c.get("user");
  const [users, drinks, friendships] = await Promise.all([
    getUsers(c.env.DB),
    getDrinks(c.env.DB),
    getFriendships(c.env.DB),
  ]);

  const scope = c.req.query("scope") === "groups" ? "groups" : "friends";
  const rawLimit = Number.parseInt(c.req.query("limit") || "", 10);
  const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : FEED_PAGE_SIZE, 1), 100);
  const before = c.req.query("before") || null;

  let visibleUserIds: Set<string>;
  let myGroupIds: string[] = [];

  if (scope === "groups") {
    const groups = await getGroups(c.env.DB);
    let myGroups = groups.filter((g) => (g.memberIds || []).includes(currentUser.id));

    const requestedGroupId = c.req.query("groupId") || null;
    if (requestedGroupId) {
      myGroups = myGroups.filter((g) => g.id === requestedGroupId);
      if (myGroups.length === 0) {
        return c.json({ error: "Gruppe nicht gefunden." }, 404);
      }
    }

    myGroupIds = myGroups.map((g) => g.id);
    visibleUserIds = new Set<string>();
    for (const g of myGroups) {
      for (const id of g.memberIds || []) visibleUserIds.add(id);
    }
  } else {
    visibleUserIds = resolveFriendUserIds(currentUser, users, friendships);
  }

  const hidden = await getBlockedUserIds(c.env.DB, userId);
  for (const id of hidden) visibleUserIds.delete(id);

  const [rawLogs, rawPosts] = await Promise.all([
    getLogsForUsers(c.env.DB, visibleUserIds, { limit, before }),
    scope === "groups"
      ? getGroupFeedPosts(c.env.DB, myGroupIds, { limit, before })
      : getFriendFeedPosts(c.env.DB, visibleUserIds, { limit, before }),
  ]);

  const filteredPosts = rawPosts.filter((p) => !hidden.has(p.userId));
  const userById = new Map(users.map((u) => [u.id, u]));
  const drinkById = new Map(drinks.map((d) => [d.id, d]));

  const allReactions = await getFeedReactionsFor(c.env.DB, [
    ...rawLogs.map((l) => l.id),
    ...filteredPosts.map((p) => p.id),
  ]);

  const feedLogs = rawLogs.map((log) => {
    const user = userById.get(log.userId);
    const drink = drinkById.get(log.drinkId);
    return {
      id: log.id,
      userId: log.userId,
      username: user ? user.name : "Unbekannt",
      userAvatar: user ? user.avatar : null,
      drink_name: drink ? drink.name : "Unbekanntes Getränk",
      volume_ml: drink ? drink.volume : 0,
      alcohol_grams: drink
        ? Number((drink.volume * (drink.abv / 100) * 0.789).toFixed(2))
        : 0,
      is_water: drink ? drink.abv === 0 : false,
      latitude: log.latitude || null,
      longitude: log.longitude || null,
      timestamp: log.timestamp,
      type: "log",
      reactions: allReactions[log.id] || { cheers: [], fire: [], water: [] },
    };
  });

  const feedPosts = filteredPosts.map((post) => {
    const user = userById.get(post.userId);
    return {
      id: post.id,
      userId: post.userId,
      username: user ? user.name : post.userId === "system" ? "TrinkDuell" : "System",
      userAvatar: user ? user.avatar : null,
      text: post.text,
      image: post.image || null,
      timestamp: post.timestamp,
      type: "post",
      reactions: allReactions[post.id] || { cheers: [], fire: [], water: [] },
    };
  });

  const combinedFeed = [...feedLogs, ...feedPosts];
  combinedFeed.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return c.json(combinedFeed.slice(0, limit));
});

// Feed reactions
feedRoutes.post("/feed/:id/react", authenticate, async (c) => {
  const id = c.req.param("id");
  const body = getJsonBody(c);
  const emoji = body.emoji;
  if (typeof emoji !== "string" || !["cheers", "fire", "water"].includes(emoji)) {
    return c.json({ error: "Ungültige Reaktion." }, 400);
  }
  const updated = await toggleFeedReaction(
    c.env.DB,
    id,
    c.get("userId"),
    emoji as keyof FeedReactions
  );
  return c.json({ success: true, reactions: updated });
});

// GPS Map
feedRoutes.get("/map", authenticate, async (c) => {
  const userId = c.get("userId");
  const currentUser = c.get("user");
  const [mappedLogs, users, friendships, groups, hidden] = await Promise.all([
    getMapCoordinates(c.env.DB),
    getUsers(c.env.DB),
    getFriendships(c.env.DB),
    getGroups(c.env.DB),
    getBlockedUserIds(c.env.DB, userId),
  ]);

  const visibleUserIds = resolveFriendUserIds(currentUser, users, friendships);
  for (const g of groups) {
    if ((g.memberIds || []).includes(currentUser.id)) {
      for (const id of g.memberIds || []) visibleUserIds.add(id);
    }
  }
  for (const id of hidden) visibleUserIds.delete(id);

  return c.json(mappedLogs.filter((entry) => visibleUserIds.has(entry.userId)));
});

// Scoreboard
feedRoutes.get("/scoreboard", authenticate, async (c) => {
  const rawPeriod = c.req.query("period") || "all";
  const period = (SCOREBOARD_PERIODS as readonly string[]).includes(rawPeriod)
    ? rawPeriod
    : "all";
  const { since, until } = scoreboardPeriodRange(period);

  const [allUsers, hidden, stats] = await Promise.all([
    getUsers(c.env.DB),
    getBlockedUserIds(c.env.DB, c.get("userId")),
    getDrinkStatsPerUser(c.env.DB, { since, until }),
  ]);

  const users = allUsers.filter((u) => !hidden.has(u.id));
  const sortedUsers = [...users].sort((a, b) => b.points - a.points);
  const rows = sortedUsers.map((u) => {
    const progress = getUserProgress(u.points, u.level);
    const s = stats[u.id];
    return {
      id: u.id,
      username: u.name,
      points: u.points,
      avatar: u.avatar,
      title: u.title,
      rank: u.rank,
      level: u.level || 1,
      currentLevel: progress.currentLevel,
      xpForNextLevel: progress.xpForNextLevel,
      xpProgressInCurrentLevel: progress.xpProgressInCurrentLevel,
      periodCount: s ? s.count : 0,
      periodAlcoholGrams: s ? s.alcoholGrams : 0,
      periodVolume: s ? s.volume : 0,
      periodCalories: s ? s.calories : 0,
      categoryTally: s
        ? s.categoryTally
        : { Bier: 0, Wein: 0, Sekt: 0, Schnaps: 0, "Mischgetränk": 0, Alkoholfrei: 0 },
    };
  });

  return c.json({ rows, period });
});

// Posts
feedRoutes.get("/posts", authenticate, async (c) => {
  const userId = c.get("userId");
  const currentUser = c.get("user");
  const [posts, groups, events, users, friendships, hidden] = await Promise.all([
    getPosts(c.env.DB),
    getGroups(c.env.DB),
    getEvents(c.env.DB),
    getUsers(c.env.DB),
    getFriendships(c.env.DB),
    getBlockedUserIds(c.env.DB, userId),
  ]);

  const myGroupIds = new Set(
    groups.filter((g) => (g.memberIds || []).includes(userId)).map((g) => g.id)
  );
  const myEventIds = new Set(
    events.filter((e) => (e.memberIds || []).includes(userId)).map((e) => e.id)
  );
  const friendIds = resolveFriendUserIds(currentUser, users, friendships);

  return c.json(
    posts.filter((p) => {
      if (hidden.has(p.userId)) return false;
      if (p.userId === userId) return true;
      if (p.userId === "system") return true;
      if (p.contextType === "friends") return friendIds.has(p.userId);
      if (p.contextType === "group") return myGroupIds.has(p.contextId);
      if (p.contextType === "event") return myEventIds.has(p.contextId);
      return false;
    })
  );
});

feedRoutes.post("/posts", authenticate, async (c) => {
  const userId = c.get("userId");
  const body = getJsonBody(c);
  const { contextType, contextId, image } = body;

  if (!contextType || !contextId || typeof contextType !== "string" || typeof contextId !== "string") {
    return c.json({ error: "Kontext fehlt." }, 400);
  }

  const textCheck = validateText(body.text, "Beitrag", { max: LIMITS.postText.max });
  if (!textCheck.ok) {
    return c.json({ error: textCheck.error }, 400);
  }

  let validatedImage: string | null = null;
  if (image !== undefined && image !== null && image !== "") {
    const imageCheck = validateImageReference(c.env, image, userId);
    if (!imageCheck.ok) return c.json({ error: imageCheck.error }, 400);
    validatedImage = imageCheck.value;
  }

  if (contextType === "friends") {
    if (contextId !== userId) {
      return c.json({ error: "Du kannst nur in deinem eigenen Namen posten." }, 403);
    }
  } else if (contextType === "group") {
    if (!(await getGroupIfMember(c.env.DB, contextId, userId))) {
      return c.json({ error: "Du bist kein Mitglied dieser Gruppe." }, 403);
    }
  } else if (contextType === "event") {
    const events = await getEvents(c.env.DB);
    const event = events.find((e) => e.id === contextId);
    if (!event || !(event.memberIds || []).includes(userId)) {
      return c.json({ error: "Du nimmst an diesem Event nicht teil." }, 403);
    }
  } else {
    return c.json({ error: "Unbekannter Kontext-Typ." }, 400);
  }

  const newPost: DbPost = {
    id: generateUniqueId("post"),
    userId,
    text: textCheck.value,
    contextType,
    contextId,
    image: validatedImage,
    timestamp: new Date().toISOString(),
  };

  await savePost(c.env.DB, newPost);
  return c.json(newPost, 201);
});

feedRoutes.delete("/posts/:id", authenticate, async (c) => {
  const postId = c.req.param("id");
  const userId = c.get("userId");

  const posts = await getPosts(c.env.DB);
  const post = posts.find((p) => p.id === postId);
  if (!post) {
    return c.json({ error: "Beitrag nicht gefunden." }, 404);
  }
  if (post.userId !== userId) {
    return c.json({ error: "Du kannst nur eigene Beiträge löschen." }, 403);
  }

  await deletePost(c.env.DB, post.id);

  if (post.image && isOwnStorageUrl(c.env, post.image, userId)) {
    const key = keyFromPublicUrl(c.env, post.image);
    if (key) {
      c.executionCtx.waitUntil(deleteObject(c.env, key));
    }
  }

  return c.json({ success: true });
});
