import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { apiService } from "@/services/api";
import { usePolling } from "@/services/polling";
import { triggerHaptic } from "@/services/haptics";
import { confirmAction, notify } from "@/services/dialogs";
import {
  Badge,
  Button,
  ListRow,
  SectionHeader,
  StickerSurface,
  TextField,
} from "@/components/ui";

interface SlfPresetCategory {
  name: string;
  group: "Klassiker" | "Party & Spaß" | "Popkultur" | "Alltag & Essen";
}

interface SlfConfig {
  categories: string[];
  rounds: number;
  roundSeconds: number;
  reviewSeconds: number;
  excludedLetters: string[];
  drinkHooksEnabled: boolean;
}

interface SlfSuggestion {
  id: string;
  category: string;
  byPlayerId: string;
  byPlayerName: string;
}

interface SlfReviewEntry {
  playerId: string;
  playerName: string;
  answer: string;
  autoValid: boolean;
  autoReason: "ok" | "empty" | "wrong_letter";
  valid: boolean;
  upVotes: number;
  downVotes: number;
  previewPoints: number;
  previewReason: "alone" | "unique" | "duplicate" | "invalid";
}

interface SlfRoundSummary {
  round: number;
  letter: string;
  stoppedByName: string | null;
  byCategory: Record<
    string,
    {
      playerId: string;
      playerName: string;
      answer: string;
      valid: boolean;
      points: number;
      scoreReason: "alone" | "unique" | "duplicate" | "invalid";
    }[]
  >;
  roundPoints: Record<string, number>;
  drinkHook: string | null;
}

interface SlfPublicState {
  config: SlfConfig;
  presetCategories?: SlfPresetCategory[];
  suggestions: SlfSuggestion[];
  round: number;
  totalRounds: number;
  letter: string | null;
  usedLetters: string[];
  stoppedById: string | null;
  stoppedByName: string | null;
  filledCounts: Record<string, number>;
  reviewCategoryIndex: number | null;
  reviewCategoryTotal: number;
  currentCategory: string | null;
  reviewEntries: SlfReviewEntry[] | null;
  lastRoundSummary: SlfRoundSummary | null;
  completedRounds: number;
}

interface SlfPrivateState {
  myAnswers: Record<string, string>;
  allFieldsFilled: boolean;
  myVotes: Record<string, boolean>;
}

interface StadtLandFlussProps {
  visible: boolean;
  roomCode: string;
  myPlayerId: string;
  myPlayerToken: string;
  initialRoomData?: any;
  onExit: () => void;
}

/** Pause nach dem letzten Tastendruck, bevor Antworten gespeichert werden. */
const SAVE_DEBOUNCE_MS = 2500;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const GROUPS: SlfPresetCategory["group"][] = [
  "Klassiker",
  "Party & Spaß",
  "Popkultur",
  "Alltag & Essen",
];

export function StadtLandFluss({
  visible,
  roomCode,
  myPlayerId,
  myPlayerToken,
  initialRoomData,
  onExit,
}: StadtLandFlussProps) {
  const c = useThemeColors();
  const [room, setRoom] = useState<any>(initialRoomData || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roomClosed, setRoomClosed] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Lobby state
  const [selectedGroup, setSelectedGroup] = useState<SlfPresetCategory["group"]>("Klassiker");
  const [customCategory, setCustomCategory] = useState("");
  const [showLettersPicker, setShowLettersPicker] = useState(false);

  // Writing state (local inputs synced to server)
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const lastSubmittedRef = useRef<string>("");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Finale XP claim
  const [claimedPoints, setClaimedPoints] = useState<number | null>(null);
  const [claimReason, setClaimReason] = useState<string | null>(null);
  const claimAttempted = useRef(false);

  // Countdown clock synced to serverTime
  const serverOffset = useRef(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!visible) return;
    const tick = setInterval(() => setNow(Date.now()), 300);
    return () => clearInterval(tick);
  }, [visible]);

  const fetchRoomState = useCallback(async () => {
    if (!roomCode || roomClosed) return;
    try {
      const res = await apiService.getGameRoom(roomCode, myPlayerToken);
      if (res?.success && res.room) {
        if (res.room.serverTime) {
          serverOffset.current = res.room.serverTime - Date.now();
        }
        setRoom(res.room);
      }
    } catch (err: any) {
      if (err?.response?.status === 404) {
        setRoomClosed(true);
        setError("Dieser Spielraum wurde beendet oder ist abgelaufen.");
      }
    }
  }, [roomCode, myPlayerToken, roomClosed]);

  useEffect(() => {
    if (visible && roomCode) {
      fetchRoomState();
    }
  }, [visible, roomCode, fetchRoomState]);

  usePolling(fetchRoomState, 2000, { enabled: visible && !!roomCode && !roomClosed });

  const isHost = Boolean(room?.isHost || room?.hostId === myPlayerId);
  const isLobby = room?.status === "lobby";
  const isFinale = room?.status === "finale";
  const phase = room?.gameState?.phase || null;
  const phaseKind: string | null = phase?.kind || null;
  const slfPub: SlfPublicState | null = room?.gameState?.slfPublic || null;
  const slfPriv: SlfPrivateState | null = room?.gameState?.slfPrivate || null;
  const finale = room?.gameState?.finale || null;
  const players: any[] = room?.players || [];

  const msLeft = phase ? Math.max(0, phase.deadlineAt - (now + serverOffset.current)) : 0;
  const secondsLeft = Math.ceil(msLeft / 1000);
  const phaseProgress = phase ? Math.max(0, Math.min(1, msLeft / (phase.seconds * 1000))) : 0;

  // Bei neuer Runde lokale Eingaben zurücksetzen (oder Serverstand laden bei Rejoin)
  const roundKey = `${slfPub?.round ?? 0}_${slfPub?.letter ?? ""}`;
  useEffect(() => {
    if (slfPriv?.myAnswers) {
      setDraftAnswers(slfPriv.myAnswers);
      lastSubmittedRef.current = JSON.stringify(slfPriv.myAnswers);
    } else {
      setDraftAnswers({});
      lastSubmittedRef.current = "";
    }
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundKey]);

  // Antworten automatisch an den Server senden, sobald sich im Schreiben/Nachlauf etwas ändert
  const pushDraftAnswers = useCallback(
    async (answersToSend: Record<string, string>) => {
      if (phaseKind !== "writing" && phaseKind !== "grace") return;
      const serialized = JSON.stringify(answersToSend);
      if (serialized === lastSubmittedRef.current) return;
      lastSubmittedRef.current = serialized;
      try {
        const res = await apiService.submitGameRoomAction(
          roomCode,
          myPlayerToken,
          "slf_submit",
          { answers: answersToSend }
        );
        if (res?.room) setRoom(res.room);
      } catch {
        // Nächster Versuch bei weiterer Eingabe oder Stopp
      }
    },
    [phaseKind, roomCode, myPlayerToken]
  );

  // Kurz vor Ablauf der Schreibzeit nicht auf das Debounce warten — sonst
  // gingen die letzten Eingaben verloren (pushDraftAnswers sendet nur Änderungen).
  const nearDeadline = phaseKind === "writing" && msLeft > 0 && msLeft < SAVE_DEBOUNCE_MS + 500;
  useEffect(() => {
    if (nearDeadline) void pushDraftAnswers(draftAnswers);
  }, [nearDeadline, draftAnswers, pushDraftAnswers]);

  // Wenn Nachlauf beginnt, letzte lokale Eingaben sofort sichern
  useEffect(() => {
    if (phaseKind === "grace") {
      void pushDraftAnswers(draftAnswers);
    }
  }, [phaseKind, draftAnswers, pushDraftAnswers]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // XP-Claim im Finale
  useEffect(() => {
    if (!isFinale || claimAttempted.current) return;
    claimAttempted.current = true;
    apiService
      .claimGameRoomPoints(roomCode, myPlayerToken)
      .then((res) => {
        if (res.awarded) {
          setClaimedPoints(res.points);
          if (res.reason) setClaimReason(res.reason);
        } else if (res.reason === "daily_cap") {
          setClaimedPoints(0);
          setClaimReason("daily_cap");
        }
      })
      .catch(() => {});
  }, [isFinale, roomCode, myPlayerToken]);

  const handleAnswerChange = (cat: string, text: string) => {
    const next = { ...draftAnswers, [cat]: text };
    setDraftAnswers(next);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    // Bewusst nicht bei jedem Tastendruck: Jedes Speichern ist ein Schreibzugriff
    // im Durable Object und lässt alle Mitspieler den Raum neu laden.
    // Feld verlassen, Nachlauf und die letzten Sekunden speichern sofort.
    saveTimerRef.current = setTimeout(() => {
      void pushDraftAnswers(next);
    }, SAVE_DEBOUNCE_MS);
  };

  // ─── Lobby-Aktionen ────────────────────────────────────────────────────────

  const sendConfig = async (patch: Partial<SlfConfig>) => {
    if (!isHost || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(
        roomCode,
        myPlayerToken,
        "slf_config",
        patch
      );
      if (res?.room) setRoom(res.room);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Einstellung konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  };

  const togglePresetCategory = (name: string) => {
    if (!slfPub || !isHost) return;
    triggerHaptic("light");
    const current = slfPub.config.categories;
    const exists = current.some((x) => x.toLowerCase() === name.toLowerCase());
    if (exists) {
      if (current.length <= 4) {
        notify("Mindestens 4 Kategorien", "Es müssen mindestens 4 Kategorien aktiv bleiben.");
        return;
      }
      void sendConfig({
        categories: current.filter((x) => x.toLowerCase() !== name.toLowerCase()),
      });
    } else {
      if (current.length >= 8) {
        notify("Maximal 8 Kategorien", "Entferne zuerst eine Kategorie, bevor du eine neue wählst.");
        return;
      }
      void sendConfig({ categories: [...current, name] });
    }
  };

  const handleAddOrSuggestCategory = async () => {
    const clean = customCategory.trim();
    if (!clean || !slfPub) return;
    triggerHaptic("light");
    if (isHost) {
      if (slfPub.config.categories.length >= 8) {
        notify("Maximal 8 Kategorien", "Entferne zuerst eine aktive Kategorie.");
        return;
      }
      await sendConfig({ categories: [...slfPub.config.categories, clean] });
      setCustomCategory("");
    } else {
      setBusy(true);
      setError(null);
      try {
        const res = await apiService.submitGameRoomAction(
          roomCode,
          myPlayerToken,
          "slf_suggest_category",
          { category: clean }
        );
        if (res?.room) setRoom(res.room);
        setCustomCategory("");
        notify("Vorschlag gesendet", `„${clean}“ wurde der Spielleitung vorgeschlagen.`);
      } catch (err: any) {
        setError(err?.response?.data?.error || err?.message || "Vorschlag konnte nicht gesendet werden.");
      } finally {
        setBusy(false);
      }
    }
  };

  const handleAcceptSuggestion = async (suggestionId: string) => {
    if (!isHost || busy) return;
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(
        roomCode,
        myPlayerToken,
        "slf_accept_suggestion",
        { suggestionId }
      );
      if (res?.room) setRoom(res.room);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Vorschlag konnte nicht übernommen werden.");
    } finally {
      setBusy(false);
    }
  };

  const toggleExcludedLetter = (letter: string) => {
    if (!slfPub || !isHost) return;
    triggerHaptic("light");
    const cur = slfPub.config.excludedLetters;
    const next = cur.includes(letter) ? cur.filter((l) => l !== letter) : [...cur, letter];
    void sendConfig({ excludedLetters: next });
  };

  const handleStartGame = async () => {
    if (!isHost || busy) return;
    if (players.length < 2) {
      notify("Zu wenige Spieler", "Für Stadt-Land-Fluss braucht ihr mindestens 2 Spieler.");
      return;
    }
    triggerHaptic("heavy");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.startGameRoom(roomCode, myPlayerToken, {
        gameId: "stadt_land_fluss",
      });
      if (res?.room) setRoom(res.room);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Spiel konnte nicht gestartet werden.");
    } finally {
      setBusy(false);
    }
  };

  // ─── Spiel-Aktionen ────────────────────────────────────────────────────────

  const handleStop = async () => {
    if (busy || phaseKind !== "writing") return;
    triggerHaptic("heavy");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "slf_stop", {
        answers: draftAnswers,
      });
      if (res?.room) setRoom(res.room);
      lastSubmittedRef.current = JSON.stringify(draftAnswers);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Stopp war noch nicht möglich.");
    } finally {
      setBusy(false);
    }
  };

  const handleVote = async (targetPlayerId: string, valid: boolean) => {
    if (busy || phaseKind !== "review") return;
    triggerHaptic("light");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "slf_vote", {
        targetPlayerId,
        valid,
        categoryIndex: slfPub?.reviewCategoryIndex ?? 0,
      });
      if (res?.room) setRoom(res.room);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Stimme konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  };

  const handleNext = async () => {
    if (!isHost || busy) return;
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      if (phaseKind === "writing" || phaseKind === "grace") {
        await pushDraftAnswers(draftAnswers);
      }
      const res = await apiService.nextGameRoomChapter(roomCode, myPlayerToken, {
        expectedRevision: room?.revision,
      });
      if (res?.room) setRoom(res.room);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Wechsel hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    triggerHaptic("light");
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(roomCode);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      }
    } catch {
      // Clipboard auf manchen Browsern nicht verfügbar
    }
  };

  const leaveNow = async () => {
    triggerHaptic("light");
    try {
      await apiService.leaveGameRoom(roomCode, myPlayerToken);
    } catch {
      // egal beim Verlassen
    }
    onExit();
  };

  const handleExit = () => {
    if (isFinale || isLobby || roomClosed) {
      void leaveNow();
      return;
    }
    confirmAction(
      "Stadt-Land-Fluss verlassen?",
      isHost
        ? "Du bist Spielleitung — wenn du gehst, übernimmt ein anderer Spieler."
        : "Möchtest du die laufende Runde wirklich verlassen?",
      leaveNow,
      "Verlassen"
    );
  };

  const allLocalFilled = useMemo(() => {
    const cats = slfPub?.config.categories || [];
    if (cats.length === 0) return false;
    return cats.every((cat) => (draftAnswers[cat] || "").trim().length > 0);
  }, [slfPub?.config.categories, draftAnswers]);

  const filteredPresets = useMemo(() => {
    const list = slfPub?.presetCategories || [];
    return list.filter((p) => p.group === selectedGroup);
  }, [slfPub?.presetCategories, selectedGroup]);

  const phaseLabel = () => {
    if (phaseKind === "countdown") return "Buchstabe wird gezogen …";
    if (phaseKind === "writing") return "Schreibphase";
    if (phaseKind === "grace") return "STOPP! Nachlauf läuft";
    if (phaseKind === "review") {
      return `Prüfen · Kategorie ${(slfPub?.reviewCategoryIndex ?? 0) + 1}/${slfPub?.reviewCategoryTotal ?? 0}`;
    }
    if (phaseKind === "round_summary") return "Rundenübersicht";
    return "Lobby";
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={handleExit}>
      <View className="flex-1 bg-bg pt-12 px-5 items-center">
        <View className="w-full max-w-2xl flex-1">
          {/* Top Bar */}
          <View className="flex-row items-center justify-between mb-3 gap-2">
            <TouchableOpacity
              onPress={handleExit}
              accessibilityRole="button"
              accessibilityLabel="Spiel verlassen"
              className="flex-row items-center px-3 rounded-sticker bg-surface"
              style={{ minHeight: 44, borderWidth: 2, borderColor: c.ink }}
            >
              <Ionicons name="close" size={18} color={c.content} />
              <Text className="text-content font-body-bold text-xs ml-1">Beenden</Text>
            </TouchableOpacity>

            <View className="flex-1 items-center">
              <Text className="text-content font-display-bold text-base" numberOfLines={1}>
                Stadt-Land-Fluss
              </Text>
              <Text className="text-content-muted font-body-medium text-xs">
                Raum {roomCode}
                {slfPub && slfPub.round > 0 ? ` · Runde ${slfPub.round}/${slfPub.totalRounds}` : ""}
              </Text>
            </View>

            {slfPub?.letter && !isLobby && !isFinale ? (
              <View
                className="px-3.5 py-1.5 rounded-sticker items-center justify-center"
                style={{
                  minHeight: 44,
                  backgroundColor: c.stickerSun,
                  borderWidth: 2,
                  borderColor: c.ink,
                }}
              >
                <Text className="font-display-bold text-lg" style={{ color: c.onSticker }}>
                  {slfPub.letter}
                </Text>
              </View>
            ) : (
              <View style={{ width: 52 }} />
            )}
          </View>

          {/* Timer Bar im laufenden Spiel */}
          {phase && !isLobby && !isFinale && (
            <View className="mb-3">
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-content font-body-semibold text-xs">{phaseLabel()}</Text>
                <Text
                  className={`font-display-bold text-xs ${
                    secondsLeft <= 10 || phaseKind === "grace" ? "text-danger" : "text-content-muted"
                  }`}
                >
                  {secondsLeft} s
                </Text>
              </View>
              <View
                className="h-2.5 bg-surface rounded-full overflow-hidden"
                style={{ borderWidth: 1.5, borderColor: c.ink }}
              >
                <View
                  style={{ width: `${phaseProgress * 100}%` }}
                  className={`h-full ${
                    secondsLeft <= 10 || phaseKind === "grace" ? "bg-danger" : "bg-accent"
                  }`}
                />
              </View>
            </View>
          )}

          {error ? (
            <StickerSurface tone="pink" radius="sticker" shadow={2} className="p-3 mb-3">
              <View className="flex-row items-center">
                <Ionicons name="alert-circle" size={18} color={c.onSticker} />
                <Text
                  className="font-body-semibold text-xs ml-2 flex-1"
                  style={{ color: c.onSticker }}
                >
                  {error}
                </Text>
              </View>
            </StickerSurface>
          ) : null}

          {!room || !slfPub ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color={c.accent} />
            </View>
          ) : (
            <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
              {/* ── 1. LOBBY ──────────────────────────────────────────────── */}
              {isLobby ? (
                <View className="pb-8 gap-4">
                  {/* Raumcode */}
                  <StickerSurface tone="sun" radius="sheet" className="p-5 items-center">
                    <Text
                      className="font-body-bold text-xs uppercase tracking-wider mb-1"
                      style={{ color: c.onSticker }}
                    >
                      Raum-Code zum Beitreten
                    </Text>
                    <TouchableOpacity
                      onPress={handleCopyCode}
                      activeOpacity={0.8}
                      className="flex-row items-center gap-2"
                    >
                      <Text
                        className="font-display-bold text-4xl tracking-widest"
                        style={{ color: c.onSticker }}
                      >
                        {roomCode}
                      </Text>
                      <Ionicons
                        name={copiedCode ? "checkmark-circle" : "copy-outline"}
                        size={22}
                        color={c.onSticker}
                      />
                    </TouchableOpacity>
                    <Text className="font-body text-xs mt-1" style={{ color: c.onSticker }}>
                      {copiedCode
                        ? "Code kopiert!"
                        : "Alle tippen im Spiele-Tab auf „Code eingeben“ · 2–16 Spieler"}
                    </Text>
                  </StickerSurface>

                  {/* Spieler */}
                  <StickerSurface tone="surface" radius="sheet" className="p-4">
                    <View className="flex-row items-center justify-between mb-2.5 gap-2">
                      <Text className="text-content font-display text-xl">
                        Mitspieler ({players.length}/16)
                      </Text>
                      <Badge
                        label={players.length >= 2 ? "Bereit" : "Min. 2 Spieler"}
                        tone={players.length >= 2 ? "mint" : "sun"}
                      />
                    </View>
                    {players.map((p, idx) => (
                      <ListRow
                        key={p.id}
                        title={`${p.name}${p.id === myPlayerId ? " (Du)" : ""}`}
                        subtitle={p.isHost ? "Admin · stellt Kategorien & Regeln ein" : "Mitspieler"}
                        right={
                          p.isHost ? <Badge label="Admin" tone="accent" icon="star" /> : undefined
                        }
                        isLast={idx === players.length - 1}
                      />
                    ))}
                  </StickerSurface>

                  {/* Aktive Kategorien */}
                  <StickerSurface tone="surface" radius="sheet" className="p-4">
                    <View className="flex-row items-center justify-between mb-2.5 gap-2">
                      <Text className="text-content font-display text-xl">
                        Gewählte Kategorien ({slfPub.config.categories.length}/8)
                      </Text>
                      <Badge label="4–8 Kategorien" tone="sky" />
                    </View>
                    <View className="flex-row flex-wrap gap-2 mb-3">
                      {slfPub.config.categories.map((cat) => (
                        <TouchableOpacity
                          key={cat}
                          disabled={!isHost || busy}
                          activeOpacity={0.8}
                          onPress={() => togglePresetCategory(cat)}
                          className="flex-row items-center px-3 py-2 rounded-sticker"
                          style={{
                            minHeight: 40,
                            backgroundColor: c.stickerMint,
                            borderWidth: 2,
                            borderColor: c.ink,
                          }}
                        >
                          <Text className="font-body-bold text-xs" style={{ color: c.onSticker }}>
                            {cat}
                          </Text>
                          {isHost ? (
                            <Ionicons
                              name="close-circle"
                              size={16}
                              color={c.onSticker}
                              style={{ marginLeft: 6 }}
                            />
                          ) : null}
                        </TouchableOpacity>
                      ))}
                    </View>

                    {/* Eigene Kategorie hinzufügen (Admin) oder vorschlagen (Mitspieler) */}
                    <View className="gap-2">
                      <TextField
                        label={
                          isHost
                            ? "Eigene Kategorie hinzufügen (max. 30 Zeichen)"
                            : "Kategorie vorschlagen (Admin übernimmt mit 1 Tipp)"
                        }
                        value={customCategory}
                        onChangeText={setCustomCategory}
                        maxLength={30}
                        placeholder="z. B. Lieblingssnack oder Filmzitat"
                        returnKeyType="done"
                        onSubmitEditing={handleAddOrSuggestCategory}
                      />
                      <Button
                        label={isHost ? "Kategorie hinzufügen" : "Vorschlag senden"}
                        variant="secondary"
                        size="md"
                        icon="add-circle"
                        disabled={busy || customCategory.trim().length < 2}
                        onPress={handleAddOrSuggestCategory}
                      />
                    </View>

                    {/* Spieler-Vorschläge */}
                    {slfPub.suggestions.length > 0 && (
                      <View className="mt-4 pt-3 border-t border-line gap-2">
                        <Text className="text-content font-body-bold text-xs">
                          Vorschläge aus der Runde
                        </Text>
                        {slfPub.suggestions.map((sug) => (
                          <View
                            key={sug.id}
                            className="flex-row items-center justify-between bg-surface-alt rounded-sticker p-3"
                            style={{ borderWidth: 1.5, borderColor: c.ink }}
                          >
                            <View className="flex-1 mr-2">
                              <Text className="text-content font-body-bold text-sm">
                                {sug.category}
                              </Text>
                              <Text className="text-content-muted font-body text-xs">
                                von {sug.byPlayerName}
                              </Text>
                            </View>
                            {isHost ? (
                              <Button
                                label="Übernehmen"
                                variant="primary"
                                size="md"
                                fullWidth={false}
                                disabled={busy || slfPub.config.categories.length >= 8}
                                onPress={() => handleAcceptSuggestion(sug.id)}
                              />
                            ) : (
                              <Badge label="Vorgeschlagen" tone="sun" />
                            )}
                          </View>
                        ))}
                      </View>
                    )}
                  </StickerSurface>

                  {/* Admin-Auswahl aus 64 vordefinierten Kategorien */}
                  {isHost && slfPub.presetCategories && slfPub.presetCategories.length > 0 && (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <SectionHeader
                        title={`Kategorie-Liste (${slfPub.presetCategories.length})`}
                      />
                      <View className="flex-row flex-wrap gap-2 mb-3">
                        {GROUPS.map((grp) => {
                          const active = selectedGroup === grp;
                          return (
                            <TouchableOpacity
                              key={grp}
                              onPress={() => {
                                triggerHaptic("light");
                                setSelectedGroup(grp);
                              }}
                              className="px-3 py-2 rounded-sticker"
                              style={{
                                minHeight: 40,
                                backgroundColor: active ? c.stickerSun : c.surfaceAlt,
                                borderWidth: 2,
                                borderColor: c.ink,
                              }}
                            >
                              <Text
                                className="font-body-bold text-xs"
                                style={{ color: active ? c.onSticker : c.content }}
                              >
                                {grp}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      <View className="flex-row flex-wrap gap-2">
                        {filteredPresets.map((preset) => {
                          const picked = slfPub.config.categories.some(
                            (x) => x.toLowerCase() === preset.name.toLowerCase()
                          );
                          return (
                            <TouchableOpacity
                              key={preset.name}
                              disabled={busy}
                              activeOpacity={0.8}
                              onPress={() => togglePresetCategory(preset.name)}
                              className="px-3 py-2 rounded-sticker"
                              style={{
                                minHeight: 40,
                                backgroundColor: picked ? c.stickerMint : c.bg,
                                borderWidth: 1.5,
                                borderColor: c.ink,
                              }}
                            >
                              <Text
                                className="font-body-semibold text-xs"
                                style={{ color: picked ? c.onSticker : c.content }}
                              >
                                {picked ? "✓ " : "+ "}
                                {preset.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </StickerSurface>
                  )}

                  {/* Spielregeln */}
                  <StickerSurface tone="surface" radius="sheet" className="p-4 gap-3.5">
                    <SectionHeader title="Runden & Zeitlimit" />

                    {/* Rundenzahl 3–10 */}
                    <View className="flex-row items-center justify-between">
                      <View>
                        <Text className="text-content font-body-bold text-sm">Rundenzahl</Text>
                        <Text className="text-content-muted font-body text-xs">
                          3 bis 10 Runden (Standard: 5)
                        </Text>
                      </View>
                      {isHost ? (
                        <View className="flex-row items-center gap-2">
                          <TouchableOpacity
                            disabled={busy || slfPub.config.rounds <= 3}
                            onPress={() => void sendConfig({ rounds: slfPub.config.rounds - 1 })}
                            className="w-11 h-11 rounded-sticker bg-surface-alt items-center justify-center"
                            style={{ borderWidth: 2, borderColor: c.ink }}
                          >
                            <Text className="text-content font-display-bold text-lg">−</Text>
                          </TouchableOpacity>
                          <Text className="text-content font-display-bold text-lg w-8 text-center">
                            {slfPub.config.rounds}
                          </Text>
                          <TouchableOpacity
                            disabled={busy || slfPub.config.rounds >= 10}
                            onPress={() => void sendConfig({ rounds: slfPub.config.rounds + 1 })}
                            className="w-11 h-11 rounded-sticker bg-surface-alt items-center justify-center"
                            style={{ borderWidth: 2, borderColor: c.ink }}
                          >
                            <Text className="text-content font-display-bold text-lg">+</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <Badge label={`${slfPub.config.rounds} Runden`} tone="sky" />
                      )}
                    </View>

                    {/* Schreib-Zeitlimit 60/90/120 s */}
                    <View>
                      <Text className="text-content font-body-bold text-sm mb-2">
                        Zeitlimit pro Runde: {slfPub.config.roundSeconds} s
                      </Text>
                      {isHost ? (
                        <View className="flex-row gap-2">
                          {[60, 90, 120].map((sec) => {
                            const active = slfPub.config.roundSeconds === sec;
                            return (
                              <TouchableOpacity
                                key={sec}
                                disabled={busy}
                                onPress={() => void sendConfig({ roundSeconds: sec })}
                                className="flex-1 py-2.5 rounded-sticker items-center"
                                style={{
                                  minHeight: 44,
                                  backgroundColor: active ? c.stickerSun : c.bg,
                                  borderWidth: 2,
                                  borderColor: c.ink,
                                }}
                              >
                                <Text
                                  className="font-body-bold text-xs"
                                  style={{ color: active ? c.onSticker : c.content }}
                                >
                                  {sec} s
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>

                    {/* Prüfzeit pro Kategorie */}
                    <View>
                      <Text className="text-content font-body-bold text-sm mb-2">
                        Prüfzeit je Kategorie: {slfPub.config.reviewSeconds} s
                      </Text>
                      {isHost ? (
                        <View className="flex-row gap-2">
                          {[30, 45, 60, 90].map((sec) => {
                            const active = slfPub.config.reviewSeconds === sec;
                            return (
                              <TouchableOpacity
                                key={sec}
                                disabled={busy}
                                onPress={() => void sendConfig({ reviewSeconds: sec })}
                                className="flex-1 py-2.5 rounded-sticker items-center"
                                style={{
                                  minHeight: 44,
                                  backgroundColor: active ? c.stickerSky : c.bg,
                                  borderWidth: 2,
                                  borderColor: c.ink,
                                }}
                              >
                                <Text
                                  className="font-body-bold text-xs"
                                  style={{ color: active ? c.onSticker : c.content }}
                                >
                                  {sec} s
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>

                    {/* Ausgeschlossene Buchstaben */}
                    <View>
                      <TouchableOpacity
                        onPress={() => setShowLettersPicker(!showLettersPicker)}
                        className="flex-row items-center justify-between py-2"
                        style={{ minHeight: 44 }}
                      >
                        <View className="flex-1 mr-2">
                          <Text className="text-content font-body-bold text-sm">
                            Ausgeschlossene Buchstaben
                          </Text>
                          <Text className="text-content-muted font-body text-xs">
                            {slfPub.config.excludedLetters.length > 0
                              ? slfPub.config.excludedLetters.join(", ")
                              : "Keine ausgeschlossen"}
                          </Text>
                        </View>
                        {isHost ? (
                          <Ionicons
                            name={showLettersPicker ? "chevron-up" : "chevron-down"}
                            size={18}
                            color={c.contentMuted}
                          />
                        ) : null}
                      </TouchableOpacity>

                      {isHost && showLettersPicker && (
                        <View className="flex-row flex-wrap gap-1.5 mt-2">
                          {ALPHABET.map((ch) => {
                            const excluded = slfPub.config.excludedLetters.includes(ch);
                            return (
                              <TouchableOpacity
                                key={ch}
                                disabled={busy}
                                onPress={() => toggleExcludedLetter(ch)}
                                className="w-10 h-10 rounded-sticker items-center justify-center"
                                style={{
                                  backgroundColor: excluded ? c.stickerPink : c.bg,
                                  borderWidth: 1.5,
                                  borderColor: c.ink,
                                }}
                              >
                                <Text
                                  className="font-body-bold text-xs"
                                  style={{ color: excluded ? c.onSticker : c.content }}
                                >
                                  {ch}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </View>

                    {/* Trink-Hooks optional */}
                    <View className="flex-row items-center justify-between pt-2 border-t border-line">
                      <View className="flex-1 mr-3">
                        <Text className="text-content font-body-bold text-sm">
                          Party-Trink-Hooks (optional)
                        </Text>
                        <Text className="text-content-muted font-body text-xs">
                          Immer mit Wasser- &amp; Tisch-Alternative
                        </Text>
                      </View>
                      {isHost ? (
                        <Button
                          label={slfPub.config.drinkHooksEnabled ? "An" : "Aus"}
                          variant={slfPub.config.drinkHooksEnabled ? "primary" : "neutral"}
                          size="md"
                          fullWidth={false}
                          disabled={busy}
                          onPress={() =>
                            void sendConfig({
                              drinkHooksEnabled: !slfPub.config.drinkHooksEnabled,
                            })
                          }
                        />
                      ) : (
                        <Badge
                          label={slfPub.config.drinkHooksEnabled ? "Aktiv" : "Aus"}
                          tone={slfPub.config.drinkHooksEnabled ? "mint" : "neutral"}
                        />
                      )}
                    </View>
                  </StickerSurface>
                </View>
              ) : isFinale && finale ? (
                /* ── 6. ENDSTAND (SessionReport-Stil) ──────────────────────── */
                <View className="pb-8 gap-4">
                  <StickerSurface tone="sun" radius="sheet" className="p-5 items-center">
                    <View
                      className="w-14 h-14 rounded-full items-center justify-center mb-3"
                      style={{ backgroundColor: c.surface, borderWidth: 2, borderColor: c.ink }}
                    >
                      <Ionicons name="trophy" size={28} color={c.accent} />
                    </View>
                    <Badge label="Endstand" tone="accent" />
                    <Text
                      className="font-display-bold text-2xl text-center mt-2 mb-1"
                      style={{ color: c.onSticker }}
                    >
                      {finale.title}
                    </Text>
                    <Text className="font-body text-sm text-center" style={{ color: c.onSticker }}>
                      {finale.summary}
                    </Text>
                  </StickerSurface>

                  {claimedPoints !== null && (
                    <StickerSurface tone="mint" radius="sticker" shadow={2} className="p-3.5 items-center">
                      <Text className="font-display text-base" style={{ color: c.onSticker }}>
                        {claimedPoints > 0
                          ? `+${claimedPoints} XP für dein Profil`
                          : "Tageslimit für Spiel-XP erreicht"}
                      </Text>
                      {claimReason === "daily_cap" || claimReason === "daily_cap_partial" ? (
                        <Text className="font-body text-xs mt-1" style={{ color: c.onSticker }}>
                          Maximal 300 Spiel-XP pro Tag — morgen geht es weiter!
                        </Text>
                      ) : null}
                    </StickerSurface>
                  )}

                  {/* Gesamtrangliste */}
                  <StickerSurface tone="surface" radius="sheet" className="p-4">
                    <SectionHeader title="Gesamtrangliste" />
                    {(finale.ranking || []).map((row: any, idx: number) => (
                      <ListRow
                        key={row.playerId}
                        title={`${row.rank}. ${row.playerName}${
                          row.playerId === myPlayerId ? " (Du)" : ""
                        }`}
                        subtitle={`${row.alone}× allein (20) · ${row.unique}× einzigartig (10) · ${row.duplicate}× doppelt (5)`}
                        right={
                          <Badge
                            label={`${row.points} Pkt.`}
                            tone={idx === 0 ? "sun" : "neutral"}
                          />
                        }
                        isLast={idx === finale.ranking.length - 1}
                      />
                    ))}
                  </StickerSurface>

                  {/* Auszeichnungen */}
                  {finale.awards && finale.awards.length > 0 && (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <SectionHeader title="Auszeichnungen des Abends" />
                      {finale.awards.map((aw: any, idx: number) => (
                        <ListRow
                          key={aw.title}
                          title={`${aw.title}: ${aw.playerName}`}
                          subtitle={aw.detail}
                          icon="ribbon"
                          iconBg={c.stickerSky}
                          iconColor={c.onSticker}
                          isLast={idx === finale.awards.length - 1}
                        />
                      ))}
                    </StickerSurface>
                  )}

                  {/* Optionale Abschluss-Runde (Apple 1.4.3) */}
                  {finale.drinkPenalties && finale.drinkPenalties.length > 0 && (
                    <StickerSurface tone="surfaceAlt" radius="sheet" className="p-4">
                      <SectionHeader title="Abschluss-Runde" />
                      {finale.drinkPenalties.map((pen: any, idx: number) => (
                        <ListRow
                          key={idx}
                          title={pen.playerName}
                          subtitle={pen.reason}
                          right={<Badge label="1 Schluck / Wasser" tone="sun" />}
                          isLast={idx === finale.drinkPenalties.length - 1}
                        />
                      ))}
                    </StickerSurface>
                  )}
                </View>
              ) : phaseKind === "countdown" ? (
                /* ── 2. BUCHSTABEN-COUNTDOWN ───────────────────────────────── */
                <View className="py-12 items-center gap-4">
                  <StickerSurface tone="sun" radius="sheet" className="p-8 w-full items-center">
                    <Badge label={`Runde ${slfPub.round} von ${slfPub.totalRounds}`} tone="accent" />
                    <Text
                      className="font-display-bold text-3xl text-center mt-4 mb-2"
                      style={{ color: c.onSticker }}
                    >
                      Buchstabe wird gezogen …
                    </Text>
                    <Text
                      className="font-display-bold text-6xl my-3"
                      style={{ color: c.onSticker }}
                    >
                      {Math.max(1, secondsLeft)}
                    </Text>
                    <Text className="font-body text-sm text-center" style={{ color: c.onSticker }}>
                      Finger an die Tastatur — alle Antworten bleiben bis zum Stopp geheim!
                    </Text>
                  </StickerSurface>
                </View>
              ) : phaseKind === "writing" || phaseKind === "grace" ? (
                /* ── 3. SCHREIBEN & STOPP-NACHLAUF ─────────────────────────── */
                <View className="pb-8 gap-4">
                  {phaseKind === "grace" ? (
                    <StickerSurface tone="pink" radius="sticker" shadow={2} className="p-4">
                      <View className="flex-row items-center">
                        <Ionicons name="hand-left" size={22} color={c.onSticker} />
                        <View className="ml-3 flex-1">
                          <Text className="font-display-bold text-base" style={{ color: c.onSticker }}>
                            STOPP! von {slfPub.stoppedByName || "einem Spieler"}!
                          </Text>
                          <Text className="font-body-semibold text-xs" style={{ color: c.onSticker }}>
                            Noch {secondsLeft} Sekunden Nachlauf — tippe schnell deine letzten Wörter!
                          </Text>
                        </View>
                      </View>
                    </StickerSurface>
                  ) : null}

                  <StickerSurface tone="sun" radius="sheet" className="p-4 flex-row items-center justify-between">
                    <View className="flex-1 mr-3">
                      <Text className="font-body-bold text-xs" style={{ color: c.onSticker }}>
                        Runde {slfPub.round} von {slfPub.totalRounds} · Geheimer Block
                      </Text>
                      <Text className="font-display-bold text-lg" style={{ color: c.onSticker }}>
                        Alles mit Buchstabe „{slfPub.letter}“
                      </Text>
                      <Text className="font-body text-xs mt-0.5" style={{ color: c.onSticker }}>
                        Artikel wie „Der/Die/Das“ und Umlaute (Ä→A, Ö→O, Ü→U) zählen sauber mit.
                      </Text>
                    </View>
                    <View
                      className="w-16 h-16 rounded-sticker bg-surface items-center justify-center"
                      style={{ borderWidth: 2, borderColor: c.ink }}
                    >
                      <Text className="text-content font-display-bold text-3xl">
                        {slfPub.letter}
                      </Text>
                    </View>
                  </StickerSurface>

                  {/* Eingabefelder mit TextField */}
                  <StickerSurface tone="surface" radius="sheet" className="p-4 gap-3.5">
                    {slfPub.config.categories.map((cat) => (
                      <TextField
                        key={cat}
                        label={cat}
                        value={draftAnswers[cat] || ""}
                        onChangeText={(txt) => handleAnswerChange(cat, txt)}
                        onBlur={() => void pushDraftAnswers(draftAnswers)}
                        placeholder={`${cat} mit ${slfPub.letter} …`}
                        maxLength={60}
                        autoCapitalize="sentences"
                      />
                    ))}

                    <View className="pt-2 gap-2">
                      <Button
                        label={
                          phaseKind === "grace"
                            ? "Nachlauf läuft — Antworten werden gespeichert …"
                            : allLocalFilled
                              ? "STOPP! (10 s Nachlauf für alle anderen)"
                              : "Alle Felder füllen für „STOPP!“"
                        }
                        variant={allLocalFilled && phaseKind === "writing" ? "primary" : "neutral"}
                        size="lg"
                        icon="hand-left"
                        disabled={busy || phaseKind !== "writing" || !allLocalFilled}
                        onPress={handleStop}
                      />
                      <Button
                        label="Zwischenstand speichern"
                        variant="ghost"
                        size="md"
                        disabled={busy}
                        onPress={() => void pushDraftAnswers(draftAnswers)}
                      />
                    </View>
                  </StickerSurface>

                  {/* Fortschritt der anderen (ohne Antworten!) */}
                  <StickerSurface tone="surfaceAlt" radius="sticker" shadow={0} className="p-3.5">
                    <Text className="text-content-muted font-body-bold text-xs mb-2">
                      Fortschritt am Tisch (Antworten bleiben bis zum Stopp geheim)
                    </Text>
                    <View className="flex-row flex-wrap gap-2">
                      {players.map((p) => (
                        <Badge
                          key={p.id}
                          label={`${p.name}: ${slfPub.filledCounts?.[p.id] ?? 0}/${slfPub.config.categories.length}`}
                          tone={
                            (slfPub.filledCounts?.[p.id] ?? 0) >= slfPub.config.categories.length
                              ? "mint"
                              : "neutral"
                          }
                        />
                      ))}
                    </View>
                  </StickerSurface>
                </View>
              ) : phaseKind === "review" ? (
                /* ── 4. PRÜFEN & ABSTIMMEN ─────────────────────────────────── */
                <View className="pb-8 gap-4">
                  <StickerSurface tone="sky" radius="sheet" className="p-4">
                    <View className="flex-row items-center justify-between mb-1">
                      <Badge
                        label={`Kategorie ${(slfPub.reviewCategoryIndex ?? 0) + 1} / ${slfPub.reviewCategoryTotal}`}
                        tone="neutral"
                      />
                      <Badge label={`Buchstabe ${slfPub.letter}`} tone="sun" />
                    </View>
                    <Text className="font-display-bold text-2xl mt-1" style={{ color: c.onSticker }}>
                      {slfPub.currentCategory}
                    </Text>
                    <Text className="font-body text-xs mt-1" style={{ color: c.onSticker }}>
                      Stimme bei fremden Antworten mit ✓ oder ✗ ab. Mehrheit entscheidet (Patt zählt
                      für den Schreiber; Nicht-Abstimmende zählen nicht mit).
                    </Text>
                  </StickerSurface>

                  <View className="gap-3">
                    {(slfPub.reviewEntries || []).map((entry) => {
                      const isMine = entry.playerId === myPlayerId;
                      const myVote = slfPriv?.myVotes?.[entry.playerId];
                      const ptsLabel = !entry.autoValid
                        ? entry.autoReason === "empty"
                          ? "Leer · 0 Pkt."
                          : `Falscher Buchstabe · 0 Pkt.`
                        : entry.valid
                          ? entry.previewReason === "alone"
                            ? "Allein gültig · 20 Pkt."
                            : entry.previewReason === "duplicate"
                              ? "Doppelt · 5 Pkt."
                              : "Gültig · 10 Pkt."
                          : "Abgelehnt · 0 Pkt.";

                      return (
                        <StickerSurface
                          key={entry.playerId}
                          tone={
                            !entry.autoValid
                              ? "surfaceAlt"
                              : entry.valid
                                ? "surface"
                                : "surfaceAlt"
                          }
                          radius="sheet"
                          className="p-4"
                        >
                          <View className="flex-row items-center justify-between mb-1.5 gap-2">
                            <Text className="text-content font-display text-base">
                              {entry.playerName}
                              {isMine ? " (Du)" : ""}
                            </Text>
                            <Badge
                              label={ptsLabel}
                              tone={
                                !entry.autoValid || !entry.valid
                                  ? "pink"
                                  : entry.previewReason === "alone"
                                    ? "sun"
                                    : entry.previewReason === "duplicate"
                                      ? "sky"
                                      : "mint"
                              }
                            />
                          </View>

                          <Text className="text-content font-display-bold text-xl mb-2">
                            {entry.answer || "— (keine Antwort)"}
                          </Text>

                          {!entry.autoValid ? (
                            <Text className="text-content-muted font-body text-xs">
                              Automatisch ungültig — keine Abstimmung nötig.
                            </Text>
                          ) : isMine ? (
                            <Text className="text-content-muted font-body-semibold text-xs">
                              Eigene Antwort · Aktueller Stand: ✓ {entry.upVotes} · ✗ {entry.downVotes}
                            </Text>
                          ) : (
                            <View className="gap-2">
                              <Text className="text-content-muted font-body text-xs">
                                Stimmen bisher: ✓ {entry.upVotes} · ✗ {entry.downVotes}
                              </Text>
                              <View className="flex-row gap-2.5">
                                <TouchableOpacity
                                  disabled={busy}
                                  activeOpacity={0.82}
                                  onPress={() => handleVote(entry.playerId, true)}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Antwort von ${entry.playerName} gültig`}
                                  className="flex-1 flex-row items-center justify-center rounded-sticker py-3"
                                  style={{
                                    minHeight: 48,
                                    backgroundColor:
                                      myVote === true ? c.stickerMint : c.bg,
                                    borderWidth: 2,
                                    borderColor: c.ink,
                                  }}
                                >
                                  <Ionicons
                                    name="checkmark-circle"
                                    size={20}
                                    color={myVote === true ? c.onSticker : c.success}
                                  />
                                  <Text
                                    className="font-display text-sm ml-1.5"
                                    style={{
                                      color: myVote === true ? c.onSticker : c.content,
                                    }}
                                  >
                                    ✓ Gültig
                                  </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  disabled={busy}
                                  activeOpacity={0.82}
                                  onPress={() => handleVote(entry.playerId, false)}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Antwort von ${entry.playerName} ungültig`}
                                  className="flex-1 flex-row items-center justify-center rounded-sticker py-3"
                                  style={{
                                    minHeight: 48,
                                    backgroundColor:
                                      myVote === false ? c.stickerPink : c.bg,
                                    borderWidth: 2,
                                    borderColor: c.ink,
                                  }}
                                >
                                  <Ionicons
                                    name="close-circle"
                                    size={20}
                                    color={myVote === false ? c.onSticker : c.danger}
                                  />
                                  <Text
                                    className="font-display text-sm ml-1.5"
                                    style={{
                                      color: myVote === false ? c.onSticker : c.content,
                                    }}
                                  >
                                    ✗ Ungültig
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          )}
                        </StickerSurface>
                      );
                    })}
                  </View>
                </View>
              ) : phaseKind === "round_summary" && slfPub.lastRoundSummary ? (
                /* ── 5. RUNDENÜBERSICHT ────────────────────────────────────── */
                <View className="pb-8 gap-4">
                  <StickerSurface tone="mint" radius="sheet" className="p-4 items-center">
                    <Badge
                      label={`Runde ${slfPub.lastRoundSummary.round} abgeschlossen · Buchstabe ${slfPub.lastRoundSummary.letter}`}
                      tone="neutral"
                    />
                    <Text
                      className="font-display-bold text-2xl mt-2"
                      style={{ color: c.onSticker }}
                    >
                      Rundenwertung
                    </Text>
                    {slfPub.lastRoundSummary.stoppedByName ? (
                      <Text className="font-body text-xs mt-1" style={{ color: c.onSticker }}>
                        Gestoppt von {slfPub.lastRoundSummary.stoppedByName}
                      </Text>
                    ) : null}
                  </StickerSurface>

                  {slfPub.lastRoundSummary.drinkHook ? (
                    <StickerSurface tone="sky" radius="sticker" shadow={2} className="p-4">
                      <Badge label="Optionale Tisch-Aktion" tone="neutral" icon="water" />
                      <Text
                        className="font-body-semibold text-sm leading-5 mt-2"
                        style={{ color: c.onSticker }}
                      >
                        {slfPub.lastRoundSummary.drinkHook}
                      </Text>
                    </StickerSurface>
                  ) : null}

                  <StickerSurface tone="surface" radius="sheet" className="p-4">
                    <SectionHeader title="Punktestand" />
                    {[...players]
                      .sort((a, b) => (b.points || 0) - (a.points || 0))
                      .map((p, idx) => {
                        const rPts = slfPub.lastRoundSummary?.roundPoints?.[p.id] ?? 0;
                        return (
                          <ListRow
                            key={p.id}
                            title={`${idx + 1}. ${p.name}${p.id === myPlayerId ? " (Du)" : ""}`}
                            subtitle={`Diese Runde: +${rPts} Pkt.`}
                            right={
                              <Badge
                                label={`${p.points || 0} Pkt.`}
                                tone={idx === 0 ? "sun" : "neutral"}
                              />
                            }
                            isLast={idx === players.length - 1}
                          />
                        );
                      })}
                  </StickerSurface>
                </View>
              ) : null}
            </ScrollView>
          )}

          {/* Fußzeile */}
          <View className="py-4 border-t border-line">
            {roomClosed ? (
              <Button
                label="Zurück zur Übersicht"
                variant="primary"
                size="lg"
                icon="arrow-back"
                onPress={onExit}
              />
            ) : isFinale ? (
              <Button
                label="Zurück zur Übersicht"
                variant="primary"
                size="lg"
                icon="checkmark-done"
                onPress={handleExit}
              />
            ) : isLobby ? (
              isHost ? (
                <Button
                  label={
                    players.length < 2
                      ? "Mindestens 2 Spieler nötig"
                      : "Stadt-Land-Fluss starten"
                  }
                  variant="primary"
                  size="lg"
                  icon="play"
                  loading={busy}
                  disabled={players.length < 2 || (slfPub?.config.categories.length ?? 0) < 4}
                  onPress={handleStartGame}
                />
              ) : (
                <Text className="text-content-muted font-body-semibold text-xs text-center">
                  Wartet darauf, dass die Spielleitung das Spiel startet …
                </Text>
              )
            ) : isHost ? (
              <Button
                label={
                  phaseKind === "round_summary"
                    ? slfPub && slfPub.round >= slfPub.totalRounds
                      ? "Zum Endstand"
                      : "Nächste Runde starten"
                    : phaseKind === "review"
                      ? slfPub &&
                        (slfPub.reviewCategoryIndex ?? 0) + 1 >= (slfPub.reviewCategoryTotal ?? 1)
                        ? "Runde auswerten"
                        : "Nächste Kategorie"
                      : phaseKind === "countdown"
                        ? "Sofort starten"
                        : "Phase beenden & prüfen"
                }
                variant="secondary"
                size="md"
                icon="play-skip-forward"
                loading={busy}
                onPress={handleNext}
              />
            ) : (
              <Text className="text-content-muted font-body-semibold text-xs text-center">
                {phaseLabel()} · noch {secondsLeft} s
              </Text>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
