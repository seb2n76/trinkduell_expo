import React, { useState, useCallback, useMemo } from "react";
import {
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Modal,
  Alert,
  useWindowDimensions,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";

import { apiService } from "@/services/api";
import { triggerHaptic } from "@/services/haptics";
import { User, Drink, DrinkLog, Duel, GroupQuest, calculateAlcoholGrams, getCumulativeXpForLevel } from "@/services/mockData";
import { Ionicons } from "@expo/vector-icons";
import { FloatingPointItem, FloatingPointItemType } from "@/components/FloatingPoints";
import { AchievementModal } from "@/components/AchievementModal";
import { useAuth } from "../_layout";
import {
  getCoordinatesForDrinkLog,
  getCurrentCoordinates,
  getLocationMode,
  DEFAULT_LOCATION_MODE,
  type LocationMode,
  type Coordinates,
} from "@/services/location";
import { KeyboardSheet, SHEET_ANIMATION } from "@/components/KeyboardSafe";
import { useThemeColors, type ThemeColors } from "@/services/theme";
import {
  Badge,
  Button,
  SectionHeader,
  SheetHeader,
  StickerSurface,
  TextField,
  useStickerShadow,
  type StickerTone,
} from "@/components/ui";
// Lazy on purpose: the camera module is only needed once someone taps
// "Scannen", and it has no business in the bundle everyone loads first.
const BarcodeScanner = React.lazy(() => import("@/components/BarcodeScanner"));

// Seitengrund und Kartenflaeche kommen aus dem Theme. Vorher standen hier
// zwei feste Navy-Toene (#0B111E / #161F30) — die blieben im Hell-Modus
// dunkel und waren der einzige Screen, auf dem das noch auffiel.

/**
 * Vier Reiter statt sechs Kategorien.
 *
 * Der Datentyp kennt sechs (`Drink["category"]`), die Oberfläche zeigt vier —
 * Sekt geht zu den Weinen, Schnaps zu den Mischgetränken. Sonst hätte man
 * zwei Reiter mit je zwei Einträgen, und genau diese Zersplitterung war der
 * Grund, die Kategorie-Reiter beim letzten Umbau ganz zu streichen.
 */
const CATEGORY_TABS = [
  { key: "bier", label: "Biere", plural: "Biere", icon: "beer" as const, accent: "#FFC93C", matches: ["Bier"] },
  { key: "wein", label: "Weine", plural: "Weine und Sekt", icon: "wine" as const, accent: "#FF9BCB", matches: ["Wein", "Sekt"] },
  { key: "mix", label: "Cocktails", plural: "Cocktails und Shots", icon: "flask" as const, accent: "#B9C4FF", matches: ["Mischgetränk", "Schnaps"] },
  { key: "frei", label: "Alkoholfrei", plural: "alkoholfreien Getränke", icon: "water" as const, accent: "#3DD598", matches: ["Alkoholfrei"] },
] as const;

type CategoryKey = (typeof CATEGORY_TABS)[number]["key"];

const FAV_STICKER_TONES: StickerTone[] = ["pink", "sky", "mint"];
const FAV_STICKER_TILTS = [-1.8, 1.4, -1.0];

function drinkIonicon(category: string): keyof typeof Ionicons.glyphMap {
  switch (category) {
    case "Bier":
      return "beer";
    case "Wein":
    case "Sekt":
      return "wine";
    case "Schnaps":
    case "Mischgetränk":
      return "flask";
    default:
      return "water";
  }
}

/** Wie viele Karten ein Reiter zeigt, bevor auf die Suche verwiesen wird. */
const CARDS_PER_CATEGORY = 3;

/** Slots in der persönlichen Schnellwahl. */
const QUICK_PICK_SLOTS = 3;

/**
 * Standard-Portionsgrößen pro Kategorie für das Schnellwahl-Options-Sheet.
 */
const getVolumePresets = (category: Drink["category"], defaultVolume: number) => {
  const presets: { label: string; volume: number }[] = [];
  if (category === "Bier") {
    presets.push(
      { label: "0,33 l", volume: 330 },
      { label: "0,5 l", volume: 500 },
      { label: "1,0 l (Maß)", volume: 1000 },
      { label: "Schluck", volume: 30 }
    );
  } else if (category === "Wein" || category === "Sekt") {
    presets.push(
      { label: "0,1 l", volume: 100 },
      { label: "0,2 l", volume: 200 },
      { label: "0,25 l", volume: 250 },
      { label: "Schluck", volume: 20 }
    );
  } else if (category === "Schnaps") {
    presets.push(
      { label: "2 cl (Shot)", volume: 20 },
      { label: "4 cl (Doppelt)", volume: 40 },
      { label: "1 cl (Mini)", volume: 10 }
    );
  } else if (category === "Mischgetränk") {
    presets.push(
      { label: "0,2 l", volume: 200 },
      { label: "0,3 l", volume: 300 },
      { label: "0,5 l", volume: 500 },
      { label: "Schluck", volume: 30 }
    );
  } else {
    presets.push(
      { label: "0,25 l (Glas)", volume: 250 },
      { label: "0,33 l (Dose/Flasche)", volume: 330 },
      { label: "0,5 l (Groß)", volume: 500 },
      { label: "Schluck", volume: 30 }
    );
  }

  if (!presets.some((p) => p.volume === defaultVolume)) {
    presets.unshift({ label: `${(defaultVolume / 1000).toFixed(2)} l`, volume: defaultVolume });
  }
  return presets;
};

/**
 * Format remaining time until quest or duel end.
 */
const formatRemainingTime = (endTimeStr: string | null): string => {
  if (!endTimeStr) return "";
  const end = new Date(endTimeStr).getTime();
  const now = Date.now();
  const diffMs = end - now;
  if (diffMs <= 0) return "Beendet";
  const diffMin = Math.floor(diffMs / (60 * 1000));
  if (diffMin < 60) return `noch ${diffMin} Min.`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    const remMin = diffMin % 60;
    return remMin > 0 ? `noch ${diffHours} Std. ${remMin}m` : `noch ${diffHours} Std.`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `noch ${diffDays} Tg.`;
};

interface UndoState {
  logIds: string[];
  drinkName: string;
  pointsEarned: number;
  expiresAt: number;
}

// Nimmt die Farben als Argument statt sie per Hook zu holen: die Funktion
// steht auf Modulebene, dort gibt es keinen Hook-Kontext.
const getRankBadgeStyles = (rank: User["rank"], c: ThemeColors) => {
  switch (rank) {
    case "Diamant":
      return { bg: "bg-accent/10 border-accent/20", color: c.accent, label: "Diamant" };
    case "Platin":
      return { bg: "bg-accent-2/10 border-accent-2/20", color: c.accent2, label: "Platin" };
    case "Gold":
      return { bg: "bg-warning/10 border-warning/20", color: c.warning, label: "Gold" };
    case "Silber":
      return { bg: "bg-surface-alt/10 border-line-strong/20", color: c.contentMuted, label: "Silber" };
    case "Bronze":
      return { bg: "bg-warning/10 border-warning/20", color: c.warning, label: "Bronze" };
    default:
      return { bg: "bg-surface-alt/10 border-line-strong/20", color: c.contentMuted, label: "Unranked" };
  }
};

export default function DashboardScreen() {
  const c = useThemeColors();
  const chipShadow = useStickerShadow(2);
  const router = useRouter();
  const { user: authUser, updateUserContext } = useAuth();
  const user = authUser;

  // useWindowDimensions statt Dimensions.get(): letzteres liest genau einmal
  // beim Laden des Moduls. Im Browser bliebe das Layout danach auf der
  // Startbreite stehen, auch wenn das Fenster gezogen wird.
  const { width: screenWidth } = useWindowDimensions();
  const isDesktop = screenWidth >= 1024;

  // GPS/Location deactivated for cross-platform stability (no expo-location)

  // Der geteilte Katalog (alles, was dieser Nutzer sehen darf).
  const [drinks, setDrinks] = useState<Drink[]>([]);
  // Die persönliche Schnellwahl: nur diese erscheinen als Kachel.
  const [myDrinks, setMyDrinks] = useState<Drink[]>([]);
  const [logs, setLogs] = useState<DrinkLog[]>([]);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Duelle & Quests
  const [duels, setDuels] = useState<Duel[]>([]);
  const [groupQuests, setGroupQuests] = useState<GroupQuest[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);

  // Undo-Leiste (5 Sekunden nach dem Loggen aktiv)
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const undoTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  // Options-Sheet für Long-Press auf Favoriten
  const [portionOptionsDrink, setPortionOptionsDrink] = useState<Drink | null>(null);
  const [selectedPortionVolume, setSelectedPortionVolume] = useState<number>(500);
  const [selectedPortionCount, setSelectedPortionCount] = useState<number>(1);

  // Auswahl-Ansicht und Bearbeiten-Modus der Schnellwahl
  const [showPickerModal, setShowPickerModal] = useState(false);
  const [drinkSearch, setDrinkSearch] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [savingPicks, setSavingPicks] = useState(false);
  // Gerade gescanntes Getränk, das noch nicht in der Schnellwahl ist — wird
  // als Angebot eingeblendet statt ungefragt hinzugefügt.
  const [pendingQuickPick, setPendingQuickPick] = useState<Drink | null>(null);
  // Aktiver Kategorie-Reiter unter der Schnellwahl.
  const [activeCategory, setActiveCategory] = useState<CategoryKey>("bier");
  // Auf welche Kategorie die Auswahl-Ansicht beim öffnen eingeschränkt ist.
  // null = ganzer Katalog (so kommt man über einen leeren Favoriten-Slot rein),
  // gesetzt beim Weg über "Alle ... anzeigen".
  const [pickerCategory, setPickerCategory] = useState<CategoryKey | null>(null);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  // Set while the "custom drink" dialog is finishing a scan of an unknown
  // barcode, so the new drink is saved with that code attached.
  const [pendingEan, setPendingEan] = useState<string | null>(null);

  // Achievements & Points Animations
  const [floatingPoints, setFloatingPoints] = useState<FloatingPointItemType[]>([]);
  const [activeAchievementId, setActiveAchievementId] = useState<string | null>(null);

  // Form State for Custom Drink Creator
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState<Drink["category"]>("Bier");
  const [formVolume, setFormVolume] = useState("");
  const [formAbv, setFormAbv] = useState("");
  const [isLevelingUp, setIsLevelingUp] = useState(false);

  // Custom drink validation checks
  const formVolNum = parseInt(formVolume, 10);
  const formAbvNum = parseFloat(formAbv.replace(",", "."));
  const isValuesTooHigh = (!isNaN(formVolNum) && formVolNum > 3000) || (!isNaN(formAbvNum) && formAbvNum > 80);

  // Alert.alert is a no-op on react-native-web — without this, errors and
  // confirmations were completely invisible in the browser.
  const notify = (title: string, message: string) => {
    if (Platform.OS === "web") {
      window.alert(message);
      return;
    }
    Alert.alert(title, message);
  };

  // Aktive Duelle (aktiv oder offene Herausforderungen an mich)
  const relevantDuels = useMemo(() => {
    if (!user) return [];
    return duels.filter(
      (d) =>
        d.status === "active" ||
        (d.status === "pending" && d.opponentId === user.id)
    );
  }, [duels, user]);

  // Aktive Gruppen-Quests
  const activeQuests = useMemo(() => {
    return groupQuests.filter((q) => q.status === "active");
  }, [groupQuests]);

  const hasActiveChallenges = relevantDuels.length > 0 || activeQuests.length > 0;

  const handleLevelUp = async () => {
    setIsLevelingUp(true);
    try {
      await triggerHaptic("success");
      const updatedUser = await apiService.levelUp();
      updateUserContext(updatedUser);
      setSuccessBanner(`Glückwunsch! Du bist jetzt Level ${updatedUser.level}! 🎉`);
      setTimeout(() => setSuccessBanner(null), 4000);
      await loadData();
    } catch (error) {
      await triggerHaptic("error");
      console.error("Failed to level up user:", error);
      notify("Fehler", "Level-Up konnte nicht bestätigt werden.");
    } finally {
      setIsLevelingUp(false);
    }
  };

  const loadData = useCallback(async () => {
    try {
      const [currentUser, drinkList, myList, myLogs, duelsList, questsList, usersList] = await Promise.all([
        apiService.getCurrentUser(),
        apiService.getDrinks().catch(() => []),
        apiService.getMyDrinks().catch(() => []),
        apiService.getDrinkLogs().catch(() => []),
        apiService.getDuels().catch(() => []),
        apiService.getGroupQuests().catch(() => []),
        apiService.getUsers().catch(() => []),
      ]);

      updateUserContext(currentUser);
      setDrinks(drinkList);
      setMyDrinks(myList);
      setDuels(duelsList);
      setGroupQuests(questsList);
      setAllUsers(usersList);

      // `/logs` liefert seit dem 21.08.2026 nur noch die eigenen Einträge,
      // bereits absteigend sortiert. Vorher kam die vollständige Tabelle
      // aller Konten an und wurde hier auf die eigene Nutzer-ID gefiltert —
      // die Ausgangslage dafür, dass fremde Trinkhistorien überhaupt auf
      // fremden Geräten landeten.
      setLogs(myLogs);

      // Der Modus steuert, ob unten der Check-in-Streifen erscheint.
      setLocationMode(await getLocationMode());
    } catch (error) {
      console.error("Failed to load dashboard data:", error);
    }
    // updateUserContext stammt aus dem Auth-Kontext und wird bei jedem
    // Rendern neu gebildet; als Abhängigkeit würde es diesen Rückruf bei
    // jedem Rendern erneuern und den Fokus-Effekt in eine Schleife schicken.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  // Getränkedetails aus dem geladenen Katalog. Hier stand bis 17.08.2026
  // eine fest verdrahtete Kopie des Katalogs — die zweite von zweien in
  // dieser Datei. Beide sind in server/db.js zusammengeführt, damit es genau
  // eine Wahrheit darüber gibt, welche Getränke existieren.
  const getDrinkDetails = (drinkId: string) => {
    const match = drinks.find(d => d.id === drinkId);
    if (match) {
      return {
        name: match.name,
        volume: match.volume,
        abv: match.abv,
      };
    }
    return { name: "Getränk", volume: 330, abv: 4.9 };
  };

  // Helper: check if Kater-Schutz is active (logged water in the last 30 minutes)
  const getKaterSchutzStatus = (): { active: boolean; minutesLeft?: number; drinkName?: string } => {
    if (logs.length === 0 || drinks.length === 0) return { active: false };

    // Find the latest water log
    const latestWaterLog = logs.find((log) => {
      const drinkDetails = getDrinkDetails(log.drinkId);
      return drinkDetails.abv === 0;
    });

    if (latestWaterLog) {
      const drinkDetails = getDrinkDetails(latestWaterLog.drinkId);
      const logTime = new Date(latestWaterLog.timestamp).getTime();
      const diffMs = Date.now() - logTime;
      const limitMs = 30 * 60 * 1000;

      if (diffMs < limitMs) {
        const minLeft = Math.ceil((limitMs - diffMs) / 60000);
        return { active: true, minutesLeft: minLeft, drinkName: drinkDetails.name };
      }
    }
    return { active: false };
  };

  const katerSchutz = getKaterSchutzStatus();

  /**
   * Der Katalog für die Auswahl-Ansicht.
   *
   * Zwei Filter, in dieser Reihenfolge: ein Suchbegriff schlägt den
   * Kategorie-Vorfilter. Wer tippt, sucht im ganzen Katalog — sonst fände man
   * ein Bier nicht, nur weil die Ansicht über den Wein-Reiter geöffnet wurde.
   */
  const catalogSearchResults = useMemo(() => {
    const query = drinkSearch.trim().toLowerCase();
    // Ausgeblendete raus: sie bleiben im Katalog, damit alte Log-Eintraege
    // weiter aufloesen, sollen aber nicht mehr waehlbar sein.
    const waehlbar = drinks.filter((d) => !d.hidden);
    const tab = pickerCategory ? CATEGORY_TABS.find((t) => t.key === pickerCategory) : null;
    const matches = tab ? (tab.matches as readonly string[]) : null;

    // Der Vorfilter gilt nur, solange nicht gesucht wird: wer tippt, sucht im
    // ganzen Katalog — sonst findet man ein Bier nicht, weil gerade der
    // Wein-Reiter offen war.
    const list = query
      ? waehlbar.filter((d) => d.name.toLowerCase().includes(query))
      : matches
      ? waehlbar.filter((d) => matches.includes(d.category))
      : waehlbar;

    // Alphabetisch innerhalb der Kategorie, damit die Liste vorhersehbar ist.
    return [...list].sort(
      (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
    );
  }, [drinks, drinkSearch, pickerCategory]);

  /** Wie oft dieser Nutzer welches Getränk geloggt hat. */
  const logCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const log of logs) counts.set(log.drinkId, (counts.get(log.drinkId) || 0) + 1);
    return counts;
  }, [logs]);

  /**
   * Die drei Karten des aktiven Reiters — nach eigener Trinkhistorie sortiert,
   * bei Gleichstand alphabetisch.
   *
   * Ohne Historie ist das schlicht der Katalog von oben; sobald jemand die App
   * benutzt, stehen dort seine tatsächlichen Getränke. Das ist der Unterschied
   * zwischen drei beliebigen und drei brauchbaren Karten.
   */
  const categoryCards = useMemo(() => {
    const tab = CATEGORY_TABS.find((t) => t.key === activeCategory);
    if (!tab) return [];
    const matches = tab.matches as readonly string[];
    return drinks.filter((d) => !d.hidden)
      .filter((d) => matches.includes(d.category))
      .sort(
        (a, b) =>
          (logCounts.get(b.id) || 0) - (logCounts.get(a.id) || 0) ||
          a.name.localeCompare(b.name)
      )
      .slice(0, CARDS_PER_CATEGORY);
  }, [drinks, activeCategory, logCounts]);

  /** Wie viele Getränke der aktive Reiter insgesamt hätte. */
  const categoryTotal = useMemo(() => {
    const tab = CATEGORY_TABS.find((t) => t.key === activeCategory);
    if (!tab) return 0;
    const matches = tab.matches as readonly string[];
    return drinks.filter((d) => !d.hidden).filter((d) => matches.includes(d.category)).length;
  }, [drinks, activeCategory]);

  const activeCategoryLabel =
    CATEGORY_TABS.find((t) => t.key === activeCategory)?.plural ?? "Getränke";

  // Extract exactly last 3 logs
  const lastThreeLogs = useMemo(() => {
    return logs.slice(0, 3);
  }, [logs]);

  // ── Check-in ────────────────────────────────────────────────────────────
  //
  // Der Standort-Modus „Nur bei Check-in" gab es seit jeher, aber ohne
  // Auslöser: `getCoordinatesForDrinkLog()` liefert in diesem Modus immer
  // null, die Einstellung verhielt sich also wie „Aus" und versprach etwas,
  // das nicht passierte.
  //
  // Ein Check-in merkt sich den Ort EINMAL und hängt ihn an das nächste
  // geloggte Getränk. Bewusst nicht dauerhaft gespeichert: nach einem Neustart
  // der App ist er weg, und das ist bei Standortdaten die richtige
  // Voreinstellung.
  const [locationMode, setLocationMode] = useState<LocationMode>(DEFAULT_LOCATION_MODE);
  const [checkIn, setCheckIn] = useState<{ coords: Coordinates; at: number } | null>(null);
  const [checkInBusy, setCheckInBusy] = useState(false);

  // Ein Ort von vor Stunden ist kein Ort mehr, an dem man ist.
  const CHECKIN_GUELTIG_MS = 4 * 60 * 60 * 1000;
  const checkInAktiv =
    checkIn !== null && Date.now() - checkIn.at < CHECKIN_GUELTIG_MS;

  const handleCheckIn = async () => {
    setCheckInBusy(true);
    try {
      const coords = await getCurrentCoordinates();
      if (!coords) {
        await triggerHaptic("error");
        notify(
          "Kein Standort",
          "Der Ort konnte nicht bestimmt werden. Prüfe die Standort-Freigabe deines Geräts — im Browser braucht es außerdem eine HTTPS-Verbindung."
        );
        return;
      }
      await triggerHaptic("success");
      setCheckIn({ coords, at: Date.now() });
    } finally {
      setCheckInBusy(false);
    }
  };

  const handleLogDrink = async (
    item: { id: string; name: string; volume: number; abv: number; category: Drink["category"] },
    pageX?: number,
    pageY?: number,
    options?: { count?: number; customVolume?: number }
  ) => {
    const count = Math.max(1, Math.min(10, options?.count || 1));
    const volume = options?.customVolume || item.volume;
    const isWater = item.abv === 0;
    const grams = calculateAlcoholGrams(volume, item.abv);

    // Zwei Wege zum Ort, in dieser Reihenfolge:
    //   1. ein aktiver Check-in — der Nutzer hat ausdrücklich gesagt "hier bin ich"
    //   2. der Automatik-Modus, der bei "manual"/"off" null liefert
    // Beides scheitert leise: ein Getränk zu loggen darf nie am GPS hängen.
    const coords = checkInAktiv && checkIn ? checkIn.coords : await getCoordinatesForDrinkLog();
    // Ein Check-in gilt fuer genau ein Getraenk. Sonst wuerde er unbemerkt
    // an jedem weiteren haengen bleiben, auch Stunden spaeter woanders.
    if (checkInAktiv) setCheckIn(null);
    const latitude: number | null = coords ? coords.latitude : null;
    const longitude: number | null = coords ? coords.longitude : null;

    let resolvedDrinkId = item.id;

    try {
      // Ensure the drink exists or resolve variation
      const foundDrink =
        drinks.find((d) => d.id === item.id && d.volume === volume) ||
        drinks.find((d) => d.name.toLowerCase() === item.name.toLowerCase() && d.volume === volume && d.abv === item.abv);

      if (foundDrink) {
        resolvedDrinkId = foundDrink.id;
      } else if (volume !== item.volume || !drinks.some((d) => d.id === item.id)) {
        try {
          const created = await apiService.createDrink({
            name: volume !== item.volume ? `${item.name} ${(volume / 1000).toFixed(2)}l` : item.name,
            category: item.category,
            volume: volume,
            abv: item.abv,
            calories: isWater ? 0 : Math.round(volume * 0.43),
          });
          resolvedDrinkId = created.id;
        } catch (dbErr) {
          console.warn("Could not seed drink database, using default logging format:", dbErr);
        }
      }

      let singlePoints = isWater ? 10 : 10 + Math.round(grams * 2);
      if (!isWater && katerSchutz.active) {
        singlePoints = Math.round(singlePoints * 1.25);
      }
      const totalPointsEarned = singlePoints * count;

      // Optimistic XP bar update on success trigger
      if (user) {
        updateUserContext({
          ...user,
          points: user.points + totalPointsEarned,
        });
      }

      // Log the drink(s) using apiService (manages both server POST and offline queue automatically)
      const createdLogs: DrinkLog[] = [];
      for (let i = 0; i < count; i++) {
        const logged = await apiService.addDrinkLog(resolvedDrinkId, undefined, latitude, longitude);
        if (logged && logged.id) {
          createdLogs.push(logged);
        }
      }

      await triggerHaptic("medium");

      const xCoord = pageX || screenWidth / 2;
      const yCoord = pageY || 300;

      setFloatingPoints((prev) => [
        ...prev,
        { id: `float-${Date.now()}-${Math.random()}`, x: xCoord, y: yCoord, text: `+${totalPointsEarned} XP` },
      ]);

      // Set Undo state for 5 seconds
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
      }
      const logIds = createdLogs.map((l) => l.id);
      const displayDrinkName = count > 1 ? `${count}x ${item.name}` : item.name;
      setUndoState({
        logIds,
        drinkName: displayDrinkName,
        pointsEarned: totalPointsEarned,
        expiresAt: Date.now() + 5000,
      });

      undoTimerRef.current = setTimeout(() => {
        setUndoState(null);
      }, 5000);

      // Reload entire data to keep frontend states synchronized
      await loadData();

      // Check achievements
      const userAfter = await apiService.getCurrentUser();
      const achievementsAfter = userAfter.achievements || [];
      if (user && user.achievements && achievementsAfter.length > user.achievements.length) {
        const newUnlocks = achievementsAfter.filter(
          (after) => !user.achievements.some((before) => before.id === after.id)
        );
        if (newUnlocks.length > 0) {
          setActiveAchievementId(newUnlocks[0].id);
        }
      }
    } catch (error) {
      await triggerHaptic("error");
      console.error("Failed to log drink:", error);
      notify("Fehler beim Loggen", "Das Getränk konnte weder online noch offline geloggt werden. Bitte versuche es erneut.");
    }
  };

  // Undo feature (Schnell-Rückgängig über Undo-Leiste)
  const handleUndo = async () => {
    if (!undoState || undoState.logIds.length === 0) return;
    const { logIds, drinkName, pointsEarned } = undoState;

    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }
    setUndoState(null);

    await triggerHaptic("medium");

    // Optimistic rollback
    if (user) {
      updateUserContext({
        ...user,
        points: Math.max(0, user.points - pointsEarned),
      });
    }
    setLogs((prev) => prev.filter((l) => !logIds.includes(l.id)));

    setSuccessBanner(`${drinkName} rückgängig gemacht.`);
    setTimeout(() => setSuccessBanner(null), 3000);

    try {
      await Promise.all(logIds.map((id) => apiService.deleteDrinkLog(id)));
      await loadData();
    } catch (err) {
      console.error("Failed to delete drink log during undo:", err);
      notify("Fehler beim Rückgängigmachen", "Der Eintrag konnte nicht vollständig entfernt werden.");
      await loadData();
    }
  };

  // Portions-Sheet bestätigen
  const handleLogWithPortion = async () => {
    if (!portionOptionsDrink) return;
    const drink = portionOptionsDrink;
    const vol = selectedPortionVolume;
    const count = selectedPortionCount;
    setPortionOptionsDrink(null);

    await handleLogDrink(
      {
        id: drink.id,
        name: drink.name,
        volume: vol,
        abv: drink.abv,
        category: drink.category,
      },
      undefined,
      undefined,
      { count, customVolume: vol }
    );
  };

  // Delete log via API (Undo feature)
  const handleDeleteLog = async (logId: string) => {
    try {
      await triggerHaptic("medium");

      // Optimistic XP bar rollback update
      const logToDelete = logs.find(l => l.id === logId);
      if (logToDelete && user) {
        const drinkDetails = getDrinkDetails(logToDelete.drinkId);
        const isWater = drinkDetails.abv === 0;
        const grams = calculateAlcoholGrams(drinkDetails.volume, drinkDetails.abv);
        let pointsDeducted = isWater ? 10 : 10 + Math.round(grams * 2);
        if (!isWater && katerSchutz.active) {
          pointsDeducted = Math.round(pointsDeducted * 1.25);
        }
        updateUserContext({
          ...user,
          points: Math.max(0, user.points - pointsDeducted),
        });
      }

      // Delete log using apiService (manages both server delete and offline queue automatically)
      await apiService.deleteDrinkLog(logId);

      setSuccessBanner("Drink gelöscht! Werte aktualisiert.");
      setTimeout(() => setSuccessBanner(null), 3000);

      // Reload dashboard data
      await loadData();
    } catch (error) {
      await triggerHaptic("error");
      console.error("Failed to delete drink log:", error);
      notify("Fehler beim Löschen", "Der Eintrag konnte weder online noch offline gelöscht werden. Bitte versuche es erneut.");
    }
  };

  // Save new custom drink
  const handleCreateCustomDrink = async () => {
    if (!formName || !formVolume || !formAbv) {
      await triggerHaptic("error");
      notify("Eingabe ungültig", "Bitte fülle Name, Volumen und Alkoholgehalt aus!");
      return;
    }

    const vol = parseInt(formVolume, 10);
    const abv = parseFloat(formAbv.replace(",", "."));
    const isWater = abv === 0;

    try {
      await triggerHaptic("success");
      const created = await apiService.createDrink({
        name: formName.trim(),
        category: formCategory,
        volume: vol,
        abv: abv,
        calories: isWater ? 0 : Math.round(vol * 0.43),
        // Set when this dialog was opened by an unknown scan: the drink then
        // enters the shared catalogue and the next person to scan that bottle
        // gets it without typing anything.
        ean: pendingEan,
      });

      // Reset form
      setFormName("");
      setFormVolume("");
      setFormAbv("");
      setShowAddModal(false);

      // Wer ein Getränk selbst anlegt, will es benutzen — also direkt in die
      // eigene Schnellwahl. Bei ALLEN anderen taucht es nicht auf; genau das
      // war vorher das Problem.
      if (!myDrinks.some((d) => d.id === created.id) && myDrinks.length < QUICK_PICK_SLOTS) {
        try {
          await apiService.setMyDrinks([...myDrinks.map((d) => d.id), created.id]);
        } catch (e) {
          // Das Getränk existiert bereits — die Schnellwahl ist Beiwerk.
          console.warn("Konnte neues Getränk nicht in die Schnellwahl legen:", e);
        }
      }

      // Reload drinks
      await loadData();

      if (pendingEan) {
        setPendingEan(null);
        // The scan was meant to log a drink, not just catalogue it — so the
        // naming detour ends where the user wanted to be in the first place.
        await handleLogDrink({
          id: created.id,
          name: created.name,
          volume: created.volume,
          abv: created.abv,
          category: created.category,
        });
      }
    } catch (err) {
      console.error("Failed to create custom drink:", err);
      notify("Fehler", "Getränk konnte nicht gespeichert werden.");
    }
  };

  // ── Schnellwahl bearbeiten ────────────────────────────────────────────────
  // Drei Slots in der Oberfläche. Das Serverlimit bleibt bei 12: Konten aus
  // der Migration haben sechs, und ein hartes Kappen würde ihnen beim ersten
  // Speichern die Hälfte wegnehmen. Sie sehen ihre sechs weiter und können
  // im Bearbeiten-Modus selbst auf drei gehen.

  /** Speichert die Reihenfolge; bei einem Fehler bleibt der alte Stand stehen. */
  const persistPicks = async (next: Drink[]) => {
    const previous = myDrinks;
    // Sofort anzeigen: eine Kachel, die erst nach der Serverantwort umspringt,
    // fühlt sich kaputt an.
    setMyDrinks(next);
    setSavingPicks(true);
    try {
      await apiService.setMyDrinks(next.map((d) => d.id));
    } catch (e) {
      setMyDrinks(previous);
      notify("Fehler", e instanceof Error ? e.message : "Auswahl konnte nicht gespeichert werden.");
    } finally {
      setSavingPicks(false);
    }
  };

  const toggleQuickPick = async (drink: Drink) => {
    await triggerHaptic("light");
    const exists = myDrinks.some((d) => d.id === drink.id);

    if (exists) {
      await persistPicks(myDrinks.filter((d) => d.id !== drink.id));
      return;
    }
    if (myDrinks.length >= QUICK_PICK_SLOTS) {
      notify(
        "Schnellwahl voll",
        `Die Schnellwahl hat ${QUICK_PICK_SLOTS} Plätze. Nimm zuerst eines heraus ` +
          "oder such das Getränk über die Kategorien."
      );
      return;
    }
    await persistPicks([...myDrinks, drink]);
  };

  const moveQuickPick = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= myDrinks.length) return;
    await triggerHaptic("light");

    const next = [...myDrinks];
    [next[index], next[target]] = [next[target], next[index]];
    await persistPicks(next);
  };

  // ── Barcode scanning ──────────────────────────────────────────────────────
  const handleScanned = async (ean: string) => {
    setScanBusy(true);
    try {
      const drink = await apiService.lookupDrinkByEan(ean);

      if (drink) {
        setShowScanner(false);
        await handleLogDrink({
          id: drink.id,
          name: drink.name,
          volume: drink.volume,
          abv: drink.abv,
          category: drink.category,
        });

        // Geloggt ist es — aber eine Kachel wird es nur, wenn man das will.
        // Automatisch hinzuzufügen hieße, dass die Schnellwahl bei jeder
        // fremden Flasche zuwächst, und genau das soll sie nicht.
        if (!myDrinks.some((d) => d.id === drink.id) && myDrinks.length < QUICK_PICK_SLOTS) {
          setPendingQuickPick(drink);
        }
        return;
      }

      // Unknown code: hand over to the existing "custom drink" dialog, which
      // already knows how to ask for name, volume and strength.
      setShowScanner(false);
      setPendingEan(ean);
      setFormName("");
      setFormVolume("");
      setFormAbv("");
      setShowAddModal(true);
    } catch (e) {
      notify("Fehler", e instanceof Error ? e.message : "Barcode konnte nicht geprüft werden.");
      setShowScanner(false);
    } finally {
      setScanBusy(false);
    }
  };

  // Ask before deleting a drink log.
  // Alert.alert is a no-op on react-native-web, so the dialog never showed
  // and deleting a drink silently did nothing in the browser.
  const handleToggleDeletePrompt = (logId: string, drinkName: string) => {
    const message = `Möchtest du "${drinkName}" wirklich aus deiner Tagesliste stornieren?`;

    if (Platform.OS === "web") {
      if (window.confirm(message)) handleDeleteLog(logId);
      return;
    }

    Alert.alert("Drink löschen", message, [
      { text: "Abbrechen", style: "cancel" },
      { text: "Löschen", style: "destructive", onPress: () => handleDeleteLog(logId) }
    ]);
  };

  // Drei Spalten, feste Breite — sowohl die Schnellwahl-Slots als auch die
  // Kategorie-Karten liegen im selben Raster.
  const contentWidth = Math.min(screenWidth, 896) - (isDesktop ? 48 : 44);
  const gap = isDesktop ? 16 : 10;
  const tileWidth = Math.floor((contentWidth - 2 * gap) / 3);
  const tileHeight = Math.min(tileWidth * 1.04, 128);

  const todayCount = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const startMs = start.getTime();
    return logs.filter((l) => new Date(l.timestamp).getTime() >= startMs).length;
  }, [logs]);

  return (
    <View className="flex-1 bg-bg">
      {/* Toast Success Banner */}
      {successBanner && (
        <View className="absolute top-4 left-4 right-4 z-50">
          <StickerSurface tone="mint" shadow={3} className="p-3.5 flex-row items-center">
            <Ionicons name="checkmark-circle" size={22} color={c.onSticker} />
            <Text className="font-body-bold text-sm flex-1 ml-2.5" style={{ color: c.onSticker }}>
              {successBanner}
            </Text>
          </StickerSurface>
        </View>
      )}

      {/* Floating point indicators */}
      {floatingPoints.map((pt) => (
        <FloatingPointItem
          key={pt.id}
          id={pt.id}
          x={pt.x}
          y={pt.y}
          text={pt.text}
          onComplete={(id) => setFloatingPoints((prev) => prev.filter((p) => p.id !== id))}
        />
      ))}

      <ScrollView
        className="flex-1"
        contentContainerClassName={isDesktop ? "px-6 pt-5 pb-6" : "px-5 pt-2 pb-4"}
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full self-center" style={{ maxWidth: 896 }}>
          {/* ==========================================
              1. BEGRÜSSUNG & HERO-STICKER
              ========================================== */}
          {user && (() => {
            const currentLevel = user.currentLevel || user.level || 1;
            const xpProgress = user.xpProgressInCurrentLevel !== undefined ? user.xpProgressInCurrentLevel : 0;
            const xpNeeded = user.xpForNextLevel || 100;
            const fillPercentage = xpNeeded > 0 ? Math.min(100, (xpProgress / xpNeeded) * 100) : 0;
            const rank = getRankBadgeStyles(user.rank, c);
            const firstName = (user.name || "Gast").split(/[\s_]+/)[0];

            return (
              <View className="mb-5">
                <Text className="text-content font-display-bold text-3xl leading-tight" numberOfLines={1}>
                  Hey {firstName}!
                </Text>
                <Text className="text-content-muted font-body-medium text-sm mt-0.5 mb-4">
                  {rank.label} · {user.points} Punkte gesamt
                </Text>

                <StickerSurface
                  tone="sun"
                  radius="sheet"
                  tilt={-0.8}
                  className="p-4 flex-row items-center"
                >
                  <Text
                    className="font-display-bold mr-3.5"
                    style={{ fontSize: 54, lineHeight: 56, color: c.onSticker }}
                  >
                    {todayCount}
                  </Text>

                  <View className="flex-1 pr-2">
                    <Text className="font-body-bold text-sm" style={{ color: c.onSticker }}>
                      Getränke heute
                    </Text>
                    <View
                      className="h-3.5 rounded-full overflow-hidden my-1.5"
                      style={{
                        backgroundColor: "#ffffff",
                        borderWidth: 2,
                        borderColor: c.ink,
                      }}
                    >
                      <View
                        style={{
                          width: `${fillPercentage}%`,
                          backgroundColor: c.accent2,
                        }}
                        className="h-full"
                      />
                    </View>
                    <Badge
                      tone="mint"
                      icon={katerSchutz.active ? "shield-checkmark" : "water"}
                      label={katerSchutz.active ? `Wasserpause ${katerSchutz.minutesLeft} Min` : "Wasser trinken?"}
                    />
                  </View>

                  <View className="items-end pl-1">
                    <Text className="font-body-bold text-xs" style={{ color: c.onSticker }}>
                      Stufe {currentLevel}
                    </Text>
                    <Text className="font-display-bold text-lg leading-tight" style={{ color: c.onSticker }}>
                      {xpProgress}/{xpNeeded}
                    </Text>
                    <Text className="font-body-bold text-xs" style={{ color: c.onSticker }}>
                      XP
                    </Text>
                  </View>
                </StickerSurface>
              </View>
            );
          })()}

          {/* Level-Up-Karte (erscheint nur, wenn Quest bereit) */}
          {user && (user.isLevelLocked || (user.points >= getCumulativeXpForLevel(user.level || 1) + Math.floor(Math.pow(user.level || 1, 1.5) * 100))) && user.active_quest && (
            <StickerSurface tone="accent" radius="sheet" className="p-4 mb-5">
              <View className="flex-row items-center mb-2">
                <Ionicons name="flame" size={20} color={c.onAccent} />
                <Text className="font-display-bold text-lg ml-2 flex-1" style={{ color: c.onAccent }}>
                  Bereit für Stufe {(user.level || 1) + 1}?
                </Text>
              </View>
              <View
                className="rounded-sticker p-3 mb-3"
                style={{
                  backgroundColor: "rgba(255,255,255,0.65)",
                  borderWidth: 2,
                  borderColor: c.ink,
                }}
              >
                <Text className="font-body-semibold text-sm text-center" style={{ color: c.onSticker }}>
                  &quot;{user.active_quest}&quot;
                </Text>
              </View>
              <Button
                label="Quest abschließen"
                variant="neutral"
                size="md"
                icon="checkmark-done"
                loading={isLevelingUp}
                onPress={handleLevelUp}
              />
            </StickerSurface>
          )}

          {/* ==========================================
              2. SCHNELLWAHL — drei Sticker + Alle/Scannen
              ========================================== */}
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-content font-display text-xl">Antippen &amp; eintragen</Text>
            <View className="flex-row items-center">
              {savingPicks && <ActivityIndicator color={c.accent} size="small" className="mr-2" />}
              {myDrinks.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic("light");
                    setEditMode((on) => !on);
                  }}
                  accessibilityLabel={editMode ? "Bearbeiten beenden" : "Favoriten bearbeiten"}
                  className="px-3 py-1.5 rounded-full"
                  style={{
                    minHeight: 34,
                    justifyContent: "center",
                    backgroundColor: editMode ? c.accent2 : c.surface,
                    borderWidth: 2,
                    borderColor: c.ink,
                  }}
                >
                  <Text
                    className="font-body-bold text-xs"
                    style={{ color: editMode ? c.onAccent2 : c.content }}
                  >
                    {editMode ? "Fertig" : "Bearbeiten"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View className="flex-row flex-wrap mb-4" style={{ gap }}>
            {myDrinks.map((item, index) => {
              const tone = FAV_STICKER_TONES[index % FAV_STICKER_TONES.length];
              const tilt = editMode ? 0 : FAV_STICKER_TILTS[index % FAV_STICKER_TILTS.length];
              return (
                <View key={item.id} style={{ width: tileWidth }}>
                  <TouchableOpacity
                    activeOpacity={0.82}
                    onPress={(e) =>
                      editMode ? undefined : handleLogDrink(item, e.nativeEvent.pageX, e.nativeEvent.pageY)
                    }
                    onLongPress={() => {
                      if (!editMode) {
                        triggerHaptic("medium");
                        setPortionOptionsDrink(item);
                        setSelectedPortionVolume(item.volume);
                        setSelectedPortionCount(1);
                      }
                    }}
                    delayLongPress={350}
                    disabled={editMode}
                    accessibilityLabel={`${item.name} eintragen (lange drücken für Optionen)`}
                    className="mb-1.5"
                  >
                    <StickerSurface
                      tone={tone}
                      tilt={tilt}
                      shadow={3}
                      style={{ height: tileHeight }}
                      className="p-3 justify-between"
                    >
                      <Ionicons name={drinkIonicon(item.category)} size={26} color={c.onSticker} />
                      <View>
                        <Text
                          className="font-display text-base leading-tight"
                          style={{ color: c.onSticker }}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                        <Text
                          className="font-body-semibold text-xs mt-0.5"
                          style={{ color: c.onSticker }}
                          numberOfLines={1}
                        >
                          {(item.volume / 1000).toFixed(2)} l · {item.abv}%
                        </Text>
                      </View>
                    </StickerSurface>
                  </TouchableOpacity>

                  {editMode && (
                    <View className="flex-row justify-between mt-1 gap-1">
                      <TouchableOpacity
                        onPress={() => moveQuickPick(index, -1)}
                        disabled={index === 0}
                        accessibilityLabel={`${item.name} nach vorne`}
                        className="flex-1 py-2 items-center rounded-sticker bg-surface disabled:opacity-35"
                        style={{ borderWidth: 1.5, borderColor: c.ink }}
                      >
                        <Ionicons name="chevron-back" size={14} color={c.content} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => toggleQuickPick(item)}
                        accessibilityLabel={`${item.name} aus den Favoriten entfernen`}
                        className="flex-1 py-2 items-center rounded-sticker"
                        style={{ backgroundColor: c.danger, borderWidth: 1.5, borderColor: c.ink }}
                      >
                        <Ionicons name="close" size={14} color="#ffffff" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => moveQuickPick(index, 1)}
                        disabled={index === myDrinks.length - 1}
                        accessibilityLabel={`${item.name} nach hinten`}
                        className="flex-1 py-2 items-center rounded-sticker bg-surface disabled:opacity-35"
                        style={{ borderWidth: 1.5, borderColor: c.ink }}
                      >
                        <Ionicons name="chevron-forward" size={14} color={c.content} />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}

            {Array.from({ length: Math.max(0, QUICK_PICK_SLOTS - myDrinks.length) }).map((_, idx) => (
              <TouchableOpacity
                key={`slot-${idx}`}
                activeOpacity={0.8}
                onPress={() => {
                  triggerHaptic("light");
                  setDrinkSearch("");
                  setPickerCategory(null);
                  setShowPickerModal(true);
                }}
                accessibilityLabel="Favorit hinzufügen"
                style={{
                  width: tileWidth,
                  height: tileHeight,
                  borderWidth: 2,
                  borderStyle: "dashed",
                  borderColor: c.ink,
                }}
                className="rounded-sticker bg-surface/60 items-center justify-center mb-1.5 px-2"
              >
                <Ionicons name="add" size={24} color={c.content} />
                <Text className="text-content font-body-semibold text-xs mt-1 text-center">
                  Favorit
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Zwei Haupt-Buttons: Alle + Scannen */}
          <View className="flex-row gap-3 mb-5">
            <View className="flex-1">
              <Button
                label="Alle"
                variant="neutral"
                size="md"
                icon="search"
                onPress={() => {
                  triggerHaptic("light");
                  setDrinkSearch("");
                  setPickerCategory(null);
                  setShowPickerModal(true);
                }}
              />
            </View>
            <View className="flex-[1.3]">
              <Button
                label="Scannen"
                variant="secondary"
                size="md"
                icon="barcode"
                accessibilityLabel="Getränk scannen"
                onPress={() => {
                  triggerHaptic("light");
                  setShowScanner(true);
                }}
              />
            </View>
          </View>

          {/* Check-in (nur im Modus „Nur bei Check-in“) */}
          {locationMode === "manual" && (
            <StickerSurface
              tone={checkInAktiv ? "mint" : "surface"}
              shadow={2}
              className="mb-5 p-3.5 flex-row items-center"
            >
              <Ionicons
                name="location"
                size={20}
                color={checkInAktiv ? c.onSticker : c.contentMuted}
              />
              <View className="flex-1 ml-3 pr-2">
                <Text
                  className="font-body-bold text-sm"
                  style={{ color: checkInAktiv ? c.onSticker : c.content }}
                >
                  {checkInAktiv ? "Eingecheckt" : "Check-in"}
                </Text>
                <Text
                  className="font-body text-xs mt-0.5"
                  style={{ color: checkInAktiv ? c.onSticker : c.contentMuted }}
                >
                  {checkInAktiv
                    ? "Dein nächstes Getränk bekommt diesen Ort."
                    : "Ort einmalig für dein nächstes Getränk merken."}
                </Text>
              </View>

              {checkInBusy ? (
                <ActivityIndicator size="small" color={c.content} />
              ) : checkInAktiv ? (
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic("light");
                    setCheckIn(null);
                  }}
                  accessibilityLabel="Check-in verwerfen"
                  className="px-3 py-2"
                >
                  <Text className="font-body-bold text-xs underline" style={{ color: c.onSticker }}>
                    Verwerfen
                  </Text>
                </TouchableOpacity>
              ) : (
                <Button
                  label="Einchecken"
                  variant="neutral"
                  size="md"
                  fullWidth={false}
                  onPress={handleCheckIn}
                />
              )}
            </StickerSurface>
          )}

          {/* Angebot nach einem Scan */}
          {pendingQuickPick && (
            <StickerSurface tone="sky" shadow={2} className="mb-5 p-3.5 flex-row items-center">
              <Ionicons name="star" size={20} color={c.onSticker} />
              <Text
                className="font-body-semibold text-sm ml-2.5 flex-1"
                style={{ color: c.onSticker }}
              >
                „{pendingQuickPick.name}“ zu den Favoriten?
              </Text>
              <TouchableOpacity
                onPress={() => setPendingQuickPick(null)}
                accessibilityLabel="Nicht hinzufügen"
                className="px-3 py-2"
              >
                <Text className="font-body-semibold text-xs" style={{ color: c.onSticker }}>
                  Nein
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  const drink = pendingQuickPick;
                  setPendingQuickPick(null);
                  await toggleQuickPick(drink);
                }}
                accessibilityLabel={`${pendingQuickPick.name} zu den Favoriten hinzufügen`}
                className="px-3.5 py-2 rounded-sticker"
                style={{ backgroundColor: c.accent, borderWidth: 2, borderColor: c.ink }}
              >
                <Text className="font-body-bold text-xs" style={{ color: c.onAccent }}>
                  Ja
                </Text>
              </TouchableOpacity>
            </StickerSurface>
          )}

          {/* ==========================================
              3. DUELLE & QUESTS
              ========================================== */}
          <View className="mb-6">
            <SectionHeader
              title={hasActiveChallenges ? "Duell & Quests" : "Duelle & Quests"}
              actionLabel="Alle Spiele"
              onAction={() => {
                triggerHaptic("light");
                router.push("/games");
              }}
            />

            {hasActiveChallenges ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                className="-mx-1"
                contentContainerStyle={{ paddingHorizontal: 4, paddingBottom: 6, gap: 12 }}
              >
                {relevantDuels.map((duel) => {
                  const isCreator = user && duel.creatorId === user.id;
                  const oppId = isCreator ? duel.opponentId : duel.creatorId;
                  const opponent = allUsers.find((u) => u.id === oppId);
                  const oppName = opponent ? opponent.name : "Freund";
                  const myScore = isCreator ? duel.creatorPoints : duel.opponentPoints;
                  const oppScore = isCreator ? duel.opponentPoints : duel.creatorPoints;
                  const isPending = duel.status === "pending";
                  const timeLeft = duel.endTime ? formatRemainingTime(duel.endTime) : `${duel.duration} Min`;

                  return (
                    <TouchableOpacity
                      key={duel.id}
                      activeOpacity={0.85}
                      onPress={() => {
                        triggerHaptic("light");
                        router.push("/games");
                      }}
                      style={{ width: isDesktop ? 340 : Math.min(screenWidth - 48, 320) }}
                    >
                      <StickerSurface tone="surface" shadow={3} className="p-3.5 flex-row items-center">
                        <View
                          className="w-11 h-11 rounded-full items-center justify-center mr-3"
                          style={{
                            backgroundColor: c.stickerSun,
                            borderWidth: 2,
                            borderColor: c.ink,
                          }}
                        >
                          <Ionicons name="flash" size={20} color={c.onSticker} />
                        </View>
                        <View className="flex-1 pr-2">
                          <Text className="text-content font-body-bold text-base" numberOfLines={1}>
                            Du gegen {oppName}
                          </Text>
                          <Text className="text-content-muted font-body-medium text-xs mt-0.5">
                            {isPending ? "Antippen zum Annehmen" : timeLeft}
                          </Text>
                        </View>
                        <Text className="text-content font-display-bold text-2xl">
                          {isPending ? "VS" : `${myScore}:${oppScore}`}
                        </Text>
                      </StickerSurface>
                    </TouchableOpacity>
                  );
                })}

                {activeQuests.map((quest) => {
                  const progressPct =
                    quest.targetValue > 0
                      ? Math.min(100, Math.round((quest.currentValue / quest.targetValue) * 100))
                      : 0;
                  const timeLeft = formatRemainingTime(quest.endTime);

                  return (
                    <TouchableOpacity
                      key={quest.id}
                      activeOpacity={0.85}
                      onPress={() => {
                        triggerHaptic("light");
                        router.push("/games");
                      }}
                      style={{ width: isDesktop ? 340 : Math.min(screenWidth - 48, 320) }}
                    >
                      <StickerSurface tone="surface" shadow={3} className="p-3.5">
                        <View className="flex-row items-center justify-between mb-1.5">
                          <Badge tone="sky" icon="flag" label="Gruppen-Quest" />
                          {timeLeft ? (
                            <Text className="text-content-muted font-body-medium text-xs">
                              {timeLeft}
                            </Text>
                          ) : null}
                        </View>
                        <Text className="text-content font-body-bold text-base mb-2" numberOfLines={1}>
                          {quest.title}
                        </Text>
                        <View
                          className="h-3 rounded-full overflow-hidden mb-1"
                          style={{
                            backgroundColor: c.surfaceAlt,
                            borderWidth: 1.5,
                            borderColor: c.ink,
                          }}
                        >
                          <View
                            style={{ width: `${progressPct}%`, backgroundColor: c.accent2 }}
                            className="h-full"
                          />
                        </View>
                        <Text className="text-content-muted font-body-semibold text-xs">
                          {quest.currentValue} / {quest.targetValue} ({progressPct}%)
                        </Text>
                      </StickerSurface>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : (
              <View className="flex-row gap-3">
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => {
                    triggerHaptic("light");
                    router.push("/games");
                  }}
                  className="flex-1"
                >
                  <StickerSurface tone="surface" shadow={2} className="p-3.5 flex-row items-center">
                    <View
                      className="w-10 h-10 rounded-full items-center justify-center mr-2.5"
                      style={{
                        backgroundColor: c.stickerSun,
                        borderWidth: 2,
                        borderColor: c.ink,
                      }}
                    >
                      <Ionicons name="trophy" size={18} color={c.onSticker} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-content font-display text-base" numberOfLines={1}>
                        1v1 Duell
                      </Text>
                      <Text className="text-content-muted font-body text-xs">
                        Freunde fordern
                      </Text>
                    </View>
                  </StickerSurface>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => {
                    triggerHaptic("light");
                    router.push("/games");
                  }}
                  className="flex-1"
                >
                  <StickerSurface tone="surface" shadow={2} className="p-3.5 flex-row items-center">
                    <View
                      className="w-10 h-10 rounded-full items-center justify-center mr-2.5"
                      style={{
                        backgroundColor: c.stickerSky,
                        borderWidth: 2,
                        borderColor: c.ink,
                      }}
                    >
                      <Ionicons name="flag" size={18} color={c.onSticker} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-content font-display text-base" numberOfLines={1}>
                        Quests
                      </Text>
                      <Text className="text-content-muted font-body text-xs">
                        Gruppen-Ziele
                      </Text>
                    </View>
                  </StickerSurface>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* ==========================================
              4. KATEGORIEN — vier Reiter, drei Einträge
              ========================================== */}
          <SectionHeader
            title="Schnellauswahl"
            actionLabel={`Alle (${categoryTotal})`}
            onAction={() => {
              triggerHaptic("light");
              setDrinkSearch("");
              setPickerCategory(activeCategory);
              setShowPickerModal(true);
            }}
          />

          <View className="flex-row gap-2 mb-3">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  activeOpacity={0.8}
                  onPress={() => {
                    triggerHaptic("light");
                    setActiveCategory(tab.key);
                  }}
                  accessibilityLabel={`Kategorie ${tab.label}`}
                  className="flex-1 py-2.5 rounded-sticker items-center justify-center"
                  style={[
                    active ? chipShadow : { borderWidth: 1.5, borderColor: c.line },
                    {
                      backgroundColor: active ? tab.accent : c.surface,
                      minHeight: 54,
                    },
                  ]}
                >
                  <Ionicons
                    name={tab.icon}
                    size={18}
                    color={active ? c.onSticker : c.contentMuted}
                  />
                  <Text
                    className="font-body-bold text-xs mt-1"
                    style={{ color: active ? c.onSticker : c.contentMuted }}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {categoryCards.length === 0 ? (
            <View
              className="py-6 items-center rounded-sticker bg-surface mb-6"
              style={{ borderWidth: 1.5, borderColor: c.line }}
            >
              <Text className="text-content-muted font-body text-sm">
                Hier ist noch nichts hinterlegt.
              </Text>
            </View>
          ) : (
            <StickerSurface tone="surface" shadow={2} className="px-4 mb-6">
              {categoryCards.map((item, idx) => {
                const chosen = myDrinks.some((d) => d.id === item.id);
                const isLast = idx === categoryCards.length - 1;
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.75}
                    onPress={(e) => handleLogDrink(item, e.nativeEvent.pageX, e.nativeEvent.pageY)}
                    onLongPress={() => {
                      triggerHaptic("medium");
                      setPortionOptionsDrink(item);
                      setSelectedPortionVolume(item.volume);
                      setSelectedPortionCount(1);
                    }}
                    delayLongPress={350}
                    accessibilityLabel={`${item.name} eintragen (lange drücken für Optionen)`}
                    className="flex-row items-center py-3"
                    style={[
                      { minHeight: 56 },
                      !isLast ? { borderBottomWidth: 1, borderBottomColor: c.line } : undefined,
                    ]}
                  >
                    <View
                      className="w-10 h-10 rounded-full items-center justify-center mr-3"
                      style={{
                        backgroundColor: c.surfaceAlt,
                        borderWidth: 1.5,
                        borderColor: c.ink,
                      }}
                    >
                      <Ionicons name={drinkIonicon(item.category)} size={18} color={c.content} />
                    </View>
                    <View className="flex-1 pr-2">
                      <Text className="text-content font-body-bold text-base" numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text className="text-content-muted font-body text-xs mt-0.5">
                        {(item.volume / 1000).toFixed(2)} l · {item.abv}% Vol.
                      </Text>
                    </View>
                    {chosen ? (
                      <Ionicons name="star" size={20} color={c.accentInk} />
                    ) : (
                      <View
                        className="w-9 h-9 rounded-full items-center justify-center"
                        style={{
                          backgroundColor: c.accent,
                          borderWidth: 2,
                          borderColor: c.ink,
                        }}
                      >
                        <Ionicons name="add" size={20} color={c.onAccent} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </StickerSurface>
          )}

          {/* ==========================================
              5. LETZTE 3 DRINKS
              ========================================== */}
          <View className="mb-10">
            <SectionHeader title="Letzte 3 Drinks" />

            {lastThreeLogs.length === 0 ? (
              <View
                className="rounded-sticker p-6 items-center bg-surface"
                style={{ borderWidth: 2, borderStyle: "dashed", borderColor: c.line }}
              >
                <Ionicons name="beer" size={24} color={c.contentFaint} />
                <Text className="text-content-muted font-body-medium text-sm mt-2 text-center">
                  Noch nichts eingetragen — tippe oben auf dein erstes Getränk.
                </Text>
              </View>
            ) : (
              <StickerSurface tone="surface" shadow={2} className="px-4">
                {lastThreeLogs.map((log, idx) => {
                  const details = getDrinkDetails(log.drinkId);
                  const logTime = new Date(log.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  const isLast = idx === lastThreeLogs.length - 1;
                  return (
                    <View
                      key={log.id}
                      className="flex-row items-center justify-between py-3"
                      style={[
                        { minHeight: 56 },
                        !isLast ? { borderBottomWidth: 1, borderBottomColor: c.line } : undefined,
                      ]}
                    >
                      <View className="flex-1 pr-3">
                        <Text className="text-content font-body-bold text-base">
                          {details.name}
                        </Text>
                        <Text className="text-content-muted font-body text-xs mt-0.5">
                          {(details.volume / 1000).toFixed(2)} l · {details.abv}% Vol. · {logTime} Uhr
                        </Text>
                      </View>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => handleToggleDeletePrompt(log.id, details.name)}
                        accessibilityLabel={`${details.name} löschen`}
                        className="w-11 h-11 rounded-sticker items-center justify-center"
                        style={{
                          backgroundColor: c.surfaceAlt,
                          borderWidth: 1.5,
                          borderColor: c.ink,
                        }}
                      >
                        <Ionicons name="trash" size={18} color={c.danger} />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </StickerSurface>
            )}
          </View>
        </View>
      </ScrollView>

      {/* ==========================================
          MODAL: GETRÄNKE WÄHLEN
          ========================================== */}
      <Modal
        visible={showPickerModal}
        transparent
        animationType={SHEET_ANIMATION}
        onRequestClose={() => setShowPickerModal(false)}
      >
        <KeyboardSheet className="flex-1 bg-black/70 justify-end">
          <View
            className="bg-bg rounded-t-sheet p-5 pb-9 max-h-[85%]"
            style={{ borderTopWidth: 2, borderColor: c.ink }}
          >
            <SheetHeader
              title={pickerCategory ? activeCategoryLabel : "Alle Getränke"}
              subtitle={`Antippen trägt ein · Stern macht zum Favoriten (${myDrinks.length}/${QUICK_PICK_SLOTS})`}
              onClose={() => setShowPickerModal(false)}
            />

            <TextField
              icon="search"
              placeholder={pickerCategory ? "Im ganzen Katalog suchen…" : "Getränk suchen…"}
              value={drinkSearch}
              onChangeText={setDrinkSearch}
              containerClassName="mb-4"
              rightElement={
                drinkSearch.length > 0 ? (
                  <TouchableOpacity onPress={() => setDrinkSearch("")} accessibilityLabel="Suche leeren">
                    <Ionicons name="close-circle" size={20} color={c.contentMuted} />
                  </TouchableOpacity>
                ) : undefined
              }
            />

            <ScrollView className="mb-4">
              {catalogSearchResults.length === 0 ? (
                <View className="py-10 items-center">
                  <Text className="text-content-muted font-body-medium text-sm text-center">
                    Nichts gefunden. Lege das Getränk unten selbst an oder scanne den Barcode.
                  </Text>
                </View>
              ) : (
                catalogSearchResults.map((item) => {
                  const chosen = myDrinks.some((d) => d.id === item.id);
                  return (
                    <StickerSurface
                      key={item.id}
                      tone={chosen ? "sun" : "surface"}
                      shadow={2}
                      className="flex-row items-center mb-2.5 pr-2"
                    >
                      <TouchableOpacity
                        onPress={(e) => {
                          setShowPickerModal(false);
                          handleLogDrink(item, e.nativeEvent.pageX, e.nativeEvent.pageY);
                        }}
                        accessibilityLabel={`${item.name} eintragen`}
                        className="flex-1 flex-row items-center px-3.5 py-3"
                      >
                        <Ionicons
                          name={drinkIonicon(item.category)}
                          size={20}
                          color={chosen ? c.onSticker : c.content}
                          style={{ marginRight: 12 }}
                        />
                        <View className="flex-1">
                          <Text
                            className="font-body-bold text-base"
                            style={{ color: chosen ? c.onSticker : c.content }}
                            numberOfLines={1}
                          >
                            {item.name}
                          </Text>
                          <Text
                            className="font-body text-xs mt-0.5"
                            style={{ color: chosen ? c.onSticker : c.contentMuted }}
                          >
                            {(item.volume / 1000).toFixed(2)} l · {item.abv}% · {item.category}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => toggleQuickPick(item)}
                        accessibilityLabel={`${item.name} ${
                          chosen ? "aus den Favoriten entfernen" : "zu den Favoriten hinzufügen"
                        }`}
                        className="w-11 h-11 items-center justify-center"
                      >
                        <Ionicons
                          name={chosen ? "star" : "star-outline"}
                          size={22}
                          color={chosen ? c.onSticker : c.contentMuted}
                        />
                      </TouchableOpacity>
                    </StickerSurface>
                  );
                })
              )}
            </ScrollView>

            <Button
              label="Eigenes Getränk anlegen"
              variant="primary"
              icon="add-circle"
              onPress={() => {
                triggerHaptic("light");
                setShowPickerModal(false);
                setPendingEan(null);
                setShowAddModal(true);
              }}
            />
          </View>
        </KeyboardSheet>
      </Modal>

      {/* ==========================================
          MODAL: CUSTOM DRINK CREATOR
          ========================================== */}
      <Modal
        visible={showAddModal}
        transparent
        animationType={SHEET_ANIMATION}
        onRequestClose={() => setShowAddModal(false)}
      >
        <KeyboardSheet className="flex-1 bg-black/70 justify-end">
          <View
            className="bg-bg rounded-t-sheet p-5 pb-9"
            style={{ borderTopWidth: 2, borderColor: c.ink }}
          >
            <SheetHeader
              title={pendingEan ? "Neues Getränk benennen" : "Eigenes Getränk erstellen"}
              onClose={() => {
                setPendingEan(null);
                setShowAddModal(false);
              }}
            />

            {pendingEan && (
              <StickerSurface tone="sky" shadow={2} className="p-3.5 mb-4 flex-row items-center">
                <Ionicons name="barcode" size={20} color={c.onSticker} />
                <Text
                  className="font-body-medium text-xs leading-5 ml-2.5 flex-1"
                  style={{ color: c.onSticker }}
                >
                  Diesen Barcode kennen wir noch nicht ({pendingEan}). Sag uns, was es ist — dann
                  findet ihn beim nächsten Mal jeder sofort.
                </Text>
              </StickerSurface>
            )}

            <TextField
              label="Getränke-Name"
              placeholder="z. B. Craft Beer, Hauswein, Gin Tonic"
              value={formName}
              onChangeText={setFormName}
              containerClassName="mb-3.5"
            />

            <Text className="text-content font-body-semibold text-sm mb-1.5">Kategorie</Text>
            <View className="flex-row flex-wrap gap-2 mb-3.5">
              {([
                { key: "Bier", label: "Biere" },
                { key: "Wein", label: "Weine" },
                { key: "Mischgetränk", label: "Cocktails" },
                { key: "Alkoholfrei", label: "Alkoholfrei" },
              ] as const).map((cat) => {
                const isActive = formCategory === cat.key;
                return (
                  <TouchableOpacity
                    key={cat.key}
                    onPress={() => {
                      triggerHaptic("light");
                      setFormCategory(cat.key);
                      if (cat.key === "Alkoholfrei") {
                        setFormAbv("0.0");
                      }
                    }}
                    className="px-3.5 py-2 rounded-full"
                    style={{
                      minHeight: 40,
                      justifyContent: "center",
                      backgroundColor: isActive ? c.accent2 : c.surface,
                      borderWidth: 2,
                      borderColor: c.ink,
                    }}
                  >
                    <Text
                      className="font-body-bold text-xs"
                      style={{ color: isActive ? c.onAccent2 : c.content }}
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View className="flex-row gap-3 mb-4">
              <TextField
                label="Menge (ml)"
                placeholder="z. B. 500"
                keyboardType="number-pad"
                value={formVolume}
                onChangeText={setFormVolume}
                containerClassName="flex-1"
              />
              <TextField
                label="Alkohol (% Vol.)"
                placeholder="z. B. 4.9"
                keyboardType="decimal-pad"
                editable={formCategory !== "Alkoholfrei"}
                value={formCategory === "Alkoholfrei" ? "0.0" : formAbv}
                onChangeText={setFormAbv}
                containerClassName="flex-1"
              />
            </View>

            {isValuesTooHigh && (
              <View className="mb-4 flex-row items-center">
                <Ionicons name="warning" size={18} color={c.danger} />
                <Text className="text-danger font-body-bold text-sm ml-2">Werte zu hoch!</Text>
              </View>
            )}

            <View className="flex-row gap-3">
              <View className="flex-1">
                <Button
                  label="Abbrechen"
                  variant="neutral"
                  onPress={() => setShowAddModal(false)}
                />
              </View>
              <View className="flex-1">
                <Button
                  label="Speichern"
                  variant="primary"
                  disabled={isValuesTooHigh}
                  onPress={handleCreateCustomDrink}
                />
              </View>
            </View>
          </View>
        </KeyboardSheet>
      </Modal>

      {/* Achievement Unlocked Announcement Modal */}
      {user && (
        <AchievementModal
          achievementId={activeAchievementId}
          onClose={() => setActiveAchievementId(null)}
        />
      )}

      {showScanner && (
        <React.Suspense fallback={null}>
          <BarcodeScanner
            visible={showScanner}
            busy={scanBusy}
            onClose={() => setShowScanner(false)}
            onScanned={handleScanned}
          />
        </React.Suspense>
      )}

      {/* ==========================================
          MODAL: PORTION & MENGEN-OPTIONEN (LONG PRESS)
          ========================================== */}
      <Modal
        visible={!!portionOptionsDrink}
        transparent
        animationType={SHEET_ANIMATION}
        onRequestClose={() => setPortionOptionsDrink(null)}
      >
        <KeyboardSheet className="flex-1 bg-black/70 justify-end">
          <View
            className="bg-bg rounded-t-sheet p-5 pb-9 max-h-[85%]"
            style={{ borderTopWidth: 2, borderColor: c.ink }}
          >
            {portionOptionsDrink && (() => {
              const presets = getVolumePresets(portionOptionsDrink.category, portionOptionsDrink.volume);
              const isWater = portionOptionsDrink.abv === 0;
              const gramsPerDrink = calculateAlcoholGrams(selectedPortionVolume, portionOptionsDrink.abv);
              let singlePoints = isWater ? 10 : 10 + Math.round(gramsPerDrink * 2);
              if (!isWater && katerSchutz.active) {
                singlePoints = Math.round(singlePoints * 1.25);
              }
              const totalEstimatedPoints = singlePoints * selectedPortionCount;

              return (
                <>
                  <SheetHeader
                    title={portionOptionsDrink.name}
                    subtitle={`${portionOptionsDrink.category} · ${portionOptionsDrink.abv}% Vol.`}
                    onClose={() => setPortionOptionsDrink(null)}
                  />

                  <Text className="text-content font-body-semibold text-sm mb-2">
                    Portionsgröße
                  </Text>
                  <View className="flex-row flex-wrap gap-2 mb-4">
                    {presets.map((preset) => {
                      const isSelected = selectedPortionVolume === preset.volume;
                      return (
                        <TouchableOpacity
                          key={`vol-${preset.volume}`}
                          onPress={() => {
                            triggerHaptic("light");
                            setSelectedPortionVolume(preset.volume);
                          }}
                          className="px-3.5 py-2.5 rounded-full flex-row items-center"
                          style={{
                            minHeight: 42,
                            backgroundColor: isSelected ? c.accent2 : c.surface,
                            borderWidth: 2,
                            borderColor: c.ink,
                          }}
                        >
                          <Text
                            className="font-body-bold text-sm"
                            style={{ color: isSelected ? c.onAccent2 : c.content }}
                          >
                            {preset.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text className="text-content font-body-semibold text-sm mb-2">
                    Anzahl / Runde
                  </Text>
                  <StickerSurface tone="surface" shadow={2} className="flex-row items-center justify-between p-2 mb-3">
                    <TouchableOpacity
                      onPress={() => {
                        triggerHaptic("light");
                        setSelectedPortionCount((cnt) => Math.max(1, cnt - 1));
                      }}
                      disabled={selectedPortionCount <= 1}
                      className="w-11 h-11 rounded-sticker items-center justify-center bg-surface-alt disabled:opacity-35"
                      style={{ borderWidth: 1.5, borderColor: c.ink }}
                    >
                      <Ionicons name="remove" size={20} color={c.content} />
                    </TouchableOpacity>

                    <View className="items-center px-4">
                      <Text className="text-content font-display-bold text-2xl">
                        {selectedPortionCount}×
                      </Text>
                      <Text className="text-content-muted font-body text-xs">
                        {((selectedPortionVolume * selectedPortionCount) / 1000).toFixed(2)} l gesamt
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => {
                        triggerHaptic("light");
                        setSelectedPortionCount((cnt) => Math.min(10, cnt + 1));
                      }}
                      disabled={selectedPortionCount >= 10}
                      className="w-11 h-11 rounded-sticker items-center justify-center bg-surface-alt disabled:opacity-35"
                      style={{ borderWidth: 1.5, borderColor: c.ink }}
                    >
                      <Ionicons name="add" size={20} color={c.content} />
                    </TouchableOpacity>
                  </StickerSurface>

                  <View className="flex-row gap-2 mb-5">
                    {[
                      { label: "1×", count: 1 },
                      { label: "2×", count: 2 },
                      { label: "3× Runde", count: 3 },
                      { label: "5×", count: 5 },
                    ].map((chip) => {
                      const isChipActive = selectedPortionCount === chip.count;
                      return (
                        <TouchableOpacity
                          key={`chip-${chip.count}`}
                          onPress={() => {
                            triggerHaptic("light");
                            setSelectedPortionCount(chip.count);
                          }}
                          className="flex-1 py-2.5 rounded-full items-center"
                          style={{
                            minHeight: 40,
                            backgroundColor: isChipActive ? c.stickerSun : c.surface,
                            borderWidth: 2,
                            borderColor: c.ink,
                          }}
                        >
                          <Text
                            className="font-body-bold text-xs"
                            style={{ color: isChipActive ? c.onSticker : c.content }}
                          >
                            {chip.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Button
                    label={`${selectedPortionCount}× ${portionOptionsDrink.name} eintragen (+${totalEstimatedPoints} XP)`}
                    variant="primary"
                    onPress={handleLogWithPortion}
                  />
                </>
              );
            })()}
          </View>
        </KeyboardSheet>
      </Modal>

      {/* ==========================================
          UNDO-LEISTE (5 Sekunden nach dem Loggen)
          ========================================== */}
      {undoState && (
        <View
          style={{
            position: "absolute",
            bottom: Platform.OS === "web" ? 24 : 16,
            left: 16,
            right: 16,
            zIndex: 9999,
            maxWidth: 600,
            alignSelf: "center",
          }}
        >
          <StickerSurface tone="surface" shadow={3} className="p-3.5 flex-row items-center justify-between">
            <View className="flex-row items-center flex-1 mr-3">
              <View
                className="w-9 h-9 rounded-full items-center justify-center mr-2.5"
                style={{
                  backgroundColor: c.stickerMint,
                  borderWidth: 2,
                  borderColor: c.ink,
                }}
              >
                <Ionicons name="checkmark" size={18} color={c.onSticker} />
              </View>
              <View className="flex-1">
                <Text className="text-content font-body-bold text-sm" numberOfLines={1}>
                  {undoState.drinkName} eingetragen
                </Text>
                <Text className="text-content-muted font-body text-xs">
                  +{undoState.pointsEarned} XP
                </Text>
              </View>
            </View>

            <View className="flex-row items-center gap-1.5">
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleUndo}
                accessibilityLabel="Eintrag rückgängig machen"
                className="px-3.5 py-2 rounded-sticker flex-row items-center"
                style={{
                  minHeight: 40,
                  backgroundColor: c.stickerSun,
                  borderWidth: 2,
                  borderColor: c.ink,
                }}
              >
                <Ionicons name="arrow-undo" size={15} color={c.onSticker} />
                <Text className="font-body-bold text-xs ml-1.5" style={{ color: c.onSticker }}>
                  Rückgängig
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                  setUndoState(null);
                }}
                accessibilityLabel="Schließen"
                className="w-10 h-10 items-center justify-center"
              >
                <Ionicons name="close" size={20} color={c.contentMuted} />
              </TouchableOpacity>
            </View>
          </StickerSurface>
        </View>
      )}
    </View>
  );
}
