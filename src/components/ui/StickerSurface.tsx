import React from "react";
import { Platform, View, type ViewProps, type ViewStyle } from "react-native";
import { useThemeColors } from "@/services/theme";

export type StickerTone =
  | "surface"
  | "surfaceAlt"
  | "sun"
  | "mint"
  | "pink"
  | "sky"
  | "accent"
  | "accent2";

export type StickerRadius = "sticker" | "sheet" | "pill";

export function useStickerShadow(offset = 3): ViewStyle {
  const c = useThemeColors();
  if (Platform.OS === "web") {
    return {
      borderWidth: 2,
      borderColor: c.ink,
      boxShadow: `${offset}px ${offset}px 0px ${c.ink}`,
    };
  }
  if (Platform.OS === "ios") {
    return {
      borderWidth: 2,
      borderColor: c.ink,
      shadowColor: c.ink,
      shadowOffset: { width: offset, height: offset },
      shadowOpacity: 1,
      shadowRadius: 0,
    };
  }
  // Android kennt keinen harten shadowOffset ohne Blur: staerkere Kante rechts/unten
  // erzeugt denselben Sticker-Effekt ohne Verschwimmen.
  return {
    borderWidth: 2,
    borderRightWidth: 2 + offset,
    borderBottomWidth: 2 + offset,
    borderColor: c.ink,
  };
}

interface StickerSurfaceProps extends ViewProps {
  tone?: StickerTone;
  radius?: StickerRadius;
  /** Leichte Neigung in Grad (z. B. -1.5 oder 1.5) fuer spielerische Sticker-Akzente. */
  tilt?: number;
  /** Versatzschatten in px (0 = nur Kontur, Standard 3). */
  shadow?: number;
}

export function StickerSurface({
  tone = "surface",
  radius = "sticker",
  tilt,
  shadow = 3,
  style,
  children,
  ...rest
}: StickerSurfaceProps) {
  const c = useThemeColors();
  const shadowStyle = useStickerShadow(shadow);

  const bgMap: Record<StickerTone, string> = {
    surface: c.surface,
    surfaceAlt: c.surfaceAlt,
    sun: c.stickerSun,
    mint: c.stickerMint,
    pink: c.stickerPink,
    sky: c.stickerSky,
    accent: c.accent,
    accent2: c.accent2,
  };

  const radiusValue = radius === "pill" ? 999 : radius === "sheet" ? 24 : 12;

  return (
    <View
      style={[
        shadow > 0 ? shadowStyle : { borderWidth: 2, borderColor: c.ink },
        {
          backgroundColor: bgMap[tone],
          borderRadius: radiusValue,
          ...(tilt ? { transform: [{ rotate: `${tilt}deg` }] } : null),
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
