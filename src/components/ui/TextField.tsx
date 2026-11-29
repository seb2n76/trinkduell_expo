import React from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { useStickerShadow } from "./StickerSurface";

interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string | null;
  icon?: keyof typeof Ionicons.glyphMap;
  rightElement?: React.ReactNode;
  containerClassName?: string;
}

export function TextField({
  label,
  hint,
  error,
  icon,
  rightElement,
  containerClassName = "",
  style,
  ...inputProps
}: TextFieldProps) {
  const c = useThemeColors();
  const shadowStyle = useStickerShadow(2);

  return (
    <View className={containerClassName}>
      {label ? (
        <Text className="text-content font-body-semibold text-sm mb-1.5">{label}</Text>
      ) : null}

      <View
        className="flex-row items-center px-3.5"
        style={[
          shadowStyle,
          {
            backgroundColor: c.surface,
            borderRadius: 12,
            minHeight: 50,
            borderColor: error ? c.danger : c.ink,
          },
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={19}
            color={error ? c.danger : c.contentMuted}
            style={{ marginRight: 10 }}
          />
        ) : null}

        <TextInput
          placeholderTextColor={c.contentFaint}
          className="flex-1 text-content font-body-medium text-base py-2.5"
          style={style}
          {...inputProps}
        />

        {rightElement ? <View className="ml-2">{rightElement}</View> : null}
      </View>

      {error ? (
        <Text className="text-danger font-body-medium text-xs mt-1.5">{error}</Text>
      ) : hint ? (
        <Text className="text-content-muted font-body text-xs mt-1.5">{hint}</Text>
      ) : null}
    </View>
  );
}
