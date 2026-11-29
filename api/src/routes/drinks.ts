/**
 * Getraenkekatalog-Routen inkl. Barcode-Suche (EAN-8 / EAN-13).
 *
 * `/ean/:ean` steht bewusst vor `/:id` (Falle 3.1).
 */

import { Hono } from "hono";
import type { AppEnv, DbDrink } from "../types";
import { authenticate, getJsonBody } from "../middleware";
import { isDrinkVisibleTo } from "./users";
import { generateUniqueId, LIMITS, validateEan, validateText } from "../validation";
import { deleteDrink, getDrinkByEan, getDrinkById, getDrinks, saveDrink } from "../db/drinks";
import { hasForeignLogsForDrink } from "../db/logs";

export const drinkRoutes = new Hono<AppEnv>();

// Get All visible drinks
drinkRoutes.get("/", authenticate, async (c) => {
  const drinks = await getDrinks(c.env.DB);
  const userId = c.get("userId");
  return c.json(drinks.filter((d) => isDrinkVisibleTo(d, userId)));
});

// Look up a scanned barcode (MUST stay above /:id)
drinkRoutes.get("/ean/:ean", authenticate, async (c) => {
  const check = validateEan(c.req.param("ean"));
  if (!check.ok) {
    return c.json({ error: check.error }, 400);
  }

  const drink = await getDrinkByEan(c.env.DB, check.value);
  if (!drink) {
    return c.json({ error: "Barcode noch nicht bekannt.", ean: check.value }, 404);
  }

  return c.json(drink);
});

// Create Custom Drink
drinkRoutes.post("/", authenticate, async (c) => {
  const body = getJsonBody(c);
  const { category, volume, abv, calories } = body;

  if (!category || !volume || abv === undefined) {
    return c.json({ error: "Name, Kategorie, Volumen und Alkoholgehalt fehlen." }, 400);
  }

  const nameCheck = validateText(body.name, "Getränkename", LIMITS.drinkName);
  if (!nameCheck.ok) return c.json({ error: nameCheck.error }, 400);

  const categoryCheck = validateText(category, "Kategorie", { max: 30 });
  if (!categoryCheck.ok) return c.json({ error: categoryCheck.error }, 400);

  const volNum = Number.parseInt(String(volume), 10);
  const abvNum = Number.parseFloat(String(abv));
  const calNum = calories ? Number.parseInt(String(calories), 10) : 0;

  if (!Number.isFinite(volNum) || volNum <= 0 || volNum > 3000) {
    return c.json({ error: "Anti-Cheat: Ungültiges Volumen oder Alkoholgehalt!" }, 400);
  }
  if (!Number.isFinite(abvNum) || abvNum < 0 || abvNum > 100) {
    return c.json({ error: "Anti-Cheat: Ungültiges Volumen oder Alkoholgehalt!" }, 400);
  }
  if (!Number.isFinite(calNum) || calNum < 0 || calNum > 10000) {
    return c.json({ error: "Ungültige Kalorienangabe." }, 400);
  }

  let ean: string | null = null;
  if (body.ean !== undefined && body.ean !== null && body.ean !== "") {
    const eanCheck = validateEan(body.ean);
    if (!eanCheck.ok) return c.json({ error: eanCheck.error }, 400);
    ean = eanCheck.value;

    const existing = await getDrinkByEan(c.env.DB, ean);
    if (existing) {
      return c.json(existing, 200);
    }
  }

  const newDrink: DbDrink = {
    id: generateUniqueId("drink"),
    name: nameCheck.value,
    category: categoryCheck.value,
    volume: volNum,
    abv: abvNum,
    calories: calNum,
    createdBy: c.get("userId"),
    ean,
    hidden: false,
  };

  await saveDrink(c.env.DB, newDrink);
  return c.json(newDrink, 201);
});

// Delete Custom Drink
drinkRoutes.delete("/:id", authenticate, async (c) => {
  const drinkId = c.req.param("id");
  const userId = c.get("userId");

  const drink = await getDrinkById(c.env.DB, drinkId);
  if (!drink) {
    return c.json({ error: "Getränk nicht gefunden." }, 404);
  }
  if (!drink.createdBy) {
    return c.json(
      { error: "Getränke aus dem Standard-Katalog können nicht gelöscht werden." },
      403
    );
  }
  if (drink.createdBy !== userId) {
    return c.json({ error: "Du kannst nur selbst angelegte Getränke löschen." }, 403);
  }

  if (await hasForeignLogsForDrink(c.env.DB, drink.id, userId)) {
    return c.json(
      {
        error:
          "Dieses Getränk wurde bereits von anderen eingetragen und kann nicht mehr gelöscht werden.",
      },
      409
    );
  }

  await deleteDrink(c.env.DB, drinkId);
  return c.json({ success: true });
});
