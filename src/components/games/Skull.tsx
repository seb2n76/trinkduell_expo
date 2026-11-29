import React, { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { useThemeColors } from "@/services/theme";
import { useNightSession } from "@/games/session";
import { SessionBar } from "./SessionBar";
import { generateDeck, type PlayingCard } from "./HigherLower";

export interface SkullRule {
  value: string;
  name: string;
  desc: string;
}

const SKULL_RULES_NORMAL: Record<string, SkullRule> = {
  "2": { value: "2", name: "Wahl", desc: "Verteile 1 Schluck (auch Wasser) oder eine kleine Aufgabe an jemanden in der Runde." },
  "3": { value: "3", name: "Selbst", desc: "Nimm 1 Schluck (auch alkoholfrei) oder erzähle einen kurzen Fun-Fact über dich." },
  "4": { value: "4", name: "Boden", desc: "Alle berühren den Boden. Der Letzte nimmt 1 Schluck oder macht 5 Kniebeugen." },
  "5": { value: "5", name: "Team 1", desc: "Alle links von dir stoßen mit einem Schluck an — oder klatschen gemeinsam im Takt." },
  "6": { value: "6", name: "Team 2", desc: "Alle rechts von dir stoßen mit einem Schluck an — oder vergeben ein Kompliment." },
  "7": { value: "7", name: "Himmel", desc: "Alle strecken die Arme in die Luft. Der Letzte nimmt 1 Schluck oder denkt sich einen Toast aus." },
  "8": { value: "8", name: "Kumpel", desc: "Wähle einen Spiel-Partner. Immer wenn du anstößt, stößt ihr zusammen an (auch mit Wasser)." },
  "9": { value: "9", name: "Reimrunde", desc: "Sage ein Wort. Die Runde reimt im Kreis. Wer zögert, nimmt 1 Schluck oder setzt eine Runde aus." },
  "10": { value: "10", name: "Kategorie", desc: "Nenne eine Kategorie (z. B. Automarken). Wer nichts mehr weiß, nimmt 1 Schluck oder wählt die nächste Kategorie." },
  "J": { value: "J", name: "Regel", desc: "Stelle eine lustige Hausregel auf (z. B. keine Vornamen). Wer sie bricht, nimmt 1 Schluck oder zahlt ein Kompliment." },
  "Q": { value: "Q", name: "Fragekönig", desc: "Wer deine Fragen beantwortet, nimmt 1 Schluck oder antwortet mit einer Gegenfrage. Gilt bis zur nächsten Dame." },
  "K": { value: "K", name: "Königskrone", desc: "Erfinde einen gemeinsamen Toast für die Runde. Der vierte König hält eine 15-Sekunden-Festrede (oder nimmt 1 Schluck)." },
  "A": { value: "A", name: "Welle", desc: "La-Ola-Welle reihum! Wer den Einsatz verpasst, nimmt 1 Schluck (auch Wasser zählt) oder startet die nächste Runde." },
};

const SKULL_RULES_HARDCORE: Record<string, SkullRule> = {
  "2": { value: "2", name: "Doppel-Wahl", desc: "Verteile zwei Aufgaben oder je 1 Schluck (auch Wasser) auf zwei Mitspieler." },
  "3": { value: "3", name: "Solo-Challenge", desc: "Mach 10 Sekunden eine witzige Pose — oder nimm 1 Schluck (auch alkoholfrei)." },
  "4": { value: "4", name: "Boden-Sprint", desc: "Alle berühren den Boden. Der Letzte macht 5 Hampelmänner oder nimmt 1 Schluck." },
  "5": { value: "5", name: "Fitness-Runde", desc: "Alle mit dunklem Oberteil machen 5 Kniebeugen — oder stoßen mit 1 Schluck an." },
  "6": { value: "6", name: "Ehrengast", desc: "Bestimme den Ehrengast der Runde: alle stoßen auf ihn an (auch mit Wasser) oder applaudieren." },
  "7": { value: "7", name: "Blitz-Reaktion", desc: "Alle tippen auf den Tisch. Der Letzte erzählt eine kurze Anekdote oder nimmt 1 Schluck." },
  "8": { value: "8", name: "Trio-Pakt", desc: "Wähle 2 Partner: ihr spielt die nächsten 3 Runden im Team und stoßt gemeinsam an (auch mit Wasser)." },
  "9": { value: "9", name: "Turbo-Reim", desc: "Schnelles Reimen im Kreis. Wer patzt, imitiert ein Tier oder nimmt 1 Schluck." },
  "10": { value: "10", name: "Kategorie-Duell", desc: "Knifflige Kategorie wählen. Wer passt, gibt 1 Kompliment oder nimmt 1 Schluck." },
  "J": { value: "J", name: "Regel-Meister", desc: "Erstelle eine kreative Regel. Wer sie bricht, macht eine Verbeugung oder nimmt 1 Schluck." },
  "Q": { value: "Q", name: "Beichtstuhl", desc: "Beantworte eine mutige Frage der Gruppe ehrlich — oder nimm 1 Schluck (auch alkoholfrei)." },
  "K": { value: "K", name: "Königs-Aufgabe", desc: "Wer den König zieht, bringt der Runde eine Runde Wasser oder denkt sich die nächste Gruppen-Challenge aus." },
  "A": { value: "A", name: "Synchron-Toast", desc: "Alle heben gleichzeitig das Glas (Wasser zählt!) und sagen synchron ein Wort. Wer danebenliegt, erzählt einen Witz oder nimmt 1 Schluck." },
};

const SKULL_RULES_SPICY: Record<string, SkullRule> = {
  "2": { value: "2", name: "Kompliment-Wahl", desc: "Mach der Person mit dem besten Stil in der Runde ein Kompliment — oder nimm 1 Schluck." },
  "3": { value: "3", name: "Blickkontakt", desc: "Halte 15 Sekunden Blickkontakt mit deinem Nachbarn ohne zu lachen — oder nimm 1 Schluck." },
  "4": { value: "4", name: "Accessoire-Tausch", desc: "Tausche für 2 Runden ein Accessoire (Brille, Cap, Uhr) mit jemandem — oder nimm 1 Schluck." },
  "5": { value: "5", name: "Chat-Beichte", desc: "Erzähle von der peinlichsten Nachricht, die du je verschickt hast — oder nimm 1 Schluck." },
  "6": { value: "6", name: "Tanz-Einlage", desc: "Zeige 10 Sekunden lang deinen besten Dance-Move für die Runde — oder nimm 1 Schluck." },
  "7": { value: "7", name: "Umarmungs-Runde", desc: "Gib jemandem deiner Wahl ein High-Five oder eine Umarmung (nur wenn beide wollen) — oder nimm 1 Schluck." },
  "8": { value: "8", name: "Charme-Offensive", desc: "Sag der Person links von dir deinen schlechtesten Anmachspruch — oder nimm 1 Schluck." },
  "9": { value: "9", name: "Date-Story", desc: "Erzähle kurz von deinem lustigsten Date-Erlebnis — oder nimm 1 Schluck." },
  "10": { value: "10", name: "Wahrheit oder Wahl", desc: "Beantworte eine Flirt-Frage der Runde ehrlich — oder nimm 1 Schluck (auch Wasser zählt)." },
  "J": { value: "J", name: "Schulter-Check", desc: "Lobe zwei Dinge, die du an der Person rechts von dir besonders magst — oder nimm 1 Schluck." },
  "Q": { value: "Q", name: "Geheimnis-Frage", desc: "Stelle einer Person deiner Wahl eine mutige Frage — wer passt, nimmt 1 Schluck." },
  "K": { value: "K", name: "Film-Szene", desc: "Sprich deinen nächsten Satz so dramatisch wie in einer Liebesszene — oder nimm 1 Schluck." },
  "A": { value: "A", name: "Runden-Toast", desc: "Bringe einen charmanten Toast auf die gesamte Runde aus — wer lacht, nimmt 1 Schluck (auch alkoholfrei)." },
};

interface SkullProps {
  onCancel: () => void;
  onMinimize: () => void;
}

export function Skull({ onCancel, onMinimize }: SkullProps) {
  const c = useThemeColors();
  const session = useNightSession();

  const [mode, setMode] = useState<"normal" | "hardcore" | "spicy">("normal");
  const [deck, setDeck] = useState<PlayingCard[]>(() => generateDeck());
  const [currentCard, setCurrentCard] = useState<PlayingCard | null>(null);

  const getRule = (card: PlayingCard | null): SkullRule => {
    if (!card) return { value: "", name: "", desc: "" };
    const rules =
      mode === "hardcore"
        ? SKULL_RULES_HARDCORE
        : mode === "spicy"
          ? SKULL_RULES_SPICY
          : SKULL_RULES_NORMAL;
    return (
      rules[card.label] || {
        value: card.label,
        name: "Aufgabe",
        desc: "Nimm 1 Schluck (auch Wasser zählt) oder stell dich einer kleinen Aufgabe! 🍻",
      }
    );
  };

  const shuffleDeck = () => {
    triggerHaptic("medium");
    setDeck(generateDeck());
    setCurrentCard(null);
  };

  const drawCard = () => {
    let deckCopy = [...deck];
    if (deckCopy.length === 0) {
      deckCopy = generateDeck();
    }
    triggerHaptic("medium");
    const drawn = deckCopy.pop()!;
    setDeck(deckCopy);
    setCurrentCard(drawn);

    const rule = getRule(drawn);
    if (rule.name) {
      session?.addRule({ source: "Skull", name: rule.name, desc: rule.desc });
    }
    session?.countRound();
  };

  return (
    <View className="flex-1 bg-bg pt-14 px-5">
      <View className="flex-row items-center justify-between mb-6">
        <TouchableOpacity onPress={onCancel} className="flex-row items-center space-x-1 p-1">
          <Ionicons name="close-circle-outline" size={20} color={c.success} />
          <Text className="text-success text-xs font-black uppercase ml-1">Beenden</Text>
        </TouchableOpacity>
        <Text className="text-content text-sm font-black uppercase tracking-wider">Skull Kartenspiel</Text>
        <TouchableOpacity onPress={onMinimize} className="flex-row items-center space-x-1 p-1">
          <Ionicons name="home-outline" size={18} color={c.contentMuted} />
          <Text className="text-content-muted text-[10px] font-black uppercase ml-1">Pause</Text>
        </TouchableOpacity>
      </View>

      <SessionBar />

      {/* Mode Switcher — wechselt direkt ohne das Deck zurueckzusetzen */}
      <View className="flex-row bg-surface border border-line rounded-2xl p-1 mb-5">
        {[
          { key: "normal", label: "Normal 🍻", color: "text-success" },
          { key: "hardcore", label: "Hardcore 🔥", color: "text-danger" },
          { key: "spicy", label: "18+ Spicy 🔞", color: "text-accent-2-ink" },
        ].map((m) => (
          <TouchableOpacity
            key={m.key}
            onPress={() => {
              triggerHaptic("light");
              setMode(m.key as "normal" | "hardcore" | "spicy");
            }}
            className={`flex-1 py-2 items-center rounded-xl ${
              mode === m.key ? "bg-bg border border-line" : ""
            }`}
          >
            <Text className={`text-[9px] font-black uppercase tracking-wider ${m.color}`}>{m.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ alignItems: "center", justifyContent: "space-between", flexGrow: 1, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          onPress={drawCard}
          className={`w-64 aspect-[5/7] bg-surface rounded-3xl p-5 justify-between border-2 shadow-2xl items-center relative ${
            mode === "hardcore"
              ? "border-danger/40"
              : mode === "spicy"
                ? "border-accent-2/40"
                : "border-success/40"
          }`}
        >
          {currentCard ? (
            <>
              <View className="absolute top-4 left-5 flex-row items-center">
                <Text
                  className={`text-xl font-black ${
                    ["♥", "♦"].includes(currentCard.suit) ? "text-danger" : "text-content"
                  }`}
                >
                  {currentCard.label}
                </Text>
                <Text
                  className={`text-base ml-0.5 ${
                    ["♥", "♦"].includes(currentCard.suit) ? "text-danger" : "text-content-muted"
                  }`}
                >
                  {currentCard.suit}
                </Text>
              </View>
              <View className="items-center justify-center flex-1 mt-6">
                <Text
                  className={`text-lg font-black uppercase text-center ${
                    mode === "hardcore"
                      ? "text-danger"
                      : mode === "spicy"
                        ? "text-accent-2-ink"
                        : "text-success"
                  }`}
                >
                  {getRule(currentCard).name}
                </Text>
                <Text className="text-content text-[11px] font-bold text-center mt-2 px-1 leading-relaxed">
                  {getRule(currentCard).desc}
                </Text>
              </View>
              <View className="w-full border-t border-line pt-2 items-center">
                <Text className="text-[8px] font-black text-warning tracking-wider uppercase">
                  Regel aktiv — bleibt in der Leiste! 🍻
                </Text>
              </View>
            </>
          ) : (
            <View className="flex-1 items-center justify-center">
              <Ionicons
                name="beer"
                size={56}
                color={mode === "hardcore" ? c.danger : mode === "spicy" ? c.accent2 : c.success}
                className="mb-2"
              />
              <Text className="text-content text-xs font-black uppercase tracking-wider text-center">
                Tippe zum Ziehen!
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <View className="w-full px-5 items-center mt-6">
          <Text className="text-content-faint text-[9px] font-extrabold uppercase tracking-widest mb-3">
            Karten übrig: {deck.length} / 52
          </Text>

          <View className="flex-row w-full" style={{ gap: 12 }}>
            <TouchableOpacity
              onPress={shuffleDeck}
              className="flex-1 bg-surface border border-line py-3.5 rounded-2xl items-center"
            >
              <Text className="text-content-muted font-black text-xs">Mischen 🔄</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={drawCard}
              className="flex-1 bg-success py-3.5 rounded-2xl items-center active:scale-95"
            >
              <Text className="text-on-accent font-black text-xs uppercase tracking-wider">Ziehen ➡️</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
