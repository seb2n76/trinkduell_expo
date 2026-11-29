import React, { useState, useCallback, useMemo } from "react";
import { Text, View, FlatList, TouchableOpacity, RefreshControl } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { apiService, type ScoreboardPeriod, type ScoreboardRow } from "@/services/api";
import { triggerHaptic } from "@/services/haptics";
import { Ionicons } from "@expo/vector-icons";
import Animated, { LinearTransition } from "react-native-reanimated";
import { ScoreboardPodiumSkeleton, ScoreboardRowSkeleton } from "@/components/Skeleton";
import { usePolling } from "@/services/polling";
import { useThemeColors } from "@/services/theme";
import { StickerSurface, useStickerShadow } from "@/components/ui";

type SortCriteriaType = "count" | "alcohol";

function initials(name: string): string {
  const parts = name.trim().split(/[\s_-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase() || "?";
}

export default function ScoreboardScreen() {
  const c = useThemeColors();
  const blockShadow = useStickerShadow(3);
  const isFocused = useIsFocused();
  const [rows, setRows] = useState<ScoreboardRow[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [period, setPeriod] = useState<ScoreboardPeriod>("this_month");
  const [sortCriteria, setSortCriteria] = useState<SortCriteriaType>("count");
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

  const loadData = useCallback(
    async (isPullToRefresh = false) => {
      if (isPullToRefresh) setRefreshing(true);

      try {
        const [scoreboard, me] = await Promise.all([
          apiService.getScoreboard(period),
          apiService.getCurrentUser().catch(() => null),
        ]);
        setRows(scoreboard);
        if (me) setMeId(me.id);
      } catch (error) {
        console.warn("Rangliste konnte nicht geladen werden:", error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [period]
  );

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  usePolling(() => loadData(), 15000, { enabled: isFocused });

  const handlePeriodChange = async (newPeriod: ScoreboardPeriod) => {
    if (period !== newPeriod) {
      await triggerHaptic("medium");
      setPeriod(newPeriod);
    }
  };

  const handleSortChange = async (newSort: SortCriteriaType) => {
    if (sortCriteria !== newSort) {
      await triggerHaptic("medium");
      setSortCriteria(newSort);
    }
  };

  const handleToggleExpand = async (userId: string) => {
    await triggerHaptic("light");
    setExpandedUserId((prev) => (prev === userId ? null : userId));
  };

  const processedUsers = useMemo(() => {
    return [...rows].sort((a, b) => {
      if (sortCriteria === "count") {
        if (b.periodCount !== a.periodCount) return b.periodCount - a.periodCount;
        return b.periodAlcoholGrams - a.periodAlcoholGrams;
      }
      if (b.periodAlcoholGrams !== a.periodAlcoholGrams) {
        return b.periodAlcoholGrams - a.periodAlcoholGrams;
      }
      return b.periodCount - a.periodCount;
    });
  }, [rows, sortCriteria]);

  const podiumUsers = processedUsers.slice(0, 3);
  const listUsers = processedUsers.slice(3);

  const getCategoryIcon = (category: string): keyof typeof Ionicons.glyphMap => {
    switch (category) {
      case "Bier":
        return "beer";
      case "Wein":
      case "Sekt":
      case "Mischgetränk":
        return "wine";
      case "Schnaps":
        return "flask";
      default:
        return "water";
    }
  };

  const displayName = (row: ScoreboardRow) => row.username || "Unbekannt";

  const renderBreakdown = (item: ScoreboardRow, onMint = false) => {
    const fg = onMint ? c.onSticker : c.content;
    const muted = onMint ? c.onSticker : c.contentMuted;
    return (
      <View
        className="mt-3 pt-3"
        style={{ borderTopWidth: 1.5, borderTopColor: onMint ? c.ink : c.line }}
      >
        <Text className="font-body-semibold text-xs mb-2" style={{ color: muted }}>
          Getränke-Aufteilung
        </Text>
        <View
          className="rounded-sticker p-3"
          style={{
            backgroundColor: onMint ? "rgba(255,255,255,0.45)" : c.surfaceAlt,
            borderWidth: 1.5,
            borderColor: onMint ? c.ink : c.line,
          }}
        >
          <View className="flex-row flex-wrap justify-between">
            {Object.entries(item.categoryTally).map(([cat, count]) => (
              <View
                key={cat}
                className="flex-row justify-between items-center w-[48%] py-1.5"
                style={{ borderBottomWidth: 1, borderBottomColor: onMint ? "rgba(27,26,23,0.15)" : c.line }}
              >
                <View className="flex-row items-center">
                  <Ionicons name={getCategoryIcon(cat)} size={14} color={fg} />
                  <Text className="font-body-medium text-xs ml-1.5" style={{ color: fg }}>
                    {cat}
                  </Text>
                </View>
                <Text className="font-body-bold text-xs" style={{ color: fg }}>
                  {count}×
                </Text>
              </View>
            ))}
          </View>

          <View
            className="flex-row justify-between items-center mt-2.5 pt-2"
            style={{ borderTopWidth: 1, borderTopColor: onMint ? "rgba(27,26,23,0.2)" : c.line }}
          >
            <Text className="font-body-medium text-xs" style={{ color: muted }}>
              Gesamtvolumen
            </Text>
            <Text className="font-body-bold text-xs" style={{ color: fg }}>
              {(item.periodVolume / 1000).toFixed(2)} l
            </Text>
          </View>

          <View className="flex-row justify-between items-center mt-1">
            <Text className="font-body-medium text-xs" style={{ color: muted }}>
              Kalorien
            </Text>
            <Text className="font-body-bold text-xs" style={{ color: fg }}>
              {item.periodCalories} kcal
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const expandedPodiumUser = podiumUsers.find((u) => u.id === expandedUserId);

  const renderPodiumSlot = (
    user: ScoreboardRow | undefined,
    place: 1 | 2 | 3,
    bgColor: string,
    blockHeight: number
  ) => {
    if (!user) return <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }} />;
    const name = displayName(user);
    const shortName = name.split(" ")[0];
    const valueLabel =
      sortCriteria === "count"
        ? `${user.periodCount} Stück`
        : `${user.periodAlcoholGrams.toFixed(1)} g`;

    return (
      // Die Spaltenbreite sitzt auf einer normalen View: Animated.View mit
      // `layout` verliert auf dem Web die flex-Angaben, dann waechst die Spalte
      // auf die volle Namensbreite und der Name ragt ueber den Nachbarblock.
      <View
        key={user.id}
        className="mx-1"
        style={{ flexGrow: place === 1 ? 1.15 : 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }}
      >
        <Animated.View
          layout={LinearTransition.springify().damping(15)}
          className="w-full items-center"
        >
          <TouchableOpacity
            onPress={() => handleToggleExpand(user.id)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`Platz ${place}: ${name}, Details anzeigen`}
            className="w-full items-center"
          >
            {place === 1 ? (
              <Ionicons name="trophy" size={22} color={c.accentInk} style={{ marginBottom: 2 }} />
            ) : (
              <View style={{ height: 24 }} />
            )}

            <View
              className="w-13 h-13 rounded-full items-center justify-center overflow-hidden mb-1.5"
              style={{
                width: 52,
                height: 52,
                backgroundColor: c.surface,
                borderWidth: 2,
                borderColor: c.ink,
              }}
            >
              {user.avatar ? (
                <Image
                  source={{ uri: user.avatar }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
              ) : (
                <Text className="font-display-bold text-base text-content">{initials(name)}</Text>
              )}
            </View>

            <Text
              className="text-content font-body-bold text-xs text-center mb-2 px-1 w-full"
              numberOfLines={1}
            >
              {shortName}
            </Text>

            <View
              className="w-full items-center pt-2.5 px-1"
              style={[
                blockShadow,
                {
                  height: blockHeight,
                  backgroundColor: bgColor,
                  borderTopLeftRadius: 12,
                  borderTopRightRadius: 12,
                  borderBottomLeftRadius: 4,
                  borderBottomRightRadius: 4,
                },
              ]}
            >
              <Text
                className="font-display-bold text-3xl leading-none"
                style={{ color: c.onSticker }}
              >
                {place}
              </Text>
              <Text
                className="font-body-bold text-xs mt-1 text-center"
                style={{ color: c.onSticker }}
                numberOfLines={1}
              >
                {valueLabel}
              </Text>
            </View>
          </TouchableOpacity>
        </Animated.View>
      </View>
    );
  };

  const renderHeader = () => (
    <View>
      {/* Zeitraum-Auswahl als runde Sticker-Pille */}
      <StickerSurface tone="surface" radius="pill" shadow={2} className="flex-row p-1 mb-3.5">
        {(["this_month", "last_month", "all"] as ScoreboardPeriod[]).map((p) => {
          const label =
            p === "this_month" ? "Dieser Monat" : p === "last_month" ? "Letzter Monat" : "Gesamt";
          const isActive = period === p;
          return (
            <TouchableOpacity
              key={p}
              onPress={() => handlePeriodChange(p)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`Zeitraum ${label}`}
              className="flex-1 py-2.5 rounded-full items-center justify-center"
              style={{
                minHeight: 40,
                backgroundColor: isActive ? c.content : "transparent",
              }}
            >
              <Text
                className="font-body-semibold text-xs"
                style={{ color: isActive ? c.bg : c.contentMuted }}
                numberOfLines={1}
              >
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </StickerSurface>

      {/* Sortier-Chips */}
      <View className="flex-row items-center gap-2.5 mb-5">
        <TouchableOpacity
          onPress={() => handleSortChange("count")}
          accessibilityRole="button"
          accessibilityState={{ selected: sortCriteria === "count" }}
          accessibilityLabel="Nach Anzahl der Getränke sortieren"
          className="flex-row items-center px-4 py-2 rounded-full"
          style={{
            minHeight: 40,
            backgroundColor: sortCriteria === "count" ? c.accent2 : c.surface,
            borderWidth: 2,
            borderColor: c.ink,
          }}
        >
          <Ionicons
            name="beer"
            size={15}
            color={sortCriteria === "count" ? c.onAccent2 : c.content}
          />
          <Text
            className="font-body-bold text-sm ml-1.5"
            style={{ color: sortCriteria === "count" ? c.onAccent2 : c.content }}
          >
            Anzahl
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => handleSortChange("alcohol")}
          accessibilityRole="button"
          accessibilityState={{ selected: sortCriteria === "alcohol" }}
          accessibilityLabel="Nach Alkoholmenge sortieren"
          className="flex-row items-center px-4 py-2 rounded-full"
          style={{
            minHeight: 40,
            backgroundColor: sortCriteria === "alcohol" ? c.accent2 : c.surface,
            borderWidth: 2,
            borderColor: c.ink,
          }}
        >
          <Ionicons
            name="flask"
            size={15}
            color={sortCriteria === "alcohol" ? c.onAccent2 : c.content}
          />
          <Text
            className="font-body-bold text-sm ml-1.5"
            style={{ color: sortCriteria === "alcohol" ? c.onAccent2 : c.content }}
          >
            Alkohol
          </Text>
        </TouchableOpacity>
      </View>

      {/* Laden */}
      {loading && processedUsers.length === 0 && (
        <View className="mt-2">
          <ScoreboardPodiumSkeleton />
          <Text className="text-content font-display text-lg mb-3">Weitere Plätze</Text>
          <ScoreboardRowSkeleton />
          <ScoreboardRowSkeleton />
          <ScoreboardRowSkeleton />
        </View>
      )}

      {/* Leerzustand */}
      {processedUsers.length === 0 && !loading && (
        <StickerSurface tone="surface" radius="sheet" className="py-12 px-6 my-4 items-center">
          <StickerSurface tone="sun" radius="pill" shadow={2} className="w-14 h-14 items-center justify-center mb-4">
            <Ionicons name="podium" size={26} color={c.onSticker} />
          </StickerSurface>
          <Text className="text-content font-display-bold text-xl text-center mb-1.5">
            Das Treppchen ist noch frei
          </Text>
          <Text className="text-content-muted font-body text-sm text-center leading-relaxed">
            Sobald das erste Getränk eingetragen wird, startet hier das Rennen.
          </Text>
        </StickerSurface>
      )}

      {/* Siegertreppchen (Plätze 2 · 1 · 3) */}
      {podiumUsers.length > 0 && (
        <View className="flex-row items-end justify-center gap-2 mt-1 mb-5">
          {renderPodiumSlot(podiumUsers[1], 2, c.stickerSky, 84)}
          {renderPodiumSlot(podiumUsers[0], 1, c.accent, 114)}
          {renderPodiumSlot(podiumUsers[2], 3, c.stickerSun, 68)}
        </View>
      )}

      {/* Aufgeklappte Details eines Podiums-Platzes */}
      {expandedPodiumUser ? (
        <StickerSurface tone="surface" shadow={2} className="p-4 mb-5">
          <View className="flex-row items-center justify-between">
            <Text className="text-content font-display text-lg">
              {displayName(expandedPodiumUser)}
            </Text>
            <Text className="text-content-muted font-body-semibold text-xs">
              Stufe {expandedPodiumUser.level || 1} · {expandedPodiumUser.title}
            </Text>
          </View>
          {renderBreakdown(expandedPodiumUser)}
        </StickerSurface>
      ) : null}

      {listUsers.length > 0 && (
        <Text className="text-content font-display text-lg mb-3">Ab Platz 4</Text>
      )}
    </View>
  );

  const renderRow = ({ item, index }: { item: ScoreboardRow; index: number }) => {
    const isSelf = item.id === meId;
    const isExpanded = expandedUserId === item.id;
    const realRank = index + 4;
    const fg = isSelf ? c.onSticker : c.content;
    const muted = isSelf ? c.onSticker : c.contentMuted;

    return (
      <Animated.View layout={LinearTransition.springify().damping(15)} className="mb-3">
        <StickerSurface tone={isSelf ? "mint" : "surface"} shadow={2} className="p-3.5">
          <TouchableOpacity
            onPress={() => handleToggleExpand(item.id)}
            accessibilityRole="button"
            accessibilityState={{ expanded: isExpanded }}
            accessibilityLabel={`Platz ${realRank}: ${displayName(item)}, ${item.periodCount} Getränke`}
            className="flex-row items-center"
            activeOpacity={0.8}
          >
            <Text
              className="font-display-bold text-xl w-8 text-center"
              style={{ color: fg }}
            >
              {realRank}
            </Text>

            <View
              className="w-10 h-10 rounded-full items-center justify-center overflow-hidden mx-2"
              style={{
                backgroundColor: c.surface,
                borderWidth: 2,
                borderColor: c.ink,
              }}
            >
              {item.avatar ? (
                <Image
                  source={{ uri: item.avatar }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
              ) : (
                <Text className="font-display-bold text-xs text-content">
                  {initials(displayName(item))}
                </Text>
              )}
            </View>

            <View className="flex-1 pr-2">
              <Text className="font-body-bold text-base" style={{ color: fg }} numberOfLines={1}>
                {displayName(item)}
                {isSelf ? " (du)" : ""}
              </Text>
              <Text className="font-body-medium text-xs mt-0.5" style={{ color: muted }}>
                Stufe {item.level || 1} · {item.title}
              </Text>
            </View>

            <View className="items-end mr-1.5">
              {sortCriteria === "count" ? (
                <>
                  <Text className="font-display-bold text-xl leading-tight" style={{ color: fg }}>
                    {item.periodCount}
                  </Text>
                  <Text className="font-body-medium text-xs" style={{ color: muted }}>
                    {item.periodAlcoholGrams.toFixed(1)} g
                  </Text>
                </>
              ) : (
                <>
                  <Text className="font-display-bold text-lg leading-tight" style={{ color: fg }}>
                    {item.periodAlcoholGrams.toFixed(1)} g
                  </Text>
                  <Text className="font-body-medium text-xs" style={{ color: muted }}>
                    {item.periodCount} Stück
                  </Text>
                </>
              )}
            </View>

            <Ionicons
              name={isExpanded ? "chevron-up" : "chevron-down"}
              size={18}
              color={muted}
            />
          </TouchableOpacity>

          {isExpanded ? renderBreakdown(item, isSelf) : null}
        </StickerSurface>
      </Animated.View>
    );
  };

  return (
    <View className="flex-1 bg-bg">
      <FlatList
        className="flex-1"
        // Rand nur am Inhalt: px-5 an der FlatList selbst landet auf dem Web
        // doppelt (aeussere und innere ScrollView) und frisst 40 px Breite.
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12 }}
        data={listUsers}
        keyExtractor={(item) => item.id}
        renderItem={renderRow}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={<View className="h-10" />}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={false}
        initialNumToRender={10}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            tintColor={c.accent}
            colors={[c.accent]}
            progressBackgroundColor={c.surface}
          />
        }
      />
    </View>
  );
}
