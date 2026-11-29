import React from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";

export type BadgeTone = "sun" | "mint" | "pink" | "sky" | "accent" | "accent2" | "neutral";

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  icon?: keyof typeof Ionicons.glyphMap;
}

export function Badge({ label, tone = "neutral", icon }: BadgeProps) {
  const c = useThemeColors();

  const colors: Record<BadgeTone, { bg: string; fg: string }> = {
    sun: { bg: c.stickerSun, fg: c.onSticker },
    mint: { bg: c.stickerMint, fg: c.onSticker },
    pink: { bg: c.stickerPink, fg: c.onSticker },
    sky: { bg: c.stickerSky, fg: c.onSticker },
    accent: { bg: c.accent, fg: c.onAccent },
    accent2: { bg: c.accent2, fg: c.onAccent2 },
    neutral: { bg: c.surfaceAlt, fg: c.content },
  };

  const { bg, fg } = colors[tone];

  return (
    <View
      className="flex-row items-center self-start px-2.5 py-1 rounded-full"
      style={{
        backgroundColor: bg,
        borderWidth: 1.5,
        borderColor: c.ink,
      }}
    >
      {icon ? <Ionicons name={icon} size={13} color={fg} style={{ marginRight: 4 }} /> : null}
      <Text className="font-body-bold text-xs" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}
