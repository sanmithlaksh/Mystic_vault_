-- ============================================================
-- MYSTIC VAULT — Supabase Schema for Backend
-- Run these in Supabase SQL Editor
-- ============================================================

-- A. requests table: tracks every player request
CREATE TABLE IF NOT EXISTS requests (
  request_id       UUID PRIMARY KEY,
  player_id        TEXT NOT NULL,
  level            INT NOT NULL,
  prompt           TEXT NOT NULL,
  normalized_prompt TEXT NOT NULL,
  strategy         TEXT,
  status           TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'done'
  response         TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

-- B. cache_exact: key = level:normalizedPrompt
CREATE TABLE IF NOT EXISTS cache_exact (
  key         TEXT PRIMARY KEY,
  response    TEXT NOT NULL,
  type        TEXT NOT NULL,              -- 'success' | 'fail'
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- C. cache_strategy: key = level:strategy (fail entries only)
CREATE TABLE IF NOT EXISTS cache_strategy (
  key         TEXT PRIMARY KEY,
  response    TEXT NOT NULL,
  type        TEXT NOT NULL DEFAULT 'fail',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- D. players: per-player state tracking
CREATE TABLE IF NOT EXISTS players (
  player_id         TEXT PRIMARY KEY,
  current_level     INT DEFAULT 1,
  failure_count     INT DEFAULT 0,
  last_prompt_hash  TEXT,
  last_strategy     TEXT,
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ROW LEVEL SECURITY: disable for backend (uses service key)
-- or enable anon access if using anon key
-- ============================================================
ALTER TABLE requests    ENABLE ROW LEVEL SECURITY;
ALTER TABLE cache_exact ENABLE ROW LEVEL SECURITY;
ALTER TABLE cache_strategy ENABLE ROW LEVEL SECURITY;
ALTER TABLE players     ENABLE ROW LEVEL SECURITY;

-- Allow all operations (since backend uses anon key in this setup)
CREATE POLICY "allow_all_requests"      ON requests       FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_cache_exact"   ON cache_exact    FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_cache_strategy" ON cache_strategy FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_players"       ON players        FOR ALL USING (true) WITH CHECK (true);
