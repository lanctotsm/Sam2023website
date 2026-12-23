import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const originalDbPath = process.env.CMS_DB_PATH;
const NOW = new Date("2026-12-21T12:00:00.000Z");

let dir = "";
let metrics: typeof import("./content-metrics");
let traffic: typeof import("./traffic");
let sqlite: ReturnType<typeof import("@/lib/db").getRawDb>;

function hit(pathname: string) {
  traffic.recordTrafficHit({ path: pathname, address: "203.0.113.10", userAgent: "Mozilla/5.0", now: NOW });
}

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-content-metrics-"));
  process.env.CMS_DB_PATH = path.join(dir, "cms.db");
  vi.resetModules();
  metrics = await import("./content-metrics");
  traffic = await import("./traffic");
  sqlite = (await import("@/lib/db")).getRawDb();
  sqlite.exec(`
    INSERT INTO posts (id, title, slug, markdown, status, published_at) VALUES
      (1, 'Hello', 'hello', 'Words', 'published', '2026-01-01T00:00:00.000Z'),
      (2, 'Draft', 'draft', 'Words', 'draft', NULL),
      (3, 'Later', 'later', 'Words', 'published', '2027-01-01T00:00:00.000Z');
    INSERT INTO albums (id, title, slug) VALUES (1, 'Trip', 'trip');
    INSERT INTO images (id, s3_key) VALUES (1, 'uploads/a.jpg');
  `);
});

afterEach(() => {
  sqlite.close();
  process.env.CMS_DB_PATH = originalDbPath;
  vi.resetModules();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("content metrics", () => {
  it("counts traffic hits on public posts and albums only", () => {
    hit("/posts/hello");
    hit("/posts/hello?utm=x");
    hit("/posts/draft");
    hit("/posts/later");
    hit("/posts/missing");
    hit("/posts");
    hit("/albums/trip/");

    expect(metrics.getContentMetrics()).toEqual({
      posts: { 1: { views: 2, readSeconds: 0 } },
      albums: { 1: { views: 1 } },
      images: {}
    });
  });

  it("matches slugs that arrive percent-encoded", () => {
    sqlite.prepare("INSERT INTO albums (id, title, slug) VALUES (2, 'Été', 'été')").run();
    hit("/albums/%C3%A9t%C3%A9");
    expect(metrics.getContentMetrics().albums[2]).toEqual({ views: 1 });
    expect(() => hit("/albums/%E0%A4%A")).not.toThrow();
  });

  it("counts image views and ignores unknown images", () => {
    metrics.recordImageView(1);
    metrics.recordImageView(1);
    metrics.recordImageView(99);
    expect(metrics.getContentMetrics().images).toEqual({ 1: { views: 2 } });
  });

  it("adds reading time, capping each report and ignoring hidden posts", () => {
    metrics.recordPostReadTime(1, 40, NOW);
    metrics.recordPostReadTime(1, 100_000, NOW);
    metrics.recordPostReadTime(1, 0, NOW);
    metrics.recordPostReadTime(1, Number.NaN, NOW);
    metrics.recordPostReadTime(2, 40, NOW);
    metrics.recordPostReadTime(99, 40, NOW);
    expect(metrics.getContentMetrics().posts).toEqual({ 1: { views: 0, readSeconds: 130 } });
  });

  it("totals each kind of content", () => {
    expect(metrics.getContentMetricTotals()).toEqual({
      postViews: 0,
      postReadSeconds: 0,
      albumViews: 0,
      imageViews: 0
    });
    hit("/posts/hello");
    hit("/albums/trip");
    metrics.recordImageView(1);
    metrics.recordPostReadTime(1, 30, NOW);
    expect(metrics.getContentMetricTotals()).toEqual({
      postViews: 1,
      postReadSeconds: 30,
      albumViews: 1,
      imageViews: 1
    });
  });

  it("keeps counters when traffic history expires and drops them with the content", () => {
    hit("/posts/hello");
    hit("/albums/trip");
    metrics.recordImageView(1);
    traffic.cleanupTraffic(new Date("2027-12-21T12:00:00.000Z"));
    expect(metrics.getContentMetricTotals()).toMatchObject({ postViews: 1, albumViews: 1, imageViews: 1 });

    sqlite.exec("DELETE FROM posts WHERE id = 1; DELETE FROM albums WHERE id = 1; DELETE FROM images WHERE id = 1;");
    expect(metrics.getContentMetrics()).toEqual({ posts: {}, albums: {}, images: {} });
  });

  it("starts post and album views from stored traffic", async () => {
    sqlite.exec(`
      INSERT INTO traffic_paths_daily (day, path, views) VALUES
        ('2026-12-19', '/posts/hello', 4),
        ('2026-12-20', '/posts/hello', 3),
        ('2026-12-20', '/albums/trip', 5),
        ('2026-12-20', '/posts', 9),
        ('2026-12-20', '/posts/gone', 2);
      DROP TABLE post_metrics;
      DROP TABLE album_metrics;
      DROP TABLE image_metrics;
      DELETE FROM _migrations WHERE id = '0019_add_content_metrics.sql';
    `);
    const { migrateIfNeeded } = await import("@/lib/db/migrate");
    migrateIfNeeded(sqlite);

    expect(metrics.getContentMetrics()).toEqual({
      posts: { 1: { views: 7, readSeconds: 0 } },
      albums: { 1: { views: 5 } },
      images: {}
    });
  });
});
