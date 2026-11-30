import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { confirmAction, notify } from "@/services/dialogs";
import { useThemeColors } from "@/services/theme";
import { apiService } from "@/services/api";
import { usePolling } from "@/services/polling";
import { getStoryGame } from "@/games/stories";
import {
  ChapterChoice,
  GraphChoice,
  PhaseInfo,
  StoryGameId,
  StoryRoom,
  TensionStage,
} from "@/games/storyEngine/types";
import {
  Badge,
  Button,
  ListRow,
  SectionHeader,
  StickerSurface,
} from "@/components/ui";
import { ProofPhotoButton } from "./ProofPhotoButton";
import { StoryNotebookModal } from "./StoryNotebookModal";

interface StoryGameShellProps {
  visible: boolean;
  roomCode: string;
  myPlayerId: string;
  /** Nachweis gegenueber dem Raum. Nicht die playerId — die kennt jeder. */
  myPlayerToken: string;
  initialRoomData: any;
  onExit: () => void;
}

function TensionMeter({
  label,
  stage,
  tone,
}: {
  label: string;
  stage: TensionStage;
  tone: "danger" | "warning" | "success";
}) {
  const c = useThemeColors();
  const fillColor =
    tone === "danger" ? c.danger : tone === "warning" ? c.warning : c.success;

  return (
    <View className="flex-1">
      <Text className="text-content font-body-bold text-xs mb-1" numberOfLines={1}>
        {label}
      </Text>
      <View className="flex-row gap-1 mb-1">
        {[1, 2, 3, 4].map((step) => (
          <View
            key={step}
            className="flex-1 h-2 rounded-full"
            style={{
              backgroundColor: step <= stage.level ? fillColor : c.line,
              borderWidth: 1,
              borderColor: c.ink,
            }}
          />
        ))}
      </View>
      <Text className="text-content-muted font-body text-xs" numberOfLines={1}>
        {stage.label}
      </Text>
    </View>
  );
}

/**
 * Anzeige einer laufenden Story-Runde (v3 Erzählgraph & v1/v2 Storylets).
 *
 * Alle Spiellogik liegt auf dem Server (`api/src/games/`). Diese Komponente
 * rendert die öffentliche Szene, den klar abgesetzten Privatbereich, das
 * Hinweis-Notizbuch und das Auflösungs-Dossier im Party-Sticker-Design.
 */
export function StoryGameShell({
  visible,
  roomCode,
  myPlayerId,
  myPlayerToken,
  initialRoomData,
  onExit,
}: StoryGameShellProps) {
  const c = useThemeColors();
  const [room, setRoom] = useState<StoryRoom | null>(initialRoomData);
  const [showPrivateArea, setShowPrivateArea] = useState(false);
  const [showNotebook, setShowNotebook] = useState(false);
  const [selectedVoteTarget, setSelectedVoteTarget] = useState<string | null>(null);
  const [pendingV2Choice, setPendingV2Choice] = useState<ChapterChoice | null>(null);
  const [pendingPaidChoice, setPendingPaidChoice] = useState<GraphChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roomClosed, setRoomClosed] = useState(false);
  const [claimedPoints, setClaimedPoints] = useState<number | null>(null);
  const [claimReason, setClaimReason] = useState<string | null>(null);
  const claimAttempted = useRef(false);

  const serverOffset = useRef(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!visible) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [visible]);

  const gameId = (room?.gameId || "murder_express_v3") as StoryGameId;
  const meta = getStoryGame(gameId);

  const me = room?.players?.find((p) => p.id === myPlayerId);
  const isHost = room?.isHost || room?.hostId === myPlayerId;
  const isGraph = room?.gameState?.format === "graph" && !!room?.gameState?.graphPublic;
  const gPub = isGraph ? room?.gameState?.graphPublic || null : null;
  const gPriv = isGraph ? room?.gameState?.graphPrivate || null : null;

  const chapter = room?.gameState?.currentChapter || null;
  const isFinale = room?.status === "finale";
  const finale = room?.gameState?.finale || null;
  const myV2Choice = room?.gameState?.myChoice || null;
  const healthPoints = room?.gameState?.healthPoints;
  const phase: PhaseInfo | null = room?.gameState?.phase || null;
  const reveals = room?.gameState?.reveals || null;

  const msLeft = phase ? Math.max(0, phase.deadlineAt - (now + serverOffset.current)) : 0;
  const secondsLeft = Math.ceil(msLeft / 1000);
  const phaseProgress = phase ? Math.max(0, Math.min(1, msLeft / (phase.seconds * 1000))) : 0;
  const isChoicePhase = phase?.kind === "choice";
  const isRevealPhase = phase?.kind === "reveal";
  const isVotePhase = phase?.kind === "vote";
  const isDiscussionPhase = phase?.kind === "discussion";

  // Bei Rundenwechsel lokale Auswahlen sauber zuruecksetzen
  const roundKey = isGraph ? `${gPub?.round}_${gPub?.id}` : `${chapter?.id}_${phase?.kind}`;
  useEffect(() => {
    setSelectedVoteTarget(null);
    setPendingPaidChoice(null);
    setPendingV2Choice(null);
  }, [roundKey]);

  const fetchRoomState = useCallback(async () => {
    if (!roomCode || roomClosed) return;
    try {
      const res = await apiService.getGameRoom(roomCode, myPlayerToken);
      if (res && res.success && res.room) {
        if (res.room.serverTime) {
          serverOffset.current = res.room.serverTime - Date.now();
        }
        setRoom(res.room);
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 404) {
        setRoomClosed(true);
        setError("Dieser Spielraum wurde beendet oder ist abgelaufen.");
      } else {
        console.warn("Failed to fetch room state:", err);
      }
    }
  }, [roomCode, myPlayerToken, roomClosed]);

  usePolling(fetchRoomState, 2500, { enabled: visible && !!roomCode && !roomClosed });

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

  // ─── Aktionen ──────────────────────────────────────────────────────────────

  const submitGraphChoice = async (
    choice: GraphChoice,
    payWith?: "sips" | "joker" | "alternative"
  ) => {
    if (choice.requiresSipsOrJoker > 0 && !payWith) {
      triggerHaptic("light");
      setPendingPaidChoice(choice);
      return;
    }
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "choice", {
        choiceId: choice.id,
        payWith,
      });
      if (res?.room) setRoom(res.room);
      setPendingPaidChoice(null);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Die Auswahl kam nicht durch.");
    } finally {
      setBusy(false);
    }
  };

  const submitGraphVote = async (targetPlayerId: string) => {
    triggerHaptic("heavy");
    setBusy(true);
    setError(null);
    setSelectedVoteTarget(targetPlayerId);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "vote", {
        targetPlayerId,
      });
      if (res?.room) setRoom(res.room);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Stimme konnte nicht gesendet werden.");
    } finally {
      setBusy(false);
    }
  };

  const confirmGraphHook = async (payWith?: "sips" | "joker" | "alternative") => {
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "hook", {
        payWith,
      });
      if (res?.room) setRoom(res.room);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Aktion fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  };

  const handleShareClue = async (clueId: string, targetPlayerId: string) => {
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "share_clue", {
        clueId,
        targetPlayerId,
      });
      if (res?.room) setRoom(res.room);
      const targetName =
        room?.players?.find((p) => p.id === targetPlayerId)?.name || "deinen Mitspieler";
      notify("Hinweis gezeigt", `Die Karte liegt jetzt im Notizbuch von ${targetName}.`);
    } catch (err: any) {
      notify(
        "Hinweis nicht gezeigt",
        err?.response?.data?.error || err?.message || "Konnte nicht geteilt werden."
      );
    } finally {
      setBusy(false);
    }
  };

  const chooseV2Option = async (choice: ChapterChoice, targetId?: string) => {
    if (choice.targetRequired && !targetId) {
      triggerHaptic("light");
      setPendingV2Choice(choice);
      return;
    }
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "choice", {
        choiceId: choice.id,
        targetPlayerId: targetId,
      });
      if (res?.room) setRoom(res.room);
      setPendingV2Choice(null);
    } catch (err: any) {
      setError(err?.message || "Die Auswahl kam nicht durch.");
    } finally {
      setBusy(false);
    }
  };

  const handleNext = async () => {
    if (!isHost || busy) return;
    setBusy(true);
    triggerHaptic("medium");
    try {
      const res = await apiService.nextGameRoomChapter(roomCode, myPlayerToken, {
        expectedRevision: room?.revision,
      });
      if (res?.room) setRoom(res.room);
      setSelectedVoteTarget(null);
      setPendingV2Choice(null);
      setPendingPaidChoice(null);
      setError(null);
    } catch (err: any) {
      setError(err?.message || "Der Wechsel hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  };

  const leaveNow = async () => {
    triggerHaptic("light");
    try {
      await apiService.leaveGameRoom(roomCode, myPlayerToken);
    } catch (err) {
      console.warn("Error leaving room:", err);
    }
    onExit();
  };

  const handleExit = () => {
    if (isFinale || roomClosed) {
      void leaveNow();
      return;
    }
    confirmAction(
      "Spielraum verlassen?",
      isHost
        ? "Du bist Host. Wenn du gehst, übernimmt automatisch ein anderer Spieler die Leitung."
        : "Möchtest du die laufende Story-Runde wirklich verlassen?",
      leaveNow,
      "Verlassen"
    );
  };

  const others = (room?.players || []).filter((p) => p.id !== myPlayerId);
  const waitingNames: string[] = isGraph
    ? gPub?.waitingNames || []
    : (room?.players || [])
        .filter((p) => !p.eliminated && !p.hasChosen)
        .map((p) => p.name);

  const waitingLine =
    isRevealPhase
      ? "Gleich geht es weiter in die nächste Runde …"
      : isDiscussionPhase
        ? "Redet miteinander — es geht weiter, wenn die Zeit um ist."
        : waitingNames.length === 0
          ? "Alle haben abgestimmt!"
          : `Wartet auf: ${waitingNames.join(", ")}`;

  const forRole = !isGraph ? chapter?.prompt?.forRole || null : null;
  const isMyV2Scene = !forRole || me?.role === forRole;
  const amGhost = !!me?.eliminated;
  const canActV2 = !isGraph && isChoicePhase && isMyV2Scene && !amGhost;

  const manifestByPlayer = new Map(
    (gPub?.manifest || []).map((m) => [m.playerId, m.traits])
  );
  const formatTraits = (traits: Record<string, string> | null | undefined) => {
    if (!traits) return "";
    if (gPub?.manifestTraits?.length) {
      return gPub.manifestTraits.map((t) => `${t.label}: ${traits[t.key] || "—"}`).join(" · ");
    }
    return Object.values(traits).join(" · ");
  };

  const allegianceLabel = (a?: string | null) => {
    if (a === "traitor") return { label: "Verräter", tone: "pink" as const };
    if (a === "neutral") return { label: "Neutral", tone: "sun" as const };
    return { label: "Passagiere", tone: "mint" as const };
  };

  return (
    <>
      <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={handleExit}>
        <View className="flex-1 bg-bg pt-12 px-5 items-center">
          <View className="w-full max-w-2xl flex-1">
            {/* Top Bar */}
            <View className="flex-row items-center justify-between mb-3 gap-2">
              <TouchableOpacity
                onPress={handleExit}
                accessibilityRole="button"
                accessibilityLabel="Spiel beenden"
                className="flex-row items-center px-3 rounded-sticker bg-surface"
                style={{ minHeight: 44, borderWidth: 2, borderColor: c.ink }}
              >
                <Ionicons name="close" size={18} color={c.content} />
                <Text className="text-content font-body-bold text-xs ml-1">Beenden</Text>
              </TouchableOpacity>

              <View className="flex-1 items-center">
                <Text className="text-content font-display-bold text-base" numberOfLines={1}>
                  {meta.title}
                </Text>
                <Text className="text-content-muted font-body-medium text-xs">
                  Raum {roomCode}
                  {isGraph && gPub ? ` · Runde ${gPub.round}/${gPub.totalRounds}` : ""}
                </Text>
              </View>

              <View className="flex-row items-center gap-2">
                {isGraph && !isFinale ? (
                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic("light");
                      setShowNotebook(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Notizbuch öffnen"
                    className="flex-row items-center px-3 rounded-sticker"
                    style={{
                      minHeight: 44,
                      backgroundColor: c.stickerSun,
                      borderWidth: 2,
                      borderColor: c.ink,
                    }}
                  >
                    <Ionicons name="book" size={16} color={c.onSticker} />
                    <Text className="font-body-bold text-xs ml-1.5" style={{ color: c.onSticker }}>
                      {gPriv?.clues?.length ?? 0}
                    </Text>
                  </TouchableOpacity>
                ) : null}
                <ProofPhotoButton context={meta.title} />
              </View>
            </View>

            {/* Phasenuhr & Fortschritt */}
            {phase && !isFinale && (
              <View className="mb-3">
                <View className="flex-row items-center justify-between mb-1.5">
                  <Text className="text-content font-body-semibold text-xs">
                    {isGraph && gPub
                      ? `Akt ${gPub.act} · ${
                          isRevealPhase
                            ? "Auflösung"
                            : gPub.interaction.mode === "suspect_vote"
                              ? "Verdächtigung"
                              : "Entscheidung"
                        }`
                      : isDiscussionPhase
                        ? "Redezeit"
                        : isRevealPhase
                          ? "Auflösung"
                          : isVotePhase
                            ? "Abstimmung"
                            : "Entscheidung"}
                  </Text>
                  <Text
                    className={`font-display-bold text-xs ${
                      secondsLeft <= 10 ? "text-danger" : "text-content-muted"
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
                    className={`h-full ${secondsLeft <= 10 ? "bg-danger" : "bg-accent"}`}
                  />
                </View>
              </View>
            )}

            {/* Spannungsanzeige (v3) — ohne geheime Rohzahlen */}
            {isGraph && gPub?.tension && !isFinale && (
              <StickerSurface tone="surface" radius="sticker" shadow={2} className="p-3 mb-3">
                <View className="flex-row gap-3">
                  <TensionMeter label="Panik" stage={gPub.tension.panik} tone="danger" />
                  <TensionMeter label="Misstrauen" stage={gPub.tension.misstrauen} tone="warning" />
                  <TensionMeter label="Beweislage" stage={gPub.tension.hinweise} tone="success" />
                </View>
              </StickerSurface>
            )}

            {/* Team-HP (nur v2) */}
            {!isGraph && healthPoints !== undefined && (
              <StickerSurface tone="surface" radius="sticker" shadow={2} className="p-3 mb-3">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center">
                    <Ionicons name="heart" size={16} color={c.danger} />
                    <Text className="text-content font-body-bold text-xs ml-1.5">Team-HP</Text>
                  </View>
                  <View className="flex-1 mx-3 h-2.5 bg-bg rounded-full overflow-hidden">
                    <View
                      style={{ width: `${Math.max(0, Math.min(100, healthPoints))}%` }}
                      className={`h-full ${healthPoints > 40 ? "bg-success" : "bg-danger"}`}
                    />
                  </View>
                  <Text className="text-content font-display-bold text-xs">{healthPoints}%</Text>
                </View>
              </StickerSurface>
            )}

            <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
              {/* ── FINALE / AUFLÖSUNG ─────────────────────────────────────── */}
              {isFinale && finale ? (
                <View className="pb-8 gap-4">
                  {/* Sieger-Karte */}
                  <StickerSurface tone="sun" radius="sheet" className="p-5 items-center">
                    <View
                      className="w-14 h-14 rounded-full items-center justify-center mb-3"
                      style={{
                        backgroundColor: c.surface,
                        borderWidth: 2,
                        borderColor: c.ink,
                      }}
                    >
                      <Ionicons name="trophy" size={28} color={c.accent} />
                    </View>
                    <Badge label={finale.winnerTeam} tone="accent" />
                    <Text
                      className="font-display-bold text-2xl text-center mt-2 mb-1.5"
                      style={{ color: c.onSticker }}
                    >
                      {finale.title}
                    </Text>
                    {finale.endingReason ? (
                      <Text
                        className="font-body-semibold text-sm text-center mb-2"
                        style={{ color: c.onSticker }}
                      >
                        {finale.endingReason}
                      </Text>
                    ) : null}
                    <Text
                      className="font-body text-sm text-center leading-6"
                      style={{ color: c.onSticker }}
                    >
                      {finale.summary}
                    </Text>
                  </StickerSurface>

                  {/* XP-Claim */}
                  {claimedPoints !== null && (
                    <StickerSurface tone="mint" radius="sticker" shadow={2} className="p-3.5 items-center">
                      <View className="flex-row items-center">
                        <Ionicons name="star" size={18} color={c.onSticker} />
                        <Text
                          className="font-display text-base ml-2"
                          style={{ color: c.onSticker }}
                        >
                          {claimedPoints > 0
                            ? `+${claimedPoints} XP für dein Profil`
                            : "Tageslimit für Spiel-XP erreicht"}
                        </Text>
                      </View>
                      {claimReason === "daily_cap" || claimReason === "daily_cap_partial" ? (
                        <Text
                          className="font-body text-xs text-center mt-1"
                          style={{ color: c.onSticker }}
                        >
                          Maximal 300 Spiel-XP pro Tag — morgen geht es weiter!
                        </Text>
                      ) : null}
                    </StickerSurface>
                  )}

                  {/* Wahre Fallvariante (v3) */}
                  {finale.caseTruth && (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <SectionHeader title="Die wahre Fallvariante" />
                      {finale.caseTruth.variantTitle ? (
                        <Text className="text-accent-ink font-display-bold text-lg mb-1">
                          {finale.caseTruth.variantTitle}
                        </Text>
                      ) : null}
                      {finale.caseTruth.variantSummary ? (
                        <Text className="text-content font-body text-sm leading-6 mb-3">
                          {finale.caseTruth.variantSummary}
                        </Text>
                      ) : null}
                      {finale.caseTruth.killerTraits ? (
                        <View className="flex-row flex-wrap gap-2">
                          {Object.entries(finale.caseTruth.killerTraits).map(([k, v]) => (
                            <Badge key={k} label={`Täter-Spur: ${v}`} tone="pink" icon="key" />
                          ))}
                        </View>
                      ) : null}
                    </StickerSurface>
                  )}

                  {/* Top 3 folgenreichste Entscheidungen (v3) */}
                  {finale.keyDecisions && finale.keyDecisions.length > 0 && (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <SectionHeader title="Die 3 folgenreichsten Entscheidungen" />
                      {finale.keyDecisions.map((dec, idx) => (
                        <ListRow
                          key={`${dec.round}_${idx}`}
                          title={`Runde ${dec.round}: ${dec.nodeTitle}`}
                          subtitle={dec.text}
                          icon="git-branch"
                          iconBg={c.stickerSky}
                          iconColor={c.onSticker}
                          isLast={idx === finale.keyDecisions!.length - 1}
                        />
                      ))}
                    </StickerSurface>
                  )}

                  {/* Wer wer war & persönliche Ziele (v3) */}
                  {finale.roleReveals && finale.roleReveals.length > 0 && (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <SectionHeader title="Wer wer war" />
                      {finale.roleReveals.map((rev, idx) => {
                        const team = allegianceLabel(rev.allegiance);
                        return (
                          <View
                            key={rev.playerId}
                            className={`py-3 ${
                              idx < finale.roleReveals!.length - 1 ? "border-b border-line" : ""
                            }`}
                          >
                            <View className="flex-row items-center justify-between gap-2 mb-1">
                              <Text className="text-content font-display text-base">
                                {rev.playerName} — {rev.role || "Gast"}
                              </Text>
                              <Badge label={team.label} tone={team.tone} />
                            </View>
                            {rev.traits ? (
                              <Text className="text-content-muted font-body text-xs mb-1">
                                {formatTraits(rev.traits)}
                              </Text>
                            ) : null}
                            {rev.personalGoalLabel ? (
                              <View className="flex-row items-center justify-between gap-2 mt-1">
                                <Text className="text-content-muted font-body text-xs flex-1">
                                  Ziel: {rev.personalGoalLabel}
                                </Text>
                                <Badge
                                  label={rev.personalGoalMet ? "Erreicht" : "Verfehlt"}
                                  tone={rev.personalGoalMet ? "mint" : "neutral"}
                                />
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </StickerSurface>
                  )}

                  {/* Freiwillige Einsatz-Runde (Apple 1.4.3) */}
                  {finale.drinkPenalties && finale.drinkPenalties.length > 0 && (
                    <StickerSurface tone="surfaceAlt" radius="sheet" className="p-4">
                      <SectionHeader title="Abschluss-Runde" />
                      <Text className="text-content-muted font-body text-xs -mt-1.5 mb-2">
                        Wasser zählt genauso — wer aussetzen will, setzt aus.
                      </Text>
                      {finale.drinkPenalties.map((penalty, idx) => (
                        <ListRow
                          key={idx}
                          title={penalty.playerName}
                          subtitle={penalty.reason}
                          isLast={idx === finale.drinkPenalties.length - 1}
                          right={
                            <Badge
                              label={`${penalty.sips}× Schluck / Wasser`}
                              tone="sun"
                            />
                          }
                        />
                      ))}
                    </StickerSurface>
                  )}
                </View>
              ) : isGraph && gPub ? (
                /* ── V3 ERZÄHLGRAPH-RUNDE ──────────────────────────────────── */
                <View className="pb-6 gap-4">
                  {/* Rückbezug-Banner („Weil ihr in Runde X …“) */}
                  {(isRevealPhase
                    ? gPub.resolution?.callbackHint
                    : gPub.previousCallbackHint) ? (
                    <StickerSurface tone="sun" radius="sticker" shadow={2} className="p-3.5">
                      <View className="flex-row items-start">
                        <Ionicons
                          name="git-branch"
                          size={18}
                          color={c.onSticker}
                          style={{ marginTop: 2 }}
                        />
                        <View className="ml-2.5 flex-1">
                          <Text
                            className="font-display text-xs mb-0.5"
                            style={{ color: c.onSticker }}
                          >
                            Folge einer früheren Entscheidung
                          </Text>
                          <Text
                            className="font-body-semibold text-sm leading-5"
                            style={{ color: c.onSticker }}
                          >
                            {isRevealPhase
                              ? gPub.resolution?.callbackHint
                              : gPub.previousCallbackHint}
                          </Text>
                        </View>
                      </View>
                    </StickerSurface>
                  ) : null}

                  {/* Öffentliche Erzählung oben */}
                  <StickerSurface tone="surface" radius="sheet" className="p-5">
                    <View className="flex-row items-center justify-between mb-2 gap-2">
                      <Badge label={`Akt ${gPub.act} · Runde ${gPub.round}`} tone="sky" />
                      {gPub.interaction.mode === "suspect_vote" ? (
                        <Badge label="Verdächtigung" tone="accent" icon="finger-print" />
                      ) : null}
                    </View>

                    <Text className="text-content font-display-bold text-2xl mb-2">
                      {gPub.title}
                    </Text>

                    {gPub.previousResolution && !isRevealPhase ? (
                      <View className="bg-surface-alt rounded-sticker p-3 mb-3 border border-line">
                        <Text className="text-content-muted font-body-semibold text-xs mb-1">
                          Zuletzt passiert:
                        </Text>
                        <Text className="text-content font-body text-sm leading-5">
                          {gPub.previousResolution}
                        </Text>
                      </View>
                    ) : null}

                    <Text className="text-content font-body text-base leading-6">
                      {gPub.publicNarrative}
                    </Text>
                  </StickerSurface>

                  {error ? (
                    <StickerSurface tone="pink" radius="sticker" shadow={2} className="p-3.5">
                      <View className="flex-row items-center">
                        <Ionicons name="alert-circle" size={18} color={c.onSticker} />
                        <Text
                          className="font-body-semibold text-sm ml-2 flex-1"
                          style={{ color: c.onSticker }}
                        >
                          {error}
                        </Text>
                      </View>
                    </StickerSurface>
                  ) : null}

                  {/* Auflösungs-Phase */}
                  {isRevealPhase && gPub.resolution ? (
                    <StickerSurface tone="surfaceAlt" radius="sheet" className="p-5">
                      <View className="flex-row items-center mb-2">
                        <Ionicons name="sparkles" size={18} color={c.accentInk} />
                        <Text className="text-accent-ink font-display-bold text-lg ml-2">
                          Ausgang der Runde
                        </Text>
                      </View>
                      <Text className="text-content font-body-medium text-base leading-6 mb-3">
                        {gPub.resolution.resolutionText}
                      </Text>
                      <Text className="text-content-muted font-body-semibold text-xs">
                        {gPub.resolution.submitted} von {room?.players?.length || 0} Stimmen
                        eingegangen
                        {gPub.resolution.suspectId
                          ? ` · Hauptverdacht: ${
                              room?.players?.find((p) => p.id === gPub.resolution?.suspectId)
                                ?.name || "Unbekannt"
                            }`
                          : ""}
                      </Text>
                    </StickerSurface>
                  ) : null}

                  {/* Privater Bereich — klar abgesetzt, nur für diesen Spieler */}
                  <StickerSurface tone="surfaceAlt" radius="sheet" className="p-4">
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => {
                        triggerHaptic("light");
                        setShowPrivateArea(!showPrivateArea);
                      }}
                      className="flex-row items-center justify-between"
                      style={{ minHeight: 44 }}
                    >
                      <View className="flex-row items-center flex-1 mr-2">
                        <Ionicons
                          name={showPrivateArea ? "lock-open" : "lock-closed"}
                          size={18}
                          color={c.accentInk}
                        />
                        <View className="ml-2.5 flex-1">
                          <Text className="text-content font-display text-base">
                            {showPrivateArea
                              ? `Privat: ${me?.role || "Deine Rolle"}`
                              : "Privatbereich ansehen (nur für dich)"}
                          </Text>
                          <Text className="text-content-muted font-body text-xs">
                            {showPrivateArea
                              ? "Tippen zum Verbergen"
                              : `${gPriv?.clues?.length || 0} Hinweise · ${
                                  gPriv?.insights?.length || 0
                                } Einblicke · ${gPriv?.jokersLeft ?? 0} Joker`}
                          </Text>
                        </View>
                      </View>
                      <Ionicons
                        name={showPrivateArea ? "chevron-up" : "chevron-down"}
                        size={18}
                        color={c.contentMuted}
                      />
                    </TouchableOpacity>

                    {showPrivateArea && (
                      <View className="mt-3 pt-3 border-t border-line gap-3">
                        <View className="flex-row flex-wrap items-center gap-2">
                          <Badge
                            label={allegianceLabel(me?.allegiance).label}
                            tone={allegianceLabel(me?.allegiance).tone}
                          />
                          <Badge
                            label={`${gPriv?.jokersLeft ?? 0} Joker übrig`}
                            tone="sun"
                            icon="shield-checkmark"
                          />
                        </View>

                        {gPriv?.myTraits ? (
                          <Text className="text-content-muted font-body-semibold text-xs">
                            Deine Bordkarte: {formatTraits(gPriv.myTraits)}
                          </Text>
                        ) : null}

                        {gPriv?.personalGoalLabel ? (
                          <View className="bg-surface rounded-sticker p-3 border border-line">
                            <Text className="text-accent-ink font-body-bold text-xs mb-0.5">
                              Dein geheimes Ziel
                            </Text>
                            <Text className="text-content font-body text-sm leading-5">
                              {gPriv.personalGoalLabel}
                            </Text>
                          </View>
                        ) : null}

                        {me?.secretPrompt ? (
                          <Text className="text-content font-body text-sm leading-5">
                            {me.secretPrompt}
                          </Text>
                        ) : null}

                        {gPriv?.insights && gPriv.insights.length > 0 ? (
                          <View className="gap-2">
                            <Text className="text-accent-ink font-body-bold text-xs">
                              Geheimer Einblick dieser Runde
                            </Text>
                            {gPriv.insights.map((ins, i) => (
                              <View
                                key={i}
                                className="bg-surface rounded-sticker p-3"
                                style={{ borderWidth: 1.5, borderColor: c.ink }}
                              >
                                <Text className="text-content font-body-medium text-sm leading-5">
                                  {ins.text}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : null}

                        <Button
                          label={`Notizbuch & Bordkarten öffnen (${gPriv?.clues?.length || 0} Hinweise)`}
                          variant="secondary"
                          size="md"
                          icon="book"
                          onPress={() => {
                            triggerHaptic("light");
                            setShowNotebook(true);
                          }}
                        />
                      </View>
                    )}
                  </StickerSurface>

                  {/* Trink-Hook (immer mit gleichwertiger Alternative, Apple 1.4.3) */}
                  {!isRevealPhase &&
                    gPub.drinkingHook &&
                    (gPub.drinkingHook.type !== "secret_pact" || gPriv?.hook?.isTarget) && (
                      <StickerSurface
                        tone={gPub.drinkingHook.type === "secret_pact" ? "pink" : "sky"}
                        radius="sheet"
                        className="p-4"
                      >
                        <View className="flex-row items-center justify-between mb-1.5 gap-2">
                          <Badge
                            label={
                              gPub.drinkingHook.type === "secret_pact"
                                ? "Geheimer Pakt (nur für euch zwei)"
                                : gPub.drinkingHook.type === "nerve_check"
                                  ? "Nervenprobe"
                                  : gPub.drinkingHook.type === "interrogation_bailout"
                                    ? "Verhör-Einsatz"
                                    : "Tisch-Aktion"
                            }
                            tone="neutral"
                          />
                          {gPriv?.hook?.confirmed ? (
                            <Badge label="Bestätigt" tone="mint" icon="checkmark-circle" />
                          ) : null}
                        </View>

                        <Text
                          className="font-body-medium text-sm leading-5 mb-3"
                          style={{ color: c.onSticker }}
                        >
                          {gPub.drinkingHook.type === "secret_pact" &&
                          gPriv?.hook?.privateInstruction
                            ? gPriv.hook.privateInstruction
                            : gPub.drinkingHook.publicInstruction}
                        </Text>

                        {gPriv?.hook?.isTarget && !gPriv?.hook?.confirmed ? (
                          gPub.drinkingHook.sips === 0 ? (
                            <Button
                              label={gPub.drinkingHook.alternativeLabel || "Bestätigen"}
                              variant="neutral"
                              size="md"
                              icon="checkmark-circle"
                              disabled={busy}
                              onPress={() => confirmGraphHook("alternative")}
                            />
                          ) : (
                            <View className="gap-2">
                              <Button
                                label={`${gPub.drinkingHook.sips} Schluck (Wasser zählt genauso)`}
                                variant="neutral"
                                size="md"
                                icon="water"
                                disabled={busy}
                                onPress={() => confirmGraphHook("sips")}
                              />
                              {gPub.drinkingHook.jokerAllowed && (gPriv?.jokersLeft || 0) > 0 ? (
                                <Button
                                  label={`Joker einsetzen (noch ${gPriv?.jokersLeft})`}
                                  variant="secondary"
                                  size="md"
                                  icon="shield-checkmark"
                                  disabled={busy}
                                  onPress={() => confirmGraphHook("joker")}
                                />
                              ) : null}
                              <Button
                                label={
                                  gPub.drinkingHook.alternativeLabel ||
                                  "Gleichwertige Alternative am Tisch"
                                }
                                variant="primary"
                                size="md"
                                icon="chatbubbles"
                                disabled={busy}
                                onPress={() => confirmGraphHook("alternative")}
                              />
                            </View>
                          )
                        ) : !gPriv?.hook?.isTarget ? (
                          <Text className="font-body text-xs" style={{ color: c.onSticker }}>
                            Betrifft in dieser Runde jemand anderen.
                          </Text>
                        ) : null}
                      </StickerSurface>
                    )}

                  {/* Kostenpflichtige Wahl: Einsatz wählen (immer 3 gleichwertige Wege) */}
                  {!isRevealPhase && pendingPaidChoice && (
                    <StickerSurface tone="sun" radius="sheet" className="p-4">
                      <Text
                        className="font-display-bold text-lg mb-1"
                        style={{ color: c.onSticker }}
                      >
                        Einsatz für diese Aktion
                      </Text>
                      <Text
                        className="font-body-medium text-sm mb-3"
                        style={{ color: c.onSticker }}
                      >
                        {pendingPaidChoice.label}
                      </Text>
                      <View className="gap-2">
                        <Button
                          label={`${pendingPaidChoice.requiresSipsOrJoker} Schluck (auch Wasser)`}
                          variant="neutral"
                          size="md"
                          icon="water"
                          disabled={busy}
                          onPress={() => submitGraphChoice(pendingPaidChoice, "sips")}
                        />
                        {(gPriv?.jokersLeft || 0) > 0 ? (
                          <Button
                            label={`Joker einsetzen (noch ${gPriv?.jokersLeft})`}
                            variant="secondary"
                            size="md"
                            icon="shield-checkmark"
                            disabled={busy}
                            onPress={() => submitGraphChoice(pendingPaidChoice, "joker")}
                          />
                        ) : null}
                        <Button
                          label={
                            pendingPaidChoice.alternativeLabel ||
                            "Gleichwertige Alternative am Tisch"
                          }
                          variant="primary"
                          size="md"
                          icon="chatbubbles"
                          disabled={busy}
                          onPress={() => submitGraphChoice(pendingPaidChoice, "alternative")}
                        />
                        <Button
                          label="Andere Option wählen"
                          variant="ghost"
                          size="md"
                          onPress={() => setPendingPaidChoice(null)}
                        />
                      </View>
                    </StickerSurface>
                  )}

                  {/* Interaktion: Entscheidungen oder Verdächtigung */}
                  {!isRevealPhase && !pendingPaidChoice && (
                    <StickerSurface tone="surface" radius="sheet" className="p-5">
                      <Text className="text-content font-display-bold text-lg mb-1">
                        {gPub.interaction.mode === "suspect_vote"
                          ? "Wen verdächtigst du?"
                          : "Wie entscheidet ihr?"}
                      </Text>
                      <Text className="text-content-muted font-body text-sm leading-5 mb-4">
                        {gPub.interaction.discussionPrompt}
                      </Text>

                      {gPriv?.myChoice ? (
                        <StickerSurface tone="mint" radius="sticker" shadow={0} className="p-3.5">
                          <View className="flex-row items-center">
                            <Ionicons name="checkmark-circle" size={20} color={c.onSticker} />
                            <Text
                              className="font-body-bold text-sm ml-2 flex-1"
                              style={{ color: c.onSticker }}
                            >
                              Deine Wahl ist gespeichert. {waitingLine}
                            </Text>
                          </View>
                        </StickerSurface>
                      ) : gPub.interaction.mode === "suspect_vote" ? (
                        <View className="gap-2.5">
                          {(room?.players || []).map((candidate) => {
                            const isSelected = selectedVoteTarget === candidate.id;
                            const traits = manifestByPlayer.get(candidate.id);
                            return (
                              <TouchableOpacity
                                key={candidate.id}
                                activeOpacity={0.82}
                                disabled={busy}
                                onPress={() => submitGraphVote(candidate.id)}
                                className="flex-row items-center justify-between p-3.5 rounded-sticker"
                                style={{
                                  minHeight: 56,
                                  backgroundColor: isSelected ? c.stickerSun : c.bg,
                                  borderWidth: 2,
                                  borderColor: c.ink,
                                }}
                              >
                                <View className="flex-row items-center flex-1 mr-2">
                                  <View
                                    className="w-9 h-9 rounded-full bg-surface items-center justify-center mr-3 overflow-hidden"
                                    style={{ borderWidth: 1.5, borderColor: c.ink }}
                                  >
                                    {candidate.avatar ? (
                                      <Image
                                        source={{ uri: candidate.avatar }}
                                        style={{ width: "100%", height: "100%" }}
                                        contentFit="cover"
                                      />
                                    ) : (
                                      <Ionicons name="person" size={16} color={c.contentMuted} />
                                    )}
                                  </View>
                                  <View className="flex-1">
                                    <Text
                                      className="font-body-bold text-base"
                                      style={{ color: isSelected ? c.onSticker : c.content }}
                                    >
                                      {candidate.name}
                                      {candidate.id === myPlayerId ? " (Du)" : ""}
                                    </Text>
                                    {traits ? (
                                      <Text
                                        className="font-body text-xs mt-0.5"
                                        style={{
                                          color: isSelected ? c.onSticker : c.contentMuted,
                                        }}
                                      >
                                        {formatTraits(traits)}
                                      </Text>
                                    ) : null}
                                  </View>
                                </View>
                                <Ionicons
                                  name={isSelected ? "checkmark-circle" : "chevron-forward"}
                                  size={20}
                                  color={isSelected ? c.onSticker : c.accentInk}
                                />
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ) : (
                        <View className="gap-2.5">
                          {gPub.interaction.choices.map((choice) => (
                            <TouchableOpacity
                              key={choice.id}
                              activeOpacity={0.82}
                              disabled={busy}
                              onPress={() => submitGraphChoice(choice)}
                              className="p-3.5 rounded-sticker bg-bg flex-row items-center justify-between"
                              style={{
                                minHeight: 52,
                                borderWidth: 2,
                                borderColor: c.ink,
                              }}
                            >
                              <View className="flex-1 mr-2">
                                <Text className="text-content font-body-semibold text-sm leading-5">
                                  {choice.label}
                                </Text>
                                {choice.requiresSipsOrJoker > 0 ? (
                                  <Text className="text-accent-ink font-body-semibold text-xs mt-1">
                                    Einsatz: {choice.requiresSipsOrJoker} Schluck, Joker oder
                                    Alternative
                                  </Text>
                                ) : null}
                              </View>
                              <Ionicons name="arrow-forward" size={18} color={c.accentInk} />
                            </TouchableOpacity>
                          ))}

                          {/* Geheime Rollen-Aktionen (nur für berechtigte Rolle sichtbar!) */}
                          {gPriv?.secretChoices && gPriv.secretChoices.length > 0 ? (
                            <View className="mt-2 pt-3 border-t border-line gap-2.5">
                              <Badge
                                label="Geheime Rollen-Aktion (zählt unauffällig mit)"
                                tone="pink"
                                icon="eye-off"
                              />
                              {gPriv.secretChoices.map((choice) => (
                                <TouchableOpacity
                                  key={choice.id}
                                  activeOpacity={0.82}
                                  disabled={busy}
                                  onPress={() => submitGraphChoice(choice)}
                                  className="p-3.5 rounded-sticker flex-row items-center justify-between"
                                  style={{
                                    minHeight: 52,
                                    backgroundColor: c.stickerPink,
                                    borderWidth: 2,
                                    borderColor: c.ink,
                                  }}
                                >
                                  <Text
                                    className="font-body-bold text-sm leading-5 flex-1 mr-2"
                                    style={{ color: c.onSticker }}
                                  >
                                    {choice.label}
                                  </Text>
                                  <Ionicons name="flash" size={18} color={c.onSticker} />
                                </TouchableOpacity>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      )}
                    </StickerSurface>
                  )}
                </View>
              ) : (
                /* ── V2 STORYLETS / KAPITEL (Abwärtskompatibilität) ────────── */
                <View className="pb-6 gap-4">
                  {chapter && (
                    <StickerSurface tone="surface" radius="sheet" className="p-5">
                      <View className="flex-row items-center justify-between mb-2">
                        <Badge label={`Akt ${chapter.act}`} tone="sky" />
                      </View>
                      <Text className="text-content font-display-bold text-xl mb-2">
                        {chapter.title}
                      </Text>
                      <Text className="text-content font-body text-base leading-6 mb-2">
                        {chapter.text}
                      </Text>
                      {chapter.atmosphereHint ? (
                        <Text className="text-content-muted font-body text-xs italic">
                          „{chapter.atmosphereHint}“
                        </Text>
                      ) : null}
                    </StickerSurface>
                  )}

                  {me?.role && (
                    <StickerSurface tone="surfaceAlt" radius="sheet" className="p-4">
                      <TouchableOpacity
                        onPress={() => {
                          triggerHaptic("light");
                          setShowPrivateArea(!showPrivateArea);
                        }}
                        className="flex-row items-center justify-between"
                        style={{ minHeight: 44 }}
                      >
                        <Text className="text-content font-display text-base">
                          {showPrivateArea ? `Rolle: ${me.role}` : "Geheime Rolle ansehen"}
                        </Text>
                        <Ionicons
                          name={showPrivateArea ? "chevron-up" : "chevron-down"}
                          size={18}
                          color={c.contentMuted}
                        />
                      </TouchableOpacity>
                      {showPrivateArea && (
                        <View className="mt-2 pt-2 border-t border-line gap-2">
                          {me.secretPrompt ? (
                            <Text className="text-content font-body text-sm leading-5">
                              {me.secretPrompt}
                            </Text>
                          ) : null}
                          {me.observation ? (
                            <Text className="text-accent-ink font-body-semibold text-sm leading-5">
                              Beobachtung: {me.observation}
                            </Text>
                          ) : null}
                        </View>
                      )}
                    </StickerSurface>
                  )}

                  {myV2Choice ? (
                    <StickerSurface tone="mint" radius="sticker" shadow={0} className="p-3.5">
                      <Text className="font-body-semibold text-sm" style={{ color: c.onSticker }}>
                        {myV2Choice.outcomeText}
                      </Text>
                    </StickerSurface>
                  ) : null}

                  {pendingV2Choice ? (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <Text className="text-content font-display text-lg mb-2">Wen trifft es?</Text>
                      <View className="gap-2">
                        {others.map((p) => (
                          <Button
                            key={p.id}
                            label={p.name}
                            variant="neutral"
                            size="md"
                            iconRight="arrow-forward"
                            disabled={busy}
                            onPress={() => chooseV2Option(pendingV2Choice, p.id)}
                          />
                        ))}
                        <Button
                          label="Zurück"
                          variant="ghost"
                          size="md"
                          onPress={() => setPendingV2Choice(null)}
                        />
                      </View>
                    </StickerSurface>
                  ) : null}

                  {isRevealPhase && reveals ? (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <SectionHeader title="So hat die Runde entschieden" />
                      {reveals.map((r, idx) => (
                        <ListRow
                          key={r.playerId}
                          title={`${r.playerName}${r.targetName ? ` → ${r.targetName}` : ""}`}
                          subtitle={r.outcomeText || "Keine Auswahl getroffen."}
                          isLast={idx === reveals.length - 1}
                        />
                      ))}
                    </StickerSurface>
                  ) : null}

                  {isDiscussionPhase && chapter?.discussion ? (
                    <StickerSurface tone="sun" radius="sheet" className="p-4">
                      <Text className="font-display text-lg mb-1" style={{ color: c.onSticker }}>
                        Redezeit
                      </Text>
                      <Text className="font-body text-sm leading-5" style={{ color: c.onSticker }}>
                        {chapter.discussion.prompt}
                      </Text>
                    </StickerSurface>
                  ) : null}

                  {canActV2 && chapter?.prompt && !myV2Choice && !pendingV2Choice ? (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <Text className="text-content font-display text-lg mb-1">
                        {chapter.prompt.title}
                      </Text>
                      <Text className="text-content-muted font-body text-sm mb-3">
                        {chapter.prompt.description}
                      </Text>
                      <View className="gap-2">
                        {chapter.prompt.choices.map((ch) => (
                          <Button
                            key={ch.id}
                            label={ch.label}
                            variant="neutral"
                            size="md"
                            disabled={busy}
                            onPress={() => chooseV2Option(ch)}
                          />
                        ))}
                      </View>
                    </StickerSurface>
                  ) : null}

                  {isVotePhase && chapter?.voting ? (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <Text className="text-content font-display text-lg mb-2">
                        {chapter.voting.prompt}
                      </Text>
                      <View className="gap-2">
                        {others.map((cand) => (
                          <Button
                            key={cand.id}
                            label={cand.name}
                            variant={selectedVoteTarget === cand.id ? "primary" : "neutral"}
                            size="md"
                            onPress={() => submitGraphVote(cand.id)}
                          />
                        ))}
                      </View>
                    </StickerSurface>
                  ) : null}
                </View>
              )}
            </ScrollView>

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
                  label={isHost ? "Spiel beenden" : "Zurück zur Übersicht"}
                  variant="primary"
                  size="lg"
                  icon="checkmark-done"
                  onPress={handleExit}
                />
              ) : (
                <View className="items-center gap-2.5">
                  <Text className="text-content-muted font-body-semibold text-xs text-center">
                    {waitingLine}
                  </Text>
                  {isHost && (
                    <Button
                      label={isRevealPhase ? "Weiter zur nächsten Runde" : "Phase überspringen"}
                      variant={isRevealPhase ? "secondary" : "neutral"}
                      size="md"
                      icon="play-skip-forward"
                      fullWidth={false}
                      loading={busy}
                      onPress={handleNext}
                    />
                  )}
                </View>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Nachgelagertes Modal fuer RN-Web-Stacking (Falle 3.5) */}
      {isGraph && gPub && gPriv ? (
        <StoryNotebookModal
          visible={visible && showNotebook}
          onClose={() => setShowNotebook(false)}
          clues={gPriv.clues || []}
          manifest={gPub.manifest || []}
          manifestTraits={gPub.manifestTraits || []}
          others={others}
          myPlayerId={myPlayerId}
          sharedThisRound={gPriv.sharedThisRound || null}
          busy={busy}
          onShareClue={handleShareClue}
        />
      ) : null}
    </>
  );
}
