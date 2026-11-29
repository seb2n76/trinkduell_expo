-- Messplan Spielesektion (Abschnitt 8 KONZEPT_SPIELESEKTION.md):
-- Erfasst Session-Dauer, Abbruchpunkt, Abschlussquote und Joker-Nutzung
-- ohne personenbezogene Daten (nur Raumcode als technischer Schluessel).

CREATE TABLE IF NOT EXISTS game_sessions (
  room_code TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  player_count INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  last_activity INTEGER NOT NULL,
  rounds_played INTEGER NOT NULL DEFAULT 0,
  last_scene_id TEXT,
  last_scene_title TEXT,
  last_act INTEGER NOT NULL DEFAULT 1,
  completed INTEGER NOT NULL DEFAULT 0,
  end_reason TEXT,
  jokers_issued INTEGER NOT NULL DEFAULT 0,
  jokers_used INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_started ON game_sessions (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_sessions_game ON game_sessions (game_id);
