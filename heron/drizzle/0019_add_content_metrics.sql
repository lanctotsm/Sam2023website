-- Kept out of posts/albums: their full-text triggers reindex the row on every
-- UPDATE, so a counter column there would rebuild the search entry per view.
CREATE TABLE IF NOT EXISTS post_metrics (
  post_id INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  views INTEGER NOT NULL DEFAULT 0,
  read_seconds INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS album_metrics (
  album_id INTEGER PRIMARY KEY REFERENCES albums(id) ON DELETE CASCADE,
  views INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS image_metrics (
  image_id INTEGER PRIMARY KEY REFERENCES images(id) ON DELETE CASCADE,
  views INTEGER NOT NULL DEFAULT 0
);

-- Start from the page views traffic tracking still holds (up to 90 days).
INSERT INTO post_metrics (post_id, views)
SELECT posts.id, SUM(traffic_paths_daily.views)
FROM traffic_paths_daily
JOIN posts ON traffic_paths_daily.path = '/posts/' || posts.slug
GROUP BY posts.id;

INSERT INTO album_metrics (album_id, views)
SELECT albums.id, SUM(traffic_paths_daily.views)
FROM traffic_paths_daily
JOIN albums ON traffic_paths_daily.path = '/albums/' || albums.slug
GROUP BY albums.id;
