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
  const [notebookInitialTab, setNotebookInitialTab] = useState<"clues" | "secondary">("clues");
  const [selectedVoteTarget, setSelectedVoteTarget] = useState<string | null>(null);
  const [spendInfluence, setSpendInfluence] = useState<number>(0);
  const [pendingPaidChoice, setPendingPaidChoice] = useState<GraphChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roomClosed, setRoomClosed] = useState(false);
  const [claimedPoints, setClaimedPoints] = useState<number | null>(null);
  const [claimReason, setClaimReason] = useState<string | null>(null);
  const claimAttempted = useRef(false);

  const openNotebook = (tab: "clues" | "secondary" = "clues") => {
    triggerHaptic("light");
    setNotebookInitialTab(tab);
    setShowNotebook(true);
  };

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
  const gPub = room?.gameState?.graphPublic || null;
  const gPriv = room?.gameState?.graphPrivate || null;

  const isFinale = room?.status === "finale";
  const isChapterBreak = room?.status === "chapter_break";
  const chapterBreak = room?.campaign?.chapterBreak || null;
  const campaignInfo = room?.campaign || null;
  const finale = room?.gameState?.finale || null;
  const phase: PhaseInfo | null = room?.gameState?.phase || null;
  const [copiedCampaignCode, setCopiedCampaignCode] = useState(false);

  const msLeft = phase ? Math.max(0, phase.deadlineAt - (now + serverOffset.current)) : 0;
  const secondsLeft = Math.ceil(msLeft / 1000);
  const phaseProgress = phase ? Math.max(0, Math.min(1, msLeft / (phase.seconds * 1000))) : 0;
  const isDiscussPhase = phase?.kind === "discuss";
  const isRevealPhase = phase?.kind === "reveal";
  const isVotePhase = phase?.kind === "vote";

  const storyMode = gPub?.mode || "deduction";
  const isCouncilVote = gPub?.interaction?.mode === "council_vote";
  const isRoomSplit = gPub?.interaction?.mode === "room_split";
  const isPlayerVote =
    gPub?.interaction?.mode === "suspect_vote" ||
    (isCouncilVote && gPub?.interaction?.voteTarget === "player");

  const myInfluence = gPriv?.myInfluence ?? 3;
  const maxInfluenceSpend = isCouncilVote
    ? Math.min(gPub?.interaction?.maxInfluenceSpend ?? 2, myInfluence)
    : 0;
  const effectiveSpend = Math.min(spendInfluence, maxInfluenceSpend);

  const myPacts = gPriv?.pacts || [];
  const activePacts = myPacts.filter((p) => p.status === "active");
  const pendingIncomingPacts = myPacts.filter(
    (p) => p.status === "pending" && p.direction === "incoming"
  );
  const hasActiveAlliance = activePacts.some((p) => p.type === "alliance");
  const recentPactAlerts = (gPriv?.pactAlerts || []).filter(
    (a) => gPub && a.round >= gPub.round - 1
  );
  const influenceTierByPlayer = new Map(
    (gPub?.influenceTiers || []).map((t) => [t.playerId, t])
  );
  const myRoomDef =
    gPub?.roomMap?.rooms?.find((r) => r.id === gPriv?.myRoomId) || null;
  const trappedNames = (gPub?.roomMap?.playerLocations || [])
    .filter((loc) => loc.trapped)
    .map((loc) => loc.playerName);

  // Bei Rundenwechsel lokale Auswahlen sauber zuruecksetzen
  const roundKey = `${gPub?.round ?? 0}_${gPub?.id ?? ""}`;
  useEffect(() => {
    setSelectedVoteTarget(null);
    setPendingPaidChoice(null);
    setSpendInfluence(0);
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
      const payload: Record<string, any> = {
        choiceId: choice.id,
        payWith,
      };
      if (isCouncilVote && effectiveSpend > 0) {
        payload.spendInfluence = effectiveSpend;
      }
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "choice", payload);
      if (res?.room) setRoom(res.room);
      setPendingPaidChoice(null);
      setSpendInfluence(0);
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
      const payload: Record<string, any> = { targetPlayerId };
      if (isCouncilVote && effectiveSpend > 0) {
        payload.spendInfluence = effectiveSpend;
      }
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "vote", payload);
      if (res?.room) setRoom(res.room);
      setSpendInfluence(0);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Stimme konnte nicht gesendet werden.");
    } finally {
      setBusy(false);
    }
  };

  const handleOfferPact = async (targetPlayerId: string, pactType: "vote_pact" | "alliance") => {
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "offer_pact", {
        targetPlayerId,
        type: pactType,
      });
      if (res?.room) setRoom(res.room);
      const targetName =
        room?.players?.find((p) => p.id === targetPlayerId)?.name || "das andere Haus";
      const label = pactType === "alliance" ? "Thron-Bündnis" : "Stimm-Pakt";
      notify("Pakt angeboten", `Dein geheimes ${label}-Angebot liegt jetzt bei ${targetName}.`);
    } catch (err: any) {
      notify(
        "Pakt nicht gesendet",
        err?.response?.data?.error || err?.message || "Angebot konnte nicht gesendet werden."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRespondPact = async (pactId: string, accept: boolean) => {
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "respond_pact", {
        pactId,
        accept,
      });
      if (res?.room) setRoom(res.room);
      notify(
        accept ? "Pakt besiegelt" : "Angebot abgelehnt",
        accept
          ? "Euer geheimer Pakt ist jetzt aktiv — nur ihr zwei kennt ihn."
          : "Du hast das Pakt-Angebot still abgelehnt."
      );
    } catch (err: any) {
      notify(
        "Aktion fehlgeschlagen",
        err?.response?.data?.error || err?.message || "Antwort kam nicht durch."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCancelPact = async (pactId: string) => {
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      const res = await apiService.submitGameRoomAction(roomCode, myPlayerToken, "cancel_pact", {
        pactId,
      });
      if (res?.room) setRoom(res.room);
      notify("Bündnis offen gekündigt", "Dein Partner wurde informiert — es zählt nicht als Verrat.");
    } catch (err: any) {
      notify(
        "Kündigung fehlgeschlagen",
        err?.response?.data?.error || err?.message || "Konnte nicht gekündigt werden."
      );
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

  const handleContinueCampaign = async () => {
    if (!isHost || busy) return;
    setBusy(true);
    setError(null);
    triggerHaptic("heavy");
    try {
      const res = await apiService.submitGameRoomAction(
        roomCode,
        myPlayerToken,
        "continue_campaign",
        {}
      );
      if (res?.room) {
        setRoom(res.room);
        setShowPrivateArea(false);
        setSelectedVoteTarget(null);
        setPendingPaidChoice(null);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || "Kapitel konnte nicht gestartet werden.");
    } finally {
      setBusy(false);
    }
  };

  const handlePauseCampaign = async () => {
    if (!isHost || busy) return;
    const savedCode = chapterBreak?.campaignId || campaignInfo?.campaignId || "";
    setBusy(true);
    setError(null);
    triggerHaptic("medium");
    try {
      const res = await apiService.submitGameRoomAction(
        roomCode,
        myPlayerToken,
        "pause_campaign",
        {}
      );
      const codeToShow = res?.campaignId || savedCode;
      setRoomClosed(true);
      notify(
        "Kampagne gespeichert",
        `Euer Spielstand ist sicher gespeichert. Mit dem Kampagnen-Code ${codeToShow} könnt ihr jederzeit in Kapitel ${chapterBreak?.nextChapter || 2} weiterspielen!`
      );
      onExit();
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || "Kampagne konnte nicht pausiert werden.");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCampaignCode = async (code: string) => {
    triggerHaptic("light");
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        setCopiedCampaignCode(true);
        setTimeout(() => setCopiedCampaignCode(false), 2000);
      } else {
        notify("Kampagnen-Code", `Notiere dir diesen Code zum Fortsetzen: ${code}`);
      }
    } catch {
      notify("Kampagnen-Code", `Notiere dir diesen Code zum Fortsetzen: ${code}`);
    }
  };

  const others = (room?.players || []).filter((p) => p.id !== myPlayerId);
  const waitingNames: string[] = gPub?.waitingNames || [];

  const waitingLine = isRevealPhase
    ? "Gleich geht es weiter in die nächste Runde …"
    : waitingNames.length === 0
      ? "Alle haben abgestimmt!"
      : `Wartet auf: ${waitingNames.join(", ")}`;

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
    if (a === "house") return { label: "Hohes Haus", tone: "sun" as const };
    if (a === "team") return { label: "Expedition", tone: "mint" as const };
    return { label: meta.townLabel, tone: "mint" as const };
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
                  {campaignInfo?.campaignMode
                    ? ` · Kapitel ${campaignInfo.chapterNumber}/${campaignInfo.totalChapters}`
                    : ""}
                  {gPub && !isChapterBreak ? ` · Runde ${gPub.round}/${gPub.totalRounds}` : ""}
                  {storyMode === "escape" && gPub?.clockTime && !isChapterBreak
                    ? ` · ${gPub.clockTime}`
                    : ""}
                </Text>
              </View>

              <View className="flex-row items-center gap-2">
                {gPub && !isFinale && storyMode === "intrigue" ? (
                  <TouchableOpacity
                    onPress={() => openNotebook("secondary")}
                    accessibilityRole="button"
                    accessibilityLabel="Geheim-Pakte öffnen"
                    className="flex-row items-center px-3 rounded-sticker"
                    style={{
                      minHeight: 44,
                      backgroundColor:
                        pendingIncomingPacts.length > 0
                          ? c.stickerPink
                          : gPub.pactRoundOpen
                            ? c.stickerSun
                            : c.surface,
                      borderWidth: 2,
                      borderColor: c.ink,
                    }}
                  >
                    <Ionicons
                      name="ribbon"
                      size={16}
                      color={
                        pendingIncomingPacts.length > 0 || gPub.pactRoundOpen
                          ? c.onSticker
                          : c.content
                      }
                    />
                    <Text
                      className="font-body-bold text-xs ml-1"
                      style={{
                        color:
                          pendingIncomingPacts.length > 0 || gPub.pactRoundOpen
                            ? c.onSticker
                            : c.content,
                      }}
                    >
                      Pakte
                      {pendingIncomingPacts.length > 0 ? ` (${pendingIncomingPacts.length})` : ""}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {gPub && !isFinale && storyMode === "escape" ? (
                  <TouchableOpacity
                    onPress={() => openNotebook("secondary")}
                    accessibilityRole="button"
                    accessibilityLabel="Raumkarte öffnen"
                    className="flex-row items-center px-3 rounded-sticker"
                    style={{
                      minHeight: 44,
                      backgroundColor: c.stickerSky,
                      borderWidth: 2,
                      borderColor: c.ink,
                    }}
                  >
                    <Ionicons name="map" size={16} color={c.onSticker} />
                    <Text className="font-body-bold text-xs ml-1" style={{ color: c.onSticker }}>
                      Karte
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {gPub && !isFinale ? (
                  <TouchableOpacity
                    onPress={() => openNotebook("clues")}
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
            {phase && !isFinale && !isChapterBreak && (
              <View className="mb-3">
                <View className="flex-row items-center justify-between mb-1.5">
                  <Text className="text-content font-body-semibold text-xs">
                    {gPub
                      ? `Akt ${gPub.act} · ${
                          isDiscussPhase
                            ? "Tisch-Diskussion"
                            : isRevealPhase
                              ? "Auflösung"
                              : gPub.interaction.mode === "suspect_vote"
                                ? "Verdächtigung"
                                : isCouncilVote
                                  ? gPub.interaction.voteTarget === "player"
                                    ? "Krönungs-Wahl"
                                    : "Ratsabstimmung"
                                  : isRoomSplit
                                    ? "Raum-Aufteilung"
                                    : "Entscheidung"
                        }`
                      : isDiscussPhase
                        ? "Tisch-Diskussion"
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

            {/* Modus-spezifisches Status-HUD (Express / Königshof / Haunted Manor) */}
            {gPub && !isFinale && !isChapterBreak && storyMode === "intrigue" ? (
              <StickerSurface tone="surface" radius="sticker" shadow={2} className="p-3 mb-3">
                <View className="flex-row gap-3 mb-2.5">
                  <TensionMeter
                    label="Reichsstabilität"
                    stage={gPub.tension.stabilitaet || gPub.tension.hinweise}
                    tone="success"
                  />
                  <TensionMeter
                    label="Hof-Unruhe"
                    stage={gPub.tension.unruhe || gPub.tension.panik}
                    tone="danger"
                  />
                </View>
                <View className="flex-row items-center justify-between pt-2 border-t border-line gap-2">
                  <View className="flex-row items-center gap-2 flex-wrap">
                    <Badge label={`Einfluss: ${myInfluence}`} tone="sun" icon="diamond" />
                    <Badge label={`${activePacts.length}/2 Pakte`} tone="sky" icon="ribbon" />
                  </View>
                  <TouchableOpacity
                    onPress={() => openNotebook("secondary")}
                    activeOpacity={0.8}
                    className="px-2.5 py-1 rounded-full"
                    style={{
                      backgroundColor: gPub.pactRoundOpen ? c.stickerMint : c.surfaceAlt,
                      borderWidth: 1.5,
                      borderColor: c.ink,
                    }}
                  >
                    <Text
                      className="font-body-bold text-xs"
                      style={{ color: gPub.pactRoundOpen ? c.onSticker : c.contentMuted }}
                    >
                      {gPub.pactRoundOpen
                        ? "Pakt-Runde offen →"
                        : `Pakt-Runden: ${(gPub.pactRounds || [2, 4, 7]).join(", ")}`}
                    </Text>
                  </TouchableOpacity>
                </View>
              </StickerSurface>
            ) : gPub && !isFinale && !isChapterBreak && storyMode === "escape" ? (
              <StickerSurface tone="surface" radius="sticker" shadow={2} className="p-3 mb-3">
                <View className="flex-row items-center justify-between mb-2 gap-2">
                  <View className="flex-row items-center gap-1.5">
                    <Ionicons name="time" size={16} color={c.accentInk} />
                    <Text className="text-content font-display text-sm">
                      {gPub.resources?.licht !== undefined
                        ? `${gPub.clockTime || "23:10 Uhr"} · bis Mitternacht`
                        : `${gPub.clockTime || "01:05 Uhr"} · Abfahrt 02:30 Uhr`}
                    </Text>
                  </View>
                  {trappedNames.length > 0 ? (
                    <Badge
                      label={`Eingeschlossen: ${trappedNames.join(", ")}`}
                      tone="pink"
                      icon="lock-closed"
                    />
                  ) : (
                    <Badge label="Alle frei" tone="mint" icon="checkmark-circle" />
                  )}
                </View>
                {gPub.resources?.licht !== undefined ? (
                  <View className="flex-row gap-3">
                    {/* Kerzenlicht (0–100) */}
                    <View className="flex-1">
                      <View className="flex-row items-center justify-between mb-1">
                        <Text className="text-content font-body-bold text-xs">Kerzenlicht</Text>
                        <Text className="text-content-muted font-body-bold text-xs">
                          {gPub.resources?.licht ?? 70} / 100
                        </Text>
                      </View>
                      <View
                        className="h-2.5 bg-surface-alt rounded-full overflow-hidden"
                        style={{ borderWidth: 1.5, borderColor: c.ink }}
                      >
                        <View
                          style={{
                            width: `${Math.max(0, Math.min(100, gPub.resources?.licht ?? 70))}%`,
                            backgroundColor:
                              (gPub.resources?.licht ?? 70) < 35
                                ? c.danger
                                : (gPub.resources?.licht ?? 70) < 60
                                  ? c.warning
                                  : c.success,
                          }}
                          className="h-full"
                        />
                      </View>
                    </View>
                    {/* Bann-Siegel (0–6) */}
                    <View className="flex-1">
                      <View className="flex-row items-center justify-between mb-1">
                        <Text className="text-content font-body-bold text-xs">Bann-Siegel</Text>
                        <Text className="text-content-muted font-body-bold text-xs">
                          {gPub.resources?.siegel ?? 0} / 6
                        </Text>
                      </View>
                      <View className="flex-row gap-1">
                        {[1, 2, 3, 4, 5, 6].map((idx) => (
                          <View
                            key={idx}
                            className="flex-1 h-2.5 rounded-full"
                            style={{
                              backgroundColor:
                                idx <= (gPub.resources?.siegel ?? 0) ? c.accent : c.line,
                              borderWidth: 1,
                              borderColor: c.ink,
                            }}
                          />
                        ))}
                      </View>
                    </View>
                  </View>
                ) : (
                  <View className="flex-row gap-3">
                    <View className="flex-1">
                      <View className="flex-row items-center justify-between mb-1">
                        <Text className="text-content font-body-bold text-xs">Panik im Depot</Text>
                        <Text className="text-content-muted font-body-bold text-xs">
                          {gPub.resources?.panik ?? 0} / 100
                        </Text>
                      </View>
                      <View
                        className="h-2.5 bg-surface-alt rounded-full overflow-hidden"
                        style={{ borderWidth: 1.5, borderColor: c.ink }}
                      >
                        <View
                          style={{
                            width: `${Math.max(0, Math.min(100, gPub.resources?.panik ?? 0))}%`,
                            backgroundColor:
                              (gPub.resources?.panik ?? 0) >= 65
                                ? c.danger
                                : (gPub.resources?.panik ?? 0) >= 40
                                  ? c.warning
                                  : c.success,
                          }}
                          className="h-full"
                        />
                      </View>
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-center justify-between mb-1">
                        <Text className="text-content font-body-bold text-xs">Depot-Spuren</Text>
                        <Text className="text-content-muted font-body-bold text-xs">
                          {gPub.resources?.hinweise ?? 0} / 10
                        </Text>
                      </View>
                      <View className="flex-row gap-1">
                        {[1, 2, 3, 4, 5, 6].map((idx) => (
                          <View
                            key={idx}
                            className="flex-1 h-2.5 rounded-full"
                            style={{
                              backgroundColor:
                                idx <= (gPub.resources?.hinweise ?? 0) ? c.accent : c.line,
                              borderWidth: 1,
                              borderColor: c.ink,
                            }}
                          />
                        ))}
                      </View>
                    </View>
                  </View>
                )}
              </StickerSurface>
            ) : gPub?.tension && !isFinale && !isChapterBreak ? (
              <StickerSurface tone="surface" radius="sticker" shadow={2} className="p-3 mb-3">
                <View className="flex-row gap-3">
                  <TensionMeter label="Panik" stage={gPub.tension.panik} tone="danger" />
                  <TensionMeter label="Misstrauen" stage={gPub.tension.misstrauen} tone="warning" />
                  <TensionMeter label="Beweislage" stage={gPub.tension.hinweise} tone="success" />
                </View>
              </StickerSurface>
            ) : null}

            <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
              {/* ── KAPITEL-PAUSE (KAMPAGNE) ───────────────────────────────── */}
              {isChapterBreak && chapterBreak ? (
                <View className="pb-8 gap-4">
                  {/* Kapitel-Abschluss */}
                  <StickerSurface tone="sun" radius="sheet" className="p-5 items-center">
                    <Badge
                      label={`Kapitel ${chapterBreak.completedChapter} von ${chapterBreak.totalChapters} abgeschlossen`}
                      tone="accent"
                      icon="bookmark"
                    />
                    <Text
                      className="font-display-bold text-2xl text-center mt-2.5 mb-1.5"
                      style={{ color: c.onSticker }}
                    >
                      {chapterBreak.ending.title}
                    </Text>
                    <Text
                      className="font-body-semibold text-xs text-center mb-2"
                      style={{ color: c.onSticker }}
                    >
                      {chapterBreak.ending.winnerTeam}
                    </Text>
                    <Text
                      className="font-body text-sm text-center leading-6"
                      style={{ color: c.onSticker }}
                    >
                      {chapterBreak.ending.summary}
                    </Text>
                  </StickerSurface>

                  {/* Was bisher geschah */}
                  <StickerSurface tone="surface" radius="sheet" className="p-4">
                    <SectionHeader title="Was bisher geschah" />
                    {(chapterBreak.recapLines || []).map((line, idx) => (
                      <Text
                        key={idx}
                        className="text-content font-body text-sm leading-6 mb-1.5"
                      >
                        • {line}
                      </Text>
                    ))}
                  </StickerSurface>

                  {/* Hydrations-Pause (Apple 1.4.3) */}
                  <StickerSurface tone="mint" radius="sticker" shadow={2} className="p-4">
                    <View className="flex-row items-start">
                      <Ionicons
                        name="water"
                        size={20}
                        color={c.onSticker}
                        style={{ marginTop: 2 }}
                      />
                      <View className="ml-2.5 flex-1">
                        <Text
                          className="font-display text-sm mb-0.5"
                          style={{ color: c.onSticker }}
                        >
                          Kurze Verschnaufpause
                        </Text>
                        <Text
                          className="font-body text-sm leading-5"
                          style={{ color: c.onSticker }}
                        >
                          {chapterBreak.hydrationHint}
                        </Text>
                      </View>
                    </View>
                  </StickerSurface>

                  {/* 6-stelliger Kampagnen-Code zum Fortsetzen */}
                  <StickerSurface tone="sky" radius="sheet" className="p-4 items-center">
                    <Text
                      className="font-body-bold text-xs uppercase tracking-wider mb-1.5"
                      style={{ color: c.onSticker }}
                    >
                      Euer Kampagnen-Code (30 Tage gespeichert)
                    </Text>
                    <View
                      className="px-5 py-2.5 rounded-sticker mb-2.5"
                      style={{
                        backgroundColor: c.surface,
                        borderWidth: 2,
                        borderColor: c.ink,
                      }}
                    >
                      <Text className="text-content font-display-bold text-2xl tracking-widest">
                        {chapterBreak.campaignId}
                      </Text>
                    </View>
                    <Button
                      label={copiedCampaignCode ? "Kampagnen-Code kopiert" : "Code kopieren"}
                      variant="neutral"
                      size="md"
                      icon={copiedCampaignCode ? "checkmark-circle" : "copy"}
                      fullWidth={false}
                      onPress={() => handleCopyCampaignCode(chapterBreak.campaignId)}
                    />
                  </StickerSurface>

                  {/* Zwischenstand */}
                  <StickerSurface tone="surface" radius="sheet" className="p-4">
                    <SectionHeader title="Zwischenstand" />
                    {[...(room?.players || [])]
                      .sort((a, b) => (b.points || 0) - (a.points || 0))
                      .map((p, idx, arr) => (
                        <ListRow
                          key={p.id}
                          title={`${idx + 1}. ${p.name}${p.id === myPlayerId ? " (Du)" : ""}`}
                          subtitle="Punkte bleiben für das nächste Kapitel erhalten"
                          isLast={idx === arr.length - 1}
                          right={<Badge label={`${p.points || 0} Pkt.`} tone="sun" />}
                        />
                      ))}
                  </StickerSurface>

                  {error ? (
                    <StickerSurface tone="pink" radius="sticker" shadow={2} className="p-3.5">
                      <Text className="font-body-semibold text-sm" style={{ color: c.onSticker }}>
                        {error}
                      </Text>
                    </StickerSurface>
                  ) : null}
                </View>
              ) : isFinale && finale ? (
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
                    {finale.winnerNames && finale.winnerNames.length > 0 ? (
                      <Text
                        className="font-body-bold text-sm text-center mt-2"
                        style={{ color: c.onSticker }}
                      >
                        Sieger: {finale.winnerNames.join(" & ")}
                      </Text>
                    ) : null}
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

                  {/* Pakt- & Verrats-Chronik (Königshof) */}
                  {finale.pactChronicle && finale.pactChronicle.length > 0 && (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <SectionHeader title="Pakt- & Verrats-Chronik" />
                      {finale.pactChronicle.map((entry, idx) => {
                        const tone =
                          entry.status === "broken"
                            ? ("pink" as const)
                            : entry.status === "kept" || entry.status === "active"
                              ? ("mint" as const)
                              : ("neutral" as const);
                        const label =
                          entry.status === "broken"
                            ? `Gebrochen (${entry.brokenByName || "Verrat"})`
                            : entry.status === "kept" || entry.status === "active"
                              ? "Gehalten"
                              : "Offen gekündigt";
                        return (
                          <ListRow
                            key={entry.id}
                            title={`${entry.fromName} ↔ ${entry.toName}`}
                            subtitle={`${
                              entry.type === "alliance" ? "Thron-Bündnis" : "Stimm-Pakt"
                            } · Runde ${entry.offeredRound}${
                              entry.resolvedRound ? `–${entry.resolvedRound}` : ""
                            }`}
                            right={<Badge label={label} tone={tone} />}
                            isLast={idx === finale.pactChronicle!.length - 1}
                          />
                        );
                      })}
                    </StickerSurface>
                  )}

                  {/* Flucht-Bilanz (Haunted Manor) */}
                  {finale.escapeReport && (
                    <StickerSurface tone="surface" radius="sheet" className="p-4">
                      <SectionHeader title="Flucht-Bilanz" />
                      <View className="flex-row flex-wrap gap-2 mb-3">
                        <Badge
                          label={`Restlicht: ${finale.escapeReport.finalLight} / 100`}
                          tone={finale.escapeReport.finalLight >= 25 ? "mint" : "pink"}
                          icon="flame"
                        />
                        <Badge
                          label={`Bann-Siegel: ${finale.escapeReport.finalSeals} / 6`}
                          tone={finale.escapeReport.finalSeals >= 5 ? "mint" : "sun"}
                          icon="key"
                        />
                      </View>
                      <ListRow
                        title="Entkommen"
                        subtitle={
                          finale.escapeReport.escapedNames.length > 0
                            ? finale.escapeReport.escapedNames.join(", ")
                            : "Niemand hat es rechtzeitig hinaus geschafft"
                        }
                        icon="exit"
                        iconBg={c.stickerMint}
                        iconColor={c.onSticker}
                      />
                      <ListRow
                        title="In der Villa geblieben"
                        subtitle={
                          finale.escapeReport.trappedNames.length > 0
                            ? finale.escapeReport.trappedNames.join(", ")
                            : "Niemand — alle wurden gerettet!"
                        }
                        icon="lock-closed"
                        iconBg={
                          finale.escapeReport.trappedNames.length > 0
                            ? c.stickerPink
                            : c.surfaceAlt
                        }
                        iconColor={c.onSticker}
                        isLast
                      />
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
                              <Text className="text-content font-display text-base flex-1">
                                {rev.playerName} — {rev.role || "Gast"}
                              </Text>
                              {typeof rev.influence === "number" ? (
                                <Badge label={`Einfluss: ${rev.influence}`} tone="sun" />
                              ) : typeof rev.escaped === "boolean" ? (
                                <Badge
                                  label={rev.escaped ? "Entkommen" : "Eingeschlossen"}
                                  tone={rev.escaped ? "mint" : "pink"}
                                />
                              ) : (
                                <Badge label={team.label} tone={team.tone} />
                              )}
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
              ) : gPub ? (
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

                  {/* Kontext-Banner: Eingehendes Pakt-Angebot (Königshof) */}
                  {!isRevealPhase &&
                    storyMode === "intrigue" &&
                    gPub.pactRoundOpen &&
                    pendingIncomingPacts.length > 0 && (
                      <StickerSurface tone="pink" radius="sticker" shadow={2} className="p-3.5">
                        <View className="flex-row items-center justify-between gap-3">
                          <View className="flex-1">
                            <Text
                              className="font-display text-sm mb-0.5"
                              style={{ color: c.onSticker }}
                            >
                              Geheimes Pakt-Angebot eingegangen!
                            </Text>
                            <Text className="font-body text-xs" style={{ color: c.onSticker }}>
                              {pendingIncomingPacts.length} offene Anfrage
                              {pendingIncomingPacts.length > 1 ? "n" : ""} im Hof-Dossier.
                            </Text>
                          </View>
                          <Button
                            label="Ansehen"
                            variant="neutral"
                            size="md"
                            fullWidth={false}
                            onPress={() => openNotebook("secondary")}
                          />
                        </View>
                      </StickerSurface>
                    )}

                  {/* Kontext-Banner: Eingeschlossen-Status (Haunted Manor) */}
                  {storyMode === "escape" && gPriv?.isTrapped && (
                    <StickerSurface tone="pink" radius="sticker" shadow={2} className="p-3.5">
                      <View className="flex-row items-start">
                        <Ionicons
                          name="lock-closed"
                          size={18}
                          color={c.onSticker}
                          style={{ marginTop: 2 }}
                        />
                        <View className="ml-2.5 flex-1">
                          <Text
                            className="font-display text-sm mb-0.5"
                            style={{ color: c.onSticker }}
                          >
                            Du bist eingeschlossen — aber noch voll im Spiel!
                          </Text>
                          <Text
                            className="font-body text-xs leading-5"
                            style={{ color: c.onSticker }}
                          >
                            Du stimmst weiter mit ab, siehst exklusive Wand-Hinweise im
                            Privatbereich und kannst dir in der Ausbruchs-Runde selbst helfen.
                          </Text>
                        </View>
                      </View>
                    </StickerSurface>
                  )}

                  {/* Öffentliche Erzählung oben */}
                  <StickerSurface tone="surface" radius="sheet" className="p-5">
                    <View className="flex-row items-center justify-between mb-2 gap-2">
                      <Badge label={`Akt ${gPub.act} · Runde ${gPub.round}`} tone="sky" />
                      {gPub.interaction.mode === "suspect_vote" ? (
                        <Badge label="Verdächtigung" tone="accent" icon="finger-print" />
                      ) : isCouncilVote ? (
                        <Badge
                          label={
                            gPub.interaction.voteTarget === "player"
                              ? "Krönungs-Wahl"
                              : "Ratsabstimmung"
                          }
                          tone="accent"
                          icon="ribbon"
                        />
                      ) : isRoomSplit ? (
                        <Badge label="Raum-Aufteilung" tone="mint" icon="map" />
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
                          ? ` · ${
                              storyMode === "intrigue" ? "Führendes Haus" : "Hauptverdacht"
                            }: ${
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
                              : storyMode === "intrigue"
                                ? `Einfluss ${myInfluence} · ${activePacts.length} Pakte · ${
                                    gPriv?.insights?.length || 0
                                  } Einblicke${
                                    recentPactAlerts.length > 0 ? " · Neue Pakt-Meldung!" : ""
                                  }`
                                : storyMode === "escape"
                                  ? `${myRoomDef ? myRoomDef.name : "Villa"} · ${
                                      gPriv?.clues?.length || 0
                                    } Funde · ${gPriv?.insights?.length || 0} Einblicke`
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
                          {storyMode === "intrigue" ? (
                            <Badge
                              label={`Einfluss: ${myInfluence} / 12`}
                              tone="sun"
                              icon="diamond"
                            />
                          ) : null}
                          {storyMode === "escape" && myRoomDef ? (
                            <Badge label={myRoomDef.name} tone="sky" icon="location" />
                          ) : null}
                          {storyMode === "escape" && gPriv?.isTrapped ? (
                            <Badge label="Eingeschlossen" tone="pink" icon="lock-closed" />
                          ) : null}
                          <Badge
                            label={`${gPriv?.jokersLeft ?? 0} Joker übrig`}
                            tone="sun"
                            icon="shield-checkmark"
                          />
                        </View>

                        {storyMode === "deduction" && gPriv?.myTraits ? (
                          <Text className="text-content-muted font-body-semibold text-xs">
                            Deine Bordkarte: {formatTraits(gPriv.myTraits)}
                          </Text>
                        ) : null}

                        {gPriv?.personalGoalLabel ? (
                          <View className="bg-surface rounded-sticker p-3 border border-line">
                            <Text className="text-accent-ink font-body-bold text-xs mb-0.5">
                              {storyMode === "intrigue"
                                ? "Geheimes Hausziel"
                                : storyMode === "escape"
                                  ? "Deine Expeditions-Aufgabe"
                                  : "Dein geheimes Ziel"}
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

                        {storyMode === "intrigue" && recentPactAlerts.length > 0 ? (
                          <View className="gap-2">
                            <Text className="text-accent-ink font-body-bold text-xs">
                              Aktuelle Pakt-Meldungen
                            </Text>
                            {recentPactAlerts.map((alert, idx) => (
                              <View
                                key={`${alert.round}_${idx}`}
                                className="rounded-sticker p-3"
                                style={{
                                  backgroundColor:
                                    alert.kind === "kept"
                                      ? c.stickerMint
                                      : alert.kind === "broken" || alert.kind === "broke"
                                        ? c.stickerPink
                                        : c.surface,
                                  borderWidth: 1.5,
                                  borderColor: c.ink,
                                }}
                              >
                                <Text
                                  className="font-body-semibold text-xs leading-5"
                                  style={{
                                    color:
                                      alert.kind === "kept" ||
                                      alert.kind === "broken" ||
                                      alert.kind === "broke"
                                        ? c.onSticker
                                        : c.content,
                                  }}
                                >
                                  R{alert.round}: {alert.text}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : null}

                        {gPriv?.insights && gPriv.insights.length > 0 ? (
                          <View className="gap-2">
                            <Text className="text-accent-ink font-body-bold text-xs">
                              {storyMode === "escape"
                                ? "Exklusive Beobachtungen aus deinem Raum"
                                : "Geheimer Einblick dieser Runde"}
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
                          label={
                            storyMode === "intrigue"
                              ? `Hof-Dossier & Pakte öffnen (${activePacts.length} aktiv)`
                              : storyMode === "escape"
                                ? `Logbuch & Raumkarte öffnen (${gPriv?.clues?.length || 0} ${
                                    (gPriv?.clues?.length || 0) === 1 ? "Fund" : "Funde"
                                  })`
                                : `Notizbuch & Bordkarten öffnen (${gPriv?.clues?.length || 0} ${
                                    (gPriv?.clues?.length || 0) === 1 ? "Hinweis" : "Hinweise"
                                  })`
                          }
                          variant="secondary"
                          size="md"
                          icon={
                            storyMode === "intrigue"
                              ? "ribbon"
                              : storyMode === "escape"
                                ? "map"
                                : "book"
                          }
                          onPress={() =>
                            openNotebook(storyMode === "intrigue" ? "secondary" : "clues")
                          }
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

                  {/* Sprechphase am Tisch (discuss): erst reden, dann abstimmen! */}
                  {isDiscussPhase && gPub.discuss ? (
                    <StickerSurface tone="sun" radius="sheet" className="p-5">
                      <View className="flex-row items-center justify-between mb-2 gap-2 flex-wrap">
                        <Badge
                          label={
                            gPub.discuss.kind === "interrogation_spotlight"
                              ? "Verhör-Spotlight"
                              : gPub.discuss.kind === "group_reconstruction"
                                ? "Gruppen-Rekonstruktion"
                                : "Tisch-Verhandlung"
                          }
                          tone="accent"
                          icon="chatbubbles"
                        />
                        <Badge label={`${secondsLeft} s Redezeit`} tone="neutral" icon="time" />
                      </View>
                      <Text
                        className="font-display-bold text-xl mb-1.5"
                        style={{ color: c.onSticker }}
                      >
                        {gPub.discuss.title}
                      </Text>
                      {gPub.discuss.spotlightNames.length > 0 ? (
                        <View className="flex-row flex-wrap items-center gap-1.5 mb-2.5">
                          <Text
                            className="font-body-bold text-xs"
                            style={{ color: c.onSticker }}
                          >
                            Im Spotlight:
                          </Text>
                          {gPub.discuss.spotlightNames.map((name, idx) => (
                            <Badge
                              key={`${name}_${idx}`}
                              label={name}
                              tone="pink"
                              icon="mic"
                            />
                          ))}
                        </View>
                      ) : null}
                      <Text
                        className="font-body-medium text-base leading-6 mb-3"
                        style={{ color: c.onSticker }}
                      >
                        {gPub.discuss.prompt}
                      </Text>

                      {/* Privates Fragment bei group_reconstruction (nur für diesen Spieler!) */}
                      {gPub.discuss.kind === "group_reconstruction" && gPriv?.discussFragment ? (
                        <View
                          className="rounded-sticker p-3.5 mb-3"
                          style={{
                            backgroundColor: c.surface,
                            borderWidth: 2,
                            borderColor: c.ink,
                          }}
                        >
                          <View className="flex-row items-center gap-1.5 mb-1">
                            <Ionicons name="lock-closed" size={14} color={c.accentInk} />
                            <Text className="text-accent-ink font-display text-xs">
                              Dein geheimes Puzzleteil (laut vorlesen!)
                            </Text>
                          </View>
                          <Text className="text-content font-body-semibold text-sm leading-5">
                            {gPriv.discussFragment}
                          </Text>
                        </View>
                      ) : null}

                      <Text
                        className="font-body text-xs leading-5"
                        style={{ color: c.onSticker }}
                      >
                        {isHost
                          ? "Sobald ihr am Tisch gesprochen habt, öffne unten mit „Jetzt abstimmen“ die geheime Wahl."
                          : "Sprecht zuerst laut am Tisch — sobald die Redezeit um ist oder der Host startet, öffnet sich die Wahl."}
                      </Text>
                    </StickerSurface>
                  ) : null}

                  {/* Interaktion: Entscheidungen, Ratsabstimmung, Raum-Aufteilung oder Verdächtigung */}
                  {!isDiscussPhase && !isRevealPhase && !pendingPaidChoice && (
                    <StickerSurface tone="surface" radius="sheet" className="p-5">
                      <Text className="text-content font-display-bold text-lg mb-1">
                        {gPub.interaction.mode === "suspect_vote"
                          ? "Wen verdächtigst du?"
                          : isCouncilVote && gPub.interaction.voteTarget === "player"
                            ? "Wen krönst du im Kronrat?"
                            : isCouncilVote
                              ? "Geheime Ratsabstimmung"
                              : isRoomSplit
                                ? "Teilt euch auf die Räume auf"
                                : "Wie entscheidet ihr?"}
                      </Text>
                      <Text className="text-content-muted font-body text-sm leading-5 mb-4">
                        {gPub.interaction.discussionPrompt}
                      </Text>

                      {/* Einfluss-Einsatz bei geheimer Ratsabstimmung (Königshof) */}
                      {isCouncilVote && !gPriv?.myChoice && (
                        <StickerSurface
                          tone="surfaceAlt"
                          radius="sticker"
                          shadow={0}
                          className="p-3 mb-4"
                        >
                          <View className="flex-row items-center justify-between mb-2 gap-2">
                            <Text className="text-content font-body-bold text-xs">
                              Einfluss für Zusatzstimmen einsetzen
                            </Text>
                            <Badge
                              label={`Stimmgewicht: ${1 + effectiveSpend}×`}
                              tone={effectiveSpend > 0 ? "accent" : "neutral"}
                            />
                          </View>
                          <View className="flex-row gap-2 mb-1.5">
                            {[0, 1, 2].map((cost) => {
                              const disabled = cost > maxInfluenceSpend || busy;
                              const active = effectiveSpend === cost;
                              return (
                                <TouchableOpacity
                                  key={cost}
                                  disabled={disabled}
                                  activeOpacity={0.8}
                                  onPress={() => {
                                    triggerHaptic("light");
                                    setSpendInfluence(cost);
                                  }}
                                  className="flex-1 py-2 rounded-sticker items-center justify-center"
                                  style={{
                                    minHeight: 44,
                                    opacity: disabled ? 0.4 : 1,
                                    backgroundColor: active ? c.stickerSun : c.surface,
                                    borderWidth: 2,
                                    borderColor: c.ink,
                                  }}
                                >
                                  <Text
                                    className="font-body-bold text-xs"
                                    style={{ color: active ? c.onSticker : c.content }}
                                  >
                                    {cost === 0 ? "0 (+0)" : `−${cost} (+${cost} St.)`}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                          <Text className="text-content-muted font-body text-xs">
                            Dein Einfluss: {myInfluence} / 12
                            {gPub.interaction.noSelfVote
                              ? " · In der Krönung darfst du nicht für dich selbst stimmen."
                              : " · Geheime Gewichtung zählt bei der Auszählung mit."}
                          </Text>
                        </StickerSurface>
                      )}

                      {gPriv?.myChoice ? (
                        <StickerSurface tone="mint" radius="sticker" shadow={0} className="p-3.5">
                          <View className="flex-row items-center">
                            <Ionicons name="checkmark-circle" size={20} color={c.onSticker} />
                            <Text
                              className="font-body-bold text-sm ml-2 flex-1"
                              style={{ color: c.onSticker }}
                            >
                              Deine Wahl ist gespeichert
                              {gPriv.myChoice.spendInfluence
                                ? ` (Stimmgewicht ${1 + gPriv.myChoice.spendInfluence}×)`
                                : ""}
                              . {waitingLine}
                            </Text>
                          </View>
                        </StickerSurface>
                      ) : isPlayerVote ? (
                        <View className="gap-2.5">
                          {(room?.players || []).map((candidate) => {
                            const isSelected = selectedVoteTarget === candidate.id;
                            const isSelfBlocked =
                              Boolean(gPub.interaction.noSelfVote) && candidate.id === myPlayerId;
                            const traits = manifestByPlayer.get(candidate.id);
                            const tier = influenceTierByPlayer.get(candidate.id);
                            return (
                              <TouchableOpacity
                                key={candidate.id}
                                activeOpacity={0.82}
                                disabled={busy || isSelfBlocked}
                                onPress={() => submitGraphVote(candidate.id)}
                                className="flex-row items-center justify-between p-3.5 rounded-sticker"
                                style={{
                                  minHeight: 56,
                                  opacity: isSelfBlocked ? 0.45 : 1,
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
                                    {isSelfBlocked ? (
                                      <Text className="font-body text-xs mt-0.5 text-content-muted">
                                        Keine Selbstwahl in der Krönung
                                      </Text>
                                    ) : storyMode === "intrigue" && tier ? (
                                      <Text
                                        className="font-body text-xs mt-0.5"
                                        style={{
                                          color: isSelected ? c.onSticker : c.contentMuted,
                                        }}
                                      >
                                        Macht-Stufe: {tier.label}
                                      </Text>
                                    ) : traits ? (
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
                                  name={
                                    isSelfBlocked
                                      ? "ban"
                                      : isSelected
                                        ? "checkmark-circle"
                                        : "chevron-forward"
                                  }
                                  size={20}
                                  color={
                                    isSelfBlocked
                                      ? c.contentFaint
                                      : isSelected
                                        ? c.onSticker
                                        : c.accentInk
                                  }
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
                                {choice.roomDescription ? (
                                  <Text className="text-content-muted font-body text-xs leading-5 mt-1">
                                    {choice.roomDescription}
                                  </Text>
                                ) : null}
                                {choice.riskHint ? (
                                  <View className="mt-1.5 self-start">
                                    <Badge label={choice.riskHint} tone="sun" icon="alert" />
                                  </View>
                                ) : null}
                                {storyMode === "intrigue" &&
                                choice.breaksAlliance &&
                                hasActiveAlliance ? (
                                  <View className="mt-1.5 self-start">
                                    <Badge
                                      label="Bricht dein aktives Thron-Bündnis!"
                                      tone="pink"
                                      icon="warning"
                                    />
                                  </View>
                                ) : null}
                                {choice.requiresSipsOrJoker > 0 ? (
                                  <Text className="text-accent-ink font-body-semibold text-xs mt-1">
                                    Einsatz: {choice.requiresSipsOrJoker} Schluck, Joker oder
                                    Alternative
                                  </Text>
                                ) : null}
                              </View>
                              <Ionicons
                                name={isRoomSplit ? "enter" : "arrow-forward"}
                                size={18}
                                color={c.accentInk}
                              />
                            </TouchableOpacity>
                          ))}

                          {/* Geheime Rollen- / Eingeschlossenen-Aktionen */}
                          {gPriv?.secretChoices && gPriv.secretChoices.length > 0 ? (
                            <View className="mt-2 pt-3 border-t border-line gap-2.5">
                              <Badge
                                label={
                                  storyMode === "escape" && gPriv.isTrapped
                                    ? "Ausbruchs-Aktion (nur für Eingeschlossene)"
                                    : "Geheime Rollen-Aktion (zählt unauffällig mit)"
                                }
                                tone={storyMode === "escape" && gPriv.isTrapped ? "sun" : "pink"}
                                icon={storyMode === "escape" && gPriv.isTrapped ? "key" : "eye-off"}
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
                                    backgroundColor:
                                      storyMode === "escape" && gPriv.isTrapped
                                        ? c.stickerSun
                                        : c.stickerPink,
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
                                  <Ionicons
                                    name={
                                      storyMode === "escape" && gPriv.isTrapped ? "key" : "flash"
                                    }
                                    size={18}
                                    color={c.onSticker}
                                  />
                                </TouchableOpacity>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      )}
                    </StickerSurface>
                  )}
                </View>
              ) : null}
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
              ) : isChapterBreak && chapterBreak ? (
                isHost ? (
                  <View className="gap-2.5">
                    <Button
                      label={`Weiter zu Kapitel ${chapterBreak.nextChapter}`}
                      variant="primary"
                      size="lg"
                      icon="play"
                      loading={busy}
                      onPress={handleContinueCampaign}
                    />
                    <Button
                      label="Später weiterspielen (speichern & schließen)"
                      variant="neutral"
                      size="md"
                      icon="bookmark"
                      disabled={busy}
                      onPress={handlePauseCampaign}
                    />
                  </View>
                ) : (
                  <Text className="text-content-muted font-body-semibold text-xs text-center py-2">
                    Der Host startet gleich Kapitel {chapterBreak.nextChapter} oder pausiert die
                    Kampagne für später …
                  </Text>
                )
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
                    {isDiscussPhase
                      ? `Sprechphase läuft (${secondsLeft} s) — sprecht laut am Tisch!`
                      : waitingLine}
                  </Text>
                  {isHost && (
                    <Button
                      label={
                        isDiscussPhase
                          ? "Jetzt abstimmen"
                          : isRevealPhase
                            ? "Weiter zur nächsten Runde"
                            : "Phase überspringen"
                      }
                      variant={isDiscussPhase ? "primary" : isRevealPhase ? "secondary" : "neutral"}
                      size="md"
                      icon={isDiscussPhase ? "checkmark-circle" : "play-skip-forward"}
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
      {gPub && gPriv ? (
        <StoryNotebookModal
          visible={visible && showNotebook}
          onClose={() => setShowNotebook(false)}
          mode={storyMode}
          initialTab={notebookInitialTab}
          clues={gPriv.clues || []}
          manifest={gPub.manifest || []}
          manifestTraits={gPub.manifestTraits || []}
          manifestLabel={meta.manifestLabel}
          others={others}
          myPlayerId={myPlayerId}
          sharedThisRound={gPriv.sharedThisRound || null}
          busy={busy}
          onShareClue={handleShareClue}
          myInfluence={gPriv.myInfluence}
          influenceTiers={gPub.influenceTiers}
          pactRoundOpen={gPub.pactRoundOpen}
          pactRounds={gPub.pactRounds}
          pacts={gPriv.pacts}
          pactOfferedThisRound={gPriv.pactOfferedThisRound}
          pactAlerts={gPriv.pactAlerts}
          onOfferPact={handleOfferPact}
          onRespondPact={handleRespondPact}
          onCancelPact={handleCancelPact}
          roomMap={gPub.roomMap}
          myRoomId={gPriv.myRoomId}
        />
      ) : null}
    </>
  );
}
