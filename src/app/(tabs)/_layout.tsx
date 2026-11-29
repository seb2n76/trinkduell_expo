import React, { useState, useEffect, useCallback, useRef } from "react";
import { Tabs, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  View,
  Text,
  TouchableOpacity,
  Dimensions,
  Animated,
  ScrollView,
} from "react-native";
import { apiService } from "@/services/api";
import { usePolling } from "@/services/polling";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { triggerHaptic } from "@/services/haptics";
import { User } from "@/services/mockData";
import { Avatar } from "@/components/Avatar";
import { useUnread } from "@/components/UnreadProvider";
import { useThemeColors } from "@/services/theme";
import { BrandLogo, StickerSurface, useStickerShadow } from "@/components/ui";

export { ErrorBoundary } from "@/components/ErrorScreen";

const { width: screenWidth } = Dimensions.get("window");
const drawerWidth = screenWidth < 800 ? Math.min(screenWidth * 0.82, 340) : screenWidth * 0.35;

function DrawerLink({
  icon,
  iconBg,
  label,
  hint,
  badge,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconBg: string;
  label: string;
  hint: string;
  badge?: number;
  onPress: () => void;
}) {
  const c = useThemeColors();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="link"
      accessibilityLabel={label}
      className="mb-3"
    >
      <StickerSurface tone="surface" shadow={2} className="p-3.5 flex-row items-center">
        <View
          style={{
            backgroundColor: iconBg,
            borderWidth: 2,
            borderColor: c.ink,
          }}
          className="w-11 h-11 rounded-full items-center justify-center"
        >
          <Ionicons name={icon} size={20} color={c.onSticker} />
        </View>
        <View className="flex-1 ml-3">
          <Text className="text-content font-display text-base">{label}</Text>
          <Text className="text-content-muted font-body text-xs mt-0.5">{hint}</Text>
        </View>
        {badge && badge > 0 ? (
          <View
            style={{
              backgroundColor: c.accent,
              borderWidth: 2,
              borderColor: c.ink,
            }}
            className="min-w-[24px] h-[24px] rounded-full items-center justify-center px-1.5 mr-2"
          >
            <Text className="text-xs font-body-bold" style={{ color: c.onAccent }}>
              {badge > 99 ? "99+" : badge}
            </Text>
          </View>
        ) : null}
        <Ionicons name="chevron-forward" size={18} color={c.contentMuted} />
      </StickerSurface>
    </TouchableOpacity>
  );
}

export default function TabsLayout() {
  const c = useThemeColors();
  const btnShadow = useStickerShadow(2);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { unread } = useUnread();

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [dbUser, setDbUser] = useState<User | null>(null);
  const [notificationCount, setNotificationCount] = useState(0);

  const drawerAnim = useRef(new Animated.Value(0)).current;

  const loadNotificationCount = useCallback(async () => {
    try {
      const userRes = await apiService.getCurrentUser();
      const groupsRes = await apiService.getGroups();
      const adminGroups = groupsRes.filter((g) => g.adminId === userRes.id);
      setNotificationCount(
        adminGroups.reduce((sum, g) => sum + (g.pendingUserIds?.length || 0), 0)
      );
    } catch (error) {
      console.error("Failed to load notifications count in layout:", error);
    }
  }, []);

  useEffect(() => {
    loadNotificationCount();
  }, [loadNotificationCount]);

  usePolling(loadNotificationCount, 15000);

  const openDrawer = async () => {
    setIsDrawerOpen(true);
    Animated.timing(drawerAnim, {
      toValue: 1,
      duration: 280,
      useNativeDriver: true,
    }).start();

    try {
      setDbUser(await apiService.getCurrentUser());
    } catch (e) {
      console.error("Failed to load user for drawer:", e);
    }
  };

  const closeDrawer = () => {
    Animated.timing(drawerAnim, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true,
    }).start(() => setIsDrawerOpen(false));
  };

  const toggleDrawer = () => {
    if (isDrawerOpen) closeDrawer();
    else openDrawer();
  };

  const goTo = (pfad: string) => {
    triggerHaptic("light");
    closeDrawer();
    router.push(pfad as never);
  };

  const drawerTranslateX = drawerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-drawerWidth, 0],
  });

  const drawerOpacity = drawerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  return (
    <View className="flex-1 bg-bg">
      <Tabs
        screenOptions={{
          tabBarStyle: {
            backgroundColor: c.surface,
            borderTopWidth: 2,
            borderTopColor: c.ink,
            height: insets.bottom > 0 ? 64 + insets.bottom : 70,
            paddingBottom: insets.bottom > 0 ? insets.bottom : 8,
            paddingTop: 6,
          },
          tabBarLabelStyle: {
            fontFamily: "Figtree_600SemiBold",
            fontSize: 12,
          },
          tabBarActiveTintColor: c.accentInk,
          tabBarInactiveTintColor: c.contentFaint,
          headerStyle: {
            backgroundColor: c.bg,
          },
          headerShadowVisible: false,
          headerTitleAlign: "center",
          headerTitleStyle: {
            color: c.content,
            fontFamily: "Fredoka_700Bold",
            fontSize: 22,
          },
          headerLeft: () => (
            <TouchableOpacity
              onPress={toggleDrawer}
              accessibilityLabel="Menü öffnen"
              className="ml-4 w-11 h-11 rounded-full items-center justify-center relative"
              style={[btnShadow, { backgroundColor: c.surface }]}
            >
              <Ionicons name="menu" size={22} color={c.content} />
              {unread.total > 0 && (
                <View
                  style={{
                    backgroundColor: c.accent,
                    borderWidth: 2,
                    borderColor: c.ink,
                  }}
                  className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] rounded-full items-center justify-center px-1"
                >
                  <Text className="text-xs font-body-bold text-center" style={{ color: c.onAccent }}>
                    {unread.total > 99 ? "99+" : unread.total}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          ),
          headerRight: () => (
            <TouchableOpacity
              onPress={() => router.push("/notifications")}
              accessibilityLabel="Benachrichtigungen"
              className="mr-4 w-11 h-11 rounded-full items-center justify-center relative"
              style={[btnShadow, { backgroundColor: c.surface }]}
            >
              <Ionicons name="notifications" size={21} color={c.content} />
              {notificationCount > 0 && (
                <View
                  style={{
                    backgroundColor: c.danger,
                    borderWidth: 2,
                    borderColor: c.ink,
                  }}
                  className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] rounded-full items-center justify-center px-1"
                >
                  <Text className="text-xs font-body-bold text-white text-center">
                    {notificationCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          ),
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "TrinkDuell",
            tabBarLabel: "Start",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="beer" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="feed"
          options={{
            title: "Feed",
            tabBarLabel: "Feed",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="chatbubbles" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="games"
          options={{
            title: "Spiele",
            tabBarLabel: "Spiele",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="dice" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="scoreboard"
          options={{
            title: "Rangliste",
            tabBarLabel: "Rangliste",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="podium" size={size} color={color} />
            ),
          }}
        />
      </Tabs>

      {/* ==========================================
          MENÜ — Sprungbrett, keine Inhalte
          ========================================== */}
      {isDrawerOpen && (
        <View
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 }}
          pointerEvents="auto"
        >
          <Animated.View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "rgba(0, 0, 0, 0.5)",
              opacity: drawerOpacity,
            }}
          >
            <TouchableOpacity className="flex-1" activeOpacity={1} onPress={closeDrawer} />
          </Animated.View>

          <Animated.View
            style={{
              transform: [{ translateX: drawerTranslateX }],
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: drawerWidth,
              borderRightWidth: 2,
              borderRightColor: c.ink,
            }}
            className="bg-bg"
          >
            <View className="flex-1 pt-12 pb-6 px-5 bg-bg">
              <View className="flex-row justify-between items-center mb-6">
                <BrandLogo size="sm" />
                <TouchableOpacity
                  onPress={closeDrawer}
                  accessibilityLabel="Menü schließen"
                  className="w-11 h-11 rounded-full items-center justify-center"
                  style={[btnShadow, { backgroundColor: c.surface }]}
                >
                  <Ionicons name="close" size={22} color={c.content} />
                </TouchableOpacity>
              </View>

              <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
                <TouchableOpacity
                  onPress={() => goTo("/profile")}
                  activeOpacity={0.85}
                  accessibilityRole="link"
                  accessibilityLabel="Profil öffnen"
                  className="mb-6"
                >
                  <StickerSurface tone="sun" radius="sheet" tilt={-1} className="p-4 flex-row items-center">
                    <Avatar
                      uri={dbUser?.avatar}
                      name={dbUser?.name}
                      size={48}
                      className="border-2 border-ink"
                    />
                    <View className="flex-1 ml-3.5">
                      <Text
                        className="font-display-bold text-lg"
                        style={{ color: c.onSticker }}
                        numberOfLines={1}
                      >
                        {dbUser?.name || "Gast"}
                      </Text>
                      <Text
                        className="font-body-semibold text-xs mt-0.5"
                        style={{ color: c.onSticker }}
                      >
                        Stufe {dbUser?.currentLevel || dbUser?.level || 1} ·{" "}
                        {dbUser?.title || "Neuling"}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={c.onSticker} />
                  </StickerSurface>
                </TouchableOpacity>

                <DrawerLink
                  icon="people"
                  iconBg={c.stickerSky}
                  label="Freunde"
                  hint="Freunde, Gruppen & Events"
                  badge={unread.total}
                  onPress={() => goTo("/friends")}
                />

                <DrawerLink
                  icon="settings"
                  iconBg={c.stickerPink}
                  label="Einstellungen"
                  hint="Konto, Darstellung & Rechtliches"
                  onPress={() => goTo("/settings")}
                />

                <DrawerLink
                  icon="help-circle"
                  iconBg={c.stickerMint}
                  label="Hilfe & Feedback"
                  hint="Häufige Fragen und Kontakt"
                  onPress={() => goTo("/help")}
                />

                {dbUser?.isModerator && (
                  <DrawerLink
                    icon="shield-checkmark"
                    iconBg={c.stickerSun}
                    label="Admin-Konsole"
                    hint="Alles steuern & moderieren"
                    onPress={() => goTo("/admin")}
                  />
                )}
              </ScrollView>
            </View>
          </Animated.View>
        </View>
      )}
    </View>
  );
}
