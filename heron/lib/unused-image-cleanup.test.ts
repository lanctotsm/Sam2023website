import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanupUnusedImages, unusedImageCleanupOptions, type UnusedImageCleanupOptions } from "./unused-image-cleanup";

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});

function temporaryPath() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "heron-unused-images-"));
  directories.push(directory);
  return path.join(directory, "cms.db");
}

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString().replace("T", " ").slice(0, 19);
}

function database() {
  const dbPath = temporaryPath();
  const db = new Database(dbPath);
  db.exec(`
    CREATE TABLE images (
      id INTEGER PRIMARY KEY,
      s3_key TEXT,
      s3_key_thumb TEXT,
      s3_key_large TEXT,
      s3_key_original TEXT,
      name TEXT,
      created_at TEXT
    );
    CREATE TABLE album_images (album_id INTEGER, image_id INTEGER);
    CREATE TABLE post_inline_images (post_id INTEGER, image_id INTEGER);
    CREATE TABLE posts (id INTEGER PRIMARY KEY, markdown TEXT, summary TEXT, metadata TEXT);
    CREATE TABLE albums (id INTEGER PRIMARY KEY, description TEXT);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
  `);
  db.close();
  return dbPath;
}

function insertImage(
  dbPath: string,
  row: { id: number; key: string; name?: string; createdAt?: string; thumb?: string | null }
) {
  const db = new Database(dbPath);
  try {
    db.prepare(
      "INSERT INTO images (id, s3_key, s3_key_thumb, s3_key_large, s3_key_original, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(row.id, row.key, row.thumb ?? null, row.key, row.key, row.name ?? "", row.createdAt ?? hoursAgo(48));
  } finally {
    db.close();
  }
}

function storage() {
  return { deleteObjects: vi.fn().mockResolvedValue(undefined) };
}

function options(dbPath: string, apply = true): UnusedImageCleanupOptions {
  return { dbPath, apply, minimumAgeHours: 24 };
}

describe("unused image cleanup options", () => {
  it("defaults to preview and a 24-hour grace period", () => {
    expect(unusedImageCleanupOptions([], { CMS_DB_PATH: "/db/cms.db", CLEANUP_UNUSED_DRY_RUN: "false" })).toEqual({
      dbPath: "/db/cms.db", apply: false, minimumAgeHours: 24
    });
    expect(unusedImageCleanupOptions(["--apply"], { CMS_DB_PATH: "/db/cms.db" }).apply).toBe(true);
  });

  it.each(["0", "23", "-1", "NaN", "24.5", "", "9007199254740992"])("rejects unsafe age %s", (age) => {
    expect(() => unusedImageCleanupOptions([], { CMS_DB_PATH: "/db/cms.db", CLEANUP_UNUSED_STALE_HOURS: age })).toThrow("at least 24");
  });

  it("rejects missing paths, unknown flags, and conflicting dry-run options", () => {
    expect(() => unusedImageCleanupOptions([], {})).toThrow("CMS_DB_PATH");
    expect(() => unusedImageCleanupOptions(["--aplpy"], { CMS_DB_PATH: "/db/cms.db" })).toThrow("Usage");
    expect(() => unusedImageCleanupOptions(["--apply"], { CMS_DB_PATH: "/db/cms.db", CLEANUP_UNUSED_DRY_RUN: "true" })).toThrow("Remove");
    expect(() => unusedImageCleanupOptions([], { CMS_DB_PATH: "/db/cms.db", CLEANUP_UNUSED_DRY_RUN: "tru" })).toThrow("true or false");
  });
});

describe("unused image cleanup", () => {
  it("stops before any S3 calls if the database is missing, without creating it", async () => {
    const dbPath = temporaryPath();
    const s3 = storage();
    await expect(cleanupUnusedImages(options(dbPath), s3)).rejects.toThrow("Database not found");
    expect(fs.existsSync(dbPath)).toBe(false);
    expect(s3.deleteObjects).not.toHaveBeenCalled();
  });

  it.each(["album_images", "settings"])("stops before S3 when %s is missing", async (table) => {
    const dbPath = database();
    const db = new Database(dbPath);
    db.exec(`DROP TABLE ${table}`);
    db.close();
    const s3 = storage();
    await expect(cleanupUnusedImages(options(dbPath), s3)).rejects.toThrow(`missing ${table}`);
    expect(s3.deleteObjects).not.toHaveBeenCalled();
  });

  it("only reports candidates in the default dry run", async () => {
    const dbPath = database();
    insertImage(dbPath, { id: 7, key: "uploads/loose/large.jpg", name: "Loose" });
    const s3 = storage();
    const log = vi.fn();
    await cleanupUnusedImages(unusedImageCleanupOptions([], { CMS_DB_PATH: dbPath }), s3, log);
    expect(s3.deleteObjects).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("  #7 Loose uploads/loose/large.jpg");
    expect(log).toHaveBeenCalledWith(expect.stringContaining("Dry run"));
    const db = new Database(dbPath, { readonly: true });
    expect(db.prepare("SELECT id FROM images").all()).toEqual([{ id: 7 }]);
    db.close();
  });

  it("deletes stale images with no album, post, or text reference and keeps the rest", async () => {
    const dbPath = database();
    insertImage(dbPath, { id: 1, key: "uploads/loose/large.jpg", name: "Loose", thumb: "uploads/loose/thumb.jpg" });
    insertImage(dbPath, { id: 2, key: "uploads/album/large.jpg", name: "In album" });
    insertImage(dbPath, { id: 3, key: "uploads/post/large.jpg", name: "In post" });
    insertImage(dbPath, { id: 4, key: "uploads/markdown/large.jpg", name: "In markdown" });
    insertImage(dbPath, { id: 5, key: "uploads/settings/large.jpg", name: "In settings" });
    insertImage(dbPath, { id: 6, key: "uploads/fresh/large.jpg", name: "Fresh", createdAt: hoursAgo(1) });
    insertImage(dbPath, { id: 8, key: "uploads/unknown-age/large.jpg", name: "Unknown", createdAt: "yesterday" });
    const db = new Database(dbPath);
    db.prepare("INSERT INTO album_images (album_id, image_id) VALUES (1, 2)").run();
    db.prepare("INSERT INTO post_inline_images (post_id, image_id) VALUES (1, 3)").run();
    db.prepare("INSERT INTO posts (id, markdown, summary, metadata) VALUES (1, ?, '', '')").run(
      "Look: https://cdn.example/uploads/markdown/large.jpg"
    );
    db.prepare("INSERT INTO settings (key, value) VALUES ('note', ?)").run("keep uploads/settings/large.jpg");
    db.close();

    const s3 = storage();
    await cleanupUnusedImages(options(dbPath), s3, vi.fn());

    expect(s3.deleteObjects).toHaveBeenCalledExactlyOnceWith(["uploads/loose/large.jpg", "uploads/loose/thumb.jpg"]);
    const check = new Database(dbPath, { readonly: true });
    expect(check.prepare("SELECT id FROM images ORDER BY id").all()).toEqual([
      { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }, { id: 6 }, { id: 8 }
    ]);
    check.close();
  });

  it("keeps an object key that another image row still uses", async () => {
    const dbPath = database();
    insertImage(dbPath, { id: 1, key: "uploads/shared/large.jpg", thumb: "uploads/shared/only-loose.jpg" });
    insertImage(dbPath, { id: 2, key: "uploads/shared/large.jpg" });
    const db = new Database(dbPath);
    db.prepare("INSERT INTO album_images (album_id, image_id) VALUES (1, 2)").run();
    db.close();

    const s3 = storage();
    await cleanupUnusedImages(options(dbPath), s3, vi.fn());
    expect(s3.deleteObjects).toHaveBeenCalledExactlyOnceWith(["uploads/shared/only-loose.jpg"]);
  });

  it("keeps an image that gets attached after the scan", async () => {
    const dbPath = database();
    insertImage(dbPath, { id: 1, key: "uploads/racy/large.jpg" });
    const s3 = storage();
    await cleanupUnusedImages(options(dbPath), s3, vi.fn(), {
      afterScan: () => {
        const db = new Database(dbPath);
        db.prepare("INSERT INTO post_inline_images (post_id, image_id) VALUES (1, 1)").run();
        db.close();
      }
    });
    expect(s3.deleteObjects).not.toHaveBeenCalled();
    const check = new Database(dbPath, { readonly: true });
    expect(check.prepare("SELECT id FROM images").all()).toEqual([{ id: 1 }]);
    check.close();
  });

  it("rechecks current keys, settings and age for each deletion after the scan", async () => {
    const dbPath = database();
    insertImage(dbPath, { id: 1, key: "uploads/first/large.jpg" });
    insertImage(dbPath, { id: 2, key: "uploads/second/large.jpg" });
    insertImage(dbPath, { id: 3, key: "uploads/third/large.jpg" });
    const s3 = storage();
    await cleanupUnusedImages(options(dbPath), s3, vi.fn(), {
      afterScan: () => {
        const db = new Database(dbPath);
        db.exec(`
          UPDATE images SET s3_key_thumb = '/uploads/new/thumb.jpg' WHERE id = 1;
          INSERT INTO settings (key, value) VALUES ('custom', 'see uploads/new/thumb.jpg');
        `);
        db.prepare("UPDATE images SET created_at = ? WHERE id = 2").run(hoursAgo(1));
        db.close();
      }
    });

    expect(s3.deleteObjects).toHaveBeenCalledExactlyOnceWith(["uploads/third/large.jpg"]);
    const check = new Database(dbPath, { readonly: true });
    expect(check.prepare("SELECT id FROM images ORDER BY id").all()).toEqual([{ id: 1 }, { id: 2 }]);
    check.close();
  });

  it("scans candidates and batches links only once, then selects each deletion target by ID", async () => {
    const dbPath = database();
    insertImage(dbPath, { id: 1, key: "uploads/first/large.jpg" });
    insertImage(dbPath, { id: 2, key: "uploads/second/large.jpg" });
    const s3 = storage();
    const prepare = vi.spyOn(Database.prototype, "prepare");
    try {
      await cleanupUnusedImages(options(dbPath), s3, vi.fn());

      const queries = prepare.mock.calls.map(([sql]) => sql);
      expect(queries.filter((sql) => /SELECT .+ FROM images ORDER BY id/i.test(sql))).toHaveLength(1);
      expect(queries.filter((sql) => /SELECT image_id FROM album_images/i.test(sql))).toHaveLength(1);
      expect(queries.filter((sql) => /SELECT .+ FROM images WHERE id = \?/i.test(sql))).toHaveLength(2);
      expect(s3.deleteObjects).toHaveBeenCalledTimes(2);
    } finally {
      prepare.mockRestore();
    }
  });

  it("retains the delete safeguard for legacy relationship rows without an image ID", async () => {
    const dbPath = database();
    insertImage(dbPath, { id: 1, key: "uploads/first/large.jpg" });
    const db = new Database(dbPath);
    db.exec("INSERT INTO album_images (album_id, image_id) VALUES (1, NULL)");
    db.close();

    const s3 = storage();
    await cleanupUnusedImages(options(dbPath), s3, vi.fn());
    expect(s3.deleteObjects).not.toHaveBeenCalled();
    const check = new Database(dbPath, { readonly: true });
    expect(check.prepare("SELECT id FROM images").all()).toEqual([{ id: 1 }]);
    check.close();
  });

  it("stops after a storage failure and retries only rows that still exist", async () => {
    const dbPath = database();
    insertImage(dbPath, { id: 1, key: "uploads/first/large.jpg" });
    insertImage(dbPath, { id: 2, key: "uploads/second/large.jpg" });
    const s3 = storage();
    s3.deleteObjects.mockRejectedValueOnce(new Error("s3 unavailable"));

    await expect(cleanupUnusedImages(options(dbPath), s3, vi.fn())).rejects.toThrow("s3 unavailable");
    const check = new Database(dbPath, { readonly: true });
    expect(check.prepare("SELECT id FROM images ORDER BY id").all()).toEqual([{ id: 2 }]);
    check.close();

    s3.deleteObjects.mockClear();
    await cleanupUnusedImages(options(dbPath), s3, vi.fn());
    expect(s3.deleteObjects).toHaveBeenCalledExactlyOnceWith(["uploads/second/large.jpg"]);
  });

  it("reports an empty library without deleting", async () => {
    const s3 = storage();
    const log = vi.fn();
    await cleanupUnusedImages(options(database(), false), s3, log);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("Found 0 unused"));
    expect(s3.deleteObjects).not.toHaveBeenCalled();
  });
});
