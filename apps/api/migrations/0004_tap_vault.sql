-- ENGINORA CITY - Encrypted Tap Vault & Security Audit Logs (v4)
-- Safe to re-run: uses IF NOT EXISTS and never touches historical payment orders or players.

CREATE TABLE IF NOT EXISTS tap_vault_secrets (
  id TEXT PRIMARY KEY,
  secret_key_enc TEXT,
  webhook_secret_enc TEXT,
  secret_key_sha256 TEXT,
  webhook_secret_sha256 TEXT,
  updated_by_role TEXT NOT NULL CHECK (updated_by_role IN ('founder', 'partner')),
  updated_by_name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tap_security_logs (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL CHECK (action IN ('save', 'reveal')),
  actor_role TEXT NOT NULL CHECK (actor_role IN ('founder', 'partner')),
  actor_name TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tap_security_logs_created ON tap_security_logs(created_at DESC);
