import React, { useEffect, useState } from "react";
import { Modal, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { triggerHaptic } from "@/services/haptics";
import {
  ClueItem,
  InfluenceTierEntry,
  ManifestEntry,
  ManifestTraitDef,
  PactAlert,
  PactItem,
  RoomMapState,
  RoomPlayer,
  StoryMode,
} from "@/games/storyEngine/types";
import {
  Badge,
  Button,
  ListRow,
  SectionHeader,
  SheetHeader,
  StickerSurface,
} from "@/components/ui";

interface StoryNotebookModalProps {
  visible: boolean;
  onClose: () => void;
  mode?: StoryMode;
  initialTab?: "clues" | "secondary";
  clues: ClueItem[];
  manifest: ManifestEntry[];
  manifestTraits: ManifestTraitDef[];
  manifestLabel?: string;
  others: RoomPlayer[];
  myPlayerId: string;
  sharedThisRound: {
    clueId: string;
    clueTitle: string;
    targetPlayerId: string;
    targetName: string;
  } | null;
  busy: boolean;
  onShareClue: (clueId: string, targetPlayerId: string) => Promise<void>;
  // Intrigue (Königshof)
  myInfluence?: number | null;
  influenceTiers?: InfluenceTierEntry[] | null;
  pactRoundOpen?: boolean;
  pactRounds?: number[] | null;
  pacts?: PactItem[] | null;
  pactOfferedThisRound?: boolean;
  pactAlerts?: PactAlert[];
  onOfferPact?: (targetPlayerId: string, pactType: "vote_pact" | "alliance") => Promise<void>;
  onRespondPact?: (pactId: string, accept: boolean) => Promise<void>;
  onCancelPact?: (pactId: string) => Promise<void>;
  // Escape (Haunted Manor)
  roomMap?: RoomMapState | null;
  myRoomId?: string | null;
}

const FLOOR_ORDER = ["Obergeschoss", "Erdgeschoss", "Untergeschoss"];

export function StoryNotebookModal({
  visible,
  onClose,
  mode = "deduction",
  initialTab = "clues",
  clues,
  manifest,
  manifestTraits,
  manifestLabel = "Übersicht",
  others,
  myPlayerId,
  sharedThisRound,
  busy,
  onShareClue,
  myInfluence,
  influenceTiers,
  pactRoundOpen = false,
  pactRounds,
  pacts,
  pactOfferedThisRound = false,
  pactAlerts = [],
  onOfferPact,
  onRespondPact,
  onCancelPact,
  roomMap,
  myRoomId,
}: StoryNotebookModalProps) {
  const c = useThemeColors();
  const [tab, setTab] = useState<"clues" | "secondary">(initialTab);
  const [sharingClueId, setSharingClueId] = useState<string | null>(null);
  const [offerType, setOfferType] = useState<"vote_pact" | "alliance">("vote_pact");

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
      setSharingClueId(null);
    }
  }, [visible, initialTab]);

  const categoryBadge = (category: string) => {
    if (category === "spur") return { label: "Harte Spur", tone: "sun" as const };
    if (category === "kontext") return { label: "Kontext", tone: "sky" as const };
    if (category === "raum") return { label: "Raum-Fund", tone: "mint" as const };
    return { label: "Notiz", tone: "neutral" as const };
  };

  const pactList = pacts || [];
  const activePacts = pactList.filter((p) => p.status === "active");
  const pendingIncoming = pactList.filter(
    (p) => p.status === "pending" && p.direction === "incoming"
  );
  const pendingOutgoing = pactList.filter(
    (p) => p.status === "pending" && p.direction === "outgoing"
  );
  const pastPacts = pactList.filter(
    (p) => p.status !== "active" && p.status !== "pending" && p.status !== "expired"
  );
  const hasActiveAlliance = activePacts.some((p) => p.type === "alliance");
  const pactSlotFull = activePacts.length >= 2;
  const canOfferSelectedType =
    pactRoundOpen &&
    !pactOfferedThisRound &&
    !pactSlotFull &&
    !(offerType === "alliance" && hasActiveAlliance);

  const headerTitle =
    mode === "intrigue"
      ? "Hof-Dossier & Geheim-Pakte"
      : mode === "escape"
        ? "Expeditions-Logbuch"
        : "Ermittlungs-Notizbuch";

  const headerSubtitle =
    mode === "intrigue"
      ? "Nur für dein Haus — Depeschen, Machtverhältnisse & geheime Pakte"
      : mode === "escape"
        ? "Eure Raum-Funde & Positionen — tauscht Hinweise für die Siegel-Rätsel"
        : "Nur für deine Augen — zeige einzelne Karten gezielt unter vier Augen";

  const cluesTabLabel =
    mode === "intrigue"
      ? `Depeschen (${clues.length})`
      : mode === "escape"
        ? `Funde (${clues.length})`
        : `Hinweise (${clues.length})`;

  const secondaryTabLabel =
    mode === "intrigue"
      ? `Pakte (${activePacts.length + pendingIncoming.length})`
      : mode === "escape"
        ? `Raumkarte (${roomMap?.rooms?.length || 0})`
        : `${manifestLabel} (${manifest.length})`;

  const secondaryIcon =
    mode === "intrigue" ? "ribbon" : mode === "escape" ? "map" : "id-card";

  const tierTone = (tier: number) => {
    if (tier >= 4) return "pink" as const;
    if (tier === 3) return "sun" as const;
    if (tier === 2) return "sky" as const;
    return "neutral" as const;
  };

  const pactStatusBadge = (p: PactItem) => {
    if (p.status === "active") return { label: "Aktiv", tone: "mint" as const };
    if (p.status === "kept") return { label: "Gehalten (+2)", tone: "mint" as const };
    if (p.status === "broken") {
      return {
        label: p.brokenByMe ? "Von dir gebrochen" : "Verraten!",
        tone: "pink" as const,
      };
    }
    if (p.status === "cancelled") return { label: "Offen gekündigt", tone: "neutral" as const };
    if (p.status === "declined") return { label: "Abgelehnt", tone: "neutral" as const };
    return { label: "Offen", tone: "sun" as const };
  };

  const roomsByFloor = () => {
    const rooms = roomMap?.rooms || [];
    const grouped = new Map<string, typeof rooms>();
    for (const r of rooms) {
      const rawFloor = r.floor || "Villa";
      const floor = rawFloor.replace(/\s*\([^)]*\)\s*$/, "").trim() || rawFloor;
      const list = grouped.get(floor) || [];
      list.push(r);
      grouped.set(floor, list);
    }
    const floors = Array.from(grouped.keys()).sort((a, b) => {
      const ia = FLOOR_ORDER.indexOf(a);
      const ib = FLOOR_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return floors.map((floor) => ({ floor, rooms: grouped.get(floor) || [] }));
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-bg pt-12 px-5 items-center">
        <View className="w-full max-w-2xl flex-1">
          <SheetHeader title={headerTitle} subtitle={headerSubtitle} onClose={onClose} />

          {/* Tab-Schalter */}
          <View className="flex-row gap-2.5 mb-4">
            <View className="flex-1">
              <Button
                label={cluesTabLabel}
                variant={tab === "clues" ? "primary" : "neutral"}
                size="md"
                icon="document-text"
                onPress={() => {
                  triggerHaptic("light");
                  setTab("clues");
                }}
              />
            </View>
            <View className="flex-1">
              <Button
                label={secondaryTabLabel}
                variant={tab === "secondary" ? "secondary" : "neutral"}
                size="md"
                icon={secondaryIcon}
                onPress={() => {
                  triggerHaptic("light");
                  setTab("secondary");
                }}
              />
            </View>
          </View>

          <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
            {tab === "clues" ? (
              <View className="pb-8">
                {sharedThisRound ? (
                  <StickerSurface tone="mint" radius="sticker" shadow={2} className="p-3.5 mb-4">
                    <View className="flex-row items-center">
                      <Ionicons name="checkmark-circle" size={18} color={c.onSticker} />
                      <Text
                        className="font-body-semibold text-sm ml-2 flex-1"
                        style={{ color: c.onSticker }}
                      >
                        In dieser Runde gezeigt: „{sharedThisRound.clueTitle}“ an{" "}
                        {sharedThisRound.targetName}. Nächste Runde kannst du wieder eine Karte
                        teilen.
                      </Text>
                    </View>
                  </StickerSurface>
                ) : (
                  <StickerSurface tone="surfaceAlt" radius="sticker" shadow={0} className="p-3.5 mb-4">
                    <Text className="text-content-muted font-body text-xs leading-5">
                      {mode === "intrigue"
                        ? "Du darfst pro Runde eine Depesche privat an ein anderes Haus zeigen — als Vertrauensbeweis oder Druckmittel."
                        : mode === "escape"
                          ? "Du darfst pro Runde einen Raum-Fund an ein Teammitglied schicken. Kombiniert Funde aus getrennten Räumen, um die Siegel-Rätsel zu lösen!"
                          : `Du darfst pro Runde eine Hinweis-Karte privat einem Mitspieler zeigen. Vergleicht eure Funde mit der ${manifestLabel} — Widersprüche entlarven Falschspuren!`}
                    </Text>
                  </StickerSurface>
                )}

                {clues.length === 0 ? (
                  <StickerSurface tone="surface" radius="sheet" className="p-6 items-center">
                    <Ionicons name="search" size={32} color={c.contentFaint} />
                    <Text className="text-content font-display text-lg mt-2">
                      {mode === "intrigue"
                        ? "Noch keine Depeschen"
                        : mode === "escape"
                          ? "Noch keine Raum-Funde"
                          : "Noch keine Hinweise"}
                    </Text>
                    <Text className="text-content-muted font-body text-sm text-center mt-1">
                      {mode === "intrigue"
                        ? "Sammle Informationen im Hof-Rat oder tausche Depeschen mit anderen Häusern."
                        : mode === "escape"
                          ? "Teilt euch auf getrennte Zimmer auf — jeder Raum liefert exklusive Funde."
                          : "Ermittle in den nächsten Szenen oder lass dir von einem Mitspieler eine Karte zeigen."}
                    </Text>
                  </StickerSurface>
                ) : (
                  <View className="gap-3.5">
                    {clues.map((clue) => {
                      const badge = categoryBadge(clue.category);
                      const isPickingTarget = sharingClueId === clue.instanceId;
                      return (
                        <StickerSurface
                          key={clue.instanceId}
                          tone={clue.sharedBy ? "surfaceAlt" : "surface"}
                          radius="sheet"
                          className="p-4"
                        >
                          <View className="flex-row items-center justify-between mb-2 gap-2">
                            <Badge label={badge.label} tone={badge.tone} />
                            <Text className="text-content-muted font-body-semibold text-xs">
                              {clue.sharedBy
                                ? `Von ${clue.sharedBy} · R${clue.round}`
                                : `${clue.source} · R${clue.round}`}
                            </Text>
                          </View>

                          <Text className="text-content font-display-bold text-lg mb-1">
                            {clue.title}
                          </Text>
                          <Text className="text-content font-body text-sm leading-6 mb-3">
                            {clue.text}
                          </Text>

                          {!sharedThisRound && others.length > 0 ? (
                            isPickingTarget ? (
                              <View className="pt-2 border-t border-line">
                                <Text className="text-content font-body-semibold text-xs mb-2">
                                  Wem möchtest du diese Karte privat zeigen?
                                </Text>
                                <View className="gap-2">
                                  {others.map((target) => (
                                    <TouchableOpacity
                                      key={target.id}
                                      activeOpacity={0.8}
                                      disabled={busy}
                                      onPress={async () => {
                                        await onShareClue(clue.instanceId, target.id);
                                        setSharingClueId(null);
                                      }}
                                      className="flex-row items-center justify-between px-3.5 py-2.5 rounded-sticker bg-bg"
                                      style={{
                                        borderWidth: 2,
                                        borderColor: c.ink,
                                        minHeight: 44,
                                      }}
                                    >
                                      <Text className="text-content font-body-semibold text-sm">
                                        {target.name}
                                      </Text>
                                      <Ionicons name="paper-plane" size={16} color={c.accentInk} />
                                    </TouchableOpacity>
                                  ))}
                                </View>
                                <View className="mt-2">
                                  <Button
                                    label="Abbrechen"
                                    variant="ghost"
                                    size="md"
                                    onPress={() => setSharingClueId(null)}
                                  />
                                </View>
                              </View>
                            ) : (
                              <Button
                                label={
                                  mode === "escape"
                                    ? "Mit Teammitglied teilen"
                                    : "Einem Spieler zeigen"
                                }
                                variant="neutral"
                                size="md"
                                icon="share-social"
                                disabled={busy}
                                onPress={() => {
                                  triggerHaptic("light");
                                  setSharingClueId(clue.instanceId);
                                }}
                              />
                            )
                          ) : null}
                        </StickerSurface>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : mode === "intrigue" ? (
              /* ── KÖNIGSHOF: PAKTE & MACHT ────────────────────────────────── */
              <View className="pb-8 gap-4">
                {/* Eigener Einfluss */}
                <StickerSurface tone="sun" radius="sheet" className="p-4">
                  <View className="flex-row items-center justify-between mb-1.5">
                    <Text className="font-display-bold text-lg" style={{ color: c.onSticker }}>
                      Dein Einfluss: {myInfluence ?? 3} / 12
                    </Text>
                    <Badge
                      label={pactRoundOpen ? "Pakt-Runde offen" : "Pakt-Runde zu"}
                      tone={pactRoundOpen ? "mint" : "neutral"}
                    />
                  </View>
                  <Text className="font-body text-xs leading-5" style={{ color: c.onSticker }}>
                    In geheimen Ratsabstimmungen kannst du bis zu 2 Einfluss für Zusatzstimmen
                    ausgeben. Gehaltener Pakt: +2 Einfluss. Paktbruch: +3 Einfluss, aber +10
                    Hof-Unruhe und Risiko für Bürgerkrieg!
                  </Text>
                </StickerSurface>

                {/* Private Pakt-Meldungen */}
                {pactAlerts.length > 0 && (
                  <StickerSurface tone="surface" radius="sheet" className="p-4">
                    <SectionHeader title="Pakt-Meldungen" />
                    <View className="gap-2">
                      {[...pactAlerts].reverse().map((alert, i) => (
                        <StickerSurface
                          key={`${alert.round}_${i}`}
                          tone={
                            alert.kind === "kept"
                              ? "mint"
                              : alert.kind === "broken" || alert.kind === "broke"
                                ? "pink"
                                : "surfaceAlt"
                          }
                          radius="sticker"
                          shadow={0}
                          className="p-3"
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
                            Runde {alert.round}: {alert.text}
                          </Text>
                        </StickerSurface>
                      ))}
                    </View>
                  </StickerSurface>
                )}

                {/* Eingehende Pakt-Angebote */}
                {pendingIncoming.length > 0 && (
                  <StickerSurface tone="pink" radius="sheet" className="p-4">
                    <Text className="font-display-bold text-lg mb-2" style={{ color: c.onSticker }}>
                      Geheime Angebote an dein Haus
                    </Text>
                    <View className="gap-3">
                      {pendingIncoming.map((pact) => (
                        <View
                          key={pact.id}
                          className="bg-surface rounded-sticker p-3.5"
                          style={{ borderWidth: 2, borderColor: c.ink }}
                        >
                          <View className="flex-row items-center justify-between mb-1 gap-2">
                            <Text className="text-content font-display text-base">
                              {pact.partnerName}
                            </Text>
                            <Badge
                              label={
                                pact.type === "alliance" ? "Thron-Bündnis" : "Stimm-Pakt"
                              }
                              tone={pact.type === "alliance" ? "accent" : "sky"}
                            />
                          </View>
                          <Text className="text-content-muted font-body text-xs mb-3 leading-5">
                            {pact.type === "alliance"
                              ? "Dauerhaftes Bündnis bis zur Krönung in Runde 10 — ermöglicht die Doppelkrone (beide gewinnen)."
                              : "Einmalige Zusage, in der nächsten geheimen Abstimmung gleich zu stimmen (+2 Einfluss bei Treue)."}
                          </Text>
                          {pactRoundOpen && onRespondPact ? (
                            <View className="flex-row gap-2">
                              <View className="flex-1">
                                <Button
                                  label="Annehmen"
                                  variant="primary"
                                  size="md"
                                  disabled={busy}
                                  onPress={() => onRespondPact(pact.id, true)}
                                />
                              </View>
                              <View className="flex-1">
                                <Button
                                  label="Ablehnen"
                                  variant="neutral"
                                  size="md"
                                  disabled={busy}
                                  onPress={() => onRespondPact(pact.id, false)}
                                />
                              </View>
                            </View>
                          ) : (
                            <Text className="text-content-muted font-body text-xs">
                              Kann nur während einer offenen Pakt-Runde beantwortet werden.
                            </Text>
                          )}
                        </View>
                      ))}
                    </View>
                  </StickerSurface>
                )}

                {/* Aktive & ausstehende eigene Pakte */}
                {(activePacts.length > 0 || pendingOutgoing.length > 0) && (
                  <StickerSurface tone="surface" radius="sheet" className="p-4">
                    <SectionHeader title="Deine laufenden Pakte" />
                    <View className="gap-2.5">
                      {activePacts.map((pact) => (
                        <View
                          key={pact.id}
                          className="bg-surface-alt rounded-sticker p-3.5"
                          style={{ borderWidth: 1.5, borderColor: c.ink }}
                        >
                          <View className="flex-row items-center justify-between mb-1 gap-2">
                            <Text className="text-content font-display text-base">
                              {pact.partnerName}
                            </Text>
                            <Badge
                              label={
                                pact.type === "alliance" ? "Thron-Bündnis" : "Stimm-Pakt"
                              }
                              tone="mint"
                            />
                          </View>
                          <Text className="text-content-muted font-body text-xs mb-2">
                            Geschlossen in Runde {pact.offeredRound} · Geheim vor allen anderen
                            Häusern.
                          </Text>
                          {pact.type === "alliance" && pactRoundOpen && onCancelPact ? (
                            <Button
                              label="Offen kündigen (kein Verrat)"
                              variant="neutral"
                              size="md"
                              icon="hand-left"
                              disabled={busy}
                              onPress={() => onCancelPact(pact.id)}
                            />
                          ) : null}
                        </View>
                      ))}

                      {pendingOutgoing.map((pact) => (
                        <View
                          key={pact.id}
                          className="bg-surface-alt rounded-sticker p-3.5"
                          style={{ borderWidth: 1.5, borderColor: c.ink }}
                        >
                          <View className="flex-row items-center justify-between gap-2">
                            <Text className="text-content font-body-bold text-sm">
                              Angebot an {pact.partnerName} (
                              {pact.type === "alliance" ? "Thron-Bündnis" : "Stimm-Pakt"})
                            </Text>
                            <Badge label="Wartet" tone="sun" />
                          </View>
                        </View>
                      ))}
                    </View>
                  </StickerSurface>
                )}

                {/* Neuen Pakt anbieten */}
                <StickerSurface tone="surface" radius="sheet" className="p-4">
                  <SectionHeader title="Geheimen Pakt anbieten" />
                  {!pactRoundOpen ? (
                    <Text className="text-content-muted font-body text-xs leading-5">
                      Neue Pakte und Kündigungen sind nur in Pakt-Runden (Runde{" "}
                      {(pactRounds && pactRounds.length ? pactRounds : [2, 4, 7]).join(", ")})
                      möglich. Verhandle jetzt offen am Tisch für das nächste Fenster!
                    </Text>
                  ) : pactOfferedThisRound ? (
                    <Text className="text-content-muted font-body text-xs leading-5">
                      Du hast in dieser Pakt-Runde bereits ein Pakt-Angebot verschickt. Eingehende
                      Angebote kannst du trotzdem noch beantworten.
                    </Text>
                  ) : pactSlotFull ? (
                    <Text className="text-content-muted font-body text-xs leading-5">
                      Du hast bereits das Maximum von 2 aktiven Pakten erreicht.
                    </Text>
                  ) : (
                    <View className="gap-3">
                      <View className="flex-row gap-2">
                        <View className="flex-1">
                          <Button
                            label="Stimm-Pakt"
                            variant={offerType === "vote_pact" ? "primary" : "neutral"}
                            size="md"
                            onPress={() => {
                              triggerHaptic("light");
                              setOfferType("vote_pact");
                            }}
                          />
                        </View>
                        <View className="flex-1">
                          <Button
                            label="Thron-Bündnis"
                            variant={offerType === "alliance" ? "secondary" : "neutral"}
                            size="md"
                            disabled={hasActiveAlliance}
                            onPress={() => {
                              triggerHaptic("light");
                              setOfferType("alliance");
                            }}
                          />
                        </View>
                      </View>

                      <Text className="text-content-muted font-body text-xs leading-5">
                        {offerType === "alliance"
                          ? hasActiveAlliance
                            ? "Du hast bereits ein aktives Thron-Bündnis (max. 1 gleichzeitig)."
                            : "Thron-Bündnis: Hält bis zur Krönung in Runde 10. Gewinnt einer von euch mit der Stimme des Partners, holen beide die Doppelkrone!"
                          : "Stimm-Pakt: Gilt für die nächste geheime Ratsabstimmung. Stimmt ihr gleich, erhalten beide +2 Einfluss."}
                      </Text>

                      {canOfferSelectedType && onOfferPact ? (
                        <View className="gap-2">
                          {others.map((target) => (
                            <TouchableOpacity
                              key={target.id}
                              activeOpacity={0.8}
                              disabled={busy}
                              onPress={() => onOfferPact(target.id, offerType)}
                              className="flex-row items-center justify-between px-3.5 py-2.5 rounded-sticker bg-bg"
                              style={{
                                borderWidth: 2,
                                borderColor: c.ink,
                                minHeight: 44,
                              }}
                            >
                              <Text className="text-content font-body-semibold text-sm">
                                {target.name}
                              </Text>
                              <View className="flex-row items-center gap-1.5">
                                <Text className="text-accent-ink font-body-bold text-xs">
                                  Anbieten
                                </Text>
                                <Ionicons name="send" size={14} color={c.accentInk} />
                              </View>
                            </TouchableOpacity>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  )}
                </StickerSurface>

                {/* Vergangene Pakte */}
                {pastPacts.length > 0 && (
                  <StickerSurface tone="surfaceAlt" radius="sheet" className="p-4">
                    <SectionHeader title="Pakt-Verlauf" />
                    {pastPacts.map((p, idx) => {
                      const b = pactStatusBadge(p);
                      return (
                        <ListRow
                          key={p.id}
                          title={`${p.partnerName} (${
                            p.type === "alliance" ? "Thron-Bündnis" : "Stimm-Pakt"
                          })`}
                          subtitle={`Angeboten R${p.offeredRound}${
                            p.resolvedRound ? ` · Abgeschlossen R${p.resolvedRound}` : ""
                          }`}
                          right={<Badge label={b.label} tone={b.tone} />}
                          isLast={idx === pastPacts.length - 1}
                        />
                      );
                    })}
                  </StickerSurface>
                )}

                {/* Machtverhältnisse der Häuser */}
                {influenceTiers && influenceTiers.length > 0 && (
                  <StickerSurface tone="surface" radius="sheet" className="p-4">
                    <SectionHeader title="Machtverhältnisse im Kronrat" />
                    {influenceTiers.map((entry, idx) => {
                      const isMe = entry.playerId === myPlayerId;
                      return (
                        <ListRow
                          key={entry.playerId}
                          title={`${entry.playerName}${isMe ? " (Du)" : ""}`}
                          subtitle={
                            isMe
                              ? `Exakter Einfluss: ${myInfluence ?? 3}`
                              : "Geschätzte Stärke laut Hofgerüchten"
                          }
                          right={<Badge label={entry.label} tone={tierTone(entry.tier)} />}
                          isLast={idx === influenceTiers.length - 1}
                        />
                      );
                    })}
                  </StickerSurface>
                )}
              </View>
            ) : mode === "escape" ? (
              /* ── HAUNTED MANOR: RAUMKARTE ────────────────────────────────── */
              <View className="pb-8 gap-4">
                <StickerSurface tone="surfaceAlt" radius="sticker" shadow={0} className="p-3.5">
                  <Text className="text-content-muted font-body text-xs leading-5">
                    Grundriss der Villa Rabenhorst: Alle 7 Räume über drei Etagen. Achte darauf, wer
                    wo steht — manche Rätsel lassen sich nur gemeinsam aus getrennten Räumen knacken!
                  </Text>
                </StickerSurface>

                {roomsByFloor().map(({ floor, rooms }) => (
                  <StickerSurface key={floor} tone="surface" radius="sheet" className="p-4">
                    <SectionHeader title={floor} />
                    <View className="gap-3">
                      {rooms.map((roomDef) => {
                        const occupants = (roomMap?.playerLocations || []).filter(
                          (loc) => loc.roomId === roomDef.id
                        );
                        const isMyRoom = myRoomId === roomDef.id;
                        return (
                          <View
                            key={roomDef.id}
                            className="rounded-sticker p-3.5"
                            style={{
                              backgroundColor: isMyRoom ? c.stickerSky : c.surfaceAlt,
                              borderWidth: 2,
                              borderColor: c.ink,
                            }}
                          >
                            <View className="flex-row items-center justify-between gap-2 mb-1">
                              <Text
                                className="font-display text-base"
                                style={{ color: isMyRoom ? c.onSticker : c.content }}
                              >
                                {roomDef.name}
                              </Text>
                              {isMyRoom ? <Badge label="Dein Raum" tone="mint" /> : null}
                            </View>
                            <Text
                              className="font-body text-xs leading-5 mb-2"
                              style={{ color: isMyRoom ? c.onSticker : c.contentMuted }}
                            >
                              {roomDef.description}
                            </Text>
                            {occupants.length > 0 ? (
                              <View className="flex-row flex-wrap gap-1.5">
                                {occupants.map((occ) => (
                                  <Badge
                                    key={occ.playerId}
                                    label={`${occ.playerName}${
                                      occ.playerId === myPlayerId ? " (Du)" : ""
                                    }${occ.trapped ? " · Eingeschlossen" : ""}`}
                                    tone={occ.trapped ? "pink" : "sun"}
                                    icon={occ.trapped ? "lock-closed" : "person"}
                                  />
                                ))}
                              </View>
                            ) : (
                              <Text
                                className="font-body-semibold text-xs"
                                style={{ color: isMyRoom ? c.onSticker : c.contentFaint }}
                              >
                                Aktuell niemand im Raum
                              </Text>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  </StickerSurface>
                ))}
              </View>
            ) : (
              /* ── EXPRESS: BORDKARTEN (UNVERÄNDERT) ───────────────────────── */
              <View className="pb-8">
                <StickerSurface tone="surfaceAlt" radius="sticker" shadow={0} className="p-3.5 mb-4">
                  <Text className="text-content-muted font-body text-xs leading-5">
                    Öffentliche {manifestLabel}: Jeder Spieler trägt eine eindeutige Kombination aus{" "}
                    {manifestTraits.map((t) => t.label).join(", ") || "drei Merkmalen"}. Kombiniere
                    alle drei echten Spur-Säulen, um den Täter eindeutig zu bestimmen.
                  </Text>
                </StickerSurface>

                <StickerSurface tone="surface" radius="sheet" className="px-4 py-1">
                  {manifest.map((entry, idx) => {
                    const isMe = entry.playerId === myPlayerId;
                    const traitsText = manifestTraits.length
                      ? manifestTraits
                          .map((t) => `${t.label}: ${entry.traits[t.key] || "—"}`)
                          .join(" · ")
                      : Object.values(entry.traits || {}).join(" · ");
                    return (
                      <ListRow
                        key={entry.playerId}
                        title={`${entry.playerName}${isMe ? " (Du)" : ""}`}
                        subtitle={traitsText}
                        icon="id-card"
                        iconBg={isMe ? c.stickerMint : c.surfaceAlt}
                        iconColor={c.onSticker}
                        isLast={idx === manifest.length - 1}
                      />
                    );
                  })}
                </StickerSurface>
              </View>
            )}
          </ScrollView>

          <View className="py-4 border-t border-line">
            <Button label="Zurück zur Szene" variant="primary" size="lg" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
