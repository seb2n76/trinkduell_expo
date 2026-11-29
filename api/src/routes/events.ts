/**
 * Event-Routen: eigene Events, Event anlegen, per Einladungscode beitreten.
 */

import { Hono } from "hono";
import type { AppEnv, DbEvent } from "../types";
import { authenticate, getJsonBody } from "../middleware";
import { generateInviteCode, generateUniqueId, LIMITS, validateText } from "../validation";
import { getEvents, saveEvent } from "../db/social";

export const eventRoutes = new Hono<AppEnv>();

eventRoutes.get("/", authenticate, async (c) => {
  const userId = c.get("userId");
  const events = await getEvents(c.env.DB);
  return c.json(events.filter((e) => (e.memberIds || []).includes(userId)));
});

eventRoutes.post("/", authenticate, async (c) => {
  const userId = c.get("userId");
  const body = getJsonBody(c);
  const { durationHours } = body;

  const nameCheck = validateText(body.name, "Eventname", LIMITS.eventName);
  if (!nameCheck.ok) {
    return c.json({ error: nameCheck.error }, 400);
  }

  const hours = Number.parseInt(String(durationHours), 10);
  if (!Number.isFinite(hours) || hours < 1 || hours > 168) {
    return c.json({ error: "Eventdauer muss zwischen 1 und 168 Stunden liegen." }, 400);
  }

  const newEvent: DbEvent = {
    id: generateUniqueId("event"),
    name: nameCheck.value,
    creatorId: userId,
    inviteCode: generateInviteCode(),
    memberIds: [userId],
    endTimestamp: new Date(Date.now() + hours * 60 * 60 * 1000).toISOString(),
  };

  await saveEvent(c.env.DB, newEvent);
  return c.json(newEvent, 201);
});

eventRoutes.post("/join", authenticate, async (c) => {
  const userId = c.get("userId");
  const body = getJsonBody(c);
  const code = body.code;

  if (typeof code !== "string" || !code.trim() || code.length > 32) {
    return c.json({ error: "Einladungscode fehlt oder ist ungültig." }, 400);
  }

  const events = await getEvents(c.env.DB);
  const event = events.find((e) => e.inviteCode === code.trim().toUpperCase());
  if (!event) {
    return c.json({ error: "Ungültiger Code. Event nicht gefunden." }, 404);
  }

  if (!event.memberIds.includes(userId)) {
    event.memberIds.push(userId);
    await saveEvent(c.env.DB, event);
  }

  return c.json(event);
});
