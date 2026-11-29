import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, Animated as RNAnimated, Easing as RNEasing } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { notify } from "@/services/dialogs";
import { useThemeColors } from "@/services/theme";
import { ALL_DARES, ALL_TRUTHS } from "@/games/content";
import { useNightSession } from "@/games/session";
import { SessionBar } from "./SessionBar";

export interface LocalPlayer {
  id: string;
  name: string;
  avatar?: string;
  isGuest?: boolean;
}

interface TruthOrDareProps {
  players: LocalPlayer[];
  onCancel: () => void;
  onMinimize: () => void;
}

export function TruthOrDare({ players, onCancel, onMinimize }: TruthOrDareProps) {
  const c = useThemeColors();
  const session = useNightSession();

  const [selectedPlayer, setSelectedPlayer] = useState<LocalPlayer | null>(null);
  const [todType, setTodType] = useState<"truth" | "dare" | null>(null);
  const [cardText, setCardText] = useState("");
  const [isSpinning, setIsSpinning] = useState(false);

  const spinAnim = useRef(new RNAnimated.Value(0)).current;
  const currentRotationValRef = useRef(0);
  const pulseScale = useRef(new RNAnimated.Value(1)).current;
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let anim: RNAnimated.CompositeAnimation | null = null;
    if (selectedPlayer) {
      pulseScale.setValue(1.0);
      anim = RNAnimated.loop(
        RNAnimated.sequence([
          RNAnimated.timing(pulseScale, {
            toValue: 1.15,
            duration: 500,
            easing: RNEasing.inOut(RNEasing.ease),
            useNativeDriver: true,
          }),
          RNAnimated.timing(pulseScale, {
            toValue: 1.0,
            duration: 500,
            easing: RNEasing.inOut(RNEasing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      anim.start();
    } else {
      pulseScale.setValue(1.0);
    }
    return () => {
      anim?.stop();
    };
  }, [selectedPlayer, pulseScale]);

  const spinBottle = () => {
    if (isSpinning || players.length === 0) return;

    triggerHaptic("medium");
    setIsSpinning(true);
    setSelectedPlayer(null);
    setTodType(null);
    setCardText("");

    const randomIndex = Math.floor(Math.random() * players.length);
    const rotations = 6;
    const playerAngle = (randomIndex * 360) / players.length;
    const targetAngle = 360 * rotations + playerAngle;

    const lastAngle = currentRotationValRef.current % 360;
    spinAnim.setValue(lastAngle);
    currentRotationValRef.current = targetAngle;

    RNAnimated.timing(spinAnim, {
      toValue: targetAngle,
      duration: 2200,
      easing: RNEasing.out(RNEasing.cubic),
      useNativeDriver: true,
    }).start(async () => {
      if (!isMountedRef.current) return;
      await triggerHaptic("success");
      setIsSpinning(false);
      const chosen = players[randomIndex];
      if (chosen) {
        setSelectedPlayer(chosen);
      }
    });
  };

  const pickCard = (type: "truth" | "dare") => {
    triggerHaptic("light");
    const pool = type === "truth" ? ALL_TRUTHS : ALL_DARES;
    const nextText = pool[Math.floor(Math.random() * pool.length)] || "";
    setTodType(type);
    setCardText(nextText);
  };

  const spinAngle = spinAnim.interpolate({
    inputRange: [0, 360],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <View className="flex-1 bg-bg pt-14 px-5">
      <View className="flex-row items-center justify-between mb-6">
        <TouchableOpacity onPress={onCancel} className="flex-row items-center space-x-1 p-1">
          <Ionicons name="close-circle-outline" size={20} color={c.accent2} />
          <Text className="text-accent-2-ink text-xs font-black uppercase ml-1">Beenden</Text>
        </TouchableOpacity>
        <Text className="text-content text-sm font-black uppercase tracking-wider">Wahrheit oder Pflicht</Text>
        <TouchableOpacity onPress={onMinimize} className="flex-row items-center space-x-1 p-1">
          <Ionicons name="home-outline" size={18} color={c.contentMuted} />
          <Text className="text-content-muted text-[10px] font-black uppercase ml-1">Pause</Text>
        </TouchableOpacity>
      </View>

      <SessionBar />

      <View className="flex-1 items-center justify-between pb-10">
        {/* Spinner wheel */}
        <View className="w-60 h-60 rounded-full border border-accent-2/10 bg-surface/30 items-center justify-center relative my-4">
          <RNAnimated.View
            style={{ transform: [{ rotate: spinAngle }] }}
            className="w-12 h-36 items-center justify-center z-20"
          >
            <View className="w-3.5 h-14 bg-accent-2 rounded-t-full shadow-lg" />
            <View className="w-7 h-7 rounded-full bg-surface-alt border border-accent-2 -my-2.5" />
            <View className="w-3.5 h-14 bg-surface-alt rounded-b-full" />
          </RNAnimated.View>

          <View className="absolute inset-0 items-center justify-center">
            {players.map((player, idx) => {
              const total = players.length;
              const angle = (idx * 2 * Math.PI) / total - Math.PI / 2;
              const radius = 95;
              const x = radius * Math.cos(angle);
              const y = radius * Math.sin(angle);
              const isSelected = selectedPlayer?.id === player.id;

              return (
                <View
                  key={player.id}
                  style={{
                    position: "absolute",
                    transform: [{ translateX: x }, { translateY: y }],
                  }}
                  className="items-center justify-center"
                >
                  <RNAnimated.View
                    style={
                      isSelected
                        ? {
                            borderColor: c.accent2,
                            borderWidth: 2,
                            borderRadius: 9999,
                            shadowColor: c.accent2,
                            shadowOffset: { width: 0, height: 0 },
                            shadowOpacity: 0.8,
                            shadowRadius: 10,
                            transform: [{ scale: pulseScale }],
                          }
                        : {
                            borderColor: "rgba(255,255,255,0.05)",
                            borderWidth: 1,
                            borderRadius: 9999,
                          }
                    }
                    className="bg-surface/95 px-3 py-1.5 rounded-full"
                  >
                    <Text
                      className={`text-[10px] font-black text-center ${
                        isSelected ? "text-accent-2-ink font-extrabold" : "text-content-muted"
                      }`}
                      numberOfLines={1}
                    >
                      {player.name}
                    </Text>
                  </RNAnimated.View>
                </View>
              );
            })}
          </View>
        </View>

        <TouchableOpacity
          onPress={spinBottle}
          disabled={isSpinning}
          className="bg-accent-2 py-3.5 px-8 rounded-2xl shadow active:scale-95 disabled:opacity-40"
        >
          <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Flasche drehen 🌀</Text>
        </TouchableOpacity>

        {selectedPlayer && (
          <View className="bg-surface border border-accent-2/20 p-5 rounded-3xl w-full items-center my-4 shadow-xl">
            <Text className="text-content-faint text-[8px] font-black uppercase">Ausgewählter Spieler</Text>
            <Text className="text-accent-2-ink text-base font-black mt-0.5 mb-3">{selectedPlayer.name} 👉</Text>

            {todType === null ? (
              <View className="flex-row w-full" style={{ gap: 12 }}>
                <TouchableOpacity
                  onPress={() => pickCard("truth")}
                  className="flex-1 bg-accent/10 border border-accent/35 py-2.5 rounded-xl items-center"
                >
                  <Text className="text-accent-ink font-black text-[10px] uppercase">Wahrheit 🤔</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => pickCard("dare")}
                  className="flex-1 bg-accent-2/10 border border-accent-2/35 py-2.5 rounded-xl items-center"
                >
                  <Text className="text-accent-2-ink font-black text-[10px] uppercase">Pflicht 😈</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View className="w-full items-center">
                <Text className="text-content-faint text-[8px] font-black uppercase mb-1">
                  {todType === "truth" ? "Die Frage:" : "Die Pflichtaufgabe:"}
                </Text>
                <Text className="text-content text-xs font-bold text-center leading-relaxed mb-5">
                  {cardText}
                </Text>

                <View className="flex-row w-full" style={{ gap: 12 }}>
                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic("success");
                      if (session?.active) {
                        session.award(selectedPlayer.id, todType === "dare" ? 20 : 10);
                        session.countRound();
                      }
                      setSelectedPlayer(null);
                      setTodType(null);
                      setCardText("");
                    }}
                    className="flex-1 bg-success py-3 rounded-xl items-center shadow active:scale-95"
                  >
                    <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Erledigt ✓</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic("medium");
                      notify(
                        "Gepasst!",
                        `${selectedPlayer.name} passt — 1 Schluck (auch alkoholfrei) oder 10 Sekunden Tanz-Einlage! 🍻`
                      );
                      session?.countRound();
                      setSelectedPlayer(null);
                      setTodType(null);
                      setCardText("");
                    }}
                    className="flex-1 bg-bg border border-line py-3 rounded-xl items-center"
                  >
                    <Text className="text-content-muted font-bold text-xs">Gepasst 🍻</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        )}

        <View className="h-6" />
      </View>
    </View>
  );
}
