/**
 * Story-Engine für die Multi-Device-RPGs (Story-Engine v3 — Erzählgraph).
 *
 * Statische Story-Imports (Cloudflare Worker ohne fs.readdirSync). Ungültige
 * Stories werden beim Modulstart geloggt und übersprungen — der Worker stürzt
 * nie wegen einer fehlerhaften Story-Datei ab.
 */

import murderExpressV3 from "./stories/murder_express_v3.json" with { type: "json" };
import murderExpressV3Ch2 from "./stories/murder_express_v3_ch2.json" with { type: "json" };
import murderExpressV3Ch3 from "./stories/murder_express_v3_ch3.json" with { type: "json" };
import courtTreasonV3 from "./stories/court_treason_v3.json" with { type: "json" };
import hauntedManorV3 from "./stories/haunted_manor_v3.json" with { type: "json" };
import { renderTemplate, shuffle } from "./template.ts";
import * as storyGraph from "./storyGraph.ts";

const RAW_STORIES: { file: string; data: any }[] = [
  { file: "murder_express_v3.json", data: murderExpressV3 },
  { file: "court_treason_v3.json", data: courtTreasonV3 },
  { file: "haunted_manor_v3.json", data: hauntedManorV3 },
];

/**
 * Pilot-Kampagne laut Betreiber-Freigabe (docs/story/FREIGABE_KAMPAGNEN.md):
 * Ausschließlich „Mord im Mitternachts-Express“ besitzt Kapitel 1–3.
 * Kapitel 1 bleibt unverändert murder_express_v3.json.
 */
const RAW_CAMPAIGNS: Record<string, { file: string; data: any }[]> = {
  murder_express_v3: [
    { file: "murder_express_v3.json", data: murderExpressV3 },
    { file: "murder_express_v3_ch2.json", data: murderExpressV3Ch2 },
    { file: "murder_express_v3_ch3.json", data: murderExpressV3Ch3 },
  ],
};

const stories = new Map<string, any>();
const campaigns = new Map<string, any[]>();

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

  for (const [gameId, entries] of Object.entries(RAW_CAMPAIGNS)) {
    try {
      const chapters = entries.map((e) => e.data);
      const res = storyGraph.validateCampaign(chapters);
      if (!res.ok) {
        console.error(
          `[StoryEngine] Kampagne ${gameId} ungültig — übersprungen:\n  - ${res.errors.join("\n  - ")}`
        );
        continue;
      }
      campaigns.set(
        gameId,
        chapters.map((ch) => Object.freeze(ch))
      );
    } catch (err) {
      console.error(
        `[StoryEngine] Kampagne ${gameId} konnte nicht geladen werden:`,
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

export function hasCampaign(gameId: string): boolean {
  const list = campaigns.get(gameId);
  return Array.isArray(list) && list.length > 1;
}

export function getCampaignChapters(gameId: string): any[] | null {
  return campaigns.get(gameId) || null;
}

export function getStoryChapter(gameId: string, chapterNumber = 1): any | null {
  if (chapterNumber <= 1) return getStory(gameId);
  const list = campaigns.get(gameId);
  if (!list) return null;
  return list[chapterNumber - 1] || null;
}

export function listStories() {
  return [...stories.values()].map((s) => {
    const camp = campaigns.get(s.id);
    return {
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
      hasCampaign: Array.isArray(camp) && camp.length > 1,
      campaignChapters: Array.isArray(camp) ? camp.length : 1,
    };
  });
}

export const isGraphFormat = storyGraph.isGraphFormat;
export const _renderTemplate = renderTemplate;
export const _shuffle = shuffle;
