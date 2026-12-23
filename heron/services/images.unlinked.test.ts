import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const tempDirs: string[] = [];
const originalDbPath = process.env.CMS_DB_PATH;

afterEach(() => {
  process.env.CMS_DB_PATH = originalDbPath;
  vi.resetModules();
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

async function database() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-unlinked-"));
  tempDirs.push(dir);
  process.env.CMS_DB_PATH = path.join(dir, "cms.db");
  vi.resetModules();
  const { getRawDb } = await import("@/lib/db");
  return getRawDb();
}

describe("unlinked images", () => {
  it("lists images that are not on an album, a post, or in page text", async () => {
    const sqlite = await database();
    sqlite.exec(`
      INSERT INTO images (s3_key, name) VALUES
        ('uploads/loose/large.jpg', 'Loose'),
        ('uploads/album/large.jpg', 'Album'),
        ('uploads/post/large.jpg', 'Post'),
        ('uploads/markdown/large.jpg', 'Markdown'),
        ('x', 'Ambiguous');
      INSERT INTO albums (title, slug) VALUES ('Trip', 'trip');
      INSERT INTO posts (title, slug, markdown) VALUES ('Note', 'note', 'see https://cdn.example/uploads/markdown/large.jpg');
      INSERT INTO album_images (album_id, image_id) VALUES (1, 2);
      INSERT INTO post_inline_images (post_id, image_id) VALUES (1, 3);
    `);

    const { getUnlinkedImages, deleteUnlinkedImage } = await import("./images");
    const listed = await getUnlinkedImages();
    expect(listed.map((row) => row.name)).toEqual(["Loose"]);

    expect(deleteUnlinkedImage(2)).toBeNull();
    expect(deleteUnlinkedImage(1)).toEqual(["uploads/loose/large.jpg"]);
    expect(sqlite.prepare("SELECT name FROM images ORDER BY id").all()).toEqual([
      { name: "Album" },
      { name: "Post" },
      { name: "Markdown" },
      { name: "Ambiguous" }
    ]);
    sqlite.close();
  });
});