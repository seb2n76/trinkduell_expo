import React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { StickerSurface } from "@/components/ui";

/**
 * Bausteine für gruppierte Listen (Einstellungen, Profil, Hilfe).
 */
export function SettingsSection({
  title,
  footer,
  children,
}: {
  title: string;
  footer?: string;
  children: React.ReactNode;
}) {
  return (
    <View className="mb-6">
      <Text className="text-content font-display text-lg mb-2.5 px-1">{title}</Text>
      <StickerSurface tone="surface" shadow={2} className="overflow-hidden">
        {children}
      </StickerSurface>
      {footer ? (
        <Text className="text-content-muted font-body text-xs leading-5 mt-2 px-1">{footer}</Text>
      ) : null}
    </View>
  );
}

export function SettingsRow({
  icon,
  iconColor,
  label,
  value,
  hint,
  onPress,
  danger,
  busy,
  last,
  disabled,
  accessibilityLabel,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconColor?: string;
  label: string;
  value?: string;
  hint?: string;
  onPress?: () => void;
  danger?: boolean;
  busy?: boolean;
  last?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const c = useThemeColors();
  const farbe = danger ? c.danger : iconColor || c.accentInk;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || busy || !onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      className={`flex-row items-center px-4 py-3.5 ${disabled ? "opacity-40" : ""}`}
      style={[
        { minHeight: 56 },
        !last ? { borderBottomWidth: 1, borderBottomColor: c.line } : undefined,
      ]}
    >
      <View
        style={{
          backgroundColor: danger ? c.danger + "1A" : c.surfaceAlt,
          borderWidth: 1.5,
          borderColor: c.ink,
        }}
        className="w-10 h-10 rounded-full items-center justify-center"
      >
        <Ionicons name={icon} size={18} color={farbe} />
      </View>

      <View className="flex-1 ml-3">
        <Text
          className={`font-body-bold text-base ${danger ? "text-danger" : "text-content"}`}
        >
          {label}
        </Text>
        {hint ? (
          <Text className="text-content-muted font-body text-xs mt-0.5 leading-4">{hint}</Text>
        ) : null}
      </View>

      {busy ? (
        <ActivityIndicator size="small" color={farbe} />
      ) : (
        <>
          {value ? (
            <Text
              className="text-content-muted font-body-semibold text-xs mr-1.5"
              numberOfLines={1}
            >
              {value}
            </Text>
          ) : null}
          {onPress ? <Ionicons name="chevron-forward" size={18} color={c.contentMuted} /> : null}
        </>
      )}
    </TouchableOpacity>
  );
}

export function SettingsChoice<T extends string>({
  options,
  value,
  onChange,
  last,
}: {
  options: { key: T; label: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[];
  value: T;
  onChange: (next: T) => void;
  last?: boolean;
}) {
  const c = useThemeColors();

  return (
    <View
      className="px-4 py-3.5"
      style={!last ? { borderBottomWidth: 1, borderBottomColor: c.line } : undefined}
    >
      <View className="flex-row gap-2">
        {options.map((option) => {
          const aktiv = option.key === value;
          return (
            <TouchableOpacity
              key={option.key}
              onPress={() => onChange(option.key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: aktiv }}
              accessibilityLabel={option.label}
              style={{
                minHeight: 56,
                backgroundColor: aktiv ? c.accent2 : c.surfaceAlt,
                borderWidth: 2,
                borderColor: c.ink,
              }}
              className="flex-1 items-center justify-center py-2.5 rounded-sticker"
            >
              <Ionicons
                name={option.icon}
                size={18}
                color={aktiv ? c.onAccent2 : c.content}
              />
              <Text
                className="font-body-bold text-xs mt-1"
                style={{ color: aktiv ? c.onAccent2 : c.content }}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
