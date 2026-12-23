import type Database from "better-sqlite3";

export type ImageKeyFields = {
  s3Key?: string | null;
  s3KeyThumb?: string | null;
  s3KeyLarge?: string | null;
  s3KeyOriginal?: string | null;
};

export const IMAGE_KEY_COLUMNS =
  "s3_key AS s3Key, s3_key_thumb AS s3KeyThumb, s3_key_large AS s3KeyLarge, s3_key_original AS s3KeyOriginal";

export function imageObjectKeys(row: ImageKeyFields): string[] {
  const keys = new Set<string>();
  for (const value of [row.s3Key, row.s3KeyThumb, row.s3KeyLarge, row.s3KeyOriginal]) {
    if (typeof value !== "string") continue;
    const key = value.replace(/^\//, "").trim();
    if (key) keys.add(key);
  }
  return [...keys];
}

/**
 * A key has to be specific enough to search for. Short keys count as in use,
 * because a substring match could be a coincidence. An empty key list is not a mention.
 */
export function contentMentionsImage(keys: string[], content: string): boolean {
  if (keys.some((key) => key.length < 12 || !key.includes("/"))) return true;
  return keys.some((key) => content.includes(key));
}

function contentText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value == null) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}

function attachmentCorpus(db: Database.Database): string {
  const rows = [
    ...db.prepare("SELECT markdown, summary, metadata FROM posts").all(),
    ...db.prepare("SELECT description FROM albums").all(),
    ...db.prepare("SELECT value FROM settings").all()
  ] as Record<string, unknown>[];
  return rows.flatMap((row) => Object.values(row).map(contentText).filter(Boolean)).join("\n");
}

export function readImageAttachments(db: Database.Database) {
  const rows = db.prepare(
    `SELECT image_id FROM album_images
     UNION
     SELECT image_id FROM post_inline_images`
  ).all() as { image_id: number }[];
  return { linkedIds: new Set(rows.map((row) => row.image_id)), content: attachmentCorpus(db) };
}

/** Recheck the target in the same transaction that removes its row. Storage is handled separately. */
export function deleteImageIfUnattached(
  db: Database.Database,
  id: number,
  isEligible?: (createdAt: string | null) => boolean
): string[] | null {
  return db.transaction(() => {
    const row = db.prepare(
      `SELECT ${IMAGE_KEY_COLUMNS}, created_at AS createdAt FROM images WHERE id = ?`
    ).get(id) as (ImageKeyFields & { createdAt: string | null }) | undefined;
    if (!row || (isEligible && !isEligible(row.createdAt))) return null;

    const keys = imageObjectKeys(row);
    if (contentMentionsImage(keys, attachmentCorpus(db))) return null;

    // Keep failing closed if a legacy relationship table contains a NULL image ID,
    // as the previous NOT IN guards did.
    const result = db.prepare(
      `DELETE FROM images
       WHERE id = @id
         AND NOT EXISTS (SELECT 1 FROM album_images WHERE image_id = @id OR image_id IS NULL)
         AND NOT EXISTS (SELECT 1 FROM post_inline_images WHERE image_id = @id OR image_id IS NULL)`
    ).run({ id });
    return result.changes === 1 ? keys : null;
  })();
}

export function removableObjectKeys(candidateKeys: string[], remainingRows: ImageKeyFields[]): string[] {
  const used = new Set(remainingRows.flatMap(imageObjectKeys));
  return candidateKeys.filter((key) => !used.has(key));
}
