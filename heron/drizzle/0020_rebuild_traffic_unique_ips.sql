-- Rebuild traffic storage around daily unique-IP hashes.
-- Existing visit rows used a browser cookie id, so the old tables are dropped.
DROP TABLE IF EXISTS traffic_page_views;
DROP TABLE IF EXISTS traffic_visits;
DROP TABLE IF EXISTS traffic_visitors;
DROP TABLE IF EXISTS traffic_state_paths_daily;
DROP TABLE IF EXISTS traffic_states_daily;
DROP TABLE IF EXISTS traffic_country_paths_daily;
DROP TABLE IF EXISTS traffic_countries_daily;
DROP TABLE IF EXISTS traffic_paths_daily;
DROP TABLE IF EXISTS traffic_daily;

CREATE TABLE traffic_daily (
  day TEXT PRIMARY KEY,
  views INTEGER NOT NULL DEFAULT 0,
  unique_ips INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE traffic_paths_daily (
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
);

CREATE TABLE traffic_ip_hashes (
  day TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  PRIMARY KEY (day, ip_hash)
);

CREATE TABLE traffic_countries_daily (
  day TEXT NOT NULL,
  country TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  unique_ips INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, country)
);

CREATE TABLE traffic_country_paths_daily (
  day TEXT NOT NULL,
  country TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, country, path)
);

CREATE TABLE traffic_states_daily (
  day TEXT NOT NULL,
  state TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  unique_ips INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, state)
);

CREATE TABLE traffic_state_paths_daily (
  day TEXT NOT NULL,
  state TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, state, path)
);

CREATE TABLE traffic_page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  viewed_at TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  path TEXT NOT NULL,
  country TEXT NOT NULL,
  state TEXT,
  device TEXT NOT NULL,
  browser TEXT,
  referrer_host TEXT,
  bucket_path TEXT,
  bucket_country TEXT,
  bucket_country_path TEXT,
  bucket_state TEXT,
  bucket_state_path TEXT
);

CREATE INDEX idx_traffic_page_views_viewed
  ON traffic_page_views (viewed_at, id);
CREATE INDEX idx_traffic_page_views_ip
  ON traffic_page_views (ip_hash, viewed_at, id);
CREATE INDEX idx_traffic_page_views_path
  ON traffic_page_views (path, viewed_at);
CREATE INDEX idx_traffic_page_views_bucket_path
  ON traffic_page_views (bucket_path, viewed_at);
CREATE INDEX idx_traffic_page_views_bucket_country
  ON traffic_page_views (bucket_country, viewed_at);
CREATE INDEX idx_traffic_page_views_bucket_state
  ON traffic_page_views (bucket_state, viewed_at);
