import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconBg?: string;
  iconColor?: string;
  right?: React.ReactNode;
  showChevron?: boolean;
  onPress?: () => void;
  danger?: boolean;
  isLast?: boolean;
}

export function ListRow({
  title,
  subtitle,
  icon,
  iconBg,
  iconColor,
  right,
  showChevron = false,
  onPress,
  danger = false,
  isLast = false,
}: ListRowProps) {
  const c = useThemeColors();
  const Container = onPress ? TouchableOpacity : View;

  return (
    <Container
      onPress={onPress}
      activeOpacity={0.75}
      className="flex-row items-center py-3 px-1"
      style={[
        { minHeight: 52 },
        !isLast ? { borderBottomWidth: 1, borderBottomColor: c.line } : undefined,
      ]}
    >
      {icon ? (
        <View
          className="w-10 h-10 rounded-full items-center justify-center mr-3"
          style={{
            backgroundColor: iconBg ?? (danger ? c.danger + "20" : c.surfaceAlt),
            borderWidth: 2,
            borderColor: c.ink,
          }}
        >
          <Ionicons
            name={icon}
            size={19}
            color={iconColor ?? (danger ? c.danger : c.content)}
          />
        </View>
      ) : null}

      <View className="flex-1 pr-2">
        <Text
          className={`font-body-semibold text-base ${danger ? "text-danger" : "text-content"}`}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text className="text-content-muted font-body text-xs mt-0.5" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {right}
      {showChevron ? (
        <Ionicons
          name="chevron-forward"
          size={18}
          color={c.contentMuted}
          style={{ marginLeft: 6 }}
        />
      ) : null}
    </Container>
  );
}
