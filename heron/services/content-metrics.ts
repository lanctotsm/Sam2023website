import { getDb, getRawDb } from "@/lib/db";
import {
  MAX_READ_SECONDS_PER_REPORT,
  type ContentMetrics,
  type ContentMetricTotals,
  type PostMetrics
} from "@/lib/content-metrics";

const CONTENT_PATH = /^\/(posts|albums)\/([^/?#]+)\/?(?:[?#].*)?$/;

const PUBLIC_POST = `status = 'published'
  AND (published_at IS NULL OR published_at = '' OR published_at <= ?)`;

function sqlite() {
  getDb();
  return getRawDb();
}

function contentFromPath(path: string): { kind: "posts" | "albums"; slug: string } | null {
  const match = path.trim().match(CONTENT_PATH);
  if (!match) {
    return null;
  }
  try {
    return { kind: match[1] as "posts" | "albums", slug: decodeURIComponent(match[2]) };
  } catch {
    return null;
  }
}

/** Counts a page view when the path is an existing album or a public post. */
export function recordContentPageView(path: string, now = new Date()): void {
  const content = contentFromPath(path);
  if (!content) {
    return;
  }

  if (content.kind === "albums") {
    sqlite()
      .prepare(
        `INSERT INTO album_metrics (album_id, views)
         SELECT id, 1 FROM albums WHERE slug = ?
         ON CONFLICT(album_id) DO UPDATE SET views = views + 1`
      )
      .run(content.slug);
    return;
  }

  sqlite()
    .prepare(
      `INSERT INTO post_metrics (post_id, views)
       SELECT id, 1 FROM posts WHERE slug = ? AND ${PUBLIC_POST}
       ON CONFLICT(post_id) DO UPDATE SET views = views + 1`
    )
    .run(content.slug, now.toISOString());
}

export function recordImageView(imageId: number): void {
  sqlite()
    .prepare(
      `INSERT INTO image_metrics (image_id, views)
       SELECT id, 1 FROM images WHERE id = ?
       ON CONFLICT(image_id) DO UPDATE SET views = views + 1`
    )
    .run(imageId);
}

export function recordPostReadTime(postId: number, seconds: number, now = new Date()): void {
  const readSeconds = Math.min(Math.floor(seconds), MAX_READ_SECONDS_PER_REPORT);
  if (!(readSeconds > 0)) {
    return;
  }

  sqlite()
    .prepare(
      `INSERT INTO post_metrics (post_id, read_seconds)
       SELECT id, ? FROM posts WHERE id = ? AND ${PUBLIC_POST}
       ON CONFLICT(post_id) DO UPDATE SET read_seconds = read_seconds + excluded.read_seconds`
    )
    .run(readSeconds, postId, now.toISOString());
}

export function getContentMetrics(): ContentMetrics {
  const db = sqlite();
  const posts = db
    .prepare("SELECT post_id AS id, views, read_seconds AS readSeconds FROM post_metrics")
    .all() as Array<{ id: number } & PostMetrics>;
  const albums = db.prepare("SELECT album_id AS id, views FROM album_metrics").all() as Array<{
    id: number;
    views: number;
  }>;
  const images = db.prepare("SELECT image_id AS id, views FROM image_metrics").all() as Array<{
    id: number;
    views: number;
  }>;

  return {
    posts: Object.fromEntries(posts.map(({ id, views, readSeconds }) => [id, { views, readSeconds }])),
    albums: Object.fromEntries(albums.map(({ id, views }) => [id, { views }])),
    images: Object.fromEntries(images.map(({ id, views }) => [id, { views }]))
  };
}

export function getContentMetricTotals(): ContentMetricTotals {
  return sqlite()
    .prepare(
      `SELECT
         (SELECT COALESCE(SUM(views), 0) FROM post_metrics) AS postViews,
         (SELECT COALESCE(SUM(read_seconds), 0) FROM post_metrics) AS postReadSeconds,
         (SELECT COALESCE(SUM(views), 0) FROM album_metrics) AS albumViews,
         (SELECT COALESCE(SUM(views), 0) FROM image_metrics) AS imageViews`
    )
    .get() as ContentMetricTotals;
}
