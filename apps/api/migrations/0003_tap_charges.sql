-- ENGINORA CITY - Tap Payments Charges Ledger (v3)
-- Safe to re-run: uses IF NOT EXISTS and never touches historical payment orders.

CREATE TABLE IF NOT EXISTS tap_charges (
  charge_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES players(account_id) ON DELETE CASCADE,
  product_type TEXT NOT NULL,
  product_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('test', 'live')),
  amount_sar REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'SAR',
  status TEXT NOT NULL DEFAULT 'INITIATED',
  transaction_url TEXT,
  fulfilled_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tap_charges_account ON tap_charges(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tap_charges_order ON tap_charges(order_id);
