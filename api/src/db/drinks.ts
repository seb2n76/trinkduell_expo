/**
 * D1-Datenzugriff fuer den Getraenkekatalog und die persoenliche Schnellwahl.
 */

import type { DbDrink } from "../types";
import { recalculateAllUsers } from "./users";

// Startbelegung der drei Schnellwahl-Slots (muss zu QUICK_PICK_SLOTS im Client passen).
export const DEFAULT_QUICK_PICKS = [
  "drink-beer-helles",
  "drink-wine-white",
  "drink-water-glass",
];

interface RawDrinkRow {
  id: string;
  name: string;
  category: string;
  volume: number;
  abv: number;
  calories: number;
  created_by: string | null;
  ean: string | null;
  hidden: number;
}

function mapDrinkRow(row: RawDrinkRow): DbDrink {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    volume: Number(row.volume),
    abv: Number(row.abv),
    calories: Number(row.calories ?? 0),
    createdBy: row.created_by || null,
    ean: row.ean || null,
    hidden: Boolean(row.hidden),
  };
}

export async function getDrinks(db: D1Database): Promise<DbDrink[]> {
  const res = await db.prepare("SELECT * FROM drinks").all<RawDrinkRow>();
  return (res.results || []).map(mapDrinkRow);
}

export async function getDrinkById(db: D1Database, drinkId: string): Promise<DbDrink | null> {
  const row = await db
    .prepare("SELECT * FROM drinks WHERE id = ?1")
    .bind(drinkId)
    .first<RawDrinkRow>();
  return row ? mapDrinkRow(row) : null;
}

export async function getDrinkByEan(db: D1Database, ean: string): Promise<DbDrink | null> {
  const row = await db
    .prepare("SELECT * FROM drinks WHERE ean = ?1")
    .bind(ean)
    .first<RawDrinkRow>();
  return row ? mapDrinkRow(row) : null;
}

export async function saveDrink(db: D1Database, drink: DbDrink): Promise<void> {
  // created_by und ean werden nur beim INSERT gesetzt und bleiben beim UPDATE
  // unveraendert (Besitzschutz und Barcode-Stabilitaet).
  await db
    .prepare(
      `INSERT INTO drinks (id, name, category, volume, abv, calories, created_by, ean, hidden)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
       ON CONFLICT (id) DO UPDATE SET
         name = ?2, category = ?3, volume = ?4, abv = ?5, calories = ?6, hidden = ?9`
    )
    .bind(
      drink.id,
      drink.name,
      drink.category,
      drink.volume,
      drink.abv,
      drink.calories,
      drink.createdBy || null,
      drink.ean || null,
      drink.hidden ? 1 : 0
    )
    .run();
}

export async function deleteDrink(db: D1Database, drinkId: string): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM drink_logs WHERE drink_id = ?1").bind(drinkId),
    db.prepare("DELETE FROM drinks WHERE id = ?1").bind(drinkId),
  ]);
  await recalculateAllUsers(db);
}

export async function adminUpdateDrink(
  db: D1Database,
  drinkId: string,
  updates: Partial<{
    name: string;
    category: string;
    volume: number;
    abv: number;
    calories: number;
    ean: string | null;
    hidden: boolean;
  }>
): Promise<DbDrink | null> {
  const current = await getDrinkById(db, drinkId);
  if (!current) return null;

  const next: DbDrink = {
    id: current.id,
    name: updates.name !== undefined ? updates.name : current.name,
    category: updates.category !== undefined ? updates.category : current.category,
    volume: updates.volume !== undefined ? Number(updates.volume) : current.volume,
    abv: updates.abv !== undefined ? Number(updates.abv) : current.abv,
    calories: updates.calories !== undefined ? Number(updates.calories) : current.calories,
    createdBy: current.createdBy,
    ean: updates.ean !== undefined ? updates.ean : current.ean,
    hidden: updates.hidden !== undefined ? Boolean(updates.hidden) : current.hidden,
  };

  await db
    .prepare(
      "UPDATE drinks SET name = ?1, category = ?2, volume = ?3, abv = ?4, calories = ?5, ean = ?6, hidden = ?7 WHERE id = ?8"
    )
    .bind(
      next.name,
      next.category,
      next.volume,
      next.abv,
      next.calories,
      next.ean,
      next.hidden ? 1 : 0,
      drinkId
    )
    .run();

  return next;
}

export async function getUserDrinkIds(db: D1Database, userId: string): Promise<string[]> {
  const flag = await db
    .prepare("SELECT quick_picks_set FROM users WHERE id = ?1")
    .bind(userId)
    .first<{ quick_picks_set: number }>();
  if (!flag || !flag.quick_picks_set) return [...DEFAULT_QUICK_PICKS];

  const res = await db
    .prepare("SELECT drink_id FROM user_drinks WHERE user_id = ?1 ORDER BY position ASC")
    .bind(userId)
    .all<{ drink_id: string }>();
  return (res.results || []).map((r) => r.drink_id);
}

export async function setUserDrinkIds(
  db: D1Database,
  userId: string,
  drinkIds: string[]
): Promise<void> {
  const statements: D1PreparedStatement[] = [
    db.prepare("DELETE FROM user_drinks WHERE user_id = ?1").bind(userId),
  ];
  for (let i = 0; i < drinkIds.length; i++) {
    statements.push(
      db
        .prepare(
          `INSERT INTO user_drinks (user_id, drink_id, position)
           VALUES (?1, ?2, ?3)
           ON CONFLICT (user_id, drink_id) DO UPDATE SET position = ?3`
        )
        .bind(userId, drinkIds[i], i)
    );
  }
  statements.push(
    db.prepare("UPDATE users SET quick_picks_set = 1 WHERE id = ?1").bind(userId)
  );
  await db.batch(statements);
}
