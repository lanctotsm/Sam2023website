CREATE TABLE IF NOT EXISTS traffic_visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_id TEXT NOT NULL,
  country TEXT NOT NULL,
  started_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  landing_path TEXT NOT NULL,
  referrer_host TEXT,
  device TEXT NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_traffic_visits_visitor
  ON traffic_visits (visitor_id, last_seen_at);

CREATE INDEX IF NOT EXISTS idx_traffic_visits_started
  ON traffic_visits (started_at);

CREATE INDEX IF NOT EXISTS idx_traffic_visits_country
  ON traffic_visits (country, started_at);

CREATE TABLE IF NOT EXISTS traffic_page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id INTEGER NOT NULL REFERENCES traffic_visits(id) ON DELETE CASCADE,
  viewed_at TEXT NOT NULL,
  path TEXT NOT NULL,
  country TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_traffic_page_views_visit
  ON traffic_page_views (visit_id, id);

CREATE INDEX IF NOT EXISTS idx_traffic_page_views_viewed
  ON traffic_page_views (viewed_at);

CREATE INDEX IF NOT EXISTS idx_traffic_page_views_path
  ON traffic_page_views (path, viewed_at);
