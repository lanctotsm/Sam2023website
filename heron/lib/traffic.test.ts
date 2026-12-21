import { describe, expect, it } from "vitest";
import {
  hashTrafficVisitor,
  isBotUserAgent,
  normalizeTrafficPath,
  utcDay,
  utcDayOffset
} from "./traffic";

describe("normalizeTrafficPath", () => {
  it("keeps public pages and strips query strings", () => {
    expect(normalizeTrafficPath("/")).toBe("/");
    expect(normalizeTrafficPath("/posts")).toBe("/posts");
    expect(normalizeTrafficPath("/posts/hello-world?ref=nav")).toBe("/posts/hello-world");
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
});
