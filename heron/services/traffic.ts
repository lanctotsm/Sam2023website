import { getDb, getRawDb } from "@/lib/db";
import {
  TRAFFIC_OTHER_PATH,
  TRAFFIC_PATH_LIMIT_PER_DAY,
  TRAFFIC_RETENTION_DAYS,
  hashTrafficVisitor,
  normalizeTrafficPath,
  utcDay,
  utcDayOffset
} from "@/lib/traffic";
import {
  TRAFFIC_COUNTRY_LIMIT_PER_DAY,
  TRAFFIC_COUNTRY_PATH_LIMIT_PER_DAY,
  TRAFFIC_OTHER_COUNTRY,
  lookupTrafficCountry,
  normalizeTrafficCountry
} from "@/lib/traffic-geo";

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
let lastCleanupAt = 0;

export type TrafficRange = 7 | 30 | 90;

export type TrafficDayRow = {
  day: string;
  views: number;
  visitors: number;
};

export type TrafficPathRow = {
  path: string;
  views: number;
};

export type TrafficCountryRow = {
  country: string;
  views: number;
  visitors: number;
};

export type TrafficQuery = {
  range?: TrafficRange;
  day?: string;
  country?: string;
  path?: string;
};

export type TrafficReport = {
  range: TrafficRange;
  day: string | null;
  country: string | null;
  path: string | null;
  views: number;
  visitors: number | null;
  today: TrafficDayRow;
  last7: { views: number; visitors: number };
  last30: { views: number; visitors: number };
  last90: { views: number; visitors: number };
  series: TrafficDayRow[];
  days: TrafficDayRow[];
  paths: TrafficPathRow[];
  countries: TrafficCountryRow[];
  retentionDays: number;
  countryDataMissing: boolean;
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

function cappedValue(
  existsSql: string,
  existsParams: unknown[],
  countSql: string,
  countParams: unknown[],
  value: string,
  limit: number,
  overflow: string
): string {
  const db = sqlite();
  const existing = db.prepare(existsSql).get(...existsParams) as { ok: number } | undefined;
  if (existing) {
    return value;
  }
  const count = db.prepare(countSql).get(...countParams) as { n: number };
  if (count.n >= limit) {
    return overflow;
  }
  return value;
}

function pathForDay(day: string, path: string): string {
  return cappedValue(
    "SELECT 1 AS ok FROM traffic_paths_daily WHERE day = ? AND path = ?",
    [day, path],
    "SELECT COUNT(*) AS n FROM traffic_paths_daily WHERE day = ?",
    [day],
    path,
    TRAFFIC_PATH_LIMIT_PER_DAY,
    TRAFFIC_OTHER_PATH
  );
}

function countryForDay(day: string, country: string): string {
  return cappedValue(
    "SELECT 1 AS ok FROM traffic_countries_daily WHERE day = ? AND country = ?",
    [day, country],
    "SELECT COUNT(*) AS n FROM traffic_countries_daily WHERE day = ?",
    [day],
    country,
    TRAFFIC_COUNTRY_LIMIT_PER_DAY,
    TRAFFIC_OTHER_COUNTRY
  );
}

function countryPathForDay(day: string, country: string, path: string): string {
  return cappedValue(
    "SELECT 1 AS ok FROM traffic_country_paths_daily WHERE day = ? AND country = ? AND path = ?",
    [day, country, path],
    "SELECT COUNT(*) AS n FROM traffic_country_paths_daily WHERE day = ?",
    [day],
    path,
    TRAFFIC_COUNTRY_PATH_LIMIT_PER_DAY,
    TRAFFIC_OTHER_PATH
  );
}

export function cleanupTraffic(now = new Date()): void {
  const db = sqlite();
  const keepFrom = utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now);
  const today = utcDay(now);

  const wipe = db.transaction(() => {
    db.prepare("DELETE FROM traffic_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_paths_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_countries_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_country_paths_daily WHERE day < ?").run(keepFrom);
    // Unique counts already live in the daily tables. Hashes are only needed today.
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
  country?: string;
  now?: Date;
}): void {
  const now = input.now ?? new Date();
  const day = utcDay(now);
  const visitorHash = hashTrafficVisitor(day, input.address, input.userAgent);
  const country = normalizeTrafficCountry(input.country ?? lookupTrafficCountry(input.address));
  const db = sqlite();

  const write = db.transaction(() => {
    const inserted = db
      .prepare("INSERT OR IGNORE INTO traffic_visitors (day, visitor_hash) VALUES (?, ?)")
      .run(day, visitorHash);
    const newVisitor = inserted.changes > 0 ? 1 : 0;
    const path = pathForDay(day, input.path);
    const storedCountry = countryForDay(day, country);
    const countryPath = countryPathForDay(day, storedCountry, path);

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

    db.prepare(
      `INSERT INTO traffic_countries_daily (day, country, views, visitors) VALUES (?, ?, 1, ?)
       ON CONFLICT(day, country) DO UPDATE SET
         views = views + 1,
         visitors = visitors + excluded.visitors`
    ).run(day, storedCountry, newVisitor);

    db.prepare(
      `INSERT INTO traffic_country_paths_daily (day, country, path, views) VALUES (?, ?, ?, 1)
       ON CONFLICT(day, country, path) DO UPDATE SET views = views + 1`
    ).run(day, storedCountry, countryPath);
  });

  write();
  cleanupIfDue(now);
}

function parseRange(value: number | undefined): TrafficRange {
  if (value === 7 || value === 90) {
    return value;
  }
  return 30;
}

function fillSeries(rows: TrafficDayRow[], range: TrafficRange, now: Date): TrafficDayRow[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const series: TrafficDayRow[] = [];
  for (let daysAgo = range - 1; daysAgo >= 0; daysAgo -= 1) {
    const day = utcDayOffset(daysAgo, now);
    series.push(byDay.get(day) ?? { day, views: 0, visitors: 0 });
  }
  return series;
}

export function getTrafficReport(query: TrafficQuery = {}, now = new Date()): TrafficReport {
  cleanupTraffic(now);

  const range = parseRange(query.range);
  const day = query.day && /^\d{4}-\d{2}-\d{2}$/.test(query.day) ? query.day : null;
  const country = query.country ? normalizeTrafficCountry(query.country) : null;
  const path = query.path ? normalizeTrafficPath(query.path) : null;
  const since = day ?? utcDayOffset(range - 1, now);
  const until = day ?? utcDay(now);
  const db = sqlite();

  const today = utcDay(now);
  const todayRow = db
    .prepare("SELECT day, views, visitors FROM traffic_daily WHERE day = ?")
    .get(today) as TrafficDayRow | undefined;

  let seriesRows: TrafficDayRow[] = [];
  let paths: TrafficPathRow[] = [];
  let countries: TrafficCountryRow[] = [];
  let views = 0;
  let visitors: number | null = 0;

  if (country && path) {
    seriesRows = db
      .prepare(
        `SELECT day, SUM(views) AS views, 0 AS visitors
         FROM traffic_country_paths_daily
         WHERE country = ? AND path = ? AND day >= ? AND day <= ?
         GROUP BY day
         ORDER BY day ASC`
      )
      .all(country, path, since, until) as TrafficDayRow[];
    views = seriesRows.reduce((sum, row) => sum + row.views, 0);
    visitors = null;
  } else if (country) {
    seriesRows = db
      .prepare(
        `SELECT day, views, visitors
         FROM traffic_countries_daily
         WHERE country = ? AND day >= ? AND day <= ?
         ORDER BY day ASC`
      )
      .all(country, since, until) as TrafficDayRow[];
    paths = db
      .prepare(
        `SELECT path, SUM(views) AS views
         FROM traffic_country_paths_daily
         WHERE country = ? AND day >= ? AND day <= ?
         GROUP BY path
         ORDER BY views DESC, path ASC
         LIMIT 20`
      )
      .all(country, since, until) as TrafficPathRow[];
    views = seriesRows.reduce((sum, row) => sum + row.views, 0);
    visitors = seriesRows.reduce((sum, row) => sum + row.visitors, 0);
  } else if (path) {
    seriesRows = db
      .prepare(
        `SELECT day, views, 0 AS visitors
         FROM traffic_paths_daily
         WHERE path = ? AND day >= ? AND day <= ?
         ORDER BY day ASC`
      )
      .all(path, since, until) as TrafficDayRow[];
    countries = db
      .prepare(
        `SELECT country, SUM(views) AS views, 0 AS visitors
         FROM traffic_country_paths_daily
         WHERE path = ? AND day >= ? AND day <= ?
         GROUP BY country
         ORDER BY views DESC, country ASC
         LIMIT 20`
      )
      .all(path, since, until) as TrafficCountryRow[];
    views = seriesRows.reduce((sum, row) => sum + row.views, 0);
    visitors = null;
  } else {
    seriesRows = db
      .prepare(
        `SELECT day, views, visitors
         FROM traffic_daily
         WHERE day >= ? AND day <= ?
         ORDER BY day ASC`
      )
      .all(since, until) as TrafficDayRow[];
    paths = db
      .prepare(
        `SELECT path, SUM(views) AS views
         FROM traffic_paths_daily
         WHERE day >= ? AND day <= ?
         GROUP BY path
         ORDER BY views DESC, path ASC
         LIMIT 20`
      )
      .all(since, until) as TrafficPathRow[];
    countries = db
      .prepare(
        `SELECT country, SUM(views) AS views, SUM(visitors) AS visitors
         FROM traffic_countries_daily
         WHERE day >= ? AND day <= ?
         GROUP BY country
         ORDER BY views DESC, country ASC
         LIMIT 20`
      )
      .all(since, until) as TrafficCountryRow[];
    views = seriesRows.reduce((sum, row) => sum + row.views, 0);
    visitors = seriesRows.reduce((sum, row) => sum + row.visitors, 0);
  }

  if (day && !country && !path) {
    paths = db
      .prepare(
        `SELECT path, views
         FROM traffic_paths_daily
         WHERE day = ?
         ORDER BY views DESC, path ASC
         LIMIT 20`
      )
      .all(day) as TrafficPathRow[];
    countries = db
      .prepare(
        `SELECT country, views, visitors
         FROM traffic_countries_daily
         WHERE day = ?
         ORDER BY views DESC, country ASC
         LIMIT 20`
      )
      .all(day) as TrafficCountryRow[];
  }

  const series = day
    ? seriesRows
    : fillSeries(seriesRows, range, now);
  const countryViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_countries_daily WHERE day >= ?")
    .get(utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now)) as { views: number };
  const totalViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_daily WHERE day >= ?")
    .get(utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now)) as { views: number };

  return {
    range,
    day,
    country,
    path,
    views,
    visitors,
    today: todayRow ?? { day: today, views: 0, visitors: 0 },
    last7: sumSince(utcDayOffset(6, now)),
    last30: sumSince(utcDayOffset(29, now)),
    last90: sumSince(utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now)),
    series,
    days: [...series].filter((row) => row.views > 0).reverse(),
    paths,
    countries,
    retentionDays: TRAFFIC_RETENTION_DAYS,
    countryDataMissing: totalViews.views > 0 && countryViews.views === 0
  };
}

/** Test helper so cleanup throttling does not leak across cases. */
export function resetTrafficCleanupClock(): void {
  lastCleanupAt = 0;
}
