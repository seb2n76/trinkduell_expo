import React, { useState, useCallback, useRef } from "react";
import {
  Text,
  View,
  ScrollView,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Modal,
  Platform,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { apiService } from "@/services/api";
import { triggerHaptic } from "@/services/haptics";
import {
  User,
  FeedItem,
  FeedScope,
  Group,
  RadarEntry,
  ReportReason,
  REPORT_REASON_LABELS,
} from "@/services/mockData";
import { Ionicons } from "@expo/vector-icons";
import { Avatar } from "@/components/Avatar";
import { FriendsRadarSkeleton, FeedItemSkeleton } from "@/components/Skeleton";
import { useIsFocused } from "@react-navigation/native";
import { usePolling } from "@/services/polling";
import { useThemeColors, type ThemeColors } from "@/services/theme";
import { uploadImage } from "@/services/upload";
import { SHEET_ANIMATION } from "@/components/KeyboardSafe";
import { Badge, Button, SectionHeader, SheetHeader, StickerSurface } from "@/components/ui";

/** Wie viele Eintraege je Abruf. Entspricht der Vorgabe des Servers. */
const FEED_PAGE_SIZE = 30;

// ─────────────────────────────────────────────
// Freunde-Radar: wer ist gerade unterwegs?
// ─────────────────────────────────────────────
const radarStatusStyles = (c: ThemeColors) =>
  ({
    active: { dot: c.success, label: "Gerade aktiv", ring: "border-success/50" },
    recent: { dot: c.warning, label: "Vor kurzem", ring: "border-warning/40" },
    idle: { dot: c.contentFaint, label: "Ruhig", ring: "border-line" },
  }) as const;

const formatLastActivity = (iso: string | null): string => {
  if (!iso) return "Noch nichts geloggt";
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMin < 1) return "gerade eben";
  if (diffMin < 60) return `vor ${diffMin} Min.`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `vor ${diffH} Std.`;
  return `vor ${Math.floor(diffH / 24)} Tg.`;
};

function FriendsRadar({
  entries,
  loading,
  onOpenMap,
}: {
  entries: RadarEntry[];
  loading: boolean;
  onOpenMap: () => void;
}) {
  const c = useThemeColors();
  const RADAR_STATUS_STYLES = radarStatusStyles(c);
  const activeCount = entries.filter((e) => e.status === "active").length;

  return (
    <StickerSurface tone="surface" radius="sheet" shadow={3} className="p-4 mb-5">
      <View className="flex-row items-center justify-between mb-3.5">
        <View className="flex-row items-center flex-1 pr-2">
          <View
            className="w-11 h-11 rounded-full items-center justify-center mr-3"
            style={{
              backgroundColor: c.stickerSun,
              borderWidth: 2,
              borderColor: c.ink,
            }}
          >
            <Ionicons name="radio" size={20} color={c.onSticker} />
          </View>
          <View className="flex-1">
            <Text className="text-content font-display-bold text-lg">Freunde-Radar</Text>
            <Text className="text-content-muted font-body-medium text-xs">
              Wer ist gerade unterwegs?
            </Text>
          </View>
        </View>

        {activeCount > 0 && <Badge tone="mint" label={`${activeCount} aktiv`} />}
      </View>

      {loading ? (
        <FriendsRadarSkeleton />
      ) : entries.length === 0 ? (
        <Text className="text-content-muted font-body text-sm leading-relaxed">
          Noch keine Freunde hinzugefügt. Über Menü → Freunde siehst du hier, wer gerade unterwegs ist.
        </Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-1">
          {entries.map((entry) => {
            const style = RADAR_STATUS_STYLES[entry.status];
            return (
              <View key={entry.id} className="items-center mx-1.5 w-20">
                <View className="relative">
                  <Avatar
                    uri={entry.avatar}
                    name={entry.username}
                    size={54}
                    className="border-2 border-ink"
                  />
                  <View
                    style={{
                      backgroundColor: style.dot,
                      borderWidth: 2,
                      borderColor: c.ink,
                    }}
                    className="absolute bottom-0 right-0 w-4 h-4 rounded-full"
                  />
                </View>

                <Text className="text-content font-body-bold text-xs mt-1.5 text-center" numberOfLines={1}>
                  {entry.username}
                </Text>
                <Text className="text-content-muted font-body text-xs text-center" numberOfLines={1}>
                  {formatLastActivity(entry.lastActivity)}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}

      <TouchableOpacity
        onPress={onOpenMap}
        accessibilityLabel="Karte öffnen"
        className="flex-row items-center justify-between mt-3.5 pt-3"
        style={{ borderTopWidth: 1.5, borderTopColor: c.line, minHeight: 40 }}
      >
        <View className="flex-row items-center">
          <Ionicons name="map" size={16} color={c.accent2Ink} />
          <Text className="text-accent-2-ink font-body-bold text-sm ml-2">Karte öffnen</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={c.accent2Ink} />
      </TouchableOpacity>
    </StickerSurface>
  );
}

// ─────────────────────────────────────────────
// Interactive Reactions Bar (Pills on Feed Cards)
// ─────────────────────────────────────────────
function FeedReactionsBar({
  item,
  currentUserId,
  onReact,
  onColorBg = false,
}: {
  item: FeedItem;
  currentUserId?: string;
  onReact: (itemId: string, emoji: "cheers" | "fire" | "water") => void;
  onColorBg?: boolean;
}) {
  const c = useThemeColors();
  const [showMore, setShowMore] = useState(false);

  const cheersList = item.reactions?.cheers || [];
  const fireList = item.reactions?.fire || [];
  const waterList = item.reactions?.water || [];

  const hasCheered = currentUserId ? cheersList.includes(currentUserId) : false;
  const hasFired = currentUserId ? fireList.includes(currentUserId) : false;
  const hasWatered = currentUserId ? waterList.includes(currentUserId) : false;

  return (
    <View
      className="flex-row items-center flex-wrap pt-2.5 mt-2.5 gap-2"
      style={{ borderTopWidth: 1, borderTopColor: onColorBg ? "rgba(27,26,23,0.2)" : c.line }}
    >
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => onReact(item.id, "cheers")}
        className="flex-row items-center px-3 py-1.5 rounded-full"
        style={{
          minHeight: 34,
          backgroundColor: hasCheered ? c.stickerSun : c.surfaceAlt,
          borderWidth: 1.5,
          borderColor: c.ink,
        }}
      >
        <Text className="text-sm mr-1">🍻</Text>
        <Text
          className="font-body-bold text-xs"
          style={{ color: hasCheered ? c.onSticker : c.content }}
        >
          Prost{cheersList.length > 0 ? ` · ${cheersList.length}` : ""}
        </Text>
      </TouchableOpacity>

      {(fireList.length > 0 || showMore || hasFired) && (
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => onReact(item.id, "fire")}
          className="flex-row items-center px-2.5 py-1.5 rounded-full"
          style={{
            minHeight: 34,
            backgroundColor: hasFired ? c.stickerPink : c.surfaceAlt,
            borderWidth: 1.5,
            borderColor: c.ink,
          }}
        >
          <Text className="text-sm mr-1">🔥</Text>
          {fireList.length > 0 && (
            <Text
              className="font-body-bold text-xs"
              style={{ color: hasFired ? c.onSticker : c.content }}
            >
              {fireList.length}
            </Text>
          )}
        </TouchableOpacity>
      )}

      {(waterList.length > 0 || showMore || hasWatered) && (
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => onReact(item.id, "water")}
          className="flex-row items-center px-2.5 py-1.5 rounded-full"
          style={{
            minHeight: 34,
            backgroundColor: hasWatered ? c.stickerSky : c.surfaceAlt,
            borderWidth: 1.5,
            borderColor: c.ink,
          }}
        >
          <Text className="text-sm mr-1">💧</Text>
          {waterList.length > 0 && (
            <Text
              className="font-body-bold text-xs"
              style={{ color: hasWatered ? c.onSticker : c.content }}
            >
              {waterList.length}
            </Text>
          )}
        </TouchableOpacity>
      )}

      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => {
          triggerHaptic("light");
          setShowMore(!showMore);
        }}
        accessibilityLabel={showMore ? "Reaktionen schließen" : "Weitere Reaktionen"}
        className="w-8 h-8 rounded-full items-center justify-center"
        style={{
          backgroundColor: c.surfaceAlt,
          borderWidth: 1.5,
          borderColor: c.ink,
        }}
      >
        <Ionicons name={showMore ? "close" : "add"} size={16} color={c.content} />
      </TouchableOpacity>
    </View>
  );
}

// ─────────────────────────────────────────────
// Main Screen: Live Activity Feed
// ─────────────────────────────────────────────
export default function LivePulseFeed() {
  const c = useThemeColors();
  const router = useRouter();
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [reportTarget, setReportTarget] = useState<FeedItem | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [radarEntries, setRadarEntries] = useState<RadarEntry[]>([]);
  const [radarLoading, setRadarLoading] = useState(true);
  const [scope, setScope] = useState<FeedScope>("friends");
  // null = alle eigenen Gruppen zusammen, sonst genau diese eine.
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [myGroups, setMyGroups] = useState<Group[]>([]);
  const [showImageSource, setShowImageSource] = useState(false);
  const [inputText, setInputText] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  /** Gibt es hinter dem zuletzt geladenen Eintrag noch etwas? */
  const [hasMore, setHasMore] = useState(true);
  /** Verhindert, dass zwei Nachlade-Laeufe gleichzeitig starten. */
  const ladeAeltere = useRef(false);
  const isFocused = useIsFocused();

  /** Neueste zuerst und ohne Dubletten — die Reihenfolge, in der gerendert wird. */
  const sortierenUndEntdoppeln = (items: FeedItem[]): FeedItem[] => {
    const gesehen = new Set<string>();
    return [...items]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .filter((item) => {
        if (gesehen.has(item.id)) return false;
        gesehen.add(item.id);
        return true;
      });
  };

  const loadFeedData = useCallback(async (activeScope: FeedScope, groupId: string | null = null) => {
    try {
      const me = await apiService.getCurrentUser();
      if (!me) {
        setLoading(false);
        setRadarLoading(false);
        return;
      }

      setCurrentUser(me);

      const [radar, fetchedFeed, groups] = await Promise.all([
        apiService.getRadar(me.name).catch((e) => {
          console.warn("Radar konnte nicht geladen werden:", e);
          return [] as RadarEntry[];
        }),
        apiService.getFeed(activeScope, me.name, groupId, { limit: FEED_PAGE_SIZE }).catch((e) => {
          console.warn("Feed konnte nicht geladen werden:", e);
          return [] as FeedItem[];
        }),
        apiService.getGroups().catch(() => [] as Group[]),
      ]);

      setRadarEntries(radar);
      setMyGroups(groups.filter((g) => (g.memberIds || []).includes(me.id)));

      const frisch = sortierenUndEntdoppeln(fetchedFeed);
      setFeedItems(frisch);
      // Weniger als eine volle Seite heisst: dahinter kommt nichts mehr.
      setHasMore(frisch.length >= FEED_PAGE_SIZE);
    } catch (e) {
      console.error("Failed to load feed screen:", e);
    } finally {
      setLoading(false);
      setRadarLoading(false);
    }
    // Nur stabile Setter im Rumpf — keine Abhaengigkeiten noetig.
  }, []);

  /**
   * Aeltere Eintraege nachladen, wenn jemand ans Ende scrollt.
   *
   * Der Feed lieferte bis zum 21.08.2026 immer ALLES auf einmal. Das ging
   * gut, solange die Beta klein war; mit jedem Monat Nutzung waere die
   * Antwort gewachsen, und zwar bei jedem Abruf im 15-Sekunden-Takt.
   */
  const loadMore = useCallback(async () => {
    if (ladeAeltere.current || !hasMore || loading) return;
    const aeltester = feedItems[feedItems.length - 1];
    if (!aeltester) return;

    ladeAeltere.current = true;
    setLoadingMore(true);
    try {
      const me = currentUser;
      if (!me) return;
      const nachschlag = await apiService.getFeed(scope, me.name, selectedGroupId, {
        limit: FEED_PAGE_SIZE,
        before: aeltester.timestamp,
      });
      setHasMore(nachschlag.length >= FEED_PAGE_SIZE);
      if (nachschlag.length > 0) {
        setFeedItems((vorher) => sortierenUndEntdoppeln([...vorher, ...nachschlag]));
      }
    } catch (e) {
      console.warn("Aeltere Feed-Eintraege konnten nicht geladen werden:", e);
    } finally {
      ladeAeltere.current = false;
      setLoadingMore(false);
    }
  }, [feedItems, hasMore, loading, currentUser, scope, selectedGroupId]);

  useFocusEffect(
    useCallback(() => {
      loadFeedData(scope, selectedGroupId);
    }, [loadFeedData, scope, selectedGroupId])
  );

  // Nachfragen, solange der Reiter offen und die App im Vordergrund ist.
  // Vorher lief dieser Timer in einem nackten useEffect — also weiter, wenn
  // die App minimiert in der Tasche lag, die ganze Nacht, bei jedem Gast
  // einer Party gleichzeitig.
  usePolling(() => loadFeedData(scope, selectedGroupId), 15000, { enabled: isFocused });

  const handleOpenMap = async () => {
    await triggerHaptic("light");
    router.push("/map");
  };

  /** Umschalten zwischen Freunden, allen Gruppen und einer einzelnen Gruppe. */
  const handleFilterChange = async (nextScope: FeedScope, groupId: string | null) => {
    if (nextScope === scope && groupId === selectedGroupId) return;
    await triggerHaptic("light");
    setScope(nextScope);
    setSelectedGroupId(groupId);
    setLoading(true);
    loadFeedData(nextScope, groupId);
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await triggerHaptic("light");
    await loadFeedData(scope, selectedGroupId);
    setRefreshing(false);
  }, [loadFeedData, scope, selectedGroupId]);

  /**
   * Foto aus der Galerie wählen oder direkt aufnehmen.
   *
   * Bis August 2026 gab es hier ausschließlich die Galerie — auf einer Party
   * ist das genau der falsche Weg herum: das Foto entsteht im Moment, nicht
   * vorher. Im Browser gibt es keine Kamera über diesen Weg, dort bleibt es
   * bei der Galerie.
   */
  const pickFrom = async (quelle: "kamera" | "galerie") => {
    triggerHaptic("light");
    try {
      const permission =
        quelle === "kamera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        const msg =
          quelle === "kamera"
            ? "Für Aufnahmen wird der Zugriff auf die Kamera benötigt."
            : "Berechtigung für die Fotogalerie wird benötigt.";
        if (Platform.OS === "web") window.alert(msg);
        else Alert.alert("Zugriff verweigert", msg);
        return;
      }

      const optionen = {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3] as [number, number],
        quality: 0.8,
      };
      const result =
        quelle === "kamera"
          ? await ImagePicker.launchCameraAsync(optionen)
          : await ImagePicker.launchImageLibraryAsync(optionen);

      if (!result.canceled && result.assets && result.assets[0]) {
        setSelectedImage(result.assets[0].uri);
        triggerHaptic("success");
      }
    } catch (err) {
      console.warn("Fehler bei Bildauswahl:", err);
    }
  };

  const handlePickImage = async () => {
    // Im Browser kennt expo-image-picker keine Kamera — die Auswahl waere
    // dort eine Sackgasse.
    if (Platform.OS === "web") {
      await pickFrom("galerie");
      return;
    }
    setShowImageSource(true);
  };

  // Handle React to feed item
  const handleReact = async (itemId: string, emoji: "cheers" | "fire" | "water") => {
    if (!currentUser) return;
    triggerHaptic("medium");

    // Optimistic UI Update
    setFeedItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const currentReactions = item.reactions || { cheers: [], fire: [], water: [] };
        const emojiList = currentReactions[emoji] || [];
        const isReacted = emojiList.includes(currentUser.id);
        const updatedList = isReacted
          ? emojiList.filter((id) => id !== currentUser.id)
          : [...emojiList, currentUser.id];

        return {
          ...item,
          reactions: {
            ...currentReactions,
            [emoji]: updatedList,
          },
        };
      })
    );

    try {
      await apiService.toggleReaction(itemId, emoji, currentUser.id);
    } catch (err) {
      console.warn("Reaction failed, will refresh on next poll:", err);
    }
  };

  const handleDeletePost = (item: FeedItem) => {
    const question = item.image
      ? "Diesen Beitrag samt Foto löschen? Das lässt sich nicht rückgängig machen."
      : "Diesen Beitrag löschen? Das lässt sich nicht rückgängig machen.";

    const remove = async () => {
      try {
        await triggerHaptic("medium");
        await apiService.deletePost(item.id);
        setFeedItems((items) => items.filter((i) => i.id !== item.id));
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Beitrag konnte nicht gelöscht werden.";
        if (Platform.OS === "web") window.alert(msg);
        else Alert.alert("Fehler", msg);
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm(question)) remove();
      return;
    }
    Alert.alert("Beitrag löschen", question, [
      { text: "Abbrechen", style: "cancel" },
      { text: "Löschen", style: "destructive", onPress: remove },
    ]);
  };

  const handleSubmitReport = async () => {
    if (!reportTarget || !reportReason) return;
    setReportSubmitting(true);
    try {
      await apiService.reportContent({
        reportedUserId: reportTarget.userId,
        contentType: "post",
        contentId: reportTarget.id,
        reason: reportReason,
      });
      setReportTarget(null);
      setReportReason(null);
      const msg = "Danke, die Meldung ist bei uns eingegangen. Wir sehen sie uns an.";
      if (Platform.OS === "web") window.alert(msg);
      else Alert.alert("Meldung eingegangen", msg);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Meldung konnte nicht gesendet werden.";
      if (Platform.OS === "web") window.alert(msg);
      else Alert.alert("Fehler", msg);
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleCreatePost = async () => {
    if ((!inputText.trim() && !selectedImage) || !currentUser) return;
    setIsSubmitting(true);
    try {
      let uploadedUrl: string | undefined = undefined;

      if (selectedImage) {
        try {
          uploadedUrl = await uploadImage(selectedImage, "proof");
        } catch {
          // Fallback to local URI in case cloud storage is not connected
          uploadedUrl = selectedImage;
        }
      }

      await triggerHaptic("success");
      // Beitrag geht dorthin, wo man gerade hinschaut. Vorher landete er
      // IMMER bei den Freunden — auch wenn man gerade eine Gruppe offen
      // hatte, wo er dann nie auftauchte. Genau das machte die Gruppen
      // unverständlich.
      await apiService.createPost(
        inputText.trim() || (selectedImage ? "📸 Schnappschuss geteilt" : ""),
        selectedGroupId ? "group" : "friends",
        selectedGroupId || currentUser.id,
        uploadedUrl
      );
      setInputText("");
      setSelectedImage(null);
      await loadFeedData(scope, selectedGroupId);
    } catch (e) {
      console.error("Failed to create feed post:", e);
      Alert.alert(
        "Fehler",
        "Status konnte nicht gepostet werden. Bitte versuche es später erneut."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderFeedItem = ({ item }: { item: FeedItem }) => {
    const isMe = item.userId === currentUser?.id;
    const isHighlight =
      item.userId === "system" ||
      item.text?.includes("LEVEL UP") ||
      item.text?.includes("Duell") ||
      item.text?.includes("Königshof");
    const timeStr = `${new Date(item.timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })} Uhr`;

    if (item.type === "post") {
      const isSystem = item.userId === "system";
      const titleText = isHighlight
        ? "Party-Highlight"
        : isSystem
          ? "System-Meldung"
          : isMe
            ? "Dein Status"
            : item.username;
      const fg = isHighlight ? c.onSticker : c.content;
      const muted = isHighlight ? c.onSticker : c.contentMuted;

      return (
        <StickerSurface
          key={item.id}
          tone={isHighlight ? "sun" : "surface"}
          shadow={2}
          className="p-4 mb-3 flex-row"
        >
          {isHighlight || isSystem ? (
            <View
              className="w-10 h-10 rounded-full items-center justify-center mr-3"
              style={{
                backgroundColor: c.surface,
                borderWidth: 2,
                borderColor: c.ink,
              }}
            >
              <Ionicons name="trophy" size={19} color={c.accentInk} />
            </View>
          ) : (
            <View className="mr-3">
              <Avatar
                uri={item.userAvatar}
                name={item.username}
                size={40}
                className="border-2 border-ink"
              />
            </View>
          )}

          <View className="flex-1">
            <View className="flex-row items-center justify-between mb-1.5">
              <Text className="font-body-bold text-base flex-1 pr-2" style={{ color: fg }} numberOfLines={1}>
                {titleText}
              </Text>
              <Badge
                tone={isHighlight ? "accent" : isSystem ? "sky" : "neutral"}
                label={isHighlight ? "Highlight" : isSystem ? "Erfolg" : "Status"}
              />
            </View>

            <Text className="font-body-medium text-sm leading-relaxed mb-2.5" style={{ color: fg }}>
              {item.text}
            </Text>

            {item.image && (
              <Image
                source={{ uri: item.image }}
                style={{
                  width: "100%",
                  aspectRatio: 4 / 3,
                  borderRadius: 12,
                  marginBottom: 10,
                  borderWidth: 2,
                  borderColor: c.ink,
                  backgroundColor: c.surfaceAlt,
                }}
                contentFit="cover"
                transition={150}
                accessibilityLabel={`Foto von ${item.username}`}
              />
            )}

            <View className="flex-row items-center justify-between">
              <Text className="font-body-medium text-xs" style={{ color: muted }}>
                {timeStr}
              </Text>
              <View className="flex-row items-center">
                {!isMe && !isSystem && (
                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic("light");
                      setReportTarget(item);
                      setReportReason(null);
                    }}
                    accessibilityLabel={`Beitrag von ${item.username} melden`}
                    className="w-9 h-9 items-center justify-center"
                  >
                    <Ionicons name="flag" size={15} color={muted} />
                  </TouchableOpacity>
                )}
                {isMe && !isSystem && (
                  <TouchableOpacity
                    onPress={() => handleDeletePost(item)}
                    accessibilityLabel="Eigenen Beitrag löschen"
                    className="w-9 h-9 items-center justify-center"
                  >
                    <Ionicons name="trash" size={15} color={muted} />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <FeedReactionsBar
              item={item}
              currentUserId={currentUser?.id}
              onReact={handleReact}
              onColorBg={isHighlight}
            />
          </View>
        </StickerSurface>
      );
    }

    const titleText = isMe ? "Du hast getrunken" : `${item.username} hat getrunken`;
    const xpGain = 10 + Math.round((item.alcohol_grams ?? 0) * 2);
    const detailText = `${item.drink_name ?? "Getränk"} · ${item.volume_ml ?? 0} ml · ${(item.alcohol_grams ?? 0).toFixed(1)} g Alk · +${xpGain} XP`;

    return (
      <StickerSurface key={item.id} tone="surface" shadow={2} className="p-4 mb-3 flex-row">
        <View className="mr-3">
          <Avatar
            uri={item.userAvatar}
            name={item.username}
            size={40}
            className="border-2 border-ink"
          />
        </View>
        <View className="flex-1">
          <View className="flex-row items-center justify-between mb-1">
            <Text className="text-content font-body-bold text-base flex-1 pr-2" numberOfLines={1}>
              {titleText}
            </Text>
            <Badge
              tone={item.is_water ? "mint" : "sun"}
              icon={item.is_water ? "water" : "beer"}
              label={item.is_water ? "Wasser" : "Getränk"}
            />
          </View>
          <Text className="text-content-muted font-body-medium text-sm leading-relaxed mb-1.5">
            {detailText}
          </Text>
          <Text className="text-content-faint font-body text-xs">{timeStr}</Text>

          <FeedReactionsBar
            item={item}
            currentUserId={currentUser?.id}
            onReact={handleReact}
          />
        </View>
      </StickerSurface>
    );
  };

  const renderHeader = () => (
    <View>
      <FriendsRadar entries={radarEntries} loading={radarLoading} onOpenMap={handleOpenMap} />

      {/* Filterleiste */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-4 -mx-1"
        contentContainerStyle={{ paddingHorizontal: 4, gap: 8 }}
      >
        {[
          { key: "friends" as const, groupId: null, label: "Freunde", icon: "people" as const },
          ...(myGroups.length > 0
            ? [
                {
                  key: "groups" as const,
                  groupId: null,
                  label: "Alle Gruppen",
                  icon: "people-circle" as const,
                },
              ]
            : []),
          ...myGroups.map((g) => ({
            key: "groups" as const,
            groupId: g.id,
            label: g.name,
            icon: "people-circle" as const,
          })),
        ].map((tab) => {
          const isActive = scope === tab.key && selectedGroupId === tab.groupId;
          return (
            <TouchableOpacity
              key={`${tab.key}-${tab.groupId ?? "alle"}`}
              onPress={() => handleFilterChange(tab.key, tab.groupId)}
              className="px-4 py-2 rounded-full flex-row items-center"
              style={{
                minHeight: 40,
                backgroundColor: isActive ? c.accent2 : c.surface,
                borderWidth: 2,
                borderColor: c.ink,
              }}
            >
              <Ionicons
                name={tab.icon}
                size={15}
                color={isActive ? c.onAccent2 : c.content}
              />
              <Text
                className="font-body-bold text-sm ml-1.5"
                style={{ color: isActive ? c.onAccent2 : c.content }}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Status Creator Box */}
      {currentUser && (
        <StickerSurface tone="surface" shadow={2} className="p-4 mb-5">
          <View className="flex-row items-center justify-between mb-2.5">
            <Text className="text-content-muted font-body-semibold text-xs flex-1 mr-2" numberOfLines={1}>
              {selectedGroupId
                ? `An „${myGroups.find((g) => g.id === selectedGroupId)?.name ?? "Gruppe"}“`
                : "An deine Freunde"}
            </Text>
            {selectedImage && <Badge tone="mint" label="Foto dabei" />}
          </View>

          {selectedImage && (
            <View className="relative mb-3 self-start">
              <Image
                source={{ uri: selectedImage }}
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: 12,
                  borderWidth: 2,
                  borderColor: c.ink,
                  backgroundColor: c.surfaceAlt,
                }}
                contentFit="cover"
                accessibilityLabel="Angehängtes Foto"
              />
              <TouchableOpacity
                onPress={() => setSelectedImage(null)}
                accessibilityLabel="Foto entfernen"
                className="absolute -top-2 -right-2 w-7 h-7 rounded-full items-center justify-center"
                style={{
                  backgroundColor: c.danger,
                  borderWidth: 2,
                  borderColor: c.ink,
                }}
              >
                <Ionicons name="close" size={14} color="#ffffff" />
              </TouchableOpacity>
            </View>
          )}

          <View className="flex-row items-center gap-2">
            <Avatar
              uri={currentUser.avatar}
              name={currentUser.name}
              size={38}
              className="border-2 border-ink"
            />
            <TextInput
              placeholder="Was geht ab?"
              placeholderTextColor={c.contentFaint}
              value={inputText}
              onChangeText={setInputText}
              maxLength={100}
              className="flex-1 bg-surface-alt rounded-sticker px-3.5 py-2.5 text-content font-body-medium text-sm"
              style={{ borderWidth: 1.5, borderColor: c.ink, minHeight: 44, minWidth: 0 }}
            />

            <TouchableOpacity
              onPress={handlePickImage}
              accessibilityLabel="Foto anhängen"
              className="w-11 h-11 rounded-sticker items-center justify-center"
              style={{
                backgroundColor: selectedImage ? c.stickerMint : c.surfaceAlt,
                borderWidth: 2,
                borderColor: c.ink,
              }}
            >
              <Ionicons
                name="camera"
                size={20}
                color={selectedImage ? c.onSticker : c.content}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleCreatePost}
              disabled={isSubmitting || (!inputText.trim() && !selectedImage)}
              accessibilityLabel="Beitrag senden"
              className="w-11 h-11 rounded-sticker items-center justify-center disabled:opacity-40"
              style={{
                backgroundColor: c.accent,
                borderWidth: 2,
                borderColor: c.ink,
              }}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={c.onAccent} />
              ) : (
                <Ionicons name="send" size={18} color={c.onAccent} />
              )}
            </TouchableOpacity>
          </View>
        </StickerSurface>
      )}

      <SectionHeader title="Live-Aktivitäten" />
    </View>
  );

  return (
    <View className="flex-1 bg-bg">
      <FlatList
        className="flex-1"
        // Rand nur am Inhalt: px-5 an der FlatList selbst landet auf dem Web
        // doppelt (aeussere und innere ScrollView) und frisst 40 px Breite.
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12 }}
        data={loading ? [] : feedItems}
        keyExtractor={(item) => item.id}
        renderItem={renderFeedItem}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          loading ? (
            <View className="mb-6">
              <FeedItemSkeleton />
              <FeedItemSkeleton />
              <FeedItemSkeleton />
            </View>
          ) : (
            <StickerSurface tone="surface" radius="sheet" className="py-12 px-6 mb-8 items-center">
              <StickerSurface tone="pink" radius="pill" shadow={2} className="w-14 h-14 items-center justify-center mb-4">
                <Ionicons name="chatbubbles" size={26} color={c.onSticker} />
              </StickerSurface>
              <Text className="text-content font-display-bold text-xl text-center mb-1.5">
                {scope === "groups" ? "Noch ruhig in deinen Gruppen" : "Hier ist noch nichts los"}
              </Text>
              <Text className="text-content-muted font-body text-sm text-center leading-relaxed">
                {scope === "groups"
                  ? "Erstelle eine Gruppe oder tritt einer bei, dann siehst du hier eure Runde."
                  : "Schreib deinen ersten Status oder trag dein erstes Getränk ein."}
              </Text>
            </StickerSurface>
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <View className="py-6 items-center">
              <ActivityIndicator size="small" color={c.accent} />
            </View>
          ) : (
            <View className="h-10" />
          )
        }
        showsVerticalScrollIndicator={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        removeClippedSubviews={false}
        initialNumToRender={8}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={c.accent}
            colors={[c.accent]}
          />
        }
      />

      {/* Reporting Modal */}
      <Modal visible={!!reportTarget} animationType={SHEET_ANIMATION} transparent>
        <View className="flex-1 bg-black/70 justify-end">
          <View
            className="bg-bg rounded-t-sheet p-5 pb-9"
            style={{ borderTopWidth: 2, borderColor: c.ink }}
          >
            <SheetHeader
              title="Beitrag melden"
              subtitle={`Von ${reportTarget?.username}: „${reportTarget?.text}“`}
              onClose={() => setReportTarget(null)}
            />

            {(Object.keys(REPORT_REASON_LABELS) as ReportReason[]).map((reason) => {
              const selected = reportReason === reason;
              return (
                <TouchableOpacity
                  key={reason}
                  onPress={() => setReportReason(reason)}
                  className="flex-row items-center py-3.5 px-4 rounded-sticker mb-2.5"
                  style={{
                    minHeight: 48,
                    backgroundColor: selected ? c.stickerSun : c.surface,
                    borderWidth: 2,
                    borderColor: c.ink,
                  }}
                >
                  <Ionicons
                    name={selected ? "radio-button-on" : "radio-button-off"}
                    size={18}
                    color={selected ? c.onSticker : c.contentMuted}
                  />
                  <Text
                    className="font-body-bold text-sm ml-3"
                    style={{ color: selected ? c.onSticker : c.content }}
                  >
                    {REPORT_REASON_LABELS[reason]}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <View className="mt-3">
              <Button
                label="Meldung absenden"
                variant="primary"
                loading={reportSubmitting}
                disabled={!reportReason}
                onPress={handleSubmitReport}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Kamera oder Galerie? */}
      <Modal visible={showImageSource} animationType="fade" transparent>
        <View className="flex-1 bg-black/70 justify-end">
          <View
            className="bg-bg rounded-t-sheet p-5 pb-8"
            style={{ borderTopWidth: 2, borderColor: c.ink }}
          >
            <SheetHeader title="Foto hinzufügen" onClose={() => setShowImageSource(false)} />

            <TouchableOpacity
              onPress={() => {
                setShowImageSource(false);
                pickFrom("kamera");
              }}
              className="mb-3"
            >
              <StickerSurface tone="surface" shadow={2} className="flex-row items-center p-4">
                <Ionicons name="camera" size={22} color={c.accentInk} />
                <View className="ml-3 flex-1">
                  <Text className="text-content font-display text-base">Kamera</Text>
                  <Text className="text-content-muted font-body text-xs">Jetzt aufnehmen</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={c.contentMuted} />
              </StickerSurface>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setShowImageSource(false);
                pickFrom("galerie");
              }}
            >
              <StickerSurface tone="surface" shadow={2} className="flex-row items-center p-4">
                <Ionicons name="images" size={22} color={c.accent2Ink} />
                <View className="ml-3 flex-1">
                  <Text className="text-content font-display text-base">Galerie</Text>
                  <Text className="text-content-muted font-body text-xs">Vorhandenes Foto wählen</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={c.contentMuted} />
              </StickerSurface>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}
