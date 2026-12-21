import { beforeEach, describe, expect, it } from "vitest";
import { rateLimit, rateLimitBucketCount, resetRateLimits } from "./rate-limit";

describe("rateLimit", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("allows requests inside the window and blocks the next one", () => {
    expect(rateLimit("search:1", 2, 1000, 0)).toBe(true);
    expect(rateLimit("search:1", 2, 1000, 10)).toBe(true);
    expect(rateLimit("search:1", 2, 1000, 20)).toBe(false);
  });

  it("resets after the window elapses", () => {
    expect(rateLimit("auth:1", 1, 1000, 0)).toBe(true);
    expect(rateLimit("auth:1", 1, 1000, 999)).toBe(false);
    expect(rateLimit("auth:1", 1, 1000, 1000)).toBe(true);
  });

  it("drops expired address buckets instead of keeping them forever", () => {
    for (let i = 0; i < 40; i += 1) {
      expect(rateLimit(`traffic:${i}`, 60, 1000, 0)).toBe(true);
    }
    expect(rateLimitBucketCount()).toBe(40);

    for (let i = 0; i < 32; i += 1) {
      expect(rateLimit(`traffic:later:${i}`, 60, 1000, 1000)).toBe(true);
    }

    expect(rateLimitBucketCount()).toBe(32);
    expect(rateLimit("traffic:0", 60, 1000, 1000)).toBe(true);
  });
});
