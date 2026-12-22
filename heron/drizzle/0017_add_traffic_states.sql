CREATE TABLE IF NOT EXISTS traffic_states_daily (
  day TEXT NOT NULL,
  state TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, state)
);

CREATE TABLE IF NOT EXISTS traffic_state_paths_daily (
  day TEXT NOT NULL,
  state TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, state, path)
);

ALTER TABLE traffic_visits ADD COLUMN state TEXT;
ALTER TABLE traffic_page_views ADD COLUMN state TEXT;
ALTER TABLE traffic_page_views ADD COLUMN bucket_state TEXT;
ALTER TABLE traffic_page_views ADD COLUMN bucket_state_path TEXT;

CREATE INDEX IF NOT EXISTS idx_traffic_visits_state
  ON traffic_visits (state, started_at);

CREATE INDEX IF NOT EXISTS idx_traffic_page_views_bucket_state
  ON traffic_page_views (bucket_state, viewed_at);
