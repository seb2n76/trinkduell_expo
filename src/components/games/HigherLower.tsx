import React, { useState } from "react";
import { View, Text, TouchableOpacity, Modal } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { useThemeColors } from "@/services/theme";
import { useNightSession } from "@/games/session";
import { SessionBar } from "./SessionBar";

export interface PlayingCard {
  suit: "♥" | "♦" | "♣" | "♠";
  value: number;
  label: string;
}

export function generateDeck(): PlayingCard[] {
  const suits: PlayingCard["suit"][] = ["♥", "♦", "♣", "♠"];
  const values = [
    { value: 2, label: "2" },
    { value: 3, label: "3" },
    { value: 4, label: "4" },
    { value: 5, label: "5" },
    { value: 6, label: "6" },
    { value: 7, label: "7" },
    { value: 8, label: "8" },
    { value: 9, label: "9" },
    { value: 10, label: "10" },
    { value: 11, label: "J" },
    { value: 12, label: "Q" },
    { value: 13, label: "K" },
    { value: 14, label: "A" },
  ];
  const deck: PlayingCard[] = [];
  for (const suit of suits) {
    for (const v of values) {
      deck.push({ suit, value: v.value, label: v.label });
    }
  }
  return deck.sort(() => Math.random() - 0.5);
}

interface HigherLowerProps {
  onCancel: () => void;
  onMinimize: () => void;
}

export function HigherLower({ onCancel, onMinimize }: HigherLowerProps) {
  const c = useThemeColors();
  const session = useNightSession();

  const [deck, setDeck] = useState<PlayingCard[]>(() => {
    const d = generateDeck();
    d.pop();
    return d;
  });
  const [currentCard, setCurrentCard] = useState<PlayingCard>(() => generateDeck().pop()!);
  const [revealCard, setRevealCard] = useState<PlayingCard | null>(null);
  const [status, setStatus] = useState<"playing" | "predicting" | "correct" | "gameover" | "passed">(
    "playing"
  );
  const [score, setScore] = useState(0);
  const [pot, setPot] = useState(0);
  const [banked, setBanked] = useState(0);
  const [pendingGuess, setPendingGuess] = useState<"higher" | "lower" | "equal" | null>(null);
  const [believers, setBelievers] = useState<string[]>([]);
  const [showWrongModal, setShowWrongModal] = useState(false);

  const startRound = () => {
    const fresh = generateDeck();
    const first = fresh.pop()!;
    setDeck(fresh);
    setCurrentCard(first);
    setRevealCard(null);
    setScore(0);
    setPot(0);
    setPendingGuess(null);
    setBelievers([]);
    setStatus("playing");
    setShowWrongModal(false);
  };

  const playGuess = (guess: "higher" | "lower" | "equal") => {
    if (!currentCard) return;
    triggerHaptic("light");

    if (session?.active && session.players.length >= 3) {
      setPendingGuess(guess);
      setBelievers([]);
      setStatus("predicting");
      return;
    }
    resolveGuess(guess);
  };

  const resolveGuess = (guess: "higher" | "lower" | "equal") => {
    if (!currentCard) return;

    let deckCopy = [...deck];
    if (deckCopy.length === 0) {
      deckCopy = generateDeck();
    }
    const nextCard = deckCopy.pop()!;
    setDeck(deckCopy);
    setRevealCard(nextCard);

    const prevVal = currentCard.value;
    const nextVal = nextCard.value;

    let correct = false;
    if (guess === "higher" && nextVal > prevVal) correct = true;
    if (guess === "lower" && nextVal < prevVal) correct = true;
    if (guess === "equal" && nextVal === prevVal) correct = true;

    // Zuschauer-Tipprunde abrechnen
    if (session?.active && pendingGuess) {
      const activeId = session.currentPlayer?.id;
      for (const p of session.players) {
        if (p.id === activeId) continue;
        const believed = believers.includes(p.id);
        if (believed === correct) session.award(p.id, 5);
      }
    }
    setPendingGuess(null);
    setBelievers([]);

    if (correct) {
      setScore((s) => s + 1);
      setPot((p) => (p === 0 ? 10 : p * 2));
      setStatus("correct");
    } else {
      setStatus("gameover");
      setShowWrongModal(true);
      triggerHaptic("error");
    }
  };

  const nextRound = () => {
    if (!revealCard) return;
    triggerHaptic("success");
    setCurrentCard(revealCard);
    setRevealCard(null);
    setStatus("playing");
  };

  const passAndBank = () => {
    triggerHaptic("success");
    if (session && pot > 0) {
      const player = session.currentPlayer;
      if (player) setBanked(session.award(player.id, pot));
    }
    session?.countRound();
    session?.nextTurn();
    setPot(0);
    setScore(0);
    setStatus("passed");
  };

  const dismissWrongModal = () => {
    triggerHaptic("light");
    setShowWrongModal(false);
    setPot(0);
    setScore(0);
    session?.countRound();
    session?.nextTurn();
    if (revealCard) {
      setCurrentCard(revealCard);
      setRevealCard(null);
      setStatus("playing");
    }
  };

  return (
    <View className="flex-1 bg-bg pt-14 px-5">
      <View className="flex-row items-center justify-between mb-6">
        <TouchableOpacity onPress={onCancel} className="flex-row items-center space-x-1 p-1">
          <Ionicons name="close-circle-outline" size={20} color={c.warning} />
          <Text className="text-warning text-xs font-black uppercase ml-1">Beenden</Text>
        </TouchableOpacity>
        <Text className="text-content text-sm font-black uppercase tracking-wider">Höher oder Tiefer</Text>
        <TouchableOpacity onPress={onMinimize} className="flex-row items-center space-x-1 p-1">
          <Ionicons name="home-outline" size={18} color={c.contentMuted} />
          <Text className="text-content-muted text-[10px] font-black uppercase ml-1">Pause</Text>
        </TouchableOpacity>
      </View>

      <SessionBar />

      <View className="flex-1 items-center justify-between pb-10">
        {/* Score indicator */}
        <View className="flex-row mt-4" style={{ gap: 12 }}>
          <View className="bg-surface border border-line px-5 py-3 rounded-2xl items-center">
            <Text className="text-content-faint text-[8px] font-black uppercase">Aktuelle Serie</Text>
            <Text className="text-content text-base font-black mt-0.5">{score} 🔥</Text>
          </View>
          <View
            className={`px-5 py-3 rounded-2xl items-center border ${
              pot > 0 ? "bg-warning/10 border-warning/40" : "bg-surface border-line"
            }`}
          >
            <Text className="text-content-faint text-[8px] font-black uppercase">Im Topf</Text>
            <Text className={`text-base font-black mt-0.5 ${pot > 0 ? "text-warning" : "text-content-faint"}`}>
              {pot}
            </Text>
          </View>
          {session?.currentPlayer && (
            <View className="bg-surface border border-line px-5 py-3 rounded-2xl items-center">
              <Text className="text-content-faint text-[8px] font-black uppercase">Am Zug</Text>
              <Text className="text-content text-base font-black mt-0.5" numberOfLines={1}>
                {session.currentPlayer.name}
              </Text>
            </View>
          )}
        </View>

        {/* Cards Viewport */}
        <View className="flex-row space-x-6 items-center my-6">
          {currentCard && (
            <View className="w-28 aspect-[5/7] bg-surface border border-line rounded-2xl p-4 justify-between items-center relative shadow-xl">
              <View className="absolute top-2 left-3 flex-row items-center">
                <Text
                  className={`text-sm font-black ${
                    ["♥", "♦"].includes(currentCard.suit) ? "text-danger" : "text-content"
                  }`}
                >
                  {currentCard.label}
                </Text>
                <Text
                  className={`text-xs ml-0.5 ${
                    ["♥", "♦"].includes(currentCard.suit) ? "text-danger" : "text-content-muted"
                  }`}
                >
                  {currentCard.suit}
                </Text>
              </View>
              <View className="flex-1 items-center justify-center mt-3">
                <Text
                  className={`text-4xl ${
                    ["♥", "♦"].includes(currentCard.suit) ? "text-danger" : "text-content-muted"
                  }`}
                >
                  {currentCard.suit}
                </Text>
              </View>
            </View>
          )}

          <Text className="text-content-muted text-lg font-black">vs</Text>

          <View className="w-28 aspect-[5/7] bg-surface border border-line rounded-2xl p-4 justify-between items-center relative overflow-hidden shadow-xl">
            {revealCard ? (
              <>
                <View className="absolute top-2 left-3 flex-row items-center">
                  <Text
                    className={`text-sm font-black ${
                      ["♥", "♦"].includes(revealCard.suit) ? "text-danger" : "text-content"
                    }`}
                  >
                    {revealCard.label}
                  </Text>
                  <Text
                    className={`text-xs ml-0.5 ${
                      ["♥", "♦"].includes(revealCard.suit) ? "text-danger" : "text-content-muted"
                    }`}
                  >
                    {revealCard.suit}
                  </Text>
                </View>
                <View className="flex-1 items-center justify-center mt-3">
                  <Text
                    className={`text-4xl ${
                      ["♥", "♦"].includes(revealCard.suit) ? "text-danger" : "text-content-muted"
                    }`}
                  >
                    {revealCard.suit}
                  </Text>
                </View>
              </>
            ) : (
              <View className="flex-1 items-center justify-center">
                <Ionicons name="help-circle-outline" size={40} color="rgba(255,255,255,0.15)" />
              </View>
            )}
          </View>
        </View>

        {/* Guesses and feedback */}
        <View className="w-full px-5 items-center">
          {status === "playing" && (
            <View className="w-full">
              <View className="flex-row mb-3" style={{ gap: 12 }}>
                <TouchableOpacity
                  onPress={() => playGuess("higher")}
                  className="flex-1 bg-warning/15 border border-warning py-3.5 rounded-2xl items-center active:scale-95"
                >
                  <Text className="text-warning font-black text-xs uppercase tracking-wider">HÖHER ⬆️</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => playGuess("lower")}
                  className="flex-1 bg-accent/15 border border-accent py-3.5 rounded-2xl items-center active:scale-95"
                >
                  <Text className="text-accent-ink font-black text-xs uppercase tracking-wider">TIEFER ⬇️</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={passAndBank}
                disabled={pot === 0}
                className={`w-full py-3.5 rounded-2xl items-center border active:scale-95 ${
                  pot === 0 ? "border-line opacity-50" : "border-success/40 bg-success/10"
                }`}
              >
                <Text
                  className={`font-black text-xs uppercase tracking-wider ${
                    pot === 0 ? "text-content-muted" : "text-success"
                  }`}
                >
                  {pot === 0 ? "Erst etwas gewinnen" : `${pot} Punkte sichern 🤝`}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {status === "predicting" && (
            <View className="w-full items-center">
              <Text className="text-content text-sm font-black mb-1 text-center">
                {session?.currentPlayer?.name} sagt{" "}
                {pendingGuess === "higher" ? "HÖHER ⬆️" : pendingGuess === "lower" ? "TIEFER ⬇️" : "GLEICH"}
              </Text>
              <Text className="text-content-faint text-[11px] font-bold mb-3 text-center">
                Wer glaubt daran? Antippen. Richtig getippt gibt +5 Punkte.
              </Text>

              <View className="w-full flex-row flex-wrap justify-center mb-4" style={{ gap: 8 }}>
                {(session?.players || [])
                  .filter((p) => p.id !== session?.currentPlayer?.id)
                  .map((p) => {
                    const believes = believers.includes(p.id);
                    return (
                      <TouchableOpacity
                        key={p.id}
                        onPress={() => {
                          triggerHaptic("light");
                          setBelievers((b) =>
                            b.includes(p.id) ? b.filter((id) => id !== p.id) : [...b, p.id]
                          );
                        }}
                        className={`px-3 py-2 rounded-xl border ${
                          believes ? "bg-success/15 border-success/50" : "bg-surface border-line"
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-black ${
                            believes ? "text-success" : "text-content-muted"
                          }`}
                        >
                          {believes ? "✓ " : ""}
                          {p.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
              </View>

              <TouchableOpacity
                onPress={() => {
                  triggerHaptic("medium");
                  if (pendingGuess) resolveGuess(pendingGuess);
                }}
                className="w-full bg-warning py-3.5 rounded-2xl items-center active:scale-95 shadow-md"
              >
                <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                  Karte umdrehen 🃏
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {status === "correct" && (
            <View className="w-full items-center">
              <Text className="text-success text-xs font-black uppercase mb-1">Richtig geraten! 🎉</Text>
              <Text className="text-content-faint text-[11px] font-bold mb-3 text-center">
                {pot} Punkte im Topf — weitermachen verdoppelt, ein Fehler kostet alles.
              </Text>
              <View className="flex-row w-full" style={{ gap: 12 }}>
                <TouchableOpacity
                  onPress={passAndBank}
                  className="flex-1 border border-success/40 bg-success/10 py-3.5 rounded-2xl items-center active:scale-95"
                >
                  <Text className="text-success font-black text-xs uppercase tracking-wider">Sichern</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={nextRound}
                  className="flex-1 bg-warning py-3.5 rounded-2xl items-center active:scale-95"
                >
                  <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                    Weiter ({pot * 2})
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {status === "gameover" && (
            <View className="w-full items-center">
              <Text className="text-danger text-xs font-black uppercase mb-3">
                Falsch geraten! 1 Schluck (auch Wasser) oder kleine Aufgabe! 💀
              </Text>
              <TouchableOpacity
                onPress={dismissWrongModal}
                className="w-full bg-danger py-3.5 rounded-2xl items-center active:scale-95 shadow"
              >
                <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                  Weiter spielen 🍻
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {status === "passed" && (
            <View className="w-full items-center">
              <Text className="text-success text-xs font-black uppercase mb-1 text-center px-4">
                {banked > 0 ? `${banked} Punkte gesichert!` : "Sicher weitergegeben."}
              </Text>
              <Text className="text-content-faint text-[11px] font-bold mb-3 text-center px-4">
                {session?.currentPlayer
                  ? `${session.currentPlayer.name} ist dran.`
                  : "Nächster Spieler ist dran."}
              </Text>
              <TouchableOpacity
                onPress={startRound}
                className="w-full bg-warning py-3.5 rounded-2xl items-center active:scale-95 shadow"
              >
                <Text className="text-on-accent font-black text-xs uppercase tracking-wider">
                  Neue Runde starten
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>

      <Modal visible={showWrongModal} transparent={true} animationType="fade">
        <View className="flex-1 bg-black/90 justify-center items-center px-6">
          <View className="bg-surface border-2 border-danger/60 w-full max-w-[300px] rounded-3xl p-6 items-center shadow-2xl">
            <Ionicons name="alert-circle" size={56} color={c.danger} className="mb-4" />
            <Text className="text-danger text-lg font-black uppercase tracking-wider text-center mb-2">
              Falsch geraten!
            </Text>
            <Text className="text-content text-xs font-black text-center mb-6 px-2">
              Nimm 1 Schluck (auch Wasser zählt) — oder übernimm eine kleine Aufgabe!
            </Text>
            <TouchableOpacity
              onPress={dismissWrongModal}
              className="w-full bg-danger py-3.5 rounded-2xl items-center justify-center active:scale-95 shadow"
            >
              <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Schließen</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}
