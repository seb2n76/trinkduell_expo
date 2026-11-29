import React, { useState, useEffect, useCallback } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { notify } from "@/services/dialogs";
import { useThemeColors } from "@/services/theme";
import { apiService } from "@/services/api";
import { usePolling } from "@/services/polling";
import { STORY_GAMES_LIST, getStoryGame } from "@/games/stories";
import { StoryGameId } from "@/games/storyEngine/types";

interface MultiplayerLobbyModalProps {
  visible: boolean;
  roomCode: string;
  myPlayerId: string;
  /** Nachweis gegenueber dem Raum. Nicht die playerId — die kennt jeder. */
  myPlayerToken: string;
  isHost: boolean;
  initialGameId?: StoryGameId;
  onClose: () => void;
  onGameStarted: (roomData: any) => void;
}

export function MultiplayerLobbyModal({
  visible,
  roomCode,
  myPlayerId,
  myPlayerToken,
  isHost,
  initialGameId,
  onClose,
  onGameStarted,
}: MultiplayerLobbyModalProps) {
  const c = useThemeColors();
  const [room, setRoom] = useState<any>(null);
  const [selectedGameId, setSelectedGameId] = useState<StoryGameId>(
    initialGameId || "court_treason"
  );
  const [hasHostPickedGame, setHasHostPickedGame] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  const selectedGame = getStoryGame(selectedGameId);

  // Poll room data periodically
  const fetchRoomState = useCallback(async () => {
    if (!roomCode) return;
    try {
      const res = await apiService.getGameRoom(roomCode, myPlayerToken);
      if (res && res.success && res.room) {
        setRoom(res.room);
        if (res.room.gameId && (!isHost || !hasHostPickedGame)) {
          setSelectedGameId(res.room.gameId as StoryGameId);
        }
        if (res.room.status !== "lobby") {
          // Game has started!
          onGameStarted(res.room);
        }
      }
    } catch (err) {
      console.warn("Failed to fetch game room state:", err);
    } finally {
      setLoading(false);
    }
  }, [roomCode, myPlayerToken, isHost, hasHostPickedGame, onGameStarted]);

  useEffect(() => {
    if (!visible || !roomCode) return;
    fetchRoomState();
  }, [visible, roomCode, fetchRoomState]);

  // 2,5 Sekunden ist der Takt einer laufenden Runde — aber nur, solange die
  // App im Vordergrund ist. Im Hintergrund fragte er bisher unveraendert
  // weiter, obwohl niemand hinsieht.
  usePolling(fetchRoomState, 2500, { enabled: visible && !!roomCode });

  const handleStartGame = async () => {
    if (!isHost || !room) return;

    if (room.players.length < selectedGame.minPlayers) {
      const msg = `Für dieses Spiel werden mindestens ${selectedGame.minPlayers} Spieler benötigt (aktuell: ${room.players.length}).`;
      notify("Zu wenige Spieler", msg);
      return;
    }

    setStarting(true);
    triggerHaptic("heavy");

    try {
      // Rollenverteilung und Kapitel 1 macht der Server. Bis August 2026
      // stand hier beides: der Host würfelte die Rollen auf seinem Gerät aus
      // und schickte sie mit — er konnte sich also selbst zum Detektiv und
      // einen Mitspieler zum Mörder erklären.
      const res = await apiService.startGameRoom(roomCode, myPlayerToken, {
        gameId: selectedGameId,
      });
      if (res && res.success && res.room) {
        triggerHaptic("success");
        onGameStarted(res.room);
      }
    } catch (err: any) {
      triggerHaptic("error");
      const msg = err.response?.data?.error || err.message || "Spiel konnte nicht gestartet werden.";
      notify("Fehler", msg);
    } finally {
      setStarting(false);
    }
  };

  const handleLeave = async () => {
    triggerHaptic("light");
    try {
      await apiService.leaveGameRoom(roomCode, myPlayerToken);
    } catch (err) {
      console.warn("Error leaving room:", err);
    }
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false}>
      <View className="flex-1 bg-bg pt-14 px-5 items-center">
        <View className="w-full max-w-2xl flex-1">
          {/* Header */}
          <View className="flex-row items-center justify-between mb-5">
            <TouchableOpacity onPress={handleLeave} className="flex-row items-center p-1">
              <Ionicons name="close-circle-outline" size={20} color={c.warning} />
              <Text className="text-warning text-xs font-black uppercase ml-1">Verlassen</Text>
            </TouchableOpacity>

            <Text className="text-content text-sm font-black uppercase tracking-wider">
              Multiplayer-Lobby
            </Text>

            <View className="w-16" />
          </View>

          <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
            {/* Room Code Showcase */}
            <View className="bg-surface border border-line rounded-3xl p-6 items-center shadow-sm mb-6">
              <Text className="text-content-faint text-[10px] font-black uppercase tracking-widest mb-2">
                Raum-Code für Mitspieler
              </Text>
              <View className="flex-row items-center justify-center my-2">
                {roomCode.split("").map((char, index) => (
                  <View
                    key={index}
                    className="bg-surface-alt border border-line w-12 h-14 rounded-2xl items-center justify-center mx-1.5 shadow-sm"
                  >
                    <Text className="text-warning text-3xl font-black font-mono">{char}</Text>
                  </View>
                ))}
              </View>
              <Text className="text-content-faint text-[11px] font-bold text-center mt-3">
                Freunde öffnen TrinkDuell → <Text className="text-content font-black">„Code eingeben“</Text> → Code abtippen
              </Text>
              <TouchableOpacity
                onPress={async () => {
                  triggerHaptic("light");
                  try {
                    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                      await navigator.clipboard.writeText(roomCode);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 2000);
                    } else {
                      notify("Raum-Code", `Teile diesen Code mit deinen Freunden: ${roomCode}`);
                    }
                  } catch {
                    notify("Raum-Code", `Teile diesen Code mit deinen Freunden: ${roomCode}`);
                  }
                }}
                className="mt-3 px-4 py-2 rounded-xl bg-surface-alt border border-line flex-row items-center"
              >
                <Ionicons
                  name={copiedCode ? "checkmark-outline" : "copy-outline"}
                  size={14}
                  color={copiedCode ? c.success : c.accent}
                />
                <Text className="text-content text-[10px] font-black uppercase tracking-wider ml-1.5">
                  {copiedCode ? "Code kopiert!" : "Code kopieren"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Game Selector (Host only) or Game Preview (Client) */}
            {isHost ? (
              <View className="mb-6">
                <Text className="text-content-faint text-[10px] font-black uppercase tracking-wider mb-3">
                  Story-Spiel auswählen
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 12, paddingTop: 4, paddingHorizontal: 2 }}
                >
                  {STORY_GAMES_LIST.map((game) => {
                    const isSelected = game.id === selectedGameId;
                    return (
                      <TouchableOpacity
                        key={game.id}
                        activeOpacity={0.85}
                        onPress={() => {
                          triggerHaptic("light");
                          setHasHostPickedGame(true);
                          setSelectedGameId(game.id);
                        }}
                        className={`w-72 bg-surface rounded-3xl p-5 mr-3 shadow-md ${
                          isSelected
                            ? "border-2 border-warning bg-warning/5"
                            : "border border-line"
                        }`}
                      >
                        <View className="flex-row items-center justify-between mb-2.5">
                          <View className="px-2.5 py-0.5 rounded-full bg-surface-alt border border-line">
                            <Text className="text-warning text-[8px] font-black uppercase">
                              {game.genre}
                            </Text>
                          </View>
                          <Text className="text-content-faint text-[9px] font-bold">
                            {game.minPlayers}–{game.maxPlayers} Spieler
                          </Text>
                        </View>
                        <Text className="text-content text-sm font-black mb-1.5">{game.title}</Text>
                        <Text className="text-content-muted text-[11px] font-medium leading-relaxed" numberOfLines={2}>
                          {game.description}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : (
              <View className="bg-surface border border-line rounded-3xl p-5 mb-6 shadow-sm">
                <View className="flex-row items-center mb-1.5">
                  <Ionicons name="sparkles" size={16} color={c.warning} />
                  <Text className="text-content text-xs font-black uppercase ml-2">
                    {selectedGame.title}
                  </Text>
                </View>
                <Text className="text-content-muted text-xs font-medium leading-relaxed">
                  {selectedGame.description}
                </Text>
              </View>
            )}

            {/* Players in Lobby */}
            <View className="mb-8">
              <View className="flex-row items-center justify-between mb-3 px-1">
                <Text className="text-content-faint text-[10px] font-black uppercase tracking-wider">
                  Bereite Spieler ({room?.players?.length || 1})
                </Text>
                <View className="flex-row items-center">
                  <View className="w-2 h-2 rounded-full bg-success mr-1.5" />
                  <Text className="text-success text-[10px] font-bold">Live</Text>
                </View>
              </View>

              {loading && !room ? (
                <ActivityIndicator size="small" color={c.warning} />
              ) : (
                <View className="gap-2.5">
                  {room?.players?.map((player: any, idx: number) => {
                    const isMe = player.id === myPlayerId;
                    return (
                      <View
                        key={player.id || idx}
                        className={`flex-row items-center justify-between p-4 rounded-2xl border shadow-sm ${
                          isMe
                            ? "bg-warning/10 border-warning/50"
                            : "bg-surface border-line"
                        }`}
                      >
                        <View className="flex-row items-center">
                          <View className="w-10 h-10 rounded-full bg-surface-alt border border-line items-center justify-center mr-3 overflow-hidden">
                            {player.avatar ? (
                              <Image source={{ uri: player.avatar }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                            ) : (
                              <Ionicons name="person" size={18} color={c.contentFaint} />
                            )}
                          </View>
                          <View>
                            <View className="flex-row items-center">
                              <Text className="text-content text-xs font-black mr-2">
                                {player.name}
                              </Text>
                              {player.isHost && (
                                <View className="bg-warning/20 border border-warning/40 px-1.5 py-0.5 rounded">
                                  <Text className="text-warning text-[8px] font-black uppercase">
                                    Host 👑
                                  </Text>
                                </View>
                              )}
                              {isMe && (
                                <Text className="text-warning text-[9px] font-bold ml-1.5">
                                  (Du)
                                </Text>
                              )}
                            </View>
                            <Text className="text-content-faint text-[9px] font-bold mt-0.5">
                              Bereit zum Mitspielen
                            </Text>
                          </View>
                        </View>

                        <Ionicons name="checkmark-circle" size={20} color={c.success} />
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>

          {/* Start Game Action Bar (Host) or Waiting status (Client) */}
          <View className="py-4 border-t border-line">
            {isHost ? (
              (() => {
                const currentCount = room?.players?.length || 1;
                const missing = Math.max(0, selectedGame.minPlayers - currentCount);
                const cannotStart = starting || missing > 0;
                return (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={handleStartGame}
                    disabled={cannotStart}
                    className={`w-full py-4 rounded-2xl items-center justify-center flex-row shadow-lg ${
                      cannotStart
                        ? "bg-surface-alt border border-line opacity-60"
                        : "bg-warning active:scale-95"
                    }`}
                  >
                    {starting ? (
                      <ActivityIndicator size="small" color={c.onAccent} />
                    ) : (
                      <>
                        <Ionicons
                          name="play"
                          size={18}
                          color={cannotStart ? c.contentMuted : c.onAccent}
                        />
                        <Text
                          className={`font-black text-xs uppercase tracking-wider ml-2 ${
                            cannotStart ? "text-content-muted" : "text-on-accent"
                          }`}
                        >
                          {missing > 0
                            ? `Noch ${missing} weitere${missing === 1 ? "r" : ""} Spieler nötig (min. ${selectedGame.minPlayers})`
                            : "Story-Spiel starten"}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                );
              })()
            ) : (
              <View className="flex-row items-center justify-center py-2">
                <ActivityIndicator size="small" color={c.warning} className="mr-2.5" />
                <Text className="text-content-faint text-xs font-bold">
                  Warte auf Spielstart durch den Host...
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
