import React from "react";
import { View, Text, ScrollView } from "react-native";
import { IMPRINT_SECTIONS } from "@/legal/content";

export default function ImprintScreen() {
  return (
    <View className="flex-1 bg-bg px-6 pt-6">
      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        <Text className="text-content text-xl font-black tracking-wide mb-1">Impressum</Text>
        <Text className="text-accent-ink text-[10px] font-bold uppercase tracking-widest mb-6">
          TrinkDuell
        </Text>

        {IMPRINT_SECTIONS.map((section) => (
          <View key={section.title} className="mb-6">
            <Text className="text-accent-ink text-sm font-black mb-2">{section.title}</Text>
            <Text className="text-content-muted text-xs leading-relaxed">{section.body}</Text>
          </View>
        ))}

        <View className="h-16" />
      </ScrollView>
    </View>
  );
}
