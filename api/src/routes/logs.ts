/**
 * Getraenke-Logs (nur eigene Historie, niemals GPS-Koordinaten auf GET /api/logs).
 */

import { Hono } from "hono";
import type { AppEnv, DbLog } from "../types";
import { authenticate, getJsonBody } from "../middleware";
import { generateUniqueId, LIMITS, validateText } from "../validation";
import { getDrinks, saveDrink } from "../db/drinks";
import { deleteLog, getLogById, getLogsForUser, saveLog } from "../db/logs";

export const logRoutes = new Hono<AppEnv>();

const LOG_HISTORY_LIMIT = 500;

logRoutes.get("/", authenticate, async (c) => {
  const logs = await getLogsForUser(c.env.DB, c.get("userId"), { limit: LOG_HISTORY_LIMIT });
  return c.json(
    logs.map(({ latitude: _lat, longitude: _lng, ...log }) => log)
  );
});

logRoutes.post("/", authenticate, async (c) => {
  const body = getJsonBody(c);
  const {
    drinkId,
    eventId,
    timestamp,
    latitude,
    longitude,
    lat,
    lng,
    drink_name,
    volume_ml,
    alcohol_grams,
    is_water,
  } = body;

  let resolvedDrinkId = typeof drinkId === "string" ? drinkId : "";
  let resolvedVolume = Number(volume_ml) || 0;
  let resolvedAbv = 0;

  if (resolvedDrinkId) {
    const drinks = await getDrinks(c.env.DB);
    const drink = drinks.find((d) => d.id === resolvedDrinkId);
    if (drink) {
      resolvedVolume = drink.volume;
      resolvedAbv = drink.abv;
    }
  } else if (volume_ml) {
    const vol = Number(volume_ml);
    const grams = Number(alcohol_grams) || 0;
    resolvedAbv = vol > 0 ? (grams / 0.789 / vol) * 100 : 0;
  }

  if (
    !Number.isFinite(resolvedVolume) ||
    resolvedVolume < 0 ||
    resolvedVolume > 3000 ||
    !Number.isFinite(resolvedAbv) ||
    resolvedAbv < 0 ||
    resolvedAbv > 100
  ) {
    return c.json({ error: "Anti-Cheat: Ungültiges Volumen oder Alkoholgehalt!" }, 400);
  }

  if (!resolvedDrinkId && drink_name) {
    const nameCheck = validateText(drink_name, "Getränkename", LIMITS.drinkName);
    if (!nameCheck.ok) return c.json({ error: nameCheck.error }, 400);

    const drinks = await getDrinks(c.env.DB);
    let drink = drinks.find(
      (d) =>
        d.name.toLowerCase() === nameCheck.value.toLowerCase() &&
        d.volume === Number(volume_ml)
    );
    if (!drink) {
      const vol = Number(volume_ml);
      const grams = Number(alcohol_grams) || 0;
      const abv = vol > 0 ? (grams / 0.789 / vol) * 100 : 0;
      drink = {
        id: generateUniqueId("drink"),
        name: nameCheck.value,
        category: is_water ? "Alkoholfrei" : "Bier",
        volume: vol || 330,
        abv: Number(abv.toFixed(2)),
        calories: 0,
        createdBy: c.get("userId"),
        ean: null,
        hidden: false,
      };
      await saveDrink(c.env.DB, drink);
    }
    resolvedDrinkId = drink.id;
  }

  if (!resolvedDrinkId) {
    return c.json({ error: "drinkId oder drink_name wird benötigt." }, 400);
  }

  const now = Date.now();
  const MAX_BACKDATE_MS = 30 * 24 * 60 * 60 * 1000;
  const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
  let resolvedTimestamp = new Date().toISOString();
  if (timestamp !== undefined && timestamp !== null) {
    const parsed = new Date(String(timestamp)).getTime();
    if (
      !Number.isFinite(parsed) ||
      parsed > now + MAX_CLOCK_SKEW_MS ||
      parsed < now - MAX_BACKDATE_MS
    ) {
      return c.json({ error: "Ungültiger Zeitstempel." }, 400);
    }
    resolvedTimestamp = new Date(parsed).toISOString();
  }

  const rawLatitude = latitude !== undefined && latitude !== null ? latitude : lat;
  const rawLongitude = longitude !== undefined && longitude !== null ? longitude : lng;
  let resolvedLatitude: number | null = null;
  let resolvedLongitude: number | null = null;
  if (
    rawLatitude !== undefined &&
    rawLatitude !== null &&
    rawLongitude !== undefined &&
    rawLongitude !== null
  ) {
    const latNum = Number(rawLatitude);
    const lngNum = Number(rawLongitude);
    if (
      !Number.isFinite(latNum) ||
      latNum < -90 ||
      latNum > 90 ||
      !Number.isFinite(lngNum) ||
      lngNum < -180 ||
      lngNum > 180
    ) {
      return c.json({ error: "Ungültige Koordinaten." }, 400);
    }
    resolvedLatitude = latNum;
    resolvedLongitude = lngNum;
  }

  const newLog: DbLog = {
    id: generateUniqueId("log"),
    drinkId: resolvedDrinkId,
    userId: c.get("userId"),
    eventId: typeof eventId === "string" ? eventId : undefined,
    timestamp: resolvedTimestamp,
    latitude: resolvedLatitude,
    longitude: resolvedLongitude,
  };

  await saveLog(c.env.DB, newLog);
  return c.json({ success: true, log: newLog }, 201);
});

logRoutes.delete("/:id", authenticate, async (c) => {
  const logId = c.req.param("id");
  const log = await getLogById(c.env.DB, logId);
  if (!log) {
    return c.json({ error: "Eintrag nicht gefunden." }, 404);
  }
  if (log.userId !== c.get("userId")) {
    return c.json({ error: "Du kannst nur deine eigenen Einträge löschen." }, 403);
  }

  await deleteLog(c.env.DB, logId);
  return c.json({ success: true });
});
