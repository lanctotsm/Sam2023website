import { connection } from "next/server";
import { getDb, getRawDb } from "@/lib/db";
import { PUBLIC_VIEW_COUNTS_SETTING, viewCountsArePublic } from "@/lib/content-metrics";

/** Skips the settings cache, which can bring back an old value after a restart. */
function countsArePublic(db: ReturnType<typeof getRawDb>): boolean {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(PUBLIC_VIEW_COUNTS_SETTING);
  return viewCountsArePublic((row as { value: string } | undefined)?.value);
}

/**
 * Runs the query per request, so the page's cached shell never freezes a count.
 * Null when an admin has not made counts public. A failed read also hides the
 * counts, because the page is still useful without them.
 */
async function readIfPublic<T>(read: (db: ReturnType<typeof getRawDb>) => T): Promise<T | null> {
  await connection();
  try {
    getDb();
    const db = getRawDb();
    return countsArePublic(db) ? read(db) : null;
  } catch {
    console.error("Failed to load public view counts.");
    return null;
  }
}

export function getPublicPostViews(postId: number): Promise<number | null> {
  return readIfPublic((db) => {
    const row = db.prepare("SELECT views FROM post_metrics WHERE post_id = ?").get(postId);
    return (row as { views: number } | undefined)?.views ?? 0;
  });
}

export function getPublicAlbumViews(albumId: number): Promise<number | null> {
  return readIfPublic((db) => {
    const row = db.prepare("SELECT views FROM album_metrics WHERE album_id = ?").get(albumId);
    return (row as { views: number } | undefined)?.views ?? 0;
  });
}

/** View counts by image id, for the images in one album. */
export function getPublicImageViews(albumId: number): Promise<Record<number, number> | null> {
  return readIfPublic((db) => {
    const rows = db
      .prepare(
        `SELECT image_id AS id, views FROM image_metrics
         WHERE image_id IN (SELECT image_id FROM album_images WHERE album_id = ?)`
      )
      .all(albumId) as Array<{ id: number; views: number }>;
    return Object.fromEntries(rows.map(({ id, views }) => [id, views]));
  });
}
