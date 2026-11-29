import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  Animated as RNAnimated,
  Easing as RNEasing,
  Platform,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { apiService } from "@/services/api";
import { triggerHaptic } from "@/services/haptics";
import { User, Duel } from "@/services/mockData";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { NeverHaveIEver } from "@/components/games/NeverHaveIEver";
import { WhoWouldRather } from "@/components/games/WhoWouldRather";
import { WordBomb } from "@/components/games/WordBomb";
import { Busfahrer } from "@/components/games/Busfahrer";
import { Avatar } from "@/components/Avatar";
import { useThemeColors, useTheme } from "@/services/theme";
import { JoinRoomModal } from "@/components/games/JoinRoomModal";
import { MultiplayerLobbyModal } from "@/components/games/MultiplayerLobbyModal";
import { StoryGameShell } from "@/components/games/StoryGameShell";
import { ALL_TRUTHS, ALL_DARES } from "@/games/content";
import { NightSessionProvider, useNightSession } from "@/games/session";
import { SessionBar } from "@/components/games/SessionBar";
import { SessionReport } from "@/components/games/SessionReport";
import { SHEET_ANIMATION } from "@/components/KeyboardSafe";

// Card deck helper for Higher or Lower & Skull
export interface Card {
  suit: "♥" | "♦" | "♣" | "♠";
  value: number; // 2 to 14 (Jack=11, Queen=12, King=13, Ace=14)
  label: string;
}

// Scoreboard row returned by /api/scoreboard
export interface ScoreboardRow {
  id: string;
  username: string;
  currentLevel?: number;
  level?: number;
  title?: string;
  points?: number;
}

const SUITS: Card["suit"][] = ["♥", "♦", "♣", "♠"];
const VALUES = [
  { value: 2, label: "2" },
  { value: 3, label: "3" },
  { value: 4, label: "4" },
  { value: 5, label: "5" },
  { value: 6, label: "6" },
  { value: 7, label: "7" },
  { value: 8, label: "8" },
  { value: 9, label: "9" },
  { value: 10, label: "10" },
  { value: 11, label: "J" },
  { value: 12, label: "Q" },
  { value: 13, label: "K" },
  { value: 14, label: "A" },
];

const generateDeck = (): Card[] => {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const val of VALUES) {
      deck.push({ suit, value: val.value, label: val.label });
    }
  }
  return deck.sort(() => Math.random() - 0.5);
};

// Decks for "Wahrheit oder Pflicht" (Truth or Dare) from content.ts (50+ cards)
const TRUTHS: string[] = ALL_TRUTHS;
const DARES: string[] = ALL_DARES;

// Skull card rules
export interface SkullRule {
  value: string;
  name: string;
  desc: string;
}

const SKULL_RULES_NORMAL: Record<string, SkullRule> = {
  "2": { value: "2", name: "Wahl", desc: "Verteile 1 Schluck (auch Wasser) oder eine kleine Aufgabe an jemanden in der Runde." },
  "3": { value: "3", name: "Selbst", desc: "Nimm 1 Schluck (auch alkoholfrei) oder erzähle einen kurzen Fun-Fact über dich." },
  "4": { value: "4", name: "Boden", desc: "Alle berühren den Boden. Der Letzte nimmt 1 Schluck oder macht 5 Kniebeugen." },
  "5": { value: "5", name: "Team 1", desc: "Alle links von dir stoßen mit einem Schluck an — oder klatschen gemeinsam im Takt." },
  "6": { value: "6", name: "Team 2", desc: "Alle rechts von dir stoßen mit einem Schluck an — oder vergeben ein Kompliment." },
  "7": { value: "7", name: "Himmel", desc: "Alle strecken die Arme in die Luft. Der Letzte nimmt 1 Schluck oder denkt sich einen Toast aus." },
  "8": { value: "8", name: "Kumpel", desc: "Wähle einen Spiel-Partner. Immer wenn du anstößt, stößt ihr zusammen an (auch mit Wasser)." },
  "9": { value: "9", name: "Reimrunde", desc: "Sage ein Wort. Die Runde reimt im Kreis. Wer zögert, nimmt 1 Schluck oder setzt eine Runde aus." },
  "10": { value: "10", name: "Kategorie", desc: "Nenne eine Kategorie (z. B. Automarken). Wer nichts mehr weiß, nimmt 1 Schluck oder wählt die nächste Kategorie." },
  "J": { value: "J", name: "Regel", desc: "Stelle eine lustige Hausregel auf (z. B. keine Vornamen). Wer sie bricht, nimmt 1 Schluck oder zahlt ein Kompliment." },
  "Q": { value: "Q", name: "Fragekönig", desc: "Wer deine Fragen beantwortet, nimmt 1 Schluck oder antwortet mit einer Gegenfrage. Gilt bis zur nächsten Dame." },
  "K": { value: "K", name: "Königskrone", desc: "Erfinde einen gemeinsamen Toast für die Runde. Der vierte König hält eine 15-Sekunden-Festrede (oder nimmt 1 Schluck)." },
  "A": { value: "A", name: "Welle", desc: "La-Ola-Welle reihum! Wer den Einsatz verpasst, nimmt 1 Schluck (auch Wasser zählt) oder startet die nächste Runde." },
};

const SKULL_RULES_HARDCORE: Record<string, SkullRule> = {
  "2": { value: "2", name: "Doppel-Wahl", desc: "Verteile zwei Aufgaben oder je 1 Schluck (auch Wasser) auf zwei Mitspieler." },
  "3": { value: "3", name: "Solo-Challenge", desc: "Mach 10 Sekunden eine witzige Pose — oder nimm 1 Schluck (auch alkoholfrei)." },
  "4": { value: "4", name: "Boden-Sprint", desc: "Alle berühren den Boden. Der Letzte macht 5 Hampelmänner oder nimmt 1 Schluck." },
  "5": { value: "5", name: "Fitness-Runde", desc: "Alle mit dunklem Oberteil machen 5 Kniebeugen — oder stoßen mit 1 Schluck an." },
  "6": { value: "6", name: "Ehrengast", desc: "Bestimme den Ehrengast der Runde: alle stoßen auf ihn an (auch mit Wasser) oder applaudieren." },
  "7": { value: "7", name: "Blitz-Reaktion", desc: "Alle tippen auf den Tisch. Der Letzte erzählt eine kurze Anekdote oder nimmt 1 Schluck." },
  "8": { value: "8", name: "Trio-Pakt", desc: "Wähle 2 Partner: ihr spielt die nächsten 3 Runden im Team und stoßt gemeinsam an (auch mit Wasser)." },
  "9": { value: "9", name: "Turbo-Reim", desc: "Schnelles Reimen im Kreis. Wer patzt, imitiert ein Tier oder nimmt 1 Schluck." },
  "10": { value: "10", name: "Kategorie-Duell", desc: "Knifflige Kategorie wählen. Wer passt, gibt 1 Kompliment oder nimmt 1 Schluck." },
  "J": { value: "J", name: "Regel-Meister", desc: "Erstelle eine kreative Regel. Wer sie bricht, macht eine Verbeugung oder nimmt 1 Schluck." },
  "Q": { value: "Q", name: "Beichtstuhl", desc: "Beantworte eine mutige Frage der Gruppe ehrlich — oder nimm 1 Schluck (auch alkoholfrei)." },
  "K": { value: "K", name: "Königs-Aufgabe", desc: "Wer den König zieht, bringt der Runde eine Runde Wasser oder denkt sich die nächste Gruppen-Challenge aus." },
  "A": { value: "A", name: "Synchron-Toast", desc: "Alle heben gleichzeitig das Glas (Wasser zählt!) und sagen synchron ein Wort. Wer danebenliegt, erzählt einen Witz oder nimmt 1 Schluck." },
};

const SKULL_RULES_SPICY: Record<string, SkullRule> = {
  "2": { value: "2", name: "Kompliment-Wahl", desc: "Mach der Person mit dem besten Stil in der Runde ein Kompliment — oder nimm 1 Schluck." },
  "3": { value: "3", name: "Blickkontakt", desc: "Halte 15 Sekunden Blickkontakt mit deinem Nachbarn ohne zu lachen — oder nimm 1 Schluck." },
  "4": { value: "4", name: "Accessoire-Tausch", desc: "Tausche für 2 Runden ein Accessoire (Brille, Cap, Uhr) mit jemandem — oder nimm 1 Schluck." },
  "5": { value: "5", name: "Chat-Beichte", desc: "Erzähle von der peinlichsten Nachricht, die du je verschickt hast — oder nimm 1 Schluck." },
  "6": { value: "6", name: "Tanz-Einlage", desc: "Zeige 10 Sekunden lang deinen besten Dance-Move für die Runde — oder nimm 1 Schluck." },
  "7": { value: "7", name: "Umarmungs-Runde", desc: "Gib jemandem deiner Wahl ein High-Five oder eine Umarmung (nur wenn beide wollen) — oder nimm 1 Schluck." },
  "8": { value: "8", name: "Charme-Offensive", desc: "Sag der Person links von dir deinen schlechtesten Anmachspruch — oder nimm 1 Schluck." },
  "9": { value: "9", name: "Date-Story", desc: "Erzähle kurz von deinem lustigsten Date-Erlebnis — oder nimm 1 Schluck." },
  "10": { value: "10", name: "Wahrheit oder Wahl", desc: "Beantworte eine Flirt-Frage der Runde ehrlich — oder nimm 1 Schluck (auch Wasser zählt)." },
  "J": { value: "J", name: "Schulter-Check", desc: "Lobe zwei Dinge, die du an der Person rechts von dir besonders magst — oder nimm 1 Schluck." },
  "Q": { value: "Q", name: "Geheimnis-Frage", desc: "Stelle einer Person deiner Wahl eine mutige Frage — wer passt, nimmt 1 Schluck." },
  "K": { value: "K", name: "Film-Szene", desc: "Sprich deinen nächsten Satz so dramatisch wie in einer Liebesszene — oder nimm 1 Schluck." },
  "A": { value: "A", name: "Runden-Toast", desc: "Bringe einen charmanten Toast auf die gesamte Runde aus — wer lacht, nimmt 1 Schluck (auch alkoholfrei)." },
};

// Katalog aller Spiele — steuert die Übersicht. Neue Spiele nur hier
// eintragen und die zugehörige Komponente unten einhängen.
interface GameCatalogEntry {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  badge?: string;
}

const GAME_CATALOG: { category: string; games: GameCatalogEntry[] }[] = [
  {
    category: "🎭 Multi-Device Story-RPG (Live mit Raum-Code)",
    games: [
      {
        id: "story_court_treason",
        title: "Der Verrat am Königshof",
        description: "Game of Thrones trifft Social Deduction, geheime Rollen & Giftbecher.",
        icon: "shield-checkmark-outline",
        color: "#fbbf24",
        badge: "Story-RPG",
      },
      {
        id: "story_murder_express",
        title: "Mord im Mitternachts-Express",
        description: "1920er Noir-Krimi: Tunnel-Dunkelheit, Alibis & Kreuzverhör.",
        icon: "search-outline",
        color: "#38bdf8",
        badge: "Story-RPG",
      },
      {
        id: "story_haunted_manor",
        title: "Escape the Haunted Manor",
        description: "Co-Op Horror Survival: Gemeinsame HP, Flüche & Geister-Besessenheit.",
        icon: "skull-outline",
        color: "#c084fc",
        badge: "Story-RPG",
      },
    ],
  },
  {
    category: "Reden & Lachen",
    games: [
      {
        id: "neverhave",
        title: "Ich hab noch nie",
        description: "Der Klassiker. Wer es schon gemacht hat, erzählt oder nimmt 1 Schluck (auch Wasser).",
        icon: "chatbubbles-outline",
        color: "#38bdf8",
        badge: "Neu",
      },
      {
        id: "whowould",
        title: "Wer würde eher",
        description: "Abstimmen, wer am ehesten — mit Verteidigungsrede und Wahl (auch alkoholfrei).",
        icon: "people-outline",
        color: "#c084fc",
        badge: "Neu",
      },
      {
        id: "truth",
        title: "Wahrheit / Pflicht",
        description: "Flaschendrehen mit Fragen und Aufgaben.",
        icon: "wine-outline",
        color: "#a855f7",
      },
    ],
  },
  {
    category: "Karten & Glück",
    games: [
      {
        id: "busfahrer",
        title: "Busfahrer",
        description: "Vier Stufen richtig raten — oder von vorne.",
        icon: "bus-outline",
        color: "#34d399",
        badge: "Neu",
      },
      {
        id: "higherlower",
        title: "Höher / Tiefer",
        description: "Errate Kartenwerte oder trinke bei Fehlern.",
        icon: "trending-up-outline",
        color: "#fb923c",
      },
      {
        id: "cards",
        title: "Skull",
        description: "Kartenspiel mit Aufgaben von Normal bis 18+.",
        icon: "albums-outline",
        color: "#22d3ee",
      },
    ],
  },
  {
    category: "Tempo & Wettkampf",
    games: [
      {
        id: "wordbomb",
        title: "Wortbombe",
        description: "Begriff nennen, weitergeben — wer die Bombe hält, trinkt.",
        icon: "flame-outline",
        color: "#f43f5e",
        badge: "Neu",
      },
      {
        id: "duels",
        title: "1v1 Duell",
        description: "Fordere einen Freund zum Echtzeit-Punkterennen.",
        icon: "trophy-outline",
        color: "#fbbf24",
      },
    ],
  },
];

// Spiele, die über die Party-Lobby gestartet werden (brauchen Mitspieler).
export type LobbyGameId =
  | "cards"
  | "higherlower"
  | "truth"
  | "neverhave"
  | "whowould"
  | "wordbomb"
  | "busfahrer"
  | null;

// Zusätzlich das 1v1-Duell, das ohne Lobby direkt geöffnet wird.
export type FullscreenGameId = LobbyGameId | "duels";

export interface GamePlayer {
  id: string;
  name: string;
  avatar?: string | null;
  isGuest: boolean;
}

export interface SavedGameState {
  activeFullscreenGame: FullscreenGameId;
  lobbyGameSelected: LobbyGameId;
  runningGame: LobbyGameId;
  players: GamePlayer[];
  todGameStarted: boolean;
  todSelectedPlayerId: string | null;
  todType: "truth" | "dare" | null;
  todIndex: number;

  hlStatus: "setup" | "playing" | "predicting" | "correct" | "gameover" | "passed";
  hlScore: number;
  hlPot: number;
  hlDeck: Card[];
  hlCurrentCard: Card | null;
  hlRevealCard: Card | null;
  hlGuess: "higher" | "lower" | "equal" | null;

  skullStatus: "setup" | "drawn";
  skullMode: "normal" | "hardcore" | "spicy";
  skullDeck: Card[];
  currentSkullCard: Card | null;
}

/**
 * Der Spielebildschirm. Steckt in einem NightSessionProvider (siehe unten),
 * damit alle Spiele und ihre Vollbild-Modals denselben Sessionzustand sehen —
 * Punkte, Akt, aktive Regeln und Joker laufen über den Spielwechsel hinweg
 * weiter, statt bei jedem Spiel neu bei null anzufangen.
 */
function GamesScreenContent() {
  const c = useThemeColors();
  const session = useNightSession();
  const { scheme } = useTheme();
  const [activeFullscreenGame, setActiveFullscreenGame] = useState<FullscreenGameId>(null);
  const [lobbyGameSelected, setLobbyGameSelected] = useState<LobbyGameId>(null);
  const [runningGame, setRunningGame] = useState<LobbyGameId>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [friendsList, setFriendsList] = useState<User[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [duels, setDuels] = useState<Duel[]>([]);
  const [loading, setLoading] = useState(true);

  // Lobby state
  const [players, setPlayers] = useState<GamePlayer[]>([]);
  const [guestNameInput, setGuestNameInput] = useState("");
  const [showFriendSelector, setShowFriendSelector] = useState(false);
  const [showSessionReport, setShowSessionReport] = useState(false);

  // Multi-Device Story-RPG State
  const [showJoinRoomModal, setShowJoinRoomModal] = useState(false);
  const [activeStoryLobby, setActiveStoryLobby] = useState<{ roomCode: string; myPlayerId: string; myPlayerToken: string; isHost: boolean } | null>(null);
  const [activeStoryGame, setActiveStoryGame] = useState<{ roomCode: string; myPlayerId: string; myPlayerToken: string; initialRoomData: any } | null>(null);

  // 1v1 Duels Creator state
  const [showCreateDuel, setShowCreateDuel] = useState(false);
  const [selectedOpponentId, setSelectedOpponentId] = useState("");
  const [duelDuration, setDuelDuration] = useState("120"); // 2 hours

  // Truth or Dare states
  const [todGameStarted, setTodGameStarted] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<GamePlayer | null>(null);
  const [todType, setTodType] = useState<"truth" | "dare" | null>(null);
  const [todIndex, setTodIndex] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);

  // Animated values
  const spinAnim = useRef(new RNAnimated.Value(0)).current;
  const currentRotationValRef = useRef(0);
  const pulseScale = useRef(new RNAnimated.Value(1.0)).current;
  const isMountedRef = useRef(true);

  // Higher or Lower states
  const [hlDeck, setHlDeck] = useState<Card[]>([]);
  const [hlCurrentCard, setHlCurrentCard] = useState<Card | null>(null);
  const [hlScore, setHlScore] = useState(0);
  // Einsatz der laufenden Serie. Verdoppelt sich mit jeder richtigen Ansage
  // und ist bei einem Fehler komplett weg.
  const [hlPot, setHlPot] = useState(0);
  // Was zuletzt gesichert wurde — nur für die Anzeige nach dem Aussteigen.
  const [hlBanked, setHlBanked] = useState(0);
  // Angesagt, aber noch nicht aufgelöst — solange tippen die Zuschauer.
  const [hlPendingGuess, setHlPendingGuess] = useState<"higher" | "lower" | "equal" | null>(null);
  const [hlBelievers, setHlBelievers] = useState<string[]>([]);
  const [hlStatus, setHlStatus] = useState<"setup" | "playing" | "predicting" | "correct" | "gameover" | "passed">("setup");
  const [hlGuess, setHlGuess] = useState<"higher" | "lower" | "equal" | null>(null);
  const [hlRevealCard, setHlRevealCard] = useState<Card | null>(null);
  const [showHlWrongModal, setShowHlWrongModal] = useState(false);

  // Skull Card Game states
  const [skullMode, setSkullMode] = useState<"normal" | "hardcore" | "spicy">("normal");
  const [skullDeck, setSkullDeck] = useState<Card[]>([]);
  const [currentSkullCard, setCurrentSkullCard] = useState<Card | null>(null);
  const [skullStatus, setSkullStatus] = useState<"setup" | "drawn">("setup");

  // Cancellation confirmation
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // Component Mount Lifecycle for Animation Cleanup
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      spinAnim.stopAnimation();
      pulseScale.stopAnimation();
    };
  }, [spinAnim, pulseScale]);

  // Load preferences and game state on mount
  const loadInitialData = useCallback(async () => {
    // 1. Load Saved Game State first (fast and offline safe)
    try {
      const json = await AsyncStorage.getItem("trinkduell_party_game_state");
      if (json) {
        const state: SavedGameState = JSON.parse(json);
        setActiveFullscreenGame(state.activeFullscreenGame);
        setLobbyGameSelected(state.lobbyGameSelected);
        setRunningGame(state.runningGame || null);
        const restoredPlayers = Array.isArray(state.players) ? state.players : [];
        setPlayers(restoredPlayers);
        setTodGameStarted(state.todGameStarted || false);

        // Find player in the loaded list safely
        if (state.todSelectedPlayerId) {
          const matched = restoredPlayers.find((p) => p.id === state.todSelectedPlayerId);
          setSelectedPlayer(matched || null);
        } else {
          setSelectedPlayer(null);
        }

        setTodType(state.todType || null);
        setTodIndex(state.todIndex || 0);

        setHlStatus(state.hlStatus || "setup");
        setHlScore(state.hlScore || 0);
        setHlPot(state.hlPot || 0);
        setHlDeck(state.hlDeck || []);
        setHlCurrentCard(state.hlCurrentCard || null);
        setHlRevealCard(state.hlRevealCard || null);
        setHlGuess(state.hlGuess || null);
        setShowHlWrongModal(state.hlStatus === "gameover");

        setSkullStatus(state.skullStatus || "setup");
        setSkullMode(state.skullMode || "normal");
        setSkullDeck(state.skullDeck || []);
        setCurrentSkullCard(state.currentSkullCard || null);
      }
    } catch (error) {
      console.error("Failed to load saved game state:", error);
    } finally {
      setLoading(false);
    }
    // 2. Serverdaten nachladen.
    //
    // Lief bis zum 21.08.2026 in vier nacheinander abgewarteten Aufrufen —
    // also vier volle Umläufe zum Server, bevor der Schirm etwas zeigte —
    // und holte die Rangliste zusätzlich mit einem eigenen `fetch` an der
    // API-Schicht vorbei, samt handgebautem Authorization-Header und einem
    // Rückfall auf ein erfundenes „mock-jwt-token-…". Damit fehlten das
    // Zeitlimit, die 401-Behandlung und die Fehlertexte des Servers.
    try {
      const [me, allUsers, allDuels, scoreboardRows] = await Promise.all([
        apiService.getCurrentUser().catch(() => null),
        apiService.getUsers().catch(() => []),
        apiService.getDuels().catch(() => []),
        apiService.getScoreboard("all").catch((err) => {
          console.warn("Rangliste im Spiele-Reiter nicht verfügbar:", err);
          return [];
        }),
      ]);

      // Build safe fallback current user if me is null
      const currentUserObj: User = me || {
        id: "guest-user",
        name: "Spieler",
        avatar: undefined,
        rank: "Bronze",
        level: 1,
        currentLevel: 1,
        title: "Neuling",
        points: 0,
        alcoholGrams: 0,
        achievements: [],
      };

      // Enrich users with levels and titles from scoreboard
      const byId = new Map(scoreboardRows.map((row) => [row.id, row]));
      const byName = new Map(scoreboardRows.map((row) => [row.username, row]));
      const enrichedUsers = allUsers.map((u) => {
        const sbUser = byId.get(u.id) || byName.get(u.name);
        return {
          ...u,
          currentLevel: sbUser?.currentLevel || sbUser?.level || u.currentLevel || u.level || 1,
          title: sbUser?.title || u.title || "Neuling",
        };
      });

      const meSbUser = byId.get(currentUserObj.id) || byName.get(currentUserObj.name);
      const enrichedCurrentUser: User = {
        ...currentUserObj,
        currentLevel: meSbUser?.currentLevel || meSbUser?.level || currentUserObj.currentLevel || currentUserObj.level || 1,
        title: meSbUser?.title || currentUserObj.title || "Neuling",
      };

      setCurrentUser(enrichedCurrentUser);
      setUsers(enrichedUsers.filter((u) => u.id !== currentUserObj.id));
      setDuels(allDuels);

      // Vorbelegung nur, solange noch nichts gewaehlt ist. Ueber den
      // Aktualisierer statt ueber den gelesenen Wert: sonst haengt
      // loadInitialData an selectedOpponentId, und der Fokus-Effekt wuerde
      // bei jeder Gegnerauswahl neu laden.
      const firstOpponent = enrichedUsers.find((u) => u.id !== currentUserObj.id);
      if (firstOpponent) setSelectedOpponentId((prev) => prev || firstOpponent.id);
    } catch (error) {
      console.warn("Failed to load server-side data in games screen, using offline fallbacks:", error);
    }
    // Nur stabile Setter im Rumpf, deshalb keine Abhaengigkeiten.
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadInitialData();
    }, [loadInitialData])
  );

  // Global State Persistence Auto-Save Effect
  useEffect(() => {
    if (loading) return;
    const saveState = async () => {
      try {
        const state: SavedGameState = {
          activeFullscreenGame,
          lobbyGameSelected,
          runningGame,
          players,
          todGameStarted,
          todSelectedPlayerId: selectedPlayer ? selectedPlayer.id : null,
          todType,
          todIndex,
          hlStatus,
          hlScore,
          hlPot,
          hlDeck,
          hlCurrentCard,
          hlRevealCard,
          hlGuess,
          skullStatus,
          skullMode,
          skullDeck,
          currentSkullCard,
        };
        await AsyncStorage.setItem("trinkduell_party_game_state", JSON.stringify(state));
      } catch (e) {
        console.warn("Failed to persist game state:", e);
      }
    };
    saveState();
  }, [
    activeFullscreenGame,
    lobbyGameSelected,
    runningGame,
    players,
    todGameStarted,
    selectedPlayer,
    todType,
    todIndex,
    hlStatus,
    hlScore,
    hlPot,
    hlDeck,
    hlCurrentCard,
    hlRevealCard,
    hlGuess,
    skullStatus,
    skullMode,
    skullDeck,
    currentSkullCard,
    loading,
  ]);

  // Pulse Selected Player effect — with cleanup return to prevent memory leaks
  useEffect(() => {
    let anim: RNAnimated.CompositeAnimation | null = null;
    if (selectedPlayer) {
      pulseScale.setValue(1.0);
      anim = RNAnimated.loop(
        RNAnimated.sequence([
          RNAnimated.timing(pulseScale, {
            toValue: 1.15,
            duration: 500,
            easing: RNEasing.inOut(RNEasing.ease),
            useNativeDriver: true,
          }),
          RNAnimated.timing(pulseScale, {
            toValue: 1.0,
            duration: 500,
            easing: RNEasing.inOut(RNEasing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      anim.start();
    } else {
      pulseScale.setValue(1.0);
    }
    return () => {
      anim?.stop();
    };
  }, [selectedPlayer, pulseScale]);

  // Platform-Safe Confirm Game Cancellation
  const performCancelGame = async () => {
    await triggerHaptic("medium");

    // Reset all game states
    setActiveFullscreenGame(null);
    setLobbyGameSelected(null);
    setRunningGame(null);
    setPlayers([]);
    setTodGameStarted(false);
    setSelectedPlayer(null);
    setTodType(null);
    setTodIndex(0);

    setHlStatus("setup");
    setHlScore(0);
    setHlPot(0);
    setHlDeck([]);
    setHlCurrentCard(null);
    setHlRevealCard(null);
    setHlGuess(null);
    setShowHlWrongModal(false);

    setSkullStatus("setup");
    setSkullMode("normal");
    setSkullDeck([]);
    setCurrentSkullCard(null);

    // Mit dem Abbruch endet auch die Nacht: Punkte, Akt, Regeln und Joker.
    session?.end();

    await AsyncStorage.removeItem("trinkduell_party_game_state");
  };

  const renderCancelConfirmOverlay = () => {
    if (!showCancelConfirm) return null;
    return (
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(2, 6, 23, 0.9)",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 999,
        }}
        className="px-6"
      >
        <View className="bg-surface border border-accent-2/30 w-full max-w-[320px] rounded-3xl p-6 items-center shadow-2xl">
          <Ionicons name="warning-outline" size={48} color={c.accent2} style={{ marginBottom: 16 }} />
          <Text className="text-content text-base font-black uppercase tracking-wider text-center mb-2">
            Spiel abbrechen?
          </Text>
          <Text className="text-content-muted text-xs font-medium text-center mb-6 leading-relaxed">
            Möchtest du das aktuelle Spiel wirklich beenden? Alle Spieler und der gesamte Spielstand werden gelöscht.
          </Text>
          <View className="flex-row space-x-3 w-full">
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                setShowCancelConfirm(false);
              }}
              className="flex-1 bg-bg border border-line py-3.5 rounded-2xl items-center"
            >
              <Text className="text-content-muted font-bold text-xs uppercase tracking-wider">Nein</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={async () => {
                setShowCancelConfirm(false);
                await performCancelGame();
              }}
              className="flex-1 bg-accent-2 py-3.5 rounded-2xl items-center shadow active:scale-95"
            >
              <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Ja, abbrechen</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  const loadFriendsForLobby = async () => {
    if (!currentUser) return;
    setFriendsLoading(true);
    try {
      const data = await apiService.getFriends(currentUser.name);
      setFriendsList(data.friends || []);
    } catch (error) {
      console.warn("Failed to load friends in lobby selector:", error);
    } finally {
      setFriendsLoading(false);
    }
  };

  // Lobby actions
  const addGuestPlayer = () => {
    if (!guestNameInput.trim()) return;
    triggerHaptic("light");
    const name = guestNameInput.trim();
    if (players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      Alert.alert("Info", "Ein Spieler mit diesem Namen ist bereits in der Lobby.");
      return;
    }
    setPlayers((prev) => [
      ...prev,
      {
        id: `guest-${Date.now()}-${Math.random()}`,
        name,
        isGuest: true,
      },
    ]);
    setGuestNameInput("");
  };

  const addFriendPlayer = (friend: User) => {
    triggerHaptic("light");
    if (players.some((p) => p.id === friend.id)) {
      Alert.alert("Info", "Dieser Spieler ist bereits in der Lobby.");
      return;
    }
    setPlayers((prev) => [
      ...prev,
      {
        id: friend.id,
        name: friend.name,
        avatar: friend.avatar,
        isGuest: false,
      },
    ]);
    setShowFriendSelector(false);
  };

  const removePlayer = (id: string) => {
    triggerHaptic("medium");
    setPlayers((prev) => prev.filter((p) => p.id !== id));
    if (selectedPlayer?.id === id) {
      setSelectedPlayer(null);
    }
  };

  const startSelectedGame = () => {
    if (players.length < 2) {
      Alert.alert("Lobby unvollständig", "Es müssen mindestens 2 Spieler in der Lobby sein!");
      return;
    }
    triggerHaptic("success");

    // „Die Nacht" beginnt beim ersten Spiel und läuft über alle weiteren
    // hinweg weiter — Punkte, Regeln und Joker überleben den Spielwechsel.
    // Eine schon laufende Session wird NICHT zurückgesetzt: der Wechsel von
    // einem Spiel ins nächste ist der Normalfall, nicht ein Neuanfang.
    if (session && !session.active) {
      session.begin(players);
    }

    if (lobbyGameSelected === "higherlower") {
      startHigherLower();
    } else if (lobbyGameSelected === "cards") {
      startSkullGame();
    } else if (lobbyGameSelected === "truth") {
      setTodGameStarted(true);
      setRunningGame("truth");
      setActiveFullscreenGame("truth");
    } else if (lobbyGameSelected) {
      // Die neueren Spiele halten ihren Zustand selbst und brauchen hier
      // keine Vorbereitung — Lobby-Auswahl direkt übernehmen.
      setRunningGame(lobbyGameSelected);
      setActiveFullscreenGame(lobbyGameSelected);
    }
  };

  // 1v1 Duels Challenge Actions
  const handleCreateDuel = async () => {
    if (!selectedOpponentId) {
      Alert.alert("Fehler", "Bitte wähle einen Gegner aus.");
      return;
    }

    try {
      await triggerHaptic("success");
      await apiService.createDuel(selectedOpponentId, parseInt(duelDuration, 10));
      setShowCreateDuel(false);
      await loadInitialData();
      Alert.alert("Herausforderung gesendet!", "Dein Gegner muss das Duell jetzt annehmen.");
    } catch {
      await triggerHaptic("error");
      Alert.alert("Fehler", "Duell konnte nicht gestartet werden.");
    }
  };

  const handleAcceptDuel = async (duelId: string) => {
    try {
      await triggerHaptic("success");
      await apiService.acceptDuel(duelId);
      await loadInitialData();
    } catch {
      await triggerHaptic("error");
      Alert.alert("Fehler", "Konnte das Duell nicht annehmen.");
    }
  };

  // Truth or Dare actions with safe animation completion
  const spinBottle = () => {
    if (isSpinning || players.length === 0) return;

    triggerHaptic("medium");
    setIsSpinning(true);
    setSelectedPlayer(null);
    setTodType(null);

    const randomIndex = Math.floor(Math.random() * players.length);
    const R = 6; // 6 full spins
    const playerAngle = (randomIndex * 360) / players.length;
    const targetAngle = 360 * R + playerAngle;

    // Reset rotation angle modulo 360 to ensure clockwise rotation on repeat spins
    const lastAngle = currentRotationValRef.current % 360;
    spinAnim.setValue(lastAngle);
    currentRotationValRef.current = targetAngle;

    RNAnimated.timing(spinAnim, {
      toValue: targetAngle,
      duration: 2500,
      easing: RNEasing.out(RNEasing.cubic),
      useNativeDriver: true,
    }).start(async () => {
      if (!isMountedRef.current) return;
      await triggerHaptic("success");
      setIsSpinning(false);
      const chosen = players[randomIndex];
      if (chosen) {
        setSelectedPlayer(chosen);
        setTodIndex(Math.floor(Math.random() * TRUTHS.length));
      }
    });
  };

  const spinAngle = spinAnim.interpolate({
    inputRange: [0, 360],
    outputRange: ["0deg", "360deg"],
  });

  // Higher or Lower actions
  const startHigherLower = () => {
    const deck = generateDeck();
    const firstCard = deck.pop()!;
    setHlDeck(deck);
    setHlCurrentCard(firstCard);
    setHlRevealCard(null);
    setHlScore(0);
    setHlPot(0);
    setHlStatus("playing");
    setShowHlWrongModal(false);

    setRunningGame("higherlower");
    setActiveFullscreenGame("higherlower");
  };

  /**
   * Ansage des aktiven Spielers.
   *
   * Ab drei Personen kommt vor der Auflösung eine Tippdurchgang: die
   * Zuschauer sagen, ob sie daran glauben. Ohne das schaut bei jedem Zug die
   * halbe Runde nur zu — und passives Zuschauen ist der Punkt, an dem Gruppen
   * aussteigen. Zu zweit wäre der Schritt nur Umstand, deshalb entfällt er.
   */
  const playHigherLower = (guess: "higher" | "lower" | "equal") => {
    if (!hlCurrentCard) return;
    triggerHaptic("light");

    if (session?.active && session.players.length >= 3) {
      setHlPendingGuess(guess);
      setHlBelievers([]);
      setHlStatus("predicting");
      return;
    }
    resolveHlGuess(guess);
  };

  const resolveHlGuess = (guess: "higher" | "lower" | "equal") => {
    if (!hlCurrentCard) return;

    let deckCopy = [...hlDeck];
    if (deckCopy.length === 0) {
      deckCopy = generateDeck();
    }
    const nextCard = deckCopy.pop()!;
    setHlDeck(deckCopy);
    setHlRevealCard(nextCard);
    setHlGuess(guess);

    const prevVal = hlCurrentCard.value;
    const nextVal = nextCard.value;

    let correct = false;
    if (guess === "higher" && nextVal > prevVal) correct = true;
    if (guess === "lower" && nextVal < prevVal) correct = true;
    if (guess === "equal" && nextVal === prevVal) correct = true;

    // Tipps abrechnen: wer richtig lag, bekommt Punkte. Zuschauen wird damit
    // zur Handlung statt zur Wartezeit.
    if (session?.active && hlPendingGuess) {
      const aktiv = session.currentPlayer?.id;
      for (const p of session.players) {
        if (p.id === aktiv) continue;
        const glaubte = hlBelievers.includes(p.id);
        if (glaubte === correct) session.award(p.id, 5);
      }
    }
    setHlPendingGuess(null);
    setHlBelievers([]);

    if (correct) {
      // Push your luck: jede richtige Ansage verdoppelt den Einsatz. Der
      // Reiz entsteht nicht aus dem Raten, sondern aus der Frage, wann man
      // aufhört — vorher war jede Runde gleich viel wert, nämlich nichts.
      setHlPot((p) => (p === 0 ? 10 : p * 2));
      setHlStatus("correct");
    } else {
      setHlStatus("gameover");
      setShowHlWrongModal(true);
      triggerHaptic("error");
    }
  };

  const nextHigherLowerRound = () => {
    if (hlRevealCard) {
      triggerHaptic("success");
      setHlCurrentCard(hlRevealCard);
      setHlRevealCard(null);
      setHlScore((s) => s + 1);
      setHlGuess(null);
      setHlStatus("playing");
    }
  };

  /** Aussteigen und den Einsatz sichern. */
  const passHigherLower = () => {
    triggerHaptic("success");
    if (session && hlPot > 0) {
      const spieler = session.currentPlayer;
      if (spieler) setHlBanked(session.award(spieler.id, hlPot));
    }
    session?.countRound();
    session?.nextTurn();
    setHlPot(0);
    setHlScore(0);
    setHlPot(0);
    setHlStatus("passed");
  };

  const handleHlWrongModalDismiss = () => {
    triggerHaptic("light");
    setShowHlWrongModal(false);
    // Verloren: der Einsatz ist weg, der Nächste ist dran.
    setHlPot(0);
    setHlScore(0);
    setHlPot(0);
    session?.countRound();
    session?.nextTurn();
    if (hlRevealCard) {
      setHlCurrentCard(hlRevealCard);
      setHlRevealCard(null);
      setHlGuess(null);
      setHlStatus("playing");
    }
  };

  // Skull Card Game actions
  const startSkullGame = () => {
    const deck = generateDeck();
    setSkullDeck(deck);
    setCurrentSkullCard(null);
    setSkullStatus("drawn");

    setRunningGame("cards");
    setActiveFullscreenGame("cards");
  };

  const drawSkullCard = () => {
    let deckCopy = [...skullDeck];
    if (deckCopy.length === 0) {
      deckCopy = generateDeck();
    }
    triggerHaptic("medium");
    const drawn = deckCopy.pop()!;
    setSkullDeck(deckCopy);
    setCurrentSkullCard(drawn);
    setSkullStatus("drawn");

    // Die gezogene Regel bleibt für den Rest der Nacht in Kraft.
    //
    // Vorher wurde jede der 40 Regelkarten vorgelesen und sofort vergessen —
    // deshalb fühlte sich die fünfzehnte Karte an wie die erste. Beim Vorbild
    // (Kings Cup) stapeln sich die Regeln, und genau daher kommt die
    // Spieldauer: nach zwanzig Minuten gelten sechs Regeln gleichzeitig,
    // jeder verstößt ständig gegen irgendeine, und das eskaliert von selbst.
    const rule = getSkullRule(drawn);
    if (rule.name) {
      session?.addRule({ source: "Skull", name: rule.name, desc: rule.desc });
    }
    session?.countRound();
  };

  const getSkullRule = (card: Card | null): SkullRule => {
    if (!card) return { value: "", name: "", desc: "" };
    const rules =
      skullMode === "hardcore"
        ? SKULL_RULES_HARDCORE
        : skullMode === "spicy"
        ? SKULL_RULES_SPICY
        : SKULL_RULES_NORMAL;

    return (
      rules[card.label] || {
        value: card.label,
        name: "Aufgabe",
        desc: "Nimm 1 Schluck (auch Wasser zählt) oder stell dich einer kleinen Aufgabe! 🍻",
      }
    );
  };

  const getRemainingTimeText = (endTimeStr: string | null) => {
    if (!endTimeStr) return "-";
    const diff = new Date(endTimeStr).getTime() - Date.now();
    if (diff <= 0) return "Beendet";
    const hours = Math.floor(diff / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    return `${hours} Std. ${mins} Min.`;
  };

  if (loading || !currentUser) {
    return (
      <View className="flex-1 bg-bg items-center justify-center">
        <ActivityIndicator size="large" color={c.accent} />
      </View>
    );
  }

  const activeSavedGameText = () => {
    if (!runningGame) return null;
    for (const category of GAME_CATALOG) {
      const match = category.games.find((g) => g.id === runningGame);
      if (match) return match.title;
    }
    return null;
  };

  return (
    <View className="flex-1 bg-bg">
      {/* Lobby selector screen or Main Hub */}
      {lobbyGameSelected === null && activeFullscreenGame === null ? (
        <ScrollView className="flex-1 px-5 pt-4" showsVerticalScrollIndicator={false}>
          <Text className="text-content-faint text-[10px] font-black uppercase tracking-widest mb-1 mt-2">
            Bereit für die Runde?
          </Text>
          <Text className="text-content text-xl font-black mb-6">Trinkspiele & Duelle 🎮</Text>

          {/* Active Night Session Banner */}
          {session && session.active && (
            <View className="bg-surface border border-accent/40 rounded-3xl p-5 mb-6 relative overflow-hidden shadow-lg">
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-accent text-[9px] font-black uppercase tracking-widest">
                  Laufende Nacht aktiv 🌙
                </Text>
                <View className="bg-accent/20 px-2 py-0.5 rounded-md">
                  <Text className="text-accent text-[8.5px] font-black uppercase">
                    {session.actLabel}
                  </Text>
                </View>
              </View>
              <Text className="text-content text-sm font-black mb-1">
                {session.rounds} Runden gespielt · {session.players.length} Spieler
              </Text>
              {session.leader && (
                <Text className="text-content-faint text-[10px] font-bold mb-4">
                  Aktuell in Führung: 👑 {session.leader.name} ({session.leader.points} Pkt.)
                </Text>
              )}
              <View className="flex-row space-x-3 gap-2">
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic("medium");
                    setShowSessionReport(true);
                  }}
                  className="flex-1 bg-accent py-3 rounded-2xl items-center shadow active:scale-95 flex-row justify-center"
                >
                  <Ionicons name="trophy-outline" size={14} color={c.onAccent} />
                  <Text className="text-on-accent font-black text-xs uppercase tracking-wider ml-1.5">
                    Auswertung &amp; Abschluss
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Active Saved Game Banner */}
          {runningGame !== null && (
            <View className="bg-surface border border-accent-2/35 rounded-3xl p-5 mb-6 relative overflow-hidden shadow-lg">
              <Text className="text-accent-2-ink text-[9px] font-black uppercase tracking-widest mb-1">
                Spiel läuft noch! 🎮
              </Text>
              <Text className="text-content text-sm font-black mb-1">{activeSavedGameText()}</Text>
              <Text className="text-content-faint text-[9.5px] font-medium leading-relaxed mb-4">
                Ein Spiel ist bereits aktiv. Möchtest du an derselben Stelle fortfahren oder abbrechen?
              </Text>
              <View className="flex-row space-x-3">
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic("success");
                    if (runningGame) {
                      setActiveFullscreenGame(runningGame);
                    }
                  }}
                  className="flex-1 bg-accent-2 py-3 rounded-2xl items-center shadow"
                >
                  <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Fortsetzen</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowCancelConfirm(true)}
                  className="flex-1 bg-bg border border-line py-3 rounded-2xl items-center"
                >
                  <Text className="text-content-muted font-black text-xs uppercase tracking-wider">Abbrechen</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Multi-Device Room Action Banner */}
          <View className="bg-surface border border-accent/30 rounded-3xl p-5 mb-6 shadow-xl">
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-row items-center">
                <View className="w-8 h-8 rounded-xl bg-accent/20 border border-accent/30 items-center justify-center mr-2.5">
                  <Ionicons name="phone-portrait-outline" size={16} color={c.accent} />
                </View>
                <Text className="text-content text-sm font-black uppercase tracking-wide">
                  Multi-Handy Partyspiele
                </Text>
              </View>
              <View className="px-2 py-0.5 rounded-full bg-accent/20">
                <Text className="text-accent text-[8px] font-black uppercase">Live Sync</Text>
              </View>
            </View>
            <Text className="text-content-faint text-xs font-medium mb-4 leading-relaxed">
              Spielt alle gleichzeitig auf euren eigenen Handys mit Raum-Code – mit geheimen Rollen & dynamischer Story!
            </Text>

            <View className="flex-row space-x-3 gap-2.5">
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={async () => {
                  triggerHaptic("heavy");
                  try {
                    const hostName = currentUser?.name || "Host";
                    const hostAvatar = currentUser?.avatar || null;
                    const res = await apiService.createGameRoom("court_treason", hostName, hostAvatar);
                    if (res && res.success) {
                      setActiveStoryLobby({
                        roomCode: res.code,
                        myPlayerId: res.hostId,
                        myPlayerToken: res.playerToken,
                        isHost: true,
                      });
                    }
                  } catch (err: any) {
                    const msg = err.response?.data?.error || err.message || "Raum konnte nicht erstellt werden.";
                    if (Platform.OS === "web") {
                      window.alert(msg);
                    } else {
                      Alert.alert("Fehler", msg);
                    }
                  }
                }}
                className="flex-1 bg-accent py-3 rounded-2xl items-center flex-row justify-center shadow active:scale-95"
              >
                <Ionicons name="add-circle" size={16} color={c.onAccent} />
                <Text className="text-on-accent font-black text-xs uppercase tracking-wider ml-1.5">
                  Lobby erstellen
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  triggerHaptic("medium");
                  setShowJoinRoomModal(true);
                }}
                className="flex-1 bg-bg border border-line py-3 rounded-2xl items-center flex-row justify-center active:border-accent"
              >
                <Ionicons name="log-in-outline" size={16} color={c.content} />
                <Text className="text-content font-black text-xs uppercase tracking-wider ml-1.5">
                  Code eingeben
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {GAME_CATALOG.map((category) => (
            <View key={category.category} className="mb-2">
              <Text className="text-content-faint text-[10px] font-black uppercase tracking-widest mb-3">
                {category.category}
              </Text>
              <View className="flex-row flex-wrap justify-between">
                {category.games.map((game) => (
                  <TouchableOpacity
                    key={game.id}
                    onPress={async () => {
                      triggerHaptic("medium");
                      if (game.id.startsWith("story_")) {
                        const storyGameId = game.id.replace("story_", "");
                        try {
                          const hostName = currentUser?.name || "Host";
                          const hostAvatar = currentUser?.avatar || null;
                          const res = await apiService.createGameRoom(storyGameId, hostName, hostAvatar);
                          if (res && res.success) {
                            setActiveStoryLobby({
                              roomCode: res.code,
                              myPlayerId: res.hostId,
                              myPlayerToken: res.playerToken,
                              isHost: true,
                            });
                          }
                        } catch (err: any) {
                          const msg = err.response?.data?.error || err.message || "Raum konnte nicht erstellt werden.";
                          if (Platform.OS === "web") {
                            window.alert(msg);
                          } else {
                            Alert.alert("Fehler", msg);
                          }
                        }
                      } else if (game.id === "duels") {
                        setActiveFullscreenGame("duels");
                      } else {
                        setLobbyGameSelected(game.id as LobbyGameId);
                      }
                    }}
                    style={{ borderColor: game.color + "33" }}
                    className="w-[47%] bg-surface border rounded-3xl p-4 mb-4 shadow-lg items-start justify-between min-h-[150px]"
                  >
                    <View
                      style={{ backgroundColor: game.color + "1a", borderColor: game.color + "33" }}
                      className="p-3 rounded-2xl border mb-3"
                    >
                      <Ionicons name={game.icon as any} size={22} color={game.color} />
                    </View>
                    <View>
                      <View className="flex-row items-center flex-wrap mb-1">
                        <Text className="text-content text-xs font-black uppercase tracking-wider mr-1.5">
                          {game.title}
                        </Text>
                        {game.badge && (
                          <View
                            style={{ backgroundColor: game.color + "22" }}
                            className="px-1.5 py-0.5 rounded"
                          >
                            <Text style={{ color: scheme === "dark" ? game.color : c.content }} className="text-[7px] font-black uppercase">
                              {game.badge}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text className="text-content-faint text-[9px] font-semibold leading-normal">
                        {game.description}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}

          <View className="h-6" />

        </ScrollView>
      ) : activeFullscreenGame === null ? (
        /* ========================================================================= */
        /* PARTY LOBBY SCREEN (Setup players before launching the game)              */
        /* ========================================================================= */
        <View className="flex-1 bg-bg pt-14 px-5">
          <View className="flex-row items-center justify-between mb-6">
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("medium");
                setLobbyGameSelected(null);
              }}
              className="flex-row items-center space-x-1 p-1"
            >
              <Ionicons name="arrow-back" size={20} color={c.accent2} />
              <Text className="text-accent-2-ink text-xs font-black uppercase ml-1">Zurück</Text>
            </TouchableOpacity>
            <Text className="text-content text-sm font-black uppercase tracking-wider">Party-Lobby 👥</Text>
            <View className="w-16" />
          </View>

          <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
            <View className="bg-surface/60 border border-line rounded-3xl p-5 shadow-xl mb-6">
              <Text className="text-content text-xs font-black uppercase tracking-wider mb-1">
                Lobby vorbereiten
              </Text>
              <Text className="text-content-faint text-[10px] font-semibold mb-4 leading-normal">
                Füge registrierte Freunde oder temporäre Abendgäste der Runde hinzu.
              </Text>

              {/* Add Guest Text input */}
              <View className="bg-surface-alt/80 border border-line rounded-2xl p-4 mb-4">
                <Text className="text-content-muted text-[9px] font-black uppercase mb-2">
                  Gast hinzufügen (Temporär)
                </Text>
                <View className="flex-row space-x-2">
                  <TextInput
                    placeholder="Name eingeben..."
                    placeholderTextColor={c.contentFaint}
                    value={guestNameInput}
                    onChangeText={setGuestNameInput}
                    className="flex-1 bg-surface border border-line rounded-xl px-3 py-2.5 text-content text-xs font-bold"
                  />
                  <TouchableOpacity
                    onPress={addGuestPlayer}
                    className="bg-accent-2 px-4 rounded-xl items-center justify-center"
                  >
                    <Ionicons name="add" size={18} color={c.onAccent} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Choose from registered friends */}
              <TouchableOpacity
                onPress={() => {
                  triggerHaptic("light");
                  setShowFriendSelector(true);
                  loadFriendsForLobby();
                }}
                className="bg-surface-alt/80 border border-dashed border-accent-2/20 py-3.5 rounded-2xl flex-row items-center justify-center space-x-2 mb-6"
              >
                <Ionicons name="people-outline" size={16} color={c.accent2} />
                <Text className="text-accent-2-ink text-[10px] font-black uppercase tracking-wider">
                  Aus Freunden wählen
                </Text>
              </TouchableOpacity>

              {/* Player list */}
              <Text className="text-content-muted text-[9px] font-black uppercase mb-3">
                Spieler in der Runde ({players.length})
              </Text>
              {players.length === 0 ? (
                <View className="py-8 bg-surface-alt/40 border border-line rounded-2xl items-center justify-center mb-6">
                  <Ionicons name="people-outline" size={28} color={c.contentFaint} className="mb-2" />
                  <Text className="text-content-faint text-[10px] font-black tracking-wide uppercase text-center">
                    Noch keine Spieler eingetragen
                  </Text>
                </View>
              ) : (
                <View className="space-y-2.5 mb-6">
                  {players.map((p) => (
                    <View
                      key={p.id}
                      className="bg-surface-alt/60 border border-line rounded-2xl p-3.5 flex-row justify-between items-center"
                    >
                      <View className="flex-row items-center space-x-3">
                        {/* Avatar statt eines eigenen Bild-mit-Rueckfall:
                            dieselbe Darstellung, aber mit dem Zwischen-
                            speicher von expo-image und den Initialen-Farben,
                            die ueberall sonst in der App gelten. */}
                        <Avatar uri={p.avatar} name={p.name} size={32} className="border border-line" />
                        <View>
                          <Text className="text-content text-xs font-black">{p.name}</Text>
                          <Text className="text-content-faint text-[7.5px] font-extrabold uppercase tracking-wider mt-0.5">
                            {p.isGuest ? "Temporärer Gast 👤" : "Registrierter User ⭐"}
                          </Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        onPress={() => removePlayer(p.id)}
                        className="bg-danger/10 border border-danger/20 p-2 rounded-xl"
                      >
                        <Ionicons name="trash-outline" size={14} color={c.danger} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              {/* Start game button */}
              <TouchableOpacity
                onPress={startSelectedGame}
                disabled={players.length < 2}
                className={`w-full py-4 rounded-2xl items-center justify-center flex-row space-x-2 ${
                  players.length < 2 ? "bg-surface-alt opacity-40" : "bg-accent-2 active:scale-95"
                }`}
              >
                <Ionicons name="play" size={16} color={c.onAccent} />
                <Text className="text-on-accent font-black text-xs uppercase tracking-wider ml-1.5">
                  Spiel starten
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>

          {/* Modal Friend Selector */}
          <Modal visible={showFriendSelector} animationType={SHEET_ANIMATION} transparent={true}>
            <View className="flex-1 bg-black/85 justify-end">
              <View className="bg-surface border-t border-line rounded-t-3xl p-5 pb-8 max-h-[70%]">
                <View className="flex-row justify-between items-center mb-5">
                  <Text className="text-content text-sm font-black uppercase tracking-wider">
                    Aus Freunden wählen
                  </Text>
                  <TouchableOpacity onPress={() => setShowFriendSelector(false)} className="p-1">
                    <Ionicons name="close" size={24} color={c.contentFaint} />
                  </TouchableOpacity>
                </View>

                <ScrollView className="space-y-2 mb-4">
                  {friendsLoading ? (
                    <ActivityIndicator size="large" color={c.accent2} className="py-6" />
                  ) : friendsList.length === 0 ? (
                    <Text className="text-content-faint text-xs italic text-center py-6">
                      Keine Freunde gefunden. Füge Freunde über dein Profil hinzu!
                    </Text>
                  ) : (
                    friendsList.map((friend) => {
                      const alreadyInLobby = players.some((p) => p.id === friend.id);
                      return (
                        <TouchableOpacity
                          key={friend.id}
                          disabled={alreadyInLobby}
                          onPress={() => addFriendPlayer(friend)}
                          className={`p-3 rounded-2xl flex-row justify-between items-center mb-2 ${
                            alreadyInLobby
                              ? "bg-surface-alt/20 opacity-40 border border-line"
                              : "bg-surface-alt/60 border border-line"
                          }`}
                        >
                          <View className="flex-row items-center space-x-3">
                            <Avatar uri={friend.avatar} name={friend.name} size={32} className="border border-line" />
                            <View>
                              <Text className="text-content text-xs font-black">{friend.name}</Text>
                              <Text className="text-accent-ink text-[8px] font-bold mt-0.5">
                                Lv. {friend.currentLevel || friend.level || 1} - {friend.title || "Neuling"}
                              </Text>
                            </View>
                          </View>
                          {!alreadyInLobby && <Ionicons name="chevron-forward" size={14} color={c.accent2} />}
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            </View>
          </Modal>
        </View>
      ) : null}

      {/* ========================================================================= */}
      {/* GAME RUNNING PLAYING MODALS                                              */}
      {/* ========================================================================= */}

      {/* A. 1v1 DUELS OVERLAY */}
      <Modal visible={activeFullscreenGame === "duels"} animationType="slide" transparent={false}>
        <View className="flex-1 bg-bg pt-14 px-5">
          <View className="flex-row items-center justify-between mb-6">
            <TouchableOpacity onPress={() => setActiveFullscreenGame(null)} className="flex-row items-center space-x-1 p-1">
              <Ionicons name="arrow-back" size={20} color={c.accent} />
              <Text className="text-accent-ink text-xs font-black uppercase ml-1">Verlassen</Text>
            </TouchableOpacity>
            <Text className="text-content text-sm font-black uppercase tracking-wider">1v1 Duelle</Text>
            <View className="w-16" />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                setShowCreateDuel(true);
              }}
              className="bg-accent py-4.5 rounded-3xl items-center flex-row justify-center space-x-2 shadow-lg mb-6"
            >
              <Ionicons name="flash" size={18} color={c.onAccent} />
              <Text className="text-on-accent font-black text-xs uppercase tracking-wider ml-1.5">
                Freund herausfordern
              </Text>
            </TouchableOpacity>

            <Text className="text-content-faint text-[10px] font-black uppercase tracking-widest mb-3">Laufende Duelle</Text>
            {duels.length === 0 ? (
              <View className="bg-surface border border-line rounded-3xl p-6 items-center mb-6">
                <Text className="text-content-faint text-xs italic">Aktuell keine aktiven Duelle vorhanden.</Text>
              </View>
            ) : (
              duels.map((d) => {
                const isCreator = d.creatorId === currentUser?.id;
                const isOpponent = d.opponentId === currentUser?.id;

                const opponentUser = isCreator
                  ? users.find((u) => u.id === d.opponentId)
                  : users.find((u) => u.id === d.creatorId) || currentUser;

                return (
                  <View key={d.id} className="bg-surface border border-line p-5 rounded-3xl mb-4">
                    <View className="flex-row justify-between items-center mb-3">
                      <View className="flex-row items-center space-x-2.5">
                        <Avatar
                          uri={opponentUser?.avatar}
                          name={opponentUser?.name}
                          size={36}
                          className="border border-line"
                        />
                        <View className="ml-2.5">
                          <Text className="text-content text-xs font-black">{opponentUser?.name}</Text>
                          <Text className="text-accent-ink text-[8.5px] font-bold mt-0.5">
                            Lv. {opponentUser?.currentLevel || opponentUser?.level || 1} - {opponentUser?.title || "Neuling"}
                          </Text>
                          <Text className="text-content-faint text-[8px] font-extrabold uppercase mt-0.5">
                            Status: {d.status === "pending" ? "Wartend" : "Aktiv ⏳"}
                          </Text>
                        </View>
                      </View>
                      <View className="bg-surface px-2.5 py-1 rounded-xl">
                        <Text className="text-[8px] font-black text-accent-ink uppercase">
                          Dauer: {d.duration} Min
                        </Text>
                      </View>
                    </View>

                    {d.status === "active" ? (
                      <View className="bg-surface-alt p-4 rounded-2xl border border-line">
                        <View className="flex-row justify-between mb-2">
                          <View className="items-start flex-1 mr-2">
                            <Text className="text-content-faint text-[8px] font-black uppercase">Du</Text>
                            <Text className="text-accent-ink text-[9px] font-bold" numberOfLines={1}>
                              Lv. {currentUser?.currentLevel || currentUser?.level || 1} - {currentUser?.title ?? "Neuling"}
                            </Text>
                          </View>
                          <View className="items-end flex-1 ml-2">
                            <Text className="text-content-faint text-[8px] font-black uppercase">Gegner</Text>
                            <Text className="text-danger text-[9px] font-bold" numberOfLines={1}>
                              Lv. {opponentUser?.currentLevel || opponentUser?.level || 1} - {opponentUser?.title}
                            </Text>
                          </View>
                        </View>
                        <View className="flex-row justify-between items-center mb-3">
                          <Text className="text-accent-ink text-lg font-black">{isCreator ? d.creatorPoints : d.opponentPoints} XP</Text>
                          <Text className="text-content-muted text-xs">vs</Text>
                          <Text className="text-danger text-lg font-black">{isCreator ? d.opponentPoints : d.creatorPoints} XP</Text>
                        </View>
                        <Text className="text-[9px] text-content-faint font-bold text-center">
                          Verbleibende Zeit: {getRemainingTimeText(d.endTime)}
                        </Text>
                      </View>
                    ) : (
                      isOpponent && (
                        <TouchableOpacity
                          onPress={() => handleAcceptDuel(d.id)}
                          className="bg-accent-2 py-3 rounded-2xl items-center mt-2 shadow"
                        >
                          <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                            Duell annehmen ⚔️
                          </Text>
                        </TouchableOpacity>
                      )
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* B. HIGHER OR LOWER OVERLAY */}
      <Modal visible={activeFullscreenGame === "higherlower"} animationType="slide" transparent={false}>
        <View className="flex-1 bg-bg pt-14 px-5">
          {renderCancelConfirmOverlay()}
          <View className="flex-row items-center justify-between mb-6">
            <TouchableOpacity onPress={() => setShowCancelConfirm(true)} className="flex-row items-center space-x-1 p-1">
              <Ionicons name="close-circle-outline" size={20} color={c.warning} />
              <Text className="text-warning text-xs font-black uppercase ml-1">Spiel abbrechen</Text>
            </TouchableOpacity>
            <Text className="text-content text-sm font-black uppercase tracking-wider">Höher oder Tiefer</Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                setActiveFullscreenGame(null);
                setLobbyGameSelected(null);
              }}
              className="flex-row items-center space-x-1 p-1"
            >
              <Ionicons name="home-outline" size={18} color={c.contentFaint} />
              <Text className="text-content-faint text-[10px] font-black uppercase ml-1">Minimieren</Text>
            </TouchableOpacity>
          </View>

          {/* Höher/Tiefer und Skull rendern ihre eigene Hülle statt GameShell —
              die Session-Leiste muss hier deshalb von Hand stehen. */}
          <SessionBar />

          <View className="flex-1 items-center justify-between pb-10">
            {/* Score indicator */}
            <View className="flex-row mt-4" style={{ gap: 12 }}>
              <View className="bg-surface border border-line px-5 py-3 rounded-2xl items-center">
                <Text className="text-content-faint text-[8px] font-black uppercase">Aktuelle Serie</Text>
                <Text className="text-content text-base font-black mt-0.5">{hlScore} 🔥</Text>
              </View>
              {/* Der Einsatz gehört gross und daneben: die ganze Spannung
                  haengt an der Frage, ob man ihn noch riskiert. */}
              <View
                className={`px-5 py-3 rounded-2xl items-center border ${
                  hlPot > 0 ? "bg-warning/10 border-warning/40" : "bg-surface border-line"
                }`}
              >
                <Text className="text-content-faint text-[8px] font-black uppercase">Im Topf</Text>
                <Text
                  className={`text-base font-black mt-0.5 ${
                    hlPot > 0 ? "text-warning" : "text-content-faint"
                  }`}
                >
                  {hlPot}
                </Text>
              </View>
              {session?.currentPlayer && (
                <View className="bg-surface border border-line px-5 py-3 rounded-2xl items-center">
                  <Text className="text-content-faint text-[8px] font-black uppercase">Am Zug</Text>
                  <Text className="text-content text-base font-black mt-0.5" numberOfLines={1}>
                    {session.currentPlayer.name}
                  </Text>
                </View>
              )}
            </View>

            {/* Cards Viewport */}
            <View className="flex-row space-x-6 items-center my-6">
              {/* Current Card */}
              {hlCurrentCard && (
                <View className="w-28 aspect-[5/7] bg-surface border border-line rounded-2xl p-4 justify-between items-center relative shadow-xl">
                  <View className="absolute top-2 left-3 flex-row items-center">
                    <Text className={`text-sm font-black ${["♥", "♦"].includes(hlCurrentCard.suit) ? "text-danger" : "text-content"}`}>
                      {hlCurrentCard.label}
                    </Text>
                    <Text className={`text-xs ml-0.5 ${["♥", "♦"].includes(hlCurrentCard.suit) ? "text-danger" : "text-content-muted"}`}>
                      {hlCurrentCard.suit}
                    </Text>
                  </View>
                  <View className="flex-1 items-center justify-center mt-3">
                    <Text className={`text-4xl ${["♥", "♦"].includes(hlCurrentCard.suit) ? "text-danger" : "text-content-muted"}`}>
                      {hlCurrentCard.suit}
                    </Text>
                  </View>
                </View>
              )}

              <Text className="text-content-muted text-lg font-black">vs</Text>

              {/* Reveal Card / Hidden Card */}
              <View className="w-28 aspect-[5/7] bg-surface border border-line rounded-2xl p-4 justify-between items-center relative overflow-hidden shadow-xl">
                {hlRevealCard ? (
                  <>
                    <View className="absolute top-2 left-3 flex-row items-center">
                      <Text className={`text-sm font-black ${["♥", "♦"].includes(hlRevealCard.suit) ? "text-danger" : "text-content"}`}>
                        {hlRevealCard.label}
                      </Text>
                      <Text className={`text-xs ml-0.5 ${["♥", "♦"].includes(hlRevealCard.suit) ? "text-danger" : "text-content-muted"}`}>
                        {hlRevealCard.suit}
                      </Text>
                    </View>
                    <View className="flex-1 items-center justify-center mt-3">
                      <Text className={`text-4xl ${["♥", "♦"].includes(hlRevealCard.suit) ? "text-danger" : "text-content-muted"}`}>
                        {hlRevealCard.suit}
                      </Text>
                    </View>
                  </>
                ) : (
                  <View className="flex-1 items-center justify-center">
                    <Ionicons name="help-circle-outline" size={40} color="rgba(255,255,255,0.15)" />
                  </View>
                )}
              </View>
            </View>

            {/* Guesses and feedback */}
            <View className="w-full px-5 items-center">
              {hlStatus === "playing" && (
                <View className="w-full">
                  <View className="flex-row space-x-3 mb-3">
                    <TouchableOpacity
                      onPress={() => playHigherLower("higher")}
                      className="flex-1 bg-warning py-3.5 rounded-2xl items-center active:scale-95 shadow-md"
                    >
                      <Text className="text-on-accent font-black text-xs uppercase tracking-wider">HÖHER ⬆️</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => playHigherLower("lower")}
                      className="flex-1 bg-surface border border-line py-3.5 rounded-2xl items-center active:scale-95"
                    >
                      <Text className="text-content font-black text-xs uppercase tracking-wider">TIEFER ⬇️</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    onPress={passHigherLower}
                    disabled={hlPot === 0}
                    className={`w-full py-3.5 rounded-2xl items-center border active:scale-95 ${
                      hlPot === 0 ? "border-line opacity-30" : "border-success/40 bg-success/10"
                    }`}
                  >
                    <Text
                      className={`font-black text-xs uppercase tracking-wider ${
                        hlPot === 0 ? "text-content-faint" : "text-success"
                      }`}
                    >
                      {hlPot === 0 ? "Erst etwas gewinnen" : `${hlPot} Punkte sichern 🤝`}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Tipprunde: die Zuschauer legen sich fest, bevor die Karte
                  fällt. Wer nicht dran ist, hat damit trotzdem etwas zu tun
                  und etwas zu verlieren. */}
              {hlStatus === "predicting" && (
                <View className="w-full items-center">
                  <Text className="text-content text-sm font-black mb-1 text-center">
                    {session?.currentPlayer?.name} sagt{" "}
                    {hlPendingGuess === "higher" ? "HÖHER ⬆️" : hlPendingGuess === "lower" ? "TIEFER ⬇️" : "GLEICH"}
                  </Text>
                  <Text className="text-content-faint text-[11px] font-bold mb-3 text-center">
                    Wer glaubt daran? Antippen. Richtig getippt gibt Punkte.
                  </Text>

                  <View className="w-full flex-row flex-wrap justify-center mb-4" style={{ gap: 8 }}>
                    {(session?.players || [])
                      .filter((p) => p.id !== session?.currentPlayer?.id)
                      .map((p) => {
                        const glaubt = hlBelievers.includes(p.id);
                        return (
                          <TouchableOpacity
                            key={p.id}
                            onPress={() => {
                              triggerHaptic("light");
                              setHlBelievers((b) =>
                                b.includes(p.id) ? b.filter((id) => id !== p.id) : [...b, p.id]
                              );
                            }}
                            className={`px-3 py-2 rounded-xl border ${
                              glaubt ? "bg-success/15 border-success/50" : "bg-surface border-line"
                            }`}
                          >
                            <Text
                              className={`text-[11px] font-black ${
                                glaubt ? "text-success" : "text-content-muted"
                              }`}
                            >
                              {glaubt ? "✓ " : ""}
                              {p.name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                  </View>

                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic("medium");
                      if (hlPendingGuess) resolveHlGuess(hlPendingGuess);
                    }}
                    className="w-full bg-warning py-3.5 rounded-2xl items-center active:scale-95 shadow-md"
                  >
                    <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                      Karte umdrehen 🃏
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {hlStatus === "correct" && (
                <View className="w-full items-center">
                  <Text className="text-success text-xs font-black uppercase mb-1">Richtig geraten! 🎉</Text>
                  <Text className="text-content-faint text-[11px] font-bold mb-3 text-center">
                    {hlPot} Punkte im Topf — weitermachen verdoppelt, ein Fehler kostet alles.
                  </Text>
                  <View className="flex-row w-full" style={{ gap: 12 }}>
                    <TouchableOpacity
                      onPress={passHigherLower}
                      className="flex-1 border border-success/40 bg-success/10 py-3.5 rounded-2xl items-center active:scale-95"
                    >
                      <Text className="text-success font-black text-xs uppercase tracking-wider">
                        Sichern
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={nextHigherLowerRound}
                      className="flex-1 bg-warning py-3.5 rounded-2xl items-center active:scale-95"
                    >
                      <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                        Weiter ({hlPot * 2})
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {hlStatus === "gameover" && (
                <View className="w-full items-center">
                  <Text className="text-danger text-xs font-black uppercase mb-3">
                    Falsch geraten! Straf-Schluck fällig! 💀
                  </Text>
                  <TouchableOpacity
                    onPress={handleHlWrongModalDismiss}
                    className="w-full bg-danger py-3.5 rounded-2xl items-center active:scale-95 shadow"
                  >
                    <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                      Weiter spielen 🍻
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {hlStatus === "passed" && (
                <View className="w-full items-center">
                  <Text className="text-success text-xs font-black uppercase mb-1 text-center px-4">
                    {hlBanked > 0 ? `${hlBanked} Punkte gesichert!` : "Sicher weitergegeben."}
                  </Text>
                  <Text className="text-content-faint text-[11px] font-bold mb-3 text-center px-4">
                    {session?.currentPlayer
                      ? `${session.currentPlayer.name} ist dran.`
                      : "Nächster Spieler ist dran."}
                  </Text>
                  <TouchableOpacity
                    onPress={startHigherLower}
                    className="w-full bg-surface border border-line py-3.5 rounded-2xl items-center active:scale-95"
                  >
                    <Text className="text-content font-black text-xs uppercase tracking-wider">
                      Neue Runde starten
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* RED GLOWING MODAL (Wrong guess in Higher/Lower) */}
      <Modal visible={showHlWrongModal} transparent={true} animationType="fade">
        <View className="flex-1 bg-black/90 justify-center items-center px-6">
          <View className="bg-surface border-2 border-danger/60 w-full max-w-[300px] rounded-3xl p-6 items-center shadow-2xl">
            <Ionicons name="alert-circle" size={56} color={c.danger} className="mb-4" />
            <Text className="text-danger text-lg font-black uppercase tracking-wider text-center mb-2">
              Falsch geraten!
            </Text>
            <Text className="text-content text-xs font-black text-center mb-6 px-2">
              Nimm 1 Schluck (auch Wasser zählt) — oder übernimm eine kleine Aufgabe! 🍻
            </Text>
            <TouchableOpacity
              onPress={handleHlWrongModalDismiss}
              className="w-full bg-danger py-3.5 rounded-2xl items-center justify-center active:scale-95 shadow"
            >
              <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Schließen</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* C. SKULL CARD GAME OVERLAY */}
      <Modal visible={activeFullscreenGame === "cards"} animationType="slide" transparent={false}>
        <View className="flex-1 bg-bg pt-14 px-5">
          {renderCancelConfirmOverlay()}
          <View className="flex-row items-center justify-between mb-6">
            <TouchableOpacity onPress={() => setShowCancelConfirm(true)} className="flex-row items-center space-x-1 p-1">
              <Ionicons name="close-circle-outline" size={20} color={c.success} />
              <Text className="text-success text-xs font-black uppercase ml-1">Spiel abbrechen</Text>
            </TouchableOpacity>
            <Text className="text-content text-sm font-black uppercase tracking-wider">Skull Kartenspiel</Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                setActiveFullscreenGame(null);
                setLobbyGameSelected(null);
              }}
              className="flex-row items-center space-x-1 p-1"
            >
              <Ionicons name="home-outline" size={18} color={c.contentFaint} />
              <Text className="text-content-faint text-[10px] font-black uppercase ml-1">Minimieren</Text>
            </TouchableOpacity>
          </View>

          <SessionBar />

          {/* Mode Switcher */}
          <View className="flex-row bg-surface border border-line rounded-2xl p-1 mb-6">
            {[
              { key: "normal", label: "Normal 🍻", color: "text-success" },
              { key: "hardcore", label: "Hardcore 🔥", color: "text-danger" },
              { key: "spicy", label: "18+ Spicy 🔞", color: "text-accent-2-ink" },
            ].map((m) => (
              <TouchableOpacity
                key={m.key}
                onPress={() => {
                  triggerHaptic("light");
                  setSkullMode(m.key as "normal" | "hardcore" | "spicy");
                  setSkullStatus("setup");
                }}
                className={`flex-1 py-2 items-center rounded-xl ${
                  skullMode === m.key ? "bg-surface border border-line" : ""
                }`}
              >
                <Text className={`text-[9px] font-black uppercase tracking-wider ${m.color}`}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {skullStatus === "setup" ? (
            <View className="flex-1 items-center justify-center pb-20">
              <Ionicons name="albums-outline" size={80} color={c.success} className="mb-4" />
              <Text className="text-content text-base font-black uppercase mb-2">Skull (King&apos;s Cup) 💀</Text>
              <Text className="text-content-faint text-xs text-center px-8 mb-6 leading-relaxed">
                Jede gezogene Karte hat eine spezielle Aufgabe. Konfiguriere deinen Modus oben und klicke zum Mischen
                und Starten des Decks!
              </Text>
              <TouchableOpacity
                onPress={startSkullGame}
                className="bg-success py-4 px-10 rounded-3xl active:scale-95 shadow-lg"
              >
                <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Mischen & Starten 🔄</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View className="flex-1 items-center justify-between pb-10">
              {/* Card layout */}
              <TouchableOpacity
                onPress={drawSkullCard}
                className={`w-64 aspect-[5/7] bg-surface rounded-3xl p-5 justify-between border-2 shadow-2xl items-center relative ${
                  skullMode === "hardcore"
                    ? "border-danger/40 shadow-red-500/5"
                    : skullMode === "spicy"
                    ? "border-danger/40"
                    : "border-success/40"
                }`}
              >
                {currentSkullCard ? (
                  <>
                    <View className="absolute top-4 left-5 flex-row items-center">
                      <Text
                        className={`text-xl font-black ${
                          ["♥", "♦"].includes(currentSkullCard.suit) ? "text-danger" : "text-content"
                        }`}
                      >
                        {currentSkullCard.label}
                      </Text>
                      <Text
                        className={`text-base ml-0.5 ${
                          ["♥", "♦"].includes(currentSkullCard.suit) ? "text-danger" : "text-content-muted"
                        }`}
                      >
                        {currentSkullCard.suit}
                      </Text>
                    </View>
                    <View className="items-center justify-center flex-1 mt-6">
                      <Text
                        className={`text-lg font-black uppercase text-center ${
                          skullMode === "hardcore"
                            ? "text-danger"
                            : skullMode === "spicy"
                            ? "text-danger"
                            : "text-success"
                        }`}
                      >
                        {getSkullRule(currentSkullCard).name}
                      </Text>
                      <Text className="text-content text-[10px] font-bold text-center mt-2 px-1 leading-normal">
                        {getSkullRule(currentSkullCard).desc}
                      </Text>
                    </View>
                    <View className="w-full border-t border-line pt-2 items-center">
                      <Text className="text-[8px] font-black text-warning tracking-wider uppercase">
                        Trink-Regel Aktiv! 🍻
                      </Text>
                    </View>
                  </>
                ) : (
                  <View className="flex-1 items-center justify-center">
                    <Ionicons
                      name="beer"
                      size={56}
                      color={skullMode === "hardcore" ? "#f87171" : skullMode === "spicy" ? c.accent2 : c.success}
                      className="mb-2"
                    />
                    <Text className="text-content text-xs font-black uppercase tracking-wider text-center">
                      Tippe zum Ziehen!
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              {/* Deck Info & Action keys */}
              <View className="w-full px-5 items-center mt-6">
                <Text className="text-content-faint text-[9px] font-extrabold uppercase tracking-widest mb-3">
                  Karten übrig: {skullDeck.length} / 52
                </Text>

                <View className="flex-row space-x-3 w-full">
                  <TouchableOpacity
                    onPress={startSkullGame}
                    className="flex-1 bg-surface border border-line py-3.5 rounded-2xl items-center"
                  >
                    <Text className="text-content-muted font-black text-xs">Mischen 🔄</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={drawSkullCard}
                    className="flex-1 bg-success py-3.5 rounded-2xl items-center active:scale-95"
                  >
                    <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Ziehen ➡️</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* D. TRUTH OR DARE OVERLAY */}
      <Modal visible={activeFullscreenGame === "truth"} animationType="slide" transparent={false}>
        <View className="flex-1 bg-bg pt-14 px-5">
          {renderCancelConfirmOverlay()}
          <View className="flex-row items-center justify-between mb-6">
            <TouchableOpacity onPress={() => setShowCancelConfirm(true)} className="flex-row items-center space-x-1 p-1">
              <Ionicons name="close-circle-outline" size={20} color={c.accent2} />
              <Text className="text-accent-2-ink text-xs font-black uppercase ml-1">Spiel abbrechen</Text>
            </TouchableOpacity>
            <Text className="text-content text-sm font-black uppercase tracking-wider">Wahrheit oder Pflicht</Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                setActiveFullscreenGame(null);
                setLobbyGameSelected(null);
              }}
              className="flex-row items-center space-x-1 p-1"
            >
              <Ionicons name="home-outline" size={18} color={c.contentFaint} />
              <Text className="text-content-faint text-[10px] font-black uppercase ml-1">Minimieren</Text>
            </TouchableOpacity>
          </View>

          {/* Active Game */}
          <View className="flex-1 items-center justify-between pb-10">
            {/* Spinner wheel representation */}
            <View className="w-60 h-60 rounded-full border border-accent-2/10 bg-surface/30 items-center justify-center relative my-4">
              <RNAnimated.View
                style={{ transform: [{ rotate: spinAngle }] }}
                className="w-12 h-36 items-center justify-center z-20"
              >
                <View className="w-3.5 h-14 bg-accent-2 rounded-t-full shadow-lg" />
                <View className="w-7 h-7 rounded-full bg-surface-alt border border-accent-2 -my-2.5" />
                <View className="w-3.5 h-14 bg-surface-alt rounded-b-full" />
              </RNAnimated.View>

              {/* Layout players dynamically in a circle */}
              <View className="absolute inset-0 items-center justify-center">
                {players.map((player, idx) => {
                  const total = players.length;
                  const angle = (idx * 2 * Math.PI) / total - Math.PI / 2;
                  const radius = 95;
                  const x = radius * Math.cos(angle);
                  const y = radius * Math.sin(angle);
                  const isSelected = selectedPlayer?.id === player.id;

                  return (
                    <View
                      key={player.id}
                      style={{
                        position: "absolute",
                        transform: [{ translateX: x }, { translateY: y }],
                      }}
                      className="items-center justify-center"
                    >
                      <RNAnimated.View
                        style={
                          isSelected
                            ? {
                                borderColor: c.accent2,
                                borderWidth: 2,
                                borderRadius: 9999,
                                shadowColor: c.accent2,
                                shadowOffset: { width: 0, height: 0 },
                                shadowOpacity: 0.8,
                                shadowRadius: 10,
                                transform: [{ scale: pulseScale }],
                              }
                            : {
                                borderColor: "rgba(255,255,255,0.05)",
                                borderWidth: 1,
                                borderRadius: 9999,
                              }
                        }
                        className="bg-surface/95 px-3 py-1.5 rounded-full"
                      >
                        <Text
                          className={`text-[10px] font-black text-center ${
                            isSelected ? "text-accent-2-ink font-extrabold" : "text-content-muted"
                          }`}
                          numberOfLines={1}
                        >
                          {player.name}
                        </Text>
                      </RNAnimated.View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Spinner trigger */}
            <TouchableOpacity
              onPress={spinBottle}
              disabled={isSpinning}
              className="bg-accent-2 py-3.5 px-8 rounded-2xl shadow active:scale-95 disabled:opacity-40"
            >
              <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Flasche drehen 🌀</Text>
            </TouchableOpacity>

            {/* Task display card */}
            {selectedPlayer && (
              <View className="bg-surface border border-accent-2/20 p-5 rounded-3xl w-full items-center my-4 shadow-xl">
                <Text className="text-content-faint text-[8px] font-black uppercase">Ausgewählter Spieler</Text>
                <Text className="text-accent-2-ink text-base font-black mt-0.5 mb-3">{selectedPlayer.name} 👉</Text>

                {todType === null ? (
                  <View className="flex-row space-x-3 w-full">
                    <TouchableOpacity
                      onPress={() => {
                        triggerHaptic("light");
                        setTodType("truth");
                      }}
                      className="flex-1 bg-accent/10 border border-accent/35 py-2.5 rounded-xl items-center"
                    >
                      <Text className="text-accent-ink font-black text-[10px] uppercase">Wahrheit 🤔</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        triggerHaptic("light");
                        setTodType("dare");
                      }}
                      className="flex-1 bg-accent-2/10 border border-accent-2/35 py-2.5 rounded-xl items-center"
                    >
                      <Text className="text-accent-2-ink font-black text-[10px] uppercase">Pflicht 😈</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View className="w-full items-center">
                    <Text className="text-content-faint text-[8px] font-black uppercase mb-1">
                      {todType === "truth" ? "Die Frage:" : "Die Pflichtaufgabe:"}
                    </Text>
                    <Text className="text-content text-xs font-bold text-center leading-relaxed mb-5">
                      {todType === "truth" ? TRUTHS[todIndex] : DARES[todIndex]}
                    </Text>

                    <View className="flex-row space-x-3 w-full">
                      <TouchableOpacity
                        onPress={() => {
                          triggerHaptic("success");
                          setSelectedPlayer(null);
                          setTodType(null);
                        }}
                        className="flex-1 bg-bg border border-line py-3 rounded-xl items-center"
                      >
                        <Text className="text-content-muted font-bold text-xs">Erledigt</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          triggerHaptic("medium");
                          Alert.alert(
                            "Gepasst!",
                            `${selectedPlayer.name} passt — 1 Schluck (auch alkoholfrei) oder 10 Sekunden Tanz-Einlage! 🍻`
                          );
                          setSelectedPlayer(null);
                          setTodType(null);
                        }}
                        className="flex-1 bg-accent-2 py-3 rounded-xl items-center shadow active:scale-95"
                      >
                        <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                          Gekniffen 🍻
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            )}

            <View className="h-6" />
          </View>
        </View>
      </Modal>

      {/* ==========================================
          MODAL: DUELS CHALLENGE SELECTOR FORM
          ========================================== */}
      <Modal
        visible={showCreateDuel}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowCreateDuel(false)}
      >
        <View className="flex-1 bg-black/85 justify-center items-center px-6">
          <View className="bg-surface border border-line w-full max-w-[320px] rounded-3xl p-5 shadow-2xl">
            <Text className="text-content text-sm font-black uppercase tracking-wider mb-4 text-center">
              Duell starten ⚔️
            </Text>

            <Text className="text-content-faint text-[8px] font-black uppercase mb-1.5">Gegner auswählen</Text>
            <ScrollView className="max-h-[160px] mb-4">
              {users.map((u) => (
                <TouchableOpacity
                  key={u.id}
                  onPress={() => setSelectedOpponentId(u.id)}
                  className={`p-3 rounded-xl mb-2 flex-row justify-between items-center ${
                    selectedOpponentId === u.id ? "bg-accent/10 border border-accent/30" : "bg-surface-alt/40"
                  }`}
                >
                  <View className="flex-1 mr-2">
                    <Text className="text-content text-xs font-bold">{u.name}</Text>
                    <Text className="text-accent-ink text-[8px] font-medium mt-0.5">
                      Lv. {u.currentLevel || u.level || 1} - {u.title || "Neuling"}
                    </Text>
                  </View>
                  {selectedOpponentId === u.id && <Ionicons name="checkmark" size={14} color={c.accent} />}
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text className="text-content-faint text-[8px] font-black uppercase mb-1.5">Duell-Dauer (Minuten)</Text>
            <View className="flex-row space-x-2 mb-6">
              {["30", "60", "120", "240"].map((mins) => {
                const isActive = duelDuration === mins;
                return (
                  <TouchableOpacity
                    key={mins}
                    onPress={() => setDuelDuration(mins)}
                    className={`flex-1 py-2 rounded-xl border items-center ${
                      isActive ? "bg-accent/15 border-accent" : "bg-surface-alt/60 border-line"
                    }`}
                  >
                    <Text className={`text-[10px] font-bold ${isActive ? "text-accent-ink" : "text-content-muted"}`}>
                      {mins} Min
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View className="flex-row space-x-3">
              <TouchableOpacity
                onPress={() => setShowCreateDuel(false)}
                className="flex-1 bg-bg border border-line py-3 rounded-2xl items-center"
              >
                <Text className="text-content-muted font-black text-xs">Abbrechen</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreateDuel} className="flex-1 bg-accent py-3 rounded-2xl items-center shadow">
                <Text className="text-on-accent font-black text-xs">Senden</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* NEUE PARTY-SPIELE (eigene Komponenten unter components/games/)           */}
      {/* ========================================================================= */}
      <Modal visible={activeFullscreenGame === "neverhave"} animationType="slide" transparent={false}>
        <NeverHaveIEver
          onCancel={() => setShowCancelConfirm(true)}
          onMinimize={() => {
            triggerHaptic("light");
            setActiveFullscreenGame(null);
            setLobbyGameSelected(null);
          }}
        />
        {renderCancelConfirmOverlay()}
      </Modal>

      <Modal visible={activeFullscreenGame === "whowould"} animationType="slide" transparent={false}>
        <WhoWouldRather
          players={players}
          onCancel={() => setShowCancelConfirm(true)}
          onMinimize={() => {
            triggerHaptic("light");
            setActiveFullscreenGame(null);
            setLobbyGameSelected(null);
          }}
        />
        {renderCancelConfirmOverlay()}
      </Modal>

      <Modal visible={activeFullscreenGame === "wordbomb"} animationType="slide" transparent={false}>
        <WordBomb
          onCancel={() => setShowCancelConfirm(true)}
          onMinimize={() => {
            triggerHaptic("light");
            setActiveFullscreenGame(null);
            setLobbyGameSelected(null);
          }}
        />
        {renderCancelConfirmOverlay()}
      </Modal>

      <Modal visible={activeFullscreenGame === "busfahrer"} animationType="slide" transparent={false}>
        <Busfahrer
          onCancel={() => setShowCancelConfirm(true)}
          onMinimize={() => {
            triggerHaptic("light");
            setActiveFullscreenGame(null);
            setLobbyGameSelected(null);
          }}
        />
        {renderCancelConfirmOverlay()}
      </Modal>

      {/* Multi-Device Story-RPG Modals */}
      <JoinRoomModal
        visible={showJoinRoomModal}
        defaultPlayerName={currentUser?.name || ""}
        defaultPlayerAvatar={currentUser?.avatar || null}
        onClose={() => setShowJoinRoomModal(false)}
        onJoined={(roomData) => {
          setActiveStoryLobby({
            roomCode: roomData.code,
            myPlayerId: roomData.playerId,
            myPlayerToken: roomData.playerToken,
            isHost: false,
          });
        }}
      />

      {activeStoryLobby && (
        <MultiplayerLobbyModal
          visible={true}
          roomCode={activeStoryLobby.roomCode}
          myPlayerId={activeStoryLobby.myPlayerId}
          myPlayerToken={activeStoryLobby.myPlayerToken}
          isHost={activeStoryLobby.isHost}
          onClose={() => setActiveStoryLobby(null)}
          onGameStarted={(roomData) => {
            setActiveStoryGame({
              roomCode: activeStoryLobby.roomCode,
              myPlayerId: activeStoryLobby.myPlayerId,
              myPlayerToken: activeStoryLobby.myPlayerToken,
              initialRoomData: roomData,
            });
            setActiveStoryLobby(null);
          }}
        />
      )}

      {activeStoryGame && (
        <StoryGameShell
          visible={true}
          roomCode={activeStoryGame.roomCode}
          myPlayerId={activeStoryGame.myPlayerId}
          myPlayerToken={activeStoryGame.myPlayerToken}
          initialRoomData={activeStoryGame.initialRoomData}
          onExit={() => setActiveStoryGame(null)}
        />
      )}

      <SessionReport visible={showSessionReport} onClose={() => setShowSessionReport(false)} />

      {renderCancelConfirmOverlay()}
    </View>
  );
}

export default function GamesScreen() {
  return (
    <NightSessionProvider>
      <GamesScreenContent />
    </NightSessionProvider>
  );
}
