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
    subtitle: "10 Runden · Machtspiel, Geheim-Pakte & Kronrat",
    genre: "Intrigen & Machtspiel",
    durationMinutes: 32,
    minPlayers: 4,
    maxPlayers: 8,
    themeColor: "#b45309",
    accentColor: "#fbbf24",
    icon: "crown",
    tagline: "Kein Mörder, sondern Kronen: Schmiede Pakte, kaufe Stimmen — oder brich dein Wort.",
    description:
      "König Aldric starb im Frieden, doch der Thron ist leer. Jedes Hohe Haus kämpft um Macht: Schmiedet geheime Stimm-Pakte und Thron-Bündnisse, gewichtet eure Ratsstimmen mit Einfluss und krönt euch im Finale — allein oder zu zweit.",
    manifestLabel: "Pakte & Häuser",
    townLabel: "Hohes Haus",
    isV3: true,
  },
  haunted_manor_v3: {
    id: "haunted_manor_v3",
    title: "Escape the Haunted Manor",
    subtitle: "8 Runden · Reines Co-Op, Raum-Aufteilung & Rätsel",
    genre: "Co-Op Flucht & Rätsel",
    durationMinutes: 26,
    minPlayers: 4,
    maxPlayers: 8,
    themeColor: "#4c1d95",
    accentColor: "#a855f7",
    icon: "skull",
    tagline: "Kein Verräter — nur ein Haus, das euch trennt. Teilt euch auf und entkommt vor Mitternacht.",
    description:
      "Um 23:10 Uhr fällt das Tor von Villa Rabenhorst ins Schloss. Alle spielen gemeinsam gegen die Zeit: Teilt euch auf getrennte Zimmer auf, kombiniert eure privaten Funde im Logbuch, knackt die Bann-Siegel und rettet Eingeschlossene vor Mitternacht.",
    manifestLabel: "Raumkarte",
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
