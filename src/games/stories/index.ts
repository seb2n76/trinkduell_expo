import { StoryGameId, StoryGameMeta } from "../storyEngine/types";

/**
 * Anzeigedaten der Multi-Device-Story-Spiele für Katalog und Lobby.
 *
 * Bewusst NUR Anzeige: Szenen, Rollen, Hinweise, Fall-Varianten und die
 * Auswertung des Finales liegen ausschließlich auf dem Server
 * (`api/src/games/stories/*.json`).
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
    manifestLabel: "Bordkarten",
    townLabel: "Passagiere",
    isV3: true,
  },
  court_treason_v3: {
    id: "court_treason_v3",
    title: "Der Verrat am Königshof",
    subtitle: "Hof-Intrige · Wappen-Matrix & Kronrat",
    genre: "Intrigen & Deduktion",
    durationMinutes: 35,
    minPlayers: 4,
    maxPlayers: 8,
    themeColor: "#b45309",
    accentColor: "#fbbf24",
    icon: "crown",
    tagline: "Ein vergifteter Kelch, gefälschte Siegel und der schwankende Kronrat.",
    description:
      "König Aldric stirbt beim Winter-Bankett auf Burg Rabenstein. Ein Attentäter sitzt unter den Hohen Häusern! Kombiniert Tafel-Seite, Bund und Siegelring im Notizbuch, bevor die Burg im Bürgerkrieg versinkt.",
    manifestLabel: "Wappen-Liste",
    townLabel: "Kronrat",
    isV3: true,
  },
  haunted_manor_v3: {
    id: "haunted_manor_v3",
    title: "Escape the Haunted Manor",
    subtitle: "Geistervilla · Besessenheit & Mitternachts-Bann",
    genre: "Mystery & Survival",
    durationMinutes: 35,
    minPlayers: 4,
    maxPlayers: 8,
    themeColor: "#4c1d95",
    accentColor: "#a855f7",
    icon: "skull",
    tagline: "Einer von euch trägt den Fluch — enttarnt ihn vor Mitternacht.",
    description:
      "Das Haustor von Villa Rabenhorst fällt ins Schloss und ein unsichtbarer Fluch übernimmt ein Mitglied eurer Expedition. Entlarvt Trugbilder anhand von Flügel, Licht und Schutz-Utensil und vollendet den Bann.",
    manifestLabel: "Expedition",
    townLabel: "Expedition",
    isV3: true,
  },
};

export const STORY_GAMES_LIST: StoryGameMeta[] = [
  STORY_GAMES.murder_express_v3,
  STORY_GAMES.court_treason_v3,
  STORY_GAMES.haunted_manor_v3,
];

export function getStoryGame(id: StoryGameId): StoryGameMeta {
  return STORY_GAMES[id] || STORY_GAMES.murder_express_v3;
}
