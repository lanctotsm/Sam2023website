ALTER TABLE traffic_page_views ADD COLUMN bucket_path TEXT;
ALTER TABLE traffic_page_views ADD COLUMN bucket_country TEXT;
ALTER TABLE traffic_page_views ADD COLUMN bucket_country_path TEXT;

UPDATE traffic_page_views
SET
  bucket_path = COALESCE(bucket_path, path),
  bucket_country = COALESCE(bucket_country, country),
  bucket_country_path = COALESCE(bucket_country_path, path);

CREATE INDEX IF NOT EXISTS idx_traffic_page_views_bucket_path
  ON traffic_page_views (bucket_path, viewed_at);

CREATE INDEX IF NOT EXISTS idx_traffic_page_views_bucket_country
  ON traffic_page_views (bucket_country, viewed_at);
