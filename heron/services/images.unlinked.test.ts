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
        ('x', 'Ambiguous'),
        ('uploads/summary/large.jpg', 'Summary'),
        ('uploads/metadata/large.jpg', 'Metadata'),
        ('uploads/description/large.jpg', 'Album description'),
        ('uploads/settings/large.jpg', 'Settings');
      UPDATE images SET s3_key_original = '/uploads/settings/original.jpg ' WHERE id = 9;
      INSERT INTO albums (title, slug) VALUES ('Trip', 'trip');
      UPDATE albums SET description = 'see uploads/description/large.jpg' WHERE id = 1;
      INSERT INTO posts (title, slug, markdown, summary, metadata) VALUES (
        'Note', 'note', 'see https://cdn.example/uploads/markdown/large.jpg',
        'see uploads/summary/large.jpg', '{"cover":"uploads/metadata/large.jpg"}'
      );
      INSERT INTO settings (key, value) VALUES ('custom', 'see uploads/settings/original.jpg');
      INSERT INTO album_images (album_id, image_id) VALUES (1, 2);
      INSERT INTO post_inline_images (post_id, image_id) VALUES (1, 3);
    `);

    const { getUnlinkedImages, deleteUnlinkedImage } = await import("./images");
    const listed = await getUnlinkedImages();
    expect(listed.map((row) => row.name)).toEqual(["Loose"]);

    for (const id of [2, 3, 4, 5, 6, 7, 8, 9]) {
      expect(deleteUnlinkedImage(id)).toBeNull();
    }
    expect(deleteUnlinkedImage(1)).toEqual(["uploads/loose/large.jpg"]);
    expect(deleteUnlinkedImage(1)).toBeNull();
    expect(sqlite.prepare("SELECT name FROM images ORDER BY id").all()).toEqual([
      { name: "Album" },
      { name: "Post" },
      { name: "Markdown" },
      { name: "Ambiguous" },
      { name: "Summary" },
      { name: "Metadata" },
      { name: "Album description" },
      { name: "Settings" }
    ]);
    sqlite.close();
  });

  it("uses a fixed number of SQLite queries as the library grows", async () => {
    const sqlite = await database();
    const { getUnlinkedImages } = await import("./images");
    const insert = sqlite.prepare("INSERT INTO images (s3_key, created_at) VALUES (?, ?)");
    insert.run("uploads/first/large.jpg", "2024-01-01 01:00:00");

    const prepare = vi.spyOn(sqlite, "prepare");
    try {
      expect(await getUnlinkedImages()).toHaveLength(1);
      const initialQueryCount = prepare.mock.calls.length;
      prepare.mockClear();

      for (let id = 2; id <= 25; id++) {
        insert.run(`uploads/${id}/large.jpg`, "2024-01-01 02:00:00");
      }

      const rows = await getUnlinkedImages();
      expect(rows).toHaveLength(25);
      expect(rows[rows.length - 1]?.id).toBe(1);
      expect(prepare).toHaveBeenCalledTimes(initialQueryCount);
    } finally {
      prepare.mockRestore();
      sqlite.close();
    }
  });
});