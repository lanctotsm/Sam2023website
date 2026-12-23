import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: vi.fn() }));

const originalDbPath = process.env.CMS_DB_PATH;
let dir = "";
let counts: typeof import("./public-view-counts");
let sqlite: ReturnType<typeof import("@/lib/db").getRawDb>;

function saveSetting(value: string) {
  sqlite.prepare("INSERT INTO settings (key, value) VALUES ('public_view_counts', ?)").run(value);
}

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-public-views-"));
  process.env.CMS_DB_PATH = path.join(dir, "cms.db");
  vi.resetModules();
  counts = await import("./public-view-counts");
  const { getDb, getRawDb } = await import("@/lib/db");
  getDb();
  sqlite = getRawDb();
  sqlite.exec(`
    INSERT INTO posts (id, title, slug, markdown, status) VALUES (1, 'Hello', 'hello', 'Words', 'published');
    INSERT INTO albums (id, title, slug) VALUES (1, 'Trip', 'trip'), (2, 'Other', 'other');
    INSERT INTO images (id, s3_key) VALUES (1, 'a.webp'), (2, 'b.webp'), (3, 'c.webp');
    INSERT INTO album_images (album_id, image_id) VALUES (1, 1), (1, 2), (2, 3);
    INSERT INTO post_metrics (post_id, views, read_seconds) VALUES (1, 12, 300);
    INSERT INTO album_metrics (album_id, views) VALUES (1, 7);
    INSERT INTO image_metrics (image_id, views) VALUES (1, 4), (3, 9);
  `);
});

afterEach(() => {
  sqlite.close();
  fs.rmSync(dir, { recursive: true, force: true });
  if (originalDbPath === undefined) delete process.env.CMS_DB_PATH;
  else process.env.CMS_DB_PATH = originalDbPath;
});

describe("public view counts", () => {
  it.each([null, "", "false"])("are withheld when the setting is %j", async (value) => {
    if (value !== null) saveSetting(value);
    expect(await counts.getPublicPostViews(1)).toBeNull();
    expect(await counts.getPublicAlbumViews(1)).toBeNull();
    expect(await counts.getPublicImageViews(1)).toBeNull();
  });

  it("are returned once the setting is on", async () => {
    saveSetting("true");
    expect(await counts.getPublicPostViews(1)).toBe(12);
    expect(await counts.getPublicAlbumViews(1)).toBe(7);
    expect(await counts.getPublicAlbumViews(2)).toBe(0);
    expect(await counts.getPublicImageViews(1)).toEqual({ 1: 4 });
  });

  it("are withheld when the setting cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    saveSetting("true");
    sqlite.exec("DROP TABLE settings");
    expect(await counts.getPublicPostViews(1)).toBeNull();
  });
});
