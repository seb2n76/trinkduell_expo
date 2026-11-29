import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
  className = "",
}: SectionHeaderProps) {
  const c = useThemeColors();
  return (
    <View className={`flex-row items-center justify-between mb-2.5 ${className}`}>
      <Text className="text-content font-display text-xl">{title}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity
          onPress={onAction}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          className="flex-row items-center py-1"
        >
          <Text className="text-accent-ink font-body-semibold text-sm mr-0.5">
            {actionLabel}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={c.accentInk} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
