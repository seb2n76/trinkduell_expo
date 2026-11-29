-- SQLite / Cloudflare D1 Schema for TrinkDuell
-- Zusammengefuehrt aus server/schema.sql + initPgSchema() (server/db.js)
-- Alle Zeitstempel werden einheitlich als ISO-8601-UTC-Strings gespeichert,
-- Booleans als INTEGER (0/1), JSONB/Arrays als JSON-kodiertes TEXT.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  avatar TEXT,
  title TEXT,
  rank TEXT,
  points INTEGER NOT NULL DEFAULT 0,
  alcohol_grams REAL NOT NULL DEFAULT 0.0,
  achievements TEXT NOT NULL DEFAULT '[]',
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  selected_title TEXT,
  level INTEGER NOT NULL DEFAULT 1,
  active_quest TEXT,
  reset_code TEXT,
  reset_code_expires_at TEXT,
  reset_code_attempts INTEGER NOT NULL DEFAULT 0,
  -- JWTs issued before this timestamp are rejected (see authenticate()).
  -- Set on password change/reset so stolen long-lived tokens die.
  session_valid_after TEXT,
  push_token TEXT,
  -- Unterscheidet "noch nie eine Schnellwahl gesetzt" (0) von "bewusst geleert" (1).
  quick_picks_set INTEGER NOT NULL DEFAULT 0,
  -- Gesperrte Accounts (Moderation).
  banned INTEGER NOT NULL DEFAULT 0,
  -- XP aus Trinkspielen. Eigene Spalte, damit recalculateUserStats() sie
  -- nicht ueberschreibt, sondern auf die Getraenke-XP addiert.
  game_points INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS drinks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  volume INTEGER NOT NULL,
  abv REAL NOT NULL,
  calories INTEGER NOT NULL DEFAULT 0,
  -- Owner of a user-created drink; NULL = built-in catalog (undeletable).
  -- No FK on purpose: a deleted account must not take shared drinks with it.
  created_by TEXT,
  -- Barcode (EAN-8/EAN-13) fuer den Community-Katalog.
  ean TEXT,
  -- Ausgeblendet (1): taucht nicht mehr in Auswahl auf, loest aber alte Logs
  -- weiter auf. Dubletten werden nie per DELETE entfernt (ON DELETE CASCADE!).
  hidden INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS drink_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  drink_id TEXT NOT NULL REFERENCES drinks(id) ON DELETE CASCADE,
  timestamp TEXT NOT NULL,
  latitude REAL,
  longitude REAL
);

CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  admin_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_ids TEXT NOT NULL DEFAULT '[]',
  pending_user_ids TEXT NOT NULL DEFAULT '[]',
  invite_code TEXT
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL,
  member_ids TEXT NOT NULL DEFAULT '[]',
  end_timestamp TEXT
);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  -- Kein FK auf users(id): Systemmeldungen (Level-Up, Quest-Abschluss,
  -- Admin-Broadcast) nutzen user_id = 'system'. Kontoloeschung raeumt
  -- Nutzerbeitraege explizit in deleteUser() mit ab.
  user_id TEXT NOT NULL,
  text TEXT NOT NULL,
  context_type TEXT NOT NULL, -- 'group', 'event' or 'friends'
  context_id TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  image TEXT
);

CREATE TABLE IF NOT EXISTS duels (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opponent_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  duration INTEGER NOT NULL, -- duration in minutes
  status TEXT NOT NULL, -- 'pending', 'active', 'finished'
  start_time TEXT,
  end_time TEXT,
  creator_points INTEGER NOT NULL DEFAULT 0,
  opponent_points INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS group_quests (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT NOT NULL, -- 'volume', 'water', 'drinks'
  target_value REAL NOT NULL,
  current_value REAL NOT NULL DEFAULT 0.0,
  status TEXT NOT NULL, -- 'active', 'completed', 'failed'
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS friendships (
  id TEXT PRIMARY KEY,
  sender_username TEXT NOT NULL,
  receiver_username TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  group_id TEXT REFERENCES groups(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversation_reads (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_key TEXT NOT NULL,
  last_read_at TEXT NOT NULL,
  PRIMARY KEY (user_id, conversation_key)
);

CREATE TABLE IF NOT EXISTS user_drinks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  drink_id TEXT NOT NULL REFERENCES drinks(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, drink_id)
);

CREATE TABLE IF NOT EXISTS blocks (
  id TEXT PRIMARY KEY,
  blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reported_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reported_username TEXT,
  content_type TEXT NOT NULL, -- 'user' | 'post' | 'message'
  content_id TEXT,
  content_excerpt TEXT,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS feed_reactions (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  UNIQUE(target_id, user_id, emoji)
);

-- Bereits ausgezahlte Spiel-Punkte. Primarschluessel "raum:nutzer" sorgt fuer
-- Idempotenz bei Reconnect oder doppeltem Tap.
CREATE TABLE IF NOT EXISTS game_settlements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_code TEXT NOT NULL,
  points INTEGER NOT NULL,
  timestamp TEXT NOT NULL
);

-- Uebersichts-Index aktiver Spielraeume fuer die Admin-Ansicht. Der eigentliche
-- Spielzustand lebt im Durable Object `GameRoom` (eins pro Raumcode).
CREATE TABLE IF NOT EXISTS game_rooms_index (
  code TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  status TEXT NOT NULL,
  player_count INTEGER NOT NULL DEFAULT 1,
  host_name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_activity INTEGER NOT NULL,
  current_chapter_index INTEGER NOT NULL DEFAULT 0
);

-- Verteiltes Rate Limiting fuer sicherheitsrelevante Endpunkte (pro IP und
-- pro Konto). Abgelaufene Eintraege werden per Cron geloescht.
CREATE TABLE IF NOT EXISTS rate_hits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL
);

-- Indizes
CREATE INDEX IF NOT EXISTS idx_users_lower_name ON users(lower(name));
CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users(lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS idx_drinks_ean ON drinks(ean) WHERE ean IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_invite_code ON groups(invite_code) WHERE invite_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_drink_logs_user_id ON drink_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_drink_logs_user_time ON drink_logs(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_drink_logs_time ON drink_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_posts_time ON posts(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_posts_context ON posts(context_type, context_id);
CREATE INDEX IF NOT EXISTS idx_posts_user_id ON posts(user_id);
CREATE INDEX IF NOT EXISTS idx_duels_players ON duels(creator_id, opponent_id);
CREATE INDEX IF NOT EXISTS idx_group_quests ON group_quests(group_id);
CREATE INDEX IF NOT EXISTS idx_friendships_users ON friendships(sender_username, receiver_username);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(sender_id, receiver_id);
CREATE INDEX IF NOT EXISTS idx_messages_group ON messages(group_id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_time ON messages(receiver_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_messages_group_time ON messages(group_id, timestamp);
CREATE UNIQUE INDEX IF NOT EXISTS idx_blocks_pair ON blocks(blocker_id, blocked_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, timestamp);
CREATE INDEX IF NOT EXISTS idx_user_drinks_user ON user_drinks(user_id, position);
CREATE INDEX IF NOT EXISTS idx_feed_reactions_target ON feed_reactions(target_id);
CREATE INDEX IF NOT EXISTS idx_game_settlements_user ON game_settlements(user_id);
CREATE INDEX IF NOT EXISTS idx_game_rooms_index_activity ON game_rooms_index(last_activity);
CREATE INDEX IF NOT EXISTS idx_rate_hits_expires ON rate_hits(expires_at);
