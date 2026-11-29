import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { useStickerShadow } from "./StickerSurface";

interface SheetHeaderProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
}

export function SheetHeader({ title, subtitle, onClose }: SheetHeaderProps) {
  const c = useThemeColors();
  const shadowStyle = useStickerShadow(2);

  return (
    <View className="flex-row items-center justify-between mb-4">
      <View className="flex-1 pr-3">
        <Text className="text-content font-display-bold text-xl">{title}</Text>
        {subtitle ? (
          <Text className="text-content-muted font-body text-sm mt-0.5">{subtitle}</Text>
        ) : null}
      </View>
      <TouchableOpacity
        onPress={onClose}
        accessibilityLabel="Schließen"
        accessibilityRole="button"
        className="w-11 h-11 rounded-full items-center justify-center"
        style={[shadowStyle, { backgroundColor: c.surface }]}
      >
        <Ionicons name="close" size={22} color={c.content} />
      </TouchableOpacity>
    </View>
  );
}
