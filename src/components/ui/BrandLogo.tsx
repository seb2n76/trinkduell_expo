import React from "react";
import { Text, View } from "react-native";
import { useThemeColors } from "@/services/theme";
import { useStickerShadow } from "./StickerSurface";

interface BrandLogoProps {
  size?: "sm" | "lg";
}

/**
 * Party-Sticker-Wortmarke: zwei leicht gegeneinander gedrehte Sticker-Kacheln
 * ("Trink" auf Gelb, "Duell" auf Tomate) mit harter Kontur.
 */
export function BrandLogo({ size = "lg" }: BrandLogoProps) {
  const c = useThemeColors();
  const shadowStyle = useStickerShadow(size === "lg" ? 4 : 2);
  const isLg = size === "lg";

  return (
    <View className={isLg ? "items-start" : "flex-row items-center"}>
      <View
        style={[
          shadowStyle,
          {
            backgroundColor: c.stickerSun,
            borderRadius: isLg ? 12 : 8,
            paddingHorizontal: isLg ? 16 : 8,
            paddingVertical: isLg ? 4 : 2,
            transform: [{ rotate: "-3.5deg" }],
          },
        ]}
      >
        <Text
          className={`font-display-bold ${isLg ? "text-4xl" : "text-lg"}`}
          style={{ color: c.onSticker, lineHeight: isLg ? 42 : 22 }}
        >
          Trink
        </Text>
      </View>

      <View
        style={[
          shadowStyle,
          {
            backgroundColor: c.accent,
            borderRadius: isLg ? 12 : 8,
            paddingHorizontal: isLg ? 16 : 8,
            paddingVertical: isLg ? 4 : 2,
            marginLeft: isLg ? 46 : -4,
            marginTop: isLg ? -6 : 0,
            transform: [{ rotate: "2.5deg" }],
          },
        ]}
      >
        <Text
          className={`font-display-bold ${isLg ? "text-4xl" : "text-lg"}`}
          style={{ color: c.onAccent, lineHeight: isLg ? 42 : 22 }}
        >
          Duell
        </Text>
      </View>
    </View>
  );
}
