CREATE INDEX IF NOT EXISTS idx_traffic_visits_last_seen
  ON traffic_visits (last_seen_at, id);
