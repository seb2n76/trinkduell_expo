import React, { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, Modal } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { apiService } from "@/services/api";
import { triggerHaptic } from "@/services/haptics";
import { notify } from "@/services/dialogs";
import { useThemeColors } from "@/services/theme";
import { Avatar } from "@/components/Avatar";
import type { Duel, User } from "@/services/mockData";

interface DuelsModalProps {
  visible: boolean;
  currentUser: User | null;
  users: User[];
  duels: Duel[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

function getRemainingTimeText(endTimeStr: string | null): string {
  if (!endTimeStr) return "-";
  const diff = new Date(endTimeStr).getTime() - Date.now();
  if (diff <= 0) return "Beendet";
  const hours = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${hours} Std. ${mins} Min.`;
}

export function DuelsModal({
  visible,
  currentUser,
  users,
  duels,
  onClose,
  onRefresh,
}: DuelsModalProps) {
  const c = useThemeColors();
  const [showCreateDuel, setShowCreateDuel] = useState(false);
  const [selectedOpponentId, setSelectedOpponentId] = useState<string>("");
  const [duelDuration, setDuelDuration] = useState<string>("60");

  const handleCreateDuel = async () => {
    if (!selectedOpponentId) {
      notify("Fehler", "Bitte wähle einen Gegner aus.");
      return;
    }

    try {
      await triggerHaptic("success");
      await apiService.createDuel(selectedOpponentId, parseInt(duelDuration, 10));
      setShowCreateDuel(false);
      setSelectedOpponentId("");
      await onRefresh();
      notify("Herausforderung gesendet!", "Dein Gegner muss das Duell jetzt annehmen.");
    } catch {
      await triggerHaptic("error");
      notify("Fehler", "Duell konnte nicht gestartet werden.");
    }
  };

  const handleAcceptDuel = async (duelId: string) => {
    try {
      await triggerHaptic("success");
      await apiService.acceptDuel(duelId);
      await onRefresh();
    } catch {
      await triggerHaptic("error");
      notify("Fehler", "Konnte das Duell nicht annehmen.");
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-bg pt-14 px-5">
        <View className="flex-row items-center justify-between mb-6">
          <TouchableOpacity onPress={onClose} className="flex-row items-center space-x-1 p-1">
            <Ionicons name="arrow-back" size={20} color={c.accent} />
            <Text className="text-accent-ink text-xs font-black uppercase ml-1">Verlassen</Text>
          </TouchableOpacity>
          <Text className="text-content text-sm font-black uppercase tracking-wider">1v1 Duelle</Text>
          <View className="w-16" />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
          <TouchableOpacity
            onPress={() => {
              triggerHaptic("light");
              setShowCreateDuel(true);
            }}
            className="bg-accent py-4 rounded-3xl items-center flex-row justify-center shadow-lg mb-6"
          >
            <Ionicons name="flash" size={18} color={c.onAccent} />
            <Text className="text-on-accent font-black text-xs uppercase tracking-wider ml-1.5">
              Freund herausfordern
            </Text>
          </TouchableOpacity>

          <Text className="text-content-faint text-[10px] font-black uppercase tracking-widest mb-3">
            Laufende Duelle
          </Text>
          {duels.length === 0 ? (
            <View className="bg-surface border border-line rounded-3xl p-6 items-center mb-6">
              <Text className="text-content-faint text-xs italic">Aktuell keine aktiven Duelle vorhanden.</Text>
            </View>
          ) : (
            duels.map((d) => {
              const isCreator = d.creatorId === currentUser?.id;
              const isOpponent = d.opponentId === currentUser?.id;

              const opponentUser = isCreator
                ? users.find((u) => u.id === d.opponentId)
                : users.find((u) => u.id === d.creatorId) || currentUser;

              return (
                <View key={d.id} className="bg-surface border border-line p-5 rounded-3xl mb-4">
                  <View className="flex-row justify-between items-center mb-3">
                    <View className="flex-row items-center">
                      <Avatar
                        uri={opponentUser?.avatar}
                        name={opponentUser?.name}
                        size={36}
                        className="border border-line"
                      />
                      <View className="ml-2.5">
                        <Text className="text-content text-xs font-black">{opponentUser?.name}</Text>
                        <Text className="text-accent-ink text-[8.5px] font-bold mt-0.5">
                          Lv. {opponentUser?.currentLevel || opponentUser?.level || 1} -{" "}
                          {opponentUser?.title || "Neuling"}
                        </Text>
                        <Text className="text-content-faint text-[8px] font-extrabold uppercase mt-0.5">
                          Status: {d.status === "pending" ? "Wartend" : "Aktiv ⏳"}
                        </Text>
                      </View>
                    </View>
                    <View className="bg-surface-alt px-2.5 py-1 rounded-xl">
                      <Text className="text-[8px] font-black text-accent-ink uppercase">
                        Dauer: {d.duration} Min
                      </Text>
                    </View>
                  </View>

                  {d.status === "active" ? (
                    <View className="bg-surface-alt p-4 rounded-2xl border border-line">
                      <View className="flex-row justify-between mb-2">
                        <View className="items-start flex-1 mr-2">
                          <Text className="text-content-faint text-[8px] font-black uppercase">Du</Text>
                          <Text className="text-accent-ink text-[9px] font-bold" numberOfLines={1}>
                            Lv. {currentUser?.currentLevel || currentUser?.level || 1} -{" "}
                            {currentUser?.title ?? "Neuling"}
                          </Text>
                        </View>
                        <View className="items-end flex-1 ml-2">
                          <Text className="text-content-faint text-[8px] font-black uppercase">Gegner</Text>
                          <Text className="text-danger text-[9px] font-bold" numberOfLines={1}>
                            Lv. {opponentUser?.currentLevel || opponentUser?.level || 1} - {opponentUser?.title}
                          </Text>
                        </View>
                      </View>
                      <View className="flex-row justify-between items-center mb-3">
                        <Text className="text-accent-ink text-lg font-black">
                          {isCreator ? d.creatorPoints : d.opponentPoints} XP
                        </Text>
                        <Text className="text-content-muted text-xs">vs</Text>
                        <Text className="text-danger text-lg font-black">
                          {isCreator ? d.opponentPoints : d.creatorPoints} XP
                        </Text>
                      </View>
                      <Text className="text-[9px] text-content-faint font-bold text-center">
                        Verbleibende Zeit: {getRemainingTimeText(d.endTime)}
                      </Text>
                    </View>
                  ) : (
                    isOpponent && (
                      <TouchableOpacity
                        onPress={() => handleAcceptDuel(d.id)}
                        className="bg-accent-2 py-3 rounded-2xl items-center mt-2 shadow"
                      >
                        <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                          Duell annehmen ⚔️
                        </Text>
                      </TouchableOpacity>
                    )
                  )}
                </View>
              );
            })
          )}
        </ScrollView>

        <Modal
          visible={showCreateDuel}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowCreateDuel(false)}
        >
          <View className="flex-1 bg-black/85 justify-center items-center px-6">
            <View className="bg-surface border border-line w-full max-w-[320px] rounded-3xl p-5 shadow-2xl">
              <Text className="text-content text-sm font-black uppercase tracking-wider mb-4 text-center">
                Duell starten ⚔️
              </Text>

              <Text className="text-content-faint text-[8px] font-black uppercase mb-1.5">
                Gegner auswählen
              </Text>
              {users.length === 0 ? (
                <View className="bg-surface-alt/50 border border-line rounded-2xl p-4 mb-4">
                  <Text className="text-content-muted text-xs text-center leading-relaxed">
                    Noch keine anderen Spieler verfügbar. Füge zuerst Freunde über Menü → Freunde hinzu!
                  </Text>
                </View>
              ) : (
                <ScrollView className="max-h-[160px] mb-4">
                  {users.map((u) => (
                    <TouchableOpacity
                      key={u.id}
                      onPress={() => setSelectedOpponentId(u.id)}
                      className={`p-3 rounded-xl mb-2 flex-row justify-between items-center ${
                        selectedOpponentId === u.id
                          ? "bg-accent/10 border border-accent/30"
                          : "bg-surface-alt/40"
                      }`}
                    >
                      <View className="flex-1 mr-2">
                        <Text className="text-content text-xs font-bold">{u.name}</Text>
                        <Text className="text-accent-ink text-[8px] font-medium mt-0.5">
                          Lv. {u.currentLevel || u.level || 1} - {u.title || "Neuling"}
                        </Text>
                      </View>
                      {selectedOpponentId === u.id && <Ionicons name="checkmark" size={14} color={c.accent} />}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              <Text className="text-content-faint text-[8px] font-black uppercase mb-1.5">
                Duell-Dauer (Minuten)
              </Text>
              <View className="flex-row mb-6" style={{ gap: 8 }}>
                {["30", "60", "120", "240"].map((mins) => {
                  const isActive = duelDuration === mins;
                  return (
                    <TouchableOpacity
                      key={mins}
                      onPress={() => setDuelDuration(mins)}
                      className={`flex-1 py-2 rounded-xl border items-center ${
                        isActive ? "bg-accent/15 border-accent" : "bg-surface-alt/60 border-line"
                      }`}
                    >
                      <Text
                        className={`text-[10px] font-bold ${
                          isActive ? "text-accent-ink" : "text-content-muted"
                        }`}
                      >
                        {mins} Min
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View className="flex-row" style={{ gap: 12 }}>
                <TouchableOpacity
                  onPress={() => setShowCreateDuel(false)}
                  className="flex-1 bg-bg border border-line py-3 rounded-2xl items-center"
                >
                  <Text className="text-content-muted font-black text-xs">Abbrechen</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleCreateDuel}
                  className={`flex-1 bg-accent py-3 rounded-2xl items-center shadow ${
                    !selectedOpponentId ? "opacity-50" : ""
                  }`}
                >
                  <Text className="text-on-accent font-black text-xs">Senden</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
}
