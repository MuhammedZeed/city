-- ENGINORA CITY - Game Graphics Overrides Table
CREATE TABLE IF NOT EXISTS game_graphics (
  asset_key TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  width INTEGER,
  height INTEGER,
  byte_size INTEGER NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
