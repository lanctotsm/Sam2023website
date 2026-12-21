import { createHmac, randomUUID } from "node:crypto";

export const TRAFFIC_RETENTION_DAYS = 90;
export const TRAFFIC_PATH_LIMIT_PER_DAY = 40;
export const TRAFFIC_OTHER_PATH = "/other";
export const TRAFFIC_VISITOR_COOKIE = "heron_vid";
export const TRAFFIC_VISIT_GAP_MS = 30 * 60 * 1000;
export const TRAFFIC_PAGES_PER_VISIT = 100;
export const TRAFFIC_VISIT_LIST_LIMIT = 40;

const VISITOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_VISIT_PATH = /^\/(?:[a-z0-9]+(?:[/_-][a-z0-9]+)*)?$/;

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

function cleanPublicPath(raw: unknown): string | null {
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

  return path;
}

/**
 * Keep a short public path. Admin, API, and upload hits are ignored.
 * Unknown public paths collapse to `/other` so the table cannot grow without bound.
 */
export function normalizeTrafficPath(raw: unknown): string | null {
  const path = cleanPublicPath(raw);
  if (!path) {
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

/**
 * Visit detail keeps a safe public path so an admin can see the pages in a visit.
 * Unsafe or oversized values still collapse to `/other`.
 */
export function normalizeVisitPath(raw: unknown): string | null {
  const path = cleanPublicPath(raw);
  if (!path) {
    return null;
  }

  if (path.length > 120 || !SAFE_VISIT_PATH.test(path)) {
    return TRAFFIC_OTHER_PATH;
  }

  return path;
}

export function isTrafficVisitorId(value: string | null | undefined): value is string {
  return Boolean(value && VISITOR_ID.test(value));
}

export function createTrafficVisitorId(): string {
  return randomUUID();
}

export function readTrafficVisitorCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) {
    return null;
  }

  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name !== TRAFFIC_VISITOR_COOKIE) {
      continue;
    }
    const value = rest.join("=").trim();
    return isTrafficVisitorId(value) ? value : null;
  }

  return null;
}

/** Coarse device class only. The full user agent is discarded. */
export function trafficDevice(userAgent: string | null): "mobile" | "desktop" {
  if (userAgent && /mobile|android|iphone|ipad|ipod/i.test(userAgent)) {
    return "mobile";
  }
  return "desktop";
}

/** Store an external referrer host. Same-site and invalid values are dropped. */
export function normalizeReferrerHost(raw: unknown, siteHost: string | null): string | null {
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }

  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    const host = url.hostname.toLowerCase().slice(0, 80);
    if (!host) {
      return null;
    }
    const current = (siteHost || "").split(":")[0]?.trim().toLowerCase();
    if (current && host === current) {
      return null;
    }
    return host;
  } catch {
    return null;
  }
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
