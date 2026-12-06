import React, { useState, useCallback, useEffect } from "react";
import {
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { apiService } from "@/services/api";
import { triggerHaptic } from "@/services/haptics";
import { notify } from "@/services/dialogs";
import { User, Duel } from "@/services/mockData";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { NeverHaveIEver } from "@/components/games/NeverHaveIEver";
import { WhoWouldRather } from "@/components/games/WhoWouldRather";
import { WordBomb } from "@/components/games/WordBomb";
import { Busfahrer } from "@/components/games/Busfahrer";
import { HigherLower } from "@/components/games/HigherLower";
import { Skull } from "@/components/games/Skull";
import { TruthOrDare } from "@/components/games/TruthOrDare";
import { DuelsModal } from "@/components/games/DuelsModal";
import { Avatar } from "@/components/Avatar";
import { useThemeColors, useTheme } from "@/services/theme";
import { JoinRoomModal } from "@/components/games/JoinRoomModal";
import { ResumeCampaignModal } from "@/components/games/ResumeCampaignModal";
import { MultiplayerLobbyModal } from "@/components/games/MultiplayerLobbyModal";
import { StoryGameShell } from "@/components/games/StoryGameShell";
import { StadtLandFluss } from "@/components/games/StadtLandFluss";
import { NightSessionProvider, useNightSession } from "@/games/session";
import { SessionReport } from "@/components/games/SessionReport";
import { SHEET_ANIMATION } from "@/components/KeyboardSafe";
import type { StoryGameId } from "@/games/storyEngine/types";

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
    category: "📱 Multi-Handy Partyspiele",
    games: [
      {
        id: "slf_multiplayer",
        title: "Stadt-Land-Fluss",
        description: "Nur Multiplayer (2–16 Sp.): Eigene Kategorien, Stopp + 10 s Nachlauf & Live-Abstimmung.",
        icon: "create-outline",
        color: "#34d399",
        badge: "Multiplayer",
      },
    ],
  },
  {
    category: "🎭 Multi-Device Story-RPG (Live mit Raum-Code)",
    games: [
      {
        id: "story_murder_express_v3",
        title: "Mord im Mitternachts-Express",
        description: "1920er Noir-Krimi (4–8 Sp., ~35 Min): Bordkarten, Notizbuch-Hinweise & 5 Enden.",
        icon: "search-outline",
        color: "#38bdf8",
        badge: "Story-RPG",
      },
      {
        id: "story_court_treason_v3",
        title: "Der Verrat am Königshof",
        description: "Machtspiel (4–8 Sp., ~32 Min): Geheim-Pakte, Einfluss-Stimmen & Kronrats-Krönung.",
        icon: "shield-checkmark-outline",
        color: "#fbbf24",
        badge: "Story-RPG",
      },
      {
        id: "story_haunted_manor_v3",
        title: "Escape the Haunted Manor",
        description: "Reines Co-Op (4–8 Sp., ~26 Min): 8 Runden, getrennte Räume, Licht & Siegel-Rätsel.",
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
        description: "Austeilrunde, Pyramide & Busfahrt — komplett in drei Phasen.",
        icon: "bus-outline",
        color: "#34d399",
        badge: "Neu",
      },
      {
        id: "higherlower",
        title: "Höher / Tiefer",
        description: "Push-your-luck mit Punktetopf und Zuschauer-Tipprunde.",
        icon: "trending-up-outline",
        color: "#fb923c",
      },
      {
        id: "cards",
        title: "Skull",
        description: "Kartenspiel mit persistenten Regeln von Normal bis 18+.",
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
        description: "Begriff nennen, weitergeben — mit Ausscheiden & Duell-Finale.",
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

export type LobbyGameId =
  | "cards"
  | "higherlower"
  | "truth"
  | "neverhave"
  | "whowould"
  | "wordbomb"
  | "busfahrer"
  | null;

export type FullscreenGameId = LobbyGameId | "duels";

export interface GamePlayer {
  id: string;
  name: string;
  avatar?: string;
  isGuest: boolean;
}

interface SavedHubState {
  activeFullscreenGame: FullscreenGameId;
  lobbyGameSelected: LobbyGameId;
  runningGame: LobbyGameId;
  players: GamePlayer[];
}

const HUB_STATE_KEY = "trinkduell_party_game_state";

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

  const [players, setPlayers] = useState<GamePlayer[]>([]);
  const [guestNameInput, setGuestNameInput] = useState("");
  const [showFriendSelector, setShowFriendSelector] = useState(false);
  const [showSessionReport, setShowSessionReport] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // Multi-Device Story-RPG State
  const [showJoinRoomModal, setShowJoinRoomModal] = useState(false);
  const [showResumeCampaignModal, setShowResumeCampaignModal] = useState(false);
  const [activeStoryLobby, setActiveStoryLobby] = useState<{
    roomCode: string;
    myPlayerId: string;
    myPlayerToken: string;
    isHost: boolean;
    initialGameId?: StoryGameId;
  } | null>(null);
  const [activeStoryGame, setActiveStoryGame] = useState<{
    roomCode: string;
    myPlayerId: string;
    myPlayerToken: string;
    initialRoomData: any;
  } | null>(null);
  const [activeSlfRoom, setActiveSlfRoom] = useState<{
    roomCode: string;
    myPlayerId: string;
    myPlayerToken: string;
    initialRoomData: any;
  } | null>(null);

  const loadInitialData = useCallback(async () => {
    try {
      const json = await AsyncStorage.getItem(HUB_STATE_KEY);
      if (json) {
        const state: Partial<SavedHubState> = JSON.parse(json);
        if (state.activeFullscreenGame !== undefined) setActiveFullscreenGame(state.activeFullscreenGame);
        if (state.lobbyGameSelected !== undefined) setLobbyGameSelected(state.lobbyGameSelected);
        if (state.runningGame !== undefined) setRunningGame(state.runningGame);
        if (Array.isArray(state.players)) setPlayers(state.players);
      }
    } catch (e) {
      console.warn("Failed to load saved party game state:", e);
    }

    try {
      const [me, allUsers, activeDuels] = await Promise.all([
        apiService.getCurrentUser(),
        apiService.getUsers(),
        apiService.getDuels(),
      ]);
      setCurrentUser(me);
      setUsers(allUsers.filter((u) => u.id !== me.id));
      setDuels(activeDuels);
    } catch (error) {
      console.warn("Failed to load games data:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadInitialData();
    }, [loadInitialData])
  );

  // Persist Hub & Player state
  useEffect(() => {
    if (loading) return;
    const stateToSave: SavedHubState = {
      activeFullscreenGame,
      lobbyGameSelected,
      runningGame,
      players,
    };
    AsyncStorage.setItem(HUB_STATE_KEY, JSON.stringify(stateToSave)).catch(() => {});
  }, [activeFullscreenGame, lobbyGameSelected, runningGame, players, loading]);

  const loadFriendsForLobby = async () => {
    if (!currentUser) return;
    setFriendsLoading(true);
    try {
      const res = await apiService.getFriends(currentUser.name);
      setFriendsList(res.friends || []);
    } catch (error) {
      console.warn("Failed to load friends in lobby selector:", error);
    } finally {
      setFriendsLoading(false);
    }
  };

  const openLocalGameLobby = (gameId: LobbyGameId) => {
    // Wenn schon eine „Die Nacht“-Runde mit >= 2 Spielern laeuft, direkt rein
    // statt jedes Mal die Lobby neu bestaetigen zu muessen.
    if (session?.active && session.players.length >= 2 && gameId) {
      if (players.length < 2) {
        setPlayers(
          session.players.map((p) => ({
            id: p.id,
            name: p.name,
            avatar: p.avatar || undefined,
            isGuest: true,
          }))
        );
      }
      setRunningGame(gameId);
      setActiveFullscreenGame(gameId);
      return;
    }

    // Eingeloggten Nutzer bei leerer Lobby automatisch vorschlagen
    if (players.length === 0 && currentUser) {
      setPlayers([
        {
          id: currentUser.id,
          name: currentUser.name,
          avatar: currentUser.avatar || undefined,
          isGuest: false,
        },
      ]);
    }
    setLobbyGameSelected(gameId);
  };

  const addGuestPlayer = () => {
    const name = guestNameInput.trim();
    if (!name) return;
    triggerHaptic("light");
    if (players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      notify("Info", "Ein Spieler mit diesem Namen ist bereits in der Lobby.");
      return;
    }
    setPlayers((prev) => [
      ...prev,
      { id: `guest-${Date.now()}-${Math.random()}`, name, isGuest: true },
    ]);
    setGuestNameInput("");
  };

  const addFriendPlayer = (friend: User) => {
    triggerHaptic("light");
    if (players.some((p) => p.id === friend.id)) {
      notify("Info", "Dieser Spieler ist bereits in der Lobby.");
      return;
    }
    setPlayers((prev) => [
      ...prev,
      {
        id: friend.id,
        name: friend.name,
        avatar: friend.avatar || undefined,
        isGuest: false,
      },
    ]);
    setShowFriendSelector(false);
  };

  const removePlayer = (id: string) => {
    triggerHaptic("medium");
    setPlayers((prev) => prev.filter((p) => p.id !== id));
  };

  const startSelectedGame = () => {
    if (players.length < 2) {
      notify("Lobby unvollständig", "Es müssen mindestens 2 Spieler in der Lobby sein!");
      return;
    }
    triggerHaptic("success");
    if (session && !session.active) {
      session.begin(players);
    }
    if (lobbyGameSelected) {
      setRunningGame(lobbyGameSelected);
      setActiveFullscreenGame(lobbyGameSelected);
    }
  };

  const minimizeGame = () => {
    triggerHaptic("light");
    setActiveFullscreenGame(null);
    setLobbyGameSelected(null);
  };

  /** Beendet nur das aktuelle Minispiel, laesst „Die Nacht“ & Spielerliste intakt. */
  const closeCurrentMinigameOnly = () => {
    triggerHaptic("light");
    setShowCancelConfirm(false);
    setActiveFullscreenGame(null);
    setLobbyGameSelected(null);
    setRunningGame(null);
  };

  /** Beendet Spiel UND gesamte „Die Nacht“-Session inkl. Spielerliste. */
  const performEndNight = async () => {
    await triggerHaptic("medium");
    setShowCancelConfirm(false);
    setActiveFullscreenGame(null);
    setLobbyGameSelected(null);
    setRunningGame(null);
    setPlayers([]);
    session?.end();
    await AsyncStorage.removeItem(HUB_STATE_KEY);
  };

  const openStoryLobby = async (storyGameId: StoryGameId) => {
    triggerHaptic("heavy");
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
          initialGameId: storyGameId,
        });
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || "Raum konnte nicht erstellt werden.";
      notify("Fehler", msg);
    }
  };

  const openSlfLobby = async () => {
    triggerHaptic("heavy");
    try {
      const hostName = currentUser?.name || "Host";
      const hostAvatar = currentUser?.avatar || null;
      const res = await apiService.createGameRoom("stadt_land_fluss", hostName, hostAvatar);
      if (res && res.success) {
        setActiveSlfRoom({
          roomCode: res.code,
          myPlayerId: res.hostId,
          myPlayerToken: res.playerToken,
          initialRoomData: res.room,
        });
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || "Raum konnte nicht erstellt werden.";
      notify("Fehler", msg);
    }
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
          backgroundColor: "rgba(0,0,0,0.85)",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 9999,
          padding: 24,
        }}
      >
        <View className="bg-surface border border-line w-full max-w-[320px] rounded-3xl p-6 shadow-2xl items-center">
          <Ionicons name="help-circle-outline" size={44} color={c.warning} className="mb-3" />
          <Text className="text-content text-base font-black text-center mb-1.5">Spiel verlassen?</Text>
          <Text className="text-content-muted text-xs text-center leading-relaxed mb-5">
            Du kannst nur dieses Spiel schließen (deine „Die Nacht“-Punkte &amp; Spieler bleiben erhalten) oder die
            gesamte Nacht beenden.
          </Text>
          <TouchableOpacity
            onPress={closeCurrentMinigameOnly}
            className="w-full bg-accent py-3 rounded-2xl items-center mb-2.5"
          >
            <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
              Nur dieses Spiel schließen
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={performEndNight}
            className="w-full bg-danger/15 border border-danger/40 py-3 rounded-2xl items-center mb-2.5"
          >
            <Text className="text-danger font-black text-xs uppercase tracking-wider">
              Gesamte Nacht beenden
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setShowCancelConfirm(false)}
            className="w-full bg-bg border border-line py-2.5 rounded-2xl items-center"
          >
            <Text className="text-content-muted font-bold text-xs">Weiterspielen</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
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
      {lobbyGameSelected === null && activeFullscreenGame === null ? (
        <ScrollView className="flex-1 px-5 pt-4" showsVerticalScrollIndicator={false}>
          <Text className="text-content-faint text-[10px] font-black uppercase tracking-widest mb-1 mt-2">
            Bereit für die Runde?
          </Text>
          <Text className="text-content text-xl font-black mb-6">Partyspiele &amp; Duelle 🎮</Text>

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
              <View className="flex-row" style={{ gap: 10 }}>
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
                Spiel pausiert 🎮
              </Text>
              <Text className="text-content text-sm font-black mb-1">{activeSavedGameText()}</Text>
              <Text className="text-content-faint text-[9.5px] font-medium leading-relaxed mb-4">
                Möchtest du genau hier fortfahren oder das Spiel schließen?
              </Text>
              <View className="flex-row" style={{ gap: 12 }}>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic("success");
                    if (runningGame) setActiveFullscreenGame(runningGame);
                  }}
                  className="flex-1 bg-accent-2 py-3 rounded-2xl items-center shadow"
                >
                  <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Fortsetzen</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowCancelConfirm(true)}
                  className="flex-1 bg-bg border border-line py-3 rounded-2xl items-center"
                >
                  <Text className="text-content-muted font-black text-xs uppercase tracking-wider">Beenden</Text>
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
              Spielt alle gleichzeitig auf euren eigenen Handys mit Raum-Code – mit geheimen Rollen &amp; dynamischer
              Story!
            </Text>

            <View className="flex-row" style={{ gap: 10 }}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => openStoryLobby("murder_express_v3")}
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

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                triggerHaptic("light");
                setShowResumeCampaignModal(true);
              }}
              className="mt-2.5 bg-bg border border-line py-3 rounded-2xl items-center flex-row justify-center active:border-accent"
              style={{ minHeight: 44 }}
            >
              <Ionicons name="bookmark-outline" size={16} color={c.accent} />
              <Text className="text-content font-black text-xs uppercase tracking-wider ml-1.5">
                Kampagne fortsetzen (6-stelliger Code)
              </Text>
            </TouchableOpacity>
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
                    onPress={() => {
                      triggerHaptic("medium");
                      if (game.id === "slf_multiplayer") {
                        openSlfLobby();
                      } else if (game.id.startsWith("story_")) {
                        openStoryLobby(game.id.replace("story_", "") as StoryGameId);
                      } else if (game.id === "duels") {
                        setActiveFullscreenGame("duels");
                      } else {
                        openLocalGameLobby(game.id as LobbyGameId);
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
                            <Text
                              style={{ color: scheme === "dark" ? game.color : c.content }}
                              className="text-[7px] font-black uppercase"
                            >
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
        /* PARTY LOBBY SCREEN */
        <View className="flex-1 bg-bg pt-14 px-5">
          <View className="flex-row items-center justify-between mb-6">
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("medium");
                setLobbyGameSelected(null);
              }}
              className="flex-row items-center p-1"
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
                Runde für „Die Nacht“ vorbereiten
              </Text>
              <Text className="text-content-faint text-[10px] font-semibold mb-4 leading-normal">
                Füge registrierte Freunde oder temporäre Gäste hinzu — Punkte, Joker &amp; Regeln laufen über alle
                Spiele weiter.
              </Text>

              <View className="bg-surface-alt/80 border border-line rounded-2xl p-4 mb-4">
                <Text className="text-content-muted text-[9px] font-black uppercase mb-2">
                  Gast hinzufügen (Temporär)
                </Text>
                <View className="flex-row" style={{ gap: 8 }}>
                  <TextInput
                    placeholder="Name eingeben..."
                    placeholderTextColor={c.contentFaint}
                    value={guestNameInput}
                    onChangeText={setGuestNameInput}
                    onSubmitEditing={addGuestPlayer}
                    returnKeyType="done"
                    className="flex-1 bg-surface border border-line rounded-xl px-3 py-2.5 text-content text-xs font-bold"
                  />
                  <TouchableOpacity
                    onPress={addGuestPlayer}
                    accessibilityLabel="Gast hinzufügen"
                    className="bg-accent-2 px-4 rounded-xl items-center justify-center"
                  >
                    <Ionicons name="add" size={18} color={c.onAccent} />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => {
                  triggerHaptic("light");
                  setShowFriendSelector(true);
                  loadFriendsForLobby();
                }}
                className="bg-surface-alt/80 border border-dashed border-accent-2/30 py-3.5 rounded-2xl flex-row items-center justify-center mb-6"
              >
                <Ionicons name="people-outline" size={16} color={c.accent2} />
                <Text className="text-accent-2-ink text-[10px] font-black uppercase tracking-wider ml-2">
                  Aus Freunden wählen
                </Text>
              </TouchableOpacity>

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
                <View className="gap-2.5 mb-6">
                  {players.map((p) => (
                    <View
                      key={p.id}
                      className="bg-surface-alt/60 border border-line rounded-2xl p-3.5 flex-row justify-between items-center"
                    >
                      <View className="flex-row items-center">
                        <Avatar uri={p.avatar} name={p.name} size={32} className="border border-line" />
                        <View className="ml-3">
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

              <TouchableOpacity
                onPress={startSelectedGame}
                disabled={players.length < 2}
                className={`w-full py-4 rounded-2xl items-center justify-center flex-row ${
                  players.length < 2
                    ? "bg-surface-alt border border-line opacity-60"
                    : "bg-accent-2 active:scale-95"
                }`}
              >
                <Ionicons
                  name="play"
                  size={16}
                  color={players.length < 2 ? c.contentMuted : c.onAccent}
                />
                <Text
                  className={`font-black text-xs uppercase tracking-wider ml-1.5 ${
                    players.length < 2 ? "text-content-muted" : "text-on-accent"
                  }`}
                >
                  {players.length < 2 ? "Mindestens 2 Spieler nötig" : "Spiel starten"}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>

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

                <ScrollView className="mb-4">
                  {friendsLoading ? (
                    <ActivityIndicator size="large" color={c.accent2} className="py-6" />
                  ) : friendsList.length === 0 ? (
                    <Text className="text-content-faint text-xs italic text-center py-6">
                      Keine Freunde gefunden. Füge Freunde über Menü → Freunde hinzu!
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
                          <View className="flex-row items-center">
                            <Avatar uri={friend.avatar} name={friend.name} size={32} className="border border-line" />
                            <View className="ml-3">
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
      {/* MODULARE SPIEL-KOMPONENTEN                                                */}
      {/* ========================================================================= */}
      <DuelsModal
        visible={activeFullscreenGame === "duels"}
        currentUser={currentUser}
        users={users}
        duels={duels}
        onClose={() => setActiveFullscreenGame(null)}
        onRefresh={loadInitialData}
      />

      <Modal visible={activeFullscreenGame === "higherlower"} animationType="slide" transparent={false}>
        <HigherLower onCancel={() => setShowCancelConfirm(true)} onMinimize={minimizeGame} />
        {renderCancelConfirmOverlay()}
      </Modal>

      <Modal visible={activeFullscreenGame === "cards"} animationType="slide" transparent={false}>
        <Skull onCancel={() => setShowCancelConfirm(true)} onMinimize={minimizeGame} />
        {renderCancelConfirmOverlay()}
      </Modal>

      <Modal visible={activeFullscreenGame === "truth"} animationType="slide" transparent={false}>
        <TruthOrDare players={players} onCancel={() => setShowCancelConfirm(true)} onMinimize={minimizeGame} />
        {renderCancelConfirmOverlay()}
      </Modal>

      <Modal visible={activeFullscreenGame === "neverhave"} animationType="slide" transparent={false}>
        <NeverHaveIEver onCancel={() => setShowCancelConfirm(true)} onMinimize={minimizeGame} />
        {renderCancelConfirmOverlay()}
      </Modal>

      <Modal visible={activeFullscreenGame === "whowould"} animationType="slide" transparent={false}>
        <WhoWouldRather players={players} onCancel={() => setShowCancelConfirm(true)} onMinimize={minimizeGame} />
        {renderCancelConfirmOverlay()}
      </Modal>

      <Modal visible={activeFullscreenGame === "wordbomb"} animationType="slide" transparent={false}>
        <WordBomb onCancel={() => setShowCancelConfirm(true)} onMinimize={minimizeGame} />
        {renderCancelConfirmOverlay()}
      </Modal>

      <Modal visible={activeFullscreenGame === "busfahrer"} animationType="slide" transparent={false}>
        <Busfahrer onCancel={() => setShowCancelConfirm(true)} onMinimize={minimizeGame} />
        {renderCancelConfirmOverlay()}
      </Modal>

      {/* Multi-Device Story-RPG Modals */}
      <JoinRoomModal
        visible={showJoinRoomModal}
        defaultPlayerName={currentUser?.name || ""}
        defaultPlayerAvatar={currentUser?.avatar || null}
        onClose={() => setShowJoinRoomModal(false)}
        onJoined={(roomData) => {
          if (roomData.room?.gameId === "stadt_land_fluss") {
            setActiveSlfRoom({
              roomCode: roomData.code,
              myPlayerId: roomData.playerId,
              myPlayerToken: roomData.playerToken,
              initialRoomData: roomData.room,
            });
            return;
          }
          setActiveStoryLobby({
            roomCode: roomData.code,
            myPlayerId: roomData.playerId,
            myPlayerToken: roomData.playerToken,
            isHost: false,
            initialGameId: roomData.room?.gameId as StoryGameId | undefined,
          });
        }}
      />

      <ResumeCampaignModal
        visible={showResumeCampaignModal}
        defaultHostName={currentUser?.name || ""}
        defaultHostAvatar={currentUser?.avatar || null}
        onClose={() => setShowResumeCampaignModal(false)}
        onResumed={(roomData) => {
          setActiveStoryLobby({
            roomCode: roomData.code,
            myPlayerId: roomData.hostId,
            myPlayerToken: roomData.playerToken,
            isHost: true,
            initialGameId: roomData.room?.gameId as StoryGameId | undefined,
          });
        }}
      />

      {activeSlfRoom && (
        <StadtLandFluss
          visible={true}
          roomCode={activeSlfRoom.roomCode}
          myPlayerId={activeSlfRoom.myPlayerId}
          myPlayerToken={activeSlfRoom.myPlayerToken}
          initialRoomData={activeSlfRoom.initialRoomData}
          onExit={() => setActiveSlfRoom(null)}
        />
      )}

      {activeStoryLobby && (
        <MultiplayerLobbyModal
          visible={true}
          roomCode={activeStoryLobby.roomCode}
          myPlayerId={activeStoryLobby.myPlayerId}
          myPlayerToken={activeStoryLobby.myPlayerToken}
          isHost={activeStoryLobby.isHost}
          initialGameId={activeStoryLobby.initialGameId}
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
