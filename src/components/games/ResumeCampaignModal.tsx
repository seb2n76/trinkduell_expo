import React, { useState, useEffect } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { useThemeColors } from "@/services/theme";
import { KeyboardSheet } from "@/components/KeyboardSafe";
import { apiService } from "@/services/api";

interface ResumeCampaignModalProps {
  visible: boolean;
  onClose: () => void;
  onResumed: (roomData: {
    code: string;
    hostId: string;
    playerToken: string;
    room: any;
  }) => void;
  defaultHostName?: string;
  defaultHostAvatar?: string | null;
}

export function ResumeCampaignModal({
  visible,
  onClose,
  onResumed,
  defaultHostName = "",
  defaultHostAvatar = null,
}: ResumeCampaignModalProps) {
  const c = useThemeColors();
  const [campaignCode, setCampaignCode] = useState("");
  const [hostName, setHostName] = useState(defaultHostName);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [myCampaigns, setMyCampaigns] = useState<
    {
      campaignId: string;
      gameId: string;
      currentChapter: number;
      totalChapters: number;
      status: string;
      playerCount: number;
    }[]
  >([]);

  useEffect(() => {
    if (!visible) return;
    setHostName((prev) => prev || defaultHostName);
    setErrorMessage(null);
    let active = true;
    apiService
      .getMyCampaigns()
      .then((res) => {
        if (active && res?.success && Array.isArray(res.campaigns)) {
          setMyCampaigns(res.campaigns);
        }
      })
      .catch(() => {
        if (active) setMyCampaigns([]);
      });
    return () => {
      active = false;
    };
  }, [visible, defaultHostName]);

  const handleResume = async (overrideCode?: string) => {
    const trimmedCode = (overrideCode || campaignCode)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    const trimmedName = hostName.trim() || defaultHostName || "Host";

    if (trimmedCode.length !== 6) {
      setErrorMessage("Der Kampagnen-Code muss genau 6 Zeichen lang sein.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      triggerHaptic("medium");
      const res = await apiService.resumeCampaign(trimmedCode, trimmedName, defaultHostAvatar);
      if (res && res.success) {
        triggerHaptic("success");
        setCampaignCode("");
        onResumed(res);
        onClose();
      } else {
        setErrorMessage("Kampagne konnte nicht geladen werden.");
      }
    } catch (err: any) {
      triggerHaptic("error");
      const msg =
        err.response?.data?.error ||
        err.message ||
        "Kampagnen-Code nicht gefunden oder abgelaufen.";
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardSheet className="flex-1 bg-black/80 justify-center items-center px-4">
        <View className="w-full max-w-sm bg-surface border border-line p-6 rounded-3xl shadow-2xl">
          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-row items-center">
              <View className="w-8 h-8 rounded-xl bg-accent/20 border border-accent/30 items-center justify-center mr-2.5">
                <Ionicons name="bookmark-outline" size={16} color={c.accent} />
              </View>
              <Text className="text-content text-base font-black tracking-wide">
                Kampagne fortsetzen
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              className="p-2"
              accessibilityLabel="Schließen"
            >
              <Ionicons name="close-circle-outline" size={22} color={c.contentFaint} />
            </TouchableOpacity>
          </View>

          <Text className="text-content-muted text-xs font-medium mb-4 leading-relaxed">
            Gib euren 6-stelligen Kampagnen-Code ein, um einen neuen Live-Raum ab dem gespeicherten
            Kapitel zu öffnen:
          </Text>

          {myCampaigns.length > 0 ? (
            <View className="mb-4">
              <Text className="text-content-muted text-xs font-bold mb-1.5">
                Deine gespeicherten Kampagnen
              </Text>
              <ScrollView style={{ maxHeight: 110 }}>
                {myCampaigns.map((camp) => (
                  <TouchableOpacity
                    key={camp.campaignId}
                    activeOpacity={0.8}
                    disabled={loading}
                    onPress={() => handleResume(camp.campaignId)}
                    className="flex-row items-center justify-between bg-bg border border-line rounded-xl px-3 py-2.5 mb-1.5"
                    style={{ minHeight: 44 }}
                  >
                    <View>
                      <Text className="text-content text-xs font-black tracking-widest">
                        {camp.campaignId}
                      </Text>
                      <Text className="text-content-muted text-xs">
                        Kapitel {camp.currentChapter}/{camp.totalChapters} · {camp.playerCount} Sp.
                      </Text>
                    </View>
                    <Ionicons name="play-circle" size={20} color={c.accent} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : null}

          <View className="mb-4">
            <Text className="text-content-muted text-xs font-bold mb-1.5">
              6-stelliger Kampagnen-Code
            </Text>
            <TextInput
              value={campaignCode}
              onChangeText={(t) => {
                setCampaignCode(t.toUpperCase());
                setErrorMessage(null);
              }}
              placeholder="z. B. KMP7X4"
              placeholderTextColor={c.contentFaint}
              maxLength={6}
              autoCapitalize="characters"
              autoCorrect={false}
              className="bg-bg border border-line text-content text-2xl font-black tracking-widest text-center py-3 rounded-2xl"
            />
          </View>

          <View className="mb-4">
            <Text className="text-content-muted text-xs font-bold mb-1.5">
              Dein Host-Name
            </Text>
            <TextInput
              value={hostName}
              onChangeText={setHostName}
              placeholder="Dein Name"
              placeholderTextColor={c.contentFaint}
              maxLength={24}
              className="bg-bg border border-line text-content text-sm font-bold px-4 py-3 rounded-xl"
            />
          </View>

          {errorMessage ? (
            <View className="bg-danger/10 border border-danger/30 p-2.5 rounded-xl mb-4 flex-row items-center">
              <Ionicons name="alert-circle-outline" size={16} color={c.danger} />
              <Text className="text-danger text-xs font-bold ml-2 flex-1">{errorMessage}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => handleResume()}
            disabled={loading || campaignCode.trim().length !== 6}
            className="w-full bg-accent py-3.5 rounded-xl items-center justify-center flex-row disabled:opacity-40"
            style={{ minHeight: 48 }}
          >
            {loading ? (
              <ActivityIndicator size="small" color={c.onAccent} />
            ) : (
              <>
                <Ionicons name="play-circle" size={18} color={c.onAccent} />
                <Text className="text-on-accent font-black text-xs uppercase tracking-wider ml-2">
                  Kampagne fortsetzen
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardSheet>
    </Modal>
  );
}
