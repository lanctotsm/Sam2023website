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
    sqlite.prepare("INSERT INTO traffic_states_daily (day, state, views, visitors) VALUES (?, ?, 4, 2)").run("2026-09-01", "CA");
    sqlite.prepare("INSERT INTO traffic_state_paths_daily (day, state, path, views) VALUES (?, ?, ?, 4)").run("2026-09-01", "CA", "/");
    sqlite.prepare("INSERT INTO traffic_visitors (day, visitor_hash) VALUES (?, ?)").run("2026-12-20", "oldhash");
    sqlite
      .prepare(
        `INSERT INTO traffic_visits (
           visitor_id, country, started_at, last_seen_at, landing_path, referrer_host, device, page_count
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10",
        "CN",
        "2026-09-01T12:00:00.000Z",
        "2026-09-01T12:00:00.000Z",
        "/",
        null,
        "desktop"
      );
    const oldVisit = sqlite.prepare("SELECT id FROM traffic_visits WHERE started_at = ?").get("2026-09-01T12:00:00.000Z") as {
      id: number;
    };
    sqlite
      .prepare("INSERT INTO traffic_page_views (visit_id, viewed_at, path, country) VALUES (?, ?, ?, ?)")
      .run(oldVisit.id, "2026-09-01T12:00:00.000Z", "/", "CN");

    traffic.cleanupTraffic(now);

    expect(sqlite.prepare("SELECT day FROM traffic_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_paths_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_countries_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_country_paths_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_states_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_state_paths_daily WHERE day = ?").get("2026-09-01")).toBeUndefined();
    expect(sqlite.prepare("SELECT day FROM traffic_visitors WHERE day = ?").get("2026-12-20")).toBeUndefined();
    expect(sqlite.prepare("SELECT id FROM traffic_visits WHERE id = ?").get(oldVisit.id)).toBeUndefined();
    expect(sqlite.prepare("SELECT id FROM traffic_page_views WHERE visit_id = ?").get(oldVisit.id)).toBeUndefined();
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
    expect(overview.states).toEqual([]);
    expect(overview.devices.find((row) => row.device === "desktop")?.views).toBe(3);
    expect(overview.browsers.find((row) => row.browser === "other")?.views).toBe(3);
    expect(traffic.getTrafficReport({ country: "US", range: 7 }, now).states.find((row) => row.state === "CA")?.views).toBe(1);
    expect(traffic.getTrafficReport({ country: "CN", range: 7 }, now).devices.find((row) => row.device === "desktop")?.views).toBe(2);
    expect(JSON.stringify(sqlite.prepare("SELECT * FROM traffic_countries_daily").all())).not.toContain("114.114");
    sqlite.close();
  });

  it("stores U.S. state totals that can be drilled into by page", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-21T12:00:00.000Z");

    traffic.recordTrafficHit({
      path: "/",
      address: "8.8.8.8",
      userAgent: "Mozilla/5.0",
      now
    });
    traffic.recordTrafficHit({
      path: "/posts",
      address: "8.8.8.8",
      userAgent: "Mozilla/5.0",
      now
    });
    traffic.recordTrafficHit({
      path: "/",
      address: "1.32.233.1",
      userAgent: "Mozilla/5.0",
      now
    });
    traffic.recordTrafficHit({
      path: "/",
      address: "114.114.114.114",
      userAgent: "Mozilla/5.0",
      now
    });

    const california = traffic.getTrafficReport({ state: "CA", range: 7 }, now);
    expect(california.country).toBe("US");
    expect(california.views).toBe(2);
    expect(california.visitors).toBe(1);
    expect(california.paths.map((row) => row.path).sort()).toEqual(["/", "/posts"]);

    const californiaHome = traffic.getTrafficReport({ state: "CA", path: "/", range: 7 }, now);
    expect(californiaHome.views).toBe(1);

    const overview = traffic.getTrafficReport({ range: 7 }, now);
    expect(overview.states).toEqual([]);
    const unitedStates = traffic.getTrafficReport({ country: "US", range: 7 }, now);
    expect(unitedStates.states.find((row) => row.state === "CA")?.views).toBe(2);
    expect(unitedStates.states.find((row) => row.state === "VA")?.views).toBe(1);
    expect(unitedStates.states.find((row) => row.state === "CN")).toBeUndefined();

    const visits = traffic.listTrafficVisits({ state: "VA", range: 7 }, now);
    expect(visits).toHaveLength(1);
    expect(visits[0]?.country).toBe("US");
    expect(visits[0]?.state).toBe("VA");
    expect(JSON.stringify(sqlite.prepare("SELECT * FROM traffic_states_daily").all())).not.toContain("8.8.8");
    sqlite.close();
  });

  it("keeps a visit and the pages that visitor viewed", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const visitorId = "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10";
    const start = new Date("2026-12-21T12:00:00.000Z");

    const first = traffic.recordTrafficHit({
      path: "/",
      address: "114.114.114.114",
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      visitorId,
      referrerHost: "www.google.com",
      now: start
    });
    traffic.recordTrafficHit({
      path: "/posts",
      address: "114.114.114.114",
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      visitorId,
      now: new Date("2026-12-21T12:10:00.000Z")
    });
    traffic.recordTrafficHit({
      path: "/resume",
      address: "114.114.114.114",
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      visitorId,
      now: new Date("2026-12-21T13:00:00.000Z")
    });

    expect(first.visitorId).toBe(visitorId);
    const visits = traffic.listTrafficVisits({ range: 7 }, start);
    expect(visits).toHaveLength(2);
    expect(visits[0]?.landingPath).toBe("/resume");
    expect(visits[1]?.pageCount).toBe(2);
    expect(visits[1]?.device).toBe("mobile");
    expect(visits[1]?.browser).toBe("other");
    expect(visits[1]?.referrerHost).toBe("www.google.com");
    expect(visits[1]?.country).toBe("CN");

    const detail = traffic.getTrafficVisit(visits[1]!.id);
    expect(detail?.pages.map((page) => page.path)).toEqual(["/", "/posts"]);

    const sameVisitor = traffic.listTrafficVisits({ range: 7, visitorId }, start);
    expect(sameVisitor).toHaveLength(2);

    const stored = JSON.stringify({
      visits: sqlite.prepare("SELECT * FROM traffic_visits").all(),
      pages: sqlite.prepare("SELECT * FROM traffic_page_views").all()
    });
    expect(stored).not.toContain("114.114");
    expect(stored).not.toContain("iPhone");
    sqlite.close();
  });

  it("stores coarse device and browser totals without the full user agent", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-21T12:00:00.000Z");

    traffic.recordTrafficHit({
      path: "/",
      address: "203.0.113.10",
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      now
    });
    traffic.recordTrafficHit({
      path: "/posts",
      address: "203.0.113.11",
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      now
    });
    traffic.recordTrafficHit({
      path: "/",
      address: "203.0.113.12",
      userAgent: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      now
    });

    const overview = traffic.getTrafficReport({ range: 7 }, now);
    expect(overview.devices.find((row) => row.device === "desktop")?.views).toBe(1);
    expect(overview.devices.find((row) => row.device === "mobile")?.views).toBe(1);
    expect(overview.devices.find((row) => row.device === "tablet")?.views).toBe(1);
    expect(overview.browsers.find((row) => row.browser === "chrome")?.views).toBe(1);
    expect(overview.browsers.find((row) => row.browser === "safari")?.views).toBe(2);

    const posts = traffic.getTrafficReport({ path: "/posts", range: 7 }, now);
    expect(posts.devices).toEqual([{ device: "mobile", views: 1, visitors: 1 }]);
    expect(posts.browsers).toEqual([{ browser: "safari", views: 1, visitors: 1 }]);

    const stored = JSON.stringify({
      visits: sqlite.prepare("SELECT * FROM traffic_visits").all(),
      pages: sqlite.prepare("SELECT * FROM traffic_page_views").all()
    });
    expect(stored).toContain("chrome");
    expect(stored).toContain("safari");
    expect(stored).not.toContain("Chrome/120");
    expect(stored).not.toContain("iPhone");
    sqlite.close();
  });

  it("totals referrers by visit and keeps visits without one out of the rows", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-21T12:00:00.000Z");
    const googleVisitor = "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10";
    const hit = (path: string, visitorId: string, referrerHost: string | null, at = now) =>
      traffic.recordTrafficHit({
        path,
        address: "203.0.113.10",
        userAgent: "Mozilla/5.0",
        country: "FR",
        visitorId,
        referrerHost,
        now: at
      });

    expect(traffic.getTrafficReport({ range: 7 }, now).referrers).toEqual({
      rows: [],
      referredVisits: 0,
      totalVisits: 0
    });

    hit("/", googleVisitor, "www.google.com", new Date("2026-12-21T09:00:00.000Z"));
    hit("/", googleVisitor, "www.google.com");
    hit("/posts", googleVisitor, "www.google.com");
    hit("/resume", "7c2e1a90-4b6d-4f18-9a31-2d8c5e7b1a04", "github.com");
    hit("/", "3a2b1c0d-4e5f-4789-8abc-def012345678", null);

    expect(traffic.getTrafficReport({ range: 7 }, now).referrers).toEqual({
      rows: [
        { host: "www.google.com", visits: 2, visitors: 1 },
        { host: "github.com", visits: 1, visitors: 1 }
      ],
      referredVisits: 3,
      totalVisits: 4
    });
    expect(traffic.getTrafficReport({ path: "/posts", range: 7 }, now).referrers).toEqual({
      rows: [{ host: "www.google.com", visits: 1, visitors: 1 }],
      referredVisits: 1,
      totalVisits: 1
    });
    expect(traffic.getTrafficReport({ country: "US", range: 7 }, now).referrers.totalVisits).toBe(0);
    sqlite.close();
  });

  it("limits every total to the selected visitor", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-21T12:00:00.000Z");
    const visitorId = "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10";
    const hit = (path: string, visitor: string, country: string, referrerHost: string | null, at = now) =>
      traffic.recordTrafficHit({
        path,
        address: "203.0.113.10",
        userAgent: "Mozilla/5.0",
        country,
        state: country === "US" ? "CA" : null,
        visitorId: visitor,
        referrerHost,
        now: at
      });

    hit("/", visitorId, "US", "github.com", new Date("2026-12-20T12:00:00.000Z"));
    hit("/posts", visitorId, "US", null);
    hit("/posts", visitorId, "US", null);
    hit("/resume", "7c2e1a90-4b6d-4f18-9a31-2d8c5e7b1a04", "FR", "www.google.com");
    hit("/posts", "7c2e1a90-4b6d-4f18-9a31-2d8c5e7b1a04", "FR", null);

    const report = traffic.getTrafficReport({ visitorId, range: 7 }, now);
    expect(report.views).toBe(3);
    expect(report.visitors).toBeNull();
    expect(report.days.map((row) => [row.day, row.views])).toEqual([
      ["2026-12-21", 2],
      ["2026-12-20", 1]
    ]);
    expect(report.paths).toEqual([
      { path: "/posts", views: 2 },
      { path: "/", views: 1 }
    ]);
    expect(report.countries).toEqual([{ country: "US", views: 3, visitors: 1 }]);
    expect(report.states).toEqual([]);
    expect(report.devices).toEqual([{ device: "desktop", views: 3, visitors: 1 }]);
    expect(report.browsers).toEqual([{ browser: "other", views: 3, visitors: 1 }]);
    expect(report.referrers).toEqual({
      rows: [{ host: "github.com", visits: 1, visitors: 1 }],
      referredVisits: 1,
      totalVisits: 2
    });

    expect(traffic.getTrafficReport({ visitorId, country: "US", range: 7 }, now).states).toEqual([
      { state: "CA", views: 3, visitors: 1 }
    ]);
    expect(traffic.getTrafficReport({ visitorId, day: "2026-12-20" }, now).paths).toEqual([{ path: "/", views: 1 }]);
    expect(traffic.getTrafficReport({ visitorId, path: "/posts", range: 7 }, now).views).toBe(2);
    expect(traffic.getTrafficReport({ visitorId, country: "FR", range: 7 }, now).views).toBe(0);
    expect(traffic.getTrafficReport({ range: 7 }, now).views).toBe(5);
    sqlite.close();
  });

  it("uses the same scoped path buckets for the report and the visit list", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-22T12:00:00.000Z");
    const day = "2026-12-21";
    const hit = (at: string) => traffic.recordTrafficHit({
      path: "/resume",
      address: "203.0.113.10",
      userAgent: "Mozilla/5.0",
      country: "US",
      state: "CA",
      referrerHost: "example.com",
      now: new Date(at)
    }).visitorId;
    const visitorId = hit(`${day}T23:59:59.999Z`);
    const legacyVisitorId = hit("2026-12-22T00:00:00.000Z");
    sqlite.prepare(
      `UPDATE traffic_page_views
       SET bucket_path = '/other', bucket_country_path = '/posts', bucket_state_path = '/albums'
       WHERE viewed_at < ?`
    ).run("2026-12-22T00:00:00.000Z");
    sqlite.prepare(
      `UPDATE traffic_page_views
       SET bucket_path = NULL, bucket_country = NULL, bucket_state = NULL,
           bucket_country_path = NULL, bucket_state_path = NULL
       WHERE viewed_at >= ?`
    ).run("2026-12-22T00:00:00.000Z");

    const matchingQueries = [
      { visitorId, day, path: "/other" },
      { visitorId, day, country: "US", path: "/posts" },
      { visitorId, day, state: "CA", path: "/albums" },
      { visitorId: legacyVisitorId, day: "2026-12-22", state: "CA", path: "/resume" }
    ];
    for (const query of matchingQueries) {
      const report = traffic.getTrafficReport(query, now);
      expect(report.views).toBe(1);
      expect(report.visitors).toBeNull();
      expect(report.paths).toEqual([{ path: query.path, views: 1 }]);
      expect(report.devices[0]?.views).toBe(1);
      expect(report.browsers[0]?.views).toBe(1);
      expect(report.referrers.totalVisits).toBe(1);
      expect(traffic.listTrafficVisits(query, now).map((visit) => visit.visitorId)).toEqual([query.visitorId]);
    }

    const wrongBucket = { visitorId, day, state: "CA", path: "/posts" };
    expect(traffic.getTrafficReport(wrongBucket, now).views).toBe(0);
    expect(traffic.listTrafficVisits(wrongBucket, now)).toEqual([]);
    sqlite.close();
  });

  it("returns only the selected day's ranked path, country, and state rows", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-22T12:00:00.000Z");
    const day = "2026-12-21";
    sqlite.exec(`
      INSERT INTO traffic_paths_daily (day, path, views)
      VALUES ('${day}', '/posts', 2), ('${day}', '/albums', 2), ('2026-12-22', '/other', 99);
      INSERT INTO traffic_countries_daily (day, country, views, visitors)
      VALUES ('${day}', 'US', 2, 1), ('${day}', 'FR', 2, 2), ('2026-12-22', 'GB', 99, 2);
      INSERT INTO traffic_states_daily (day, state, views, visitors)
      VALUES ('${day}', 'NY', 1, 0), ('${day}', 'CA', 1, 1), ('2026-12-22', 'WA', 99, 2);
    `);
    const report = traffic.getTrafficReport({ day }, now);
    expect(report.paths).toEqual([{ path: "/albums", views: 2 }, { path: "/posts", views: 2 }]);
    expect(report.countries).toEqual([
      { country: "FR", views: 2, visitors: 2 },
      { country: "US", views: 2, visitors: 1 }
    ]);
    expect(traffic.getTrafficReport({ day, country: "US" }, now).states).toEqual([
      { state: "CA", views: 1, visitors: 1 },
      { state: "NY", views: 1, visitors: 0 }
    ]);
    sqlite.close();
  });

  it("counts every referred visit when the referrer list is cut off", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-21T12:00:00.000Z");
    for (let i = 0; i < 25; i += 1) {
      traffic.recordTrafficHit({
        path: "/",
        address: `203.0.113.${i + 1}`,
        userAgent: "Mozilla/5.0",
        referrerHost: `site-${i}.example`,
        now
      });
    }

    const { referrers } = traffic.getTrafficReport({ range: 7 }, now);
    expect(referrers.rows).toHaveLength(20);
    expect(referrers.referredVisits).toBe(25);
    expect(referrers.totalVisits).toBe(25);
    sqlite.close();
  });

  it("keeps a later country's homepage in that country's path breakdown", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const now = new Date("2026-12-21T12:00:00.000Z");
    const paths = ["/", "/posts", "/resume", "/albums"];

    for (let i = 0; i < 20; i += 1) {
      const country = `A${String.fromCharCode(65 + i)}`;
      for (const path of paths) {
        traffic.recordTrafficHit({
          path,
          address: `203.0.113.${i + 1}`,
          userAgent: "Mozilla/5.0",
          country,
          now
        });
      }
    }

    traffic.recordTrafficHit({
      path: "/",
      address: "198.51.100.10",
      userAgent: "Mozilla/5.0",
      country: "FR",
      now
    });

    const france = traffic.getTrafficReport({ country: "FR", range: 7 }, now);
    expect(france.views).toBe(1);
    expect(france.paths).toEqual([{ path: "/", views: 1 }]);

    const franceHome = traffic.getTrafficReport({ country: "FR", path: "/", range: 7 }, now);
    expect(franceHome.views).toBe(1);
    sqlite.close();
  });

  it("lists visits that landed in an aggregate bucket or crossed midnight", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const visitorId = "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10";

    traffic.recordTrafficHit({
      path: "/missing",
      address: "203.0.113.20",
      userAgent: "Mozilla/5.0",
      country: "US",
      visitorId,
      now: new Date("2026-12-21T23:55:00.000Z")
    });
    traffic.recordTrafficHit({
      path: "/posts",
      address: "203.0.113.20",
      userAgent: "Mozilla/5.0",
      country: "US",
      visitorId,
      now: new Date("2026-12-22T00:05:00.000Z")
    });

    const otherVisits = traffic.listTrafficVisits(
      { day: "2026-12-21", path: "/other" },
      new Date("2026-12-22T00:05:00.000Z")
    );
    expect(otherVisits).toHaveLength(1);
    expect(traffic.getTrafficVisit(otherVisits[0]!.id)?.pages.map((page) => page.path)).toEqual([
      "/missing",
      "/posts"
    ]);

    const nextDay = traffic.listTrafficVisits(
      { day: "2026-12-22" },
      new Date("2026-12-22T00:05:00.000Z")
    );
    expect(nextDay).toHaveLength(1);

    const nextDayHome = traffic.listTrafficVisits(
      { day: "2026-12-22", path: "/missing" },
      new Date("2026-12-22T00:05:00.000Z")
    );
    expect(nextDayHome).toHaveLength(0);

    const nextDayPosts = traffic.listTrafficVisits(
      { day: "2026-12-22", path: "/posts" },
      new Date("2026-12-22T00:05:00.000Z")
    );
    expect(nextDayPosts).toHaveLength(1);

    for (let i = 0; i < 40; i += 1) {
      const country = `${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`;
      traffic.recordTrafficHit({
        path: "/",
        address: `198.51.100.${i + 1}`,
        userAgent: "Mozilla/5.0",
        country,
        now: new Date("2026-12-23T01:00:00.000Z")
      });
    }
    traffic.recordTrafficHit({
      path: "/",
      address: "198.51.100.80",
      userAgent: "Mozilla/5.0",
      country: "FR",
      visitorId: "3a2b1c0d-4e5f-4789-8abc-def012345678",
      now: new Date("2026-12-23T01:10:00.000Z")
    });

    const overflow = traffic.listTrafficVisits(
      { day: "2026-12-23", country: "ZZ" },
      new Date("2026-12-23T01:10:00.000Z")
    );
    expect(overflow.some((visit) => visit.country === "FR")).toBe(true);
    sqlite.close();
  });

  it("starts a new visit after the page cap so later hits stay filterable", async () => {
    const { traffic, sqlite } = await loadTraffic();
    const visitorId = "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10";
    const start = new Date("2026-12-21T23:59:40.000Z");

    for (let i = 0; i < 100; i += 1) {
      traffic.recordTrafficHit({
        path: "/",
        address: "203.0.113.40",
        userAgent: "Mozilla/5.0",
        country: "US",
        visitorId,
        now: new Date(start.getTime() + i * 10)
      });
    }

    traffic.recordTrafficHit({
      path: "/posts",
      address: "203.0.113.40",
      userAgent: "Mozilla/5.0",
      country: "US",
      visitorId,
      now: new Date("2026-12-22T00:05:00.000Z")
    });

    const visits = traffic.listTrafficVisits({ visitorId, range: 7 }, new Date("2026-12-22T00:05:00.000Z"));
    expect(visits).toHaveLength(2);
    expect(visits[0]?.landingPath).toBe("/posts");
    expect(visits[1]?.pageCount).toBe(100);

    const nextDayPosts = traffic.listTrafficVisits(
      { day: "2026-12-22", path: "/posts" },
      new Date("2026-12-22T00:05:00.000Z")
    );
    expect(nextDayPosts).toHaveLength(1);
    expect(nextDayPosts[0]?.landingPath).toBe("/posts");
    sqlite.close();
  });
});
