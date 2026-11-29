import React from "react";
import {
  ActivityIndicator,
  Text,
  TouchableOpacity,
  View,
  type TouchableOpacityProps,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { useStickerShadow } from "./StickerSurface";

export type ButtonVariant = "primary" | "secondary" | "neutral" | "danger" | "ghost";
export type ButtonSize = "md" | "lg";

interface ButtonProps extends Omit<TouchableOpacityProps, "children"> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: keyof typeof Ionicons.glyphMap;
  iconRight?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  label,
  variant = "primary",
  size = "lg",
  icon,
  iconRight,
  loading = false,
  fullWidth = true,
  disabled,
  style,
  className = "",
  ...rest
}: ButtonProps) {
  const c = useThemeColors();
  const shadowStyle = useStickerShadow(3);
  const isDisabled = disabled || loading;

  const palette: Record<ButtonVariant, { bg: string; fg: string; flat?: boolean }> = {
    primary: { bg: c.accent, fg: c.onAccent },
    secondary: { bg: c.accent2, fg: c.onAccent2 },
    neutral: { bg: c.surface, fg: c.content },
    danger: { bg: c.danger, fg: "#ffffff" },
    ghost: { bg: "transparent", fg: c.accentInk, flat: true },
  };

  const { bg, fg, flat } = palette[variant];
  const minHeight = size === "lg" ? 52 : 44;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      className={`${fullWidth ? "w-full" : ""} flex-row items-center justify-center px-4 ${className}`}
      style={[
        !flat ? shadowStyle : undefined,
        {
          backgroundColor: bg,
          minHeight,
          borderRadius: 12,
          opacity: isDisabled ? 0.55 : 1,
        },
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <View className="flex-row items-center justify-center gap-2">
          {icon && <Ionicons name={icon} size={size === "lg" ? 20 : 18} color={fg} />}
          <Text
            className={`font-display ${size === "lg" ? "text-base" : "text-sm"}`}
            style={{ color: fg }}
          >
            {label}
          </Text>
          {iconRight && <Ionicons name={iconRight} size={size === "lg" ? 20 : 18} color={fg} />}
        </View>
      )}
    </TouchableOpacity>
  );
}
