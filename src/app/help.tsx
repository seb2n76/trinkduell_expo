import React, { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, Linking } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { useThemeColors } from "@/services/theme";
import { FAQ_ITEMS, HELP_HOTLINE, HELP_LIMIT_URL, SUPPORT_EMAIL } from "@/legal/content";
import { SectionHeader, StickerSurface } from "@/components/ui";

export default function HelpScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const [offen, setOffen] = useState<number | null>(null);

  return (
    <View className="flex-1 bg-bg">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-4 pb-16"
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full self-center" style={{ maxWidth: 640 }}>
          <SectionHeader title="Häufige Fragen" />
          <StickerSurface tone="surface" shadow={2} className="overflow-hidden mb-6">
            {FAQ_ITEMS.map((item, index) => {
              const istOffen = offen === index;
              const letzte = index === FAQ_ITEMS.length - 1;
              return (
                <View
                  key={item.frage}
                  style={
                    letzte && !istOffen
                      ? undefined
                      : { borderBottomWidth: 1, borderBottomColor: c.line }
                  }
                >
                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic("light");
                      setOffen(istOffen ? null : index);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: istOffen }}
                    className="flex-row items-center px-4 py-3.5"
                    style={{ minHeight: 52 }}
                  >
                    <Text className="text-content font-body-bold text-sm flex-1 mr-3 leading-5">
                      {item.frage}
                    </Text>
                    <Ionicons
                      name={istOffen ? "chevron-up" : "chevron-down"}
                      size={18}
                      color={c.contentMuted}
                    />
                  </TouchableOpacity>
                  {istOffen && (
                    <View className="px-4 pb-4 -mt-1">
                      <Text className="text-content-muted font-body text-sm leading-5">
                        {item.antwort}
                      </Text>
                    </View>
                  )}
                </View>
              );
            })}
          </StickerSurface>

          <SectionHeader title="Support & Kontakt" />
          <StickerSurface tone="surface" shadow={2} className="p-4 mb-6">
            <Text className="text-content-muted font-body text-sm leading-5 mb-3">
              Schreib uns, wenn etwas nicht funktioniert oder du Feedback hast — am besten kurz
              beschreiben, was du getan hast und was stattdessen passiert ist.
            </Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {});
              }}
              accessibilityRole="link"
              className="py-1"
            >
              <Text selectable className="text-accent-ink font-body-bold text-sm underline">
                {SUPPORT_EMAIL}
              </Text>
            </TouchableOpacity>
          </StickerSurface>

          <SectionHeader title="Rechtliches" />
          <StickerSurface tone="surface" shadow={2} className="overflow-hidden mb-6">
            <TouchableOpacity
              onPress={() => router.push("/legal/privacy")}
              className="flex-row items-center px-4 py-3.5"
              style={{ minHeight: 52, borderBottomWidth: 1, borderBottomColor: c.line }}
            >
              <Ionicons name="shield-checkmark" size={18} color={c.accent2Ink} />
              <Text className="text-content font-body-bold text-sm flex-1 ml-3">
                Datenschutzerklärung
              </Text>
              <Ionicons name="chevron-forward" size={18} color={c.contentMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push("/legal/terms")}
              className="flex-row items-center px-4 py-3.5"
              style={{ minHeight: 52, borderBottomWidth: 1, borderBottomColor: c.line }}
            >
              <Ionicons name="reader" size={18} color={c.accent2Ink} />
              <Text className="text-content font-body-bold text-sm flex-1 ml-3">
                Nutzungsbedingungen
              </Text>
              <Ionicons name="chevron-forward" size={18} color={c.contentMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push("/legal/imprint")}
              className="flex-row items-center px-4 py-3.5"
              style={{ minHeight: 52 }}
            >
              <Ionicons name="business" size={18} color={c.accent2Ink} />
              <Text className="text-content font-body-bold text-sm flex-1 ml-3">Impressum</Text>
              <Ionicons name="chevron-forward" size={18} color={c.contentMuted} />
            </TouchableOpacity>
          </StickerSurface>

          {/* Rechtlicher / Verantwortungshinweis unveraendert */}
          <StickerSurface tone="sun" shadow={2} className="p-4">
            <View className="flex-row items-center mb-1.5">
              <Ionicons name="warning" size={18} color={c.onSticker} />
              <Text className="font-display text-base ml-2" style={{ color: c.onSticker }}>
                Trink verantwortungsvoll
              </Text>
            </View>
            <Text className="font-body-medium text-sm leading-5 mb-3" style={{ color: c.onSticker }}>
              TrinkDuell ist ein Spiel. Kein Punktestand ist es wert, dass du oder jemand anderes zu
              Schaden kommt. Fahr nicht, wenn du getrunken hast, und pass auf deine Leute auf.
            </Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                Linking.openURL(HELP_LIMIT_URL).catch(() => {});
              }}
              accessibilityRole="link"
              className="flex-row items-center mb-1.5 py-1"
            >
              <Ionicons name="open" size={15} color={c.onSticker} />
              <Text
                className="font-body-bold text-sm ml-1.5 underline"
                style={{ color: c.onSticker }}
              >
                BZgA „Kenn dein Limit“ (kenn-dein-limit.de)
              </Text>
            </TouchableOpacity>
            <Text className="font-body text-xs leading-4" style={{ color: c.onSticker }}>
              Sucht &amp; Drogen Hotline (Deutschland, anonym): {HELP_HOTLINE}
            </Text>
          </StickerSurface>
        </View>
      </ScrollView>
    </View>
  );
}
