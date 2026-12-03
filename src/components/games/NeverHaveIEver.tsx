import React, { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "@/services/haptics";
import { GameShell, PromptCard, GameButton } from "./GameShell";
import { Intensity, NEVER_HAVE_I_EVER } from "@/games/content";
import { addTally, cardsLeft, drawCard, getTally, resetTally } from "@/games/decks";
import { useNightSession } from "@/games/session";
import { useThemeColors } from "@/services/theme";

// Kennfarbe des Spiels — Identitaet, kein semantischer UI-Ton.
const ACCENT = "#38bdf8";

const TALLY_KEY = "nhie";
const deckKey = (level: Intensity) => `nhie:${level}`;
function draw(level: Intensity) {
  const text = drawCard(deckKey(level), NEVER_HAVE_I_EVER[level]);
  return { text, left: cardsLeft(deckKey(level), NEVER_HAVE_I_EVER[level]) };
}

/**
 * „Ich hab noch nie" mit Minderheitswertung.
 *
 * Vorher war das ein Kartenstapel: Text lesen, Knopf, nächster Text. Der Reiz
 * des Spiels liegt aber nicht in der Frage, sondern in der Person, die als
 * Einzige die Hand hebt — und genau die wurde nirgends belohnt.
 *
 * Jetzt tippt die Runde, wer es getan hat. Wer als Einziger dasteht, erzählt
 * die Geschichte und kassiert den vollen Punktwert; ist die Mehrheit dabei,
 * ist es eben nichts Besonderes. Jedes Geständnis landet im Dossier und kann
 * später wieder auftauchen.
 *
 * Karten kommen aus einem gemischten Stapel je Stufe: keine Wiederholung,
 * bevor nicht alle einmal dran waren. Dazu zählt die Runde mit, wer wie oft
 * trinken musste — Schluck oder Wasser, die App unterscheidet das bewusst
 * nicht und belohnt keine Menge.
 */
export function NeverHaveIEver({
  onCancel,
  onMinimize,
}: {
  onCancel: () => void;
  onMinimize: () => void;
}) {
  const c = useThemeColors();
  const session = useNightSession();
  const [intensity, setIntensity] = useState<Intensity>("party");
  // Karte und Restzahl werden gemeinsam beim Ziehen festgehalten, nicht im
  // Render aus dem Stapel gelesen.
  const [card, setCard] = useState(() => draw("party"));
  const prompt = card.text;
  const [round, setRound] = useState(1);
  const [tapped, setTapped] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [tally, setTally] = useState<Record<string, number>>(() => getTally(TALLY_KEY));
  const [showStats, setShowStats] = useState(false);

  const players = session?.players || [];
  const hatRunde = session?.active && players.length >= 2;

  const alleine = tapped.length === 1;
  const mehrheit = tapped.length > players.length / 2;
  const left = card.left;

  const next = (level: Intensity = intensity) => {
    triggerHaptic("medium");
    setCard(draw(level));
    setRound((r) => r + 1);
    setTapped([]);
    setRevealed(false);
  };

  const changeIntensity = (level: Intensity) => {
    setIntensity(level);
    setCard(draw(level));
    setTapped([]);
    setRevealed(false);
  };

  const toggle = (id: string) => {
    if (revealed) return;
    triggerHaptic("light");
    setTapped((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  };

  const reveal = () => {
    triggerHaptic("success");
    setRevealed(true);
    // Wer es getan hat, trinkt — Schluck oder Wasser, gezählt wird gleich.
    if (tapped.length > 0) setTally(addTally(TALLY_KEY, tapped));
    if (!session) return;

    // Alleine dastehen ist die Pointe des Spiels — und wird entsprechend
    // bezahlt. In der Mehrheit ist es nichts Besonderes.
    for (const id of tapped) {
      session.award(id, alleine ? 30 : mehrheit ? 5 : 15);
      session.remember(
        id,
        "zugegeben",
        `hat zugegeben: „${prompt.replace(/^…/, "").trim()}"`
      );
    }
    // Wer als Einziger nicht dabei war, ist auch eine Geschichte wert.
    if (tapped.length === players.length - 1 && players.length > 2) {
      const einziger = players.find((p) => !tapped.includes(p.id));
      if (einziger) session.award(einziger.id, 20);
    }
    session.countRound();
  };

  const stats = players
    .map((p) => ({ id: p.id, name: p.name, n: tally[p.id] || 0 }))
    .sort((a, b) => b.n - a.n);
  const maxN = Math.max(1, ...stats.map((s) => s.n));

  return (
    <GameShell
      title="Ich hab noch nie"
      accent={ACCENT}
      onCancel={onCancel}
      onMinimize={onMinimize}
      intensity={intensity}
      onIntensityChange={changeIntensity}
    >
      <Text className="text-content-muted text-xs font-semibold text-center mb-2">
        Runde {round} · noch {left} neue Karten auf dieser Stufe
      </Text>

      {!hatRunde ? (
        // Ohne Runde bleibt es der alte Kartenstapel — besser als gar nichts.
        <>
          <PromptCard
            text={`Ich hab noch nie ${prompt}`}
            hint="Wer es schon gemacht hat, nimmt einen Schluck — Wasser zählt genauso."
            accent={ACCENT}
          />
          <GameButton
            label="Nächste Karte"
            icon="arrow-forward"
            accent={ACCENT}
            onPress={() => next()}
          />
        </>
      ) : (
        <>
          <View
            style={{ borderColor: c.ink }}
            className="bg-surface border-2 rounded-3xl p-5 mb-4"
          >
            <Text className="text-content text-lg font-display text-center leading-relaxed">
              Ich hab noch nie {prompt}
            </Text>
          </View>

          <Text className="text-content-muted text-xs font-semibold text-center mb-3">
            {revealed
              ? alleine
                ? "Ganz allein — erzähl!"
                : mehrheit
                  ? "Die halbe Runde. Also nichts Besonderes."
                  : "Ergebnis"
              : "Wer hat's getan? Antippen."}
          </Text>

          <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
            <View className="gap-2">
              {players.map((p) => {
                const dabei = tapped.includes(p.id);
                return (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => toggle(p.id)}
                    disabled={revealed}
                    style={{ borderColor: dabei ? c.ink : undefined, borderWidth: dabei ? 2 : 1 }}
                    className={`flex-row items-center justify-between p-3 rounded-2xl ${
                      dabei ? "bg-sticker-sky" : "bg-surface border-line"
                    }`}
                  >
                    <Text className="text-content text-sm font-semibold">{p.name}</Text>
                    {dabei ? (
                      <Ionicons name="checkmark-circle" size={20} color={c.ink} />
                    ) : (
                      <Ionicons name="ellipse-outline" size={20} color={c.contentFaint} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {revealed && (
              <View className="bg-surface border border-line rounded-2xl p-3.5 mt-4">
                <Text className="text-content-muted text-xs leading-relaxed">
                  {tapped.length === 0
                    ? "Niemand? Dann trinkt, wer lügt."
                    : alleine
                      ? "Alleiniges Geständnis: Schluck (oder Wasser), volle Punktzahl — und die Runde will jetzt die ganze Geschichte hören."
                      : "Alle, die getippt haben, nehmen einen Schluck — Wasser zählt genauso."}
                </Text>
              </View>
            )}

            {/* Schluck-Statistik: wer musste wie oft? */}
            <TouchableOpacity
              onPress={() => setShowStats((s) => !s)}
              className="flex-row items-center justify-between mt-4 py-2"
            >
              <Text className="text-content text-sm font-semibold">
                Wer musste wie oft trinken?
              </Text>
              <Ionicons name={showStats ? "chevron-up" : "chevron-down"} size={18} color={c.contentMuted} />
            </TouchableOpacity>
            {showStats && (
              <View className="bg-surface border border-line rounded-2xl p-3.5 gap-2.5">
                {stats.map((s) => (
                  <View key={s.id}>
                    <View className="flex-row justify-between mb-1">
                      <Text className="text-content text-xs font-semibold">{s.name}</Text>
                      <Text className="text-content-muted text-xs">
                        {s.n === 1 ? "1-mal" : `${s.n}-mal`}
                      </Text>
                    </View>
                    <View className="h-2.5 rounded-full bg-surface-alt overflow-hidden">
                      <View
                        style={{ width: `${(s.n / maxN) * 100}%`, backgroundColor: ACCENT }}
                        className="h-full rounded-full"
                      />
                    </View>
                  </View>
                ))}
                <Text className="text-content-faint text-xs leading-relaxed mt-1">
                  {"Gezählt wird jedes „Hab ich schon“ — ob Schluck oder Wasser, ist egal."}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    resetTally(TALLY_KEY);
                    setTally({});
                  }}
                  className="self-start py-1"
                >
                  <Text className="text-accent-2-ink text-xs font-semibold">Zurücksetzen</Text>
                </TouchableOpacity>
              </View>
            )}
            <View className="h-4" />
          </ScrollView>

          {revealed ? (
            <GameButton
              label="Nächste Karte"
              icon="arrow-forward"
              accent={ACCENT}
              onPress={() => next()}
            />
          ) : (
            <GameButton label="Auflösen" icon="eye" accent={ACCENT} onPress={reveal} />
          )}
        </>
      )}
    </GameShell>
  );
}

export default NeverHaveIEver;
