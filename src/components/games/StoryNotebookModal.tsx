import React, { useState } from "react";
import { Modal, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { triggerHaptic } from "@/services/haptics";
import {
  ClueItem,
  ManifestEntry,
  ManifestTraitDef,
  RoomPlayer,
} from "@/games/storyEngine/types";
import { Badge, Button, ListRow, SheetHeader, StickerSurface } from "@/components/ui";

interface StoryNotebookModalProps {
  visible: boolean;
  onClose: () => void;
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
}

export function StoryNotebookModal({
  visible,
  onClose,
  clues,
  manifest,
  manifestTraits,
  manifestLabel = "Übersicht",
  others,
  myPlayerId,
  sharedThisRound,
  busy,
  onShareClue,
}: StoryNotebookModalProps) {
  const c = useThemeColors();
  const [tab, setTab] = useState<"clues" | "manifest">("clues");
  const [sharingClueId, setSharingClueId] = useState<string | null>(null);

  const categoryBadge = (category: string) => {
    if (category === "spur") return { label: "Harte Spur", tone: "sun" as const };
    if (category === "kontext") return { label: "Kontext", tone: "sky" as const };
    return { label: "Notiz", tone: "neutral" as const };
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-bg pt-12 px-5 items-center">
        <View className="w-full max-w-2xl flex-1">
          <SheetHeader
            title="Ermittlungs-Notizbuch"
            subtitle="Nur für deine Augen — zeige einzelne Karten gezielt unter vier Augen"
            onClose={onClose}
          />

          {/* Tab-Schalter */}
          <View className="flex-row gap-2.5 mb-4">
            <View className="flex-1">
              <Button
                label={`Hinweise (${clues.length})`}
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
                label={`${manifestLabel} (${manifest.length})`}
                variant={tab === "manifest" ? "secondary" : "neutral"}
                size="md"
                icon="id-card"
                onPress={() => {
                  triggerHaptic("light");
                  setTab("manifest");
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
                      Du darfst pro Runde eine Hinweis-Karte privat einem Mitspieler zeigen. Vergleicht
                      eure Funde mit der {manifestLabel} — Widersprüche entlarven Falschspuren!
                    </Text>
                  </StickerSurface>
                )}

                {clues.length === 0 ? (
                  <StickerSurface tone="surface" radius="sheet" className="p-6 items-center">
                    <Ionicons name="search" size={32} color={c.contentFaint} />
                    <Text className="text-content font-display text-lg mt-2">
                      Noch keine Hinweise
                    </Text>
                    <Text className="text-content-muted font-body text-sm text-center mt-1">
                      Ermittle in den nächsten Szenen oder lass dir von einem Mitspieler eine Karte
                      zeigen.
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
                                label="Einem Spieler zeigen"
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
            ) : (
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
