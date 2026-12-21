import { getDb, getRawDb } from "@/lib/db";
import {
  TRAFFIC_OTHER_PATH,
  TRAFFIC_PATH_LIMIT_PER_DAY,
  TRAFFIC_RETENTION_DAYS,
  hashTrafficVisitor,
  utcDay,
  utcDayOffset
} from "@/lib/traffic";

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
let lastCleanupAt = 0;

export type TrafficDayRow = {
  day: string;
  views: number;
  visitors: number;
};

export type TrafficPathRow = {
  path: string;
  views: number;
};

export type TrafficSummary = {
  today: TrafficDayRow;
  last7: { views: number; visitors: number };
  last30: { views: number; visitors: number };
  last90: { views: number; visitors: number };
  days: TrafficDayRow[];
  paths: TrafficPathRow[];
  retentionDays: number;
};

type CountRow = { views: number; visitors: number };

function sqlite() {
  getDb();
  return getRawDb();
}

function sumSince(day: string): { views: number; visitors: number } {
  const row = sqlite()
    .prepare(
      `SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(visitors), 0) AS visitors
       FROM traffic_daily
       WHERE day >= ?`
    )
    .get(day) as CountRow;
  return { views: row.views, visitors: row.visitors };
}

function pathForDay(day: string, path: string): string {
  const db = sqlite();
  const existing = db
    .prepare("SELECT 1 AS ok FROM traffic_paths_daily WHERE day = ? AND path = ?")
    .get(day, path) as { ok: number } | undefined;
  if (existing) {
    return path;
  }

  const count = db
    .prepare("SELECT COUNT(*) AS n FROM traffic_paths_daily WHERE day = ?")
    .get(day) as { n: number };
  if (count.n >= TRAFFIC_PATH_LIMIT_PER_DAY) {
    return TRAFFIC_OTHER_PATH;
  }
  return path;
}

export function cleanupTraffic(now = new Date()): void {
  const db = sqlite();
  const keepFrom = utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now);
  const today = utcDay(now);

  const wipe = db.transaction(() => {
    db.prepare("DELETE FROM traffic_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_paths_daily WHERE day < ?").run(keepFrom);
    // Unique counts already live in traffic_daily. Hashes are only needed today.
    db.prepare("DELETE FROM traffic_visitors WHERE day < ?").run(today);
  });
  wipe();
  lastCleanupAt = Date.now();
}

function cleanupIfDue(now = new Date()): void {
  if (Date.now() - lastCleanupAt < CLEANUP_INTERVAL_MS) {
    return;
  }
  cleanupTraffic(now);
}

export function recordTrafficHit(input: {
  path: string;
  address: string;
  userAgent: string | null;
  now?: Date;
}): void {
  const now = input.now ?? new Date();
  const day = utcDay(now);
  const visitorHash = hashTrafficVisitor(day, input.address, input.userAgent);
  const db = sqlite();

  const write = db.transaction(() => {
    const inserted = db
      .prepare("INSERT OR IGNORE INTO traffic_visitors (day, visitor_hash) VALUES (?, ?)")
      .run(day, visitorHash);
    const newVisitor = inserted.changes > 0 ? 1 : 0;
    const path = pathForDay(day, input.path);

    db.prepare(
      `INSERT INTO traffic_daily (day, views, visitors) VALUES (?, 1, ?)
       ON CONFLICT(day) DO UPDATE SET
         views = views + 1,
         visitors = visitors + excluded.visitors`
    ).run(day, newVisitor);

    db.prepare(
      `INSERT INTO traffic_paths_daily (day, path, views) VALUES (?, ?, 1)
       ON CONFLICT(day, path) DO UPDATE SET views = views + 1`
    ).run(day, path);
  });

  write();
  cleanupIfDue(now);
}

export function getTrafficSummary(now = new Date()): TrafficSummary {
  cleanupTraffic(now);

  const today = utcDay(now);
  const todayRow = sqlite()
    .prepare("SELECT day, views, visitors FROM traffic_daily WHERE day = ?")
    .get(today) as TrafficDayRow | undefined;

  const days = sqlite()
    .prepare(
      `SELECT day, views, visitors
       FROM traffic_daily
       WHERE day >= ?
       ORDER BY day DESC`
    )
    .all(utcDayOffset(29, now)) as TrafficDayRow[];

  const paths = sqlite()
    .prepare(
      `SELECT path, SUM(views) AS views
       FROM traffic_paths_daily
       WHERE day >= ?
       GROUP BY path
       ORDER BY views DESC, path ASC
       LIMIT 15`
    )
    .all(utcDayOffset(29, now)) as TrafficPathRow[];

  return {
    today: todayRow ?? { day: today, views: 0, visitors: 0 },
    last7: sumSince(utcDayOffset(6, now)),
    last30: sumSince(utcDayOffset(29, now)),
    last90: sumSince(utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now)),
    days,
    paths,
    retentionDays: TRAFFIC_RETENTION_DAYS
  };
}

/** Test helper so cleanup throttling does not leak across cases. */
export function resetTrafficCleanupClock(): void {
  lastCleanupAt = 0;
}
