import { StoryGameId, StoryGameMeta } from "../storyEngine/types";

/**
 * Anzeigedaten der Story-Spiele für Katalog und Lobby.
 *
 * Bewusst NUR Anzeige: Kapitel, Rollen, Auswahl-Effekte und die Auswertung
 * des Finales liegen ausschließlich auf dem Server (`api/src/games/stories/*.json`).
 *
 * Hinweis zur Abwärtskompatibilität: `murder_express` (v2) bleibt in
 * `STORY_GAMES` auflösbar, falls ein Nutzer einer Lobby aus einer älteren
 * App-Version beitritt. In der Lobby neuer Clients wird `murder_express_v3`
 * angeboten.
 */
export const STORY_GAMES: Record<StoryGameId, StoryGameMeta> = {
  murder_express_v3: {
    id: "murder_express_v3",
    title: "Mord im Mitternachts-Express",
    subtitle: "1920er Noir-Krimi · Tiefe Ermittlung",
    genre: "Krimi & Deduktion",
    durationMinutes: 35,
    minPlayers: 4,
    maxPlayers: 8,
    themeColor: "#0284c7",
    accentColor: "#38bdf8",
    icon: "train",
    tagline: "Verteilte Hinweise, falsche Spuren und echte Konsequenzen.",
    description:
      "Der Nachtzug steckt im Hochgebirgstunnel fest. Baron von Falkenstein liegt tot im Salonwagen. Kombiniert geheime Hinweise im Notizbuch, entlarvt Falschspuren und überführt den Täter vor der Grenze.",
    isV3: true,
  },
  court_treason: {
    id: "court_treason",
    title: "Der Verrat am Königshof",
    subtitle: "Intrigen, geheime Rollen & Diplomatie",
    genre: "Intrigen & Rollenspiel",
    durationMinutes: 25,
    minPlayers: 3,
    maxPlayers: 12,
    themeColor: "#b45309",
    accentColor: "#fbbf24",
    icon: "crown",
    tagline: "Wer goss das Gift in den königlichen Kelch?",
    description:
      "Der König liegt vergiftet im Thronsaal. Ein Attentäter sitzt mit am Tisch! Schafft es der Inquisitor, die Wahrheit ans Licht zu bringen, oder verurteilt der Kronrat die Falschen?",
  },
  haunted_manor: {
    id: "haunted_manor",
    title: "Escape the Haunted Manor",
    subtitle: "Co-Op Horror Survival & Besessenheit",
    genre: "Survival-Horror & Co-Op",
    durationMinutes: 20,
    minPlayers: 3,
    maxPlayers: 12,
    themeColor: "#4c1d95",
    accentColor: "#a855f7",
    icon: "skull",
    tagline: "Überlebt die Nacht in der verfluchten Villa.",
    description:
      "Ihr seid in einer Geistervilla gefangen! Das Team teilt sich 100 Lebenspunkte. Findet die 3 Bann-Schlüssel, bevor der Dämon euch alle übernimmt!",
  },
  murder_express: {
    id: "murder_express",
    title: "Mord im Mitternachts-Express (Klassik)",
    subtitle: "1920er Noir Whodunnit & Kreuzverhör",
    genre: "Krimi & Social Deduction",
    durationMinutes: 25,
    minPlayers: 3,
    maxPlayers: 12,
    themeColor: "#0284c7",
    accentColor: "#38bdf8",
    icon: "train",
    tagline: "Ein Schneesturm, ein Toter und kein Alibi.",
    description:
      "Der Luxuszug steht tief im Gebirge still. Baron von Falkenstein liegt tot im Salonwagen! Jeder Passagier verbirgt ein dunkles Geheimnis.",
  },
};

export const STORY_GAMES_LIST: StoryGameMeta[] = [
  STORY_GAMES.murder_express_v3,
  STORY_GAMES.court_treason,
  STORY_GAMES.haunted_manor,
];

export function getStoryGame(id: StoryGameId): StoryGameMeta {
  return STORY_GAMES[id] || STORY_GAMES.murder_express_v3;
}
