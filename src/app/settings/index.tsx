import React, { useCallback, useState } from "react";
import { View, ScrollView, Text, TouchableOpacity, Linking } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { apiService } from "@/services/api";
import { useAuth } from "../_layout";
import { triggerHaptic } from "@/services/haptics";
import { notify, confirmAction } from "@/services/dialogs";
import { SettingsSection, SettingsRow, SettingsChoice } from "@/components/SettingsList";
import { useTheme, type ThemePreference } from "@/services/theme";
import { HELP_LIMIT_URL } from "@/legal/content";
import {
  LocationMode,
  DEFAULT_LOCATION_MODE,
  getLocationMode,
} from "@/services/location";

const LOCATION_LABELS: Record<LocationMode, string> = {
  auto: "Automatisch",
  manual: "Nur Check-in",
  off: "Aus",
};

const THEME_OPTIONS: {
  key: ThemePreference;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
}[] = [
  { key: "system", label: "System", icon: "phone-portrait-outline" },
  { key: "light", label: "Hell", icon: "sunny-outline" },
  { key: "dark", label: "Dunkel", icon: "moon-outline" },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { preference, setPreference } = useTheme();
  const [locationMode, setLocationModeState] = useState<LocationMode>(DEFAULT_LOCATION_MODE);
  const [deleting, setDeleting] = useState(false);

  // Bei jedem Betreten neu lesen: der Modus wird auf dem Unterschirm geändert
  // und der Wert steht hier in der Zeile.
  useFocusEffect(
    useCallback(() => {
      getLocationMode().then(setLocationModeState);
    }, [])
  );

  const handleLogout = () => {
    confirmAction(
      "Abmelden?",
      "Möchtest du dich wirklich abmelden?",
      async () => {
        try {
          await triggerHaptic("medium");
          await logout();
        } catch (error) {
          await triggerHaptic("error");
          console.error("Failed to logout:", error);
        }
      },
      "Abmelden"
    );
  };

  const handleDeleteAccount = () => {
    confirmAction(
      "Konto endgültig löschen?",
      "Dein Konto und alle zugehörigen Daten (Statistiken, Freundschaften, Nachrichten) werden unwiderruflich gelöscht. Das kann nicht rückgängig gemacht werden.",
      async () => {
        // Die eigene Id kommt aus der Sitzung; ist sie aus irgendeinem Grund
        // nicht da, lieber einmal nachfragen als eine kaputte URL schicken.
        const userId = user?.id || (await apiService.getCurrentUser().catch(() => null))?.id;
        if (!userId) {
          notify("Fehler", "Dein Konto konnte nicht ermittelt werden. Bitte melde dich neu an.");
          return;
        }

        setDeleting(true);
        try {
          await triggerHaptic("medium");
          await apiService.deleteAccount(userId);
          await logout();
        } catch (error) {
          await triggerHaptic("error");
          notify(
            "Fehler",
            "Konto konnte nicht gelöscht werden. Bitte stelle sicher, dass du mit dem Internet verbunden bist, und versuche es erneut."
          );
          console.error("Failed to delete account:", error);
        } finally {
          setDeleting(false);
        }
      },
      "Endgültig löschen"
    );
  };

  return (
    <View className="flex-1 bg-bg">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pt-5 pb-16"
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full self-center" style={{ maxWidth: 640 }}>
          <SettingsSection title="Konto">
            <SettingsRow
              icon="person-outline"
              label="Profil bearbeiten"
              hint="Profilbild, Anzeigename, Erfolge"
              onPress={() => {
                triggerHaptic("light");
                router.push("/profile");
              }}
            />
            <SettingsRow
              icon="key-outline"
              label="Passwort ändern"
              hint="Meldet alle anderen Geräte ab"
              last
              onPress={() => {
                triggerHaptic("light");
                router.push("/settings/password");
              }}
            />
          </SettingsSection>

          <SettingsSection
            title="Datenschutz & Standort"
            footer="Dein Standort wird nur mit deinen Freunden und Mitgliedern deiner Gruppen geteilt — niemals mit Fremden."
          >
            <SettingsRow
              icon="location-outline"
              label="Standort"
              value={LOCATION_LABELS[locationMode]}
              onPress={() => {
                triggerHaptic("light");
                router.push("/settings/location");
              }}
            />
            <SettingsRow
              icon="ban-outline"
              label="Blockierte Nutzer"
              hint="Blockierungen ansehen und aufheben"
              onPress={() => {
                triggerHaptic("light");
                router.push("/settings/blocked");
              }}
            />
            <SettingsRow
              icon="shield-checkmark-outline"
              label="Datenschutzerklärung"
              last
              onPress={() => {
                triggerHaptic("light");
                router.push("/legal/privacy");
              }}
            />
          </SettingsSection>

          <SettingsSection title="Rechtliches">
            {/* Impressum zuerst: § 5 DDG verlangt, dass es leicht erkennbar
                und unmittelbar erreichbar ist. */}
            <SettingsRow
              icon="business-outline"
              label="Impressum"
              hint="Anbieterkennzeichnung"
              onPress={() => {
                triggerHaptic("light");
                router.push("/legal/imprint");
              }}
            />
            <SettingsRow
              icon="reader-outline"
              label="Nutzungsbedingungen"
              onPress={() => {
                triggerHaptic("light");
                router.push("/legal/terms");
              }}
            />
            <SettingsRow
              icon="document-text-outline"
              label="Lizenzen & Open Source"
              hint="Verwendete freie Software"
              last
              onPress={() => {
                triggerHaptic("light");
                router.push("/settings/licenses");
              }}
            />
          </SettingsSection>

          <SettingsSection
            title="Darstellung"
            footer="„System“ folgt der Einstellung deines Geräts und wechselt mit, wenn es abends auf dunkel schaltet."
          >
            <SettingsChoice
              options={THEME_OPTIONS}
              value={preference}
              onChange={(next) => {
                triggerHaptic("light");
                setPreference(next);
              }}
              last
            />
          </SettingsSection>

          {/* Abgesetzt und visuell abgegrenzt: beides ist nicht rückgängig zu
              machen — die Abmeldung kostet nur einen neuen Login, die Löschung
              alles. Sie stehen deshalb ganz unten und nicht zwischen den
              harmlosen Zeilen. */}
          <View className="border-t border-line pt-7 mt-1">
            <SettingsSection
              title="Gefahrenzone"
              footer="Das Löschen entfernt Statistiken, Freundschaften und Nachrichten unwiderruflich."
            >
              <SettingsRow
                icon="log-out-outline"
                label="Abmelden"
                danger
                onPress={handleLogout}
              />
              <SettingsRow
                icon="trash-outline"
                label="Konto endgültig löschen"
                danger
                busy={deleting}
                last
                onPress={handleDeleteAccount}
              />
            </SettingsSection>
          </View>

          <View className="items-center mt-2">
            <Text className="text-content-faint text-[10px] font-bold text-center">
              TrinkDuell · Bitte trink verantwortungsvoll
            </Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                Linking.openURL(HELP_LIMIT_URL).catch(() => {});
              }}
              accessibilityRole="link"
              className="mt-1.5 py-1 px-2"
            >
              <Text className="text-accent-ink text-[10px] font-bold underline text-center">
                Hilfe & Infos: BZgA „Kenn dein Limit“ (kenn-dein-limit.de)
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
