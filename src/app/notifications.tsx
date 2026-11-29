import React, { useState, useEffect } from "react";
import { Text, View, ScrollView, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import { apiService } from "@/services/api";
import { triggerHaptic } from "@/services/haptics";
import { User, Group } from "@/services/mockData";
import { Ionicons } from "@expo/vector-icons";
import { Avatar } from "@/components/Avatar";
import { useThemeColors } from "@/services/theme";
import { Button, StickerSurface } from "@/components/ui";

interface RequestItem {
  group: Group;
  user: User;
}

export default function NotificationsScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRequests = async () => {
    try {
      const currentUser = await apiService.getCurrentUser();
      const allGroups = await apiService.getGroups();
      const allUsers = await apiService.getUsers();

      const adminGroups = allGroups.filter((g) => g.adminId === currentUser.id);

      const items: RequestItem[] = [];
      adminGroups.forEach((group) => {
        if (group.pendingUserIds && group.pendingUserIds.length > 0) {
          group.pendingUserIds.forEach((pUserId) => {
            const user = allUsers.find((u) => u.id === pUserId);
            if (user) {
              items.push({ group, user });
            }
          });
        }
      });

      setRequests(items);
    } catch (error) {
      console.error("Failed to load notifications:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleAction = async (groupId: string, targetUserId: string, accept: boolean) => {
    try {
      await triggerHaptic(accept ? "success" : "light");
      await apiService.handleJoinRequest(groupId, targetUserId, accept);
      await loadRequests();
    } catch (error) {
      await triggerHaptic("error");
      console.error("Failed to process request:", error);
    }
  };

  return (
    <View className="flex-1 bg-bg px-6 py-6 justify-center">
      <View className="flex-1 max-w-md w-full mx-auto justify-center pt-8">
        <Text className="text-content font-display-bold text-3xl text-center mb-1">
          Anfragen
        </Text>
        <Text className="text-content-muted font-body-medium text-sm mb-6 text-center">
          Gruppen-Beitrittsanfragen
        </Text>

        <StickerSurface tone="surface" radius="sheet" className="p-5 mb-6 flex-1 max-h-[450px]">
          {loading ? (
            <View className="flex-1 items-center justify-center">
              <Text className="text-content-muted font-body-medium text-sm">Lade Anfragen…</Text>
            </View>
          ) : requests.length === 0 ? (
            <View className="flex-1 items-center justify-center">
              <StickerSurface tone="mint" radius="pill" shadow={2} className="w-16 h-16 items-center justify-center mb-4">
                <Ionicons name="mail-open" size={30} color={c.onSticker} />
              </StickerSurface>
              <Text className="text-content font-display text-lg text-center mb-1">
                Alles erledigt!
              </Text>
              <Text className="text-content-muted font-body text-sm text-center">
                Gerade gibt es keine offenen Beitrittsanfragen.
              </Text>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
              <Text className="text-content-muted font-body-semibold text-xs mb-3">
                Ausstehend ({requests.length})
              </Text>

              {requests.map((item, idx) => (
                <StickerSurface
                  key={`${item.group.id}-${item.user.id}-${idx}`}
                  tone="surfaceAlt"
                  shadow={2}
                  className="p-3.5 mb-3 flex-row items-center justify-between"
                >
                  <View className="flex-row items-center flex-1 mr-2">
                    <Avatar
                      uri={item.user.avatar}
                      name={item.user.name}
                      size={42}
                      className="border-2 border-ink"
                    />
                    <View className="ml-3 flex-1">
                      <Text className="text-content font-body-bold text-sm" numberOfLines={1}>
                        {item.user.name}
                      </Text>
                      <Text className="text-accent-ink font-body-semibold text-xs mt-0.5" numberOfLines={1}>
                        will „{item.group.name}“ beitreten
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row gap-2">
                    <TouchableOpacity
                      onPress={() => handleAction(item.group.id, item.user.id, true)}
                      accessibilityLabel="Annehmen"
                      className="w-11 h-11 rounded-sticker items-center justify-center"
                      style={{
                        backgroundColor: c.stickerMint,
                        borderWidth: 2,
                        borderColor: c.ink,
                      }}
                    >
                      <Ionicons name="checkmark" size={20} color={c.onSticker} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleAction(item.group.id, item.user.id, false)}
                      accessibilityLabel="Ablehnen"
                      className="w-11 h-11 rounded-sticker items-center justify-center"
                      style={{
                        backgroundColor: c.surface,
                        borderWidth: 2,
                        borderColor: c.ink,
                      }}
                    >
                      <Ionicons name="close" size={20} color={c.danger} />
                    </TouchableOpacity>
                  </View>
                </StickerSurface>
              ))}
            </ScrollView>
          )}
        </StickerSurface>

        <Button
          label="Schließen"
          variant="neutral"
          onPress={() => {
            triggerHaptic("light");
            router.back();
          }}
        />
      </View>
    </View>
  );
}
