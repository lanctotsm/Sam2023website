import { desc, eq } from "drizzle-orm";
import { getDb, getRawDb } from "@/lib/db";
import { images } from "@/lib/db/schema";
import {
  contentMentionsImage,
  deleteImageIfUnattached,
  IMAGE_KEY_COLUMNS,
  imageObjectKeys,
  readImageAttachments,
  type ImageKeyFields
} from "@/lib/unlinked-image";

function imagesByNewest() {
  return getDb().select().from(images).orderBy(desc(images.createdAt)).all();
}

export async function getAllImages() {
  return imagesByNewest();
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

/** Images with no album, no post, and no mention in page text. */
export async function getUnlinkedImages() {
  const sqlite = getRawDb();
  return sqlite.transaction(() => {
    const rows = imagesByNewest();
    const { linkedIds, content } = readImageAttachments(sqlite);
    return rows.filter((row) => !linkedIds.has(row.id) && !contentMentionsImage(imageObjectKeys(row), content));
  })();
}

/**
 * Delete one image only while it is still unlinked. Returns its object keys,
 * or null when the image is gone or now in use.
 */
export function deleteUnlinkedImage(id: number): string[] | null {
  return deleteImageIfUnattached(getRawDb(), id);
}

export function listImageObjectKeys(): ImageKeyFields[] {
  return getRawDb().prepare(`SELECT ${IMAGE_KEY_COLUMNS} FROM images`).all() as ImageKeyFields[];
}
