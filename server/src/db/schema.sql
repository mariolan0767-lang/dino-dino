-- DINO DINO PostgreSQL Schema (compatible with Render PostgreSQL & PGlite)

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(24) NOT NULL UNIQUE,
  username_lower VARCHAR(24) NOT NULL UNIQUE,
  email VARCHAR(160) UNIQUE,
  password_hash TEXT NOT NULL,
  language VARCHAR(5) NOT NULL DEFAULT 'tr',
  coins INTEGER NOT NULL DEFAULT 150 CHECK (coins >= 0),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  high_score INTEGER NOT NULL DEFAULT 0,
  total_score BIGINT NOT NULL DEFAULT 0,
  total_distance BIGINT NOT NULL DEFAULT 0,
  total_games INTEGER NOT NULL DEFAULT 0,
  total_obstacles INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  mp_wins INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS items (
  id VARCHAR(64) PRIMARY KEY,
  category VARCHAR(32) NOT NULL,
  rarity VARCHAR(16) NOT NULL,
  name_tr VARCHAR(80) NOT NULL,
  name_en VARCHAR(80) NOT NULL,
  description_tr TEXT NOT NULL,
  description_en TEXT NOT NULL,
  price INTEGER,
  unlock_source VARCHAR(24) NOT NULL DEFAULT 'shop', -- starter | shop | box | both
  visual_key VARCHAR(64) NOT NULL,
  primary_color VARCHAR(16),
  secondary_color VARCHAR(16),
  accent_color VARCHAR(16),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_inventory (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id VARCHAR(64) NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  source VARCHAR(24) NOT NULL DEFAULT 'shop',
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, item_id)
);

CREATE TABLE IF NOT EXISTS user_loadout (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  species_id VARCHAR(64) NOT NULL DEFAULT 'species_classic_green',
  hair_id VARCHAR(64),
  hat_id VARCHAR(64),
  mask_id VARCHAR(64),
  glasses_id VARCHAR(64),
  neck_id VARCHAR(64),
  back_id VARCHAR(64),
  costume_id VARCHAR(64),
  legendary_id VARCHAR(64),
  color_preset_id VARCHAR(64),
  custom_primary VARCHAR(16),
  custom_belly VARCHAR(16),
  custom_accent VARCHAR(16),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS game_runs (
  id VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode VARCHAR(16) NOT NULL DEFAULT 'solo', -- solo | multiplayer
  room_code VARCHAR(16),
  seed INTEGER NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  status VARCHAR(16) NOT NULL DEFAULT 'active', -- active | finished | rejected
  score INTEGER NOT NULL DEFAULT 0,
  distance INTEGER NOT NULL DEFAULT 0,
  obstacles_passed INTEGER NOT NULL DEFAULT 0,
  max_streak INTEGER NOT NULL DEFAULT 0,
  coins_earned INTEGER NOT NULL DEFAULT 0,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  week_key VARCHAR(16) NOT NULL,
  placement INTEGER
);

CREATE INDEX IF NOT EXISTS idx_game_runs_user ON game_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_game_runs_week_score ON game_runs(week_key, score DESC);
CREATE INDEX IF NOT EXISTS idx_game_runs_status ON game_runs(status);

CREATE TABLE IF NOT EXISTS coin_ledger (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  reason VARCHAR(40) NOT NULL,
  ref_id VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, reason, ref_id)
);

CREATE TABLE IF NOT EXISTS weekly_challenges (
  week_key VARCHAR(16) PRIMARY KEY,
  template_id VARCHAR(40) NOT NULL,
  title_tr VARCHAR(80) NOT NULL,
  title_en VARCHAR(80) NOT NULL,
  description_tr TEXT NOT NULL,
  description_en TEXT NOT NULL,
  tasks_json JSONB NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS user_challenge_progress (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_key VARCHAR(16) NOT NULL REFERENCES weekly_challenges(week_key) ON DELETE CASCADE,
  progress_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  reward_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  reward_claimed_at TIMESTAMPTZ,
  reward_item_id VARCHAR(64),
  reward_rarity VARCHAR(16),
  reward_duplicate_coins INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, week_key)
);

CREATE TABLE IF NOT EXISTS user_daily_progress (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_key VARCHAR(16) NOT NULL,
  games_played INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER NOT NULL DEFAULT 0,
  obstacles_passed INTEGER NOT NULL DEFAULT 0,
  claimed_keys JSONB NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE(user_id, day_key)
);

CREATE INDEX IF NOT EXISTS idx_users_high_score ON users(high_score DESC);
CREATE INDEX IF NOT EXISTS idx_users_total_distance ON users(total_distance DESC);
CREATE INDEX IF NOT EXISTS idx_users_total_games ON users(total_games DESC);
