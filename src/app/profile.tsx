import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { apiService } from "@/services/api";
import { useAuth } from "./_layout";
import { User, Drink, DrinkLog } from "@/services/mockData";
import { Avatar } from "@/components/Avatar";
import { uploadImage } from "@/services/upload";
import { triggerHaptic } from "@/services/haptics";
import { notify } from "@/services/dialogs";
import { ACHIEVEMENTS } from "@/services/achievements";
import { useThemeColors } from "@/services/theme";
import { KeyboardSafe } from "@/components/KeyboardSafe";
import { Badge, SectionHeader, StickerSurface } from "@/components/ui";

const getCategoryIcon = (cat: string): "beer" | "wine" | "wine-outline" | "flask" | "water" => {
  switch (cat) {
    case "Bier": return "beer";
    case "Wein": return "wine";
    case "Sekt": return "wine-outline";
    case "Schnaps": return "flask";
    case "Mischgetränk": return "wine";
    default: return "water";
  }
};

export default function ProfileScreen() {
  const c = useThemeColors();
  const { updateUserContext } = useAuth();
  const [dbUser, setDbUser] = useState<User | null>(null);
  const [logs, setLogs] = useState<DrinkLog[]>([]);
  const [drinks, setDrinks] = useState<Drink[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const currentUser = await apiService.getCurrentUser();
      if (!currentUser) {
        console.warn("User not found on profile screen, aborting.");
        return;
      }
      const [myLogs, allDrinks] = await Promise.all([
        apiService.getDrinkLogs(),
        apiService.getDrinks(),
      ]);

      setDbUser(currentUser);
      setEditedName(currentUser.name);
      // Seit dem 21.08.2026 liefert /logs nur noch die eigenen Eintraege,
      // bereits neueste zuerst — Filtern und Sortieren entfaellt hier.
      setLogs(myLogs);
      setDrinks(allDrinks);
    } catch (e) {
      console.error("Failed to load profile data:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Helper to convert local URI to Base64 (AsyncStorage persistence)
  const uriToBase64 = async (uri: string): Promise<string> => {
    const response = await fetch(uri);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const handlePickAvatar = async () => {
    if (!dbUser) return;
    await triggerHaptic("light");

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      notify("Galerie", "Galerie-Rechte werden benötigt, um ein Profilbild zu ändern!");
      return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });

      if (result.canceled) return;

      setLoading(true);
      const pickedUri = result.assets[0].uri;

      // Bevorzugt in den Objektspeicher: bisher landete jedes Profilbild
      // als Base64-Block in der Datenbank und wurde damit in JEDER
      // Nutzerliste mitgeschleppt. Kann der Server das nicht (keine
      // R2-Zugangsdaten), bleibt der alte Weg als Rückfall — sonst hätten
      // Bestandsserver plötzlich keine Profilbilder mehr.
      let avatarUrl: string;
      const uploadConfig = await apiService.getUploadConfig();

      if (uploadConfig.enabled) {
        const publicUrl = await uploadImage(pickedUri, "avatar");
        const saved = await apiService.setAvatarUrl(dbUser.id, publicUrl);
        avatarUrl = saved.avatarUrl;
      } else {
        // ImagePicker's own base64 output is more reliable across platforms
        // than re-reading the picked URI via fetch/blob; only fall back to
        // that if ImagePicker didn't provide it.
        let base64Data = result.assets[0].base64 || "";
        if (!base64Data) {
          try {
            base64Data = await uriToBase64(pickedUri);
          } catch (e) {
            console.warn("Base64 conversion failed, using direct URI:", e);
          }
        }

        const uploadResult = await apiService.uploadAvatar(
          dbUser.id,
          pickedUri,
          base64Data || undefined
        );
        avatarUrl = uploadResult.avatarUrl;
      }

      const updatedUser = { ...dbUser, avatar: avatarUrl };
      setDbUser(updatedUser);
      updateUserContext(updatedUser);
    } catch (error) {
      console.error("Avatar pick failed:", error);
      await triggerHaptic("error");
      // Vorher endete der Fehler NUR in der Konsole: die App zeigte nichts an,
      // das Bild blieb einfach beim alten. Aus Nutzersicht "geht nicht", ohne
      // jeden Hinweis worauf.
      notify(
        "Profilbild",
        error instanceof Error && error.message
          ? error.message
          : "Das Bild konnte nicht gespeichert werden. Bist du mit dem Internet verbunden?"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveName = async () => {
    if (!editedName.trim() || !dbUser) {
      await triggerHaptic("error");
      notify("Fehler", "Name darf nicht leer sein!");
      return;
    }

    try {
      await triggerHaptic("success");
      const updatedUser = { ...dbUser, name: editedName.trim() };
      await apiService.updateUser(updatedUser);
      setDbUser(updatedUser);
      updateUserContext(updatedUser);
      setIsEditingName(false);
    } catch (e) {
      await triggerHaptic("error");
      console.error("Failed to update name:", e);
      // The server rejects a name that is already taken, too short/long, or
      // contains disallowed characters. Without this the rename just silently
      // did nothing and the old name stayed on screen.
      notify("Fehler", e instanceof Error ? e.message : "Name konnte nicht geändert werden.");
    }
  };

  const handleDeleteLog = async (logId: string) => {
    try {
      await triggerHaptic("medium");
      await apiService.deleteDrinkLog(logId);

      const [currentUser, myLogs] = await Promise.all([
        apiService.getCurrentUser(),
        apiService.getDrinkLogs(),
      ]);
      setDbUser(currentUser);
      updateUserContext(currentUser);
      setLogs(myLogs);
    } catch (e) {
      console.error("Failed to delete log:", e);
    }
  };

  if (loading && !dbUser) {
    return (
      <View className="flex-1 bg-bg items-center justify-center">
        <ActivityIndicator size="large" color={c.accent} />
      </View>
    );
  }

  if (!dbUser) {
    return (
      <View className="flex-1 bg-bg items-center justify-center px-8">
        <Ionicons name="person-outline" size={32} color={c.contentFaint} />
        <Text className="text-content-faint text-xs font-bold mt-3 text-center">
          Dein Profil konnte nicht geladen werden.
        </Text>
      </View>
    );
  }

  return (
    <KeyboardSafe>
      <View className="flex-1 bg-bg">
        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pt-4 pb-16"
          showsVerticalScrollIndicator={false}
        >
          <View className="w-full self-center" style={{ maxWidth: 640 }}>
            {/* Profil-Sticker */}
            <StickerSurface tone="sun" radius="sheet" tilt={-0.6} className="items-center p-5 mb-7">
              <TouchableOpacity
                onPress={handlePickAvatar}
                accessibilityLabel="Profilbild ändern"
                className="relative mb-3"
              >
                <Avatar
                  uri={dbUser.avatar}
                  name={dbUser.name}
                  size={84}
                  className="border-2 border-ink"
                />
                <View
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full items-center justify-center"
                  style={{
                    backgroundColor: c.accent,
                    borderWidth: 2,
                    borderColor: c.ink,
                  }}
                >
                  <Ionicons name="camera" size={15} color={c.onAccent} />
                </View>
              </TouchableOpacity>

              {isEditingName ? (
                <View className="flex-row items-center px-2 mb-2 w-full gap-2">
                  <TextInput
                    value={editedName}
                    onChangeText={setEditedName}
                    maxLength={20}
                    autoFocus
                    onSubmitEditing={handleSaveName}
                    accessibilityLabel="Anzeigename"
                    className="bg-surface rounded-sticker px-3.5 py-2.5 text-content font-body-bold text-base text-center flex-1"
                    style={{ borderWidth: 2, borderColor: c.ink, minHeight: 44 }}
                  />
                  <TouchableOpacity
                    onPress={handleSaveName}
                    accessibilityLabel="Namen speichern"
                    className="w-11 h-11 rounded-sticker items-center justify-center"
                    style={{
                      backgroundColor: c.accent2,
                      borderWidth: 2,
                      borderColor: c.ink,
                    }}
                  >
                    <Ionicons name="checkmark" size={20} color={c.onAccent2} />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => setIsEditingName(true)}
                  accessibilityLabel="Anzeigename ändern"
                  className="flex-row items-center py-1 gap-1.5"
                >
                  <Text className="font-display-bold text-2xl" style={{ color: c.onSticker }}>
                    {dbUser.name || "Gast"}
                  </Text>
                  <Ionicons name="pencil" size={16} color={c.onSticker} />
                </TouchableOpacity>
              )}

              <Text className="font-body-semibold text-sm mb-3" style={{ color: c.onSticker }}>
                @{(dbUser.name || "gast").toLowerCase().replace(/\s+/g, "_")}
              </Text>

              <Badge
                tone="mint"
                icon="ribbon"
                label={`Stufe ${dbUser.currentLevel || dbUser.level || 1} · ${dbUser.title || "Neuling"}`}
              />
            </StickerSurface>

            {/* Erfolge */}
            <SectionHeader title="Erfolge & Badges" />
            <View className="flex-row flex-wrap mb-7 justify-between">
              {ACHIEVEMENTS.map((ach) => {
                const isUnlocked = (dbUser.achievements || []).some((a) => a.id === ach.id);
                return (
                  <View key={ach.id} className="w-[48%] mb-3">
                    <StickerSurface
                      tone={isUnlocked ? "surface" : "surfaceAlt"}
                      shadow={isUnlocked ? 2 : 0}
                      className={`p-3.5 items-center justify-center ${isUnlocked ? "" : "opacity-50"}`}
                      style={{ minHeight: 112 }}
                    >
                      <View
                        className="w-10 h-10 rounded-full items-center justify-center mb-2"
                        style={{
                          backgroundColor: isUnlocked ? c.stickerSun : c.surface,
                          borderWidth: 2,
                          borderColor: c.ink,
                        }}
                      >
                        <Ionicons
                          name={ach.icon as keyof typeof Ionicons.glyphMap}
                          size={20}
                          color={isUnlocked ? c.onSticker : c.contentMuted}
                        />
                      </View>
                      <Text
                        className="text-content font-body-bold text-xs text-center mb-0.5"
                        numberOfLines={1}
                      >
                        {ach.name}
                      </Text>
                      <Text
                        className="text-content-muted font-body text-xs text-center leading-4"
                        numberOfLines={2}
                      >
                        {ach.criteria}
                      </Text>
                    </StickerSurface>
                  </View>
                );
              })}
            </View>

            {/* Konsum-Verlauf */}
            <SectionHeader title="Konsum-Verlauf" />
            {logs.length === 0 ? (
              <StickerSurface tone="surface" shadow={2} className="p-5 items-center">
                <Text className="text-content-muted font-body text-sm">
                  Noch keine Getränke eingetragen.
                </Text>
              </StickerSurface>
            ) : (
              <StickerSurface tone="surface" shadow={2} className="px-4">
                {logs.slice(0, 15).map((log, idx, arr) => {
                  const drink = drinks.find((d) => d.id === log.drinkId);
                  if (!drink) return null;
                  const logTime = new Date(log.timestamp);
                  const formattedTime = `${logTime.getHours().toString().padStart(2, "0")}:${logTime
                    .getMinutes()
                    .toString()
                    .padStart(2, "0")}`;
                  const isLast = idx === arr.length - 1;

                  return (
                    <View
                      key={log.id}
                      className="py-3 flex-row justify-between items-center"
                      style={[
                        { minHeight: 56 },
                        !isLast ? { borderBottomWidth: 1, borderBottomColor: c.line } : undefined,
                      ]}
                    >
                      <View className="flex-row items-center flex-1 gap-3">
                        <View
                          className="w-9 h-9 rounded-full items-center justify-center"
                          style={{
                            backgroundColor: drink.abv > 0 ? c.stickerPink : c.stickerMint,
                            borderWidth: 1.5,
                            borderColor: c.ink,
                          }}
                        >
                          <Ionicons
                            name={getCategoryIcon(drink.category)}
                            size={16}
                            color={c.onSticker}
                          />
                        </View>
                        <View className="flex-1 pr-2">
                          <Text className="text-content font-body-bold text-base" numberOfLines={1}>
                            {drink.name}
                          </Text>
                          <Text className="text-content-muted font-body text-xs mt-0.5">
                            {drink.volume} ml · {drink.abv}% · {formattedTime} Uhr
                          </Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        onPress={() => handleDeleteLog(log.id)}
                        accessibilityLabel={`${drink.name} aus dem Verlauf löschen`}
                        className="w-11 h-11 items-center justify-center"
                      >
                        <Ionicons name="trash" size={18} color={c.danger} />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </StickerSurface>
            )}
          </View>
        </ScrollView>
      </View>
    </KeyboardSafe>
  );
}
