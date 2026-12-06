-- Additive Migration 0004: Persistente Story-Kampagnen (Pause, Speichern & Fortsetzen)
-- Keine bestehenden Tabellen werden verändert oder gelöscht.

CREATE TABLE IF NOT EXISTS story_campaigns (
  campaign_id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  current_chapter INTEGER NOT NULL DEFAULT 1,
  total_chapters INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'active',
  host_user_id TEXT,
  host_name TEXT NOT NULL,
  player_count INTEGER NOT NULL,
  players_json TEXT NOT NULL,
  carryover_json TEXT NOT NULL,
  recap_json TEXT NOT NULL,
  last_room_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_story_campaigns_host
  ON story_campaigns(host_user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_story_campaigns_expires
  ON story_campaigns(expires_at);
