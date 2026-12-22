import { describe, expect, it } from "vitest";
import {
  hashTrafficVisitor,
  isBotUserAgent,
  isTrafficVisitorId,
  normalizeReferrerHost,
  normalizeTrafficPath,
  normalizeVisitPath,
  readTrafficVisitorCookie,
  trafficBrowser,
  trafficDevice,
  utcDay,
  utcDayOffset
} from "./traffic";

describe("normalizeTrafficPath", () => {
  it("keeps public pages and strips query strings", () => {
    expect(normalizeTrafficPath("/")).toBe("/");
    expect(normalizeTrafficPath("/posts")).toBe("/posts");
    expect(normalizeTrafficPath("/posts/hello-world?ref=nav")).toBe("/posts/hello-world");
    expect(normalizeTrafficPath("/posts/Release_Notes")).toBe("/posts/Release_Notes");
    expect(normalizeTrafficPath("/albums/trip/")).toBe("/albums/trip");
    expect(normalizeTrafficPath("/resume")).toBe("/resume");
  });

  it("ignores admin, upload, and API paths", () => {
    expect(normalizeTrafficPath("/admin")).toBeNull();
    expect(normalizeTrafficPath("/admin/traffic")).toBeNull();
    expect(normalizeTrafficPath("/upload")).toBeNull();
    expect(normalizeTrafficPath("/api/traffic")).toBeNull();
  });

  it("buckets unknown or oversized paths", () => {
    expect(normalizeTrafficPath("/secret")).toBe("/other");
    expect(normalizeTrafficPath("/posts/Not A Slug")).toBe("/other");
    expect(normalizeTrafficPath(`/${"a".repeat(130)}`)).toBe("/other");
    expect(normalizeTrafficPath("posts")).toBeNull();
    expect(normalizeTrafficPath(12)).toBeNull();
  });
});

describe("traffic helpers", () => {
  it("formats UTC days", () => {
    const now = new Date("2026-12-21T15:04:00.000Z");
    expect(utcDay(now)).toBe("2026-12-21");
    expect(utcDayOffset(1, now)).toBe("2026-12-20");
    expect(utcDayOffset(90, now)).toBe("2026-09-22");
  });

  it("detects common crawlers", () => {
    expect(isBotUserAgent("Mozilla/5.0")).toBe(false);
    expect(isBotUserAgent("Googlebot/2.1")).toBe(true);
    expect(isBotUserAgent(null)).toBe(false);
  });

  it("hashes a visitor without echoing the address", () => {
    const hash = hashTrafficVisitor("2026-12-21", "203.0.113.10", "Mozilla/5.0", "secret");
    expect(hash).toHaveLength(32);
    expect(hash).not.toContain("203.0.113.10");
    expect(hashTrafficVisitor("2026-12-21", "203.0.113.10", "Mozilla/5.0", "secret")).toBe(hash);
    expect(hashTrafficVisitor("2026-12-22", "203.0.113.10", "Mozilla/5.0", "secret")).not.toBe(hash);
  });

  it("keeps a safe path on a visit even when daily totals bucket it", () => {
    expect(normalizeVisitPath("/secret")).toBe("/secret");
    expect(normalizeVisitPath("/posts/hello-world?ref=nav")).toBe("/posts/hello-world");
    expect(normalizeVisitPath("/posts/Release_Notes")).toBe("/posts/Release_Notes");
    expect(normalizeVisitPath("/posts/Not A Slug")).toBe("/other");
    expect(normalizeVisitPath("/admin/traffic")).toBeNull();
  });

  it("reads a visitor cookie and classifies device and referrer", () => {
    const id = "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10";
    expect(isTrafficVisitorId(id)).toBe(true);
    expect(readTrafficVisitorCookie(`theme=dark; heron_vid=${id}`)).toBe(id);
    expect(readTrafficVisitorCookie("heron_vid=not-a-uuid")).toBeNull();
    expect(trafficDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("mobile");
    expect(trafficDevice("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)")).toBe("tablet");
    expect(trafficDevice("Mozilla/5.0 (Linux; Android 14; SM-X810)")).toBe("tablet");
    expect(trafficDevice("Mozilla/5.0")).toBe("desktop");
    expect(trafficBrowser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")).toBe("chrome");
    expect(trafficBrowser("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15")).toBe("safari");
    expect(trafficBrowser("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0")).toBe("firefox");
    expect(trafficBrowser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0")).toBe("edge");
    expect(trafficBrowser("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36")).toBe("samsung");
    expect(trafficBrowser(null)).toBe("unknown");
    expect(normalizeReferrerHost("https://www.google.com/search?q=sam", "samlanctot.com")).toBe("www.google.com");
    expect(normalizeReferrerHost("https://samlanctot.com/posts", "samlanctot.com")).toBeNull();
  });
});
