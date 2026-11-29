import React, { useEffect } from "react";
import { View, Text, TouchableOpacity, Modal, StyleSheet } from "react-native";
import Animated, { ZoomIn, ZoomOut, FadeIn, FadeOut } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { useThemeColors } from "@/services/theme";
import { Badge, Button, StickerSurface } from "@/components/ui";

export interface AchievementInfo {
  id: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const ACHIEVEMENTS_METADATA: Record<string, Omit<AchievementInfo, "id">> = {
  FIRST_DRINK: {
    title: "Erster Schluck!",
    description: "Du hast dein allererstes Getränk in TrinkDuell eingetragen. Prost!",
    icon: "trophy",
  },
  SOMMELIER: {
    title: "Sommelier",
    description: "Respekt! Du hast Getränke aus mindestens 3 verschiedenen Kategorien probiert.",
    icon: "wine",
  },
  NACHTEULE: {
    title: "Nachteule",
    description: "Zu später Stunde unterwegs! Du hast einen Drink zwischen 2 und 5 Uhr nachts geloggt.",
    icon: "moon",
  },
  BRAUMEISTER: {
    title: "Braumeister",
    description: "Ein echter Bierliebhaber! Du hast bereits 5 Biere geloggt.",
    icon: "beer",
  },
  STAMMGAST: {
    title: "Stammgast Elite",
    description: "Legendenstatus! Du hast über 50 Biere eingetragen.",
    icon: "ribbon",
  },
  FRUEHSCHOPPEN: {
    title: "Frühschoppen",
    description: "Früh gestartet! Du hast einen Eintrag vor 12 Uhr mittags geloggt.",
    icon: "sunny",
  },
  SAMMLER: {
    title: "Der Sammler",
    description: "Vielfalt ist dein Ding! Du hast 10 verschiedene Getränkesorten ausprobiert.",
    icon: "flask",
  },
  ANFUEHRER: {
    title: "Der Anführer",
    description: "Du bist Admin einer Gruppe und hast die Zügel fest in der Hand.",
    icon: "megaphone",
  },
  DRIVER_OF_THE_NIGHT: {
    title: "Driver of the Night",
    description: "0,0 g Alkohol am Abend – vorbildlich und sicher unterwegs!",
    icon: "car",
  },
  HYDRO_HOMIE: {
    title: "Hydro-Homie",
    description: "Mindestens 3 Wasser hintereinander geloggt – Hydration läuft!",
    icon: "water",
  },
  UEBERLEBENSKUENSTLER: {
    title: "Überlebenskünstler",
    description: "Ein lebensrettendes Wasser nach 04:00 Uhr morgens geloggt.",
    icon: "heart",
  },
  GAME_FIRST_ROUND: {
    title: "Erster Spielabend",
    description: "Du hast deine erste Spielrunde erfolgreich abgeschlossen!",
    icon: "dice",
  },
  GAME_FIVE_ROUNDS: {
    title: "Spielratte",
    description: "5 Spielrunden absolviert – der Abend nimmt Fahrt auf!",
    icon: "game-controller",
  },
  GAME_TEN_ROUNDS: {
    title: "Party-Legende",
    description: "10 Spielrunden gespielt! Du bist eine wahre Legende am Tisch.",
    icon: "star",
  },
  GAME_HUNDRED_XP: {
    title: "Punktejäger",
    description: "Mindestens 100 XP aus Spielrunden gesammelt – stark gespielt!",
    icon: "flash",
  },
  GAME_DAILY_CAP: {
    title: "Tageslimit geknackt",
    description: "Das Maximum von 300 Spiel-XP an einem Tag erreicht!",
    icon: "flame",
  },
  GAME_MASTER: {
    title: "Meister aller Runden",
    description: "Mindestens 3 verschiedene Spielrunden gemeistert.",
    icon: "medal",
  },
};

interface AchievementModalProps {
  achievementId: string | null;
  onClose: () => void;
}

export function AchievementModal({ achievementId, onClose }: AchievementModalProps) {
  const c = useThemeColors();
  const visible = !!achievementId;
  const metadata = achievementId ? ACHIEVEMENTS_METADATA[achievementId] : null;

  useEffect(() => {
    if (visible) {
      triggerHaptic("success");
    }
  }, [visible]);

  if (!visible || !metadata) return null;

  return (
    <Modal transparent visible={visible} animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={styles.backdrop}>
        <TouchableOpacity activeOpacity={1} style={StyleSheet.absoluteFill} onPress={onClose} />

        <Animated.View
          entering={ZoomIn.springify().damping(12).stiffness(100)}
          exiting={ZoomOut.duration(150)}
          className="w-11/12 max-w-sm"
        >
          <StickerSurface tone="surface" radius="sheet" shadow={4} className="p-6 items-center relative">
            <TouchableOpacity
              onPress={onClose}
              accessibilityLabel="Schließen"
              className="absolute top-3.5 right-3.5 w-10 h-10 rounded-full items-center justify-center"
              style={{
                backgroundColor: c.surfaceAlt,
                borderWidth: 2,
                borderColor: c.ink,
              }}
            >
              <Ionicons name="close" size={20} color={c.content} />
            </TouchableOpacity>

            <StickerSurface
              tone="sun"
              radius="pill"
              tilt={-3}
              shadow={3}
              className="w-20 h-20 items-center justify-center mb-4 mt-2"
            >
              <Ionicons name={metadata.icon} size={38} color={c.onSticker} />
            </StickerSurface>

            <View className="mb-2">
              <Badge tone="mint" label="Erfolg freigeschaltet" />
            </View>

            <Text className="text-content font-display-bold text-2xl text-center mb-2 px-2">
              {metadata.title}
            </Text>

            <Text className="text-content-muted font-body text-sm text-center leading-relaxed mb-6 px-2">
              {metadata.description}
            </Text>

            <Button label="Stark!" variant="primary" onPress={onClose} />
          </StickerSurface>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(11, 10, 15, 0.78)",
    alignItems: "center",
    justifyContent: "center",
  },
});
