import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const tempDirs: string[] = [];
const originalDbPath = process.env.CMS_DB_PATH;

afterEach(() => {
  process.env.CMS_DB_PATH = originalDbPath;
  vi.resetModules();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

async function loadTraffic() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-traffic-"));
  tempDirs.push(dir);
  process.env.CMS_DB_PATH = path.join(dir, "cms.db");
  vi.resetModules();
  const traffic = await import("./traffic");
  traffic.resetTrafficCleanupClock();
  const { getRawDb } = await import("@/lib/db");
  return { traffic, sqlite: getRawDb() };
}

describe("recordTrafficHit", () => {
  it("counts views and unique visitors for the day", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-21T12:00:00.000Z");

    traffic.recordTrafficHit({
      path: "/",
      address: "203.0.113.10",
      userAgent: "Mozilla/5.0",
      now
    });
    traffic.recordTrafficHit({
      path: "/posts",
      address: "203.0.113.10",
      userAgent: "Mozilla/5.0",
      now
    });
    traffic.recordTrafficHit({
      path: "/",
      address: "203.0.113.11",
      userAgent: "Mozilla/5.0",
      now
    });

    const daily = sqlite.prepare("SELECT views, visitors FROM traffic_daily WHERE day = ?").get("2026-12-21") as {
      views: number;
      visitors: number;
    };
    expect(daily).toEqual({ views: 3, visitors: 2 });

    const hashes = sqlite.prepare("SELECT visitor_hash FROM traffic_visitors").all() as Array<{ visitor_hash: string }>;
    expect(hashes).toHaveLength(2);
    expect(JSON.stringify(hashes)).not.toContain("203.0.113");
    sqlite.close();
  });

  it("caps distinct paths and later deletes expired rows", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-21T12:00:00.000Z");

    for (let i = 0; i < 45; i += 1) {
      traffic.recordTrafficHit({
        path: `/posts/story-${i}`,
        address: `203.0.113.${i}`,
        userAgent: "Mozilla/5.0",
        now
      });
    }

    const pathCount = sqlite.prepare("SELECT COUNT(*) AS n FROM traffic_paths_daily WHERE day = ?").get("2026-12-21") as {
      n: number;
    };
    expect(pathCount.n).toBeLessThanOrEqual(41);
    const other = sqlite
      .prepare("SELECT views FROM traffic_paths_daily WHERE day = ? AND path = ?")
      .get("2026-12-21", "/other") as { views: number } | undefined;
    expect(other?.views).toBeGreaterThan(0);

    sqlite.prepare("INSERT INTO traffic_daily (day, views, visitors) VALUES (?, 4, 2)").run("2026-09-01");
    sqlite.prepare("INSERT INTO traffic_paths_daily (day, path, views) VALUES (?, ?, 4)").run("2026-09-01", "/");
    sqlite.prepare("INSERT INTO traffic_countries_daily (day, country, views, visitors) VALUES (?, ?, 4, 2)").run("2026-09-01", "CN");
    sqlite.prepare("INSERT INTO traffic_country_paths_daily (day, country, path, views) VALUES (?, ?, ?, 4)").run("2026-09-01", "CN", "/");
    sqlite.prepare("INSERT INTO traffic_visitors (day, visitor_hash) VALUES (?, ?)").run("2026-12-20", "oldhash");

    traffic.cleanupTraffic(now);

    expect(sqlite.prepare("SELECT day FROM traffic_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_paths_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_countries_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_country_paths_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_visitors WHERE day = ?").get("2026-12-20")).toBeUndefined();
    expect(sqlite.prepare("SELECT views FROM traffic_daily WHERE day = ?").get("2026-12-21")).toBeTruthy();
    sqlite.close();
  });

  it("stores country totals that can be drilled into by page", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-21T12:00:00.000Z");

    traffic.recordTrafficHit({
      path: "/",
      address: "114.114.114.114",
      userAgent: "Mozilla/5.0",
      now
    });
    traffic.recordTrafficHit({
      path: "/posts",
      address: "114.114.114.114",
      userAgent: "Mozilla/5.0",
      now
    });
    traffic.recordTrafficHit({
      path: "/",
      address: "8.8.8.8",
      userAgent: "Mozilla/5.0",
      now
    });

    const china = traffic.getTrafficReport({ country: "CN", range: 7 }, now);
    expect(china.views).toBe(2);
    expect(china.visitors).toBe(1);
    expect(china.paths.map((row) => row.path).sort()).toEqual(["/", "/posts"]);

    const chinaHome = traffic.getTrafficReport({ country: "CN", path: "/", range: 7 }, now);
    expect(chinaHome.views).toBe(1);

    const overview = traffic.getTrafficReport({ range: 7 }, now);
    expect(overview.countries.find((row) => row.country === "CN")?.views).toBe(2);
    expect(overview.countries.find((row) => row.country === "US")?.views).toBe(1);
    expect(JSON.stringify(sqlite.prepare("SELECT * FROM traffic_countries_daily").all())).not.toContain("114.114");
    sqlite.close();
  });
});
