/**
 * Story-Engine für die Multi-Device-RPGs (Story-Engine v3 — Erzählgraph).
 *
 * Statische Story-Imports (Cloudflare Worker ohne fs.readdirSync). Ungültige
 * Stories werden beim Modulstart geloggt und übersprungen — der Worker stürzt
 * nie wegen einer fehlerhaften Story-Datei ab.
 */

import murderExpressV3 from "./stories/murder_express_v3.json" with { type: "json" };
import courtTreasonV3 from "./stories/court_treason_v3.json" with { type: "json" };
import hauntedManorV3 from "./stories/haunted_manor_v3.json" with { type: "json" };
import { renderTemplate, shuffle } from "./template.ts";
import * as storyGraph from "./storyGraph.ts";

const RAW_STORIES: { file: string; data: any }[] = [
  { file: "murder_express_v3.json", data: murderExpressV3 },
  { file: "court_treason_v3.json", data: courtTreasonV3 },
  { file: "haunted_manor_v3.json", data: hauntedManorV3 },
];

const stories = new Map<string, any>();

function loadStories(): void {
  for (const { file, data: story } of RAW_STORIES) {
    try {
      if (!story || typeof story !== "object" || !storyGraph.isGraphFormat(story)) {
        console.error(`[StoryEngine] ${file} ist kein gültiger v3-Erzählgraph — übersprungen.`);
        continue;
      }

      const { errors, warnings } = storyGraph.validateGraph(story);
      if (errors.length > 0) {
        console.error(
          `[StoryEngine] ${file}: Story-Graph ungültig — übersprungen:\n  - ${errors.join("\n  - ")}`
        );
        continue;
      }
      if (warnings.length > 0) {
        console.warn(
          `[StoryEngine] ${file}: ${warnings.length} Hinweise (Textlängen, ungenutzte Wahlen).`
        );
      }
      stories.set(story.id, Object.freeze(story));
    } catch (err) {
      console.error(
        `[StoryEngine] ${file} konnte nicht geladen werden:`,
        err instanceof Error ? err.message : err
      );
    }
  }
}

loadStories();

export function hasStory(id: string): boolean {
  return stories.has(id);
}

export function getStory(id: string): any | null {
  return stories.get(id) || null;
}

export function listStories() {
  return [...stories.values()].map((s) => ({
    id: s.id,
    title: s.title,
    subtitle: s.subtitle,
    genre: s.genre,
    durationMinutes: s.durationMinutes,
    minPlayers: s.minPlayers,
    maxPlayers: s.maxPlayers,
    themeColor: s.themeColor,
    accentColor: s.accentColor,
    icon: s.icon,
    tagline: s.tagline,
    description: s.description,
    chapterCount: storyGraph.totalRoundsOf(s),
  }));
}

export const isGraphFormat = storyGraph.isGraphFormat;
export const _renderTemplate = renderTemplate;
export const _shuffle = shuffle;
