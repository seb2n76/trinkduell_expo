/**
 * Punkte-, Level-, Rang- und Erfolgsberechnung — 1:1 aus server/db.js.
 */

import type { Achievement, DbDrink, DbGroup, DbLog, DbUser, UserProgress } from "../types";

export function calculateAlcoholGrams(volumeMl: number, abv: number): number {
  return volumeMl * (abv / 100) * 0.789;
}

export function getCumulativeXpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) {
    total += Math.floor(Math.pow(l, 1.5) * 100);
  }
  return total;
}

export function getUserProgress(points: number, level: number): UserProgress {
  const currentLevel = level || 1;
  const startXp = getCumulativeXpForLevel(currentLevel);
  const nextXp = Math.floor(Math.pow(currentLevel, 1.5) * 100);
  const endXp = startXp + nextXp;

  const isLocked = points >= endXp;
  const xpProgressInCurrentLevel = isLocked ? nextXp - 1 : points - startXp;

  return {
    currentLevel,
    xpForNextLevel: nextXp,
    xpProgressInCurrentLevel: Math.max(0, xpProgressInCurrentLevel),
    isLocked,
  };
}

export function getTitleForLevel(lvl: number): string {
  if (lvl >= 100) return "Stammtisch-Legende";
  if (lvl >= 10) return "Braumeister";
  if (lvl >= 2) return "Trink-Anfänger";
  return "Neuling";
}

interface SettlementRow {
  user_id: string;
  room_code: string;
  points: number;
  timestamp: string;
}

export async function recalculateUserStats(
  db: D1Database,
  user: DbUser,
  userLogs: DbLog[],
  drinksById: Map<string, DbDrink>,
  groups: DbGroup[],
  preloadedSettlements?: SettlementRow[]
): Promise<DbUser> {
  let totalAlcohol = 0;
  let beerCount = 0;
  const loggedCategories = new Set<string>();
  const loggedDrinkIds = new Set<string>();
  let hasAlcoholBeforeNoon = false;
  let hasDrinkBetween2and5 = false;

  for (const log of userLogs) {
    const drink = drinksById.get(log.drinkId);
    if (!drink) continue;

    const grams = calculateAlcoholGrams(drink.volume, drink.abv);
    totalAlcohol += grams;
    loggedCategories.add(drink.category);
    loggedDrinkIds.add(drink.id);

    if (drink.category === "Bier") {
      beerCount++;
    }

    const logTime = new Date(log.timestamp);
    const hour = logTime.getHours();

    if (hour >= 2 && hour < 5) {
      hasDrinkBetween2and5 = true;
    }

    if (drink.abv > 0 && hour >= 6 && hour < 12) {
      hasAlcoholBeforeNoon = true;
    }
  }

  const totalDrinksCount = userLogs.length;
  const totalPoints = totalDrinksCount * 10 + Math.round(totalAlcohol * 2);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const monthlyLogsCount = userLogs.filter((log) => {
    const d = new Date(log.timestamp);
    return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
  }).length;

  let rank = "Unranked";
  if (monthlyLogsCount >= 100) rank = "Diamant";
  else if (monthlyLogsCount >= 75) rank = "Platin";
  else if (monthlyLogsCount >= 50) rank = "Gold";
  else if (monthlyLogsCount >= 25) rank = "Silber";
  else if (monthlyLogsCount >= 10) rank = "Bronze";

  const activeAchievements: Achievement[] = [...(user.achievements || [])];
  const unlockAchievement = (id: string) => {
    if (!activeAchievements.some((a) => a.id === id)) {
      activeAchievements.push({
        id,
        unlockedAt: new Date().toISOString(),
      });
    }
  };

  if (totalDrinksCount >= 1) unlockAchievement("FIRST_DRINK");
  if (loggedCategories.size >= 3) unlockAchievement("SOMMELIER");
  if (hasDrinkBetween2and5) unlockAchievement("NACHTEULE");
  if (beerCount >= 5) unlockAchievement("BRAUMEISTER");
  if (beerCount >= 50) unlockAchievement("STAMMGAST");
  if (hasAlcoholBeforeNoon) unlockAchievement("FRUEHSCHOPPEN");
  if (loggedDrinkIds.size >= 10) unlockAchievement("SAMMLER");

  const isAdmin = groups.some((g) => g.adminId === user.id);
  if (isAdmin) unlockAchievement("ANFUEHRER");

  // Spiel-Erfolge
  let userSettlements: SettlementRow[];
  if (preloadedSettlements) {
    userSettlements = preloadedSettlements;
  } else {
    const res = await db
      .prepare("SELECT user_id, room_code, points, timestamp FROM game_settlements WHERE user_id = ?1")
      .bind(user.id)
      .all<SettlementRow>();
    userSettlements = res.results || [];
  }

  const completedRounds = userSettlements.length;
  if (completedRounds >= 1) unlockAchievement("GAME_FIRST_ROUND");
  if (completedRounds >= 5) unlockAchievement("GAME_FIVE_ROUNDS");
  if (completedRounds >= 10) unlockAchievement("GAME_TEN_ROUNDS");
  if ((user.gamePoints || 0) >= 100) unlockAchievement("GAME_HUNDRED_XP");

  const dayPoints: Record<string, number> = {};
  for (const s of userSettlements) {
    const day = s.timestamp ? s.timestamp.slice(0, 10) : "";
    if (day) dayPoints[day] = (dayPoints[day] || 0) + (s.points || 0);
  }
  if (Object.values(dayPoints).some((total) => total >= 300)) {
    unlockAchievement("GAME_DAILY_CAP");
  }

  const distinctRooms = new Set(userSettlements.map((s) => s.room_code));
  if (distinctRooms.size >= 3) {
    unlockAchievement("GAME_MASTER");
  }

  // Getraenke-XP plus Spiel-XP (getrennt gehalten, damit Neuberechnung keine
  // Spiel-Punkte ueberschreibt).
  user.points = totalPoints + (user.gamePoints || 0);
  user.alcoholGrams = Number(totalAlcohol.toFixed(2));
  user.rank = rank;
  user.achievements = activeAchievements;

  // Level-Up Sperre & Pflichtaufgabe
  if (!user.level) user.level = 1;
  const startXp = getCumulativeXpForLevel(user.level);
  const nextXp = Math.floor(Math.pow(user.level, 1.5) * 100);
  const nextLevelThreshold = startXp + nextXp;

  if (user.points >= nextLevelThreshold) {
    user.points = nextLevelThreshold;
    if (!user.active_quest) {
      const quests = [
        "Lade ein Bild mit Freunden hoch",
        "Küsse einen Mitspieler",
        "Trinke ein Zwischenwasser",
        "Finde jemanden, der mit dir anstößt",
        "Trinke ein alkoholfreies Getränk",
        "Mach ein Kompliment an einen Mitspieler",
      ];
      user.active_quest = quests[Math.floor(Math.random() * quests.length)];
    }
  }

  user.title = getTitleForLevel(user.level);
  user.selected_title = user.title;

  return user;
}
