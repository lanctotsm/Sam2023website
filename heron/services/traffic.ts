import { getDb, getRawDb } from "@/lib/db";
import {
  TRAFFIC_OTHER_PATH,
  TRAFFIC_PAGES_PER_VISIT,
  TRAFFIC_PATH_LIMIT_PER_DAY,
  TRAFFIC_REFERRER_LIST_LIMIT,
  TRAFFIC_RETENTION_DAYS,
  TRAFFIC_VISIT_GAP_MS,
  TRAFFIC_VISIT_LIST_LIMIT,
  createTrafficVisitorId,
  hashTrafficVisitor,
  isTrafficVisitorId,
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

export type TrafficStateRow = {
  state: string;
  views: number;
  visitors: number;
};

export type TrafficDeviceRow = {
  device: TrafficDevice | "unknown";
  views: number;
  visitors: number;
};

export type TrafficBrowserRow = {
  browser: TrafficBrowser;
  views: number;
  visitors: number;
};

export type TrafficReferrerRow = {
  host: string;
  visits: number;
  visitors: number;
};

/** Most visits have no referrer, so they are counted here instead of listed as a row. */
export type TrafficReferrerTotals = {
  rows: TrafficReferrerRow[];
  referredVisits: number;
  totalVisits: number;
};

export type TrafficQuery = {
  range?: TrafficRange;
  day?: string;
  country?: string;
  state?: string;
  path?: string;
  visitorId?: string;
};

export type TrafficVisitRow = {
  id: number;
  visitorId: string;
  country: string;
  state: string | null;
  startedAt: string;
  lastSeenAt: string;
  landingPath: string;
  referrerHost: string | null;
  device: string;
  browser: string | null;
  pageCount: number;
};

export type TrafficPageViewRow = {
  id: number;
  viewedAt: string;
  path: string;
  country: string;
  state: string | null;
};

export type TrafficVisitDetail = TrafficVisitRow & {
  pages: TrafficPageViewRow[];
};

export type TrafficReport = {
  range: TrafficRange;
  day: string | null;
  country: string | null;
  state: string | null;
  path: string | null;
  visitorId: string | null;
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
  states: TrafficStateRow[];
  devices: TrafficDeviceRow[];
  browsers: TrafficBrowserRow[];
  referrers: TrafficReferrerTotals;
  retentionDays: number;
  countryDataMissing: boolean;
  stateDataMissing: boolean;
  browserDataMissing: boolean;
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
    db.prepare("DELETE FROM traffic_visits WHERE last_seen_at < ?").run(keepFromIso);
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

function recordVisitPage(
  db: ReturnType<typeof sqlite>,
  input: {
    visitorId: string;
    country: string;
    state: string | null;
    path: string;
    bucketPath: string;
    bucketCountry: string;
    bucketCountryPath: string;
    bucketState: string | null;
    bucketStatePath: string | null;
    referrerHost: string | null;
    device: TrafficDevice;
    browser: TrafficBrowser;
    seenAt: string;
    seenMs: number;
  }
): void {
  const latest = db
    .prepare(
      `SELECT id, last_seen_at AS lastSeenAt, page_count AS pageCount
       FROM traffic_visits
       WHERE visitor_id = ?
       ORDER BY last_seen_at DESC
       LIMIT 1`
    )
    .get(input.visitorId) as { id: number; lastSeenAt: string; pageCount: number } | undefined;

  const lastSeenMs = latest ? Date.parse(latest.lastSeenAt) : Number.NaN;
  const continueVisit =
    latest != null &&
    Number.isFinite(lastSeenMs) &&
    input.seenMs - lastSeenMs <= TRAFFIC_VISIT_GAP_MS &&
    latest.pageCount < TRAFFIC_PAGES_PER_VISIT;

  if (continueVisit && latest) {
    db.prepare("UPDATE traffic_visits SET last_seen_at = ?, page_count = page_count + 1 WHERE id = ?").run(
      input.seenAt,
      latest.id
    );
    db.prepare(
      `INSERT INTO traffic_page_views (
         visit_id, viewed_at, path, country, state, bucket_path, bucket_country, bucket_country_path,
         bucket_state, bucket_state_path
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      latest.id,
      input.seenAt,
      input.path,
      input.country,
      input.state,
      input.bucketPath,
      input.bucketCountry,
      input.bucketCountryPath,
      input.bucketState,
      input.bucketStatePath
    );
    return;
  }

  const inserted = db
    .prepare(
      `INSERT INTO traffic_visits (
         visitor_id, country, state, started_at, last_seen_at, landing_path, referrer_host, device, browser, page_count
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      input.visitorId,
      input.country,
      input.state,
      input.seenAt,
      input.seenAt,
      input.path,
      input.referrerHost,
      input.device,
      input.browser
    );

  db.prepare(
    `INSERT INTO traffic_page_views (
       visit_id, viewed_at, path, country, state, bucket_path, bucket_country, bucket_country_path,
       bucket_state, bucket_state_path
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    Number(inserted.lastInsertRowid),
    input.seenAt,
    input.path,
    input.country,
    input.state,
    input.bucketPath,
    input.bucketCountry,
    input.bucketCountryPath,
    input.bucketState,
    input.bucketStatePath
  );
}

export function recordTrafficHit(input: {
  path: string;
  address: string;
  userAgent: string | null;
  country?: string;
  state?: string | null;
  visitorId?: string | null;
  referrerHost?: string | null;
  now?: Date;
}): { visitorId: string } {
  const now = input.now ?? new Date();
  const day = utcDay(now);
  const seenAt = now.toISOString();
  const visitorHash = hashTrafficVisitor(day, input.address, input.userAgent);
  const visitorId = isTrafficVisitorId(input.visitorId) ? input.visitorId : createTrafficVisitorId();
  const country = normalizeTrafficCountry(input.country ?? lookupTrafficCountry(input.address));
  const state =
    country === "US"
      ? normalizeTrafficState(input.state === undefined ? lookupTrafficState(input.address, country) : input.state)
      : null;
  const aggregatePath = normalizeTrafficPath(input.path);
  const visitPath = normalizeVisitPath(input.path);
  if (!aggregatePath || !visitPath) {
    return { visitorId };
  }

  const db = sqlite();

  const write = db.transaction(() => {
    const inserted = db
      .prepare("INSERT OR IGNORE INTO traffic_visitors (day, visitor_hash) VALUES (?, ?)")
      .run(day, visitorHash);
    const newVisitor = inserted.changes > 0 ? 1 : 0;
    const path = pathForDay(day, aggregatePath);
    const storedCountry = countryForDay(day, country);
    const countryPath = countryPathForDay(day, storedCountry, path);
    const storedState = state ? stateForDay(day, state) : null;
    const statePath = storedState ? statePathForDay(day, storedState, path) : null;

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

    if (storedState && statePath) {
      db.prepare(
        `INSERT INTO traffic_states_daily (day, state, views, visitors) VALUES (?, ?, 1, ?)
         ON CONFLICT(day, state) DO UPDATE SET
           views = views + 1,
           visitors = visitors + excluded.visitors`
      ).run(day, storedState, newVisitor);

      db.prepare(
        `INSERT INTO traffic_state_paths_daily (day, state, path, views) VALUES (?, ?, ?, 1)
         ON CONFLICT(day, state, path) DO UPDATE SET views = views + 1`
      ).run(day, storedState, statePath);
    }

    recordVisitPage(db, {
      visitorId,
      country,
      state,
      path: visitPath,
      bucketPath: path,
      bucketCountry: storedCountry,
      bucketCountryPath: countryPath,
      bucketState: storedState,
      bucketStatePath: statePath,
      referrerHost: input.referrerHost ?? null,
      device: trafficDevice(input.userAgent),
      browser: trafficBrowser(input.userAgent),
      seenAt,
      seenMs: now.getTime()
    });

    recordContentPageView(input.path, now);
  });

  write();
  cleanupIfDue(now);
  return { visitorId };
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

function loadStates(
  db: ReturnType<typeof sqlite>,
  input: { day: string | null; path: string | null; since: string; until: string }
): TrafficStateRow[] {
  if (input.day && !input.path) {
    return db
      .prepare(
        `SELECT state, views, visitors
         FROM traffic_states_daily
         WHERE day = ?
         ORDER BY views DESC, state ASC
         LIMIT 60`
      )
      .all(input.day) as TrafficStateRow[];
  }
  if (input.path) {
    return db
      .prepare(
        `SELECT state, SUM(views) AS views, 0 AS visitors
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
      `SELECT state, SUM(views) AS views, SUM(visitors) AS visitors
       FROM traffic_states_daily
       WHERE day >= ? AND day <= ?
       GROUP BY state
       ORDER BY views DESC, state ASC
       LIMIT 60`
    )
    .all(input.since, input.until) as TrafficStateRow[];
}

/** Queries using this filter must join traffic_visits. */
function pageViewFilterSql(): string {
  return `traffic_page_views.viewed_at >= ?
         AND traffic_page_views.viewed_at <= ?
         AND (
           ? IS NULL
           OR COALESCE(traffic_page_views.bucket_country, traffic_page_views.country) = ?
         )
         AND (
           ? IS NULL
           OR COALESCE(traffic_page_views.bucket_state, traffic_page_views.state) = ?
         )
         AND (
           ? IS NULL
           OR (
             ? IS NULL
             AND ? IS NULL
             AND COALESCE(traffic_page_views.bucket_path, traffic_page_views.path) = ?
           )
           OR (
             ? IS NOT NULL
             AND ? IS NULL
             AND COALESCE(
               traffic_page_views.bucket_country_path,
               traffic_page_views.bucket_path,
               traffic_page_views.path
             ) = ?
           )
           OR (
             ? IS NOT NULL
             AND COALESCE(
               traffic_page_views.bucket_state_path,
               traffic_page_views.bucket_path,
               traffic_page_views.path
             ) = ?
           )
         )
         AND (? IS NULL OR traffic_visits.visitor_id = ?)`;
}

type PageViewFilter = {
  sinceIso: string;
  untilIso: string;
  country: string | null;
  state: string | null;
  path: string | null;
  visitorId: string | null;
};

function pageViewFilterParams(input: PageViewFilter): unknown[] {
  return [
    input.sinceIso,
    input.untilIso,
    input.country,
    input.country,
    input.state,
    input.state,
    input.path,
    input.country,
    input.state,
    input.path,
    input.country,
    input.state,
    input.path,
    input.state,
    input.path,
    input.visitorId,
    input.visitorId
  ];
}

/**
 * Daily totals hold no visitor id, so one visitor's totals come from the stored page views.
 * Rows use the same buckets as the daily tables, so a clicked row filters to the same views.
 */
function loadVisitorTotals(
  db: ReturnType<typeof sqlite>,
  filter: PageViewFilter
): {
  seriesRows: TrafficDayRow[];
  paths: TrafficPathRow[];
  countries: TrafficCountryRow[];
  states: TrafficStateRow[];
} {
  const params = pageViewFilterParams(filter);
  const from = `FROM traffic_page_views
       JOIN traffic_visits ON traffic_visits.id = traffic_page_views.visit_id
       WHERE ${pageViewFilterSql()}`;
  let scopedPath = "NULL";
  if (filter.state) {
    scopedPath = "traffic_page_views.bucket_state_path";
  } else if (filter.country) {
    scopedPath = "traffic_page_views.bucket_country_path";
  }

  const seriesRows = db
    .prepare(
      `SELECT substr(traffic_page_views.viewed_at, 1, 10) AS day, COUNT(*) AS views, 1 AS visitors
       ${from}
       GROUP BY 1
       ORDER BY 1 ASC`
    )
    .all(...params) as TrafficDayRow[];
  const paths = db
    .prepare(
      `SELECT COALESCE(${scopedPath}, traffic_page_views.bucket_path, traffic_page_views.path) AS path,
              COUNT(*) AS views
       ${from}
       GROUP BY 1
       ORDER BY 2 DESC, 1 ASC
       LIMIT 20`
    )
    .all(...params) as TrafficPathRow[];
  const countries = db
    .prepare(
      `SELECT COALESCE(traffic_page_views.bucket_country, traffic_page_views.country) AS country,
              COUNT(*) AS views,
              1 AS visitors
       ${from}
       GROUP BY 1
       ORDER BY 2 DESC, 1 ASC
       LIMIT 20`
    )
    .all(...params) as TrafficCountryRow[];
  const states = db
    .prepare(
      `SELECT COALESCE(traffic_page_views.bucket_state, traffic_page_views.state) AS state,
              COUNT(*) AS views,
              1 AS visitors
       ${from}
         AND COALESCE(traffic_page_views.bucket_state, traffic_page_views.state) IS NOT NULL
       GROUP BY 1
       ORDER BY 2 DESC, 1 ASC
       LIMIT 60`
    )
    .all(...params) as TrafficStateRow[];

  return { seriesRows, paths, countries, states };
}

function loadDevices(
  db: ReturnType<typeof sqlite>,
  input: PageViewFilter
): TrafficDeviceRow[] {
  const rows = db
    .prepare(
      `SELECT traffic_visits.device AS device,
              COUNT(*) AS views,
              COUNT(DISTINCT traffic_visits.visitor_id) AS visitors
       FROM traffic_page_views
       JOIN traffic_visits ON traffic_visits.id = traffic_page_views.visit_id
       WHERE ${pageViewFilterSql()}
       GROUP BY traffic_visits.device
       ORDER BY views DESC, device ASC`
    )
    .all(...pageViewFilterParams(input)) as Array<{ device: string; views: number; visitors: number }>;

  return rows.map((row) => ({
    device: normalizeTrafficDevice(row.device),
    views: row.views,
    visitors: row.visitors
  }));
}

function loadBrowsers(
  db: ReturnType<typeof sqlite>,
  input: PageViewFilter
): TrafficBrowserRow[] {
  const rows = db
    .prepare(
      `SELECT COALESCE(traffic_visits.browser, 'unknown') AS browser,
              COUNT(*) AS views,
              COUNT(DISTINCT traffic_visits.visitor_id) AS visitors
       FROM traffic_page_views
       JOIN traffic_visits ON traffic_visits.id = traffic_page_views.visit_id
       WHERE ${pageViewFilterSql()}
       GROUP BY COALESCE(traffic_visits.browser, 'unknown')
       ORDER BY views DESC, browser ASC`
    )
    .all(...pageViewFilterParams(input)) as Array<{ browser: string; views: number; visitors: number }>;

  return rows.map((row) => ({
    browser: normalizeTrafficBrowser(row.browser),
    views: row.views,
    visitors: row.visitors
  }));
}

/** Counts visits, not page views: the referrer belongs to the visit's landing page. */
function loadReferrers(
  db: ReturnType<typeof sqlite>,
  input: PageViewFilter
): TrafficReferrerTotals {
  const params = pageViewFilterParams(input);
  const rows = db
    .prepare(
      `SELECT traffic_visits.referrer_host AS host,
              COUNT(DISTINCT traffic_visits.id) AS visits,
              COUNT(DISTINCT traffic_visits.visitor_id) AS visitors
       FROM traffic_page_views
       JOIN traffic_visits ON traffic_visits.id = traffic_page_views.visit_id
       WHERE traffic_visits.referrer_host IS NOT NULL
         AND ${pageViewFilterSql()}
       GROUP BY traffic_visits.referrer_host
       ORDER BY visits DESC, host ASC
       LIMIT ?`
    )
    .all(...params, TRAFFIC_REFERRER_LIST_LIMIT) as TrafficReferrerRow[];
  const totals = db
    .prepare(
      `SELECT COUNT(DISTINCT traffic_visits.id) AS totalVisits,
              COUNT(DISTINCT CASE
                WHEN traffic_visits.referrer_host IS NOT NULL THEN traffic_visits.id
              END) AS referredVisits
       FROM traffic_page_views
       JOIN traffic_visits ON traffic_visits.id = traffic_page_views.visit_id
       WHERE ${pageViewFilterSql()}`
    )
    .get(...params) as { totalVisits: number; referredVisits: number };

  return { rows, ...totals };
}

export function getTrafficReport(query: TrafficQuery = {}, now = new Date()): TrafficReport {
  cleanupTraffic(now);

  const range = parseRange(query.range);
  const day = query.day && /^\d{4}-\d{2}-\d{2}$/.test(query.day) ? query.day : null;
  const state = query.state ? normalizeTrafficState(query.state) : null;
  const country = state ? "US" : query.country ? normalizeTrafficCountry(query.country) : null;
  const path = query.path ? normalizeTrafficPath(query.path) : null;
  const visitorId = isTrafficVisitorId(query.visitorId) ? query.visitorId : null;
  const since = day ?? utcDayOffset(range - 1, now);
  const until = day ?? utcDay(now);
  const db = sqlite();
  const pageViewFilter: PageViewFilter = {
    sinceIso: `${since}T00:00:00.000Z`,
    untilIso: `${until}T23:59:59.999Z`,
    country,
    state,
    path,
    visitorId
  };

  const today = utcDay(now);
  const todayRow = db
    .prepare("SELECT day, views, visitors FROM traffic_daily WHERE day = ?")
    .get(today) as TrafficDayRow | undefined;

  let seriesRows: TrafficDayRow[] = [];
  let paths: TrafficPathRow[] = [];
  let countries: TrafficCountryRow[] = [];
  let states: TrafficStateRow[] = [];
  let views = 0;
  let visitors: number | null = 0;

  if (visitorId) {
    const totals = loadVisitorTotals(db, pageViewFilter);
    seriesRows = totals.seriesRows;
    paths = totals.paths;
    countries = totals.countries;
    states = !state && country === "US" ? totals.states : [];
    views = seriesRows.reduce((sum, row) => sum + row.views, 0);
    visitors = null;
  } else if (state && path) {
    seriesRows = db
      .prepare(
        `SELECT day, SUM(views) AS views, 0 AS visitors
         FROM traffic_state_paths_daily
         WHERE state = ? AND path = ? AND day >= ? AND day <= ?
         GROUP BY day
         ORDER BY day ASC`
      )
      .all(state, path, since, until) as TrafficDayRow[];
    views = seriesRows.reduce((sum, row) => sum + row.views, 0);
    visitors = null;
  } else if (state) {
    seriesRows = db
      .prepare(
        `SELECT day, views, visitors
         FROM traffic_states_daily
         WHERE state = ? AND day >= ? AND day <= ?
         ORDER BY day ASC`
      )
      .all(state, since, until) as TrafficDayRow[];
    paths = db
      .prepare(
        `SELECT path, SUM(views) AS views
         FROM traffic_state_paths_daily
         WHERE state = ? AND day >= ? AND day <= ?
         GROUP BY path
         ORDER BY views DESC, path ASC
         LIMIT 20`
      )
      .all(state, since, until) as TrafficPathRow[];
    views = seriesRows.reduce((sum, row) => sum + row.views, 0);
    visitors = seriesRows.reduce((sum, row) => sum + row.visitors, 0);
  } else if (country && path) {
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

  if (day && !country && !path && !visitorId) {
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

  if (!visitorId && !state && country === "US") {
    states = loadStates(db, { day, path, since, until });
  }

  const devices = loadDevices(db, pageViewFilter);
  const browsers = loadBrowsers(db, pageViewFilter);
  const referrers = loadReferrers(db, pageViewFilter);

  const series = day
    ? seriesRows
    : fillSeries(seriesRows, range, now);
  const countryViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_countries_daily WHERE day >= ?")
    .get(utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now)) as { views: number };
  const totalViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_daily WHERE day >= ?")
    .get(utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now)) as { views: number };
  const usViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_countries_daily WHERE country = ? AND day >= ?")
    .get("US", utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now)) as { views: number };
  const stateViews = db
    .prepare("SELECT COALESCE(SUM(views), 0) AS views FROM traffic_states_daily WHERE day >= ?")
    .get(utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now)) as { views: number };
  const visitsMissingBrowser = db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM traffic_visits
       WHERE browser IS NULL AND last_seen_at >= ?`
    )
    .get(`${utcDayOffset(TRAFFIC_RETENTION_DAYS - 1, now)}T00:00:00.000Z`) as { n: number };

  return {
    range,
    day,
    country,
    state,
    path,
    visitorId,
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
    states,
    devices,
    browsers,
    referrers,
    retentionDays: TRAFFIC_RETENTION_DAYS,
    countryDataMissing: totalViews.views > 0 && countryViews.views === 0,
    stateDataMissing: usViews.views > 0 && stateViews.views === 0,
    browserDataMissing: visitsMissingBrowser.n > 0
  };
}

function visitWindow(query: { range?: TrafficRange; day?: string }, now: Date): { since: string; until: string } {
  const range = parseRange(query.range);
  const day = query.day && /^\d{4}-\d{2}-\d{2}$/.test(query.day) ? query.day : null;
  if (day) {
    return { since: `${day}T00:00:00.000Z`, until: `${day}T23:59:59.999Z` };
  }
  return {
    since: `${utcDayOffset(range - 1, now)}T00:00:00.000Z`,
    until: `${utcDay(now)}T23:59:59.999Z`
  };
}

const VISIT_SELECT = `id, visitor_id AS visitorId, country, state, started_at AS startedAt,
  last_seen_at AS lastSeenAt, landing_path AS landingPath, referrer_host AS referrerHost,
  device, browser, page_count AS pageCount`;

export function listTrafficVisits(query: TrafficQuery = {}, now = new Date()): TrafficVisitRow[] {
  cleanupTraffic(now);
  const { since, until } = visitWindow(query, now);
  const state = query.state ? normalizeTrafficState(query.state) : null;
  const country = state ? "US" : query.country ? normalizeTrafficCountry(query.country) : null;
  const path = query.path ? normalizeTrafficPath(query.path) : null;
  const visitorId = isTrafficVisitorId(query.visitorId) ? query.visitorId : null;
  const db = sqlite();

  return db
    .prepare(
      `SELECT ${VISIT_SELECT}
       FROM traffic_visits
       WHERE (? IS NULL OR visitor_id = ?)
         AND EXISTS (
           SELECT 1 FROM traffic_page_views
           WHERE traffic_page_views.visit_id = traffic_visits.id
             AND traffic_page_views.viewed_at >= ?
             AND traffic_page_views.viewed_at <= ?
             AND (
               ? IS NULL
               OR COALESCE(traffic_page_views.bucket_country, traffic_page_views.country) = ?
             )
             AND (
               ? IS NULL
               OR COALESCE(traffic_page_views.bucket_state, traffic_page_views.state) = ?
             )
             AND (
               ? IS NULL
               OR (
                 ? IS NULL
                 AND ? IS NULL
                 AND COALESCE(traffic_page_views.bucket_path, traffic_page_views.path) = ?
               )
               OR (
                 ? IS NOT NULL
                 AND ? IS NULL
                 AND COALESCE(
                   traffic_page_views.bucket_country_path,
                   traffic_page_views.bucket_path,
                   traffic_page_views.path
                 ) = ?
               )
               OR (
                 ? IS NOT NULL
                 AND COALESCE(
                   traffic_page_views.bucket_state_path,
                   traffic_page_views.bucket_path,
                   traffic_page_views.path
                 ) = ?
               )
             )
         )
       ORDER BY last_seen_at DESC, id DESC
       LIMIT ?`
    )
    .all(
      visitorId,
      visitorId,
      since,
      until,
      country,
      country,
      state,
      state,
      path,
      country,
      state,
      path,
      country,
      state,
      path,
      state,
      path,
      TRAFFIC_VISIT_LIST_LIMIT
    ) as TrafficVisitRow[];
}

export function getTrafficVisit(id: number): TrafficVisitDetail | null {
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  cleanupTraffic();
  const db = sqlite();
  const visit = db
    .prepare(`SELECT ${VISIT_SELECT} FROM traffic_visits WHERE id = ?`)
    .get(id) as TrafficVisitRow | undefined;
  if (!visit) {
    return null;
  }

  const pages = db
    .prepare(
      `SELECT id, viewed_at AS viewedAt, path, country, state
       FROM traffic_page_views
       WHERE visit_id = ?
       ORDER BY id ASC`
    )
    .all(id) as TrafficPageViewRow[];

  return { ...visit, pages };
}

/** Test helper so cleanup throttling does not leak across cases. */
export function resetTrafficCleanupClock(): void {
  lastCleanupAt = 0;
}
