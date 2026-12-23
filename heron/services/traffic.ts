import { getDb, getRawDb } from "@/lib/db";
import {
  TRAFFIC_OTHER_PATH,
  TRAFFIC_PAGE_VIEW_LIST_LIMIT,
  TRAFFIC_PATH_LIMIT_PER_DAY,
  TRAFFIC_REFERRER_LIST_LIMIT,
  TRAFFIC_RETENTION_DAYS,
  hashTrafficIp,
  isTrafficIpHash,
  normalizeTrafficBrowser,
  normalizeTrafficDevice,
  normalizeTrafficPath,
  normalizeVisitPath,
  trafficBrowser,
  trafficDevice,
  utcDay,
  utcDayOffset,
  type TrafficBrowser,
  type TrafficDevice
} from "@/lib/traffic";
import {
  TRAFFIC_COUNTRY_LIMIT_PER_DAY,
  TRAFFIC_COUNTRY_PATH_LIMIT_PER_DAY,
  TRAFFIC_OTHER_COUNTRY,
  lookupTrafficCountry,
  normalizeTrafficCountry
} from "@/lib/traffic-geo";
import {
  TRAFFIC_STATE_LIMIT_PER_DAY,
  TRAFFIC_STATE_PATH_LIMIT_PER_DAY,
  TRAFFIC_UNKNOWN_STATE,
  lookupTrafficState,
  normalizeTrafficState
} from "@/lib/traffic-us-state";
import { recordContentPageView } from "@/services/content-metrics";

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
let lastCleanupAt = 0;

export type TrafficRange = 7 | 30 | 90;

export type TrafficDayRow = {
  day: string;
  views: number;
  uniqueIps: number;
};

export type TrafficPathRow = {
  path: string;
  views: number;
};

export type TrafficCountryRow = {
  country: string;
  views: number;
  uniqueIps: number;
};

export type TrafficStateRow = {
  state: string;
  views: number;
  uniqueIps: number;
};

export type TrafficDeviceRow = {
  device: TrafficDevice | "unknown";
  views: number;
  uniqueIps: number;
};

export type TrafficBrowserRow = {
  browser: TrafficBrowser;
  views: number;
  uniqueIps: number;
};

export type TrafficReferrerRow = {
  host: string;
  views: number;
  uniqueIps: number;
};

/** Most page views have no referrer, so they are counted here instead of listed as a row. */
export type TrafficReferrerTotals = {
  rows: TrafficReferrerRow[];
  referredViews: number;
  totalViews: number;
};

export type TrafficQuery = {
  range?: TrafficRange;
  day?: string;
  country?: string;
  state?: string;
  path?: string;
  ip?: string;
};

export type TrafficPageViewRow = {
  id: number;
  viewedAt: string;
  ipHash: string;
  path: string;
  country: string;
  state: string | null;
  device: string;
  browser: string | null;
  referrerHost: string | null;
};

export type TrafficPageViewDetail = TrafficPageViewRow & {
  pages: TrafficPageViewRow[];
};

export type TrafficReport = {
  range: TrafficRange;
  day: string | null;
  country: string | null;
  state: string | null;
  path: string | null;
  ip: string | null;
  views: number;
  uniqueIps: number | null;
  today: TrafficDayRow;
  last7: { views: number; uniqueIps: number };
  last30: { views: number; uniqueIps: number };
  last90: { views: number; uniqueIps: number };
  series: TrafficDayRow[];
  days: TrafficDayRow[];
  paths: TrafficPathRow[];
  countries: TrafficCountryRow[];
  states: TrafficStateRow[];
  devices: TrafficDeviceRow[];
  browsers: TrafficBrowserRow[];
  referrers: TrafficReferrerTotals;
  retentionDays: number;
  countryDataMissing: boolean;
  stateDataMissing: boolean;
  browserDataMissing: boolean;
};

type CountRow = { views: number; uniqueIps: number };

function sqlite() {
  getDb();
  return getRawDb();
}

function sumSince(day: string): { views: number; uniqueIps: number } {
  const row = sqlite()
    .prepare(
      `SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(unique_ips), 0) AS uniqueIps
       FROM traffic_daily
       WHERE day >= ?`
    )
    .get(day) as CountRow;
  return { views: row.views, uniqueIps: row.uniqueIps };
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
    "SELECT COUNT(*) AS n FROM traffic_country_paths_daily WHERE day = ? AND country = ?",
    [day, country],
    path,
    TRAFFIC_COUNTRY_PATH_LIMIT_PER_DAY,
    TRAFFIC_OTHER_PATH
  );
}

function stateForDay(day: string, state: string): string {
  return cappedValue(
    "SELECT 1 AS ok FROM traffic_states_daily WHERE day = ? AND state = ?",
    [day, state],
    "SELECT COUNT(*) AS n FROM traffic_states_daily WHERE day = ?",
    [day],
    state,
    TRAFFIC_STATE_LIMIT_PER_DAY,
    TRAFFIC_UNKNOWN_STATE
  );
}

function statePathForDay(day: string, state: string, path: string): string {
  return cappedValue(
    "SELECT 1 AS ok FROM traffic_state_paths_daily WHERE day = ? AND state = ? AND path = ?",
    [day, state, path],
    "SELECT COUNT(*) AS n FROM traffic_state_paths_daily WHERE day = ? AND state = ?",
    [day, state],
    path,
    TRAFFIC_STATE_PATH_LIMIT_PER_DAY,
    TRAFFIC_OTHER_PATH
  );
}

export function cleanupTraffic(now = new Date()): void {
  const db = sqlite();
  const keepFrom = utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now);
  const today = utcDay(now);

  const keepFromIso = `${keepFrom}T00:00:00.000Z`;
  const wipe = db.transaction(() => {
    db.prepare("DELETE FROM traffic_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_paths_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_countries_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_country_paths_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_states_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_state_paths_daily WHERE day < ?").run(keepFrom);
    db.prepare("DELETE FROM traffic_page_views WHERE viewed_at < ?").run(keepFromIso);
    // Unique counts already live in the daily tables. The daily hash set is only needed today.
    db.prepare("DELETE FROM traffic_ip_hashes WHERE day < ?").run(today);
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
  state?: string | null;
  referrerHost?: string | null;
  now?: Date;
}): void {
  const now = input.now ?? new Date();
  const day = utcDay(now);
  const seenAt = now.toISOString();
  const ipHash = hashTrafficIp(day, input.address);
  const country = normalizeTrafficCountry(input.country ?? lookupTrafficCountry(input.address));
  const state =
    country === "US"
      ? normalizeTrafficState(input.state === undefined ? lookupTrafficState(input.address, country) : input.state)
      : null;
  const aggregatePath = normalizeTrafficPath(input.path);
  const pagePath = normalizeVisitPath(input.path);
  if (!aggregatePath || !pagePath) {
    return;
  }

  const db = sqlite();

  const write = db.transaction(() => {
    const inserted = db
      .prepare("INSERT OR IGNORE INTO traffic_ip_hashes (day, ip_hash) VALUES (?, ?)")
      .run(day, ipHash);
    const newIp = inserted.changes > 0 ? 1 : 0;
    const path = pathForDay(day, aggregatePath);
    const storedCountry = countryForDay(day, country);
    const countryPath = countryPathForDay(day, storedCountry, path);
    const storedState = state ? stateForDay(day, state) : null;
    const statePath = storedState ? statePathForDay(day, storedState, path) : null;

    db.prepare(
      `INSERT INTO traffic_daily (day, views, unique_ips) VALUES (?, 1, ?)
       ON CONFLICT(day) DO UPDATE SET
         views = views + 1,
         unique_ips = unique_ips + excluded.unique_ips`
    ).run(day, newIp);

    db.prepare(
      `INSERT INTO traffic_paths_daily (day, path, views) VALUES (?, ?, 1)
       ON CONFLICT(day, path) DO UPDATE SET views = views + 1`
    ).run(day, path);

    db.prepare(
      `INSERT INTO traffic_countries_daily (day, country, views, unique_ips) VALUES (?, ?, 1, ?)
       ON CONFLICT(day, country) DO UPDATE SET
         views = views + 1,
         unique_ips = unique_ips + excluded.unique_ips`
    ).run(day, storedCountry, newIp);

    db.prepare(
      `INSERT INTO traffic_country_paths_daily (day, country, path, views) VALUES (?, ?, ?, 1)
       ON CONFLICT(day, country, path) DO UPDATE SET views = views + 1`
    ).run(day, storedCountry, countryPath);

    if (storedState && statePath) {
      db.prepare(
        `INSERT INTO traffic_states_daily (day, state, views, unique_ips) VALUES (?, ?, 1, ?)
         ON CONFLICT(day, state) DO UPDATE SET
           views = views + 1,
           unique_ips = unique_ips + excluded.unique_ips`
      ).run(day, storedState, newIp);

      db.prepare(
        `INSERT INTO traffic_state_paths_daily (day, state, path, views) VALUES (?, ?, ?, 1)
         ON CONFLICT(day, state, path) DO UPDATE SET views = views + 1`
      ).run(day, storedState, statePath);
    }

    db.prepare(
      `INSERT INTO traffic_page_views (
         viewed_at, ip_hash, path, country, state, device, browser, referrer_host,
         bucket_path, bucket_country, bucket_country_path, bucket_state, bucket_state_path
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      seenAt,
      ipHash,
      pagePath,
      country,
      state,
      trafficDevice(input.userAgent),
      trafficBrowser(input.userAgent),
      input.referrerHost ?? null,
      path,
      storedCountry,
      countryPath,
      storedState,
      statePath
    );

    recordContentPageView(input.path, now);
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
    series.push(byDay.get(day) ?? { day, views: 0, uniqueIps: 0 });
  }
  return series;
}

function loadStates(
  db: ReturnType<typeof sqlite>,
  input: { path: string | null; since: string; until: string }
): TrafficStateRow[] {
  if (input.path) {
    return db
      .prepare(
        `SELECT state, SUM(views) AS views, 0 AS uniqueIps
         FROM traffic_state_paths_daily
         WHERE path = ? AND day >= ? AND day <= ?
         GROUP BY state
         ORDER BY views DESC, state ASC
         LIMIT 60`
      )
      .all(input.path, input.since, input.until) as TrafficStateRow[];
  }
  return db
    .prepare(
      `SELECT state, SUM(views) AS views, SUM(unique_ips) AS uniqueIps
       FROM traffic_states_daily
       WHERE day >= ? AND day <= ?
       GROUP BY state
       ORDER BY views DESC, state ASC
       LIMIT 60`
    )
    .all(input.since, input.until) as TrafficStateRow[];
}

const BUCKET_COUNTRY = "COALESCE(traffic_page_views.bucket_country, traffic_page_views.country)";
const BUCKET_STATE = "COALESCE(traffic_page_views.bucket_state, traffic_page_views.state)";
// The most specific bucket wins; older page views may only have the original path.
const BUCKET_PATH = `COALESCE(
  CASE WHEN @state IS NOT NULL THEN traffic_page_views.bucket_state_path
       WHEN @country IS NOT NULL THEN traffic_page_views.bucket_country_path END,
  traffic_page_views.bucket_path,
  traffic_page_views.path
)`;

const PAGE_VIEW_FILTER = `traffic_page_views.viewed_at BETWEEN @sinceIso AND @untilIso
  AND (@country IS NULL OR ${BUCKET_COUNTRY} = @country)
  AND (@state IS NULL OR ${BUCKET_STATE} = @state)
  AND (@path IS NULL OR ${BUCKET_PATH} = @path)
  AND (@ip IS NULL OR traffic_page_views.ip_hash = @ip)`;
const FILTERED_PAGE_VIEWS = `FROM traffic_page_views
  WHERE ${PAGE_VIEW_FILTER}`;

type PageViewFilter = {
  sinceIso: string;
  untilIso: string;
  country: string | null;
  state: string | null;
  path: string | null;
  ip: string | null;
};

type TrafficRows = Pick<TrafficReport, "paths" | "countries" | "states"> & { seriesRows: TrafficDayRow[] };

function loadDevices(
  db: ReturnType<typeof sqlite>,
  input: PageViewFilter
): TrafficDeviceRow[] {
  const rows = db
    .prepare(
      `SELECT traffic_page_views.device AS device,
              COUNT(*) AS views,
              COUNT(DISTINCT traffic_page_views.ip_hash) AS uniqueIps
       ${FILTERED_PAGE_VIEWS}
       GROUP BY traffic_page_views.device
       ORDER BY views DESC, device ASC`
    )
    .all(input) as Array<{ device: string; views: number; uniqueIps: number }>;

  return rows.map((row) => ({
    device: normalizeTrafficDevice(row.device),
    views: row.views,
    uniqueIps: row.uniqueIps
  }));
}

function loadBrowsers(
  db: ReturnType<typeof sqlite>,
  input: PageViewFilter
): TrafficBrowserRow[] {
  const rows = db
    .prepare(
      `SELECT COALESCE(traffic_page_views.browser, 'unknown') AS browser,
              COUNT(*) AS views,
              COUNT(DISTINCT traffic_page_views.ip_hash) AS uniqueIps
       ${FILTERED_PAGE_VIEWS}
       GROUP BY COALESCE(traffic_page_views.browser, 'unknown')
       ORDER BY views DESC, browser ASC`
    )
    .all(input) as Array<{ browser: string; views: number; uniqueIps: number }>;

  return rows.map((row) => ({
    browser: normalizeTrafficBrowser(row.browser),
    views: row.views,
    uniqueIps: row.uniqueIps
  }));
}

function loadReferrers(
  db: ReturnType<typeof sqlite>,
  input: PageViewFilter
): TrafficReferrerTotals {
  const rows = db
    .prepare(
      `SELECT traffic_page_views.referrer_host AS host,
              COUNT(*) AS views,
              COUNT(DISTINCT traffic_page_views.ip_hash) AS uniqueIps
       ${FILTERED_PAGE_VIEWS} AND traffic_page_views.referrer_host IS NOT NULL
       GROUP BY traffic_page_views.referrer_host
       ORDER BY views DESC, host ASC
       LIMIT @limit`
    )
    .all({ ...input, limit: TRAFFIC_REFERRER_LIST_LIMIT }) as TrafficReferrerRow[];
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS totalViews,
              COUNT(CASE
                WHEN traffic_page_views.referrer_host IS NOT NULL THEN 1
              END) AS referredViews
       ${FILTERED_PAGE_VIEWS}`
    )
    .get(input) as { totalViews: number; referredViews: number };

  return { rows, ...totals };
}

function normalizeTrafficQuery(query: TrafficQuery, now: Date) {
  const range = parseRange(query.range);
  const day = query.day && /^\d{4}-\d{2}-\d{2}$/.test(query.day) ? query.day : null;
  const state = query.state ? normalizeTrafficState(query.state) : null;
  const country = state ? "US" : query.country ? normalizeTrafficCountry(query.country) : null;
  const path = query.path ? normalizeTrafficPath(query.path) : null;
  const ip = isTrafficIpHash(query.ip) ? query.ip : null;
  const since = day ?? utcDayOffset(range - 1, now);
  const until = day ?? utcDay(now);
  const pageViews: PageViewFilter = {
    sinceIso: `${since}T00:00:00.000Z`,
    untilIso: `${until}T23:59:59.999Z`,
    country,
    state,
    path,
    ip
  };
  return { range, day, since, until, pageViews };
}

const GEOGRAPHIC_TABLES = {
  state: { daily: "traffic_states_daily", paths: "traffic_state_paths_daily" },
  country: { daily: "traffic_countries_daily", paths: "traffic_country_paths_daily" }
};

function loadGeographicTotals(
  db: ReturnType<typeof sqlite>,
  dimension: keyof typeof GEOGRAPHIC_TABLES,
  key: string,
  { path, since, until }: { path: string | null; since: string; until: string }
): Pick<TrafficRows, "seriesRows" | "paths"> {
  const tables = GEOGRAPHIC_TABLES[dimension];
  if (path) {
    const seriesRows = db
      .prepare(
        `SELECT day, SUM(views) AS views, 0 AS uniqueIps
         FROM ${tables.paths}
         WHERE ${dimension} = ? AND path = ? AND day BETWEEN ? AND ?
         GROUP BY day
         ORDER BY day ASC`
      )
      .all(key, path, since, until) as TrafficDayRow[];
    return { seriesRows, paths: [] };
  }
  const seriesRows = db
    .prepare(
      `SELECT day, views, unique_ips AS uniqueIps FROM ${tables.daily}
       WHERE ${dimension} = ? AND day BETWEEN ? AND ?
       ORDER BY day ASC`
    )
    .all(key, since, until) as TrafficDayRow[];
  const paths = db
    .prepare(
      `SELECT path, SUM(views) AS views FROM ${tables.paths}
       WHERE ${dimension} = ? AND day BETWEEN ? AND ?
       GROUP BY path
       ORDER BY views DESC, path ASC
       LIMIT 20`
    )
    .all(key, since, until) as TrafficPathRow[];
  return { seriesRows, paths };
}

function loadPageViewTotals(
  db: ReturnType<typeof sqlite>,
  pageViews: PageViewFilter
): TrafficRows {
  const seriesRows = db
    .prepare(
      `SELECT substr(traffic_page_views.viewed_at, 1, 10) AS day,
              COUNT(*) AS views,
              COUNT(DISTINCT traffic_page_views.ip_hash) AS uniqueIps
       ${FILTERED_PAGE_VIEWS}
       GROUP BY day
       ORDER BY day ASC`
    )
    .all(pageViews) as TrafficDayRow[];
  const paths = pageViews.path
    ? []
    : (db
        .prepare(
          `SELECT ${BUCKET_PATH} AS path, COUNT(*) AS views
           ${FILTERED_PAGE_VIEWS}
           GROUP BY path
           ORDER BY views DESC, path ASC
           LIMIT 20`
        )
        .all(pageViews) as TrafficPathRow[]);
  const countries = pageViews.country
    ? []
    : (db
        .prepare(
          `SELECT ${BUCKET_COUNTRY} AS country,
                  COUNT(*) AS views,
                  COUNT(DISTINCT traffic_page_views.ip_hash) AS uniqueIps
           ${FILTERED_PAGE_VIEWS}
           GROUP BY country
           ORDER BY views DESC, country ASC
           LIMIT 20`
        )
        .all(pageViews) as TrafficCountryRow[]);
  const states =
    pageViews.country === "US" && !pageViews.state
      ? (db
          .prepare(
            `SELECT ${BUCKET_STATE} AS state,
                    COUNT(*) AS views,
                    COUNT(DISTINCT traffic_page_views.ip_hash) AS uniqueIps
             ${FILTERED_PAGE_VIEWS}
             GROUP BY state
             ORDER BY views DESC, state ASC
             LIMIT 60`
          )
          .all(pageViews) as TrafficStateRow[])
      : [];
  return { seriesRows, paths, countries, states };
}

function loadDailyTotals(
  db: ReturnType<typeof sqlite>,
  { since, until, pageViews }: ReturnType<typeof normalizeTrafficQuery>
): TrafficRows {
  const { country, state, path, ip } = pageViews;
  if (ip) {
    return loadPageViewTotals(db, pageViews);
  }
  const window = { path, since, until };
  if (state) {
    return { ...loadGeographicTotals(db, "state", state, window), countries: [], states: [] };
  }
  if (country) {
    const totals = loadGeographicTotals(db, "country", country, window);
    const states = country === "US" ? loadStates(db, window) : [];
    return { ...totals, countries: [], states };
  }
  if (path) {
    const seriesRows = db
      .prepare(
        `SELECT day, views, 0 AS uniqueIps
         FROM traffic_paths_daily
         WHERE path = ? AND day BETWEEN ? AND ?
         ORDER BY day ASC`
      )
      .all(path, since, until) as TrafficDayRow[];
    const countries = db
      .prepare(
        `SELECT country, SUM(views) AS views, 0 AS uniqueIps
         FROM traffic_country_paths_daily
         WHERE path = ? AND day BETWEEN ? AND ?
         GROUP BY country
         ORDER BY views DESC, country ASC
         LIMIT 20`
      )
      .all(path, since, until) as TrafficCountryRow[];
    return { seriesRows, paths: [], countries, states: [] };
  }

  const seriesRows = db
    .prepare(
      `SELECT day, views, unique_ips AS uniqueIps FROM traffic_daily
       WHERE day BETWEEN ? AND ? ORDER BY day ASC`
    )
    .all(since, until) as TrafficDayRow[];
  const paths = db
    .prepare(
      `SELECT path, SUM(views) AS views FROM traffic_paths_daily
       WHERE day BETWEEN ? AND ?
       GROUP BY path
       ORDER BY views DESC, path ASC
       LIMIT 20`
    )
    .all(since, until) as TrafficPathRow[];
  const countries = db
    .prepare(
      `SELECT country, SUM(views) AS views, SUM(unique_ips) AS uniqueIps FROM traffic_countries_daily
       WHERE day BETWEEN ? AND ?
       GROUP BY country
       ORDER BY views DESC, country ASC
       LIMIT 20`
    )
    .all(since, until) as TrafficCountryRow[];
  return { seriesRows, paths, countries, states: [] };
}

function reportUniqueIps(path: string | null, ip: string | null, seriesRows: TrafficDayRow[]): number | null {
  if (path && !ip) {
    return null;
  }
  return seriesRows.reduce((sum, row) => sum + row.uniqueIps, 0);
}

export function getTrafficReport(query: TrafficQuery = {}, now = new Date()): TrafficReport {
  cleanupTraffic(now);

  const filters = normalizeTrafficQuery(query, now);
  const { range, day, pageViews } = filters;
  const { country, state, path, ip } = pageViews;
  const db = sqlite();
  const { seriesRows, paths, countries, states } = loadDailyTotals(db, filters);
  const views = seriesRows.reduce((sum, row) => sum + row.views, 0);
  const uniqueIps = reportUniqueIps(path, ip, seriesRows);

  const today = utcDay(now);
  const todayRow = db
    .prepare("SELECT day, views, unique_ips AS uniqueIps FROM traffic_daily WHERE day = ?")
    .get(today) as TrafficDayRow | undefined;
  const series = day ? seriesRows : fillSeries(seriesRows, range, now);
  const retentionStart = utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now);
  const countryViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_countries_daily WHERE day >= ?")
    .get(retentionStart) as { views: number };
  const totalViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_daily WHERE day >= ?")
    .get(retentionStart) as { views: number };
  const usViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_countries_daily WHERE country = ? AND day >= ?")
    .get("US", retentionStart) as { views: number };
  const stateViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_states_daily WHERE day >= ?")
    .get(retentionStart) as { views: number };
  const pageViewsMissingBrowser = db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM traffic_page_views
       WHERE browser IS NULL AND viewed_at >= ?`
    )
    .get(`${retentionStart}T00:00:00.000Z`) as { n: number };

  return {
    range,
    day,
    country,
    state,
    path,
    ip,
    views,
    uniqueIps,
    today: todayRow ?? { day: today, views: 0, uniqueIps: 0 },
    last7: sumSince(utcDayOffset(6, now)),
    last30: sumSince(utcDayOffset(29, now)),
    last90: sumSince(retentionStart),
    series,
    days: [...series].filter((row) => row.views > 0).reverse(),
    paths,
    countries,
    states,
    devices: loadDevices(db, pageViews),
    browsers: loadBrowsers(db, pageViews),
    referrers: loadReferrers(db, pageViews),
    retentionDays: TRAFFIC_RETENTION_DAYS,
    countryDataMissing: totalViews.views > 0 && countryViews.views === 0,
    stateDataMissing: usViews.views > 0 && stateViews.views === 0,
    browserDataMissing: pageViewsMissingBrowser.n > 0
  };
}

const PAGE_VIEW_SELECT = `id, viewed_at AS viewedAt, ip_hash AS ipHash, path, country, state,
  device, browser, referrer_host AS referrerHost`;

export function listTrafficPageViews(query: TrafficQuery = {}, now = new Date()): TrafficPageViewRow[] {
  cleanupTraffic(now);
  const { pageViews } = normalizeTrafficQuery(query, now);

  return sqlite()
    .prepare(
      `SELECT ${PAGE_VIEW_SELECT}
       ${FILTERED_PAGE_VIEWS}
       ORDER BY viewed_at DESC, id DESC
       LIMIT @limit`
    )
    .all({ ...pageViews, limit: TRAFFIC_PAGE_VIEW_LIST_LIMIT }) as TrafficPageViewRow[];
}

export function getTrafficPageView(id: number): TrafficPageViewDetail | null {
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  cleanupTraffic();
  const db = sqlite();
  const pageView = db
    .prepare(`SELECT ${PAGE_VIEW_SELECT} FROM traffic_page_views WHERE id = ?`)
    .get(id) as TrafficPageViewRow | undefined;
  if (!pageView) {
    return null;
  }

  const day = pageView.viewedAt.slice(0, 10);
  const pages = db
    .prepare(
      `SELECT ${PAGE_VIEW_SELECT}
       FROM traffic_page_views
       WHERE ip_hash = ? AND viewed_at BETWEEN ? AND ?
       ORDER BY viewed_at ASC, id ASC`
    )
    .all(pageView.ipHash, `${day}T00:00:00.000Z`, `${day}T23:59:59.999Z`) as TrafficPageViewRow[];

  return { ...pageView, pages };
}

/** Test helper so cleanup throttling does not leak across cases. */
export function resetTrafficCleanupClock(): void {
  lastCleanupAt = 0;
}
