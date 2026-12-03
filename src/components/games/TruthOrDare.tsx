import React, { useEffect, useRef, useState } from "react";
import { View, Text, ScrollView, Animated as RNAnimated, Easing as RNEasing } from "react-native";
import { triggerHaptic } from "@/services/haptics";
import { notify } from "@/services/dialogs";
import { useThemeColors } from "@/services/theme";
import { DARES, Intensity, TRUTHS } from "@/games/content";
import { drawCard } from "@/games/decks";
import { useNightSession } from "@/games/session";
import { Button, StickerSurface, useStickerShadow } from "@/components/ui";
import { GameShell } from "./GameShell";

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

// Kennfarbe des Spiels — Identität, kein semantischer UI-Ton.
const ACCENT = "#F54E2A";

const WHEEL = 300;
const CHIP_RADIUS = 118;

/**
 * Die Flasche als Sticker: Korken, Hals und Bauch mit durchgehender
 * Tinten-Kontur. Vorher waren das zwei Balken in Akzent und Creme — die
 * cremefarbene Hälfte verschwand auf dem cremefarbenen Hintergrund.
 * Der Hals zeigt nach oben (0°) und damit auf den gezogenen Spieler.
 */
function Bottle() {
  const c = useThemeColors();
  const border = { borderWidth: 2, borderColor: c.ink };
  return (
    <View style={{ width: 56, height: 176, alignItems: "center" }}>
      {/* Korken */}
      <View style={[border, { width: 16, height: 12, borderRadius: 4, backgroundColor: c.accent }]} />
      {/* Hals */}
      <View
        style={[
          border,
          { width: 20, height: 46, marginTop: -2, borderRadius: 6, backgroundColor: c.stickerMint },
        ]}
      />
      {/* Bauch mit Etikett */}
      <View
        style={[
          border,
          {
            width: 52,
            height: 106,
            marginTop: -4,
            borderRadius: 18,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            backgroundColor: c.stickerMint,
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          },
        ]}
      >
        <View
          style={[
            border,
            {
              width: 52,
              height: 34,
              backgroundColor: c.stickerSun,
              alignItems: "center",
              justifyContent: "center",
            },
          ]}
        >
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent }} />
        </View>
      </View>
    </View>
  );
}

export function TruthOrDare({ players, onCancel, onMinimize }: TruthOrDareProps) {
  const c = useThemeColors();
  const session = useNightSession();
  const wheelShadow = useStickerShadow(4);

  const [intensity, setIntensity] = useState<Intensity>("party");
  const [selectedPlayer, setSelectedPlayer] = useState<LocalPlayer | null>(null);
  const [todType, setTodType] = useState<"truth" | "dare" | null>(null);
  const [cardText, setCardText] = useState("");
  const [isSpinning, setIsSpinning] = useState(false);

  const spinAnim = useRef(new RNAnimated.Value(0)).current;
  const currentRotationValRef = useRef(0);
  const lastIndexRef = useRef<number | null>(null);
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
            toValue: 1.1,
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

  const resetTurn = () => {
    setSelectedPlayer(null);
    setTodType(null);
    setCardText("");
  };

  const spinBottle = () => {
    if (isSpinning || players.length === 0) return;

    triggerHaptic("medium");
    setIsSpinning(true);
    resetTurn();

    // Ab drei Spielern nicht zweimal hintereinander dieselbe Person.
    let randomIndex = Math.floor(Math.random() * players.length);
    if (players.length > 2 && randomIndex === lastIndexRef.current) {
      randomIndex = (randomIndex + 1 + Math.floor(Math.random() * (players.length - 1))) % players.length;
    }
    lastIndexRef.current = randomIndex;

    const rotations = 5;
    const playerAngle = (randomIndex * 360) / players.length;
    const lastAngle = currentRotationValRef.current % 360;
    const targetAngle = lastAngle + 360 * rotations + ((playerAngle - lastAngle + 360) % 360);

    spinAnim.setValue(lastAngle);
    currentRotationValRef.current = targetAngle;

    RNAnimated.timing(spinAnim, {
      toValue: targetAngle,
      duration: 2600,
      easing: RNEasing.out(RNEasing.cubic),
      useNativeDriver: true,
    }).start(async () => {
      if (!isMountedRef.current) return;
      await triggerHaptic("success");
      setIsSpinning(false);
      const chosen = players[randomIndex];
      if (chosen) setSelectedPlayer(chosen);
    });
  };

  const pickCard = (type: "truth" | "dare") => {
    triggerHaptic("light");
    // Eigener Stapel je Art und Stufe: keine Karte kommt doppelt, bevor
    // nicht alle einmal dran waren.
    const pool = type === "truth" ? TRUTHS[intensity] : DARES[intensity];
    setTodType(type);
    setCardText(drawCard(`tod:${type}:${intensity}`, pool));
  };

  const spinAngle = spinAnim.interpolate({
    inputRange: [0, 360],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <GameShell
      title="Wahrheit oder Pflicht"
      accent={ACCENT}
      onCancel={onCancel}
      onMinimize={onMinimize}
      intensity={intensity}
      onIntensityChange={(level) => {
        setIntensity(level);
        setTodType(null);
        setCardText("");
      }}
    >
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ alignItems: "center", paddingBottom: 32 }}
      >
        {/* Drehscheibe */}
        <View
          style={[
            wheelShadow,
            {
              width: WHEEL,
              height: WHEEL,
              borderRadius: WHEEL / 2,
              backgroundColor: c.surfaceAlt,
              alignItems: "center",
              justifyContent: "center",
            },
          ]}
          className="my-2"
        >
          {/* Innenkreis als Teller unter der Flasche */}
          <View
            style={{
              position: "absolute",
              width: 190,
              height: 190,
              borderRadius: 95,
              borderWidth: 2,
              borderColor: c.ink,
              borderStyle: "dashed",
              opacity: 0.25,
            }}
          />

          <RNAnimated.View style={{ transform: [{ rotate: spinAngle }], zIndex: 2 }}>
            <Bottle />
          </RNAnimated.View>

          <View
            pointerEvents="none"
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", zIndex: 3 }}
          >
            {players.map((player, idx) => {
              const angle = (idx * 2 * Math.PI) / players.length - Math.PI / 2;
              const x = CHIP_RADIUS * Math.cos(angle);
              const y = CHIP_RADIUS * Math.sin(angle);
              const isSelected = selectedPlayer?.id === player.id;

              return (
                <View
                  key={player.id}
                  style={{ position: "absolute", transform: [{ translateX: x }, { translateY: y }] }}
                >
                  <RNAnimated.View
                    style={{
                      borderWidth: 2,
                      borderColor: c.ink,
                      borderRadius: 999,
                      backgroundColor: isSelected ? c.accent2 : c.surface,
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      maxWidth: 104,
                      transform: [{ scale: isSelected ? pulseScale : 1 }],
                    }}
                  >
                    <Text
                      style={{ color: isSelected ? c.onAccent2 : c.ink }}
                      className="text-xs font-bold text-center"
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

        <View className="w-full mt-5">
          <Button
            label={isSpinning ? "Dreht sich …" : "Flasche drehen"}
            icon="refresh"
            size="lg"
            fullWidth
            onPress={spinBottle}
            disabled={isSpinning || players.length === 0}
          />
        </View>

        {selectedPlayer && (
          <StickerSurface radius="sheet" className="w-full items-center mt-5 p-5">
            <Text className="text-content-muted text-xs font-semibold">Die Flasche zeigt auf</Text>
            <Text className="text-content font-display text-2xl mt-0.5 mb-4">
              {selectedPlayer.name}
            </Text>

            {todType === null ? (
              <View className="flex-row w-full" style={{ gap: 12 }}>
                <View className="flex-1">
                  <Button label="Wahrheit" variant="secondary" fullWidth onPress={() => pickCard("truth")} />
                </View>
                <View className="flex-1">
                  <Button label="Pflicht" variant="primary" fullWidth onPress={() => pickCard("dare")} />
                </View>
              </View>
            ) : (
              <View className="w-full items-center">
                <Text className="text-content-muted text-xs font-semibold mb-1">
                  {todType === "truth" ? "Wahrheit" : "Pflicht"}
                </Text>
                <Text className="text-content text-base font-semibold text-center leading-relaxed mb-5">
                  {cardText}
                </Text>

                <View className="flex-row w-full" style={{ gap: 12 }}>
                  <View className="flex-1">
                    <Button
                      label="Erledigt"
                      icon="checkmark"
                      variant="secondary"
                      fullWidth
                      onPress={() => {
                        triggerHaptic("success");
                        if (session?.active) {
                          session.award(selectedPlayer.id, todType === "dare" ? 20 : 10);
                          session.countRound();
                        }
                        resetTurn();
                      }}
                    />
                  </View>
                  <View className="flex-1">
                    <Button
                      label="Passen"
                      variant="neutral"
                      fullWidth
                      onPress={() => {
                        triggerHaptic("medium");
                        notify(
                          "Gepasst!",
                          `${selectedPlayer.name} passt: 1 Schluck (Wasser zählt genauso) oder 10 Sekunden Tanz-Einlage.`
                        );
                        session?.countRound();
                        resetTurn();
                      }}
                    />
                  </View>
                </View>
              </View>
            )}
          </StickerSurface>
        )}
      </ScrollView>
    </GameShell>
  );
}
