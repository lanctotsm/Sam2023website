import { createHmac } from "node:crypto";

export const TRAFFIC_RETENTION_DAYS = 90;
export const TRAFFIC_PATH_LIMIT_PER_DAY = 40;
export const TRAFFIC_OTHER_PATH = "/other";

const STATIC_PATHS = new Set(["/", "/resume", "/posts", "/albums"]);
const DETAIL_PATH = /^\/(posts|albums)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const BOT_UA =
  /bot|crawler|spider|slurp|facebookexternalhit|preview|pingdom|lighthouse|scrapy|python-requests|curl\/|wget\//i;

/** UTC calendar day, used as the aggregation key. */
export function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function utcDayOffset(daysAgo: number, now = new Date()): string {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

export function isBotUserAgent(userAgent: string | null): boolean {
  if (!userAgent) {
    return false;
  }
  return BOT_UA.test(userAgent);
}

/**
 * Keep a short public path. Admin, API, and upload hits are ignored.
 * Unknown public paths collapse to `/other` so the table cannot grow without bound.
 */
export function normalizeTrafficPath(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  let path = raw.trim();
  if (!path.startsWith("/")) {
    return null;
  }

  path = path.split("?")[0]?.split("#")[0] ?? "";
  if (!path.startsWith("/")) {
    return null;
  }

  path = path.replace(/\/{2,}/g, "/");
  if (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }

  if (
    path === "/admin" ||
    path.startsWith("/admin/") ||
    path === "/upload" ||
    path.startsWith("/upload/") ||
    path.startsWith("/api/") ||
    path.startsWith("/_next/")
  ) {
    return null;
  }

  if (path.length > 120) {
    return TRAFFIC_OTHER_PATH;
  }

  if (STATIC_PATHS.has(path)) {
    return path;
  }

  const detail = path.match(DETAIL_PATH);
  if (detail && detail[2].length <= 80) {
    return path;
  }

  return TRAFFIC_OTHER_PATH;
}

/** Daily visitor key. The raw address and user agent are never stored. */
export function hashTrafficVisitor(
  day: string,
  address: string,
  userAgent: string | null,
  secret = process.env.NEXTAUTH_SECRET || "heron-traffic"
): string {
  return createHmac("sha256", secret)
    .update(`${day}|${address}|${(userAgent || "").slice(0, 120)}`)
    .digest("hex")
    .slice(0, 32);
}
