import React, { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, Linking } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { useThemeColors } from "@/services/theme";
import { FAQ_ITEMS, HELP_HOTLINE, HELP_LIMIT_URL, SUPPORT_EMAIL } from "@/legal/content";

export default function HelpScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const [offen, setOffen] = useState<number | null>(null);

  return (
    <View className="flex-1 bg-bg">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pt-5 pb-16"
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full self-center" style={{ maxWidth: 640 }}>
          <Text className="text-content-faint text-[10px] font-black uppercase tracking-widest mb-2.5 px-1">
            Häufige Fragen
          </Text>

          <View className="bg-surface border border-line rounded-3xl overflow-hidden mb-7">
            {FAQ_ITEMS.map((item, index) => {
              const istOffen = offen === index;
              const letzte = index === FAQ_ITEMS.length - 1;
              return (
                <View key={item.frage} className={letzte && !istOffen ? "" : "border-b border-line"}>
                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic("light");
                      setOffen(istOffen ? null : index);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: istOffen }}
                    className="flex-row items-center px-4 py-3.5"
                  >
                    <Text className="text-content text-xs font-black flex-1 mr-3 leading-4">
                      {item.frage}
                    </Text>
                    <Ionicons
                      name={istOffen ? "chevron-up" : "chevron-down"}
                      size={15}
                      color={c.contentFaint}
                    />
                  </TouchableOpacity>
                  {istOffen && (
                    <View className="px-4 pb-4 -mt-1">
                      <Text className="text-content-muted text-[11px] leading-5">{item.antwort}</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>

          <Text className="text-content-faint text-[10px] font-black uppercase tracking-widest mb-2.5 px-1">
            Support & Kontakt
          </Text>
          <View className="bg-surface border border-line rounded-3xl p-4 mb-7">
            <Text className="text-content-muted text-[11px] leading-5 mb-3">
              Schreib uns, wenn etwas nicht funktioniert oder du Feedback hast — am besten kurz beschreiben,
              was du getan hast und was stattdessen passiert ist.
            </Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {});
              }}
              accessibilityRole="link"
            >
              <Text selectable className="text-accent-ink text-xs font-black">
                {SUPPORT_EMAIL}
              </Text>
            </TouchableOpacity>
          </View>

          <Text className="text-content-faint text-[10px] font-black uppercase tracking-widest mb-2.5 px-1">
            Rechtliches
          </Text>
          <View className="bg-surface border border-line rounded-3xl overflow-hidden mb-7">
            <TouchableOpacity
              onPress={() => router.push("/legal/privacy")}
              className="flex-row items-center px-4 py-3.5 border-b border-line"
            >
              <Ionicons name="shield-checkmark-outline" size={16} color={c.accent} />
              <Text className="text-content text-xs font-black flex-1 ml-3">Datenschutzerklärung</Text>
              <Ionicons name="chevron-forward" size={15} color={c.contentFaint} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push("/legal/terms")}
              className="flex-row items-center px-4 py-3.5 border-b border-line"
            >
              <Ionicons name="reader-outline" size={16} color={c.accent} />
              <Text className="text-content text-xs font-black flex-1 ml-3">Nutzungsbedingungen</Text>
              <Ionicons name="chevron-forward" size={15} color={c.contentFaint} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push("/legal/imprint")}
              className="flex-row items-center px-4 py-3.5"
            >
              <Ionicons name="business-outline" size={16} color={c.accent} />
              <Text className="text-content text-xs font-black flex-1 ml-3">Impressum</Text>
              <Ionicons name="chevron-forward" size={15} color={c.contentFaint} />
            </TouchableOpacity>
          </View>

          <View className="bg-warning/5 border border-warning/20 rounded-2xl p-4">
            <View className="flex-row items-center mb-1.5">
              <Ionicons name="warning-outline" size={15} color={c.warning} />
              <Text className="text-warning text-[10px] font-black uppercase tracking-wider ml-2">
                Trink verantwortungsvoll
              </Text>
            </View>
            <Text className="text-warning text-[11px] leading-5 mb-3">
              TrinkDuell ist ein Spiel. Kein Punktestand ist es wert, dass du oder jemand anderes zu
              Schaden kommt. Fahr nicht, wenn du getrunken hast, und pass auf deine Leute auf.
            </Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                Linking.openURL(HELP_LIMIT_URL).catch(() => {});
              }}
              accessibilityRole="link"
              className="flex-row items-center mb-1.5"
            >
              <Ionicons name="open-outline" size={13} color={c.warning} />
              <Text className="text-warning text-[11px] font-black ml-1.5 underline">
                BZgA „Kenn dein Limit“ (kenn-dein-limit.de)
              </Text>
            </TouchableOpacity>
            <Text className="text-warning/80 text-[10px] leading-4">
              Sucht & Drogen Hotline (Deutschland, anonym): {HELP_HOTLINE}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
