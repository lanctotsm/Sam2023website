import { desc, eq } from "drizzle-orm";
import { getDb, getRawDb } from "@/lib/db";
import { images } from "@/lib/db/schema";
import { contentMentionsImage, contentText, imageObjectKeys, type ImageKeyFields } from "@/lib/unlinked-image";

export async function getAllImages() {
  return await getDb().select().from(images).orderBy(desc(images.createdAt));
}

export async function getImageById(id: number) {
  const rows = await getDb().select().from(images).where(eq(images.id, id)).limit(1);
  return rows[0] || null;
}

export async function createImage(data: {
  s3Key: string;
  s3KeyThumb?: string | null;
  s3KeyLarge?: string | null;
  s3KeyOriginal?: string | null;
  width?: number | null;
  height?: number | null;
  name?: string;
  caption?: string;
  altText?: string;
  description?: string;
  tags?: string;
  lqip?: string | null;
  createdBy: number;
}) {
  const created = await getDb()
    .insert(images)
    .values({
      s3Key: data.s3Key,
      s3KeyThumb: data.s3KeyThumb ?? null,
      s3KeyLarge: data.s3KeyLarge ?? null,
      s3KeyOriginal: data.s3KeyOriginal ?? null,
      width: data.width ?? null,
      height: data.height ?? null,
      name: (data.name || "").trim(),
      caption: (data.caption || "").trim(),
      altText: (data.altText || "").trim(),
      description: (data.description || "").trim(),
      tags: (data.tags || "").trim(),
      lqip: data.lqip ?? null,
      createdBy: data.createdBy
    })
    .returning();

  return created[0];
}

export async function updateImage(
  id: number,
  data: {
    s3Key?: string;
    s3KeyThumb?: string | null;
    s3KeyLarge?: string | null;
    s3KeyOriginal?: string | null;
    width?: number | null;
    height?: number | null;
    name?: string;
    caption?: string;
    altText?: string;
    description?: string;
    tags?: string;
    lqip?: string | null;
  }
) {
  const updated = await getDb()
    .update(images)
    .set(data)
    .where(eq(images.id, id))
    .returning();

  return updated[0] || null;
}

export async function deleteImage(id: number) {
  await getDb().delete(images).where(eq(images.id, id));
}

function attachmentCorpus(): string {
  const sqlite = getRawDb();
  const rows = [
    ...sqlite.prepare("SELECT markdown, summary, metadata FROM posts").all(),
    ...sqlite.prepare("SELECT description FROM albums").all(),
    ...sqlite.prepare("SELECT value FROM settings").all()
  ] as Record<string, unknown>[];
  const parts: string[] = [];
  for (const row of rows) {
    for (const value of Object.values(row)) {
      const text = contentText(value);
      if (text) parts.push(text);
    }
  }
  return parts.join("\n");
}

function isAttached(id: number, content: string): boolean {
  const sqlite = getRawDb();
  const linked = sqlite.prepare(
    `SELECT 1 AS hit FROM album_images WHERE image_id = ?
     UNION
     SELECT 1 FROM post_inline_images WHERE image_id = ?`
  ).get(id, id);
  if (linked) return true;
  const row = sqlite.prepare(
    "SELECT s3_key, s3_key_thumb, s3_key_large, s3_key_original FROM images WHERE id = ?"
  ).get(id) as { s3_key: string | null; s3_key_thumb: string | null; s3_key_large: string | null; s3_key_original: string | null } | undefined;
  if (!row) return true;
  return contentMentionsImage(imageObjectKeys({
    s3Key: row.s3_key,
    s3KeyThumb: row.s3_key_thumb,
    s3KeyLarge: row.s3_key_large,
    s3KeyOriginal: row.s3_key_original
  }), content);
}

/** Images with no album, no post, and no mention in page text. */
export async function getUnlinkedImages() {
  const rows = await getAllImages();
  const content = attachmentCorpus();
  return rows.filter((row) => !isAttached(row.id, content));
}

/**
 * Delete one image only while it is still unlinked. Returns its object keys,
 * or null when the image is gone or now in use.
 */
export function deleteUnlinkedImage(id: number): string[] | null {
  const sqlite = getRawDb();
  const remove = sqlite.transaction(() => {
    const content = attachmentCorpus();
    if (isAttached(id, content)) return null;
    const row = sqlite.prepare(
      "SELECT s3_key, s3_key_thumb, s3_key_large, s3_key_original FROM images WHERE id = ?"
    ).get(id) as Record<string, string | null> | undefined;
    if (!row) return null;
    const keys = imageObjectKeys({
      s3Key: row.s3_key,
      s3KeyThumb: row.s3_key_thumb,
      s3KeyLarge: row.s3_key_large,
      s3KeyOriginal: row.s3_key_original
    });
    const result = sqlite.prepare(
      `DELETE FROM images
       WHERE id = ?
         AND id NOT IN (SELECT image_id FROM album_images)
         AND id NOT IN (SELECT image_id FROM post_inline_images)`
    ).run(id);
    return result.changes === 1 ? keys : null;
  });
  return remove();
}

export function listImageObjectKeys(): ImageKeyFields[] {
  return getRawDb().prepare(
    "SELECT s3_key AS s3Key, s3_key_thumb AS s3KeyThumb, s3_key_large AS s3KeyLarge, s3_key_original AS s3KeyOriginal FROM images"
  ).all() as ImageKeyFields[];
}
