/**
 * Blockieren & Melden (Store-Pflicht fuer nutzergenerierte Inhalte) sowie
 * Moderations-Routen fuer Meldungen.
 */

import { Hono } from "hono";
import type { AppEnv, DbReport } from "../types";
import { authenticate, getJsonBody, requireModerator } from "../middleware";
import { HOUR, rateLimit } from "../rateLimit";
import { generateUniqueId, validateText } from "../validation";
import { getUserById, getUsers } from "../db/users";
import {
  deleteBlock,
  deleteFriendship,
  getBlocks,
  getReports,
  saveBlock,
  saveReport,
  setReportStatus,
} from "../db/social";
import { getPosts } from "../db/feed";
import { getDirectMessages } from "../db/messages";

const REPORT_REASONS = ["belaestigung", "spam", "unangemessen", "fake", "sonstiges"];
const REPORT_STATUS = ["open", "resolved", "dismissed"];

export const moderationRoutes = new Hono<AppEnv>();

// Blocks
moderationRoutes.get("/blocks", authenticate, async (c) => {
  const userId = c.get("userId");
  const [blocks, users] = await Promise.all([getBlocks(c.env.DB), getUsers(c.env.DB)]);
  const mine = blocks.filter((b) => b.blockerId === userId);
  const byId = new Map(users.map((u) => [u.id, u]));

  return c.json(
    mine.map((b) => {
      const blockedUser = byId.get(b.blockedId);
      return {
        id: b.id,
        userId: b.blockedId,
        username: blockedUser ? blockedUser.name : "Unbekannt",
        avatar: blockedUser ? blockedUser.avatar || null : null,
        timestamp: b.timestamp,
      };
    })
  );
});

moderationRoutes.post("/blocks", authenticate, async (c) => {
  const requesterId = c.get("userId");
  const requester = c.get("user");
  const body = getJsonBody(c);
  const targetUserId = body.userId;

  if (!targetUserId || typeof targetUserId !== "string") {
    return c.json({ error: "userId fehlt." }, 400);
  }
  if (targetUserId === requesterId) {
    return c.json({ error: "Du kannst dich nicht selbst blockieren." }, 400);
  }

  const target = await getUserById(c.env.DB, targetUserId);
  if (!target) {
    return c.json({ error: "Benutzer nicht gefunden." }, 404);
  }

  await saveBlock(c.env.DB, {
    id: generateUniqueId("block"),
    blockerId: requesterId,
    blockedId: targetUserId,
    timestamp: new Date().toISOString(),
  });

  await deleteFriendship(c.env.DB, requester.name, target.name);
  return c.json({ success: true }, 201);
});

moderationRoutes.delete("/blocks/:userId", authenticate, async (c) => {
  await deleteBlock(c.env.DB, c.get("userId"), c.req.param("userId"));
  return c.json({ success: true });
});

// Create Report
moderationRoutes.post(
  "/reports",
  authenticate,
  rateLimit({ scope: "report", ipMax: 60, windowMs: HOUR }),
  async (c) => {
    const requesterId = c.get("userId");
    const requester = c.get("user");
    const body = getJsonBody(c);
    const { reportedUserId, contentType, contentId, reason, details } = body;

    if (typeof reason !== "string" || !REPORT_REASONS.includes(reason)) {
      return c.json({ error: "Bitte wähle einen gültigen Meldegrund." }, 400);
    }
    if (typeof contentType !== "string" || !["user", "post", "message"].includes(contentType)) {
      return c.json({ error: "Unbekannter Inhaltstyp." }, 400);
    }

    let detailsText: string | null = null;
    if (details !== undefined && details !== null && details !== "") {
      const check = validateText(details, "Beschreibung", { max: 1000 });
      if (!check.ok) return c.json({ error: check.error }, 400);
      detailsText = check.value;
    }

    const users = await getUsers(c.env.DB);
    const reported = users.find((u) => u.id === reportedUserId);
    if (!reported) {
      return c.json({ error: "Gemeldeter Benutzer nicht gefunden." }, 404);
    }
    if (reported.id === requesterId) {
      return c.json({ error: "Du kannst dich nicht selbst melden." }, 400);
    }

    const resolvedContentId = typeof contentId === "string" ? contentId : null;
    let excerpt: string | null = null;
    if (contentType === "post" && resolvedContentId) {
      const post = (await getPosts(c.env.DB)).find((p) => p.id === resolvedContentId);
      if (post) excerpt = String(post.text).slice(0, 500);
    } else if (contentType === "message" && resolvedContentId) {
      const messages = await getDirectMessages(c.env.DB, requesterId, reported.id);
      const message = messages.find((m) => m.id === resolvedContentId);
      if (message) excerpt = String(message.content).slice(0, 500);
    }

    const report: DbReport = {
      id: generateUniqueId("report"),
      reporterId: requesterId,
      reportedUserId: reported.id,
      reportedUsername: reported.name,
      contentType,
      contentId: resolvedContentId,
      contentExcerpt: excerpt,
      reason,
      details: detailsText,
      status: "open",
      timestamp: new Date().toISOString(),
    };

    await saveReport(c.env.DB, report);

    console.warn(
      `[TrinkDuell] MELDUNG (${reason}) gegen "${reported.name}" von "${requester.name}" ` +
        `— Typ: ${contentType}${resolvedContentId ? `, Inhalt: ${resolvedContentId}` : ""}` +
        `${detailsText ? `, Beschreibung: ${detailsText}` : ""}` +
        `${excerpt ? `, Auszug: "${excerpt.slice(0, 120)}"` : ""}`
    );

    return c.json({ success: true }, 201);
  }
);

// List Reports (moderator only)
moderationRoutes.get("/reports", authenticate, requireModerator, async (c) => {
  const status = c.req.query("status");
  if (status !== undefined && !REPORT_STATUS.includes(status)) {
    return c.json({ error: "Unbekannter Status." }, 400);
  }

  const [reports, users] = await Promise.all([getReports(c.env.DB), getUsers(c.env.DB)]);
  const namen = new Map(users.map((u) => [u.id, u.name]));
  const gefiltert = status ? reports.filter((r) => r.status === status) : reports;

  return c.json({
    counts: {
      open: reports.filter((r) => r.status === "open").length,
      resolved: reports.filter((r) => r.status === "resolved").length,
      dismissed: reports.filter((r) => r.status === "dismissed").length,
    },
    reports: gefiltert.map((r) => ({
      ...r,
      reporterName: r.reporterId ? namen.get(r.reporterId) || "Gelöschtes Konto" : "Gelöschtes Konto",
      reportedName: r.reportedUserId
        ? namen.get(r.reportedUserId) || r.reportedUsername || "Gelöschtes Konto"
        : r.reportedUsername || "Gelöschtes Konto",
    })),
  });
});

// Update Report status (moderator only)
moderationRoutes.patch("/reports/:id", authenticate, requireModerator, async (c) => {
  const body = getJsonBody(c);
  const status = body.status;
  if (typeof status !== "string" || !REPORT_STATUS.includes(status)) {
    return c.json({ error: "Unbekannter Status." }, 400);
  }

  const reportId = c.req.param("id");
  const reports = await getReports(c.env.DB);
  const report = reports.find((r) => r.id === reportId);
  if (!report) {
    return c.json({ error: "Meldung nicht gefunden." }, 404);
  }

  await setReportStatus(c.env.DB, report.id, status);
  console.log(
    `[TrinkDuell] MODERATION: ${c.get("user").name} setzt Meldung ${report.id} auf "${status}".`
  );

  return c.json({ success: true, id: report.id, status });
});
