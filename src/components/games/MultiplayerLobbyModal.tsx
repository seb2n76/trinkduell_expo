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
import {
  Badge,
  Button,
  ListRow,
  SectionHeader,
  SheetHeader,
  StickerSurface,
} from "@/components/ui";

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
    initialGameId || "murder_express_v3"
  );
  const [hasHostPickedGame, setHasHostPickedGame] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  const selectedGame = getStoryGame(selectedGameId);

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

  usePolling(fetchRoomState, 2500, { enabled: visible && !!roomCode });

  const handleSelectGame = async (gameId: StoryGameId) => {
    triggerHaptic("light");
    setHasHostPickedGame(true);
    setSelectedGameId(gameId);
    try {
      const res = await apiService.submitGameRoomAction(
        roomCode,
        myPlayerToken,
        "select_game",
        { gameId }
      );
      if (res?.room) setRoom(res.room);
    } catch {
      // Fallback: gameId wird spaetestens bei /start uebertragen.
    }
  };

  const handleStartGame = async () => {
    if (!isHost || !room) return;

    if (room.players.length < selectedGame.minPlayers) {
      notify(
        "Zu wenige Spieler",
        `Für diese Story werden mindestens ${selectedGame.minPlayers} Spieler benötigt (aktuell: ${room.players.length}).`
      );
      return;
    }
    if (room.players.length > selectedGame.maxPlayers) {
      notify(
        "Zu viele Spieler",
        `Diese Story ist für maximal ${selectedGame.maxPlayers} Spieler gedacht (aktuell: ${room.players.length}).`
      );
      return;
    }

    setStarting(true);
    triggerHaptic("heavy");

    try {
      const res = await apiService.startGameRoom(roomCode, myPlayerToken, {
        gameId: selectedGameId,
      });
      if (res && res.success && res.room) {
        triggerHaptic("success");
        onGameStarted(res.room);
      }
    } catch (err: any) {
      triggerHaptic("error");
      const msg =
        err.response?.data?.error || err.message || "Spiel konnte nicht gestartet werden.";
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

  const handleCopyCode = async () => {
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
  };

  const currentCount = room?.players?.length || 1;
  const missing = Math.max(0, selectedGame.minPlayers - currentCount);
  const tooMany = currentCount > selectedGame.maxPlayers;
  const cannotStart = starting || missing > 0 || tooMany;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={handleLeave}>
      <View className="flex-1 bg-bg pt-12 px-5 items-center">
        <View className="w-full max-w-2xl flex-1">
          <SheetHeader
            title="Story-Lobby"
            subtitle={isHost ? "Wähle eine Story und lade deine Runde ein" : "Warte auf den Spielstart"}
            onClose={handleLeave}
          />

          <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
            {/* Raum-Code */}
            <StickerSurface tone="sun" radius="sheet" className="p-5 mb-5 items-center">
              <Text className="font-body-semibold text-sm mb-2" style={{ color: c.onSticker }}>
                Raum-Code für Mitspieler
              </Text>
              <View className="flex-row items-center justify-center my-2">
                {roomCode.split("").map((char, index) => (
                  <View
                    key={index}
                    className="w-12 h-14 rounded-sticker items-center justify-center mx-1.5"
                    style={{
                      backgroundColor: c.surface,
                      borderWidth: 2,
                      borderColor: c.ink,
                    }}
                  >
                    <Text className="text-content text-3xl font-display-bold">{char}</Text>
                  </View>
                ))}
              </View>
              <Text
                className="font-body text-xs text-center mt-2 mb-3"
                style={{ color: c.onSticker }}
              >
                Freunde öffnen TrinkDuell → „Code eingeben“ → Code abtippen
              </Text>
              <Button
                label={copiedCode ? "Code kopiert" : "Code kopieren"}
                variant="neutral"
                size="md"
                icon={copiedCode ? "checkmark-circle" : "copy"}
                fullWidth={false}
                onPress={handleCopyCode}
              />
            </StickerSurface>

            {/* Story-Auswahl (Host) oder Vorschau (Gast) */}
            <View className="mb-5">
              <SectionHeader title={isHost ? "Story auswählen" : "Gewählte Story"} />
              <Text className="text-content-muted font-body-semibold text-xs -mt-1.5 mb-2.5">
                {selectedGame.minPlayers}–{selectedGame.maxPlayers} Spieler · ca.{" "}
                {selectedGame.durationMinutes} Min
              </Text>

              {isHost ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 10, paddingTop: 4, paddingHorizontal: 2 }}
                >
                  {STORY_GAMES_LIST.map((game) => {
                    const isSelected = game.id === selectedGameId;
                    return (
                      <TouchableOpacity
                        key={game.id}
                        activeOpacity={0.85}
                        onPress={() => handleSelectGame(game.id)}
                        className="mr-3"
                        style={{ width: 288 }}
                      >
                        <StickerSurface
                          tone={isSelected ? "surfaceAlt" : "surface"}
                          radius="sheet"
                          shadow={isSelected ? 4 : 2}
                          className="p-4"
                        >
                          <View className="flex-row items-center justify-between mb-2 gap-2">
                            <Badge
                              label={game.isV3 ? "Tiefe Story" : game.genre}
                              tone={isSelected ? "accent" : game.isV3 ? "sky" : "neutral"}
                              icon={game.isV3 ? "sparkles" : "book"}
                            />
                            <Text className="text-content-muted font-body-semibold text-xs">
                              ~{game.durationMinutes} Min · {game.minPlayers}–{game.maxPlayers} Sp.
                            </Text>
                          </View>
                          <Text className="text-content font-display-bold text-lg mb-1">
                            {game.title}
                          </Text>
                          <Text className="text-accent-ink font-body-semibold text-xs mb-1.5">
                            {game.tagline}
                          </Text>
                          <Text
                            className="text-content-muted font-body text-xs leading-5"
                            numberOfLines={3}
                          >
                            {game.description}
                          </Text>
                        </StickerSurface>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : (
                <StickerSurface tone="surface" radius="sheet" className="p-4">
                  <View className="flex-row items-center justify-between mb-2 gap-2">
                    <Badge
                      label={selectedGame.isV3 ? "Tiefe Story" : selectedGame.genre}
                      tone={selectedGame.isV3 ? "sky" : "neutral"}
                      icon={selectedGame.isV3 ? "sparkles" : "book"}
                    />
                    <Text className="text-content-muted font-body-semibold text-xs">
                      ~{selectedGame.durationMinutes} Min · {selectedGame.minPlayers}–
                      {selectedGame.maxPlayers} Sp.
                    </Text>
                  </View>
                  <Text className="text-content font-display-bold text-lg mb-1">
                    {selectedGame.title}
                  </Text>
                  <Text className="text-accent-ink font-body-semibold text-xs mb-1.5">
                    {selectedGame.tagline}
                  </Text>
                  <Text className="text-content-muted font-body text-sm leading-5">
                    {selectedGame.description}
                  </Text>
                </StickerSurface>
              )}
            </View>

            {/* Spieler in der Lobby */}
            <View className="mb-8">
              <SectionHeader
                title={`Bereite Spieler (${currentCount})`}
                actionLabel="Live"
              />

              <StickerSurface tone="surface" radius="sheet" className="px-4 py-1">
                {loading && !room ? (
                  <View className="py-6 items-center">
                    <ActivityIndicator size="small" color={c.accent} />
                  </View>
                ) : (
                  room?.players?.map((player: any, idx: number) => {
                    const isMe = player.id === myPlayerId;
                    const isLast = idx === (room?.players?.length || 1) - 1;
                    return (
                      <ListRow
                        key={player.id || idx}
                        title={`${player.name}${isMe ? " (Du)" : ""}`}
                        subtitle={player.isHost ? "Spielleitung (Host)" : "Bereit zum Mitspielen"}
                        isLast={isLast}
                        icon={player.avatar ? undefined : "person"}
                        iconBg={isMe ? c.stickerMint : c.surfaceAlt}
                        iconColor={c.onSticker}
                        right={
                          <View className="flex-row items-center gap-2">
                            {player.avatar ? (
                              <View
                                className="w-8 h-8 rounded-full overflow-hidden"
                                style={{ borderWidth: 1.5, borderColor: c.ink }}
                              >
                                <Image
                                  source={{ uri: player.avatar }}
                                  style={{ width: "100%", height: "100%" }}
                                  contentFit="cover"
                                />
                              </View>
                            ) : null}
                            {player.isHost ? <Badge label="Host" tone="sun" /> : null}
                            <Ionicons name="checkmark-circle" size={22} color={c.success} />
                          </View>
                        }
                      />
                    );
                  })
                )}
              </StickerSurface>
            </View>
          </ScrollView>

          {/* Fußzeile */}
          <View className="py-4 border-t border-line">
            {isHost ? (
              <Button
                label={
                  missing > 0
                    ? `Noch ${missing} weitere${missing === 1 ? "r" : ""} Spieler nötig (min. ${selectedGame.minPlayers})`
                    : tooMany
                      ? `Maximal ${selectedGame.maxPlayers} Spieler für diese Story`
                      : "Story starten"
                }
                variant="primary"
                size="lg"
                icon="play"
                loading={starting}
                disabled={cannotStart}
                onPress={handleStartGame}
              />
            ) : (
              <View className="flex-row items-center justify-center py-2">
                <ActivityIndicator size="small" color={c.accent} />
                <Text className="text-content-muted font-body-semibold text-sm ml-2.5">
                  Warte auf Spielstart durch den Host …
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
