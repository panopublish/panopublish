-- Optional. Apply separately before enabling opt-in signup attribution.
CREATE TABLE IF NOT EXISTS growth_signup_sources (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  source TEXT, medium TEXT, campaign TEXT, landing TEXT,
  referrer TEXT, elapsed_seconds INTEGER,
  consent_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_growth_consent ON growth_signup_sources(consent_at);
